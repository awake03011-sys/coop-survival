/**
 * 71단계: 내 배치도 순서 (서버에 사람 id 별로 저장).
 * 배치도 자체는 브라우저에 있고, 서버에는 "1번·2번… 순서"(열쇠 목록)만 둔다.
 * 열쇠: 내가 만든 것 = 저장 id, 산 것 = "m:" + 장터 id (다른 기기에서 다시 받아도 같은 열쇠)
 */
export const BP_ORDER = {
  /** 순서에 담는 최대 수 (만든 것 10 + 산 것 300 + 여유) */
  max: 320,
  /** 열쇠 하나 최대 길이 */
  keyMax: 48,
  /** 옮긴 뒤 서버에 보내기까지 기다림 (ms) */
  saveDelayMs: 400,
} as const;

const KEY_RE = /^[A-Za-z0-9:_-]{1,48}$/;

/** 화면에서 온 순서 검사 · 정리 (중복·이상한 열쇠는 빼고 최대 수까지) */
export function cleanBpOrder(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const k of raw) {
    if (typeof k !== "string" || !KEY_RE.test(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(k);
    if (out.length >= BP_ORDER.max) break;
  }
  return out;
}

/** 순서대로 늘어놓기: 순서에 있는 것 먼저 (그 차례로), 없는 것은 원래 차례대로 뒤에 */
export function applyBpOrder<T>(list: readonly T[], order: readonly string[], keyOf: (e: T) => string): T[] {
  const rank = new Map(order.map((k, i) => [k, i] as const));
  return list
    .map((e, i) => ({ e, i, r: rank.get(keyOf(e)) }))
    .sort((a, b) => (a.r ?? Infinity) - (b.r ?? Infinity) || a.i - b.i)
    .map((x) => x.e);
}
