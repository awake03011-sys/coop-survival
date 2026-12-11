import {
  blocksMover,
  DIFFICULTY,
  MAP_SIZE,
  MONSTER_REACH,
  MONSTERS,
  MonsterDef,
  MonsterKind,
  PLAYER_RADIUS,
  TILE_SIZE,
  waveFor,
} from "../../../shared/src/constants";
import type { MonsterAttackEvent, MonsterHitEvent } from "../../../shared/src/messages";
import { CollisionWorld, distanceToTile, moveCircle } from "../../../shared/src/movement";
import { SpatialGrid } from "../../../shared/src/spatial";
import { GameState, Monster, Player } from "../rooms/schema";
import { FlowField } from "./FlowField";


/** GameRoom 이 몬스터 시스템에 제공하는 기능 */
export interface MonsterContext {
  state: GameState;
  world: CollisionWorld;
  /** 나무/돌이 있어 지나갈 수 없는 칸 인덱스 */
  blockedCells(): Iterable<number>;
  /** (tx, ty) 칸의 건물 id */
  buildingIdAt(tx: number, ty: number): string | undefined;
  damageBuilding(id: string, amount: number): void;
  damagePlayer(sessionId: string, amount: number): void;
  /** 몬스터가 죽음. by: 플레이어 sessionId 또는 건물 id */
  onKilled(kind: MonsterKind, by: string): void;
  broadcast(type: string, message: unknown): void;
}

interface MonsterRuntime {
  id: string;
  kind: MonsterKind;
  def: MonsterDef;
  schema: Monster;
  x: number;
  y: number;
  lastAttackAt: number;
}

const FLOW_INTERVAL_MS = 400;
/** 이 거리 안이면 길찾기 대신 플레이어에게 곧장 */
const DIRECT_CHASE_DIST = TILE_SIZE * 1.5;

export class MonsterSystem {
  private monsters = new Map<string, MonsterRuntime>();
  private grid = new SpatialGrid<MonsterRuntime>(64);
  private flow = new FlowField();
  private flowTimer = 0;
  private flowDirty = true;
  private spawnQueue: { kind: MonsterKind; hp: number }[] = [];
  private spawnTimer = 0;
  private spawnInterval = 1000;
  private nextId = 1;

  constructor(private ctx: MonsterContext) {}

  get count() {
    return this.monsters.size;
  }

  /** 건물이 생기거나 부서졌을 때 → 다음 틱에 길찾기 다시 계산 */
  markDirty() {
    this.flowDirty = true;
  }

  startWave(day: number, playerCount: number) {
    const wave = waveFor(day, playerCount);
    this.spawnQueue = [];
    for (let i = 0; i < wave.count; i++) {
      const kind: MonsterKind = Math.random() < wave.wolfRatio ? "wolf" : "zombie";
      this.spawnQueue.push({ kind, hp: Math.round(MONSTERS[kind].hp * wave.hpMultiplier) });
    }
    this.spawnInterval = Math.min(DIFFICULTY.maxSpawnIntervalMs, DIFFICULTY.spawnSpreadMs / Math.max(1, wave.count));
    this.spawnTimer = 0;
    return wave;
  }

  clearAll() {
    this.spawnQueue = [];
    for (const id of [...this.monsters.keys()]) this.remove(id);
  }

  /** 테스트용: 지정 위치에 몬스터 하나 */
  spawnAt(kind: MonsterKind, x: number, y: number) {
    this.spawn({ kind, hp: MONSTERS[kind].hp }, { x, y });
  }

  /** 테스트용: 웨이브처럼 화면 밖 링에 하나 (최대 수 제한 무시) */
  spawnRandom(kind: MonsterKind) {
    this.spawn({ kind, hp: MONSTERS[kind].hp });
  }

  /** 범위 안 몬스터 후보 */
  forEachNear(x: number, y: number, range: number, cb: (id: string, m: { x: number; y: number; radius: number }) => void) {
    this.grid.query(x, y, range, (m) => {
      if (this.monsters.has(m.id)) cb(m.id, { x: m.x, y: m.y, radius: m.def.radius });
    });
  }

  /** 몬스터에게 피해. 죽으면 true */
  damage(id: string, amount: number, by: string, knockX: number, knockY: number): boolean {
    const m = this.monsters.get(id);
    if (!m) return false;
    m.schema.hp = Math.max(0, m.schema.hp - amount);
    const event: MonsterHitEvent = { id, by, damage: amount, killed: m.schema.hp === 0 };
    this.ctx.broadcast("monsterHit", event);

    if (m.schema.hp === 0) {
      this.remove(id);
      this.ctx.onKilled(m.kind, by);
      return true;
    }
    // 넉백 (늑대는 가벼워서 더 밀림)
    const k = m.kind === "wolf" ? 14 : 7;
    const p = moveCircle(m.x, m.y, knockX * k, knockY * k, m.def.radius, this.ctx.world);
    m.x = p.x;
    m.y = p.y;
    this.syncPosition(m);
    return false;
  }

  update(dtMs: number, now: number) {
    const { state } = this.ctx;

    // ── 스폰 ──
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dtMs;
      while (this.spawnTimer <= 0 && this.spawnQueue.length > 0 && this.monsters.size < DIFFICULTY.maxAlive) {
        this.spawn(this.spawnQueue.shift()!);
        this.spawnTimer += this.spawnInterval;
      }
    }
    if (this.monsters.size === 0) return;

    const targets: { id: string; p: Player }[] = [];
    state.players.forEach((p, id) => {
      if (!p.dead) targets.push({ id, p });
    });
    if (targets.length === 0) return;

    // ── 길찾기 (플로우 필드): 주기적으로 / 건물 변화 시 한 번만 계산 ──
    this.flowTimer -= dtMs;
    if (this.flowDirty || this.flowTimer <= 0) {
      const buildings: { tx: number; ty: number; hp: number }[] = [];
      // 함정처럼 몬스터가 밟고 지나가는 건물은 길을 막지 않는다
      state.buildings.forEach((b) => {
        if (blocksMover(b.kind, "monster")) buildings.push(b);
      });
      this.flow.setCells(this.ctx.blockedCells(), buildings);
      this.flow.compute(targets.map((t) => t.p));
      this.flowTimer = FLOW_INTERVAL_MS;
      this.flowDirty = false;
    }

    // ── 공간 분할 갱신 (몬스터끼리 밀어내기용) ──
    this.grid.clear();
    this.monsters.forEach((m) => this.grid.insert(m));

    const dt = dtMs / 1000;
    this.monsters.forEach((m) => this.think(m, targets, dt, now));
  }

  private think(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const { def } = m;

    // 가장 가까운 살아있는 플레이어
    let target = targets[0];
    let targetDist = Infinity;
    for (const t of targets) {
      const d = Math.hypot(t.p.x - m.x, t.p.y - m.y);
      if (d < targetDist) {
        targetDist = d;
        target = t;
      }
    }

    const reach = def.radius + PLAYER_RADIUS + MONSTER_REACH;
    let dirX = 0;
    let dirY = 0;
    let step: ReturnType<FlowField["nextStep"]> = null;

    if (targetDist <= reach) {
      if (now - m.lastAttackAt >= def.attackCooldownMs) {
        m.lastAttackAt = now;
        this.ctx.damagePlayer(target.id, def.damage);
        this.emitAttack(m, target.p.x, target.p.y);
      }
    } else {
      let goalX = target.p.x;
      let goalY = target.p.y;
      if (targetDist > DIRECT_CHASE_DIST) {
        step = this.flow.nextStep(Math.floor(m.x / TILE_SIZE), Math.floor(m.y / TILE_SIZE));
        if (step) {
          goalX = (step.tx + 0.5) * TILE_SIZE;
          goalY = (step.ty + 0.5) * TILE_SIZE;
        }
      }
      const gd = Math.hypot(goalX - m.x, goalY - m.y);
      if (gd > 0.001) {
        dirX = (goalX - m.x) / gd;
        dirY = (goalY - m.y) / gd;
      }
    }

    // 몬스터끼리 겹치지 않게
    let sepX = 0;
    let sepY = 0;
    this.grid.query(m.x, m.y, def.radius * 2 + 4, (o) => {
      if (o === m) return;
      const dx = m.x - o.x;
      const dy = m.y - o.y;
      const d = Math.hypot(dx, dy);
      const min = def.radius + o.def.radius;
      if (d >= min) return;
      if (d < 0.001) {
        sepX += Math.random() - 0.5;
        sepY += Math.random() - 0.5;
      } else {
        const push = ((min - d) / d) * 0.5;
        sepX += dx * push;
        sepY += dy * push;
      }
    });

    const want = def.speed * dt;
    const startX = m.x + sepX;
    const startY = m.y + sepY;
    const p = moveCircle(startX, startY, dirX * want, dirY * want, def.radius, this.ctx.world);

    // 플레이어를 밀지는 않고, 몬스터만 비켜선다 (플레이어 예측과 어긋나지 않게)
    for (const t of targets) {
      const dx = p.x - t.p.x;
      const dy = p.y - t.p.y;
      const d = Math.hypot(dx, dy);
      const min = def.radius + PLAYER_RADIUS;
      if (d < min && d > 0.001) {
        p.x += (dx / d) * (min - d);
        p.y += (dy / d) * (min - d);
      }
    }
    m.x = Math.max(def.radius, Math.min(MAP_SIZE - def.radius, p.x));
    m.y = Math.max(def.radius, Math.min(MAP_SIZE - def.radius, p.y));
    this.syncPosition(m);

    // ── 길이 건물로 막혔으면 건물 공격 ──
    if (want > 0 && (dirX !== 0 || dirY !== 0)) {
      const progress = (p.x - startX) * dirX + (p.y - startY) * dirY;
      let buildingId: string | undefined;
      let btx = 0;
      let bty = 0;

      if (step?.building) {
        btx = step.tx;
        bty = step.ty;
        buildingId = this.ctx.buildingIdAt(btx, bty);
      } else if (progress < want * 0.3) {
        // 막혀서 못 가는 중: 앞에 건물이 있으면 그걸 부순다
        btx = Math.floor((m.x + dirX * (def.radius + 8)) / TILE_SIZE);
        bty = Math.floor((m.y + dirY * (def.radius + 8)) / TILE_SIZE);
        buildingId = this.ctx.buildingIdAt(btx, bty);
      }

      if (buildingId && distanceToTile(m.x, m.y, btx, bty) <= def.radius + MONSTER_REACH) {
        if (now - m.lastAttackAt >= def.attackCooldownMs) {
          m.lastAttackAt = now;
          this.ctx.damageBuilding(buildingId, def.buildingDamage);
          this.emitAttack(m, (btx + 0.5) * TILE_SIZE, (bty + 0.5) * TILE_SIZE);
        }
      }
    }
  }

  private emitAttack(m: MonsterRuntime, x: number, y: number) {
    const event: MonsterAttackEvent = { id: m.id, x: Math.round(x), y: Math.round(y) };
    this.ctx.broadcast("monsterAttack", event);
  }

  /**
   * 스폰 위치: 살아있는 플레이어 한 명을 골라, 화면 밖 거리(DIFFICULTY.spawnDistance)의 링 위.
   * 맵이 넓어도 몬스터가 금방 도착하고, 다른 플레이어 바로 옆에서 튀어나오지 않게 모든 플레이어와 최소 거리를 지킨다.
   */
  private pickSpawnPoint(radius: number): { x: number; y: number } {
    const alive: Player[] = [];
    this.ctx.state.players.forEach((p) => {
      if (!p.dead) alive.push(p);
    });
    const { min, max } = DIFFICULTY.spawnDistance;
    const inset = radius + 2;
    let fallback: { x: number; y: number } | null = null;
    for (let attempt = 0; attempt < 24 && alive.length > 0; attempt++) {
      const anchor = alive[Math.floor(Math.random() * alive.length)];
      const a = Math.random() * Math.PI * 2;
      const d = min + Math.random() * (max - min);
      const x = Math.max(inset, Math.min(MAP_SIZE - inset, anchor.x + Math.cos(a) * d));
      const y = Math.max(inset, Math.min(MAP_SIZE - inset, anchor.y + Math.sin(a) * d));
      let nearest = Infinity;
      for (const p of alive) nearest = Math.min(nearest, Math.hypot(p.x - x, p.y - y));
      if (nearest >= min * 0.8) return { x, y };
      fallback ??= { x, y };
    }
    if (fallback) return fallback;
    // 살아있는 플레이어가 없으면 맵 가장자리
    const t = Math.random() * MAP_SIZE;
    return Math.random() < 0.5 ? { x: t, y: inset } : { x: inset, y: t };
  }

  private spawn({ kind, hp }: { kind: MonsterKind; hp: number }, at?: { x: number; y: number }) {
    const def = MONSTERS[kind];
    const spot = at ?? this.pickSpawnPoint(def.radius);
    let x = spot.x;
    let y = spot.y;
    const p = moveCircle(x, y, 0, 0, def.radius, this.ctx.world);
    x = p.x;
    y = p.y;

    const schema = new Monster();
    schema.kind = kind;
    schema.hp = hp;
    schema.maxHp = hp;
    const id = `m${this.nextId++}`;
    const m: MonsterRuntime = { id, kind, def, schema, x, y, lastAttackAt: 0 };
    this.syncPosition(m);
    this.monsters.set(id, m);
    this.ctx.state.monsters.set(id, schema);
  }

  private remove(id: string) {
    this.monsters.delete(id);
    this.ctx.state.monsters.delete(id);
  }

  private syncPosition(m: MonsterRuntime) {
    m.schema.x = Math.round(m.x);
    m.schema.y = Math.round(m.y);
  }
}
