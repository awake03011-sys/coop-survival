import Phaser from "phaser";
import { BOSS_WARN } from "../../../shared/src/data/difficulty";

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

/** 날아가는 그림 하나 (풀링: 끝나면 free 로 돌아가 다시 쓰임) */
interface Shot {
  img: Phaser.GameObjects.Image;
  tex: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  t0: number;
  dur: number;
  /** 대포알: 포물선 + 커졌다 작아짐 */
  hop: boolean;
  /** 39단계: 기본 크기 배율 (떡 그림은 작아서 2배) */
  base?: number;
  /** 끝났을 때 (맞은 자리) */
  end?: () => void;
}

/** 번쩍하고 사라지는 선 (번개, 수리 빔) */
interface Flash {
  g: Phaser.GameObjects.Graphics;
  t0: number;
  dur: number;
}

/** 이 프레임에 터뜨릴 수 있는 파티클 묶음 수 (넘으면 건너뜀) */
const BURST_BUDGET = 28;
/** 화면 밖이라도 이 여유 안이면 그림 */
const VIEW_MARGIN = 140;
/** 안 쓰는 그림을 이만큼까지만 보관 */
const KEEP_FREE = 40;

export class Effects {
  private emitters = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter>();
  /** 날아가는 적 투사체 (서버 id → 날아가는 그림) */
  private projectiles = new Map<number, Shot>();
  /** 13-A: 날아가는 그림들 (화살·대포알·얼음·적 투사체) 과 돌려 쓰는 이미지 */
  private shots: Shot[] = [];
  private freeImages = new Map<string, Phaser.GameObjects.Image[]>();
  private flashes: Flash[] = [];
  private freeGraphics: Phaser.GameObjects.Graphics[] = [];
  private burstsThisFrame = 0;
  /** 화면 밖이라 건너뛴 효과 수 / 그린 효과 수 (테스트·확인용) */
  stats = { drawn: 0, culled: 0, budget: 0 };

  constructor(private scene: Phaser.Scene) {}

  /** 화면(+여유) 안에 있는 자리인가 */
  inView(x: number, y: number, margin = VIEW_MARGIN): boolean {
    const v = this.scene.cameras.main.worldView;
    return x > v.x - margin && x < v.right + margin && y > v.y - margin && y < v.bottom + margin;
  }

  /** 두 점을 잇는 선(날아가는 길)이 화면과 겹치는가 */
  pathInView(x1: number, y1: number, x2: number, y2: number, margin = VIEW_MARGIN): boolean {
    const v = this.scene.cameras.main.worldView;
    return Math.max(x1, x2) > v.x - margin && Math.min(x1, x2) < v.right + margin && Math.max(y1, y2) > v.y - margin && Math.min(y1, y2) < v.bottom + margin;
  }

  private cull(visible: boolean) {
    if (visible) this.stats.drawn++;
    else this.stats.culled++;
    return !visible;
  }

  /** 매 프레임: 날아가는 그림과 번쩍이는 선을 직접 움직임 (트윈을 만들지 않음) */
  update(now: number) {
    this.burstsThisFrame = 0;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const t = (now - s.t0) / s.dur;
      if (t >= 1) {
        this.finishShot(s);
        continue;
      }
      if (t < 0) continue;
      if (s.hop) {
        s.img.setPosition(s.x1 + (s.x2 - s.x1) * t, s.y1 + (s.y2 - s.y1) * (t - Math.sin(t * Math.PI) * 0.35));
        s.img.setScale((s.base ?? 1) * (1 + 0.5 * (1 - Math.abs(2 * t - 1))));
      } else {
        s.img.setPosition(s.x1 + (s.x2 - s.x1) * t, s.y1 + (s.y2 - s.y1) * t);
      }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      const t = (now - f.t0) / f.dur;
      if (t >= 1) {
        f.g.clear().setVisible(false);
        if (this.freeGraphics.length < 12) this.freeGraphics.push(f.g);
        else f.g.destroy();
        this.flashes[i] = this.flashes[this.flashes.length - 1];
        this.flashes.pop();
      } else f.g.setAlpha(1 - t);
    }
  }

  /** 지금 날아가는 그림 / 쉬고 있는 그림 수 (테스트·확인용) */
  get poolInfo() {
    let free = 0;
    this.freeImages.forEach((a) => (free += a.length));
    return { flying: this.shots.length, free, flashes: this.flashes.length };
  }

  private launch(tex: string, x1: number, y1: number, x2: number, y2: number, durMs: number, now: number, opts: { hop?: boolean; end?: () => void; rotate?: boolean } = {}): Shot {
    let img = this.freeImages.get(tex)?.pop();
    if (!img) img = this.scene.add.image(x1, y1, tex).setDepth(955);
    img.setTexture(tex).setPosition(x1, y1).setScale(1).setAlpha(1).setVisible(true).clearTint();
    img.setRotation(opts.rotate === false ? 0 : Math.atan2(y2 - y1, x2 - x1));
    const shot: Shot = { img, tex, x1, y1, x2, y2, t0: now, dur: Math.max(16, durMs), hop: !!opts.hop, end: opts.end };
    this.shots.push(shot);
    return shot;
  }

  private releaseShot(s: Shot) {
    s.img.setVisible(false);
    let list = this.freeImages.get(s.tex);
    if (!list) this.freeImages.set(s.tex, (list = []));
    if (list.length < KEEP_FREE) list.push(s.img);
    else s.img.destroy();
  }

  private finishShot(s: Shot) {
    const i = this.shots.indexOf(s);
    if (i >= 0) {
      this.shots[i] = this.shots[this.shots.length - 1];
      this.shots.pop();
    }
    this.releaseShot(s);
    s.end?.();
  }

  private flash(durMs: number, draw: (g: Phaser.GameObjects.Graphics) => void, now: number) {
    const g = this.freeGraphics.pop() ?? this.scene.add.graphics().setDepth(956).setBlendMode(Phaser.BlendModes.ADD);
    g.clear().setAlpha(1).setVisible(true);
    draw(g);
    this.flashes.push({ g, t0: now, dur: durMs });
  }

  private get now() {
    return this.scene.time.now;
  }

  /**
   * 파티클 한 번 터뜨리기 (조각, 불꽃, 피 등).
   * 같은 설정의 emitter 는 재사용한다.
   */
  burst(x: number, y: number, o: BurstOpts) {
    if (this.cull(this.inView(x, y))) return;
    if (this.burstsThisFrame >= BURST_BUDGET) {
      this.stats.budget++;
      return;
    }
    this.burstsThisFrame++;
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
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    this.launch("arrow", x1, y1, x2, y2, dist / 0.9, this.now); // 약 900px/s
  }

  /** 61단계 채집가 새총: 작은 돌멩이가 살짝 포물선으로 → 톡 */
  pebble(x1: number, y1: number, x2: number, y2: number) {
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const s = this.launch("orb", x1, y1 - 8, x2, y2 - 6, Math.max(100, dist / 0.85), this.now, {
      hop: true,
      rotate: false,
      end: () => this.burst(x2, y2 - 6, { texture: "spark", tint: [0xd8ccb4, 0xffffff], count: 4, speed: [30, 80], lifespan: 260, scale: [0.8, 0] }),
    });
    s.base = 0.55;
    s.img.setScale(0.55).setTint(0xb8a890);
  }

  /** 61단계 사냥꾼 하늘 사냥: 넓은 화살 물결 — 큰 화살 여러 개가 나란히 + 옅은 하늘색 띠 (빠른 깜빡임 없음) */
  skyWave(x1: number, y1: number, x2: number, y2: number, width = 70) {
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    const dist = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / dist;
    const ny = (x2 - x1) / dist;
    this.flash(
      520,
      (g) => {
        g.lineStyle(width * 2, 0xbfe6ff, 0.18).lineBetween(x1, y1, x2, y2);
        g.lineStyle(width, 0xe6f6ff, 0.22).lineBetween(x1, y1, x2, y2);
      },
      this.now,
    );
    for (let i = -3; i <= 3; i++) {
      const off = (i / 3) * width * 0.85;
      const back = Math.abs(i) * 18;
      const ax = x1 + nx * off - ((x2 - x1) / dist) * back;
      const ay = y1 + ny * off - ((y2 - y1) / dist) * back;
      const s = this.launch("arrow", ax, ay, x2 + nx * off, y2 + ny * off, dist / 1.4, this.now);
      s.base = i === 0 ? 2.4 : 1.7;
      s.img.setScale(s.base).setTint(i === 0 ? 0xfff6d8 : 0xd8f0ff);
    }
    this.burst(x1, y1, { texture: "spark", tint: [0xffffff, 0xcfeaff], count: 8, speed: [40, 130], lifespan: 420, scale: [1.2, 0] });
  }

  /** 61단계 사냥꾼 화살비: 둘레 안 아무 자리에 화살 몇 개가 위에서 툭 (옅은 원은 한 번만 — 깜빡임 없음) */
  arrowRainDrop(x: number, y: number, r: number, n = 3) {
    if (this.cull(this.pathInView(x - r, y - r, x + r, y + r))) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r;
      const tx = x + Math.cos(a) * d;
      const ty = y + Math.sin(a) * d;
      this.launch("arrow", tx - 30, ty - 150, tx, ty, 220, this.now, {
        end: () => this.burst(tx, ty, { texture: "spark", tint: [0xe6f6ff, 0xffffff], count: 2, speed: [20, 50], lifespan: 220, scale: [0.6, 0] }),
      });
    }
  }

  /** 39단계 아기 달토끼: 떡이 통통 튀듯 포물선으로 날아가 톡 (NEAREST 12x12 그림을 2배로) */
  tteok(x1: number, y1: number, x2: number, y2: number) {
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const s = this.launch("proj_tteok", x1, y1 - 10, x2, y2 - 6, Math.max(120, dist / 0.6), this.now, {
      hop: true,
      rotate: false,
      end: () => this.burst(x2, y2 - 6, { texture: "spark", tint: [0xffffff, 0xffd6e8, 0xd8ffd0], count: 6, speed: [30, 90], lifespan: 380, scale: [1, 0] }),
    });
    s.base = 2;
    s.img.setScale(2);
  }

  /** 43단계 여우신사 지목: 금빛 점선이 쭉 → 맞은 자리에 반짝 */
  point(x1: number, y1: number, x2: number, y2: number) {
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    const dist = Math.hypot(x2 - x1, y2 - y1) || 1;
    const n = Math.max(3, Math.floor(dist / 18));
    this.flash(
      260,
      (g) => {
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          g.fillStyle(0xffe7a8, 0.5 + 0.5 * t).fillCircle(x1 + (x2 - x1) * t, y1 - 10 + (y2 - y1 + 4) * t, 1.5 + t * 1.5);
        }
      },
      this.now,
    );
    this.burst(x2, y2 - 6, { texture: "spark", tint: [0xffe7a8, 0xffffff, 0xc8e8ff], count: 6, speed: [30, 90], lifespan: 360, scale: [1, 0] });
  }

  /** 대포알: 포물선 느낌으로 살짝 떠서 날아감 */
  cannonball(x1: number, y1: number, x2: number, y2: number) {
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    this.launch("cannonball", x1, y1, x2, y2, Math.max(120, dist / 0.7), this.now, { hop: true, rotate: false });
  }

  /** 13-B 무지개 빔: 일곱 빛깔 띠가 쭉 뻗었다가 사라짐 */
  rainbow(x1: number, y1: number, x2: number, y2: number) {
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    const colors = [0xff6b8b, 0xffa94d, 0xffe066, 0x7be07b, 0x6bc8ff, 0x9b8bff];
    const nx = -(y2 - y1);
    const ny = x2 - x1;
    const len = Math.hypot(nx, ny) || 1;
    const w = 3; // 띠 하나의 굵기
    this.flash(
      360,
      (g) => {
        colors.forEach((c, i) => {
          const off = (i - (colors.length - 1) / 2) * w;
          const ox = (nx / len) * off;
          const oy = (ny / len) * off;
          g.lineStyle(w + 0.5, c, 0.95).lineBetween(x1 + ox, y1 + oy, x2 + ox, y2 + oy);
        });
      },
      this.now,
    );
    this.burst(x1, y1, { texture: "spark", tint: [0xfff2a8, 0xffc8e8, 0xc8f0ff], count: 6, speed: [30, 110], lifespan: 420, scale: [1.1, 0] });
  }

  /** 마법 번개: 지그재그 선이 번쩍 */
  lightning(x1: number, y1: number, x2: number, y2: number) {
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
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
    this.flash(
      220,
      (g) => {
        g.lineStyle(5, 0x7fd0ff, 0.35).strokePoints(pts);
        g.lineStyle(2, 0xe8f8ff, 1).strokePoints(pts);
      },
      this.now,
    );
    this.burst(x2, y2, { texture: "spark", tint: [0x7fd0ff, 0xffffff], count: 5, speed: [40, 120], lifespan: 260, scale: [1, 0] });
  }

  /** 적 투사체 (해골 화살 / 보스 구슬): 서버와 같은 속도로 직선 비행 */
  projectile(id: number, kind: string, x1: number, y1: number, x2: number, y2: number, speed: number) {
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const tex = kind === "orb" ? "orb" : kind === "arrow" || !this.scene.textures.exists(`orb_${kind}`) ? (kind === "arrow" ? "bone_arrow" : "orb") : `orb_${kind}`;
    const shot = this.launch(tex, x1, y1, x2, y2, (dist / speed) * 1000, this.now, { end: () => this.projectiles.delete(id) });
    this.projectiles.set(id, shot);
  }

  endProjectile(id: number, x?: number, y?: number) {
    const shot = this.projectiles.get(id);
    if (!shot) return;
    this.projectiles.delete(id);
    shot.end = undefined;
    this.finishShot(shot);
    if (x !== undefined && y !== undefined) {
      this.burst(x, y, { texture: "spark", tint: [0xe8e4d4, 0xc89aff], count: 4, speed: [30, 90], lifespan: 220, scale: [0.8, 0] });
    }
  }

  /** 고리(도넛) 경고: 그 고리 안에 있으면 맞음 */
  warnRing(x: number, y: number, inner: number, outer: number, ms: number, color: number = BOSS_WARN.ground) {
    const w = outer - inner;
    const mid = (inner + outer) / 2;
    const c = this.scene.add.circle(x, y, mid).setStrokeStyle(w, color, 0.22).setDepth(954);
    const edge = this.scene.add.circle(x, y, outer).setStrokeStyle(2, color, 0.8).setDepth(954);
    // 55단계: 빠른 깜빡임 대신 천천히 진해짐
    this.scene.tweens.add({ targets: c, alpha: { from: 0.5, to: 1 }, duration: Math.max(150, ms) });
    this.scene.time.delayedCall(ms, () => {
      c.destroy();
      edge.destroy();
    });
  }

  /** 55단계 부채꼴 탄 예고: 쏠 방향마다 노란 줄 + 부채꼴 가장자리 */
  warnFan(x: number, y: number, dx: number, dy: number, spreadDeg: number, length: number, count: number, ms: number, color: number = BOSS_WARN.volley) {
    const g = this.scene.add.graphics().setDepth(954);
    const base = Math.atan2(dy, dx);
    const spread = (spreadDeg * Math.PI) / 180;
    g.fillStyle(color, 0.12);
    g.slice(x, y, length, base - spread / 2, base + spread / 2, false).fillPath();
    g.lineStyle(2, color, 0.75);
    const n = Math.max(1, count);
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? base : base - spread / 2 + (spread * i) / (n - 1);
      g.lineBetween(x, y, x + Math.cos(a) * length, y + Math.sin(a) * length);
    }
    g.setAlpha(0.5);
    this.scene.tweens.add({ targets: g, alpha: 1, duration: Math.max(150, ms) });
    this.scene.time.delayedCall(ms + 900, () => g.destroy());
  }

  /** 55단계 장판 예고: 보스 둘레 바닥 전체 노랑 + 안전지대는 연두 원 (그 안으로 피함) */
  warnZones(x: number, y: number, radius: number, safe: { x: number; y: number }[], safeRadius: number, ms: number) {
    const area = this.scene.add.circle(x, y, radius).setFillStyle(BOSS_WARN.ground, 0.16).setStrokeStyle(3, BOSS_WARN.ground, 0.85).setDepth(953);
    const fill = this.scene.add.circle(x, y, radius).setFillStyle(BOSS_WARN.ground, 0.18).setDepth(953).setScale(0);
    this.scene.tweens.add({ targets: fill, scale: 1, duration: ms, ease: "Linear" });
    const marks: Phaser.GameObjects.GameObject[] = [area, fill];
    for (const sp of safe) {
      marks.push(this.scene.add.circle(sp.x, sp.y, safeRadius).setFillStyle(0x0b2a14, 0.55).setStrokeStyle(4, BOSS_WARN.safe, 1).setDepth(954));
      marks.push(
        this.scene.add
          .text(sp.x, sp.y, "안전", { fontSize: "14px", fontStyle: "bold", color: "#c8ffd8", stroke: "#000000", strokeThickness: 3 })
          .setOrigin(0.5)
          .setDepth(955),
      );
    }
    this.scene.time.delayedCall(ms, () => marks.forEach((o) => o.destroy()));
  }

  /** 55단계 틈이 있는 원형 탄막 예고: 둘레 고리 + 틈 쪽에 연두 화살표 */
  warnGap(x: number, y: number, angle: number, gapFrac: number, ms: number) {
    const g = this.scene.add.graphics().setDepth(954);
    const r = 120;
    g.lineStyle(10, BOSS_WARN.volley, 0.45);
    const half = Math.PI * gapFrac;
    g.beginPath();
    g.arc(x, y, r, angle + half, angle - half + Math.PI * 2, false);
    g.strokePath();
    g.lineStyle(4, BOSS_WARN.safe, 0.95);
    g.beginPath();
    g.arc(x, y, r, angle - half, angle + half, false);
    g.strokePath();
    this.scene.time.delayedCall(ms + 600, () => g.destroy());
  }

  /** 보스 공격 경고: 노란 원이 차오르다가 터짐 (45-2단계: 빨간색 대신 노랑 · 보라) */
  warnCircle(x: number, y: number, radius: number, ms: number, color: number = BOSS_WARN.ground) {
    const outline = this.scene.add.circle(x, y, radius).setStrokeStyle(2, color, 0.9).setFillStyle(color, 0.12).setDepth(954);
    const fill = this.scene.add.circle(x, y, radius).setFillStyle(color, 0.28).setDepth(954).setScale(0);
    this.scene.tweens.add({ targets: fill, scale: 1, duration: ms, ease: "Linear" });
    this.scene.time.delayedCall(ms, () => {
      outline.destroy();
      fill.destroy();
    });
  }

  /** 돌진 경고: 진행 방향의 노란 띠 */
  warnLine(x: number, y: number, dx: number, dy: number, length: number, width: number, ms: number, color: number = BOSS_WARN.ground) {
    const r = this.scene.add
      .rectangle(x, y, length, width, color, 0.22)
      .setOrigin(0, 0.5)
      .setStrokeStyle(2, color, 0.8)
      .setRotation(Math.atan2(dy, dx))
      .setDepth(954);
    // 55단계: 빠른 깜빡임 대신 천천히 진해짐
    this.scene.tweens.add({ targets: r, alpha: { from: 0.5, to: 1 }, duration: Math.max(150, ms) });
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
        this.ring(x, y, radius * 0.6, 0xb8e0ff, 2, 80);
        break;
      case "rainbow_rush":
        // 61단계 유니콘 무지개 질주: 무지개 물결 두 겹
        this.ring(x, y, radius, 0xffd6f0, 3);
        this.ring(x, y, radius * 0.7, 0xc8f0ff, 2, 90);
        this.ring(x, y, radius * 0.45, 0xfff2b0, 2, 180);
        break;
      case "sparkle_shield":
        // 61단계 유니콘 반짝 방패: 하늘색 방패 반짝
        this.ring(x, y, radius, 0xc8f0ff, 3);
        this.sparkles(x, y, radius * 0.7, 0xc8f0ff, "💠");
        break;
      case "wind_step":
        // 61단계 채집가 바람걸음: 연두 바람 한 겹
        this.ring(x, y, 70, 0xd8f5c8, 2);
        break;
      case "bounty_hands":
        // 61단계 채집가 풍요의 손: 금빛 들판 물결
        this.ring(x, y, 120, 0xfff2b0, 3);
        this.ring(x, y, 80, 0xd8f5c8, 2, 90);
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
      case "giant_rage":
        // 61단계 거인의 분노: 금빛 · 연하늘 물결 (천천히)
        this.ring(x, y, radius, 0xfff2b0, 3);
        this.ring(x, y, radius * 0.7, 0xc8e8ff, 2, 120);
        break;
      case "thorn_roar":
        // 36단계: 가시 함성 — 61단계: 부드러운 색 (연보라 · 연노랑) 물결이 두 번 퍼지고 🦔 가 톡톡
        this.ring(x, y, radius, 0xd8c8ff, 3);
        this.ring(x, y, radius * 0.55, 0xfff2b0, 2, 120);
        this.sparkles(x, y, radius * 0.7, 0xd8c8ff, "🦔");
        break;
      case "moon_jump":
        // 39단계 보름달 점프: 내려앉은 자리에 보름달빛 물결 + 별가루
        this.ring(x, y, radius, 0xfff2b0, 3);
        this.ring(x, y, radius * 0.55, 0xc8d8ff, 2, 90);
        this.burst(x, y, { texture: "spark", tint: [0xfff2b0, 0xffffff, 0xc8d8ff], count: 18, speed: [50, 170], lifespan: 600, scale: [1.3, 0] });
        break;
      case "star_rain":
        // 13-B: 별똥별 비 — 하늘에서 별똥별이 우수수
        this.ring(x, y, radius, 0xffe9a0, 3);
        this.ring(x, y, radius * 0.6, 0xffc8e8, 2, 100);
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * radius;
          const tx = x + Math.cos(a) * r;
          const ty = y + Math.sin(a) * r * 0.8;
          this.scene.time.delayedCall(i * 55, () => this.starFall(tx, ty));
        }
        break;
    }
  }

  /**
   * 41단계 상자 고양이 "차원 발 내려찍기": 고른 자리에 그림자가 delayMs 동안 커진 뒤,
   * 화면 위에서 거대한 3D 고양이 발(stomp_paw, LINEAR)이 내려와 "쿵". onLand(보였나) 는 착지 순간
   */
  pawStomp(x: number, y: number, radius: number, delayMs: number, visible: boolean, onLand: (visible: boolean) => void) {
    const shown = visible && !this.cull(this.inView(x, y, VIEW_MARGIN + radius));
    if (!shown) {
      this.scene.time.delayedCall(delayMs, () => onLand(false));
      return;
    }
    const shadow = this.scene.add.ellipse(x, y, radius * 2, radius * 1.1, 0x241a30, 0.5).setDepth(5).setScale(0.12).setAlpha(0.15);
    this.scene.tweens.add({ targets: shadow, scale: 1, alpha: 0.55, duration: delayMs, ease: "Quad.In" });
    const fall = Math.min(220, delayMs * 0.35);
    const scale = (radius * 2.1) / 256;
    const paw = this.scene.add.image(x, y - 560, "stomp_paw").setOrigin(0.5, 0.86).setScale(scale).setDepth(958).setAlpha(0.98);
    this.scene.tweens.add({
      targets: paw,
      y,
      delay: delayMs - fall,
      duration: fall,
      ease: "Quad.In",
      onComplete: () => {
        onLand(true);
        this.ring(x, y, radius, 0xfff2d8, 4);
        this.ring(x, y, radius * 0.6, 0xd8b890, 3, 60);
        this.burst(x, y, { texture: "puff", tint: [0xf2e6d8, 0xffffff, 0xd8c8b0], count: 16, speed: [60, radius * 2.2], lifespan: 600, scale: [1.4, 2.2] });
        // 꾹 눌렀다가 다시 하늘로 (차원 너머로 돌아감)
        this.scene.tweens.chain({
          targets: paw,
          tweens: [
            { scaleY: scale * 0.9, scaleX: scale * 1.06, duration: 90, yoyo: true },
            { y: y - 600, alpha: 0, delay: 260, duration: 380, ease: "Quad.In" },
          ],
          onComplete: () => paw.destroy(),
        });
        this.scene.tweens.add({ targets: shadow, alpha: 0, scale: 1.2, delay: 300, duration: 400, onComplete: () => shadow.destroy() });
      },
    });
  }

  /** 별똥별 하나: 비스듬히 떨어져 반짝 */
  private starFall(x: number, y: number) {
    if (!this.inView(x, y)) return;
    const star = this.scene.add.image(x - 90, y - 220, "spark").setDepth(956).setTint(0xfff2a8).setScale(1.6);
    this.scene.tweens.add({
      targets: star,
      x,
      y,
      duration: 340,
      ease: "Quad.In",
      onComplete: () => {
        star.destroy();
        this.burst(x, y, { texture: "spark", tint: [0xfff2a8, 0xffc8e8, 0xc8f0ff, 0xffffff], count: 8, speed: [40, 150], lifespan: 520, scale: [1.3, 0] });
      },
    });
  }

  ring(x: number, y: number, radius: number, color: number, width: number, delay = 0) {
    if (this.cull(this.inView(x, y, VIEW_MARGIN + radius))) return;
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
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    this.launch("frost_shard", x1, y1, x2, y2, Math.max(60, dist / 0.8), this.now, {
      end: () => this.burst(x2, y2, { texture: "spark", tint: [0x9ad8ff, 0xffffff], count: 6, speed: [30, 100], lifespan: 380, scale: [1, 0] }),
    });
  }

  /** 화염 포탑: 주변으로 불길이 퍼짐 */
  flame(x: number, y: number, range: number) {
    if (this.cull(this.inView(x, y, VIEW_MARGIN + range))) return;
    this.burst(x, y - 10, { tint: [0xff6a00, 0xffc21a, 0xff3b30], count: 18, speed: [range * 1.2, range * 2.2], lifespan: 420, scale: [1.6, 0.2] });
    const c = this.scene.add.circle(x, y, range).setFillStyle(0xff6a00, 0.1).setStrokeStyle(2, 0xff8a2a, 0.35).setDepth(4);
    this.scene.tweens.add({ targets: c, alpha: 0, duration: 380, onComplete: () => c.destroy() });
  }

  /** 독 거미: 독 덩어리가 포물선으로 날아가 장판이 됨 */
  poison(x1: number, y1: number, x: number, y: number, radius: number, delayMs: number, durationMs: number, kind?: "venom" | "fire" | "ice") {
    // 62단계: 불 고리(주황) · 얼음 바닥(하늘색)은 같은 장판 그림에 색만
    if (kind === "fire" || kind === "ice") return this.floorPatch(x, y, radius, delayMs, durationMs, kind);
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

  /** 62단계: 불 고리 장판 · 얼음 바닥 (빨강 없이 — 불은 주황·금색) */
  private floorPatch(x: number, y: number, radius: number, delayMs: number, durationMs: number, kind: "fire" | "ice") {
    const fire = kind === "fire";
    const show = () => {
      const pool = this.scene.add.image(x, y, "poison_puddle").setDisplaySize(radius * 2.2, radius * 1.6).setDepth(4).setAlpha(fire ? 0.8 : 0.7).setTintFill(fire ? 0xffa030 : 0xbfe8ff);
      const shine = this.scene.add.image(x, y, "glow").setDisplaySize(radius * 2.4, radius * 1.8).setDepth(4).setAlpha(fire ? 0.5 : 0.35).setTint(fire ? 0xffd24a : 0xffffff).setBlendMode(Phaser.BlendModes.ADD);
      if (!fire) {
        const rim = this.scene.add.ellipse(x, y, radius * 2, radius * 1.4).setStrokeStyle(2, 0xe8fbff, 0.9).setDepth(4);
        this.scene.time.delayedCall(durationMs, () => rim.destroy());
      }
      const sparks = fire
        ? this.scene.time.addEvent({
          delay: 300,
          repeat: Math.floor(durationMs / 300),
          callback: () => this.burst(x + (Math.random() - 0.5) * radius, y + (Math.random() - 0.5) * radius * 0.6, { tint: [0xffd24a, 0xffa030], count: 1, speed: [20, 50], lifespan: 500, scale: [1, 0], angle: [250, 290] }),
        })
        : undefined;
      this.scene.tweens.add({ targets: shine, alpha: (fire ? 0.5 : 0.35) * 0.5, duration: 900, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.scene.time.delayedCall(durationMs, () => {
        sparks?.remove();
        this.scene.tweens.killTweensOf(shine);
        this.scene.tweens.add({ targets: [pool, shine], alpha: 0, duration: 400, onComplete: () => (pool.destroy(), shine.destroy()) });
      });
    };
    if (delayMs <= 0) show();
    else this.scene.time.delayedCall(delayMs, show);
  }

  /** 62단계 덩굴 채찍: 보스에서 뻗는 초록 덩굴 (잠깐 남았다 사라짐) */
  vineLash(x1: number, y1: number, x2: number, y2: number, width: number) {
    this.flash(
      450,
      (g) => {
        g.lineStyle(width * 0.7, 0x2f6a2a, 0.55).lineBetween(x1, y1, x2, y2);
        g.lineStyle(width * 0.35, 0x7fd06a, 0.95).lineBetween(x1, y1, x2, y2);
      },
      this.now,
    );
    const n = 5;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.burst(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, { tint: [0x9fe07a, 0xd8ffb0], count: 2, speed: [20, 70], lifespan: 400, scale: [1, 0] });
    }
  }

  /** 치유 주술사: 초록 고리 + 회복된 몬스터 위 + 표시 */
  monsterHeal(x: number, y: number, radius: number, healed: { x: number; y: number }[]) {
    this.ring(x, y, radius, 0x5cff8a, 3);
    for (const h of healed) this.burst(h.x, h.y, { tint: [0x5cff8a, 0xb0ffc8], count: 4, speed: [20, 60], lifespan: 500, scale: [1, 0], angle: [240, 300] });
  }

  /** 수리 로봇: 노란 빔 + 불꽃 */
  repairBeam(x1: number, y1: number, x2: number, y2: number) {
    if (this.cull(this.pathInView(x1, y1, x2, y2))) return;
    this.flash(
      400,
      (g) => {
        g.lineStyle(5, 0x7ee0ff, 0.3).lineBetween(x1, y1, x2, y2);
        g.lineStyle(2, 0xe8fbff, 0.9).lineBetween(x1, y1, x2, y2);
      },
      this.now,
    );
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

  /** 17단계: 유니콘 오라 가장자리/안쪽에서 반짝이는 무지개빛 알갱이 */
  auraGlitter(x: number, y: number, radius: number) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * radius;
    this.burst(x + Math.cos(a) * d, y + Math.sin(a) * d, {
      texture: "spark",
      tint: [0xff9ad5, 0xfff2a8, 0x9ae8ff, 0xc8a8ff, 0xa8ffc8],
      count: 1,
      speed: [4, 18],
      lifespan: 900,
      scale: [1.0, 0],
    });
  }

  /**
   * 65단계: 보스 구역에 고급 자원이 반짝이며 솟아남 — 자리마다 차례로 (staggerMs) 위로 솟는 빛줄기 + 반짝이
   * 빨강·빠른 깜빡임 없음 · 부드러운 화면이면 반짝이 수를 줄이고 더 옅게
   */
  zoneBloom(nodes: { kind: string; x: number; y: number }[], staggerMs: number, bloomMs: number, soft: boolean) {
    const tintOf = (k: string) => (k === "gold_vein" ? [0xffe08a, 0xfff6c8] : k === "crystal_node" ? [0x9ae8ff, 0xe0f8ff] : k === "copper_vein" ? [0xf2b27a, 0xffe2c4] : [0xc8f0a8, 0xffffff]);
    nodes.forEach((n, i) => {
      this.scene.time.delayedCall(i * staggerMs, () => {
        if (!this.inView(n.x, n.y)) return;
        const tint = tintOf(n.kind);
        // 위로 솟는 빛줄기 (아래에서 위로 늘어났다가 사라짐)
        const g = this.scene.add.graphics().setDepth(956).setBlendMode(Phaser.BlendModes.ADD);
        g.fillStyle(tint[0], soft ? 0.25 : 0.45).fillRect(-5, -60, 10, 60);
        g.fillStyle(tint[1], soft ? 0.2 : 0.35).fillEllipse(0, 0, 34, 12);
        g.setPosition(n.x, n.y).setScale(1, 0.1);
        this.scene.tweens.add({ targets: g, scaleY: 1, duration: bloomMs * 0.45, ease: "Sine.easeOut" });
        this.scene.tweens.add({ targets: g, alpha: 0, delay: bloomMs * 0.45, duration: bloomMs * 0.55, onComplete: () => g.destroy() });
        this.burst(n.x, n.y, { texture: "spark", tint, count: soft ? 4 : 10, speed: [40, 120], angle: [240, 300], lifespan: bloomMs, scale: [1.2, 0], gravityY: -40 });
      });
    });
  }

  /** 17단계: 오라로 회복받은 동료 머리 위 작은 하트 */
  auraHeart(x: number, y: number) {
    const t = this.scene.add
      .text(x, y, "\u2665", { fontSize: "16px", color: "#ff6fa8", stroke: "#fff", strokeThickness: 2 })
      .setOrigin(0.5)
      .setDepth(957);
    this.scene.tweens.add({ targets: t, y: y - 22, alpha: 0, duration: 900, ease: "Sine.easeOut", onComplete: () => t.destroy() });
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
