// 53단계: 무한 생존 최고 기록 (버틴 무한 일수) — 혼자 / 함께 따로, 이 브라우저에 저장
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
