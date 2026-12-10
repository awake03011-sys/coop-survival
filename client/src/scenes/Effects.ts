import Phaser from "phaser";

export interface BurstOpts {
  /** 텍스처 (assets/textures.ts): particle, spark, chip, puff */
  texture?: string;
  tint: number | number[];
  count: number;
  /** 날아가는 속도 범위 (px/s) */
  speed?: [number, number];
  lifespan?: number;
  scale?: [number, number];
  /** 아래로 떨어지는 힘 (조각) */
  gravityY?: number;
  /** 방향 (도). 없으면 사방 */
  angle?: [number, number];
}

/** 화살, 스킬, 파티클 같은 일회성 시각 효과 (밤에도 보이게 어둠 위 depth) */
export class Effects {
  private emitters = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter>();

  constructor(private scene: Phaser.Scene) {}

  /**
   * 파티클 한 번 터뜨리기 (조각, 불꽃, 피 등).
   * 같은 설정의 emitter 는 재사용한다.
   */
  burst(x: number, y: number, o: BurstOpts) {
    const texture = o.texture ?? "particle";
    const tints = Array.isArray(o.tint) ? o.tint : [o.tint];
    const key = JSON.stringify([texture, tints, o.speed, o.lifespan, o.scale, o.gravityY, o.angle]);
    let emitter = this.emitters.get(key);
    if (!emitter) {
      const [s0, s1] = o.scale ?? [1, 0];
      emitter = this.scene.add.particles(0, 0, texture, {
        emitting: false,
        speed: { min: o.speed?.[0] ?? 40, max: o.speed?.[1] ?? 140 },
        angle: o.angle ? { min: o.angle[0], max: o.angle[1] } : { min: 0, max: 360 },
        lifespan: { min: (o.lifespan ?? 450) * 0.6, max: o.lifespan ?? 450 },
        scale: { start: s0, end: s1 },
        alpha: { start: 1, end: 0.2 },
        rotate: texture === "chip" ? { min: 0, max: 360 } : 0,
        gravityY: o.gravityY ?? 0,
        tint: tints,
      });
      emitter.setDepth(957);
      this.emitters.set(key, emitter);
    }
    emitter.explode(o.count, x, y);
  }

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
