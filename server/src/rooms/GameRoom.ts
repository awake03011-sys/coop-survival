import { Client, Room, matchMaker } from "@colyseus/core";
import {
  ATTACK_ARC_COS,
  ATTACK_COOLDOWN_MS,
  ATTACK_REACH,
  BASE_STORAGE,
  BUILD_RANGE,
  BUILDINGS,
  blocksMover,
  canPay,
  classOf,
  DAY_REGEN_PER_SEC,
  DEFAULT_CLASS,
  EDGE_MARGIN,
  formatStock,
  isBuildingKind,
  isClassId,
  MAP_SIZE,
  MAX_PLAYERS,
  MEAL_HEAL,
  MEAL_RECIPE,
  MONSTERS,
  MonsterKind,
  PLAYER_RADIUS,
  RESOURCE_TYPE_IDS,
  RESOURCES,
  refundFor,
  resourceDensityAt,
  ResourceKind,
  RESTART_DELAY_MS,
  Stock,
  TICK_DT,
  TICK_MS,
  TILE_SIZE,
} from "../../../shared/src/constants";
import type { BuildingKind, ClassDef } from "../../../shared/src/constants";
import type { FloatEvent, HarvestEvent, ShotEvent, SkillEvent, SwingEvent } from "../../../shared/src/messages";
import { CollisionWorld, clampInput, findFreeSpot, isStuck, moveStep } from "../../../shared/src/movement";
import { sanitizeName } from "../../../shared/src/names";
import { resourcesOnTile, validatePlacement } from "../../../shared/src/placement";
import {
  buildCost,
  computeReward,
  damageFor,
  emptyLevels,
  gatherMultiplier,
  maxHpFor,
  RebirthReward,
  speedFor,
  STAT_IDS,
  startBonusFor,
  StatLevels,
  totalLevel,
  validateLevels,
} from "../../../shared/src/rebirth";
import { SpatialGrid } from "../../../shared/src/spatial";
import { config } from "../config";
import { FlowField } from "../game/FlowField";
import { MonsterSystem } from "../game/MonsterSystem";
import { Structures } from "../game/Structures";
import { Building, GameState, Player, ResourceNode } from "./schema";

// 헷갈리는 글자(0/O, 1/I)는 제외
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 4;

/** 한 틱에 처리할 최대 입력 수 (네트워크 지연으로 몰려 온 입력 따라잡기용) */
const MAX_INPUTS_PER_TICK = 3;
const MAX_QUEUED_INPUTS = 10;

type QueuedInput = { seq: number; x: number; y: number };
type PlayerRuntime = {
  queue: QueuedInput[];
  lastQueuedSeq: number;
  lastAttackAt: number;
  regen: number;
  /** 지금 적용 중인 환생 능력치 (서버 검증 완료) */
  levels: StatLevels;
  /** 판 도중에 바꾼 능력치: 다음 판부터 적용 */
  pending?: StatLevels;
  /** 채집량 배율의 소수점 누적분 */
  gatherFrac: number;
  /** 스킬을 다시 쓸 수 있는 시각 */
  skillReadyAt: number;
  /** 디버그: 피해 안 받음 */
  god?: boolean;
};
type ResourceEntry = { id: string; node: ResourceNode; x: number; y: number; r: number };

export class GameRoom extends Room<GameState> {
  maxClients = MAX_PLAYERS;
  state = new GameState();

  private runtime = new Map<string, PlayerRuntime>();
  /** "tx,ty" → 건물 id / 종류 */
  private occupancy = new Map<string, { id: string; kind: string }>();
  /** 죽은 자원 노드의 재생 시각 */
  private respawnAt = new Map<string, number>();
  /** 자원 위치 색인 (충돌 검사 최적화) */
  private resourceGrid = new SpatialGrid<ResourceEntry>(TILE_SIZE * 4);
  private resourceEntries: ResourceEntry[] = [];
  private nextBuildingId = 1;
  private nextResourceId = 1;
  private restartTimer = 0;
  /** 판 번호 (환생 보상 중복 방지용 id) */
  private gameNumber = 0;
  /** 틱 처리 시간 기록 (디버그 perf 명령용) */
  private tickTimes: number[] = [];

  private world: CollisionWorld = {
    isSolidTile: (tx, ty, mover) => {
      const b = this.occupancy.get(`${tx},${ty}`);
      return !!b && blocksMover(b.kind, mover);
    },
    forEachObstacleNear: (x, y, range, cb) => {
      this.resourceGrid.query(x, y, range, (e) => {
        if (e.node.alive) cb(e.x, e.y, e.r);
      });
    },
  };

  private monsters = new MonsterSystem({
    state: this.state,
    world: this.world,
    blockedCells: () => this.blockedCells(),
    buildingIdAt: (tx, ty) => {
      // 몬스터를 막는 건물만 공격 대상 (함정은 밟고 지나감)
      const b = this.occupancy.get(`${tx},${ty}`);
      return b && blocksMover(b.kind, "monster") ? b.id : undefined;
    },
    damageBuilding: (id, amount) => this.damageBuilding(id, amount),
    damagePlayer: (id, amount) => this.damagePlayer(id, amount),
    onKilled: (kind, by) => this.onMonsterKilled(kind, by),
    broadcast: (type, message) => this.broadcast(type, message),
  });

  private structures = new Structures({
    state: this.state,
    monsters: this.monsters,
    canPay: (cost) => canPay(this.stock(), cost),
    pay: (cost) => this.pay(cost),
    gain: (amount) => this.gain(amount),
    destroy: (id) => this.removeBuilding(id),
    onCompleted: () => {
      this.updateStorageCap();
      this.monsters.markDirty();
    },
    broadcast: (type, message) => this.broadcast(type, message),
  });

  async onCreate() {
    // 친구 초대용 짧은 방 코드 (예: ABCD) 를 roomId 로 사용
    this.roomId = await this.generateRoomCode();

    this.state.mapWidth = MAP_SIZE;
    this.state.mapHeight = MAP_SIZE;
    this.newGame();

    this.setPatchRate(TICK_MS);
    this.setSimulationInterval(() => {
      const t0 = performance.now();
      this.update();
      this.tickTimes.push(performance.now() - t0);
      if (this.tickTimes.length > 200) this.tickTimes.shift();
    }, TICK_MS);

    this.onMessage("input", (client, msg: unknown) => this.handleInput(client, msg));
    this.onMessage("attack", (client, msg: unknown) => this.handleAttack(client, msg));
    this.onMessage("build", (client, msg: unknown) => this.handleBuild(client, msg));
    this.onMessage("demolish", (client, msg: unknown) => this.handleDemolish(client, msg));
    this.onMessage("setStats", (client, msg: unknown) => this.handleSetStats(client, msg));
    this.onMessage("ready", (client) => this.handleReady(client));
    this.onMessage("chooseClass", (client, msg: unknown) => this.handleChooseClass(client, msg));
    this.onMessage("skill", (client, msg: unknown) => this.handleSkill(client, msg));
    this.onMessage("cook", (client) => this.handleCook(client));
    this.onMessage("eat", (client) => this.handleEat(client));
    this.onMessage("nightReady", (client, msg: unknown) => this.handleNightReady(client, msg));
    if (config.debugCommands) {
      this.onMessage("debug", (client, msg: unknown) => this.handleDebug(client, msg));
      console.log(`[room ${this.roomId}] ⚠️ DEBUG_COMMANDS 켜짐`);
    }

    console.log(`[room ${this.roomId}] created`);
  }

  onJoin(client: Client, options?: { levels?: unknown; cls?: unknown; name?: unknown }) {
    const player = new Player();
    player.color = this.nextFreeColor();
    player.name = sanitizeName(options?.name) || `P${player.color + 1}`;
    const spawn = this.findSpawnPoint();
    player.x = spawn.x;
    player.y = spawn.y;

    // 환생 능력치: 최대치를 넘는 등 잘못된 값이면 통째로 거부하고 0 레벨로 시작
    let levels = emptyLevels();
    if (options?.levels !== undefined) {
      const checked = validateLevels(options.levels);
      if (checked.ok) levels = checked.levels;
      else {
        client.send("statsRejected", { reason: checked.reason });
        console.log(`[room ${this.roomId}] ${client.sessionId} stats rejected: ${checked.reason}`);
      }
    }
    // 직업: 지난번 고른 직업으로 시작하고, 직업 선택 화면에서 확정 (picking 동안은 바꿀 수 있음)
    player.cls = isClassId(options?.cls) ? options.cls : DEFAULT_CLASS;
    player.picking = true;
    const rt: PlayerRuntime = { queue: [], lastQueuedSeq: 0, lastAttackAt: 0, regen: 0, levels, gatherFrac: 0, skillReadyAt: 0 };
    this.applyLevels(player, rt, levels);
    player.hp = player.maxHp;
    // 판 첫날 낮에 들어오면 시작 자원 보너스도 넣어준다
    if (!this.state.gameOver && this.state.day === config.startDay && this.state.phase === "day") {
      this.addStock(startBonusFor(levels.startRes));
    }

    this.state.players.set(client.sessionId, player);
    this.runtime.set(client.sessionId, rt);
    this.monsters.markDirty();
    console.log(`[room ${this.roomId}] ${client.sessionId} joined (${this.clients.length}/${this.maxClients})`);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.runtime.delete(client.sessionId);
    this.monsters.markDirty();
    this.checkGameOver();
    this.updateNightReady();
    console.log(`[room ${this.roomId}] ${client.sessionId} left`);
  }

  onDispose() {
    console.log(`[room ${this.roomId}] disposed`);
  }

  // ───────────────────────── 시뮬레이션 ─────────────────────────

  private update() {
    const now = Date.now();

    // 1) 이동: 클라이언트가 보낸 입력을 순서대로 같은 moveStep 으로 처리 (서버 권한)
    this.state.players.forEach((player, sessionId) => {
      const rt = this.runtime.get(sessionId);
      if (!rt) return;
      for (let i = 0; i < MAX_INPUTS_PER_TICK && rt.queue.length > 0; i++) {
        const input = rt.queue.shift()!;
        const next = moveStep(player.x, player.y, input, TICK_DT, this.world, player.dead, speedFor(rt.levels.speed));
        player.x = next.x;
        player.y = next.y;
        player.lastSeq = input.seq;
      }
      this.unstick(player);
    });

    // 2) 전멸 → 잠시 뒤 새 판
    if (this.state.gameOver) {
      this.restartTimer -= TICK_MS;
      this.state.restartIn = Math.max(0, Math.ceil(this.restartTimer / 1000));
      if (this.restartTimer <= 0) this.newGame();
      return;
    }

    // 3) 낮/밤
    this.state.phaseLeft = Math.max(0, this.state.phaseLeft - TICK_MS);
    if (this.state.phaseLeft === 0) {
      if (this.state.phase === "day") this.startNight();
      else this.startDay(this.state.day + 1);
    }

    // 4) 몬스터 / 건물 (건설, 함정, 포탑, 생산, 치료)
    this.monsters.update(TICK_MS, now);
    this.structures.update(TICK_MS);

    // 5) 낮 체력 회복
    if (this.state.phase === "day") {
      this.state.players.forEach((p, id) => {
        const rt = this.runtime.get(id);
        if (!rt || p.dead || p.hp >= p.maxHp) return;
        rt.regen += DAY_REGEN_PER_SEC * TICK_DT;
        if (rt.regen >= 1) {
          const add = Math.floor(rt.regen);
          rt.regen -= add;
          p.hp = Math.min(p.maxHp, p.hp + add);
        }
      });
    }

    // 6) 자원 재생
    this.respawnAt.forEach((at, id) => {
      if (now < at) return;
      const node = this.state.resources.get(id);
      if (!node) return void this.respawnAt.delete(id);

      const def = RESOURCES[node.kind as ResourceKind];
      let blocked = false;
      this.state.players.forEach((p) => {
        if (Math.hypot(p.x - node.x, p.y - node.y) < def.radius + PLAYER_RADIUS + 2) blocked = true;
      });
      this.monsters.forEachNear(node.x, node.y, 48, (_id, m) => {
        if (Math.hypot(m.x - node.x, m.y - node.y) < def.radius + m.radius + 2) blocked = true;
      });
      if (blocked) {
        this.respawnAt.set(id, now + 2000); // 누가 서 있으면 잠시 뒤 다시 시도
        return;
      }
      node.hp = def.hp;
      node.alive = true;
      this.respawnAt.delete(id);
      this.monsters.markDirty();
    });
  }

  private startNight() {
    this.state.phase = "night";
    this.state.phaseDuration = config.nightMs;
    this.state.phaseLeft = config.nightMs;
    this.resetNightReady();
    const wave = this.monsters.startWave(this.state.day, this.state.players.size);
    console.log(`[room ${this.roomId}] day ${this.state.day} night: ${wave.count} monsters`);
  }

  private startDay(day: number) {
    this.state.day = day;
    this.state.phase = "day";
    this.state.phaseDuration = config.dayMs;
    this.state.phaseLeft = config.dayMs;
    // 아침: 몬스터는 사라지고, 쓰러진 플레이어는 부활
    this.monsters.clearAll();
    this.state.players.forEach((p, id) => {
      if (!p.dead) return;
      p.dead = false;
      p.hp = p.maxHp;
      // 침대가 있으면 침대에서 부활 (내 침대 우선)
      const bed = this.structures.spawnPointFor(id, p);
      if (bed) {
        p.x = bed.x;
        p.y = bed.y;
      }
      this.unstick(p); // 유령일 때 벽 안에 있었으면 가까운 빈칸으로
    });
    this.resetNightReady();
  }

  /** 새 판: 맵/건물/자원/몬스터 초기화 */
  private newGame() {
    this.monsters.clearAll();
    for (const id of [...this.state.buildings.keys()]) this.state.buildings.delete(id);
    this.occupancy.clear();
    this.structures.clear();
    for (const id of [...this.state.resources.keys()]) this.state.resources.delete(id);
    this.respawnAt.clear();
    this.generateResources();

    this.gameNumber++;
    for (const id of RESOURCE_TYPE_IDS) this.state[id] = id === "meal" ? 0 : config.startResources;
    this.updateStorageCap();
    this.state.gameOver = false;
    this.state.restartIn = 0;
    this.startDay(config.startDay);

    this.state.players.forEach((p, id) => {
      const rt = this.runtime.get(id);
      if (rt) {
        // 판 도중에 바꾼 환생 능력치는 새 판부터
        if (rt.pending) this.applyLevels(p, rt, rt.pending);
        rt.pending = undefined;
        rt.gatherFrac = 0;
        rt.skillReadyAt = 0;
        this.addStock(startBonusFor(rt.levels.startRes));
      }
      const spawn = this.findSpawnPoint();
      p.x = spawn.x;
      p.y = spawn.y;
      p.hp = p.maxHp;
      p.dead = false;
      p.kills = 0;
      p.ready = false;
    });
    this.resetNightReady();
    this.monsters.markDirty();
  }

  /**
   * 살아있는 플레이어가 건물/자원에 끼어 있으면 가장 가까운 빈칸으로 밀어낸다.
   * (보통 이동 중 충돌 처리로 겹치지 않지만, 유령 상태로 벽 안에 있다가 부활하는 등의 경우 대비.
   *  좁은 틈에서 살짝 눌리는 정도(6px 이하)는 무시)
   */
  private unstick(p: Player) {
    if (p.dead || !isStuck(p.x, p.y, PLAYER_RADIUS, this.world, "player", 6)) return;
    const spot = findFreeSpot(p.x, p.y, PLAYER_RADIUS, this.world, "player");
    p.x = spot.x;
    p.y = spot.y;
  }

  private applyLevels(p: Player, rt: PlayerRuntime, levels: StatLevels) {
    rt.levels = levels;
    p.levels.clear();
    for (const id of STAT_IDS) p.levels.push(levels[id]);
    p.level = totalLevel(levels);
    this.refreshMaxHp(p, rt);
  }

  /** 최대 체력 = 환생 체력 + 직업 보너스 */
  private refreshMaxHp(p: Player, rt: PlayerRuntime) {
    p.maxHp = maxHpFor(rt.levels.hp) + classOf(p.cls).hpBonus;
    p.hp = Math.min(p.hp, p.maxHp);
  }

  /** 환생 "시작 자원": 목재·돌 (보관 한도와 무관하게 넣어준다) */
  private addStock(amount: number) {
    this.state.wood += amount;
    this.state.stone += amount;
  }

  // ───────────────────────── 창고 ─────────────────────────

  private stock(): Stock {
    const s = {} as Stock;
    for (const id of RESOURCE_TYPE_IDS) s[id] = this.state[id];
    return s;
  }

  private pay(cost: Partial<Stock>) {
    for (const id of RESOURCE_TYPE_IDS) this.state[id] = Math.max(0, this.state[id] - (cost[id] ?? 0));
  }

  /** 창고에 넣기. 보관 한도를 넘는 만큼은 버려진다. 실제로 들어간 양을 돌려줌 */
  private gain(amount: Partial<Stock>): Partial<Stock> {
    const added: Partial<Stock> = {};
    for (const id of RESOURCE_TYPE_IDS) {
      const want = amount[id] ?? 0;
      if (want <= 0) continue;
      const room = Math.max(0, this.state.storageCap - this.state[id]);
      const got = Math.min(want, room);
      this.state[id] += got;
      if (got > 0) added[id] = got;
    }
    return added;
  }

  private updateStorageCap() {
    this.state.storageCap = BASE_STORAGE + this.structures.storageBonus();
  }

  /** 사냥: 몬스터를 잡으면 식량. 잡은 사람은 처치 수 +1 */
  private onMonsterKilled(kind: MonsterKind, by: string) {
    const p = this.state.players.get(by);
    if (p) p.kills++;
    const food = Math.round(MONSTERS[kind].food * (p ? classOf(p.cls).huntFoodMul : 1));
    if (food > 0) this.gain({ food });
  }

  private checkGameOver() {
    if (this.state.gameOver || this.state.players.size === 0) return;
    let anyAlive = false;
    this.state.players.forEach((p) => {
      if (!p.dead) anyAlive = true;
    });
    if (anyAlive) return;

    this.state.gameOver = true;
    this.state.survivedDays = this.state.day - 1;
    this.restartTimer = RESTART_DELAY_MS;
    this.state.restartIn = Math.ceil(RESTART_DELAY_MS / 1000);
    console.log(`[room ${this.roomId}] game over on day ${this.state.day}`);
    this.sendRewards();
  }

  /** 게임 오버: 생존 일수 · 처치 수에 따라 환생 포인트 지급 (저장은 각 클라이언트가) */
  private sendRewards() {
    const players = [...this.state.players.values()];
    const teamAverage = players.reduce((sum, p) => sum + p.level, 0) / Math.max(1, players.length);
    for (const client of this.clients) {
      const p = this.state.players.get(client.sessionId);
      if (!p) continue;
      const reward: RebirthReward = {
        rewardId: `${this.roomId}-${this.gameNumber}-${client.sessionId}`,
        ...computeReward(this.state.survivedDays, p.kills, p.level, Math.round(teamAverage * 10) / 10),
      };
      client.send("rebirthReward", reward);
    }
  }

  private damagePlayer(sessionId: string, amount: number) {
    const p = this.state.players.get(sessionId);
    if (!p || p.dead || this.state.gameOver) return;
    if (this.runtime.get(sessionId)?.god && amount < 255) return;
    p.hp = Math.max(0, p.hp - amount);
    if (p.hp === 0) {
      p.dead = true;
      p.nightReady = false;
      this.monsters.markDirty();
      this.checkGameOver();
      this.updateNightReady();
    }
  }

  private damageBuilding(id: string, amount: number) {
    const b = this.state.buildings.get(id);
    if (!b) return;
    b.hp = Math.max(0, b.hp - amount);
    if (b.hp === 0) this.removeBuilding(id);
    this.monsters.markDirty();
  }

  private removeBuilding(id: string) {
    const b = this.state.buildings.get(id);
    if (!b) return;
    this.state.buildings.delete(id);
    this.occupancy.delete(`${b.tx},${b.ty}`);
    this.structures.remove(id);
    this.updateStorageCap();
    this.monsters.markDirty();
  }

  private *blockedCells(): Iterable<number> {
    for (const e of this.resourceEntries) {
      if (e.node.alive) yield FlowField.index(Math.floor(e.x / TILE_SIZE), Math.floor(e.y / TILE_SIZE));
    }
  }

  // ───────────────────────── 메시지 처리 ─────────────────────────

  private handleInput(client: Client, msg: unknown) {
    const rt = this.runtime.get(client.sessionId);
    if (!rt || typeof msg !== "object" || msg === null) return;
    const { seq, x, y } = msg as Record<string, unknown>;
    if (typeof seq !== "number" || !Number.isInteger(seq) || seq <= rt.lastQueuedSeq) return;

    const v = clampInput(Number(x), Number(y));
    rt.lastQueuedSeq = seq;
    rt.queue.push({ seq, x: v.x, y: v.y });
    if (rt.queue.length > MAX_QUEUED_INPUTS) rt.queue.shift(); // 과도한 입력(스피드핵) 방지
  }

  /**
   * 공격 버튼 (직업에 따라):
   * 1) 사냥꾼: 활 사거리 안(조준 방향)에 몬스터가 있으면 화살
   * 2) 근처 몬스터 → 조준 방향 부채꼴 안을 모두 근접 공격 (전사는 피해 ×1.5)
   * 3) 건축가: 손상됐거나 짓는 중인 건물을 가리키면 수리 (목재 소모)
   * 4) 그 외: 자원 채집 (채집가 ×1.5, 환생 채집량)
   */
  private handleAttack(client: Client, msg: unknown) {
    const rt = this.runtime.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!rt || !player || player.dead || this.state.gameOver) return;

    const now = Date.now();
    if (now - rt.lastAttackAt < ATTACK_COOLDOWN_MS * 0.8) return; // 네트워크 지터 감안
    rt.lastAttackAt = now;

    const aim = this.readAim(msg);
    const hasAim = aim.x !== 0 || aim.y !== 0;
    const cls = classOf(player.cls);

    const swing: SwingEvent = { id: client.sessionId, ax: aim.x, ay: aim.y };
    this.broadcast("swing", swing, { except: client });

    // 1) 활
    if (cls.bow) {
      const hit = hasAim
        ? this.rayHit(player.x, player.y, aim.x, aim.y, cls.bow.range, 10)
        : this.nearestMonster(player.x, player.y, cls.bow.range);
      if (hit) {
        this.fireArrow(client.sessionId, player, hit, cls.bow.damage + rt.levels.damage);
        return;
      }
    }

    // 2) 근접
    const hits: { id: string; dx: number; dy: number }[] = [];
    this.monsters.forEachNear(player.x, player.y, PLAYER_RADIUS + 20 + ATTACK_REACH, (id, m) => {
      const dx = m.x - player.x;
      const dy = m.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > PLAYER_RADIUS + m.radius + ATTACK_REACH) return;
      const close = d < PLAYER_RADIUS + m.radius + 2;
      if (hasAim && !close && (dx * aim.x + dy * aim.y) / (d || 1) < ATTACK_ARC_COS) return;
      hits.push({ id, dx: dx / (d || 1), dy: dy / (d || 1) });
    });
    if (hits.length > 0) {
      const damage = Math.round(damageFor(rt.levels.damage) * cls.meleeMul);
      for (const h of hits) this.monsters.damage(h.id, damage, client.sessionId, h.dx, h.dy);
      return;
    }

    // 3) 수리 대상 / 4) 자원 중 더 가까운 것
    const resource = this.findHarvestTarget(player, hasAim ? aim : null);
    const repair = cls.repair ? this.findRepairTarget(player, hasAim ? aim : null) : null;
    if (repair && (!resource || repair.dist <= resource.dist)) {
      this.repairBuilding(client, repair.id, cls);
      return;
    }
    if (resource) this.harvest(client.sessionId, rt, resource.entry, cls, now);
  }

  private readAim(msg: unknown) {
    const raw = (typeof msg === "object" && msg !== null ? msg : {}) as Record<string, unknown>;
    const aim = clampInput(Number(raw.ax), Number(raw.ay));
    const len = Math.hypot(aim.x, aim.y);
    if (len <= 0.1) return { x: 0, y: 0 };
    return { x: aim.x / len, y: aim.y / len };
  }

  /** (x,y) 에서 (dx,dy) 방향으로 range 안에서 처음 맞는 몬스터. tolerance: 판정 여유(px) */
  private rayHit(x: number, y: number, dx: number, dy: number, range: number, tolerance: number) {
    let best: { id: string; x: number; y: number; dist: number } | null = null;
    this.monsters.forEachNear(x + (dx * range) / 2, y + (dy * range) / 2, range / 2 + 30, (id, m) => {
      const rx = m.x - x;
      const ry = m.y - y;
      const along = rx * dx + ry * dy;
      if (along < 0 || along > range + m.radius) return;
      const side = Math.abs(rx * dy - ry * dx);
      if (side > m.radius + tolerance) return;
      if (!best || along < best.dist) best = { id, x: m.x, y: m.y, dist: along };
    });
    return best as { id: string; x: number; y: number; dist: number } | null;
  }

  private nearestMonster(x: number, y: number, range: number) {
    let best: { id: string; x: number; y: number; dist: number } | null = null;
    this.monsters.forEachNear(x, y, range, (id, m) => {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d <= range && (!best || d < best.dist)) best = { id, x: m.x, y: m.y, dist: d };
    });
    return best as { id: string; x: number; y: number; dist: number } | null;
  }

  private fireArrow(by: string, from: { x: number; y: number }, to: { id: string; x: number; y: number }, damage: number) {
    const shot: ShotEvent = { x1: Math.round(from.x), y1: Math.round(from.y), x2: Math.round(to.x), y2: Math.round(to.y), by };
    this.broadcast("shot", shot);
    const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    this.monsters.damage(to.id, damage, by, (to.x - from.x) / d, (to.y - from.y) / d);
  }

  /** 사거리 안(조준 방향 앞쪽) 가장 가까운 자원 */
  private findHarvestTarget(player: Player, aim: { x: number; y: number } | null) {
    let best: { entry: ResourceEntry; dist: number } | null = null;
    this.resourceGrid.query(player.x, player.y, PLAYER_RADIUS + 20 + ATTACK_REACH, (e) => {
      if (!e.node.alive) return;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > PLAYER_RADIUS + e.r + ATTACK_REACH || (best && d >= best.dist)) return;
      if (aim && (dx * aim.x + dy * aim.y) / (d || 1) < 0) return;
      best = { entry: e, dist: d };
    });
    return best as { entry: ResourceEntry; dist: number } | null;
  }

  /** 건축가: 손상됐거나 짓는 중인 건물 (조준 방향 앞쪽) */
  private findRepairTarget(player: Player, aim: { x: number; y: number } | null) {
    let best: { id: string; dist: number } | null = null;
    const reach = PLAYER_RADIUS + ATTACK_REACH + TILE_SIZE / 2;
    this.structures.forEachNear(player.x, player.y, reach + TILE_SIZE / 2, (st) => {
      if (!this.structures.needsRepair(st.id)) return;
      const dx = st.cx - player.x;
      const dy = st.cy - player.y;
      const d = Math.hypot(dx, dy);
      if (d > reach || (best && d >= best.dist)) return;
      if (aim && d > TILE_SIZE * 0.75 && (dx * aim.x + dy * aim.y) / (d || 1) < ATTACK_ARC_COS) return;
      best = { id: st.id, dist: d };
    });
    return best as { id: string; dist: number } | null;
  }

  private repairBuilding(client: Client, id: string, cls: ClassDef) {
    const repair = cls.repair!;
    if (this.state.wood < repair.woodCost) return client.send("buildError", { reason: "수리할 목재가 없어요" });
    if (!this.structures.repair(id, repair.amount)) return;
    this.pay({ wood: repair.woodCost });
    const st = this.structures.get(id)!;
    this.floatAt(st.cx, st.cy - 20, `🔧 +${repair.amount}`, "#7ee0ff", client.sessionId);
  }

  private harvest(by: string, rt: PlayerRuntime, entry: ResourceEntry, cls: ClassDef, now: number) {
    const { id, node } = entry;
    const def = RESOURCES[node.kind as ResourceKind];
    node.hp = Math.max(0, node.hp - 1);
    // 채집량 (환생 × 직업): 소수점은 모아 뒀다가 1이 되면 지급
    rt.gatherFrac += def.perHit * gatherMultiplier(rt.levels.gather) * cls.gatherMul;
    const amount = Math.floor(rt.gatherFrac + 1e-9);
    rt.gatherFrac -= amount;
    const got = this.gain({ [def.gives]: amount })[def.gives] ?? 0;

    const event: HarvestEvent = { nodeId: id, by, resource: def.gives, amount: got, full: got < amount };
    this.broadcast("harvest", event);

    if (node.hp === 0) {
      node.alive = false;
      this.respawnAt.set(id, now + def.respawnMs);
      this.monsters.markDirty();
    }
  }

  private floatAt(x: number, y: number, text: string, color: string, by?: string) {
    const e: FloatEvent = { x: Math.round(x), y: Math.round(y), text, color, by };
    this.broadcast("float", e);
  }

  // ───────────────────────── 직업 / 스킬 / 요리 ─────────────────────────

  /** 직업 선택: 접속 직후(고르는 중) 또는 게임 오버 화면(다음 판)에서만 */
  private handleChooseClass(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    const cls = (msg as { cls?: unknown } | null)?.cls;
    if (!player || !rt || !isClassId(cls)) return;
    if (!player.picking && !this.state.gameOver) {
      return client.send("classError", { reason: "직업은 판이 시작할 때만 바꿀 수 있어요" });
    }
    const fresh = player.picking;
    player.cls = cls;
    player.picking = false;
    this.updateNightReady();
    this.refreshMaxHp(player, rt);
    if (fresh) player.hp = player.maxHp;
  }

  /** 직업 스킬 (Q) */
  private handleSkill(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    if (!player || !rt || player.dead || this.state.gameOver) return;
    const now = Date.now();
    if (now < rt.skillReadyAt - 150) {
      return client.send("skillError", { reason: `${Math.ceil((rt.skillReadyAt - now) / 1000)}초 뒤에 쓸 수 있어요` });
    }
    const skill = classOf(player.cls).skill;
    let aim = this.readAim(msg);
    if (aim.x === 0 && aim.y === 0) aim = { x: 0, y: 1 };

    switch (skill.id) {
      case "whirlwind": {
        const radius = skill.radius!;
        this.monsters.forEachNear(player.x, player.y, radius + 20, (id, m) => {
          const dx = m.x - player.x;
          const dy = m.y - player.y;
          const d = Math.hypot(dx, dy);
          if (d > radius + m.radius) return;
          this.monsters.damage(id, skill.damage! + rt.levels.damage, client.sessionId, dx / (d || 1), dy / (d || 1));
        });
        break;
      }
      case "volley": {
        const n = skill.arrows!;
        const spread = (skill.spreadDeg! * Math.PI) / 180;
        const base = Math.atan2(aim.y, aim.x);
        for (let i = 0; i < n; i++) {
          const a = base - spread / 2 + (spread * i) / Math.max(1, n - 1);
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          const hit = this.rayHit(player.x, player.y, dx, dy, skill.range!, 4);
          if (hit) this.fireArrow(client.sessionId, player, hit, skill.damage! + rt.levels.damage);
          else {
            const shot: ShotEvent = {
              x1: Math.round(player.x), y1: Math.round(player.y),
              x2: Math.round(player.x + dx * skill.range!), y2: Math.round(player.y + dy * skill.range!),
              by: client.sessionId,
            };
            this.broadcast("shot", shot);
          }
        }
        break;
      }
      case "mass_repair": {
        this.structures.forEachNear(player.x, player.y, skill.radius!, (st) => {
          if (this.structures.repair(st.id, st.def.maxHp * skill.repairRatio!)) {
            this.floatAt(st.cx, st.cy - 20, "🔧", "#7ee0ff");
          }
        });
        break;
      }
      case "heal_aura": {
        this.state.players.forEach((p) => {
          if (p.dead || Math.hypot(p.x - player.x, p.y - player.y) > skill.radius!) return;
          const healed = Math.min(p.maxHp - p.hp, skill.heal!);
          if (healed <= 0) return;
          p.hp += healed;
          this.floatAt(p.x, p.y - 30, `+${healed}`, "#5cff8a");
        });
        break;
      }
    }

    rt.skillReadyAt = now + skill.cooldownMs;
    const event: SkillEvent = {
      id: client.sessionId,
      skill: skill.id,
      x: Math.round(player.x),
      y: Math.round(player.y),
      ax: Math.round(aim.x * 100) / 100,
      ay: Math.round(aim.y * 100) / 100,
      cooldownMs: skill.cooldownMs,
    };
    this.broadcast("skill", event);
  }

  /** 채집가: 식량으로 회복식 만들기 */
  private handleCook(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver) return;
    if (!classOf(player.cls).canCook) return client.send("buildError", { reason: "채집가만 요리할 수 있어요" });
    if (!canPay(this.stock(), MEAL_RECIPE)) return client.send("buildError", { reason: `식량이 부족해요 (${formatStock(MEAL_RECIPE)})` });
    if (this.state.meal >= this.state.storageCap) return client.send("buildError", { reason: "보관 공간이 없어요 (창고를 지으세요)" });
    this.pay(MEAL_RECIPE);
    this.gain({ meal: 1 });
    this.floatAt(player.x, player.y - 30, "🍲 +1", "#ffe066", client.sessionId);
  }

  /** 누구나: 회복식 먹기 */
  private handleEat(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver) return;
    if (this.state.meal <= 0) return client.send("buildError", { reason: "회복식이 없어요" });
    if (player.hp >= player.maxHp) return client.send("buildError", { reason: "체력이 가득 찼어요" });
    this.state.meal--;
    const healed = Math.min(MEAL_HEAL, player.maxHp - player.hp);
    player.hp += healed;
    this.floatAt(player.x, player.y - 30, `🍲 +${healed}`, "#5cff8a", client.sessionId);
  }

  /** 테스트용 (DEBUG_COMMANDS=1 일 때만) */
  private handleDebug(client: Client, msg: unknown) {
    const action = (msg as { action?: string } | null)?.action;
    if (action === "skipPhase") {
      // { action: "skipPhase", ms: 12000 } 이면 지금 단계를 그만큼만 남김 (밤 경고 테스트)
      const ms = Number((msg as { ms?: unknown }).ms);
      this.state.phaseLeft = Number.isFinite(ms) && ms > 0 ? Math.min(ms, this.state.phaseDuration) : TICK_MS;
    }
    else if (action === "god") {
      // 테스트용: 피해 안 받기 켜기/끄기 (suicide 는 그대로 됨)
      const rt = this.runtime.get(client.sessionId);
      if (rt) rt.god = !rt.god;
    } else if (action === "perf") {
      // 최근 200틱(10초) 처리 시간
      const t = this.tickTimes;
      const avg = t.reduce((a, b) => a + b, 0) / Math.max(1, t.length);
      client.send("perf", { avgMs: Math.round(avg * 100) / 100, maxMs: Math.round(Math.max(0, ...t) * 100) / 100, monsters: this.monsters.count, resources: this.state.resources.size });
    } else if (action === "suicide") this.damagePlayer(client.sessionId, 255);
    else if (action === "kills") {
      const p = this.state.players.get(client.sessionId);
      const n = Number((msg as { n?: unknown }).n);
      if (p && Number.isInteger(n) && n > 0) p.kills += n;
    } else if (action === "spawn") {
      // { action: "spawn", kind: "zombie", dx: 60, dy: 0 } — 내 위치 기준
      const p = this.state.players.get(client.sessionId);
      const m = msg as { kind?: unknown; dx?: unknown; dy?: unknown };
      const kind = m.kind === "wolf" ? "wolf" : "zombie";
      // n 마리를 주면 웨이브처럼 화면 밖 링에 (성능 테스트)
      const n = Math.min(300, Math.max(1, Number((msg as { n?: unknown }).n) || 1));
      if (n > 1) for (let i = 0; i < n; i++) this.monsters.spawnRandom(kind);
      else if (p) this.monsters.spawnAt(kind, p.x + (Number(m.dx) || 0), p.y + (Number(m.dy) || 0));
    } else if (action === "hurtBuildings") {
      // 모든 건물 체력 절반 (수리 테스트)
      this.state.buildings.forEach((b) => (b.hp = Math.max(1, Math.floor(b.hp / 2))));
    } else if (action === "finishBuilds") {
      this.structures.finishAll();
    } else if (action === "give") {
      // { action: "give", res: { iron: 10 } } — 보관 한도 무시
      const res = (msg as { res?: Record<string, unknown> }).res ?? {};
      for (const id of RESOURCE_TYPE_IDS) {
        const v = Number(res[id]);
        if (Number.isInteger(v) && v > 0) this.state[id] += v;
      }
    }
  }

  /** 환생 화면에서 능력치를 바꿨을 때. 게임 오버 중이면 바로, 판 도중이면 다음 판부터 적용 */
  private handleSetStats(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    if (!player || !rt) return;
    const checked = validateLevels((msg as { levels?: unknown } | null)?.levels);
    if (!checked.ok) return client.send("statsRejected", { reason: checked.reason });
    if (this.state.gameOver) {
      rt.pending = undefined;
      this.applyLevels(player, rt, checked.levels);
    } else {
      rt.pending = checked.levels;
    }
  }

  /** 게임 오버 화면 "바로 시작": 모두 누르면 기다리지 않고 새 판 */
  private handleReady(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (!player || !this.state.gameOver) return;
    player.ready = true;
    let all = true;
    this.state.players.forEach((p) => {
      if (!p.ready) all = false;
    });
    if (all) this.restartTimer = 0;
  }

  private handleBuild(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    if (!player || !rt || player.dead || this.state.gameOver || typeof msg !== "object" || msg === null) return;
    const { kind, tx, ty } = msg as Record<string, unknown>;
    if (!isBuildingKind(kind) || typeof tx !== "number" || typeof ty !== "number") return;

    const cls = classOf(player.cls);
    const error = validatePlacement(kind, tx, ty, {
      isOccupied: (x, y) => this.occupancy.has(`${x},${y}`),
      players: [...this.state.players.values()].filter((p) => !p.dead),
      builder: player,
      stock: this.stock(),
      discountLevel: rt.levels.discount,
      classCostMul: cls.buildCostMul,
      completed: this.structures.completed,
    });
    if (error) {
      client.send("buildError", { reason: error });
      return;
    }

    const def = BUILDINGS[kind];
    this.pay(buildCost(kind, rt.levels.discount, cls.buildCostMul));
    // 그 자리의 나무/돌/광석은 남은 만큼 캐서(재료 획득) 치운다
    this.clearResourcesAt(tx, ty, client.sessionId, rt, cls);

    const building = new Building();
    building.kind = kind;
    building.tx = tx;
    building.ty = ty;
    building.hp = def.maxHp;
    building.maxHp = def.maxHp;
    building.owner = client.sessionId;
    const id = `b${this.nextBuildingId++}`;
    this.structures.add(id, building, cls.buildSpeedMul);
    this.state.buildings.set(id, building);
    this.occupancy.set(`${tx},${ty}`, { id, kind });
    this.monsters.markDirty();
  }

  /** 건설 자리의 자원을 한 번에 캐고 맵에서 없앤다 (다시 자라지 않음) */
  private clearResourcesAt(tx: number, ty: number, by: string, rt: PlayerRuntime, cls: ClassDef) {
    const candidates: (ResourceEntry & { kind: string })[] = [];
    this.resourceGrid.query((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, TILE_SIZE * 2, (e) => {
      candidates.push({ ...e, kind: e.node.kind });
    });
    for (const c of resourcesOnTile(tx, ty, candidates)) {
      const entry = this.resourceEntries.find((e) => e.id === c.id);
      if (!entry) continue;
      const { node } = entry;
      if (node.alive && node.hp > 0) {
        const def = RESOURCES[node.kind as ResourceKind];
        rt.gatherFrac += node.hp * def.perHit * gatherMultiplier(rt.levels.gather) * cls.gatherMul;
        const amount = Math.floor(rt.gatherFrac + 1e-9);
        rt.gatherFrac -= amount;
        const got = this.gain({ [def.gives]: amount })[def.gives] ?? 0;
        const event: HarvestEvent = { nodeId: entry.id, by, resource: def.gives, amount: got, full: got < amount, cleared: true };
        this.broadcast("harvest", event);
      }
      this.removeResource(entry);
    }
  }

  private removeResource(entry: ResourceEntry) {
    this.resourceGrid.remove(entry);
    this.resourceEntries = this.resourceEntries.filter((e) => e !== entry);
    this.respawnAt.delete(entry.id);
    this.state.resources.delete(entry.id);
    this.monsters.markDirty();
  }

  // ───────────────────────── 낮 건너뛰기 (준비 완료) ─────────────────────────

  /** 준비 완료 켜기/끄기. 살아있는(직업을 고른) 플레이어 전원이 누르면 바로 밤 */
  private handleNightReady(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    if (!p || p.dead || p.picking || this.state.gameOver || this.state.phase !== "day") return;
    const want = (msg as { ready?: unknown } | null)?.ready;
    p.nightReady = typeof want === "boolean" ? want : !p.nightReady;
    this.updateNightReady();
  }

  private updateNightReady() {
    let needed = 0;
    let count = 0;
    this.state.players.forEach((p) => {
      if (p.dead || p.picking) return;
      needed++;
      if (p.nightReady) count++;
    });
    this.state.readyNeeded = needed;
    this.state.readyCount = count;
    if (this.state.phase === "day" && !this.state.gameOver && needed > 0 && count === needed) {
      console.log(`[room ${this.roomId}] everyone ready → night`);
      this.startNight();
    }
  }

  /** 낮/밤이 바뀌거나 새 판: 모두 준비 해제 */
  private resetNightReady() {
    this.state.players.forEach((p) => (p.nightReady = false));
    this.updateNightReady();
  }

  /** 철거: 내 건물(또는 지은 사람이 나간 건물)만, 재료 50% 환불 */
  private handleDemolish(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver || typeof msg !== "object" || msg === null) return;
    const { tx, ty } = msg as Record<string, unknown>;
    if (typeof tx !== "number" || typeof ty !== "number") return;

    const entry = this.occupancy.get(`${tx},${ty}`);
    const b = entry && this.state.buildings.get(entry.id);
    if (!entry || !b) return client.send("buildError", { reason: "철거할 건물이 없어요" });
    if (b.owner !== client.sessionId && this.state.players.has(b.owner)) {
      return client.send("buildError", { reason: "다른 사람이 지은 건물이에요" });
    }
    const cx = (tx + 0.5) * TILE_SIZE;
    const cy = (ty + 0.5) * TILE_SIZE;
    if (Math.hypot(player.x - cx, player.y - cy) > BUILD_RANGE) return client.send("buildError", { reason: "너무 멀어요" });

    this.gain(refundFor(b.kind as BuildingKind));
    this.removeBuilding(entry.id);
  }

  // ───────────────────────── 맵 생성 ─────────────────────────

  /** 나무/돌을 랜덤 배치. 상태에 들어가므로 모든 클라이언트가 같은 맵을 본다. */
  private generateResources() {
    const center = MAP_SIZE / 2;
    const margin = EDGE_MARGIN;
    this.resourceGrid.clear();
    this.resourceEntries = [];

    for (const kind of Object.keys(RESOURCES) as ResourceKind[]) {
      const def = RESOURCES[kind];
      let made = 0;
      for (let attempt = 0; made < def.count && attempt < def.count * 50; attempt++) {
        const x = Math.round(margin + Math.random() * (MAP_SIZE - margin * 2));
        const y = Math.round(margin + Math.random() * (MAP_SIZE - margin * 2));
        // 시작 지점(중앙) 주변은 드물게 (shared/src/data/world.ts)
        if (Math.random() >= resourceDensityAt(Math.hypot(x - center, y - center))) continue;
        // 자원끼리 겹치지 않고 사이로 지나갈 틈을 둔다
        const gap = (e: ResourceEntry) => Math.hypot(e.x - x, e.y - y) < e.r + def.radius + PLAYER_RADIUS * 2 + 6;
        if (this.resourceEntries.some(gap)) continue;
        // 한 칸에 자원 하나 (길찾기 격자와 맞추기 위해)
        const tile = (e: { x: number; y: number }) => `${Math.floor(e.x / TILE_SIZE)},${Math.floor(e.y / TILE_SIZE)}`;
        if (this.resourceEntries.some((e) => tile(e) === tile({ x, y }))) continue;

        const node = new ResourceNode();
        node.kind = kind;
        node.x = x;
        node.y = y;
        node.hp = def.hp;
        const id = `r${this.nextResourceId++}`;
        this.state.resources.set(id, node);
        const entry = { id, node, x, y, r: def.radius };
        this.resourceEntries.push(entry);
        this.resourceGrid.insert(entry);
        made++;
      }
    }
  }

  private findSpawnPoint() {
    const center = MAP_SIZE / 2;
    for (let attempt = 0; attempt < 200; attempt++) {
      const spread = 80 + attempt * 4;
      const x = center + (Math.random() - 0.5) * spread;
      const y = center + (Math.random() - 0.5) * spread;
      const pushed = moveStep(x, y, { x: 0, y: 0 }, 0, this.world);
      if (Math.hypot(pushed.x - x, pushed.y - y) < 0.01) return { x, y };
    }
    return { x: center, y: center };
  }

  private nextFreeColor(): number {
    const used = new Set<number>();
    this.state.players.forEach((p) => used.add(p.color));
    for (let i = 0; i < this.maxClients; i++) {
      if (!used.has(i)) return i;
    }
    return 0;
  }

  private async generateRoomCode(): Promise<string> {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = "";
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      }
      const existing = await matchMaker.query({ roomId: code });
      if (existing.length === 0) return code;
    }
    throw new Error("방 코드를 만들 수 없습니다");
  }
}

