import Phaser from "phaser";
import { PLAYER_RADIUS } from "../../../shared/src/constants";
import { INTERPOLATION_DELAY_MS, PLAYER_COLORS } from "../config";

type Snapshot = { t: number; x: number; y: number };

const MAX_SNAPSHOTS = 30;

/**
 * 플레이어 한 명의 화면 표시.
 * - 다른 플레이어: 서버 위치를 스냅샷으로 쌓아두고 약간 과거 시점을 보간해서 그림
 * - 내 플레이어: 예측 위치를 GameScene 이 직접 넣어줌 (setDisplayPosition)
 */
export class PlayerView {
  readonly container: Phaser.GameObjects.Container;
  private eye: Phaser.GameObjects.Arc;
  private snapshots: Snapshot[] = [];
  readonly facing = new Phaser.Math.Vector2(0, 1);

  constructor(
    private scene: Phaser.Scene,
    x: number,
    y: number,
    color: number,
    name: string,
    readonly isLocal: boolean,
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

    this.container = scene.add.container(x, y, [shadow, body, this.eye, label]);
    this.pushSnapshot(x, y);
    this.updateDepth();
  }

  /** 서버에서 새 위치가 도착했을 때 호출 (원격 플레이어용) */
  pushSnapshot(x: number, y: number) {
    this.snapshots.push({ t: performance.now(), x, y });
    if (this.snapshots.length > MAX_SNAPSHOTS) this.snapshots.shift();
  }

  /** 원격 플레이어: 스냅샷 보간 */
  updateRemote() {
    const prevX = this.container.x;
    const prevY = this.container.y;
    const pos = this.sample(performance.now() - INTERPOLATION_DELAY_MS);
    this.container.setPosition(pos.x, pos.y);
    this.updateDepth();
    const dx = pos.x - prevX;
    const dy = pos.y - prevY;
    if (Math.hypot(dx, dy) > 0.2) this.setFacing(dx, dy);
  }

  /** 내 플레이어: 예측 위치로 바로 이동 */
  setDisplayPosition(x: number, y: number) {
    this.container.setPosition(x, y);
    this.updateDepth();
  }

  setFacing(dx: number, dy: number) {
    if (dx === 0 && dy === 0) return;
    this.facing.set(dx, dy).normalize();
    this.eye.setPosition(this.facing.x * PLAYER_RADIUS * 0.55, this.facing.y * PLAYER_RADIUS * 0.55);
  }

  /** 공격 모션: 바라보는 방향으로 호 이펙트 */
  swing() {
    const angle = Math.atan2(this.facing.y, this.facing.x);
    const fx = this.scene.add
      .image(this.container.x + this.facing.x * 14, this.container.y + this.facing.y * 14, "swing")
      .setRotation(angle)
      .setDepth(this.container.depth + 0.001)
      .setScale(0.6);
    this.scene.tweens.add({
      targets: fx,
      scale: 1.1,
      alpha: 0,
      rotation: angle + 0.6,
      duration: 180,
      onComplete: () => fx.destroy(),
    });
  }

  destroy() {
    this.container.destroy();
  }

  private updateDepth() {
    this.container.setDepth(10 + this.container.y / 10000 + 0.00001);
  }

  private sample(renderTime: number): { x: number; y: number } {
    const s = this.snapshots;
    if (s.length === 1 || renderTime <= s[0].t) return s[0];

    for (let i = s.length - 1; i > 0; i--) {
      const a = s[i - 1];
      const b = s[i];
      if (renderTime >= a.t && renderTime <= b.t) {
        if (i > 2) s.splice(0, i - 2); // 오래된 스냅샷 정리
        const span = b.t - a.t || 1;
        const alpha = (renderTime - a.t) / span;
        return { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha };
      }
    }
    return s[s.length - 1];
  }
}
