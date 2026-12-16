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
/** 41단계: 두 번째 숨은 친구 (같은 모양, 다른 값) */
const W2 = "027a42be9bf8cb332f0c6946bdc5bf8e6b51333a17";
/** 42단계: 세 번째 숨은 친구 (첫 단계만, 둘째 단계 없음) */
const W3 = "161c76645546a9a887";
/** 43단계: 네 번째 숨은 친구 (첫 단계만) */
const W4 = "7c4c4aa0978efbdc2d";

function decode(hex: string, seed: number, step: number): WhisperRule {
  let s = "";
  for (let i = 0; i < hex.length / 2; i++) s += String.fromCharCode(parseInt(hex.slice(i * 2, i * 2 + 2), 16) ^ ((seed + i * step) & 255));
  const [a, b, c, d] = s.split(".");
  return { taps: Number(a), tapMs: Number(b), nextMs: Number(c), steps: d.split("") as WhisperStep[] };
}

let cached: WhisperRule | undefined;
let cached2: WhisperRule | undefined;
let cached3: WhisperRule | undefined;
let cached4: WhisperRule | undefined;

export function whisper(): WhisperRule {
  return (cached ??= decode(W, 0x5a, 13));
}

/** 41단계: 두 번째 숨은 친구 규칙 */
export function whisper2(): WhisperRule {
  return (cached2 ??= decode(W2, 0x37, 29));
}

/** 42단계: 세 번째 숨은 친구 규칙 (steps 는 비어 있음) */
export function whisper3(): WhisperRule {
  return (cached3 ??= decode(W3, 0x21, 17));
}

/** 43단계: 네 번째 숨은 친구 규칙 */
export function whisper4(): WhisperRule {
  return (cached4 ??= decode(W4, 0x4b, 23));
}

/** 화면 스와이프로 인정하는 최소 거리 (px) */
export const WHISPER_SWIPE_PX = 40;
