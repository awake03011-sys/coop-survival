import { INTERPOLATION_DELAY_MS } from "../config";

type Snapshot = { t: number; x: number; y: number };
const MAX_SNAPSHOTS = 30;

/** 서버에서 받은 위치들을 쌓아두고, 약간 과거 시점을 두 스냅샷 사이에서 선형 보간한다. */
export class Interpolator {
  private snapshots: Snapshot[] = [];

  constructor(x: number, y: number) {
    this.push(x, y);
  }

  push(x: number, y: number) {
    this.snapshots.push({ t: performance.now(), x, y });
    if (this.snapshots.length > MAX_SNAPSHOTS) this.snapshots.shift();
  }

  sample(now = performance.now()): { x: number; y: number } {
    const renderTime = now - INTERPOLATION_DELAY_MS;
    const s = this.snapshots;
    if (s.length === 1 || renderTime <= s[0].t) return s[0];

    for (let i = s.length - 1; i > 0; i--) {
      const a = s[i - 1];
      const b = s[i];
      if (renderTime >= a.t && renderTime <= b.t) {
        if (i > 2) s.splice(0, i - 2); // 오래된 스냅샷 정리
        const span = b.t - a.t || 1;
        const alpha = (renderTime - a.t) / span;
        return { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha };
      }
    }
    return s[s.length - 1];
  }
}
