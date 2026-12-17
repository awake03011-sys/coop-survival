// 56단계: 무한 생존 히든 보스 "별빛 용" (내부 이름 sky).
// - 진짜 체력은 여기서 가짐. 몸 3개(머리 · 왼발 · 오른발)는 MonsterSystem.spawnExternal 로 맞는 판정만
// - 서버는 몸 위치 · 공격 판정(띠 · 줄기 · 원 · 고리)만 계산. 불꽃 입자 · 그림은 화면(클라이언트)에서
// - 숫자 · 대사는 shared/src/data/skyDragon.ts
import {
  ALTAR_HP,
  ALTAR_TARGET_ID,
  PLAYER_RADIUS,
  SKY,
  skyDamageMul,
  skyHp,
  skyPhase,
  TILE_SIZE,
  type SkyPattern,
} from "../../../shared/src/constants";
import type { GameState } from "../rooms/schema";
import type { MonsterSystem } from "./MonsterSystem";

export interface SkyContext {
  state: GameState;
  monsters: MonsterSystem;
  now(): number;
  broadcast(type: string, message: unknown): void;
  /** 몬스터 공격처럼 (봇 id "bot:…" · 제단 ALTAR_TARGET_ID 도) */
  damagePlayer(id: string, amount: number): void;
  damageBuilding(id: string, amount: number): void;
  anyBuildingIdAt(tx: number, ty: number): string | undefined;
  forEachBuilding(cb: (id: string, tx: number, ty: number) => void): void;
  botTargets(): { id: string; p: { x: number; y: number } }[];
  /** 살아 있는 제단 자리 (없으면 null) */
  altar(): { x: number; y: number } | null;
  /** 맵 난이도 배율 */
  difficulty(): { hpMul: number; damageMul: number };
  onWin(cycle: number): void;
}

type Side = "L" | "R";

interface Paw {
  id: string;
  hp: number;
  max: number;
  /** 땅에 있음 (내려친 뒤) · 이 시각에 다시 올라감 */
  ground: boolean;
  until: number;
  /** 체력 0 — 약해진 머리가 다시 올라갈 때까지 땅에 늘어져 있음 */
  down: boolean;
  x: number;
  y: number;
}

interface Timer {
  at: number;
  run: () => void;
}

interface Sweep {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  dir: number;
  gaps: [number, number][];
  start: number;
  ms: number;
  thick: number;
  dmg: number;
  build: number;
  hit: Set<string>;
}

interface Fan {
  x: number;
  y: number;
  angles: number[];
  length: number;
  width: number;
  until: number;
  dmg: number;
  build: number;
  hit: Set<string>;
}

interface Wave {
  x: number;
  y: number;
  start: number;
  ms: number;
  r0: number;
  r1: number;
  w: number;
  dmg: number;
  hit: Set<string>;
}

type Shape = (x: number, y: number, pad: number) => boolean;

export interface SkySave {
  cycle: number;
  frac: number;
}

const r2 = (v: number) => Math.round(v);
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export class SkyDragon {
  /** 0 = 없음 · 1 = 등장 연출 · 2 = 싸움 */
  stage = 0;
  cycle = 0;
  hp = 0;
  max = 0;
  phase = 0;
  private dmgMul = 1;
  private head = "";
  private hx = 0;
  private hy = 0;
  private paws: Record<Side, Paw> = { L: this.newPaw(), R: this.newPaw() };
  private weakUntil = 0;
  private weakX = 0;
  private weakY = 0;
  private introUntil = 0;
  private nextCastAt = 0;
  private timers: Timer[] = [];
  private sweeps: Sweep[] = [];
  private fans: Fan[] = [];
  private waves: Wave[] = [];
  /** 테스트: 저절로 공격 멈춤 · 공격마다 센 수 · 맞힌 피해 합 */
  hold = false;
  casts: Record<string, number> = {};
  hits = 0;

  constructor(private ctx: SkyContext) {}

  private newPaw(): Paw {
    return { id: "", hp: 1, max: 1, ground: false, until: 0, down: false, x: 0, y: 0 };
  }

  get active() {
    return this.stage > 0;
  }

  // ───────────────────────── 등장 · 끝 ─────────────────────────

  /** 등장 (cycle 번째). frac: 이어하기로 남은 체력 비율 · quick: 연출 짧게 */
  spawn(cycle: number, opts: { frac?: number; quick?: boolean; mul?: number } = {}) {
    if (this.stage > 0) return;
    const now = this.ctx.now();
    const n = Math.max(1, this.ctx.state.players.size);
    const diff = this.ctx.difficulty();
    this.cycle = Math.max(1, cycle);
    // 59-2단계: 운영자가 부를 때 세기 (체력·공격 배율)
    const mul = Math.max(0.1, opts.mul ?? 1);
    this.max = Math.min(1e9, skyHp(n, diff.hpMul, this.cycle) * mul);
    this.hp = Math.max(1, Math.round(this.max * Math.min(1, Math.max(0.01, opts.frac ?? 1))));
    this.dmgMul = skyDamageMul(n, diff.damageMul, this.cycle) * mul;
    this.phase = skyPhase(this.hp / this.max);
    const c = this.center();
    this.hx = c.x;
    this.hy = c.y - SKY.headUp;
    this.head = this.ctx.monsters.spawnExternal("sky_head", this.hx, this.hy, this.hp / this.max, (a, by) => this.onHit("head", a, by));
    const pawMax = Math.max(1, Math.round(this.max * SKY.pawHpFrac));
    for (const s of ["L", "R"] as Side[]) this.paws[s] = { ...this.newPaw(), hp: pawMax, max: pawMax };
    this.weakUntil = 0;
    this.timers = [];
    this.sweeps = [];
    this.fans = [];
    this.waves = [];
    this.casts = {};
    this.hits = 0;
    const intro = opts.quick ? 1500 : SKY.introMs;
    this.introUntil = now + intro;
    this.nextCastAt = this.introUntil + 800;
    this.stage = 1;
    this.ctx.monsters.setExternal(this.head, { invuln: true, phase: this.phase });
    this.sync();
    this.ctx.broadcast("skyArrive", { cycle: this.cycle, introMs: intro, max: Math.round(this.max), quick: !!opts.quick });
  }

  /** 조용히 없앰 (새 판 · 진 판) */
  reset() {
    if (this.head) this.ctx.monsters.removeOne(this.head);
    for (const s of ["L", "R"] as Side[]) if (this.paws[s].id) this.ctx.monsters.removeOne(this.paws[s].id);
    this.head = "";
    this.paws = { L: this.newPaw(), R: this.newPaw() };
    this.stage = 0;
    this.timers = [];
    this.sweeps = [];
    this.fans = [];
    this.waves = [];
    this.weakUntil = 0;
    this.sync();
  }

  toSave(): SkySave | undefined {
    return this.stage > 0 ? { cycle: this.cycle, frac: Math.round((this.hp / Math.max(1, this.max)) * 10000) / 10000 } : undefined;
  }

  private win() {
    const cycle = this.cycle;
    this.head = ""; // MonsterSystem 이 몸을 지움
    this.reset();
    this.ctx.broadcast("skyDown", { cycle });
    this.ctx.onWin(cycle);
  }

  private sync() {
    const s = this.ctx.state.run.sky;
    s.stage = this.stage;
    s.cycle = this.cycle;
    s.hp = Math.max(0, Math.round(this.hp));
    s.max = Math.round(this.max);
    s.phase = this.phase;
    s.head = this.head;
    s.pawL = this.paws.L.id;
    s.pawR = this.paws.R.id;
    s.pawLHp = r3(this.paws.L.hp / Math.max(1, this.paws.L.max));
    s.pawRHp = r3(this.paws.R.hp / Math.max(1, this.paws.R.max));
    s.pawLDown = this.paws.L.ground;
    s.pawRDown = this.paws.R.ground;
    s.weak = this.weakUntil > 0;
  }

  // ───────────────────────── 맞음 ─────────────────────────

  private onHit(part: "head" | Side, amount: number, _by: string): { frac: number; dead: boolean; dealt?: number } {
    if (this.stage === 0) return { frac: 0, dead: false, dealt: 0 };
    if (part === "head") {
      const mul = this.weakUntil > 0 ? SKY.weakTakeMul : SKY.skyTakeMul;
      const dealt = Math.min(this.hp, Math.max(0, Math.round(amount * mul)));
      this.hp -= dealt;
      if (this.hp <= 0) {
        this.hp = 0;
        this.win();
        return { frac: 0, dead: true, dealt };
      }
      const ph = skyPhase(this.hp / this.max);
      if (ph > this.phase) {
        this.phase = ph;
        this.ctx.monsters.setExternal(this.head, { phase: ph });
        this.ctx.broadcast("skyPhase", { phase: ph, name: SKY.phases[ph].name });
      }
      this.ctx.state.run.sky.hp = Math.round(this.hp);
      this.ctx.state.run.sky.phase = this.phase;
      return { frac: this.hp / this.max, dead: false, dealt };
    }
    const paw = this.paws[part];
    if (!paw.ground || paw.down) return { frac: Math.max(0.001, paw.hp / paw.max), dead: false, dealt: 0 };
    const dealt = Math.min(paw.hp, Math.max(0, Math.round(amount)));
    paw.hp -= dealt;
    if (paw.hp <= 0) {
      paw.hp = 0;
      paw.down = true;
      this.ctx.monsters.setExternal(paw.id, { invuln: true });
      this.ctx.broadcast("skyPawDown", { side: part, x: r2(paw.x), y: r2(paw.y) });
      if (this.paws.L.down && this.paws.R.down) this.weaken();
    }
    this.sync();
    return { frac: Math.max(0.001, paw.hp / paw.max), dead: false, dealt };
  }

  /** 두 앞발이 쓰러짐 → 머리가 내려와 약해짐 (공격 안 함) */
  private weaken() {
    const now = this.ctx.now();
    const c = this.center();
    this.weakUntil = now + SKY.weakMs;
    this.weakX = c.x;
    this.weakY = c.y - 60;
    this.nextCastAt = Math.max(this.nextCastAt, this.weakUntil + 1200);
    // 쓰러진 앞발은 머리가 다시 올라갈 때까지 땅에
    for (const s of ["L", "R"] as Side[]) this.paws[s].until = this.weakUntil;
    this.sync();
    this.ctx.broadcast("skyWeak", { ms: SKY.weakMs, x: r2(this.weakX), y: r2(this.weakY) });
  }

  // ───────────────────────── 매 틱 ─────────────────────────

  update(dtMs: number) {
    if (this.stage === 0) return;
    // 진 판 · 새 판으로 몸이 지워졌으면 조용히 끝
    if (!this.head || !this.ctx.monsters.has(this.head)) {
      this.reset();
      return;
    }
    const now = this.ctx.now();
    const alive = this.alivePlayers();
    this.follow(dtMs);
    if (this.stage === 1 && now >= this.introUntil) {
      this.stage = 2;
      this.ctx.monsters.setExternal(this.head, { invuln: false });
      this.sync();
      this.ctx.broadcast("skyFight", {});
    }
    // 약해짐 끝 → 앞발 체력 가득 · 다시 하늘로
    if (this.weakUntil > 0 && now >= this.weakUntil) {
      this.weakUntil = 0;
      for (const s of ["L", "R"] as Side[]) {
        const p = this.paws[s];
        p.hp = p.max;
        p.down = false;
      }
      this.ctx.broadcast("skyRise", {});
    }
    for (const s of ["L", "R"] as Side[]) {
      const p = this.paws[s];
      if (p.ground && now >= p.until && this.weakUntil === 0) this.liftPaw(s);
    }
    if (this.timers.length) {
      const due = this.timers.filter((t) => now >= t.at);
      if (due.length) {
        this.timers = this.timers.filter((t) => now < t.at);
        for (const t of due) t.run();
      }
    }
    this.updateHazards(now);
    if (this.stage === 2 && !this.hold && this.weakUntil === 0 && now >= this.nextCastAt && alive.length > 0) this.cast(now);
    if (this.dirtySync) {
      this.dirtySync = false;
      this.sync();
    }
  }

  private dirtySync = false;

  /** 머리: 사람들 가운데 위 (약해지면 내려온 자리) 로 천천히 */
  private follow(dtMs: number) {
    let tx: number;
    let ty: number;
    if (this.weakUntil > 0) {
      tx = this.weakX;
      ty = this.weakY;
    } else {
      const c = this.center();
      tx = c.x;
      ty = c.y - SKY.headUp;
    }
    const d = Math.hypot(tx - this.hx, ty - this.hy);
    if (d < 0.5) return;
    const step = Math.min(d, (SKY.followSpeed * (this.weakUntil > 0 ? 2.5 : 1) * dtMs) / 1000);
    this.hx += ((tx - this.hx) / d) * step;
    this.hy += ((ty - this.hy) / d) * step;
    this.ctx.monsters.setExternal(this.head, { x: this.hx, y: this.hy });
  }

  private liftPaw(s: Side) {
    const p = this.paws[s];
    if (p.id) this.ctx.monsters.removeOne(p.id);
    p.id = "";
    p.ground = false;
    p.down = false;
    this.dirtySync = true;
    this.ctx.broadcast("skyLift", { side: s });
  }

  private alivePlayers() {
    const out: { id: string; x: number; y: number }[] = [];
    this.ctx.state.players.forEach((p, id) => {
      if (!p.dead && !p.picking) out.push({ id, x: p.x, y: p.y });
    });
    return out;
  }

  /** 살아 있는 사람들 가운데 (없으면 제단 · 지금 머리 아래) */
  private center(): { x: number; y: number } {
    const alive = this.alivePlayers();
    if (alive.length === 0) {
      const a = this.ctx.altar();
      return a ?? { x: this.hx, y: this.hy + SKY.headUp };
    }
    let x = 0;
    let y = 0;
    for (const p of alive) {
      x += p.x;
      y += p.y;
    }
    return { x: x / alive.length, y: y / alive.length };
  }

  // ───────────────────────── 공격 ─────────────────────────

  private ready(): SkyPattern[] {
    const out: SkyPattern[] = ["sweep", "fan", "meteor"];
    if (!this.paws.L.ground && !this.paws.R.ground && this.weakUntil === 0) out.push("paws");
    return out;
  }

  private cast(now: number, force?: SkyPattern) {
    const ph = SKY.phases[this.phase];
    const ready = this.ready();
    let list: SkyPattern[];
    if (force) list = [force];
    else {
      const pairs = ph.mix ? SKY.mixPairs.filter(([a, b]) => ready.includes(a) && ready.includes(b)) : [];
      if (pairs.length > 0 && Math.random() < 0.6) list = [...pairs[Math.floor(Math.random() * pairs.length)]];
      else list = [ready[Math.floor(Math.random() * ready.length)]];
    }
    const [lo, hi] = SKY.everyMs;
    this.nextCastAt = now + (lo + Math.random() * (hi - lo)) * ph.everyMul;
    for (const p of list) {
      this.casts[p] = (this.casts[p] ?? 0) + 1;
      if (list.length > 1) this.casts.mix = (this.casts.mix ?? 0) + 1;
      if (p === "sweep") this.castSweep(now);
      else if (p === "fan") this.castFan(now);
      else if (p === "paws") this.castPaws(now);
      else this.castMeteor(now);
    }
  }

  /** 테스트: 지금 이 공격 (stage 2 일 때만) */
  forceCast(p: SkyPattern) {
    if (this.stage !== 2) return false;
    if (p === "paws" && !this.ready().includes("paws")) return false;
    this.cast(this.ctx.now(), p);
    return true;
  }

  private dmg(base: number) {
    return Math.max(1, Math.round(base * this.dmgMul));
  }

  private bdmg(base: number) {
    return Math.max(1, Math.round(base * this.dmgMul));
  }

  /** 별불꽃 쓸기: 왼쪽→오른쪽(또는 반대)으로 불벽이 지나감. 가로 빈틈 1~2줄 */
  private castSweep(now: number) {
    const S = SKY.sweep;
    const c = this.center();
    const x0 = c.x - S.halfW;
    const x1 = c.x + S.halfW;
    const y0 = c.y + S.top;
    const y1 = c.y + S.bottom;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const n = S.gaps[0] + Math.floor(Math.random() * (S.gaps[1] - S.gaps[0] + 1));
    const gaps: [number, number][] = [];
    // 첫 빈틈은 누군가 가까이 (닿을 수 있게)
    const alive = this.alivePlayers();
    const t = alive[Math.floor(Math.random() * alive.length)];
    const lo = y0 + 20;
    const hi = y1 - 20 - S.gapH;
    const first = Math.max(lo, Math.min(hi, (t ? t.y : c.y) - S.gapH / 2 + (Math.random() - 0.5) * 160));
    gaps.push([first, first + S.gapH]);
    for (let tries = 0; gaps.length < n && tries < 20; tries++) {
      const a = lo + Math.random() * (hi - lo);
      if (gaps.every(([g0, g1]) => a + S.gapH < g0 - S.gapH * 0.6 || a > g1 + S.gapH * 0.6)) gaps.push([a, a + S.gapH]);
    }
    const g = gaps.map(([a, b]) => [r2(a), r2(b)] as [number, number]);
    this.ctx.broadcast("skyCast", { p: "sweep", x0: r2(x0), x1: r2(x1), y0: r2(y0), y1: r2(y1), dir, gaps: g, warnMs: SKY.warnMs, ms: S.sweepMs, thick: S.thick });
    this.timers.push({
      at: now + SKY.warnMs,
      run: () => this.sweeps.push({ x0, x1, y0, y1, dir, gaps: g, start: this.ctx.now(), ms: S.sweepMs, thick: S.thick, dmg: this.dmg(S.damage), build: this.bdmg(S.build), hit: new Set() }),
    });
  }

  /** 부채 불꽃: 머리에서 여러 줄기 (줄기 사이로 빠져나감) */
  private castFan(now: number) {
    const F = SKY.fan;
    const alive = this.alivePlayers();
    const t = alive[Math.floor(Math.random() * alive.length)] ?? this.center();
    const x = this.hx;
    const y = this.hy;
    const base = Math.atan2(t.y - y, t.x - x);
    const count = F.count + (this.phase >= 2 ? 1 : 0);
    const spread = (F.spreadDeg * Math.PI) / 180;
    const angles: number[] = [];
    for (let i = 0; i < count; i++) angles.push(r3(base - spread / 2 + (spread * i) / (count - 1)));
    this.ctx.broadcast("skyCast", { p: "fan", x: r2(x), y: r2(y), angles, length: F.length, width: F.width, warnMs: SKY.warnMs, ms: F.burnMs });
    this.timers.push({
      at: now + SKY.warnMs,
      run: () => this.fans.push({ x, y, angles, length: F.length, width: F.width, until: this.ctx.now() + F.burnMs, dmg: this.dmg(F.damage), build: this.bdmg(F.build), hit: new Set() }),
    });
  }

  /** 앞발 내려치기: 왼발 → (gapMs 뒤) 오른발. 각각 둥근 충격파. 땅에 stayMs 남음 */
  private castPaws(now: number) {
    const P = SKY.paws;
    const alive = this.alivePlayers();
    const altar = this.ctx.altar();
    const pick = (avoid?: { x: number; y: number }) => {
      if (altar && Math.random() < P.altarChance) return { x: altar.x + (Math.random() - 0.5) * 60, y: altar.y + (Math.random() - 0.5) * 60 };
      const list = avoid && alive.length > 1 ? alive.filter((p) => Math.hypot(p.x - avoid.x, p.y - avoid.y) > P.radius) : alive;
      const t = list[Math.floor(Math.random() * list.length)] ?? this.center();
      return { x: t.x, y: t.y };
    };
    const a = pick();
    let b = pick(a);
    // 같은 자리면 옆으로 비켜 (두 발이 겹치지 않게)
    if (Math.hypot(a.x - b.x, a.y - b.y) < P.radius * 1.6) b = { x: a.x + (Math.random() < 0.5 ? -1 : 1) * P.radius * 2, y: a.y + (Math.random() - 0.5) * 80 };
    const sides: [Side, { x: number; y: number }, number][] = [["L", a, 0], ["R", b, P.gapMs]];
    for (const [side, spot, delay] of sides) {
      this.timers.push({
        at: now + delay,
        run: () => {
          if (this.stage !== 2) return;
          this.ctx.broadcast("skyCast", { p: "paw", side, x: r2(spot.x), y: r2(spot.y), r: P.radius, waveR: P.waveR, warnMs: SKY.warnMs, waveMs: P.waveMs });
          this.timers.push({ at: this.ctx.now() + SKY.warnMs, run: () => this.slam(side, spot.x, spot.y) });
        },
      });
    }
  }

  private slam(side: Side, x: number, y: number) {
    if (this.stage !== 2) return;
    const P = SKY.paws;
    const now = this.ctx.now();
    const dmg = this.dmg(P.damage);
    this.areaHit((px, py, pad) => Math.hypot(px - x, py - y) <= P.radius + pad, dmg, this.bdmg(P.build), new Set(), x - P.radius, y - P.radius, x + P.radius, y + P.radius);
    this.waves.push({ x, y, start: now, ms: P.waveMs, r0: P.radius, r1: P.waveR, w: P.waveW, dmg: Math.max(1, Math.round(dmg * P.waveMul)), hit: new Set() });
    const p = this.paws[side];
    if (p.id) this.ctx.monsters.removeOne(p.id);
    p.x = x;
    p.y = y;
    p.ground = true;
    p.down = p.hp <= 0;
    p.until = now + SKY.stayMs * SKY.phases[this.phase].stayMul;
    p.id = this.ctx.monsters.spawnExternal("sky_paw", x, y, Math.max(0.001, p.hp / p.max), (a, by) => this.onHit(side, a, by));
    if (p.down) this.ctx.monsters.setExternal(p.id, { invuln: true });
    this.sync();
    this.ctx.broadcast("skyPaw", { side, x: r2(x), y: r2(y), id: p.id, stayMs: Math.round(p.until - now), r: P.radius, waveR: P.waveR, waveMs: P.waveMs });
  }

  /** 별똥 비: 떨어질 자리를 원으로 미리 표시 */
  private castMeteor(now: number) {
    const M = SKY.meteor;
    const alive = this.alivePlayers();
    const count = M.count + (this.phase >= 1 ? M.extra : 0);
    const spots: [number, number][] = [];
    for (let i = 0; i < count; i++) {
      const t = alive[i % Math.max(1, alive.length)] ?? this.center();
      const a = Math.random() * Math.PI * 2;
      const d = (i < alive.length ? 0.15 + Math.random() * 0.35 : 0.3 + Math.random() * 0.7) * M.spread;
      spots.push([r2(t.x + Math.cos(a) * d), r2(t.y + Math.sin(a) * d)]);
    }
    // 건물 · 재단 · 봇에도 몇 개
    const extra: { x: number; y: number }[] = [];
    const altar = this.ctx.altar();
    if (altar) extra.push(altar);
    for (const b of this.ctx.botTargets()) extra.push(b.p);
    const c = this.center();
    this.ctx.forEachBuilding((_id, tx, ty) => {
      const bx = (tx + 0.5) * TILE_SIZE;
      const by = (ty + 0.5) * TILE_SIZE;
      if (Math.hypot(bx - c.x, by - c.y) < 900) extra.push({ x: bx, y: by });
    });
    for (let i = 0; i < M.onBuildings && extra.length > 0; i++) {
      const k = Math.floor(Math.random() * extra.length);
      const e = extra.splice(k, 1)[0];
      spots.push([r2(e.x), r2(e.y)]);
    }
    this.ctx.broadcast("skyCast", { p: "meteor", spots, r: M.radius, warnMs: SKY.warnMs });
    this.timers.push({
      at: now + SKY.warnMs,
      run: () => {
        if (this.stage !== 2) return;
        const dmg = this.dmg(M.damage);
        const build = this.bdmg(M.build);
        // 원이 겹쳐도 한 번만
        const hit = new Set<string>();
        for (const [x, y] of spots) this.areaHit((px, py, pad) => Math.hypot(px - x, py - y) <= M.radius + pad, dmg, build, hit, x - M.radius, y - M.radius, x + M.radius, y + M.radius);
        this.ctx.broadcast("skyMeteor", { spots, r: M.radius });
      },
    });
  }

  // ───────────────────────── 판정 ─────────────────────────

  private updateHazards(now: number) {
    if (this.sweeps.length) {
      for (const s of this.sweeps) {
        const t = Math.min(1, (now - s.start) / s.ms);
        const wx = s.dir > 0 ? s.x0 + (s.x1 - s.x0) * t : s.x1 - (s.x1 - s.x0) * t;
        const half = s.thick / 2;
        const inGap = (y: number) => s.gaps.some(([a, b]) => y >= a && y <= b);
        this.areaHit((px, py, pad) => Math.abs(px - wx) <= half + pad && py >= s.y0 - pad && py <= s.y1 + pad && !inGap(py), s.dmg, s.build, s.hit, wx - half, s.y0, wx + half, s.y1);
      }
      this.sweeps = this.sweeps.filter((s) => now < s.start + s.ms);
    }
    if (this.fans.length) {
      for (const f of this.fans) {
        const segs = f.angles.map((a) => ({ bx: f.x + Math.cos(a) * f.length, by: f.y + Math.sin(a) * f.length }));
        const shape: Shape = (px, py, pad) => segs.some((s) => segDist(px, py, f.x, f.y, s.bx, s.by) <= f.width / 2 + pad);
        // 건물은 처음 한 번만 (넓은 사각형을 매 틱 훑지 않게)
        const build = f.hit.has("#b") ? 0 : f.build;
        f.hit.add("#b");
        let minX = f.x;
        let minY = f.y;
        let maxX = f.x;
        let maxY = f.y;
        for (const s of segs) {
          minX = Math.min(minX, s.bx);
          minY = Math.min(minY, s.by);
          maxX = Math.max(maxX, s.bx);
          maxY = Math.max(maxY, s.by);
        }
        this.areaHit(shape, f.dmg, build, f.hit, minX, minY, maxX, maxY);
      }
      this.fans = this.fans.filter((f) => now < f.until);
    }
    if (this.waves.length) {
      for (const w of this.waves) {
        const t = Math.min(1, (now - w.start) / w.ms);
        const r = w.r0 + (w.r1 - w.r0) * t;
        this.areaHit((px, py, pad) => Math.abs(Math.hypot(px - w.x, py - w.y) - r) <= w.w / 2 + pad, w.dmg, 0, w.hit, 0, 0, -1, -1);
      }
      this.waves = this.waves.filter((w) => now < w.start + w.ms);
    }
  }

  /**
   * 모양 안에 든 사람 · 봇 · 제단 · 건물에 피해 (hit 에 든 것은 건너뜀 — 공격 하나에 한 번).
   * 건물은 (x0, y0)–(x1, y1) 사각형 안의 칸만 봄 (x1 < x0 이면 건물 없음)
   */
  private areaHit(inside: Shape, dmg: number, build: number, hit: Set<string>, x0: number, y0: number, x1: number, y1: number) {
    this.ctx.state.players.forEach((p, id) => {
      if (p.dead || p.picking || hit.has(id) || !inside(p.x, p.y, PLAYER_RADIUS * 0.5)) return;
      hit.add(id);
      this.hits += dmg;
      this.ctx.damagePlayer(id, dmg);
    });
    for (const b of this.ctx.botTargets()) {
      if (hit.has(b.id) || !inside(b.p.x, b.p.y, 8)) continue;
      hit.add(b.id);
      this.ctx.damagePlayer(b.id, dmg);
    }
    const altar = this.ctx.altar();
    if (altar && !hit.has(ALTAR_TARGET_ID) && inside(altar.x, altar.y, ALTAR_HP.radius)) {
      hit.add(ALTAR_TARGET_ID);
      this.ctx.damagePlayer(ALTAR_TARGET_ID, dmg);
    }
    if (build <= 0 || x1 < x0) return;
    const tx0 = Math.floor(x0 / TILE_SIZE);
    const ty0 = Math.floor(y0 / TILE_SIZE);
    const tx1 = Math.floor(x1 / TILE_SIZE);
    const ty1 = Math.floor(y1 / TILE_SIZE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const id = this.ctx.anyBuildingIdAt(tx, ty);
        if (!id || hit.has(`b:${id}`) || !inside((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, TILE_SIZE / 2)) continue;
        hit.add(`b:${id}`);
        this.ctx.damageBuilding(id, build);
      }
    }
  }

  // ───────────────────────── 테스트 · 59-2단계 운영자 ─────────────────────────

  get frac() {
    return this.stage > 0 ? this.hp / Math.max(1, this.max) : 0;
  }

  /** 운영자: 다음 페이즈 문턱 바로 아래로. 넘겼으면 true */
  nextPhase(): boolean {
    const next = SKY.phases[this.phase + 1];
    if (this.stage === 0 || !next) return false;
    this.setFrac(Math.min(this.frac, next.below - 0.001));
    return true;
  }

  setFrac(f: number) {
    if (this.stage === 0) return;
    this.hp = Math.max(1, Math.round(this.max * Math.max(0, Math.min(1, f))));
    const ph = skyPhase(this.hp / this.max);
    if (ph !== this.phase) {
      this.phase = ph;
      this.ctx.broadcast("skyPhase", { phase: ph, name: SKY.phases[ph].name });
    }
    if (this.head) this.ctx.monsters.setExternal(this.head, { frac: this.hp / this.max, phase: ph });
    this.sync();
  }

  /** 테스트: 앞발을 지금 땅으로 (내려친 것처럼, 피해 없이) */
  debugGround(side: Side, x: number, y: number) {
    if (this.stage !== 2) return;
    const p = this.paws[side];
    if (p.id) this.ctx.monsters.removeOne(p.id);
    p.x = x;
    p.y = y;
    p.ground = true;
    p.until = this.ctx.now() + 60_000;
    p.id = this.ctx.monsters.spawnExternal("sky_paw", x, y, Math.max(0.001, p.hp / p.max), (a, by) => this.onHit(side, a, by));
    if (p.down) this.ctx.monsters.setExternal(p.id, { invuln: true });
    this.sync();
    this.ctx.broadcast("skyPaw", { side, x: r2(x), y: r2(y), id: p.id, stayMs: 60_000, r: SKY.paws.radius, waveR: SKY.paws.waveR, waveMs: 0 });
  }

  info() {
    return {
      stage: this.stage, cycle: this.cycle, hp: Math.round(this.hp), max: Math.round(this.max), phase: this.phase, dmgMul: Math.round(this.dmgMul * 1000) / 1000,
      head: { id: this.head, x: r2(this.hx), y: r2(this.hy) },
      paws: Object.fromEntries((["L", "R"] as Side[]).map((s) => [s, { id: this.paws[s].id, hp: Math.round(this.paws[s].hp), max: this.paws[s].max, ground: this.paws[s].ground, down: this.paws[s].down, x: r2(this.paws[s].x), y: r2(this.paws[s].y) }])),
      weak: this.weakUntil > 0, casts: this.casts, hits: this.hits, nextCastIn: Math.round(this.nextCastAt - this.ctx.now()),
    };
  }
}

/** 점 (px, py) 와 선분 (ax, ay)–(bx, by) 사이 거리 */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
