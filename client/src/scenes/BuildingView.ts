import { isSoftScreen } from "../settings";
import Phaser from "phaser";
import { BuildingKind, BUILDINGS, TILE_SIZE, MERGE, mergeMul, RESOURCE_TYPES, ResourceType } from "../../../shared/src/constants";
import { HealthBar } from "./HealthBar";
import { DECOR_STILL } from "../assets/sprites";

/** 19단계: 펫 마당 그림 크기 (그림 px → 화면) */
const YARD_SCALE: Record<string, number> = { pet_house: 1.6, bowl_food: 1.5, bowl_water: 1.5 };

/** 바닥에 납작하게 깔리는 건물 (32x32, 타일 가운데). 나머지는 32x40 으로 위로 솟음 */
export const FLAT_BUILDINGS = new Set<string>(["campfire", "spike_trap", "slow_trap", "explosive_trap", "farm", "bed", "teleport_pad"]);
/** 땅바닥 건물 (사람/몬스터 아래에 그림) */
const GROUND_BUILDINGS = new Set<string>(["spike_trap", "slow_trap", "explosive_trap", "farm", "teleport_pad"]);
/** 빛 색 (불꽃 없는 조명 건물) */
const GLOW_TINT: Record<string, number> = { lamp_tower: 0xfff2b0, flame_turret: 0xff8a2a, heal_totem: 0x5cff8a, teleport_pad: 0xc070ff };
/** 불꽃이 피는 건물 */
const FIRE_BUILDINGS = new Set<string>(["campfire", "furnace", "blacksmith"]);

/** 18단계: 다 자란 농작물 */
const CROP_ICONS: Record<string, string> = { carrot: "🥕", berry: "🍓", sunflower: "🌻" };

/** 이 레벨부터 은은하게 빛남 */
const UPGRADE_GLOW_LEVEL = 5;
/** 업그레이드 레벨별 테두리 색 (2~5레벨) */
const LEVEL_COLORS = [0xffffff, 0xc8d0dc, 0xffd84a, 0x5ce0ff, 0xd070ff];

/** 건물 하나의 화면 표시 */
export class BuildingView {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private main: Phaser.GameObjects.Image;
  private bar: HealthBar;
  /** 건설 진행 막대 (파랑) */
  private progressBar: HealthBar;
  /** 완성돼야 보이는 효과 (불꽃, 빛) */
  private activeFx: Phaser.GameObjects.GameObject[] = [];
  readonly cx: number;
  readonly cy: number;
  complete = true;
  level = 1;
  /** 19단계: 놓인 칸 (옮기기) */
  tx = 0;
  ty = 0;
  private levelFx: Phaser.GameObjects.GameObject[] = [];
  private depth: number;

  constructor(private scene: Phaser.Scene, readonly kind: BuildingKind, tx: number, ty: number) {
    const x = tx * TILE_SIZE;
    const y = ty * TILE_SIZE;
    // 18단계: 2x2 건물 (상점)
    const span = (BUILDINGS[kind].size ?? 1) * TILE_SIZE;
    this.cx = x + span / 2;
    this.cy = y + span / 2;
    // 함정/농장은 땅바닥이라 사람/몬스터 아래에
    const depth = GROUND_BUILDINGS.has(kind) ? 3 : 10 + (y + span) / 10000;
    this.depth = depth;
    const texture = scene.textures.exists(kind) ? kind : "building_default";

    if (FLAT_BUILDINGS.has(kind)) {
      this.main = scene.add.image(this.cx, this.cy, texture).setDepth(depth);
    } else {
      // 가운데 아래 기준 (팩 그림은 폭이 32px 과 조금 다를 수 있음)
      this.main = scene.add.image(this.cx, y + span, texture).setOrigin(0.5, 1).setDepth(depth);
    }
    // 18단계 상점: 간판이 흔들리는 2칸 그림 (64x64 = 2x2 칸)
    if (kind === "shop" && scene.anims.exists("shop_sign")) {
      this.main.destroy();
      const sprite = scene.add.sprite(this.cx, y + span + 4, "shop_building").setOrigin(0.5, 1).setDepth(depth);
      sprite.play("shop_sign");
      this.main = sprite;
    }
    // 15단계 꾸미기 건물: 2칸 반복 애니메이션 (48px 그림, 바닥 가운데 기준)
    if (kind.startsWith("deco_") && scene.anims.exists(kind)) {
      this.main.destroy();
      const sprite = scene.add.sprite(this.cx, y + TILE_SIZE + 4, kind).setOrigin(0.5, 1).setDepth(depth);
      if (DECOR_STILL.has(kind)) sprite.setFrame(0);
      else sprite.play({ key: kind, startFrame: (tx + ty) % 2 });
      this.main = sprite;
    }
    // 42단계 그림 복권 이젤: 128 그림을 0.5배(64px) LINEAR 로, 칸 바닥 가운데 기준
    if (kind === "easel" && scene.textures.exists("easel_lottery")) {
      this.main.destroy();
      this.main = scene.add.image(this.cx, y + span + 6, "easel_lottery").setOrigin(0.5, 1).setDepth(depth);
    }
    // 19단계 밥그릇·물그릇: 작은 그림이라 칸 가운데 바닥에
    if (kind === "bowl_food" || kind === "bowl_water") this.main.setY(y + TILE_SIZE - 6);
    // 18단계: 상점 그림은 조금 크게 (2x2 칸보다 살짝 넘침)
    const full = kind === "shop" ? 1.3 : kind === "easel" ? 0.5 : YARD_SCALE[kind] ?? 1;
    this.main.setScale(0.6 * full);
    scene.tweens.add({ targets: this.main, scale: full, duration: 200, ease: "Back.Out" });
    this.objects.push(this.main);

    if (FIRE_BUILDINGS.has(kind)) this.createFire(depth);
    else if (BUILDINGS[kind].light) this.createGlow(BUILDINGS[kind].light!, GLOW_TINT[kind] ?? 0xffd27a);
    // 버프 깃발: 깃발이 펄럭임
    if (kind === "war_banner") {
      this.scene.tweens.add({ targets: this.main, scaleX: { from: 1, to: 0.94 }, duration: 380, yoyo: true, repeat: -1, ease: "Sine.InOut", delay: 220 });
    }

    const barW = span > TILE_SIZE ? 48 : 26;
    this.bar = new HealthBar(scene, this.cx, y - 12, barW, 0x4cd964);
    this.bar.bg.setDepth(depth + 0.001);
    this.bar.fill.setDepth(depth + 0.002);
    this.bar.set(1);
    this.progressBar = new HealthBar(scene, this.cx, y - 7, barW, 0x5ab4ff, true);
    this.progressBar.bg.setDepth(depth + 0.001);
    this.progressBar.fill.setDepth(depth + 0.002);
    this.progressBar.set(1);
  }

  /** 불꽃 + 주변 빛 (모닥불, 화로) */
  private createFire(depth: number) {
    const def = BUILDINGS[this.kind];
    const campfire = this.kind === "campfire";
    const flame = this.scene.add
      .image(this.cx, campfire ? this.cy + 2 : this.cy + 8, "flame")
      .setOrigin(0.5, 1)
      .setScale(campfire ? 1 : 0.6)
      .setDepth(depth + 0.0001);
    this.scene.tweens.add({
      targets: flame,
      scaleY: { from: (campfire ? 1 : 0.6) * 0.85, to: (campfire ? 1 : 0.6) * 1.2 },
      duration: 180,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
    // 주변을 데우는 은은한 빛 (가산 혼합). 밝기 자체는 NightOverlay 가 어둠을 지워서 만든다 → 너무 하얗게 뜨지 않게 약하게
    const r = (def.light ?? 100) * 1.3;
    const glow = this.scene.add
      .image(this.cx, this.cy, "glow")
      .setDisplaySize(r, r)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(5);
    this.scene.tweens.add({ targets: glow, alpha: { from: 0.22, to: 0.32 }, duration: 220, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    this.activeFx.push(flame, glow);
    this.objects.push(flame, glow);
  }

  /** 조명탑/감시탑: 불꽃 없이 빛만 */
  private createGlow(light: number, tint: number) {
    const r = light * 1.1;
    const glow = this.scene.add
      .image(this.cx, this.cy, "glow")
      .setDisplaySize(r, r)
      .setTint(tint)
      .setAlpha(0.25)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(5);
    this.activeFx.push(glow);
    this.objects.push(glow);
  }

  /** 건설 진행도 (0~100). 짓는 중에는 반투명 + 파란 막대, 기능 효과는 꺼짐 */
  setProgress(progress: number) {
    this.complete = progress >= 100;
    this.main.setAlpha(this.complete ? 1 : 0.35 + (progress / 100) * 0.4);
    this.progressBar.set(progress / 100, !this.complete);
    for (const o of this.activeFx) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(this.complete);
  }

  /** 텔레포트 패드: 짝이 있으면 밝게 돌고, 없으면 흐리게 */
  setLinked(linked: boolean) {
    if (this.kind !== "teleport_pad") return;
    this.scene.tweens.killTweensOf(this.main);
    this.main.setScale(1).setAngle(0);
    if (linked) {
      this.main.clearTint();
      this.scene.tweens.add({ targets: this.main, angle: 360, duration: 4000, repeat: -1 });
    } else {
      this.main.setTint(0x777788);
    }
  }

  /**
   * 9단계 업그레이드 레벨: 레벨마다 테두리 색이 바뀌고(은 → 금 → 하늘 → 보라),
   * 위에 레벨 점이 늘어나며 살짝 커짐. 5레벨은 빛남.
   */
  setLevel(level: number, animate = false) {
    if (level === this.level && !animate) return;
    this.level = level;
    this.levelFx.forEach((o) => {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    });
    this.levelFx = [];
    const scale = 1 + 0.04 * (level - 1);
    this.main.setScale(scale);
    if (level <= 1) return;
    const color = LEVEL_COLORS[Math.min(level, LEVEL_COLORS.length) - 1];
    const x = this.cx - TILE_SIZE / 2;
    const y = this.cy - TILE_SIZE / 2;
    const trim = this.scene.add.graphics().setDepth(this.depth + 0.0005);
    trim.lineStyle(3, 0x000000, 0.45).strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    trim.lineStyle(2, color, 0.95).strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    // 레벨 점 (◆)
    const n = level - 1;
    const py = FLAT_BUILDINGS.has(this.kind) ? y + 3 : y - 4;
    for (let i = 0; i < n; i++) {
      const px = this.cx - (n - 1) * 3.5 + i * 7;
      trim.fillStyle(0x000000, 0.6).fillTriangle(px, py - 4, px + 4, py, px, py + 4).fillTriangle(px, py - 4, px - 4, py, px, py + 4);
      trim.fillStyle(color, 1).fillTriangle(px, py - 3, px + 3, py, px, py + 3).fillTriangle(px, py - 3, px - 3, py, px, py + 3);
    }
    this.levelFx.push(trim);
    if (level >= UPGRADE_GLOW_LEVEL) {
      const glow = this.scene.add.image(this.cx, this.cy, "glow").setTint(color).setDisplaySize(72, 72).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35).setDepth(5);
      this.scene.tweens.add({ targets: glow, alpha: 0.15, duration: 800, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.levelFx.push(glow);
    }
    if (animate) {
      this.main.setScale(scale * 1.25);
      this.scene.tweens.add({ targets: this.main, scale, duration: 300, ease: "Back.Out" });
    }
  }

  /** 문: 플레이어가 지나가는 중이면 열린 것처럼 반투명 */
  setOpen(open: boolean) {
    if (this.kind !== "door" || !this.complete) return;
    this.main.setAlpha(open ? 0.35 : 1);
  }

  /** 포탑이 쏠 때 살짝 반동 */
  recoil() {
    // 13-A: 이미 움찔하는 중이면 새로 만들지 않고, 화면 밖이면 건너뜀
    const now = this.scene.time.now;
    if (now < this.recoilUntil) return;
    const v = this.scene.cameras.main.worldView;
    if (this.main.x < v.x - 60 || this.main.x > v.right + 60 || this.main.y < v.y - 60 || this.main.y > v.bottom + 60) return;
    this.recoilUntil = now + 120;
    this.scene.tweens.add({ targets: this.main, scaleY: 0.92, duration: 60, yoyo: true });
  }
  private recoilUntil = 0;

  setHp(hp: number, maxHp: number, prevHp?: number) {
    this.bar.set(hp / maxHp);
    if (prevHp !== undefined && hp < prevHp) {
      // 33단계 부드러운 화면: 빨간 대신 하얗게 짧게
      if (isSoftScreen()) this.main.setTintFill(0xffffff);
      else this.main.setTint(0xff9090);
      this.scene.time.delayedCall(isSoftScreen() ? 60 : 90, () => this.main.clearTint());
      const ox = this.main.x;
      this.scene.tweens.add({ targets: this.main, x: ox + 2, duration: 40, yoyo: true, repeat: 1, onComplete: () => this.main.setX(ox) });
    }
  }

  /** 18단계 농장: 심은 농작물 (자라는 새싹 → 다 자라면 통통 튀는 열매) */
  private cropIcon?: Phaser.GameObjects.Text;
  private cropKey = "";
  setCrop(crop: string, grow: number) {
    const ripe = !!crop && grow >= 100;
    const key = crop ? `${crop}:${ripe}` : "";
    if (!crop) {
      this.cropIcon?.destroy();
      this.cropIcon = undefined;
      this.cropKey = "";
      return;
    }
    if (key !== this.cropKey) {
      this.cropIcon?.destroy();
      const icon = ripe ? CROP_ICONS[crop] ?? "🌱" : "🌱";
      this.cropIcon = this.scene.add
        .text(this.cx, this.cy - 4, icon, { fontSize: ripe ? "20px" : "16px" })
        .setOrigin(0.5, 0.8)
        .setDepth(10 + this.cy / 10000);
      this.objects.push(this.cropIcon);
      if (ripe) {
        this.scene.tweens.add({ targets: this.cropIcon, y: this.cy - 10, duration: 420, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      }
      this.cropKey = key;
    }
    // 새싹은 자랄수록 커짐
    if (!ripe) this.cropIcon!.setScale(0.5 + (Math.min(99, grow) / 100) * 0.6);
  }

  /** 19단계 꾸미기: 좌우 돌림 */
  setRot(rot: number) {
    (this.main as Phaser.GameObjects.Image).setFlipX(rot % 2 === 1);
  }

  /** 29-2단계: "봇이 건드리지 않기" 자물쇠 */
  private lockFx?: Phaser.GameObjects.Text;
  botLock = false;
  setBotLock(on: boolean) {
    this.botLock = on;
    this.lockFx?.destroy();
    this.lockFx = undefined;
    if (!on) return;
    const n = BUILDINGS[this.kind as keyof typeof BUILDINGS]?.size ?? 1;
    this.lockFx = this.scene.add
      .text(this.cx - (n * TILE_SIZE) / 2 + 7, this.cy - (n * TILE_SIZE) / 2 + 7, "🔒", { fontSize: "12px" })
      .setOrigin(0.5)
      .setDepth(this.depth + 0.003)
      .setResolution(2);
  }

  /**
   * 61단계 표시 비트 (Building.fx): 1 짓기 차례 기다림(⏳) · 2 보호막(옅은 하늘색 막) · 4 장인의 손길(금빛 망치) · 8 긴급 시공(⚡)
   * 빨강·빠른 깜빡임 없이 — 천천히 숨 쉬듯만
   */
  private fxObjs: Phaser.GameObjects.GameObject[] = [];
  fx = 0;
  setFx(fx: number) {
    if (fx === this.fx) return;
    this.fx = fx;
    this.fxObjs.forEach((o) => {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    });
    this.fxObjs = [];
    if (!fx) return;
    const n = BUILDINGS[this.kind as keyof typeof BUILDINGS]?.size ?? 1;
    const half = (n * TILE_SIZE) / 2;
    if (fx & 2) {
      const bubble = this.scene.add
        .ellipse(this.cx, this.cy, n * TILE_SIZE + 14, n * TILE_SIZE + 14, 0x9fdcff, 0.16)
        .setStrokeStyle(2, 0xbfe8ff, 0.8)
        .setDepth(this.depth + 0.004);
      this.scene.tweens.add({ targets: bubble, alpha: { from: 0.75, to: 1 }, duration: 1400, yoyo: true, repeat: -1 });
      this.fxObjs.push(bubble);
    }
    const icons = `${fx & 1 ? "⏳" : ""}${fx & 8 ? "⚡" : ""}`;
    if (icons) {
      this.fxObjs.push(
        this.scene.add.text(this.cx + half - 6, this.cy - half + 6, icons, { fontSize: "12px" }).setOrigin(1, 0.5).setDepth(this.depth + 0.005).setResolution(2),
      );
    }
    if (fx & 4) {
      // 장인의 손길: 포탑 위 금빛 망치 (천천히 위아래)
      const glow = this.scene.add.image(this.cx, this.cy - half - 8, "glow").setDisplaySize(34, 34).setTint(0xffd56a).setAlpha(0.45).setBlendMode(Phaser.BlendModes.ADD).setDepth(this.depth + 0.005);
      const ham = this.scene.add.text(this.cx, this.cy - half - 8, "🔨", { fontSize: "16px" }).setOrigin(0.5).setDepth(this.depth + 0.006).setResolution(2);
      ham.setTint(0xffe08a);
      this.scene.tweens.add({ targets: [ham, glow], y: "-=4", duration: 1200, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      this.fxObjs.push(glow, ham);
    }
  }

  /** 21단계: 합친 단계 — 단계별 색 + "×10" 표시 */
  private mergeFx: Phaser.GameObjects.GameObject[] = [];
  merged = 0;
  setMerged(tier: number, animate = false) {
    this.merged = tier;
    this.mergeFx.forEach((o) => {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    });
    this.mergeFx = [];
    if (tier <= 0) {
      this.main.clearTint();
      return;
    }
    const color = MERGE.colors[Math.min(tier, MERGE.colors.length) - 1];
    this.main.setTint(color);
    const ring = this.scene.add.image(this.cx, this.cy, "glow").setTint(color).setDisplaySize(64, 64).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.4).setDepth(5);
    this.scene.tweens.add({ targets: ring, alpha: 0.18, duration: 900, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    const label = this.scene.add
      .text(this.cx + 13, this.cy + 15, `×${mergeMul(tier)}`, { fontSize: "10px", fontStyle: "bold", color: "#ffffff", stroke: "#000000", strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(this.depth + 0.002)
      .setResolution(2);
    this.mergeFx.push(ring, label);
    if (animate) {
      this.main.setScale(1.4);
      this.scene.tweens.add({ targets: this.main, scale: 1 + 0.04 * (this.level - 1), duration: 400, ease: "Back.Out" });
    }
  }

  /** 21단계 화로: 고른 광석 아이콘 */
  private oreIcon?: Phaser.GameObjects.Text;
  setOre(ore: string) {
    if (this.kind !== "furnace") return;
    const icon = ore && ore in RESOURCE_TYPES ? RESOURCE_TYPES[ore as ResourceType].icon : "";
    if (!icon) {
      this.oreIcon?.destroy();
      this.oreIcon = undefined;
      return;
    }
    if (!this.oreIcon) {
      this.oreIcon = this.scene.add.text(this.cx - 12, this.cy - 14, "", { fontSize: "12px" }).setOrigin(0.5).setDepth(this.depth + 0.002);
      this.objects.push(this.oreIcon);
    }
    this.oreIcon.setText(icon);
  }

  /** 19단계 우체통: 편지가 오면 깃발 칸 + 💌 */
  private letterIcon?: Phaser.GameObjects.Text;
  setLetter(on: boolean) {
    if (this.kind !== "deco_mailbox") return;
    (this.main as Phaser.GameObjects.Sprite).setFrame(on ? 1 : 0);
    if (on && !this.letterIcon) {
      this.letterIcon = this.scene.add.text(this.cx, this.cy - 34, "💌", { fontSize: "16px" }).setOrigin(0.5).setDepth(this.depth + 0.001);
      this.scene.tweens.add({ targets: this.letterIcon, y: this.cy - 40, duration: 500, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.objects.push(this.letterIcon);
    } else if (!on && this.letterIcon) {
      this.letterIcon.destroy();
      this.letterIcon = undefined;
    }
  }

  get hasLetter() {
    return !!this.letterIcon;
  }

  /** 19단계 밥그릇: 남은 시간 표시 */
  private fillLabel?: Phaser.GameObjects.Text;
  setFill(sec: number) {
    if (this.kind !== "bowl_food") return;
    if (!this.fillLabel) {
      this.fillLabel = this.scene.add
        .text(this.cx, this.cy - 18, "", { fontSize: "10px", fontStyle: "bold", color: "#fff", stroke: "#5a2f48", strokeThickness: 3 })
        .setOrigin(0.5, 1)
        .setDepth(this.depth + 0.001)
        .setResolution(2);
      this.objects.push(this.fillLabel);
    }
    this.fillLabel.setText(sec > 0 ? `🍪 ${Math.ceil(sec / 60)}분` : "🍪 비었어요");
    this.fillLabel.setColor(sec > 0 ? "#fff3c0" : "#ffd0e0");
  }

  /** 19단계 그네: 누가 올라서 있으면 흔들흔들 */
  private swingTween?: Phaser.Tweens.Tween;
  setSwinging(on: boolean) {
    if (this.kind !== "deco_swing" || on === !!this.swingTween) return;
    const sprite = this.main as Phaser.GameObjects.Sprite;
    if (on) {
      if (this.scene.anims.exists(this.kind)) sprite.play(this.kind);
      sprite.anims.msPerFrame = 260;
      this.swingTween = this.scene.tweens.add({ targets: sprite, angle: { from: -6, to: 6 }, duration: 520, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    } else {
      this.swingTween?.stop();
      this.swingTween = undefined;
      sprite.anims.stop();
      sprite.setFrame(0).setAngle(0);
    }
  }

  get swinging() {
    return !!this.swingTween;
  }

  destroy(quiet = false) {
    // 무너지는 먼지 (19단계: 옮기기 · 돌리기는 조용히)
    for (let i = 0; i < (quiet ? 0 : 5); i++) {
      const p = this.scene.add
        .image(this.cx + Phaser.Math.Between(-10, 10), this.cy + Phaser.Math.Between(-10, 10), "puff")
        .setDepth(50)
        .setTint(this.kind === "gold_wall" ? 0xf2d060 : this.kind === "stone_wall" || this.kind === "iron_wall" ? 0xaaaaaa : 0xb08050);
      this.scene.tweens.add({
        targets: p,
        y: p.y - 14,
        scale: 1.8,
        alpha: 0,
        duration: 450,
        delay: i * 30,
        onComplete: () => p.destroy(),
      });
    }
    this.objects.forEach((o) => o.destroy());
    this.levelFx.forEach((o) => {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    });
    this.mergeFx.forEach((o) => {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    });
    this.lockFx?.destroy();
    this.fxObjs.forEach((o) => {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    });
    this.bar.destroy();
    this.progressBar.destroy();
  }
}
