import fs from "node:fs";
import path from "node:path";
import { endlessPoints } from "../../../shared/src/data/endless";
import { ACH_GATHER, type AchGatherRes, type AchStats, achProgress, emptyAchStats } from "../../../shared/src/data/achievements";
import { HIDDEN_KEYS, type HiddenKey } from "../../../shared/src/data/classes";
import { NAME_RANK_MAX } from "../../../shared/src/data/nameRank";

/**
 * 54단계: 무한 생존 점수 장부 (서버에서만 읽고 씀).
 *
 * - 판마다 고유 번호(runId). 판 기록: 끝났나 · 마지막으로 센 무한 날 · 사람(pid)마다 "쌓인 날 수"와 "이미 준 날 수"
 * - 사람 기록: 최고 무한 일수(혼자/함께) · 아직 다 못 받았을 수 있는 판 목록
 * - 하루가 지날 때(아침) 그 자리에 있던 사람마다 쌓인 날 +1 (같은 사람이 두 창이어도 사람 id 로 한 번)
 * - 줄 때는 "쌓인 날 − 이미 준 날" 만큼만 주고 이미 준 날을 올림 → 나갔다 들어오기 · 이어하기 · 두 창으로 두 번 못 받음
 * - 저장소는 판 저장(SaveStore)과 같은 곳: Upstash 설정이 있으면 Upstash, 없으면 SAVE_DIR/endless 폴더
 */

export interface EndlessPerson {
  /** 쌓인 무한 날 수 (이 사람이 있을 때 지난 아침 수) */
  earned: number;
  /** 이미 환생 점수로 준 날 수 */
  paid: number;
  /** 마지막으로 센 무한 날 (이어하기로 같은 날을 다시 세지 않게) */
  last: number;
  /** 손님이 "여기서 마치기"로 먼저 끝냄 → 이 판에서 더 쌓이지 않음 */
  closed?: boolean;
  /** 숨은 친구로 하고 있었나 (나중에 받을 때 +20%) */
  hidden?: boolean;
}

export interface EndlessRun {
  runId: string;
  /** 끝난 판 (모두 쓰러짐 / 방장이 여기서 마치기) — 다시 이어하거나 받을 수 없음 */
  ended: boolean;
  /** 마지막으로 센 무한 날 (이어하기로 이보다 예전 날로 못 돌아감) */
  day: number;
  /** 난이도 배율 */
  diffMul: number;
  /** 함께 한 사람 수 (최고 기록 혼자/함께) */
  humans: number;
  people: Record<string, EndlessPerson>;
}

export interface EndlessProfile {
  best: { solo: number; team: number };
  /** 아직 받을 점수가 남았을 수 있는 판 (최근 것만) */
  runs: string[];
  /** 56단계: 히든 보스를 이긴 기록 (처음 이긴 날 · 무한 n일째 · 이긴 수) — 없으면 아직 */
  sky?: SkyRecord;
  /** 56단계: 히든 보스 보상을 받은 "판:몇 번째" (같은 판 같은 등장은 한 번만) */
  skyPaid?: string[];
  /** 71단계: 이름 색 칭호 (1 헬 15일 · 2 무한 들어감 · 3 무한 10일 · 4 무한 100일 · 5 무한 200일) — 가장 높은 것 */
  rank?: number;
}

export interface SkyRecord {
  wins: number;
  /** 처음 이긴 때 (실제 시각 ms) · 무한 n일째 */
  firstAt: number;
  firstDay: number;
}

export interface EndlessPayout {
  runId: string;
  from: number;
  to: number;
  points: number;
  diffMul: number;
  hidden: boolean;
  humans: number;
  ended: boolean;
}

export interface JsonKv {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, ttlDays: number): Promise<void>;
}

const RUN_TTL_DAYS = 90;
// 71단계: 이름 색 칭호도 여기 있어서 "영구"로 (10년 · 쓸 때마다 다시 늘어남)
const PROFILE_TTL_DAYS = 3650;
/** 업적은 영구 — 오래 안 들어와도 2년은 남김 (들어올 때마다 다시 늘어남) */
const ACH_TTL_DAYS = 730;
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;

export class FileJsonKv implements JsonKv {
  constructor(private dir: string) {
    fs.mkdirSync(dir, { recursive: true });
  }
  private file(key: string) {
    const [kind, id] = key.split(":");
    if (!KEY_RE.test(kind) || !KEY_RE.test(id ?? "")) throw new Error("잘못된 키");
    return path.join(this.dir, `${kind}-${id}.json`);
  }
  async get(key: string) {
    try {
      return JSON.parse(await fs.promises.readFile(this.file(key), "utf8"));
    } catch {
      return null;
    }
  }
  async set(key: string, value: unknown) {
    const file = this.file(key);
    const tmp = `${file}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, JSON.stringify(value));
    await fs.promises.rename(tmp, file);
  }
}

export class UpstashJsonKv implements JsonKv {
  /** ns: 키 묶음 이름 (무한 장부 = endless · 55-15단계 이어받기 = link) */
  constructor(private url: string, private token: string, private prefix: string, private ns = "endless") {}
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
  async get(key: string) {
    const v = await this.cmd(["GET", `${this.prefix}:${this.ns}:${key}`]);
    return typeof v === "string" ? JSON.parse(v) : null;
  }
  async set(key: string, value: unknown, ttlDays: number) {
    await this.cmd(["SET", `${this.prefix}:${this.ns}:${key}`, JSON.stringify(value), "EX", ttlDays * 86_400]);
  }
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

function cleanRun(runId: string, raw: unknown): EndlessRun {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<EndlessRun>;
  const people: Record<string, EndlessPerson> = {};
  if (r.people && typeof r.people === "object") {
    for (const [pid, v] of Object.entries(r.people)) {
      if (!KEY_RE.test(pid) || !v || typeof v !== "object") continue;
      const p = v as Partial<EndlessPerson>;
      people[pid] = { earned: num(p.earned), paid: Math.min(num(p.paid), num(p.earned)), last: num(p.last), closed: p.closed === true, hidden: p.hidden === true };
    }
  }
  const diffMul = typeof r.diffMul === "number" && r.diffMul > 0 && r.diffMul < 10 ? r.diffMul : 1;
  return { runId, ended: r.ended === true, day: num(r.day), diffMul, humans: Math.max(1, num(r.humans)), people };
}

function cleanProfile(raw: unknown): EndlessProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<EndlessProfile>;
  const out: EndlessProfile = {
    best: { solo: num(r.best?.solo), team: num(r.best?.team) },
    runs: Array.isArray(r.runs) ? r.runs.filter((x): x is string => typeof x === "string" && KEY_RE.test(x)).slice(-20) : [],
  };
  if (r.sky && typeof r.sky === "object" && num(r.sky.wins) > 0) out.sky = { wins: num(r.sky.wins), firstAt: num(r.sky.firstAt), firstDay: num(r.sky.firstDay) };
  if (Array.isArray(r.skyPaid)) out.skyPaid = r.skyPaid.filter((x): x is string => typeof x === "string" && x.length <= 80).slice(-40);
  // 71단계: 이름 색 칭호 (가장 높은 것)
  const rank = Math.floor(num(r.rank));
  if (rank > 0) out.rank = Math.min(NAME_RANK_MAX, rank);
  return out;
}

/** 55-8단계: 업적 기록 (숨은 친구 해금) — 여러 판에 걸쳐 쌓임 */
function cleanAch(raw: unknown): AchStats {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<AchStats>;
  const out = emptyAchStats();
  out.skills = num(r.skills);
  out.kills = num(r.kills);
  out.endlessDays = num(r.endlessDays);
  for (const k of ACH_GATHER) out.gather[k] = num((r.gather as Record<string, unknown> | undefined)?.[k]);
  out.unlocked = Array.isArray(r.unlocked) ? HIDDEN_KEYS.filter((k) => (r.unlocked as unknown[]).includes(k)) : [];
  return out;
}
export type AchDelta = { skills?: number; kills?: number; endlessDays?: number; gather?: Partial<Record<AchGatherRes, number>> };

export class EndlessLedger {
  /** 한 서버 안에서 같은 기록을 동시에 고치지 않게 순서대로 */
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private kv: JsonKv, readonly kind: string) {}

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.chain.then(fn, fn);
    this.chain = next.catch(() => undefined);
    return next;
  }

  private async run(runId: string) {
    return cleanRun(runId, await this.kv.get(`run:${runId}`));
  }
  /** 55-8단계: 업적 기록 읽기 */
  getAch(pid: string): Promise<AchStats> {
    if (!KEY_RE.test(pid)) return Promise.resolve(emptyAchStats());
    return this.serial(async () => cleanAch(await this.kv.get(`ach:${pid}`)));
  }

  /** 55-8단계: 업적 기록 더하기 → 새로 해금된 숨은 친구 */
  addAch(pid: string, d: AchDelta): Promise<{ stats: AchStats; newly: HiddenKey[] }> {
    if (!KEY_RE.test(pid)) return Promise.resolve({ stats: emptyAchStats(), newly: [] });
    return this.serial(async () => {
      const s = cleanAch(await this.kv.get(`ach:${pid}`));
      const add = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(1e7, Math.floor(v)) : 0);
      s.skills += add(d.skills);
      s.kills += add(d.kills);
      s.endlessDays += add(d.endlessDays);
      for (const k of ACH_GATHER) s.gather[k] += add(d.gather?.[k]);
      const newly = HIDDEN_KEYS.filter((k) => !s.unlocked.includes(k) && achProgress(k, s).done);
      s.unlocked.push(...newly);
      await this.kv.set(`ach:${pid}`, s, ACH_TTL_DAYS);
      return { stats: s, newly };
    });
  }

  /** 55-15단계: 업적 기록 통째로 쓰기 (이어받기 합치기) */
  putAch(pid: string, s: AchStats): Promise<void> {
    if (!KEY_RE.test(pid)) return Promise.resolve();
    return this.serial(async () => this.kv.set(`ach:${pid}`, cleanAch(s), ACH_TTL_DAYS));
  }

  private async profile(pid: string) {
    return cleanProfile(await this.kv.get(`pid:${pid}`));
  }

  getRun(runId: string): Promise<EndlessRun | null> {
    if (!KEY_RE.test(runId)) return Promise.resolve(null);
    return this.serial(async () => {
      const raw = await this.kv.get(`run:${runId}`);
      return raw ? cleanRun(runId, raw) : null;
    });
  }

  getBest(pid: string): Promise<EndlessProfile["best"]> {
    if (!KEY_RE.test(pid)) return Promise.resolve({ solo: 0, team: 0 });
    return this.serial(async () => (await this.profile(pid)).best);
  }

  /**
   * 아침: 무한 n일째가 됨 → 지금 있는 사람(pid)마다 쌓인 날 +1.
   * 같은 날을 두 번 세지 않음 (이어하기로 예전 날로 돌아가도). 끝난 판·먼저 마친 사람은 안 셈.
   */
  dawn(runId: string, n: number, pids: { pid: string; hidden: boolean }[], diffMul: number, humans: number): Promise<EndlessRun> {
    return this.serial(async () => {
      const run = await this.run(runId);
      if (run.ended) return run;
      run.diffMul = diffMul;
      run.humans = Math.max(run.humans, humans);
      const seen = new Set<string>();
      const newPids: string[] = [];
      for (const { pid, hidden } of pids) {
        if (!KEY_RE.test(pid) || seen.has(pid)) continue;
        seen.add(pid);
        const p = (run.people[pid] ??= { earned: 0, paid: 0, last: 0 });
        if (p.closed || n <= p.last) continue;
        if (p.earned === p.paid) newPids.push(pid);
        p.earned++;
        p.last = n;
        p.hidden = hidden;
      }
      run.day = Math.max(run.day, n);
      await this.kv.set(`run:${runId}`, run, RUN_TTL_DAYS);
      // 사람 기록에 "받을 점수가 남은 판" 으로 적어 둠 (다음 접속 때 찾게)
      for (const pid of newPids) {
        const prof = await this.profile(pid);
        if (!prof.runs.includes(runId)) {
          prof.runs.push(runId);
          prof.runs = prof.runs.slice(-20);
          await this.kv.set(`pid:${pid}`, prof, PROFILE_TTL_DAYS);
        }
      }
      return run;
    });
  }

  /** 테스트용(디버그 endlessDay): 지금 있는 사람의 쌓인 날을 n 으로 (이미 받은 날보다 적게는 안 됨) */
  debugSetDay(runId: string, n: number, pids: string[], diffMul: number, humans: number): Promise<EndlessRun | null> {
    if (!KEY_RE.test(runId)) return Promise.resolve(null);
    return this.serial(async () => {
      const run = await this.run(runId);
      if (run.ended) return run;
      run.diffMul = diffMul;
      run.humans = Math.max(run.humans, humans);
      for (const pid of pids) {
        if (!KEY_RE.test(pid)) continue;
        const p = (run.people[pid] ??= { earned: 0, paid: 0, last: 0 });
        if (p.closed) continue;
        p.earned = Math.max(p.paid, n);
        p.last = n;
        const prof = await this.profile(pid);
        if (!prof.runs.includes(runId)) {
          prof.runs.push(runId);
          prof.runs = prof.runs.slice(-20);
          await this.kv.set(`pid:${pid}`, prof, PROFILE_TTL_DAYS);
        }
      }
      run.day = n;
      await this.kv.set(`run:${runId}`, run, RUN_TTL_DAYS);
      return run;
    });
  }

  /** 지금 들어온 사람의 판 기록 (화면 위 "쌓인 점수" 표시용) */
  person(runId: string, pid: string): Promise<EndlessPerson | null> {
    if (!KEY_RE.test(runId) || !KEY_RE.test(pid)) return Promise.resolve(null);
    return this.serial(async () => (await this.run(runId)).people[pid] ?? null);
  }

  /**
   * 한 사람에게 이 판에서 아직 안 준 점수를 줌 (이미 준 날을 올림).
   * opts.close: 손님이 먼저 마침 → 이 판에서 더 안 쌓임 · opts.end: 판 끝남 표시
   */
  payout(runId: string, pid: string, opts: { close?: boolean; hidden?: boolean } = {}): Promise<EndlessPayout | null> {
    if (!KEY_RE.test(runId) || !KEY_RE.test(pid)) return Promise.resolve(null);
    return this.serial(async () => {
      const run = await this.run(runId);
      const p = run.people[pid];
      if (!p) return null;
      if (opts.close) p.closed = true;
      if (opts.hidden !== undefined) p.hidden = opts.hidden;
      const from = p.paid;
      const to = p.earned;
      p.paid = to;
      await this.kv.set(`run:${runId}`, run, RUN_TTL_DAYS);
      await this.recordBest(pid, to, run.humans);
      if (to <= from) return null;
      const points = endlessPoints(to, run.diffMul) - endlessPoints(from, run.diffMul);
      return { runId, from, to, points, diffMul: run.diffMul, hidden: !!p.hidden, humans: run.humans, ended: run.ended };
    });
  }

  /** 판 끝남 (모두 쓰러짐 / 방장이 여기서 마치기) */
  end(runId: string): Promise<void> {
    if (!KEY_RE.test(runId)) return Promise.resolve();
    return this.serial(async () => {
      const run = await this.run(runId);
      run.ended = true;
      await this.kv.set(`run:${runId}`, run, RUN_TTL_DAYS);
    });
  }

  /** 다음 접속: 지금 판(skipRunId) 말고 받을 점수가 남은 판을 모두 줌 */
  async claimOthers(pid: string, skipRunId: string): Promise<EndlessPayout[]> {
    if (!KEY_RE.test(pid)) return [];
    const prof = await this.serial(() => this.profile(pid));
    const out: EndlessPayout[] = [];
    for (const runId of prof.runs) {
      if (runId === skipRunId) continue;
      const pay = await this.payout(runId, pid);
      if (pay) out.push(pay);
    }
    // 다 받은 판은 목록에서 뺌 (끝난 판만 — 아직 이어할 수 있는 판은 더 쌓일 수 있음)
    await this.serial(async () => {
      const p2 = await this.profile(pid);
      const keep: string[] = [];
      for (const runId of p2.runs) {
        const run = await this.run(runId);
        const me = run.people[pid];
        if (runId === skipRunId || !run.ended || (me && me.earned > me.paid)) keep.push(runId);
      }
      if (keep.length !== p2.runs.length) {
        p2.runs = keep;
        await this.kv.set(`pid:${pid}`, p2, PROFILE_TTL_DAYS);
      }
    });
    return out;
  }

  /** 71단계: 이름 색 칭호 (없으면 0) */
  getRank(pid: string): Promise<number> {
    if (!KEY_RE.test(pid)) return Promise.resolve(0);
    return this.serial(async () => (await this.profile(pid)).rank ?? 0);
  }

  /** 71단계: 칭호 올리기 (지금보다 높을 때만 저장). 바뀐 뒤의 칭호 */
  raiseRank(pid: string, rank: number): Promise<{ rank: number; up: boolean }> {
    if (!KEY_RE.test(pid) || !(rank >= 1 && rank <= NAME_RANK_MAX)) return Promise.resolve({ rank: 0, up: false });
    return this.serial(async () => {
      const prof = await this.profile(pid);
      const cur = prof.rank ?? 0;
      if (rank <= cur) return { rank: cur, up: false };
      prof.rank = Math.floor(rank);
      await this.kv.set(`pid:${pid}`, prof, PROFILE_TTL_DAYS);
      return { rank: prof.rank, up: true };
    });
  }

  /** 56단계: 히든 보스 기록 (없으면 null) */
  getSky(pid: string): Promise<SkyRecord | null> {
    if (!KEY_RE.test(pid)) return Promise.resolve(null);
    return this.serial(async () => (await this.profile(pid)).sky ?? null);
  }

  /**
   * 56단계: 히든 보스를 이김 — 같은 판(runId)의 같은 등장(cycle)은 사람마다 한 번만.
   * 처음이면 기록을 남김. 이미 받았으면 null
   */
  skyWin(runId: string, cycle: number, pid: string, day: number): Promise<{ record: SkyRecord; first: boolean } | null> {
    if (!KEY_RE.test(runId) || !KEY_RE.test(pid)) return Promise.resolve(null);
    return this.serial(async () => {
      const prof = await this.profile(pid);
      const key = `${runId}:${Math.max(1, Math.floor(cycle))}`;
      const paid = prof.skyPaid ?? [];
      if (paid.includes(key)) return null;
      paid.push(key);
      prof.skyPaid = paid.slice(-40);
      const first = !prof.sky;
      prof.sky = prof.sky ? { ...prof.sky, wins: prof.sky.wins + 1 } : { wins: 1, firstAt: Date.now(), firstDay: Math.max(0, Math.floor(day)) };
      await this.kv.set(`pid:${pid}`, prof, PROFILE_TTL_DAYS);
      return { record: prof.sky, first };
    });
  }

  /** 최고 무한 일수 (혼자/함께) — serial 안에서 부름 */
  private async recordBest(pid: string, days: number, humans: number) {
    if (days <= 0) return;
    const prof = await this.profile(pid);
    const key = humans > 1 ? "team" : "solo";
    if (days <= prof.best[key]) return;
    prof.best[key] = days;
    await this.kv.set(`pid:${pid}`, prof, PROFILE_TTL_DAYS);
  }
}

export function createEndlessLedger(): EndlessLedger {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return new EndlessLedger(new UpstashJsonKv(url, token, process.env.SAVE_PREFIX || "coop"), "upstash");
  return new EndlessLedger(new FileJsonKv(path.join(path.resolve(process.env.SAVE_DIR || "saves"), "endless")), "file");
}

export const endlessLedger = createEndlessLedger();

/** 55-15단계: 다른 저장 묶음 (같은 저장소 · 다른 이름) */
export function createJsonKv(ns: string): JsonKv {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return new UpstashJsonKv(url, token, process.env.SAVE_PREFIX || "coop", ns);
  return new FileJsonKv(path.join(path.resolve(process.env.SAVE_DIR || "saves"), ns));
}
