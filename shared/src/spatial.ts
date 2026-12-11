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

  clear() {
    this.cells.clear();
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
}
