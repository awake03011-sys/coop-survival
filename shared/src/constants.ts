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
/** 쓰러진 뒤 유령 상태 이동 속도 (벽 통과) */
export const GHOST_SPEED = 220;
export const PLAYER_MAX_HP = 100;
/** 플레이어 한 번 공격 피해 */
export const PLAYER_DAMAGE = 12;
/** 공격 판정 각도: 조준 방향과의 cos 값이 이보다 커야 맞음 (~70°) */
export const ATTACK_ARC_COS = 0.35;
/** 낮에 초당 체력 회복 */
export const DAY_REGEN_PER_SEC = 2;

/** 빛 반경 (밤) */
export const PLAYER_LIGHT_RADIUS = 150;
export const CAMPFIRE_LIGHT_RADIUS = 420;

/** 공격(채집) 쿨다운 */
export const ATTACK_COOLDOWN_MS = 350;
/** 캐릭터 가장자리 ~ 대상 가장자리 사이 허용 거리 (벽 한 칸 너머의 몬스터까지 닿음) */
export const ATTACK_REACH = 34;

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

export type BuildingKind = "wood_wall" | "stone_wall" | "door" | "campfire";
export interface BuildingDef {
  name: string;
  cost: Partial<Stock>;
  maxHp: number;
  /** true 면 플레이어는 통과 (몬스터는 못 지나가고 부숨) */
  playerPassable?: boolean;
  /** 모닥불 빛 반경 (px) */
  lightRadius?: number;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  wood_wall: { name: "나무 벽", cost: { wood: 5 }, maxHp: 150 },
  stone_wall: { name: "돌 벽", cost: { stone: 5 }, maxHp: 400 },
  door: { name: "문", cost: { wood: 8 }, maxHp: 150, playerPassable: true },
  campfire: { name: "모닥불", cost: { wood: 10 }, maxHp: 60, lightRadius: CAMPFIRE_LIGHT_RADIUS },
};

export const BUILDING_KINDS = Object.keys(BUILDINGS) as BuildingKind[];

/** 철거하면 돌려받는 비율 */
export const DEMOLISH_REFUND = 0.5;

/** 철거 환불량 (내림) */
export function refundFor(kind: BuildingKind): Stock {
  const cost = BUILDINGS[kind].cost;
  return {
    wood: Math.floor((cost.wood ?? 0) * DEMOLISH_REFUND),
    stone: Math.floor((cost.stone ?? 0) * DEMOLISH_REFUND),
  };
}

/** 이 건물이 이동하는 쪽(플레이어/몬스터)을 막는가 */
export type Mover = "player" | "monster";
export function blocksMover(kind: string, mover: Mover): boolean {
  if (mover === "player") return !BUILDINGS[kind as BuildingKind]?.playerPassable;
  return true;
}

export const RESOURCE_LABEL: Record<ResourceType, string> = { wood: "목재", stone: "돌" };

export function isBuildingKind(v: unknown): v is BuildingKind {
  return typeof v === "string" && v in BUILDINGS;
}

// ───────────────────────── 낮/밤 ─────────────────────────

export type Phase = "day" | "night";
export const DAY_MS = 3 * 60_000;
export const NIGHT_MS = 2 * 60_000;
/** 해질녘/새벽에 어두워지고 밝아지는 시간 */
export const TWILIGHT_MS = 12_000;
/** 밤 최대 어둡기 (0~1). 폰 화면에서도 지형과 나무 윤곽이 보이는 정도 */
export const NIGHT_DARKNESS = 0.62;
/** 전멸 후 새 판까지 (환생 화면에서 능력치를 찍을 시간. 모두 "바로 시작" 을 누르면 즉시) */
export const RESTART_DELAY_MS = 30_000;

// ───────────────────────── 몬스터 ─────────────────────────

export type MonsterKind = "zombie" | "wolf";
export interface MonsterDef {
  name: string;
  radius: number;
  speed: number;
  hp: number;
  /** 플레이어에게 주는 피해 */
  damage: number;
  /** 건물에 주는 피해 */
  buildingDamage: number;
  attackCooldownMs: number;
}

export const MONSTERS: Record<MonsterKind, MonsterDef> = {
  zombie: { name: "좀비", radius: 13, speed: 58, hp: 60, damage: 12, buildingDamage: 8, attackCooldownMs: 1000 },
  wolf: { name: "늑대", radius: 11, speed: 135, hp: 24, damage: 7, buildingDamage: 3, attackCooldownMs: 650 },
};

/** 몬스터 공격 사거리 (가장자리 사이 거리) */
export const MONSTER_REACH = 6;
export const MAX_MONSTERS = 80;

/** n일차 밤의 몬스터 수 / 체력 배율 / 늑대 비율 */
export function waveFor(day: number, playerCount: number) {
  const players = Math.max(1, playerCount);
  const count = Math.min(MAX_MONSTERS, Math.round((4 + 3 * (day - 1)) * (0.7 + 0.3 * players)));
  const hpMultiplier = 1 + 0.25 * (day - 1);
  const wolfRatio = Math.min(0.5, 0.25 + 0.05 * (day - 1));
  return { count, hpMultiplier, wolfRatio };
}
