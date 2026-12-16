// 53단계: 최종 보스 뒤 무한 생존 — 숫자는 여기서 조정합니다.
//
// 최종 보스(천둥 먹구름 왕)를 이기면 방장이 "계속하기"를 고를 수 있다.
// 계속하면 날짜가 이어지고 (무한 n일째), 하루마다 몹이 조금씩 세진다.
// - 몹 수: 클리어한 날의 수에서 늘리지 않음 (렉 방지)
// - 몹 체력·공격력: 무한 하루마다 + hpPerDay / dmgPerDay (예: 8%)
// - 5일마다: 강한 몹(정예) 비율 + eliteStep, 센 몹 종류 비중 × (1 + strongStep)
// - 10일마다: 예전 보스 하나가 무작위로 조금 더 세게 다시 나옴 (그날 보통 보스 대신)
// - 모두 쓰러지면 "무한 n일 버팀" 결과 · 무한 하루마다 환생 점수 pointsPerDay (× 난이도 배율)
import type { MonsterKind } from "./difficulty";

export const ENDLESS = {
  /** 무한 하루마다 몹 체력 + (0.08 = +8%) */
  hpPerDay: 0.08,
  /** 무한 하루마다 몹 공격력 + */
  dmgPerDay: 0.08,
  /** 이 날 수마다 강한 몹 비율을 올림 */
  stepEvery: 5,
  /** 단계마다 정예 확률 + (최대 eliteMax) */
  eliteStep: 0.05,
  eliteMax: 0.5,
  /** 단계마다 센 몹 종류 비중 × (1 + strongStep × 단계) */
  strongStep: 0.3,
  strongKinds: ["troll", "shield", "giant_bat", "shaman", "skeleton", "bomb_bat"] as MonsterKind[],
  /** 이 날 수마다 예전 보스가 다시 나옴 */
  bossEvery: 10,
  /** 다시 나오는 보스 후보 */
  bossPool: ["golem", "lich"] as const,
  /** 다시 나올 때마다 보스 체력·공격력 배율 + (1번째 ×1.15, 2번째 ×1.30 …) */
  bossStep: 0.15,
  /** 무한 하루마다 환생 점수 (× 난이도 배율, 1인당이라 혼자·함께 같음) */
  pointsPerDay: 6,
};

/** 무한 n일째 (0 = 무한 모드 아님). from = 최종 보스를 이긴 날 */
export function endlessDay(day: number, from: number): number {
  return from > 0 ? Math.max(0, day - from) : 0;
}

/** 무한 n일째의 몹 배율 */
export function endlessScale(n: number): { hp: number; dmg: number; step: number; elite: number; strong: number } {
  const d = Math.max(0, n);
  const step = Math.floor(d / ENDLESS.stepEvery);
  return {
    hp: 1 + ENDLESS.hpPerDay * d,
    dmg: 1 + ENDLESS.dmgPerDay * d,
    step,
    elite: ENDLESS.eliteStep * step,
    strong: 1 + ENDLESS.strongStep * step,
  };
}

/** 무한 n일째 밤에 다시 나오는 보스의 배율 (없으면 0) */
export function endlessBossMul(n: number): number {
  if (n <= 0 || n % ENDLESS.bossEvery !== 0) return 0;
  return 1 + ENDLESS.bossStep * (n / ENDLESS.bossEvery);
}

/** 무한 n일 버틴 환생 점수 */
export function endlessPoints(n: number, diffMul: number): number {
  return Math.round(Math.max(0, n) * ENDLESS.pointsPerDay * diffMul);
}
