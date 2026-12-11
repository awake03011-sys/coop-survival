// 환생(영구 성장) 규칙. 클라이언트(상점 화면/예측)와 서버(적용/검증)가 함께 쓴다.

import { BUILDINGS, BuildingKind, PLAYER_DAMAGE, PLAYER_MAX_HP, PLAYER_SPEED, ResourceType, Stock } from "./constants";

export type StatId = "hp" | "speed" | "damage" | "gather" | "discount" | "startRes";

export interface StatDef {
  name: string;
  icon: string;
  maxLevel: number;
  /** 다음 레벨 비용 = baseCost × (현재 레벨 + 1) */
  baseCost: number;
  /** 효과 이름 (예: "최대 체력") */
  effect: string;
  /** 레벨에 따른 효과 값 (예: "110") */
  value(level: number): string;
}

/** 순서가 곧 네트워크 동기화 순서(ArraySchema 인덱스)이므로 바꾸지 말고 뒤에만 추가할 것 */
export const STAT_IDS: StatId[] = ["hp", "speed", "damage", "gather", "discount", "startRes"];

export const STATS: Record<StatId, StatDef> = {
  hp: { name: "체력", icon: "❤️", maxLevel: 10, baseCost: 1, effect: "최대 체력", value: (lv) => `${maxHpFor(lv)}` },
  speed: { name: "이동속도", icon: "👟", maxLevel: 5, baseCost: 2, effect: "이동속도", value: (lv) => `+${lv * 3}%` },
  damage: { name: "공격력", icon: "⚔️", maxLevel: 8, baseCost: 2, effect: "한 번 공격 피해", value: (lv) => `${damageFor(lv)}` },
  gather: { name: "채집량", icon: "🍀", maxLevel: 5, baseCost: 2, effect: "채집량", value: (lv) => `+${lv * 20}%` },
  discount: { name: "건설 할인", icon: "🔨", maxLevel: 5, baseCost: 2, effect: "건설 비용", value: (lv) => `-${lv * 6}%` },
  startRes: { name: "시작 자원", icon: "🎒", maxLevel: 5, baseCost: 1, effect: "판 시작 목재·돌", value: (lv) => `+${startBonusFor(lv)}` },
};

export type StatLevels = Record<StatId, number>;

export function emptyLevels(): StatLevels {
  return { hp: 0, speed: 0, damage: 0, gather: 0, discount: 0, startRes: 0 };
}

/** 현재 레벨에서 한 단계 올리는 비용 (최대 레벨이면 null) */
export function nextCost(stat: StatId, level: number): number | null {
  const def = STATS[stat];
  if (level >= def.maxLevel) return null;
  return def.baseCost * (level + 1);
}

/** 레벨 합계 (이름 옆에 표시, 따라잡기 보너스 기준) */
export function totalLevel(levels: StatLevels): number {
  return STAT_IDS.reduce((sum, id) => sum + levels[id], 0);
}

/**
 * 서버 검증: 모든 능력치가 0 이상 최대 레벨 이하의 정수인지.
 * 맞으면 정리된 레벨, 아니면 거부 이유를 돌려준다.
 */
export function validateLevels(raw: unknown): { ok: true; levels: StatLevels } | { ok: false; reason: string } {
  if (typeof raw !== "object" || raw === null) return { ok: false, reason: "능력치 형식이 잘못됐어요" };
  const levels = emptyLevels();
  for (const id of STAT_IDS) {
    const v = (raw as Record<string, unknown>)[id];
    if (v === undefined) continue;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0) return { ok: false, reason: `${STATS[id].name} 값이 잘못됐어요` };
    if (v > STATS[id].maxLevel) return { ok: false, reason: `${STATS[id].name} 레벨이 최대치(${STATS[id].maxLevel})를 넘어요` };
    levels[id] = v;
  }
  return { ok: true, levels };
}

/** 동기화된 배열(STAT_IDS 순서) → 레벨 객체 */
export function levelsFromArray(arr: Iterable<number> | undefined): StatLevels {
  const levels = emptyLevels();
  if (!arr) return levels;
  let i = 0;
  for (const v of arr) {
    const id = STAT_IDS[i++];
    if (!id) break;
    levels[id] = v;
  }
  return levels;
}

// ───────────────────────── 효과 ─────────────────────────

export function maxHpFor(hpLevel: number): number {
  return PLAYER_MAX_HP + hpLevel * 10;
}

export function speedFor(speedLevel: number): number {
  return PLAYER_SPEED * (1 + speedLevel * 0.03);
}

export function damageFor(damageLevel: number): number {
  return PLAYER_DAMAGE + damageLevel;
}

/** 한 번 때릴 때 채집량 배율 (소수점은 서버가 누적했다가 지급) */
export function gatherMultiplier(gatherLevel: number): number {
  return 1 + gatherLevel * 0.2;
}

export function startBonusFor(startResLevel: number): number {
  return startResLevel * 10;
}

/** 할인 적용된 건설 비용 (환생 할인 × 직업 배율, 반올림, 최소 1) */
export function buildCost(kind: BuildingKind, discountLevel = 0, classMul = 1): Partial<Stock> {
  const mul = (1 - discountLevel * 0.06) * classMul;
  const cost: Partial<Stock> = {};
  for (const [id, amount] of Object.entries(BUILDINGS[kind].cost) as [ResourceType, number][]) {
    cost[id] = Math.max(1, Math.round(amount * mul));
  }
  return cost;
}

// ───────────────────────── 환생 포인트 ─────────────────────────

export const POINTS_PER_DAY = 3;
export const KILLS_PER_POINT = 3;

export interface RebirthReward {
  /** 같은 보상을 두 번 받지 않도록 (방 코드 + 판 번호) */
  rewardId: string;
  survivedDays: number;
  kills: number;
  /** 기본 포인트 = 1(참가) + 생존 일수 × 3 + 처치 ÷ 3 */
  base: number;
  /** 신규 플레이어 따라잡기 보너스 */
  catchUp: number;
  total: number;
  myLevel: number;
  teamAverage: number;
}

/**
 * 게임 오버 보상 계산.
 * 내 레벨이 팀 평균보다 낮으면 그 차이 비율만큼(최대 +100%) 보너스.
 * 예) 팀 평균 20, 나 0 → +100% / 나 10 → +50%
 */
export function computeReward(survivedDays: number, kills: number, myLevel: number, teamAverage: number): Omit<RebirthReward, "rewardId"> {
  const base = 1 + survivedDays * POINTS_PER_DAY + Math.floor(kills / KILLS_PER_POINT);
  const gap = teamAverage > 0 ? Math.min(1, Math.max(0, (teamAverage - myLevel) / teamAverage)) : 0;
  const catchUp = Math.round(base * gap);
  return { survivedDays, kills, base, catchUp, total: base + catchUp, myLevel, teamAverage };
}
