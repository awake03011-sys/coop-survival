/**
 * 55단계: 제단 체력 (생존 모드만)
 * - 몬스터는 제단을 1순위로 노리고, 가는 길 가까이에 사람(봇 포함)이 있으면 그 사람을 먼저 때림
 * - 제단 체력이 0 이 되면 패배 (모두 쓰러진 것과 같음)
 * - 아침마다 가득 차고, 날이 갈수록 최대 체력이 늘어남
 * 수치는 여기서 조정합니다.
 */
export const ALTAR_HP = {
  /** 1일차 최대 체력 */
  baseHp: 3000,
  /** 하루마다 늘어나는 최대 체력 */
  perDay: 250,
  /** 난이도별 최대 체력 배율 */
  difficultyMul: { easy: 1.5, normal: 1, hard: 0.85, nightmare: 0.7, hell: 0.6 } as Record<string, number>,
  /** 아침이 되면 다시 가득 */
  healAtDawn: true,
  /** 몬스터가 제단을 때리는 판정 반경 (px, 2×2 칸 제단) */
  radius: 30,
  /** 몬스터에서 이 거리 안에 사람(봇 포함)이 있으면 사람을 먼저 (px) */
  personNear: 5 * 32,
  /** "제단이 공격받아요" 알림 간격 (ms) */
  alertEveryMs: 1500,
  /** 체력 막대 색: 가득 = 초록 → 적음 = 노랑 (빨강은 쓰지 않음) */
  barFull: 0x6fd86f,
  barLow: 0xffd34a,
} as const;

/** 몬스터가 노리는 제단의 대상 id */
export const ALTAR_TARGET_ID = "altar";

/** 그 날의 제단 최대 체력 */
export function altarMaxHp(day: number, difficulty: string): number {
  const mul = ALTAR_HP.difficultyMul[difficulty] ?? 1;
  return Math.round((ALTAR_HP.baseHp + ALTAR_HP.perDay * Math.max(0, (day || 1) - 1)) * mul);
}
