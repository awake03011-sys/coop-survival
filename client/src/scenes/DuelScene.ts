import Phaser from "phaser";
import type { Room } from "colyseus.js";
import { BOSS_DUEL, DUEL, DUEL_STAGE, FOX_DUEL, STAGE_HAZARDS, isDuelBoss, type DuelBossDef } from "../../../shared/src/data/duel";
import type { DuelFx } from "../../../shared/src/duel";
import { duelStore, type DuelSnap } from "../duel/store";
import { fitSmooth, playerSprite } from "../assets/sprites";

/**
 * 45단계: 신사의 결투 무대 — 옆에서 본 달밤 들판.
 *   서버가 보낸 결투 상태(duelStore)를 그리기만 한다 (위치 · 체력 · 기술은 모두 서버 계산).
 *   여우신사 그림은 gentfox 칸(가리키기 = 찌르기 · 반짝 손 = 손등치기 · 넥타이 만지기 = 필살 준비 · 눈 감고 "푸" = 맞음),
 *   보스는 기존 보스 그림을 옆모습으로. 기술 효과는 모두 코드로 그림 (빨간색 없음).
 */
const W = DUEL.stageW;
const H = 540;
const GROUND = 430;

interface FView {
  base: string;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  glow: Phaser.GameObjects.Ellipse;
  x: number;
  y: number;
  scale: number;
  hitFlash: number;
}

interface Fx {
  kind: string;
  x: number;
  y: number;
  t0: number;
  dur: number;
  color?: number;
  n?: number;
}

interface Fan {
  id: string;
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  x: number;
  hop: number;
  emote?: Phaser.GameObjects.Image;
  emoteUntil: number;
}

export class DuelScene extends Phaser.Scene {
  private fox!: FView;
  private boss!: FView;
  private def!: DuelBossDef;
  private pg!: Phaser.GameObjects.Graphics;
  private fg!: Phaser.GameObjects.Graphics;
  private dim!: Phaser.GameObjects.Rectangle;
  private cutin?: Phaser.GameObjects.Container;
  private glove?: Phaser.GameObjects.Text;
  private bubble?: Phaser.GameObjects.Text;
  private fxs: Fx[] = [];
  private fans = new Map<string, Fan>();
  private fansAt = 0;
  private dimUntil = 0;
  /** 48단계 그림자 마법사 어둠 조각 비: 화면 가장자리 어두움 */
  private vg!: Phaser.GameObjects.Graphics;
  private darkUntil = 0;
  private darkMs = 1;
  private lockOn = false;
  private introDone = false;

  constructor(private room: Room) {
    super({ key: "duel", active: false });
  }

  create() {
    const start = duelStore.start;
    const kind = start && isDuelBoss(start.kind) ? start.kind : "fire_guardian";
    this.def = BOSS_DUEL[kind];
    this.fxs = [];
    this.fans.clear();
    this.introDone = false;
    this.lockOn = false;
    this.cameras.main.setBackgroundColor("#1b1840");
    this.drawStage();
    this.fox = this.makeFighter("gentfox", 0.84, DUEL.startFox);
    this.boss = this.makeFighter(this.def.art, this.def.scale, DUEL.startBoss);
    this.boss.sprite.setFlipX(false);
    this.pg = this.add.graphics().setDepth(30);
    this.fg = this.add.graphics().setDepth(40);
    this.dim = this.add.rectangle(W / 2, H / 2, W * 3, H * 3, 0x120d30, 0).setDepth(25);
    this.vg = this.add.graphics().setDepth(66);
    this.darkUntil = 0;
    this.refreshFans(true);
    // 장갑 (던지기 연출)
    this.glove = this.add.text(DUEL.startFox, GROUND - 80, "🧤", { fontSize: "40px" }).setOrigin(0.5).setDepth(50);
    this.bubble = this.add
      .text(DUEL.startBoss, GROUND - this.def.h - 70, this.def.line, { fontSize: "15px", color: "#3b2a5a", backgroundColor: "#fff8e8", padding: { x: 8, y: 5 }, fontStyle: "bold" })
      .setOrigin(0.5, 1)
      .setDepth(50)
      .setAlpha(0);
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once("shutdown", () => {
      this.scale.off("resize", this.fit, this);
      this.cutin?.destroy();
      this.cutin = undefined;
    });
  }

  /** 무대 전체가 화면에 들어오게 (가로 · 세로 어느 쪽이든) */
  private fit() {
    const cam = this.cameras.main;
    const w = this.scale.width;
    const h = this.scale.height;
    cam.setViewport(0, 0, w, h);
    cam.setZoom(Math.min(w / W, h / H));
    cam.centerOn(W / 2, H / 2);
  }

  // ───────────────────────── 무대 (달밤 들판) ─────────────────────────

  private drawStage() {
    const g = this.add.graphics().setDepth(0);
    // 하늘: 남색 → 보라 (위에서 아래)
    g.fillGradientStyle(0x1d2363, 0x1d2363, 0x5b4a9e, 0x5b4a9e, 1);
    g.fillRect(-W, -H, W * 3, GROUND + H);
    // 별
    for (let i = 0; i < 60; i++) {
      const x = (i * 157) % (W + 200) - 100;
      const y = 20 + ((i * 83) % 250);
      g.fillStyle(0xfff6c8, 0.35 + ((i * 7) % 6) / 10);
      g.fillCircle(x, y, 1 + (i % 3) * 0.6);
    }
    // 큰 둥근 달 (얼굴은 그리지 않음 · 노란빛)
    g.fillStyle(0xfff3b0, 0.18);
    g.fillCircle(780, 110, 92);
    g.fillStyle(0xfff6c8, 1);
    g.fillCircle(780, 110, 62);
    g.fillStyle(0xf3e3a0, 1);
    g.fillCircle(760, 96, 10);
    g.fillCircle(800, 128, 7);
    // 먼 언덕 (보라 · 남색)
    g.fillStyle(0x3c3a86, 1);
    for (let i = -2; i < 8; i++) g.fillEllipse(i * 190 + 60, GROUND - 20, 320, 160);
    g.fillStyle(0x2f6f5e, 1);
    for (let i = -2; i < 9; i++) g.fillEllipse(i * 150 + 20, GROUND + 6, 260, 90);
    // 들판 바닥
    g.fillStyle(0x3d8a5f, 1);
    g.fillRect(-W, GROUND, W * 3, H);
    g.fillStyle(0x4fa56e, 1);
    g.fillRect(-W, GROUND, W * 3, 8);
    // 풀 · 꽃 (분홍 · 노랑 · 하늘)
    const flowers = [0xffb3d9, 0xffe78a, 0xa8dcff, 0xffffff];
    for (let i = 0; i < 46; i++) {
      const x = (i * 97) % (W + 160) - 80;
      const y = GROUND + 14 + ((i * 31) % 26);
      g.fillStyle(0x62bb7d, 1);
      g.fillTriangle(x - 4, y + 6, x, y - 6, x + 4, y + 6);
      if (i % 3 === 0) {
        g.fillStyle(flowers[i % flowers.length], 1);
        g.fillCircle(x + 6, y - 2, 3);
      }
    }
    // 관중석 (아래쪽 나무 단)
    g.fillStyle(0x7a5a3c, 1);
    g.fillRoundedRect(-40, H - 64, W + 80, 30, 8);
    g.fillStyle(0x8f6c49, 1);
    g.fillRoundedRect(-40, H - 40, W + 80, 60, 8);
    g.fillStyle(0xffd27a, 0.9);
    for (let x = 0; x < W; x += 60) g.fillCircle(x + 30, H - 56, 3);
  }

  private makeFighter(base: string, scale: number, x: number): FView {
    const glow = this.add.ellipse(x, GROUND - 50, 130, 150, 0xffe066, 0).setDepth(9);
    const shadow = this.add.ellipse(x, GROUND + 4, 90, 16, 0x0b2a22, 0.4).setDepth(9);
    const key = `${base}_walk`;
    const fit = fitSmooth(base, scale, 0.88);
    scale = fit.scale;
    const sprite = this.add.sprite(x, GROUND, this.textures.exists(key) ? key : "warrior_walk", 0).setOrigin(0.5, fit.originY).setScale(scale).setDepth(20);
    if (base === "gentfox" || base.startsWith("moon")) sprite.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return { base, sprite, shadow, glow, x, y: 0, scale, hitFlash: 0 };
  }

  // ───────────────────────── 관중석 ─────────────────────────

  /** 관중: 여우신사 말고 모든 사람 + 봇 (작게) */
  private refreshFans(force = false) {
    const now = this.time.now;
    if (!force && now < this.fansAt) return;
    this.fansAt = now + 1000;
    const s = this.room.state as any;
    const want: { id: string; cls: string; name: string }[] = [];
    s.players?.forEach((p: any, id: string) => {
      if (id !== duelStore.start?.fox) want.push({ id, cls: p.cls, name: p.name });
    });
    s.bots?.list?.forEach((b: any, key: string) => want.push({ id: "bot:" + key, cls: b.cls, name: b.name || "봇" }));
    const keep = new Set(want.map((w) => w.id));
    for (const [id, f] of this.fans)
      if (!keep.has(id)) {
        f.sprite.destroy();
        f.label.destroy();
        f.emote?.destroy();
        this.fans.delete(id);
      }
    const gap = Math.min(110, (W - 80) / Math.max(1, want.length));
    want.forEach((w, i) => {
      const x = W / 2 + (i - (want.length - 1) / 2) * gap;
      let f = this.fans.get(w.id);
      if (!f) {
        const spec = playerSprite(w.cls);
        const key = `${spec.base}_walk`;
        const sprite = this.add.sprite(x, H - 46, this.textures.exists(key) ? key : "warrior_walk", 0).setOrigin(0.5, 0.88).setScale(spec.scale * 1.1).setDepth(60);
        const label = this.add.text(x, H - 22, w.name.slice(0, 8), { fontSize: "11px", color: "#fff8e8", stroke: "#3b2a5a", strokeThickness: 3 }).setOrigin(0.5, 0).setDepth(61);
        f = { id: w.id, sprite, label, x, hop: 0, emoteUntil: 0 };
        this.fans.set(w.id, f);
      }
      f.x = x;
      f.sprite.x = x;
      f.label.x = x;
    });
  }

  private fanCheer(id: string) {
    const f = this.fans.get(id);
    if (!f) return;
    f.hop = this.time.now;
    this.addFx({ kind: "word", x: f.x, y: H - 110, dur: 700, n: 0, color: 0xffe066 }, "📣");
  }

  private fanEmote(id: string, emote: string) {
    const f = this.fans.get(id);
    if (!f || !this.textures.exists(emote)) return;
    f.emote?.destroy();
    f.emote = this.add.image(f.x, H - 118, emote).setScale(1.4).setDepth(62);
    f.emoteUntil = this.time.now + 2200;
    f.hop = this.time.now;
  }

  // ───────────────────────── 매 프레임 ─────────────────────────

  update(time: number, delta: number) {
    const snap = duelStore.snap;
    for (const fx of duelStore.fx.splice(0)) this.onFx(fx, time);
    for (const id of duelStore.cheers.splice(0)) this.fanCheer(id);
    for (const e of duelStore.emotes.splice(0)) this.fanEmote(e.id, e.emote);
    this.refreshFans();
    if (snap) {
      this.drawFighter(this.fox, snap.f, true, snap, delta, time);
      this.drawFighter(this.boss, snap.b, false, snap, delta, time);
    }
    this.lockOn = !!snap?.lk;
    this.intro(time);
    this.dim.setAlpha(time < this.dimUntil ? 0.55 : this.lockOn ? 0.35 : 0);
    this.drawProjs(snap, time);
    this.drawHazards(snap, time);
    this.drawDark(time);
    this.drawFx(snap, time);
    // 관중 폴짝
    for (const f of this.fans.values()) {
      const k = (time - f.hop) / 450;
      const hop = k >= 0 && k < 1 ? Math.sin(k * Math.PI) * 26 : 0;
      f.sprite.y = H - 46 - hop;
      if (f.emote) {
        f.emote.y = H - 118 - hop;
        if (time > f.emoteUntil) {
          f.emote.destroy();
          f.emote = undefined;
        }
      }
    }
  }

  /** 장갑 던지기 → 번쩍 (빨간색 없음) */
  private intro(time: number) {
    if (this.introDone || !this.glove) return;
    const t = performance.now() - duelStore.startedAt;
    const from = DUEL.startFox;
    const to = DUEL.startBoss;
    if (t < 900) {
      const k = Math.min(1, t / 800);
      this.glove.setPosition(from + (to - from) * k, GROUND - 90 - Math.sin(k * Math.PI) * 120).setAngle(k * 720).setVisible(true);
    } else if (!this.introDone) {
      this.introDone = true;
      this.glove.setVisible(false);
      this.cameras.main.flash(260, 255, 246, 210);
      this.addFx({ kind: "ring", x: to, y: GROUND - 80, dur: 500, color: 0xffe066 });
      this.tweens.add({ targets: this.bubble, alpha: 1, duration: 200, yoyo: true, hold: 1300 });
    }
    void time;
  }

  private drawFighter(v: FView, s: DuelSnap["f"], fox: boolean, snap: DuelSnap, delta: number, time: number) {
    const [x, y, face, act, move, mt, , , inv, ] = s;
    // 부드럽게 따라감 (20Hz → 화면 프레임)
    const k = Math.min(1, delta / 60);
    v.x += (x - v.x) * (Math.abs(x - v.x) > 200 ? 1 : k);
    v.y += (y - v.y) * (Math.abs(y - v.y) > 200 ? 1 : k);
    const sp = v.sprite;
    sp.setPosition(v.x, GROUND - v.y);
    v.shadow.setPosition(v.x, GROUND + 4).setScale(Math.max(0.4, 1 - v.y / 300));
    // 그림은 모두 왼쪽을 봄 → 오른쪽을 보면 뒤집기
    sp.setFlipX(face > 0);
    sp.setAngle(0);
    sp.setScale(v.scale);
    let sheet = "walk";
    let frame = 0;
    const def = fox ? (FOX_DUEL.moves as Record<string, any>)[move] : (this.def.moves as Record<string, any>)[move];
    if (act === "walk") frame = Math.floor(time / 130) % 4;
    else if (act === "idle") frame = fox ? 0 : Math.floor(time / 260) % 4;
    else if (act === "jump") frame = 3;
    else if (act === "crouch") {
      sp.setScale(v.scale * 1.05, v.scale * 0.78);
    } else if (act === "block") {
      sheet = "hit";
      frame = 1;
      if (Math.floor(time / 60) % 2 === 0) this.addFx({ kind: "shield", x: v.x + face * 30, y: GROUND - v.y - 50, dur: 120 });
    } else if (act === "dash") frame = 1;
    else if (act === "move" && def) {
      sheet = "attack";
      if (fox) {
        // 필살 준비 = 넥타이 만지기 · 나머지는 기술마다 정한 칸
        frame = move === "super" && mt < def.startup ? 2 : def.frame ?? 0;
        if (move === "super" && mt >= def.startup) frame = 0;
      } else frame = Math.min(2, Math.floor((mt / Math.max(1, def.startup + def.active)) * 3));
    } else if (act === "hit") {
      sheet = "hit";
      frame = 0;
    } else if (act === "down" || act === "ko") {
      sheet = "hit";
      frame = 0;
      sp.setAngle(face > 0 ? -80 : 80);
      sp.y = GROUND - v.y - 10;
    } else if (act === "win") frame = fox ? 2 : Math.floor(time / 200) % 4;
    const key = `${v.base}_${sheet}`;
    if (this.textures.exists(key)) sp.setTexture(key, frame);
    // 맞으면 반짝 (흰빛) · 무적이면 살짝 투명
    v.hitFlash = Math.max(0, v.hitFlash - delta);
    sp.setTintFill(0xffffff);
    if (v.hitFlash <= 0) sp.clearTint();
    sp.setAlpha(inv ? 0.65 + Math.sin(time / 40) * 0.2 : 1);
    // 관중의 함성: 여우신사 금빛
    v.glow.setPosition(v.x, GROUND - v.y - 48).setFillStyle(0xffe066, fox && snap.ro > 0 ? 0.28 + Math.sin(time / 120) * 0.08 : 0);
  }

  // ───────────────────────── 장풍 그리기 ─────────────────────────

  private drawProjs(snap: DuelSnap | null, time: number) {
    const g = this.pg;
    g.clear();
    if (!snap) return;
    for (const [, kind, x, y, dir, wait] of snap.p) {
      const sy = GROUND - y;
      const t = time / 1000;
      switch (kind) {
        case "butterfly": {
          // 분홍 나비 무리가 땅을 타고 기어감
          for (let i = 0; i < 4; i++) {
            const bx = x - dir * i * 14;
            const by = sy - 10 - Math.abs(Math.sin(t * 9 + i)) * 10;
            const flap = 0.4 + Math.abs(Math.sin(t * 20 + i * 2)) * 0.6;
            g.fillStyle(i % 2 ? 0xffc3e6 : 0xff8fd0, 0.95);
            g.fillEllipse(bx - 5, by, 10 * flap, 12);
            g.fillEllipse(bx + 5, by, 10 * flap, 12);
            g.fillStyle(0x7a3f6a, 1);
            g.fillRect(bx - 1, by - 5, 2, 10);
          }
          g.fillStyle(0xffffff, 0.5);
          g.fillCircle(x + dir * 8, sy - 4, 3);
          break;
        }
        case "flame":
          g.fillStyle(0xffa23a, 0.9);
          g.fillCircle(x, sy - 15, 17 + Math.sin(t * 30) * 2);
          g.fillStyle(0xffe066, 1);
          g.fillCircle(x + dir * 3, sy - 15, 8);
          g.fillStyle(0xffc46b, 0.5);
          g.fillCircle(x - dir * 18, sy - 12, 8);
          break;
        case "snowball":
          g.fillStyle(0xffffff, 1);
          g.fillCircle(x, sy - 12, 13);
          g.lineStyle(2, 0x9fd8ff, 1);
          g.strokeCircle(x, sy - 12, 13);
          g.fillStyle(0xbfe8ff, 0.6);
          g.fillCircle(x - dir * 18, sy - 10, 4);
          break;
        case "spore":
          for (let i = 0; i < 6; i++) {
            g.fillStyle(i % 2 ? 0x9be36a : 0xc28aff, 0.9);
            g.fillCircle(x + Math.cos(t * 6 + i) * 12, sy - 15 + Math.sin(t * 7 + i * 2) * 10, 6);
          }
          break;
        case "feather":
          g.fillStyle(0xb9a3ff, 1);
          g.fillEllipse(x, sy - 8, 34, 11);
          g.lineStyle(2, 0xffffff, 0.8);
          g.lineBetween(x - 16, sy - 8, x + 16, sy - 8);
          break;
        case "cloud":
          g.fillStyle(0xa9b8d6, 1);
          g.fillCircle(x - 12, sy - 12, 11);
          g.fillCircle(x + 2, sy - 18, 14);
          g.fillCircle(x + 15, sy - 11, 10);
          g.fillStyle(0x9fd8ff, 0.9);
          for (let i = 0; i < 3; i++) g.fillRect(x - 10 + i * 10, sy + 2 + ((t * 80 + i * 7) % 12), 2, 6);
          break;
        case "pillow":
          g.fillStyle(0xf3e6ff, 1);
          g.fillRoundedRect(x - 24, sy - 24, 48, 26, 10);
          g.lineStyle(2, 0xc7b2ff, 1);
          g.strokeRoundedRect(x - 24, sy - 24, 48, 26, 10);
          g.fillStyle(0xc7b2ff, 1);
          g.fillCircle(x, sy - 11, 3);
          break;
        case "star":
          if (wait) {
            g.fillStyle(0xffe066, 0.35);
            g.fillEllipse(x, GROUND + 2, 30, 8);
          } else this.star(g, x, sy - 10, 13, 0xffe066, t * 4);
          break;
        case "shroom":
          if (wait) {
            g.fillStyle(0xc28aff, 0.5);
            for (let i = 0; i < 4; i++) g.fillCircle(x - 18 + i * 12, GROUND - 2 - Math.abs(Math.sin(t * 14 + i)) * 4, 4);
          } else {
            g.fillStyle(0xfff3e0, 1);
            g.fillRect(x - 10, sy - 80, 20, 80);
            g.fillStyle(0xc28aff, 1);
            g.slice(x, sy - 78, 38, Math.PI, 0, false);
            g.fillPath();
            g.fillStyle(0xffffff, 1);
            g.fillCircle(x - 14, sy - 92, 5);
            g.fillCircle(x + 10, sy - 98, 4);
          }
          break;
        case "bolt":
          // 예고: 위에 작은 먹구름 · 내리치면 노란 번개
          g.fillStyle(0xa9b8d6, 0.95);
          g.fillCircle(x - 14, GROUND - 240, 14);
          g.fillCircle(x + 4, GROUND - 248, 18);
          g.fillCircle(x + 20, GROUND - 238, 12);
          if (!wait) {
            g.lineStyle(7, 0xffe066, 1);
            g.beginPath();
            g.moveTo(x, GROUND - 228);
            for (let i = 1; i <= 6; i++) g.lineTo(x + (i % 2 ? 12 : -12), GROUND - 228 + i * 38);
            g.strokePath();
          }
          break;
        case "blade": {
          // 48단계 초승달 칼날: 예고 = 무대 끝에서 반짝이는 화살표 (높게/낮게) · 날아오면 하늘빛 초승달
          if (wait) {
            const ex = x < W / 2 ? DUEL.wall + 18 : W - DUEL.wall - 18;
            const a = 0.45 + Math.abs(Math.sin(t * 12)) * 0.5;
            g.fillStyle(0xcfe4ff, a);
            const d = x < W / 2 ? 1 : -1;
            g.fillTriangle(ex + d * 18, sy - 15, ex - d * 6, sy - 29, ex - d * 6, sy - 1);
            g.lineStyle(2, 0xffffff, a);
            g.strokeCircle(ex, sy - 15, 20);
          } else {
            g.fillStyle(0xcfe4ff, 1);
            g.slice(x, sy - 15, 26, -Math.PI / 2, Math.PI / 2, dir < 0);
            g.fillPath();
            g.fillStyle(0x1b1840, 1);
            g.fillCircle(x - dir * 10, sy - 15, 20);
            g.fillStyle(0xffffff, 0.35);
            g.fillCircle(x - dir * 30, sy - 15, 6);
          }
          break;
        }
        case "lullaby":
          // 자장가 파동: 커다란 하늘빛 물결 + 음표
          g.fillStyle(0x9fd8ff, 0.32);
          g.fillRoundedRect(x - 46, GROUND - 200, 92, 200, 40);
          g.lineStyle(3, 0xe6f6ff, 0.8);
          g.strokeRoundedRect(x - 46, GROUND - 200, 92, 200, 40);
          for (let i = 0; i < 4; i++) {
            const ny = GROUND - 40 - i * 45 + Math.sin(t * 5 + i) * 8;
            g.fillStyle(0xffffff, 0.9);
            g.fillCircle(x - 10 + (i % 2) * 18, ny, 5);
            g.fillRect(x - 6 + (i % 2) * 18, ny - 18, 2, 18);
          }
          break;
        default:
          g.fillStyle(0xffffff, 1);
          g.fillCircle(x, sy - 12, 10);
      }
    }
  }

  // ───────────────────────── 48단계: 무대 기술 ─────────────────────────

  /** 떨어지는 것: 1초 전 바닥 그림자 (점점 진해지고 커짐) → 위에서 떨어짐 · 독 웅덩이 */
  private drawHazards(snap: DuelSnap | null, time: number) {
    const g = this.pg;
    if (!snap) return;
    const t = time / 1000;
    const P = STAGE_HAZARDS[(duelStore.start?.kind ?? "fire_guardian") as keyof typeof STAGE_HAZARDS]?.puddle;
    for (const [x, w, left] of snap.pd ?? []) {
      // 독 웅덩이 (초록 · 보라 보글보글, 사라질 때 옅어짐)
      const a = Math.min(1, left / 10);
      const [c1, c2] = P?.colors ?? [0x7fd65a, 0xb07cff];
      g.fillStyle(c1, 0.55 * a);
      g.fillEllipse(x, GROUND + 4, w * 2.2, 18);
      g.fillStyle(c2, 0.5 * a);
      g.fillEllipse(x + 6, GROUND + 3, w * 1.3, 10);
      for (let i = 0; i < 3; i++) {
        const by = GROUND - ((t * 40 + i * 13) % 26);
        g.fillStyle(i % 2 ? c1 : c2, 0.8 * a);
        g.fillCircle(x - w * 0.6 + i * w * 0.6, by, 3 + (i % 2));
      }
    }
    for (const [, kind, x, y, k, w] of snap.hd ?? []) {
      // 그림자 (예고) — 빨간색 없음, 짙은 남색 + 종류 색 테두리
      const col = kind === "flame" ? 0xffa23a : kind === "ice" ? 0xbfe8ff : kind === "spore" ? 0x9be36a : kind === "feather" ? 0xb9a3ff : 0xffe066;
      const sz = 0.7 + 0.3 * Math.min(1, k);
      g.fillStyle(0x0b0a24, 0.45 + 0.3 * Math.min(1, k));
      g.fillEllipse(x, GROUND + 3, w * 2.8 * sz, 20 * sz);
      g.lineStyle(3, col, 0.6 + 0.4 * Math.abs(Math.sin(t * 10)));
      g.strokeEllipse(x, GROUND + 3, w * 2.8 * sz, 20 * sz);
      // 그림자 위 ▼ 표시 (통통 튀며 "여기 떨어져요")
      if (y > DUEL_STAGE.fallFrom * 0.5) {
        const ay = GROUND - 34 - Math.abs(Math.sin(t * 8)) * 8;
        g.fillStyle(col, 0.95);
        g.fillTriangle(x - 9, ay - 12, x + 9, ay - 12, x, ay);
        g.lineStyle(2, 0x0b0a24, 0.6);
        g.strokeTriangle(x - 9, ay - 12, x + 9, ay - 12, x, ay);
      }
      if (y > DUEL_STAGE.fallFrom) continue;
      const sy = GROUND - y;
      switch (kind) {
        case "flame":
          g.fillStyle(0xffa23a, 0.95);
          g.fillCircle(x, sy - 16, 16);
          g.fillTriangle(x - 14, sy - 22, x + 14, sy - 22, x, sy - 52);
          g.fillStyle(0xffe066, 1);
          g.fillCircle(x, sy - 14, 8);
          break;
        case "ice":
          g.fillStyle(0xbfe8ff, 0.95);
          g.fillTriangle(x - 13, sy - 40, x + 13, sy - 40, x, sy);
          g.lineStyle(2, 0xffffff, 0.9);
          g.lineBetween(x - 4, sy - 36, x, sy - 8);
          break;
        case "spore":
          for (let i = 0; i < 5; i++) {
            g.fillStyle(i % 2 ? 0x9be36a : 0xc28aff, 0.95);
            g.fillCircle(x + Math.cos(t * 8 + i) * 9, sy - 14 + Math.sin(t * 9 + i) * 7, 6);
          }
          break;
        case "feather":
          g.fillStyle(0xb9a3ff, 1);
          g.fillEllipse(x + Math.sin(t * 12 + x) * 5, sy - 12, 12, 30);
          g.lineStyle(2, 0xffffff, 0.8);
          g.lineBetween(x, sy - 26, x, sy + 2);
          break;
        case "bolt":
          g.lineStyle(6, 0xffe066, 1);
          g.beginPath();
          g.moveTo(x, sy - 60);
          g.lineTo(x + 10, sy - 36);
          g.lineTo(x - 8, sy - 22);
          g.lineTo(x + 4, sy);
          g.strokePath();
          break;
        default:
          // 별똥별: 꼬리 + 별
          g.fillStyle(0xfff6c8, 0.5);
          g.fillTriangle(x - 5, sy - 20, x + 5, sy - 20, x + 26, sy - 90);
          this.star(g, x, sy - 14, 14, 0xffe066, t * 5);
      }
    }
  }

  /** 화면 가장자리 어두움 (그림자 마법사) — 가운데는 보이게 */
  private drawDark(time: number) {
    const g = this.vg;
    g.clear();
    if (time >= this.darkUntil) return;
    const k = (this.darkUntil - time) / this.darkMs;
    const a = Math.min(1, k * 3, (1 - k) * 6 + 0.2) * 0.85;
    const c = 0x0b0a24;
    const e = 190;
    // 위 · 아래 · 왼쪽 · 오른쪽 띠 (바깥 진하게 → 안쪽 투명)
    g.fillGradientStyle(c, c, c, c, a, a, 0, 0);
    g.fillRect(-W, -H, W * 3, H + e);
    g.fillGradientStyle(c, c, c, c, 0, 0, a, a);
    g.fillRect(-W, H - e, W * 3, H + e);
    g.fillGradientStyle(c, c, c, c, a, 0, a, 0);
    g.fillRect(-W, -H, W + e, H * 3);
    g.fillGradientStyle(c, c, c, c, 0, a, 0, a);
    g.fillRect(W - e, -H, W + e, H * 3);
  }

  private star(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, rot = 0) {
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
      const rr = i % 2 ? r * 0.45 : r;
      pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * rr, y + Math.sin(a) * rr));
    }
    g.fillStyle(color, 1);
    g.fillPoints(pts, true);
  }

  private bowtie(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, color: number, rot: number) {
    const c = Math.cos(rot);
    const si = Math.sin(rot);
    const p = (dx: number, dy: number) => ({ x: x + dx * c - dy * si, y: y + dx * si + dy * c });
    g.fillStyle(color, 1);
    const a = p(0, 0);
    const b = p(-s, -s * 0.7);
    const d = p(-s, s * 0.7);
    const e = p(s, -s * 0.7);
    const f = p(s, s * 0.7);
    g.fillTriangle(a.x, a.y, b.x, b.y, d.x, d.y);
    g.fillTriangle(a.x, a.y, e.x, e.y, f.x, f.y);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(a.x, a.y, s * 0.28);
  }

  // ───────────────────────── 효과 ─────────────────────────

  private words: Phaser.GameObjects.Text[] = [];

  private addFx(fx: Omit<Fx, "t0"> & { t0?: number }, word?: string) {
    const f: Fx = { t0: this.time.now, ...fx };
    if (word !== undefined) {
      const tx = this.add
        .text(f.x, f.y, word, { fontSize: f.n ? `${f.n}px` : "22px", fontStyle: "bold", color: "#" + (f.color ?? 0xffffff).toString(16).padStart(6, "0"), stroke: "#3b2a5a", strokeThickness: 5 })
        .setOrigin(0.5)
        .setDepth(70);
      this.tweens.add({ targets: tx, y: f.y - 40, alpha: 0, duration: f.dur, ease: "Cubic.easeOut", onComplete: () => tx.destroy() });
      return;
    }
    this.fxs.push(f);
  }

  private onFx(fx: DuelFx, time: number) {
    const fxY = (y: number) => GROUND - y;
    switch (fx.e) {
      case "hit": {
        const v = fx.by === "fox" ? this.boss : this.fox;
        if (!fx.blocked) v.hitFlash = 70;
        this.addFx({ kind: fx.blocked ? "shieldBig" : "spark", x: fx.x, y: fxY(fx.y), dur: fx.blocked ? 260 : 320, color: fx.by === "fox" ? 0xff8fd0 : 0xffe066 });
        this.addFx({ kind: "word", x: fx.x, y: fxY(fx.y) - 30, dur: 650, color: fx.blocked ? 0x9fd8ff : 0xffffff, n: fx.dmg >= 100 ? 26 : 18 }, fx.blocked ? `막음 ${fx.dmg}` : String(fx.dmg));
        break;
      }
      case "clash":
        this.addFx({ kind: "ring", x: fx.x, y: fxY(fx.y), dur: 420, color: 0xffc3e6 });
        this.addFx({ kind: "word", x: fx.x, y: fxY(fx.y) - 30, dur: 700, color: 0xffe066, n: 24 }, "퐁!");
        break;
      case "throw":
        this.addFx({ kind: "swirl", x: fx.x, y: fxY(fx.y), dur: 600, color: 0xff8fd0 });
        this.addFx({ kind: "word", x: fx.x, y: fxY(fx.y) - 60, dur: 900, color: 0xffffff, n: 30 }, "🤝");
        break;
      case "superStart":
        this.dimUntil = time + 700;
        this.showCutin();
        break;
      case "superHit":
        this.addFx({ kind: "ties", x: fx.x, y: fxY(fx.y), dur: 500, n: fx.n });
        break;
      case "superFinish":
        this.addFx({ kind: "word", x: this.fox.x, y: GROUND - 150, dur: 1100, color: 0xffe0f0, n: 30 }, "흠~");
        this.addFx({ kind: "pop", x: fx.x, y: fxY(fx.y), dur: 700, color: 0xffe066 });
        this.addFx({ kind: "word", x: fx.x, y: fxY(fx.y) - 50, dur: 900, color: 0xffe066, n: 40 }, "펑!");
        break;
      case "superMiss":
        this.addFx({ kind: "word", x: this.fox.x, y: GROUND - 150, dur: 900, color: 0xcfe8ff, n: 20 }, "앗, 빗나갔다…");
        break;
      case "whiff":
        if (fx.move === "handshake") this.addFx({ kind: "word", x: this.fox.x, y: GROUND - 140, dur: 700, color: 0xcfe8ff, n: 18 }, "악수는 가까이서!");
        break;
      case "jump":
        this.addFx({ kind: "dust", x: (fx.who === "fox" ? this.fox : this.boss).x, y: GROUND, dur: 300 });
        break;
      case "hazard": {
        const hz = STAGE_HAZARDS[(duelStore.start?.kind ?? "fire_guardian") as keyof typeof STAGE_HAZARDS];
        if (hz) this.addFx({ kind: "word", x: W / 2, y: 110, dur: 1200, color: 0xffe066, n: 26 }, `${hz.icon} ${hz.name}!`);
        break;
      }
      case "land":
        this.addFx({ kind: "dust", x: fx.x, y: GROUND, dur: 300 });
        break;
      case "slip":
        this.addFx({ kind: "word", x: this.fox.x, y: GROUND - 150, dur: 900, color: 0xbfe8ff, n: 24 }, "미끌~!");
        break;
      case "dark":
        this.darkUntil = time + fx.ms;
        this.darkMs = fx.ms;
        break;
      case "roar":
        this.addFx({ kind: "word", x: W / 2, y: 150, dur: 1400, color: 0xffe066, n: 34 }, "📣 관중의 함성!");
        break;
      default:
        break;
    }
  }

  private showCutin() {
    this.cutin?.destroy();
    const c = this.add.container(-W, 210).setDepth(80);
    const band = this.add.graphics();
    band.fillStyle(0xff8fd0, 0.95);
    band.fillRect(-W, -70, W * 3, 140);
    band.fillStyle(0x9fd8ff, 1);
    band.fillRect(-W, -78, W * 3, 10);
    band.fillRect(-W, 68, W * 3, 10);
    c.add(band);
    if (this.textures.exists("gentfox_reveal_x2")) c.add(this.add.image(W / 2 - 220, 0, "gentfox_reveal_x2").setScale(0.62));
    c.add(this.add.text(W / 2 + 60, -10, "💥 나비넥타이 난무!", { fontSize: "40px", fontStyle: "bold", color: "#ffffff", stroke: "#7a3f6a", strokeThickness: 8 }).setOrigin(0.5));
    this.cutin = c;
    this.tweens.add({
      targets: c, x: 0, duration: 180, ease: "Back.easeOut",
      onComplete: () => this.tweens.add({ targets: c, x: W, alpha: 0, delay: 420, duration: 200, onComplete: () => c.destroy() }),
    });
  }

  private drawFx(snap: DuelSnap | null, time: number) {
    const g = this.fg;
    g.clear();
    // 기술이 이어지는 동안 그리는 효과 (모자 회오리 · 리본 · 돌진 선)
    if (snap) {
      const [, , face, act, move, mt] = snap.f;
      const fx = this.fox.x;
      const fy = GROUND - this.fox.y;
      if (act === "move" && move.startsWith("uppercut")) {
        for (let i = 0; i < 3; i++) {
          const a = time / 80 + (i * Math.PI * 2) / 3;
          g.lineStyle(4, i % 2 ? 0x9fd8ff : 0xff8fd0, 0.9);
          g.beginPath();
          g.arc(fx, fy - 60, 40 + i * 6, a, a + 1.6);
          g.strokePath();
        }
        g.fillStyle(0x3b2a5a, 1);
        g.fillRect(fx - 12, fy - 130, 24, 18);
        g.fillRect(fx - 18, fy - 113, 36, 4);
        g.fillStyle(0xff8fd0, 1);
        g.fillRect(fx - 12, fy - 117, 24, 4);
      }
      if (act === "move" && move.startsWith("ribbon") && mt > 80) {
        g.lineStyle(6, 0xff8fd0, 0.85);
        g.beginPath();
        for (let i = 0; i <= 10; i++) {
          const px = fx + face * (20 + i * 8);
          const py = fy - 55 + Math.sin(time / 50 + i) * 10;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.strokePath();
      }
      if (act === "move" && move === "super") {
        if (mt < FOX_DUEL.moves.super.startup) {
          // 넥타이를 만지며 반짝
          this.star(g, fx - face * 6, fy - 62, 8 + Math.sin(time / 50) * 3, 0xffe066, time / 200);
        } else {
          g.lineStyle(3, 0xffffff, 0.7);
          for (let i = 0; i < 5; i++) g.lineBetween(fx - face * (30 + i * 16), fy - 30 - i * 14, fx - face * (90 + i * 16), fy - 30 - i * 14);
        }
      }
      const [, , , bact, bmove] = snap.b;
      if (bact === "move" && (bmove === "skill1") && ["rush", "roll", "dive"].includes((this.def.moves.skill1?.fx ?? ""))) {
        g.fillStyle(0xd8c7a8, 0.5);
        for (let i = 0; i < 3; i++) g.fillCircle(this.boss.x - Math.sign(this.boss.sprite.flipX ? 1 : -1) * (30 + i * 18), GROUND - 6, 8 - i * 2);
      }
      if (bact === "move" && bmove === "superMove") {
        g.fillStyle(0x9fd8ff, 0.25);
        g.fillCircle(this.boss.x, GROUND - this.def.h / 2, 90 + Math.sin(time / 90) * 10);
      }
    }
    // 짧은 효과들
    this.fxs = this.fxs.filter((f) => time - f.t0 < f.dur);
    for (const f of this.fxs) {
      const k = (time - f.t0) / f.dur;
      const a = 1 - k;
      switch (f.kind) {
        case "spark":
          g.lineStyle(4, f.color ?? 0xffe066, a);
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4 + f.t0;
            const r0 = 8 + k * 16;
            const r1 = 20 + k * 34;
            g.lineBetween(f.x + Math.cos(ang) * r0, f.y + Math.sin(ang) * r0, f.x + Math.cos(ang) * r1, f.y + Math.sin(ang) * r1);
          }
          this.star(g, f.x, f.y, 12 * (1 - k * 0.5), 0xffffff, k * 3);
          break;
        case "shield":
        case "shieldBig": {
          const r = f.kind === "shield" ? 26 : 34 + k * 10;
          g.lineStyle(f.kind === "shield" ? 2 : 4, 0x9fd8ff, f.kind === "shield" ? 0.45 : a);
          const pts: Phaser.Math.Vector2[] = [];
          for (let i = 0; i < 6; i++) pts.push(new Phaser.Math.Vector2(f.x + Math.cos((i * Math.PI) / 3) * r * 0.6, f.y + Math.sin((i * Math.PI) / 3) * r));
          g.strokePoints(pts, true);
          break;
        }
        case "ring":
          g.lineStyle(5, f.color ?? 0xffffff, a);
          g.strokeCircle(f.x, f.y, 10 + k * 60);
          break;
        case "pop":
          g.fillStyle(f.color ?? 0xffe066, a * 0.5);
          g.fillCircle(f.x, f.y, 20 + k * 90);
          g.lineStyle(6, 0xffffff, a);
          g.strokeCircle(f.x, f.y, 30 + k * 110);
          break;
        case "swirl":
          for (let i = 0; i < 3; i++) {
            g.lineStyle(4, i % 2 ? 0x9fd8ff : 0xff8fd0, a);
            g.beginPath();
            g.arc(f.x, f.y, 30 + i * 12, k * 12 + i, k * 12 + i + 2.2);
            g.strokePath();
          }
          break;
        case "ties":
          for (let i = 0; i < 5; i++) {
            const ang = (i / 5) * Math.PI * 2 + (f.n ?? 0);
            const d = 20 + k * 90;
            this.bowtie(g, f.x + Math.cos(ang) * d, f.y + Math.sin(ang) * d * 0.7, 12 * a + 4, i % 2 ? 0x9fd8ff : 0xff8fd0, ang + k * 6);
          }
          break;
        case "dust":
          g.fillStyle(0xd8c7a8, a * 0.7);
          g.fillCircle(f.x - 20 - k * 20, f.y - 4, 8);
          g.fillCircle(f.x + 20 + k * 20, f.y - 4, 8);
          break;
        default:
          break;
      }
    }
  }
}
