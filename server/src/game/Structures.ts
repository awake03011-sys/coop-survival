import { prof } from "./Prof";
import {
  BuildingDef,
  BuildingKind,
  BUILDINGS,
  buildTimeOf,
  CONSTRUCTION_START_HP,
  levelStats,
  UPGRADE_MAX_LEVEL,
  PLAYER_RADIUS,
  SMELT_RECIPES,
  mergeMul,
  MERGE,
  Stock,
  TILE_SIZE,
  TURRET_VS_BIG,
} from "../../../shared/src/constants";
import type { ResourceType } from "../../../shared/src/data/resources";
import { distanceToTile } from "../../../shared/src/movement";
import { BUILDING_AGGRO } from "../../../shared/src/constants";
import type { BlastEvent, FlameEvent, RepairBeamEvent, ShotEvent } from "../../../shared/src/messages";
import type { Building, GameState } from "../rooms/schema";
import type { MonsterSystem } from "./MonsterSystem";

/** GameRoom 이 건물 시스템에 제공하는 기능 */
/** 36단계: 쏠 몬스터가 없을 때 다시 찾기까지 (ms) */
const TURRET_IDLE_MS = 150;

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
  onCompleted(kind: BuildingKind, id: string): void;
  broadcast(type: string, message: unknown): void;
  /**
   * 61단계: 짓는 사람 (플레이어) — 동시에 지을 수 있는 곳 수와 자리. 플레이어가 아니면(봇·떠남) null = 제한 없음
   */
  builderOf?(owner: string): { parallel: number; x: number; y: number } | null;
  /**
   * 자동 채집기: (x,y) 반경 안 가장 가까운 자원을 한 번 캠 (채집량 ×mul, 소수점은 frac 에 모아 둠). 캤으면 true
   */
  harvestNear(x: number, y: number, radius: number, by: string, amount: number): boolean;
  /** 15단계 아기 구름: 이 농장 근처 생산 배율 (1 = 없음) */
  farmBoost?(x: number, y: number): number;
  /** 21단계 환생 "포탑 정비": 포탑 피해 배율 */
  turretMul?(): number;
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
  /** 1레벨 최대 체력 (튼튼한 건물 포함. 업그레이드 배율의 기준) */
  baseMaxHp: number;
  /** 33단계 포탑: 자기를 때린 몬스터 (until 까지 먼저 노림) */
  revenge?: { id: string; until: number };
  /** 61단계 긴급 시공: until 까지 건설 속도 ×mul */
  boostUntil?: number;
  boostMul?: number;
  /** 61단계 보호막: 남은 막는 양 · 끝나는 시각 */
  shield?: number;
  shieldUntil?: number;
  /** 64단계: 장인의 손길 (영구) */
  gold?: boolean;
  /** 61단계: 짓기 차례를 기다리는 중 (주인이 동시에 지을 수 있는 곳보다 많이 놓음) */
  waiting?: boolean;
}

/** 61단계 건물 표시 비트 (Building.fx) */
export const BFX = { waiting: 1, shield: 2, gold: 4, boost: 8 } as const;

/**
 * 건물들의 시간에 따른 동작: 건설 진행, 함정, 포탑, 생산(농장/화로), 치료소.
 * 모든 수치는 shared/src/data/buildings.ts 데이터에서 읽는다.
 */
export class Structures {
  private list = new Map<string, Structure>();
  private queueTimer = 0;
  /** 완성된 건물 종류 (기술 단계 확인용) */
  readonly completed = new Set<string>();

  constructor(private ctx: StructureContext) {}

  /** 새로 지은 건물 등록. buildSpeedMul: 짓는 사람 직업의 건설 속도 */
  /** 28단계: 건물을 옮김 → 가운데 자리 다시 (포탑 사거리·회복 범위 등) */
  /** 33단계: 몬스터가 이 건물을 때림 → 포탑이면 그 몬스터를 먼저 노림 */
  hitBy(id: string, monsterId: string, now = Date.now()) {
    const s = this.list.get(id);
    if (!s || !s.def.turret) return;
    s.revenge = { id: monsterId, until: now + BUILDING_AGGRO.turretRevengeMs };
  }

  moved(id: string, tx: number, ty: number) {
    const s = this.list.get(id);
    if (!s) return;
    s.cx = (tx + 0.5) * TILE_SIZE;
    s.cy = (ty + 0.5) * TILE_SIZE;
  }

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
      // 61단계: 맵 난이도 배율 (쉬움 ×0.8 … 악몽 ×1.4)
      buildRate: buildSpeedMul / Math.max(0.1, buildTimeOf(schema.kind as BuildingKind, this.ctx.state.difficulty)),
      timer: 0,
      hpFrac: 0,
      recipe: -1,
      nextRecipe: 0,
      baseMaxHp: schema.maxHp,
    };
    this.list.set(id, s);
    this.queueTimer = 0; // 61단계: 다음 틱에 짓기 차례 다시 정함
    if (instant) this.complete(s);
    else {
      schema.progress = 0;
      schema.hp = Math.max(1, Math.round(schema.maxHp * CONSTRUCTION_START_HP));
    }
    if (def.teleport) this.relinkPads();
  }

  remove(id: string) {
    const s = this.list.get(id);
    if (!s) return;
    this.list.delete(id);
    if (s.progress >= 1) this.recomputeCompleted();
    if (s.def.teleport) this.relinkPads();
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
      if (s.progress >= 1) sum += (s.def.storage ?? 0) * mergeMul(s.schema.merged);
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
      this.advance(s, amount / s.schema.maxHp);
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

  /** 10단계: 저장에서 되살리기 (schema 의 hp·maxHp·level 은 그대로 두고 진행도만 맞춤) */
  restore(id: string, schema: Building, baseMaxHp: number, progress: number) {
    const hp = schema.hp;
    const p = Math.max(0, Math.min(1, progress));
    this.add(id, schema, 1, p >= 1);
    const s = this.list.get(id)!;
    s.baseMaxHp = baseMaxHp;
    if (p < 1) {
      s.progress = p;
      schema.progress = Math.floor(p * 100);
    }
    schema.hp = Math.max(1, Math.min(schema.maxHp, hp));
  }

  baseMaxHpOf(id: string): number | undefined {
    return this.list.get(id)?.baseMaxHp;
  }

  progressOf(id: string): number | undefined {
    return this.list.get(id)?.progress;
  }

  /** 9단계: 업그레이드 (완성된 건물만). 최대 체력이 늘어난 만큼 지금 체력도 */
  upgrade(id: string): boolean {
    const s = this.list.get(id);
    if (!s || s.progress < 1 || s.schema.level >= UPGRADE_MAX_LEVEL) return false;
    s.schema.level++;
    const max = Math.min(65000, Math.round(s.baseMaxHp * levelStats(s.schema.level).hp));
    const add = max - s.schema.maxHp;
    s.schema.maxHp = max;
    s.schema.hp = Math.min(max, s.schema.hp + Math.max(0, add));
    return true;
  }

  /** 21단계: 합치기 — 단계 +1, 최대 체력 ×MERGE.hpMul, 다 채움 */
  merge(id: string): boolean {
    const s = this.list.get(id);
    if (!s || s.progress < 1 || s.schema.merged >= MERGE.maxTier) return false;
    s.schema.merged++;
    s.baseMaxHp = Math.min(65000, Math.round(s.baseMaxHp * MERGE.hpMul));
    s.schema.maxHp = Math.min(65000, Math.round(s.baseMaxHp * levelStats(s.schema.level).hp));
    s.schema.hp = s.schema.maxHp;
    s.recipe = -1;
    return true;
  }

  needsRepair(id: string): boolean {
    const s = this.list.get(id);
    return !!s && (s.progress < 1 || s.schema.hp < s.schema.maxHp);
  }

  update(dtMs: number, now = Date.now(), skyOnly = false) {
    const dt = dtMs / 1000;
    const day = this.ctx.state.phase === "day";
    // 62단계 우주 차원: 마을 건물은 모두 멈추고 무대 위 별 사냥 노포만 지어짐 (짓는 차례도 기다리지 않음)
    if (skyOnly) {
      this.list.forEach((s) => {
        if (s.def.skyOnly && s.progress < 1) this.advance(s, s.buildRate * dt);
      });
      return;
    }
    this.queueTimer -= dtMs;
    if (this.queueTimer <= 0) {
      this.queueTimer = 250;
      this.refreshQueue();
      this.refreshFx(now);
    }
    this.list.forEach((s) => {
      if (s.progress < 1) {
        if (s.waiting) return;
        const boost = (s.boostUntil ?? 0) > now ? s.boostMul ?? 1 : 1;
        this.advance(s, s.buildRate * boost * dt);
        return;
      }
      const { def } = s;
      if (def.trap) this.updateTrap(s, dtMs, now);
      else if (def.thorns) this.updateThorns(s, dtMs);
      else if (def.aura) this.updateAura(s, dtMs);
      else if (def.repairer) this.updateRepairer(s, dtMs);
      else if (def.turret) {
        prof.start("str.turret");
        this.updateTurret(s, dtMs, now);
        prof.stop("str.turret");
      }
      else if (def.production) this.updateProduction(s, dtMs, day);
      else if (def.smelter) this.updateSmelter(s, dtMs);
      else if (def.harvester) this.updateHarvester(s, dtMs);
      else if (def.heal) this.updateHeal(s, dtMs);
    });
  }

  // ───────────────────────── 61단계: 동시 건설 · 건축가 스킬 ─────────────────────────

  /**
   * 주인마다 동시에 지을 수 있는 곳만 진행 (보통 1곳 · 건축가 5곳).
   * 건축가는 자기와 가까운 곳부터, 나머지는 먼저 놓은 곳부터. 봇·떠난 사람 건물은 제한 없음.
   * 70단계: 작업 칸은 주인(사람 sessionId / "bot")마다 따로 — 건설 봇이 짓는 곳은 내 차례를 차지하지 않고,
   * 내가 짓는 곳도 봇을 기다리게 하지 않음 (서로 기다리지 않음).
   */
  private refreshQueue() {
    const byOwner = new Map<string, Structure[]>();
    this.list.forEach((s) => {
      if (s.progress >= 1) {
        s.waiting = false;
        return;
      }
      const o = s.schema.owner;
      let arr = byOwner.get(o);
      if (!arr) byOwner.set(o, (arr = []));
      arr.push(s);
    });
    byOwner.forEach((arr, owner) => {
      const b = owner ? this.ctx.builderOf?.(owner) : null;
      if (!b || arr.length <= b.parallel) {
        for (const s of arr) s.waiting = false;
        return;
      }
      if (b.parallel > 1) {
        // 가까운 순 (같으면 먼저 놓은 순 — sort 는 안정 정렬)
        const d = (s: Structure) => Math.hypot(s.cx - b.x, s.cy - b.y);
        arr.sort((p, q) => d(p) - d(q));
      }
      arr.forEach((s, i) => (s.waiting = i >= b.parallel));
    });
  }

  /** Building.fx 표시 비트 맞추기 (바뀐 것만 보냄) */
  private refreshFx(now: number) {
    this.list.forEach((s) => {
      if ((s.shieldUntil ?? 0) <= now || (s.shield ?? 0) <= 0) {
        s.shield = 0;
        s.shieldUntil = 0;
      }
      const fx =
        (s.waiting && s.progress < 1 ? BFX.waiting : 0) |
        ((s.shield ?? 0) > 0 ? BFX.shield : 0) |
        (s.gold ? BFX.gold : 0) |
        ((s.boostUntil ?? 0) > now && s.progress < 1 ? BFX.boost : 0);
      if (s.schema.fx !== fx) s.schema.fx = fx;
    });
  }

  /** 긴급 시공: (x,y) 반경 안 짓는 중인 건물 ms 동안 건설 시간 -cut (0.2 → 속도 ×1.25). 걸린 건물 수 */
  boostNear(x: number, y: number, radius: number, cut: number, ms: number, now: number): number {
    let n = 0;
    const mul = 1 / Math.max(0.1, 1 - cut);
    this.list.forEach((s) => {
      if (s.progress >= 1 || Math.hypot(s.cx - x, s.cy - y) > radius + TILE_SIZE / 2) return;
      s.boostUntil = now + ms;
      s.boostMul = mul;
      n++;
    });
    if (n) this.refreshFx(now);
    return n;
  }

  /** 보호막: (x,y) 반경 안 건물마다 최대 체력 × frac 만큼 막음. 걸린 건물 id */
  shieldNear(x: number, y: number, radius: number, frac: number, ms: number, now: number): string[] {
    const ids: string[] = [];
    this.list.forEach((s) => {
      if (Math.hypot(s.cx - x, s.cy - y) > radius + TILE_SIZE / 2) return;
      s.shield = Math.max(s.shield ?? 0, Math.round(s.schema.maxHp * frac));
      s.shieldUntil = now + ms;
      ids.push(s.id);
    });
    if (ids.length) this.refreshFx(now);
    return ids;
  }

  /** 보호막이 피해를 먼저 받음 → 남은 피해 */
  absorb(id: string, amount: number, now: number): number {
    const s = this.list.get(id);
    if (!s || !s.shield || (s.shieldUntil ?? 0) <= now) return amount;
    const used = Math.min(s.shield, amount);
    s.shield -= used;
    if (s.shield <= 0) this.refreshFx(now);
    return amount - used;
  }

  shieldOf(id: string, now: number): number {
    const s = this.list.get(id);
    return s && (s.shieldUntil ?? 0) > now ? s.shield ?? 0 : 0;
  }

  /** 장인의 손길: (x,y) 에서 가장 가까운 완성된 포탑 (range 안 · 64단계: 영구 · 이미 금빛인 포탑은 건너뜀). 걸었으면 그 포탑 */
  goldTurret(x: number, y: number, range: number, now: number): { id: string; x: number; y: number } | null {
    let best: Structure | null = null;
    let bd = Infinity;
    this.list.forEach((s) => {
      if (!s.def.turret || s.progress < 1 || s.gold) return;
      const d = Math.hypot(s.cx - x, s.cy - y);
      if (d <= range && d < bd) {
        bd = d;
        best = s;
      }
    });
    const b = best as Structure | null;
    if (!b) return null;
    b.gold = true;
    this.refreshFx(now);
    return { id: b.id, x: Math.round(b.cx), y: Math.round(b.cy) };
  }

  /** 64단계: 저장에서 되살리기 · 운영자 버튼 (on=false 면 벗김) */
  setGold(id: string, on = true): boolean {
    const s = this.list.get(id);
    if (!s || !s.def.turret) return false;
    s.gold = on;
    this.refreshFx(0);
    return true;
  }

  isGold(id: string): boolean {
    return !!this.list.get(id)?.gold;
  }

  waitingOf(id: string): boolean {
    return !!this.list.get(id)?.waiting;
  }

  // ───────────────────────── 내부 ─────────────────────────

  private advance(s: Structure, amount: number) {
    const before = s.progress;
    s.progress = Math.min(1, s.progress + amount);
    // 지어질수록 체력도 같이 오름
    s.hpFrac += s.schema.maxHp * (1 - CONSTRUCTION_START_HP) * (s.progress - before);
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
    if (s.def.teleport) this.relinkPads();
    this.ctx.onCompleted(s.kind, s.id);
  }

  // ───────────────────────── 8-B 지원 건물 (GameRoom 이 물어봄) ─────────────────────────

  /** 회복 토템 범위 안인지 (독 면역) */
  cleanses(x: number, y: number): boolean {
    for (const s of this.list.values()) {
      if (s.def.cleanse && s.progress >= 1 && Math.hypot(s.cx - x, s.cy - y) <= (s.def.heal?.radius ?? 0) + PLAYER_RADIUS) return true;
    }
    return false;
  }

  /** 버프 깃발: (x,y) 의 공격력 배율 (여럿이어도 한 번만) */
  buffAt(x: number, y: number): number {
    let mul = 1;
    for (const s of this.list.values()) {
      const b = s.def.buff;
      if (b && s.progress >= 1 && Math.hypot(s.cx - x, s.cy - y) <= b.radius + PLAYER_RADIUS) mul = Math.max(mul, b.damageMul);
    }
    return mul;
  }

  /**
   * 텔레포트 패드: (x,y) 가 완성된 패드 위이고 짝이 있으면 그 패드 정보.
   * 패드는 지은 순서대로 2개씩 연결 (1↔2, 3↔4 …)
   */
  padAt(x: number, y: number): { id: string; to: { id: string; x: number; y: number }; cooldownMs: number } | null {
    for (const s of this.list.values()) {
      if (!s.def.teleport || s.progress < 1 || !s.schema.link) continue;
      if (Math.abs(x - s.cx) > 11 || Math.abs(y - s.cy) > 11) continue;
      const to = this.list.get(s.schema.link);
      if (!to || to.progress < 1) continue;
      return { id: s.id, to: { id: to.id, x: to.cx, y: to.cy }, cooldownMs: s.def.teleport.cooldownMs };
    }
    return null;
  }

  /** 패드 짝 다시 맞추기 (지은 순서 = id 번호 순, 완성된 것만) */
  private relinkPads() {
    const pads = [...this.list.values()].filter((s) => s.def.teleport);
    pads.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
    for (const p of pads) p.schema.link = "";
    const done = pads.filter((p) => p.progress >= 1);
    for (let i = 0; i + 1 < done.length; i += 2) {
      done[i].schema.link = done[i + 1].id;
      done[i + 1].schema.link = done[i].id;
    }
  }

  /** 가시 벽: 닿아 있는 몬스터에게 주기마다 피해 (밀어냄) */
  private updateThorns(s: Structure, dtMs: number) {
    const th = s.def.thorns!;
    s.timer -= dtMs;
    if (s.timer > 0) return;
    const tx = s.schema.tx;
    const ty = s.schema.ty;
    const hits: { id: string; dx: number; dy: number }[] = [];
    this.ctx.monsters.forEachNear(s.cx, s.cy, TILE_SIZE + th.reach, (id, m) => {
      if (distanceToTile(m.x, m.y, tx, ty) > m.radius + th.reach) return;
      const d = Math.hypot(m.x - s.cx, m.y - s.cy) || 1;
      hits.push({ id, dx: (m.x - s.cx) / d, dy: (m.y - s.cy) / d });
    });
    if (hits.length === 0) return;
    s.timer = th.intervalMs;
    const dmg = th.damage * levelStats(s.schema.level).damage;
    for (const h of hits) this.ctx.monsters.damage(h.id, dmg, s.id, h.dx, h.dy);
  }

  /** 화염 포탑: 사거리 안 몬스터 모두를 태움 */
  private updateAura(s: Structure, dtMs: number) {
    const a = s.def.aura!;
    s.timer -= dtMs;
    if (s.timer > 0) return;
    const lv = levelStats(s.schema.level);
    const range = a.range * lv.range;
    const hits: { id: string; dx: number; dy: number }[] = [];
    this.ctx.monsters.forEachNear(s.cx, s.cy, range, (id, m) => {
      const d = Math.hypot(m.x - s.cx, m.y - s.cy);
      if (d <= range + m.radius) hits.push({ id, dx: (m.x - s.cx) / (d || 1), dy: (m.y - s.cy) / (d || 1) });
    });
    if (hits.length === 0) return;
    s.timer = a.intervalMs;
    const e: FlameEvent = { by: s.id, x: Math.round(s.cx), y: Math.round(s.cy), range: Math.round(range) };
    this.ctx.broadcast("flame", e);
    // 불길은 밀어내지 않음 (넉백 0) — 방패로도 못 막음
    for (const h of hits) this.ctx.monsters.damage(h.id, a.damage * lv.damage * mergeMul(s.schema.merged), s.id, 0, 0);
  }

  /** 수리 로봇: 주기마다 범위 안 가장 많이 부서진(체력 비율이 가장 낮은) 완성 건물 수리 */
  private updateRepairer(s: Structure, dtMs: number) {
    const r = s.def.repairer!;
    s.timer += dtMs;
    if (s.timer < r.intervalMs) return;
    s.timer -= r.intervalMs;
    let worst: Structure | null = null;
    let worstFrac = 1;
    this.list.forEach((o) => {
      if (o.progress < 1 || o.schema.hp >= o.schema.maxHp) return;
      if (Math.hypot(o.cx - s.cx, o.cy - s.cy) > r.radius) return;
      const frac = o.schema.hp / o.schema.maxHp;
      if (frac < worstFrac) {
        worstFrac = frac;
        worst = o;
      }
    });
    const w = worst as Structure | null;
    if (!w) return;
    w.schema.hp = Math.min(w.schema.maxHp, w.schema.hp + r.amount);
    const e: RepairBeamEvent = { x1: Math.round(s.cx), y1: Math.round(s.cy - 14), x2: Math.round(w.cx), y2: Math.round(w.cy) };
    this.ctx.broadcast("repairBeam", e);
  }

  /** 우물: 범위 안이면 생산 배율과 밤 생산 여부 */
  private wellBoost(x: number, y: number): { mul: number; night: boolean } | null {
    for (const s of this.list.values()) {
      const b = s.def.boost;
      if (b && s.progress >= 1 && Math.hypot(s.cx - x, s.cy - y) <= b.radius) return { mul: b.mul, night: b.night };
    }
    return null;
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
    const trapDamage = trap.damage * levelStats(s.schema.level).damage;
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
      for (const h of hits) this.ctx.monsters.damage(h.id, trapDamage, s.id, h.dx, h.dy);
      const e: BlastEvent = { x: Math.round(s.cx), y: Math.round(s.cy), radius: r, kind: "explosion" };
      this.ctx.broadcast("blast", e);
      this.ctx.destroy(s.id);
      return;
    }

    for (const id of victims) {
      if (trap.slow) this.ctx.monsters.slow(id, trap.slow.mul, trap.slow.ms, now);
      if (trapDamage > 0) this.ctx.monsters.damage(id, trapDamage, s.id, 0, 0);
    }
    s.schema.hp = Math.max(0, s.schema.hp - trap.wear);
    if (s.schema.hp === 0) this.ctx.destroy(s.id);
  }

  /** 포탑: 사거리 안 가장 가까운 몬스터를 쏨 (대포: 범위 피해, 마법: 번개가 튐) */
  private updateTurret(s: Structure, dtMs: number, now: number) {
    const turret = s.def.turret!;
    s.timer -= dtMs;
    if (s.timer > 0) return;
    const lv = levelStats(s.schema.level);
    // 50단계: 합친 포탑은 피해 ×10 (×100 …)
    const damage = turret.damage * lv.damage * (this.ctx.turretMul?.() ?? 1) * mergeMul(s.schema.merged);
    const range = turret.range * lv.range;
    // 33단계: 자기를 때린 몬스터가 사거리 안이면 그놈부터
    const t = this.revengeTarget(s, range, now) ?? this.nearestMonster(s.cx, s.cy, range);
    // 36단계: 쏠 게 없으면 0.15초 뒤에 다시 찾음 (매 틱 찾지 않게)
    if (!t) {
      s.timer = TURRET_IDLE_MS;
      return;
    }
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
      // 61단계 장인의 손길: 범위 포탑은 한 번 쏠 때 맞은 자리 한 마리만 즉사
      const gold = this.goldKill(s, t.id, now);
      for (const h of hits) this.ctx.monsters.damage(h.id, h.id === t.id && gold ? gold : this.bigDamage(h.id, damage), s.id, h.dx, h.dy);
      const e: BlastEvent = { x: Math.round(t.x), y: Math.round(t.y), radius: r, kind: "cannon" };
      this.ctx.broadcast("blast", e);
      return;
    }

    const gold = this.goldKill(s, t.id, now);
    this.ctx.monsters.damage(t.id, gold || this.bigDamage(t.id, damage), s.id, (t.x - s.cx) / (t.dist || 1), (t.y - s.cy) / (t.dist || 1));
    // 얼음 포탑: 감속
    if (turret.slow) this.ctx.monsters.slow(t.id, turret.slow.mul, turret.slow.ms, now);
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
        this.ctx.monsters.damage(n.id, this.bigDamage(n.id, damage), s.id, 0, 0);
        from = n;
      }
    }
  }

  /** 61단계 장인의 손길: 금빛 포탑이 일반 몹을 맞히면 즉사 피해 (보스·수호자·AI·히든 보스는 0 = 보통 피해) */
  private goldKill(s: Structure, id: string, now: number): number {
    if (!s.gold) return 0;
    const i = this.ctx.monsters.info(id);
    if (!i || i.boss || i.ai || i.external) return 0;
    this.ctx.broadcast("goldKill", { by: s.id, id });
    return i.maxHp * 4 + 100;
  }

  /** 28단계: 보스·수호자·AI 플레이어에게는 더 세게 (TURRET_VS_BIG) */
  private bigDamage(id: string, damage: number): number {
    const i = this.ctx.monsters.info(id);
    if (!i || (!i.boss && !i.ai)) return damage;
    return Math.max(damage * TURRET_VS_BIG.damageMul, i.maxHp * TURRET_VS_BIG.maxHpFrac);
  }

  /** 33단계: 포탑을 때린 몬스터 (살아 있고 사거리 안일 때만) */
  private revengeTarget(s: Structure, range: number, now: number) {
    const r = s.revenge;
    if (!r) return null;
    if (now >= r.until) {
      s.revenge = undefined;
      return null;
    }
    let found: { id: string; x: number; y: number; dist: number } | null = null;
    this.ctx.monsters.forEachNear(s.cx, s.cy, range + 40, (id, m) => {
      if (id !== r.id) return;
      const d = Math.max(0, Math.hypot(m.x - s.cx, m.y - s.cy) - m.radius);
      if (d <= range) found = { id, x: m.x, y: m.y, dist: d };
    });
    return found as { id: string; x: number; y: number; dist: number } | null;
  }

  private nearestMonster(x: number, y: number, range: number) {
    let target: { id: string; x: number; y: number; dist: number } | null = null;
    // 28단계: 몸 가장자리까지 거리 (큰 보스·수호자는 몸이 사거리에 닿으면 쏨)
    this.ctx.monsters.forEachNear(x, y, range + 40, (id, m) => {
      const d = Math.max(0, Math.hypot(m.x - x, m.y - y) - m.radius);
      if (d <= range && (!target || d < target.dist)) target = { id, x: m.x, y: m.y, dist: d };
    });
    return target as { id: string; x: number; y: number; dist: number } | null;
  }

  /** 화로: 창고의 광석을 레시피 순서대로 번갈아 제련 (재료 있는 것만) */
  private updateSmelter(s: Structure, dtMs: number) {
    // 21단계: 화로마다 녹일 광석을 정할 수 있음 ("" = 있는 것 번갈아)
    const only = s.schema.ore ? SMELT_RECIPES.findIndex((r) => s.schema.ore in r.consumes) : -1;
    if (s.recipe >= 0 && only >= 0 && s.recipe !== only) s.recipe = -1; // 광석을 바꿈
    if (s.recipe < 0) {
      for (let i = 0; i < SMELT_RECIPES.length; i++) {
        const idx = only >= 0 ? only : (s.nextRecipe + i) % SMELT_RECIPES.length;
        const r = SMELT_RECIPES[idx];
        if (this.ctx.canPay(r.consumes) && this.ctx.hasRoom(r.gives)) {
          s.recipe = idx;
          s.timer = 0;
          break;
        }
        if (only >= 0) break;
      }
      if (s.recipe < 0) return;
    }
    const r = SMELT_RECIPES[s.recipe];
    s.timer += dtMs;
    if (s.timer < r.ms) return;
    const done = s.recipe;
    s.recipe = -1;
    s.nextRecipe = (done + 1) % SMELT_RECIPES.length;
    // 21단계: 합친 화로는 한 번에 ×10 (×100 …) 만큼 (있는 만큼만)
    const mul = mergeMul(s.schema.merged);
    for (let k = 0; k < mul; k++) {
      if (!this.ctx.canPay(r.consumes) || !this.ctx.hasRoom(r.gives)) break; // 그새 다른 곳에 써버림 / 가득 참
      this.ctx.pay(r.consumes);
      this.ctx.gain(r.gives);
    }
  }

  /** 자동 채집기: 주기마다 주변 자원을 한 번에 1씩 캠 (공격 없음) */
  private updateHarvester(s: Structure, dtMs: number) {
    const h = s.def.harvester!;
    s.timer += dtMs;
    if (s.timer < h.intervalMs) return;
    s.timer -= h.intervalMs;
    // 50단계: 합친 채집기는 ×10 (×100 …)
    this.ctx.harvestNear(s.cx, s.cy, h.radius, s.id, h.amount * mergeMul(s.schema.merged));
  }

  /** 농장: 주기마다 생산 (consumes 가 있으면 소비해서 변환) */
  private updateProduction(s: Structure, dtMs: number, day: boolean) {
    const prod = s.def.production!;
    // 우물 근처 농장: 더 빠르게 + 밤에도
    const boost = this.wellBoost(s.cx, s.cy);
    if (prod.dayOnly && !day && !boost?.night) return;
    dtMs *= boost?.mul ?? 1;
    if (prod.gives.food) dtMs *= this.ctx.farmBoost?.(s.cx, s.cy) ?? 1;
    if (prod.consumes && !this.ctx.canPay(prod.consumes)) {
      s.timer = 0; // 재료가 없으면 대기
      return;
    }
    s.timer += dtMs;
    if (s.timer < prod.intervalMs) return;
    s.timer -= prod.intervalMs;
    if (prod.consumes) this.ctx.pay(prod.consumes);
    // 50단계: 합친 농장은 한 번에 ×10 (×100 …)
    const mul = mergeMul(s.schema.merged);
    if (mul === 1) this.ctx.gain(prod.gives);
    else {
      const g: Partial<Record<ResourceType, number>> = {};
      for (const [k, n] of Object.entries(prod.gives) as [ResourceType, number][]) g[k] = n * mul;
      this.ctx.gain(g);
    }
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
