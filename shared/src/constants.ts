// 클라이언트와 서버가 함께 쓰는 게임 상수.
// 이동/충돌 계산이 양쪽에서 똑같아야 클라이언트 예측이 서버 결과와 일치한다.

export const TILE_SIZE = 32;
export const MAP_TILES = 50;
export const MAP_SIZE = TILE_SIZE * MAP_TILES;
export const MAX_PLAYERS = 4;

/** 서버 시뮬레이션 & 클라이언트 입력 전송 간격 (20Hz) */
export const TICK_MS = 50;
export const TICK_DT = TICK_MS / 1000;

export const PLAYER_RADIUS = 13;
export const PLAYER_SPEED = 180; // px/s

/** 공격(채집) 쿨다운 */
export const ATTACK_COOLDOWN_MS = 350;
/** 캐릭터 가장자리 ~ 자원 가장자리 사이 허용 거리 */
export const ATTACK_REACH = 26;

/** 캐릭터 중심 ~ 설치할 타일 중심 최대 거리 */
export const BUILD_RANGE = TILE_SIZE * 5;

export type ResourceType = "wood" | "stone";
export type Stock = Record<ResourceType, number>;

export type ResourceKind = "tree" | "rock";
export interface ResourceDef {
  name: string;
  /** 충돌 반지름 (나무는 줄기만) */
  radius: number;
  hp: number;
  gives: ResourceType;
  /** 한 번 때릴 때 얻는 양 */
  perHit: number;
  respawnMs: number;
  /** 맵에 배치할 개수 */
  count: number;
}

export const RESOURCES: Record<ResourceKind, ResourceDef> = {
  tree: { name: "나무", radius: 11, hp: 4, gives: "wood", perHit: 2, respawnMs: 30_000, count: 70 },
  rock: { name: "돌", radius: 15, hp: 5, gives: "stone", perHit: 2, respawnMs: 45_000, count: 40 },
};

export type BuildingKind = "wood_wall" | "stone_wall" | "campfire";
export interface BuildingDef {
  name: string;
  cost: Partial<Stock>;
  /** 모닥불 빛 반경 (px) */
  lightRadius?: number;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  wood_wall: { name: "나무 벽", cost: { wood: 5 } },
  stone_wall: { name: "돌 벽", cost: { stone: 5 } },
  campfire: { name: "모닥불", cost: { wood: 10 }, lightRadius: 150 },
};

export const BUILDING_KINDS = Object.keys(BUILDINGS) as BuildingKind[];

export const RESOURCE_LABEL: Record<ResourceType, string> = { wood: "목재", stone: "돌" };

export function isBuildingKind(v: unknown): v is BuildingKind {
  return typeof v === "string" && v in BUILDINGS;
}
