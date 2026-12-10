import { Client, Room, matchMaker } from "@colyseus/core";
import {
  ATTACK_COOLDOWN_MS,
  ATTACK_REACH,
  BUILDINGS,
  isBuildingKind,
  MAP_SIZE,
  MAX_PLAYERS,
  PLAYER_RADIUS,
  RESOURCES,
  ResourceKind,
  TICK_DT,
  TICK_MS,
  TILE_SIZE,
} from "../../../shared/src/constants";
import type { HarvestEvent } from "../../../shared/src/messages";
import { CollisionWorld, clampInput, moveStep } from "../../../shared/src/movement";
import { validatePlacement } from "../../../shared/src/placement";
import { Building, GameState, Player, ResourceNode } from "./schema";

// 헷갈리는 글자(0/O, 1/I)는 제외
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 4;

/** 한 틱에 처리할 최대 입력 수 (네트워크 지연으로 몰려 온 입력 따라잡기용) */
const MAX_INPUTS_PER_TICK = 3;
const MAX_QUEUED_INPUTS = 10;
const SPAWN_CLEAR_RADIUS = 120;

type QueuedInput = { seq: number; x: number; y: number };
type PlayerRuntime = { queue: QueuedInput[]; lastQueuedSeq: number; lastAttackAt: number };

export class GameRoom extends Room<GameState> {
  maxClients = MAX_PLAYERS;
  state = new GameState();

  private runtime = new Map<string, PlayerRuntime>();
  /** "tx,ty" → building id */
  private occupancy = new Map<string, string>();
  /** 죽은 자원 노드의 재생 시각 */
  private respawnAt = new Map<string, number>();
  private nextBuildingId = 1;

  private world: CollisionWorld = {
    isSolidTile: (tx, ty) => this.occupancy.has(`${tx},${ty}`),
    forEachObstacle: (cb) => {
      this.state.resources.forEach((n) => {
        if (n.alive) cb(n.x, n.y, RESOURCES[n.kind as ResourceKind].radius);
      });
    },
  };

  async onCreate() {
    // 친구 초대용 짧은 방 코드 (예: ABCD) 를 roomId 로 사용
    this.roomId = await this.generateRoomCode();

    this.state.mapWidth = MAP_SIZE;
    this.state.mapHeight = MAP_SIZE;
    this.generateResources();

    this.setPatchRate(TICK_MS);
    this.setSimulationInterval(() => this.update(), TICK_MS);

    this.onMessage("input", (client, msg: unknown) => this.handleInput(client, msg));
    this.onMessage("attack", (client) => this.handleAttack(client));
    this.onMessage("build", (client, msg: unknown) => this.handleBuild(client, msg));

    console.log(`[room ${this.roomId}] created`);
  }

  onJoin(client: Client) {
    const player = new Player();
    player.color = this.nextFreeColor();
    player.name = `P${player.color + 1}`;
    const spawn = this.findSpawnPoint();
    player.x = spawn.x;
    player.y = spawn.y;

    this.state.players.set(client.sessionId, player);
    this.runtime.set(client.sessionId, { queue: [], lastQueuedSeq: 0, lastAttackAt: 0 });
    console.log(`[room ${this.roomId}] ${client.sessionId} joined (${this.clients.length}/${this.maxClients})`);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.runtime.delete(client.sessionId);
    console.log(`[room ${this.roomId}] ${client.sessionId} left`);
  }

  onDispose() {
    console.log(`[room ${this.roomId}] disposed`);
  }

  // ───────────────────────── 시뮬레이션 ─────────────────────────

  private update() {
    // 1) 이동: 클라이언트가 보낸 입력을 순서대로 같은 moveStep 으로 처리 (서버 권한)
    this.state.players.forEach((player, sessionId) => {
      const rt = this.runtime.get(sessionId);
      if (!rt) return;
      for (let i = 0; i < MAX_INPUTS_PER_TICK && rt.queue.length > 0; i++) {
        const input = rt.queue.shift()!;
        const next = moveStep(player.x, player.y, input, TICK_DT, this.world);
        player.x = next.x;
        player.y = next.y;
        player.lastSeq = input.seq;
      }
    });

    // 2) 자원 재생
    const now = Date.now();
    this.respawnAt.forEach((at, id) => {
      if (now < at) return;
      const node = this.state.resources.get(id);
      if (!node) return void this.respawnAt.delete(id);

      const def = RESOURCES[node.kind as ResourceKind];
      let blocked = false;
      this.state.players.forEach((p) => {
        if (Math.hypot(p.x - node.x, p.y - node.y) < def.radius + PLAYER_RADIUS + 2) blocked = true;
      });
      if (blocked) {
        this.respawnAt.set(id, now + 2000); // 누가 서 있으면 잠시 뒤 다시 시도
        return;
      }
      node.hp = def.hp;
      node.alive = true;
      this.respawnAt.delete(id);
    });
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

  private handleAttack(client: Client) {
    const rt = this.runtime.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!rt || !player) return;

    const now = Date.now();
    if (now - rt.lastAttackAt < ATTACK_COOLDOWN_MS * 0.8) return; // 네트워크 지터 감안
    rt.lastAttackAt = now;

    this.broadcast("swing", { id: client.sessionId }, { except: client });

    // 사거리 안에서 가장 가까운 살아있는 자원
    let target: { id: string; node: ResourceNode } | null = null;
    let bestDist = Infinity;
    this.state.resources.forEach((node, id) => {
      if (!node.alive) return;
      const def = RESOURCES[node.kind as ResourceKind];
      const d = Math.hypot(node.x - player.x, node.y - player.y);
      if (d <= PLAYER_RADIUS + def.radius + ATTACK_REACH && d < bestDist) {
        bestDist = d;
        target = { id, node };
      }
    });
    if (!target) return;

    const { id, node } = target as { id: string; node: ResourceNode };
    const def = RESOURCES[node.kind as ResourceKind];
    node.hp = Math.max(0, node.hp - 1);
    this.state[def.gives] += def.perHit;

    const event: HarvestEvent = { nodeId: id, by: client.sessionId, resource: def.gives, amount: def.perHit };
    this.broadcast("harvest", event);

    if (node.hp === 0) {
      node.alive = false;
      this.respawnAt.set(id, now + def.respawnMs);
    }
  }

  private handleBuild(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || typeof msg !== "object" || msg === null) return;
    const { kind, tx, ty } = msg as Record<string, unknown>;
    if (!isBuildingKind(kind) || typeof tx !== "number" || typeof ty !== "number") return;

    const error = validatePlacement(kind, tx, ty, {
      isOccupied: (x, y) => this.occupancy.has(`${x},${y}`),
      resources: this.state.resources.values(),
      players: this.state.players.values(),
      builder: player,
      stock: { wood: this.state.wood, stone: this.state.stone },
    });
    if (error) {
      client.send("buildError", { reason: error });
      return;
    }

    const cost = BUILDINGS[kind].cost;
    this.state.wood -= cost.wood ?? 0;
    this.state.stone -= cost.stone ?? 0;

    const building = new Building();
    building.kind = kind;
    building.tx = tx;
    building.ty = ty;
    const id = `b${this.nextBuildingId++}`;
    this.state.buildings.set(id, building);
    this.occupancy.set(`${tx},${ty}`, id);
  }

  // ───────────────────────── 맵 생성 ─────────────────────────

  /** 나무/돌을 랜덤 배치. 상태에 들어가므로 모든 클라이언트가 같은 맵을 본다. */
  private generateResources() {
    const center = MAP_SIZE / 2;
    const margin = TILE_SIZE;
    const placed: { x: number; y: number; r: number }[] = [];
    let nextId = 1;

    for (const kind of Object.keys(RESOURCES) as ResourceKind[]) {
      const def = RESOURCES[kind];
      let made = 0;
      for (let attempt = 0; made < def.count && attempt < def.count * 50; attempt++) {
        const x = margin + Math.random() * (MAP_SIZE - margin * 2);
        const y = margin + Math.random() * (MAP_SIZE - margin * 2);
        if (Math.hypot(x - center, y - center) < SPAWN_CLEAR_RADIUS) continue;
        // 자원끼리 겹치지 않고 사이로 지나갈 틈을 둔다
        if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + def.radius + PLAYER_RADIUS * 2 + 6)) continue;

        const node = new ResourceNode();
        node.kind = kind;
        node.x = Math.round(x);
        node.y = Math.round(y);
        node.hp = def.hp;
        this.state.resources.set(`r${nextId++}`, node);
        placed.push({ x: node.x, y: node.y, r: def.radius });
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
