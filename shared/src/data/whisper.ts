/**
 * 39-2단계: 숨은 친구 규칙 (값은 한곳, 간단한 인코딩으로 둠 — 화면·문서에 쓰지 않음)
 * 클라이언트 · 서버 · 테스트 모두 whisper() 로만 읽는다.
 */
export type WhisperStep = "u" | "d" | "l" | "r";

export interface WhisperRule {
  /** 첫 단계 횟수 */
  taps: number;
  /** 첫 단계를 끝내야 하는 시간 (ms) */
  tapMs: number;
  /** 첫 단계 뒤 둘째 단계를 끝내야 하는 시간 (ms) */
  nextMs: number;
  /** 둘째 단계 순서 */
  steps: WhisperStep[];
}

const W = "6d4947b1beab8684f2ffecd9d87665794e5b363d2c";

let cached: WhisperRule | undefined;

export function whisper(): WhisperRule {
  if (cached) return cached;
  let s = "";
  for (let i = 0; i < W.length / 2; i++) s += String.fromCharCode(parseInt(W.slice(i * 2, i * 2 + 2), 16) ^ ((0x5a + i * 13) & 255));
  const [a, b, c, d] = s.split(".");
  cached = { taps: Number(a), tapMs: Number(b), nextMs: Number(c), steps: d.split("") as WhisperStep[] };
  return cached;
}

/** 화면 스와이프로 인정하는 최소 거리 (px) */
export const WHISPER_SWIPE_PX = 40;
