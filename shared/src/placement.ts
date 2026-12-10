import {
  BUILD_RANGE,
  BuildingKind,
  MAP_TILES,
  PLAYER_RADIUS,
  RESOURCES,
  ResourceKind,
  Stock,
  TILE_SIZE,
} from "./constants";
import { circleIntersectsTile } from "./movement";
import { buildCost } from "./rebirth";

export interface PlacementContext {
  isOccupied(tx: number, ty: number): boolean;
  /** 모든 자원 노드 (다시 자랄 자리도 막기 위해 죽은 것 포함) */
  resources: Iterable<{ x: number; y: number; kind: string }>;
  players: Iterable<{ x: number; y: number }>;
  builder: { x: number; y: number };
  stock: Stock;
  /** 짓는 사람의 건설 할인 레벨 (환생 능력치) */
  discountLevel?: number;
}

export function canAfford(kind: BuildingKind, stock: Stock, discountLevel = 0): boolean {
  const cost = buildCost(kind, discountLevel);
  return (cost.wood ?? 0) <= stock.wood && (cost.stone ?? 0) <= stock.stone;
}

/** 설치 가능 여부. 가능하면 null, 아니면 이유(한국어)를 돌려준다. 서버/클라이언트 공용. */
export function validatePlacement(kind: BuildingKind, tx: number, ty: number, ctx: PlacementContext): string | null {
  if (!Number.isInteger(tx) || !Number.isInteger(ty) || tx < 0 || ty < 0 || tx >= MAP_TILES || ty >= MAP_TILES) {
    return "맵 밖에는 지을 수 없어요";
  }

  const cx = (tx + 0.5) * TILE_SIZE;
  const cy = (ty + 0.5) * TILE_SIZE;
  if (Math.hypot(ctx.builder.x - cx, ctx.builder.y - cy) > BUILD_RANGE) return "너무 멀어요";

  if (ctx.isOccupied(tx, ty)) return "이미 건물이 있어요";

  for (const r of ctx.resources) {
    const def = RESOURCES[r.kind as ResourceKind];
    // 나무는 잎까지 고려해 조금 넉넉하게
    if (def && circleIntersectsTile(r.x, r.y, def.radius + 4, tx, ty)) return "자원이 있는 자리예요";
  }

  for (const p of ctx.players) {
    if (circleIntersectsTile(p.x, p.y, PLAYER_RADIUS, tx, ty)) return "플레이어가 서 있어요";
  }

  if (!canAfford(kind, ctx.stock, ctx.discountLevel)) return "자원이 부족해요";
  return null;
}
