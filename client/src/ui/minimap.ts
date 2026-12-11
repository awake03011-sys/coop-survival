import { Room } from "colyseus.js";
import { ALTAR, BUILDINGS, MONSTERS, MonsterKind, NEST, NESTS } from "../../../shared/src/constants";
import { PLAYER_COLORS } from "../config";

/** 미니맵 색 */
const COLORS = {
  ground: "#2f5a2a",
  border: "rgba(255,255,255,0.35)",
  tree: "#1d3f1a",
  rock: "#8a8a93",
  ore_vein: "#8a6440",
  copper_vein: "#d9824a",
  gold_vein: "#f2c230",
  crystal_node: "#7fd0ff",
  boss: "#ff2fd0",
  elite: "#ffc93a",
  building: "#d9c08a",
  wall: "#bfae8a",
  light: "#ffb347",
  monster: "#ff3b30",
  view: "rgba(255,255,255,0.55)",
};

/** 다시 그리는 간격 (ms) */
const REDRAW_MS = 100;
/** 지형(자원) 층을 다시 그리는 최소 간격 */
const TERRAIN_MS = 1000;

/**
 * 오른쪽 위 미니맵: 맵 전체를 작게.
 * - 자원(나무/돌/광석) 점, 기지(건물), 내 위치(흰 테두리 + 방향), 동료, 지금 화면 영역
 * - 밤에는 몬스터를 빨간 점으로 (어느 방향에서 오는지)
 * - 누르면 크게 / 작게
 */
export class Minimap {
  private ctx: CanvasRenderingContext2D;
  private terrain = document.createElement("canvas");
  private terrainDirty = true;
  private terrainAt = -Infinity;
  private lastDraw = -Infinity;
  private size = 0;

  constructor(private room: Room, private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    canvas.hidden = false;
    canvas.addEventListener("click", () => {
      canvas.classList.toggle("big");
      this.size = 0; // 크기 다시 계산
      this.terrainDirty = true;
    });
  }

  markTerrainDirty() {
    this.terrainDirty = true;
  }

  update(now: number, me: { x: number; y: number } | undefined, view: { x: number; y: number; width: number; height: number }) {
    if (now - this.lastDraw < REDRAW_MS) return;
    this.lastDraw = now;
    const state = this.room.state;
    const mapW = state.mapWidth || 1;
    const mapH = state.mapHeight || 1;

    // 화면에 보이는 크기 × 기기 배율로 캔버스 해상도 맞추기
    const css = this.canvas.clientWidth;
    if (css === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(css * dpr);
    if (px !== this.size) {
      this.size = px;
      this.canvas.width = px;
      this.canvas.height = Math.round(px * (mapH / mapW));
      this.terrain.width = this.canvas.width;
      this.terrain.height = this.canvas.height;
      this.terrainDirty = true;
    }
    const W = this.canvas.width;
    const H = this.canvas.height;
    const sx = W / mapW;
    const sy = H / mapH;

    if (this.terrainDirty && now - this.terrainAt >= TERRAIN_MS) {
      this.drawTerrain(sx, sy, dpr);
      this.terrainDirty = false;
      this.terrainAt = now;
    }

    const g = this.ctx;
    g.clearRect(0, 0, W, H);
    g.drawImage(this.terrain, 0, 0);

    // 기지 (건물)
    const cell = Math.max(2 * dpr, 32 * sx);
    state.buildings.forEach((b: any) => {
      const def = BUILDINGS[b.kind as keyof typeof BUILDINGS];
      g.fillStyle = def?.light && b.progress >= 100 ? COLORS.light : def?.category === "defense" || def?.category === "trap" ? COLORS.wall : COLORS.building;
      g.fillRect(b.tx * 32 * sx, b.ty * 32 * sy, cell, cell);
    });

    // 몬스터 (밤): 어두운 테두리의 빨간 점
    g.fillStyle = COLORS.monster;
    g.strokeStyle = "rgba(0,0,0,0.7)";
    g.lineWidth = 0.8 * dpr;
    const mr = 2.2 * dpr;
    const bosses: any[] = [];
    const elites: any[] = [];
    state.monsters.forEach((m: any) => {
      if ((m.nest ?? -1) >= 0) return; // 둥지 몹은 둥지 표시로 대신
      if (MONSTERS[m.kind as MonsterKind]?.boss) return void bosses.push(m);
      if (m.elite) return void elites.push(m);
      g.beginPath();
      g.arc(m.x * sx, m.y * sy, mr, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    });
    // 엘리트: 조금 큰 금색 점
    g.fillStyle = COLORS.elite;
    for (const m of elites) {
      g.beginPath();
      g.arc(m.x * sx, m.y * sy, mr * 1.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    // 보스: 크게 깜빡이는 분홍 점
    for (const b of bosses) {
      g.fillStyle = COLORS.boss;
      g.strokeStyle = "#fff";
      g.lineWidth = 1.2 * dpr;
      g.beginPath();
      g.arc(b.x * sx, b.y * sy, (4 + Math.sin(now / 150)) * dpr, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }

    // 수호자 둥지: 테마 색 원 (처치하면 ✓), 가운데 제단: 보라 마름모
    const down = state.guardiansDown ?? 0;
    NESTS.forEach((n, i) => {
      const dead = (down & (1 << i)) !== 0;
      const x = n.x * sx;
      const y = n.y * sy;
      const r = Math.max(4 * dpr, NEST.aggroRadius * sx * 0.55);
      g.globalAlpha = dead ? 0.45 : 0.9;
      g.fillStyle = n.color;
      g.strokeStyle = "#000";
      g.lineWidth = 1.2 * dpr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.globalAlpha = 1;
      g.strokeStyle = dead ? "#ffffff" : "#000";
      g.lineWidth = 1.8 * dpr;
      g.beginPath();
      if (dead) {
        // ✓ 처치 표시
        g.moveTo(x - r * 0.5, y);
        g.lineTo(x - r * 0.1, y + r * 0.45);
        g.lineTo(x + r * 0.55, y - r * 0.45);
      } else {
        // 해골 대신 단순한 X (위험)
        g.moveTo(x - r * 0.4, y - r * 0.4);
        g.lineTo(x + r * 0.4, y + r * 0.4);
        g.moveTo(x + r * 0.4, y - r * 0.4);
        g.lineTo(x - r * 0.4, y + r * 0.4);
      }
      g.stroke();
    });
    {
      const x = ALTAR.x * sx;
      const y = ALTAR.y * sy;
      const r = 4 * dpr;
      g.fillStyle = (state.cores ?? 0) >= 4 ? `rgba(255,47,208,${0.7 + 0.3 * Math.sin(now / 200)})` : "#b070ff";
      g.strokeStyle = "#fff";
      g.lineWidth = 1 * dpr;
      g.beginPath();
      g.moveTo(x, y - r);
      g.lineTo(x + r, y);
      g.lineTo(x, y + r);
      g.lineTo(x - r, y);
      g.closePath();
      g.fill();
      g.stroke();
    }

    // 지금 화면 영역
    g.strokeStyle = COLORS.view;
    g.lineWidth = 1 * dpr;
    g.strokeRect(view.x * sx, view.y * sy, view.width * sx, view.height * sy);

    // 동료
    state.players.forEach((p: any, id: string) => {
      if (id === this.room.sessionId) return;
      g.globalAlpha = p.dead ? 0.45 : 1;
      g.fillStyle = `#${PLAYER_COLORS[p.color % PLAYER_COLORS.length].toString(16).padStart(6, "0")}`;
      g.beginPath();
      g.arc(p.x * sx, p.y * sy, 3 * dpr, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#111";
      g.lineWidth = 1 * dpr;
      g.stroke();
    });
    g.globalAlpha = 1;

    // 나 (흰 테두리, 가장 위)
    const mine = state.players.get(this.room.sessionId);
    if (mine && me) {
      g.fillStyle = `#${PLAYER_COLORS[mine.color % PLAYER_COLORS.length].toString(16).padStart(6, "0")}`;
      g.beginPath();
      g.arc(me.x * sx, me.y * sy, 3.6 * dpr, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#fff";
      g.lineWidth = 1.6 * dpr;
      g.stroke();
    }

    // 테두리 (밤엔 빨갛게 깜빡여서 몬스터 경계)
    const night = state.phase === "night" && (state.hostiles ?? 0) > 0;
    g.strokeStyle = night ? `rgba(255,59,48,${0.5 + 0.4 * Math.sin(now / 250)})` : COLORS.border;
    g.lineWidth = 2 * dpr;
    g.strokeRect(1 * dpr, 1 * dpr, W - 2 * dpr, H - 2 * dpr);
  }

  /** 땅 + 자원 점 (자원이 생기거나 없어질 때만 다시) */
  private drawTerrain(sx: number, sy: number, dpr: number) {
    const g = this.terrain.getContext("2d")!;
    g.fillStyle = COLORS.ground;
    g.fillRect(0, 0, this.terrain.width, this.terrain.height);
    const r = Math.max(0.8 * dpr, 1);
    this.room.state.resources.forEach((n: any) => {
      g.fillStyle = (COLORS as Record<string, string>)[n.kind] ?? COLORS.rock;
      g.globalAlpha = n.alive ? 1 : 0.35;
      g.fillRect(n.x * sx - r, n.y * sy - r, r * 2, r * 2);
    });
    g.globalAlpha = 1;
  }
}
