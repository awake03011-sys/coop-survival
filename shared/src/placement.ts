import {
  BUILD_RANGE,
  BUILDINGS,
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

/** 받침에 따라 을/를 */
function objectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "을(를)";
  return code % 28 === 0 ? "를" : "을";
}

/** 설치 가능 여부. 가능하면 null, 아니면 이유(한국어)를 돌려준다. 서버/클라이언트 공용. */
export function validatePlacement(kind: BuildingKind, tx: number, ty: number, ctx: PlacementContext): string | null {
  if (!Number.isInteger(tx) || !Number.isInteger(ty) || tx < 0 || ty < 0 || tx >= (ctx.mapTiles ?? MAP_TILES) || ty >= (ctx.mapTiles ?? MAP_TILES)) {
    return "맵 밖에는 지을 수 없어요";
  }
  const zone = ctx.zoneCheck?.(tx, ty);
  if (zone) return zone;

  const cx = (tx + 0.5) * TILE_SIZE;
  const cy = (ty + 0.5) * TILE_SIZE;
  const locked = lockReason(kind, ctx.completed);
  if (locked) return locked;

  if (Math.hypot(ctx.builder.x - cx, ctx.builder.y - cy) > BUILD_RANGE) return "너무 멀어요";

  if (ctx.isOccupied(tx, ty)) return "이미 건물이 있어요";
  if (isAltarTile(tx, ty)) return "제단 위에는 지을 수 없어요";

  // 자원(나무/돌/광석)이 있는 칸은 막지 않는다: 지으면 서버가 그 자원을 캐서 치운다 (resourcesOnTile)

  // 13-A: 플레이어의 "중심"이 정확히 그 칸 위에 있을 때만 막는다 (몸이 걸친 정도는 지을 수 있음)
  for (const p of ctx.players) {
    if (Math.floor(p.x / TILE_SIZE) === tx && Math.floor(p.y / TILE_SIZE) === ty) return "플레이어가 서 있어요";
  }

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
