/**
 * 36단계: 배고픔 (사람만, 봇은 없음)
 * - 최대 100, 시간이 지나면 줄고 회복식을 먹으면 참
 * - 20 이하: 화면 위 노란 알림 "🍙 배가 고파요! 뭔가 먹어요" (빨간색·깜박임 없음) + 체력바 옆 🍙
 * - 0: 체력이 천천히 닳음 (starveEveryMs 마다 starveDamage). 아이 친화로 체력 1 까지만 (죽지 않음)
 * 수치는 여기서 조정합니다.
 */
import type { GameDifficulty } from "./difficulty";

export const HUNGER = {
  max: 100,
  /** 이 값 이하면 알림 · 🍙 아이콘 */
  alertAt: 20,
  /** 회복식 하나로 차는 양 */
  mealFill: 45,
  /** 배고픔 0일 때 체력이 닳는 간격 (ms) · 양 · 최소 체력 */
  starveEveryMs: 3000,
  starveDamage: 1,
  starveMinHp: 1,
  /** 1분(게임 시간)마다 줄어드는 양 — 쉬움은 아주 느리게 (100 → 0 까지: 쉬움 100분 · 보통 40분 · 어려움 30분 · 악몽 25분) */
  perMinute: { easy: 1, normal: 2.5, hard: 3.3, nightmare: 4 } as Record<GameDifficulty, number>,
};

export function hungerPerMinute(difficulty: string): number {
  return HUNGER.perMinute[difficulty as GameDifficulty] ?? HUNGER.perMinute.normal;
}
