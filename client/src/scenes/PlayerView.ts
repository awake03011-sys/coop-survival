import Phaser from "phaser";
import { INTERPOLATION_DELAY_MS, PLAYER_COLORS, PLAYER_RADIUS } from "../config";

type Snapshot = { t: number; x: number; y: number };

const MAX_SNAPSHOTS = 30;
const LOCAL_SMOOTHING = 18; // 클수록 서버 위치를 빨리 따라감

/**
 * 플레이어 한 명의 화면 표시.
 * 서버가 보내준 위치를 스냅샷으로 쌓아두고, 그 사이를 보간해서 부드럽게 그린다.
 */
export class PlayerView {
  readonly container: Phaser.GameObjects.Container;
  private eye: Phaser.GameObjects.Arc;
  private snapshots: Snapshot[] = [];
  private facing = new Phaser.Math.Vector2(0, 1);

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    color: number,
    name: string,
    private readonly isLocal: boolean,
  ) {
    const fill = PLAYER_COLORS[color % PLAYER_COLORS.length];

    const shadow = scene.add.ellipse(0, PLAYER_RADIUS - 2, PLAYER_RADIUS * 1.8, PLAYER_RADIUS * 0.7, 0x000000, 0.25);
    const body = scene.add.circle(0, 0, PLAYER_RADIUS, fill).setStrokeStyle(3, isLocal ? 0xffffff : 0x222222);
    this.eye = scene.add.circle(0, PLAYER_RADIUS * 0.5, 4, 0xffffff).setStrokeStyle(1.5, 0x222222);
    const label = scene.add
      .text(0, -PLAYER_RADIUS - 6, isLocal ? `${name} (나)` : name, {
        fontSize: "12px",
        fontFamily: "sans-serif",
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);

    this.container = scene.add.container(x, y, [shadow, body, this.eye, label]).setDepth(10);
    this.pushSnapshot(x, y);
  }

  /** 서버에서 새 위치가 도착했을 때 호출 */
  pushSnapshot(x: number, y: number) {
    this.snapshots.push({ t: performance.now(), x, y });
    if (this.snapshots.length > MAX_SNAPSHOTS) this.snapshots.shift();
  }

  update(deltaMs: number) {
    const prevX = this.container.x;
    const prevY = this.container.y;

    if (this.isLocal) {
      // 내 캐릭터: 최신 서버 위치로 빠르게 수렴 (지연을 최소화)
      const latest = this.snapshots[this.snapshots.length - 1];
      const k = 1 - Math.exp((-LOCAL_SMOOTHING * deltaMs) / 1000);
      this.container.x += (latest.x - this.container.x) * k;
      this.container.y += (latest.y - this.container.y) * k;
    } else {
      // 다른 플레이어: 약간 과거 시점을 두 스냅샷 사이에서 선형 보간
      const pos = this.sample(performance.now() - INTERPOLATION_DELAY_MS);
      this.container.setPosition(pos.x, pos.y);
    }

    this.container.setDepth(10 + this.container.y / 10000);
    this.updateFacing(this.container.x - prevX, this.container.y - prevY);
  }

  destroy() {
    this.container.destroy();
  }

  private sample(renderTime: number): { x: number; y: number } {
    const s = this.snapshots;
    if (s.length === 1 || renderTime <= s[0].t) return s[0];

    for (let i = s.length - 1; i > 0; i--) {
      const a = s[i - 1];
      const b = s[i];
      if (renderTime >= a.t && renderTime <= b.t) {
        // 오래된 스냅샷 정리
        if (i > 2) s.splice(0, i - 2);
        const span = b.t - a.t || 1;
        const alpha = (renderTime - a.t) / span;
        return { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha };
      }
    }
    return s[s.length - 1];
  }

  private updateFacing(dx: number, dy: number) {
    if (Math.hypot(dx, dy) < 0.2) return;
    this.facing.set(dx, dy).normalize();
    this.eye.setPosition(this.facing.x * PLAYER_RADIUS * 0.55, this.facing.y * PLAYER_RADIUS * 0.55);
  }
}
