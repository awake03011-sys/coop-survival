import Phaser from "phaser";
import { PLAYER_MAX_HP, PLAYER_RADIUS } from "../../../shared/src/constants";
import { PLAYER_COLORS } from "../config";
import { Interpolator } from "../net/Interpolator";
import { HealthBar } from "./HealthBar";

/**
 * 플레이어 한 명의 화면 표시.
 * - 다른 플레이어: 서버 위치를 보간해서 그림
 * - 내 플레이어: 예측 위치를 GameScene 이 직접 넣어줌 (setDisplayPosition)
 */
export class PlayerView {
  readonly container: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Image;
  private ring?: Phaser.GameObjects.Image;
  private eye: Phaser.GameObjects.Image;
  private label: Phaser.GameObjects.Text;
  /** 이름 옆 작은 환생 레벨 */
  private levelText: Phaser.GameObjects.Text;
  private maxHp = PLAYER_MAX_HP;
  /** 직업 아이콘 (이름 앞) */
  private classIcon = "";
  private hp = PLAYER_MAX_HP;
  private bar: HealthBar;
  private interp: Interpolator;
  readonly facing = new Phaser.Math.Vector2(0, 1);
  private ghost = false;
  private readonly fillColor: number;
  /** 밤의 보호막 (파란 방울) / 버프 깃발 (붉은 기운) / 독 (초록) */
  private bubble: Phaser.GameObjects.Arc;
  private buffAura: Phaser.GameObjects.Image;
  private poisoned = false;

  constructor(
    private scene: Phaser.Scene,
    x: number,
    y: number,
    color: number,
    private name: string,
    readonly isLocal: boolean,
  ) {
    const fill = PLAYER_COLORS[color % PLAYER_COLORS.length];
    this.fillColor = fill;

    // 그림은 assets/textures.ts (player, player_ring, player_eye, shadow)
    const shadow = scene.add.image(0, PLAYER_RADIUS - 2, "shadow").setDisplaySize(PLAYER_RADIUS * 1.8, PLAYER_RADIUS * 0.7);
    this.body = scene.add.image(0, 0, "player").setTint(fill);
    if (isLocal) this.ring = scene.add.image(0, 0, "player_ring");
    this.eye = scene.add.image(0, PLAYER_RADIUS * 0.5, "player_eye");
    this.bar = new HealthBar(scene, 0, -PLAYER_RADIUS - 6, 28);
    this.bar.set(1);
    this.label = scene.add
      .text(0, -PLAYER_RADIUS - 11, isLocal ? `${name} (나)` : name, {
        fontSize: "12px",
        fontFamily: "sans-serif",
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);
    this.levelText = scene.add
      .text(0, -PLAYER_RADIUS - 12, "", {
        fontSize: "10px",
        fontFamily: "sans-serif",
        fontStyle: "bold",
        color: "#ffd34d",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0, 1);

    this.buffAura = scene.add.image(0, 0, "glow").setTint(0xff5040).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(PLAYER_RADIUS * 4.4, PLAYER_RADIUS * 4.4).setVisible(false);
    this.bubble = scene.add.circle(0, 0, PLAYER_RADIUS + 6).setFillStyle(0x7fd0ff, 0.12).setStrokeStyle(2, 0x9ad8ff, 0.85).setVisible(false);
    scene.tweens.add({ targets: this.buffAura, alpha: { from: 0.55, to: 0.9 }, duration: 500, yoyo: true, repeat: -1 });
    this.container = scene.add.container(x, y, [this.buffAura, shadow, this.body, this.bubble, ...(this.ring ? [this.ring] : []), this.eye, ...this.bar.objects, this.label, this.levelText]);
    this.interp = new Interpolator(x, y);
    this.updateDepth();
  }

  /** 서버에서 새 위치가 도착했을 때 호출 (원격 플레이어용) */
  pushSnapshot(x: number, y: number) {
    this.interp.push(x, y);
  }

  /** 원격 플레이어: 스냅샷 보간 */
  updateRemote() {
    const prevX = this.container.x;
    const prevY = this.container.y;
    const pos = this.interp.sample();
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

  private labelText() {
    return `${this.classIcon ? this.classIcon + " " : ""}${this.name}${this.isLocal ? " (나)" : ""}`;
  }

  /** 직업 아이콘 */
  setClass(icon: string) {
    this.classIcon = icon;
    if (!this.ghost) this.label.setText(this.labelText());
    this.layoutLabel();
  }

  /** 환생 능력치 레벨 합계 (0 이면 표시 안 함) */
  setLevel(level: number) {
    this.levelText.setText(level > 0 ? `Lv.${level}` : "");
    this.layoutLabel();
  }

  setMaxHp(maxHp: number) {
    this.maxHp = Math.max(1, maxHp);
    if (!this.ghost) this.bar.set(this.hp / this.maxHp, true);
  }

  setHp(hp: number, prevHp?: number) {
    this.hp = hp;
    this.bar.set(hp / this.maxHp, !this.ghost);
    if (prevHp !== undefined && hp < prevHp && !this.ghost) {
      // 맞으면 빨갛게 번쩍
      this.body.setTintFill(0xffffff);
      this.scene.time.delayedCall(80, () => this.refreshTint());
    }
  }

  /** 밤의 보호막 남은 양 (0 이면 숨김) */
  setShield(shield: number) {
    this.bubble.setVisible(shield > 0 && !this.ghost);
    this.bubble.setStrokeStyle(2, 0x9ad8ff, Math.min(1, 0.4 + shield / 40));
  }

  setBuffed(buffed: boolean) {
    this.buffAura.setVisible(buffed && !this.ghost);
  }

  setPoisoned(poisoned: boolean) {
    this.poisoned = poisoned;
    this.refreshTint();
  }

  /** 9단계: 서리 수호자에게 맞아 느려짐 (파랗게) */
  private chilled = false;
  setChilled(chilled: boolean) {
    this.chilled = chilled;
    this.refreshTint();
  }

  private refreshTint() {
    this.body.setTint(this.chilled ? 0x9ad8ff : this.poisoned ? 0x8adf5a : this.fillColor);
  }

  /** 유령 상태: 반투명, 장애물 통과 */
  setGhost(ghost: boolean) {
    this.ghost = ghost;
    if (ghost) {
      this.container.setAlpha(0.45);
      this.ring?.setAlpha(0.6);
      this.label.setText(`👻 ${this.name}${this.isLocal ? " (나)" : ""}`);
      this.bar.set(0, false);
    } else {
      this.container.setAlpha(1);
      this.ring?.setAlpha(1);
      this.label.setText(this.labelText());
    }
    this.layoutLabel();
  }

  /** 이름 + 레벨을 한 줄 가운데 정렬 */
  private layoutLabel() {
    const gap = this.levelText.text ? 3 : 0;
    const total = this.label.width + gap + this.levelText.width;
    this.label.setX(-total / 2 + this.label.width / 2);
    this.levelText.setX(-total / 2 + this.label.width + gap);
  }

  get isGhost() {
    return this.ghost;
  }

  /** 공격 모션: (ax, ay) 방향으로 호 이펙트 */
  swing(ax = this.facing.x, ay = this.facing.y) {
    if (ax !== 0 || ay !== 0) this.setFacing(ax, ay);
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
    this.container.setDepth(this.ghost ? 800 : 10 + this.container.y / 10000 + 0.00001);
  }
}
