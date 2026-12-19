import { NAME_RANKS, isNameRank } from "../../../shared/src/data/nameRank";
// 53단계: 무한 생존 최고 기록 (버틴 무한 일수) — 혼자 / 함께 따로, 이 브라우저에 저장
// 54단계: 서버에도 사람 id 로 저장 (환생 보상·타이틀에서 받아 와 더 큰 값으로 합침)
const KEY = "coop-survival.endlessBest";

export interface EndlessBest {
  solo: number;
  team: number;
}

export function loadEndlessBest(): EndlessBest {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<EndlessBest>;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    return { solo: n(raw.solo), team: n(raw.team) };
  } catch {
    return { solo: 0, team: 0 };
  }
}

/** 기록 갱신 (더 길 때만). 새 기록이면 true */
export function recordEndless(days: number, humans: number): boolean {
  const best = loadEndlessBest();
  const key: keyof EndlessBest = humans > 1 ? "team" : "solo";
  if (days <= best[key]) return false;
  best[key] = Math.floor(days);
  try {
    localStorage.setItem(KEY, JSON.stringify(best));
  } catch {
    /* 무시 */
  }
  return true;
}

/** "♾️ 무한 최고 기록 · 혼자 n일 · 함께 m일" (기록이 없으면 빈 글) */
export function endlessBestText(): string {
  const b = loadEndlessBest();
  if (!b.solo && !b.team) return "";
  return `♾️ 무한 최고 기록 · 혼자 ${b.solo}일 · 함께 ${b.team}일`;
}

/** 54단계: 서버에 저장된 최고 기록과 합침 (더 큰 쪽) */
export function mergeEndlessBest(server: Partial<EndlessBest> | null | undefined): EndlessBest {
  const b = loadEndlessBest();
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const next = { solo: Math.max(b.solo, n(server?.solo)), team: Math.max(b.team, n(server?.team)) };
  if (next.solo !== b.solo || next.team !== b.team) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* 무시 */
    }
  }
  return next;
}

/** 54단계: 서버에서 내 최고 기록 받아 오기 (사람 id) — 실패하면 이 브라우저 기록 그대로 */
export async function fetchEndlessBest(base: string, pid: string): Promise<EndlessBest> {
  try {
    const res = await fetch(`${base}/api/endless/best?pid=${encodeURIComponent(pid)}`);
    if (!res.ok) return loadEndlessBest();
    const body = (await res.json()) as Partial<EndlessBest> & { sky?: Partial<SkyRecordLocal> | null; rank?: unknown };
    saveSkyRecord(body.sky);
    saveNameRank(body.rank);
    return mergeEndlessBest(body);
  } catch {
    return loadEndlessBest();
  }
}

// ───────────────────────── 56단계: 히든 보스 기록 (서버 사람 id 기록을 이 브라우저에도) ─────────────────────────
const SKY_KEY = "coop-survival.skyRecord";

export interface SkyRecordLocal {
  wins: number;
  firstAt: number;
  firstDay: number;
}

export function loadSkyRecord(): SkyRecordLocal | null {
  try {
    const r = JSON.parse(localStorage.getItem(SKY_KEY) ?? "null") as Partial<SkyRecordLocal> | null;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    return r && n(r.wins) > 0 ? { wins: n(r.wins), firstAt: n(r.firstAt), firstDay: n(r.firstDay) } : null;
  } catch {
    return null;
  }
}

export function saveSkyRecord(r: Partial<SkyRecordLocal> | null | undefined) {
  if (!r || !(Number(r.wins) > 0)) return;
  const prev = loadSkyRecord();
  const next = { wins: Math.max(prev?.wins ?? 0, Math.floor(Number(r.wins))), firstAt: prev?.firstAt || Math.floor(Number(r.firstAt) || 0), firstDay: prev?.firstDay || Math.floor(Number(r.firstDay) || 0) };
  try {
    localStorage.setItem(SKY_KEY, JSON.stringify(next));
  } catch {
    /* 무시 */
  }
}

/** "🌌 별빛 용을 물리친 날 · 2026.12.17 (무한 30일째) · 1번" (기록이 없으면 빈 글) */
export function skyRecordText(): string {
  const r = loadSkyRecord();
  if (!r) return "";
  const d = r.firstAt ? new Date(r.firstAt) : null;
  const day = d ? `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}` : "";
  return `🌌 별빛 용을 물리친 날 · ${day}${r.firstDay ? ` (무한 ${r.firstDay}일째)` : ""} · ${r.wins}번`;
}

// ───────────────────────── 71단계: 이름 색 칭호 (서버 사람 id 기록을 이 브라우저에도) ─────────────────────────
const RANK_KEY = "coop-survival.nameRank";

export function loadNameRank(): number {
  const n = Number(localStorage.getItem(RANK_KEY) ?? 0);
  return isNameRank(n) ? n : 0;
}

export function saveNameRank(v: unknown) {
  if (!isNameRank(v)) return;
  try {
    localStorage.setItem(RANK_KEY, String(v));
  } catch {
    /* 무시 */
  }
}

/** "🏷️ 내 이름 색: 하늘색 이름 (무한 모드 들어가기)" (없으면 빈 글) */
export function nameRankText(): string {
  const r = loadNameRank();
  if (!r) return "";
  const d = NAME_RANKS[r];
  return `🏷️ 내 이름 색: ${d.name} (${d.how})`;
}
