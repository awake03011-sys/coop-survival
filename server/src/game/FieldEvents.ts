import { CURSED, LOOT, METEOR, SWARM, TILE_SIZE, type LootKind, type MonsterKind } from "../../../shared/src/constants";
import { FieldEvent, GameState } from "../rooms/schema";
import { MonsterSystem } from "./MonsterSystem";

/**
 * 26단계: 더 몰아치게 — 필드 이벤트.
 * - 몰이 (swarm): "⚠️ 무리가 몰려와요!" 경고 뒤 30초 동안 사방에서 몬스터. 끝까지 버티면 보물상자 (모험·생존)
 * - 별똥별 (meteor): 예고 뒤 떨어진 곳에 별똥별 조각(보물) + 몬스터가 몰려 있음 (모험)
 * - 저주받은 상자 (cursed): 열면 몬스터 무리가 쏟아지고, 다 잡으면 큰 보상 상자 (모험 · 생존은 낮에 하루 한 번)
 * - 보물상자 (loot): 가까이 가면 열림 → GameRoom 이 보상
 * 몬스터 수는 이벤트마다 태그로 세고, 몰이는 한꺼번에 살아 있는 수에 상한 (렉 방지).
 */

type Diff = "easy" | "normal" | "hard" | "nightmare";

export interface FieldEventContext {
  state: GameState;
  monsters: MonsterSystem;
  now(): number;
  broadcast(type: string, message: unknown): void;
  adventure: boolean;
  difficulty(): Diff;
  /** 이벤트를 열어도 되는 자리 (마을 안전 구역 · AI 마을 · 보스 굴 · 정복한 진지 X) */
  spotOk(x: number, y: number): boolean;
  /** 몬스터·상자가 설 수 있는 자리 (나무·바위·건물에 끼지 않음) */
  standable(x: number, y: number): boolean;
  /** 모험: 위치 → 지역 (번호 · 몬스터 고르기 · 배율 · 정예 확률) */
  regionAt?(x: number, y: number): { index: number; roll(): MonsterKind; mul: { hp: number; dmg: number }; eliteChance: number; danger: number } | undefined;
  /** 생존: 오늘 밤 비중표로 몬스터 · 정예 */
  survivalRoll?(): { kind: MonsterKind; elite: boolean };
  /** 생존: 낮인지 · 낮이 흐른 비율 · 남은 시간 · 날짜 */
  dayInfo(): { day: boolean; frac: number; leftMs: number; dayNum: number };
  hurtPlayer(id: string, amount: number): void;
  /** 보물상자를 엶 → 보상 (GameRoom) */
  openLoot(by: string, kind: LootKind, region: number, x: number, y: number): void;
}

interface Runtime {
  id: string;
  type: "swarm" | "meteor" | "cursed" | "loot";
  phase: "warn" | "on" | "idle" | "";
  x: number;
  y: number;
  region: number;
  /** warn → on 시각 / 끝나는 시각 / 다음 무리 시각 / 사라지는 시각 */
  startAt: number;
  endAt: number;
  nextAt: number;
  expireAt: number;
  /** 저주받은 상자: 남은 무리 · 무리마다 마리 수 */
  wavesLeft: number;
  /** 보물상자 종류 */
  loot?: LootKind;
}

export class FieldEvents {
  private events = new Map<string, Runtime>();
  private seq = 1;
  private timer = 0;
  /** 다음 몰이 · 별똥별 · 저주받은 상자 (모험) */
  private swarmAt = 0;
  private meteorAt = 0;
  private cursedAt = 0;
  /** 생존: 오늘 몰이 횟수 · 저주받은 상자를 둔 날 */
  private survSwarmDay = 0;
  private survSwarmN = 0;
  private survSwarmNextFrac = 0;
  private survCursedDay = 0;
  /** 성능 측정: 지금까지 몰이로 나온 몬스터 · 상한 때문에 건너뛴 수 */
  stats = { swarmSpawned: 0, swarmSkipped: 0 };

  constructor(private ctx: FieldEventContext) {
    this.resetTimers();
  }

  private resetTimers() {
    const now = this.ctx.now();
    const div = this.diffMul();
    this.swarmAt = now + SWARM.advFirstMs / div;
    this.meteorAt = now + METEOR.firstMs / div;
    this.cursedAt = now + CURSED.firstMs / div;
  }

  get count() {
    return this.events.size;
  }

  /** 새 판 · 불러오기: 모두 지움 */
  reset() {
    for (const e of this.events.values()) if (e.type !== "loot") this.ctx.monsters.removeTag(e.id);
    this.events.clear();
    this.ctx.state.events.clear();
    this.survSwarmDay = 0;
    this.survSwarmN = 0;
    this.survCursedDay = 0;
    this.resetTimers();
  }

  /** 생존 아침: 몬스터가 모두 사라짐 → 진행 중이던 몰이·별똥별은 끝, 열린 저주받은 상자는 다시 잠김 */
  monstersCleared() {
    const now = this.ctx.now();
    for (const e of [...this.events.values()]) {
      if (e.type === "swarm" || e.type === "meteor") this.end(e);
      else if (e.type === "cursed" && e.phase === "on") {
        e.phase = "idle";
        e.expireAt = now + CURSED.lifeMs;
        this.sync(e, now);
      }
    }
  }

  /** 디버그: 보물상자 바로 */
  debugLoot(kind: LootKind, x: number, y: number) {
    return this.addLoot(kind, x, y, this.ctx.regionAt?.(x, y)?.index ?? 0).id;
  }

  private alivePlayers() {
    const out: { id: string; x: number; y: number }[] = [];
    this.ctx.state.players.forEach((p, id) => {
      if (!p.dead && !p.picking) out.push({ id, x: p.x, y: p.y });
    });
    return out;
  }

  private diffMul() {
    return SWARM.advEveryDiv[this.ctx.difficulty()] ?? 1;
  }

  update(dtMs: number) {
    const now = this.ctx.now();
    this.timer -= dtMs;
    // 보물상자 열기 · 저주받은 상자 건드리기는 매 틱 (가까이 가면 바로)
    this.touch(now);
    if (this.timer > 0) return;
    this.timer = 250;
    for (const e of [...this.events.values()]) {
      if (e.type === "swarm") this.tickSwarm(e, now);
      else if (e.type === "meteor") this.tickMeteor(e, now);
      else if (e.type === "cursed") this.tickCursed(e, now);
      else if (e.type === "loot" && now >= e.expireAt) this.end(e);
      this.sync(e, now);
    }
    this.schedule(now);
  }

  // ───────────────────────── 일정 ─────────────────────────

  private has(type: Runtime["type"]) {
    for (const e of this.events.values()) if (e.type === type) return true;
    return false;
  }

  private schedule(now: number) {
    const players = this.alivePlayers();
    if (players.length === 0) return;
    if (this.ctx.adventure) {
      const field = players.filter((p) => this.ctx.spotOk(p.x, p.y) && (this.ctx.regionAt?.(p.x, p.y)?.danger ?? 1) >= SWARM.advMinDanger);
      if (field.length === 0) return;
      const pick = () => field[Math.floor(Math.random() * field.length)];
      if (now >= this.swarmAt && !this.has("swarm")) {
        this.swarmAt = now + (SWARM.advEveryMs / this.diffMul()) * (0.8 + Math.random() * 0.4);
        this.startSwarm(pick());
      }
      if (now >= this.meteorAt) {
        this.meteorAt = now + (METEOR.everyMs / this.diffMul()) * (0.8 + Math.random() * 0.4);
        this.startMeteor(pick());
      }
      if (now >= this.cursedAt) {
        this.cursedAt = now + (CURSED.everyMs / this.diffMul()) * (0.8 + Math.random() * 0.4);
        let n = 0;
        for (const e of this.events.values()) if (e.type === "cursed") n++;
        if (n < CURSED.maxAlive) this.placeCursed(pick());
      }
      return;
    }
    // 생존: 낮에만
    const d = this.ctx.dayInfo();
    if (!d.day) return;
    if (this.survSwarmDay !== d.dayNum) {
      this.survSwarmDay = d.dayNum;
      this.survSwarmN = 0;
      this.survSwarmNextFrac = SWARM.survivalAfterFrac + Math.random() * 0.2;
    }
    // 34단계: 생존 모드는 낮 몰이 없음 (몰이는 밤 웨이브로만)
    const want = !SWARM.survivalDay || d.dayNum < SWARM.survivalFromDay ? 0 : this.ctx.difficulty() === "hard" || this.ctx.difficulty() === "nightmare" ? 2 : 1;
    if (this.survSwarmN < want && d.frac >= this.survSwarmNextFrac && d.leftMs > SWARM.warnMs + SWARM.durationMs + SWARM.survivalMinLeftMs && !this.has("swarm")) {
      this.survSwarmN++;
      this.survSwarmNextFrac = d.frac + 0.3;
      this.startSwarm(players[Math.floor(Math.random() * players.length)]);
    }
    if (d.dayNum >= CURSED.survivalFromDay && this.survCursedDay !== d.dayNum && d.frac >= 0.1 && !this.has("cursed")) {
      this.survCursedDay = d.dayNum;
      this.placeCursedSurvival();
    }
  }

  // ───────────────────────── 몰이 ─────────────────────────

  startSwarm(at: { x: number; y: number }) {
    const now = this.ctx.now();
    const e = this.add({ type: "swarm", phase: "warn", x: at.x, y: at.y, startAt: now + SWARM.warnMs, endAt: now + SWARM.warnMs + SWARM.durationMs });
    this.ctx.broadcast("swarmWarn", { x: Math.round(at.x), y: Math.round(at.y), warnMs: SWARM.warnMs, durationMs: SWARM.durationMs });
    return e.id;
  }

  /** 몰이 가운데: 반경 안 살아 있는 사람들의 가운데 (따라다님) */
  private swarmCenter(e: Runtime): { x: number; y: number; n: number } {
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const p of this.alivePlayers()) {
      if (Math.hypot(p.x - e.x, p.y - e.y) > SWARM.holdRadius) continue;
      sx += p.x;
      sy += p.y;
      n++;
    }
    return n > 0 ? { x: sx / n, y: sy / n, n } : { x: e.x, y: e.y, n: 0 };
  }

  private tickSwarm(e: Runtime, now: number) {
    const c = this.swarmCenter(e);
    e.x = c.x;
    e.y = c.y;
    if (e.phase === "warn") {
      if (now < e.startAt) return;
      e.phase = "on";
      e.nextAt = now;
      this.ctx.broadcast("swarmStart", { x: Math.round(e.x), y: Math.round(e.y), durationMs: SWARM.durationMs });
    }
    if (now >= e.endAt) {
      const ok = c.n > 0;
      this.end(e, false);
      if (ok) {
        // 버틴 사람들 바로 옆 (발밑이면 바로 열려서 못 봄)
        const a = Math.random() * Math.PI * 2;
        const spot = this.freeSpot(e.x + Math.cos(a) * 110, e.y + Math.sin(a) * 110, 40) ?? { x: e.x + Math.cos(a) * 110, y: e.y + Math.sin(a) * 110 };
        const region = this.ctx.regionAt?.(spot.x, spot.y)?.index ?? 0;
        this.addLoot("swarm", spot.x, spot.y, region);
      }
      this.ctx.broadcast("swarmEnd", { ok, x: Math.round(e.x), y: Math.round(e.y) });
      return;
    }
    if (c.n === 0) return; // 모두 쓰러지거나 도망감: 끝날 때 실패
    const diff = this.ctx.difficulty();
    const cap = SWARM.maxAlive[diff] ?? 40;
    while (now >= e.nextAt) {
      e.nextAt += SWARM.burstEveryMs;
      const alive = this.ctx.monsters.countTag(e.id);
      const want = SWARM.burst[diff] ?? 3;
      const n = Math.min(want, cap - alive);
      if (n <= 0) {
        this.stats.swarmSkipped += want;
        continue;
      }
      // 사방 중 한 곳에서 한 무리
      const a = Math.random() * Math.PI * 2;
      const r = SWARM.spawnMin + Math.random() * (SWARM.spawnMax - SWARM.spawnMin);
      const gx = e.x + Math.cos(a) * r;
      const gy = e.y + Math.sin(a) * r;
      for (let i = 0; i < n; i++) {
        const spot = this.freeSpot(gx + (Math.random() - 0.5) * 90, gy + (Math.random() - 0.5) * 90, 20);
        if (!spot) continue;
        this.spawnOne(e.id, spot.x, spot.y, SWARM.eliteBonus);
        this.stats.swarmSpawned++;
      }
    }
    e.region = this.ctx.regionAt?.(e.x, e.y)?.index ?? 0;
  }

  // ───────────────────────── 별똥별 ─────────────────────────

  startMeteor(near: { x: number; y: number }): string | null {
    const spot = this.ringSpot(near.x, near.y, METEOR.distMin, METEOR.distMax, 36);
    if (!spot) return null;
    const now = this.ctx.now();
    const region = this.ctx.regionAt?.(spot.x, spot.y)?.index ?? 0;
    const e = this.add({ type: "meteor", phase: "warn", x: spot.x, y: spot.y, region, startAt: now + METEOR.fallMs });
    this.ctx.broadcast("meteorWarn", { x: Math.round(spot.x), y: Math.round(spot.y), r: METEOR.radius, fallMs: METEOR.fallMs });
    return e.id;
  }

  private tickMeteor(e: Runtime, now: number) {
    if (now < e.startAt) return;
    // 쾅! 둘레 피해 · 별똥별 조각(보물) + 몬스터가 몰려듦
    this.ctx.state.players.forEach((p, id) => {
      if (p.dead) return;
      if (Math.hypot(p.x - e.x, p.y - e.y) <= METEOR.radius) this.ctx.hurtPlayer(id, Math.max(1, Math.round(p.maxHp * METEOR.hitFrac)));
    });
    this.end(e);
    const loot = this.addLoot("meteor", e.x, e.y, e.region);
    loot.expireAt = now + METEOR.lifeMs;
    const n = METEOR.guards + METEOR.guardsPerRegion * e.region;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const r = 90 + Math.random() * 110;
      const spot = this.freeSpot(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 20);
      if (spot) this.spawnOne(loot.id, spot.x, spot.y, METEOR.eliteChance);
    }
    this.ctx.broadcast("meteorFall", { x: Math.round(e.x), y: Math.round(e.y), r: METEOR.radius, region: e.region, guards: n });
  }

  // ───────────────────────── 저주받은 상자 ─────────────────────────

  placeCursed(near: { x: number; y: number }): string | null {
    const spot = this.ringSpot(near.x, near.y, CURSED.distMin, CURSED.distMax, 30);
    if (!spot) return null;
    return this.addCursed(spot.x, spot.y);
  }

  private placeCursedSurvival(): string | null {
    const mid = (this.ctx.state.mapWidth || 0) / 2;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = (CURSED.survivalMinTiles + Math.random() * (CURSED.survivalMaxTiles - CURSED.survivalMinTiles)) * TILE_SIZE;
      const x = mid + Math.cos(a) * r;
      const y = mid + Math.sin(a) * r;
      if (!this.ctx.spotOk(x, y) || !this.ctx.standable(x, y)) continue;
      return this.addCursed(x, y);
    }
    return null;
  }

  addCursed(x: number, y: number): string {
    const now = this.ctx.now();
    const region = this.ctx.regionAt?.(x, y)?.index ?? 0;
    const e = this.add({ type: "cursed", phase: "idle", x, y, region, expireAt: now + CURSED.lifeMs });
    this.ctx.broadcast("cursedPlaced", { x: Math.round(x), y: Math.round(y), region });
    return e.id;
  }

  private openCursed(e: Runtime, by: string, now: number) {
    e.phase = "on";
    e.wavesLeft = CURSED.waves;
    e.nextAt = now + 600;
    const name = this.ctx.state.players.get(by)?.name ?? "";
    this.ctx.broadcast("cursedOpen", { x: Math.round(e.x), y: Math.round(e.y), by: name, waves: CURSED.waves });
  }

  private perWave(e: Runtime) {
    return CURSED.perWave + CURSED.perWaveRegion * e.region;
  }

  private tickCursed(e: Runtime, now: number) {
    if (e.phase === "idle") {
      if (now >= e.expireAt) this.end(e);
      return;
    }
    // 모두 멀리 도망가면 실패: 몬스터는 사라지고 상자는 다시 잠김
    const near = this.alivePlayers().some((p) => Math.hypot(p.x - e.x, p.y - e.y) < CURSED.failDist);
    if (!near) {
      this.ctx.monsters.removeTag(e.id);
      e.phase = "idle";
      e.expireAt = now + CURSED.lifeMs;
      this.ctx.broadcast("cursedFail", { x: Math.round(e.x), y: Math.round(e.y) });
      return;
    }
    if (e.wavesLeft > 0 && now >= e.nextAt) {
      e.wavesLeft--;
      e.nextAt = now + CURSED.waveGapMs;
      const n = this.perWave(e);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
        const r = 50 + Math.random() * 90;
        const spot = this.freeSpot(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 20);
        if (spot) this.spawnOne(e.id, spot.x, spot.y, CURSED.eliteChance);
      }
      this.ctx.broadcast("cursedWave", { x: Math.round(e.x), y: Math.round(e.y), wave: CURSED.waves - e.wavesLeft, waves: CURSED.waves });
      return;
    }
    if (e.wavesLeft === 0 && this.ctx.monsters.countTag(e.id) === 0) {
      // 다 잡음 → 큰 보상 상자
      this.end(e);
      this.addLoot("cursed", e.x, e.y, e.region);
      this.ctx.broadcast("cursedClear", { x: Math.round(e.x), y: Math.round(e.y), region: e.region });
    }
  }

  // ───────────────────────── 상자 · 손대기 ─────────────────────────

  private addLoot(kind: LootKind, x: number, y: number, region: number) {
    const now = this.ctx.now();
    return this.add({ type: "loot", phase: "", x, y, region, loot: kind, expireAt: now + LOOT.lifeMs });
  }

  /** 가까이 가면: 보물상자 열림 · 저주받은 상자 깨어남 */
  private touch(now: number) {
    if (this.events.size === 0) return;
    const R = LOOT.openRadius;
    for (const e of [...this.events.values()]) {
      if (e.type !== "loot" && !(e.type === "cursed" && e.phase === "idle")) continue;
      let who: string | null = null;
      this.ctx.state.players.forEach((p, id) => {
        if (who || p.dead || p.picking) return;
        if (Math.abs(p.x - e.x) <= R && Math.abs(p.y - e.y) <= R && Math.hypot(p.x - e.x, p.y - e.y) <= R) who = id;
      });
      if (!who) continue;
      if (e.type === "cursed") {
        this.openCursed(e, who, now);
        this.sync(e, now);
        continue;
      }
      // 별똥별 조각: 지키는 몬스터는 남아서 계속 싸움 (태그만 정리)
      this.end(e, false);
      this.ctx.openLoot(who, e.loot ?? "swarm", e.region, e.x, e.y);
    }
  }

  // ───────────────────────── 공통 ─────────────────────────

  private add(o: Partial<Runtime> & Pick<Runtime, "type" | "phase" | "x" | "y">): Runtime {
    const id = `ev${this.seq++}`;
    const e: Runtime = { id, region: 0, startAt: 0, endAt: 0, nextAt: 0, expireAt: Infinity, wavesLeft: 0, ...o };
    this.events.set(id, e);
    const s = new FieldEvent();
    s.type = e.type;
    if (e.loot) s.loot = e.loot;
    this.ctx.state.events.set(id, s);
    this.sync(e, this.ctx.now());
    return e;
  }

  /** 끝: removeMonsters 면 남은 이벤트 몬스터도 없앰 (실패 · 만료) */
  private end(e: Runtime, removeMonsters = true) {
    if (removeMonsters && e.type === "loot") {
      // 별똥별 조각을 아무도 안 열고 사라짐 → 지키던 몬스터도
      this.ctx.monsters.removeTag(e.id);
    }
    this.events.delete(e.id);
    this.ctx.state.events.delete(e.id);
  }

  private sync(e: Runtime, now: number) {
    const s = this.ctx.state.events.get(e.id);
    if (!s) return;
    const x = Math.max(0, Math.min(65535, Math.round(e.x)));
    const y = Math.max(0, Math.min(65535, Math.round(e.y)));
    if (s.x !== x) s.x = x;
    if (s.y !== y) s.y = y;
    if (s.phase !== e.phase) s.phase = e.phase;
    if (s.region !== e.region) s.region = e.region;
    const r = e.type === "swarm" ? SWARM.holdRadius : e.type === "meteor" ? METEOR.radius : e.type === "cursed" ? CURSED.failDist : LOOT.openRadius;
    if (s.r !== r) s.r = r;
    const until = e.type === "swarm" ? (e.phase === "warn" ? e.startAt : e.endAt) : e.type === "meteor" ? e.startAt : 0;
    const left = until ? Math.max(0, Math.min(65535, Math.ceil((until - now) / 1000))) : 0;
    if (s.left !== left) s.left = left;
    const n = e.type === "cursed" && e.phase === "on" ? Math.min(65535, this.ctx.monsters.countTag(e.id) + e.wavesLeft * this.perWave(e)) : e.type === "swarm" ? Math.min(65535, this.ctx.monsters.countTag(e.id)) : 0;
    if (s.n !== n) s.n = n;
  }

  private spawnOne(tag: string, x: number, y: number, eliteBonus: number) {
    const reg = this.ctx.regionAt?.(x, y);
    if (reg) {
      this.ctx.monsters.spawnTagged(tag, reg.roll(), x, y, Math.random() < reg.eliteChance + eliteBonus, reg.mul);
      return;
    }
    const r = this.ctx.survivalRoll?.();
    if (!r) return;
    this.ctx.monsters.spawnTagged(tag, r.kind, x, y, r.elite || Math.random() < eliteBonus);
  }

  /** (x, y) 둘레에서 설 수 있는 자리 */
  private freeSpot(x: number, y: number, spread: number): { x: number; y: number } | null {
    const mapPx = this.ctx.state.mapWidth || 0;
    for (let i = 0; i < 6; i++) {
      const px = x + (i === 0 ? 0 : (Math.random() - 0.5) * spread * 2);
      const py = y + (i === 0 ? 0 : (Math.random() - 0.5) * spread * 2);
      if (px < 64 || py < 64 || (mapPx && (px > mapPx - 64 || py > mapPx - 64))) continue;
      if (this.ctx.standable(px, py)) return { x: px, y: py };
    }
    return null;
  }

  /** (x, y) 에서 min~max 떨어진, 이벤트를 열어도 되는 자리 */
  private ringSpot(x: number, y: number, min: number, max: number, tries: number): { x: number; y: number } | null {
    for (let i = 0; i < tries; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = min + Math.random() * (max - min);
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (!this.ctx.spotOk(px, py)) continue;
      const s = this.freeSpot(px, py, 30);
      if (s && this.ctx.spotOk(s.x, s.y)) return s;
    }
    return null;
  }

  /** 디버그 · 테스트 */
  info() {
    const now = this.ctx.now();
    return {
      events: [...this.events.values()].map((e) => ({
        id: e.id, type: e.type, phase: e.phase, x: Math.round(e.x), y: Math.round(e.y), region: e.region, loot: e.loot ?? null,
        alive: this.ctx.monsters.countTag(e.id), wavesLeft: e.wavesLeft, inMs: Math.max(0, Math.round((e.phase === "warn" ? e.startAt : e.endAt) - now)),
      })),
      next: { swarm: Math.round(this.swarmAt - now), meteor: Math.round(this.meteorAt - now), cursed: Math.round(this.cursedAt - now) },
      stats: this.stats,
    };
  }

  /** 디버그: 몰이 남은 시간을 줄임 (테스트) */
  hurry(id: string, ms: number) {
    const e = this.events.get(id);
    if (!e) return;
    e.startAt -= ms;
    e.endAt -= ms;
  }
}
