import { NAME_RAINBOW, NAME_SHIMMER, isNameRank, nameColorWith } from "../../../shared/src/data/nameRank";
import Phaser from "phaser";
import { PLAYER_MAX_HP, PLAYER_RADIUS } from "../../../shared/src/constants";
import { PLAYER_COLORS } from "../config";
import { Interpolator } from "../net/Interpolator";
import { HealthBar } from "./HealthBar";
import { isSoftScreen } from "../settings";
import { animKey, HAT_SCALE, hatOffset, playerSprite } from "../assets/sprites";

/**
 * 플레이어 한 명의 화면 표시.
 * - 다른 플레이어: 서버 위치를 보간해서 그림
 * - 내 플레이어: 예측 위치를 GameScene 이 직접 넣어줌 (setDisplayPosition)
 */
export class PlayerView {
  readonly container: Phaser.GameObjects.Container;
  /** 13-B: 직업별 귀여운 캐릭터 그림 — 걷기/공격/피격 애니메이션 (왼쪽을 보는 그림, 오른쪽이면 뒤집기) */
  private body: Phaser.GameObjects.Sprite;
  /** 발밑 색 고리 (플레이어 색), 내 캐릭터는 흰 테두리 */
  private ring: Phaser.GameObjects.Graphics;
  private spec = playerSprite("warrior");
  /** 이 시각까지는 걷는 중으로 봄 (프레임마다 깜빡이지 않게) */
  private movingUntil = 0;
  /** 이 시각까지는 공격 자세 */
  private attackUntil = 0;
  private label: Phaser.GameObjects.Text;
  /** 27단계: 이름 왼쪽 장비 (가장 높은 등급 장비 아이콘 + 등급 테두리) */
  private gearFrame: Phaser.GameObjects.Image;
  private gearIcon: Phaser.GameObjects.Image;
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
  /** 밤의 보호막 (파란 방울) / 버프 깃발 (붉은 기운) / 독 (초록) */
  private bubble: Phaser.GameObjects.Arc;
  private buffAura: Phaser.GameObjects.Image;
  /** 28단계: 새로 들어옴·부활 무적 반짝임 */
  private safeAura: Phaser.GameObjects.Image;
  private safeTween?: Phaser.Tweens.Tween;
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

    // 발밑: 그림자 + 플레이어 색 고리 (누가 누군지 구분)
    const shadow = scene.add.image(0, PLAYER_RADIUS - 3, "shadow").setDisplaySize(PLAYER_RADIUS * 1.9, PLAYER_RADIUS * 0.75);
    this.ring = scene.add.graphics();
    const ry = PLAYER_RADIUS - 3;
    this.ring.fillStyle(fill, 0.35).fillEllipse(0, ry, PLAYER_RADIUS * 2.2, PLAYER_RADIUS * 0.95);
    this.ring.lineStyle(isLocal ? 2.5 : 2, isLocal ? 0xffffff : fill, 0.95).strokeEllipse(0, ry, PLAYER_RADIUS * 2.2, PLAYER_RADIUS * 0.95);
    this.body = scene.add.sprite(0, 0, animKey(this.spec.base, "walk"), 0).setOrigin(0.5, this.spec.originY).setScale(this.spec.scale);
    this.bar = new HealthBar(scene, 0, this.spec.top - 3, 28);
    this.bar.set(1);
    this.label = scene.add
      .text(0, this.spec.top - 8, isLocal ? `${name} (나)` : name, {
        fontSize: "12px",
        fontFamily: "sans-serif",
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);
    this.levelText = scene.add
      .text(0, this.spec.top - 9, "", {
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
    this.safeAura = scene.add.image(0, 0, "glow").setTint(0xfff2a0).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(PLAYER_RADIUS * 4, PLAYER_RADIUS * 4).setVisible(false);
    // 15단계: 꾸미기 모자 (직업마다 머리 위치) + 이모티콘 말풍선 (2초)
    this.hat = scene.add.image(0, 0, "hat_party").setScale(HAT_SCALE).setVisible(false);
    this.emote = scene.add.image(0, this.spec.top - 26, "emote_heart").setOrigin(0.5, 1).setScale(1.25).setVisible(false);
    this.gearFrame = scene.add.image(0, this.spec.top - 15, "frame_common").setScale(0.55).setVisible(false);
    this.gearIcon = scene.add.image(0, this.spec.top - 15, "weapon_sword").setScale(0.5).setVisible(false);
    this.container = scene.add.container(x, y, [this.buffAura, this.safeAura, shadow, this.ring, this.body, this.hat, this.bubble, ...this.bar.objects, this.label, this.levelText, this.gearFrame, this.gearIcon, this.emote]);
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
    if (Math.hypot(dx, dy) > 0.2) {
      this.setFacing(dx, dy);
      this.movingUntil = this.scene.time.now + 120;
    }
    this.animate();
  }

  /** 내 플레이어: 예측 위치로 바로 이동 */
  setDisplayPosition(x: number, y: number) {
    if (Math.hypot(x - this.container.x, y - this.container.y) > 0.2) this.movingUntil = this.scene.time.now + 120;
    this.container.setPosition(x, y);
    this.updateDepth();
    this.animate();
  }

  setFacing(dx: number, dy: number) {
    if (dx === 0 && dy === 0) return;
    this.facing.set(dx, dy).normalize();
    if (Math.abs(dx) > 0.01) this.facingRight = dx > 0;
  }

  // ── 15단계: 꾸미기 모자 · 이모티콘 ──
  private hat: Phaser.GameObjects.Image;
  private hatKey = "";
  private emote: Phaser.GameObjects.Image;
  private emoteTimer?: Phaser.Time.TimerEvent;

  /** 21단계: 환생 꾸미기 이름표 색 ("" = 흰색) */
  /** 29-2단계: 이름 바꾸기 (봇 역할이 바뀌면) */
  setName(name: string) {
    if (!name || name === this.name) return;
    this.name = name;
    if (!this.ghost) this.label.setText(this.labelText());
  }

  setNameColor(color: string) {
    this.shopColor = color || "";
    this.applyNameStyle();
  }

  // ── 71단계: 기록 이름 색 칭호 (상점 이름표 색보다 위) ──
  private shopColor = "";
  nameRank = 0;
  private nameFxAt = 0;
  setNameRank(rank: number) {
    const r = isNameRank(rank) ? rank : 0;
    if (r === this.nameRank) return;
    this.nameRank = r;
    this.nameFxAt = 0;
    this.applyNameStyle();
  }
  /** 지금 이름 글자 색 (시험용 — 무지개는 "rainbow") */
  nameShown = "#ffffff";
  private applyNameStyle(now = 0) {
    if (this.isBot) return;
    if (this.nameRank === 5) return this.paintRainbow(now);
    let color = nameColorWith(this.nameRank, this.shopColor) || "#ffffff";
    if (this.nameRank === 4 && now > 0) color = mixHex(NAME_SHIMMER.from, NAME_SHIMMER.to, (1 - Math.cos(((now % NAME_SHIMMER.periodMs) / NAME_SHIMMER.periodMs) * Math.PI * 2)) / 2);
    this.label.setFill(color);
    this.nameShown = color;
  }
  /** 무지개빛: 노랑→연두→민트→하늘→보라 (빨강 없음)가 글자 위로 천천히 흐름 */
  private paintRainbow(now: number) {
    const w = Math.max(20, this.label.width);
    const t = now > 0 ? (now % NAME_RAINBOW.periodMs) / NAME_RAINBOW.periodMs : 0;
    const x0 = -t * w;
    const g = this.label.context.createLinearGradient(x0, 0, x0 + 2 * w, 0);
    const cs = NAME_RAINBOW.colors;
    const seg = cs.length - 1;
    for (let j = 0; j <= seg * 2; j++) g.addColorStop(j / (seg * 2), cs[j % seg]);
    this.label.setFill(g);
    this.nameShown = "rainbow";
    this.nameW = this.label.width;
  }
  private nameW = 0;
  /** 매 프레임 불러도 됨: 반짝이·무지개만 0.1초마다 다시 칠함 (부드러운 화면이면 멈춤) */
  tickName(now: number, soft: boolean) {
    if (this.nameRank < 4 || this.ghost) return;
    if (soft) {
      if (this.nameFxAt !== -1 || (this.nameRank === 5 && this.label.width !== this.nameW)) {
        this.nameFxAt = -1;
        this.applyNameStyle(0);
      }
      return;
    }
    if (now - this.nameFxAt < 100) return;
    this.nameFxAt = now;
    this.applyNameStyle(now);
  }

  /** 56단계: 칭호 (이름 위 한 줄, "" = 없음) */
  private title = "";
  setTitle(title: string) {
    if ((title || "") === this.title) return;
    this.title = title || "";
    this.label.setAlign("center");
    if (!this.ghost) this.label.setText(this.labelText());
  }

  /** 모자 쓰기 ("" 이면 벗기). 모자 그림은 hats/ 8종 + 색만 바꾼 것 (tint) */
  setHat(key: string, tint?: number) {
    this.hatKey = key;
    const ok = !!key && this.scene.textures.exists(key);
    this.hat.setVisible(ok && !this.ghost);
    if (!ok) return;
    this.hat.setTexture(key);
    if (tint !== undefined) this.hat.setTint(tint);
    else this.hat.clearTint();
    this.placeHat();
  }

  get hatName() {
    return this.hatKey;
  }

  private placeHat() {
    if (!this.hatKey) return;
    const o = hatOffset(this.spec.base, this.hatKey, this.facingRight);
    this.hat.setPosition(o.x, o.y).setOrigin(0.5, o.originY).setFlipX(this.facingRight);
  }

  /** 45단계: 결투에 져서 어질어질 (💫 빙글빙글) */
  private dazeFx?: Phaser.GameObjects.Text;
  setDazed(on: boolean) {
    if (!on) {
      if (this.dazeFx) {
        this.scene.tweens.killTweensOf(this.dazeFx);
        this.dazeFx.destroy();
        this.dazeFx = undefined;
      }
      return;
    }
    if (this.dazeFx) return;
    this.dazeFx = this.scene.add.text(0, -58, "💫", { fontSize: "22px" }).setOrigin(0.5);
    this.container.add(this.dazeFx);
    this.scene.tweens.add({ targets: this.dazeFx, angle: 360, duration: 900, repeat: -1 });
  }

  /** 머리 위에 이모티콘 2초 */
  showEmote(key: string, ms = 2000) {
    if (!this.scene.textures.exists(key)) return;
    this.emote.setTexture(key).setVisible(true).setScale(0.4).setAlpha(1);
    this.scene.tweens.add({ targets: this.emote, scale: 1.25, duration: 220, ease: "Back.Out" });
    this.emoteTimer?.remove();
    this.emoteTimer = this.scene.time.delayedCall(ms, () => {
      this.scene.tweens.add({ targets: this.emote, alpha: 0, duration: 200, onComplete: () => this.emote.setVisible(false) });
    });
  }

  get emoteShown() {
    return this.emote.visible ? this.emote.texture.key : "";
  }

  /** 걷기 / 멈춤 / 공격 / 맞음 (공격·맞는 그림이 끝날 때까지는 걷기로 덮어쓰지 않음) */
  private facingRight = false;
  private hitUntil = 0;
  private animate() {
    const now = this.scene.time.now;
    if (this.body.flipX !== this.facingRight) {
      this.body.setFlipX(this.facingRight);
      this.placeHat();
      this.placeCloak();
    }
    this.updateWhelp();
    if (now < this.attackUntil || now < this.hitUntil) return;
    if (now < this.movingUntil && !this.ghost) {
      this.body.anims.play(animKey(this.spec.base, "walk"), true);
    } else {
      this.body.anims.stop();
      this.body.setTexture(animKey(this.spec.base, "walk"), 0);
    }
  }

  /** 직업 그림 바꾸기 (cls: warrior/hunter/builder/gatherer/unicorn/moonbunny/boxcat) */
  setSprite(cls: string | undefined) {
    const spec = playerSprite(cls);
    if (spec.base === this.spec.base || !this.scene.textures.exists(animKey(spec.base, "walk"))) return;
    this.spec = spec;
    this.body.anims.stop();
    this.body.setTexture(animKey(spec.base, "walk"), 0);
    // 41단계: 칸 크기가 다른 그림(상자 고양이 112칸 × 0.5)도 같은 크기로
    this.body.setScale(spec.scale);
    this.placeHat();
    this.placeCloak();
  }

  /** 41단계 상자 고양이 "옆으로 비켜서기": 몸이 90도 돌아 얇아졌다가 (ms 동안) 돌아옴 */
  sidestep(ms: number) {
    const sx = this.spec.scale * (this.isBot ? 0.8 : 1);
    this.scene.tweens.killTweensOf(this.body);
    this.scene.tweens.chain({
      targets: this.body,
      tweens: [
        { scaleX: sx * 0.12, duration: 90, ease: "Quad.Out" },
        { scaleX: sx * 0.12, alpha: 0.75, duration: Math.max(0, ms - 220) },
        { scaleX: sx, alpha: 1, duration: 130, ease: "Back.Out" },
      ],
    });
  }

  /** 지금 그림 (테스트·확인용) */
  get spriteKey() {
    return this.spec.base;
  }

  private labelText() {
    // 42단계 오늘의 영감 "이름표가 ???"
    if (this.mystery) return "???";
    return `${this.title ? `${this.title}\n` : ""}${this.classIcon ? this.classIcon + " " : ""}${this.name}${this.isLocal ? " (나)" : ""}`;
  }

  // ───────────────────────── 42단계: 오늘의 영감 ─────────────────────────

  private mystery = false;
  /** 이름표를 "???" 로 (모두의 화면에서 10초) */
  setMystery(on: boolean) {
    if (this.mystery === on) return;
    this.mystery = on;
    this.levelText.setVisible(!on);
    if (!this.ghost) this.label.setText(this.labelText());
    this.layoutLabel();
  }

  private paintBits = 0;
  private paintTag?: Phaser.GameObjects.Text;
  /** 61단계 전사 거인의 분노: 몸 크기 배율 (1 = 보통) */
  private giantMul = 1;

  /** 몸 크기: 봇 0.8 · 꼬마 0.62 · 거인 ×giantMul · 낮잠은 기울어짐 — 천천히 바뀜 (깜빡임 없음) */
  private applyBodyScale() {
    const tiny = (this.paintBits & 2) !== 0;
    const nap = (this.paintBits & 8) !== 0;
    this.scene.tweens.killTweensOf(this.body);
    this.scene.tweens.add({ targets: this.body, scale: this.spec.scale * (this.isBot ? 0.8 : 1) * (tiny ? 0.62 : 1) * this.giantMul, angle: nap ? 14 : 0, duration: this.giantMul > 1 ? 420 : 260, ease: "Back.Out" });
  }

  /** 64단계: 거인의 분노 동안 주변 피해 범위 오라 (주황·금빛 · 은은하게 · 빨강 없음) */
  private giantAura?: Phaser.GameObjects.Container;

  setGiant(on: boolean, mul = 1.35, radius = 90) {
    const next = on ? mul : 1;
    if (next === this.giantMul) return;
    this.giantMul = next;
    this.applyBodyScale();
    this.setGiantAura(on, radius);
  }

  private setGiantAura(on: boolean, radius: number) {
    if (this.giantAura) {
      this.scene.tweens.killTweensOf(this.giantAura);
      this.giantAura.destroy();
      this.giantAura = undefined;
    }
    if (!on) return;
    const g = this.scene.add.graphics();
    g.fillStyle(0xffb347, 0.1);
    g.fillCircle(0, 0, radius);
    g.lineStyle(2, 0xffd56a, 0.55);
    g.strokeCircle(0, 0, radius);
    g.lineStyle(1, 0xffe9a8, 0.35);
    g.strokeCircle(0, 0, radius - 6);
    const glow = this.scene.add.image(0, 0, "glow").setTint(0xffc060).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(radius * 1.6, radius * 1.6).setAlpha(0.18);
    const aura = this.scene.add.container(0, 0, [glow, g]);
    aura.name = "giant-aura";
    this.container.addAt(aura, 0);
    this.giantAura = aura;
    // 천천히 숨 쉬듯 (부드러운 화면이면 움직이지 않음)
    if (!isSoftScreen()) this.scene.tweens.add({ targets: aura, alpha: { from: 0.75, to: 1 }, duration: 1600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  }

  /** 테스트·운영자 확인용: 거인 오라가 보이는지 */
  get giantAuraOn(): boolean {
    return !!this.giantAura;
  }
  /** 상태 비트: 꼬마(작아짐) · 낮잠(💤 · 기울어짐) · 신나는 발걸음(👟) · 미끌미끌(💦) */
  setPaint(bits: number) {
    if (bits === this.paintBits) return;
    this.paintBits = bits;
    const tiny = (bits & 2) !== 0;
    const nap = (bits & 8) !== 0;
    this.applyBodyScale();
    // 43-2단계: 깜짝 상자 (상자 속) · 티타임 (잠깐 무적) · 떡방아 잔치 (빨라짐)
    this.setBoxed((bits & 32) !== 0);
    this.setTea((bits & 64) !== 0);
    const tags = `${nap ? "💤" : ""}${bits & 1 ? "👟" : ""}${bits & 4 ? "💦" : ""}${tiny ? "🐣" : ""}${bits & 16 ? "🍡" : ""}${bits & 64 ? "☕" : ""}`;
    if (!tags) {
      this.paintTag?.setVisible(false);
      return;
    }
    if (!this.paintTag) {
      this.paintTag = this.scene.add.text(0, this.spec.top - 24, "", { fontSize: "14px", fontFamily: "sans-serif" }).setOrigin(0.5, 1);
      this.container.add(this.paintTag);
    }
    this.paintTag.setText(tags).setVisible(true);
  }
  get paintState() {
    return this.paintBits;
  }

  // ───────────────────────── 43-2단계: 숨은 친구 강화 ─────────────────────────

  /** 깜짝 상자: 몸은 거의 안 보이고 종이 상자가 덮음 (눈 두 개가 빼꼼) */
  private boxGfx?: Phaser.GameObjects.Graphics;
  private boxTween?: Phaser.Tweens.Tween;
  setBoxed(on: boolean) {
    if (on === !!this.boxGfx?.visible) return;
    if (on && !this.boxGfx) {
      const g = this.scene.add.graphics();
      const w = PLAYER_RADIUS * 2.3;
      const h = PLAYER_RADIUS * 1.9;
      const y0 = PLAYER_RADIUS - 2 - h;
      g.fillStyle(0xc89a62, 1).fillRoundedRect(-w / 2, y0, w, h, 4);
      g.lineStyle(2, 0x8a5f32, 1).strokeRoundedRect(-w / 2, y0, w, h, 4);
      // 뚜껑 날개
      g.fillStyle(0xdcb07a, 1).fillTriangle(-w / 2, y0, -w / 2 - 7, y0 - 8, 0, y0);
      g.fillTriangle(w / 2, y0, w / 2 + 7, y0 - 8, 0, y0);
      g.lineStyle(1.5, 0x8a5f32, 0.9).lineBetween(-w / 2, y0 + 7, w / 2, y0 + 7);
      // 빼꼼 눈
      g.fillStyle(0x2b2b2b, 1).fillCircle(-5, y0 + 3, 2.2).fillCircle(5, y0 + 3, 2.2);
      g.fillStyle(0xffffff, 1).fillCircle(-4.4, y0 + 2.4, 0.8).fillCircle(5.6, y0 + 2.4, 0.8);
      this.boxGfx = g;
      this.container.addAt(g, this.container.getIndex(this.body) + 1);
    }
    if (!this.boxGfx) return;
    this.boxGfx.setVisible(on);
    this.boxTween?.stop();
    this.boxGfx.setScale(1, 1);
    if (on) this.boxTween = this.scene.tweens.add({ targets: this.boxGfx, scaleY: { from: 0.94, to: 1.03 }, duration: 420, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    this.body.setAlpha(on ? 0.12 : this.ghost ? this.body.alpha : 1);
  }
  get boxed() {
    return !!this.boxGfx?.visible;
  }

  /** 티타임: 부드러운 금빛 둥근 막 (잠깐 무적) */
  private teaRing?: Phaser.GameObjects.Arc;
  setTea(on: boolean) {
    if (on && !this.teaRing) {
      this.teaRing = this.scene.add.circle(0, -PLAYER_RADIUS * 0.4, PLAYER_RADIUS + 10).setFillStyle(0xfff0c0, 0.16).setStrokeStyle(2.5, 0xffe08a, 0.95);
      this.container.add(this.teaRing);
      this.scene.tweens.add({ targets: this.teaRing, alpha: { from: 0.65, to: 1 }, duration: 380, yoyo: true, repeat: -1 });
    }
    this.teaRing?.setVisible(on);
  }
  get teaOn() {
    return !!this.teaRing?.visible;
  }

  /** 🤵 집사 봇: 목에 나비넥타이 (보라 · 빨간색은 쓰지 않음) */
  private bowtie?: Phaser.GameObjects.Graphics;
  setBowtie(on: boolean) {
    if (on && !this.bowtie) {
      const g = this.scene.add.graphics();
      const y = this.spec.top * 0.42;
      g.fillStyle(0x7a5cc8, 1).fillTriangle(-9, y - 5, -9, y + 5, 0, y).fillTriangle(9, y - 5, 9, y + 5, 0, y);
      g.fillStyle(0xb9a4ff, 1).fillCircle(0, y, 2.6);
      g.lineStyle(1, 0x3d2a73, 1).strokeTriangle(-9, y - 5, -9, y + 5, 0, y).strokeTriangle(9, y - 5, 9, y + 5, 0, y);
      this.bowtie = g;
      this.container.addAt(g, this.container.getIndex(this.body) + 1);
    }
    this.bowtie?.setVisible(on);
  }
  get hasBowtie() {
    return !!this.bowtie?.visible;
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
      // 맞으면 맞는 그림(2칸, 첫 칸이 밝게) — 피 대신 반짝이는 별은 GameScene 이 터뜨림
      const now = this.scene.time.now;
      if (now >= this.hitUntil) {
        this.hitUntil = now + 160;
        this.body.anims.play(animKey(this.spec.base, "hit"));
      }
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

  /** 28단계: 무적인 동안 몸이 반짝반짝 (빛 + 깜빡임) */
  setSafe(safe: boolean) {
    this.safeAura.setVisible(safe && !this.ghost);
    this.safeTween?.stop();
    this.safeTween = undefined;
    this.body.setAlpha(1);
    this.safeAura.setAlpha(1);
    if (!safe) return;
    this.safeTween = this.body.scene.tweens.add({ targets: [this.body, this.safeAura], alpha: { from: 1, to: 0.45 }, duration: 160, yoyo: true, repeat: -1 });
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
    if (this.chilled) this.body.setTint(0x9ad8ff);
    else if (this.poisoned) this.body.setTint(0x8adf5a);
    else this.body.clearTint();
  }

  /** 36단계: 도발 중 (호위봇 · 전사 가시 함성) — 머리 위 귀여운 💢 가 통통 튐 */
  private tauntIcon?: Phaser.GameObjects.Text;
  private tauntTween?: Phaser.Tweens.Tween;
  setTaunt(on: boolean) {
    const show = on && !this.ghost;
    if (!show) {
      if (this.tauntIcon?.visible) this.tauntIcon.setVisible(false);
      return;
    }
    if (!this.tauntIcon) {
      this.tauntIcon = this.scene.add.text(16, this.spec.top - 22, "💢", { fontSize: "16px" }).setOrigin(0.5, 1);
      this.container.add(this.tauntIcon);
      this.tauntTween = this.scene.tweens.add({ targets: this.tauntIcon, scale: { from: 0.85, to: 1.15 }, y: this.spec.top - 26, duration: 420, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }
    if (!this.tauntIcon.visible) this.tauntIcon.setVisible(true);
  }

  /** 34단계: 건물을 통과 중인 봇 (건물과 겹친 동안 반투명). 유령이면 유령 투명도가 우선 */
  passAlpha = 1;
  setPassAlpha(a: number) {
    if (a === this.passAlpha) return;
    this.passAlpha = a;
    if (!this.ghost) this.container.setAlpha(a);
  }

  /** 유령 상태: 반투명, 장애물 통과 */
  setGhost(ghost: boolean) {
    this.ghost = ghost;
    this.hat.setVisible(!ghost && !!this.hatKey);
    this.cloak?.setVisible(!ghost);
    if (ghost) {
      this.container.setAlpha(0.45);
      this.label.setText(`👻 ${this.name}${this.isLocal ? " (나)" : ""}`);
      this.bar.set(0, false);
    } else {
      this.container.setAlpha(this.passAlpha);
      this.label.setText(this.labelText());
    }
    this.layoutLabel();
  }

  /** 이름 + 레벨을 한 줄 가운데 정렬 (27단계: 장비가 있으면 맨 왼쪽에 아이콘) */
  private layoutLabel() {
    const gap = this.levelText.text ? 3 : 0;
    const gw = this.gearIcon.visible ? 17 : 0;
    const total = gw + this.label.width + gap + this.levelText.width;
    this.gearFrame.setX(-total / 2 + 7);
    this.gearIcon.setX(-total / 2 + 7);
    this.label.setX(-total / 2 + gw + this.label.width / 2);
    this.levelText.setX(-total / 2 + gw + this.label.width + gap);
  }

  /** 27단계: 다른 사람도 보는 장비 (Player.gear JSON) — 가장 높은 등급 하나를 이름 옆에 */
  setGear(json: string, frameKey: (r: number) => string, iconKey: (b: string) => string) {
    let best: [string, number] | null = null;
    try {
      const arr = json ? (JSON.parse(json) as [string, number][]) : [];
      for (const a of arr) if (!best || a[1] > best[1]) best = [a[0], a[1]];
    } catch {
      best = null;
    }
    this.gearFrame.setVisible(!!best);
    this.gearIcon.setVisible(!!best);
    if (best) {
      this.gearFrame.setTexture(frameKey(best[1]));
      this.gearIcon.setTexture(iconKey(best[0]));
    }
    this.layoutLabel();
  }

  get isGhost() {
    return this.ghost;
  }

  /** 공격 모션: (ax, ay) 방향으로 호 이펙트 */
  swing(ax = this.facing.x, ay = this.facing.y) {
    if (ax !== 0 || ay !== 0) this.setFacing(ax, ay);
    // 공격 그림 (준비 → 타격 → 회복)
    this.attackUntil = this.scene.time.now + 260;
    this.body.anims.play(animKey(this.spec.base, "attack"));
    this.animate();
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

  /** 13-A: 채팅 말풍선 (머리 위에 잠깐) */
  private speech?: Phaser.GameObjects.Text;
  private speechTimer?: Phaser.Time.TimerEvent;
  say(text: string) {
    const shown = [...text].length > 28 ? [...text].slice(0, 28).join("") + "…" : text;
    if (!this.speech) {
      this.speech = this.scene.add
        .text(0, this.spec.top - 24, "", {
          fontSize: "13px",
          fontFamily: "sans-serif",
          color: "#222222",
          backgroundColor: "#ffffffee",
          padding: { x: 6, y: 3 },
          wordWrap: { width: 170 },
          align: "center",
        })
        .setOrigin(0.5, 1);
      this.container.add(this.speech);
    }
    this.speech.setText(shown).setVisible(true);
    this.speechTimer?.remove();
    this.speechTimer = this.scene.time.delayedCall(4000, () => this.speech?.setVisible(false));
  }

  /** 29단계: 도우미 봇 — 작게(×0.8) · 회색 발밑 고리 · ⚙️ 이름표 */
  isBot = false;
  markBot(scale: number) {
    this.isBot = true;
    this.body.setScale(this.spec.scale * scale);
    const ry = PLAYER_RADIUS - 3;
    this.ring.clear();
    this.ring.fillStyle(0x9aa4b0, 0.35).fillEllipse(0, ry, PLAYER_RADIUS * 1.9, PLAYER_RADIUS * 0.8);
    this.ring.lineStyle(2, 0xc8d0da, 0.9).strokeEllipse(0, ry, PLAYER_RADIUS * 1.9, PLAYER_RADIUS * 0.8);
    this.label.setColor("#d8e4f0");
    this.setClass("⚙️");
  }

  /** 29단계: 봇 말풍선 (글이 있는 동안 계속, "" 이면 숨김) */
  setBubble(text: string) {
    if (!text) {
      this.speech?.setVisible(false);
      return;
    }
    this.say(text);
    this.speechTimer?.remove();
    this.speechTimer = undefined;
    this.speech?.setStyle({ backgroundColor: "#fff4c8ee" });
  }

  /** 지금 말풍선 글 (테스트·확인용) */
  get speechText() {
    return this.speech?.visible ? this.speech.text : "";
  }

  // ── 62단계: 30일 히든 보스 첫 승리 꾸미기 (1 = 별빛 망토 · 2 = 아기 별빛 용) ──
  private cloak?: Phaser.GameObjects.Image;
  private whelp?: Phaser.GameObjects.Sprite;
  private whelpHidden = false;
  setStarGift(bits: number, whelpHidden: boolean) {
    const sc = this.scene;
    const wantCloak = (bits & 1) !== 0 && sc.textures.exists("star_cloak");
    if (wantCloak && !this.cloak) {
      this.cloak = sc.add.image(0, 0, "star_cloak").setOrigin(0.5, 0.15);
      this.container.addAt(this.cloak, this.container.getIndex(this.body));
      this.placeCloak();
    } else if (!wantCloak && this.cloak) {
      this.cloak.destroy();
      this.cloak = undefined;
    }
    this.whelpHidden = whelpHidden;
    const wantWhelp = (bits & 2) !== 0 && sc.textures.exists("star_whelp");
    if (wantWhelp && !this.whelp) {
      if (!sc.anims.exists("star_whelp_fly")) sc.anims.create({ key: "star_whelp_fly", frames: sc.anims.generateFrameNumbers("star_whelp", { start: 0, end: 3 }), frameRate: 6, repeat: -1 });
      this.whelp = sc.add.sprite(this.container.x + 30, this.container.y - 30, "star_whelp", 0).setScale(0.62);
      this.whelp.play("star_whelp_fly");
    } else if (!wantWhelp && this.whelp) {
      this.whelp.destroy();
      this.whelp = undefined;
    }
    this.whelp?.setVisible(!whelpHidden && !this.ghost);
  }

  get starGiftShown() {
    return (this.cloak?.visible ? 1 : 0) | (this.whelp?.visible ? 2 : 0);
  }

  private placeCloak() {
    if (!this.cloak) return;
    const h = Math.abs(this.spec.top);
    this.cloak.setDisplaySize(h * 0.78, h * 0.78).setPosition(this.facingRight ? -3 : 3, this.spec.top * 0.62).setFlipX(this.facingRight);
    this.cloak.setVisible(!this.ghost);
  }

  /** 아기 별빛 용: 주인 어깨 뒤에서 천천히 따라오며 둥실둥실 */
  private updateWhelp() {
    const w = this.whelp;
    if (!w) return;
    w.setVisible(!this.whelpHidden && !this.ghost);
    const tx = this.container.x + (this.facingRight ? -34 : 34);
    const ty = this.container.y + this.spec.top * 0.9 + Math.sin(this.scene.time.now / 520) * 4;
    if (Math.hypot(tx - w.x, ty - w.y) > 600) w.setPosition(tx, ty);
    else w.setPosition(w.x + (tx - w.x) * 0.12, w.y + (ty - w.y) * 0.12);
    w.setFlipX(this.facingRight);
    w.setDepth(this.container.depth + 0.00002);
  }

  destroy() {
    this.cloak = undefined;
    this.whelp?.destroy();
    this.whelp = undefined;
    this.speechTimer?.remove();
    this.safeTween?.stop();
    this.tauntTween?.stop();
    this.container.destroy();
  }

  private updateDepth() {
    this.container.setDepth(this.ghost ? 800 : 10 + this.container.y / 10000 + 0.00001);
  }
}

/** 71단계: 두 색 섞기 (#rrggbb) */
function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
