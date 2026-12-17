// 56·57단계: 히든 보스 "별빛 용" 화면 — 머리 · 두 앞발이 화면 위쪽에 붙어 카메라를 따라감 (몸은 화면 밖).
// - 그림 (57단계): 몸 아래 가로선(원본 y=768)을 밤하늘 난간 띠로 덮고, 머리 · 앞발은 그 위에서 내려다봄
//   · 평소: 머리가 숨 쉬듯 위아래로 살짝 · 가끔 눈 깜빡임 (반투명 눈꺼풀)
//   · 앞발 내려치기: 하늘의 앞발이 살짝 들렸다 아래로 내려옴 → 땅에 남은 동안은 땅의 앞발 · 올라갈 때 다시 위로
//   · 불꽃: 숨결 그림을 늘이고 흔들어서 (입 · 부채 줄기 · 쓸기 불벽)
//   · 맞으면 하얗게 살짝 빛남 (0.5초에 한 번까지 — 빨강 없음)
// - 등장: 화면이 천천히 어두워지고 별이 모이며 머리 · 앞발이 내려옴 (부드러운 화면이면 짧고 조용히)
// - 공격 예고: 바닥에 노란 점선 (1.5초) · 불꽃은 파랑 · 보라 · 금색 별불꽃 (입자는 여기서만 — 서버는 판정만)
// - 폰: 평소 반투명(50%), 공격할 때만 또렷하게
// 그림 · 배치 숫자는 SkyDragonArt.ts
import Phaser from "phaser";
import type { Room } from "colyseus.js";
import { BOSS_WARN, SKY } from "../../../shared/src/constants";
import { isSoftScreen } from "../settings";
import type { Effects } from "./Effects";
import { loadSkyArt, makeGroundPaw, makeSkyRig, SKY_ART, SKY_COLORS, SKY_KEYS, skyArtReady, type SkyRig } from "./SkyDragonArt";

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

interface PawAnim {
  /** 0 = 제자리 · 1 = 아래로 내려옴 */
  drop: number;
  /** 0~1 내려치기 전 살짝 들기 */
  wind: number;
  tween?: Phaser.Tweens.Tween;
  wasGround: boolean;
}

const D_DIM = 901;
const D_WARN = 955;
const D_FIRE = 956;
const D_GROUND = 957;
const D_HEAD = 959;
const D_LEDGE = 960;
const D_PAW = 961;
/** 맞음 빛: 이 간격보다 자주 빛나지 않음 (1초에 2번 이하) */
const FLASH_GAP_MS = 500;

export class SkyDragonView {
  /** 테스트용으로 head.root (머리 위 가운데) 를 남겨 둠 */
  private head?: { root: Phaser.GameObjects.Container };
  private rig?: SkyRig;
  private groundPaw: Partial<Record<Side, { root: Phaser.GameObjects.Container; flash?: Phaser.GameObjects.Image }>> = {};
  private downTag: Partial<Record<Side, Phaser.GameObjects.Text>> = {};
  private dim?: Phaser.GameObjects.Rectangle;
  private fx?: Phaser.GameObjects.Graphics;
  private hazards: Hazard[] = [];
  /** 숨결 그림 (불꽃 줄기 · 불벽) — 매 프레임 다시 씀 */
  private breathPool: Phaser.GameObjects.Image[] = [];
  /** 0 = 하늘 밖 · 1 = 제자리 (등장 · 퇴장) */
  private desc = 0;
  private descTween?: Phaser.Tweens.Tween;
  private dimAlpha = 0;
  /** 약해짐 (머리가 땅으로) 0~1 */
  private weakT = 0;
  private attackUntil = 0;
  private alpha = 1;
  private breathUntil = 0;
  private shown = false;
  private stars: Phaser.GameObjects.Arc[] = [];
  private pawAnim: Record<Side, PawAnim> = { L: { drop: 0, wind: 0, wasGround: false }, R: { drop: 0, wind: 0, wasGround: false } };
  private nextBlink = 0;
  private blinkTween?: Phaser.Tweens.Tween;
  private flashAt = new Map<string, number>();
  /** 지금 화면에 놓인 머리 (맞은 숫자 자리) */
  private headScreen = { x: 0, y: 0 };
  private lastNow = 0;

  constructor(private host: SkyViewHost) {
    const room = host.room;
    // 그림은 처음 필요할 때 불러옴 (여우가 도발하는 10초 전부터)
    room.onMessage("skyFox", (e: { kind: string }) => {
      if (e.kind === "intro") loadSkyArt(host.scene);
    });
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
    // 맞으면 하얗게 살짝 (GameScene 의 숫자와 따로)
    room.onMessage("monsterHit", (e: { id: string; damage: number; blocked?: boolean; zone?: boolean }) => {
      if (e.damage > 0 && !e.zone) this.onHit(e.id);
    });
    host.scene.events.once("shutdown", () => this.destroy());
  }

  /** 이 몸(서버 id)이 용의 것이면 맞은 숫자를 띄울 화면 속 자리 (머리는 하늘에 그려진 자리) */
  hitPoint(id: string): { x: number; y: number } | null {
    const sky = this.skyState();
    if (!sky || sky.stage === 0) return null;
    if (id === sky.head) return { ...this.headScreen };
    if (id === sky.pawL || id === sky.pawR) return this.host.monsterPos(id);
    return null;
  }

  private skyState(): SkyStateView | undefined {
    return (this.host.room.state as { run?: { sky?: SkyStateView } }).run?.sky;
  }

  // ───────────────────────── 등장 · 퇴장 ─────────────────────────

  private build() {
    if (this.dim) return;
    const scene = this.host.scene;
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x0a0c26, 1).setOrigin(0).setDepth(D_DIM).setAlpha(0);
    this.fx = scene.add.graphics().setDepth(D_FIRE);
    // 그림이 오면 그때 몸을 만듦 (오기 전엔 어두워짐 · 별만)
    loadSkyArt(scene, () => {
      if (!this.dim || this.rig) return;
      this.rig = makeSkyRig(scene);
      this.rig.head.setDepth(D_HEAD);
      this.rig.ledge.setDepth(D_LEDGE);
      this.rig.paws.L.setDepth(D_PAW);
      this.rig.paws.R.setDepth(D_PAW);
      this.head = { root: this.rig.head };
    });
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
      const c = scene.add.circle(x, y, 2 + Math.random() * 2.5, i % 3 ? SKY_COLORS.star : SKY_COLORS.starGold, 1).setDepth(D_PAW + 1).setAlpha(0);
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
    if (!this.dim) return;
    this.descTween?.stop();
    this.descTween = this.host.scene.tweens.add({ targets: this, desc: 0, dimAlpha: 0, duration: 1600, ease: "Sine.easeIn", onComplete: () => (this.shown = false) });
    const v = this.host.scene.cameras.main.worldView;
    this.host.effects.burst(v.centerX, v.y + v.height * 0.2, { texture: "spark", tint: [SKY_COLORS.starGold, SKY_COLORS.star, 0xffffff], count: 30, speed: [60, 200], lifespan: 1200, scale: [1.6, 0] });
  }

  // ───────────────────────── 맞음 · 깜빡임 · 앞발 ─────────────────────────

  /** 맞으면 하얗게 살짝 (부위마다 0.5초에 한 번까지) */
  private onHit(id: string) {
    const sky = this.skyState();
    if (!sky || sky.stage === 0 || !this.rig) return;
    let target: Phaser.GameObjects.Image | undefined;
    if (id === sky.head) target = this.rig.headFlash;
    else if (id === sky.pawL) target = this.groundPaw.L?.flash;
    else if (id === sky.pawR) target = this.groundPaw.R?.flash;
    if (!target) return;
    const now = this.host.scene.time.now;
    if (now - (this.flashAt.get(id) ?? -Infinity) < FLASH_GAP_MS) return;
    this.flashAt.set(id, now);
    const peak = isSoftScreen() ? 0.18 : 0.32;
    this.host.scene.tweens.add({ targets: target, alpha: { from: peak, to: 0 }, duration: 320, ease: "Sine.easeOut" });
  }

  /** 가끔 눈 깜빡임 (반투명 눈꺼풀이 내려왔다 올라감) */
  private blink(now: number, weak: boolean) {
    const rig = this.rig!;
    if (rig.lids.length === 0) return;
    if (weak) {
      // 약해지면 눈을 반쯤 감음
      this.blinkTween?.stop();
      for (const l of rig.lids) l.scaleY += (0.5 - l.scaleY) * 0.1;
      return;
    }
    if (now < this.nextBlink || this.blinkTween?.isPlaying()) {
      if (!this.blinkTween?.isPlaying()) for (const l of rig.lids) l.scaleY += (0 - l.scaleY) * 0.15;
      return;
    }
    this.nextBlink = now + 2600 + Math.random() * 3600;
    this.blinkTween = this.host.scene.tweens.add({ targets: rig.lids, scaleY: 1, duration: 110, yoyo: true, hold: 60, ease: "Sine.easeInOut" });
  }

  private pawTween(side: Side, props: Partial<Pick<PawAnim, "drop" | "wind">>, duration: number, ease: string) {
    const a = this.pawAnim[side];
    a.tween?.stop();
    a.tween = this.host.scene.tweens.add({ targets: a, ...props, duration, ease });
  }

  // ───────────────────────── 매 프레임 ─────────────────────────

  update(now: number) {
    const sky = this.skyState();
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
    if (!this.dim || !this.fx) return;
    const visible = this.shown || this.desc > 0.001;
    this.dim.setVisible(visible && this.dimAlpha > 0.005);
    const rig = this.rig;
    // 프레임 수와 상관없이 같은 빠르기로 따라가기 (느린 폰에서도)
    const dt = Math.min(250, Math.max(0, now - (this.lastNow || now)));
    this.lastNow = now;
    const ease = (perFrame: number) => 1 - Math.pow(1 - perFrame, dt / 16.67);
    rig?.head.setVisible(visible);
    rig?.ledge.setVisible(visible);
    rig?.paws.L.setVisible(visible);
    rig?.paws.R.setVisible(visible);
    if (!visible) {
      this.clearGround();
      this.fx.clear();
      for (const b of this.breathPool) b.setVisible(false);
      return;
    }
    const scene = this.host.scene;
    const cam = scene.cameras.main;
    const v = cam.worldView;
    this.dim.setPosition(v.x - 2, v.y - 2).setSize(v.width + 4, v.height + 4).setAlpha(this.dimAlpha);
    this.drawHazards(now);
    if (!rig) return;
    const A = SKY_ART;
    const W = scene.scale.width;
    const H = scene.scale.height;
    // 원본 1px → 세상 px
    const k = (Math.min(W / 1280, H / 720) * A.screenScale) / cam.zoom;
    // 폰: 평소 반투명 · 공격할 때만 또렷하게
    const phone = document.body.classList.contains("touch");
    const want = phone && now > this.attackUntil ? 0.5 : 1;
    this.alpha += (want - this.alpha) * ease(0.08);
    // 난간(몸 아래 가로선) — 그림 위쪽이 화면 위 가장자리에 닿게. 등장 · 퇴장 땐 위로 빠짐
    const off = (1 - this.desc) * (A.railY * k + v.height * A.topPad + 40);
    const top = v.y + v.height * A.topPad - off;
    const railY = top + A.railY * k;
    const cx = v.centerX;
    const weak = !!sky?.weak;
    this.weakT += ((weak ? 1 : 0) - this.weakT) * ease(0.06);
    // 머리: 숨 쉬듯 위아래로 살짝
    const breathe = Math.sin((now / A.breatheMs) * Math.PI * 2) * A.breatheY;
    rig.headInner.setY(breathe);
    let hx = cx + (A.head.x + A.head.w / 2 - A.cx) * k;
    let hy = top + A.head.y * k;
    let hs = k;
    if (this.weakT > 0.01 && sky?.head) {
      const p = this.host.monsterPos(sky.head);
      if (p) {
        // 약해짐: 땅으로 내려온 몸 자리 (입이 몸 자리쯤 오게)
        const t = this.weakT;
        const ws = 0.16;
        hx += (p.x - hx) * t;
        hy += (p.y - A.head.h * 0.75 * ws - hy) * t;
        hs += (ws - hs) * t;
      }
    }
    rig.head.setPosition(hx, hy).setScale(hs).setAlpha(this.alpha);
    // 약해짐: 얼굴 둘레만 (잘린 그림의 네모 가장자리를 부드럽게 숨김)
    if (rig.weakMask) {
      const masked = this.weakT > 0.02;
      if (masked && !rig.head.mask) rig.head.setMask(rig.weakMask.createBitmapMask());
      if (!masked && rig.head.mask) rig.head.clearMask(true);
      if (masked) {
        const mx = 1 + (1 - this.weakT) * 3;
        rig.weakMask.setPosition(hx, hy + (A.head.h * 0.5 + breathe) * hs).setDisplaySize(A.head.w * 0.92 * hs * mx, A.head.h * 1.05 * hs * mx);
      }
    }
    rig.head.setRotation(this.weakT * 0.08 * Math.sin(now / 600));
    this.headScreen = { x: hx, y: hy + A.head.h * 0.55 * hs };
    this.blink(now, weak);
    // 입 숨결 (불꽃 공격 동안: 늘이고 흔들기)
    if (rig.mouthBreath) {
      const on = now < this.breathUntil;
      rig.mouthBreath.setVisible(on);
      if (on) {
        const w = 1 + Math.sin(now / 70) * 0.1;
        rig.mouthBreath.setScale((1 / A.tex) * w, (1 / A.tex) * (1.6 + Math.sin(now / 110) * 0.25)).setRotation(Math.sin(now / 160) * 0.08);
      }
    }
    // 난간 띠: 화면 폭 전체 (몸 아래 가로선 가림) — 약해지면 흐려짐
    const lg = rig.ledge;
    lg.clear();
    const la = this.alpha * (1 - this.weakT * 0.8);
    const band = 26 * k;
    lg.fillStyle(SKY_COLORS.ledge, 0.96 * la);
    lg.fillRect(v.x - 4, railY - band * 0.9, v.width + 8, band);
    lg.fillGradientStyle(SKY_COLORS.ledge, SKY_COLORS.ledge, SKY_COLORS.ledge, SKY_COLORS.ledge, 0.85 * la, 0.85 * la, 0, 0);
    lg.fillRect(v.x - 4, railY + band * 0.1, v.width + 8, band * 1.6);
    lg.fillStyle(SKY_COLORS.starGold, 0.55 * la);
    lg.fillRect(v.x - 4, railY - band * 0.9, v.width + 8, Math.max(1, 2 * k));
    for (let i = 0; i < 14; i++) {
      const sx = v.x + ((i * 0.618 + 0.13) % 1) * v.width;
      lg.fillStyle(i % 3 ? SKY_COLORS.star : SKY_COLORS.starGold, (0.5 + 0.3 * Math.sin(now / 900 + i)) * la);
      lg.fillCircle(sx, railY - band * 0.4 + ((i * 37) % 9) * k, Math.max(1, 3 * k));
    }
    // 앞발: 하늘에선 난간 위 · 내려치면 아래로 내려왔다가 땅의 앞발 · 올라갈 때 다시 위로
    for (const side of ["L", "R"] as Side[]) {
      const part = side === "L" ? A.pawL : A.pawR;
      const sp = rig.paws[side];
      const an = this.pawAnim[side];
      const ground = !!(side === "L" ? sky?.pawLDown : sky?.pawRDown);
      if (!ground && an.wasGround) this.pawTween(side, { drop: 0 }, 480, "Back.easeOut");
      if (ground && !an.wasGround && an.drop < 0.5) this.pawTween(side, { drop: 1, wind: 0 }, 160, "Quad.easeIn");
      an.wasGround = ground;
      const dy = (an.drop * A.slamDrop - an.wind * A.windUp) * k;
      const ds = 1 + an.drop * 0.18;
      sp.setPosition(cx + (part.x + part.w / 2 - A.cx) * k, top + part.y * k + dy).setScale(k * ds).setAlpha(this.alpha * (1 - an.drop * 0.85));
      sp.setVisible(an.drop < 0.98);
      rig.headSides[side]?.setAlpha(1 - an.drop);
      const id = side === "L" ? sky?.pawL : sky?.pawR;
      const hpFrac = side === "L" ? sky?.pawLHp ?? 1 : sky?.pawRHp ?? 1;
      if (!ground) {
        this.removeGround(side);
        continue;
      }
      const p = id ? this.host.monsterPos(id) : null;
      if (!p) continue;
      let gp = this.groundPaw[side];
      if (!gp) {
        gp = makeGroundPaw(scene, side);
        gp.root.setDepth(D_GROUND);
        this.groundPaw[side] = gp;
        // 쿵: 살짝 납작했다가 제 모양
        const base = gp.root.scale;
        scene.tweens.add({ targets: gp.root, scaleY: { from: base * 0.8, to: base }, scaleX: { from: base * 1.12, to: base }, duration: 260, ease: "Back.easeOut" });
      }
      const down = hpFrac <= 0;
      const sx = side === "L" ? -1 : 1;
      gp.root.setPosition(p.x, p.y + 8).setAlpha(down ? 0.7 : 1).setRotation(down ? sx * 0.25 : 0);
      if (down && !this.downTag[side]) this.downTag[side] = scene.add.text(p.x, p.y - 80, "💫", { fontSize: "26px" }).setOrigin(0.5).setDepth(D_GROUND + 1);
      if (!down && this.downTag[side]) {
        this.downTag[side]!.destroy();
        this.downTag[side] = undefined;
      }
      this.downTag[side]?.setPosition(p.x, p.y - 80 + Math.sin(now / 400) * 4);
    }
  }

  private removeGround(side: Side) {
    this.groundPaw[side]?.root.destroy();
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
      this.breathUntil = Math.max(this.breathUntil, now + warn * 0.6 + (e.ms ?? 1400));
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
      this.breathUntil = Math.max(this.breathUntil, now + warn * 0.6 + (e.ms ?? 900));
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
      // 하늘의 앞발이 살짝 들림 (내려치기 준비)
      if (e.side === "L" || e.side === "R") this.pawTween(e.side, { wind: 1 }, Math.max(300, warn - 150), "Sine.easeOut");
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
    let used = 0;
    const hideRest = () => {
      for (let i = used; i < this.breathPool.length; i++) this.breathPool[i].setVisible(false);
    };
    if (this.hazards.length === 0) {
      hideRest();
      return;
    }
    const soft = isSoftScreen();
    const art = skyArtReady();
    /** 숨결 그림 하나 (늘이고 흔들기): 위 가운데 (x, y) 에서 rot 방향으로 길이 len · 폭 w */
    const breath = (x: number, y: number, rot: number, len: number, w: number, seed: number) => {
      if (!art) return;
      let b = this.breathPool[used];
      if (!b) {
        b = this.host.scene.add.image(0, 0, SKY_KEYS.breath).setOrigin(0.5, 0.04).setDepth(D_FIRE);
        this.breathPool.push(b);
      }
      used++;
      const tex = b.frame;
      const wob = 1 + Math.sin(now / 70 + seed) * 0.12;
      b.setVisible(true)
        .setPosition(x, y)
        .setRotation(rot + Math.sin(now / 120 + seed * 1.7) * 0.05)
        .setScale((w / tex.width) * wob, (len / tex.height) * (1 + Math.sin(now / 95 + seed) * 0.06))
        .setAlpha(0.92);
    };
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
          // 판정 띠는 옅게 · 위에 숨결 그림을 세로로 늘여 흔듦 (그림이 없으면 띠만 진하게)
          g.fillStyle(SKY_COLORS.fire[1], art ? 0.18 : 0.35);
          g.fillRect(wx - half * 1.4, a, half * 2.8, b - a);
          if (!art) {
            g.fillStyle(SKY_COLORS.fire[0], 0.55);
            g.fillRect(wx - half, a, half * 2, b - a);
            g.fillStyle(SKY_COLORS.fire[2], 0.7);
            g.fillRect(wx - half * 0.3, a, half * 0.6, b - a);
          }
          breath(wx, a - 6, 0, b - a + 12, half * 3.2, a * 0.01);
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
          g.lineStyle(h.width!, SKY_COLORS.fire[1], art ? 0.2 : 0.38);
          g.lineBetween(h.x!, h.y!, ex, ey);
          if (!art) {
            g.lineStyle(h.width! * 0.55, SKY_COLORS.fire[0], 0.6);
            g.lineBetween(h.x!, h.y!, ex, ey);
            g.lineStyle(h.width! * 0.18, SKY_COLORS.fire[2], 0.85);
            g.lineBetween(h.x!, h.y!, ex, ey);
          }
          // 숨결 그림은 아래를 향하니 줄기 방향으로 돌려서 (−90°)
          breath(h.x!, h.y!, a - Math.PI / 2, h.length! * k, h.width! * 1.9, a * 10);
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
    hideRest();
  }

  destroy() {
    this.rig?.destroy();
    this.rig = undefined;
    this.clearGround();
    this.dim?.destroy();
    this.dim = undefined;
    this.fx?.destroy();
    this.fx = undefined;
    for (const b of this.breathPool) b.destroy();
    this.breathPool = [];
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
  side?: Side;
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
