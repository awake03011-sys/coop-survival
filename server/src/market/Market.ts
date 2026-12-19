/**
 * 31단계: 배치도 장터 (서버)
 *
 * 저장 (Redis 키, 앞에 접두어):
 *   mk:item:<id>        배치도 JSON (만든 사람 pid 포함 — 밖으로는 안 보냄)
 *   mk:stats:<id>       해시: likes · sales · earned · reports · hidden · unlisted
 *   mk:live             장터에 보이는 id 들
 *   mk:hash:<모양>      그 모양을 올린 id (SET NX — 베끼기 막기)
 *   mk:user:<pid>       그 사람이 지금 올려 둔 id 들 (최대 5)
 *   mk:userall:<pid>    그 사람이 올렸던 id 전부 (내 장터 화면)
 *   mk:owned:<pid>      산(받은) id 들 — SADD 가 1일 때만 결제 → 두 번 결제 안 됨
 *   mk:ownhash:<pid>    산 배치도의 모양 (산 걸 그대로 다시 올리기 막기)
 *   mk:liked:<pid> · mk:reported:<pid>   한 번만 누르기
 *   mk:rnotes:<id>      71단계: "기타" 신고 사유 (해시: 신고한 pid → 사유 100자)
 *   mk:pending:<pid>    받을 포인트 (GETDEL 로 한 번에 받음)
 *   mk:auth:<pid>       이 pid 를 처음 쓴 브라우저 열쇠의 해시 (pid 는 다른 사람도 볼 수 있어서)
 *   mk:rl:<종류>:<pid>  속도 제한 (SET NX PX)
 */
import crypto from "node:crypto";
import { validateCustom, type CustomBlueprint } from "../../../shared/src/data/customBlueprints";
import {
  MARKET_MAX_PER_USER,
  MARKET_MIN_PARTS,
  MARKET_PAGE,
  MARKET_REASONS,
  MARKET_REPORT_HIDE,
  reportNoteProblem,
  PRESET_HASHES,
  isMarketPrice,
  MARKET_PRICE_MAX,
  MARKET_PRICE_MIN,
  shapeHash,
  type MarketItem,
  type MarketMineItem,
  type MarketSort,
} from "../../../shared/src/data/market";
import { hasBadWord } from "../../../shared/src/data/badwords";
import { sanitizeName } from "../../../shared/src/names";
import { hashObj, type Kv } from "./kv";

export class MarketError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

interface Stored extends CustomBlueprint {
  id: string;
  author: string;
  pid: string;
  price: number;
  hash: string;
  at: number;
}

interface Stats {
  likes: number;
  sales: number;
  earned: number;
  reports: number;
  hidden: boolean;
  unlisted: boolean;
}

export interface MarketOptions {
  cacheMs: number;
  rate: { upload: number; buy: number; like: number; report: number };
}

const PID_RE = /^[A-Za-z0-9_-]{8,40}$/;
const KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;
const ID_RE = /^[a-z0-9]{6,20}$/;

function stats(o: Record<string, string>): Stats {
  const n = (k: string) => Number(o[k] ?? 0) || 0;
  return { likes: n("likes"), sales: n("sales"), earned: n("earned"), reports: n("reports"), hidden: o.hidden === "1", unlisted: o.unlisted === "1" };
}

export class Market {
  private cache: { at: number; list: { s: Stored; st: Stats }[] } | null = null;

  constructor(
    private kv: Kv,
    private opts: MarketOptions,
  ) {}

  get kind() {
    return this.kv.kind;
  }

  // ───────── 공통 ─────────

  /** 이 브라우저가 그 pid 의 주인인지 (처음 쓰면 열쇠를 등록) */
  private async auth(pid: unknown, key: unknown): Promise<string> {
    if (typeof pid !== "string" || !PID_RE.test(pid) || typeof key !== "string" || !KEY_RE.test(key)) throw new MarketError(400, "플레이어 정보가 올바르지 않아요");
    const h = crypto.createHash("sha256").update(key).digest("hex");
    const ok = await this.kv.cmd(["SET", `mk:auth:${pid}`, h, "NX"]);
    if (ok === "OK") return pid;
    const saved = await this.kv.cmd(["GET", `mk:auth:${pid}`]);
    if (saved !== h) throw new MarketError(403, "이 플레이어 정보는 다른 브라우저에서 쓰고 있어요");
    return pid;
  }

  /** 속도 제한. 막히면 429 */
  private async rate(kind: keyof MarketOptions["rate"], pid: string) {
    const ms = this.opts.rate[kind];
    if (ms <= 0) return;
    const ok = await this.kv.cmd(["SET", `mk:rl:${kind}:${pid}`, "1", "PX", ms, "NX"]);
    if (ok !== "OK") {
      const sec = Math.ceil(ms / 1000);
      throw new MarketError(429, kind === "upload" ? `장터에 올리기는 ${sec >= 60 ? `${Math.round(sec / 60)}분` : `${sec}초`}에 한 번만 할 수 있어요` : "조금 천천히 눌러 주세요");
    }
  }

  private async item(id: unknown): Promise<{ s: Stored; st: Stats }> {
    if (typeof id !== "string" || !ID_RE.test(id)) throw new MarketError(404, "없는 배치도예요");
    const [raw, st] = await this.kv.pipeline([
      ["GET", `mk:item:${id}`],
      ["HGETALL", `mk:stats:${id}`],
    ]);
    if (typeof raw !== "string") throw new MarketError(404, "없는 배치도예요");
    return { s: JSON.parse(raw) as Stored, st: stats(hashObj(st)) };
  }

  private out(s: Stored, st: Stats): MarketItem {
    return { id: s.id, v: s.v, name: s.name, author: s.author, mode: s.mode, parts: s.parts, price: s.price, likes: st.likes, sales: st.sales, at: s.at };
  }

  invalidate() {
    this.cache = null;
  }

  // ───────── 목록 (30초 캐시) ─────────

  private async all(): Promise<{ s: Stored; st: Stats }[]> {
    const now = Date.now();
    if (this.cache && now - this.cache.at < this.opts.cacheMs) return this.cache.list;
    const ids = ((await this.kv.cmd(["SMEMBERS", "mk:live"])) as string[]) ?? [];
    const res = await this.kv.pipeline(ids.flatMap((id) => [["GET", `mk:item:${id}`], ["HGETALL", `mk:stats:${id}`]]));
    const list: { s: Stored; st: Stats }[] = [];
    for (let i = 0; i < ids.length; i++) {
      const raw = res[i * 2];
      if (typeof raw !== "string") continue;
      const st = stats(hashObj(res[i * 2 + 1]));
      if (st.hidden || st.unlisted) continue;
      list.push({ s: JSON.parse(raw) as Stored, st });
    }
    this.cache = { at: now, list };
    return list;
  }

  async list(q: { sort?: unknown; mode?: unknown; offset?: unknown; pid?: unknown }): Promise<{ items: MarketItem[]; more: boolean; total: number }> {
    const sort: MarketSort = q.sort === "new" || q.sort === "cheap" ? q.sort : "hot";
    const mode = q.mode === "survival" || q.mode === "adventure" ? q.mode : "";
    const offset = Math.max(0, Math.min(10_000, Math.floor(Number(q.offset) || 0)));
    let list = await this.all();
    if (mode) list = list.filter((e) => e.s.mode === mode);
    const hot = (e: { st: Stats }) => e.st.likes + e.st.sales;
    list = [...list].sort((a, b) => {
      if (sort === "new") return b.s.at - a.s.at;
      if (sort === "cheap") return a.s.price - b.s.price || hot(b) - hot(a) || b.s.at - a.s.at;
      return hot(b) - hot(a) || b.s.at - a.s.at;
    });
    const page = list.slice(offset, offset + MARKET_PAGE);
    const items = page.map((e) => this.out(e.s, e.st));
    const pid = typeof q.pid === "string" && PID_RE.test(q.pid) ? q.pid : "";
    if (pid && items.length) {
      const [owned, liked, reported] = (await this.kv.pipeline([
        ["SMEMBERS", `mk:owned:${pid}`],
        ["SMEMBERS", `mk:liked:${pid}`],
        ["SMEMBERS", `mk:reported:${pid}`],
      ])) as string[][];
      const o = new Set(owned ?? []);
      const l = new Set(liked ?? []);
      const r = new Set(reported ?? []);
      items.forEach((it, i) => {
        it.mine = page[i].s.pid === pid;
        it.owned = o.has(it.id);
        it.liked = l.has(it.id);
        it.reported = r.has(it.id);
      });
    }
    return { items, more: offset + MARKET_PAGE < list.length, total: list.length };
  }

  // ───────── 올리기 ─────────

  async upload(b: { pid?: unknown; key?: unknown; nick?: unknown; bp?: unknown; price?: unknown }): Promise<{ id: string }> {
    const pid = await this.auth(b.pid, b.key);
    const bp = validateCustom(b.bp);
    if (!bp) throw new MarketError(400, "배치도가 올바르지 않아요 (건물 종류·좌표·개수·버전)");
    if (bp.parts.length < MARKET_MIN_PARTS) throw new MarketError(400, `건물이 ${MARKET_MIN_PARTS}개 이상이어야 올릴 수 있어요`);
    if (!isMarketPrice(b.price)) throw new MarketError(400, `가격은 ${MARKET_PRICE_MIN}~${MARKET_PRICE_MAX} 사이 정수로 정해 주세요`);
    const nick = sanitizeName(b.nick) || "이름 없음";
    if (hasBadWord(bp.name)) throw new MarketError(400, "배치도 이름에 쓸 수 없는 말이 있어요");
    if (hasBadWord(nick)) throw new MarketError(400, "닉네임에 쓸 수 없는 말이 있어요");
    const hash = shapeHash(bp.parts);
    if (PRESET_HASHES.has(hash)) throw new MarketError(409, "추천 배치도와 같은 모양은 올릴 수 없어요");
    const [count, boughtSame] = (await this.kv.pipeline([
      ["SCARD", `mk:user:${pid}`],
      ["SISMEMBER", `mk:ownhash:${pid}`, hash],
    ])) as number[];
    if (boughtSame) throw new MarketError(409, "장터에서 산 배치도는 다시 올릴 수 없어요");
    if (count >= MARKET_MAX_PER_USER) throw new MarketError(409, `장터에는 한 사람당 ${MARKET_MAX_PER_USER}개까지 올릴 수 있어요 (내 장터에서 내리고 올리세요)`);
    const taken = await this.kv.cmd(["GET", `mk:hash:${hash}`]);
    if (taken) throw new MarketError(409, "똑같은 모양의 배치도가 이미 장터에 있어요 (돌리거나 뒤집은 것도 같은 것으로 봐요)");
    await this.rate("upload", pid);
    const id = crypto.randomBytes(8).toString("hex").slice(0, 12).replace(/[^a-z0-9]/g, "a");
    const gate = await this.kv.cmd(["SET", `mk:hash:${hash}`, id, "NX"]);
    if (gate !== "OK") {
      await this.kv.cmd(["DEL", `mk:rl:upload:${pid}`]);
      throw new MarketError(409, "똑같은 모양의 배치도가 이미 장터에 있어요 (돌리거나 뒤집은 것도 같은 것으로 봐요)");
    }
    const s: Stored = { ...bp, id, author: nick, pid, price: b.price, hash, at: Date.now() };
    await this.kv.multi([
      ["SET", `mk:item:${id}`, JSON.stringify(s)],
      ["HSET", `mk:stats:${id}`, "likes", 0, "sales", 0, "earned", 0, "reports", 0, "hidden", 0, "unlisted", 0],
      ["SADD", "mk:live", id],
      ["SADD", `mk:user:${pid}`, id],
      ["SADD", `mk:userall:${pid}`, id],
    ]);
    this.invalidate();
    return { id };
  }

  // ───────── 사기 ─────────

  /**
   * 사기 (무료는 받기). 결제는 "mk:owned:<pid> 에 처음 들어갔을 때" 한 번만 → 여러 번 눌러도 한 번만 결제.
   * 환생 포인트는 브라우저에 있어서, 서버는 "얼마를 빼야 하는지(charged)"를 알려 주고 화면이 그만큼 뺌.
   */
  async buy(b: { pid?: unknown; key?: unknown; id?: unknown; have?: unknown }): Promise<{ charged: number; already: boolean; item: MarketItem }> {
    const pid = await this.auth(b.pid, b.key);
    const { s, st } = await this.item(b.id);
    if (s.pid === pid) throw new MarketError(400, "내 배치도는 살 수 없어요");
    const owned = await this.kv.cmd(["SISMEMBER", `mk:owned:${pid}`, s.id]);
    if (owned) return { charged: 0, already: true, item: this.out(s, st) };
    if (st.hidden || st.unlisted) throw new MarketError(410, "장터에서 내려간 배치도예요");
    const have = Number(b.have);
    if (!Number.isFinite(have) || have < s.price) throw new MarketError(400, "환생 포인트가 모자라요");
    await this.rate("buy", pid);
    const first = await this.kv.cmd(["SADD", `mk:owned:${pid}`, s.id]);
    if (first !== 1) return { charged: 0, already: true, item: this.out(s, st) };
    const ops: (string | number)[][] = [
      ["HINCRBY", `mk:stats:${s.id}`, "sales", 1],
      ["SADD", `mk:ownhash:${pid}`, s.hash],
    ];
    if (s.price > 0) {
      ops.push(["HINCRBY", `mk:stats:${s.id}`, "earned", s.price]);
      ops.push(["INCRBY", `mk:pending:${s.pid}`, s.price]);
    }
    await this.kv.multi(ops);
    return { charged: s.price, already: false, item: this.out(s, { ...st, sales: st.sales + 1 }) };
  }

  // ───────── 평가 · 신고 ─────────

  async like(b: { pid?: unknown; key?: unknown; id?: unknown }): Promise<{ likes: number }> {
    const pid = await this.auth(b.pid, b.key);
    const { s, st } = await this.item(b.id);
    if (!(await this.kv.cmd(["SISMEMBER", `mk:owned:${pid}`, s.id]))) throw new MarketError(403, "산 사람(무료는 받은 사람)만 👍을 누를 수 있어요");
    await this.rate("like", pid);
    const first = await this.kv.cmd(["SADD", `mk:liked:${pid}`, s.id]);
    if (first !== 1) return { likes: st.likes };
    const likes = Number(await this.kv.cmd(["HINCRBY", `mk:stats:${s.id}`, "likes", 1]));
    return { likes };
  }

  async report(b: { pid?: unknown; key?: unknown; id?: unknown; reason?: unknown; note?: unknown }): Promise<{ hidden: boolean }> {
    const pid = await this.auth(b.pid, b.key);
    if (typeof b.reason !== "string" || !(b.reason in MARKET_REASONS)) throw new MarketError(400, "신고 이유를 골라 주세요");
    // 71단계: "기타"는 사유(100자 · 나쁜 말 필터)가 있어야 함
    const note = b.reason === "etc" ? String(b.note ?? "").trim() : "";
    if (b.reason === "etc") {
      const why = reportNoteProblem(b.note, hasBadWord);
      if (why) throw new MarketError(400, why);
    }
    const { s, st } = await this.item(b.id);
    if (s.pid === pid) throw new MarketError(400, "내 배치도는 신고할 수 없어요");
    await this.rate("report", pid);
    const first = await this.kv.cmd(["SADD", `mk:reported:${pid}`, s.id]);
    if (first !== 1) return { hidden: st.hidden };
    if (note) await this.kv.cmd(["HSET", `mk:rnotes:${s.id}`, pid, note]);
    const n = Number(await this.kv.cmd(["HINCRBY", `mk:stats:${s.id}`, "reports", 1]));
    if (n >= MARKET_REPORT_HIDE && !st.hidden) {
      // 숨겨도 모양 자리(mk:hash)는 그대로 → 같은 모양을 다시 올리지 못함
      await this.kv.multi([
        ["HSET", `mk:stats:${s.id}`, "hidden", 1],
        ["SREM", "mk:live", s.id],
        ["SREM", `mk:user:${s.pid}`, s.id],
      ]);
      this.invalidate();
      return { hidden: true };
    }
    return { hidden: st.hidden };
  }

  // ───────── 내 장터 ─────────

  async mine(b: { pid?: unknown; key?: unknown }): Promise<{ items: MarketMineItem[]; pending: number }> {
    const pid = await this.auth(b.pid, b.key);
    const [ids, pending] = (await this.kv.pipeline([
      ["SMEMBERS", `mk:userall:${pid}`],
      ["GET", `mk:pending:${pid}`],
    ])) as [string[], string | null];
    const res = await this.kv.pipeline((ids ?? []).flatMap((id) => [["GET", `mk:item:${id}`], ["HGETALL", `mk:stats:${id}`], ["HGETALL", `mk:rnotes:${id}`]]));
    const items: MarketMineItem[] = [];
    (ids ?? []).forEach((_, i) => {
      const raw = res[i * 3];
      if (typeof raw !== "string") return;
      const st = stats(hashObj(res[i * 3 + 1]));
      if (st.unlisted) return;
      const s = JSON.parse(raw) as Stored;
      // 71단계: "기타" 신고 사유 (누가 썼는지는 빼고 글만)
      const notes = Object.values(hashObj(res[i * 3 + 2])).slice(0, 10);
      items.push({ ...this.out(s, st), mine: true, earned: st.earned, reports: st.reports, hidden: st.hidden, ...(notes.length ? { notes } : {}) });
    });
    items.sort((a, b) => b.at - a.at);
    return { items, pending: Number(pending ?? 0) || 0 };
  }

  async unlist(b: { pid?: unknown; key?: unknown; id?: unknown }): Promise<{ ok: true }> {
    const pid = await this.auth(b.pid, b.key);
    const { s } = await this.item(b.id);
    if (s.pid !== pid) throw new MarketError(403, "내가 올린 배치도만 내릴 수 있어요");
    const cur = await this.kv.cmd(["GET", `mk:hash:${s.hash}`]);
    const ops: (string | number)[][] = [
      ["HSET", `mk:stats:${s.id}`, "unlisted", 1],
      ["SREM", "mk:live", s.id],
      ["SREM", `mk:user:${pid}`, s.id],
    ];
    if (cur === s.id) ops.push(["DEL", `mk:hash:${s.hash}`]);
    await this.kv.multi(ops);
    this.invalidate();
    return { ok: true };
  }

  /** 받을 포인트를 한 번에 받기 (GETDEL → 두 번 받지 않음) */
  async claim(b: { pid?: unknown; key?: unknown }): Promise<{ points: number }> {
    const pid = await this.auth(b.pid, b.key);
    const v = await this.kv.cmd(["GETDEL", `mk:pending:${pid}`]);
    return { points: Math.max(0, Number(v ?? 0) || 0) };
  }
}
