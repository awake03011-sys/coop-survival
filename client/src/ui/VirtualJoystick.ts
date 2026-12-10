import Phaser from "phaser";

const RADIUS = 60;
const THUMB_RADIUS = 28;
const MARGIN = 40;
const DEAD_ZONE = 0.15;

/**
 * 모바일용 가상 조이스틱.
 * 화면 왼쪽 절반을 (손가락으로) 터치하면 그 위치에 조이스틱이 나타나고, 드래그 방향/거리로 이동 벡터(-1~1)를 만든다.
 * 터치 기기에서는 손을 떼고 있을 때도 왼쪽 아래에 반투명하게 표시된다.
 */
export class VirtualJoystick {
  /** 현재 입력 벡터 (길이 0~1) */
  readonly vector = new Phaser.Math.Vector2(0, 0);

  private base: Phaser.GameObjects.Arc;
  private thumb: Phaser.GameObjects.Arc;
  private pointerId: number | null = null;
  private origin = new Phaser.Math.Vector2();
  private readonly showWhenIdle: boolean;

  constructor(private scene: Phaser.Scene) {
    this.showWhenIdle = window.matchMedia("(pointer: coarse)").matches;

    this.base = scene.add
      .circle(0, 0, RADIUS, 0xffffff, 0.15)
      .setStrokeStyle(3, 0xffffff, 0.5)
      .setScrollFactor(0)
      .setDepth(1000);
    this.thumb = scene.add
      .circle(0, 0, THUMB_RADIUS, 0xffffff, 0.45)
      .setScrollFactor(0)
      .setDepth(1001);

    this.resetToIdle();

    scene.input.on("pointerdown", this.onDown, this);
    scene.input.on("pointermove", this.onMove, this);
    scene.input.on("pointerup", this.onUp, this);
    scene.input.on("pointerupoutside", this.onUp, this);
    scene.scale.on("resize", this.onResize, this);

    scene.events.once("shutdown", () => {
      scene.input.off("pointerdown", this.onDown, this);
      scene.input.off("pointermove", this.onMove, this);
      scene.input.off("pointerup", this.onUp, this);
      scene.input.off("pointerupoutside", this.onUp, this);
      scene.scale.off("resize", this.onResize, this);
    });
  }

  get active() {
    return this.pointerId !== null;
  }

  private idlePosition() {
    return { x: MARGIN + RADIUS, y: this.scene.scale.height - MARGIN - RADIUS };
  }

  private resetToIdle() {
    const { x, y } = this.idlePosition();
    this.base.setPosition(x, y);
    this.thumb.setPosition(x, y);
    this.base.setVisible(this.showWhenIdle);
    this.thumb.setVisible(this.showWhenIdle);
    this.vector.set(0, 0);
  }

  private onResize() {
    if (!this.active) this.resetToIdle();
  }

  private onDown(pointer: Phaser.Input.Pointer) {
    if (this.pointerId !== null) return;
    if (!pointer.wasTouch) return; // 마우스 클릭은 건설 등에 사용
    if (pointer.x > this.scene.scale.width / 2) return; // 왼쪽 절반만

    this.pointerId = pointer.id;
    this.origin.set(pointer.x, pointer.y);
    this.base.setPosition(pointer.x, pointer.y).setVisible(true);
    this.thumb.setPosition(pointer.x, pointer.y).setVisible(true);
    this.vector.set(0, 0);
  }

  private onMove(pointer: Phaser.Input.Pointer) {
    if (pointer.id !== this.pointerId) return;

    const dx = pointer.x - this.origin.x;
    const dy = pointer.y - this.origin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, RADIUS);
    const angle = Math.atan2(dy, dx);

    this.thumb.setPosition(
      this.origin.x + Math.cos(angle) * clamped,
      this.origin.y + Math.sin(angle) * clamped,
    );

    const strength = clamped / RADIUS;
    if (strength < DEAD_ZONE) {
      this.vector.set(0, 0);
    } else {
      this.vector.set(Math.cos(angle) * strength, Math.sin(angle) * strength);
    }
  }

  private onUp(pointer: Phaser.Input.Pointer) {
    if (pointer.id !== this.pointerId) return;
    this.pointerId = null;
    this.resetToIdle();
  }
}
