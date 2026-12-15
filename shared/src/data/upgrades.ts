// 9단계: 방어 건물 업그레이드 (벽·문·함정·포탑). 숫자만 바꿔서 조정한다.

import { BuildingKind, BUILDINGS } from "./buildings";
import type { ResourceType, Stock } from "./resources";

export const UPGRADE_MAX_LEVEL = 5;

/**
 * 레벨별 배율 (index 0 = 1레벨 = 기본).
 * hp: 최대 체력 / damage: 포탑·함정·가시·화염 피해 / range: 포탑·화염 사거리
 */
export const UPGRADE_LEVELS: { hp: number; damage: number; range: number }[] = [
  { hp: 1, damage: 1, range: 1 },
  { hp: 1.5, damage: 1.3, range: 1.08 },
  { hp: 2.2, damage: 1.7, range: 1.16 },
  { hp: 3.1, damage: 2.2, range: 1.25 },
  { hp: 4.3, damage: 2.8, range: 1.35 },
];

/** 36단계: 건물 방어력 (받는 피해에서 빼는 값, 최소 1은 들어감) = 레벨마다 armorPerLevel (1레벨은 0) */
export const BUILDING_ARMOR = { perLevel: 2 };
export function buildingArmor(level: number): number {
  return Math.max(0, Math.min(UPGRADE_MAX_LEVEL, level || 1) - 1) * BUILDING_ARMOR.perLevel;
}

/**
 * n레벨 → n+1레벨 비용 = 건물 원래 비용 × costMul[n-1] + extra[n-1] (상위 레벨은 상위 재료).
 * index 0 = 1→2, 3 = 4→5
 */
export const UPGRADE_COST: { costMul: number; extra: Partial<Stock> }[] = [
  { costMul: 1, extra: {} },
  { costMul: 2, extra: { iron: 4 } },
  { costMul: 4, extra: { iron: 6, gold: 3 } },
  { costMul: 8, extra: { gold: 6, crystal: 4 } },
];

/** 업그레이드할 수 있는 건물: 벽·문(방어) + 함정·포탑 */
export function canUpgrade(kind: string): kind is BuildingKind {
  const def = BUILDINGS[kind as BuildingKind];
  return !!def && (def.category === "defense" || def.category === "trap");
}

export function levelStats(level: number) {
  return UPGRADE_LEVELS[Math.max(1, Math.min(UPGRADE_MAX_LEVEL, level)) - 1];
}

/** level → level+1 비용 (최고 레벨이거나 업그레이드 불가면 null) */
export function upgradeCost(kind: string, level: number): Partial<Stock> | null {
  if (!canUpgrade(kind) || level < 1 || level >= UPGRADE_MAX_LEVEL) return null;
  const step = UPGRADE_COST[level - 1];
  const cost: Partial<Stock> = {};
  for (const [id, amount] of Object.entries(BUILDINGS[kind].cost) as [ResourceType, number][]) {
    cost[id] = Math.ceil(amount * step.costMul);
  }
  for (const [id, amount] of Object.entries(step.extra) as [ResourceType, number][]) {
    cost[id] = (cost[id] ?? 0) + amount;
  }
  return cost;
}
