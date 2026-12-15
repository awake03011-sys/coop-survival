// 36단계: 게임이 끝났을 때 받는 환생 포인트 — 숫자는 여기서 조정합니다.
//
// 예전 공식: 1 + 생존 일수 × 3 + (내가 직접 잡은 수 ÷ 3)
//   - 포탑·봇·함정·펫이 잡은 몬스터는 아무도 세지 않았음 → 혼자 하면 대부분 포탑·봇이 잡아서 점수가 아주 적었음
//   - 난이도(악몽)도 점수에 들어가지 않았음
//
// 지금 공식 (1인당):
//   (참가 1 + 생존 일수 × 3 + 처치 점수 + 보스 점수) × 난이도 배율 (+ 따라잡기 · 클리어 보너스)
//   처치 점수 = 팀 전체 처치(나 · 동료 · 포탑 · 봇 · 함정 · 펫) ÷ 인원 보정 ÷ 3
//   인원 보정 = 그 인원에서 밤 몬스터가 몇 배 나오나 (1명 1 · 2명 1.8 · 3명 2.4 · 4명 3.0, difficulty.ts 와 같은 표)
//   → 같은 난이도 · 같은 날짜면 혼자 해도 같이 할 때와 1인당 점수가 같아지고, 같이 할 때 점수는 예전보다 줄지 않음
import type { GameDifficulty } from "./difficulty";
import { DIFFICULTY } from "./difficulty";

export const REBIRTH_SCORE = {
  /** 참가 점수 */
  join: 1,
  /** 생존 하루마다 */
  perDay: 3,
  /** 처치 몇 마리마다 1점 (인원 보정 뒤) */
  killsPerPoint: 3,
  /** 보스(일반 보스 · 수호자) 한 마리마다 모두에게 */
  perBoss: 5,
  /** 난이도 배율 (같이 할 때 점수를 줄이지 않도록 쉬움·보통은 1) */
  difficultyMul: { easy: 1, normal: 1, hard: 1.2, nightmare: 1.4 } as Record<GameDifficulty, number>,
} as const;

/** 인원 보정: n명일 때 밤 몬스터가 혼자일 때의 몇 배인가 */
export function crowdMul(humans: number): number {
  const t = DIFFICULTY.players.countMul;
  const n = Math.max(1, Math.round(humans));
  return t[Math.min(n, t.length) - 1];
}

export interface RebirthScoreInput {
  survivedDays: number;
  /** 내가 직접 잡은 수 */
  myKills: number;
  /** 다른 사람들이 잡은 수 */
  mateKills: number;
  /** 포탑 · 봇 · 함정 · 펫 등 우리 팀 것이 잡은 수 */
  helperKills: number;
  /** 잡은 보스 수 */
  bosses: number;
  difficulty: GameDifficulty;
  /** 사람 수 (봇 제외) */
  humans: number;
}

export interface RebirthScore {
  dayPoints: number;
  killPoints: number;
  bossPoints: number;
  /** 인원 보정 (나누는 값) */
  crowd: number;
  /** 난이도 배율 */
  diffMul: number;
  /** 난이도 배율까지 곱한 기본 포인트 */
  base: number;
}

export function rebirthScore(i: RebirthScoreInput): RebirthScore {
  const S = REBIRTH_SCORE;
  const crowd = crowdMul(i.humans);
  const kills = Math.max(0, i.myKills) + Math.max(0, i.mateKills) + Math.max(0, i.helperKills);
  const dayPoints = Math.max(0, i.survivedDays) * S.perDay;
  const killPoints = Math.floor(kills / crowd / S.killsPerPoint);
  const bossPoints = Math.max(0, i.bosses) * S.perBoss;
  const diffMul = S.difficultyMul[i.difficulty] ?? 1;
  const base = Math.round((S.join + dayPoints + killPoints + bossPoints) * diffMul);
  return { dayPoints, killPoints, bossPoints, crowd, diffMul, base };
}
