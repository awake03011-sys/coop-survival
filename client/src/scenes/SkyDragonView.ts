// 56·57단계: 히든 보스 "별빛 용" 화면 — 머리 · 두 앞발이 화면 위쪽에 붙어 있음 (몸은 화면 밖).
// 59단계: 카메라는 늘 내 캐릭터만 따라감. 용은 카메라가 움직인 "뒤"(followupdate)에 화면 위쪽에 다시 놓음
//   → 한 프레임 늦게 놓여 화면이 끌려가 보이던 버그 수정. 브레스 때 용은 화면 안에서만 좌우로 움직임
//   · 추적 앞발 그림자 · 별빛 브레스(광선 · 별빛 자국) · 별똥 비 · 별의 포효(안전한 원 · 파도) · "✨ 회피!"
//   · 큰 공격: 흔들림 · 보라 · 금빛 비네트 · 별가루 · 밝아짐은 1초에 2번 이하. 부드러운 화면이면 흔들림 · 입자 크게 줄임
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
import { sfx } from "../audio/sfx";
import type { Effects } from "./Effects";
import { loadSkyArt, makeGroundPaw, makeSkyRig, SKY_ART, SKY_COLORS, SKY_KEYS, skyArtReady, skyScreenScale, type SkyRig } from "./SkyDragonArt";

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
  /** 사람(서버 id)의 화면 속 자리 */
  playerPos(id: string): { x: number; y: number } | null;
  myPos(): { x: number; y: number } | null;
  myId(): string;
}

interface Beam {
  start: number;
  until: number;
  x0: number;
  cy: number;
  dir: number;
  halfH: number;
  speed: number;
  width: number;
  drawWidth: number;
  tilts: number[];
  trailMs: number;
  nextFx: number;
  nextTrail: number;
}

interface Trail {
  x: number;
  cy: number;
  halfH: number;
  tilts: number[];
  until: number;
  ms: number;
}

interface TrackView {
  g: Phaser.GameObjects.Graphics;
  target: string;
  x: number;
  y: number;
  until: number;
  lock: { x: number; y: number; until: number; r: number } | null;
}

interface RoarView {
  safe: [number, number][];
  r: number;
  chargeUntil: number;
  waveStart: number;
  ms: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  waveH: number;
}

interface PawAnim {
  /** 0 = 제자리 · 1 = 아래로 내려옴 */
  drop: number;
  /** 0~1 내려치기 전 살짝 들기 */
  wind: number;
  tween?: Phaser.Tweens.Tween;
  wasGround: boolean;
}

const D_CRACK = 4;
const D_SHADOW = 6;
const D_DIM = 901;
/** 60단계: 별가루 덩어리 · 머리 아래 던지기 원 (어두워진 화면 위, 예고 아래) */
const D_DUST = 950;
/** 60단계: 처음 나올 때 한 번 보이는 작은 안내 */
export const SKY_HINT = "갈라진 땅에서 별가루를 캐서 던지거나, 별 사냥 노포에 넣어 보세요!";
const SKY_HINT_MS = 7000;
const D_WARN = 955;
const D_FIRE = 956;
const D_GROUND = 957;
const D_HEAD = 959;
const D_LEDGE = 960;
const D_PAW = 961;
const D_SCREEN = 970;
/** 맞음 빛: 이 간격보다 자주 빛나지 않음 (1초에 2번 이하) */
const FLASH_GAP_MS = 500;

export class SkyDragonView {
  /** 테스트용으로 head.root (머리 위 가운데) 를 남겨 둠 */
  private head?: { root: Phaser.GameObjects.Container };
  private rig?: SkyRig;
  private groundPaw: Partial<Record<Side, { root: Phaser.GameObjects.Container; flash?: Phaser.GameObjects.Image }>> = {};
  private downTag: Partial<Record<Side, Phaser.GameObjects.Text>> = {};
  /** 68단계: 일부러 안 맞는 때 작은 글자 ("지금은 안 맞아요") — 하늘 앞발 · 등장 중 머리 · 근접이 안 닿는 머리 */
  private noHitTag: Partial<Record<Side | "head", Phaser.GameObjects.Text>> = {};
  private headHintUntil = 0;
  private headHit = { x: 0, y: 0, rx: 0, ry: 0 };
  private headHintText = "";
  private dim?: Phaser.GameObjects.Rectangle;
  private fx?: Phaser.GameObjects.Graphics;
  /** 비네트 · 밝아짐 (화면 가장자리) */
  private screenFx?: Phaser.GameObjects.Graphics;
  private beams: Beam[] = [];
  private trails: Trail[] = [];
  private tracks: Partial<Record<Side, TrackView>> = {};
  private roar?: RoarView;
  private roarFxAt = 0;
  /** 포효: 고개 들기 0~1 */
  private lift = 0;
  private liftTween?: Phaser.Tweens.Tween;
  private vignette = 0;
  private vignTween?: Phaser.Tweens.Tween;
  private flashA = 0;
  private lastFlash = -Infinity;
  /** 브레스 때 용이 화면 안에서 좌우로 (화면 폭 비율, 0 = 가운데) */
  private dragonDX = 0;
  /** 분노: 금빛 눈 */
  private rage = false;
  private eyeGlow: Phaser.GameObjects.Image[] = [];
  private cam?: Phaser.Cameras.Scene2D.Camera;
  private onFollow = () => this.frame(this.host.scene.time.now);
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
  /** 67단계: 앞발이 내려찍는 자리 (서버 판정 자리 — 하늘 앞발 그림이 여기로 날아감) */
  private slamAt: Record<Side, { x: number; y: number; at: number } | undefined> = { L: undefined, R: undefined };
  /** 67단계: 용 전투 중 위쪽 정보창 반투명 (body.sky-fight) */
  private fightClass = false;
  /** 67단계 (테스트용): 난간(몸 아래 가로선)의 세상 y */
  railWorld = 0;
  private stars: Phaser.GameObjects.Arc[] = [];
  private pawAnim: Record<Side, PawAnim> = { L: { drop: 0, wind: 0, wasGround: false }, R: { drop: 0, wind: 0, wasGround: false } };
  private nextBlink = 0;
  private blinkTween?: Phaser.Tweens.Tween;
  private flashAt = new Map<string, number>();
  /** 지금 화면에 놓인 머리 (맞은 숫자 자리) */
  private headScreen = { x: 0, y: 0 };
  private lastNow = 0;
  /** 60단계: 별가루 덩어리 (서버 목록) · 그리기 · 내가 든 수 글자 */
  private dust = new Map<number, { x: number; y: number; until: number; ms: number }>();
  private dustG?: Phaser.GameObjects.Graphics;
  private carryText?: Phaser.GameObjects.Text;

  constructor(private host: SkyViewHost) {
    const room = host.room;
    // 그림은 처음 필요할 때 불러옴 (여우가 도발하는 10초 전부터)
    room.onMessage("skyFox", (e: { kind: string }) => {
      if (e.kind === "intro") loadSkyArt(host.scene);
    });
    room.onMessage("skyArrive", (e: { introMs: number; quick?: boolean }) => this.arrive(e.introMs, !!e.quick));
    room.onMessage("skyFight", () => undefined);
    room.onMessage("skyCast", (e: SkyCastMsg) => this.onCast(e));
    room.onMessage("skyPaw", (e: { side: Side; x: number; y: number; r: number; rings: { r1: number; ms: number }[]; ringW: number; crackMs: number; crackR: number }) => this.onPaw(e));
    room.onMessage("skyRoar", () => this.onRoarWave());
    room.onMessage("skyDodge", (e: { id: string; x: number; y: number }) => this.onDodge(e));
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
    room.onMessage("skyPhase", (e: { phase: number; name: string; rage?: boolean }) => {
      this.rage = !!e.rage;
      if (e.name) host.announce(e.name, e.rage ? "눈이 금빛으로 — 브레스가 X자로, 두 앞발이 함께 와요" : "브레스와 앞발이 함께 · 별똥 비가 계속 내려요");
      if (e.name) this.big(e.rage ? 0.9 : 0.6, true);
    });
    room.onMessage("skyDown", () => this.leave());
    // 60단계: 별가루
    room.onMessage("skyDust", (e: { list: [number, number, number, number][] }) => this.onDustList(e.list));
    room.onMessage("skyDustHit", (e: { id: string; x: number; y: number }) => {
      host.effects.burst(e.x, e.y, { texture: "spark", tint: [SKY_COLORS.starGold, SKY_COLORS.star], count: isSoftScreen() ? 2 : 5, speed: [20, 70], lifespan: 400, scale: [1, 0] });
    });
    room.onMessage("skyDustGot", (e: { id: string; x: number; y: number; n: number; total: number }) => {
      const p = host.playerPos(e.id) ?? e;
      host.floatText(p.x, p.y - 44, `+${e.n} ✨ 별가루 (${e.total}/${SKY.dust.carryMax})`, "#fff3b0");
      host.effects.burst(e.x, e.y, { texture: "spark", tint: [SKY_COLORS.starGold, SKY_COLORS.star, 0xffffff], count: isSoftScreen() ? 4 : 10, speed: [30, 110], lifespan: 600, scale: [1.2, 0] });
      if (e.id === host.myId()) sfx.twinkle(0.4);
    });
    room.onMessage("skyThrow", (e: { id: string; x: number; y: number; n: number; part: "head" | Side; tx: number; ty: number; dealt: number }) => this.onThrow(e));
    // 60단계: 별 사냥 노포 — 넣기 · 쏘기 · 용과 함께 사라짐
    room.onMessage("skyLoad", (e: { id: string; b: string; x: number; y: number; n: number; load: number }) => {
      host.floatText(e.x, e.y - 40, `🌠 별가루 ${e.n}개 넣음`, "#fff3b0");
      host.effects.burst(e.x, e.y - 16, { texture: "spark", tint: [SKY_COLORS.starGold, 0xffffff], count: isSoftScreen() ? 4 : 10, speed: [20, 90], lifespan: 500, scale: [1.2, 0] });
      if (e.id === host.myId()) sfx.twinkle(0.5);
    });
    room.onMessage("skyBolt", (e: { b: string; x: number; y: number; n: number; tx: number; ty: number; dealt: number }) => this.onBolt(e));
    room.onMessage("skyBallistaGone", () => undefined);
    // 맞으면 하얗게 살짝 (GameScene 의 숫자와 따로)
    room.onMessage("monsterHit", (e: { id: string; damage: number; blocked?: boolean; zone?: boolean }) => {
      if (e.damage > 0 && !e.zone) this.onHit(e.id);
    });
    host.scene.events.once("shutdown", () => this.destroy());
    // 카메라가 내 캐릭터를 따라 움직인 바로 뒤에 용을 놓음 (용은 카메라에 영향을 주지 않음)
    this.cam = host.scene.cameras.main;
    this.cam.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.onFollow);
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
    this.screenFx = scene.add.graphics().setDepth(D_SCREEN);
    this.dustG = scene.add.graphics().setDepth(D_DUST);
    // 그림이 오면 그때 몸을 만듦 (오기 전엔 어두워짐 · 별만)
    loadSkyArt(scene, () => {
      if (!this.dim || this.rig) return;
      this.rig = makeSkyRig(scene);
      this.rig.head.setDepth(D_HEAD);
      this.rig.ledge.setDepth(D_LEDGE);
      this.rig.paws.L.setDepth(D_PAW);
      this.rig.paws.R.setDepth(D_PAW);
      this.head = { root: this.rig.head };
      // 금빛 눈 (분노 때 더 밝게)
      if (this.rig.art && scene.textures.exists("glow")) {
        this.eyeGlow = SKY_ART.eyes.map((e) => scene.add.image(e.x, e.y, "glow").setTint(SKY_COLORS.eye).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(340, 300).setAlpha(0));
        this.rig.headInner.add(this.eyeGlow);
      }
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
      this.host.announce("🌌 밤하늘이 내려앉아요…", "별빛 용이 나타났어요! 노란 예고를 보고 대시 타이밍을 맞추세요");
      if (!soft) this.gatherStars(ms);
    }
    sfx.rumble(1);
    this.host.scene.time.delayedCall(ms, () => {
      if (!this.shown) return;
      this.big(1, true);
      sfx.twinkle(1);
      this.firstHint();
    });
  }

  /** 60단계: 용이 처음 나오면 화면 아래 작은 안내 한 번 (이 브라우저에서 한 번만 · 천천히 나타났다 사라짐) */
  private firstHint() {
    const KEY = "coop-survival.skyHintSeen";
    try {
      if (localStorage.getItem(KEY)) return;
      localStorage.setItem(KEY, "1");
    } catch {
      /* 저장소를 못 쓰면 이번 한 번만 */
    }
    const el = document.createElement("div");
    el.id = "sky-hint";
    el.textContent = SKY_HINT;
    Object.assign(el.style, {
      position: "fixed", left: "50%", bottom: "120px", transform: "translateX(-50%)", zIndex: "40",
      maxWidth: "min(92vw, 560px)", padding: "7px 14px", borderRadius: "12px", pointerEvents: "none",
      background: "rgba(30, 26, 64, 0.82)", color: "#fff3b0", font: "600 14px/1.4 sans-serif", textAlign: "center",
      border: "1px solid rgba(216, 207, 255, 0.55)", opacity: "0", transition: "opacity 0.8s ease",
    } as Partial<CSSStyleDeclaration>);
    document.body.append(el);
    requestAnimationFrame(() => (el.style.opacity = "1"));
    window.setTimeout(() => (el.style.opacity = "0"), SKY_HINT_MS);
    window.setTimeout(() => el.remove(), SKY_HINT_MS + 1000);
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

  /** GameScene 이 매 프레임 부름. 카메라가 따라가는 중이면 실제 그리기는 followupdate 에서 */
  update(now: number) {
    const cam = this.host.scene.cameras.main as Phaser.Cameras.Scene2D.Camera & { _follow?: unknown; panEffect?: { isRunning: boolean } };
    if (!cam._follow || cam.panEffect?.isRunning) this.frame(now);
  }

  private frame(now: number) {
    if (now === this.lastNow && this.lastNow > 0) return;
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
    const fight = visible && stage > 0;
    if (fight !== this.fightClass) {
      this.fightClass = fight;
      document.body.classList.toggle("sky-fight", fight);
    }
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
      for (const t of Object.values(this.noHitTag)) t?.setVisible(false);
      this.clearGround();
      this.fx.clear();
      this.screenFx?.clear();
      this.dustG?.clear();
      this.carryText?.setVisible(false);
      for (const b of this.breathPool) b.setVisible(false);
      return;
    }
    const scene = this.host.scene;
    const cam = scene.cameras.main;
    const v = cam.worldView;
    this.dim.setPosition(v.x - 2, v.y - 2).setSize(v.width + 4, v.height + 4).setAlpha(this.dimAlpha);
    this.drawHazards(now);
    this.drawDust(now, sky);
    this.drawScreenFx(now);
    if (!rig) return;
    const A = SKY_ART;
    const W = scene.scale.width;
    const H = scene.scale.height;
    // 원본 1px → 세상 px (67단계: 화면 크기에 맞춤 · 확대 배율로 나눠서 화면에선 늘 같은 크기)
    const k = skyScreenScale(W, H) / cam.zoom;
    // 폰: 평소 반투명 · 공격할 때만 또렷하게
    const phone = document.body.classList.contains("touch");
    // 67단계: 앞발 그림자 · 노란 원이 용 그림 밑(화면 위쪽)에 있으면 용을 조금 비침 (예고가 가려지지 않게)
    const railWorld = v.y + v.height * A.topPad + A.railY * k;
    const hidden = (["L", "R"] as Side[]).some((s) => {
      const t = this.tracks[s];
      return !!t && (t.lock ? t.lock.y : t.y) < railWorld + 30;
    });
    const want = phone && now > this.attackUntil ? 0.5 : hidden ? 0.62 : 1;
    this.alpha += (want - this.alpha) * ease(0.08);
    // 난간(몸 아래 가로선) — 그림 위쪽이 화면 위 가장자리에 닿게. 등장 · 퇴장 땐 위로 빠짐
    const off = (1 - this.desc) * (A.railY * k + v.height * A.topPad + 40);
    const top = v.y + v.height * A.topPad - off;
    const railY = top + A.railY * k;
    this.railWorld = railY;
    // 브레스: 용이 광선을 따라 화면 위 가장자리에서 좌우로 (화면 안에서만 · 카메라는 그대로)
    let wantDX = 0;
    const beam0 = this.beams[0];
    if (beam0) {
      const bx = beam0.x0 + (beam0.dir * beam0.speed * (now - beam0.start)) / 1000;
      wantDX = Phaser.Math.Clamp((bx - v.centerX) / v.width, -0.3, 0.3);
    }
    this.dragonDX += (wantDX - this.dragonDX) * ease(beam0 ? 0.25 : 0.05);
    const cx = v.centerX + this.dragonDX * v.width;
    const weak = !!sky?.weak;
    this.weakT += ((weak ? 1 : 0) - this.weakT) * ease(0.06);
    // 머리: 숨 쉬듯 위아래로 살짝
    const breathe = Math.sin((now / A.breatheMs) * Math.PI * 2) * A.breatheY;
    rig.headInner.setY(breathe);
    let hx = cx + (A.head.x + A.head.w / 2 - A.cx) * k;
    // 포효: 고개를 들고 (조금 위로 · 조금 크게)
    let hy = top + A.head.y * k - this.lift * 70 * k;
    let hs = k * (1 + this.lift * 0.08);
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
    // 68단계: 누르면 머리를 겨누는 범위 (그림 상자는 투명한 둘레까지 커서 얼굴 둘레 타원만)
    this.headHit = { x: hx, y: hy + A.head.h * 0.5 * hs, rx: A.head.w * 0.36 * hs, ry: A.head.h * 0.42 * hs };
    // 68단계: 머리가 지금 안 맞는 때 (등장 중 · 근접으로 쳤는데 하늘이라 안 닿음) 작은 글자
    {
      const intro = (sky?.stage ?? 0) === 1;
      const hint = !intro && now < this.headHintUntil ? this.headHintText : "";
      this.setNoHit("head", intro ? "지금은 안 맞아요" : hint, hx, hy + A.head.h * 1.02 * hs, cam.zoom);
      if (intro) rig.head.setAlpha(this.alpha * 0.6);
    }
    // 금빛 눈: 평소 은은하게 · 분노면 더 밝게 (천천히 숨 쉬듯 — 깜박임 아님)
    const ga = (this.rage ? 0.75 : 0.18) + (this.rage ? 0.15 : 0.06) * Math.sin(now / 500) + this.lift * 0.2;
    for (const e of this.eyeGlow) e.setAlpha(Math.min(1, ga) * (1 - this.weakT));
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
      const id = side === "L" ? sky?.pawL : sky?.pawR;
      const p = ground && id ? this.host.monsterPos(id) : null;
      // 67단계: 하늘 자리에서 실제 내려찍는 자리(서버 판정 · 노란 원)로 날아가며 땅 앞발 크기로 줄어듦
      const baseX = cx + (part.x + part.w / 2 - A.cx) * k;
      const baseY = top + part.y * k - an.wind * A.windUp * k;
      const land = p ?? this.slamAt[side];
      let px = baseX;
      let py = baseY + an.drop * A.slamDrop * k;
      let ps = k * (1 + an.drop * 0.18);
      if (land && an.drop > 0) {
        ps = k + (A.groundScale * 1.15 - k) * an.drop;
        // 땅 앞발 원점(발 가운데 아래쪽: 폭 0.43/0.57 · 높이 0.62)과 같은 자리에 닿게
        const ly = land.y + 8 - part.h * ps * 0.62;
        const lx = land.x + (side === "L" ? 0.07 : -0.07) * part.w * ps;
        px = baseX + (lx - baseX) * an.drop;
        py = baseY + (ly - baseY) * an.drop;
      }
      // 다 올라갔고 한동안 새 목표가 없으면 잊음 (노란 원 → 내려찍기 사이에는 남겨 둠)
      const sa = this.slamAt[side];
      if (sa && !ground && an.drop < 0.01 && now - sa.at > 4000) this.slamAt[side] = undefined;
      // 68단계: 하늘에 든 앞발은 안 맞음 → 반투명 + "지금은 안 맞아요" (내려오기 시작하면 또렷하게)
      const airborne = !ground && an.drop < 0.05 && an.wind < 0.3;
      sp.setPosition(px, py).setScale(ps).setAlpha(this.alpha * (1 - an.drop * 0.85) * (airborne ? 0.55 : 1));
      this.setNoHit(side, airborne && this.desc > 0.9 ? "지금은 안 맞아요" : "", px, py + part.h * ps * 0.55, cam.zoom);
      sp.setVisible(an.drop < 0.98);
      rig.headSides[side]?.setAlpha(1 - an.drop);
      const hpFrac = side === "L" ? sky?.pawLHp ?? 1 : sky?.pawRHp ?? 1;
      if (!ground) {
        this.removeGround(side);
        continue;
      }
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

  /** 68단계: 작은 "안 맞아요" 글자 (화면에선 늘 같은 크기 · 노랑/흰 글자 · 깜빡임 없음) */
  private setNoHit(key: Side | "head", text: string, x: number, y: number, zoom: number) {
    let t = this.noHitTag[key];
    if (!text) {
      t?.setVisible(false);
      return;
    }
    if (!t) {
      t = this.host.scene.add
        .text(x, y, text, { fontSize: "13px", color: "#fff4c2", fontStyle: "bold", stroke: "#1a1530", strokeThickness: 4 })
        .setOrigin(0.5, 0)
        .setDepth(D_PAW + 1);
      this.noHitTag[key] = t;
    }
    if (t.text !== text) t.setText(text);
    t.setPosition(x, y).setScale(1 / zoom).setAlpha(0.9).setVisible(true);
  }

  /** 68단계: 이 세상 점이 하늘에 그려진 용 위인가 — 머리면 서버 판정 자리(조준을 거기로), 하늘 앞발이면 "air" */
  aimAt(wx: number, wy: number): { part: "head" } | { part: "air"; side: Side } | null {
    const sky = this.skyState();
    const rig = this.rig;
    if (!sky || sky.stage === 0 || !rig || this.desc < 0.5) return null;
    const inEllipse = (cx: number, cy: number, rx: number, ry: number) => rx > 0 && ry > 0 && ((wx - cx) / rx) ** 2 + ((wy - cy) / ry) ** 2 <= 1;
    const h = this.headHit;
    if (sky.head && rig.head.visible && !sky.weak && inEllipse(h.x, h.y, h.rx, h.ry)) return { part: "head" };
    for (const s of ["L", "R"] as Side[]) {
      const ground = s === "L" ? sky.pawLDown : sky.pawRDown;
      const b = rig.paws[s].getBounds();
      if (!ground && rig.paws[s].visible && inEllipse(b.centerX, b.centerY, b.width * 0.32, b.height * 0.32)) return { part: "air", side: s };
    }
    return null;
  }

  /** 68단계: 공격 판정용 머리 자리 = 그 사람 머리 위 SKY.headUp (서버도 공격한 사람 기준으로 판정 · 약해져 내려왔으면 실제 자리).
   *  id 를 주면 그게 하늘 머리일 때만 */
  headFor(me: { x: number; y: number }, id?: string): { x: number; y: number } | undefined {
    const sky = this.skyState();
    if (!sky || sky.stage !== 2 || !sky.head || sky.weak) return;
    if (id !== undefined && id !== sky.head) return;
    return { x: me.x, y: me.y - SKY.headUp };
  }

  /** 68단계: 근접으로 하늘 머리를 쳤는데 안 닿음 → 머리 아래 잠깐 안내 */
  headHint(text: string, ms = 2500) {
    this.headHintText = text;
    this.headHintUntil = this.host.scene.time.now + ms;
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

  // ───────────────────────── 공격 (59단계) ─────────────────────────

  private onCast(e: SkyCastMsg) {
    const now = this.host.scene.time.now;
    const scene = this.host.scene;
    const Y = BOSS_WARN.ground;
    if (e.p === "track") {
      // 앞발 그림자: 노리는 사람을 trackMs 따라감 (사람 자리는 화면에서 바로 — 서버도 같은 사람을 따라감)
      const side = e.side!;
      this.attackUntil = Math.max(this.attackUntil, now + e.ms! + SKY.paws.lockMs + 600);
      this.tracks[side]?.g.destroy();
      const g = scene.add.graphics().setDepth(D_SHADOW);
      this.tracks[side] = { g, target: e.target || "", x: e.x!, y: e.y!, until: now + e.ms!, lock: null };
      this.pawTween(side, { wind: 1 }, e.ms!, "Sine.easeOut");
      return;
    }
    if (e.p === "paw") {
      // 그림자가 멈춤 → 노란 원 (lockMs) → 내려찍기
      const side = e.side!;
      const t = this.tracks[side];
      if (t) t.lock = { x: e.x!, y: e.y!, until: now + (e.warnMs ?? 500), r: e.r! };
      this.slamAt[side] = { x: e.x!, y: e.y!, at: now };
      const g = scene.add.graphics().setDepth(D_WARN);
      g.fillStyle(Y, 0.16);
      g.fillCircle(e.x!, e.y!, e.r!);
      dottedCircle(g, e.x!, e.y!, e.r!, Y, 3);
      // 두 겹 충격파가 닿는 곳 (옅게)
      for (const r of e.rings ?? []) dottedCircle(g, e.x!, e.y!, r.r1, Y, 1.5, 0.35);
      this.fadeWarn(g, e.warnMs ?? 500);
      return;
    }
    if (e.p === "breath") {
      const warn = e.warnMs ?? SKY.breath.warnMs;
      this.attackUntil = Math.max(this.attackUntil, now + warn + e.ms! + 500);
      this.breathUntil = Math.max(this.breathUntil, now + warn * 0.5 + e.ms!);
      const g = scene.add.graphics().setDepth(D_WARN);
      const half = e.width! / 2;
      for (const tilt of e.tilts!) {
        // 처음 광선 자리 (노란 점선) · 쓸고 갈 방향 화살표
        const hw = half / Math.cos(Math.atan(tilt));
        const top = e.cy! - e.halfH!;
        const bot = e.cy! + e.halfH!;
        const xt = e.x0! - e.halfH! * tilt;
        const xb = e.x0! + e.halfH! * tilt;
        dottedLine(g, xt - hw, top, xb - hw, bot, Y, 3);
        dottedLine(g, xt + hw, top, xb + hw, bot, Y, 3);
        g.fillStyle(Y, 0.1);
        g.fillPoints([new Phaser.Math.Vector2(xt - hw, top), new Phaser.Math.Vector2(xt + hw, top), new Phaser.Math.Vector2(xb + hw, bot), new Phaser.Math.Vector2(xb - hw, bot)], true);
      }
      // 내 쪽에 큰 화살표 (어느 쪽에서 오는지)
      const me = this.host.myPos();
      const ay = me ? me.y : e.cy!;
      const ax = me ? me.x - e.dir! * 160 : e.x0!;
      g.lineStyle(6, Y, 0.9);
      g.lineBetween(ax - e.dir! * 50, ay, ax + e.dir! * 40, ay);
      g.fillStyle(Y, 0.95);
      g.fillTriangle(ax + e.dir! * 64, ay, ax + e.dir! * 36, ay - 16, ax + e.dir! * 36, ay + 16);
      this.label(ax, ay - 34, "대시로 뚫기!", warn + 300);
      this.fadeWarn(g, warn);
      sfx.warning(0.6);
      scene.time.delayedCall(warn, () => {
        const t0 = this.host.scene.time.now;
        this.beams.push({ start: t0, until: t0 + e.ms!, x0: e.x0!, cy: e.cy!, dir: e.dir!, halfH: e.halfH!, speed: e.speed!, width: e.width!, drawWidth: e.drawWidth!, tilts: e.tilts!, trailMs: e.trailMs ?? 1400, nextFx: 0, nextTrail: 0 });
        sfx.zap(0.8);
        this.big(e.tilts!.length > 1 ? 0.9 : 0.6, false);
      });
      return;
    }
    if (e.p === "meteor") {
      const warn = e.warnMs ?? SKY.meteor.warnMs;
      this.attackUntil = Math.max(this.attackUntil, now + warn + 600);
      const g = scene.add.graphics().setDepth(D_WARN);
      for (const [mx, my] of e.spots ?? []) {
        dottedCircle(g, mx, my, e.r!, Y, 3);
        g.fillStyle(Y, 0.12);
        g.fillCircle(mx, my, e.r!);
        // 떨어지는 별 (위 오른쪽에서)
        if (!isSoftScreen() || !e.rain) {
          const st = scene.add.image(mx + 160, my - 520, "spark").setTint(SKY_COLORS.starGold).setScale(1.6).setDepth(D_FIRE).setBlendMode(Phaser.BlendModes.ADD);
          scene.tweens.add({ targets: st, x: mx, y: my, scale: 2.4, duration: warn, ease: "Quad.easeIn", onComplete: () => st.destroy() });
        }
      }
      this.fadeWarn(g, warn);
      return;
    }
    if (e.p === "roar") {
      const warn = e.warnMs ?? SKY.roar.chargeMs;
      this.attackUntil = Math.max(this.attackUntil, now + warn + e.ms! + 600);
      this.roar = { safe: e.safe ?? [], r: e.r!, chargeUntil: now + warn, waveStart: 0, ms: e.ms!, x0: e.x0!, x1: e.x1!, y0: e.y0!, y1: e.y1!, waveH: e.waveH! };
      this.host.announce(`🌌 ${SKY.roar.name}!`, "빛나는 원 안으로 들어가세요 — 먼 원은 대시로!");
      // 고개를 들고 모음
      this.liftTween?.stop();
      this.liftTween = scene.tweens.add({ targets: this, lift: 1, duration: 500, ease: "Sine.easeOut" });
      this.vignetteTo(0.75, 600);
      sfx.rumble(1);
      if (!isSoftScreen()) this.gatherStars(warn * 0.9);
      const g = scene.add.graphics().setDepth(D_WARN);
      dottedLine(g, e.x0!, e.y0!, e.x1!, e.y0!, Y, 4);
      this.fadeWarn(g, warn);
      return;
    }
  }

  /** 예고: 깜박이지 않고 천천히 진해졌다가 사라짐 */
  private fadeWarn(g: Phaser.GameObjects.Graphics, ms: number) {
    g.setAlpha(0.45);
    this.host.scene.tweens.add({ targets: g, alpha: 1, duration: Math.max(200, ms) });
    this.host.scene.time.delayedCall(ms, () => g.destroy());
  }

  private label(x: number, y: number, text: string, ms: number) {
    const t = this.host.scene.add
      .text(x, y, text, { fontSize: "15px", fontStyle: "bold", color: "#fff3b0", stroke: "#1a1040", strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(D_WARN + 1);
    this.host.scene.time.delayedCall(ms, () => t.destroy());
  }

  /** 앞발 내려찍기: 두 겹 충격파 + 먼지 · 별가루 + 짧은 흔들림 + 땅 갈라짐 자국 */
  private onPaw(e: { side: Side; x: number; y: number; r: number; rings: { r1: number; ms: number }[]; ringW: number; crackMs: number; crackR: number }) {
    const scene = this.host.scene;
    const soft = isSoftScreen();
    const t = this.tracks[e.side];
    if (t) {
      t.g.destroy();
      this.tracks[e.side] = undefined;
    }
    this.slamAt[e.side] = { x: e.x, y: e.y, at: this.host.scene.time.now };
    if (!e.rings?.length) return;
    const colors = [SKY_COLORS.starGold, SKY_COLORS.fire[1]];
    e.rings.forEach((r, i) => {
      const ring = scene.add.circle(e.x, e.y, e.r).setStrokeStyle(i === 0 ? 6 : 4, colors[i % 2], 0.9).setDepth(D_FIRE);
      scene.tweens.add({ targets: ring, radius: r.r1, alpha: 0.15, duration: r.ms, ease: "Linear", onComplete: () => ring.destroy() });
    });
    this.host.effects.burst(e.x, e.y, { texture: "spark", tint: [0xc9c2e8, 0x9a90c8], count: soft ? 5 : 14, speed: [40, 140], lifespan: 700, scale: [1.8, 0] });
    this.host.effects.burst(e.x, e.y, { texture: "spark", tint: SKY_COLORS.fire, count: soft ? 4 : 12, speed: [80, 220], lifespan: 550, scale: [1.3, 0] });
    this.host.shake(soft ? 60 : 140, soft ? 0.0015 : 0.005);
    sfx.pawStomp(0.8);
    if (e.crackMs > 0) this.addCrack(e.x, e.y, e.crackR, e.crackMs);
  }

  /** 땅 갈라짐 자국 (밟으면 느려짐 — 판정은 서버) */
  private addCrack(x: number, y: number, r: number, ms: number) {
    const g = this.host.scene.add.graphics().setDepth(D_CRACK);
    g.fillStyle(0x1b1640, 0.35);
    g.fillEllipse(x, y, r * 2, r * 1.5);
    g.lineStyle(3, 0x0e0b26, 0.85);
    const seed = (x * 13 + y * 7) % 1000;
    for (let i = 0; i < 7; i++) {
      const a = ((seed + i * 137) % 360) * (Math.PI / 180);
      let px = x;
      let py = y;
      g.beginPath();
      g.moveTo(px, py);
      for (let k = 1; k <= 3; k++) {
        const d = (r / 3) * k;
        const wob = (((seed + i * 31 + k * 17) % 21) - 10) * 0.04;
        px = x + Math.cos(a + wob) * d;
        py = y + Math.sin(a + wob) * d * 0.75;
        g.lineTo(px, py);
      }
      g.strokePath();
    }
    g.lineStyle(1.5, SKY_COLORS.starGold, 0.45);
    g.strokeEllipse(x, y, r * 2, r * 1.5);
    this.host.scene.tweens.add({ targets: g, alpha: 0, delay: ms * 0.7, duration: ms * 0.3, onComplete: () => g.destroy() });
  }

  // ───────────────────────── 60단계: 별가루 ─────────────────────────

  private onDustList(list: [number, number, number, number][]) {
    const now = this.host.scene.time.now;
    const keep = new Set<number>();
    for (const [id, x, y, ms] of list) {
      keep.add(id);
      const old = this.dust.get(id);
      if (old) old.until = now + ms;
      else this.dust.set(id, { x, y, until: now + ms, ms: Math.max(ms, 1) });
    }
    for (const id of [...this.dust.keys()]) if (!keep.has(id)) this.dust.delete(id);
  }

  /** 별가루 덩어리 (반짝이는 작은 별 무더기) · 머리 아래 던지기 원 · 내가 든 수 */
  private drawDust(now: number, sky: SkyStateView | undefined) {
    const g = this.dustG;
    if (!g) return;
    g.clear();
    const D = SKY.dust;
    const soft = isSoftScreen();
    for (const [id, d] of this.dust) {
      const left = d.until - now;
      if (left <= 0) {
        this.dust.delete(id);
        continue;
      }
      const a = Math.min(1, left / 1500);
      // 천천히 숨 쉬듯 (빠른 깜빡임 없음)
      const tw = soft ? 0.85 : 0.75 + 0.25 * Math.sin(now / 520 + id);
      g.fillStyle(SKY_COLORS.star, 0.22 * a);
      g.fillCircle(d.x, d.y, D.radius * 1.9);
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2 + id;
        const rr = D.radius * (k % 2 ? 0.55 : 0.8);
        g.fillStyle(k % 2 ? SKY_COLORS.starGold : 0xffffff, 0.9 * a * tw);
        g.fillCircle(d.x + Math.cos(ang) * rr, d.y + Math.sin(ang) * rr * 0.7, k % 2 ? 4 : 3);
      }
      g.fillStyle(SKY_COLORS.starGold, a);
      g.fillCircle(d.x, d.y, 6);
    }
    // 머리 아래 빛나는 원 (모두의 가운데 쪽) — 별가루를 들면 더 또렷하게
    const me = this.host.room.state.players?.get?.(this.host.myId()) as { starDust?: number } | undefined;
    const carry = me?.starDust ?? 0;
    const headPos = sky?.stage === 2 && sky.head ? this.host.monsterPos(sky.head) : null;
    if (headPos) {
      const cx = headPos.x;
      const cy = headPos.y + SKY.headUp;
      const pulse = soft ? 0.6 : 0.5 + 0.5 * Math.sin(now / 700); // 한 바퀴 약 4.4초 (부드러운 화면이면 그대로)
      const a = carry > 0 ? 0.45 + 0.25 * pulse : 0.18;
      g.fillStyle(SKY_COLORS.starGold, carry > 0 ? 0.08 + 0.05 * pulse : 0.04);
      g.fillCircle(cx, cy, D.circleR);
      g.lineStyle(carry > 0 ? 4 : 2, SKY_COLORS.starGold, a);
      g.strokeCircle(cx, cy, D.circleR);
      g.lineStyle(2, SKY_COLORS.star, a * 0.6);
      g.strokeCircle(cx, cy, D.circleR - 10);
    }
    // 내가 든 별가루 (머리 위 작은 글자)
    const mp = this.host.myPos();
    if (carry > 0 && mp) {
      if (!this.carryText) this.carryText = this.host.scene.add.text(0, 0, "", { fontFamily: "sans-serif", fontSize: "14px", color: "#fff3b0", stroke: "#2a2350", strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(D_SCREEN - 1);
      this.carryText.setText(`✨ ${carry}/${D.carryMax}`).setPosition(mp.x, mp.y - 46).setVisible(true);
    } else this.carryText?.setVisible(false);
  }

  /** 별가루 던지기: 내 자리에서 머리(하늘에 그려진 자리) · 앞발로 별 덩어리가 날아감 */
  private onThrow(e: { id: string; x: number; y: number; n: number; part: "head" | Side; tx: number; ty: number; dealt: number }) {
    const scene = this.host.scene;
    const from = this.host.playerPos(e.id) ?? e;
    const to = e.part === "head" && this.rig ? { ...this.headScreen } : { x: e.tx, y: e.ty };
    const soft = isSoftScreen();
    const star = scene.add.circle(from.x, from.y - 20, 7 + Math.min(5, e.n) * 1.5, SKY_COLORS.starGold, 1).setDepth(D_SCREEN - 2).setStrokeStyle(3, 0xffffff, 0.9);
    scene.tweens.add({
      targets: star, x: to.x, y: to.y, duration: 380, ease: "Quad.easeIn",
      onComplete: () => {
        star.destroy();
        this.host.effects.burst(to.x, to.y, { texture: "spark", tint: [SKY_COLORS.starGold, SKY_COLORS.star, 0xffffff], count: soft ? 6 : 18, speed: [50, 180], lifespan: 700, scale: [1.5, 0] });
        if (e.dealt > 0) this.host.floatText(to.x, to.y - 20, `✨ ${e.dealt.toLocaleString()}`, "#fff3b0");
        sfx.twinkle(0.7);
      },
    });
  }

  /** 60단계 별 사냥 노포 화살: 노포 → 머리. 별가루를 넣었으면 크고 밝은 화살 */
  private onBolt(e: { x: number; y: number; n: number; tx: number; ty: number; dealt: number }) {
    const scene = this.host.scene;
    const soft = isSoftScreen();
    const big = e.n > 0;
    const to = this.rig ? { ...this.headScreen } : { x: e.tx, y: e.ty };
    const fx = e.x;
    const fy = e.y - 22;
    const ang = Math.atan2(to.y - fy, to.x - fx);
    const len = big ? 34 + Math.min(10, e.n) * 3 : 18;
    const bolt = scene.add.rectangle(fx, fy, len, big ? 7 : 3, big ? SKY_COLORS.starGold : 0xe8e0ff, 1).setRotation(ang).setDepth(D_SCREEN - 2);
    if (big) bolt.setStrokeStyle(2, 0xffffff, 0.9);
    scene.tweens.add({
      targets: bolt, x: to.x, y: to.y, duration: big ? 420 : 300, ease: "Quad.easeIn",
      onComplete: () => {
        bolt.destroy();
        if (big) {
          this.host.effects.burst(to.x, to.y, { texture: "spark", tint: [SKY_COLORS.starGold, SKY_COLORS.star, 0xffffff], count: soft ? 8 : 22, speed: [60, 200], lifespan: 750, scale: [1.6, 0] });
          sfx.twinkle(0.8);
        } else this.host.effects.burst(to.x, to.y, { texture: "spark", tint: [0xe8e0ff], count: soft ? 2 : 5, speed: [20, 70], lifespan: 400, scale: [1, 0] });
        if (e.dealt > 0) this.host.floatText(to.x, to.y - 20, `🌠 ${e.dealt.toLocaleString()}`, big ? "#fff3b0" : "#e8e0ff");
      },
    });
  }

  private onMeteor(spots: [number, number][], r: number) {
    const soft = isSoftScreen();
    for (const [x, y] of spots) {
      this.host.effects.burst(x, y, { texture: "spark", tint: SKY_COLORS.fire, count: soft ? 4 : 10, speed: [60, r * 2.6], lifespan: 550, scale: [1.5, 0] });
      const c = this.host.scene.add.circle(x, y, r * 0.5).setStrokeStyle(4, SKY_COLORS.starGold, 0.9).setDepth(D_FIRE);
      this.host.scene.tweens.add({ targets: c, radius: r, alpha: 0, duration: 380, onComplete: () => c.destroy() });
    }
    if (spots.length) sfx.thud(0.5);
  }

  /** 포효 파도 시작 (위에서 아래로) */
  private onRoarWave() {
    if (!this.roar) return;
    this.roar.waveStart = this.host.scene.time.now;
    this.big(1, true);
    sfx.bossRoar(1);
    sfx.twinkle(0.8);
    const scene = this.host.scene;
    scene.time.delayedCall(this.roar.ms + 200, () => {
      this.roar = undefined;
      this.liftTween?.stop();
      this.liftTween = scene.tweens.add({ targets: this, lift: 0, duration: 700, ease: "Sine.easeInOut" });
      this.vignetteTo(0, 1200);
    });
  }

  /** 대시로 아슬아슬하게 피함: "✨ 회피!" 작은 글자 + 별가루 */
  private onDodge(e: { id: string; x: number; y: number }) {
    const p = this.host.playerPos(e.id) ?? e;
    this.host.floatText(p.x, p.y - 40, SKY.dodgeText, "#fff3b0");
    this.host.effects.burst(p.x, p.y - 10, { texture: "spark", tint: [SKY_COLORS.starGold, SKY_COLORS.star, 0xc8b4ff], count: isSoftScreen() ? 4 : 10, speed: [40, 120], lifespan: 500, scale: [1.1, 0] });
    if (e.id === this.host.myId()) sfx.twinkle(0.5);
  }

  /** 큰 공격 연출: 흔들림(중간) · 가장자리 보라 · 금빛 · 별가루 · 밝아짐(1초에 2번 이하) */
  private big(power: number, flash: boolean) {
    const soft = isSoftScreen();
    this.host.shake(soft ? 120 : 380, (soft ? 0.0015 : 0.008) * power);
    this.vignetteTo(Math.max(this.vignette, 0.5 * power), 250, 900);
    const v = this.host.scene.cameras.main.worldView;
    this.host.effects.burst(v.centerX, v.y + v.height * 0.25, { texture: "spark", tint: [SKY_COLORS.starGold, SKY_COLORS.star, SKY_COLORS.fire[1]], count: soft ? 6 : Math.round(26 * power), speed: [80, 260], lifespan: 900, scale: [1.6, 0] });
    if (flash) this.flash(soft ? 0.08 : 0.22);
  }

  /** 밝아지는 번쩍임 — FLASH_GAP_MS 보다 자주 안 함 (1초에 2번 이하) */
  private flash(a: number) {
    const now = this.host.scene.time.now;
    if (now - this.lastFlash < FLASH_GAP_MS) return;
    this.lastFlash = now;
    this.flashA = Math.max(this.flashA, a);
  }

  /** 가장자리 보라 · 금빛 비네트 (to 까지 ms 동안 · hold 뒤 0으로) */
  private vignetteTo(to: number, ms: number, hold = 0) {
    this.vignTween?.stop();
    const scene = this.host.scene;
    this.vignTween = scene.tweens.add({
      targets: this, vignette: to, duration: ms, ease: "Sine.easeOut",
      onComplete: () => {
        if (hold > 0) this.vignTween = scene.tweens.add({ targets: this, vignette: this.roar ? 0.6 : 0, delay: hold, duration: 900, ease: "Sine.easeIn" });
      },
    });
  }

  /** 화면 위 · 가장자리 효과 (비네트 · 밝아짐) — 지금 카메라 자리에 */
  private drawScreenFx(now: number) {
    const g = this.screenFx!;
    g.clear();
    const v = this.host.scene.cameras.main.worldView;
    this.flashA = Math.max(0, this.flashA - 0.012);
    const va = this.vignette * (isSoftScreen() ? 0.6 : 1);
    if (va > 0.01) {
      const w = v.width * 0.16;
      const h = v.height * 0.18;
      const P = 0x5a3ab0;
      const G = 0xcfa94a;
      g.fillGradientStyle(P, P, P, P, va * 0.7, 0, va * 0.7, 0);
      g.fillRect(v.x, v.y, w, v.height);
      g.fillGradientStyle(P, P, P, P, 0, va * 0.7, 0, va * 0.7);
      g.fillRect(v.right - w, v.y, w, v.height);
      g.fillGradientStyle(G, G, G, G, va * 0.45, va * 0.45, 0, 0);
      g.fillRect(v.x, v.y, v.width, h);
      g.fillGradientStyle(P, P, P, P, 0, 0, va * 0.6, va * 0.6);
      g.fillRect(v.x, v.bottom - h, v.width, h);
    }
    if (this.flashA > 0.005) {
      g.fillStyle(0xfff6dc, this.flashA);
      g.fillRect(v.x, v.y, v.width, v.height);
    }
    void now;
  }

  /** 광선 · 그림자 · 포효 (매 프레임 다시 그림) + 별빛 입자 */
  private drawHazards(now: number) {
    const g = this.fx!;
    g.clear();
    let used = 0;
    const soft = isSoftScreen();
    // 앞발 그림자 (따라감 → 멈춤)
    for (const side of ["L", "R"] as Side[]) {
      const t = this.tracks[side];
      if (!t) continue;
      if (!t.lock && t.target) {
        const p = this.host.playerPos(t.target);
        if (p) {
          // 화면에서도 같은 빠르기로 따라감
          const d = Math.hypot(p.x - t.x, p.y - t.y);
          const step = Math.min(d, SKY.paws.followSpeed * 0.0167 * 1.2);
          if (d > 0.5) {
            t.x += ((p.x - t.x) / d) * step;
            t.y += ((p.y - t.y) / d) * step;
          }
        }
      }
      const x = t.lock ? t.lock.x + (t.x - t.lock.x) * 0.8 : t.x;
      const y = t.lock ? t.lock.y + (t.y - t.lock.y) * 0.8 : t.y;
      if (t.lock) {
        t.x = x;
        t.y = y;
      }
      const r = SKY.paws.radius;
      const grow = t.lock ? 1 + 0.25 * Math.min(1, 1 - (t.lock.until - now) / 500) : 0.85 + 0.1 * Math.sin(now / 120);
      t.g.clear();
      t.g.fillStyle(0x0c0a24, 0.42);
      t.g.fillEllipse(x, y, r * 2 * grow, r * 1.5 * grow);
      t.g.fillStyle(0x24185a, 0.3);
      t.g.fillEllipse(x, y, r * 1.3 * grow, r * 1 * grow);
      if (t.lock && now > t.lock.until + 400) {
        t.g.destroy();
        this.tracks[side] = undefined;
      }
    }
    // 별빛 브레스: 파랑 · 보라 · 금빛 굵은 광선 + 가장자리 별가루 + 쓸고 간 자리 별빛 자국
    for (const b of this.beams) {
      const t = Math.min(1, (now - b.start) / Math.max(1, b.until - b.start));
      const cx = b.x0 + b.dir * (b.speed * (now - b.start)) / 1000;
      const top = b.cy - b.halfH;
      const bot = b.cy + b.halfH;
      if (now >= b.nextTrail) {
        b.nextTrail = now + 50;
        this.trails.push({ x: cx, cy: b.cy, halfH: b.halfH, tilts: b.tilts, until: now + b.trailMs, ms: b.trailMs });
      }
      for (const tilt of b.tilts) {
        const quad = (w: number, color: number, a: number) => {
          const hw = w / 2 / Math.cos(Math.atan(tilt));
          const xt = cx - b.halfH * tilt;
          const xb = cx + b.halfH * tilt;
          g.fillStyle(color, a);
          g.fillPoints([new Phaser.Math.Vector2(xt - hw, top), new Phaser.Math.Vector2(xt + hw, top), new Phaser.Math.Vector2(xb + hw, bot), new Phaser.Math.Vector2(xb - hw, bot)], true);
        };
        const wob = 1 + Math.sin(now / 60) * 0.04;
        quad(b.drawWidth * wob, SKY_COLORS.fire[1], 0.18);
        quad(b.width * wob, SKY_COLORS.fire[0], 0.32);
        quad(b.width * 0.55, 0xc9b8ff, 0.4);
        quad(b.width * 0.22, SKY_COLORS.fire[2], 0.55);
        quad(b.width * 0.07, 0xffffff, 0.8);
        // 숨결 그림을 세로로 늘여 겹침 (그림이 있을 때)
        if (skyArtReady()) {
          let im = this.breathPool[used];
          if (!im) {
            im = this.host.scene.add.image(0, 0, SKY_KEYS.breath).setOrigin(0.5, 0).setDepth(D_FIRE).setBlendMode(Phaser.BlendModes.ADD);
            this.breathPool.push(im);
          }
          used++;
          const f = im.frame;
          im.setVisible(true)
            .setPosition(cx - b.halfH * tilt, top)
            .setRotation(-Math.atan(tilt))
            .setScale((b.width * 1.3) / f.width, ((b.halfH * 2) / Math.cos(Math.atan(tilt))) / f.height)
            .setAlpha(0.45);
        }
      }
      if (now >= b.nextFx) {
        b.nextFx = now + (soft ? 120 : 45);
        for (const tilt of b.tilts) {
          const yy = top + Math.random() * (bot - top);
          const xx = cx + (yy - b.cy) * tilt + (Math.random() < 0.5 ? -1 : 1) * b.width * 0.5;
          this.host.effects.burst(xx, yy, { texture: "spark", tint: [SKY_COLORS.starGold, SKY_COLORS.star, SKY_COLORS.fire[0]], count: soft ? 2 : 5, speed: [30, 110], lifespan: 520, scale: [1.3, 0] });
        }
      }
      void t;
    }
    for (let i = used; i < this.breathPool.length; i++) this.breathPool[i].setVisible(false);
    // 쓸고 간 자리 별빛 자국
    for (const tr of this.trails) {
      const a = Math.max(0, (tr.until - now) / tr.ms);
      for (const tilt of tr.tilts) {
        for (let k = 0; k < 7; k++) {
          const yy = tr.cy - tr.halfH + ((k * 0.618 + (tr.x % 97) / 97) % 1) * tr.halfH * 2;
          g.fillStyle(k % 3 ? SKY_COLORS.star : SKY_COLORS.starGold, 0.55 * a);
          g.fillCircle(tr.x + (yy - tr.cy) * tilt + ((k * 37) % 60) - 30, yy, 2.5);
        }
      }
    }
    this.trails = this.trails.filter((tr) => now < tr.until);
    this.beams = this.beams.filter((b) => now < b.until);
    // 별의 포효: 모으는 동안 안전한 원이 천천히 빛남 → 파도가 위에서 아래로
    const R = this.roar;
    if (R) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 320);
      for (const [sx, sy] of R.safe) {
        g.fillStyle(BOSS_WARN.safe, 0.16 + 0.1 * pulse);
        g.fillCircle(sx, sy, R.r);
        g.lineStyle(4, BOSS_WARN.safe, 0.7 + 0.25 * pulse);
        g.strokeCircle(sx, sy, R.r);
        g.lineStyle(2, SKY_COLORS.starGold, 0.6);
        g.strokeCircle(sx, sy, R.r + 6 + 4 * pulse);
      }
      if (R.waveStart > 0) {
        const t = Math.min(1, (now - R.waveStart) / R.ms);
        const y = R.y0 + (R.y1 - R.y0) * t;
        // 지나간 자리 (옅게) + 파도 띠 (파랑 · 보라 · 금빛)
        g.fillGradientStyle(SKY_COLORS.fire[1], SKY_COLORS.fire[1], SKY_COLORS.fire[0], SKY_COLORS.fire[0], 0.05, 0.05, 0.3, 0.3);
        g.fillRect(R.x0, R.y0, R.x1 - R.x0, Math.max(0, y - R.waveH / 2 - R.y0));
        g.fillGradientStyle(SKY_COLORS.fire[0], SKY_COLORS.fire[0], SKY_COLORS.fire[1], SKY_COLORS.fire[1], 0.5, 0.5, 0.7, 0.7);
        g.fillRect(R.x0, y - R.waveH / 2, R.x1 - R.x0, R.waveH);
        g.fillStyle(SKY_COLORS.fire[2], 0.75);
        g.fillRect(R.x0, y + R.waveH / 2 - 6, R.x1 - R.x0, 6);
        // 안전한 원 안은 다시 밝게 (파도가 비켜감)
        for (const [sx, sy] of R.safe) {
          g.fillStyle(BOSS_WARN.safe, 0.35);
          g.fillCircle(sx, sy, R.r);
        }
        if (now >= this.roarFxAt && t < 1) {
          this.roarFxAt = now + (soft ? 140 : 50);
          const v = this.host.scene.cameras.main.worldView;
          this.host.effects.burst(v.x + Math.random() * v.width, y + R.waveH / 2, { texture: "spark", tint: SKY_COLORS.fire, count: soft ? 2 : 6, speed: [40, 140], lifespan: 500, scale: [1.4, 0] });
        }
      }
    }
  }

  destroy() {
    this.cam?.off(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.onFollow);
    document.body.classList.remove("sky-fight");
    this.fightClass = false;
    this.rig?.destroy();
    this.rig = undefined;
    this.clearGround();
    this.dim?.destroy();
    this.dim = undefined;
    this.fx?.destroy();
    this.fx = undefined;
    this.dustG?.destroy();
    this.dustG = undefined;
    this.carryText?.destroy();
    this.carryText = undefined;
    this.dust.clear();
    this.screenFx?.destroy();
    this.screenFx = undefined;
    for (const t of Object.values(this.noHitTag)) t?.destroy();
    this.noHitTag = {};
    for (const b of this.breathPool) b.destroy();
    this.breathPool = [];
    for (const c of this.stars) c.destroy();
    for (const s of ["L", "R"] as Side[]) this.tracks[s]?.g.destroy();
    this.tracks = {};
    this.eyeGlow = [];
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
  p: "track" | "paw" | "breath" | "meteor" | "roar";
  warnMs?: number;
  ms?: number;
  side?: Side;
  target?: string;
  x?: number;
  y?: number;
  r?: number;
  rings?: { r1: number; ms: number }[];
  ringW?: number;
  // breath
  x0?: number;
  cy?: number;
  dir?: number;
  halfH?: number;
  speed?: number;
  width?: number;
  drawWidth?: number;
  tilts?: number[];
  trailMs?: number;
  // meteor
  spots?: [number, number][];
  rain?: boolean;
  // roar
  safe?: [number, number][];
  x1?: number;
  y0?: number;
  y1?: number;
  waveH?: number;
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
