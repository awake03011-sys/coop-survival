import Phaser from "phaser";
import { Interpolator } from "../net/Interpolator";
import { animKey, petSprite } from "../assets/sprites";

/**
 * 15단계: 펫 한 마리의 화면 표시 — 서버 위치를 보간, 움직이면 걷기, 능력을 쓰면 공격 그림.
 * 그림은 왼쪽을 봄 → 오른쪽으로 갈 때 뒤집기.
 */
export class PetView {
  readonly container: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Sprite;
  private interp: Interpolator;
  private spec;
  private facingRight = false;
  private movingUntil = 0;
  private actionUntil = 0;

  constructor(
    private scene: Phaser.Scene,
    readonly kind: string,
    x: number,
    y: number,
  ) {
    this.spec = petSprite(kind);
    const shadow = scene.add.image(0, 4, "shadow").setDisplaySize(18, 7);
    this.body = scene.add.sprite(0, 0, animKey(this.spec.base, "walk"), 0).setOrigin(0.5, this.spec.originY).setScale(this.spec.scale);
    this.container = scene.add.container(x, y, [shadow, this.body]);
    this.interp = new Interpolator(x, y);
    // 처음 나타날 때 통통
    this.body.setScale(0.1);
    scene.tweens.add({ targets: this.body, scale: this.spec.scale, duration: 350, ease: "Back.Out" });
  }

  pushSnapshot(x: number, y: number) {
    this.interp.push(x, y);
  }

  update() {
    const prevX = this.container.x;
    const prevY = this.container.y;
    const pos = this.interp.sample();
    this.container.setPosition(pos.x, pos.y);
    this.container.setDepth(pos.y - 1);
    const dx = pos.x - prevX;
    const now = this.scene.time.now;
    if (Math.hypot(dx, pos.y - prevY) > 0.2) this.movingUntil = now + 120;
    if (Math.abs(dx) > 0.1) this.facingRight = dx > 0;
    this.body.setFlipX(this.facingRight);
    if (now < this.actionUntil) return;
    if (now < this.movingUntil || this.kind === "pet_bat" || this.kind === "pet_cloud") this.body.anims.play(animKey(this.spec.base, "walk"), true);
    else {
      this.body.anims.stop();
      this.body.setTexture(animKey(this.spec.base, "walk"), 0);
    }
  }

  /** 능력 (몸통박치기 · 도토리 줍기): 공격 그림 + 그쪽을 봄 */
  act(tx?: number, ty?: number) {
    if (tx !== undefined && Math.abs(tx - this.container.x) > 2) this.facingRight = tx > this.container.x;
    this.body.setFlipX(this.facingRight);
    this.actionUntil = this.scene.time.now + 280;
    this.body.anims.play(animKey(this.spec.base, "attack"));
    if (tx !== undefined && ty !== undefined) {
      // 몸통박치기: 적 쪽으로 콩
      const ox = (tx - this.container.x) * 0.35;
      const oy = (ty - this.container.y) * 0.35;
      this.scene.tweens.add({ targets: this.body, x: ox, y: oy, duration: 110, yoyo: true });
    }
  }

  /** 18단계 펫 쿠키: 기분 좋음 (머리 위 하트가 둥실) */
  private heart?: Phaser.GameObjects.Text;
  setHappy(on: boolean) {
    if (on && !this.heart) {
      this.heart = this.scene.add.text(0, -26, "💕", { fontSize: "13px" }).setOrigin(0.5);
      this.container.add(this.heart);
      this.scene.tweens.add({ targets: this.heart, y: -32, duration: 500, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    } else if (!on && this.heart) {
      this.heart.destroy();
      this.heart = undefined;
    }
  }

  get spriteKey() {
    return this.spec.base;
  }

  destroy() {
    this.container.destroy();
  }
}
