/**
 * 55-15단계: 사람 id 연결 층 — "어떤 증명으로 이 사람 id 를 쓰나".
 * 지금은 이어받기 코드 하나뿐이지만, 나중에 스팀 같은 계정 연결도 같은 모양(IdLinkProvider)으로 붙인다.
 * 진행 상황 맡기기(ProgressCloud)와는 따로 둔다.
 *
 * 이어받기 코드: 서버에는 해시로만 저장 (code → 사람 id · 사람 id → 지금 코드의 해시).
 * 새로 만들면 예전 코드는 바로 못 씀 (사람 id 쪽 해시와 맞아야만 통과).
 */
import { createHash, randomInt } from "crypto";
import { XFER, normalizeXferCode } from "../../../shared/src/data/transfer";
import { isPlayerId } from "../../../shared/src/save";
import { createJsonKv, type JsonKv } from "./EndlessLedger";

const LINK_TTL_DAYS = 730;

export interface IdLinkProvider {
  readonly kind: string;
  /** 증명(코드 등) → 사람 id (틀리면 null) */
  resolve(proof: unknown): Promise<string | null>;
}

const hashCode = (code: string) => createHash("sha256").update(`coop-xfer:${code}`, "utf8").digest("hex");

export class TransferCodes implements IdLinkProvider {
  readonly kind = "code";
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private kv: JsonKv) {}

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.chain.then(fn, fn);
    this.chain = next.catch(() => undefined);
    return next;
  }

  /** 이 사람 id 의 코드 만들기. 이미 있고 renew 가 아니면 { exists } (해시만 있어서 다시 보여 줄 수 없음) */
  issue(pid: string, renew: boolean): Promise<{ code?: string; exists?: boolean }> {
    if (!isPlayerId(pid)) return Promise.resolve({});
    return this.serial(async () => {
      const cur = (await this.kv.get(`pid:${pid}`)) as { h?: unknown } | null;
      if (cur && typeof cur.h === "string" && !renew) return { exists: true };
      let code = "";
      for (let i = 0; i < XFER.length; i++) code += XFER.alphabet[randomInt(XFER.alphabet.length)];
      const h = hashCode(code);
      await this.kv.set(`code:${h}`, { pid, at: Date.now() }, LINK_TTL_DAYS);
      await this.kv.set(`pid:${pid}`, { h, at: Date.now() }, LINK_TTL_DAYS);
      return { code };
    });
  }

  /** 59-2단계 운영자: 이 사람 id 에 코드가 있나 (만들지 않음 · 코드 글자는 해시라서 볼 수 없음) */
  has(pid: string): Promise<boolean> {
    if (!isPlayerId(pid)) return Promise.resolve(false);
    return this.serial(async () => {
      const cur = (await this.kv.get(`pid:${pid}`)) as { h?: unknown } | null;
      return !!cur && typeof cur.h === "string";
    });
  }

  resolve(raw: unknown): Promise<string | null> {
    const code = normalizeXferCode(raw);
    if (!code) return Promise.resolve(null);
    return this.serial(async () => {
      const h = hashCode(code);
      const rec = (await this.kv.get(`code:${h}`)) as { pid?: unknown } | null;
      const pid = rec && typeof rec.pid === "string" && isPlayerId(rec.pid) ? rec.pid : "";
      if (!pid) return null;
      // 새로 만든 코드가 있으면 예전 코드는 막힘
      const cur = (await this.kv.get(`pid:${pid}`)) as { h?: unknown } | null;
      return cur?.h === h ? pid : null;
    });
  }
}

/** 진행 상황 맡기기 (환생 포인트·꾸미기 · 도감·업적) — 사람 id 별 한 덩어리 */
export class ProgressCloud {
  constructor(private kv: JsonKv) {}
  async get(pid: string): Promise<{ progress?: unknown; collection?: unknown; at?: number } | null> {
    if (!isPlayerId(pid)) return null;
    const v = await this.kv.get(`prog:${pid}`);
    return v && typeof v === "object" ? (v as { progress?: unknown; collection?: unknown; at?: number }) : null;
  }
  async put(pid: string, blob: { progress?: unknown; collection?: unknown }): Promise<boolean> {
    if (!isPlayerId(pid)) return false;
    const v = { progress: blob.progress ?? null, collection: blob.collection ?? null, at: Date.now() };
    if (JSON.stringify(v).length > XFER.maxBlobBytes) return false;
    await this.kv.set(`prog:${pid}`, v, LINK_TTL_DAYS);
    return true;
  }
}

/** 틀린 코드 세기 (1분에 5번) — 접속 주소 · 기기 사람 id 마다 */
export class WrongTries {
  private m = new Map<string, number[]>();
  blocked(keys: string[], now = Date.now()): number {
    let wait = 0;
    for (const k of keys) {
      const l = (this.m.get(k) ?? []).filter((t) => now - t < XFER.windowMs);
      this.m.set(k, l);
      if (l.length >= XFER.wrongMax) wait = Math.max(wait, Math.ceil((l[0] + XFER.windowMs - now) / 1000));
    }
    return wait;
  }
  wrong(keys: string[], now = Date.now()) {
    for (const k of keys) this.m.set(k, [...(this.m.get(k) ?? []).filter((t) => now - t < XFER.windowMs), now]);
    if (this.m.size > 5000) for (const [k, l] of this.m) if (!l.some((t) => now - t < XFER.windowMs)) this.m.delete(k);
  }
}

const linkKv = createJsonKv("link");
export const transferCodes = new TransferCodes(linkKv);
export const progressCloud = new ProgressCloud(linkKv);
export const xferTries = new WrongTries();
