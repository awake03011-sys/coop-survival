// 56단계: 무한 생존 히든 보스 "별빛 용" (내부 이름 sky).
// - 진짜 체력은 여기서 가짐. 몸 3개(머리 · 왼발 · 오른발)는 MonsterSystem.spawnExternal 로 맞는 판정만
// - 서버는 몸 위치 · 공격 판정(광선 · 원 · 고리 · 파도 · 갈라진 땅)만 계산. 입자 · 흔들림 · 그림은 화면(클라이언트)에서
// - 59단계: 추적 앞발 · 별빛 브레스(X자) · 별똥 비 · 별의 포효. 대시 무적이면 안 맞고 "✨ 회피!"
// - 숫자 · 대사는 shared/src/data/skyDragon.ts
import {
  ALTAR_HP,
  ALTAR_TARGET_ID,
  DASH,
  PLAYER_RADIUS,
  SKY,
  skyDamageMul,
  skyHitFrac,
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
  /** 59단계: 최대 체력 (사람 · 봇 "bot:…" · 제단) — 피해는 최대 체력 비율 */
  maxHpOf(id: string): number;
  /** 대시 무적 중인가 (대시 타이밍이면 모든 공격을 피함) */
  dashInvuln(id: string): boolean;
  /** 갈라진 땅: 잠깐 느려짐 */
  slowPlayer(id: string, ms: number): void;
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

interface Track {
  side: Side;
  /** 따라가는 사람 (없으면 제단 · 가운데 자리 그대로) */
  target: string | null;
  x: number;
  y: number;
  lockAt: number;
  slamAt: number;
  locked: boolean;
  /** 연속 내려찍기의 마지막 두 발 (땅에 남음) */
  last: boolean;
}

interface Beam {
  x0: number;
  cy: number;
  dir: number;
  start: number;
  ms: number;
  /** 줄마다 기울기 (tan, 0 = 세로) — 분노면 두 줄 X자 */
  tilts: number[];
  prevX: number;
  frac: number;
  build: number;
  hit: Set<string>;
  dodged: Set<string>;
}

interface Ring {
  x: number;
  y: number;
  start: number;
  ms: number;
  r0: number;
  r1: number;
  w: number;
  frac: number;
  hit: Set<string>;
  dodged: Set<string>;
}

interface RoarWave {
  cx: number;
  y0: number;
  y1: number;
  start: number;
  ms: number;
  prevY: number;
  safe: [number, number][];
  frac: number;
  build: number;
  hit: Set<string>;
  dodged: Set<string>;
}

interface Crack {
  x: number;
  y: number;
  until: number;
}

type Shape = (x: number, y: number, pad: number) => boolean;

/** 60단계: 별가루 덩어리 */
interface Dust {
  id: number;
  x: number;
  y: number;
  until: number;
  /** 남은 캐기 횟수 */
  work: number;
}

/** 60단계: 별가루 던지기 결과 (화면 효과용) */
export interface SkyThrowResult {
  part: "head" | Side;
  tx: number;
  ty: number;
  dealt: number;
}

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
  private tracks: Track[] = [];
  private beams: Beam[] = [];
  private rings: Ring[] = [];
  private waves: RoarWave[] = [];
  private cracks: Crack[] = [];
  /** 60단계: 별가루 덩어리 */
  private dust: Dust[] = [];
  private dustSeq = 0;
  private dustDirty = false;
  /** 사람 · 봇 피해 배율 (운영자가 부를 때 세기) */
  private hitMul = 1;
  /** 브레스(대시가 꼭 필요한 공격)가 끝난 시각 */
  private lastBreathEnd = -Infinity;
  private lastKind: SkyPattern | "" = "";
  /** 포효: 지난 문턱 수 · 다음 공격이 포효 · 포효 중(비 멈춤) · 안전한 원 */
  private roarsDone = 0;
  private pendingRoar = false;
  private roarUntil = 0;
  private roarSafe: [number, number][] = [];
  private nextRainAt = 0;
  /** 테스트: 저절로 공격 멈춤 · 공격마다 센 수 · 맞힌 피해 합 · 대시로 피한 수 */
  hold = false;
  casts: Record<string, number> = {};
  hits = 0;
  dodges = 0;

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
    this.hitMul = Math.min(3, mul);
    this.phase = skyPhase(this.hp / this.max);
    // 이어하기 · 운영자 체력: 이미 지난 포효 문턱은 건너뜀
    this.roarsDone = SKY.roar.at.filter((a) => this.hp / this.max < a).length;
    this.pendingRoar = false;
    this.lastBreathEnd = -Infinity;
    this.lastKind = "";
    const c = this.center();
    this.hx = c.x;
    this.hy = c.y - SKY.headUp;
    this.head = this.ctx.monsters.spawnExternal("sky_head", this.hx, this.hy, this.hp / this.max, (a, by) => this.onHit("head", a, by));
    const pawMax = Math.max(1, Math.round(this.max * SKY.pawHpFrac));
    for (const s of ["L", "R"] as Side[]) this.paws[s] = { ...this.newPaw(), hp: pawMax, max: pawMax };
    this.weakUntil = 0;
    this.clearAttacks();
    this.casts = {};
    this.hits = 0;
    this.dodges = 0;
    const intro = opts.quick ? 1500 : SKY.introMs;
    this.introUntil = now + intro;
    this.nextCastAt = this.introUntil + 800;
    this.stage = 1;
    this.ctx.monsters.setExternal(this.head, { invuln: true, phase: this.phase });
    this.sync();
    this.ctx.broadcast("skyArrive", { cycle: this.cycle, introMs: intro, max: Math.round(this.max), quick: !!opts.quick });
  }

  /** 68단계: 머리 그림은 사람마다 자기 화면 위쪽 가운데에 보임 → 그 사람의 공격 · 스킬은 "그 사람 머리 위 headUp" 에
   *  머리가 있는 것으로 판정 (여럿이 떨어져 있어도 보이는 대로 맞음). 약해져 내려온 머리 · 등장 중은 그대로 */
  withViewOf<T>(x: number, y: number, fn: () => T): T {
    if (this.stage !== 2 || !this.head || this.weakUntil > 0 || !this.ctx.monsters.has(this.head)) return fn();
    this.ctx.monsters.setExternal(this.head, { x, y: y - SKY.headUp });
    try {
      return fn();
    } finally {
      if (this.head && this.ctx.monsters.has(this.head)) this.ctx.monsters.setExternal(this.head, { x: this.hx, y: this.hy });
    }
  }

  /** 조용히 없앰 (새 판 · 진 판) */
  reset() {
    if (this.head) this.ctx.monsters.removeOne(this.head);
    for (const s of ["L", "R"] as Side[]) if (this.paws[s].id) this.ctx.monsters.removeOne(this.paws[s].id);
    this.head = "";
    this.paws = { L: this.newPaw(), R: this.newPaw() };
    this.stage = 0;
    this.clearAttacks();
    this.weakUntil = 0;
    this.sync();
  }

  private clearAttacks() {
    this.timers = [];
    this.tracks = [];
    this.beams = [];
    this.rings = [];
    this.waves = [];
    this.cracks = [];
    this.roarUntil = 0;
    this.roarSafe = [];
    if (this.dust.length) {
      this.dust = [];
      this.dustDirty = true;
      this.flushDust();
    }
  }

  toSave(): SkySave | undefined {
    return this.stage > 0 ? { cycle: this.cycle, frac: Math.round((this.hp / Math.max(1, this.max)) * 10000) / 10000 } : undefined;
  }

  /** 62단계 운영자: 바로 이기기 */
  forceWin() {
    if (this.stage !== 2) return;
    const head = this.head;
    this.win();
    // 맞아서 쓰러진 게 아니라 몸이 남아 있음 → 같이 지움
    if (head) this.ctx.monsters.removeOne(head);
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
      return this.damageHead(Math.round(amount * mul));
    }
    return this.damagePaw(part, amount);
  }

  /** 머리에 피해 (받는 피해 배율은 이미 곱한 값) */
  /** direct: 몬스터 피해 판정을 거치지 않음 (별가루 · 노포) → 몸 체력바 · 쓰러진 몸도 여기서 */
  private damageHead(amount: number, direct = false): { frac: number; dead: boolean; dealt: number } {
    {
      const dealt = Math.min(this.hp, Math.max(0, Math.round(amount)));
      this.hp -= dealt;
      if (this.hp <= 0) {
        this.hp = 0;
        if (direct && this.head) this.ctx.monsters.removeOne(this.head);
        this.win();
        return { frac: 0, dead: true, dealt };
      }
      const ph = skyPhase(this.hp / this.max);
      if (ph > this.phase) {
        this.phase = ph;
        this.ctx.monsters.setExternal(this.head, { phase: ph });
        this.ctx.broadcast("skyPhase", { phase: ph, name: SKY.phases[ph].name, rage: SKY.phases[ph].rage });
      }
      this.checkRoar();
      this.ctx.state.run.sky.hp = Math.round(this.hp);
      this.ctx.state.run.sky.phase = this.phase;
      if (direct && this.head) this.ctx.monsters.setExternal(this.head, { frac: this.hp / this.max });
      return { frac: this.hp / this.max, dead: false, dealt };
    }
  }

  private damagePaw(part: Side, amount: number, direct = false): { frac: number; dead: boolean; dealt: number } {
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
    this.updateTracks(now, dtMs);
    this.updateHazards(now);
    this.updateCracks(now);
    this.updateDust(now);
    const fighting = this.stage === 2 && !this.hold && this.weakUntil === 0 && alive.length > 0;
    if (fighting && now >= this.nextCastAt) this.cast(now);
    // 페이즈 2부터: 별똥 비가 계속 깔림 (포효 중엔 멈춤)
    if (fighting && SKY.phases[this.phase].rain && now >= this.roarUntil && now >= this.nextRainAt) {
      const [lo, hi] = SKY.meteor.rainEveryMs;
      this.nextRainAt = now + lo + Math.random() * (hi - lo);
      this.castMeteor(now, true);
    }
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

  // ───────────────────────── 공격 (59단계) ─────────────────────────

  /** 대시가 꼭 필요한 공격(브레스)이 끝나고 다음 브레스가 닿기 시작해도 되는 시각 */
  private breathOkAt(): number {
    return this.lastBreathEnd + DASH.cooldownMs + SKY.dashSpareMs;
  }

  private pawsReady() {
    return this.tracks.length === 0 && !this.paws.L.ground && !this.paws.R.ground && this.weakUntil === 0;
  }

  /** 다음 공격 고르기 · 페이즈 1: 앞발 ↔ 브레스 번갈아 · 페이즈 2+: 브레스 + 앞발 동시에 */
  private cast(now: number, force?: SkyPattern | "x") {
    const ph = SKY.phases[this.phase];
    let list: (SkyPattern | "x")[];
    if (force) list = [force];
    else if (this.pendingRoar) {
      this.pendingRoar = false;
      list = ["roar"];
    } else {
      const breath = now + SKY.breath.warnMs >= this.breathOkAt();
      const paws = this.pawsReady();
      if (ph.together && breath && paws) list = ["breath", "paws"];
      else if (!ph.together && breath && paws) list = [this.lastKind === "paws" ? "breath" : "paws"];
      else if (paws) list = ["paws"];
      else if (breath) list = ["breath"];
      else list = ["meteor"];
    }
    let end = now;
    for (const p of list) {
      this.casts[p] = (this.casts[p] ?? 0) + 1;
      if (list.length > 1) this.casts.mix = (this.casts.mix ?? 0) + 1;
      if (p === "breath" || p === "x") end = Math.max(end, this.castBreath(now, p === "x" || ph.rage));
      else if (p === "paws") end = Math.max(end, this.castPaws(now));
      else if (p === "roar") end = Math.max(end, this.castRoar(now));
      else end = Math.max(end, this.castMeteor(now, false));
      if (p !== "meteor") this.lastKind = p === "x" ? "breath" : p;
    }
    const [lo, hi] = ph.gap;
    this.nextCastAt = end + lo + Math.random() * (hi - lo);
  }

  /** 테스트 · 운영자: 지금 이 공격 (stage 2 일 때만). "x" = 분노 X자 브레스 */
  forceCast(p: SkyPattern | "x") {
    if (this.stage !== 2) return false;
    if (p === "paws" && this.tracks.length > 0) return false;
    if (p === "paws") for (const s of ["L", "R"] as Side[]) if (this.paws[s].ground && !this.paws[s].down) this.liftPaw(s);
    this.cast(this.ctx.now(), p);
    return true;
  }

  /** 사람 · 봇이 맞는 최대 체력 비율 */
  private hitFrac(base: number) {
    return skyHitFrac(base, this.ctx.difficulty().damageMul, this.cycle) * this.hitMul;
  }

  private bdmg(base: number) {
    return Math.max(1, Math.round(base * this.dmgMul));
  }

  // ── 별빛 브레스 ──

  /** 굵은 세로 광선이 한쪽 끝에서 반대쪽 끝까지 바닥을 쓸고 감 (틈 없음). x: 두 줄이 X자로. 끝나는 시각 */
  private castBreath(now: number, x: boolean): number {
    const B = SKY.breath;
    const c = this.center();
    const dir = Math.random() < 0.5 ? 1 : -1;
    const x0 = c.x - dir * B.halfW;
    const ms = Math.round(((B.halfW * 2) / B.speed) * 1000);
    const t = Math.tan((B.xDeg * Math.PI) / 180);
    const tilts = x ? [r3(t), r3(-t)] : [0];
    this.ctx.broadcast("skyCast", { p: "breath", x0: r2(x0), cy: r2(c.y), dir, halfH: B.halfH, speed: B.speed, ms, width: B.width, drawWidth: B.drawWidth, tilts, warnMs: B.warnMs, trailMs: B.trailMs });
    const start = now + B.warnMs;
    this.timers.push({
      at: start,
      run: () => {
        if (this.stage !== 2) return;
        this.beams.push({ x0, cy: c.y, dir, start: this.ctx.now(), ms, tilts, prevX: x0, frac: this.hitFrac(B.hit), build: this.bdmg(B.build), hit: new Set(), dodged: new Set() });
      },
    });
    this.lastBreathEnd = start + ms;
    return start + ms;
  }

  // ── 추적 앞발 ──

  /** 양발 번갈아 n 번: 그림자가 trackMs 따라오다 멈춤 → lockMs 노란 원 → 내려찍기. 끝나는 시각 */
  private castPaws(now: number): number {
    const P = SKY.paws;
    const [lo, hi] = P.count[Math.min(this.phase, P.count.length - 1)];
    const n = lo + Math.floor(Math.random() * (hi - lo + 1));
    const gap = P.gapMs[Math.min(this.phase, P.gapMs.length - 1)];
    const alive = this.alivePlayers();
    const altar = this.ctx.altar();
    const rage = SKY.phases[this.phase].rage;
    // 분노: 두 발이 서로 다른 사람을 (둘 이상일 때)
    const first = alive[Math.floor(Math.random() * alive.length)]?.id ?? null;
    const second = rage && alive.length > 1 ? alive.filter((p) => p.id !== first)[Math.floor(Math.random() * (alive.length - 1))].id : first;
    let end = now;
    for (let i = 0; i < n; i++) {
      const side: Side = i % 2 === 0 ? "L" : "R";
      const at = now + i * gap;
      const useAltar = !!altar && Math.random() < P.altarChance;
      const target = useAltar ? null : side === "L" ? first : second;
      this.timers.push({ at, run: () => this.startTrack(side, target, i === n - 1 || i === n - 2) });
      end = at + P.trackMs + P.lockMs;
    }
    return end;
  }

  private startTrack(side: Side, target: string | null, last: boolean) {
    if (this.stage !== 2 || this.weakUntil > 0) return;
    const P = SKY.paws;
    const now = this.ctx.now();
    // 땅에 있던 그 발은 다시 하늘로 (쓰러진 발은 그대로 둠)
    const paw = this.paws[side];
    if (paw.ground && !paw.down) this.liftPaw(side);
    const tp = target ? this.ctx.state.players.get(target) : undefined;
    const start = tp && !tp.dead ? { x: tp.x, y: tp.y } : (this.ctx.altar() ?? this.center());
    const tr: Track = { side, target: tp && !tp.dead ? target : null, x: start.x, y: start.y, lockAt: now + P.trackMs, slamAt: now + P.trackMs + P.lockMs, locked: false, last };
    // 재단을 노리는 발은 따라가지 않고 바로 재단 자리
    this.tracks.push(tr);
    this.ctx.broadcast("skyCast", { p: "track", side, target: tr.target ?? "", x: r2(tr.x), y: r2(tr.y), ms: P.trackMs });
  }

  /** 그림자: 노리는 사람을 따라감 (사람보다 빠르게, 약간 늦게) → 멈춤 → 내려찍기 */
  private updateTracks(now: number, dtMs: number) {
    const P = SKY.paws;
    for (const t of this.tracks) {
      if (!t.locked) {
        const p = t.target ? this.ctx.state.players.get(t.target) : undefined;
        if (p && !p.dead) {
          const d = Math.hypot(p.x - t.x, p.y - t.y);
          const step = Math.min(d, (P.followSpeed * dtMs) / 1000);
          if (d > 0.5) {
            t.x += ((p.x - t.x) / d) * step;
            t.y += ((p.y - t.y) / d) * step;
          }
        }
        if (now >= t.lockAt) {
          t.locked = true;
          this.ctx.broadcast("skyCast", { p: "paw", side: t.side, x: r2(t.x), y: r2(t.y), r: P.radius, rings: P.rings, ringW: P.ringW, warnMs: P.lockMs });
        }
      }
      if (t.locked && now >= t.slamAt) this.slam(t);
    }
    this.tracks = this.tracks.filter((t) => !(t.locked && now >= t.slamAt));
  }

  private slam(t: Track) {
    if (this.stage !== 2) return;
    const P = SKY.paws;
    const now = this.ctx.now();
    const { x, y, side } = t;
    // 내려찍은 자리 + 두 겹 충격파는 같은 공격 (한 번만 맞음)
    const hit = new Set<string>();
    const dodged = new Set<string>();
    const frac = this.hitFrac(P.hit);
    this.areaHit((px, py, pad) => Math.hypot(px - x, py - y) <= P.radius + pad, frac, this.bdmg(P.build), hit, dodged, x - P.radius, y - P.radius, x + P.radius, y + P.radius);
    for (const r of P.rings) this.rings.push({ x, y, start: now, ms: r.ms, r0: P.radius, r1: r.r1, w: P.ringW, frac: this.hitFrac(P.ringHit), hit, dodged });
    this.cracks.push({ x, y, until: now + P.crackMs });
    for (let i = 0; i < SKY.dust.perSlam; i++) this.addDust(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 30, now);
    const p = this.paws[side];
    if (p.id) this.ctx.monsters.removeOne(p.id);
    p.x = x;
    p.y = y;
    p.ground = true;
    p.down = p.hp <= 0;
    // 연속 내려찍기 중엔 다음 추적 때 다시 들림 · 마지막 두 발은 stayMs 동안 땅에 남음 (그때 앞발을 때림)
    p.until = now + (t.last ? SKY.stayMs * SKY.phases[this.phase].stayMul : 60_000);
    p.id = this.ctx.monsters.spawnExternal("sky_paw", x, y, Math.max(0.001, p.hp / p.max), (a, by) => this.onHit(side, a, by));
    if (p.down) this.ctx.monsters.setExternal(p.id, { invuln: true });
    this.sync();
    this.ctx.broadcast("skyPaw", { side, x: r2(x), y: r2(y), id: p.id, stayMs: Math.round(p.until - now), r: P.radius, rings: P.rings, ringW: P.ringW, crackMs: P.crackMs, crackR: P.crackR });
  }

  // ── 별똥 비 ──

  /** 떨어질 자리를 동그라미로 warnMs 예고. rain: 페이즈 2부터 계속 깔리는 몇 개. 끝나는 시각 */
  private castMeteor(now: number, rain: boolean): number {
    const M = SKY.meteor;
    const alive = this.alivePlayers();
    const count = rain ? M.rainCount : M.count;
    const spots: [number, number][] = [];
    for (let i = 0; i < count; i++) {
      const t = alive[i % Math.max(1, alive.length)] ?? this.center();
      const a = Math.random() * Math.PI * 2;
      // 사람마다 하나는 바로 발밑 (가만히 있으면 맞음) · 나머지는 둘레에
      const d = i < alive.length ? Math.random() * 30 : (0.25 + Math.random() * 0.75) * M.spread;
      spots.push([r2(t.x + Math.cos(a) * d), r2(t.y + Math.sin(a) * d)]);
    }
    if (!rain) {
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
        const e = extra.splice(Math.floor(Math.random() * extra.length), 1)[0];
        spots.push([r2(e.x), r2(e.y)]);
      }
    }
    if (rain) this.casts.rain = (this.casts.rain ?? 0) + 1;
    this.ctx.broadcast("skyCast", { p: "meteor", spots, r: M.radius, warnMs: M.warnMs, rain });
    this.timers.push({
      at: now + M.warnMs,
      run: () => {
        if (this.stage !== 2) return;
        const frac = this.hitFrac(M.hit);
        const build = this.bdmg(M.build);
        // 원이 겹쳐도 한 번만
        const hit = new Set<string>();
        const dodged = new Set<string>();
        for (const [x, y] of spots) this.areaHit((px, py, pad) => Math.hypot(px - x, py - y) <= M.radius + pad, frac, build, hit, dodged, x - M.radius, y - M.radius, x + M.radius, y + M.radius);
        this.ctx.broadcast("skyMeteor", { spots, r: M.radius });
        // 60단계: 별똥이 떨어진 자리에 가끔 별가루
        const t = this.ctx.now();
        for (const [x, y] of spots) if (Math.random() < SKY.dust.meteorChance) this.addDust(x, y, t);
      },
    });
    return now + M.warnMs;
  }

  // ── 별의 포효 ──

  /** 고개를 들고 chargeMs 모음 → 화면 전체를 덮는 별빛 파도 (위→아래). 안전한 원 몇 개만. 끝나는 시각 */
  private castRoar(now: number): number {
    const R = SKY.roar;
    const c = this.center();
    const alive = this.alivePlayers();
    const count = R.safe[Math.min(R.safe.length - 1, Math.max(0, this.roarsDone - 1))];
    const safe: [number, number][] = [];
    const place = (from: { x: number; y: number }, [lo, hi]: [number, number]) => {
      for (let k = 0; k < 12; k++) {
        const a = Math.random() * Math.PI * 2;
        const d = lo + Math.random() * (hi - lo);
        const x = from.x + Math.cos(a) * d;
        const y = from.y + Math.sin(a) * d * 0.75;
        // 다른 사람이 서 있는 자리(걸어 닿는 원)와 겹치지 않게
        if (safe.every(([sx, sy]) => Math.hypot(sx - x, sy - y) > R.safeR * 2.4)) return void safe.push([r2(x), r2(y)]);
      }
    };
    for (let i = 0; i < count - 1; i++) place(alive[i % Math.max(1, alive.length)] ?? c, R.walkDist);
    // 마지막 하나는 대시로만 닿는 거리
    place(alive[0] ?? c, R.dashDist);
    this.roarSafe = safe;
    this.roarUntil = now + R.chargeMs + R.waveMs;
    const y0 = c.y - R.halfH;
    const y1 = c.y + R.halfH;
    this.ctx.broadcast("skyCast", { p: "roar", safe, r: R.safeR, warnMs: R.chargeMs, ms: R.waveMs, x0: r2(c.x - R.halfW), x1: r2(c.x + R.halfW), y0: r2(y0), y1: r2(y1), waveH: R.waveH });
    this.timers.push({
      at: now + R.chargeMs,
      run: () => {
        if (this.stage !== 2) return;
        this.waves.push({ cx: c.x, y0, y1, start: this.ctx.now(), ms: R.waveMs, prevY: y0, safe, frac: this.hitFrac(R.hit), build: this.bdmg(R.build), hit: new Set(), dodged: new Set() });
        this.ctx.broadcast("skyRoar", {});
      },
    });
    return now + R.chargeMs + R.waveMs;
  }

  /** 체력이 포효 문턱(70% · 40% · 10%)을 넘으면 다음 공격을 포효로 */
  private checkRoar() {
    const f = this.hp / Math.max(1, this.max);
    let k = 0;
    SKY.roar.at.forEach((a, i) => {
      if (f < a) k = i + 1;
    });
    if (k > this.roarsDone) {
      this.roarsDone = k;
      this.pendingRoar = true;
      // 곧바로 (지금 공격 간격이 길어도)
      this.nextCastAt = Math.min(this.nextCastAt, this.ctx.now() + 600);
    }
  }

  // ───────────────────────── 판정 ─────────────────────────

  private updateHazards(now: number) {
    if (this.beams.length) {
      const B = SKY.breath;
      for (const b of this.beams) {
        const t = Math.min(1, (now - b.start) / b.ms);
        const cx = b.x0 + b.dir * B.halfW * 2 * t;
        const from = b.prevX;
        b.prevX = cx;
        for (const tilt of b.tilts) {
          const hw = B.width / 2 / Math.cos(Math.atan(tilt));
          // 지난 틱 자리에서 지금 자리까지 쓸고 지나간 곳 (빠른 광선이 사람을 건너뛰지 않게)
          const inside: Shape = (px, py, pad) => {
            if (Math.abs(py - b.cy) > B.halfH + pad) return false;
            const off = (py - b.cy) * tilt;
            const a = px - (from + off);
            const c = px - (cx + off);
            return (a > 0) !== (c > 0) || Math.min(Math.abs(a), Math.abs(c)) <= hw + pad;
          };
          const lo = Math.min(from, cx) - hw - Math.abs(tilt) * B.halfH;
          const hi = Math.max(from, cx) + hw + Math.abs(tilt) * B.halfH;
          this.areaHit(inside, b.frac, b.build, b.hit, b.dodged, lo, b.cy - B.halfH, hi, b.cy + B.halfH);
        }
      }
      this.beams = this.beams.filter((b) => now < b.start + b.ms);
    }
    if (this.rings.length) {
      for (const w of this.rings) {
        const t = Math.min(1, (now - w.start) / w.ms);
        const r = w.r0 + (w.r1 - w.r0) * t;
        if (now - w.start < SKY.paws.ringHitDelayMs) continue;
        this.areaHit((px, py, pad) => Math.abs(Math.hypot(px - w.x, py - w.y) - r) <= w.w / 2 + pad, w.frac, 0, w.hit, w.dodged, 0, 0, -1, -1);
      }
      this.rings = this.rings.filter((w) => now < w.start + w.ms);
    }
    if (this.waves.length) {
      const R = SKY.roar;
      for (const w of this.waves) {
        const t = Math.min(1, (now - w.start) / w.ms);
        const y = w.y0 + (w.y1 - w.y0) * t;
        const from = w.prevY;
        w.prevY = y;
        const safe = (px: number, py: number) => w.safe.some(([sx, sy]) => Math.hypot(px - sx, py - sy) <= R.safeR);
        const inside: Shape = (px, py, pad) => Math.abs(px - w.cx) <= R.halfW + pad && py >= from - R.waveH / 2 - pad && py <= y + R.waveH / 2 + pad && !safe(px, py);
        this.areaHit(inside, w.frac, w.build, w.hit, w.dodged, w.cx - R.halfW, from - R.waveH / 2, w.cx + R.halfW, y + R.waveH / 2);
      }
      this.waves = this.waves.filter((w) => now < w.start + w.ms);
    }
  }

  /** 땅 갈라짐 자국을 밟으면 잠깐 느려짐 */
  private updateCracks(now: number) {
    if (this.cracks.length === 0) return;
    this.cracks = this.cracks.filter((c) => now < c.until);
    const R = SKY.paws.crackR;
    this.ctx.state.players.forEach((p, id) => {
      if (p.dead || p.picking) return;
      if (this.cracks.some((c) => Math.hypot(p.x - c.x, p.y - c.y) <= R)) this.ctx.slowPlayer(id, SKY.paws.crackSlowMs);
    });
  }

  /**
   * 모양 안에 든 사람 · 봇 · 제단 · 건물에 피해 (hit 에 든 것은 건너뜀 — 공격 하나에 한 번).
   * 사람 · 봇은 최대 체력 × frac. 대시 무적 중이면 안 맞고 "✨ 회피!" (공격 하나에 한 번 알림)
   * 건물은 (x0, y0)–(x1, y1) 사각형 안의 칸만 봄 (x1 < x0 이면 건물 없음)
   */
  private areaHit(inside: Shape, frac: number, build: number, hit: Set<string>, dodged: Set<string>, x0: number, y0: number, x1: number, y1: number) {
    this.ctx.state.players.forEach((p, id) => {
      if (p.dead || p.picking || hit.has(id) || !inside(p.x, p.y, PLAYER_RADIUS * 0.5)) return;
      if (this.ctx.dashInvuln(id)) {
        if (!dodged.has(id)) {
          dodged.add(id);
          this.dodges++;
          this.ctx.broadcast("skyDodge", { id, x: r2(p.x), y: r2(p.y) });
        }
        return;
      }
      hit.add(id);
      const dmg = Math.max(1, Math.round(this.ctx.maxHpOf(id) * frac));
      this.hits += dmg;
      this.ctx.damagePlayer(id, dmg);
    });
    for (const b of this.ctx.botTargets()) {
      if (hit.has(b.id) || !inside(b.p.x, b.p.y, 8)) continue;
      hit.add(b.id);
      this.ctx.damagePlayer(b.id, Math.max(1, Math.round(this.ctx.maxHpOf(b.id) * frac)));
    }
    const altar = this.ctx.altar();
    if (altar && !hit.has(ALTAR_TARGET_ID) && inside(altar.x, altar.y, ALTAR_HP.radius)) {
      hit.add(ALTAR_TARGET_ID);
      this.ctx.damagePlayer(ALTAR_TARGET_ID, Math.max(1, Math.round(this.ctx.maxHpOf(ALTAR_TARGET_ID) * SKY.altarHit * this.ctx.difficulty().damageMul)));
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

// ───────────────────────── 60단계: 별가루 ─────────────────────────

  addDust(x: number, y: number, now = this.ctx.now()) {
    if (this.stage === 0) return;
    const D = SKY.dust;
    this.dust.push({ id: ++this.dustSeq, x: r2(x), y: r2(y), until: now + D.lifeMs, work: D.work });
    while (this.dust.length > D.maxNodes) this.dust.shift();
    this.dustDirty = true;
  }

  private updateDust(now: number) {
    if (this.dust.length) {
      const n = this.dust.length;
      this.dust = this.dust.filter((d) => now < d.until);
      if (this.dust.length !== n) this.dustDirty = true;
    }
    this.flushDust();
  }

  /** 바뀌었으면 모두에게 목록 [id, x, y, 남은 ms] */
  private flushDust() {
    if (!this.dustDirty) return;
    this.dustDirty = false;
    const now = this.ctx.now();
    this.ctx.broadcast("skyDust", { list: this.dust.map((d) => [d.id, d.x, d.y, Math.max(0, Math.round(d.until - now))]) });
  }

  /** 새로 들어온 사람에게 지금 목록 */
  dustList(): number[][] {
    const now = this.ctx.now();
    return this.dust.map((d) => [d.id, d.x, d.y, Math.max(0, Math.round(d.until - now))]);
  }

  /** (x, y) 에서 캘 수 있는 가장 가까운 덩어리 */
  dustNear(x: number, y: number): Dust | null {
    let best: Dust | null = null;
    let bd = Infinity;
    const lim = PLAYER_RADIUS + SKY.dust.radius + SKY.dust.reach;
    for (const d of this.dust) {
      const dd = Math.hypot(d.x - x, d.y - y);
      if (dd <= lim && dd < bd) {
        best = d;
        bd = dd;
      }
    }
    return best;
  }

  /** 캐기: 다 캤으면 얻는 개수 (아직이면 0). gatherer = 채집가 (2배 빠르게 · 2배 많이) */
  mineDust(d: Dust, gatherer: boolean): number {
    const D = SKY.dust;
    d.work -= gatherer ? D.gatherWork : 1;
    if (d.work > 0) return 0;
    this.dust = this.dust.filter((x) => x !== d);
    this.dustDirty = true;
    this.flushDust();
    return D.yield * (gatherer ? D.gatherYield : 1);
  }

  /** 머리 아래 빛나는 원 (모두의 가운데 쪽) */
  throwCircle(): { x: number; y: number; r: number } {
    return { x: r2(this.hx), y: r2(this.hy + SKY.headUp), r: SKY.dust.circleR };
  }

  /**
   * 던지기: (x, y) 에서 n 개. 땅에 있는 앞발이 가까우면 앞발, 아니면 머리 아래 원 안이면 머리.
   * 어디에도 못 던지면 null (별가루는 그대로)
   */
  throwDust(x: number, y: number, n: number): SkyThrowResult | null {
    if (this.stage !== 2 || n <= 0) return null;
    const amount = Math.round(this.max * SKY.dust.throwFrac * n);
    let paw: Side | null = null;
    let pd = Infinity;
    for (const s of ["L", "R"] as Side[]) {
      const p = this.paws[s];
      if (!p.ground || p.down) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= SKY.pawRadius + SKY.dust.pawReach && d < pd) {
        paw = s;
        pd = d;
      }
    }
    if (paw) {
      const p = this.paws[paw];
      const { dealt } = this.damagePaw(paw, amount, true);
      if (p.id && !p.down) this.ctx.monsters.setExternal(p.id, { frac: Math.max(0.001, p.hp / p.max) });
      return { part: paw, tx: r2(p.x), ty: r2(p.y), dealt };
    }
    const c = this.throwCircle();
    if (Math.hypot(x - c.x, y - c.y) > c.r) return null;
    const hx = this.hx;
    const hy = this.hy;
    const { dealt } = this.damageHead(amount, true);
    return { part: "head", tx: r2(hx), ty: r2(hy), dealt };
  }

  /**
   * 60단계 별 사냥 노포: (x, y) 에서 머리를 쏨. n = 넣은 별가루 (0 이면 약한 기본 화살).
   * 머리가 사거리 밖이거나 싸우는 중(stage 2)이 아니면 null
   */
  ballistaHit(x: number, y: number, n: number): { tx: number; ty: number; dealt: number } | null {
    const B = SKY.ballista;
    if (this.stage !== 2 || !this.head) return null;
    if (Math.hypot(this.hx - x, this.hy - y) > B.range) return null;
    const amount = Math.max(1, Math.round(this.max * (n > 0 ? B.dustFrac * n : B.baseFrac)));
    const hx = this.hx;
    const hy = this.hy;
    const { dealt } = this.damageHead(amount, true);
    return { tx: r2(hx), ty: r2(hy), dealt };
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
      this.ctx.broadcast("skyPhase", { phase: ph, name: SKY.phases[ph].name, rage: SKY.phases[ph].rage });
    }
    if (this.head) this.ctx.monsters.setExternal(this.head, { frac: this.hp / this.max, phase: ph });
    this.checkRoar();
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
    this.ctx.broadcast("skyPaw", { side, x: r2(x), y: r2(y), id: p.id, stayMs: 60_000, r: SKY.paws.radius, rings: [], ringW: 0, crackMs: 0, crackR: 0 });
  }

  info() {
    return {
      stage: this.stage, cycle: this.cycle, hp: Math.round(this.hp), max: Math.round(this.max), phase: this.phase, dmgMul: Math.round(this.dmgMul * 1000) / 1000,
      head: { id: this.head, x: r2(this.hx), y: r2(this.hy) },
      paws: Object.fromEntries((["L", "R"] as Side[]).map((s) => [s, { id: this.paws[s].id, hp: Math.round(this.paws[s].hp), max: this.paws[s].max, ground: this.paws[s].ground, down: this.paws[s].down, x: r2(this.paws[s].x), y: r2(this.paws[s].y) }])),
      weak: this.weakUntil > 0, casts: this.casts, hits: this.hits, dodges: this.dodges, nextCastIn: Math.round(this.nextCastAt - this.ctx.now()),
      roarsDone: this.roarsDone, pendingRoar: this.pendingRoar, roarSafe: this.roarSafe, cracks: this.cracks.length, tracks: this.tracks.map((t) => ({ side: t.side, target: t.target, x: r2(t.x), y: r2(t.y), locked: t.locked })),
      beams: this.beams.length, hitMul: r3(this.hitMul), breathOkIn: Math.round(this.breathOkAt() - this.ctx.now()),
      dust: this.dustList(), circle: this.stage > 0 ? this.throwCircle() : null,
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
