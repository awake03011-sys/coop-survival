import { Client, Room, matchMaker } from "@colyseus/core";
import { GameState, Player } from "./schema";

export const TILE_SIZE = 32;
export const MAP_TILES = 50;
const MAP_SIZE = TILE_SIZE * MAP_TILES;
const PLAYER_RADIUS = 14;
const PLAYER_SPEED = 180; // px/s
const TICK_MS = 50; // 20Hz 시뮬레이션 & 패치

// 헷갈리는 글자(0/O, 1/I)는 제외
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 4;

type InputVec = { x: number; y: number };

export class GameRoom extends Room<GameState> {
  maxClients = 4;
  state = new GameState();

  private inputs = new Map<string, InputVec>();

  async onCreate() {
    // 친구 초대용 짧은 방 코드 (예: ABCD) 를 roomId 로 사용
    this.roomId = await this.generateRoomCode();

    this.state.mapWidth = MAP_SIZE;
    this.state.mapHeight = MAP_SIZE;

    this.setPatchRate(TICK_MS);
    this.setSimulationInterval((dt) => this.update(dt), TICK_MS);

    this.onMessage("input", (client, msg: unknown) => {
      this.inputs.set(client.sessionId, sanitizeInput(msg));
    });

    console.log(`[room ${this.roomId}] created`);
  }

  onJoin(client: Client) {
    const player = new Player();
    player.color = this.nextFreeColor();
    player.name = `P${player.color + 1}`;
    // 맵 중앙 근처 랜덤 위치에 스폰
    player.x = MAP_SIZE / 2 + (Math.random() - 0.5) * 160;
    player.y = MAP_SIZE / 2 + (Math.random() - 0.5) * 160;

    this.state.players.set(client.sessionId, player);
    this.inputs.set(client.sessionId, { x: 0, y: 0 });
    console.log(`[room ${this.roomId}] ${client.sessionId} joined (${this.clients.length}/${this.maxClients})`);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.inputs.delete(client.sessionId);
    console.log(`[room ${this.roomId}] ${client.sessionId} left`);
  }

  onDispose() {
    console.log(`[room ${this.roomId}] disposed`);
  }

  /** 서버 권한 이동: 클라이언트는 입력 방향만 보내고, 위치는 서버가 계산한다. */
  private update(dtMs: number) {
    const dt = dtMs / 1000;
    const min = PLAYER_RADIUS;
    const max = MAP_SIZE - PLAYER_RADIUS;

    this.state.players.forEach((player, sessionId) => {
      const input = this.inputs.get(sessionId);
      if (!input || (input.x === 0 && input.y === 0)) return;

      player.x = clamp(player.x + input.x * PLAYER_SPEED * dt, min, max);
      player.y = clamp(player.y + input.y * PLAYER_SPEED * dt, min, max);
    });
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

/** 잘못된/악의적인 입력 방지: 숫자만 허용하고 길이를 최대 1로 제한 */
function sanitizeInput(msg: unknown): InputVec {
  if (typeof msg !== "object" || msg === null) return { x: 0, y: 0 };
  const { x, y } = msg as Record<string, unknown>;
  let vx = typeof x === "number" && Number.isFinite(x) ? x : 0;
  let vy = typeof y === "number" && Number.isFinite(y) ? y : 0;
  const len = Math.hypot(vx, vy);
  if (len > 1) {
    vx /= len;
    vy /= len;
  }
  return { x: vx, y: vy };
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
