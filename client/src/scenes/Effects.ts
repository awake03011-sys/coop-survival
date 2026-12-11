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
/** 수호자/끝판왕 원소 색 (첫 색이 대표) */
export const ELEMENT_COLORS: Record<string, number[]> = {
  fire: [0xff6a2a, 0xffc21a, 0xff3b30],
  ice: [0x7fd0ff, 0xd8f4ff, 0xffffff],
  venom: [0x7cff4a, 0x3d9a2a, 0xb0ff8a],
  shadow: [0xb070ff, 0x4a2a7a, 0xe0c0ff],
  chaos: [0xff2fd0, 0xffd24a, 0x7fd0ff, 0xb070ff],
};

export class Effects {
  private emitters = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter>();
  /** 날아가는 적 투사체 (서버 id → 그림) */
  private projectiles = new Map<number, Phaser.GameObjects.Image>();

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

  /** 대포알: 포물선 느낌으로 살짝 떠서 날아감 */
  cannonball(x1: number, y1: number, x2: number, y2: number) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const img = this.scene.add.image(x1, y1, "cannonball").setDepth(955);
    const duration = Math.max(120, dist / 0.7);
    this.scene.tweens.add({ targets: img, x: x2, duration, onComplete: () => img.destroy() });
    this.scene.tweens.add({ targets: img, y: { from: y1, to: y2 }, duration, ease: (t: number) => t - Math.sin(t * Math.PI) * 0.35 });
    this.scene.tweens.add({ targets: img, scale: { from: 1, to: 1.5 }, duration: duration / 2, yoyo: true });
  }

  /** 마법 번개: 지그재그 선이 번쩍 */
  lightning(x1: number, y1: number, x2: number, y2: number) {
    const g = this.scene.add.graphics().setDepth(956).setBlendMode(Phaser.BlendModes.ADD);
    const pts: { x: number; y: number }[] = [{ x: x1, y: y1 }];
    const n = 6;
    const nx = -(y2 - y1);
    const ny = x2 - x1;
    const len = Math.hypot(nx, ny) || 1;
    for (let i = 1; i < n; i++) {
      const j = (Math.random() - 0.5) * 18;
      pts.push({ x: x1 + ((x2 - x1) * i) / n + (nx / len) * j, y: y1 + ((y2 - y1) * i) / n + (ny / len) * j });
    }
    pts.push({ x: x2, y: y2 });
    g.lineStyle(5, 0x7fd0ff, 0.35).strokePoints(pts);
    g.lineStyle(2, 0xe8f8ff, 1).strokePoints(pts);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
    this.burst(x2, y2, { texture: "spark", tint: [0x7fd0ff, 0xffffff], count: 5, speed: [40, 120], lifespan: 260, scale: [1, 0] });
  }

  /** 적 투사체 (해골 화살 / 보스 구슬): 서버와 같은 속도로 직선 비행 */
  projectile(id: number, kind: string, x1: number, y1: number, x2: number, y2: number, speed: number) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const img = this.scene.add
      .image(x1, y1, kind === "orb" ? "orb" : kind === "arrow" || !this.scene.textures.exists(`orb_${kind}`) ? (kind === "arrow" ? "bone_arrow" : "orb") : `orb_${kind}`)
      .setRotation(Math.atan2(y2 - y1, x2 - x1))
      .setDepth(955);
    this.projectiles.set(id, img);
    this.scene.tweens.add({
      targets: img,
      x: x2,
      y: y2,
      duration: (dist / speed) * 1000,
      onComplete: () => this.endProjectile(id),
    });
  }

  endProjectile(id: number, x?: number, y?: number) {
    const img = this.projectiles.get(id);
    if (!img) return;
    this.projectiles.delete(id);
    if (x !== undefined && y !== undefined) {
      this.scene.tweens.killTweensOf(img);
      this.burst(x, y, { texture: "spark", tint: [0xe8e4d4, 0xc89aff], count: 4, speed: [30, 90], lifespan: 220, scale: [0.8, 0] });
    }
    img.destroy();
  }

  /** 고리(도넛) 경고: 그 고리 안에 있으면 맞음 */
  warnRing(x: number, y: number, inner: number, outer: number, ms: number, color = 0xff3b30) {
    const w = outer - inner;
    const mid = (inner + outer) / 2;
    const c = this.scene.add.circle(x, y, mid).setStrokeStyle(w, color, 0.22).setDepth(954);
    const edge = this.scene.add.circle(x, y, outer).setStrokeStyle(2, color, 0.8).setDepth(954);
    this.scene.tweens.add({ targets: c, alpha: { from: 0.5, to: 1 }, duration: 150, yoyo: true, repeat: Math.max(0, Math.floor(ms / 300)) });
    this.scene.time.delayedCall(ms, () => {
      c.destroy();
      edge.destroy();
    });
  }

  /** 보스 공격 경고: 빨간 원이 차오르다가 터짐 */
  warnCircle(x: number, y: number, radius: number, ms: number, color = 0xff3b30) {
    const outline = this.scene.add.circle(x, y, radius).setStrokeStyle(2, color, 0.9).setFillStyle(color, 0.12).setDepth(954);
    const fill = this.scene.add.circle(x, y, radius).setFillStyle(color, 0.28).setDepth(954).setScale(0);
    this.scene.tweens.add({ targets: fill, scale: 1, duration: ms, ease: "Linear" });
    this.scene.time.delayedCall(ms, () => {
      outline.destroy();
      fill.destroy();
    });
  }

  /** 돌진 경고: 진행 방향의 빨간 띠 */
  warnLine(x: number, y: number, dx: number, dy: number, length: number, width: number, ms: number) {
    const r = this.scene.add
      .rectangle(x, y, length, width, 0xff3b30, 0.22)
      .setOrigin(0, 0.5)
      .setStrokeStyle(2, 0xff3b30, 0.8)
      .setRotation(Math.atan2(dy, dx))
      .setDepth(954);
    this.scene.tweens.add({ targets: r, alpha: { from: 0.5, to: 1 }, duration: 120, yoyo: true, repeat: Math.floor(ms / 240) });
    this.scene.time.delayedCall(ms + 300, () => r.destroy());
  }

  /** 폭발/충격파 */
  blast(x: number, y: number, radius: number, kind: string, inner = 0) {
    const elem = ELEMENT_COLORS[kind];
    if (elem) {
      // 수호자/끝판왕 원소 공격: 원소 색 고리 (inner 가 있으면 도넛 모양)
      this.ring(x, y, radius, elem[0], 4);
      if (inner > 0) this.ring(x, y, inner, elem[1], 2);
      const r = inner > 0 ? (inner + radius) / 2 : 0;
      const n = inner > 0 ? 14 : 1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.burst(x + Math.cos(a) * r, y + Math.sin(a) * r, { tint: elem, count: inner > 0 ? 3 : 22, speed: [60, inner > 0 ? 140 : radius * 3], lifespan: 550, scale: [1.6, 0] });
      }
      return;
    }
    const colors: Record<string, number[]> = {
      slam: [0x9a9aa3, 0x76767f, 0xd9c08a],
      boulder: [0x9a9aa3, 0x76767f],
      explosion: [0xff8a2a, 0xffd24a, 0xff3b30],
      cannon: [0xffb347, 0x55555c, 0xffd24a],
      bomb: [0xff5a2a, 0xffd24a, 0x7a3aa0],
    };
    const fire = kind === "explosion" || kind === "cannon" || kind === "bomb";
    this.ring(x, y, radius, fire ? 0xffb347 : 0xd9c08a, 4);
    this.burst(x, y, { tint: colors[kind] ?? colors.slam, count: fire ? 22 : 18, speed: [80, radius * 3], lifespan: 550, scale: [1.6, 0] });
    this.burst(x, y, { texture: "puff", tint: fire ? 0x55555c : 0xc8b89a, count: 8, speed: [20, 70], lifespan: 700, scale: [1, 2.2] });
  }

  /** 보스가 던진 바위가 떨어지는 모습 (경고 시간 동안) */
  fallingBoulder(x: number, y: number, ms: number) {
    const b = this.scene.add.image(x, y - 260, "boulder").setDepth(956).setScale(1.4);
    this.scene.tweens.add({ targets: b, y, duration: ms, ease: "Quad.In", onComplete: () => b.destroy() });
  }

  /** 원소 구슬이 하늘에서 떨어짐 (수호자 운석/얼음덩이) */
  fallingOrb(x: number, y: number, ms: number, fx: string) {
    const tex = this.scene.textures.exists(`orb_${fx}`) ? `orb_${fx}` : "orb";
    const b = this.scene.add.image(x, y - 260, tex).setDepth(956).setScale(2.2);
    this.scene.tweens.add({ targets: b, y, duration: ms, ease: "Quad.In", onComplete: () => b.destroy() });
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

  ring(x: number, y: number, radius: number, color: number, width: number, delay = 0) {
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

  // ───────────────────────── 8-B ─────────────────────────

  /** 얼음 포탑: 파란 얼음 조각이 날아감 */
  frost(x1: number, y1: number, x2: number, y2: number) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const img = this.scene.add.image(x1, y1, "frost_shard").setRotation(Math.atan2(y2 - y1, x2 - x1)).setDepth(955);
    this.scene.tweens.add({
      targets: img, x: x2, y: y2, duration: Math.max(60, dist / 0.8),
      onComplete: () => {
        img.destroy();
        this.burst(x2, y2, { texture: "spark", tint: [0x9ad8ff, 0xffffff], count: 6, speed: [30, 100], lifespan: 380, scale: [1, 0] });
      },
    });
  }

  /** 화염 포탑: 주변으로 불길이 퍼짐 */
  flame(x: number, y: number, range: number) {
    this.burst(x, y - 10, { tint: [0xff6a00, 0xffc21a, 0xff3b30], count: 18, speed: [range * 1.2, range * 2.2], lifespan: 420, scale: [1.6, 0.2] });
    const c = this.scene.add.circle(x, y, range).setFillStyle(0xff6a00, 0.1).setStrokeStyle(2, 0xff8a2a, 0.35).setDepth(4);
    this.scene.tweens.add({ targets: c, alpha: 0, duration: 380, onComplete: () => c.destroy() });
  }

  /** 독 거미: 독 덩어리가 포물선으로 날아가 장판이 됨 */
  poison(x1: number, y1: number, x: number, y: number, radius: number, delayMs: number, durationMs: number) {
    const glob = this.scene.add.image(x1, y1, "poison_glob").setDepth(955);
    this.scene.tweens.add({ targets: glob, x, duration: delayMs });
    this.scene.tweens.add({ targets: glob, y: { from: y1, to: y }, duration: delayMs, ease: (t: number) => t - Math.sin(t * Math.PI) * 0.6 });
    // 떨어질 자리 미리 표시 (흐린 초록 원)
    const warn = this.scene.add.circle(x, y, radius).setStrokeStyle(2, 0x7cff4a, 0.5).setDepth(4);
    this.scene.time.delayedCall(delayMs, () => {
      glob.destroy();
      warn.destroy();
      this.burst(x, y, { tint: [0x7cff4a, 0x3a9a1a], count: 10, speed: [40, 120], lifespan: 400, scale: [1.2, 0] });
      const pool = this.scene.add.image(x, y, "poison_puddle").setDisplaySize(radius * 2.2, radius * 1.6).setDepth(4).setAlpha(0.85);
      this.scene.tweens.add({ targets: pool, scaleX: pool.scaleX * 1.06, duration: 500, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      // 장판 거품
      const bubbles = this.scene.time.addEvent({
        delay: 260,
        repeat: Math.floor(durationMs / 260),
        callback: () => this.burst(x + (Math.random() - 0.5) * radius, y + (Math.random() - 0.5) * radius * 0.6, { tint: [0x9cff6a, 0x5acf2a], count: 1, speed: [10, 30], lifespan: 500, scale: [0.8, 0], angle: [250, 290] }),
      });
      this.scene.time.delayedCall(durationMs, () => {
        bubbles.remove();
        this.scene.tweens.killTweensOf(pool);
        this.scene.tweens.add({ targets: pool, alpha: 0, duration: 300, onComplete: () => pool.destroy() });
      });
    });
  }

  /** 치유 주술사: 초록 고리 + 회복된 몬스터 위 + 표시 */
  monsterHeal(x: number, y: number, radius: number, healed: { x: number; y: number }[]) {
    this.ring(x, y, radius, 0x5cff8a, 3);
    for (const h of healed) this.burst(h.x, h.y, { tint: [0x5cff8a, 0xb0ffc8], count: 4, speed: [20, 60], lifespan: 500, scale: [1, 0], angle: [240, 300] });
  }

  /** 수리 로봇: 노란 빔 + 불꽃 */
  repairBeam(x1: number, y1: number, x2: number, y2: number) {
    const g = this.scene.add.graphics().setDepth(956).setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(5, 0x7ee0ff, 0.3).lineBetween(x1, y1, x2, y2);
    g.lineStyle(2, 0xe8fbff, 0.9).lineBetween(x1, y1, x2, y2);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 400, onComplete: () => g.destroy() });
    this.burst(x2, y2, { texture: "spark", tint: [0x7ee0ff, 0xffe066], count: 6, speed: [30, 110], lifespan: 350, scale: [1, 0] });
  }

  /** 텔레포트: 양쪽에서 보랏빛 소용돌이 */
  teleport(x1: number, y1: number, x2: number, y2: number) {
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      this.ring(x, y, 34, 0xc070ff, 3);
      this.burst(x, y, { texture: "spark", tint: [0xc070ff, 0x7fd0ff, 0xffffff], count: 12, speed: [40, 130], lifespan: 450, scale: [1.2, 0] });
    }
  }

  /** 두더지가 땅을 뚫고 나옴: 흙 튀김 */
  dirt(x: number, y: number) {
    this.burst(x, y, { texture: "chip", tint: [0x6b4423, 0x8b5a2b, 0x4a2f17], count: 16, speed: [60, 180], lifespan: 600, scale: [1.2, 0.4], gravityY: 380, angle: [200, 340] });
    this.burst(x, y, { texture: "puff", tint: 0xa08060, count: 6, speed: [20, 60], lifespan: 600, scale: [0.8, 1.8] });
  }

  /** 방패로 막음: 회색 불꽃 */
  blocked(x: number, y: number) {
    this.burst(x, y, { texture: "spark", tint: [0xd8d8e0, 0xffffff, 0x9aa0b0], count: 6, speed: [80, 180], lifespan: 260, scale: [1.1, 0] });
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
