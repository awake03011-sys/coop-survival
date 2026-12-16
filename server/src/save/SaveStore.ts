import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { performance } from "node:perf_hooks";
import { prof } from "../game/Prof";
import type { SaveData, SaveMeta } from "../../../shared/src/save";
import { isRoomCode } from "../../../shared/src/save";

/**
 * 판 저장소. 서버가 재시작되거나 잠들어도 남도록 서버 밖(파일 / Redis)에 둔다.
 * - FileSaveStore: SAVE_DIR 폴더에 JSON 파일 (로컬, 영구 디스크가 있는 호스팅)
 * - UpstashSaveStore: Upstash Redis REST API (무료, Render 무료 플랜처럼 디스크가 사라지는 곳)
 */
export interface SaveStore {
  readonly kind: string;
  load(code: string): Promise<SaveData | null>;
  save(data: SaveData, meta: SaveMeta): Promise<void>;
  remove(code: string): Promise<void>;
  /** 있는 것만 돌려줌 */
  list(codes: string[]): Promise<SaveMeta[]>;
  exists(code: string): Promise<boolean>;
}

/**
 * 16단계: 저장 데이터 압축 (모험 모드 세계는 몇 주 동안 쌓이므로). JSON → deflate → base64, 앞에 "z1:".
 * 읽을 때는 압축 안 된 옛 저장(JSON 그대로)도 읽는다.
 */
export function packSave(data: SaveData): string {
  const t0 = performance.now();
  const out = "z1:" + zlib.deflateRawSync(Buffer.from(JSON.stringify(data)), { level: 9 }).toString("base64");
  prof.once("save.pack", performance.now() - t0);
  return out;
}

const deflateRawAsync = (buf: Buffer, level: number) =>
  new Promise<Buffer>((res, rej) => zlib.deflateRaw(buf, { level }, (e, out) => (e ? rej(e) : res(out))));

/** 46단계: 마지막 저장 크기 (로그용 — 다시 압축하지 않게) */
export const lastPack = { json: 0, packed: 0 };

/**
 * 46단계: 저장할 때 쓰는 압축 — 압축은 틱을 막지 않게 따로(스레드 풀)에서, 단계 6 (9 와 크기는 거의 같고 훨씬 빠름).
 * 틱 안에서 하는 일은 JSON 만들기뿐. 읽는 쪽(unpackSave)은 그대로.
 */
export async function packSaveAsync(data: SaveData): Promise<string> {
  const t0 = performance.now();
  const json = Buffer.from(JSON.stringify(data));
  prof.once("save.json", performance.now() - t0);
  const out = "z1:" + (await deflateRawAsync(json, 6)).toString("base64");
  lastPack.json = json.length;
  lastPack.packed = out.length;
  return out;
}

export function unpackSave(text: string): SaveData {
  if (text.startsWith("z1:")) return JSON.parse(zlib.inflateRawSync(Buffer.from(text.slice(3), "base64")).toString("utf8")) as SaveData;
  return JSON.parse(text) as SaveData;
}

/** 이 기간 동안 아무도 이어하지 않으면 지움 */
export const SAVE_TTL_DAYS = 60;

export class FileSaveStore implements SaveStore {
  readonly kind = "file";
  constructor(private dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    this.prune();
  }

  private file(code: string, ext: "save" | "meta") {
    if (!isRoomCode(code)) throw new Error("잘못된 방 코드");
    return path.join(this.dir, `${code}.${ext}.json`);
  }

  async load(code: string) {
    try {
      return unpackSave(await fs.promises.readFile(this.file(code, "save"), "utf8"));
    } catch {
      return null;
    }
  }

  async save(data: SaveData, meta: SaveMeta) {
    // 쓰다가 꺼져도 깨진 파일이 남지 않게: 임시 파일에 쓰고 이름 바꾸기
    for (const [ext, text] of [["save", await packSaveAsync(data)], ["meta", JSON.stringify(meta)]] as const) {
      const file = this.file(data.code, ext);
      const tmp = `${file}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmp, text);
      await fs.promises.rename(tmp, file);
    }
  }

  async remove(code: string) {
    for (const ext of ["save", "meta"] as const) await fs.promises.rm(this.file(code, ext), { force: true });
  }

  async list(codes: string[]) {
    const out: SaveMeta[] = [];
    for (const code of codes) {
      if (!isRoomCode(code)) continue;
      try {
        out.push(JSON.parse(await fs.promises.readFile(this.file(code, "meta"), "utf8")));
      } catch {
        /* 없음 */
      }
    }
    return out;
  }

  async exists(code: string) {
    return isRoomCode(code) && fs.existsSync(this.file(code, "save"));
  }

  /** 오래된 저장 정리 */
  private prune() {
    const limit = Date.now() - SAVE_TTL_DAYS * 86_400_000;
    for (const f of fs.readdirSync(this.dir)) {
      const p = path.join(this.dir, f);
      try {
        if (fs.statSync(p).mtimeMs < limit) fs.rmSync(p, { force: true });
      } catch {
        /* 무시 */
      }
    }
  }
}

/** Upstash Redis REST (https://upstash.com, 무료 플랜). 추가 패키지 없이 fetch 로 */
export class UpstashSaveStore implements SaveStore {
  readonly kind = "upstash";
  constructor(private url: string, private token: string, private prefix = "coop") {}

  private async cmd(args: (string | number)[]): Promise<unknown> {
    const res = await fetch(this.url.replace(/\/$/, ""), {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    const body = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string };
    if (!res.ok || body.error) throw new Error(`Upstash ${args[0]}: ${body.error ?? res.status}`);
    return body.result;
  }

  private key(code: string, ext: "save" | "meta") {
    if (!isRoomCode(code)) throw new Error("잘못된 방 코드");
    return `${this.prefix}:${ext}:${code}`;
  }

  async load(code: string) {
    const v = await this.cmd(["GET", this.key(code, "save")]);
    return typeof v === "string" ? unpackSave(v) : null;
  }

  async save(data: SaveData, meta: SaveMeta) {
    const ttl = SAVE_TTL_DAYS * 86_400;
    await this.cmd(["SET", this.key(data.code, "save"), await packSaveAsync(data), "EX", ttl]);
    await this.cmd(["SET", this.key(data.code, "meta"), JSON.stringify(meta), "EX", ttl]);
  }

  async remove(code: string) {
    await this.cmd(["DEL", this.key(code, "save"), this.key(code, "meta")]);
  }

  async list(codes: string[]) {
    const valid = codes.filter(isRoomCode);
    if (valid.length === 0) return [];
    const values = (await this.cmd(["MGET", ...valid.map((c) => this.key(c, "meta"))])) as (string | null)[];
    return values.filter((v): v is string => typeof v === "string").map((v) => JSON.parse(v) as SaveMeta);
  }

  async exists(code: string) {
    return isRoomCode(code) && (await this.cmd(["EXISTS", this.key(code, "save")])) === 1;
  }
}

/** 환경변수로 저장소 고르기: Upstash 설정이 있으면 Upstash, 없으면 파일 */
export function createSaveStore(): SaveStore {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    console.log(`💾 판 저장: Upstash Redis (${new URL(url).host})`);
    return new UpstashSaveStore(url, token, process.env.SAVE_PREFIX || "coop");
  }
  const dir = path.resolve(process.env.SAVE_DIR || "saves");
  console.log(`💾 판 저장: 파일 (${dir})`);
  return new FileSaveStore(dir);
}

export const saves: SaveStore = createSaveStore();
