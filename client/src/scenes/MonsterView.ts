import Phaser from "phaser";
import { ELITE, MONSTERS, MonsterKind } from "../../../shared/src/constants";
import { Interpolator } from "../net/Interpolator";
import { HealthBar } from "./HealthBar";
import { Dir, dirOf, hasAttackRow, attackFrame, idleFrame, MONSTER_SPRITES, MonsterSprite, walkAnim } from "../assets/sprites";

/** 밤에 몬스터 몸에 입히는 어두운 색 (어둠이 짙을수록 이 색에 가까워짐) */
const NIGHT_TINT = 0x6a4a6a;
/** 보스 붉은 후광 */
const BOSS_HALO = 0xff2a1a;
/** 밤 실루엣 색 (검붉게) */
const SILHOUETTE = 0x8a1a2a;

/** 종류별 모양: 눈 위치 (오른쪽을 볼 때 몸 중심 기준), 걷는 흔들림 */
const LOOKS: Record<string, { eyeX: number; eyeY: number; wobbleMs: number; wobbleDeg: number; eyeScale?: number; originY?: number }> = {
  zombie: { eyeX: 4, eyeY: -8, wobbleMs: 140, wobbleDeg: 6 },
  wolf: { eyeX: 11, eyeY: -4, wobbleMs: 60, wobbleDeg: 4 },
  skeleton: { eyeX: 0, eyeY: -7, wobbleMs: 120, wobbleDeg: 5 },
  golem: { eyeX: 0, eyeY: -23, wobbleMs: 320, wobbleDeg: 2, eyeScale: 1.8 },
  lich: { eyeX: 0, eyeY: -19, wobbleMs: 400, wobbleDeg: 2, eyeScale: 1.3 },
  troll: { eyeX: 4, eyeY: -6, wobbleMs: 260, wobbleDeg: 3, eyeScale: 1.2 },
  bomb_bat: { eyeX: 1, eyeY: -2, wobbleMs: 45, wobbleDeg: 9, eyeScale: 0.8 },
  mole: { eyeX: 8, eyeY: -3, wobbleMs: 90, wobbleDeg: 5, eyeScale: 0.7 },
  spider: { eyeX: 9, eyeY: -2, wobbleMs: 70, wobbleDeg: 4, eyeScale: 0.8 },
  shield: { eyeX: -1, eyeY: -5, wobbleMs: 150, wobbleDeg: 4 },
  shaman: { eyeX: 0, eyeY: -7, wobbleMs: 200, wobbleDeg: 4, eyeScale: 0.8 },
  slime: { eyeX: 2, eyeY: -2, wobbleMs: 120, wobbleDeg: 3 },
  slime_small: { eyeX: 1, eyeY: -1, wobbleMs: 90, wobbleDeg: 4, eyeScale: 0.6 },
  giant_bat: { eyeX: 1, eyeY: -4, wobbleMs: 70, wobbleDeg: 7 },
  fire_guardian: { eyeX: 0, eyeY: -28, wobbleMs: 300, wobbleDeg: 2, eyeScale: 2 },
  frost_guardian: { eyeX: 0, eyeY: -26, wobbleMs: 340, wobbleDeg: 2, eyeScale: 2 },
  venom_guardian: { eyeX: 0, eyeY: -16, wobbleMs: 90, wobbleDeg: 3, eyeScale: 1.6 },
  shadow_guardian: { eyeX: -2, eyeY: -27, wobbleMs: 380, wobbleDeg: 2, eyeScale: 1.6 },
  overlord: { eyeX: 0, eyeY: -34, wobbleMs: 420, wobbleDeg: 1.5, eyeScale: 2.4 },
};

/** 끝판왕 페이즈별 몸 색 / 크기 */
const PHASE_LOOK = [
  { tint: 0xffffff, scale: 1 },
  { tint: 0xffb090, scale: 1.12 },
  { tint: 0xff80e0, scale: 1.24 },
];

/** 날아다니는 몹: 이만큼 떠 있음 (그림자는 땅에) */
const FLY_HEIGHT = 10;

/** 몬스터 하나의 화면 표시 (서버 위치 보간) */
export class MonsterView {
  /** 11단계: Ninja Adventure 스프라이트 (걷기·공격·피격 애니메이션) */
  private body: Phaser.GameObjects.Sprite;
  private sprite?: MonsterSprite;
  /** 그림 기본 배율 (엘리트/페이즈 배율은 여기에 곱함) */
  private baseScale = 1;
  private dir: Dir = "down";
  private movingUntil = 0;
  /** 공격/피격 애니메이션 중 (걷기로 덮어쓰지 않음) */
  private actionUntil = 0;
  private halo?: Phaser.GameObjects.Image;
  private darkness = 0;
  private eyes: Phaser.GameObjects.Image;
  /** 팩 그림: 두 번째 눈 */
  private eye2?: Phaser.GameObjects.Image;
  /** 밤에 어둠 위로 보이는 희미한 실루엣 */
  private silhouette: Phaser.GameObjects.Image;
  private bar: HealthBar;
  private container: Phaser.GameObjects.Container;
  private interp: Interpolator;
  private facingRight = true;
  private lunge = { x: 0, y: 0 };

  private look: (typeof LOOKS)[string];
  readonly boss: boolean;
  private slowed = false;
  /** 엘리트 변종: 크고 금빛으로 빛남 */
  elite = false;
  private aura?: Phaser.GameObjects.Image;
  private ring?: Phaser.GameObjects.Graphics;
  readonly flying: boolean;
  /** 땅속 (흙더미로 표시, 공격 불가) */
  burrowed = false;
  private shadow?: Phaser.GameObjects.Image;

  constructor(private scene: Phaser.Scene, readonly kind: MonsterKind, x: number, y: number) {
    const def = MONSTERS[kind];
    const r = def.radius;
    this.boss = !!def.boss;
    this.flying = !!def.flying;
    this.look = LOOKS[kind] ?? LOOKS.zombie;
    this.interp = new Interpolator(x, y);
    const sprite = MONSTER_SPRITES[kind];
    if (sprite && scene.textures.exists(sprite.sheet)) {
      this.sprite = sprite;
      this.baseScale = sprite.scale;
      this.body = scene.add.sprite(0, 0, sprite.sheet, sprite.type === "boss" ? 0 : idleFrame("down")).setOrigin(0.5, sprite.originY).setScale(sprite.scale);
      if (sprite.type === "boss") this.body.anims.play(`${kind}_walk`);
    } else {
      // 그림 파일이 없으면 예전처럼 코드로 그린 텍스처
      this.body = scene.add.sprite(0, 0, scene.textures.exists(kind) ? kind : "zombie");
    }
    this.bar = new HealthBar(scene, 0, -r - 8, 24, 0xff6b6b);
    this.bar.set(1);
    // 보스는 화면 위 큰 체력바로 표시
    if (this.boss) this.bar.objects.forEach((o) => (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(false));
    this.container = scene.add.container(x, y, [this.body, ...this.bar.objects]);
    // 발밑 그림자 (날아다니는 몹은 땅에 흐리게, 몸은 떠 있음)
    this.shadow = scene.add.image(0, r * 0.55, "shadow").setDisplaySize(r * 2.1, r * 0.75).setAlpha(this.flying ? 0.35 : 0.7);
    this.container.addAt(this.shadow, 0);
    if (this.flying) this.body.setY(-FLY_HEIGHT);
    // 보스: 붉은 후광. 밤의 어둠 위에 그려서 어두울수록 진하게 번짐
    if (this.boss) {
      this.halo = scene.add.image(x, y, "glow").setTint(BOSS_HALO).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(r * 6.5, r * 6.5).setAlpha(0.25).setDepth(938);
      scene.tweens.add({ targets: this.halo, scale: this.halo.scale * 1.12, duration: 700, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }
    // 빨갛게 빛나는 눈: 밤의 어둠 위에 그려서 어둠 속에서도 보이게 (낮에는 숨김)
    if (this.sprite) {
      // 팩 그림: 눈마다 빛 번지는 빨간 점 (낮에는 숨김)
      this.eyes = scene.add.image(x, y, "eye_glow").setDepth(950).setVisible(false);
      this.eye2 = scene.add.image(x, y, "eye_glow").setDepth(950).setVisible(false);
    } else {
      this.eyes = scene.add.image(x, y, "eyes").setDepth(950).setAlpha(0.9).setScale(this.look.eyeScale ?? 1);
    }
    // 밤의 어둠 위로 보이는 검붉은 실루엣
    this.silhouette = scene.add.sprite(x, y, this.body.texture.key, this.body.frame.name).setOrigin(this.body.originX, this.body.originY).setScale(this.body.scaleX).setTintFill(SILHOUETTE).setDepth(940).setAlpha(0);

    // 등장 연출 (보스는 커지면서)
    this.container.setAlpha(0);
    scene.tweens.add({ targets: this.container, alpha: 1, duration: this.boss ? 900 : 400 });
    if (this.boss) {
      this.body.setScale(this.baseScale * 0.3);
      scene.tweens.add({ targets: this.body, scale: this.baseScale, duration: 900, ease: "Back.Out" });
    }
  }

  get x() {
    return this.container.x;
  }
  get y() {
    return this.container.y;
  }

  pushSnapshot(x: number, y: number) {
    this.interp.push(x, y);
  }

  setHp(hp: number, maxHp: number) {
    this.bar.set(hp / maxHp);
  }

  /** darkness: 현재 밤 어둡기 (0~1). 어두울수록 실루엣이 진해진다 */
  update(now: number, darkness = 0) {
    const prevX = this.container.x;
    const prevY = this.container.y;
    const pos = this.interp.sample(now);
    // 공격 튀어나옴 (80ms 나갔다 80ms 돌아옴) — 트윈 대신 시간으로 계산
    if (this.lungeT0 > 0) {
      const f = (this.scene.time.now - this.lungeT0) / 160;
      if (f >= 1) {
        this.lungeT0 = 0;
        this.lunge.x = this.lunge.y = 0;
      } else {
        const k = 1 - Math.abs(2 * f - 1);
        this.lunge.x = this.lungeDir.x * 8 * k;
        this.lunge.y = this.lungeDir.y * 8 * k;
      }
    }
    const x = pos.x + this.lunge.x;
    const y = pos.y + this.lunge.y;
    // 화면 밖 몬스터: 자리만 갱신하고 그리기·애니메이션·눈·실루엣은 건너뜀
    const v = this.scene.cameras.main.worldView;
    const off = x < v.x - 80 || x > v.right + 80 || y < v.y - 100 || y > v.bottom + 80;
    if (off) {
      if (!this.culled) {
        this.culled = true;
        this.container.setVisible(false);
        this.eyes.setVisible(false);
        this.eye2?.setVisible(false);
        this.silhouette.setVisible(false);
        this.halo?.setVisible(false);
      }
      this.container.setPosition(x, y);
      this.halo?.setPosition(x, y);
      return;
    }
    if (this.culled) {
      this.culled = false;
      this.container.setVisible(true);
      this.halo?.setVisible(true);
      this.darkness = -1; // 어둠 색을 다시 입힘
    }
    // 피격 번쩍임 / 움찔 끝내기 (트윈·delayedCall 대신)
    if (this.flashUntil > 0 && this.scene.time.now >= this.flashUntil) {
      this.flashUntil = 0;
      this.applyTint();
    }
    if (this.squashing && this.scene.time.now >= this.squashUntil) {
      this.squashing = false;
      const sc = this.currentScale();
      this.body.setScale(sc);
    } else if (this.squashing) {
      const f = 1 - (this.squashUntil - this.scene.time.now) / 120;
      const sc = this.currentScale();
      const e = 1 - (1 - f) * (1 - f);
      this.body.setScale(sc * (1.15 - 0.15 * e), sc * (0.8 + 0.2 * e));
    }
    // 날아다니는 몹은 벽·사람 위에 그림 (어둠 아래)
    this.container.setPosition(x, y).setDepth((this.flying ? 600 : this.burrowed ? 4 : 10) + y / 10000);
    if (this.flying) this.body.setY(-FLY_HEIGHT + Math.sin(now / 180) * 3);

    const t = this.scene.time.now;
    const dx = x - prevX;
    const dy = y - prevY;
    const moved = Math.hypot(dx, dy) > 0.3;
    if (moved) this.movingUntil = t + 150;
    if (this.faceAngle !== undefined) {
      this.facingRight = Math.cos(this.faceAngle) >= 0;
      this.dir = dirOf(Math.cos(this.faceAngle), Math.sin(this.faceAngle));
    } else if (moved) {
      if (Math.abs(dx) > 0.3) this.facingRight = dx > 0;
      this.dir = dirOf(dx, dy);
    }

    let wobble = 0;
    const sp = this.sprite;
    if (sp && !this.burrowed) {
      this.animate(t);
      if (sp.type === "boss") this.body.setFlipX(!this.facingRight);
      // 감속되면 애니메이션도 느리게
      this.body.anims.timeScale = this.slowed ? 0.45 : 1;
    } else {
      // 그림 파일이 없는 몹: 걷는 흔들림 (감속되면 느리게)
      const look = this.look;
      this.body.setFlipX(!this.facingRight);
      wobble = Math.sin(now / (look.wobbleMs * (this.slowed ? 2.5 : 1))) * look.wobbleDeg;
      this.body.setAngle(wobble);
    }

    // 밤: 몸은 어두운 색, 눈은 빨갛게 빛나고, 보스 후광은 진하게
    if (Math.abs(darkness - this.darkness) > 0.02 || (darkness === 0 && this.darkness !== 0)) {
      this.darkness = darkness;
      if (t >= this.flashUntil) this.applyTint();
    }
    if (this.halo) this.halo.setPosition(x, y + this.body.y - MONSTERS[this.kind].radius * 0.5).setAlpha((0.22 + darkness * 0.5) * this.container.alpha);
    this.placeEyes(x, y, darkness);

    const silAlpha = this.burrowed ? 0 : darkness * 0.45 * this.container.alpha;
    this.silhouette.setVisible(silAlpha > 0.01);
    if (silAlpha > 0.01) {
      this.silhouette
        .setTexture(this.body.texture.key, this.body.frame.name)
        .setPosition(x, y + this.body.y)
        .setScale(this.body.scaleX, this.body.scaleY)
        .setFlipX(this.body.flipX)
        .setAngle(wobble)
        .setAlpha(silAlpha);
    }
  }

  /** 걷기 / 멈춤 (공격·피격 중에는 그대로) */
  private animate(t: number) {
    const sp = this.sprite!;
    if (t < this.actionUntil) return;
    if (sp.type === "boss") {
      const walk = `${this.kind}_walk`;
      if (this.body.anims.currentAnim?.key !== walk || !this.body.anims.isPlaying) this.body.anims.play(walk);
      return;
    }
    // 짐승(슬라임·박쥐 등)은 늘 꿈틀거리고, 사람형은 멈추면 서 있음
    if (sp.type === "beast" || t < this.movingUntil) this.body.anims.play(walkAnim(sp.sheet, this.dir), true);
    else {
      this.body.anims.stop();
      this.body.setFrame(idleFrame(this.dir));
    }
  }

  /** 빨갛게 빛나는 눈: 어두울수록 진하게, 뒤돌아 있으면 숨김 */
  private placeEyes(x: number, y: number, darkness: number) {
    const sp = this.sprite;
    if (!sp) {
      const look = this.look;
      this.eyes.setPosition(x + (this.facingRight ? look.eyeX : -look.eyeX), y + look.eyeY + this.body.y);
      return;
    }
    const show = !this.burrowed && (sp.type === "boss" || this.dir !== "up") && darkness > 0.05;
    this.eyes.setVisible(show);
    this.eye2!.setVisible(show && sp.eyeGap > 0);
    if (!show) return;
    const s = this.body.scaleY;
    const frameH = sp.frame?.h ?? 16;
    const side = sp.type !== "boss" && (this.dir === "left" || this.dir === "right");
    const ex = x + (side ? (this.dir === "left" ? -2 : 2) * s : 0);
    const ey = y + this.body.y + (sp.eyeY - sp.originY) * frameH * s;
    const half = (sp.eyeGap * (side ? 0.6 : 1) * s) / 2;
    // 눈 크기: 몸이 클수록 크게, 숨 쉬듯 깜빡
    const size = Math.max(0.5, Math.min(1.6, s * (sp.type === "boss" ? 0.45 : 0.5))) * (0.9 + Math.sin(this.scene.time.now / 260) * 0.1);
    const alpha = Math.min(1, darkness * 1.4) * this.container.alpha;
    this.eyes.setPosition(ex - half, ey).setScale(size).setAlpha(alpha);
    this.eye2!.setPosition(ex + half, ey).setScale(size).setAlpha(alpha);
  }

  /** 지금 그림 키 (테스트·확인용) */
  get spriteKey() {
    return this.body.texture.key;
  }
  get animKey() {
    return this.body.anims.currentAnim?.key ?? "";
  }

  /** 엘리트·페이즈까지 곱한 지금 배율 */
  private currentScale() {
    const phaseMul = this.phase > 0 ? PHASE_LOOK[Math.min(this.phase, PHASE_LOOK.length - 1)].scale : 1;
    return this.baseScale * (this.elite ? ELITE.sizeMul : 1) * phaseMul;
  }

  /** 공격 모션: 대상 쪽으로 살짝 튀어나갔다 돌아옴 */
  attack(tx: number, ty: number) {
    const dx = tx - this.container.x;
    const dy = ty - this.container.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = this.sprite;
    if (sp && !this.burrowed) {
      const t = this.scene.time.now;
      this.dir = dirOf(dx, dy);
      if (sp.type === "boss") this.facingRight = dx >= 0;
      if (sp.type === "char" && hasAttackRow(sp.sheet)) {
        // 공격 자세 (캐릭터 시트 4행)
        this.actionUntil = t + 260;
        this.body.anims.stop();
        this.body.setFrame(attackFrame(this.dir));
      } else if (sp.type === "boss" && sp.attack && this.scene.anims.exists(`${this.kind}_attack`)) {
        this.actionUntil = t + 450;
        this.body.anims.play(`${this.kind}_attack`);
      }
    }
    this.lungeDir.x = dx / d;
    this.lungeDir.y = dy / d;
    this.lungeT0 = this.scene.time.now;
  }
  private lungeDir = { x: 0, y: 0 };
  private lungeT0 = 0;
  private culled = false;
  private squashUntil = 0;

  private flashUntil = 0;
  hit() {
    this.body.setTintFill(0xffffff);
    this.flashUntil = this.scene.time.now + 70;
    const sp = this.sprite;
    if (!sp || this.burrowed) return;
    if (sp.type === "boss") {
      // 보스: 팩의 피격 애니메이션 (자주 맞으므로 끝나기 전에는 다시 시작하지 않음)
      const t = this.scene.time.now;
      if (t >= this.actionUntil && this.scene.anims.exists(`${this.kind}_hit`)) {
        this.actionUntil = t + 260;
        this.body.anims.play(`${this.kind}_hit`);
      }
    } else if (!this.squashing) {
      // 일반 몹: 움찔 (납작해졌다 돌아옴)
      const sc = this.currentScale();
      this.squashing = true;
      this.body.setScale(sc * 1.15, sc * 0.8);
      this.squashUntil = this.scene.time.now + 120;
    }
  }
  private squashing = false;

  /** 감속 함정에 걸림: 파랗게 */
  setSlowed(slowed: boolean) {
    this.slowed = slowed;
    this.applyTint();
  }

  /** 보스 패턴 준비 동작: 부르르 떨며 빨갛게 */
  windup(ms: number) {
    this.body.setTint(0xff8080);
    const ox = this.body.x;
    this.scene.tweens.add({
      targets: this.body,
      x: ox + 3,
      duration: 50,
      yoyo: true,
      repeat: Math.max(1, Math.floor(ms / 100) - 1),
      onComplete: () => {
        this.body.setX(ox);
        this.applyTint();
      },
    });
  }

  /** 방패병: 서버가 알려준 바라보는 방향 (방패가 그쪽) */
  private faceAngle?: number;
  setFace(face: number) {
    this.faceAngle = (face / 256) * Math.PI * 2;
  }

  /** 땅굴 두더지: 땅속이면 흙더미만 보이고 눈·체력바 숨김 */
  setBurrowed(burrowed: boolean) {
    if (burrowed === this.burrowed) return;
    this.burrowed = burrowed;
    this.body.anims.stop();
    if (burrowed) this.body.setTexture("mole_mound").setScale(1).setOrigin(0.5, 0.5);
    else if (this.sprite) this.body.setTexture(this.sprite.sheet, idleFrame(this.dir)).setOrigin(0.5, this.sprite.originY);
    else this.body.setTexture(this.kind);
    this.eyes.setVisible(!burrowed);
    this.eye2?.setVisible(!burrowed);
    this.bar.objects.forEach((o) => (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(!burrowed && !this.boss));
    if (!burrowed) {
      const sc = this.currentScale();
      this.body.setScale(sc * 0.4);
      this.scene.tweens.add({ targets: this.body, scale: sc, duration: 260, ease: "Back.Out" });
    }
  }

  /** 엘리트: 몸을 키우고, 뒤에 금빛 후광 + 금빛 몸빛 */
  setElite(elite: boolean) {
    if (elite === this.elite || this.boss) return;
    this.elite = elite;
    const s = elite ? ELITE.sizeMul : 1;
    this.scene.tweens.killTweensOf(this.body);
    this.squashing = false;
    this.body.setScale(this.baseScale * s);
    if (!this.sprite) this.eyes.setScale((this.look.eyeScale ?? 1) * (elite ? 1.25 : 1));
    this.eyes.setTint(elite ? 0xffd040 : 0xffffff);
    this.eye2?.setTint(elite ? 0xffd040 : 0xffffff);
    const r = MONSTERS[this.kind].radius;
    // 체력바를 커진 몸 위로
    this.bar.objects.forEach((o) => ((o as unknown as Phaser.GameObjects.Components.Transform).y = -r * s - 8));
    if (elite && !this.aura) {
      // 금빛 후광 (밝은 곳에서도 보이게 진하게) + 발밑 금색 고리
      this.aura = this.scene.add.image(0, 0, "glow").setTint(0xffb020).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(r * 5.5, r * 5.5).setAlpha(1);
      const ring = this.scene.add.graphics();
      const rr = r * s + 5;
      ring.lineStyle(5, 0x8a5a00, 0.6).strokeCircle(0, 0, rr);
      ring.lineStyle(2.5, 0xffd84a, 1).strokeCircle(0, 0, rr);
      this.ring = ring;
      this.container.addAt(this.aura, 0);
      this.container.addAt(ring, 1);
      this.scene.tweens.add({ targets: this.aura, alpha: 0.55, scale: this.aura.scale * 0.85, duration: 600, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.scene.tweens.add({ targets: ring, alpha: 0.45, duration: 600, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    } else if (!elite && this.aura) {
      this.scene.tweens.killTweensOf([this.aura, this.ring]);
      this.aura.destroy();
      this.ring?.destroy();
      this.aura = undefined;
      this.ring = undefined;
    }
    this.applyTint();
  }

  private phase = 0;
  private phaseAura?: Phaser.GameObjects.Image;
  /** 끝판왕 페이즈: 커지고 색이 바뀌며 뒤에 붉은/보랏빛 후광 */
  setPhase(phase: number) {
    if (phase === this.phase) return;
    this.phase = phase;
    const look = PHASE_LOOK[Math.min(phase, PHASE_LOOK.length - 1)];
    this.scene.tweens.killTweensOf(this.body);
    this.squashing = false;
    this.scene.tweens.add({ targets: this.body, scale: look.scale * this.baseScale, duration: 700, ease: "Back.Out" });
    if (!this.phaseAura) {
      const r = MONSTERS[this.kind].radius;
      this.phaseAura = this.scene.add.image(0, 0, "glow").setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(r * 6, r * 6);
      this.container.addAt(this.phaseAura, 0);
      this.scene.tweens.add({ targets: this.phaseAura, alpha: 0.5, duration: 500, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }
    this.phaseAura.setTint(phase >= 2 ? 0xc040ff : 0xff5020);
    this.applyTint();
  }

  private invulnFx?: Phaser.GameObjects.Arc;
  /** 페이즈 전환 무적: 하얀 보호막 */
  setInvuln(on: boolean) {
    if (on && !this.invulnFx) {
      const r = MONSTERS[this.kind].radius;
      this.invulnFx = this.scene.add.circle(0, -r * 0.3, r * 1.6).setStrokeStyle(4, 0xffffff, 0.9).setFillStyle(0xffffff, 0.15);
      this.container.add(this.invulnFx);
      this.scene.tweens.add({ targets: this.invulnFx, alpha: 0.35, duration: 160, yoyo: true, repeat: -1 });
    } else if (!on && this.invulnFx) {
      this.scene.tweens.killTweensOf(this.invulnFx);
      this.invulnFx.destroy();
      this.invulnFx = undefined;
    }
  }

  private applyTint() {
    let tint = 0xffffff;
    if (this.phase > 0) tint = PHASE_LOOK[Math.min(this.phase, PHASE_LOOK.length - 1)].tint;
    else if (this.slowed) tint = 0x8ab8ff;
    else if (this.elite) tint = 0xffe0a0;
    // 밤에는 어두운 보랏빛으로 (팩 그림만: 밝은 낮 그림을 밤에 무섭게)
    if (this.sprite && this.darkness > 0.01) tint = mixColor(tint, NIGHT_TINT, Math.min(1, this.darkness * 1.1));
    if (tint === 0xffffff) this.body.clearTint();
    else this.body.setTint(tint);
  }

  destroy() {
    if (this.aura) this.scene.tweens.killTweensOf([this.aura, this.ring]);
    if (this.phaseAura) this.scene.tweens.killTweensOf(this.phaseAura);
    if (this.invulnFx) this.scene.tweens.killTweensOf(this.invulnFx);
    if (this.halo) {
      this.scene.tweens.killTweensOf(this.halo);
      this.halo.destroy();
    }
    // 사라지는 연기
    const puff = this.scene.add.image(this.container.x, this.container.y, "puff").setDepth(this.container.depth);
    this.scene.tweens.add({ targets: puff, scale: 2.2, alpha: 0, duration: 400, onComplete: () => puff.destroy() });
    this.container.destroy();
    this.eyes.destroy();
    this.eye2?.destroy();
    this.silhouette.destroy();
  }
}

/** 두 색을 t(0~1) 만큼 섞기 */
function mixColor(a: number, b: number, t: number) {
  const ch = (c: number, sh: number) => (c >> sh) & 0xff;
  const m = (sh: number) => Math.round(ch(a, sh) + (ch(b, sh) - ch(a, sh)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}
