// ───────────────────────── 자원 데이터 ─────────────────────────
// 숫자만 바꾸면 밸런스가 바뀐다. 새 자원 노드는 RESOURCES 에 한 줄 추가하면 맵에 배치된다.
// (클라이언트 그림은 client/src/textures.ts 에 같은 이름의 텍스처가 필요)

/** 팀 창고에 쌓이는 자원 종류 */
// 순서가 곧 화면(창고 줄) 표시 순서. 새 종류를 넣으면 server/src/rooms/schema.ts 의 GameState 에도 같은 이름 필드를 추가할 것
export type ResourceType =
  | "wood" | "stone" | "ore" | "iron" | "food" | "meal"
  | "copper_ore" | "copper" | "gold_ore" | "gold" | "crystal_ore" | "crystal"
  // 18단계 모험 모드: 농장에 씨앗을 심어 얻는 농작물 (상점에 팔거나 요리 재료)
  | "carrot" | "berry" | "sunflower";

export interface ResourceTypeDef {
  label: string;
  icon: string;
  /** 0개일 때는 창고 줄에서 숨김 (상위 자원: 화면이 좁은 폰에서 줄이 길어지지 않게) */
  hideWhenZero?: boolean;
}

//                                    이름              아이콘
export const RESOURCE_TYPES: Record<ResourceType, ResourceTypeDef> = {
  wood:        { label: "목재",      icon: "🌲" },
  stone:       { label: "돌",        icon: "⛰️" },
  ore:         { label: "철광석",    icon: "⛏️" },
  iron:        { label: "철",        icon: "🔩" },
  food:        { label: "식량",      icon: "🍖" },
  meal:        { label: "회복식",    icon: "🍲" },
  copper_ore:  { label: "구리 광석", icon: "🔸", hideWhenZero: true },
  copper:      { label: "구리",      icon: "🥉", hideWhenZero: true },
  gold_ore:    { label: "금 광석",   icon: "🔶", hideWhenZero: true },
  gold:        { label: "금",        icon: "🥇", hideWhenZero: true },
  crystal_ore: { label: "수정 원석", icon: "🔹", hideWhenZero: true },
  crystal:     { label: "정제 수정", icon: "💎", hideWhenZero: true },
  carrot:      { label: "당근",      icon: "🥕", hideWhenZero: true },
  berry:       { label: "딸기",      icon: "🍓", hideWhenZero: true },
  sunflower:   { label: "해바라기",  icon: "🌻", hideWhenZero: true },
};

export const RESOURCE_TYPE_IDS = Object.keys(RESOURCE_TYPES) as ResourceType[];

export type Stock = Record<ResourceType, number>;

export function emptyStock(): Stock {
  const s = {} as Stock;
  for (const id of RESOURCE_TYPE_IDS) s[id] = 0;
  return s;
}

/** 창고 건물이 없을 때 자원 종류별 최대 보관량 (창고를 지으면 늘어남) */
export const BASE_STORAGE = 100;

/** 채집가가 식량으로 만드는 회복식 */
export const MEAL_RECIPE = { food: 5 } as const;
/** 채집가는 재료가 절반만 들고(식량 3 / 농작물 1) 한 번에 2개가 나옴 */
export const MEAL_RECIPE_GATHERER = { food: 3 } as const;
export const MEAL_YIELD_GATHERER = 2;
/** 회복식 하나로 회복하는 체력 */
export const MEAL_HEAL = 40;
/** 21단계: 회복식 먹기 쿨타임 (너무 빨리 연달아 먹지 못하게) */
export const EAT_COOLDOWN_MS = 3000;

// ───────────────────────── 맵의 자원 노드 ─────────────────────────

export type ResourceKind = "tree" | "rock" | "ore_vein" | "copper_vein" | "gold_vein" | "crystal_node";

export interface ResourceDef {
  name: string;
  /** 충돌 반지름 (나무는 줄기만) */
  radius: number;
  /** 몇 번 때려야 없어지는지 */
  hp: number;
  gives: ResourceType;
  /** 한 번 때릴 때 얻는 양 */
  perHit: number;
  respawnMs: number;
  /** 맵에 배치할 개수 */
  count: number;
  /**
   * 맵 중앙에서의 거리 비율 (0 = 중앙, 1 = 가장자리 중간, 모서리는 ~1.4) 이 이 값 이상인 곳에만 생김.
   * 바깥쪽일수록 희귀 광석이 나오게 한다.
   */
  minDist?: number;
}

//                                       이름        반지름  hp  주는 자원   양   재생(ms)  개수
export const RESOURCES: Record<ResourceKind, ResourceDef> = {
  // perHit 은 소수도 됨 (모아 뒀다가 1이 되면 지급). 나무 하나 ≈ 목재 5, 바위 하나 ≈ 돌 6
  tree:     { name: "나무",   radius: 11, hp: 4, gives: "wood", perHit: 1.25, respawnMs: 50_000, count: 260 },
  rock:     { name: "돌",     radius: 15, hp: 5, gives: "stone", perHit: 1.2, respawnMs: 70_000, count: 150 },
  ore_vein: { name: "철광석", radius: 14, hp: 6, gives: "ore", perHit: 1, respawnMs: 80_000, count: 85 },
  // ── 희귀 광석: 바깥쪽에만 (minDist) ──
  copper_vein:  { name: "구리 광맥", radius: 14, hp: 6, gives: "copper_ore",  perHit: 1, respawnMs: 75_000,  count: 55, minDist: 0.35 },
  gold_vein:    { name: "금 광맥",   radius: 14, hp: 7, gives: "gold_ore",    perHit: 1, respawnMs: 90_000,  count: 32, minDist: 0.6 },
  crystal_node: { name: "수정",      radius: 13, hp: 8, gives: "crystal_ore", perHit: 1, respawnMs: 120_000, count: 20, minDist: 0.8 },
};

export const RESOURCE_KINDS = Object.keys(RESOURCES) as ResourceKind[];

// ───────────────────────── 제련 (화로) ─────────────────────────
// 화로는 창고에 있는 광석을 아래 순서대로 번갈아 제련한다 (재료가 있는 것만).
export interface SmeltRecipe {
  consumes: Partial<Record<ResourceType, number>>;
  gives: Partial<Record<ResourceType, number>>;
  /** 한 번 제련하는 시간 (ms) */
  ms: number;
}
//                                    재료                  →  결과            시간
export const SMELT_RECIPES: SmeltRecipe[] = [
  { consumes: { ore: 1 },         gives: { iron: 1 },    ms: 2500 },
  { consumes: { copper_ore: 1 },  gives: { copper: 1 },  ms: 3000 },
  { consumes: { gold_ore: 1 },    gives: { gold: 1 },    ms: 4000 },
  { consumes: { crystal_ore: 1 }, gives: { crystal: 1 }, ms: 5000 },
];

/** "🌲 5 🔩 2" 처럼 비용/환불 표시 */
export function formatStock(s: Partial<Stock>, sign = ""): string {
  return RESOURCE_TYPE_IDS.filter((id) => (s[id] ?? 0) > 0)
    .map((id) => `${RESOURCE_TYPES[id].icon} ${sign}${s[id]}`)
    .join(" ");
}

export function canPay(stock: Stock, cost: Partial<Stock>): boolean {
  return RESOURCE_TYPE_IDS.every((id) => (cost[id] ?? 0) <= stock[id]);
}

// ───────────────────────── 33단계: 광석 색 (한곳) ─────────────────────────
/**
 * 맵의 광석 바위에 박힌 광석 색 = 자원 아이콘(HUD·가방·창고) 색.
 * 광석 바위는 모두 같은 짙은 회청색 바위 (ORE_ROCK) 에 이 색 광석이 박혀 있다.
 * 광석끼리 색이 확실히 다르게: 철 = 은회색 · 구리 = 주황 갈색 · 금 = 노란 금색 · 수정 = 하늘색
 */
export type OreType = "ore" | "copper_ore" | "gold_ore" | "crystal_ore";
export interface OreColor {
  /** 광석 가운데 색 */
  mid: string;
  /** 그늘 */
  dark: string;
  /** 밝은 쪽 */
  light: string;
  /** 반짝임 */
  shine: string;
}
export const ORE_COLORS: Record<OreType, OreColor> = {
  ore:         { mid: "#cfd6e0", dark: "#8692a3", light: "#eef2f7", shine: "#ffffff" },
  copper_ore:  { mid: "#c8602e", dark: "#7e3a1a", light: "#e8925e", shine: "#ffd2b4" },
  gold_ore:    { mid: "#f4c430", dark: "#ad7a0c", light: "#ffe27a", shine: "#fff8d6" },
  crystal_ore: { mid: "#5fd0f7", dark: "#2a84bf", light: "#b6efff", shine: "#ffffff" },
};
/** 광석 바위 (모든 광석 공통): 몸통 · 그늘 · 밝은 쪽. 그냥 돌(rock)과도 구분되게 더 짙은 회청색 */
export const ORE_ROCK = { body: "#4c5361", shade: "#373844", light: "#6f7787" };

/** 자원 노드 → 광석 색 (광석이 아니면 null) */
export function oreColorOf(kind: string): OreColor | null {
  const def = RESOURCES[kind as ResourceKind];
  return def && def.gives in ORE_COLORS ? ORE_COLORS[def.gives as OreType] : null;
}

// ───────────────────────── 37단계: 채집 판정 (그림 크기 기준) ─────────────────────────
/**
 * 채집 판정은 충돌 반지름(나무는 줄기만)이 아니라 그림 크기에 맞춘다 (그림보다 약간 크게).
 *   r  = 그림 반 너비 + 여유
 *   up = 밑동에서 위로 그림이 올라간 길이 (나무 윗부분을 때려도 맞게: 밑동~위쪽을 잇는 세로 막대 모양 판정)
 * 서버·화면이 같은 값을 쓴다.
 */
export const RESOURCE_HIT: Record<ResourceKind, { r: number; up: number }> = {
  tree: { r: 24, up: 34 },
  rock: { r: 22, up: 10 },
  ore_vein: { r: 22, up: 10 },
  copper_vein: { r: 22, up: 10 },
  gold_vein: { r: 22, up: 10 },
  crystal_node: { r: 21, up: 12 },
};

/** 자원 판정 막대(밑동 ~ 위쪽)에서 (px, py) 에 가장 가까운 점 */
export function resourceHitPoint(kind: string, nx: number, ny: number, px: number, py: number): { x: number; y: number } {
  const h = RESOURCE_HIT[kind as ResourceKind] ?? RESOURCE_HIT.rock;
  const top = ny - h.up;
  return { x: nx, y: Math.max(top, Math.min(ny, py)) };
}

/** 플레이어 (px, py) 에서 자원까지 판정 거리 (판정 막대까지 거리 - 판정 반지름). 0 이하면 그림에 닿음 */
export function resourceGap(kind: string, nx: number, ny: number, px: number, py: number): number {
  const h = RESOURCE_HIT[kind as ResourceKind] ?? RESOURCE_HIT.rock;
  const q = resourceHitPoint(kind, nx, ny, px, py);
  return Math.hypot(q.x - px, q.y - py) - h.r;
}
