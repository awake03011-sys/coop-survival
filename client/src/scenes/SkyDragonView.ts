// 56단계: 히든 보스 "별빛 용" 화면 — 머리 · 두 앞발이 화면 위쪽 1/3 에 붙어 카메라를 따라감 (몸은 화면 밖).
// - 등장: 화면이 천천히 어두워지고 별이 모이며 머리 · 앞발이 내려옴 (부드러운 화면이면 짧고 조용히)
// - 공격 예고: 바닥에 노란 점선 (1.5초) · 불꽃은 파랑 · 보라 · 금색 별불꽃 (입자는 여기서만 — 서버는 판정만)
// - 폰: 평소 반투명(50%), 공격할 때만 또렷하게
// - 빠른 깜박임 없음 (번쩍임 대신 천천히 진해짐), 빨강 · 주황 없음
// 그림은 SkyDragonArt.ts (나중에 그림 파일로 바꿀 자리)
import Phaser from "phaser";
import type { Room } from "colyseus.js";
import { BOSS_WARN, SKY } from "../../../shared/src/constants";
import { isSoftScreen } from "../settings";
import type { Effects } from "./Effects";
import { makeSkyHead, makeSkyPaw, SKY_ART, SKY_COLORS, type SkyHeadArt } from "./SkyDragonArt";

type Side = "L" | "R";

export interface SkyViewHost {
  scene: Phaser.Scene;
  room: Room;
  effects: Effects;
  /** 몬스터 몸(서버 id)의 화면 속 자리 */
  monsterPos(id: string): { x: number; y: number } | null;
  shake(ms: number, intensity: number): void;
  announce(title: string, sub: string): void;
  floatText(x: number, y: number, text: string, color: string): void;
}

interface Hazard {
  kind: "sweep" | "fan";
  start: number;
  until: number;
  // sweep
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
  dir?: number;
  gaps?: [number, number][];
  thick?: number;
  // fan
  x?: number;
  y?: number;
  angles?: number[];
  length?: number;
  width?: number;
  nextFx: number;
}

const D_DIM = 901;
const D_WARN = 955;
const D_FIRE = 956;
const D_GROUND = 957;
const D_SKY = 960;

export class SkyDragonView {
  private head?: SkyHeadArt;
  private skyPaw: Partial<Record<Side, Phaser.GameObjects.Container>> = {};
  private groundPaw: Partial<Record<Side, Phaser.GameObjects.Container>> = {};
  private downTag: Partial<Record<Side, Phaser.GameObjects.Text>> = {};
  private dim?: Phaser.GameObjects.Rectangle;
  private fx?: Phaser.GameObjects.Graphics;
  private hazards: Hazard[] = [];
  /** 0 = 하늘 밖 · 1 = 제자리 (등장 · 퇴장) */
  private desc = 0;
  private descTween?: Phaser.Tweens.Tween;
  private dimAlpha = 0;
  /** 약해짐 (머리가 땅으로) 0~1 */
  private weakT = 0;
  private attackUntil = 0;
  private alpha = 1;
  private jawOpenUntil = 0;
  private shown = false;
  private stars: Phaser.GameObjects.Arc[] = [];

  constructor(private host: SkyViewHost) {
    const room = host.room;
    room.onMessage("skyArrive", (e: { introMs: number; quick?: boolean }) => this.arrive(e.introMs, !!e.quick));
    room.onMessage("skyFight", () => undefined);
    room.onMessage("skyCast", (e: SkyCastMsg) => this.onCast(e));
    room.onMessage("skyPaw", (e: { side: Side; x: number; y: number; r: number; waveR: number; waveMs: number }) => this.onPaw(e));
    room.onMessage("skyMeteor", (e: { spots: [number, number][]; r: number }) => this.onMeteor(e.spots, e.r));
    room.onMessage("skyLift", () => undefined);
    room.onMessage("skyPawDown", (e: { side: Side; x: number; y: number }) => {
      host.floatText(e.x, e.y - 70, "💫 앞발이 쓰러졌어요!", "#ffe27a");
      host.effects.burst(e.x, e.y - 20, { texture: "spark", tint: [SKY_COLORS.starGold, 0xffffff], count: 12, speed: [30, 100], lifespan: 700, scale: [1.2, 0] });
    });
    room.onMessage("skyWeak", (e: { ms: number; x: number; y: number }) => {
      host.announce("🌟 별빛 용이 내려왔어요!", `${Math.round(e.ms / 1000)}초 동안 약해져요 — 머리를 공격하세요`);
    });
    room.onMessage("skyRise", () => undefined);
    room.onMessage("skyPhase", (e: { phase: number; name: string }) => {
      if (e.name) host.announce(e.name, "공격이 빨라지고 두 가지를 섞어 써요");
    });
    room.onMessage("skyDown", () => this.leave());
    host.scene.events.once("shutdown", () => this.destroy());
  }

  // ───────────────────────── 등장 · 퇴장 ─────────────────────────

  private build() {
    if (this.head) return;
    const scene = this.host.scene;
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x0a0c26, 1).setOrigin(0).setDepth(D_DIM).setAlpha(0);
    this.fx = scene.add.graphics().setDepth(D_FIRE);
    this.head = makeSkyHead(scene);
    this.head.root.setDepth(D_SKY);
    for (const s of ["L", "R"] as Side[]) {
      this.skyPaw[s] = makeSkyPaw(scene, s === "L" ? -1 : 1).setDepth(D_SKY - 1);
    }
  }

  private arrive(introMs: number, quick: boolean) {
    this.build();
    this.shown = true;
    const soft = isSoftScreen();
    const ms = quick ? 900 : soft ? Math.min(introMs, SKY.softIntroMs) : introMs;
    this.descTween?.stop();
    this.desc = 0;
    // 천천히 어두워짐 → 별이 모임 → 머리 · 앞발이 내려옴
    this.descTween = this.host.scene.tweens.add({ targets: this, desc: 1, dimAlpha: 0.32, duration: ms, ease: "Sine.easeInOut", delay: quick ? 0 : ms * 0.25 });
    if (!quick) {
      this.host.announce("🌌 밤하늘이 내려앉아요…", "별빛 용이 나타났어요! 노란 점선을 피하세요");
      if (!soft) this.gatherStars(ms);
    }
  }

  /** 화면 곳곳의 작은 별이 머리 쪽으로 모임 (부드러운 화면이면 안 함) */
  private gatherStars(ms: number) {
    const scene = this.host.scene;
    const v = scene.cameras.main.worldView;
    const tx = v.centerX;
    const ty = v.y + v.height * 0.18;
    for (let i = 0; i < 26; i++) {
      const x = v.x + Math.random() * v.width;
      const y = v.y + Math.random() * v.height * 0.9;
      const c = scene.add.circle(x, y, 2 + Math.random() * 2.5, i % 3 ? SKY_COLORS.star : SKY_COLORS.starGold, 1).setDepth(D_SKY + 1).setAlpha(0);
      this.stars.push(c);
      scene.tweens.add({
        targets: c, alpha: { from: 0, to: 0.95 }, x: tx + (Math.random() - 0.5) * 120, y: ty + (Math.random() - 0.5) * 60,
        duration: ms * (0.6 + Math.random() * 0.3), ease: "Sine.easeIn", delay: Math.random() * ms * 0.2,
        onComplete: () => {
          scene.tweens.add({ targets: c, alpha: 0, duration: 400, onComplete: () => c.destroy() });
          this.stars = this.stars.filter((s) => s !== c);
        },
      });
    }
  }

  /** 쓰러뜨림: 하늘 위로 천천히 사라짐 */
  private leave() {
    if (!this.head) return;
    this.descTween?.stop();
    this.descTween = this.host.scene.tweens.add({ targets: this, desc: 0, dimAlpha: 0, duration: 1600, ease: "Sine.easeIn", onComplete: () => (this.shown = false) });
    const v = this.host.scene.cameras.main.worldView;
    this.host.effects.burst(v.centerX, v.y + v.height * 0.2, { texture: "spark", tint: [SKY_COLORS.starGold, SKY_COLORS.star, 0xffffff], count: 30, speed: [60, 200], lifespan: 1200, scale: [1.6, 0] });
  }

  // ───────────────────────── 매 프레임 ─────────────────────────

  update(now: number) {
    const sky = (this.host.room.state as { run?: { sky?: SkyStateView } }).run?.sky;
    const stage = sky?.stage ?? 0;
    // 들어와 보니 이미 싸우는 중 (늦게 들어옴) → 바로 제자리
    if (stage > 0 && !this.shown) {
      this.build();
      this.shown = true;
      this.desc = 1;
      this.dimAlpha = 0.32;
    }
    // 진 판 · 새 판: 조용히 사라짐
    if (stage === 0 && this.shown && !this.descTween?.isPlaying()) this.leave();
    if (!this.head || !this.dim || !this.fx) return;
    const visible = this.shown || this.desc > 0.001;
    this.head.root.setVisible(visible);
    this.dim.setVisible(visible && this.dimAlpha > 0.005);
    for (const s of ["L", "R"] as Side[]) this.skyPaw[s]?.setVisible(visible);
    if (!visible) {
      this.clearGround();
      this.fx.clear();
      return;
    }
    const scene = this.host.scene;
    const cam = scene.cameras.main;
    const v = cam.worldView;
    const W = scene.scale.width;
    const H = scene.scale.height;
    const s = Math.min(W / 1280, H / 720) * 1.15;
    const k = s / cam.zoom;
    this.dim.setPosition(v.x - 2, v.y - 2).setSize(v.width + 4, v.height + 4).setAlpha(this.dimAlpha);
    // 폰: 평소 반투명 · 공격할 때만 또렷하게
    const phone = document.body.classList.contains("touch");
    const want = phone && now > this.attackUntil ? 0.5 : 1;
    this.alpha += (want - this.alpha) * 0.08;
    const off = (1 - this.desc) * v.height * 0.55;
    const bob = Math.sin(now / 1100) * 6 * k;
    // 머리: 화면 위 가운데 (약해지면 땅으로 내려온 몸 자리)
    let hx = v.centerX;
    let hy = v.y + v.height * 0.17 - off + bob;
    let hs = k;
    const weak = !!sky?.weak;
    this.weakT += ((weak ? 1 : 0) - this.weakT) * 0.06;
    if (this.weakT > 0.01 && sky?.head) {
      const p = this.host.monsterPos(sky.head);
      if (p) {
        const t = this.weakT;
        hx = hx + (p.x - hx) * t;
        hy = hy + (p.y - 40 - hy) * t;
        hs = hs + (0.55 - hs) * t;
      }
    }
    this.head.root.setPosition(hx, hy).setScale(hs).setAlpha(this.alpha);
    this.head.root.setRotation(this.weakT * 0.12 * Math.sin(now / 500));
    this.head.eyes.setAlpha(weak ? 0.45 : now < this.attackUntil ? 1 : 0.85);
    this.head.jaw.setScale(1, now < this.jawOpenUntil ? 1.7 : 1);
    // 앞발: 하늘에선 머리 양옆 · 땅에 있으면 몸 자리에
    for (const side of ["L", "R"] as Side[]) {
      const sp = this.skyPaw[side]!;
      const ground = side === "L" ? sky?.pawLDown : sky?.pawRDown;
      const id = side === "L" ? sky?.pawL : sky?.pawR;
      const hpFrac = side === "L" ? sky?.pawLHp ?? 1 : sky?.pawRHp ?? 1;
      const sx = side === "L" ? -1 : 1;
      sp.setVisible(!ground);
      if (!ground) {
        sp.setPosition(v.centerX + sx * Math.min(v.width * 0.36, SKY_ART.headW * 1.05 * k), v.y + v.height * 0.3 - off - bob).setScale(k * 0.95).setAlpha(this.alpha);
        this.removeGround(side);
        continue;
      }
      const p = id ? this.host.monsterPos(id) : null;
      if (!p) continue;
      let gp = this.groundPaw[side];
      if (!gp) {
        gp = makeSkyPaw(scene, sx).setDepth(D_GROUND);
        this.groundPaw[side] = gp;
      }
      const down = hpFrac <= 0;
      gp.setPosition(p.x, p.y - 10).setScale(0.78).setAlpha(down ? 0.7 : 1).setRotation(down ? sx * 0.25 : 0);
      if (down && !this.downTag[side]) this.downTag[side] = scene.add.text(p.x, p.y - 80, "💫", { fontSize: "26px" }).setOrigin(0.5).setDepth(D_GROUND + 1);
      if (!down && this.downTag[side]) {
        this.downTag[side]!.destroy();
        this.downTag[side] = undefined;
      }
      this.downTag[side]?.setPosition(p.x, p.y - 80 + Math.sin(now / 400) * 4);
    }
    this.drawHazards(now);
  }

  private removeGround(side: Side) {
    this.groundPaw[side]?.destroy();
    this.groundPaw[side] = undefined;
    this.downTag[side]?.destroy();
    this.downTag[side] = undefined;
  }

  private clearGround() {
    this.removeGround("L");
    this.removeGround("R");
  }

  // ───────────────────────── 공격 ─────────────────────────

  private onCast(e: SkyCastMsg) {
    const now = this.host.scene.time.now;
    const warn = e.warnMs ?? SKY.warnMs;
    const scene = this.host.scene;
    const g = scene.add.graphics().setDepth(D_WARN);
    const Y = BOSS_WARN.ground;
    if (e.p === "sweep") {
      this.attackUntil = Math.max(this.attackUntil, now + warn + (e.ms ?? 0) + 400);
      const { x0, x1, y0, y1, gaps } = e as Required<SkyCastMsg>;
      dottedRect(g, x0, y0, x1 - x0, y1 - y0, Y, 3);
      // 쓸고 갈 방향 화살표
      const ay = (y0 + y1) / 2;
      const ax = e.dir! > 0 ? x0 + 40 : x1 - 40;
      g.lineStyle(4, Y, 0.9);
      g.lineBetween(ax, ay, ax + e.dir! * 80, ay);
      g.fillStyle(Y, 0.9);
      g.fillTriangle(ax + e.dir! * 96, ay, ax + e.dir! * 76, ay - 12, ax + e.dir! * 76, ay + 12);
      // 빈틈 (연두 점선 띠 + "빈틈")
      for (const [a, b] of gaps) {
        g.fillStyle(BOSS_WARN.safe, 0.12);
        g.fillRect(x0, a, x1 - x0, b - a);
        dottedLine(g, x0, a, x1, a, BOSS_WARN.safe, 3);
        dottedLine(g, x0, b, x1, b, BOSS_WARN.safe, 3);
        this.label(x0 + 70, (a + b) / 2, "빈틈", warn);
      }
      this.fadeWarn(g, warn);
      scene.time.delayedCall(warn, () => this.hazards.push({ kind: "sweep", start: this.host.scene.time.now, until: this.host.scene.time.now + (e.ms ?? 1400), x0, x1, y0, y1, dir: e.dir, gaps, thick: e.thick, nextFx: 0 }));
    } else if (e.p === "fan") {
      this.attackUntil = Math.max(this.attackUntil, now + warn + (e.ms ?? 0) + 400);
      this.jawOpenUntil = now + warn + (e.ms ?? 900);
      const { x, y, angles, length, width } = e as Required<SkyCastMsg>;
      for (const a of angles) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        const nx = -s * (width / 2);
        const ny = c * (width / 2);
        dottedLine(g, x + nx, y + ny, x + nx + c * length, y + ny + s * length, Y, 2);
        dottedLine(g, x - nx, y - ny, x - nx + c * length, y - ny + s * length, Y, 2);
      }
      this.fadeWarn(g, warn);
      scene.time.delayedCall(warn, () => this.hazards.push({ kind: "fan", start: this.host.scene.time.now, until: this.host.scene.time.now + (e.ms ?? 900), x, y, angles, length, width, nextFx: 0 }));
    } else if (e.p === "paw") {
      this.attackUntil = Math.max(this.attackUntil, now + warn + 600);
      dottedCircle(g, e.x!, e.y!, e.r!, Y, 3);
      dottedCircle(g, e.x!, e.y!, e.waveR!, Y, 2, 0.55);
      g.fillStyle(Y, 0.1);
      g.fillCircle(e.x!, e.y!, e.r!);
      this.fadeWarn(g, warn);
    } else if (e.p === "meteor") {
      this.attackUntil = Math.max(this.attackUntil, now + warn + 600);
      for (const [mx, my] of e.spots ?? []) {
        dottedCircle(g, mx, my, e.r!, Y, 3);
        g.fillStyle(Y, 0.1);
        g.fillCircle(mx, my, e.r!);
      }
      this.fadeWarn(g, warn);
    } else g.destroy();
  }

  /** 예고: 깜박이지 않고 천천히 진해졌다가 사라짐 */
  private fadeWarn(g: Phaser.GameObjects.Graphics, ms: number) {
    g.setAlpha(0.45);
    this.host.scene.tweens.add({ targets: g, alpha: 1, duration: Math.max(200, ms) });
    this.host.scene.time.delayedCall(ms, () => g.destroy());
  }

  private label(x: number, y: number, text: string, ms: number) {
    const t = this.host.scene.add
      .text(x, y, text, { fontSize: "14px", fontStyle: "bold", color: "#c8ffd8", stroke: "#000000", strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(D_WARN + 1);
    this.host.scene.time.delayedCall(ms, () => t.destroy());
  }

  private onPaw(e: { side: Side; x: number; y: number; r: number; waveR: number; waveMs: number }) {
    const scene = this.host.scene;
    const soft = isSoftScreen();
    // 둥근 충격파 (금색 · 보라 고리가 퍼짐)
    if (e.waveMs > 0) {
      const ring = scene.add.circle(e.x, e.y, e.r).setStrokeStyle(6, SKY_COLORS.starGold, 0.9).setDepth(D_FIRE);
      const ring2 = scene.add.circle(e.x, e.y, e.r * 0.8).setStrokeStyle(3, SKY_COLORS.fire[1], 0.8).setDepth(D_FIRE);
      scene.tweens.add({ targets: ring, radius: e.waveR, alpha: 0, duration: e.waveMs, ease: "Sine.easeOut", onComplete: () => ring.destroy() });
      scene.tweens.add({ targets: ring2, radius: e.waveR * 0.9, alpha: 0, duration: e.waveMs * 1.1, ease: "Sine.easeOut", onComplete: () => ring2.destroy() });
      this.host.effects.burst(e.x, e.y, { texture: "spark", tint: SKY_COLORS.fire, count: soft ? 8 : 18, speed: [80, 220], lifespan: 600, scale: [1.4, 0] });
      this.host.shake(soft ? 80 : 180, soft ? 0.002 : 0.006);
    }
  }

  private onMeteor(spots: [number, number][], r: number) {
    const soft = isSoftScreen();
    for (const [x, y] of spots) {
      this.host.effects.burst(x, y, { texture: "spark", tint: SKY_COLORS.fire, count: soft ? 6 : 14, speed: [60, r * 2.6], lifespan: 550, scale: [1.5, 0] });
      const c = this.host.scene.add.circle(x, y, r * 0.5).setStrokeStyle(4, SKY_COLORS.starGold, 0.9).setDepth(D_FIRE);
      this.host.scene.tweens.add({ targets: c, radius: r, alpha: 0, duration: 380, onComplete: () => c.destroy() });
    }
  }

  /** 지나가는 불벽 · 타는 줄기 (매 프레임 다시 그림) + 별불꽃 입자 */
  private drawHazards(now: number) {
    const g = this.fx!;
    g.clear();
    if (this.hazards.length === 0) return;
    const soft = isSoftScreen();
    for (const h of this.hazards) {
      if (h.kind === "sweep") {
        const t = Math.min(1, (now - h.start) / Math.max(1, h.until - h.start));
        const wx = h.dir! > 0 ? h.x0! + (h.x1! - h.x0!) * t : h.x1! - (h.x1! - h.x0!) * t;
        const half = h.thick! / 2;
        // 빈틈을 뺀 구간마다 띠
        const cuts = [...h.gaps!].sort((a, b) => a[0] - b[0]);
        let y = h.y0!;
        const segs: [number, number][] = [];
        for (const [a, b] of cuts) {
          if (a > y) segs.push([y, a]);
          y = Math.max(y, b);
        }
        if (y < h.y1!) segs.push([y, h.y1!]);
        for (const [a, b] of segs) {
          g.fillStyle(SKY_COLORS.fire[1], 0.35);
          g.fillRect(wx - half * 1.4, a, half * 2.8, b - a);
          g.fillStyle(SKY_COLORS.fire[0], 0.55);
          g.fillRect(wx - half, a, half * 2, b - a);
          g.fillStyle(SKY_COLORS.fire[2], 0.7);
          g.fillRect(wx - half * 0.3, a, half * 0.6, b - a);
        }
        if (now >= h.nextFx && segs.length) {
          h.nextFx = now + (soft ? 140 : 70);
          const [a, b] = segs[Math.floor(Math.random() * segs.length)];
          this.host.effects.burst(wx, a + Math.random() * (b - a), { texture: "spark", tint: SKY_COLORS.fire, count: 5, speed: [30, 90], lifespan: 500, scale: [1.3, 0] });
        }
      } else {
        const k = Math.min(1, (now - h.start) / 160);
        for (const a of h.angles!) {
          const ex = h.x! + Math.cos(a) * h.length! * k;
          const ey = h.y! + Math.sin(a) * h.length! * k;
          g.lineStyle(h.width!, SKY_COLORS.fire[1], 0.38);
          g.lineBetween(h.x!, h.y!, ex, ey);
          g.lineStyle(h.width! * 0.55, SKY_COLORS.fire[0], 0.6);
          g.lineBetween(h.x!, h.y!, ex, ey);
          g.lineStyle(h.width! * 0.18, SKY_COLORS.fire[2], 0.85);
          g.lineBetween(h.x!, h.y!, ex, ey);
        }
        if (now >= h.nextFx) {
          h.nextFx = now + (soft ? 160 : 80);
          const a = h.angles![Math.floor(Math.random() * h.angles!.length)];
          const d = Math.random() * h.length! * k;
          this.host.effects.burst(h.x! + Math.cos(a) * d, h.y! + Math.sin(a) * d, { texture: "spark", tint: SKY_COLORS.fire, count: 4, speed: [20, 70], lifespan: 450, scale: [1.2, 0] });
        }
      }
    }
    this.hazards = this.hazards.filter((h) => now < h.until);
  }

  destroy() {
    this.head?.root.destroy();
    for (const s of ["L", "R"] as Side[]) {
      this.skyPaw[s]?.destroy();
      this.removeGround(s);
    }
    this.dim?.destroy();
    this.fx?.destroy();
    for (const c of this.stars) c.destroy();
    this.head = undefined;
  }
}

interface SkyStateView {
  stage: number;
  head: string;
  pawL: string;
  pawR: string;
  pawLHp: number;
  pawRHp: number;
  pawLDown: boolean;
  pawRDown: boolean;
  weak: boolean;
}

interface SkyCastMsg {
  p: "sweep" | "fan" | "paw" | "meteor";
  warnMs?: number;
  ms?: number;
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
  dir?: number;
  gaps?: [number, number][];
  thick?: number;
  x?: number;
  y?: number;
  angles?: number[];
  length?: number;
  width?: number;
  r?: number;
  waveR?: number;
  spots?: [number, number][];
}

// ───────────────────────── 점선 그리기 ─────────────────────────

function dottedLine(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number, color: number, w: number, alpha = 0.95, dash = 12, gap = 9) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  g.lineStyle(w, color, alpha);
  for (let d = 0; d < len; d += dash + gap) {
    const e = Math.min(len, d + dash);
    g.lineBetween(x1 + ux * d, y1 + uy * d, x1 + ux * e, y1 + uy * e);
  }
}

function dottedRect(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number, lw: number) {
  dottedLine(g, x, y, x + w, y, color, lw);
  dottedLine(g, x + w, y, x + w, y + h, color, lw);
  dottedLine(g, x + w, y + h, x, y + h, color, lw);
  dottedLine(g, x, y + h, x, y, color, lw);
}

function dottedCircle(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, lw: number, alpha = 0.95) {
  const n = Math.max(12, Math.round((Math.PI * 2 * r) / 22));
  g.lineStyle(lw, color, alpha);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = a0 + (Math.PI * 2) / n * 0.55;
    g.beginPath();
    g.arc(x, y, r, a0, a1, false);
    g.strokePath();
  }
}
