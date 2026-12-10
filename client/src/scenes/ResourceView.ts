import Phaser from "phaser";

/** 나무/돌 하나의 화면 표시 */
export class ResourceView {
  private main: Phaser.GameObjects.Image;
  private remains: Phaser.GameObjects.Image;
  private shakeTween?: Phaser.Tweens.Tween;

  constructor(
    private scene: Phaser.Scene,
    readonly kind: string,
    readonly x: number,
    readonly y: number,
    alive: boolean,
  ) {
    const isTree = kind === "tree";
    // 원점을 밑동에 맞춰 y 정렬(깊이)이 자연스럽게
    this.main = scene.add
      .image(x, y + (isTree ? 6 : 10), isTree ? "tree" : "rock")
      .setOrigin(0.5, isTree ? 74 / 80 : 34 / 40);
    this.remains = scene.add.image(x, y + 6, isTree ? "stump" : "rubble").setOrigin(0.5, 20 / 24);

    const depth = 10 + y / 10000;
    this.main.setDepth(depth);
    this.remains.setDepth(depth);
    this.setAlive(alive, false);
  }

  setAlive(alive: boolean, animate = true) {
    this.main.setVisible(alive);
    this.remains.setVisible(!alive);
    if (alive && animate) {
      // 다시 자라나는 연출
      this.main.setScale(0.2);
      this.scene.tweens.add({ targets: this.main, scale: 1, duration: 500, ease: "Back.Out" });
    }
  }

  setHighlight(on: boolean) {
    if (on) this.main.setTint(0xfff2b0);
    else this.main.clearTint();
  }

  hit() {
    this.shakeTween?.stop();
    this.main.setAngle(0);
    this.shakeTween = this.scene.tweens.add({
      targets: this.main,
      angle: { from: -6, to: 6 },
      duration: 60,
      yoyo: true,
      repeat: 1,
      onComplete: () => this.main.setAngle(0),
    });
  }

  destroy() {
    this.shakeTween?.stop();
    this.main.destroy();
    this.remains.destroy();
  }
}
