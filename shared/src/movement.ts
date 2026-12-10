import { MAP_SIZE, PLAYER_RADIUS, PLAYER_SPEED, TILE_SIZE } from "./constants";

/** 이동 충돌 판정에 필요한 월드 정보 (서버/클라이언트가 각자 상태로 구현) */
export interface CollisionWorld {
  /** 이 타일에 통과 불가 건물이 있는가 */
  isSolidTile(tx: number, ty: number): boolean;
  /** 원형 장애물(살아있는 나무/돌)을 하나씩 넘겨준다 */
  forEachObstacle(cb: (x: number, y: number, r: number) => void): void;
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
 * 한 틱 동안의 이동. 서버와 클라이언트 예측이 정확히 같은 함수를 쓴다.
 * 이동 후 벽(타일 AABB)과 원형 장애물에서 밀어내는 방식이라 벽을 따라 미끄러진다.
 */
export function moveStep(x: number, y: number, input: Vec2, dt: number, world: CollisionWorld): Vec2 {
  const { x: ix, y: iy } = clampInput(input.x, input.y);
  const pos = { x: x + ix * PLAYER_SPEED * dt, y: y + iy * PLAYER_SPEED * dt };

  for (let iter = 0; iter < 3; iter++) {
    resolveTiles(pos, world);
    world.forEachObstacle((ox, oy, or) => resolveCircle(pos, ox, oy, or));
    pos.x = clamp(pos.x, PLAYER_RADIUS, MAP_SIZE - PLAYER_RADIUS);
    pos.y = clamp(pos.y, PLAYER_RADIUS, MAP_SIZE - PLAYER_RADIUS);
  }
  return pos;
}

function resolveTiles(pos: Vec2, world: CollisionWorld) {
  const r = PLAYER_RADIUS;
  const minTx = Math.floor((pos.x - r) / TILE_SIZE);
  const maxTx = Math.floor((pos.x + r) / TILE_SIZE);
  const minTy = Math.floor((pos.y - r) / TILE_SIZE);
  const maxTy = Math.floor((pos.y + r) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!world.isSolidTile(tx, ty)) continue;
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
        // 중심이 타일 안에 들어온 경우: 가장 가까운 면 쪽으로 밀어냄
        const left = pos.x - bx;
        const right = bx + TILE_SIZE - pos.x;
        const top = pos.y - by;
        const bottom = by + TILE_SIZE - pos.y;
        const m = Math.min(left, right, top, bottom);
        if (m === left) pos.x = bx - r;
        else if (m === right) pos.x = bx + TILE_SIZE + r;
        else if (m === top) pos.y = by - r;
        else pos.y = by + TILE_SIZE + r;
      }
    }
  }
}

function resolveCircle(pos: Vec2, ox: number, oy: number, or: number) {
  const min = PLAYER_RADIUS + or;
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
