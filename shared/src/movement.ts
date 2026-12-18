import { GHOST_SPEED, MAP_SIZE, Mover, PLAYER_RADIUS, PLAYER_SPEED, TILE_SIZE } from "./constants";

/** 이동 충돌 판정에 필요한 월드 정보 (서버/클라이언트가 각자 상태로 구현) */
export interface CollisionWorld {
  /** 이 타일의 건물이 mover 를 막는가 (문은 플레이어만 통과) */
  isSolidTile(tx: number, ty: number, mover: Mover): boolean;
  /** (x, y) 주변 range 안의 원형 장애물(살아있는 나무/돌)을 넘겨준다 */
  forEachObstacleNear(x: number, y: number, range: number, cb: (ox: number, oy: number, or: number) => void): void;
  /** 16단계: 맵 한 변 (px). 없으면 생존 모드 크기 (MAP_SIZE) */
  mapPx?: number;
  /** 62단계 우주 차원: 있으면 맵 대신 이 둥근 무대 안에서만 움직임 (사람만 · 서버/클라이언트 같은 값) */
  arena?: { x: number; y: number; r: number } | null;
}

export interface Vec2 {
  x: number;
  y: number;
}

/** 입력 벡터 정리: 숫자가 아니면 0, 길이는 최대 1 */
export function clampInput(ix: number, iy: number): Vec2 {
  let x = Number.isFinite(ix) ? ix : 0;
  let y = Number.isFinite(iy) ? iy : 0;
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x, y };
}

/**
 * 플레이어 한 틱 이동. 서버와 클라이언트 예측이 정확히 같은 함수를 쓴다.
 * 유령(ghost)은 장애물을 통과하고 조금 빠르다.
 */
export function moveStep(
  x: number,
  y: number,
  input: Vec2,
  dt: number,
  world: CollisionWorld,
  ghost = false,
  /** 살아있을 때 속도 (환생 능력치 반영) */
  aliveSpeed = PLAYER_SPEED,
  /** 21단계: 대시로 이번 틱에 더 움직일 거리 (방향 벡터 × 거리, 없으면 0) */
  boost?: Vec2,
): Vec2 {
  const v = clampInput(input.x, input.y);
  const speed = ghost ? Math.max(GHOST_SPEED, aliveSpeed) : aliveSpeed;
  let dx = v.x * speed * dt;
  let dy = v.y * speed * dt;
  if (boost && (boost.x !== 0 || boost.y !== 0)) {
    dx += boost.x;
    dy += boost.y;
  }
  // 한 번에 많이 움직이면 벽을 뚫고 지나갈 수 있어서 작게 나눠 움직임 (대시)
  const len = Math.hypot(dx, dy);
  const parts = Math.max(1, Math.ceil(len / 10));
  let pos: Vec2 = { x, y };
  for (let i = 0; i < parts; i++) pos = moveCircle(pos.x, pos.y, dx / parts, dy / parts, PLAYER_RADIUS, world, !ghost, "player");
  if (world.arena) clampToArena(pos, PLAYER_RADIUS, world.arena);
  return pos;
}

/**
 * 반지름 r 인 원을 (dx, dy) 만큼 옮기고 벽(타일 AABB)/원형 장애물에서 밀어낸다.
 * 밀어내기 방식이라 벽을 따라 미끄러진다. 플레이어와 몬스터가 함께 쓴다.
 */
export function moveCircle(
  x: number,
  y: number,
  dx: number,
  dy: number,
  r: number,
  world: CollisionWorld,
  collide = true,
  mover: Mover = "monster",
): Vec2 {
  const pos = { x: x + dx, y: y + dy };
  if (collide) {
    for (let iter = 0; iter < 3; iter++) {
      resolveTiles(pos, r, world, mover);
      world.forEachObstacleNear(pos.x, pos.y, r + 32, (ox, oy, or) => resolveCircle(pos, r, ox, oy, or));
      if (!(world.arena && mover === "player")) clampToMap(pos, r, world.mapPx ?? MAP_SIZE);
    }
  } else if (!(world.arena && mover === "player")) {
    clampToMap(pos, r, world.mapPx ?? MAP_SIZE);
  }
  return pos;
}

/** 62단계: 둥근 무대 밖으로 못 나감 */
export function clampToArena(pos: Vec2, r: number, a: { x: number; y: number; r: number }) {
  const dx = pos.x - a.x;
  const dy = pos.y - a.y;
  const d = Math.hypot(dx, dy);
  const max = Math.max(0, a.r - r);
  if (d <= max) return;
  if (d < 1e-6) return;
  pos.x = a.x + (dx / d) * max;
  pos.y = a.y + (dy / d) * max;
}

function clampToMap(pos: Vec2, r: number, size: number) {
  pos.x = clamp(pos.x, r, size - r);
  pos.y = clamp(pos.y, r, size - r);
}

function resolveTiles(pos: Vec2, r: number, world: CollisionWorld, mover: Mover) {
  const minTx = Math.floor((pos.x - r) / TILE_SIZE);
  const maxTx = Math.floor((pos.x + r) / TILE_SIZE);
  const minTy = Math.floor((pos.y - r) / TILE_SIZE);
  const maxTy = Math.floor((pos.y + r) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!world.isSolidTile(tx, ty, mover)) continue;
      const bx = tx * TILE_SIZE;
      const by = ty * TILE_SIZE;
      const cx = clamp(pos.x, bx, bx + TILE_SIZE);
      const cy = clamp(pos.y, by, by + TILE_SIZE);
      const dx = pos.x - cx;
      const dy = pos.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;

      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        const push = (r - d) / d;
        pos.x += dx * push;
        pos.y += dy * push;
      } else {
        // 중심이 타일 안에 들어온 경우: 옆 칸이 비어 있는 면 중 가장 가까운 쪽으로 밀어냄
        // (벽이 줄지어 있을 때 양옆 벽 사이를 핑퐁하지 않도록. 사방이 막혔으면 그대로 두고 findFreeSpot 에 맡김)
        const faces: [number, boolean, () => void][] = [
          [pos.x - bx, world.isSolidTile(tx - 1, ty, mover), () => (pos.x = bx - r)],
          [bx + TILE_SIZE - pos.x, world.isSolidTile(tx + 1, ty, mover), () => (pos.x = bx + TILE_SIZE + r)],
          [pos.y - by, world.isSolidTile(tx, ty - 1, mover), () => (pos.y = by - r)],
          [by + TILE_SIZE - pos.y, world.isSolidTile(tx, ty + 1, mover), () => (pos.y = by + TILE_SIZE + r)],
        ];
        let best: (() => void) | null = null;
        let bestDist = Infinity;
        for (const [dist, blocked, apply] of faces) {
          if (!blocked && dist < bestDist) {
            bestDist = dist;
            best = apply;
          }
        }
        best?.();
      }
    }
  }
}

function resolveCircle(pos: Vec2, r: number, ox: number, oy: number, or: number) {
  const min = r + or;
  const dx = pos.x - ox;
  const dy = pos.y - oy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min) return;
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    const push = (min - d) / d;
    pos.x += dx * push;
    pos.y += dy * push;
  } else {
    pos.y = oy + min;
  }
}

export function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export function circleIntersectsTile(x: number, y: number, r: number, tx: number, ty: number): boolean {
  const bx = tx * TILE_SIZE;
  const by = ty * TILE_SIZE;
  const dx = x - clamp(x, bx, bx + TILE_SIZE);
  const dy = y - clamp(y, by, by + TILE_SIZE);
  return dx * dx + dy * dy < r * r;
}

/** 원과 타일 사이 가장 가까운 거리 (겹치면 0) */
export function distanceToTile(x: number, y: number, tx: number, ty: number): number {
  const bx = tx * TILE_SIZE;
  const by = ty * TILE_SIZE;
  return Math.hypot(x - clamp(x, bx, bx + TILE_SIZE), y - clamp(y, by, by + TILE_SIZE));
}

/** 반지름 r 인 원이 (x, y) 에서 장애물과 겹치는가 (penetration 허용치 이하는 무시) */
export function isStuck(x: number, y: number, r: number, world: CollisionWorld, mover: Mover = "player", tolerance = 1): boolean {
  // 중심이 막힌 칸 안이면 무조건 끼인 것
  if (world.isSolidTile(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE), mover)) return true;
  const p = moveCircle(x, y, 0, 0, r, world, true, mover);
  return Math.hypot(p.x - x, p.y - y) > tolerance;
}

/**
 * 건물 등에 끼었을 때 빠져나갈 가장 가까운 빈자리.
 * 지금 칸에서 바깥쪽으로 칸 중심을 차례로 검사해, 아무것과도 겹치지 않는 첫 자리를 돌려준다.
 */
export function findFreeSpot(x: number, y: number, r: number, world: CollisionWorld, mover: Mover = "player"): Vec2 {
  const tx0 = Math.floor(x / TILE_SIZE);
  const ty0 = Math.floor(y / TILE_SIZE);
  let best: Vec2 | null = null;
  let bestD = Infinity;
  const tiles = Math.round((world.mapPx ?? MAP_SIZE) / TILE_SIZE);
  for (let ring = 0; ring <= 12; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue; // 이번 고리만
        const tx = tx0 + dx;
        const ty = ty0 + dy;
        if (tx < 0 || ty < 0 || tx >= tiles || ty >= tiles) continue;
        const cx = (tx + 0.5) * TILE_SIZE;
        const cy = (ty + 0.5) * TILE_SIZE;
        if (isStuck(cx, cy, r, world, mover, 0.01)) continue;
        const d = Math.hypot(cx - x, cy - y);
        if (d < bestD) {
          bestD = d;
          best = { x: cx, y: cy };
        }
      }
    }
    if (best) return best; // 가장 가까운 고리에서 찾으면 끝
  }
  return { x, y };
}
