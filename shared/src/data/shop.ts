// ───────────────────────── 18단계: 모험 모드 상점 · 별사탕 코인 ─────────────────────────
// 가격·효과·코인 떨어지는 양은 전부 이 파일에서 조정한다.
// - 코인: 팀 공용 (state.coins). 몬스터 처치(가끔)·진지 정복·상점에 팔기로 얻음
// - 상점: 마을 건설 구역에만 짓는 2x2 건물. 근처에서 V (폰은 🏪 버튼)
// - 물건은 각자 가방(개인)에 들어가고, I (폰은 🎒 버튼)로 가방을 열어 사용

import type { ResourceType } from "./resources";

// ── 코인 ──
export const COIN = {
  /** 몬스터 처치 때 코인이 떨어질 확률 (REGIONS 순서: 들판 → 그림자 땅) */
  dropChance: [0.15, 0.22, 0.3, 0.38, 0.46, 0.55],
  /** 한 번에 떨어지는 양 (최소~최대) */
  dropMin: [1, 1, 2, 2, 3, 4],
  dropMax: [1, 2, 3, 4, 5, 7],
  /** 정예 몬스터: 반드시 떨어지고 양 × */
  eliteMul: 3,
  /** 진지 정복 보상 코인 (지역 순서) */
  camp: [20, 40, 70, 110, 160, 220],
  /** 떨어진 코인: 이 거리(px) 안에 들어오면 주움 / 이 시간 뒤 사라짐 */
  pickupDist: 44,
  lifeMs: 180_000,
  /** 한 번에 땅에 있을 수 있는 최대 개수 (넘으면 오래된 것부터) */
  maxDrops: 60,
};

// ── 상점 ──
export const SHOP = {
  /** 상점 가운데에서 이 거리(px) 안이면 상점 창을 열 수 있음 */
  range: 150,
  /** 상인이 손 흔들어 인사하는 거리 (px) */
  greetDist: 110,
  /** 오늘의 특가: 몇 개를 얼마에 (가격 × dealMul, 반올림) */
  dealCount: 3,
  dealMul: 0.6,
  /** 한 번에 살 수 있는 최대 개수 / 가방 한 칸 최대 */
  maxBuy: 10,
  maxStack: 99,
};

export type ItemKind = "seed" | "potion" | "pet" | "gift" | "deco" | "scroll";

export interface ItemDef {
  name: string;
  /** 그림이 없을 때 대신 쓰는 이모지 (토스트·떠오르는 글자) */
  icon: string;
  kind: ItemKind;
  /** 코인 가격 */
  price: number;
  /** 상점·가방에 보이는 설명 */
  desc: string;
}

// prettier-ignore
export const ITEMS = {
  seed_carrot:     { name: "당근 씨앗",     icon: "🥕", kind: "seed",   price: 8,   desc: "농장 가까이에서 쓰면 심어요. 1분 뒤 당근 4개" },
  seed_berry:      { name: "딸기 씨앗",     icon: "🍓", kind: "seed",   price: 14,  desc: "농장 가까이에서 쓰면 심어요. 1분 30초 뒤 딸기 4개" },
  seed_sunflower:  { name: "해바라기 씨앗", icon: "🌻", kind: "seed",   price: 22,  desc: "농장 가까이에서 쓰면 심어요. 2분 뒤 해바라기 3송이" },
  potion_heal:     { name: "하트 물약",     icon: "❤️", kind: "potion", price: 15,  desc: "체력을 바로 60 회복해요" },
  potion_speed:    { name: "번개 물약",     icon: "⚡", kind: "potion", price: 20,  desc: "45초 동안 이동 속도 +40%" },
  potion_power:    { name: "별 물약",       icon: "🌟", kind: "potion", price: 25,  desc: "45초 동안 공격 피해 +35%" },
  pet_cookie:      { name: "펫 쿠키",       icon: "🍪", kind: "pet",    price: 18,  desc: "펫 기분이 좋아져서 60초 동안 능력이 세져요" },
  pet_jelly:       { name: "말랑 젤리",     icon: "🍮", kind: "pet",    price: 30,  desc: "펫 경험치 +25 (펫 레벨은 곧 열려요)" },
  gift_hat:        { name: "깜짝 선물",     icon: "🎁", kind: "gift",   price: 120, desc: "아직 없는 모자 하나가 랜덤으로 나와요" },
  deco_box:        { name: "꾸미기 상자",   icon: "📦", kind: "deco",   price: 40,  desc: "꾸미기 건물 하나를 공짜로 지을 수 있는 설치권 (랜덤)" },
  teleport_scroll: { name: "포탈 두루마리", icon: "🌀", kind: "scroll", price: 25,  desc: "그 자리에 파란 포탈, 마을에 주황 포탈이 열려요 · 동료도 함께 오가요 · 마을에서 다시 들어가면 원래 자리로 (그 뒤 닫힘)" },
} satisfies Record<string, ItemDef>;
export type ItemId = keyof typeof ITEMS;
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

export function isItemId(v: unknown): v is ItemId {
  return typeof v === "string" && v in ITEMS;
}

// ── 아이템 효과 ──
export const POTION = {
  heal: 60,
  speed: { mul: 1.4, sec: 45 },
  power: { mul: 1.35, sec: 45 },
};

export const PET_TREAT = {
  /** 펫 쿠키: 기분 좋은 시간 / 능력 배율 (공격·회복은 ×, 간격은 ÷, 범위는 ×) */
  cookie: { sec: 60, mul: 1.6 },
  /** 말랑 젤리: 펫 경험치 */
  jellyXp: 25,
};

/** 씨앗 → 농작물. 농장(완성된 것) 가까이(plantDist px)에서 씨앗을 쓰면 심고, 다 자라면 지나가며 수확 */
export type CropId = "carrot" | "berry" | "sunflower";
// prettier-ignore
export const CROPS: Record<CropId, { seed: ItemId; growMs: number; yield: number }> = {
  carrot:    { seed: "seed_carrot",    growMs: 60_000,  yield: 4 },
  berry:     { seed: "seed_berry",     growMs: 90_000,  yield: 4 },
  sunflower: { seed: "seed_sunflower", growMs: 120_000, yield: 3 },
};
export const CROP_IDS = Object.keys(CROPS) as CropId[];
export const FARM_PLANT_DIST = 72;
/** 다 자란 농장에 이만큼 가까이 가면 수확 */
export const FARM_HARVEST_DIST = 30;

export function cropOfSeed(item: string): CropId | undefined {
  return CROP_IDS.find((c) => CROPS[c].seed === item);
}

/** 요리: 식량이 모자라면 농작물 2개로 회복식 1개 */
export const CROP_MEAL_COST = 2;
/** 채집가는 농작물 1개로 (절반) */
export const CROP_MEAL_COST_GATHERER = 1;

/** 모험 모드 상점: 회복식 (팀 창고에 바로 들어감, 가방이 아님) */
export const SHOP_MEAL = { price: 12, name: "회복식", icon: "🍲", desc: "팀 창고에 바로 들어가요. 먹으면 체력 +40, 펫 길들이기에도 써요" };

/** 팔기: 자원 1개당 코인 (소수는 모아서 내림). 없는 자원은 못 팜 */
// prettier-ignore
export const SELL_PRICES: Partial<Record<ResourceType, number>> = {
  wood: 0.2, stone: 0.2, ore: 0.5, iron: 1, food: 0.3, meal: 2,
  copper_ore: 0.6, copper: 1.2, gold_ore: 1.5, gold: 3, crystal_ore: 3, crystal: 5,
  carrot: 3, berry: 5, sunflower: 12,
};

/** n 개 팔면 받는 코인 */
export function sellValue(res: ResourceType, n: number): number {
  return Math.floor((SELL_PRICES[res] ?? 0) * n + 1e-9);
}

/** 오늘의 특가 (세계 씨앗 + 날짜로 정해짐 → 모두 같은 물건, 하루마다 바뀜) */
export function dailyDeals(seed: number, day: number): ItemId[] {
  let s = (seed ^ Math.imul(day + 1, 0x9e3779b1)) >>> 0;
  const rnd = () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
  const pool = [...ITEM_IDS];
  const out: ItemId[] = [];
  while (out.length < SHOP.dealCount && pool.length > 0) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}

/** 지금 가격 (특가면 할인) */
export function itemPrice(id: ItemId, deals: readonly string[]): number {
  const base = ITEMS[id].price;
  return deals.includes(id) ? Math.max(1, Math.round(base * SHOP.dealMul)) : base;
}

/** 꾸미기 설치권 가방 키 (꾸미기 상자를 열면 생김): "free:deco_fountain" */
export const FREE_PREFIX = "free:";
