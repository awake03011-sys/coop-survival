/**
 * 62단계: 30일 히든 보스 무대 (우주 차원) 화면.
 * - 소용돌이: 들어갈 때 · 돌아올 때 화면 가운데로 감기는 별빛 나선 (빨간색 없음 · 깜빡임 없음)
 *   "부드러운 화면" (기본 켜짐) 이면 더 짧고 · 더 느리게 돌고 · 더 흐린 나선
 * - 무대: 맵 오른쪽 바깥 멀리 (서버가 정한 dimX · dimY · dimR) 별 · 성운 · 둥근 빛나는 무대
 * - 무대에 있는 동안 카메라는 무대 둘레만, 내 이동 예측도 무대 원 안 (GameScene 이 arena 를 받음)
 */
import Phaser from "phaser";
import type { Room } from "colyseus.js";
import { SKY_DIM } from "../../../shared/src/data/skyDragon";
import { isSoftScreen } from "../settings";

type Arena = { x: number; y: number; r: number };
type DimMsg = { stage: number; ms?: number; x?: number; y?: number; r?: number; win?: boolean; join?: boolean };

const GLOW = "dim_glow";
const NAVY = 0x0b1030;

export class SkyDimView {
  private bg?: Phaser.GameObjects.Container;
  private bgArena?: Arena;
  private overlay: Phaser.GameObjects.Graphics;
  /** 소용돌이: 덮기(cover 0→1) · 걷기(reveal 1→0) */
  private swirl: { mode: "cover" | "reveal"; from: number; ms: number } | null = null;
  private tweens: Phaser.Tweens.Tween[] = [];

  constructor(
    private scene: Phaser.Scene,
    private room: Room,
    private hooks: { setArena(a: Arena | null): void; announce(t: string, sub?: string): void },
  ) {
    this.makeGlow();
    this.overlay = scene.add.graphics().setScrollFactor(0).setDepth(9000).setVisible(false);
    room.onMessage("skyDim", (e: DimMsg) => this.onMsg(e));
    scene.events.once("shutdown", () => this.teardown());
  }

  /** 지금 무대 (테스트 · GameScene 확인용) */
  get arena(): Arena | null {
    return this.bgArena ?? null;
  }

  get swirling(): string {
    return this.swirl ? this.swirl.mode : "";
  }

  private onMsg(e: DimMsg) {
    const soft = isSoftScreen();
    if (e.stage === 1) {
      const ms = e.ms ?? SKY_DIM.swirlInMs;
      this.startSwirl("cover", soft ? Math.min(ms, SKY_DIM.softSwirlMs) : ms);
      if (!e.join) this.hooks.announce("🌌 별빛 소용돌이가 모두를 감싸요", "마을은 잠시 멈춰요 · 별빛 무대로 가는 중");
    } else if (e.stage === 2) {
      if (typeof e.x === "number" && typeof e.y === "number" && typeof e.r === "number") this.enter({ x: e.x, y: e.y, r: e.r });
      this.startSwirl("reveal", soft ? 700 : 1100);
      this.hooks.announce("🌌 별빛 무대", "별가루를 모아 노포를 짓고 용을 맞히세요 · 마을은 멈춰 있어요");
    } else if (e.stage === 3) {
      const ms = e.ms ?? SKY_DIM.swirlOutMs;
      this.startSwirl("cover", soft ? Math.min(ms, SKY_DIM.softSwirlMs) : ms);
      this.hooks.announce(e.win ? "🌟 별빛 소용돌이를 타고 돌아가요" : "🌌 별빛 무대가 닫혀요", "원래 있던 자리로");
    } else if (e.stage === 0) {
      this.leave();
      this.startSwirl("reveal", soft ? 700 : 1100);
    }
  }

  /** 매 프레임: 상태와 맞추기 (메시지를 놓쳐도) + 소용돌이 그리기 */
  update(now: number) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sk = (this.room.state as any).run?.sky;
    const dim = sk?.dim ?? 0;
    if (dim === 2 && !this.bg && sk.dimR > 0) this.enter({ x: sk.dimX, y: sk.dimY, r: sk.dimR });
    if (dim === 0 && this.bg) {
      this.leave();
      this.startSwirl("reveal", 700);
    }
    this.drawSwirl(now);
  }

  private startSwirl(mode: "cover" | "reveal", ms: number) {
    // 덮는 중에 걷기가 오면 지금 진하기에서 이어서
    this.swirl = { mode, from: this.scene.time.now, ms: Math.max(200, ms) };
    this.overlay.setVisible(true);
  }

  private drawSwirl(now: number) {
    const s = this.swirl;
    const g = this.overlay;
    if (!s) return;
    const t = Math.min(1, (now - s.from) / s.ms);
    const ease = t * t * (3 - 2 * t);
    const cover = s.mode === "cover" ? ease : 1 - ease;
    if (s.mode === "reveal" && t >= 1) {
      this.swirl = null;
      g.clear().setVisible(false);
      return;
    }
    const cam = this.scene.cameras.main;
    const w = cam.width;
    const h = cam.height;
    const cx = w / 2;
    const cy = h / 2;
    g.clear();
    g.fillStyle(NAVY, 0.96 * cover).fillRect(0, 0, w, h);
    const soft = isSoftScreen();
    // 별빛 나선 6갈래 — 천천히 돌며 가운데로 감김 (색: 연보라 · 하늘 · 금빛, 빨강 없음 · 깜빡임 없음)
    const maxR = Math.hypot(w, h) * 0.6;
    const rot = (now / 1000) * (soft ? 0.7 : 1.6) * (s.mode === "cover" ? 1 : -1);
    const shrink = s.mode === "cover" ? 1 - ease * 0.55 : 0.45 + ease * 0.55;
    const cols = [0xc9b8ff, 0x9fd4ff, 0xffe7a8];
    const arm = Math.min(1, cover * 2.5);
    for (let k = 0; k < 6; k++) {
      const base = (k / 6) * Math.PI * 2 + rot;
      g.lineStyle(4 + (k % 2) * 3, cols[k % 3], (soft ? 0.4 : 0.7) * arm);
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const f = i / 40;
        const r = f * maxR * shrink;
        const a = base + f * 4.2;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokePath();
    }
    // 가운데 작은 빛 (부드럽게 커짐)
    g.fillStyle(0xeaf0ff, 0.35 * arm).fillCircle(cx, cy, 10 + 40 * cover);
  }

  /** 무대 그리기 + 카메라 · 예측을 무대에 맞춤 */
  private enter(a: Arena) {
    if (this.bg && this.bgArena && this.bgArena.x === a.x && this.bgArena.y === a.y) return;
    this.teardownBg();
    this.bgArena = a;
    this.bg = this.buildBackdrop(a);
    const pad = 520;
    this.scene.cameras.main.setBounds(a.x - a.r - pad, a.y - a.r - pad, (a.r + pad) * 2, (a.r + pad) * 2);
    this.hooks.setArena(a);
  }

  private leave() {
    this.teardownBg();
    this.hooks.setArena(null);
  }

  private teardownBg() {
    for (const t of this.tweens) t.stop();
    this.tweens = [];
    this.bg?.destroy(true);
    this.bg = undefined;
    this.bgArena = undefined;
  }

  private teardown() {
    this.teardownBg();
    this.overlay.destroy();
  }

  private makeGlow() {
    const tex = this.scene.textures;
    if (tex.exists(GLOW)) return;
    const c = tex.createCanvas(GLOW, 128, 128);
    if (!c) return;
    const ctx = c.getContext();
    const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.4, "rgba(255,255,255,0.45)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 128);
    c.refresh();
  }

  private buildBackdrop(a: Arena): Phaser.GameObjects.Container {
    const sc = this.scene;
    const soft = isSoftScreen();
    const half = a.r + 2200;
    const box = sc.add.graphics();
    box.fillStyle(NAVY, 1).fillRect(-half, -half, half * 2, half * 2);
    const parts: Phaser.GameObjects.GameObject[] = [box];
    // 성운: 크고 흐린 빛 덩어리 (보라 · 파랑 · 청록)
    const rnd = new Phaser.Math.RandomDataGenerator([`dim${a.x},${a.y}`]);
    const neb = [0x6a4cff, 0x2a7bd8, 0x3bb3c0, 0x9a62e0, 0x4058d8];
    for (let i = 0; i < 9; i++) {
      const ang = rnd.realInRange(0, Math.PI * 2);
      const d = rnd.realInRange(a.r * 0.6, a.r * 2.2);
      const img = sc.add
        .image(Math.cos(ang) * d, Math.sin(ang) * d, GLOW)
        .setTint(neb[i % neb.length])
        .setAlpha(rnd.realInRange(0.18, 0.3))
        .setScale(rnd.realInRange(9, 16), rnd.realInRange(6, 12))
        .setAngle(rnd.realInRange(0, 180))
        .setBlendMode(Phaser.BlendModes.ADD);
      parts.push(img);
    }
    // 별: 작은 점 (한 장) + 몇 개는 아주 천천히 반짝 (부드러운 화면이면 반짝임 없음)
    const stars = sc.add.graphics();
    for (let i = 0; i < 420; i++) {
      const x = rnd.realInRange(-half, half);
      const y = rnd.realInRange(-half, half);
      const big = rnd.frac() < 0.12;
      stars.fillStyle(rnd.pick([0xffffff, 0xdfe8ff, 0xfff3c8, 0xd8ccff]), rnd.realInRange(0.45, 0.95)).fillCircle(x, y, big ? 2.4 : 1.2);
    }
    parts.push(stars);
    for (let i = 0; i < 26; i++) {
      const x = rnd.realInRange(-half * 0.8, half * 0.8);
      const y = rnd.realInRange(-half * 0.8, half * 0.8);
      const tw = sc.add.image(x, y, GLOW).setTint(0xfff6d8).setScale(rnd.realInRange(0.18, 0.32)).setAlpha(0.7).setBlendMode(Phaser.BlendModes.ADD);
      parts.push(tw);
      if (!soft) this.tweens.push(sc.tweens.add({ targets: tw, alpha: { from: 0.35, to: 0.85 }, duration: rnd.between(2200, 4200), yoyo: true, repeat: -1, ease: "Sine.InOut", delay: rnd.between(0, 2000) }));
    }
    // 둥근 무대: 짙은 남보라 원판 + 안쪽 고리 + 빛나는 테두리 + 금빛 마름모
    const disc = sc.add.graphics();
    disc.fillStyle(0x6f86ff, 0.1).fillCircle(0, 0, a.r + 60);
    disc.fillStyle(0x161d4a, 0.94).fillCircle(0, 0, a.r);
    disc.fillStyle(0x222b66, 0.55).fillCircle(0, 0, a.r * 0.68);
    disc.lineStyle(2, 0x8fa8ff, 0.22).strokeCircle(0, 0, a.r * 0.34);
    disc.lineStyle(2, 0x8fa8ff, 0.22).strokeCircle(0, 0, a.r * 0.68);
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      disc.lineStyle(1.5, 0x8fa8ff, 0.12).lineBetween(Math.cos(ang) * a.r * 0.34, Math.sin(ang) * a.r * 0.34, Math.cos(ang) * a.r * 0.97, Math.sin(ang) * a.r * 0.97);
    }
    // 무대 위 별자리 점
    for (let i = 0; i < 60; i++) {
      const ang = rnd.realInRange(0, Math.PI * 2);
      const d = Math.sqrt(rnd.frac()) * a.r * 0.95;
      disc.fillStyle(0xe8eeff, rnd.realInRange(0.25, 0.6)).fillCircle(Math.cos(ang) * d, Math.sin(ang) * d, rnd.realInRange(1, 2.2));
    }
    disc.lineStyle(30, 0x6f86ff, 0.16).strokeCircle(0, 0, a.r + 14);
    disc.lineStyle(10, 0xbcd0ff, 0.85).strokeCircle(0, 0, a.r);
    disc.lineStyle(2, 0xffffff, 0.6).strokeCircle(0, 0, a.r - 7);
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      const x = Math.cos(ang) * a.r;
      const y = Math.sin(ang) * a.r;
      disc.fillStyle(0xffe08a, 0.95).fillPoints([new Phaser.Math.Vector2(x, y - 12), new Phaser.Math.Vector2(x + 8, y), new Phaser.Math.Vector2(x, y + 12), new Phaser.Math.Vector2(x - 8, y)], true);
    }
    parts.push(disc);
    // 무대 테두리 빛이 아주 천천히 숨 쉼 (부드러운 화면이면 고정)
    const rim = sc.add.image(0, 0, GLOW).setTint(0x8fa8ff).setScale((a.r * 2.5) / 128).setAlpha(0.12).setBlendMode(Phaser.BlendModes.ADD);
    parts.splice(1, 0, rim);
    if (!soft) this.tweens.push(sc.tweens.add({ targets: rim, alpha: { from: 0.08, to: 0.18 }, duration: 4000, yoyo: true, repeat: -1, ease: "Sine.InOut" }));
    return sc.add.container(a.x, a.y, parts).setDepth(-50);
  }
}
