import {
  BuildingDef,
  BuildingKind,
  BUILDINGS,
  CONSTRUCTION_START_HP,
  PLAYER_RADIUS,
  Stock,
  TILE_SIZE,
} from "../../../shared/src/constants";
import type { ShotEvent } from "../../../shared/src/messages";
import type { Building, GameState } from "../rooms/schema";
import type { MonsterSystem } from "./MonsterSystem";

/** GameRoom 이 건물 시스템에 제공하는 기능 */
export interface StructureContext {
  state: GameState;
  monsters: MonsterSystem;
  canPay(cost: Partial<Stock>): boolean;
  pay(cost: Partial<Stock>): void;
  gain(amount: Partial<Stock>): void;
  /** 건물이 부서짐 (함정이 닳아 없어질 때 등) */
  destroy(id: string): void;
  /** 건물이 완성됨 → 기술 단계/길찾기 갱신 */
  onCompleted(kind: BuildingKind): void;
  broadcast(type: string, message: unknown): void;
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
  /** 건설 중 체력 증가분의 소수점 (schema.hp 는 정수) */
  hpFrac: number;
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

  update(dtMs: number) {
    const dt = dtMs / 1000;
    const day = this.ctx.state.phase === "day";
    this.list.forEach((s) => {
      if (s.progress < 1) {
        this.advance(s, s.buildRate * dt);
        return;
      }
      const { def } = s;
      if (def.trap) this.updateTrap(s, dtMs);
      else if (def.turret) this.updateTurret(s, dtMs);
      else if (def.production) this.updateProduction(s, dtMs, day);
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

  /** 함정: 위에 있는 몬스터 모두에게 피해, 쓸 때마다 닳음 */
  private updateTrap(s: Structure, dtMs: number) {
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
    for (const id of victims) this.ctx.monsters.damage(id, trap.damage, s.id, 0, 0);
    s.schema.hp = Math.max(0, s.schema.hp - trap.wear);
    if (s.schema.hp === 0) this.ctx.destroy(s.id);
  }

  /** 포탑: 사거리 안 가장 가까운 몬스터에게 화살 */
  private updateTurret(s: Structure, dtMs: number) {
    const turret = s.def.turret!;
    s.timer -= dtMs;
    if (s.timer > 0) return;
    let target: { id: string; x: number; y: number } | null = null;
    let best = Infinity;
    this.ctx.monsters.forEachNear(s.cx, s.cy, turret.range, (id, m) => {
      const d = Math.hypot(m.x - s.cx, m.y - s.cy);
      if (d <= turret.range && d < best) {
        best = d;
        target = { id, x: m.x, y: m.y };
      }
    });
    const t = target as { id: string; x: number; y: number } | null;
    if (!t) return;
    s.timer = turret.cooldownMs;
    const shot: ShotEvent = { x1: Math.round(s.cx), y1: Math.round(s.cy - 14), x2: Math.round(t.x), y2: Math.round(t.y), by: s.id };
    this.ctx.broadcast("shot", shot);
    const d = best || 1;
    this.ctx.monsters.damage(t.id, turret.damage, s.id, (t.x - s.cx) / d, (t.y - s.cy) / d);
  }

  /** 농장/화로: 주기마다 생산 (화로는 철광석을 소비해서 철로) */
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
