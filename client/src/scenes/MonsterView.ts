import Phaser from "phaser";
import { ELITE, MONSTERS, MonsterKind } from "../../../shared/src/constants";
import { Interpolator } from "../net/Interpolator";
import { HealthBar } from "./HealthBar";

/** 종류별 모양: 눈 위치 (오른쪽을 볼 때 몸 중심 기준), 걷는 흔들림 */
const LOOKS: Record<string, { eyeX: number; eyeY: number; wobbleMs: number; wobbleDeg: number; eyeScale?: number; originY?: number }> = {
  zombie: { eyeX: 4, eyeY: -8, wobbleMs: 140, wobbleDeg: 6 },
  wolf: { eyeX: 11, eyeY: -4, wobbleMs: 60, wobbleDeg: 4 },
  skeleton: { eyeX: 0, eyeY: -7, wobbleMs: 120, wobbleDeg: 5 },
  golem: { eyeX: 0, eyeY: -23, wobbleMs: 320, wobbleDeg: 2, eyeScale: 1.8 },
  lich: { eyeX: 0, eyeY: -19, wobbleMs: 400, wobbleDeg: 2, eyeScale: 1.3 },
  troll: { eyeX: 4, eyeY: -6, wobbleMs: 260, wobbleDeg: 3, eyeScale: 1.2 },
  bomb_bat: { eyeX: 1, eyeY: -2, wobbleMs: 45, wobbleDeg: 9, eyeScale: 0.8 },
  mole: { eyeX: 8, eyeY: -3, wobbleMs: 90, wobbleDeg: 5, eyeScale: 0.7 },
  spider: { eyeX: 9, eyeY: -2, wobbleMs: 70, wobbleDeg: 4, eyeScale: 0.8 },
  shield: { eyeX: -1, eyeY: -5, wobbleMs: 150, wobbleDeg: 4 },
  shaman: { eyeX: 0, eyeY: -7, wobbleMs: 200, wobbleDeg: 4, eyeScale: 0.8 },
  slime: { eyeX: 2, eyeY: -2, wobbleMs: 120, wobbleDeg: 3 },
  slime_small: { eyeX: 1, eyeY: -1, wobbleMs: 90, wobbleDeg: 4, eyeScale: 0.6 },
  giant_bat: { eyeX: 1, eyeY: -4, wobbleMs: 70, wobbleDeg: 7 },
  fire_guardian: { eyeX: 0, eyeY: -28, wobbleMs: 300, wobbleDeg: 2, eyeScale: 2 },
  frost_guardian: { eyeX: 0, eyeY: -26, wobbleMs: 340, wobbleDeg: 2, eyeScale: 2 },
  venom_guardian: { eyeX: 0, eyeY: -16, wobbleMs: 90, wobbleDeg: 3, eyeScale: 1.6 },
  shadow_guardian: { eyeX: -2, eyeY: -27, wobbleMs: 380, wobbleDeg: 2, eyeScale: 1.6 },
  overlord: { eyeX: 0, eyeY: -34, wobbleMs: 420, wobbleDeg: 1.5, eyeScale: 2.4 },
};

/** 끝판왕 페이즈별 몸 색 / 크기 */
const PHASE_LOOK = [
  { tint: 0xffffff, scale: 1 },
  { tint: 0xffb090, scale: 1.12 },
  { tint: 0xff80e0, scale: 1.24 },
];

/** 날아다니는 몹: 이만큼 떠 있음 (그림자는 땅에) */
const FLY_HEIGHT = 10;

/** 몬스터 하나의 화면 표시 (서버 위치 보간) */
export class MonsterView {
  private body: Phaser.GameObjects.Image;
  private eyes: Phaser.GameObjects.Image;
  /** 밤에 어둠 위로 보이는 희미한 실루엣 */
  private silhouette: Phaser.GameObjects.Image;
  private bar: HealthBar;
  private container: Phaser.GameObjects.Container;
  private interp: Interpolator;
  private facingRight = true;
  private lunge = { x: 0, y: 0 };

  private look: (typeof LOOKS)[string];
  readonly boss: boolean;
  private slowed = false;
  /** 엘리트 변종: 크고 금빛으로 빛남 */
  elite = false;
  private aura?: Phaser.GameObjects.Image;
  private ring?: Phaser.GameObjects.Graphics;
  readonly flying: boolean;
  /** 땅속 (흙더미로 표시, 공격 불가) */
  burrowed = false;
  private shadow?: Phaser.GameObjects.Image;

  constructor(private scene: Phaser.Scene, readonly kind: MonsterKind, x: number, y: number) {
    const def = MONSTERS[kind];
    const r = def.radius;
    this.boss = !!def.boss;
    this.flying = !!def.flying;
    this.look = LOOKS[kind] ?? LOOKS.zombie;
    this.interp = new Interpolator(x, y);
    this.body = scene.add.image(0, 0, scene.textures.exists(kind) ? kind : "zombie");
    this.bar = new HealthBar(scene, 0, -r - 8, 24, 0xff6b6b);
    this.bar.set(1);
    // 보스는 화면 위 큰 체력바로 표시
    if (this.boss) this.bar.objects.forEach((o) => (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(false));
    this.container = scene.add.container(x, y, [this.body, ...this.bar.objects]);
    if (this.flying) {
      // 땅 그림자 + 몸은 떠 있음
      this.shadow = scene.add.image(0, r * 0.6, "shadow").setDisplaySize(r * 2, r * 0.7).setAlpha(0.35);
      this.container.addAt(this.shadow, 0);
      this.body.setY(-FLY_HEIGHT);
    }
    // 눈은 밤의 어둠 위에 그려서 어둠 속에서도 보이게
    this.eyes = scene.add.image(x, y, "eyes").setDepth(950).setAlpha(0.9).setScale(this.look.eyeScale ?? 1);
    this.silhouette = scene.add.image(x, y, kind).setTintFill(0xaab8e8).setDepth(940).setAlpha(0);

    // 등장 연출 (보스는 커지면서)
    this.container.setAlpha(0);
    scene.tweens.add({ targets: this.container, alpha: 1, duration: this.boss ? 900 : 400 });
    if (this.boss) {
      this.body.setScale(0.3);
      scene.tweens.add({ targets: this.body, scale: 1, duration: 900, ease: "Back.Out" });
    }
  }

  get x() {
    return this.container.x;
  }
  get y() {
    return this.container.y;
  }

  pushSnapshot(x: number, y: number) {
    this.interp.push(x, y);
  }

  setHp(hp: number, maxHp: number) {
    this.bar.set(hp / maxHp);
  }

  /** darkness: 현재 밤 어둡기 (0~1). 어두울수록 실루엣이 진해진다 */
  update(now: number, darkness = 0) {
    const prevX = this.container.x;
    const pos = this.interp.sample(now);
    const x = pos.x + this.lunge.x;
    const y = pos.y + this.lunge.y;
    // 날아다니는 몹은 벽·사람 위에 그림 (어둠 아래)
    this.container.setPosition(x, y).setDepth((this.flying ? 600 : this.burrowed ? 4 : 10) + y / 10000);
    if (this.flying) this.body.setY(-FLY_HEIGHT + Math.sin(now / 180) * 3);

    const dx = x - prevX;
    if (this.faceAngle !== undefined) this.facingRight = Math.cos(this.faceAngle) >= 0;
    else if (Math.abs(dx) > 0.3) this.facingRight = dx > 0;
    this.body.setFlipX(!this.facingRight);

    // 걷는 흔들림 (감속되면 느리게)
    const look = this.look;
    const wobble = Math.sin(now / (look.wobbleMs * (this.slowed ? 2.5 : 1))) * look.wobbleDeg;
    this.body.setAngle(wobble);
    this.eyes.setPosition(x + (this.facingRight ? look.eyeX : -look.eyeX), y + look.eyeY + this.body.y);

    const silAlpha = this.burrowed ? 0 : darkness * 0.45 * this.container.alpha;
    this.silhouette.setVisible(silAlpha > 0.01);
    if (silAlpha > 0.01) {
      this.silhouette.setPosition(x, y + this.body.y).setFlipX(!this.facingRight).setAngle(wobble).setAlpha(silAlpha);
    }
  }

  /** 공격 모션: 대상 쪽으로 살짝 튀어나갔다 돌아옴 */
  attack(tx: number, ty: number) {
    const dx = tx - this.container.x;
    const dy = ty - this.container.y;
    const d = Math.hypot(dx, dy) || 1;
    this.scene.tweens.add({
      targets: this.lunge,
      x: (dx / d) * 8,
      y: (dy / d) * 8,
      duration: 80,
      yoyo: true,
      ease: "Quad.Out",
    });
  }

  hit() {
    this.body.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.applyTint());
  }

  /** 감속 함정에 걸림: 파랗게 */
  setSlowed(slowed: boolean) {
    this.slowed = slowed;
    this.applyTint();
  }

  /** 보스 패턴 준비 동작: 부르르 떨며 빨갛게 */
  windup(ms: number) {
    this.body.setTint(0xff8080);
    const ox = this.body.x;
    this.scene.tweens.add({
      targets: this.body,
      x: ox + 3,
      duration: 50,
      yoyo: true,
      repeat: Math.max(1, Math.floor(ms / 100) - 1),
      onComplete: () => {
        this.body.setX(ox);
        this.applyTint();
      },
    });
  }

  /** 방패병: 서버가 알려준 바라보는 방향 (방패가 그쪽) */
  private faceAngle?: number;
  setFace(face: number) {
    this.faceAngle = (face / 256) * Math.PI * 2;
  }

  /** 땅굴 두더지: 땅속이면 흙더미만 보이고 눈·체력바 숨김 */
  setBurrowed(burrowed: boolean) {
    if (burrowed === this.burrowed) return;
    this.burrowed = burrowed;
    this.body.setTexture(burrowed ? "mole_mound" : this.kind);
    this.eyes.setVisible(!burrowed);
    this.bar.objects.forEach((o) => (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(!burrowed && !this.boss));
    if (!burrowed) {
      this.body.setScale(0.4);
      this.scene.tweens.add({ targets: this.body, scale: this.elite ? ELITE.sizeMul : 1, duration: 260, ease: "Back.Out" });
    }
  }

  /** 엘리트: 몸을 키우고, 뒤에 금빛 후광 + 금빛 몸빛 */
  setElite(elite: boolean) {
    if (elite === this.elite || this.boss) return;
    this.elite = elite;
    const s = elite ? ELITE.sizeMul : 1;
    this.scene.tweens.killTweensOf(this.body);
    this.body.setScale(s);
    this.silhouette.setScale(s);
    this.eyes.setScale((this.look.eyeScale ?? 1) * (elite ? 1.25 : 1)).setTint(elite ? 0xffd040 : 0xffffff);
    const r = MONSTERS[this.kind].radius;
    // 체력바를 커진 몸 위로
    this.bar.objects.forEach((o) => ((o as unknown as Phaser.GameObjects.Components.Transform).y = -r * s - 8));
    if (elite && !this.aura) {
      // 금빛 후광 (밝은 곳에서도 보이게 진하게) + 발밑 금색 고리
      this.aura = this.scene.add.image(0, 0, "glow").setTint(0xffb020).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(r * 5.5, r * 5.5).setAlpha(1);
      const ring = this.scene.add.graphics();
      const rr = r * s + 5;
      ring.lineStyle(5, 0x8a5a00, 0.6).strokeCircle(0, 0, rr);
      ring.lineStyle(2.5, 0xffd84a, 1).strokeCircle(0, 0, rr);
      this.ring = ring;
      this.container.addAt(this.aura, 0);
      this.container.addAt(ring, 1);
      this.scene.tweens.add({ targets: this.aura, alpha: 0.55, scale: this.aura.scale * 0.85, duration: 600, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.scene.tweens.add({ targets: ring, alpha: 0.45, duration: 600, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    } else if (!elite && this.aura) {
      this.scene.tweens.killTweensOf([this.aura, this.ring]);
      this.aura.destroy();
      this.ring?.destroy();
      this.aura = undefined;
      this.ring = undefined;
    }
    this.applyTint();
  }

  private phase = 0;
  private phaseAura?: Phaser.GameObjects.Image;
  /** 끝판왕 페이즈: 커지고 색이 바뀌며 뒤에 붉은/보랏빛 후광 */
  setPhase(phase: number) {
    if (phase === this.phase) return;
    this.phase = phase;
    const look = PHASE_LOOK[Math.min(phase, PHASE_LOOK.length - 1)];
    this.scene.tweens.killTweensOf(this.body);
    this.scene.tweens.add({ targets: this.body, scale: look.scale, duration: 700, ease: "Back.Out" });
    if (!this.phaseAura) {
      const r = MONSTERS[this.kind].radius;
      this.phaseAura = this.scene.add.image(0, 0, "glow").setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(r * 6, r * 6);
      this.container.addAt(this.phaseAura, 0);
      this.scene.tweens.add({ targets: this.phaseAura, alpha: 0.5, duration: 500, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }
    this.phaseAura.setTint(phase >= 2 ? 0xc040ff : 0xff5020);
    this.applyTint();
  }

  private invulnFx?: Phaser.GameObjects.Arc;
  /** 페이즈 전환 무적: 하얀 보호막 */
  setInvuln(on: boolean) {
    if (on && !this.invulnFx) {
      const r = MONSTERS[this.kind].radius;
      this.invulnFx = this.scene.add.circle(0, -r * 0.3, r * 1.6).setStrokeStyle(4, 0xffffff, 0.9).setFillStyle(0xffffff, 0.15);
      this.container.add(this.invulnFx);
      this.scene.tweens.add({ targets: this.invulnFx, alpha: 0.35, duration: 160, yoyo: true, repeat: -1 });
    } else if (!on && this.invulnFx) {
      this.scene.tweens.killTweensOf(this.invulnFx);
      this.invulnFx.destroy();
      this.invulnFx = undefined;
    }
  }

  private applyTint() {
    if (this.phase > 0) this.body.setTint(PHASE_LOOK[Math.min(this.phase, PHASE_LOOK.length - 1)].tint);
    else if (this.slowed) this.body.setTint(0x8ab8ff);
    else if (this.elite) this.body.setTint(0xffe0a0);
    else this.body.clearTint();
  }

  destroy() {
    if (this.aura) this.scene.tweens.killTweensOf([this.aura, this.ring]);
    if (this.phaseAura) this.scene.tweens.killTweensOf(this.phaseAura);
    if (this.invulnFx) this.scene.tweens.killTweensOf(this.invulnFx);
    // 사라지는 연기
    const puff = this.scene.add.image(this.container.x, this.container.y, "puff").setDepth(this.container.depth);
    this.scene.tweens.add({ targets: puff, scale: 2.2, alpha: 0, duration: 400, onComplete: () => puff.destroy() });
    this.container.destroy();
    this.eyes.destroy();
    this.silhouette.destroy();
  }
}
