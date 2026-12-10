import Phaser from "phaser";

/** 머리 위 작은 체력바 (컨테이너 자식으로 붙여 씀) */
export class HealthBar {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly fill: Phaser.GameObjects.Rectangle;

  /** fixedColor: 체력이 줄어도 색을 바꾸지 않음 (건설 진행 막대 등) */
  constructor(scene: Phaser.Scene, x: number, y: number, private width: number, private color = 0x4cd964, private fixedColor = false) {
    this.bg = scene.add.rectangle(x, y, width + 2, 5, 0x000000, 0.6).setOrigin(0.5);
    this.fill = scene.add.rectangle(x - width / 2, y, width, 3, color).setOrigin(0, 0.5);
  }

  get objects() {
    return [this.bg, this.fill];
  }

  set(ratio: number, alwaysShow = false) {
    const r = Phaser.Math.Clamp(ratio, 0, 1);
    this.fill.width = this.width * r;
    this.fill.fillColor = this.fixedColor || r > 0.5 ? this.color : r > 0.25 ? 0xffcc00 : 0xff3b30;
    const show = alwaysShow || r < 1;
    this.bg.setVisible(show);
    this.fill.setVisible(show);
  }

  destroy() {
    this.bg.destroy();
    this.fill.destroy();
  }
}
