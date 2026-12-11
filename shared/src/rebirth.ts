// 환생(영구 성장) 규칙. 클라이언트(상점 화면/예측)와 서버(적용/검증)가 함께 쓴다.

import { BUILDINGS, BuildingKind, PLAYER_DAMAGE, PLAYER_MAX_HP, PLAYER_SPEED, ResourceType, Stock } from "./constants";

export type StatId =
  | "hp" | "speed" | "damage" | "gather" | "discount" | "startRes"
  // 8-B 특수 환생 스킬
  | "boss_slayer" | "skill_master" | "execute"
  | "second_life" | "night_shield" | "tough"
  | "free_building" | "quick_build" | "sturdy"
  | "bounty" | "treasure" | "lunchbox";

export type StatCategory = "combat" | "survival" | "build" | "economy";

export const STAT_CATEGORIES: { id: StatCategory; name: string; icon: string }[] = [
  { id: "combat", name: "전투", icon: "⚔️" },
  { id: "survival", name: "생존", icon: "❤️" },
  { id: "build", name: "건설", icon: "🔨" },
  { id: "economy", name: "경제", icon: "💰" },
];

export interface StatDef {
  name: string;
  icon: string;
  category: StatCategory;
  /** 특수 스킬 (기본 능력치가 아닌 것) — 화면에 설명 표시 */
  special?: string;
  maxLevel: number;
  /** 다음 레벨 비용 = baseCost × (현재 레벨 + 1) */
  baseCost: number;
  /** 효과 이름 (예: "최대 체력") */
  effect: string;
  /** 레벨에 따른 효과 값 (예: "110") */
  value(level: number): string;
}

/** 순서가 곧 네트워크 동기화 순서(ArraySchema 인덱스)이므로 바꾸지 말고 뒤에만 추가할 것 */
export const STAT_IDS: StatId[] = [
  "hp", "speed", "damage", "gather", "discount", "startRes",
  "boss_slayer", "skill_master", "execute",
  "second_life", "night_shield", "tough",
  "free_building", "quick_build", "sturdy",
  "bounty", "treasure", "lunchbox",
];

/** 특수 환생 스킬 수치 (숫자만 바꾸면 밸런스 조정) */
export const SPECIAL = {
  /** 보스 피해 +레벨당 */
  bossDamagePerLv: 0.15,
  /** 직업 스킬 쿨타임 -레벨당 */
  skillCooldownPerLv: 0.08,
  /** 처형: 체력 threshold 이하 몬스터에게 피해 +레벨당 */
  execute: { threshold: 0.3, perLv: 0.25 },
  /** 불굴: 쓰러지면 한 판에 한 번 최대 체력 hpFrac 으로 즉시 부활 */
  secondLife: { hpFrac: 0.5 },
  /** 밤의 보호막: 밤마다 레벨당 보호막 (피해를 먼저 흡수) */
  nightShieldPerLv: 15,
  /** 단단한 몸: 받는 피해 -레벨당 */
  toughPerLv: 0.04,
  /** 시작 건물: 레벨당 랜덤 완성 건물 1개 (이 목록에서) */
  freeBuildings: ["arrow_turret", "healer", "watchtower", "storage", "workbench", "farm", "spike_wall", "heal_totem"] as BuildingKind[],
  /** 빠른 건설: 건설 속도 +레벨당 */
  quickBuildPerLv: 0.15,
  /** 튼튼한 건물: 내가 지은 건물 최대 체력 +레벨당 */
  sturdyPerLv: 0.1,
  /** 현상금: 처치 시 레벨당 확률로 목재·돌·철광석 중 하나 amount 개 */
  bounty: { chancePerLv: 0.25, amount: 2 },
  /** 보물 발견: 채집할 때 레벨당 확률로 희귀 광석 1 (5일차 전 구리광석, 이후 금광석) */
  treasureChancePerLv: 0.04,
  /** 도시락: 판 시작 회복식 레벨당 */
  lunchboxPerLv: 2,
} as const;

const pct = (v: number) => `${Math.round(v * 100)}%`;

export const STATS: Record<StatId, StatDef> = {
  hp: { name: "체력", icon: "❤️", category: "survival", maxLevel: 10, baseCost: 1, effect: "최대 체력", value: (lv) => `${maxHpFor(lv)}` },
  speed: { name: "이동속도", icon: "👟", category: "survival", maxLevel: 5, baseCost: 2, effect: "이동속도", value: (lv) => `+${lv * 3}%` },
  damage: { name: "공격력", icon: "⚔️", category: "combat", maxLevel: 8, baseCost: 2, effect: "한 번 공격 피해", value: (lv) => `${damageFor(lv)}` },
  gather: { name: "채집량", icon: "🍀", category: "economy", maxLevel: 5, baseCost: 2, effect: "채집량", value: (lv) => `+${lv * 20}%` },
  discount: { name: "건설 할인", icon: "🔨", category: "build", maxLevel: 5, baseCost: 2, effect: "건설 비용", value: (lv) => `-${lv * 6}%` },
  startRes: { name: "시작 자원", icon: "🎒", category: "economy", maxLevel: 5, baseCost: 1, effect: "판 시작 목재·돌", value: (lv) => `+${startBonusFor(lv)}` },
  // ── 특수: 전투 ──
  boss_slayer: { name: "보스 사냥꾼", icon: "🐉", category: "combat", maxLevel: 3, baseCost: 3, special: "보스에게 주는 피해 증가",
    effect: "보스 피해", value: (lv) => `+${pct(lv * SPECIAL.bossDamagePerLv)}` },
  skill_master: { name: "숙련", icon: "⏱️", category: "combat", maxLevel: 3, baseCost: 3, special: "직업 스킬 쿨타임 감소",
    effect: "스킬 쿨타임", value: (lv) => `-${pct(lv * SPECIAL.skillCooldownPerLv)}` },
  execute: { name: "처형", icon: "🗡️", category: "combat", maxLevel: 2, baseCost: 3, special: `체력 ${pct(SPECIAL.execute.threshold)} 이하 몬스터에게 피해 증가`,
    effect: "약한 적 피해", value: (lv) => `+${pct(lv * SPECIAL.execute.perLv)}` },
  // ── 특수: 생존 ──
  second_life: { name: "불굴", icon: "💫", category: "survival", maxLevel: 1, baseCost: 8, special: "쓰러지면 체력 50%로 즉시 부활 (판마다 1회)",
    effect: "즉시 부활", value: (lv) => (lv > 0 ? "1회" : "없음") },
  night_shield: { name: "밤의 보호막", icon: "🛡️", category: "survival", maxLevel: 3, baseCost: 2, special: "밤이 될 때마다 피해를 먼저 막는 보호막",
    effect: "보호막", value: (lv) => `${lv * SPECIAL.nightShieldPerLv}` },
  tough: { name: "단단한 몸", icon: "⛑️", category: "survival", maxLevel: 3, baseCost: 3, special: "받는 피해 감소",
    effect: "받는 피해", value: (lv) => `-${pct(lv * SPECIAL.toughPerLv)}` },
  // ── 특수: 건설 ──
  free_building: { name: "시작 건물", icon: "🎁", category: "build", maxLevel: 2, baseCost: 4, special: "판 시작 때 랜덤 건물이 완성된 채로 (포탑·치료소 등)",
    effect: "시작 건물", value: (lv) => `${lv}개` },
  quick_build: { name: "빠른 건설", icon: "🏗️", category: "build", maxLevel: 3, baseCost: 2, special: "건설 속도 증가",
    effect: "건설 속도", value: (lv) => `+${pct(lv * SPECIAL.quickBuildPerLv)}` },
  sturdy: { name: "튼튼한 건물", icon: "🧱", category: "build", maxLevel: 3, baseCost: 2, special: "내가 지은 건물 최대 체력 증가",
    effect: "건물 체력", value: (lv) => `+${pct(lv * SPECIAL.sturdyPerLv)}` },
  // ── 특수: 경제 ──
  bounty: { name: "현상금", icon: "💰", category: "economy", maxLevel: 3, baseCost: 2, special: `몬스터를 잡으면 확률로 목재·돌·철광석 ${SPECIAL.bounty.amount}개`,
    effect: "처치 시 자원", value: (lv) => pct(lv * SPECIAL.bounty.chancePerLv) },
  treasure: { name: "보물 발견", icon: "💎", category: "economy", maxLevel: 3, baseCost: 2, special: "채집할 때 확률로 구리·금광석 발견",
    effect: "발견 확률", value: (lv) => pct(lv * SPECIAL.treasureChancePerLv) },
  lunchbox: { name: "도시락", icon: "🍱", category: "economy", maxLevel: 2, baseCost: 2, special: "판 시작 때 회복식을 챙겨 감",
    effect: "시작 회복식", value: (lv) => `${lv * SPECIAL.lunchboxPerLv}개` },
};

export type StatLevels = Record<StatId, number>;

export function emptyLevels(): StatLevels {
  const levels = {} as StatLevels;
  for (const id of STAT_IDS) levels[id] = 0;
  return levels;
}

/** 이 카테고리의 능력치 (표시 순서) */
export function statsIn(category: StatCategory): StatId[] {
  return STAT_IDS.filter((id) => STATS[id].category === category);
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
  /** 9단계: 게임 클리어 보너스 (클리어 못 했으면 0) */
  clearBonus?: number;
}

/**
 * 게임 오버 보상 계산.
 * 내 레벨이 팀 평균보다 낮으면 그 차이 비율만큼(최대 +100%) 보너스.
 * 예) 팀 평균 20, 나 0 → +100% / 나 10 → +50%
 */
export function computeReward(survivedDays: number, kills: number, myLevel: number, teamAverage: number, clearBonus = 0): Omit<RebirthReward, "rewardId"> {
  const base = 1 + survivedDays * POINTS_PER_DAY + Math.floor(kills / KILLS_PER_POINT);
  const gap = teamAverage > 0 ? Math.min(1, Math.max(0, (teamAverage - myLevel) / teamAverage)) : 0;
  const catchUp = Math.round(base * gap);
  return { survivedDays, kills, base, catchUp, total: base + catchUp + clearBonus, myLevel, teamAverage, clearBonus: clearBonus || undefined };
}
