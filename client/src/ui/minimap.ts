import { Room } from "colyseus.js";
import { ADV, AdvGeometry, SITE, ALTAR, BUILDINGS, dangerAt, LANDMARKS, MONSTERS, moonPercent, MonsterKind, NEST, NESTS, RIVAL, RIVALS, RIVAL_SURRENDER, REGIONS, ourRaceProgress } from "../../../shared/src/constants";
import type { FogStore } from "../adventure/fogStore";
import { groundColor } from "../adventure/AdventureView";

/** 16단계 모험 모드: 지역 색 땅 + 탐험 안개 + 마을 */
export interface MinimapAdventure {
  geo: AdvGeometry;
  fog: FogStore;
}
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

  /** 16단계: 안개 (칸 하나 = 1픽셀, 늘려서 그림) */
  private fogCanvas = document.createElement("canvas");
  private fogVersion = -1;
  private fogDrawnAt = -Infinity;

  constructor(private room: Room, private canvas: HTMLCanvasElement, private adv?: MinimapAdventure) {
    this.ctx = canvas.getContext("2d")!;
    canvas.hidden = false;
    canvas.addEventListener("click", (e) => {
      // 17단계: 순간이동 목적지 고르는 중이면 누른 곳의 돌로 (빈 곳이면 취소)
      if (this.picking) return this.pickAt(e.clientX, e.clientY);
      // 59-2단계: 운영자 순간이동 — 누른 곳의 맵 좌표로
      if (this.pointPick) return this.pointAt(e.clientX, e.clientY);
      canvas.classList.toggle("big");
      this.size = 0; // 크기 다시 계산
      this.terrainDirty = true;
    });
  }

  /** 17단계: 순간이동 목적지 고르기 (큰 지도를 열고, 켜진 돌을 누르면 onPick) */
  private picking?: { targets: { id: string; x: number; y: number }[]; onPick: (id: string) => void };

  /** 59-2단계 운영자 순간이동: 큰 지도를 열고 누른 곳 (맵 좌표) */
  private pointPick?: (x: number, y: number) => void;
  pickPoint(onPick: (x: number, y: number) => void) {
    this.pointPick = onPick;
    this.setBig(true);
    this.canvas.classList.add("picking");
  }
  private pointAt(clientX: number, clientY: number) {
    const fn = this.pointPick!;
    this.pointPick = undefined;
    this.canvas.classList.remove("picking");
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * (this.room.state.mapWidth || 1);
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * (this.room.state.mapHeight || 1);
    this.setBig(false);
    fn(x, y);
  }

  get isPicking() {
    return !!this.picking;
  }

  pickWarp(targets: { id: string; x: number; y: number }[], onPick: (id: string) => void) {
    this.picking = { targets, onPick };
    this.setBig(true);
    this.canvas.classList.add("picking");
  }

  cancelPick() {
    if (!this.picking) return;
    this.picking = undefined;
    this.canvas.classList.remove("picking");
    this.setBig(false);
  }

  get isBig() {
    return this.canvas.classList.contains("big");
  }

  setBig(on: boolean) {
    if (this.canvas.classList.contains("big") === on) return;
    this.canvas.classList.toggle("big", on);
    this.size = 0;
    this.terrainDirty = true;
  }

  /** 누른 화면 좌표 → 가장 가까운 목적지 돌 (지도에서 22px 안) */
  private pickAt(clientX: number, clientY: number) {
    const pick = this.picking!;
    const rect = this.canvas.getBoundingClientRect();
    const mapPx = this.room.state.mapWidth;
    const k = rect.width / mapPx;
    let best: string | null = null;
    let bestD = 22;
    for (const t of pick.targets) {
      const d = Math.hypot(rect.left + t.x * k - clientX, rect.top + t.y * k - clientY);
      if (d < bestD) {
        bestD = d;
        best = t.id;
      }
    }
    this.cancelPick();
    if (best) pick.onPick(best);
  }

  markTerrainDirty() {
    // 모험 모드 땅은 자원을 그리지 않으니 크기가 바뀔 때만 다시 그림
    if (this.adv) return;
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
    if (this.adv) return this.drawAdventure(now, g, W, H, sx, sy, dpr, me, view);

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
      if (m.team > 0 && MONSTERS[m.kind as MonsterKind]?.structure) return; // AI 마을 건물은 마을 표시로
      if (MONSTERS[m.kind as MonsterKind]?.secret) return; // 56단계: 히든 보스는 미니맵에 안 나옴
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
    // 22단계: 악몽 꼬마용 마을
    this.drawRivalsCached(g, W, H, sx, sy, dpr, this.canvas.classList.contains("big"));
    this.drawEvents(g, sx, sy, dpr, this.canvas.classList.contains("big"));

    // 지금 화면 영역
    g.strokeStyle = COLORS.view;
    g.lineWidth = 1 * dpr;
    g.strokeRect(view.x * sx, view.y * sy, view.width * sx, view.height * sy);

    this.drawBots(g, state, sx, sy, dpr);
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

  /**
   * 16단계 모험 모드: 지역 색 땅 위에 안개, 마을·장소·건물·동료·나.
   * 맵이 아주 커서 자원 점은 그리지 않음 (멀리 있는 자원은 받지도 않음)
   */
  private drawAdventure(
    now: number,
    g: CanvasRenderingContext2D,
    W: number,
    H: number,
    sx: number,
    sy: number,
    dpr: number,
    me: { x: number; y: number } | undefined,
    view: { x: number; y: number; width: number; height: number },
  ) {
    const state = this.room.state;
    const { geo, fog } = this.adv!;
    const big = this.canvas.classList.contains("big");
    // 건설 구역
    g.strokeStyle = "rgba(255,233,168,0.7)";
    g.lineWidth = 1 * dpr;
    g.beginPath();
    g.arc(geo.villageX * sx, geo.villageY * sy, Math.max(3 * dpr, ADV.buildRadiusTiles * 32 * sx), 0, Math.PI * 2);
    g.stroke();
    // 건물 (마을)
    const cell = Math.max(1.5 * dpr, 32 * sx);
    g.fillStyle = COLORS.building;
    state.buildings.forEach((b: any) => g.fillRect(b.tx * 32 * sx, b.ty * 32 * sy, cell, cell));
    // 안개 (1초에 한 번까지만 다시 만듦)
    if (fog.bits) {
      if (fog.version !== this.fogVersion && now - this.fogDrawnAt > 1000) {
        this.fogVersion = fog.version;
        this.fogDrawnAt = now;
        this.redrawFog(fog);
      }
      g.imageSmoothingEnabled = true;
      g.drawImage(this.fogCanvas, 0, 0, fog.cols * fog.cellPx * sx, fog.rows * fog.cellPx * sy);
    }
    // 몬스터 (보이는 곳만 — 안개 속은 숨김)
    g.fillStyle = COLORS.monster;
    state.monsters.forEach((m: any) => {
      if (!fog.seenAt(m.x, m.y) || m.kind === "camp" || m.look === "lurk" || (m.team > 0 && MONSTERS[m.kind as keyof typeof MONSTERS]?.structure) || MONSTERS[m.kind as keyof typeof MONSTERS]?.secret) return;
      // 25단계: 사냥꾼은 빨갛고 크게
      if (m.look === "hunter") {
        g.fillStyle = "#ff3b30";
        g.beginPath();
        g.arc(m.x * sx, m.y * sy, 3.6 * dpr, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = COLORS.monster;
        return;
      }
      g.beginPath();
      g.arc(m.x * sx, m.y * sy, 1.8 * dpr, 0, Math.PI * 2);
      g.fill();
    });
    // 17단계: 몬스터 진지 (가 본 곳만) — 정복하면 꽃 + 안전 구역
    this.drawSites(g, sx, sy, dpr, big);
    this.drawRivalsCached(g, W, H, sx, sy, dpr, big);
    // 25단계: 떨어뜨린 코인 가방 (반짝임)
    if (state.bags?.size > 0) {
      g.font = `${Math.round((big ? 18 : 12) * dpr)}px sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      state.bags.forEach((b: any) => {
        const x = b.x * sx;
        const y = b.y * sy;
        g.fillStyle = `rgba(255,214,74,${0.35 + 0.25 * Math.sin(now / 220)})`;
        g.beginPath();
        g.arc(x, y, (big ? 11 : 7) * dpr, 0, Math.PI * 2);
        g.fill();
        g.fillText("💰", x, y);
      });
    }
    this.drawEvents(g, sx, sy, dpr, big);
    // 26단계: 열린 포탈 (파랑 = 연 곳 · 주황 = 마을)
    if (state.portals?.size > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      state.portals.forEach((p: any) => {
        for (const [x, y, col] of [[p.bx, p.by, "#6ab8ff"], [p.ox, p.oy, "#ffa040"]] as [number, number, string][]) {
          g.fillStyle = col;
          g.strokeStyle = "rgba(255,255,255,0.9)";
          g.lineWidth = 1.5 * dpr;
          g.beginPath();
          g.ellipse(x * sx, y * sy, (big ? 5 : 3) * dpr, (big ? 7 : 4.5) * dpr, 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
        if (big) {
          g.font = `bold ${Math.round(11 * dpr)}px sans-serif`;
          g.textAlign = "center";
          g.lineWidth = 3 * dpr;
          g.strokeStyle = "rgba(20,14,8,0.9)";
          g.strokeText(`🌀 ${p.name}`, p.bx * sx, p.by * sy - 14 * dpr);
          g.fillStyle = "#cfe8ff";
          g.fillText(`🌀 ${p.name}`, p.bx * sx, p.by * sy - 14 * dpr);
        }
      });
    }
    // 앞으로 열릴 장소 (최종 보스 자리 등)
    g.font = `bold ${Math.round((big ? 16 : 10) * dpr)}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const l of LANDMARKS) {
      const lx = l.fx * geo.mapPx * sx;
      const ly = l.fy * geo.mapPx * sy;
      // 25단계: 최종 보스 둥지 — 쓰러뜨리면 해 (큰 지도에는 남은 체력 %)
      const moon = l.id === "final_lair" ? state.moon : undefined;
      g.globalAlpha = 0.9;
      g.fillText(moon?.down ? "☀️" : l.icon, lx, ly);
      g.globalAlpha = 1;
      if (big && moon && moon.max > 0) {
        g.font = `bold ${Math.round(12 * dpr)}px sans-serif`;
        g.lineWidth = 3 * dpr;
        g.strokeStyle = "rgba(10,10,40,0.9)";
        const label = moon.down ? `${l.name} · 잠듦` : `${l.name} ${moonPercent(moon.hp)}`;
        g.strokeText(label, lx, ly + 18 * dpr);
        g.fillStyle = "#fff2b0";
        g.fillText(label, lx, ly + 18 * dpr);
        g.font = `bold ${Math.round((big ? 16 : 10) * dpr)}px sans-serif`;
      }
    }
    // 마을 표시 + 이름
    const vx = geo.villageX * sx;
    const vy = geo.villageY * sy;
    g.font = `${Math.round((big ? 20 : 12) * dpr)}px sans-serif`;
    g.fillText("🏡", vx, vy);
    if (big) {
      g.font = `bold ${Math.round(15 * dpr)}px sans-serif`;
      g.lineWidth = 4 * dpr;
      g.strokeStyle = "rgba(40,24,8,0.9)";
      const name = state.villageName || ADV.defaultVillageName;
      g.strokeText(name, vx - 10 * dpr, vy - 22 * dpr);
      g.fillStyle = "#fff6dc";
      g.fillText(name, vx - 10 * dpr, vy - 22 * dpr);
      // 탐험 비율
      const total = fog.cols * fog.rows || 1;
      g.textAlign = "left";
      g.font = `bold ${Math.round(13 * dpr)}px sans-serif`;
      const label = `🗺️ 탐험 ${((fog.explored / total) * 100).toFixed(1)}%`;
      g.strokeText(label, 8 * dpr, H - 14 * dpr);
      g.fillText(label, 8 * dpr, H - 14 * dpr);
      if (this.picking) {
        g.textAlign = "center";
        g.font = `bold ${Math.round(16 * dpr)}px sans-serif`;
        const t = "⭐ 어디로 갈까요? 파란 별(켜진 돌)을 누르세요";
        g.strokeText(t, W / 2, 26 * dpr);
        g.fillStyle = "#cfeeff";
        g.fillText(t, W / 2, 26 * dpr);
      }
      g.textAlign = "center";
    }
    this.drawRaceCached(g, W, H, dpr, big);
    // 지금 화면 영역
    g.strokeStyle = COLORS.view;
    g.lineWidth = 1 * dpr;
    g.strokeRect(view.x * sx, view.y * sy, Math.max(2, view.width * sx), Math.max(2, view.height * sy));
    this.drawBots(g, state, sx, sy, dpr);
    // 동료 · 나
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
    const mine = state.players.get(this.room.sessionId);
    if (mine && me) {
      g.fillStyle = `#${PLAYER_COLORS[mine.color % PLAYER_COLORS.length].toString(16).padStart(6, "0")}`;
      g.beginPath();
      g.arc(me.x * sx, me.y * sy, (3.6 + Math.sin(now / 200) * 0.6) * dpr, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#fff";
      g.lineWidth = 1.6 * dpr;
      g.stroke();
    }
    g.strokeStyle = COLORS.border;
    g.lineWidth = 2 * dpr;
    g.strokeRect(1 * dpr, 1 * dpr, W - 2 * dpr, H - 2 * dpr);
  }

  /** 17단계: 순간이동 돌 별 (켜짐: 파랑 / 꺼짐: 회색) */
  private star(g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, dpr: number) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? r : r * 0.45;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = "#1a2236";
    g.lineWidth = 1 * dpr;
    g.stroke();
  }

  /** 17단계: 진지 (빨간 천막 / 정복: 분홍 천막 + 초록 안전 구역) */
  /** 26단계: 필드 이벤트 (몰이 ⚠️ · 별똥별 🌠 · 저주받은 상자 ☠️ · 보물상자 🎁) */
  /** 29단계: 도우미 봇 = 작은 회색 점 */
  private drawBots(g: CanvasRenderingContext2D, state: any, sx: number, sy: number, dpr: number) {
    state.bots?.list?.forEach((b: any) => {
      g.globalAlpha = b.dead ? 0.35 : 0.95;
      g.fillStyle = "#b8c0c8";
      g.beginPath();
      g.arc(b.x * sx, b.y * sy, 2 * dpr, 0, Math.PI * 2);
      g.fill();
    });
    g.globalAlpha = 1;
  }

  private drawEvents(g: CanvasRenderingContext2D, sx: number, sy: number, dpr: number, big: boolean) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const events = (this.room.state as any).events;
    if (!events || events.size === 0) return;
    const t = performance.now();
    g.textAlign = "center";
    g.textBaseline = "middle";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    events.forEach((e: any) => {
      const x = e.x * sx;
      const y = e.y * sy;
      const icon = e.type === "swarm" ? "⚠️" : e.type === "meteor" ? "🌠" : e.type === "mystery" ? "❓" : e.loot === "meteor" ? "🌟" : "🎁";
      const col = e.type === "swarm" || e.type === "meteor" ? "255,80,60" : e.type === "mystery" ? "120,190,255" : "255,214,74";
      g.fillStyle = `rgba(${col},${0.3 + 0.25 * Math.sin(t / 200)})`;
      g.beginPath();
      g.arc(x, y, (big ? 12 : 7) * dpr, 0, Math.PI * 2);
      g.fill();
      g.font = `${Math.round((big ? 17 : 11) * dpr)}px sans-serif`;
      g.fillText(icon, x, y);
    }, this);
  }

  private drawSites(g: CanvasRenderingContext2D, sx: number, sy: number, dpr: number, big: boolean) {
    const fog = this.adv!.fog;
    const s = big ? 1.6 : 1;
    const now = performance.now();
    this.room.state.sites?.forEach((site: any, id: string) => {
      if (site.type === "stone") {
        // 켜진 돌은 늘, 꺼진 돌은 가 본 곳만
        if (!site.on && !fog.seenAt(site.x, site.y)) return;
        const target = this.picking?.targets.some((t) => t.id === id);
        if (target) {
          g.strokeStyle = `rgba(127,208,255,${0.55 + Math.sin(now / 180) * 0.35})`;
          g.lineWidth = 2.5 * dpr;
          g.beginPath();
          g.arc(site.x * sx, site.y * sy, 11 * dpr, 0, Math.PI * 2);
          g.stroke();
        }
        this.star(g, site.x * sx, site.y * sy, (target ? 7 : 4.5) * dpr * s, site.on ? "#6ec8ff" : "#9a9aa8", dpr);
        return;
      }
      if (site.type !== "camp" || !fog.seenAt(site.x, site.y)) return;
      const x = site.x * sx;
      const y = site.y * sy;
      if (site.on) {
        g.fillStyle = "rgba(120,230,140,0.22)";
        g.strokeStyle = "rgba(120,230,140,0.8)";
        g.lineWidth = 1 * dpr;
        g.beginPath();
        g.arc(x, y, Math.max(3 * dpr, SITE.safeRadiusTiles * 32 * sx), 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      const h = 5 * dpr * s;
      g.fillStyle = site.on ? "#ffa8d8" : "#e0505a";
      g.strokeStyle = "#2a1a2a";
      g.lineWidth = 1 * dpr;
      g.beginPath();
      g.moveTo(x, y - h);
      g.lineTo(x + h, y + h * 0.7);
      g.lineTo(x - h, y + h * 0.7);
      g.closePath();
      g.fill();
      g.stroke();
    });
  }

  /**
   * 23단계: AI 마을 표시·경쟁 막대는 글자(그림 문자)가 많아 0.1초마다 다시 쓰면 무겁다 →
   * 값이 바뀔 때만 따로 그려 두고 붙이기만 한다.
   */
  private rivalLayer = document.createElement("canvas");
  private rivalLayerKey = "";
  private raceLayer = document.createElement("canvas");
  private raceLayerKey = "";
  private rivalsKey() {
    let k = "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.rivals?.forEach((r: any, key: string) => {
      k += `${key}:${r.x},${r.y},${r.mult10},${r.surrendered ? 1 : 0},${r.relation},${r.progress},${r.reviveDay},${this.room.state.day};`;
    });
    // 26단계: 전초기지 (영토 · 싸움)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.outposts?.forEach((o: any, key: string) => {
      k += `${key}:${o.war ? 1 : 0};`;
    });
    return k;
  }
  private drawCached(layer: HTMLCanvasElement, key: string, oldKey: string, g: CanvasRenderingContext2D, W: number, H: number, draw: (c: CanvasRenderingContext2D) => void) {
    if (key !== oldKey) {
      if (layer.width !== W || layer.height !== H) {
        layer.width = W;
        layer.height = H;
      }
      const c = layer.getContext("2d")!;
      c.clearRect(0, 0, W, H);
      draw(c);
    }
    g.drawImage(layer, 0, 0);
  }
  private drawRivalsCached(g: CanvasRenderingContext2D, W: number, H: number, sx: number, sy: number, dpr: number, big: boolean) {
    if (!this.room.state.rivals || this.room.state.rivals.size === 0) return;
    const key = `${W}x${H}:${big}:${this.rivalsKey()}`;
    this.drawCached(this.rivalLayer, key, this.rivalLayerKey, g, W, H, (c) => this.drawRivals(c, sx, sy, dpr, big));
    this.rivalLayerKey = key;
    g.textAlign = "center";
    g.textBaseline = "middle";
  }
  private drawRaceCached(g: CanvasRenderingContext2D, W: number, H: number, dpr: number, big: boolean) {
    if (!this.room.state.rivals || this.room.state.rivals.size === 0) return;
    const rows = this.raceRows();
    const key = `${W}x${H}:${big}:${rows.map((r) => `${r.name}${r.pct}${r.out}`).join(",")}`;
    this.drawCached(this.raceLayer, key, this.raceLayerKey, g, W, H, (c) => this.drawRace(c, W, H, dpr, big));
    this.raceLayerKey = key;
    g.textBaseline = "middle";
    g.textAlign = big ? "center" : "left";
  }

  /** 22단계: 끝판왕 경쟁 — 우리 마을 vs AI 마을 진행도 (작은 지도: 한 줄, 큰 지도: 목록) */
  raceRows(): { icon: string; name: string; pct: number; me: boolean; out: boolean }[] {
    const state = this.room.state;
    let camps = 0;
    let conquered = 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    state.sites?.forEach((s: any) => {
      if (s.type !== "camp") return;
      camps++;
      if (s.on) conquered++;
    });
    const found = String(state.regionsFound ?? "").split(",").filter(Boolean).length;
    const rows = [{ icon: "🏡", name: state.villageName || ADV.defaultVillageName, pct: ourRaceProgress(found, REGIONS.length, conquered, camps, !!(state.gameOver && state.victory)), me: true, out: false }];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    state.rivals?.forEach((r: any, key: string) => {
      const def = RIVALS[key as keyof typeof RIVALS];
      if (def) rows.push({ icon: def.icon, name: def.name, pct: r.progress, me: false, out: !!r.surrendered });
    });
    return rows.sort((a, b) => Number(a.out) - Number(b.out) || b.pct - a.pct);
  }

  private drawRace(g: CanvasRenderingContext2D, W: number, H: number, dpr: number, big: boolean) {
    if (!this.room.state.rivals || this.room.state.rivals.size === 0) return;
    const rows = this.raceRows();
    const mine = rows.find((r) => r.me)!;
    g.textBaseline = "middle";
    g.lineWidth = 3 * dpr;
    g.strokeStyle = "rgba(20,14,8,0.9)";
    if (!big) {
      const top = rows.find((r) => !r.me && !r.out);
      g.textAlign = "left";
      g.font = `bold ${Math.round(9 * dpr)}px sans-serif`;
      const t = `🏁 ${mine.pct}%${top ? ` · ${top.icon} ${top.pct}%` : ""}`;
      g.strokeText(t, 4 * dpr, H - 8 * dpr);
      g.fillStyle = mine.pct >= (top?.pct ?? 0) ? "#c8ffd0" : "#ffe0a0";
      g.fillText(t, 4 * dpr, H - 8 * dpr);
      return;
    }
    // 큰 지도: 오른쪽 위 목록 (막대)
    const x0 = W - 210 * dpr;
    let y = 22 * dpr;
    g.fillStyle = "rgba(30,22,12,0.72)";
    g.fillRect(x0 - 8 * dpr, 6 * dpr, 212 * dpr, (24 + rows.length * 19) * dpr);
    g.textAlign = "left";
    g.font = `bold ${Math.round(13 * dpr)}px sans-serif`;
    g.fillStyle = "#ffe9a0";
    g.fillText("🏁 끝판왕 경쟁", x0, y);
    y += 19 * dpr;
    g.font = `bold ${Math.round(11 * dpr)}px sans-serif`;
    for (const r of rows) {
      g.globalAlpha = r.out ? 0.5 : 1;
      g.fillStyle = r.me ? "#c8ffd0" : "#fff6dc";
      g.fillText(`${r.icon} ${r.name}${r.out ? " (항복)" : ""}`, x0, y);
      const bx = x0 + 120 * dpr;
      g.fillStyle = "rgba(255,255,255,0.18)";
      g.fillRect(bx, y - 4 * dpr, 52 * dpr, 8 * dpr);
      g.fillStyle = r.me ? "#78e08c" : "#ff9a6a";
      g.fillRect(bx, y - 4 * dpr, 52 * dpr * (r.pct / 100), 8 * dpr);
      g.fillStyle = "#fff";
      g.fillText(`${r.pct}%`, bx + 56 * dpr, y);
      g.globalAlpha = 1;
      y += 19 * dpr;
    }
    g.textAlign = "center";
  }

  /** 22단계: AI 마을 (늘 보임) — 마을 색 원 + 동물 아이콘 + 세기, 항복하면 흰 깃발 + 초록 안전 구역 */
  private drawRivals(g: CanvasRenderingContext2D, sx: number, sy: number, dpr: number, big: boolean) {
    // 26단계: 전초기지 영토 (마을 색으로 칠함): 본진 → 전초기지를 굵은 띠로 이어서 넓어진 땅이 보이게 · 깃발 · 싸우는 곳 ⚔️
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ops: any[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.outposts?.forEach((o: any) => ops.push(o));
    g.lineCap = "round";
    for (const o of ops) {
      const def = RIVALS[o.key as keyof typeof RIVALS];
      const home = this.room.state.rivals?.get(o.key);
      if (!def || !home) continue;
      const col = `#${def.tint.toString(16).padStart(6, "0")}`;
      const rad = Math.max(3 * dpr, o.r * 32 * sx);
      // 이어진 곳: 본진 또는 본진에 더 가까운 같은 마을 전초기지 중 가장 가까운 것
      const dh = Math.hypot(o.x - home.x, o.y - home.y);
      let px = home.x;
      let py = home.y;
      let pd = dh;
      for (const q of ops) {
        if (q === o || q.key !== o.key || Math.hypot(q.x - home.x, q.y - home.y) >= dh) continue;
        const d = Math.hypot(q.x - o.x, q.y - o.y);
        if (d < pd) {
          pd = d;
          px = q.x;
          py = q.y;
        }
      }
      g.strokeStyle = col + "55";
      g.lineWidth = rad * 1.6;
      g.beginPath();
      g.moveTo(px * sx, py * sy);
      g.lineTo(o.x * sx, o.y * sy);
      g.stroke();
      g.fillStyle = col + "55";
      g.strokeStyle = col + "cc";
      g.lineWidth = 1 * dpr;
      g.beginPath();
      g.arc(o.x * sx, o.y * sy, rad, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.lineCap = "butt";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const o of ops) {
      g.font = `${Math.round((big ? 12 : 7) * dpr)}px sans-serif`;
      g.fillText(o.war ? "⚔️" : "🚩", o.x * sx, o.y * sy);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.rivals?.forEach((r: any, key: string) => {
      const def = RIVALS[key as keyof typeof RIVALS];
      if (!def) return;
      const x = r.x * sx;
      const y = r.y * sy;
      const col = `#${def.tint.toString(16).padStart(6, "0")}`;
      if (r.surrendered) {
        g.fillStyle = "rgba(120,230,140,0.18)";
        g.strokeStyle = "rgba(120,230,140,0.75)";
        g.lineWidth = 1 * dpr;
        g.beginPath();
        g.arc(x, y, Math.max(4 * dpr, RIVAL_SURRENDER.safeTiles * 32 * sx), 0, Math.PI * 2);
        g.fill();
        g.stroke();
      } else {
        // 영역
        g.fillStyle = col + "44";
        g.strokeStyle = col;
        g.lineWidth = 1.5 * dpr;
        g.beginPath();
        g.arc(x, y, Math.max(5 * dpr, (r.territory || RIVAL.territoryTiles) * 32 * sx), 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `${Math.round((big ? 18 : 11) * dpr)}px sans-serif`;
      g.globalAlpha = r.surrendered ? 0.75 : 1;
      g.fillText(r.surrendered ? "🏳️" : def.icon, x, y);
      g.globalAlpha = 1;
      // 세기 (×2 …) · 항복 · 적
      // 27단계 모험: 항복한 마을은 재건까지 N일
      const left = r.surrendered && r.reviveDay > 0 ? Math.max(0, r.reviveDay - this.room.state.day) : -1;
      const rebuild = left >= 0 ? (left === 0 ? "🏗️ 오늘 재건" : `🏗️ 재건까지 ${left}일`) : "";
      const label = big ? `${def.name} ×${r.mult10 / 10}${r.surrendered ? (rebuild ? ` · ${rebuild}` : " · 항복") : r.relation === "enemy" ? " · ⚔️적" : ""}` : r.surrendered ? (left >= 0 ? `${left}일` : "") : `×${r.mult10 / 10}`;
      if (label) {
        g.font = `bold ${Math.round((big ? 12 : 8) * dpr)}px sans-serif`;
        g.lineWidth = 3 * dpr;
        g.strokeStyle = "rgba(20,14,8,0.9)";
        const ly = y + (big ? 17 : 10) * dpr;
        g.strokeText(label, x, ly);
        g.fillStyle = r.surrendered ? "#c8ffd0" : r.relation === "enemy" ? "#ffb0a0" : "#fff6dc";
        g.fillText(label, x, ly);
      }
    });
  }

  /** 안개 칸 → 1픽셀 (가 본 곳은 투명) */
  private redrawFog(fog: FogStore) {
    const c = this.fogCanvas;
    if (c.width !== fog.cols || c.height !== fog.rows) {
      c.width = fog.cols;
      c.height = fog.rows;
    }
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(fog.cols, fog.rows);
    const d = img.data;
    const bits = fog.bits!;
    for (let i = 0, n = fog.cols * fog.rows; i < n; i++) {
      if (bits[i >> 3] & (1 << (i & 7))) continue;
      const k = i * 4;
      d[k] = 16;
      d[k + 1] = 20;
      d[k + 2] = 36;
      d[k + 3] = 235;
    }
    ctx.putImageData(img, 0, 0);
  }

  /** 땅 + 자원 점 (자원이 생기거나 없어질 때만 다시) */
  private drawTerrain(sx: number, sy: number, dpr: number) {
    const g = this.terrain.getContext("2d")!;
    if (this.adv) return this.drawAdventureTerrain(g);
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

  /** 16단계: 지역 색 (마을 → 11시 방향으로 점점 어두운 땅). 크기가 바뀔 때만 다시 */
  private drawAdventureTerrain(g: CanvasRenderingContext2D) {
    const { geo } = this.adv!;
    const W = this.terrain.width;
    const H = this.terrain.height;
    const img = g.createImageData(W, H);
    const d = img.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = groundColor(dangerAt(geo, ((x + 0.5) / W) * geo.mapPx, ((y + 0.5) / H) * geo.mapPx));
        const k = (y * W + x) * 4;
        d[k] = (c >> 16) & 255;
        d[k + 1] = (c >> 8) & 255;
        d[k + 2] = c & 255;
        d[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }
}
