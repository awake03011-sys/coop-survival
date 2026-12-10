import Phaser from "phaser";

/** 화살, 스킬 같은 일회성 시각 효과 (밤에도 보이게 어둠 위 depth) */
export class Effects {
  constructor(private scene: Phaser.Scene) {}

  /** 화살이 (x1,y1) → (x2,y2) 로 날아감 */
  arrow(x1: number, y1: number, x2: number, y2: number) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const img = this.scene.add
      .image(x1, y1, "arrow")
      .setRotation(Math.atan2(y2 - y1, x2 - x1))
      .setDepth(955);
    this.scene.tweens.add({
      targets: img,
      x: x2,
      y: y2,
      duration: Math.max(60, dist / 0.9), // 약 900px/s
      onComplete: () => img.destroy(),
    });
  }

  skill(id: string, x: number, y: number, radius: number) {
    switch (id) {
      case "whirlwind":
        this.ring(x, y, radius, 0xffffff, 3);
        this.ring(x, y, radius * 0.6, 0xff6b6b, 2, 80);
        break;
      case "heal_aura":
        this.ring(x, y, radius, 0x5cff8a, 3);
        this.sparkles(x, y, radius, 0x5cff8a, "✚");
        break;
      case "mass_repair":
        this.ring(x, y, radius, 0x7ee0ff, 3);
        this.sparkles(x, y, radius, 0x7ee0ff, "🔧");
        break;
      case "volley":
        // 화살은 shot 이벤트로 따로 그려짐
        break;
    }
  }

  private ring(x: number, y: number, radius: number, color: number, width: number, delay = 0) {
    const c = this.scene.add.circle(x, y, radius * 0.3).setStrokeStyle(width, color, 0.9).setDepth(955);
    c.setFillStyle(color, 0.12);
    this.scene.tweens.add({
      targets: c,
      radius,
      alpha: 0,
      delay,
      duration: 380,
      ease: "Cubic.Out",
      onUpdate: () => c.setRadius(c.radius),
      onComplete: () => c.destroy(),
    });
  }

  private sparkles(x: number, y: number, radius: number, color: number, text: string) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const t = this.scene.add
        .text(x + Math.cos(a) * radius * 0.6, y + Math.sin(a) * radius * 0.6, text, {
          fontSize: "14px",
          color: `#${color.toString(16).padStart(6, "0")}`,
          stroke: "#000",
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(956);
      this.scene.tweens.add({ targets: t, y: t.y - 20, alpha: 0, duration: 700, delay: i * 40, onComplete: () => t.destroy() });
    }
  }
}
