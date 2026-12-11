import {
  BuildingDef,
  BuildingKind,
  BUILDINGS,
  CONSTRUCTION_START_HP,
  PLAYER_RADIUS,
  SMELT_RECIPES,
  Stock,
  TILE_SIZE,
} from "../../../shared/src/constants";
import type { BlastEvent, ShotEvent } from "../../../shared/src/messages";
import type { Building, GameState } from "../rooms/schema";
import type { MonsterSystem } from "./MonsterSystem";

/** GameRoom 이 건물 시스템에 제공하는 기능 */
export interface StructureContext {
  state: GameState;
  monsters: MonsterSystem;
  canPay(cost: Partial<Stock>): boolean;
  /** 창고에 이만큼 넣을 자리가 있는지 (가득 찬 결과물은 제련하지 않음) */
  hasRoom(amount: Partial<Stock>): boolean;
  pay(cost: Partial<Stock>): void;
  gain(amount: Partial<Stock>): void;
  /** 건물이 부서짐 (함정이 닳아 없어질 때 등) */
  destroy(id: string): void;
  /** 건물이 완성됨 → 기술 단계/길찾기 갱신 */
  onCompleted(kind: BuildingKind): void;
  broadcast(type: string, message: unknown): void;
  /**
   * 자동 채집기: (x,y) 반경 안 가장 가까운 자원을 한 번 캠 (채집량 ×mul, 소수점은 frac 에 모아 둠). 캤으면 true
   */
  harvestNear(x: number, y: number, radius: number, by: string, mul: number, frac: { gatherFrac: number }): boolean;
}

interface Structure {
  id: string;
  kind: BuildingKind;
  def: BuildingDef;
  schema: Building;
  cx: number;
  cy: number;
  /** 0~1 건설 진행도 (schema.progress 는 0~100 정수) */
  progress: number;
  /** 초당 진행도 */
  buildRate: number;
  /** 함정/포탑/생산/치료 공용 타이머 (ms) */
  timer: number;
  /** 자동 채집기: 채집량 소수점 누적 */
  gatherFrac?: number;
  /** 건설 중 체력 증가분의 소수점 (schema.hp 는 정수) */
  hpFrac: number;
  /** 화로: 지금 제련 중인 레시피 (SMELT_RECIPES 인덱스, -1 = 대기) */
  recipe: number;
  /** 화로: 다음에 먼저 확인할 레시피 (번갈아 제련) */
  nextRecipe: number;
}

/**
 * 건물들의 시간에 따른 동작: 건설 진행, 함정, 포탑, 생산(농장/화로), 치료소.
 * 모든 수치는 shared/src/data/buildings.ts 데이터에서 읽는다.
 */
export class Structures {
  private list = new Map<string, Structure>();
  /** 완성된 건물 종류 (기술 단계 확인용) */
  readonly completed = new Set<string>();

  constructor(private ctx: StructureContext) {}

  /** 새로 지은 건물 등록. buildSpeedMul: 짓는 사람 직업의 건설 속도 */
  add(id: string, schema: Building, buildSpeedMul: number, instant = false) {
    const def = BUILDINGS[schema.kind as BuildingKind];
    const s: Structure = {
      id,
      kind: schema.kind as BuildingKind,
      def,
      schema,
      cx: (schema.tx + 0.5) * TILE_SIZE,
      cy: (schema.ty + 0.5) * TILE_SIZE,
      progress: 0,
      buildRate: buildSpeedMul / Math.max(0.1, def.buildTime),
      timer: 0,
      hpFrac: 0,
      recipe: -1,
      nextRecipe: 0,
    };
    this.list.set(id, s);
    if (instant) this.complete(s);
    else {
      schema.progress = 0;
      schema.hp = Math.max(1, Math.round(def.maxHp * CONSTRUCTION_START_HP));
    }
  }

  remove(id: string) {
    const s = this.list.get(id);
    if (!s) return;
    this.list.delete(id);
    if (s.progress >= 1) this.recomputeCompleted();
  }

  clear() {
    this.list.clear();
    this.completed.clear();
  }

  get(id: string) {
    return this.list.get(id);
  }

  /** 창고 건물로 늘어난 보관량 */
  storageBonus(): number {
    let sum = 0;
    this.list.forEach((s) => {
      if (s.progress >= 1) sum += s.def.storage ?? 0;
    });
    return sum;
  }

  /** 아침에 부활할 침대 위치 (owner 의 침대 우선) */
  spawnPointFor(owner: string, near: { x: number; y: number }): { x: number; y: number } | null {
    let best: Structure | null = null;
    let bestScore = Infinity;
    this.list.forEach((s) => {
      if (!s.def.spawnPoint || s.progress < 1) return;
      const score = (s.schema.owner === owner ? 0 : 1e6) + Math.hypot(s.cx - near.x, s.cy - near.y);
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    });
    const b = best as Structure | null;
    return b ? { x: b.cx, y: b.cy } : null;
  }

  forEachNear(x: number, y: number, range: number, cb: (s: Structure) => void) {
    this.list.forEach((s) => {
      if (Math.hypot(s.cx - x, s.cy - y) <= range) cb(s);
    });
  }

  /**
   * 수리. 다 지은 건물은 체력 회복, 짓는 중이면 건설 진행.
   * 실제로 고쳤으면 true
   */
  repair(id: string, amount: number): boolean {
    const s = this.list.get(id);
    if (!s) return false;
    if (s.progress < 1) {
      this.advance(s, amount / s.def.maxHp);
      return true;
    }
    if (s.schema.hp >= s.schema.maxHp) return false;
    s.schema.hp = Math.min(s.schema.maxHp, s.schema.hp + Math.round(amount));
    return true;
  }

  /** 테스트용: 짓는 중인 건물을 모두 완성 */
  finishAll() {
    this.list.forEach((s) => {
      if (s.progress < 1) this.advance(s, 1);
    });
  }

  needsRepair(id: string): boolean {
    const s = this.list.get(id);
    return !!s && (s.progress < 1 || s.schema.hp < s.schema.maxHp);
  }

  update(dtMs: number, now = Date.now()) {
    const dt = dtMs / 1000;
    const day = this.ctx.state.phase === "day";
    this.list.forEach((s) => {
      if (s.progress < 1) {
        this.advance(s, s.buildRate * dt);
        return;
      }
      const { def } = s;
      if (def.trap) this.updateTrap(s, dtMs, now);
      else if (def.turret) this.updateTurret(s, dtMs);
      else if (def.production) this.updateProduction(s, dtMs, day);
      else if (def.smelter) this.updateSmelter(s, dtMs);
      else if (def.harvester) this.updateHarvester(s, dtMs);
      else if (def.heal) this.updateHeal(s, dtMs);
    });
  }

  // ───────────────────────── 내부 ─────────────────────────

  private advance(s: Structure, amount: number) {
    const before = s.progress;
    s.progress = Math.min(1, s.progress + amount);
    // 지어질수록 체력도 같이 오름
    s.hpFrac += s.def.maxHp * (1 - CONSTRUCTION_START_HP) * (s.progress - before);
    const whole = Math.floor(s.hpFrac);
    s.hpFrac -= whole;
    s.schema.hp = Math.min(s.schema.maxHp, s.schema.hp + whole);
    if (s.progress >= 1) this.complete(s);
    else s.schema.progress = Math.floor(s.progress * 100);
  }

  private complete(s: Structure) {
    s.progress = 1;
    s.schema.progress = 100;
    // 건설 중 맞지 않았으면 최대 체력 (소수점 오차 보정)
    if (s.schema.hp >= s.schema.maxHp - 1) s.schema.hp = s.schema.maxHp;
    this.completed.add(s.kind);
    this.ctx.onCompleted(s.kind);
  }

  private recomputeCompleted() {
    this.completed.clear();
    this.list.forEach((s) => {
      if (s.progress >= 1) this.completed.add(s.kind);
    });
  }

  /**
   * 함정: 위에 있는 몬스터 모두에게 피해 / 감속. 쓸 때마다 닳음.
   * 폭발 함정은 밟히면 반경 안 몬스터 모두에게 피해를 주고 사라짐.
   */
  private updateTrap(s: Structure, dtMs: number, now: number) {
    const trap = s.def.trap!;
    s.timer -= dtMs;
    if (s.timer > 0) return;
    const victims: string[] = [];
    const half = TILE_SIZE / 2;
    this.ctx.monsters.forEachNear(s.cx, s.cy, TILE_SIZE, (id, m) => {
      if (Math.abs(m.x - s.cx) < half + m.radius * 0.5 && Math.abs(m.y - s.cy) < half + m.radius * 0.5) victims.push(id);
    });
    if (victims.length === 0) return;
    s.timer = trap.cooldownMs;

    if (trap.explode) {
      const r = trap.explode.radius;
      const hits: { id: string; dx: number; dy: number }[] = [];
      this.ctx.monsters.forEachNear(s.cx, s.cy, r, (id, m) => {
        const d = Math.hypot(m.x - s.cx, m.y - s.cy);
        if (d <= r + m.radius) hits.push({ id, dx: (m.x - s.cx) / (d || 1), dy: (m.y - s.cy) / (d || 1) });
      });
      for (const h of hits) this.ctx.monsters.damage(h.id, trap.damage, s.id, h.dx, h.dy);
      const e: BlastEvent = { x: Math.round(s.cx), y: Math.round(s.cy), radius: r, kind: "explosion" };
      this.ctx.broadcast("blast", e);
      this.ctx.destroy(s.id);
      return;
    }

    for (const id of victims) {
      if (trap.slow) this.ctx.monsters.slow(id, trap.slow.mul, trap.slow.ms, now);
      if (trap.damage > 0) this.ctx.monsters.damage(id, trap.damage, s.id, 0, 0);
    }
    s.schema.hp = Math.max(0, s.schema.hp - trap.wear);
    if (s.schema.hp === 0) this.ctx.destroy(s.id);
  }

  /** 포탑: 사거리 안 가장 가까운 몬스터를 쏨 (대포: 범위 피해, 마법: 번개가 튐) */
  private updateTurret(s: Structure, dtMs: number) {
    const turret = s.def.turret!;
    s.timer -= dtMs;
    if (s.timer > 0) return;
    const t = this.nearestMonster(s.cx, s.cy, turret.range);
    if (!t) return;
    s.timer = turret.cooldownMs;
    const kind = turret.projectile ?? "arrow";
    const fromY = s.cy - 14;
    const shot: ShotEvent = { x1: Math.round(s.cx), y1: Math.round(fromY), x2: Math.round(t.x), y2: Math.round(t.y), by: s.id, kind };
    this.ctx.broadcast("shot", shot);

    if (turret.splash) {
      // 대포: 맞은 자리 주변 모두
      const r = turret.splash;
      const hits: { id: string; dx: number; dy: number }[] = [];
      this.ctx.monsters.forEachNear(t.x, t.y, r, (id, m) => {
        const d = Math.hypot(m.x - t.x, m.y - t.y);
        if (d <= r + m.radius) hits.push({ id, dx: (m.x - s.cx) / (t.dist || 1), dy: (m.y - s.cy) / (t.dist || 1) });
      });
      for (const h of hits) this.ctx.monsters.damage(h.id, turret.damage, s.id, h.dx, h.dy);
      const e: BlastEvent = { x: Math.round(t.x), y: Math.round(t.y), radius: r, kind: "cannon" };
      this.ctx.broadcast("blast", e);
      return;
    }

    this.ctx.monsters.damage(t.id, turret.damage, s.id, (t.x - s.cx) / (t.dist || 1), (t.y - s.cy) / (t.dist || 1));
    if (turret.chain) {
      // 마법: 가까운 다른 몬스터로 번개가 튐
      const hit = new Set([t.id]);
      let from = { x: t.x, y: t.y };
      for (let i = 1; i < turret.chain.count; i++) {
        let next: { id: string; x: number; y: number } | null = null;
        let best = Infinity;
        this.ctx.monsters.forEachNear(from.x, from.y, turret.chain.range, (id, m) => {
          if (hit.has(id)) return;
          const d = Math.hypot(m.x - from.x, m.y - from.y);
          if (d <= turret.chain!.range && d < best) {
            best = d;
            next = { id, x: m.x, y: m.y };
          }
        });
        const n = next as { id: string; x: number; y: number } | null;
        if (!n) break;
        hit.add(n.id);
        const seg: ShotEvent = { x1: Math.round(from.x), y1: Math.round(from.y), x2: Math.round(n.x), y2: Math.round(n.y), by: s.id, kind: "magic" };
        this.ctx.broadcast("shot", seg);
        this.ctx.monsters.damage(n.id, turret.damage, s.id, 0, 0);
        from = n;
      }
    }
  }

  private nearestMonster(x: number, y: number, range: number) {
    let target: { id: string; x: number; y: number; dist: number } | null = null;
    this.ctx.monsters.forEachNear(x, y, range, (id, m) => {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d <= range && (!target || d < target.dist)) target = { id, x: m.x, y: m.y, dist: d };
    });
    return target as { id: string; x: number; y: number; dist: number } | null;
  }

  /** 화로: 창고의 광석을 레시피 순서대로 번갈아 제련 (재료 있는 것만) */
  private updateSmelter(s: Structure, dtMs: number) {
    if (s.recipe < 0) {
      // 다음 레시피 고르기 (지난번 다음 것부터 돌아가며)
      for (let i = 0; i < SMELT_RECIPES.length; i++) {
        const idx = (s.nextRecipe + i) % SMELT_RECIPES.length;
        const r = SMELT_RECIPES[idx];
        if (this.ctx.canPay(r.consumes) && this.ctx.hasRoom(r.gives)) {
          s.recipe = idx;
          s.timer = 0;
          break;
        }
      }
      if (s.recipe < 0) return;
    }
    const r = SMELT_RECIPES[s.recipe];
    s.timer += dtMs;
    if (s.timer < r.ms) return;
    const done = s.recipe;
    s.recipe = -1;
    s.nextRecipe = (done + 1) % SMELT_RECIPES.length;
    if (!this.ctx.canPay(r.consumes) || !this.ctx.hasRoom(r.gives)) return; // 그새 다른 곳에 써버림 / 가득 참
    this.ctx.pay(r.consumes);
    this.ctx.gain(r.gives);
  }

  /** 자동 채집기: 주기마다 주변 자원을 한 번 캠 */
  private updateHarvester(s: Structure, dtMs: number) {
    const h = s.def.harvester!;
    s.timer += dtMs;
    if (s.timer < h.intervalMs) return;
    s.timer -= h.intervalMs;
    const frac = { gatherFrac: s.gatherFrac ?? 0 };
    this.ctx.harvestNear(s.cx, s.cy, h.radius, s.id, h.mul, frac);
    s.gatherFrac = frac.gatherFrac;
  }

  /** 농장: 주기마다 생산 (consumes 가 있으면 소비해서 변환) */
  private updateProduction(s: Structure, dtMs: number, day: boolean) {
    const prod = s.def.production!;
    if (prod.dayOnly && !day) return;
    if (prod.consumes && !this.ctx.canPay(prod.consumes)) {
      s.timer = 0; // 재료가 없으면 대기
      return;
    }
    s.timer += dtMs;
    if (s.timer < prod.intervalMs) return;
    s.timer -= prod.intervalMs;
    if (prod.consumes) this.ctx.pay(prod.consumes);
    this.ctx.gain(prod.gives);
  }

  /** 치료소: 1초마다 주변 살아있는 플레이어 회복 */
  private updateHeal(s: Structure, dtMs: number) {
    const heal = s.def.heal!;
    s.timer += dtMs;
    if (s.timer < 1000) return;
    s.timer -= 1000;
    this.ctx.state.players.forEach((p) => {
      if (p.dead || p.hp >= p.maxHp) return;
      if (Math.hypot(p.x - s.cx, p.y - s.cy) > heal.radius + PLAYER_RADIUS) return;
      p.hp = Math.min(p.maxHp, p.hp + heal.perSec);
    });
  }
}
