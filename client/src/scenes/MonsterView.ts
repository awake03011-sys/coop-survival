import Phaser from "phaser";
import { MONSTERS, MonsterKind } from "../../../shared/src/constants";
import { Interpolator } from "../net/Interpolator";
import { HealthBar } from "./HealthBar";

/** 종류별 모양: 눈 위치 (오른쪽을 볼 때 몸 중심 기준), 걷는 흔들림 */
const LOOKS: Record<string, { eyeX: number; eyeY: number; wobbleMs: number; wobbleDeg: number; eyeScale?: number; originY?: number }> = {
  zombie: { eyeX: 4, eyeY: -8, wobbleMs: 140, wobbleDeg: 6 },
  wolf: { eyeX: 11, eyeY: -4, wobbleMs: 60, wobbleDeg: 4 },
  skeleton: { eyeX: 0, eyeY: -7, wobbleMs: 120, wobbleDeg: 5 },
  golem: { eyeX: 0, eyeY: -23, wobbleMs: 320, wobbleDeg: 2, eyeScale: 1.8 },
  lich: { eyeX: 0, eyeY: -19, wobbleMs: 400, wobbleDeg: 2, eyeScale: 1.3 },
};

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

  constructor(private scene: Phaser.Scene, readonly kind: MonsterKind, x: number, y: number) {
    const def = MONSTERS[kind];
    const r = def.radius;
    this.boss = !!def.boss;
    this.look = LOOKS[kind] ?? LOOKS.zombie;
    this.interp = new Interpolator(x, y);
    this.body = scene.add.image(0, 0, scene.textures.exists(kind) ? kind : "zombie");
    this.bar = new HealthBar(scene, 0, -r - 8, 24, 0xff6b6b);
    this.bar.set(1);
    // 보스는 화면 위 큰 체력바로 표시
    if (this.boss) this.bar.objects.forEach((o) => (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(false));
    this.container = scene.add.container(x, y, [this.body, ...this.bar.objects]);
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
    this.container.setPosition(x, y).setDepth(10 + y / 10000);

    const dx = x - prevX;
    if (Math.abs(dx) > 0.3) this.facingRight = dx > 0;
    this.body.setFlipX(!this.facingRight);

    // 걷는 흔들림 (감속되면 느리게)
    const look = this.look;
    const wobble = Math.sin(now / (look.wobbleMs * (this.slowed ? 2.5 : 1))) * look.wobbleDeg;
    this.body.setAngle(wobble);
    this.eyes.setPosition(x + (this.facingRight ? look.eyeX : -look.eyeX), y + look.eyeY);

    const silAlpha = darkness * 0.45 * this.container.alpha;
    this.silhouette.setVisible(silAlpha > 0.01);
    if (silAlpha > 0.01) {
      this.silhouette.setPosition(x, y).setFlipX(!this.facingRight).setAngle(wobble).setAlpha(silAlpha);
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

  private applyTint() {
    if (this.slowed) this.body.setTint(0x8ab8ff);
    else this.body.clearTint();
  }

  destroy() {
    // 사라지는 연기
    const puff = this.scene.add.image(this.container.x, this.container.y, "puff").setDepth(this.container.depth);
    this.scene.tweens.add({ targets: puff, scale: 2.2, alpha: 0, duration: 400, onComplete: () => puff.destroy() });
    this.container.destroy();
    this.eyes.destroy();
    this.silhouette.destroy();
  }
}
