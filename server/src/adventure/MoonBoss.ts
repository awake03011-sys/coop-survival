// 25단계: 모험 모드 최종 보스 "잠꾸러기 달님" (11시 구석 둥지).
// - 진짜 체력(1억)은 여기서 가짐. 몬스터 몸(MonsterSystem.spawnExternal)은 맞는 판정만 하고 피해를 sink 로 넘겨 줌
// - 플레이어가 둥지 가까이 오면 깨어남, 모두 멀어지면 잠듦 (깎은 체력은 그대로 · 아무도 없을 때만 아주 천천히 회복)
// - 기술: 예고(빨간 원·선) → 발사. 탄은 시작 정보만 보내고 화면이 똑같이 계산 (탄마다 메시지 없음)
// - 숫자는 shared/src/data/moon.ts

import {
  ADV_REBIRTH,
  dangerAt,
  LAIR,
  lairSpot,
  MOON,
  MonsterKind,
  moonPhase,
  moonRegen,
  PLAYER_RADIUS,
  regionIndex,
  REGIONS,
  type AdvGeometry,
  type MoonShotKind,
  type MoonSkill,
} from "../../../shared/src/constants";
import type { SavedAdventure } from "../../../shared/src/save";
import type { MonsterSystem } from "../game/MonsterSystem";
import type { GameState } from "../rooms/schema";

/** 41단계: 끝판왕 달님이 상자 고양이를 처음 보고 하는 말 */
export const MOON_BOX_LINE = "어…? 너 왜 두꺼워…? 이 세상은 다 납작한데…! 꿈인가…?";

export interface MoonContext {
  state: GameState;
  monsters: MonsterSystem;
  now(): number;
  broadcast(type: string, message: unknown): void;
  /** 몬스터 공격처럼 (거리 피해 배율 · 방어 · 대시 무적 적용) */
  damagePlayer(id: string, amount: number): void;
  chillPlayer(id: string, ms: number): void;
  /** 플레이어를 (dx, dy) 만큼 밀어냄 (벽에 막힘) */
  pushPlayer(id: string, dx: number, dy: number): void;
  /** 쓰러뜨림 → 보상 · 저장 (GameRoom) */
  onDown(e: MoonEndingEvent): void;
  /** 26단계: 체력 1% 깎을 때마다 환생 포인트 */
  onRebirth?(tag: string, points: number, label: string): void;
}

export interface MoonEndingEvent {
  team: string[];
  firstAt: number;
  downAt: number;
  /** 첫 공격부터 쓰러뜨리기까지 (실제 날짜, 최소 1일) · 세계의 날 */
  days: number;
  gameDay: number;
  hat: string;
  coins: number;
}

const SHOT_KINDS: MoonShotKind[] = ["star", "zzz", "crescent"];

interface Shot {
  id: number;
  kind: MoonShotKind;
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  t0: number;
  life: number;
  /** 부메랑: 이 시간 동안 나갔다가 같은 길로 돌아옴 */
  outMs?: number;
  r: number;
  damage: number;
  hit: Set<string>;
  /** 45-2단계 자장가 음표: 졸음 방울 그림이지만 느려지지 않음 */
  noSlow?: boolean;
}

interface Timer {
  at: number;
  run: () => void;
}

interface Beam {
  x: number;
  y: number;
  a0: number;
  turn: number;
  arms: number;
  startAt: number;
  until: number;
  nextTick: number;
}

type Saved = NonNullable<SavedAdventure["moon"]>;

export class MoonBoss {
  /** 26단계: 환생 포인트를 준 데까지 (깎은 %) */
  private paidPct = 0;
  readonly lairX: number;
  readonly lairY: number;
  hp = MOON.hp;
  down = false;
  private firstAt = 0;
  private downAt = 0;
  private downDay = 0;
  private team = new Set<string>();
  private body?: string;
  private x: number;
  private y: number;
  private phase = 0;
  private awake = false;
  private farSince = 0;
  private invulnUntil = 0;
  private gcdAt = 0;
  private cds = new Map<MoonSkill, number>();
  private shots: Shot[] = [];
  private shotId = 1;
  private newShots: (number | string)[][] = [];
  private endedShots: number[] = [];
  private timers: Timer[] = [];
  private beams: Beam[] = [];
  /** 광선 쏘는 동안 제자리 */
  private rootUntil = 0;
  /** 45-2단계 3페이즈 쉬지 않는 별비: 다음 웨이브 · 피할 길 방향 · 도는 방향 · 웨이브 수 */
  private stormAt = 0;
  private stormAngle = 0;
  private stormDir = 1;
  private stormWave = 0;
  private touchAt = new Map<string, number>();
  /** 꺼 둔 동안 회복 계산용 (실제 시각) */
  private regenAt = Date.now();
  private bob = 0;
  /** 41단계: 상자 고양이를 보고 놀라는 말은 한 번만 */
  private saidBox = false;
  /** 디버그: 탄 · 피해 기록 (테스트) · 저절로 기술 쓰기 멈춤 (테스트에서 한 기술만 볼 때) */
  casts: Record<string, number> = {};
  hold = false;
  /** 테스트: hold 중에도 별비만 계속 */
  stormOnly = false;
  /** 45단계 신사의 결투: 한 판(이 모험 세계)에 결투한 수 · 이긴 수 (저장) */
  duel = { used: 0, wins: 0, lastEnd: -Infinity };

  constructor(private ctx: MoonContext, private geo: AdvGeometry) {
    const l = lairSpot(geo);
    this.lairX = l.x;
    this.lairY = l.y;
    this.x = l.x;
    this.y = l.y;
    this.sync();
  }

  // ───────────────────────── 저장 ─────────────────────────

  toSave(): Saved {
    return {
      hp: Math.round(this.hp),
      at: Date.now(),
      down: this.down || undefined,
      firstAt: this.firstAt || undefined,
      downAt: this.downAt || undefined,
      day: this.downDay || undefined,
      team: this.team.size ? [...this.team].slice(0, 32) : undefined,
      paid: this.paidPct || undefined,
      duel: this.duel.used ? [this.duel.used, this.duel.wins] : undefined,
    };
  }

  load(s: Saved | undefined) {
    if (!s) return;
    this.down = !!s.down;
    this.firstAt = Number(s.firstAt) || 0;
    this.downAt = Number(s.downAt) || 0;
    this.downDay = Number(s.day) || 0;
    this.team = new Set((Array.isArray(s.team) ? s.team : []).filter((n): n is string => typeof n === "string").map((n) => n.slice(0, 24)));
    this.paidPct = Math.max(0, Math.min(100, Number(s.paid) || 0));
    if (Array.isArray(s.duel)) this.duel = { used: Math.max(0, Math.min(2, Number(s.duel[0]) || 0)), wins: Math.max(0, Math.min(2, Number(s.duel[1]) || 0)), lastEnd: -Infinity };
    const hp = Number(s.hp);
    this.hp = this.down ? 0 : Math.max(1, Math.min(MOON.hp, Number.isFinite(hp) ? hp : MOON.hp));
    // 꺼 둔 동안 아주 천천히 회복
    if (!this.down && Number(s.at) > 0) this.hp = moonRegen(this.hp, Date.now() - Number(s.at));
    this.phase = moonPhase(this.hp / MOON.hp);
    this.regenAt = Date.now();
    this.sync();
  }

  private sync() {
    const m = this.ctx.state.moon;
    m.hp = Math.round(this.hp);
    m.max = MOON.hp;
    m.phase = this.phase;
    m.awake = this.awake;
    m.down = this.down;
    m.body = this.body ?? "";
  }

  // ───────────────────────── 매 틱 ─────────────────────────

  update(dtMs: number) {
    if (this.down) return;
    const now = this.ctx.now();
    const players: { id: string; x: number; y: number; dead: boolean }[] = [];
    this.ctx.state.players.forEach((p, id) => {
      if (!p.picking) players.push({ id, x: p.x, y: p.y, dead: p.dead });
    });
    const near = (d: number) => players.some((p) => Math.hypot(p.x - this.lairX, p.y - this.lairY) <= d);
    if (!this.awake) {
      // 아무도 없을 때만 아주 천천히 회복 (실제 시간)
      const t = Date.now();
      if (t - this.regenAt >= 1000) {
        this.hp = moonRegen(this.hp, t - this.regenAt);
        this.regenAt = t;
        this.ctx.state.moon.hp = Math.round(this.hp);
      }
      if (near(MOON.wakeDist)) this.wake(now);
      return;
    }
    if (!near(MOON.sleepDist)) {
      if (!this.farSince) this.farSince = now;
      else if (now - this.farSince >= MOON.sleepAfterMs) return this.sleep();
    } else this.farSince = 0;

    const alive = players.filter((p) => !p.dead && Math.hypot(p.x - this.lairX, p.y - this.lairY) <= MOON.sleepDist);
    if (!this.saidBox && alive.some((p) => this.ctx.state.players.get(p.id)?.cls === "boxcat")) {
      this.saidBox = true;
      this.ctx.broadcast("moonSay", { x: Math.round(this.x), y: Math.round(this.y), text: MOON_BOX_LINE });
    }
    this.move(dtMs, now, alive);
    this.touch(now, alive);
    this.runTimers(now);
    this.updateShots(now, alive);
    this.updateBeams(now, alive);
    if ((!this.hold || this.stormOnly) && alive.length > 0 && this.phase >= MOON.stormFrom && now >= this.invulnUntil) this.storm(now, alive);
    if (!this.hold && alive.length > 0 && now >= this.gcdAt && now >= this.invulnUntil) this.cast(now, alive);
    this.flush();
  }

  private wake(now: number) {
    this.awake = true;
    this.farSince = 0;
    this.phase = moonPhase(this.hp / MOON.hp);
    this.body = this.ctx.monsters.spawnExternal("moon", this.x, this.y, this.hp / MOON.hp, (amount, by) => this.onHit(amount, by), { x: this.lairX, y: this.lairY, r: LAIR.arenaTiles * 32 }); // 39-3단계: 보스 구역 = 둥지 빈 터
    this.ctx.monsters.setExternal(this.body, { phase: this.phase });
    this.gcdAt = now + MOON.openMs;
    this.cds.clear();
    this.stormWave = 0;
    this.stormAt = now + MOON.openMs;
    this.sync();
    this.ctx.broadcast("moonWake", { id: this.body, x: Math.round(this.x), y: Math.round(this.y), phase: this.phase });
  }

  private sleep() {
    if (this.body) this.ctx.monsters.removeOne(this.body);
    this.body = undefined;
    this.awake = false;
    this.shots = [];
    this.timers = [];
    this.beams = [];
    this.x = this.lairX;
    this.y = this.lairY;
    this.regenAt = Date.now();
    this.sync();
    this.ctx.broadcast("moonSleep", {});
  }

  /** 둥실둥실: 가까운 플레이어와 keepDist 거리를 두려 함 (둥지에서 leash 이상 안 벗어남) */
  private move(dtMs: number, now: number, alive: { x: number; y: number }[]) {
    if (!this.body) return;
    this.bob += dtMs / 1000;
    let vx = 0;
    let vy = 0;
    if (now >= this.rootUntil && alive.length > 0) {
      let best = alive[0];
      let bd = Infinity;
      for (const p of alive) {
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      const dx = (best.x - this.x) / Math.max(1, bd);
      const dy = (best.y - this.y) / Math.max(1, bd);
      const want = bd > MOON.keepDist + 50 ? 1 : bd < MOON.keepDist - 50 ? -1 : 0;
      vx = dx * want;
      vy = dy * want;
      // 옆으로 살짝 미끄러짐 (가만히 있지 않게)
      vx += -dy * Math.sin(this.bob * 0.7) * 0.5;
      vy += dx * Math.sin(this.bob * 0.7) * 0.5;
    }
    const sp = MOON.speed * MOON.phases[this.phase].speedMul * (dtMs / 1000);
    let nx = this.x + vx * sp;
    let ny = this.y + vy * sp;
    const ld = Math.hypot(nx - this.lairX, ny - this.lairY);
    if (ld > MOON.leash) {
      nx = this.lairX + ((nx - this.lairX) / ld) * MOON.leash;
      ny = this.lairY + ((ny - this.lairY) / ld) * MOON.leash;
    }
    nx = Math.max(MOON.radius, Math.min(this.geo.mapPx - MOON.radius, nx));
    ny = Math.max(MOON.radius + 40, Math.min(this.geo.mapPx - MOON.radius, ny));
    if (Math.abs(nx - this.x) > 0.05 || Math.abs(ny - this.y) > 0.05) {
      this.x = nx;
      this.y = ny;
      this.ctx.monsters.setExternal(this.body, { x: nx, y: ny });
    }
  }

  /** 몸에 닿으면 아프고 밀려남 (근접하기 어렵게) */
  private touch(now: number, alive: { id: string; x: number; y: number }[]) {
    const T = MOON.touch;
    for (const p of alive) {
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d > MOON.radius + PLAYER_RADIUS + 4) continue;
      if (now < (this.touchAt.get(p.id) ?? 0)) continue;
      this.touchAt.set(p.id, now + T.everyMs);
      this.ctx.damagePlayer(p.id, T.damage);
      this.ctx.pushPlayer(p.id, ((p.x - this.x) / Math.max(1, d)) * T.push, ((p.y - this.y) / Math.max(1, d)) * T.push);
    }
  }

  // ───────────────────────── 맞음 · 페이즈 · 쓰러짐 ─────────────────────────

  private onHit(amount: number, by: string): { frac: number; dead: boolean } {
    if (this.down) return { frac: 0, dead: true };
    const name = this.ctx.state.players.get(by)?.name;
    if (name) this.team.add(name);
    if (!this.firstAt) this.firstAt = Date.now();
    this.hp = Math.max(0, this.hp - amount);
    this.ctx.state.moon.hp = Math.round(this.hp);
    // 26단계: 체력 1% 깎을 때마다 환생 포인트 (회복돼도 같은 % 는 다시 안 줌)
    const lost = Math.floor((1 - this.hp / MOON.hp) * 100 + 1e-9);
    if (lost > this.paidPct) {
      const n = lost - this.paidPct;
      this.paidPct = lost;
      this.ctx.onRebirth?.(`moon-${lost}`, n * ADV_REBIRTH.moonPerPct, `잠꾸러기 달님 체력 ${lost}% 깎음`);
    }
    if (this.hp <= 0) {
      this.defeat();
      return { frac: 0, dead: true };
    }
    const ph = moonPhase(this.hp / MOON.hp);
    if (ph > this.phase) this.enterPhase(ph);
    return { frac: this.hp / MOON.hp, dead: false };
  }

  private enterPhase(ph: number) {
    const now = this.ctx.now();
    this.phase = ph;
    this.stormWave = 0;
    this.stormAt = now + MOON.phaseInvulnMs;
    this.invulnUntil = now + MOON.phaseInvulnMs;
    this.gcdAt = now + MOON.phaseInvulnMs;
    this.sync();
    if (this.body) {
      this.ctx.monsters.setExternal(this.body, { phase: ph, invuln: true });
      const id = this.body;
      this.timers.push({ at: this.invulnUntil, run: () => this.body === id && this.ctx.monsters.setExternal(id, { invuln: false }) });
    }
    this.ctx.broadcast("moonPhase", { phase: ph, name: MOON.phases[ph].name, x: Math.round(this.x), y: Math.round(this.y), invulnMs: MOON.phaseInvulnMs });
  }

  private defeat() {
    this.down = true;
    this.downAt = Date.now();
    this.downDay = this.ctx.state.day;
    this.ctx.state.players.forEach((p) => {
      if (!p.picking && Math.hypot(p.x - this.lairX, p.y - this.lairY) <= MOON.sleepDist) this.team.add(p.name);
    });
    this.body = undefined; // MonsterSystem 이 몸을 지움
    this.awake = false;
    this.shots = [];
    this.timers = [];
    this.beams = [];
    this.sync();
    const first = this.firstAt || this.downAt;
    const e: MoonEndingEvent = {
      team: [...this.team],
      firstAt: first,
      downAt: this.downAt,
      days: Math.max(1, Math.ceil((this.downAt - first) / 86_400_000)),
      gameDay: this.downDay,
      hat: MOON.hat,
      coins: MOON.coins,
    };
    this.ctx.broadcast("moonEnding", e);
    this.ctx.onDown(e);
  }

  /** 쓰러뜨린 기록 (다시 들어온 사람에게 엔딩 정보) */
  endingInfo(): MoonEndingEvent | null {
    if (!this.down) return null;
    const first = this.firstAt || this.downAt;
    return { team: [...this.team], firstAt: first, downAt: this.downAt, days: Math.max(1, Math.ceil((this.downAt - first) / 86_400_000)), gameDay: this.downDay, hat: MOON.hat, coins: MOON.coins };
  }

  // ───────────────────────── 기술 ─────────────────────────

  private cd(skill: MoonSkill) {
    return (MOON[skill].cdMs as number) * MOON.phases[this.phase].cdMul;
  }

  private warn(skill: MoonSkill) {
    return Math.round((MOON[skill].warnMs as number) * MOON.phases[this.phase].warnMul);
  }

  private cast(now: number, alive: { id: string; x: number; y: number }[], force?: MoonSkill) {
    const ph = MOON.phases[this.phase];
    let skill = force;
    if (!skill) {
      const ready = ph.skills.filter((s) => now >= (this.cds.get(s) ?? 0) && !(s === "summon" && this.ctx.monsters.countNear(this.lairX, this.lairY, MOON.sleepDist) >= MOON.summon.max));
      if (ready.length === 0) return;
      // 가까이 붙으면 베개 폭탄을 먼저
      const close = alive.some((p) => Math.hypot(p.x - this.x, p.y - this.y) <= MOON.pillow.close);
      skill = close && ready.includes("pillow") ? "pillow" : ready[Math.floor(Math.random() * ready.length)];
    }
    this.cds.set(skill, now + this.cd(skill));
    this.gcdAt = now + ph.gapMs;
    this.casts[skill] = (this.casts[skill] ?? 0) + 1;
    const target = alive[Math.floor(Math.random() * alive.length)];
    switch (skill) {
      case "star":
        return this.castStar(now);
      case "zzz":
        return this.castAimed(now, "zzz", alive);
      case "crescent":
        return this.castAimed(now, "crescent", [target]);
      case "pillow":
        return this.castPillow(now, alive);
      case "meteor":
        return this.castMeteor(now, alive);
      case "beam":
        return this.castBeam(now, target);
      case "summon":
        return this.castSummon(now);
      case "lullaby":
        return this.castLullaby(now, target);
      case "spiral":
        return this.castSpiral(now);
    }
  }

  /** 45-2단계 1페이즈: 자장가 음표 — 한 명에게 부채꼴을 여러 번 (방향은 예고 때 고정) */
  private castLullaby(now: number, target: { x: number; y: number }) {
    const L = MOON.lullaby;
    const warnMs = this.warn("lullaby");
    const sp = L.speed * MOON.phases[this.phase].speedMul;
    const base = Math.atan2(target.y - this.y, target.x - this.x);
    const dirs: number[] = [];
    for (let i = 0; i < L.count; i++) dirs.push(base + (i - (L.count - 1) / 2) * L.spread);
    this.ctx.broadcast("moonCast", { skill: "lullaby", x: Math.round(this.x), y: Math.round(this.y), warnMs, dirs: dirs.map((a) => Math.round(a * 1000) / 1000), length: L.range, volleys: L.volleys });
    for (let v = 0; v < L.volleys; v++) {
      this.timers.push({
        at: now + warnMs + v * L.everyMs,
        run: () => {
          for (const a of dirs) this.fire("zzz", this.x, this.y, Math.cos(a) * sp, Math.sin(a) * sp, (L.range / sp) * 1000, L.radius, L.damage, undefined, true);
        },
      });
    }
  }

  /** 45-2단계 2페이즈: 별빛 소용돌이 — 갈래 별이 돌면서 (시작 갈래 방향 · 도는 쪽을 예고) */
  private castSpiral(now: number) {
    const S = MOON.spiral;
    const warnMs = this.warn("spiral");
    const sp = S.speed * MOON.phases[this.phase].speedMul;
    const a0 = Math.random() * Math.PI * 2;
    const turn = (Math.random() < 0.5 ? -1 : 1) * S.turn;
    this.ctx.broadcast("moonCast", { skill: "spiral", x: Math.round(this.x), y: Math.round(this.y), warnMs, a0: Math.round(a0 * 1000) / 1000, turn, arms: S.arms, length: S.range });
    for (let w = 0; w < S.waves; w++) {
      this.timers.push({
        at: now + warnMs + w * S.everyMs,
        run: () => {
          for (let k = 0; k < S.arms; k++) {
            const a = a0 + w * turn + (k / S.arms) * Math.PI * 2;
            this.fire("star", this.x, this.y, Math.cos(a) * sp, Math.sin(a) * sp, (S.range / sp) * 1000, S.radius, S.damage);
          }
        },
      });
    }
  }

  /**
   * 45-2단계 3페이즈: 쉬지 않는 별비. 고리에 늘 "피할 길"(gapSlots 칸)이 비어 있고 조금씩만 돈다.
   * 회전 광선을 쏘는 동안은 길이 더 넓어짐.
   */
  private storm(now: number, alive: { x: number; y: number }[]) {
    const S = MOON.storm;
    if (now < this.stormAt) return;
    if (this.stormWave === 0) {
      // 처음 길은 누군가 쪽으로 (시작부터 갇히지 않게)
      const t = alive[Math.floor(Math.random() * alive.length)];
      this.stormAngle = Math.atan2(t.y - this.y, t.x - this.x);
    }
    this.stormAt = now + S.everyMs;
    this.stormWave++;
    const gap = this.stormAngle;
    const step = (Math.PI * 2) / S.count;
    const slots = S.gapSlots + (this.beams.length > 0 ? S.beamExtra : 0);
    const half = (slots * step) / 2;
    this.casts.storm = (this.casts.storm ?? 0) + 1;
    this.ctx.broadcast("moonCast", { skill: "storm", x: Math.round(this.x), y: Math.round(this.y), warnMs: S.warnMs, a0: Math.round(gap * 1000) / 1000, half: Math.round(half * 1000) / 1000, length: S.range, speed: Math.round(S.speed * MOON.phases[this.phase].speedMul) });
    this.timers.push({
      at: now + S.warnMs,
      run: () => {
        const sp = S.speed * MOON.phases[this.phase].speedMul;
        // 피할 길 가운데에서 반 칸씩 벌어진 자리부터 나머지 칸에만
        for (let i = 0; i < S.count - slots; i++) {
          const a = gap + half + step / 2 + i * step;
          this.fire("star", this.x, this.y, Math.cos(a) * sp, Math.sin(a) * sp, (S.range / sp) * 1000, S.radius, S.damage);
        }
      },
    });
    this.stormAngle += S.turn * this.stormDir;
    if (this.stormWave % S.flipEvery === 0) this.stormDir = -this.stormDir;
  }

  /** 테스트: 별비 피할 길 (방향 · 반 너비 라디안) */
  stormGap() {
    const S = MOON.storm;
    return { angle: this.stormAngle, half: (S.gapSlots * Math.PI * 2) / S.count / 2, wave: this.stormWave };
  }

  /** 1: 별 탄막 원형 발사 (두 번, 두 번째는 반 칸 돌려서) */
  private castStar(now: number) {
    const S = MOON.star;
    const warnMs = this.warn("star");
    const count = S.count + S.perPhase * this.phase;
    const a0 = Math.random() * Math.PI * 2;
    this.ctx.broadcast("moonCast", { skill: "star", x: Math.round(this.x), y: Math.round(this.y), warnMs, count, a0 });
    for (let w = 0; w < S.waves; w++) {
      this.timers.push({
        at: now + warnMs + w * 320,
        run: () => {
          const sp = S.speed * MOON.phases[this.phase].speedMul;
          for (let i = 0; i < count; i++) {
            const a = a0 + ((i + w * 0.5) / count) * Math.PI * 2;
            this.fire("star", this.x, this.y, Math.cos(a) * sp, Math.sin(a) * sp, (S.range / sp) * 1000, S.radius, S.damage);
          }
        },
      });
    }
  }

  /** 졸음 방울 (모두에게) · 초승달 부메랑 (한 명에게 부채꼴) — 쏠 방향을 먼저 선으로 */
  private castAimed(now: number, kind: "zzz" | "crescent", targets: { x: number; y: number }[]) {
    const D = kind === "zzz" ? MOON.zzz : MOON.crescent;
    const warnMs = this.warn(kind);
    const sp = D.speed * MOON.phases[this.phase].speedMul;
    const dirs: number[] = [];
    for (const t of targets.slice(0, 4)) {
      const base = Math.atan2(t.y - this.y, t.x - this.x);
      for (let i = 0; i < D.count; i++) dirs.push(base + (i - (D.count - 1) / 2) * D.spread);
    }
    const length = kind === "zzz" ? MOON.zzz.range : (sp * MOON.crescent.outMs) / 1000;
    this.ctx.broadcast("moonCast", { skill: kind, x: Math.round(this.x), y: Math.round(this.y), warnMs, dirs: dirs.map((a) => Math.round(a * 1000) / 1000), length: Math.round(length) });
    this.timers.push({
      at: now + warnMs,
      run: () => {
        for (const a of dirs) {
          if (kind === "zzz") this.fire("zzz", this.x, this.y, Math.cos(a) * sp, Math.sin(a) * sp, (MOON.zzz.range / sp) * 1000, MOON.zzz.radius, MOON.zzz.damage);
          else {
            const out = MOON.crescent.outMs;
            this.fire("crescent", this.x, this.y, Math.cos(a) * sp, Math.sin(a) * sp, out * 2, MOON.crescent.radius, MOON.crescent.damage, out);
          }
        }
      },
    });
  }

  /** 베개 폭탄: 플레이어 자리 + 둘레 몇 곳에 빨간 원 → 떨어지면 펑 (넉백) */
  private castPillow(now: number, alive: { x: number; y: number }[]) {
    const P = MOON.pillow;
    const warnMs = this.warn("pillow");
    const spots: { x: number; y: number }[] = [];
    for (const p of alive.slice(0, 4)) {
      spots.push({ x: p.x, y: p.y });
      for (let i = 0; i < P.extra; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = P.radius * (1.2 + Math.random() * 0.9);
        spots.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r });
      }
    }
    this.ctx.broadcast("moonCast", { skill: "pillow", x: Math.round(this.x), y: Math.round(this.y), warnMs, radius: P.radius, spots: spots.map((s) => [Math.round(s.x), Math.round(s.y)]) });
    this.timers.push({ at: now + warnMs, run: () => this.blast(spots, P.radius, P.damage, P.push, "pillow") });
  }

  /** 별똥별 비: 플레이어 둘레 여러 곳 빨간 예고 → 떨어짐 */
  private castMeteor(now: number, alive: { x: number; y: number }[]) {
    const M = MOON.meteor;
    const warnMs = this.warn("meteor");
    const spots: { x: number; y: number }[] = [];
    for (const p of alive.slice(0, 4)) {
      spots.push({ x: p.x, y: p.y });
      for (let i = 1; i < M.perPlayer + this.phase; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 40 + Math.random() * M.scatter;
        spots.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r });
      }
    }
    this.ctx.broadcast("moonCast", { skill: "meteor", x: Math.round(this.x), y: Math.round(this.y), warnMs, radius: M.radius, spots: spots.map((s) => [Math.round(s.x), Math.round(s.y)]) });
    this.timers.push({ at: now + warnMs, run: () => this.blast(spots, M.radius, M.damage, 0, "meteor") });
  }

  /** 회전하는 달빛 광선 (3페이즈): 시작 방향을 얇은 선으로 예고 → 돌면서 훑음. 쏘는 동안 제자리 */
  private castBeam(now: number, target: { x: number; y: number }) {
    const B = MOON.beam;
    const warnMs = this.warn("beam");
    const a0 = Math.atan2(target.y - this.y, target.x - this.x) + Math.PI / 2; // 바로 겨누지 않고 옆에서 쓸어 옴
    const turn = (Math.random() < 0.5 ? -1 : 1) * B.turn * MOON.phases[this.phase].speedMul;
    const startAt = now + warnMs;
    const beam: Beam = { x: this.x, y: this.y, a0, turn, arms: B.arms, startAt, until: startAt + B.durationMs, nextTick: startAt };
    this.beams.push(beam);
    this.rootUntil = beam.until;
    this.ctx.broadcast("moonCast", {
      skill: "beam", x: Math.round(this.x), y: Math.round(this.y), warnMs, a0: Math.round(a0 * 1000) / 1000, turn: Math.round(turn * 1000) / 1000,
      arms: B.arms, length: B.length, width: B.width, durationMs: B.durationMs,
    });
  }

  /** 주변 몬스터 소환 (3페이즈): 보라 원 예고 → 튀어나옴 */
  private castSummon(now: number) {
    const S = MOON.summon;
    const warnMs = this.warn("summon");
    const spots: { x: number; y: number; kind: MonsterKind }[] = [];
    for (let i = 0; i < S.count; i++) {
      const a = (i / S.count) * Math.PI * 2 + Math.random() * 0.5;
      spots.push({ x: this.x + Math.cos(a) * 150, y: this.y + Math.sin(a) * 150, kind: S.kinds[Math.floor(Math.random() * S.kinds.length)] as MonsterKind });
    }
    this.ctx.broadcast("moonCast", { skill: "summon", x: Math.round(this.x), y: Math.round(this.y), warnMs, radius: 34, spots: spots.map((s) => [Math.round(s.x), Math.round(s.y)]) });
    this.timers.push({
      at: now + warnMs,
      run: () => {
        const reg = REGIONS[regionIndex(dangerAt(this.geo, this.lairX, this.lairY))];
        for (const s of spots) this.ctx.monsters.spawnWild(s.kind, s.x, s.y, { hp: reg.hpMul, dmg: reg.dmgMul }, Math.random() < 0.3);
      },
    });
  }

  /** 디버그 · 테스트: 이 기술을 바로 */
  forceCast(skill: MoonSkill) {
    if (!this.awake) return false;
    const alive: { id: string; x: number; y: number }[] = [];
    this.ctx.state.players.forEach((p, id) => {
      if (!p.dead && !p.picking) alive.push({ id, x: p.x, y: p.y });
    });
    if (alive.length === 0) return false;
    this.cast(this.ctx.now(), alive, skill);
    this.flush();
    return true;
  }

  // ───────────────────────── 탄 · 폭발 · 광선 ─────────────────────────

  private fire(kind: MoonShotKind, x: number, y: number, vx: number, vy: number, life: number, r: number, damage: number, outMs?: number, noSlow?: boolean) {
    const id = this.shotId++;
    this.shots.push({ id, kind, x0: x, y0: y, vx, vy, t0: this.ctx.now(), life, outMs, r, damage, hit: new Set(), noSlow });
    this.newShots.push([id, SHOT_KINDS.indexOf(kind), Math.round(x), Math.round(y), Math.round(vx), Math.round(vy), Math.round(life), outMs ?? 0]);
  }

  private shotPos(s: Shot, now: number) {
    const el = now - s.t0;
    const t = (s.outMs && el > s.outMs ? 2 * s.outMs - el : el) / 1000;
    return { x: s.x0 + s.vx * t, y: s.y0 + s.vy * t, back: !!s.outMs && el > s.outMs };
  }

  private updateShots(now: number, alive: { id: string; x: number; y: number }[]) {
    if (this.shots.length === 0) return;
    let w = 0;
    for (const s of this.shots) {
      if (now - s.t0 >= s.life) continue;
      const pos = this.shotPos(s, now);
      let gone = false;
      for (const p of alive) {
        const rr = s.r + PLAYER_RADIUS;
        if (Math.abs(p.x - pos.x) > rr || Math.abs(p.y - pos.y) > rr) continue;
        if (Math.hypot(p.x - pos.x, p.y - pos.y) > rr) continue;
        // 초승달은 꿰뚫음 (나갈 때 한 번, 돌아올 때 한 번)
        const key = s.kind === "crescent" ? `${p.id}:${pos.back ? 1 : 0}` : p.id;
        if (s.hit.has(key)) continue;
        s.hit.add(key);
        this.ctx.damagePlayer(p.id, s.damage);
        if (s.kind === "zzz" && !s.noSlow) this.ctx.chillPlayer(p.id, MOON.zzz.slowMs);
        if (s.kind !== "crescent") {
          gone = true;
          break;
        }
      }
      if (gone) {
        this.endedShots.push(s.id);
        continue;
      }
      this.shots[w++] = s;
    }
    this.shots.length = w;
  }

  private blast(spots: { x: number; y: number }[], radius: number, damage: number, push: number, fx: string) {
    const hit = new Set<string>();
    this.ctx.state.players.forEach((p, id) => {
      if (p.dead || p.picking || hit.has(id)) return;
      for (const s of spots) {
        const d = Math.hypot(p.x - s.x, p.y - s.y);
        if (d > radius + PLAYER_RADIUS) continue;
        hit.add(id);
        this.ctx.damagePlayer(id, damage);
        if (push > 0) {
          const k = d < 1 ? { x: 0, y: 1 } : { x: (p.x - s.x) / d, y: (p.y - s.y) / d };
          this.ctx.pushPlayer(id, k.x * push, k.y * push);
        }
        break;
      }
    });
    this.ctx.broadcast("moonBlast", { fx, radius, spots: spots.map((s) => [Math.round(s.x), Math.round(s.y)]) });
  }

  private updateBeams(now: number, alive: { id: string; x: number; y: number }[]) {
    if (this.beams.length === 0) return;
    const B = MOON.beam;
    this.beams = this.beams.filter((b) => now < b.until);
    for (const b of this.beams) {
      if (now < b.startAt || now < b.nextTick) continue;
      b.nextTick = now + B.tickMs;
      const a = b.a0 + b.turn * ((now - b.startAt) / 1000);
      for (const p of alive) {
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist > B.length + PLAYER_RADIUS || dist < MOON.radius * 0.5) continue;
        for (let k = 0; k < b.arms; k++) {
          const ak = a + (k / b.arms) * Math.PI * 2;
          // 광선 선분까지 거리
          const along = dx * Math.cos(ak) + dy * Math.sin(ak);
          if (along < 0) continue;
          const side = Math.abs(-dx * Math.sin(ak) + dy * Math.cos(ak));
          if (side <= B.width / 2 + PLAYER_RADIUS) {
            this.ctx.damagePlayer(p.id, B.damage);
            break;
          }
        }
      }
    }
  }

  private runTimers(now: number) {
    if (this.timers.length === 0) return;
    const due = this.timers.filter((t) => now >= t.at);
    if (due.length === 0) return;
    this.timers = this.timers.filter((t) => now < t.at);
    for (const t of due) if (this.awake) t.run();
  }

  /** 이번 틱에 새로 쏜 탄 · 일찍 끝난 탄을 한 메시지로 */
  private flush() {
    if (this.newShots.length > 0) {
      this.ctx.broadcast("moonShots", { s: this.newShots });
      this.newShots = [];
    }
    if (this.endedShots.length > 0) {
      this.ctx.broadcast("moonShotEnd", { ids: this.endedShots });
      this.endedShots = [];
    }
  }

  // ───────────────────────── 디버그 ─────────────────────────

  /** 27단계: 지금 자리 (장비 떨어뜨리기) */
  pos() {
    return { x: this.x, y: this.y };
  }

  info() {
    return {
      hp: Math.round(this.hp), max: MOON.hp, frac: this.hp / MOON.hp, phase: this.phase, awake: this.awake, down: this.down,
      x: Math.round(this.x), y: Math.round(this.y), lairX: Math.round(this.lairX), lairY: Math.round(this.lairY),
      shots: this.shots.length, beams: this.beams.length, body: this.body ?? null, casts: this.casts, team: [...this.team], firstAt: this.firstAt,
      storm: this.stormGap(),
    };
  }

  /** 디버그: 체력 비율 바꾸기 (페이즈 · 엔딩 확인) */
  setFrac(frac: number) {
    if (this.down) return;
    this.hp = Math.max(1, Math.min(MOON.hp, MOON.hp * frac));
    const ph = moonPhase(this.hp / MOON.hp);
    if (ph > this.phase && this.awake) this.enterPhase(ph);
    else {
      this.phase = ph;
      if (this.body) this.ctx.monsters.setExternal(this.body, { phase: ph });
    }
    if (this.body) this.ctx.monsters.setExternal(this.body, { frac: this.hp / MOON.hp });
    this.sync();
  }

  /** 디버그: 다시 살리기 (엔딩 다시 보기 테스트) */
  reset() {
    this.duel = { used: 0, wins: 0, lastEnd: -Infinity };
    if (this.body) this.ctx.monsters.removeOne(this.body);
    this.body = undefined;
    this.down = false;
    this.hp = MOON.hp;
    this.phase = 0;
    this.awake = false;
    this.team.clear();
    this.firstAt = 0;
    this.downAt = 0;
    this.paidPct = 0;
    this.sync();
  }
}
