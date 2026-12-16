import Phaser from "phaser";
import { isSoftScreen } from "../settings";
import { PAINT_FRAME } from "../../../shared/src/data/painter";
import type { InspireEvent } from "../../../shared/src/messages";
import type { Effects } from "./Effects";

/**
 * 42단계 히든 캐릭터 3 "숨은 화가" — 화면 효과 모음.
 * 빨간색은 쓰지 않음 (파스텔 무지개: 노랑 · 연두 · 하늘 · 보라 · 분홍).
 */
export const PASTEL = [0xffe27a, 0xb6f09a, 0x8fe0ff, 0xb9a6ff, 0xffb3e6, 0xfff2b0];

export class PainterFx {
  /** 액자 테두리 (화가마다 점선 무지개 네모) */
  private frame: Phaser.GameObjects.Graphics;
  /** 연필 스케치 세상이 끝나는 시각 (performance.now) */
  private sketchUntil = 0;
  private sketchTimer?: number;

  constructor(private scene: Phaser.Scene, private effects: Effects) {
    this.frame = scene.add.graphics().setDepth(9);
  }

  /** 프레임마다: 화가들 몸 주변 액자 (점선이 천천히 돌아감) */
  update(time: number, painters: { x: number; y: number }[]) {
    const g = this.frame;
    g.clear();
    if (painters.length === 0) return;
    const h = PAINT_FRAME.half;
    const dash = 14;
    const gap = 8;
    const per = dash + gap;
    const shift = (time / 40) % per;
    for (const p of painters) {
      // 안쪽은 아주 옅은 물감 색
      g.fillStyle(0xfff6ff, 0.06).fillRect(p.x - h, p.y - h, h * 2, h * 2);
      const side = h * 2;
      const total = side * 4;
      let i = 0;
      for (let s = -shift; s < total; s += per, i++) {
        const a = Math.max(0, s);
        const b = Math.min(total, s + dash);
        if (b <= a) continue;
        g.lineStyle(4, PASTEL[i % PASTEL.length], 0.9);
        this.strokeAlong(g, p.x - h, p.y - h, side, a, b);
      }
    }
  }

  /** 네모 둘레를 따라 a~b 구간 선 (시계 방향, 꼭짓점을 넘으면 나눠 그림) */
  private strokeAlong(g: Phaser.GameObjects.Graphics, x0: number, y0: number, side: number, a: number, b: number) {
    const pt = (d: number) => {
      const k = Math.floor(d / side) % 4;
      const t = d - Math.floor(d / side) * side;
      if (k === 0) return { x: x0 + t, y: y0 };
      if (k === 1) return { x: x0 + side, y: y0 + t };
      if (k === 2) return { x: x0 + side - t, y: y0 + side };
      return { x: x0, y: y0 + side - t };
    };
    let d = a;
    while (d < b - 0.01) {
      const edgeEnd = (Math.floor(d / side) + 1) * side;
      const e = Math.min(b, edgeEnd);
      const p1 = pt(d);
      const p2 = pt(e - 0.001);
      g.lineBetween(p1.x, p1.y, p2.x, p2.y);
      d = e;
    }
  }

  /** 액자 안 적: 알록달록 물감 방울 */
  splash(x: number, y: number) {
    const c = PASTEL[Math.floor(Math.random() * PASTEL.length)];
    this.effects.burst(x, y - 10, { texture: "particle", tint: [c, PASTEL[(PASTEL.indexOf(c) + 2) % PASTEL.length]], count: 4, speed: [30, 90], lifespan: 450, scale: [0.9, 0.2], gravityY: 220, angle: [200, 340] });
  }

  /** 그림 소환: 무지개 붓 자국 (brush_stroke.png) 이 쓱 그려짐 */
  brush(x: number, y: number) {
    if (!this.scene.textures.exists("brush_stroke")) return;
    const img = this.scene.add.image(x, y - 20, "brush_stroke").setDepth(940).setScale(0, 1.6).setAlpha(0.95);
    this.scene.tweens.chain({
      targets: img,
      tweens: [
        { scaleX: 1.6, duration: 260, ease: "Quad.Out" },
        { alpha: 0, delay: 500, duration: 420, onComplete: () => img.destroy() },
      ],
    });
    this.effects.burst(x, y - 20, { texture: "spark", tint: PASTEL, count: 14, speed: [50, 150], lifespan: 600, scale: [1.1, 0] });
  }

  /** 그림이 물감처럼 녹아 사라짐 (아래로 흘러내리는 방울) */
  melt(x: number, y: number) {
    for (let i = 0; i < 10; i++) {
      const c = PASTEL[i % PASTEL.length];
      const d = this.scene.add.circle(x + (Math.random() - 0.5) * 60, y - 10 - Math.random() * 50, 3 + Math.random() * 4, c, 0.95).setDepth(12 + y / 10000);
      this.scene.tweens.add({ targets: d, y: y + 14 + Math.random() * 10, scaleY: 1.8, alpha: 0, duration: 700 + Math.random() * 500, ease: "Quad.In", onComplete: () => d.destroy() });
    }
    const puddle = this.scene.add.ellipse(x, y + 12, 10, 4, 0xb9a6ff, 0.5).setDepth(5);
    this.scene.tweens.add({ targets: puddle, displayWidth: 70, displayHeight: 18, alpha: 0, duration: 1400, ease: "Quad.Out", onComplete: () => puddle.destroy() });
  }

  /** 오늘의 영감: 화면 위 귀여운 이름표 (DOM) */
  banner(e: InspireEvent, painter: string) {
    let el = document.getElementById("inspire-banner");
    if (!el) {
      el = document.createElement("div");
      el.id = "inspire-banner";
      document.body.appendChild(el);
    }
    el.className = `ib-${e.group}`;
    el.innerHTML = "";
    const sub = document.createElement("div");
    sub.className = "ib-sub";
    sub.textContent = `💡 ${painter ? `${painter}의 ` : ""}오늘의 영감`;
    const main = document.createElement("div");
    main.className = "ib-main";
    main.textContent = `${e.icon} ${e.name}`;
    el.append(sub, main);
    el.dataset.id = e.id;
    // 다시 튀어나오게
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    window.clearTimeout(Number(el.dataset.t ?? 0));
    el.dataset.t = String(window.setTimeout(() => el!.classList.remove("show"), 2800));
  }

  /** 무지개 비 / 별사탕 비: 둘레에 떨어지는 방울·사탕 */
  rain(x: number, y: number, r: number, candy: boolean) {
    const n = candy ? 10 : 18;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * r;
      const tx = x + Math.cos(a) * d;
      const ty = y + Math.sin(a) * d * 0.6;
      const delay = Math.random() * 700;
      if (candy) {
        const t = this.scene.add.text(tx, ty - 160, Math.random() < 0.5 ? "🍬" : "⭐", { fontSize: "18px" }).setOrigin(0.5).setDepth(945).setAlpha(0);
        this.scene.tweens.add({ targets: t, y: ty, alpha: 1, angle: 180, delay, duration: 600, ease: "Quad.In", onComplete: () => this.scene.tweens.add({ targets: t, alpha: 0, duration: 300, onComplete: () => t.destroy() }) });
      } else {
        const c = PASTEL[i % PASTEL.length];
        const drop = this.scene.add.rectangle(tx, ty - 140, 3, 12, c, 0.9).setDepth(945).setAlpha(0);
        this.scene.tweens.add({ targets: drop, y: ty, alpha: 1, delay, duration: 450, ease: "Quad.In", onComplete: () => {
          drop.destroy();
          this.effects.burst(tx, ty, { texture: "particle", tint: [c], count: 3, speed: [20, 60], lifespan: 300, scale: [0.6, 0] });
        } });
      }
    }
  }

  /** 미끌미끌 물감 비: ms 동안 화면 안에 물감 빗방울 */
  slipRain(ms: number) {
    const end = this.scene.time.now + ms;
    const ev = this.scene.time.addEvent({
      delay: 120,
      loop: true,
      callback: () => {
        if (this.scene.time.now >= end) return ev.remove();
        const v = this.scene.cameras.main.worldView;
        for (let i = 0; i < 3; i++) {
          const x = v.x + Math.random() * v.width;
          const y = v.y + Math.random() * v.height;
          const c = PASTEL[Math.floor(Math.random() * PASTEL.length)];
          const d = this.scene.add.rectangle(x, y - 60, 2, 10, c, 0.7).setDepth(944);
          this.scene.tweens.add({ targets: d, y, alpha: 0.2, duration: 380, ease: "Quad.In", onComplete: () => d.destroy() });
        }
      },
    });
  }

  /** 커다란 고무 오리: 가로로 굴러감 (ms 동안, dir = 1 오른쪽) */
  duck(x: number, y: number, len: number, ms: number, dir: number) {
    const x0 = x - (dir * len) / 2;
    const x1 = x + (dir * len) / 2;
    const t = this.scene.add.text(x0, y, "🦆", { fontSize: "84px" }).setOrigin(0.5, 0.6).setDepth(946).setFlipX(dir < 0);
    this.scene.tweens.add({ targets: t, x: x1, duration: ms, ease: "Linear", onComplete: () => t.destroy() });
    this.scene.tweens.add({ targets: t, angle: dir * 360, duration: 700, repeat: Math.ceil(ms / 700) });
    this.scene.tweens.add({ targets: t, y: y - 18, duration: 180, yoyo: true, repeat: Math.ceil(ms / 360) });
  }

  /** 연필 스케치 세상: 화면을 흑백 연필 그림처럼 (ms 동안) */
  sketch(ms: number) {
    const canvas = this.scene.game.canvas;
    this.sketchUntil = Math.max(this.sketchUntil, performance.now() + ms);
    canvas.style.filter = isSoftScreen() ? "grayscale(0.85) contrast(1.05)" : "grayscale(1) contrast(1.2) brightness(1.06)";
    document.body.classList.add("sketch-world");
    window.clearTimeout(this.sketchTimer);
    this.sketchTimer = window.setTimeout(() => this.endSketch(), Math.max(0, this.sketchUntil - performance.now()));
  }

  private endSketch() {
    this.scene.game.canvas.style.filter = "";
    document.body.classList.remove("sketch-world");
  }

  get sketching() {
    return performance.now() < this.sketchUntil;
  }

  destroy() {
    window.clearTimeout(this.sketchTimer);
    this.endSketch();
    this.frame.destroy();
  }
}
