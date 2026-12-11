// ───────────────────────── 자원 데이터 ─────────────────────────
// 숫자만 바꾸면 밸런스가 바뀐다. 새 자원 노드는 RESOURCES 에 한 줄 추가하면 맵에 배치된다.
// (클라이언트 그림은 client/src/textures.ts 에 같은 이름의 텍스처가 필요)

/** 팀 창고에 쌓이는 자원 종류 */
export type ResourceType = "wood" | "stone" | "ore" | "iron" | "food" | "meal";

export interface ResourceTypeDef {
  label: string;
  icon: string;
}

//                                    이름            아이콘
export const RESOURCE_TYPES: Record<ResourceType, ResourceTypeDef> = {
  wood:  { label: "목재",   icon: "🪵" },
  stone: { label: "돌",     icon: "🪨" },
  ore:   { label: "철광석", icon: "⛏️" },
  iron:  { label: "철",     icon: "🔩" },
  food:  { label: "식량",   icon: "🍖" },
  meal:  { label: "회복식", icon: "🍲" },
};

export const RESOURCE_TYPE_IDS = Object.keys(RESOURCE_TYPES) as ResourceType[];

export type Stock = Record<ResourceType, number>;

export function emptyStock(): Stock {
  return { wood: 0, stone: 0, ore: 0, iron: 0, food: 0, meal: 0 };
}

/** 창고 건물이 없을 때 자원 종류별 최대 보관량 (창고를 지으면 늘어남) */
export const BASE_STORAGE = 200;

/** 채집가가 식량으로 만드는 회복식 */
export const MEAL_RECIPE = { food: 5 } as const;
/** 회복식 하나로 회복하는 체력 */
export const MEAL_HEAL = 40;

// ───────────────────────── 맵의 자원 노드 ─────────────────────────

export type ResourceKind = "tree" | "rock" | "ore_vein";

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
}

//                                       이름        반지름  hp  주는 자원   양   재생(ms)  개수
export const RESOURCES: Record<ResourceKind, ResourceDef> = {
  tree:     { name: "나무",   radius: 11, hp: 4, gives: "wood", perHit: 2, respawnMs: 30_000, count: 260 },
  rock:     { name: "돌",     radius: 15, hp: 5, gives: "stone", perHit: 2, respawnMs: 45_000, count: 150 },
  ore_vein: { name: "철광석", radius: 14, hp: 6, gives: "ore", perHit: 1, respawnMs: 60_000, count: 85 },
};

export const RESOURCE_KINDS = Object.keys(RESOURCES) as ResourceKind[];

/** "🪵 5 🔩 2" 처럼 비용/환불 표시 */
export function formatStock(s: Partial<Stock>, sign = ""): string {
  return RESOURCE_TYPE_IDS.filter((id) => (s[id] ?? 0) > 0)
    .map((id) => `${RESOURCE_TYPES[id].icon} ${sign}${s[id]}`)
    .join(" ");
}

export function canPay(stock: Stock, cost: Partial<Stock>): boolean {
  return RESOURCE_TYPE_IDS.every((id) => (cost[id] ?? 0) <= stock[id]);
}
