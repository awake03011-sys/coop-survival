import { extrudedTileset, EXTRUDE_MARGIN, EXTRUDE_SPACING } from "../assets/extrude";
import Phaser from "phaser";
import { getStateCallbacks, Room } from "colyseus.js";
import {
  ADV,
  advGeometry,
  AdvGeometry,
  dangerAt,
  groundVariant,
  hasProp,
  inBuildZone,
  isBog,
  LAIR,
  lairSpot,
  lookRegionIndex,
  regionTitle,
  RegionDef,
  REGIONS,
  regionFor,
  sanitizeVillageName,
  signTile,
  TILE_SIZE,
} from "../../../shared/src/constants";
import type { CampConqueredEvent, RegionFoundEvent, StoneLitEvent } from "../../../shared/src/messages";
import { RESOURCE_TYPES, SITE } from "../../../shared/src/constants";
import { showAnnounce, showToast } from "../ui/hud";
import { fogStore } from "./fogStore";
import { makeBogTexture } from "./ThrillView";
import { drawBossZone } from "../scenes/bossZone";

const $id = (id: string) => document.getElementById(id)!;

/** 땅 색: 지역 색을 흰색과 섞어서 풀 타일에 곱함 (너무 어둡지 않게) */
function mix(a: number, b: number, t: number) {
  const r = ((a >> 16) & 255) + ((((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = (a & 255) + (((b & 255) - (a & 255)) * t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

/** 위험도 → 땅 색 (지역 경계는 부드럽게 섞음) */
export function groundColor(danger: number): number {
  let i = 0;
  for (let k = 0; k < REGIONS.length; k++) if (danger >= REGIONS[k].from) i = k;
  const cur = REGIONS[i];
  const next = REGIONS[i + 1];
  if (!next) return cur.ground;
  const span = next.from - cur.from;
  const t = (danger - cur.from) / span;
  // 구간의 마지막 30% 에서 다음 지역 색으로 넘어감
  return t < 0.7 ? cur.ground : mix(cur.ground, next.ground, (t - 0.7) / 0.3);
}

/**
 * 16단계 모험 모드 화면:
 * - 청크 땅: 카메라 근처 청크만 타일맵을 만들고, 멀어지면 지움 (아주 넓은 맵도 메모리 일정)
 * - 탐험 안개: 카메라 둘레만 작은 텍스처로 (칸 하나 = 1픽셀, 부드럽게 늘려서 가장자리가 흐릿)
 * - 마을 표지판: 누르면 마을 이름 바꾸기
 * - 건설 구역 테두리 (건설 모드), 지역 이름 배지
 */
/** 28단계: 지역 바닥 그림(ground.png 한 줄 = 한 지역)의 평균 색 — 타일 밑판 */
const GROUND_UNDER = [0x7cc46a, 0x4f994a, 0xafa777, 0x5e7e69, 0x896959, 0x5a4f72];

export class AdventureView {
  readonly geo: AdvGeometry;
  /** 청크 땅 (바닥 타일맵 + 작은 장식) */
  private chunks = new Map<number, { map: Phaser.Tilemaps.Tilemap; bog?: Phaser.Tilemaps.Tilemap; props: Phaser.GameObjects.GameObject[] }>();
  private chunkPx = ADV.chunkTiles * TILE_SIZE;
  private bgAt = -Infinity;
  private bgColor = -1;
  private fogTex?: Phaser.Textures.CanvasTexture;
  private fogImg?: Phaser.GameObjects.Image;
  private fogKey = "";
  private fogVersion = -1;
  private sign: Phaser.GameObjects.Image;
  private signName: Phaser.GameObjects.Text;
  private signHint: Phaser.GameObjects.Text;
  private zone: Phaser.GameObjects.Graphics;
  private region?: RegionDef;
  /** 17단계: 진지·돌 그림 (site id → 그림들) */
  private siteViews = new Map<string, Phaser.GameObjects.GameObject[]>();
  private regionCheckAt = 0;

  constructor(private scene: Phaser.Scene, private room: Room) {
    const s = room.state;
    this.geo = advGeometry(Math.round(s.mapWidth / TILE_SIZE));

    // 마을 표지판 (가운데 칸)
    makeSignTexture(scene);
    const st = signTile(this.geo);
    const sx = (st.tx + 0.5) * TILE_SIZE;
    const sy = (st.ty + 0.5) * TILE_SIZE;
    this.sign = scene.add.image(sx, sy + 6, "village_sign").setOrigin(0.5, 1).setDepth(sy + 6).setInteractive({ useHandCursor: true });
    this.sign.on("pointerdown", (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.openRename();
    });
    this.signName = scene.add
      .text(sx, sy - 44, "", { fontSize: "15px", fontStyle: "bold", color: "#fff6dc", stroke: "#4a2d10", strokeThickness: 4 })
      .setOrigin(0.5, 1)
      .setDepth(961);
    this.signHint = scene.add
      .text(sx, sy - 64, "눌러서 이름 바꾸기", { fontSize: "11px", color: "#ffe9a8", stroke: "#000", strokeThickness: 3 })
      .setOrigin(0.5, 1)
      .setDepth(961)
      .setVisible(false);
    this.setVillageName(s.villageName);

    // 건설 구역 (건설 모드에서만 보임)
    this.zone = scene.add.graphics().setDepth(3).setVisible(false);
    this.zone.lineStyle(3, 0xffe9a8, 0.55);
    this.zone.strokeCircle(this.geo.villageX, this.geo.villageY, ADV.buildRadiusTiles * TILE_SIZE);
    this.zone.fillStyle(0xffe9a8, 0.05);
    this.zone.fillCircle(this.geo.villageX, this.geo.villageY, ADV.buildRadiusTiles * TILE_SIZE);
    // 39-3단계: 달님 보스 구역 경계 (구역 밖에서는 달님에게 피해가 들어가지 않음)
    const lair = lairSpot(this.geo);
    drawBossZone(scene, lair.x, lair.y, LAIR.arenaTiles * TILE_SIZE);

    $id("ghost-banner").textContent = "💫 쓰러졌어요! 잠시 뒤 마을에서 부활해요 (침대가 있으면 침대에서)";
    room.onMessage("advDown", (e: { inMs: number }) => showToast(`💫 쓰러졌어요… ${Math.round(e.inMs / 1000)}초 뒤 마을에서 부활해요`, 3000));
    room.onMessage("advRevived", (e: { bed: boolean }) => showToast(e.bed ? "🛏️ 침대에서 부활했어요" : "🏡 마을에서 부활했어요", 2400));
    this.setupRenameModal();
    // 17단계: 진지 · 순간이동 돌
    const $ = getStateCallbacks(room);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    $(s).sites.onAdd((site: any, id: string) => {
      this.drawSite(id, site);
      $(site).listen("on", () => this.drawSite(id, site));
    });
    room.onMessage("stoneLit", (e: StoneLitEvent) => {
      const reg = REGIONS[e.region];
      showToast(`⭐ ${e.by ? `${e.by}님이 ` : ""}${reg ? reg.name : ""} 순간이동 돌을 켰어요! 켜진 돌 근처에서 G (⭐ 버튼)로 순간이동`, 3600);
      const v = this.siteViews.get(e.id)?.[0] as Phaser.GameObjects.Sprite | undefined;
      if (v?.active) this.scene.tweens.add({ targets: v, scaleX: v.scaleX * 1.25, scaleY: v.scaleY * 1.25, duration: 160, yoyo: true, repeat: 1 });
    });
    room.onMessage("warped", (e: { id: string; region: number }) => {
      const reg = REGIONS[e.region];
      showToast(e.id === "stone_village" ? "🏡 마을로 순간이동했어요" : `⭐ ${reg ? regionTitle(reg) : ""} 순간이동 돌로 왔어요`, 2200);
    });
    room.onMessage("campConquered", (e: CampConqueredEvent) => {
      const reg = REGIONS[e.region];
      const parts = Object.entries(e.reward).map(([k, v]) => `${RESOURCE_TYPES[k as keyof typeof RESOURCE_TYPES]?.label ?? k} +${v}`);
      const coins = e.coins ? ` · 별사탕 코인 +${e.coins}` : "";
      showAnnounce("🌸 진지 정복!", `${reg ? regionTitle(reg) : ""} · ${parts.join(" · ")}${coins} · 경험치 +${e.xp}${e.points ? ` · 🦋 환생 포인트 +${e.points}` : ""} · 둘레는 이제 안전 구역`);
    });
    // 17단계: 팀이 새 지역을 처음 발견하면 화면 가운데 크게 ("🌳 속삭이는 숲 ★")
    room.onMessage("regionFound", (e: RegionFoundEvent) => {
      const reg = REGIONS[e.region];
      if (!reg) return;
      showAnnounce(regionTitle(reg), `새 지역 발견!${e.by ? ` (${e.by})` : ""}${e.points ? ` · 🦋 +${e.points}` : ""} · ${reg.stars >= 3 ? "강한 몬스터가 많아요, 조심!" : "멀어질수록 강한 몬스터"}`);
    });
  }

  /**
   * 17단계: 진지·돌 그림.
   * 진지는 살아 있는 동안 몬스터(MonsterView)로 그려지고, 정복하면 꽃 피크닉 + 안전 구역 원으로 바뀜
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private drawSite(id: string, site: any) {
    for (const o of this.siteViews.get(id) ?? []) o.destroy();
    const out: Phaser.GameObjects.GameObject[] = [];
    if (site.type === "camp" && site.on) {
      const ring = this.scene.add.graphics().setDepth(1);
      const r = SITE.safeRadiusTiles * TILE_SIZE;
      ring.fillStyle(0x9af0a8, 0.07);
      ring.fillCircle(site.x, site.y, r);
      ring.lineStyle(3, 0x9af0a8, 0.45);
      ring.strokeCircle(site.x, site.y, r);
      out.push(ring);
      out.push(this.scene.add.image(site.x, site.y + 26, "adv_camp", 2).setOrigin(0.5, 0.78).setScale(1.5).setDepth(10 + (site.y + 26) / 10000));
    }
    if (site.type === "stone") {
      // 순간이동 돌: 꺼짐(회색 별) / 켜짐(파란 별 반짝임)
      const st = this.scene.add.sprite(site.x, site.y + 14, "adv_waystone", 0).setOrigin(0.5, 0.94).setScale(1.25).setDepth(10 + (site.y + 14) / 10000);
      if (site.on && this.scene.anims.exists("adv_waystone_on")) st.anims.play("adv_waystone_on");
      out.push(st);
      if (id === "stone_village") {
        out.push(this.scene.add.text(site.x, site.y - 72, "⭐ 순간이동 돌", { fontSize: "11px", color: "#cfeeff", stroke: "#000", strokeThickness: 3 }).setOrigin(0.5, 1).setDepth(961));
      }
    }
    this.siteViews.set(id, out);
  }

  /** 17단계: 나무 자원 그림 (그 자리 지역의 나무) */
  treeSkin(x: number, y: number): string {
    const ri = lookRegionIndex(this.geo, Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE));
    return `adv_tree_${REGIONS[ri].id}`;
  }

  setVillageName(name: string) {
    const n = name || ADV.defaultVillageName;
    this.signName.setText(`🏡 ${n}`);
    const badge = $id("village-badge");
    badge.hidden = false;
    badge.textContent = `🏡 ${n}`;
  }

  /** 20단계: 마을 표지판 위치 (상호작용 E) */
  signPos(): { x: number; y: number } {
    const st = signTile(this.geo);
    return { x: (st.tx + 0.5) * TILE_SIZE, y: (st.ty + 0.5) * TILE_SIZE };
  }

  /** 마을 이름 바꾸기 창 */
  private setupRenameModal() {
    const modal = $id("village-modal");
    const input = $id("village-name-input") as HTMLInputElement;
    const close = () => (modal.hidden = true);
    const save = () => {
      const name = sanitizeVillageName(input.value);
      if (!name) {
        input.focus();
        return;
      }
      this.room.send("renameVillage", { name });
      close();
    };
    $id("village-cancel").onclick = close;
    $id("village-save").onclick = save;
    input.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) save();
      if (e.key === "Escape") close();
      e.stopPropagation();
    };
    modal.onpointerdown = (e) => {
      if (e.target === modal) close();
    };
  }

  openRename() {
    const modal = $id("village-modal");
    const input = $id("village-name-input") as HTMLInputElement;
    input.maxLength = ADV.villageNameMax * 2;
    input.value = this.room.state.villageName || ADV.defaultVillageName;
    modal.hidden = false;
    window.setTimeout(() => input.select(), 30);
  }

  /** 지을 수 있는 칸인지 (서버와 같은 규칙) */
  zoneCheck(tx: number, ty: number): string | null {
    const s = signTile(this.geo);
    if (tx === s.tx && ty === s.ty) return "마을 표지판 자리예요";
    if (!inBuildZone(this.geo, tx, ty)) return "마을 건설 구역 밖이에요";
    return null;
  }

  update(time: number, cam: Phaser.Cameras.Scene2D.Camera, me: { x: number; y: number } | undefined, buildMode: boolean) {
    this.updateChunks(cam.worldView);
    // 28단계: 타일 틈이 벌어져도 어두운 배경 대신 지금 지역 땅 색이 보이게 카메라 바탕색 (0.5초마다)
    if (time - this.bgAt > 500) {
      this.bgAt = time;
      const ri = lookRegionIndex(this.geo, Math.floor(cam.midPoint.x / TILE_SIZE), Math.floor(cam.midPoint.y / TILE_SIZE));
      const c = GROUND_UNDER[ri] ?? GROUND_UNDER[0];
      if (c !== this.bgColor) cam.setBackgroundColor((this.bgColor = c));
    }
    this.updateFog(cam.worldView);
    this.zone.setVisible(buildMode);
    if (me) {
      // 20단계: 가까이 가면 상호작용 안내(E)가 대신 보여서 예전 안내 글자는 숨김
      this.signHint.setVisible(false);
      if (time >= this.regionCheckAt) {
        this.regionCheckAt = time + 500;
        this.updateRegion(me);
      }
    }
  }

  private updateRegion(me: { x: number; y: number }) {
    const reg = regionFor(dangerAt(this.geo, me.x, me.y));
    if (reg === this.region) return;
    const first = !this.region;
    this.region = reg;
    const badge = $id("region-badge");
    badge.hidden = false;
    badge.textContent = `${reg.icon} ${reg.name}`;
    if (reg.stars > 0) {
      const st = document.createElement("span");
      st.className = "stars";
      st.textContent = "★".repeat(reg.stars);
      badge.append(st);
    }
    // 처음 발견할 때는 서버 "regionFound" 로 크게, 이미 가 본 지역은 작게
    const found = String(this.room.state.regionsFound ?? "").split(",");
    if (!first && found.includes(reg.id)) showToast(`${regionTitle(reg)} 에 들어왔어요`, 1800);
  }

  // ───────────────────────── 청크 땅 ─────────────────────────

  private updateChunks(view: Phaser.Geom.Rectangle) {
    const c = this.chunkPx;
    const n = Math.ceil(this.geo.mapTiles / ADV.chunkTiles);
    const cx0 = Math.max(0, Math.floor((view.x - 64) / c));
    const cy0 = Math.max(0, Math.floor((view.y - 64) / c));
    const cx1 = Math.min(n - 1, Math.floor((view.right + 64) / c));
    const cy1 = Math.min(n - 1, Math.floor((view.bottom + 64) / c));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const key = cy * n + cx;
      if (!this.chunks.has(key)) this.chunks.set(key, this.makeChunk(cx, cy));
    }
    // 화면에서 한 청크 넘게 벗어난 것은 지움
    for (const [key, chunk] of this.chunks) {
      const cx = key % n;
      const cy = Math.floor(key / n);
      if (cx < cx0 - 1 || cx > cx1 + 1 || cy < cy0 - 1 || cy > cy1 + 1) {
        chunk.map.destroy();
        chunk.bog?.destroy();
        for (const p of chunk.props) p.destroy();
        this.chunks.delete(key);
      }
    }
  }

  get chunkCount() {
    return this.chunks.size;
  }

  /**
   * 17단계: 지역 바닥 타일 (지역 6줄 × 변형 4칸, 경계는 칸마다 섞임) + 드문드문 작은 장식 (지나갈 수 있음)
   */
  private makeChunk(cx: number, cy: number) {
    const T = ADV.chunkTiles;
    const data: number[][] = [];
    const props: Phaser.GameObjects.GameObject[] = [];
    // 25단계: 늪 진흙 칸은 그림 하나씩이 아니라 타일 층 하나로 (늪 지역은 칸이 수백 개라 그림을 따로 두면 무거움)
    const bogData: number[][] = [];
    let bogs = 0;
    for (let r = 0; r < T; r++) {
      const row: number[] = [];
      const bogRow: number[] = [];
      bogData.push(bogRow);
      for (let col = 0; col < T; col++) {
        const tx = cx * T + col;
        const ty = cy * T + r;
        const ri = lookRegionIndex(this.geo, tx, ty);
        row.push(ri * 4 + groundVariant(tx, ty));
        // 25단계: 늪 진흙 칸 (서 있으면 체력이 줄어듦)
        const bog = isBog(this.geo, tx, ty);
        bogRow.push(bog ? 0 : -1);
        if (bog) bogs++;
        else if (hasProp(this.geo, tx, ty)) {
          props.push(this.scene.add.image((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, "adv_props", ri).setDepth(2));
        }
      }
      data.push(row);
    }
    const map = this.scene.make.tilemap({ data, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const tileset = map.addTilesetImage("adv_ground", extrudedTileset(this.scene, "adv_ground", TILE_SIZE, TILE_SIZE), TILE_SIZE, TILE_SIZE, EXTRUDE_MARGIN, EXTRUDE_SPACING)!;
    map.createLayer(0, tileset, cx * this.chunkPx, cy * this.chunkPx)!.setDepth(0);
    let bog: Phaser.Tilemaps.Tilemap | undefined;
    if (bogs > 0) {
      makeBogTexture(this.scene);
      bog = this.scene.make.tilemap({ data: bogData, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
      const bt = bog.addTilesetImage("adv_bog", extrudedTileset(this.scene, "adv_bog", TILE_SIZE, TILE_SIZE), TILE_SIZE, TILE_SIZE, EXTRUDE_MARGIN, EXTRUDE_SPACING)!;
      bog.createLayer(0, bt, cx * this.chunkPx, cy * this.chunkPx)!.setDepth(1);
    }
    return { map, bog, props };
  }

  // ───────────────────────── 탐험 안개 ─────────────────────────

  private updateFog(view: Phaser.Geom.Rectangle) {
    if (!fogStore.bits) return;
    const cell = fogStore.cellPx;
    const cols = Math.ceil(view.width / cell) + 4;
    const rows = Math.ceil(view.height / cell) + 4;
    const c0 = Math.floor(view.x / cell) - 2;
    const r0 = Math.floor(view.y / cell) - 2;
    const key = `${cols}x${rows}@${c0},${r0}`;
    if (key === this.fogKey && fogStore.version === this.fogVersion) return;
    // 창 크기(줌)가 바뀌면 텍스처를 다시 만듦
    if (!this.fogTex || this.fogTex.width !== cols || this.fogTex.height !== rows) {
      this.fogImg?.destroy();
      if (this.scene.textures.exists("adv_fog")) this.scene.textures.remove("adv_fog");
      this.fogTex = this.scene.textures.createCanvas("adv_fog", cols, rows)!;
      this.fogTex.setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.fogImg = this.scene.add.image(0, 0, "adv_fog").setOrigin(0).setDepth(895);
    }
    this.fogKey = key;
    this.fogVersion = fogStore.version;
    const ctx = this.fogTex.getContext();
    const img = ctx.createImageData(cols, rows);
    const d = img.data;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (fogStore.seen(c0 + c, r0 + r)) continue;
        const i = (r * cols + c) * 4;
        d[i] = 14;
        d[i + 1] = 18;
        d[i + 2] = 34;
        d[i + 3] = 238;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.fogTex.refresh();
    // 칸 가운데에 픽셀 중심이 오도록 반 칸 밀어서 늘림
    this.fogImg!.setPosition(c0 * cell, r0 * cell).setDisplaySize(cols * cell, rows * cell);
  }
}

/** 나무 표지판 그림 (코드로 그림) */
function makeSignTexture(scene: Phaser.Scene) {
  if (scene.textures.exists("village_sign")) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  // 기둥
  g.fillStyle(0x6b4423, 1);
  g.fillRect(19, 22, 6, 26);
  g.fillStyle(0x4a2d10, 1);
  g.fillRect(19, 22, 2, 26);
  // 판
  g.fillStyle(0x4a2d10, 1);
  g.fillRoundedRect(2, 2, 40, 24, 5);
  g.fillStyle(0xc8925a, 1);
  g.fillRoundedRect(4, 4, 36, 20, 4);
  g.fillStyle(0xe0b07a, 1);
  g.fillRect(8, 9, 28, 3);
  g.fillRect(8, 15, 20, 3);
  // 꽃 장식
  g.fillStyle(0xff8ab8, 1);
  g.fillCircle(10, 46, 3);
  g.fillStyle(0xfff08a, 1);
  g.fillCircle(34, 46, 3);
  g.generateTexture("village_sign", 44, 50);
  g.destroy();
}
