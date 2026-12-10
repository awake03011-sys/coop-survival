import { Client, Room, matchMaker } from "@colyseus/core";
import {
  ATTACK_ARC_COS,
  ATTACK_COOLDOWN_MS,
  ATTACK_REACH,
  BUILD_RANGE,
  BUILDINGS,
  blocksMover,
  DAY_REGEN_PER_SEC,
  isBuildingKind,
  MAP_SIZE,
  MAX_PLAYERS,
  PLAYER_RADIUS,
  RESOURCES,
  refundFor,
  ResourceKind,
  RESTART_DELAY_MS,
  TICK_DT,
  TICK_MS,
  TILE_SIZE,
} from "../../../shared/src/constants";
import type { BuildingKind } from "../../../shared/src/constants";
import type { HarvestEvent, SwingEvent } from "../../../shared/src/messages";
import { CollisionWorld, clampInput, findFreeSpot, isStuck, moveStep } from "../../../shared/src/movement";
import { validatePlacement } from "../../../shared/src/placement";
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
import { Building, GameState, Player, ResourceNode } from "./schema";

// 헷갈리는 글자(0/O, 1/I)는 제외
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 4;

/** 한 틱에 처리할 최대 입력 수 (네트워크 지연으로 몰려 온 입력 따라잡기용) */
const MAX_INPUTS_PER_TICK = 3;
const MAX_QUEUED_INPUTS = 10;
const SPAWN_CLEAR_RADIUS = 120;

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
    buildingIdAt: (tx, ty) => this.occupancy.get(`${tx},${ty}`)?.id,
    damageBuilding: (id, amount) => this.damageBuilding(id, amount),
    damagePlayer: (id, amount) => this.damagePlayer(id, amount),
    broadcast: (type, message) => this.broadcast(type, message),
  });

  async onCreate() {
    // 친구 초대용 짧은 방 코드 (예: ABCD) 를 roomId 로 사용
    this.roomId = await this.generateRoomCode();

    this.state.mapWidth = MAP_SIZE;
    this.state.mapHeight = MAP_SIZE;
    this.newGame();

    this.setPatchRate(TICK_MS);
    this.setSimulationInterval(() => this.update(), TICK_MS);

    this.onMessage("input", (client, msg: unknown) => this.handleInput(client, msg));
    this.onMessage("attack", (client, msg: unknown) => this.handleAttack(client, msg));
    this.onMessage("build", (client, msg: unknown) => this.handleBuild(client, msg));
    this.onMessage("demolish", (client, msg: unknown) => this.handleDemolish(client, msg));
    this.onMessage("setStats", (client, msg: unknown) => this.handleSetStats(client, msg));
    this.onMessage("ready", (client) => this.handleReady(client));
    if (config.debugCommands) {
      this.onMessage("debug", (client, msg: unknown) => this.handleDebug(client, msg));
      console.log(`[room ${this.roomId}] ⚠️ DEBUG_COMMANDS 켜짐`);
    }

    console.log(`[room ${this.roomId}] created`);
  }

  onJoin(client: Client, options?: { levels?: unknown }) {
    const player = new Player();
    player.color = this.nextFreeColor();
    player.name = `P${player.color + 1}`;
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
    const rt: PlayerRuntime = { queue: [], lastQueuedSeq: 0, lastAttackAt: 0, regen: 0, levels, gatherFrac: 0 };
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

    // 4) 몬스터
    this.monsters.update(TICK_MS, now);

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
    this.state.players.forEach((p) => {
      if (!p.dead) return;
      p.dead = false;
      p.hp = p.maxHp;
      this.unstick(p); // 유령일 때 벽 안에 있었으면 가까운 빈칸으로
    });
  }

  /** 새 판: 맵/건물/자원/몬스터 초기화 */
  private newGame() {
    this.monsters.clearAll();
    for (const id of [...this.state.buildings.keys()]) this.state.buildings.delete(id);
    this.occupancy.clear();
    for (const id of [...this.state.resources.keys()]) this.state.resources.delete(id);
    this.respawnAt.clear();
    this.generateResources();

    this.gameNumber++;
    this.state.wood = config.startResources;
    this.state.stone = config.startResources;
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
    p.maxHp = maxHpFor(levels.hp);
    p.hp = Math.min(p.hp, p.maxHp);
  }

  private addStock(amount: number) {
    this.state.wood += amount;
    this.state.stone += amount;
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
    p.hp = Math.max(0, p.hp - amount);
    if (p.hp === 0) {
      p.dead = true;
      this.monsters.markDirty();
      this.checkGameOver();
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

  /** 공격: 조준 방향 부채꼴 안의 몬스터를 모두 때리고, 없으면 자원 채집 */
  private handleAttack(client: Client, msg: unknown) {
    const rt = this.runtime.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!rt || !player || player.dead || this.state.gameOver) return;

    const now = Date.now();
    if (now - rt.lastAttackAt < ATTACK_COOLDOWN_MS * 0.8) return; // 네트워크 지터 감안
    rt.lastAttackAt = now;

    const raw = (typeof msg === "object" && msg !== null ? msg : {}) as Record<string, unknown>;
    const aim = clampInput(Number(raw.ax), Number(raw.ay));
    const aimLen = Math.hypot(aim.x, aim.y);
    const hasAim = aimLen > 0.1;
    if (hasAim) {
      aim.x /= aimLen;
      aim.y /= aimLen;
    }

    const swing: SwingEvent = { id: client.sessionId, ax: aim.x, ay: aim.y };
    this.broadcast("swing", swing, { except: client });

    // 1) 몬스터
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
      const damage = damageFor(rt.levels.damage);
      for (const h of hits) {
        if (this.monsters.damage(h.id, damage, client.sessionId, h.dx, h.dy)) player.kills++;
      }
      return;
    }

    // 2) 자원: 사거리 안(조준 방향 앞쪽) 가장 가까운 것
    let target: ResourceEntry | undefined;
    let bestDist = Infinity;
    this.resourceGrid.query(player.x, player.y, PLAYER_RADIUS + 20 + ATTACK_REACH, (e) => {
      if (!e.node.alive) return;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > PLAYER_RADIUS + e.r + ATTACK_REACH || d >= bestDist) return;
      if (hasAim && (dx * aim.x + dy * aim.y) / (d || 1) < 0) return;
      bestDist = d;
      target = e;
    });
    if (!target) return;

    const { id, node } = target;
    const def = RESOURCES[node.kind as ResourceKind];
    node.hp = Math.max(0, node.hp - 1);
    // 채집량 능력치: 소수점은 모아 뒀다가 1이 되면 지급
    rt.gatherFrac += def.perHit * gatherMultiplier(rt.levels.gather);
    const amount = Math.floor(rt.gatherFrac + 1e-9);
    rt.gatherFrac -= amount;
    this.state[def.gives] += amount;

    const event: HarvestEvent = { nodeId: id, by: client.sessionId, resource: def.gives, amount };
    this.broadcast("harvest", event);

    if (node.hp === 0) {
      node.alive = false;
      this.respawnAt.set(id, now + def.respawnMs);
      this.monsters.markDirty();
    }
  }

  /** 테스트용 (DEBUG_COMMANDS=1 일 때만) */
  private handleDebug(client: Client, msg: unknown) {
    const action = (msg as { action?: string } | null)?.action;
    if (action === "skipPhase") this.state.phaseLeft = TICK_MS;
    else if (action === "suicide") this.damagePlayer(client.sessionId, 255);
    else if (action === "kills") {
      const p = this.state.players.get(client.sessionId);
      const n = Number((msg as { n?: unknown }).n);
      if (p && Number.isInteger(n) && n > 0) p.kills += n;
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

    const error = validatePlacement(kind, tx, ty, {
      isOccupied: (x, y) => this.occupancy.has(`${x},${y}`),
      resources: this.state.resources.values(),
      players: [...this.state.players.values()].filter((p) => !p.dead),
      builder: player,
      stock: { wood: this.state.wood, stone: this.state.stone },
      discountLevel: rt.levels.discount,
    });
    if (error) {
      client.send("buildError", { reason: error });
      return;
    }

    const def = BUILDINGS[kind];
    const cost = buildCost(kind, rt.levels.discount);
    this.state.wood -= cost.wood ?? 0;
    this.state.stone -= cost.stone ?? 0;

    const building = new Building();
    building.kind = kind;
    building.tx = tx;
    building.ty = ty;
    building.hp = def.maxHp;
    building.maxHp = def.maxHp;
    building.owner = client.sessionId;
    const id = `b${this.nextBuildingId++}`;
    this.state.buildings.set(id, building);
    this.occupancy.set(`${tx},${ty}`, { id, kind });
    this.monsters.markDirty();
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

    const refund = refundFor(b.kind as BuildingKind);
    this.state.wood += refund.wood;
    this.state.stone += refund.stone;
    this.removeBuilding(entry.id);
  }

  // ───────────────────────── 맵 생성 ─────────────────────────

  /** 나무/돌을 랜덤 배치. 상태에 들어가므로 모든 클라이언트가 같은 맵을 본다. */
  private generateResources() {
    const center = MAP_SIZE / 2;
    const margin = TILE_SIZE * 2; // 가장자리는 몬스터 스폰 공간으로 비움
    this.resourceGrid.clear();
    this.resourceEntries = [];

    for (const kind of Object.keys(RESOURCES) as ResourceKind[]) {
      const def = RESOURCES[kind];
      let made = 0;
      for (let attempt = 0; made < def.count && attempt < def.count * 50; attempt++) {
        const x = Math.round(margin + Math.random() * (MAP_SIZE - margin * 2));
        const y = Math.round(margin + Math.random() * (MAP_SIZE - margin * 2));
        if (Math.hypot(x - center, y - center) < SPAWN_CLEAR_RADIUS) continue;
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

