// 환생(영구 성장) 규칙. 클라이언트(상점 화면/예측)와 서버(적용/검증)가 함께 쓴다.

import { BUILDINGS, BuildingKind, PLAYER_DAMAGE, PLAYER_MAX_HP, PLAYER_SPEED, ResourceType, Stock } from "./constants";
import { REBIRTH_SCORE, rebirthScore, type RebirthScoreInput } from "./data/rebirthScore";
import type { GameDifficulty } from "./data/difficulty";

export type StatId =
  | "hp" | "speed" | "damage" | "gather" | "discount" | "startRes"
  // 8-B 특수 환생 스킬
  | "boss_slayer" | "skill_master" | "execute"
  | "second_life" | "night_shield" | "tough"
  | "free_building" | "quick_build" | "sturdy"
  | "bounty" | "treasure" | "lunchbox"
  // 21단계: 새 환생 스킬 12종
  | "pet_xp" | "pet_cookie" | "tamer"
  | "coin_luck" | "green_thumb"
  | "pad_quick" | "turret_up"
  | "class_power" | "dash_charge_r" | "dash_cd_r"
  | "hearty" | "fast_learner";

export type StatCategory = "combat" | "survival" | "build" | "economy" | "pet";

export const STAT_CATEGORIES: { id: StatCategory; name: string; icon: string }[] = [
  { id: "combat", name: "전투", icon: "⚔️" },
  { id: "survival", name: "생존", icon: "❤️" },
  { id: "build", name: "건설", icon: "🔨" },
  { id: "economy", name: "경제", icon: "💰" },
  { id: "pet", name: "펫", icon: "🐾" },
];

export interface StatDef {
  name: string;
  icon: string;
  category: StatCategory;
  /** 특수 스킬 (기본 능력치가 아닌 것) — 화면에 설명 표시 */
  special?: string;
  maxLevel: number;
  /** 다음 레벨 비용 = baseCost × (현재 레벨 + 1) × 1.5 × (1 + 0.3 × 현재 레벨) (65단계 · nextCost) */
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
  // 21단계 (뒤에만 추가)
  "pet_xp", "pet_cookie", "tamer",
  "coin_luck", "green_thumb",
  "pad_quick", "turret_up",
  "class_power", "dash_charge_r", "dash_cd_r",
  "hearty", "fast_learner",
];

/**
 * 기본 능력치(체력·이동속도·공격력·채집량·건설 할인·시작 자원) 레벨당 효과.
 * 65단계: 64단계에 1.5배로 올렸던 효과를 원래대로 되돌림 (대신 가격을 올림 → PRICE)
 */
export const REBIRTH_BASE = {
  /** 체력: 레벨당 최대 체력 */
  hpPerLv: 10,
  /** 이동속도: 레벨당 3% */
  speedPerLv: 0.03,
  /** 공격력: 레벨당 +1 */
  damagePerLv: 1,
  /** 채집량: 레벨당 20% */
  gatherPerLv: 0.2,
  /** 건설 할인: 레벨당 6% · 너무 싸지지 않게 최대 60% */
  discountPerLv: 0.06,
  discountMax: 0.6,
  /** 시작 자원: 레벨당 목재·돌 */
  startResPerLv: 10,
} as const;

/**
 * 65단계: 환생 상점 능력치 가격.
 * 한 단계 올리는 값 = 기본 가격 × (지금 레벨 + 1) × 1.5 × (1 + 0.3 × 지금 레벨)  (반올림)
 * → 첫 단계는 예전의 약 1.5배, 단계가 올라갈 때마다 배율이 +30%씩 (×1.5 → ×1.95 → ×2.4 …) 커짐.
 * 별빛 등급(기본 최대치 위) 단계는 여기에 STAR.costMul 을 더 곱함. 꾸미기(이름표·펫 장식)·도우미 봇 가격은 그대로.
 * 이미 산 레벨은 그대로 둠 (돌려주거나 빼지 않음).
 */
export const PRICE = {
  /** 모든 능력치 가격 배율 */
  mul: 1.5,
  /** 단계마다 늘어나는 배율 */
  stepUp: 0.3,
} as const;

/** 특수 환생 스킬 수치 (숫자만 바꾸면 밸런스 조정 · 65단계: 64단계 이전 값으로 되돌림) */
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
  // ── 21단계 ──
  /** 펫 키우기: 펫 경험치 +레벨당 */
  petXpPerLv: 0.25,
  /** 펫 간식 주머니: 판 시작 펫 쿠키 레벨당 */
  petCookiePerLv: 1,
  /** 길들이기 달인: 길들이기 확률 +레벨당 */
  tamerPerLv: 0.05,
  /** 반짝 코인: 코인 획득 +레벨당 */
  coinLuckPerLv: 0.15,
  /** 초록 손: 농작물 자라는 속도 +레벨당 (팀에서 가장 높은 사람 기준) */
  greenThumbPerLv: 0.2,
  /** 빠른 패드: 텔레포트 패드 대기 시간 -레벨당 */
  padQuickPerLv: 0.25,
  /** 포탑 정비: 포탑 피해 +레벨당 (팀에서 가장 높은 사람 기준) */
  turretUpPerLv: 0.08,
  /** 직업 스킬 강화: 스킬 피해·회복 +레벨당 */
  classPowerPerLv: 0.1,
  /** 대시 한 번 더: 대시 충전 +레벨당 */
  dashChargePerLv: 1,
  /** 숨 고르기: 대시 쿨타임 -레벨당 */
  dashCdPerLv: 0.08,
  /** 든든한 밥: 회복식 회복량 +레벨당 */
  heartyPerLv: 0.15,
  /** 빠른 성장: 레벨업 경험치 +레벨당 */
  fastLearnerPerLv: 0.1,
} as const;

const pct = (v: number) => `${Math.round(v * 100)}%`;

export const STATS: Record<StatId, StatDef> = {
  hp: { name: "체력", icon: "❤️", category: "survival", maxLevel: 10, baseCost: 1, effect: "최대 체력", value: (lv) => `${maxHpFor(lv)}` },
  speed: { name: "이동속도", icon: "👟", category: "survival", maxLevel: 5, baseCost: 2, effect: "이동속도", value: (lv) => `+${Math.round(lv * REBIRTH_BASE.speedPerLv * 1000) / 10}%` },
  damage: { name: "공격력", icon: "⚔️", category: "combat", maxLevel: 8, baseCost: 2, effect: "한 번 공격 피해", value: (lv) => `${damageFor(lv)}` },
  gather: { name: "채집량", icon: "🍀", category: "economy", maxLevel: 5, baseCost: 2, effect: "채집량", value: (lv) => `+${Math.round(lv * REBIRTH_BASE.gatherPerLv * 100)}%` },
  discount: { name: "건설 할인", icon: "🔨", category: "build", maxLevel: 5, baseCost: 2, effect: "건설 비용", value: (lv) => `-${Math.round(Math.min(REBIRTH_BASE.discountMax, lv * REBIRTH_BASE.discountPerLv) * 100)}%` },
  startRes: { name: "시작 자원", icon: "🎒", category: "economy", maxLevel: 5, baseCost: 1, effect: "판 시작 목재·돌", value: (lv) => `+${startBonusFor(lv)}` },
  // ── 특수: 전투 ──
  boss_slayer: { name: "보스 사냥꾼", icon: "🐉", category: "combat", maxLevel: 3, baseCost: 3, special: "보스에게 주는 피해 증가",
    effect: "보스 피해", value: (lv) => `+${pct(lv * SPECIAL.bossDamagePerLv)}` },
  skill_master: { name: "숙련", icon: "⏱️", category: "combat", maxLevel: 3, baseCost: 3, special: "직업 스킬 쿨타임 감소 (궁극기 포함)",
    effect: "스킬 쿨타임", value: (lv) => `-${pct(lv * SPECIAL.skillCooldownPerLv)}` },
  execute: { name: "처형", icon: "🗡️", category: "combat", maxLevel: 2, baseCost: 3, special: `체력 ${pct(SPECIAL.execute.threshold)} 이하 몬스터에게 피해 증가`,
    effect: "약한 적 피해", value: (lv) => `+${pct(lv * SPECIAL.execute.perLv)}` },
  // ── 특수: 생존 ──
  second_life: { name: "불굴", icon: "💫", category: "survival", maxLevel: 1, baseCost: 8, special: "쓰러지면 체력 50%로 즉시 부활 (판마다 1회)",
    effect: "즉시 부활", value: (lv) => (lv > 0 ? "1회" : "없음") },
  night_shield: { name: "밤의 보호막", icon: "🛡️", category: "survival", maxLevel: 3, baseCost: 2, special: "밤이 될 때마다 피해를 먼저 막는 보호막",
    effect: "보호막", value: (lv) => `${nightShieldFor(lv)}` },
  tough: { name: "단단한 몸", icon: "⛑️", category: "survival", maxLevel: 3, baseCost: 3, special: "받는 피해 감소",
    effect: "받는 피해", value: (lv) => `-${pct(lv * SPECIAL.toughPerLv)}` },
  // ── 특수: 건설 ──
  free_building: { name: "시작 건물", icon: "🎁", category: "build", maxLevel: 2, baseCost: 4, special: "판 시작 때 랜덤 건물이 완성된 채로 (포탑·치료소 등)",
    effect: "시작 건물", value: (lv) => `${lv}개` },
  quick_build: { name: "빠른 건설", icon: "🏗️", category: "build", maxLevel: 3, baseCost: 2, special: "건설 속도 증가",
    effect: "건설 속도", value: (lv) => `+${pct(lv * SPECIAL.quickBuildPerLv)}` },
  sturdy: { name: "튼튼한 건물", icon: "🧱", category: "build", maxLevel: 3, baseCost: 2, special: "내가 지은 건물 최대 체력 증가",
    effect: "건물 체력", value: (lv) => `+${pct(sturdyFor(lv))}` },
  // ── 특수: 경제 ──
  bounty: { name: "현상금", icon: "💰", category: "economy", maxLevel: 3, baseCost: 2, special: `몬스터를 잡으면 확률로 목재·돌·철광석 ${SPECIAL.bounty.amount}개`,
    effect: "처치 시 자원", value: (lv) => pct(lv * SPECIAL.bounty.chancePerLv) },
  treasure: { name: "보물 발견", icon: "💎", category: "economy", maxLevel: 3, baseCost: 2, special: "채집할 때 확률로 구리·금광석 발견",
    effect: "발견 확률", value: (lv) => pct(lv * SPECIAL.treasureChancePerLv) },
  lunchbox: { name: "도시락", icon: "🍱", category: "economy", maxLevel: 2, baseCost: 2, special: "판 시작 때 회복식을 챙겨 감",
    effect: "시작 회복식", value: (lv) => `${Math.round(lv * SPECIAL.lunchboxPerLv)}개` },
  // ── 21단계: 새 환생 스킬 ──
  pet_xp: { name: "펫 키우기", icon: "🐾", category: "pet", maxLevel: 3, baseCost: 2, special: "내 펫이 얻는 경험치 증가",
    effect: "펫 경험치", value: (lv) => `+${pct(lv * SPECIAL.petXpPerLv)}` },
  pet_cookie: { name: "펫 간식 주머니", icon: "🍪", category: "pet", maxLevel: 2, baseCost: 3, special: "판(세계)에 들어갈 때 펫 쿠키를 챙겨 감",
    effect: "시작 펫 쿠키", value: (lv) => `${Math.round(lv * SPECIAL.petCookiePerLv)}개` },
  tamer: { name: "길들이기 달인", icon: "💕", category: "pet", maxLevel: 2, baseCost: 3, special: "몬스터를 길들일 확률 증가",
    effect: "길들이기 확률", value: (lv) => `+${pct(lv * SPECIAL.tamerPerLv)}` },
  coin_luck: { name: "반짝 코인", icon: "💲", category: "economy", maxLevel: 3, baseCost: 2, special: "내가 줍는 코인 증가 (모험 모드)",
    effect: "코인", value: (lv) => `+${pct(lv * SPECIAL.coinLuckPerLv)}` },
  green_thumb: { name: "초록 손", icon: "🌱", category: "economy", maxLevel: 3, baseCost: 2, special: "농작물이 빨리 자람 (팀에서 가장 높은 사람 기준)",
    effect: "자라는 속도", value: (lv) => `+${pct(lv * SPECIAL.greenThumbPerLv)}` },
  pad_quick: { name: "빠른 패드", icon: "🌀", category: "build", maxLevel: 2, baseCost: 2, special: "텔레포트 패드를 다시 탈 때까지 기다리는 시간 감소",
    effect: "패드 대기", value: (lv) => `-${pct(lv * SPECIAL.padQuickPerLv)}` },
  turret_up: { name: "포탑 정비", icon: "🏹", category: "build", maxLevel: 3, baseCost: 3, special: "포탑 피해 증가 (팀에서 가장 높은 사람 기준)",
    effect: "포탑 피해", value: (lv) => `+${pct(turretUpFor(lv))}` },
  class_power: { name: "직업 스킬 강화", icon: "✨", category: "combat", maxLevel: 3, baseCost: 3, special: "Q 직업 스킬의 피해·회복 증가",
    effect: "스킬 세기", value: (lv) => `+${pct(classPowerFor(lv))}` },
  // 61단계: 대시는 모든 직업 2번으로 고정 → 더 살 수 없음 (최대 0 · 목록에서 숨김). 이미 산 것은 포인트로 돌려줌 (DASH_CHARGE_REFUND)
  dash_charge_r: { name: "대시 한 번 더", icon: "💨", category: "combat", maxLevel: 0, baseCost: 6, special: "대시 충전 +1 (61단계에 없어짐 · 산 포인트는 돌려받음)",
    effect: "대시 충전", value: (lv) => `+${lv * SPECIAL.dashChargePerLv}` },
  dash_cd_r: { name: "숨 고르기", icon: "🌬️", category: "combat", maxLevel: 3, baseCost: 2, special: "대시 충전이 빨리 다시 참",
    effect: "대시 쿨타임", value: (lv) => `-${pct(lv * SPECIAL.dashCdPerLv)}` },
  hearty: { name: "든든한 밥", icon: "🍲", category: "survival", maxLevel: 3, baseCost: 2, special: "회복식으로 회복하는 양 증가",
    effect: "회복식 회복", value: (lv) => `+${pct(lv * SPECIAL.heartyPerLv)}` },
  fast_learner: { name: "빠른 성장", icon: "📈", category: "survival", maxLevel: 3, baseCost: 2, special: "레벨업 경험치 증가",
    effect: "경험치", value: (lv) => `+${pct(lv * SPECIAL.fastLearnerPerLv)}` },
};

// ───────────────────────── 70단계: 90레벨까지 올리는 능력치 ─────────────────────────
// 공격력 · 직업 스킬 강화 · 체력 · 밤의 보호막 · 튼튼한 건물 · 포탑 정비는 별빛 등급과 상관없이 90레벨까지.
// 가격은 65단계 공식 그대로 이어서 (별빛 ×3 없이). 원래 최대치(STATS.maxLevel)까지는 레벨당 효과 그대로,
// 그 위로는 1레벨당 효과가 1 / (1 + (넘은 레벨) / falloff) 로 조금씩 줄어듦 → 90레벨이어도 너무 커지지 않음.
// 별빛 등급이 열리는 조건(모두 다 찍기)은 이 능력치들도 예전 최대치(별빛 칸 포함) 기준 그대로.
export const DEEP = {
  maxLevel: 90,
  ids: ["damage", "class_power", "hp", "night_shield", "sturdy", "turret_up"] as StatId[],
  /** 클수록 천천히 줄어듦 */
  falloff: 8,
};

export function isDeepStat(id: StatId): boolean {
  return DEEP.ids.includes(id);
}

/** 70단계: 효과 계산에 쓰는 "효과 레벨" (원래 최대치까지는 레벨 그대로, 그 위로는 레벨당 효과가 줄어듦 · 소수) */
export function effLevel(id: StatId, lv: number): number {
  if (!isDeepStat(id)) return lv;
  const m = STATS[id].maxLevel;
  if (lv <= m) return lv;
  let s = m;
  for (let i = m + 1; i <= lv; i++) s += 1 / (1 + (i - m) / DEEP.falloff);
  return s;
}

/** 레벨에 따른 효과들 (서버·화면이 같은 값을 씀) */
export function damageBonusFor(lv: number): number {
  return Math.round(effLevel("damage", lv) * REBIRTH_BASE.damagePerLv);
}
export function classPowerFor(lv: number): number {
  return effLevel("class_power", lv) * SPECIAL.classPowerPerLv;
}
export function nightShieldFor(lv: number): number {
  return Math.round(effLevel("night_shield", lv) * SPECIAL.nightShieldPerLv);
}
export function sturdyFor(lv: number): number {
  return effLevel("sturdy", lv) * SPECIAL.sturdyPerLv;
}
export function turretUpFor(lv: number): number {
  return effLevel("turret_up", lv) * SPECIAL.turretUpPerLv;
}

// ───────────────────────── 21단계: 별빛 등급 ─────────────────────────
// 모든 능력치를 다 찍으면 별빛 등급이 하나 열리고, 각 능력치 최대치가 조금 더 올라감 (비용은 크게).
// 최대치가 1인 것(불굴·대시 한 번 더)은 그대로.
export const STAR = {
  /** 별빛 등급 최대 */
  maxTier: 3,
  /** 기본 최대치를 넘는 레벨의 비용 배율 */
  costMul: 3,
  /** 등급마다 최대치 증가 = 기본 최대치 × 이 비율 (최소 1, 최대치가 1이면 0) */
  stepFrac: 0.2,
};

/** 별빛 등급 하나마다 늘어나는 최대치 */
export function starStep(id: StatId): number {
  const m = STATS[id].maxLevel;
  return m >= 2 ? Math.max(1, Math.round(m * STAR.stepFrac)) : 0;
}

/** 별빛 등급 tier 에서의 최대 레벨 (70단계: 90레벨 능력치는 언제나 90) */
export function maxLevelAt(id: StatId, tier: number): number {
  if (isDeepStat(id)) return DEEP.maxLevel;
  return starGateAt(id, tier);
}

/** 별빛 등급이 열리는 기준 레벨 (예전 최대치 · 별빛 칸 포함) */
export function starGateAt(id: StatId, tier: number): number {
  return STATS[id].maxLevel + starStep(id) * Math.max(0, Math.min(STAR.maxTier, tier));
}

/** 열린 별빛 등급 (0 = 아직, 모두 다 찍을 때마다 +1) */
export function starTier(levels: StatLevels): number {
  let t = 0;
  while (t < STAR.maxTier && STAT_IDS.every((id) => levels[id] >= starGateAt(id, t))) t++;
  return t;
}

/** 지금 등급에서 모든 능력치를 다 찍었는지 (별빛 기준) */
export function allMaxed(levels: StatLevels): boolean {
  const t = starTier(levels);
  return STAT_IDS.every((id) => levels[id] >= starGateAt(id, t));
}

export type StatLevels = Record<StatId, number>;

export function emptyLevels(): StatLevels {
  const levels = {} as StatLevels;
  for (const id of STAT_IDS) levels[id] = 0;
  return levels;
}

/** 이 카테고리의 능력치 (표시 순서 · 61단계: 없어진 것(최대 0)은 빼고) */
export function statsIn(category: StatCategory): StatId[] {
  return STAT_IDS.filter((id) => STATS[id].category === category && STATS[id].maxLevel > 0);
}

/** 61단계: 옛 "대시 한 번 더"를 산 사람에게 돌려주는 환생 포인트 (레벨당 · 산 값 그대로) */
export const DASH_CHARGE_REFUND = 6;

/** 현재 레벨에서 한 단계 올리는 비용 (최대 레벨이면 null) */
export function nextCost(stat: StatId, level: number, tier = 0): number | null {
  const def = STATS[stat];
  if (level >= maxLevelAt(stat, tier)) return null;
  // 21단계: 별빛 등급(기본 최대치 위)은 비용이 크게
  // 65단계: 약 1.5배 · 단계마다 배율 +30% (PRICE 참고)
  // 70단계: 90레벨 능력치는 별빛 ×3 없이 65단계 공식 그대로 이어서
  return Math.round(def.baseCost * (level + 1) * PRICE.mul * (1 + PRICE.stepUp * level) * (level >= def.maxLevel && !isDeepStat(stat) ? STAR.costMul : 1));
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
    if (v > maxLevelAt(id, STAR.maxTier)) return { ok: false, reason: `${STATS[id].name} 레벨이 최대치(${maxLevelAt(id, STAR.maxTier)})를 넘어요` };
    levels[id] = v;
  }
  // 21단계: 기본 최대치를 넘는 레벨은 그 별빛 등급이 열렸을 때만
  const tier = starTier(levels);
  for (const id of STAT_IDS) {
    if (levels[id] > maxLevelAt(id, tier)) return { ok: false, reason: `${STATS[id].name}: 별빛 등급이 아직 안 열렸어요` };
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
  return PLAYER_MAX_HP + Math.round(effLevel("hp", hpLevel) * REBIRTH_BASE.hpPerLv);
}

export function speedFor(speedLevel: number): number {
  return PLAYER_SPEED * (1 + speedLevel * REBIRTH_BASE.speedPerLv);
}

export function damageFor(damageLevel: number): number {
  return PLAYER_DAMAGE + damageBonusFor(damageLevel);
}

/** 한 번 때릴 때 채집량 배율 (소수점은 서버가 누적했다가 지급) */
export function gatherMultiplier(gatherLevel: number): number {
  return 1 + gatherLevel * REBIRTH_BASE.gatherPerLv;
}

export function startBonusFor(startResLevel: number): number {
  return startResLevel * REBIRTH_BASE.startResPerLv;
}

/** 할인 적용된 건설 비용 (환생 할인 × 직업 배율, 반올림, 최소 1) */
export function buildCost(kind: BuildingKind, discountLevel = 0, classMul = 1): Partial<Stock> {
  const mul = (1 - Math.min(REBIRTH_BASE.discountMax, discountLevel * REBIRTH_BASE.discountPerLv)) * classMul;
  const cost: Partial<Stock> = {};
  for (const [id, amount] of Object.entries(BUILDINGS[kind].cost) as [ResourceType, number][]) {
    cost[id] = Math.max(1, Math.round(amount * mul));
  }
  return cost;
}

// ───────────────────────── 환생 포인트 ─────────────────────────

export const POINTS_PER_DAY = REBIRTH_SCORE.perDay;
export const KILLS_PER_POINT = REBIRTH_SCORE.killsPerPoint;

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
  /** 22단계: 게임 중 보너스 (AI 마을 항복 등) — 게임 오버 창 대신 알림만 */
  bonus?: string;
  /** 36단계: 점수 내역 (게임 오버 창) */
  detail?: RebirthDetail;
  /** 43-2단계: 숨은 친구 보너스 (+20%, total 에 이미 더함) */
  hiddenBonus?: number;
  /** 53단계: 무한 생존 결과 — 버틴 무한 날 · 무한 점수(total 의 기본) · 최종 보스 때 받은 점수 · 시작한 날 · 사람 수 · 난이도 배율 */
  endless?: {
    days: number; bonus: number; clearPoints: number; from: number; humans: number; diffMul: number;
    /** 54단계: 이미 받은 날 수 (이번에 받은 건 paidDays 다음 날부터 days 까지) */
    paidDays?: number;
    /** 54단계: "early" = 손님이 여기서 마치고 나감 · "late" = 지난 판에서 못 받은 점수를 이번 접속에 받음 · "finish" = 방장이 여기서 마침 */
    how?: "early" | "late" | "finish";
    /** 54단계: 서버에 저장된 최고 무한 일수 */
    best?: { solo: number; team: number };
  };
}

/** 36단계: 게임 오버 점수 내역 */
export interface RebirthDetail {
  myKills: number;
  mateKills: number;
  helperKills: number;
  bosses: number;
  difficulty: GameDifficulty;
  humans: number;
  dayPoints: number;
  killPoints: number;
  bossPoints: number;
  crowd: number;
  diffMul: number;
}

/**
 * 게임 오버 보상 계산 (36단계: data/rebirthScore.ts).
 * 팀 전체 처치(포탑·봇·함정·펫 포함)를 인원 보정으로 나눠서 혼자 해도 같이 할 때와 1인당 점수가 같게.
 * 내 레벨이 팀 평균보다 낮으면 그 차이 비율만큼(최대 +100%) 따라잡기 보너스.
 */
export function computeReward(input: RebirthScoreInput, myLevel: number, teamAverage: number, clearBonus = 0): Omit<RebirthReward, "rewardId"> {
  const sc = rebirthScore(input);
  const base = sc.base;
  const gap = teamAverage > 0 ? Math.min(1, Math.max(0, (teamAverage - myLevel) / teamAverage)) : 0;
  const catchUp = Math.round(base * gap);
  const detail: RebirthDetail = {
    myKills: input.myKills, mateKills: input.mateKills, helperKills: input.helperKills, bosses: input.bosses,
    difficulty: input.difficulty, humans: input.humans,
    dayPoints: sc.dayPoints, killPoints: sc.killPoints, bossPoints: sc.bossPoints, crowd: sc.crowd, diffMul: sc.diffMul,
  };
  return { survivedDays: input.survivedDays, kills: input.myKills, base, catchUp, total: base + catchUp + clearBonus, myLevel, teamAverage, clearBonus: clearBonus || undefined, detail };
}
