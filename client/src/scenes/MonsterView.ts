import Phaser from "phaser";
import { MONSTERS, MonsterKind } from "../../../shared/src/constants";
import { Interpolator } from "../net/Interpolator";
import { HealthBar } from "./HealthBar";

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

  constructor(private scene: Phaser.Scene, readonly kind: MonsterKind, x: number, y: number) {
    const r = MONSTERS[kind].radius;
    this.interp = new Interpolator(x, y);
    this.body = scene.add.image(0, 0, kind);
    this.bar = new HealthBar(scene, 0, -r - 8, 24, 0xff6b6b);
    this.bar.set(1);
    this.container = scene.add.container(x, y, [this.body, ...this.bar.objects]);
    // 눈은 밤의 어둠 위에 그려서 어둠 속에서도 보이게
    this.eyes = scene.add.image(x, y, "eyes").setDepth(950).setAlpha(0.9);
    this.silhouette = scene.add.image(x, y, kind).setTintFill(0xaab8e8).setDepth(940).setAlpha(0);

    // 등장 연출
    this.container.setAlpha(0);
    scene.tweens.add({ targets: this.container, alpha: 1, duration: 400 });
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

    // 걷는 흔들림
    const wobble = Math.sin(now / (this.kind === "wolf" ? 60 : 140)) * (this.kind === "wolf" ? 4 : 6);
    this.body.setAngle(wobble);

    const eyeOffsetX = this.kind === "wolf" ? 11 : 4;
    const eyeOffsetY = this.kind === "wolf" ? -4 : -8;
    this.eyes.setPosition(x + (this.facingRight ? eyeOffsetX : -eyeOffsetX), y + eyeOffsetY);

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
    this.scene.time.delayedCall(70, () => this.body.clearTint());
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
