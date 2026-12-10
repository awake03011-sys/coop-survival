import Phaser from "phaser";
import { BUILDINGS, BuildingKind, TILE_SIZE } from "../../../shared/src/constants";

/** 건물 하나의 화면 표시 */
export class BuildingView {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene, kind: BuildingKind, tx: number, ty: number) {
    const x = tx * TILE_SIZE;
    const y = ty * TILE_SIZE;
    const depth = 10 + (y + TILE_SIZE) / 10000;

    if (kind === "campfire") {
      const cx = x + TILE_SIZE / 2;
      const cy = y + TILE_SIZE / 2;
      const base = scene.add.image(cx, cy, "campfire").setDepth(depth);

      const flame = scene.add.image(cx, cy + 2, "flame").setOrigin(0.5, 1).setDepth(depth + 0.0001);
      scene.tweens.add({
        targets: flame,
        scaleY: { from: 0.85, to: 1.2 },
        scaleX: { from: 1.05, to: 0.9 },
        duration: 180,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });

      // 주변을 밝히는 빛 (가산 혼합)
      const radius = BUILDINGS.campfire.lightRadius ?? 150;
      const glow = scene.add
        .image(cx, cy, "glow")
        .setDisplaySize(radius * 2, radius * 2)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(5);
      scene.tweens.add({
        targets: glow,
        alpha: { from: 0.75, to: 1 },
        duration: 220,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });

      this.objects.push(base, flame, glow);
    } else {
      // 벽: 32x40 텍스처, 바닥이 타일 아래쪽에 맞게
      const wall = scene.add.image(x, y + TILE_SIZE, kind).setOrigin(0, 1).setDepth(depth);
      wall.setScale(0.6);
      scene.tweens.add({ targets: wall, scale: 1, duration: 200, ease: "Back.Out" });
      this.objects.push(wall);
    }
  }

  destroy() {
    this.objects.forEach((o) => o.destroy());
  }
}
