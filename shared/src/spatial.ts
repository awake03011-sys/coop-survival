/**
 * 균일 격자 공간 분할. "근처에 있는 것"만 빠르게 찾을 때 쓴다.
 * (몬스터 수가 많아도 전체를 매번 훑지 않도록)
 */
export class SpatialGrid<T extends { x: number; y: number }> {
  private cells = new Map<number, T[]>();

  constructor(private readonly cellSize: number) {}

  private key(cx: number, cy: number) {
    return cx * 4096 + cy; // 맵이 작아서 충돌 없음
  }

  /** 46단계: 칸 배열은 그대로 두고 비우기만 (틱마다 새 배열을 만들지 않게 — 가비지 줄이기) */
  clear() {
    for (const cell of this.cells.values()) cell.length = 0;
  }

  insert(item: T) {
    const k = this.key(Math.floor(item.x / this.cellSize), Math.floor(item.y / this.cellSize));
    let cell = this.cells.get(k);
    if (!cell) this.cells.set(k, (cell = []));
    cell.push(item);
  }

  /** 항목 하나 빼기 (넣을 때와 같은 좌표여야 함) */
  remove(item: T) {
    const k = this.key(Math.floor(item.x / this.cellSize), Math.floor(item.y / this.cellSize));
    const cell = this.cells.get(k);
    if (!cell) return;
    const i = cell.indexOf(item);
    if (i >= 0) cell.splice(i, 1);
  }

  /** 68단계: 항목 옮기기 (옛 칸에서 빼고 지금 좌표 칸에 넣음). 옛 좌표 칸에 없으면 모든 칸에서 찾아 뺌 (겹쳐 들어가지 않게) */
  move(item: T, oldX: number, oldY: number) {
    const k = this.key(Math.floor(oldX / this.cellSize), Math.floor(oldY / this.cellSize));
    const cell = this.cells.get(k);
    const i = cell ? cell.indexOf(item) : -1;
    if (cell && i >= 0) cell.splice(i, 1);
    else
      for (const c of this.cells.values()) {
        const j = c.indexOf(item);
        if (j >= 0) c.splice(j, 1);
      }
    this.insert(item);
  }

  /** (x, y) 에서 range 안에 있을 수 있는 항목들 (대략적 후보, 거리 검사는 호출하는 쪽에서) */
  query(x: number, y: number, range: number, cb: (item: T) => void) {
    const minCx = Math.floor((x - range) / this.cellSize);
    const maxCx = Math.floor((x + range) / this.cellSize);
    const minCy = Math.floor((y - range) / this.cellSize);
    const maxCy = Math.floor((y + range) / this.cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const cell = this.cells.get(this.key(cx, cy));
        if (cell) for (const item of cell) cb(item);
      }
    }
  }

  /** 46단계: query 와 같지만 콜백 대신 out 배열에 담아 줌 (부를 때마다 함수를 만들지 않게). 담은 수를 돌려줌 */
  queryInto(x: number, y: number, range: number, out: T[]): number {
    const minCx = Math.floor((x - range) / this.cellSize);
    const maxCx = Math.floor((x + range) / this.cellSize);
    const minCy = Math.floor((y - range) / this.cellSize);
    const maxCy = Math.floor((y + range) / this.cellSize);
    let n = 0;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const cell = this.cells.get(this.key(cx, cy));
        if (!cell) continue;
        for (let i = 0; i < cell.length; i++) out[n++] = cell[i];
      }
    }
    return n;
  }
}
