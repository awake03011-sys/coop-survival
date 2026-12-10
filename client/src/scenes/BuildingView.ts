import Phaser from "phaser";
import { BuildingKind, CAMPFIRE_LIGHT_RADIUS, TILE_SIZE } from "../../../shared/src/constants";
import { HealthBar } from "./HealthBar";

/** 건물 하나의 화면 표시 */
export class BuildingView {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private main: Phaser.GameObjects.Image;
  private bar: HealthBar;
  readonly cx: number;
  readonly cy: number;

  constructor(private scene: Phaser.Scene, readonly kind: BuildingKind, tx: number, ty: number) {
    const x = tx * TILE_SIZE;
    const y = ty * TILE_SIZE;
    this.cx = x + TILE_SIZE / 2;
    this.cy = y + TILE_SIZE / 2;
    const depth = 10 + (y + TILE_SIZE) / 10000;

    if (kind === "campfire") {
      this.main = scene.add.image(this.cx, this.cy, "campfire").setDepth(depth);

      const flame = scene.add.image(this.cx, this.cy + 2, "flame").setOrigin(0.5, 1).setDepth(depth + 0.0001);
      scene.tweens.add({
        targets: flame,
        scaleY: { from: 0.85, to: 1.2 },
        scaleX: { from: 1.05, to: 0.9 },
        duration: 180,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });

      // 주변을 데우는 빛 (가산 혼합). 밤에는 NightOverlay 가 이 자리의 어둠을 지운다.
      const glow = scene.add
        .image(this.cx, this.cy, "glow")
        .setDisplaySize(CAMPFIRE_LIGHT_RADIUS * 1.3, CAMPFIRE_LIGHT_RADIUS * 1.3)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(5);
      scene.tweens.add({
        targets: glow,
        alpha: { from: 0.7, to: 1 },
        duration: 220,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });

      this.objects.push(this.main, flame, glow);
    } else {
      // 벽/문: 32x40 텍스처, 바닥이 타일 아래쪽에 맞게
      this.main = scene.add.image(x, y + TILE_SIZE, kind).setOrigin(0, 1).setDepth(depth);
      this.main.setScale(0.6);
      scene.tweens.add({ targets: this.main, scale: 1, duration: 200, ease: "Back.Out" });
      this.objects.push(this.main);
    }

    this.bar = new HealthBar(scene, this.cx, y - 12, 26, 0x4cd964);
    this.bar.bg.setDepth(depth + 0.001);
    this.bar.fill.setDepth(depth + 0.002);
    this.bar.set(1);
  }

  /** 문: 플레이어가 지나가는 중이면 열린 것처럼 반투명 */
  setOpen(open: boolean) {
    if (this.kind !== "door") return;
    this.main.setAlpha(open ? 0.35 : 1);
  }

  setHp(hp: number, maxHp: number, prevHp?: number) {
    this.bar.set(hp / maxHp);
    if (prevHp !== undefined && hp < prevHp) {
      this.main.setTint(0xff9090);
      this.scene.time.delayedCall(90, () => this.main.clearTint());
      const ox = this.main.x;
      this.scene.tweens.add({ targets: this.main, x: ox + 2, duration: 40, yoyo: true, repeat: 1, onComplete: () => this.main.setX(ox) });
    }
  }

  destroy() {
    // 무너지는 먼지
    for (let i = 0; i < 5; i++) {
      const p = this.scene.add
        .image(this.cx + Phaser.Math.Between(-10, 10), this.cy + Phaser.Math.Between(-10, 10), "puff")
        .setDepth(50)
        .setTint(this.kind === "stone_wall" ? 0xaaaaaa : 0xb08050);
      this.scene.tweens.add({
        targets: p,
        y: p.y - 14,
        scale: 1.8,
        alpha: 0,
        duration: 450,
        delay: i * 30,
        onComplete: () => p.destroy(),
      });
    }
    this.objects.forEach((o) => o.destroy());
    this.bar.destroy();
  }
}
