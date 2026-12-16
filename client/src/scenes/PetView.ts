import Phaser from "phaser";
import { Interpolator } from "../net/Interpolator";
import { animKey, petSprite } from "../assets/sprites";
import { PET_STAGES, PET_YARD, petStage } from "../../../shared/src/constants";

/**
 * 15단계: 펫 한 마리의 화면 표시 — 서버 위치를 보간, 움직이면 걷기, 능력을 쓰면 공격 그림.
 * 그림은 왼쪽을 봄 → 오른쪽으로 갈 때 뒤집기.
 * 19단계: 단계(아기·어린이·어른)마다 그림 · 머리 위 작은 이름 · 자람 축하 · 쉬는 펫은 펫 집 근처를 돌아다님
 */
export class PetView {
  readonly container: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Sprite;
  private label: Phaser.GameObjects.Text;
  private interp: Interpolator;
  private spec;
  private facingRight = false;
  private movingUntil = 0;
  private actionUntil = 0;
  kind: string;
  stage = "baby";
  /** 19단계 펫 마당: 쉬는 펫이면 돌아다니는 가운데 (서버 위치 대신) */
  private roam?: { x: number; y: number; tx: number; ty: number; waitUntil: number };

  constructor(
    private scene: Phaser.Scene,
    kind: string,
    x: number,
    y: number,
    lv = 1,
  ) {
    this.kind = kind;
    this.stage = petStage(lv).id;
    this.spec = petSprite(kind, this.stage, this.stageScale());
    const shadow = scene.add.image(0, 4, "shadow").setDisplaySize(18, 7);
    this.body = scene.add.sprite(0, 0, animKey(this.spec.base, "walk"), 0).setOrigin(0.5, this.spec.originY).setScale(this.spec.scale);
    this.label = scene.add
      .text(0, 7, "", { fontSize: "9px", fontStyle: "bold", color: "#ffe6f4", stroke: "#3a2040", strokeThickness: 3 })
      .setOrigin(0.5, 0)
      .setResolution(2);
    this.container = scene.add.container(x, y, [shadow, this.body, this.label]);
    this.interp = new Interpolator(x, y);
    // 처음 나타날 때 통통
    this.body.setScale(0.1);
    scene.tweens.add({ targets: this.body, scale: this.spec.scale, duration: 350, ease: "Back.Out" });
  }

  private stageScale() {
    return PET_STAGES.find((s) => s.id === this.stage)?.scale ?? 1;
  }

  /** 19단계: 종류 · 레벨이 바뀌면 그림 바꾸기 (자람 · 펫 바꾸기) */
  setLook(kind: string, lv: number) {
    const stage = petStage(lv).id;
    if (kind === this.kind && stage === this.stage) return;
    this.kind = kind;
    this.stage = stage;
    this.spec = petSprite(kind, stage, this.stageScale());
    this.body.setTexture(animKey(this.spec.base, "walk"), 0).setOrigin(0.5, this.spec.originY).setScale(this.spec.scale);
    if (this.heart) this.heart.setY(this.spec.top - 18);
  }

  /** 21단계: 환생 꾸미기 펫 장식 (머리 위 작은 그림) */
  private deco?: Phaser.GameObjects.Text;
  setDeco(icon: string) {
    if (!icon) {
      this.deco?.destroy();
      this.deco = undefined;
      return;
    }
    if (!this.deco) {
      this.deco = this.scene.add.text(0, 0, icon, { fontSize: "11px" }).setOrigin(0.5, 1).setResolution(2);
      this.container.add(this.deco);
    }
    this.deco.setText(icon).setY(this.spec.top - 2);
  }

  /** 발밑 작은 이름 (주인 이름표와 겹치지 않게) */
  setName(text: string) {
    this.label.setText(text);
  }

  get name() {
    return this.label.text;
  }

  /** 19단계: 자람 축하 — 반짝이 + 통통 커지기 */
  celebrate() {
    if (this.hidden) return;
    const { scene } = this;
    const x = this.container.x;
    const y = this.container.y - 14;
    const colors = [0xfff08a, 0xff9fd0, 0x9fe8ff, 0xc9a6ff, 0xffffff];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const star = scene.add.star(x, y, 4, 2, 5, colors[i % colors.length]).setDepth(this.container.depth + 1);
      scene.tweens.add({
        targets: star,
        x: x + Math.cos(a) * (36 + (i % 3) * 10),
        y: y + Math.sin(a) * (30 + (i % 3) * 8) - 10,
        angle: 180,
        alpha: 0,
        scale: 0.4,
        duration: 900 + (i % 4) * 120,
        ease: "Cubic.Out",
        onComplete: () => star.destroy(),
      });
    }
    const ring = scene.add.circle(x, y, 10).setStrokeStyle(3, 0xfff08a, 0.9).setDepth(this.container.depth + 1);
    scene.tweens.add({ targets: ring, radius: 46, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
    const s = this.spec.scale;
    this.body.setScale(s * 0.6);
    scene.tweens.add({ targets: this.body, scale: s, duration: 600, ease: "Elastic.Out" });
  }

  /** 19단계: 쓰다듬기 — 하트가 퐁퐁 */
  patted() {
    if (this.hidden) return;
    const { scene } = this;
    for (let i = 0; i < 3; i++) {
      const t = scene.add
        .text(this.container.x + (i - 1) * 10, this.container.y + this.spec.top, "💗", { fontSize: "12px" })
        .setOrigin(0.5)
        .setDepth(this.container.depth + 1);
      scene.tweens.add({ targets: t, y: t.y - 26 - i * 4, alpha: 0, delay: i * 90, duration: 800, onComplete: () => t.destroy() });
    }
    this.body.setScale(this.spec.scale * 1.12, this.spec.scale * 0.9);
    scene.tweens.add({ targets: this.body, scaleX: this.spec.scale, scaleY: this.spec.scale, duration: 300, ease: "Back.Out" });
  }

  /** 19단계 펫 마당: 쉬는 펫 (home 근처를 혼자 돌아다님) / undefined = 주인을 따라다님 */
  setResting(home: { x: number; y: number } | undefined) {
    // 쉬는 펫은 이름을 숨김 (여러 마리라 글자가 겹치지 않게, 이름은 펫 창에서)
    this.label.setVisible(!home);
    if (!home) {
      this.roam = undefined;
      return;
    }
    if (this.roam && this.roam.x === home.x && this.roam.y === home.y) return;
    const first = !this.roam;
    if (first) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * PET_YARD.roam * 0.9;
      this.container.setPosition(home.x + Math.cos(a) * r, home.y + Math.sin(a) * r * 0.35);
    }
    // 처음 목표 = 지금 자리 → 곧 가까운 곳을 골라 걸어감
    this.roam = { x: home.x, y: home.y, tx: this.container.x, ty: this.container.y, waitUntil: this.scene.time.now + Math.random() * 1500 };
  }

  get isResting() {
    return !!this.roam;
  }

  /** 44단계: 숨긴 펫 (주인이 숨김 · 설정 "다른 사람 펫도 숨기기") — 그리지 않음 */
  hidden = false;
  setHidden(on: boolean) {
    if (on === this.hidden) return;
    this.hidden = on;
    this.container.setVisible(!on);
    if (on) this.body.anims.stop();
  }

  pushSnapshot(x: number, y: number) {
    this.interp.push(x, y);
  }

  update() {
    if (this.hidden) {
      // 숨긴 펫: 자리만 따라가고(다시 보일 때 튀지 않게) 그림 · 움직임 계산은 쉼
      if (!this.roam) {
        const pos = this.interp.sample();
        this.container.setPosition(pos.x, pos.y);
      }
      return;
    }
    const prevX = this.container.x;
    const prevY = this.container.y;
    const now = this.scene.time.now;
    if (this.roam) {
      // 쉬는 펫: 가까운 곳으로 걸어갔다가 잠깐 쉬고 또 걸음
      const r = this.roam;
      if (now >= r.waitUntil) {
        const dx = r.tx - prevX;
        const dy = r.ty - prevY;
        const d = Math.hypot(dx, dy);
        if (d < 2) {
          // 도착: 잠깐 쉬었다가 다른 곳으로
          const a = Math.random() * Math.PI * 2;
          const rr = 16 + Math.random() * (PET_YARD.roam - 16);
          r.tx = r.x + Math.cos(a) * rr;
          r.ty = r.y + Math.sin(a) * rr * 0.35;
          r.waitUntil = now + 700 + Math.random() * 2300;
        } else {
          const fast = d > PET_YARD.roam * 3;
          const step = Math.min(d, (fast ? 400 : 34) * (this.scene.game.loop.delta / 1000));
          this.container.setPosition(prevX + (dx / d) * step, prevY + (dy / d) * step);
        }
      }
    } else {
      const pos = this.interp.sample();
      this.container.setPosition(pos.x, pos.y);
    }
    this.container.setDepth(this.container.y - 1);
    const dx = this.container.x - prevX;
    if (Math.hypot(dx, this.container.y - prevY) > 0.2) this.movingUntil = now + 120;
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
      this.heart = this.scene.add.text(0, this.spec.top - 18, "💕", { fontSize: "13px" }).setOrigin(0.5);
      this.container.add(this.heart);
      this.scene.tweens.add({ targets: this.heart, y: this.spec.top - 24, duration: 500, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    } else if (!on && this.heart) {
      this.heart.destroy();
      this.heart = undefined;
    }
  }

  get spriteKey() {
    return this.spec.base;
  }

  /** 화면에서 누른 자리가 이 펫 위인지 */
  hitTest(x: number, y: number) {
    if (this.hidden) return false;
    const cy = this.container.y + this.spec.top / 2;
    return Math.abs(x - this.container.x) <= 18 && Math.abs(y - cy) <= Math.max(16, -this.spec.top / 2 + 6);
  }

  destroy() {
    this.container.destroy();
  }
}
