import {
  BOSS_DELAY_MS,
  BossDef,
  bossFor,
  BossKind,
  BossPattern,
  BOSSES,
  blocksMover,
  DIFFICULTY,
  ELITE,
  MAP_SIZE,
  MONSTER_REACH,
  MONSTERS,
  MonsterDef,
  MonsterKind,
  PLAYER_RADIUS,
  TILE_SIZE,
  pickFeatured,
  rollKind,
  rosterFor,
  waveFor,
  type Wave,
} from "../../../shared/src/constants";
import type {
  BlastEvent,
  BossCastEvent,
  BossSpawnEvent,
  MonsterAttackEvent,
  MonsterHealEvent,
  MonsterHitEvent,
  MoleSurfaceEvent,
  PoisonEvent,
  ProjectileEndEvent,
  ProjectileEvent,
  RaidEvent,
} from "../../../shared/src/messages";
import { CollisionWorld, distanceToTile, findFreeSpot, moveCircle } from "../../../shared/src/movement";
import { SpatialGrid } from "../../../shared/src/spatial";
import { GameState, Monster, Player } from "../rooms/schema";
import { FlowField } from "./FlowField";

/** GameRoom 이 몬스터 시스템에 제공하는 기능 */
export interface MonsterContext {
  state: GameState;
  world: CollisionWorld;
  /** 나무/돌이 있어 지나갈 수 없는 칸 인덱스 */
  blockedCells(): Iterable<number>;
  /** (tx, ty) 칸의 건물 id (몬스터를 막는 건물만) */
  buildingIdAt(tx: number, ty: number): string | undefined;
  /** 모든 건물 (공성 몹 목표 찾기, 자폭 피해). 몬스터를 막지 않는 건물도 포함 */
  forEachBuilding(cb: (id: string, tx: number, ty: number) => void): void;
  /** (tx, ty) 칸의 건물 id (막지 않는 건물 포함) */
  anyBuildingIdAt(tx: number, ty: number): string | undefined;
  damageBuilding(id: string, amount: number): void;
  damagePlayer(sessionId: string, amount: number): void;
  /** 회복 토템 범위 안: 독에 걸리지 않음 */
  poisonImmune(sessionId: string): boolean;
  /** 몬스터가 죽음. by: 플레이어 sessionId 또는 건물 id */
  onKilled(kind: MonsterKind, by: string, x: number, y: number, elite: boolean): void;
  broadcast(type: string, message: unknown): void;
}

/** 보스가 지금 하고 있는 패턴 */
type BossAction =
  | { type: "slam"; p: Extract<BossPattern, { id: "slam" }>; at: number; x: number; y: number }
  | { type: "boulders"; p: Extract<BossPattern, { id: "boulders" }>; at: number; spots: { x: number; y: number }[] }
  | { type: "charge"; p: Extract<BossPattern, { id: "charge" }>; dashAt: number; until: number; dx: number; dy: number; hit: Set<string> }
  | { type: "barrage"; p: Extract<BossPattern, { id: "barrage" }>; nextAt: number; wavesLeft: number };

interface BossRuntime {
  kind: BossKind;
  def: BossDef;
  nextPatternAt: number;
  action?: BossAction;
  lastPattern?: string;
}

interface MonsterRuntime {
  id: string;
  kind: MonsterKind;
  /** 그날 배율(공격·속도)과 엘리트 배율이 적용된 능력치 */
  def: MonsterDef;
  elite: boolean;
  schema: Monster;
  x: number;
  y: number;
  lastAttackAt: number;
  /** 감속 함정 */
  slowUntil: number;
  slowMul: number;
  /** 원거리: 도망치는 중 (너무 가까우면 시작, 사거리 중간쯤까지 벌어지면 멈춤) */
  fleeing?: boolean;
  boss?: BossRuntime;
  /** 바라보는 방향 (방패병 정면 판정) */
  faceX: number;
  faceY: number;
  /** 특수 능력 (독 뱉기 / 치유) 마지막 사용 시각 */
  lastSpecialAt: number;
  /** 공성 몹: 노리는 건물 */
  siege?: { id: string; tx: number; ty: number; x: number; y: number };
  siegeRetargetAt: number;
  /** 공성 몹: 나무/바위에 막혀 잠깐 길찾기로 우회하는 중 */
  detourUntil: number;
  /** 땅굴 두더지: 땅속이면 목표 지점과 최대 시각 */
  burrow?: { x: number; y: number; until: number; retargetAt: number };
}

/** 독 장판 (at 부터 until 까지) */
interface Puddle {
  x: number;
  y: number;
  radius: number;
  dps: number;
  at: number;
  until: number;
}

/** 방패병이 도는 속도 (라디안/초) */
const SHIELD_TURN_RATE = 2.2;
/** 공성 몹 목표 다시 찾는 간격 */
const SIEGE_RETARGET_MS = 600;
/** 독 장판 피해 간격 */
const PUDDLE_TICK_MS = 500;
/** 두더지가 땅속에 있을 수 있는 최대 시간 */
const BURROW_MAX_MS = 25_000;

interface SpawnSpec {
  kind: MonsterKind;
  hp: number;
  elite?: boolean;
}

/** 오늘 밤 대규모 습격 일정 (밤 시작부터 흐른 시간 기준) */
interface RaidPlan {
  warnAtMs: number;
  atMs: number;
  count: number;
  warned: boolean;
  /** 몰려오는 방향 (플레이어 무리 중심에서 바깥쪽 단위 벡터) */
  dirX: number;
  dirY: number;
}

interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 남은 비행 거리 */
  left: number;
  damage: number;
}

const FLOW_INTERVAL_MS = 400;
/** 이 거리 안이면 길찾기 대신 플레이어에게 곧장 */
const DIRECT_CHASE_DIST = TILE_SIZE * 1.5;
/** 투사체 판정 반경 (플레이어 몸 + 여유) */
const PROJECTILE_HIT = PLAYER_RADIUS + 5;
/** 투사체 이동 검사 간격 (px) */
const PROJECTILE_STEP = 10;
/** 보스가 패턴을 쓰기 시작하는 거리 (플레이어와) */
const BOSS_ENGAGE_DIST = 650;

export class MonsterSystem {
  private monsters = new Map<string, MonsterRuntime>();
  private grid = new SpatialGrid<MonsterRuntime>(64);
  private flow = new FlowField();
  private flowTimer = 0;
  private flowDirty = true;
  private spawnQueue: SpawnSpec[] = [];
  private spawnTimer = 0;
  private spawnInterval = 1000;
  private nextId = 1;
  private projectiles: Projectile[] = [];
  private nextProjectileId = 1;
  /** 오늘 밤 나올 보스 (밤 시작 후 BOSS_DELAY_MS 뒤) */
  private bossPending?: { kind: BossKind; hp: number; inMs: number };
  /** 오늘 밤 배율들 (보스 소환물에도 적용) */
  private wave: Wave = waveFor(1, 1);
  /** 종류·엘리트별 능력치 (밤마다 다시 계산) */
  private defCache = new Map<string, MonsterDef>();
  private raid?: RaidPlan;
  /** 밤이 시작되고 흐른 시간 */
  private nightElapsedMs = 0;
  /** 보스는 나무/돌을 밟고 지나간다 (건물만 막힘) */
  private bossWorld: CollisionWorld;
  /** 날아다니는 몹 / 땅속 두더지: 아무것도 막지 않음 */
  private freeWorld: CollisionWorld = { isSolidTile: () => false, forEachObstacleNear: () => {} };
  /** 오늘 밤 몹 비중표 */
  private roster = rosterFor(1);
  private puddles: Puddle[] = [];
  private puddleTimer = 0;

  constructor(private ctx: MonsterContext) {
    this.bossWorld = { isSolidTile: ctx.world.isSolidTile, forEachObstacleNear: () => {} };
  }

  get count() {
    return this.monsters.size;
  }

  /** 건물이 생기거나 부서졌을 때 → 다음 틱에 길찾기 다시 계산 */
  markDirty() {
    this.flowDirty = true;
  }

  /** 밤 시작: 몬스터 줄 세우기 + 대규모 습격·보스 일정. nightMs: 이번 밤 길이 */
  startWave(day: number, playerCount: number, nightMs: number) {
    const wave = waveFor(day, playerCount);
    this.wave = wave;
    this.defCache.clear();
    // 날짜별 몹 조합: 그날 나올 수 있는 몹 + "오늘 밤 많이 나오는 몹"
    const featured = pickFeatured(day);
    this.roster = rosterFor(day, featured);
    this.ctx.state.featured = featured.join(",");
    this.spawnQueue = [];
    for (let i = 0; i < wave.count; i++) this.spawnQueue.push(this.rollSpec());
    this.spawnInterval = Math.min(DIFFICULTY.maxSpawnIntervalMs, DIFFICULTY.spawnSpreadMs / Math.max(1, wave.count));
    this.spawnTimer = 0;
    this.nightElapsedMs = 0;

    const R = DIFFICULTY.raid;
    const atMs = nightMs * R.atFrac;
    const ang = Math.random() * Math.PI * 2;
    this.raid = { warnAtMs: Math.max(0, atMs - R.warnMs), atMs, count: wave.raidCount, warned: false, dirX: Math.cos(ang), dirY: Math.sin(ang) };

    const boss = bossFor(day);
    this.bossPending = boss ? { kind: boss, hp: this.bossHp(boss), inMs: BOSS_DELAY_MS } : undefined;
    return { ...wave, boss, featured };
  }

  /** 일반 몬스터 하나: 종류(그날 비중표) + 엘리트 여부 */
  private rollSpec(): SpawnSpec {
    const wave = this.wave;
    const kind = rollKind(this.roster);
    const elite = Math.random() < wave.eliteChance;
    return { kind, hp: this.scaledHp(kind, elite), elite };
  }

  /** 테스트용: 대규모 습격 경고를 지금 바로 (경고 후 warnMs 뒤 습격) */
  raidNow() {
    if (!this.raid) {
      const ang = Math.random() * Math.PI * 2;
      this.raid = { warnAtMs: 0, atMs: 0, count: this.wave.raidCount, warned: false, dirX: Math.cos(ang), dirY: Math.sin(ang) };
    }
    this.raid.warned = false;
    this.raid.warnAtMs = this.nightElapsedMs;
    this.raid.atMs = this.nightElapsedMs + DIFFICULTY.raid.warnMs;
  }

  clearAll() {
    this.spawnQueue = [];
    this.raid = undefined;
    this.bossPending = undefined;
    this.puddles = [];
    this.ctx.state.players.forEach((p) => (p.poisoned = false));
    for (const id of [...this.monsters.keys()]) this.remove(id);
    for (const p of this.projectiles) this.endProjectile(p);
    this.projectiles = [];
  }

  /** 테스트용: 지정 위치에 몬스터 하나 */
  spawnAt(kind: MonsterKind, x: number, y: number, elite = false) {
    const boss = !!MONSTERS[kind].boss;
    return this.spawn({ kind, hp: boss ? this.bossHp(kind as BossKind) : this.scaledHp(kind, elite), elite: elite && !boss }, { x, y });
  }

  /** 테스트용: 웨이브처럼 화면 밖 링에 하나 (최대 수 제한 무시) */
  spawnRandom(kind: MonsterKind, elite = false) {
    this.spawn({ kind, hp: this.scaledHp(kind, elite), elite });
  }

  /** 범위 안 몬스터 후보 (땅속 두더지는 제외: 맞출 수 없음) */
  forEachNear(x: number, y: number, range: number, cb: (id: string, m: { x: number; y: number; radius: number; boss: boolean }) => void) {
    this.grid.query(x, y, range + 32, (m) => {
      if (this.monsters.has(m.id) && !m.burrow) cb(m.id, { x: m.x, y: m.y, radius: m.def.radius, boss: !!m.def.boss });
    });
  }

  /** 피해 계산용 정보 (보스 여부, 남은 체력 비율) */
  info(id: string): { boss: boolean; hpFrac: number; kind: MonsterKind } | null {
    const m = this.monsters.get(id);
    if (!m) return null;
    return { boss: !!m.def.boss, hpFrac: m.schema.hp / Math.max(1, m.schema.maxHp), kind: m.kind };
  }

  /** 감속 함정 */
  slow(id: string, mul: number, ms: number, now: number) {
    const m = this.monsters.get(id);
    if (!m) return;
    const boss = m.def.boss ? 0.5 : 1; // 보스는 덜 느려짐
    m.slowMul = 1 - (1 - mul) * boss;
    m.slowUntil = Math.max(m.slowUntil, now + ms);
    m.schema.slowed = true;
  }

  /** 몬스터에게 피해. 실제로 깎인 체력과 사망 여부 */
  damage(id: string, amount: number, by: string, knockX: number, knockY: number, crit = false): { dealt: number; killed: boolean } {
    const m = this.monsters.get(id);
    if (!m || m.burrow) return { dealt: 0, killed: false };
    // 방패병: 공격이 정면(바라보는 쪽)에서 오면 피해 감소. 넉백 방향 = 공격자 → 몬스터
    let blocked = false;
    if (m.def.shield && (knockX !== 0 || knockY !== 0) && -(knockX * m.faceX + knockY * m.faceY) > 0.35) {
      blocked = true;
      amount *= m.def.shield.frontMul;
    }
    const dealt = Math.min(m.schema.hp, Math.max(0, Math.round(amount)));
    m.schema.hp -= dealt;
    const killed = m.schema.hp === 0;
    const event: MonsterHitEvent = { id, by, damage: Math.round(amount), killed, crit: crit || undefined, blocked: blocked || undefined };
    this.ctx.broadcast("monsterHit", event);

    if (killed) {
      this.remove(id);
      this.ctx.onKilled(m.kind, by, m.x, m.y, m.elite);
      // 분열 슬라임: 작은 슬라임으로 나뉨
      const split = m.def.split;
      if (split) {
        for (let i = 0; i < split.count; i++) {
          const a = (i / split.count) * Math.PI * 2 + Math.random() * 0.6;
          const d = m.def.radius * 0.8;
          this.spawn({ kind: split.into, hp: this.scaledHp(split.into, false) }, { x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d });
        }
      }
      return { dealt, killed };
    }
    if (blocked) return { dealt, killed }; // 막으면 밀리지 않음
    const k = m.def.knockback;
    if (k > 0) {
      const p = moveCircle(m.x, m.y, knockX * k, knockY * k, m.def.radius, this.worldFor(m));
      m.x = p.x;
      m.y = p.y;
      this.syncPosition(m);
    }
    return { dealt, killed };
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
    this.nightElapsedMs += dtMs;
    this.updateRaid();
    if (this.bossPending) {
      this.bossPending.inMs -= dtMs;
      if (this.bossPending.inMs <= 0) {
        const { kind, hp } = this.bossPending;
        this.bossPending = undefined;
        const id = this.spawn({ kind, hp });
        const e: BossSpawnEvent = { id, kind };
        this.ctx.broadcast("bossSpawn", e);
      }
    }

    const dt = dtMs / 1000;
    this.updateProjectiles(dt, now);
    this.updatePuddles(dtMs, now);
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

    this.monsters.forEach((m) => {
      if (m.slowUntil && now >= m.slowUntil) {
        m.slowUntil = 0;
        m.schema.slowed = false;
      }
      if (!this.monsters.has(m.id)) return; // 이번 틱에 자폭함
      if (m.boss) this.thinkBoss(m, targets, dt, now);
      else if (m.burrow) this.thinkBurrow(m, targets, dt, now);
      else if (m.def.bomb) this.thinkBomb(m, targets, dt, now);
      else if (m.def.siege) this.thinkSiege(m, targets, dt, now);
      else this.think(m, targets, dt, now);
    });
  }

  // ───────────────────────── 8-B 특수 몹 ─────────────────────────

  /** 가장 가까운 건물 (공성 몹 목표) */
  private nearestBuilding(x: number, y: number) {
    let best: { id: string; tx: number; ty: number; x: number; y: number } | null = null;
    let bestD = Infinity;
    this.ctx.forEachBuilding((id, tx, ty) => {
      const bx = (tx + 0.5) * TILE_SIZE;
      const by = (ty + 0.5) * TILE_SIZE;
      const d = Math.hypot(bx - x, by - y);
      if (d < bestD) {
        bestD = d;
        best = { id, tx, ty, x: bx, y: by };
      }
    });
    return best as { id: string; tx: number; ty: number; x: number; y: number } | null;
  }

  private updateSiegeTarget(m: MonsterRuntime, now: number) {
    if (now < m.siegeRetargetAt) return m.siege;
    m.siegeRetargetAt = now + SIEGE_RETARGET_MS;
    m.siege = this.nearestBuilding(m.x, m.y) ?? undefined;
    return m.siege;
  }

  /**
   * 파괴 트롤: 플레이어보다 가장 가까운 건물을 먼저 부순다.
   * 곧장 걸어가다 길을 막는 벽은 그 벽부터 부수고, 나무/바위에 막히면 잠깐 길찾기로 우회.
   * 건물이 하나도 없으면 일반 몬스터처럼 플레이어를 쫓는다.
   */
  private thinkSiege(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const t = this.updateSiegeTarget(m, now);
    if (!t) return this.think(m, targets, dt, now);
    // 바로 옆 플레이어는 쳐내기 (건물 부수는 중에도)
    const { target, dist } = this.nearestTarget(m, targets);
    this.face(m, t.x - m.x, t.y - m.y);
    const { def } = m;
    if (distanceToTile(m.x, m.y, t.tx, t.ty) <= def.radius + MONSTER_REACH) {
      if (now - m.lastAttackAt >= def.attackCooldownMs) {
        m.lastAttackAt = now;
        this.ctx.damageBuilding(t.id, def.buildingDamage);
        this.emitAttack(m, t.x, t.y);
      }
      this.move(m, 0, 0, dt, now, targets, false);
      return;
    }
    if (dist <= def.radius + PLAYER_RADIUS + MONSTER_REACH && now - m.lastAttackAt >= def.attackCooldownMs) {
      m.lastAttackAt = now;
      this.ctx.damagePlayer(target.id, def.damage);
      this.emitAttack(m, target.p.x, target.p.y);
    }
    let goalX = t.x;
    let goalY = t.y;
    let step: ReturnType<FlowField["nextStep"]> = null;
    if (now < m.detourUntil) {
      step = this.flow.nextStep(Math.floor(m.x / TILE_SIZE), Math.floor(m.y / TILE_SIZE));
      if (step) {
        goalX = (step.tx + 0.5) * TILE_SIZE;
        goalY = (step.ty + 0.5) * TILE_SIZE;
      }
    }
    const gd = Math.hypot(goalX - m.x, goalY - m.y) || 1;
    const progress = this.move(m, (goalX - m.x) / gd, (goalY - m.y) / gd, dt, now, targets, true, step);
    // 앞에 건물 없이 막힘 (나무·바위) → 1.5초 우회
    if (progress < 0.3 && now >= m.detourUntil) m.detourUntil = now + 1500;
  }

  /** 자폭 박쥐: 가장 가까운 건물(없으면 플레이어)로 날아가 닿으면 폭발 */
  private thinkBomb(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const bomb = m.def.bomb!;
    const t = this.updateSiegeTarget(m, now);
    const { target, dist } = this.nearestTarget(m, targets);
    const touchPlayer = dist <= m.def.radius + PLAYER_RADIUS + 2;
    const touchBuilding = !!t && distanceToTile(m.x, m.y, t.tx, t.ty) <= m.def.radius + 2;
    if (touchPlayer || touchBuilding) {
      this.remove(m.id); // 처치 보상 없음
      this.blast(m.x, m.y, bomb.radius, bomb.damage, "bomb", targets, bomb.buildingDamage, true);
      return;
    }
    const gx = t ? t.x : target.p.x;
    const gy = t ? t.y : target.p.y;
    const gd = Math.hypot(gx - m.x, gy - m.y) || 1;
    this.move(m, (gx - m.x) / gd, (gy - m.y) / gd, dt, now, targets, false);
  }

  /**
   * 땅굴 두더지: 땅속으로 벽 아래를 지나 기지 한가운데(가장 가까운 건물 주변 건물들의 중심)에서 튀어나옴.
   * 건물이 없으면 가장 가까운 플레이어 옆으로.
   */
  private thinkBurrow(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const b = m.burrow!;
    if (now >= b.retargetAt) {
      b.retargetAt = now + 1500;
      const near = this.nearestBuilding(m.x, m.y);
      if (near) {
        // 그 건물 주변(200px) 건물들의 중심 = 기지 안쪽
        let sx = 0;
        let sy = 0;
        let n = 0;
        this.ctx.forEachBuilding((_id, tx, ty) => {
          const x = (tx + 0.5) * TILE_SIZE;
          const y = (ty + 0.5) * TILE_SIZE;
          if (Math.hypot(x - near.x, y - near.y) > 200) return;
          sx += x;
          sy += y;
          n++;
        });
        b.x = sx / n;
        b.y = sy / n;
      } else {
        const { target } = this.nearestTarget(m, targets);
        b.x = target.p.x;
        b.y = target.p.y;
      }
    }
    const d = Math.hypot(b.x - m.x, b.y - m.y);
    if (d <= 24 || now >= b.until) {
      this.surface(m);
      return;
    }
    const want = Math.min(d, m.def.burrow!.speed * dt * (now < m.slowUntil ? m.slowMul : 1));
    m.x += ((b.x - m.x) / d) * want;
    m.y += ((b.y - m.y) / d) * want;
    this.syncPosition(m);
  }

  /** 두더지가 땅 위로: 가까운 빈칸에서 튀어나옴 */
  private surface(m: MonsterRuntime) {
    const spot = findFreeSpot(m.x, m.y, m.def.radius, this.ctx.world, "monster");
    m.x = spot.x;
    m.y = spot.y;
    m.burrow = undefined;
    m.schema.burrowed = false;
    m.lastAttackAt = Date.now() - m.def.attackCooldownMs / 2; // 나오자마자 때리진 않게
    this.syncPosition(m);
    const e: MoleSurfaceEvent = { id: m.id, x: Math.round(m.x), y: Math.round(m.y) };
    this.ctx.broadcast("moleSurface", e);
  }

  /** 독 거미: 사거리 안 플레이어 발밑에 독 뱉기 (벽 너머로도 포물선) */
  private trySpit(m: MonsterRuntime, target: { id: string; p: Player }, dist: number, now: number) {
    const poison = m.def.poison!;
    if (dist > poison.range || now - m.lastSpecialAt < poison.cooldownMs) return;
    m.lastSpecialAt = now;
    const at = now + poison.delayMs;
    this.puddles.push({ x: target.p.x, y: target.p.y, radius: poison.radius, dps: poison.dps, at, until: at + poison.durationMs });
    const e: PoisonEvent = {
      x1: Math.round(m.x), y1: Math.round(m.y), x: Math.round(target.p.x), y: Math.round(target.p.y),
      radius: poison.radius, delayMs: poison.delayMs, durationMs: poison.durationMs,
    };
    this.ctx.broadcast("poison", e);
    this.emitAttack(m, target.p.x, target.p.y);
  }

  /** 독 장판: 0.5초마다 위에 있는 플레이어에게 피해 (회복 토템 근처는 면역) */
  private updatePuddles(dtMs: number, now: number) {
    if (this.puddles.length === 0) return;
    this.puddleTimer -= dtMs;
    if (this.puddleTimer > 0) return;
    this.puddleTimer = PUDDLE_TICK_MS;
    this.puddles = this.puddles.filter((pd) => now < pd.until);
    const poisoned = new Set<string>();
    for (const pd of this.puddles) {
      if (now < pd.at) continue;
      this.ctx.state.players.forEach((p, id) => {
        if (p.dead || poisoned.has(id)) return;
        if (Math.hypot(p.x - pd.x, p.y - pd.y) > pd.radius + PLAYER_RADIUS * 0.5) return;
        if (this.ctx.poisonImmune(id)) return;
        poisoned.add(id);
        this.ctx.damagePlayer(id, Math.max(1, Math.round((pd.dps * PUDDLE_TICK_MS) / 1000)));
      });
    }
    this.ctx.state.players.forEach((p, id) => (p.poisoned = poisoned.has(id)));
  }

  /** 치유 주술사: 주기마다 주변 몬스터(보스 제외) 회복 */
  private tryHeal(m: MonsterRuntime, now: number) {
    const h = m.def.healer!;
    if (now - m.lastSpecialAt < h.cooldownMs) return;
    const ids: string[] = [];
    this.grid.query(m.x, m.y, h.radius + 32, (o) => {
      if (o.def.boss || o.burrow || !this.monsters.has(o.id)) return;
      if (o.schema.hp >= o.schema.maxHp || Math.hypot(o.x - m.x, o.y - m.y) > h.radius) return;
      o.schema.hp = Math.min(o.schema.maxHp, o.schema.hp + Math.max(1, Math.round(o.schema.maxHp * h.frac)));
      ids.push(o.id);
    });
    if (ids.length === 0) return;
    m.lastSpecialAt = now;
    const e: MonsterHealEvent = { id: m.id, x: Math.round(m.x), y: Math.round(m.y), radius: h.radius, ids };
    this.ctx.broadcast("monsterHeal", e);
  }

  /** 바라보는 방향. maxTurn(라디안)이 있으면 그만큼만 돈다 */
  private face(m: MonsterRuntime, dx: number, dy: number, maxTurn?: number) {
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return;
    let ang = Math.atan2(dy, dx);
    if (maxTurn !== undefined) {
      const cur = Math.atan2(m.faceY, m.faceX);
      let diff = ang - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ang = cur + Math.max(-maxTurn, Math.min(maxTurn, diff));
    }
    m.faceX = Math.cos(ang);
    m.faceY = Math.sin(ang);
    if (m.def.shield) m.schema.face = Math.round(((ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 256) % 256;
  }

  // ───────────────────────── 일반 몬스터 ─────────────────────────

  private nearestTarget(m: MonsterRuntime, targets: { id: string; p: Player }[]) {
    let target = targets[0];
    let dist = Infinity;
    for (const t of targets) {
      const d = Math.hypot(t.p.x - m.x, t.p.y - m.y);
      if (d < dist) {
        dist = d;
        target = t;
      }
    }
    return { target, dist };
  }

  private think(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const { def } = m;
    const { target, dist: targetDist } = this.nearestTarget(m, targets);
    const reach = def.radius + PLAYER_RADIUS + MONSTER_REACH;
    // 방패병은 천천히 돈다 (빙 돌아 옆·뒤를 치면 막지 못함)
    this.face(m, target.p.x - m.x, target.p.y - m.y, def.shield ? SHIELD_TURN_RATE * dt : undefined);
    if (def.poison) this.trySpit(m, target, targetDist, now);
    if (def.healer) {
      this.tryHeal(m, now);
      // 플레이어와 거리 유지: 너무 가까우면 물러나고, 적당하면 제자리
      const k = def.healer.keepAway;
      if (targetDist > reach && targetDist < k + 50) {
        const d = targetDist || 1;
        const away = targetDist < k ? 1 : 0;
        this.move(m, ((m.x - target.p.x) / d) * away, ((m.y - target.p.y) / d) * away, dt, now, targets, false);
        return;
      }
    }

    if (targetDist <= reach) {
      // 근접 공격 (원거리 몬스터도 붙으면 때림)
      if (now - m.lastAttackAt >= def.attackCooldownMs) {
        m.lastAttackAt = now;
        this.ctx.damagePlayer(target.id, def.damage);
        this.emitAttack(m, target.p.x, target.p.y);
      }
      if (!def.ranged) {
        this.move(m, 0, 0, dt, now, targets);
        return;
      }
    }

    // 원거리: 사거리 안 + 시야가 트였으면 멈춰서 쏘고, 너무 가까우면 도망
    const r = def.ranged;
    if (r && targetDist <= r.range && this.lineOfSight(m.x, m.y, target.p.x, target.p.y)) {
      let dirX = 0;
      let dirY = 0;
      if (targetDist < r.flee) m.fleeing = true;
      else if (targetDist > (r.flee + r.range) / 2) m.fleeing = false;
      if (m.fleeing) {
        const d = targetDist || 1;
        dirX = (m.x - target.p.x) / d;
        dirY = (m.y - target.p.y) / d;
      } else if (now - m.lastAttackAt >= r.cooldownMs) {
        m.lastAttackAt = now;
        this.fireProjectile(m.x, m.y, target.p.x - m.x, target.p.y - m.y, r.speed, r.range + 40, r.damage, "bone");
        this.emitAttack(m, target.p.x, target.p.y);
      }
      this.move(m, dirX, dirY, dt, now, targets, false);
      return;
    }

    // 쫓아가기 (플로우 필드)
    let goalX = target.p.x;
    let goalY = target.p.y;
    let step: ReturnType<FlowField["nextStep"]> = null;
    // 날아다니는 몹은 벽 위로 곧장
    if (targetDist > DIRECT_CHASE_DIST && !def.flying) {
      step = this.flow.nextStep(Math.floor(m.x / TILE_SIZE), Math.floor(m.y / TILE_SIZE));
      if (step) {
        goalX = (step.tx + 0.5) * TILE_SIZE;
        goalY = (step.ty + 0.5) * TILE_SIZE;
      }
    }
    let dirX = 0;
    let dirY = 0;
    const gd = Math.hypot(goalX - m.x, goalY - m.y);
    if (gd > 0.001) {
      dirX = (goalX - m.x) / gd;
      dirY = (goalY - m.y) / gd;
    }
    this.move(m, dirX, dirY, dt, now, targets, !def.flying, step);
  }

  /**
   * 이동 + 몬스터끼리 밀어내기 + 플레이어와 겹치지 않기.
   * attackBlocking: 길이 건물로 막혔으면 그 건물을 공격
   */
  private move(
    m: MonsterRuntime,
    dirX: number,
    dirY: number,
    dt: number,
    now: number,
    targets: { id: string; p: Player }[],
    attackBlocking = true,
    step: ReturnType<FlowField["nextStep"]> = null,
    speedOverride?: number,
  ): number {
    const { def } = m;
    let sepX = 0;
    let sepY = 0;
    this.grid.query(m.x, m.y, def.radius + 34, (o) => {
      if (o === m || o.burrow) return;
      const dx = m.x - o.x;
      const dy = m.y - o.y;
      const d = Math.hypot(dx, dy);
      const min = def.radius + o.def.radius;
      if (d >= min) return;
      // 보스는 졸개에게 밀리지 않는다
      const weight = m.def.boss ? 0 : o.def.boss ? 1 : 0.5;
      if (d < 0.001) {
        sepX += Math.random() - 0.5;
        sepY += Math.random() - 0.5;
      } else {
        const push = ((min - d) / d) * weight;
        sepX += dx * push;
        sepY += dy * push;
      }
    });

    const speed = (speedOverride ?? def.speed) * (now < m.slowUntil ? m.slowMul : 1);
    const want = speed * dt;
    const startX = m.x + sepX;
    const startY = m.y + sepY;
    const world = this.worldFor(m);
    const p = moveCircle(startX, startY, dirX * want, dirY * want, def.radius, world);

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
    if (want <= 0 || (dirX === 0 && dirY === 0)) return 1;
    const progress = (p.x - startX) * dirX + (p.y - startY) * dirY;
    if (!attackBlocking) return progress / want;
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
      return 1; // 막혔지만 부수는 중
    }
    return progress / want;
  }

  /** 두 점 사이에 몬스터를 막는 건물이 없는지 (원거리 공격 가능 여부) */
  private lineOfSight(x1: number, y1: number, x2: number, y2: number) {
    // 투사체와 같은 직선 위의 점들 (투사체는 PROJECTILE_STEP 마다 검사하므로 그 절반 간격) → 벽 모서리를 스치는 경우도 놓치지 않음
    const d = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / d;
    const uy = (y2 - y1) / d;
    for (let s = PROJECTILE_STEP / 2; s < d; s += PROJECTILE_STEP / 2) {
      if (this.ctx.world.isSolidTile(Math.floor((x1 + ux * s) / TILE_SIZE), Math.floor((y1 + uy * s) / TILE_SIZE), "monster")) return false;
    }
    return true;
  }

  // ───────────────────────── 투사체 ─────────────────────────

  private fireProjectile(x: number, y: number, dx: number, dy: number, speed: number, range: number, damage: number, kind: ProjectileEvent["kind"]) {
    const d = Math.hypot(dx, dy) || 1;
    const vx = (dx / d) * speed;
    const vy = (dy / d) * speed;
    const p: Projectile = { id: this.nextProjectileId++, x, y, vx, vy, left: range, damage };
    this.projectiles.push(p);
    const e: ProjectileEvent = {
      id: p.id,
      x1: Math.round(x),
      y1: Math.round(y),
      x2: Math.round(x + (dx / d) * range),
      y2: Math.round(y + (dy / d) * range),
      speed,
      kind,
    };
    this.ctx.broadcast("projectile", e);
  }

  private updateProjectiles(dt: number, _now: number) {
    if (this.projectiles.length === 0) return;
    const alive: { id: string; p: Player }[] = [];
    this.ctx.state.players.forEach((p, id) => {
      if (!p.dead) alive.push({ id, p });
    });
    this.projectiles = this.projectiles.filter((pr) => {
      const speed = Math.hypot(pr.vx, pr.vy);
      let dist = Math.min(pr.left, speed * dt);
      pr.left -= dist;
      // 빠르게 날아도 사이에 있는 플레이어/벽을 건너뛰지 않게 잘게 나눠서
      while (dist > 0) {
        const s = Math.min(PROJECTILE_STEP, dist);
        dist -= s;
        pr.x += (pr.vx / speed) * s;
        pr.y += (pr.vy / speed) * s;
        if (pr.x < 0 || pr.y < 0 || pr.x > MAP_SIZE || pr.y > MAP_SIZE) return false;
        for (const t of alive) {
          if (Math.hypot(t.p.x - pr.x, t.p.y - pr.y) <= PROJECTILE_HIT) {
            this.ctx.damagePlayer(t.id, pr.damage);
            this.endProjectile(pr);
            return false;
          }
        }
        if (this.ctx.world.isSolidTile(Math.floor(pr.x / TILE_SIZE), Math.floor(pr.y / TILE_SIZE), "monster")) {
          this.endProjectile(pr);
          return false;
        }
      }
      return pr.left > 0;
    });
  }

  private endProjectile(pr: Projectile) {
    const e: ProjectileEndEvent = { id: pr.id, x: Math.round(pr.x), y: Math.round(pr.y) };
    this.ctx.broadcast("projectileEnd", e);
  }

  // ───────────────────────── 보스 ─────────────────────────

  private thinkBoss(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const boss = m.boss!;
    const { target, dist } = this.nearestTarget(m, targets);

    if (boss.action) {
      this.runBossAction(m, boss, targets, dt, now);
      return;
    }
    if (now >= boss.nextPatternAt && dist <= BOSS_ENGAGE_DIST) {
      this.startPattern(m, boss, target, targets, now);
      if (boss.action) return;
    }
    // 패턴 사이에는 일반 몬스터처럼 쫓아가서 때림
    this.think(m, targets, dt, now);
  }

  private startPattern(m: MonsterRuntime, boss: BossRuntime, target: { id: string; p: Player }, targets: { id: string; p: Player }[], now: number) {
    // 같은 패턴이 연달아 나오지 않게
    const choices = boss.def.patterns.filter((p) => p.id !== boss.lastPattern);
    const p = choices[Math.floor(Math.random() * choices.length)] ?? boss.def.patterns[0];
    boss.lastPattern = p.id;
    const [lo, hi] = boss.def.patternEveryMs;
    boss.nextPatternAt = now + lo + Math.random() * (hi - lo);
    const cast: BossCastEvent = { id: m.id, pattern: p.id, name: p.name, x: Math.round(m.x), y: Math.round(m.y) };

    switch (p.id) {
      case "slam":
        boss.action = { type: "slam", p, at: now + p.delayMs, x: m.x, y: m.y };
        Object.assign(cast, { radius: p.radius, delayMs: p.delayMs });
        break;
      case "boulders": {
        const spots: { x: number; y: number }[] = [];
        const near = targets.filter((t) => Math.hypot(t.p.x - m.x, t.p.y - m.y) <= p.range);
        for (let i = 0; i < p.count; i++) {
          const t = near.length > 0 ? near[i % near.length] : target;
          // 첫 바퀴는 발밑, 그다음은 주변에 흩뿌림
          const spread = i < near.length ? 0 : 60 + Math.random() * 60;
          const a = Math.random() * Math.PI * 2;
          spots.push({ x: Math.round(t.p.x + Math.cos(a) * spread), y: Math.round(t.p.y + Math.sin(a) * spread) });
        }
        boss.action = { type: "boulders", p, at: now + p.delayMs, spots };
        Object.assign(cast, { radius: p.radius, delayMs: p.delayMs, spots });
        break;
      }
      case "charge": {
        const d = Math.hypot(target.p.x - m.x, target.p.y - m.y) || 1;
        const dx = (target.p.x - m.x) / d;
        const dy = (target.p.y - m.y) / d;
        boss.action = { type: "charge", p, dashAt: now + p.windupMs, until: now + p.windupMs + p.durationMs, dx, dy, hit: new Set() };
        Object.assign(cast, {
          delayMs: p.windupMs,
          dx: Math.round(dx * 100) / 100,
          dy: Math.round(dy * 100) / 100,
          length: Math.round((p.speed * p.durationMs) / 1000),
          radius: m.def.radius,
        });
        break;
      }
      case "barrage":
        boss.action = { type: "barrage", p, nextAt: now + 500, wavesLeft: p.waves };
        Object.assign(cast, { delayMs: 500 });
        break;
      case "summon": {
        for (let i = 0; i < p.count; i++) {
          const a = (i / p.count) * Math.PI * 2 + Math.random() * 0.5;
          const d = m.def.radius + 40 + Math.random() * 30;
          this.spawn({ kind: p.kind, hp: this.scaledHp(p.kind, false) }, { x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d });
        }
        boss.nextPatternAt = now + lo;
        break;
      }
      case "blink": {
        // 가장 멀리 있는 플레이어 근처로 (뒤에 숨은 사람도 노림)
        let far = target;
        let farDist = -1;
        for (const t of targets) {
          const d = Math.hypot(t.p.x - m.x, t.p.y - m.y);
          if (d > farDist) {
            farDist = d;
            far = t;
          }
        }
        const a = Math.random() * Math.PI * 2;
        const pos = moveCircle(far.p.x + Math.cos(a) * p.distance, far.p.y + Math.sin(a) * p.distance, 0, 0, m.def.radius, this.bossWorld);
        Object.assign(cast, { spots: [{ x: Math.round(pos.x), y: Math.round(pos.y) }] });
        m.x = pos.x;
        m.y = pos.y;
        this.syncPosition(m);
        boss.nextPatternAt = now + 1200; // 순간이동 직후 바로 다음 패턴
        break;
      }
    }
    this.ctx.broadcast("bossCast", cast);
  }

  private runBossAction(m: MonsterRuntime, boss: BossRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const a = boss.action!;
    switch (a.type) {
      case "slam":
        if (now < a.at) return;
        this.blast(a.x, a.y, a.p.radius, a.p.damage, "slam", targets, a.p.buildingDamage);
        boss.action = undefined;
        return;
      case "boulders":
        if (now < a.at) return;
        for (const s of a.spots) this.blast(s.x, s.y, a.p.radius, a.p.damage, "boulder", targets);
        boss.action = undefined;
        return;
      case "barrage": {
        if (now < a.nextAt) return;
        const n = a.p.count;
        const offset = a.wavesLeft % 2 === 0 ? 0 : Math.PI / n;
        for (let i = 0; i < n; i++) {
          const ang = offset + (i / n) * Math.PI * 2;
          this.fireProjectile(m.x, m.y, Math.cos(ang), Math.sin(ang), a.p.speed, a.p.range, a.p.damage, "orb");
        }
        a.wavesLeft--;
        a.nextAt = now + 650;
        if (a.wavesLeft <= 0) boss.action = undefined;
        return;
      }
      case "charge": {
        if (now < a.dashAt) return; // 준비 동작 (멈춰 있음)
        if (now >= a.until) {
          boss.action = undefined;
          return;
        }
        const want = a.p.speed * dt;
        const p = moveCircle(m.x, m.y, a.dx * want, a.dy * want, m.def.radius, this.bossWorld);
        const progress = (p.x - m.x) * a.dx + (p.y - m.y) * a.dy;
        m.x = p.x;
        m.y = p.y;
        this.syncPosition(m);
        for (const t of targets) {
          if (a.hit.has(t.id)) continue;
          if (Math.hypot(t.p.x - m.x, t.p.y - m.y) <= m.def.radius + PLAYER_RADIUS + 4) {
            a.hit.add(t.id);
            this.ctx.damagePlayer(t.id, a.p.damage);
          }
        }
        // 벽에 부딪힘: 그 벽에 큰 피해를 주고 멈춤
        if (progress < want * 0.3) {
          const btx = Math.floor((m.x + a.dx * (m.def.radius + 8)) / TILE_SIZE);
          const bty = Math.floor((m.y + a.dy * (m.def.radius + 8)) / TILE_SIZE);
          const id = this.ctx.buildingIdAt(btx, bty);
          if (id) this.ctx.damageBuilding(id, a.p.buildingDamage);
          const e: BlastEvent = { x: Math.round(m.x + a.dx * m.def.radius), y: Math.round(m.y + a.dy * m.def.radius), radius: 40, kind: "slam" };
          this.ctx.broadcast("blast", e);
          boss.action = undefined;
        }
        return;
      }
    }
  }

  /** 범위 피해 (플레이어 + 선택적으로 건물) */
  private blast(x: number, y: number, radius: number, damage: number, kind: BlastEvent["kind"], targets: { id: string; p: Player }[], buildingDamage = 0, anyBuilding = false) {
    for (const t of targets) {
      if (Math.hypot(t.p.x - x, t.p.y - y) <= radius + PLAYER_RADIUS * 0.5) this.ctx.damagePlayer(t.id, damage);
    }
    if (buildingDamage > 0) {
      const r = Math.ceil(radius / TILE_SIZE);
      const tx0 = Math.floor(x / TILE_SIZE);
      const ty0 = Math.floor(y / TILE_SIZE);
      for (let ty = ty0 - r; ty <= ty0 + r; ty++) {
        for (let tx = tx0 - r; tx <= tx0 + r; tx++) {
          if (distanceToTile(x, y, tx, ty) > radius) continue;
          const id = anyBuilding ? this.ctx.anyBuildingIdAt(tx, ty) : this.ctx.buildingIdAt(tx, ty);
          if (id) this.ctx.damageBuilding(id, buildingDamage);
        }
      }
    }
    const e: BlastEvent = { x: Math.round(x), y: Math.round(y), radius, kind };
    this.ctx.broadcast("blast", e);
  }

  // ───────────────────────── 스폰 ─────────────────────────

  private scaledHp(kind: MonsterKind, elite: boolean) {
    return Math.min(65000, Math.max(1, Math.round(MONSTERS[kind].hp * this.wave.hpMultiplier * (elite ? ELITE.hpMul : 1))));
  }

  /** 그날 배율(공격·속도) + 엘리트 배율을 적용한 능력치. 보스는 그대로 (패턴 표로 따로 조정) */
  private scaledDef(kind: MonsterKind, elite: boolean): MonsterDef {
    const base = MONSTERS[kind];
    if (base.boss) return base;
    const key = `${kind}|${elite}`;
    let def = this.defCache.get(key);
    if (!def) {
      const dmg = this.wave.damageMultiplier * (elite ? ELITE.damageMul : 1);
      const spd = this.wave.speedMultiplier * (elite ? ELITE.speedMul : 1);
      def = {
        ...base,
        radius: elite ? Math.round(base.radius * ELITE.sizeMul) : base.radius,
        speed: base.speed * spd,
        damage: Math.round(base.damage * dmg),
        buildingDamage: Math.round(base.buildingDamage * dmg),
        knockback: elite ? base.knockback * ELITE.knockbackMul : base.knockback,
        ranged: base.ranged && { ...base.ranged, damage: Math.round(base.ranged.damage * dmg) },
        bomb: base.bomb && { ...base.bomb, damage: Math.round(base.bomb.damage * dmg), buildingDamage: Math.round(base.bomb.buildingDamage * dmg) },
        poison: base.poison && { ...base.poison, dps: Math.round(base.poison.dps * dmg) },
      };
      this.defCache.set(key, def);
    }
    return def;
  }

  // ───────────────────────── 대규모 습격 ─────────────────────────

  private updateRaid() {
    const raid = this.raid;
    if (!raid) return;
    if (!raid.warned && this.nightElapsedMs >= raid.warnAtMs) {
      raid.warned = true;
      const e: RaidEvent = { stage: "warning", inMs: Math.round(raid.atMs - this.nightElapsedMs), dirX: raid.dirX, dirY: raid.dirY, count: raid.count };
      this.ctx.broadcast("raid", e);
    }
    if (raid.warned && this.nightElapsedMs >= raid.atMs) {
      this.raid = undefined;
      this.spawnRaid(raid);
    }
  }

  /** 살아있는 플레이어 무리 중심에서 raid 방향으로 화면 밖에 한꺼번에 */
  private spawnRaid(raid: RaidPlan) {
    let cx = 0;
    let cy = 0;
    let n = 0;
    this.ctx.state.players.forEach((p) => {
      if (p.dead) return;
      cx += p.x;
      cy += p.y;
      n++;
    });
    if (n === 0) return;
    cx /= n;
    cy /= n;
    const { min, max } = DIFFICULTY.spawnDistance;
    const spread = DIFFICULTY.raid.spread;
    // 서버 성능 보호: 최대 수보다 조금 더까지만
    const count = Math.min(raid.count, Math.max(0, DIFFICULTY.maxAlive + 60 - this.monsters.size));
    // 옆으로 벌려 세울 방향
    const sx = -raid.dirY;
    const sy = raid.dirX;
    for (let i = 0; i < count; i++) {
      const d = min + Math.random() * (max - min) * 0.4;
      const side = (Math.random() * 2 - 1) * spread * 2;
      const back = Math.random() * spread;
      const x = cx + raid.dirX * (d + back) + sx * side;
      const y = cy + raid.dirY * (d + back) + sy * side;
      const spec = this.rollSpec();
      const r = MONSTERS[spec.kind].radius * 1.4 + 2;
      this.spawn(spec, { x: Math.max(r, Math.min(MAP_SIZE - r, x)), y: Math.max(r, Math.min(MAP_SIZE - r, y)) });
    }
    const e: RaidEvent = { stage: "start", inMs: 0, dirX: raid.dirX, dirY: raid.dirY, count };
    this.ctx.broadcast("raid", e);
  }

  private bossHp(kind: BossKind) {
    const players = Math.max(1, this.ctx.state.players.size);
    // 보스 체력: 그날 몬스터 체력 배율 × 보스 배율 (uint16 한도 안에서)
    const wave = waveFor(this.ctx.state.day, players);
    return Math.min(65000, Math.round(MONSTERS[kind].hp * BOSSES[kind].hpMul * wave.hpMultiplier));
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

  private spawn({ kind, hp, elite = false }: SpawnSpec, at?: { x: number; y: number }): string {
    const def = this.scaledDef(kind, elite);
    const spot = at ?? this.pickSpawnPoint(def.radius);
    const boss = def.boss ? kind as BossKind : undefined;
    const p = moveCircle(spot.x, spot.y, 0, 0, def.radius, boss ? this.bossWorld : def.flying || def.burrow ? this.freeWorld : this.ctx.world);

    const schema = new Monster();
    schema.kind = kind;
    schema.hp = hp;
    schema.maxHp = hp;
    schema.elite = elite;
    const id = `m${this.nextId++}`;
    const now = Date.now();
    const m: MonsterRuntime = {
      id, kind, def, elite, schema, x: p.x, y: p.y, lastAttackAt: 0, slowUntil: 0, slowMul: 1,
      faceX: 1, faceY: 0, lastSpecialAt: now - (def.poison?.cooldownMs ?? def.healer?.cooldownMs ?? 0) / 2, siegeRetargetAt: 0, detourUntil: 0,
    };
    if (boss) m.boss = { kind: boss, def: BOSSES[boss], nextPatternAt: now + 2500 };
    if (def.burrow) {
      m.burrow = { x: p.x, y: p.y, until: now + BURROW_MAX_MS, retargetAt: 0 };
      schema.burrowed = true;
    }
    this.syncPosition(m);
    this.monsters.set(id, m);
    this.ctx.state.monsters.set(id, schema);
    return id;
  }

  private worldFor(m: MonsterRuntime) {
    return m.boss ? this.bossWorld : m.def.flying || m.burrow ? this.freeWorld : this.ctx.world;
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
