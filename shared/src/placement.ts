import {
  BUILD_RANGE,
  BUILDINGS,
  buildingCenter,
  buildingTiles,
  canPay,
  isAltarTile,
  missingRequirements,
  BuildingKind,
  MAP_TILES,
  RESOURCES,
  ResourceKind,
  Stock,
  TILE_SIZE,
} from "./constants";
import { circleIntersectsTile } from "./movement";
import { buildCost } from "./rebirth";

export interface PlacementContext {
  isOccupied(tx: number, ty: number): boolean;
  players: Iterable<{ x: number; y: number }>;
  builder: { x: number; y: number };
  stock: Stock;
  /** 짓는 사람의 건설 할인 레벨 (환생 능력치) */
  discountLevel?: number;
  /** 짓는 사람 직업의 건설 비용 배율 */
  classCostMul?: number;
  /** 완성된 건물 종류 (기술 단계 확인) */
  completed: ReadonlySet<string>;
  /** 16단계: 맵 한 변 (타일). 없으면 생존 모드 크기 */
  mapTiles?: number;
  /** 16단계 모험 모드: 이 칸에 지을 수 없으면 이유 (마을 건설 구역 밖 등) */
  zoneCheck?: (tx: number, ty: number) => string | null;
  /** 18단계: 모험 모드 (상점 같은 모험 전용 건물) */
  adventure?: boolean;
  /** 18단계: 이미 있는 건물 종류인지 (한 세계에 하나만 짓는 건물) */
  hasKind?: (kind: string) => boolean;
  /** 42단계: 짓는 사람의 직업 (직업 전용 건물) */
  builderCls?: string;
  /** 60단계: 하늘에 30일 히든 보스가 나와 있음 (별 사냥 노포) */
  skyActive?: boolean;
  /** 62단계: 우주 차원 무대 (있으면 맵 안 대신 무대 안 · 별 사냥 노포만) */
  arena?: { x: number; y: number; r: number } | null;
  /** 18단계: 꾸미기 설치권으로 공짜로 지음 (재료 검사 안 함) */
  free?: boolean;
}

export function canAfford(kind: BuildingKind, stock: Stock, discountLevel = 0, classCostMul = 1): boolean {
  return canPay(stock, buildCost(kind, discountLevel, classCostMul));
}

/** 기술 단계 때문에 못 지으면 이유 */
export function lockReason(kind: BuildingKind, completed: ReadonlySet<string>): string | null {
  const missing = missingRequirements(kind, completed);
  if (missing.length === 0) return null;
  const names = missing.map((k) => BUILDINGS[k].name).join(", ");
  return `${names}${objectParticle(names)} 먼저 지어야 해요`;
}

/** 받침에 따라 을/를 (62단계: 운영자 알림에서도 씀) */
export function objectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "을(를)";
  return code % 28 === 0 ? "를" : "을";
}

/** 받침에 따라 이/가 */
export function subjectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "이(가)";
  return code % 28 === 0 ? "가" : "이";
}

/** 설치 가능 여부. 가능하면 null, 아니면 이유(한국어)를 돌려준다. 서버/클라이언트 공용. */
export function validatePlacement(kind: BuildingKind, tx: number, ty: number, ctx: PlacementContext): string | null {
  const def = BUILDINGS[kind];
  // 62단계 우주 차원: 둥근 무대 위에 별 사냥 노포만 (맵 밖 자리)
  if (ctx.arena) {
    if (!def.skyOnly) return "우주 차원에서는 별 사냥 노포만 지을 수 있어요";
    if (!Number.isInteger(tx) || !Number.isInteger(ty)) return "무대 밖에는 지을 수 없어요";
    for (const t of buildingTiles(kind, tx, ty)) {
      const x = (t.tx + 0.5) * TILE_SIZE;
      const y = (t.ty + 0.5) * TILE_SIZE;
      if (Math.hypot(x - ctx.arena.x, y - ctx.arena.y) > ctx.arena.r - TILE_SIZE) return "무대 밖에는 지을 수 없어요";
    }
  } else if (!Number.isInteger(tx) || !Number.isInteger(ty) || tx < 0 || ty < 0 || tx >= (ctx.mapTiles ?? MAP_TILES) || ty >= (ctx.mapTiles ?? MAP_TILES)) {
    return "맵 밖에는 지을 수 없어요";
  }
  if (def.adventureOnly && !ctx.adventure) return `${def.name}은(는) 모험 모드에서만 지을 수 있어요`;
  if (def.unique && ctx.hasKind?.(kind)) return `${def.name}은(는) 하나만 지을 수 있어요`;
  // 42단계: 직업 전용 건물 (그림 복권 이젤 = 숨은 화가)
  if (def.classOnly && ctx.builderCls !== undefined && ctx.builderCls !== def.classOnly) return `${def.name}은(는) 숨은 화가만 지을 수 있어요`;
  // 60단계: 용이 나와 있을 때만
  if (def.skyOnly && !ctx.skyActive) return `${def.name}은(는) 하늘에 용이 나와 있을 때만 지을 수 있어요`;
  const tiles = buildingTiles(kind, tx, ty);
  const limit = ctx.mapTiles ?? MAP_TILES;
  for (const t of tiles) {
    if (!ctx.arena && (t.tx >= limit || t.ty >= limit)) return "맵 밖에는 지을 수 없어요";
    const zone = ctx.zoneCheck?.(t.tx, t.ty);
    if (zone) return zone;
  }

  const { x: cx, y: cy } = buildingCenter(kind, tx, ty, TILE_SIZE);
  const locked = lockReason(kind, ctx.completed);
  if (locked) return locked;

  if (Math.hypot(ctx.builder.x - cx, ctx.builder.y - cy) > BUILD_RANGE) return "너무 멀어요";

  for (const t of tiles) {
    if (ctx.isOccupied(t.tx, t.ty)) return "이미 건물이 있어요";
    if (isAltarTile(t.tx, t.ty)) return "제단 위에는 지을 수 없어요";
  }

  // 자원(나무/돌/광석)이 있는 칸은 막지 않는다: 지으면 서버가 그 자원을 캐서 치운다 (resourcesOnTile)

  // 13-A: 플레이어의 "중심"이 정확히 그 칸 위에 있을 때만 막는다 (몸이 걸친 정도는 지을 수 있음)
  for (const p of ctx.players) {
    const px = Math.floor(p.x / TILE_SIZE);
    const py = Math.floor(p.y / TILE_SIZE);
    if (tiles.some((t) => t.tx === px && t.ty === py)) return "플레이어가 서 있어요";
  }

  if (ctx.free) return null;
  if (!canAfford(kind, ctx.stock, ctx.discountLevel, ctx.classCostMul)) return "자원이 부족해요";
  return null;
}

/**
 * (tx, ty) 칸에 지으면 치워질 자원들. 서버/클라이언트 공용.
 * 나무는 잎까지 고려해 반지름을 조금 넉넉하게 본다. 캐낸 자리(그루터기)도 다시 자라지 않게 함께 치운다.
 */
export function resourcesOnTile<T extends { x: number; y: number; kind: string }>(tx: number, ty: number, resources: Iterable<T>): T[] {
  const out: T[] = [];
  for (const r of resources) {
    const def = RESOURCES[r.kind as ResourceKind];
    if (def && circleIntersectsTile(r.x, r.y, def.radius + 4, tx, ty)) out.push(r);
  }
  return out;
}

/**
 * 36단계: 배치도 자유 배치 — 치워도 못 짓는 자리인가 (맵 밖·막힌 땅(zoneCheck)·제단).
 * 우리 건물·자원·사람이 있는 칸은 건축봇이 치우거나 기다리므로 여기서는 막지 않는다.
 */
export function blueprintSpotBlocked(kind: BuildingKind, tx: number, ty: number, mapTiles: number, zoneCheck?: (tx: number, ty: number) => string | null): boolean {
  if (tx < 0 || ty < 0) return true;
  for (const t of buildingTiles(kind, tx, ty)) {
    if (t.tx < 0 || t.ty < 0 || t.tx >= mapTiles || t.ty >= mapTiles) return true;
    if (isAltarTile(t.tx, t.ty)) return true;
    if (zoneCheck?.(t.tx, t.ty)) return true;
  }
  return false;
}
