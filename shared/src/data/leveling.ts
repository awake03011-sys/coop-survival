// ───────────────────────── 14단계: 판 안에서 레벨업 ─────────────────────────
// 환생(영구 성장)과 별개. 판이 끝나면(전멸·클리어·새 판) Lv1 로 돌아간다.
// - 경험치: 하루가 지나면(아침) 모두에게 / 몬스터를 잡으면 잡은 사람에게 / 채집·건설하면 그 사람에게
// - 레벨업할 때마다 능력 3개 중 1개를 고른다 (예전 "아침마다 능력 고르기" 대신)
// - 직업별 레벨업 보너스는 레벨마다 자동으로 쌓인다 (아래 CLASS_LEVEL_BONUS)

import type { ClassId } from "./classes";
import { MONSTERS, type MonsterKind } from "./difficulty";

export const LEVEL = {
  /** 최고 레벨 */
  max: 40,
  /** 아침이 오면 (하루 생존) 모두에게 */
  dayXp: 60,
  /** 채집 한 번 (자원을 한 번 칠 때마다) */
  gatherXp: 1,
  /**
   * 건물 짓기·업그레이드: 재료 값에 비례 (재료는 이미 채집으로 경험치를 줬으니 채집의 절반 이하로).
   * 벽 하나(재료 5) ≈ 2, 대포(재료 ~25) ≈ 10 (최대). 채집 20번(≈재료 25개)에 20, 건설 ≈ 재료 25개어치에 10 → 비슷하게 기여
   */
  buildXpPerCost: 0.4,
  buildXpMin: 1,
  buildXpMax: 10,
  /** 같은 자리·같은 건물을 철거하고 다시 지을 때 경험치를 안 주는 시간 */
  rebuildNoXpMs: 120_000,
  /** 보스(골렘·리치) 처치: 모두에게 */
  bossXp: 80,
  /** 수호자 처치: 모두에게 */
  guardianXp: 120,
  /** 엘리트 몬스터: 경험치 배율 */
  eliteMul: 3,
  /** 판 도중에 들어온 사람: 지난 날만큼 따라잡기 (최대 며칠) */
  catchUpDays: 5,
};

/** level → level+1 에 필요한 경험치 */
export function xpToNext(level: number): number {
  return 30 + 20 * (Math.max(1, level) - 1);
}

/** 건물 하나 짓기(또는 업그레이드) 경험치: 재료 개수에 비례, 1~10 */
export function buildXpFor(cost: Partial<Record<string, number>>): number {
  const total = Object.values(cost).reduce<number>((sum, n) => sum + (n ?? 0), 0);
  return Math.max(LEVEL.buildXpMin, Math.min(LEVEL.buildXpMax, Math.round(total * LEVEL.buildXpPerCost)));
}

/** 일반 몬스터 처치 경험치 (체력에 비례) */
export function killXp(kind: MonsterKind, elite: boolean): number {
  const base = Math.max(2, Math.round(MONSTERS[kind].hp / 12));
  return elite ? base * LEVEL.eliteMul : base;
}

export interface LevelBonus {
  /** 공격 피해 + */
  damage: number;
  /** 받는 피해 - (고정값, 최소 1은 받음) */
  flatArmor: number;
  /** 채집 한 번에 +개 */
  gatherFlat: number;
  /** 건설 비용 -비율 */
  buildCostCut: number;
  /** 반짝이 오라 회복량 + */
  auraHeal: number;
  /** 42단계: 액자 테두리 초당 피해 + */
  frameDps: number;
}

/** 직업별 레벨업 보너스: 레벨이 1 오를 때마다 더해지는 양 */
// prettier-ignore
export const CLASS_LEVEL_BONUS: Record<ClassId, { per: Partial<LevelBonus>; text: string }> = {
  warrior:  { per: { flatArmor: 1 },        text: "방어력 +1 (받는 피해 1 감소)" },
  hunter:   { per: { damage: 1 },           text: "공격력 +1" },
  builder:  { per: { buildCostCut: 0.01 },  text: "건설 비용 1% 감소" },
  gatherer: { per: { gatherFlat: 1 },       text: "채집량 +1" },
  unicorn:  { per: { auraHeal: 1 },         text: "오라 회복량 +1" },
  moonbunny: { per: { auraHeal: 1 },        text: "오라 회복량 +1" },
  boxcat:   { per: { flatArmor: 1 },        text: "방어력 +1 (받는 피해 1 감소)" },
  painter:  { per: { frameDps: 1 },         text: "액자 테두리 초당 피해 +1" },
  gentfox:  { per: { damage: 1 },           text: "공격력 +1" },
};

/** 건설 비용 감소 최대치 (레벨 보너스 + 능력 합) */
export const MAX_BUILD_COST_CUT = 0.5;

export function levelBonus(cls: string, level: number): LevelBonus {
  const n = Math.max(0, Math.min(LEVEL.max, level) - 1);
  const per = CLASS_LEVEL_BONUS[cls as ClassId]?.per ?? {};
  return {
    damage: (per.damage ?? 0) * n,
    flatArmor: (per.flatArmor ?? 0) * n,
    gatherFlat: (per.gatherFlat ?? 0) * n,
    buildCostCut: (per.buildCostCut ?? 0) * n,
    auraHeal: (per.auraHeal ?? 0) * n,
    frameDps: (per.frameDps ?? 0) * n,
  };
}

/**
 * 이 사람이 지을 때의 건설 비용 배율 = 직업 배율 × (1 - 레벨 보너스 - 능력 "알뜰 살림")
 * (클라이언트 건설 바 표시와 서버 계산이 같은 값을 써야 함)
 */
export function personalCostMul(classMul: number, cls: string, level: number, perkCut: number): number {
  const cut = Math.min(MAX_BUILD_COST_CUT, levelBonus(cls, level).buildCostCut + perkCut);
  return classMul * (1 - cut);
}
