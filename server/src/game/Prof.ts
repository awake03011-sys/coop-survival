/**
 * 46단계: 서버 틱 부분별 시간 재기 (아주 가벼움 — 부분마다 performance.now() 두 번).
 * prof.start("monsters.move") … prof.stop("monsters.move") 로 감싸면 최근 틱들의 합·최대를 모은다.
 * 겹쳐 재도 됨 (예: monsters 안의 monsters.flow). 디버그 "perfParts" 로 표를 받는다.
 */
import { PerformanceObserver, performance } from "node:perf_hooks";

interface Part {
  /** 이번 틱 누적 (ms) */
  cur: number;
  /** 지금 재는 중이면 시작 시각 */
  at: number;
  /** 지난 틱들의 합 · 최대 · 틱 수 */
  sum: number;
  max: number;
  ticks: number;
  /** 부른 횟수 (이번 창) */
  calls: number;
}

class Profiler {
  private parts = new Map<string, Part>();
  private order: string[] = [];
  /** 틱 전체 (같은 창) */
  tickSum = 0;
  tickMax = 0;
  tickN = 0;
  /** 틱 길이 기록 (최근 1200틱 = 1분) — 튀는 틱 분포 */
  private hist: number[] = [];
  /** 틱과 틱 사이 실제 간격 (50ms 여야 함 — 틱 밖 일(상태 보내기·저장·메시지)이 길면 늘어남) */
  gapMax = 0;
  gapOver = 0;
  private lastAt = -1;
  /** GC (가비지 컬렉션) 멈춤 */
  gcN = 0;
  gcMs = 0;
  gcMax = 0;
  /** 46단계: 이 창 동안 서버 프로세스가 쓴 CPU (무료 서버는 CPU 몫이 작아서 이게 넘으면 멈칫함) */
  private cpu0 = process.cpuUsage();
  private wall0 = performance.now();

  private part(name: string): Part {
    let p = this.parts.get(name);
    if (!p) {
      p = { cur: 0, at: -1, sum: 0, max: 0, ticks: 0, calls: 0 };
      this.parts.set(name, p);
      this.order.push(name);
    }
    return p;
  }

  start(name: string) {
    this.part(name).at = performance.now();
  }

  stop(name: string) {
    const p = this.parts.get(name);
    if (!p || p.at < 0) return;
    p.cur += performance.now() - p.at;
    p.at = -1;
    p.calls++;
  }

  /** 틱이 끝날 때 (GameRoom) */
  endTick(tickMs: number) {
    const at = performance.now() - tickMs;
    if (this.lastAt >= 0) {
      const gap = at - this.lastAt;
      if (gap > this.gapMax) this.gapMax = gap;
      if (gap > 75) this.gapOver++;
    }
    this.lastAt = at;
    for (const p of this.parts.values()) {
      p.sum += p.cur;
      if (p.cur > p.max) p.max = p.cur;
      p.ticks++;
      p.cur = 0;
    }
    this.tickSum += tickMs;
    if (tickMs > this.tickMax) this.tickMax = tickMs;
    this.tickN++;
    this.hist.push(tickMs);
    if (this.hist.length > 1200) this.hist.shift();
  }

  /** 틱 밖에서 따로 도는 것 (상태 보내기 · 저장) — 끝나면 바로 한 번으로 셈 */
  once(name: string, ms: number) {
    const p = this.part(name);
    p.sum += ms;
    if (ms > p.max) p.max = ms;
    p.ticks++;
    p.calls++;
  }

  gc(ms: number) {
    this.gcN++;
    this.gcMs += ms;
    if (ms > this.gcMax) this.gcMax = ms;
  }

  reset() {
    for (const p of this.parts.values()) Object.assign(p, { cur: 0, at: -1, sum: 0, max: 0, ticks: 0, calls: 0 });
    this.tickSum = this.tickMax = this.tickN = 0;
    this.gcN = this.gcMs = this.gcMax = 0;
    this.gapMax = this.gapOver = 0;
    this.lastAt = -1;
    this.hist = [];
    this.cpu0 = process.cpuUsage();
    this.wall0 = performance.now();
  }

  report() {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const n = Math.max(1, this.tickN);
    const sorted = [...this.hist].sort((a, b) => a - b);
    const pct = (q: number) => r2(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0);
    return {
      ticks: this.tickN,
      tickAvg: r2(this.tickSum / n),
      tickMax: r2(this.tickMax),
      p50: pct(0.5),
      p95: pct(0.95),
      p99: pct(0.99),
      over50: this.hist.filter((t) => t > 50).length,
      over20: this.hist.filter((t) => t > 20).length,
      gapMax: r2(this.gapMax),
      gapOver75: this.gapOver,
      cpuPct: (() => {
        const c = process.cpuUsage(this.cpu0);
        return r2(((c.user + c.system) / 1000 / Math.max(1, performance.now() - this.wall0)) * 100);
      })(),
      gc: { n: this.gcN, ms: r2(this.gcMs), max: r2(this.gcMax) },
      // 평균은 "틱마다" (틱 밖 것은 한 번마다)
      parts: this.order.map((k) => {
        const p = this.parts.get(k)!;
        return { k, avg: r2(p.sum / Math.max(1, p.ticks)), max: r2(p.max), calls: p.calls };
      }),
    };
  }
}

export const prof = new Profiler();

// GC 멈춤 기록 (node 의 perf_hooks)
try {
  const obs = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) prof.gc(e.duration);
  });
  obs.observe({ entryTypes: ["gc"] });
} catch {
  // GC 기록이 안 되는 환경이면 그냥 건너뜀
}
