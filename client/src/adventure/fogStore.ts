import { Room } from "colyseus.js";
import { base64ToBits, fogSet } from "../../../shared/src/constants";
import type { FogEvent, FogInitEvent } from "../../../shared/src/messages";

/**
 * 16단계 모험 모드: 탐험 안개 (팀 공용). 서버가 처음에 전체를, 그다음엔 새로 드러난 칸만 보낸다.
 * 게임 화면(FogOverlay) · 미니맵 · 큰 지도가 함께 읽는다.
 * 접속하자마자 오는 메시지를 놓치지 않게 main.ts 가 방에 들어가자마자 setupFog 를 부른다.
 */
export class FogStore {
  bits: Uint8Array | null = null;
  cols = 0;
  rows = 0;
  cellPx = 128;
  /** 바뀔 때마다 1씩 (그리는 쪽이 다시 그릴지 판단) */
  version = 0;
  explored = 0;

  apply(e: FogInitEvent) {
    this.cols = e.cols;
    this.rows = e.rows;
    this.cellPx = e.cellPx;
    this.bits = base64ToBits(e.data, Math.ceil((e.cols * e.rows) / 8));
    let n = 0;
    for (const b of this.bits) for (let v = b; v; v &= v - 1) n++;
    this.explored = n;
    this.version++;
  }

  reveal(cells: number[]) {
    if (!this.bits) return;
    for (const c of cells) {
      if (c < 0 || c >= this.cols * this.rows) continue;
      fogSet(this.bits, c);
    }
    this.explored += cells.length;
    this.version++;
  }

  /** (col, row) 칸을 가 봤는지. 맵 밖은 가 본 것으로 (가장자리 어둡지 않게) */
  seen(col: number, row: number): boolean {
    if (!this.bits) return true;
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return true;
    const i = row * this.cols + col;
    return (this.bits[i >> 3] & (1 << (i & 7))) !== 0;
  }

  seenAt(x: number, y: number): boolean {
    return this.seen(Math.floor(x / this.cellPx), Math.floor(y / this.cellPx));
  }
}

export const fogStore = new FogStore();

export function setupFog(room: Room) {
  room.onMessage("fogInit", (e: FogInitEvent) => fogStore.apply(e));
  room.onMessage("fog", (e: FogEvent) => fogStore.reveal(e.c));
}
