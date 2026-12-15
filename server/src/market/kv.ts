/**
 * 31단계: 장터 저장소 — Redis 명령 몇 개만 씀.
 * - UpstashKv: Upstash Redis REST (배포)
 * - MemoryKv: 같은 명령을 메모리에서 흉내 (자동 테스트·개발용. MARKET_STORE=memory 일 때만)
 * 장터 로직(Market.ts)은 둘 다 같은 코드로 씁니다.
 */
export type Cmd = (string | number)[];

export interface Kv {
  readonly kind: string;
  cmd(args: Cmd): Promise<unknown>;
  /** 여러 명령을 한 번에 보냄 (원자적이지 않음) */
  pipeline(list: Cmd[]): Promise<unknown[]>;
  /** 여러 명령을 한 번에, 원자적으로 (MULTI/EXEC) */
  multi(list: Cmd[]): Promise<unknown[]>;
}

export class UpstashKv implements Kv {
  readonly kind = "upstash";
  constructor(
    private url: string,
    private token: string,
    private prefix: string,
  ) {}

  /** 키 이름 앞에 접두어 (명령마다 키 자리가 다름) */
  private pre(args: Cmd): Cmd {
    const name = String(args[0]).toUpperCase();
    // Upstash REST 는 Redis 처럼 인자를 모두 문자열로 받는다
    const out: Cmd = args.map((v) => String(v));
    const keyAt = (i: number) => (out[i] = this.prefix + String(out[i]));
    if (name === "MGET" || name === "DEL" || name === "EXISTS") for (let i = 1; i < out.length; i++) keyAt(i);
    else keyAt(1);
    return out;
  }

  private async post(path: string, body: unknown): Promise<unknown> {
    const res = await fetch(this.url.replace(/\/$/, "") + path, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as unknown;
    if (!res.ok) throw new Error(`Upstash ${res.status}`);
    return json;
  }

  async cmd(args: Cmd) {
    const body = (await this.post("", this.pre(args))) as { result?: unknown; error?: string };
    if (body.error) throw new Error(`Upstash ${args[0]}: ${body.error}`);
    return body.result;
  }

  private unwrap(list: unknown): unknown[] {
    return (list as { result?: unknown; error?: string }[]).map((r) => {
      if (r.error) throw new Error(`Upstash: ${r.error}`);
      return r.result;
    });
  }

  async pipeline(list: Cmd[]) {
    if (!list.length) return [];
    return this.unwrap(await this.post("/pipeline", list.map((c) => this.pre(c))));
  }

  async multi(list: Cmd[]) {
    if (!list.length) return [];
    return this.unwrap(await this.post("/multi-exec", list.map((c) => this.pre(c))));
  }
}

type Entry = { t: "s"; v: string; exp?: number } | { t: "set"; v: Set<string>; exp?: number } | { t: "h"; v: Map<string, string>; exp?: number };

/** 메모리에서 흉내 내는 Redis (한 번에 한 명령씩 = 원자적) */
export class MemoryKv implements Kv {
  readonly kind = "memory";
  private m = new Map<string, Entry>();

  private get(k: string): Entry | undefined {
    const e = this.m.get(k);
    if (e?.exp !== undefined && e.exp <= Date.now()) {
      this.m.delete(k);
      return undefined;
    }
    return e;
  }
  private set_(k: string) {
    let e = this.get(k);
    if (!e) this.m.set(k, (e = { t: "set", v: new Set() }));
    if (e.t !== "set") throw new Error("WRONGTYPE");
    return e.v;
  }
  private hash(k: string) {
    let e = this.get(k);
    if (!e) this.m.set(k, (e = { t: "h", v: new Map() }));
    if (e.t !== "h") throw new Error("WRONGTYPE");
    return e.v;
  }
  private str(k: string): string | null {
    const e = this.get(k);
    if (!e) return null;
    if (e.t !== "s") throw new Error("WRONGTYPE");
    return e.v;
  }

  async cmd(args: Cmd): Promise<unknown> {
    return this.run(args);
  }

  private run(args: Cmd): unknown {
    const name = String(args[0]).toUpperCase();
    const a = args.slice(1).map(String);
    switch (name) {
      case "GET":
        return this.str(a[0]);
      case "SET": {
        const opts = a.slice(2).map((s) => s.toUpperCase());
        if (opts.includes("NX") && this.get(a[0])) return null;
        let exp: number | undefined;
        const px = opts.indexOf("PX");
        const ex = opts.indexOf("EX");
        if (px >= 0) exp = Date.now() + Number(a[2 + px + 1]);
        if (ex >= 0) exp = Date.now() + Number(a[2 + ex + 1]) * 1000;
        this.m.set(a[0], { t: "s", v: a[1], exp });
        return "OK";
      }
      case "DEL": {
        let n = 0;
        for (const k of a) if (this.get(k) && this.m.delete(k)) n++;
        return n;
      }
      case "EXISTS":
        return a.filter((k) => this.get(k)).length;
      case "GETDEL": {
        const v = this.str(a[0]);
        this.m.delete(a[0]);
        return v;
      }
      case "INCRBY": {
        const v = Number(this.str(a[0]) ?? 0) + Number(a[1]);
        this.m.set(a[0], { t: "s", v: String(v) });
        return v;
      }
      case "MGET":
        return a.map((k) => {
          const e = this.get(k);
          return e?.t === "s" ? e.v : null;
        });
      case "SADD": {
        const s = this.set_(a[0]);
        let n = 0;
        for (const x of a.slice(1)) if (!s.has(x)) (s.add(x), n++);
        return n;
      }
      case "SREM": {
        const e = this.get(a[0]);
        if (!e || e.t !== "set") return 0;
        let n = 0;
        for (const x of a.slice(1)) if (e.v.delete(x)) n++;
        return n;
      }
      case "SISMEMBER": {
        const e = this.get(a[0]);
        return e?.t === "set" && e.v.has(a[1]) ? 1 : 0;
      }
      case "SMEMBERS": {
        const e = this.get(a[0]);
        return e?.t === "set" ? [...e.v] : [];
      }
      case "SCARD": {
        const e = this.get(a[0]);
        return e?.t === "set" ? e.v.size : 0;
      }
      case "HSET": {
        const h = this.hash(a[0]);
        let n = 0;
        for (let i = 1; i + 1 < a.length; i += 2) {
          if (!h.has(a[i])) n++;
          h.set(a[i], a[i + 1]);
        }
        return n;
      }
      case "HINCRBY": {
        const h = this.hash(a[0]);
        const v = Number(h.get(a[1]) ?? 0) + Number(a[2]);
        h.set(a[1], String(v));
        return v;
      }
      case "HGETALL": {
        const e = this.get(a[0]);
        if (e?.t !== "h") return [];
        const out: string[] = [];
        e.v.forEach((v, k) => out.push(k, v));
        return out;
      }
      default:
        throw new Error(`MemoryKv: ${name} 없음`);
    }
  }

  async pipeline(list: Cmd[]) {
    return list.map((c) => this.run(c));
  }

  async multi(list: Cmd[]) {
    return list.map((c) => this.run(c));
  }
}

/** HGETALL 결과 (Upstash 는 [k, v, k, v ...]) → 객체 */
export function hashObj(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (Array.isArray(v)) for (let i = 0; i + 1 < v.length; i += 2) out[String(v[i])] = String(v[i + 1]);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) out[k] = String(x);
  return out;
}
