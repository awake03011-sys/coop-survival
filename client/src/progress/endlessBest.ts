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
    return mergeEndlessBest((await res.json()) as Partial<EndlessBest>);
  } catch {
    return loadEndlessBest();
  }
}
