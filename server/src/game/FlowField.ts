import { MAP_TILES, TILE_SIZE } from "../../../shared/src/constants";

const DIAG = Math.SQRT2;
/** 건물 칸을 지나가는 비용 = 기본 + 체력 비례 → 돌아갈 길이 너무 멀면 벽을 부수고 지나간다 */
const BUILDING_BASE_COST = 6;
const BUILDING_HP_COST = 1 / 20;

export const enum CellType {
  Free = 0,
  Blocked = 1, // 나무/돌 (지나갈 수 없음, 부술 수도 없음)
  Building = 2, // 벽/모닥불 (부수고 지나갈 수 있음)
}

const NEIGHBORS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, DIAG], [1, -1, DIAG], [-1, 1, DIAG], [-1, -1, DIAG],
];

/**
 * 플로우 필드 길찾기.
 * 살아있는 모든 플레이어 칸에서 출발하는 다익스트라를 한 번 돌려 "각 칸에서 가장 가까운 플레이어까지 거리"를 구한다.
 * 몬스터는 주변 8칸 중 거리가 가장 작은 칸으로 가기만 하면 되므로, 몬스터가 아무리 많아도 길찾기 비용은 한 번뿐이다.
 *
 * 16단계: 맵 크기를 인스턴스마다 (모험 모드는 아주 큼). maxCost 를 주면 플레이어 둘레 그 거리까지만 계산하고,
 * 바뀐 칸만 되돌려서 계산 비용이 맵 크기와 상관없이 일정하다 (그 밖의 몬스터는 플레이어 쪽으로 곧장).
 */
export class FlowField {
  /** 몬스터가 읽는 거리 (계산이 끝난 것). 46단계: 나눠 계산하는 동안에는 back 에 쓰고, 끝나면 바꿔 낌 */
  dist: Float32Array;
  private back: Float32Array;
  private backTouched: number[] = [];
  /** 나눠 계산 중인가 */
  computing = false;
  readonly cells: Uint8Array;
  private buildingCost: Float32Array;
  private heap: MinHeap;
  /** 지난번에 표시한 칸 (다음에 이것만 지움) */
  private marked: number[] = [];
  /** 지난번 계산에서 거리를 쓴 칸 */
  private touched: number[] = [];

  constructor(readonly W = MAP_TILES, private maxCost = Infinity) {
    const n = W * W;
    this.dist = new Float32Array(n).fill(Infinity);
    this.back = new Float32Array(n).fill(Infinity);
    this.cells = new Uint8Array(n);
    this.buildingCost = new Float32Array(n);
    this.heap = new MinHeap(Math.min(n * 4, 1 << 16));
  }

  index(tx: number, ty: number) {
    return ty * this.W + tx;
  }

  inBounds(tx: number, ty: number) {
    return tx >= 0 && ty >= 0 && tx < this.W && ty < this.W;
  }

  /** 맵 상태로 칸 정보 갱신 */
  setCells(blocked: Iterable<number>, buildings: Iterable<{ tx: number; ty: number; hp: number }>) {
    for (const i of this.marked) {
      this.cells[i] = CellType.Free;
      this.buildingCost[i] = 0;
    }
    this.marked.length = 0;
    for (const i of blocked) {
      if (i < 0 || i >= this.cells.length) continue;
      this.cells[i] = CellType.Blocked;
      this.marked.push(i);
    }
    for (const b of buildings) {
      if (!this.inBounds(b.tx, b.ty)) continue;
      const i = this.index(b.tx, b.ty);
      this.cells[i] = CellType.Building;
      this.buildingCost[i] = BUILDING_BASE_COST + b.hp * BUILDING_HP_COST;
      this.marked.push(i);
    }
  }

  /** 한 번에 끝까지 계산 (봇 길찾기처럼 작은 창) */
  compute(targets: Iterable<{ x: number; y: number }>) {
    this.begin(targets);
    this.step(Infinity);
  }

  /**
   * 46단계: 나눠 계산 시작 — 새 거리는 back 에 쓰고, 다 될 때까지 몬스터는 지난 거리(dist)를 그대로 씀.
   * step(n) 을 틱마다 불러 n 칸씩 진행, 끝나면 true (그때 dist 와 back 을 바꿔 낌).
   */
  begin(targets: Iterable<{ x: number; y: number }>) {
    const { back, heap, backTouched } = this;
    for (let k = 0; k < backTouched.length; k++) back[backTouched[k]] = Infinity;
    backTouched.length = 0;
    heap.clear();
    for (const t of targets) {
      const tx = Math.floor(t.x / TILE_SIZE);
      const ty = Math.floor(t.y / TILE_SIZE);
      if (!this.inBounds(tx, ty)) continue;
      const i = this.index(tx, ty);
      if (back[i] === Infinity) backTouched.push(i);
      back[i] = 0;
      heap.push(i, 0);
    }
    this.computing = true;
  }

  /** 최대 budget 칸을 꺼내 계산. 다 끝났으면 true */
  step(budget: number): boolean {
    if (!this.computing) return true;
    const { cells, heap } = this;
    const dist = this.back;
    const touched = this.backTouched;
    const maxCost = this.maxCost;
    const W = this.W;
    const cost = this.buildingCost;
    let n = 0;
    while (heap.size > 0) {
      if (n++ >= budget) return false;
      const d = heap.topPriority();
      const i = heap.pop();
      if (d > dist[i]) continue;
      if (d > maxCost) continue; // 16단계: 플레이어 둘레까지만
      const x = i % W;
      const y = (i - x) / W;
      const left = x > 0;
      const right = x < W - 1;
      const up = y > 0;
      const down = y < W - 1;

      // 상하좌우
      if (left) relax(i - 1, d + 1);
      if (right) relax(i + 1, d + 1);
      if (up) relax(i - W, d + 1);
      if (down) relax(i + W, d + 1);
      // 대각선은 양옆이 모두 비어 있을 때만 (모서리 끼임 방지)
      if (left && up && cells[i - 1] === 0 && cells[i - W] === 0) relax(i - W - 1, d + DIAG);
      if (right && up && cells[i + 1] === 0 && cells[i - W] === 0) relax(i - W + 1, d + DIAG);
      if (left && down && cells[i - 1] === 0 && cells[i + W] === 0) relax(i + W - 1, d + DIAG);
      if (right && down && cells[i + 1] === 0 && cells[i + W] === 0) relax(i + W + 1, d + DIAG);
    }
    // 다 됨 → 바꿔 끼우기 (지난 거리는 다음 계산의 back 이 됨)
    const old = this.dist;
    this.dist = this.back;
    this.back = old;
    const ot = this.touched;
    this.touched = this.backTouched;
    this.backTouched = ot;
    this.computing = false;
    return true;

    function relax(ni: number, base: number) {
      if (cells[ni] === CellType.Blocked) return;
      const nd = base + cost[ni];
      if (nd < dist[ni]) {
        if (dist[ni] === Infinity) touched.push(ni);
        dist[ni] = nd;
        heap.push(ni, nd);
      }
    }
  }

  /**
   * (tx, ty) 에서 다음으로 갈 칸. 갈 곳이 없으면 null.
   * 몬스터 쪽에서 보는 방향이므로 "이웃 칸 거리 + 그 칸의 건물 비용"이 가장 작은 칸을 고른다.
   */
  nextStep(tx: number, ty: number): { tx: number; ty: number; building: boolean } | null {
    let best: { tx: number; ty: number; building: boolean } | null = null;
    let bestD = this.inBounds(tx, ty) ? this.dist[this.index(tx, ty)] : Infinity;

    for (const [dx, dy] of NEIGHBORS) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (!this.inBounds(nx, ny)) continue;
      const ni = this.index(nx, ny);
      if (this.cells[ni] === CellType.Blocked) continue;
      if (dx !== 0 && dy !== 0) {
        if (!this.inBounds(tx + dx, ty) || !this.inBounds(tx, ty + dy)) continue;
        if (this.cells[this.index(tx + dx, ty)] !== CellType.Free) continue;
        if (this.cells[this.index(tx, ty + dy)] !== CellType.Free) continue;
      }
      const d = this.dist[ni];
      if (d < bestD) {
        bestD = d;
        best = { tx: nx, ty: ny, building: this.cells[ni] === CellType.Building };
      }
    }
    return best;
  }
}

/** (인덱스, 우선순위) 이진 힙 */
class MinHeap {
  private ids: Int32Array;
  private pri: Float32Array;
  size = 0;

  constructor(capacity: number) {
    this.ids = new Int32Array(capacity);
    this.pri = new Float32Array(capacity);
  }

  clear() {
    this.size = 0;
  }

  push(id: number, p: number) {
    if (this.size >= this.ids.length) this.grow();
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.pri[parent] <= p) break;
      this.ids[i] = this.ids[parent];
      this.pri[i] = this.pri[parent];
      i = parent;
    }
    this.ids[i] = id;
    this.pri[i] = p;
  }

  topPriority() {
    return this.pri[0];
  }

  pop(): number {
    const topId = this.ids[0];
    const lastId = this.ids[--this.size];
    const lastP = this.pri[this.size];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= this.size) break;
      if (c + 1 < this.size && this.pri[c + 1] < this.pri[c]) c++;
      if (this.pri[c] >= lastP) break;
      this.ids[i] = this.ids[c];
      this.pri[i] = this.pri[c];
      i = c;
    }
    this.ids[i] = lastId;
    this.pri[i] = lastP;
    return topId;
  }

  private grow() {
    const ids = new Int32Array(this.ids.length * 2);
    const pri = new Float32Array(this.pri.length * 2);
    ids.set(this.ids);
    pri.set(this.pri);
    this.ids = ids;
    this.pri = pri;
  }
}
