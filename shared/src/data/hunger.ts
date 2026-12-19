/**
 * 36단계: 배고픔 (사람만, 봇은 없음)
 * - 최대 100, 시간이 지나면 줄고 회복식을 먹으면 참
 * - 20 이하: 화면 위 노란 알림 "🍙 배가 고파요! 뭔가 먹어요" (빨간색·깜박임 없음) + 체력바 옆 🍙
 * - 37단계: 체력바 바로 아래 🍙 배고픔 바 (주황빛 노랑, 20 이하면 조금 진하게)
 * - 0: 체력이 천천히 닳음 (starveEveryMs 마다 starveDamage). 아이 친화로 체력 1 까지만 (죽지 않음)
 * 수치는 여기서 조정합니다.
 */
import type { GameDifficulty } from "./difficulty";

export const HUNGER = {
  max: 100,
  /** 이 값 이하면 알림 · 🍙 아이콘 · 배고픔 바 색이 조금 진해짐 */
  alertAt: 20,
  /** 배고픔 0일 때 체력이 닳는 간격 (ms) · 최소 체력 */
  starveEveryMs: 3000,
  starveMinHp: 1,
  /** 68단계: 배고픔 0일 때 starveEveryMs 마다 닳는 체력 (난이도별 · 소수는 모아서 깎음) */
  starveDamage: { easy: 0.5, normal: 1, hard: 1.5, nightmare: 2, hell: 3 } as Record<GameDifficulty, number>,
  /**
   * 37단계: 보통 난이도에서 100 → 20(경고) 까지 걸리는 시간 = 게임 날짜 (낮 + 밤 = 하루).
   * 하루 길이(DAY_MS + NIGHT_MS, 테스트에서는 DAY_SECONDS·NIGHT_SECONDS)가 바뀌어도 자동으로 맞음.
   */
  daysToAlert: 2,
  /** 55단계: 난이도별 배고픔이 주는 빠르기 (보통 ×1) */
  drainMul: { easy: 0.8, normal: 1, hard: 1.3, nightmare: 1.6, hell: 1.9 } as Record<GameDifficulty, number>,
  /** 37단계: 회복식 하나로 차는 양 = 대략 하루에 줄어드는 양 (아래 hungerMealFill) — 최소·최대 */
  mealFillMin: 20,
  mealFillMax: 80,
};

/** 하루에 줄어드는 배고픔 (보통 40 × 난이도 배율) */
export function hungerPerDay(difficulty: string): number {
  const mul = HUNGER.drainMul[difficulty as GameDifficulty] ?? 1;
  return ((HUNGER.max - HUNGER.alertAt) / HUNGER.daysToAlert) * mul;
}

/** 1ms 마다 줄어드는 배고픔 (dayLenMs = 낮 + 밤 길이) */
export function hungerPerMs(difficulty: string, dayLenMs: number): number {
  return hungerPerDay(difficulty) / Math.max(1, dayLenMs);
}

/** 회복식 하나로 차는 양 (대략 하루치: 쉬움 32 · 보통 40 · 어려움 52 · 악몽 64) */
export function hungerMealFill(difficulty: string): number {
  return Math.round(Math.max(HUNGER.mealFillMin, Math.min(HUNGER.mealFillMax, hungerPerDay(difficulty))));
}

/** 68단계: 배고픔 0일 때 starveEveryMs 마다 닳는 체력 (난이도별) */
export function starveDamage(difficulty: string): number {
  return HUNGER.starveDamage[difficulty as GameDifficulty] ?? HUNGER.starveDamage.normal;
}
