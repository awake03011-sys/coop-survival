/**
 * 55-15단계: 이어받기 코드 — 다른 기기에서 같은 사람(사람 id)으로 이어서 하기.
 * 코드 12글자 (ABCD-EFGH-JKLM), 헷갈리는 글자(0/O/1/I) 없음 → 32글자 × 12 = 60비트.
 * 코드는 비밀번호처럼: 서버에는 해시로만 저장 · [코드 보기]를 눌렀을 때만 보임.
 */
export const XFER = {
  alphabet: "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
  length: 12,
  group: 4,
  /** 틀린 코드는 1분에 5번까지 */
  wrongMax: 5,
  windowMs: 60_000,
  /** 서버에 맡기는 진행 상황 (환생 포인트 · 도감 · 업적) 최대 크기 */
  maxBlobBytes: 64 * 1024,
} as const;

/** 사람이 친 코드 → 비교용 (대문자 · 구분 기호·빈칸 빼기). 형식이 틀리면 "" */
export function normalizeXferCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const s = raw.toUpperCase().replace(/[\s-]/g, "");
  if (s.length !== XFER.length) return "";
  for (const ch of s) if (!XFER.alphabet.includes(ch)) return "";
  return s;
}

/** ABCDEFGHJKLM → ABCD-EFGH-JKLM */
export function formatXferCode(code: string): string {
  const parts: string[] = [];
  for (let i = 0; i < code.length; i += XFER.group) parts.push(code.slice(i, i + XFER.group));
  return parts.join("-");
}

/**
 * 두 기기 기록 합치기 — 큰 값이 이김 (숫자는 큰 쪽 · 목록은 합침 · 묶음은 안쪽까지 같은 규칙 · 글자는 a 를 둠).
 * 환생 진행(포인트·능력치·꾸미기)과 도감·업적 기록에 씀.
 */
export function mergeBigger(a: unknown, b: unknown): unknown {
  if (typeof a === "number" && typeof b === "number") return Math.max(a, b);
  if (Array.isArray(a) && Array.isArray(b)) {
    const out = [...a];
    for (const v of b) if (!out.some((x) => JSON.stringify(x) === JSON.stringify(v))) out.push(v);
    return out;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const out: Record<string, unknown> = { ...(b as Record<string, unknown>) };
    for (const [k, v] of Object.entries(a as Record<string, unknown>)) out[k] = k in out ? mergeBigger(v, out[k]) : v;
    return out;
  }
  if (typeof a === "string" && a === "" && typeof b === "string") return b;
  return a ?? b;
}
