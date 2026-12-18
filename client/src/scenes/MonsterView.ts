import { isSoftScreen } from "../settings";
import Phaser from "phaser";
import { AFFIXES, aiName, ELITE, parseAffixes, MONSTERS, MonsterKind, parseFortLook, PLAYER_RADIUS, RIVAL_KEYS, RIVALS, TILE_SIZE } from "../../../shared/src/constants";
import { Interpolator } from "../net/Interpolator";
import { HealthBar } from "./HealthBar";
import { animKey, fortTexture, MONSTER_SPRITES, playerSprite, rivalHallKey, SpriteSpec } from "../assets/sprites";
import { FOX_FAN } from "../../../shared/src/data/gentfox";

/** 22단계: AI 마을 정보 (schema team 1~6 · 건물 그림 · 업그레이드 단계) */
export interface RivalLook {
  team: number;
  look: string;
  lv: number;
  /** 24단계: 팀 색 (AI 플레이어 테두리 · 이름표) */
  color?: number;
}

/** 밤에 몬스터 몸에 입히는 포근한 남색 (어둠이 짙을수록 이 색에 가까워짐, 무섭지 않게 살짝만) */
const NIGHT_TINT = 0xa8b0e8;
/** 보스 후광: 부드러운 별빛 노랑 */
const BOSS_HALO = 0xffe9a0;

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

/** 62단계: 수호자 그림 이름 (체력 50% 아래는 <이름>_rage) */
const GUARDIAN_LOOK: Partial<Record<string, string>> = {
  fire_guardian: "fire_guardian", frost_guardian: "frost_guardian", venom_guardian: "venom_guardian", shadow_guardian: "shadow_guardian", venom_clone: "venom_guardian",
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
/** 28단계: 화면 밖 몬스터 갱신 간격 (ms) */
const OFF_SCREEN_MS = 100;

export class MonsterView {
  /** 11단계: Ninja Adventure 스프라이트 (걷기·공격·피격 애니메이션) */
  private body: Phaser.GameObjects.Sprite;
  private sprite?: SpriteSpec;
  /** 그림 기본 배율 (엘리트/페이즈 배율은 여기에 곱함) */
  private baseScale = 1;
  private movingUntil = 0;
  /** 공격/피격 애니메이션 중 (걷기로 덮어쓰지 않음) */
  private actionUntil = 0;
  private halo?: Phaser.GameObjects.Image;
  private darkness = 0;
  /** 그림 파일이 없을 때(대체 그림)만 쓰는 눈 */
  private eyes?: Phaser.GameObjects.Image;
  private bar: HealthBar;
  private container: Phaser.GameObjects.Container;
  private interp: Interpolator;
  private facingRight = true;
  private lunge = { x: 0, y: 0 };
  /** 체력바 높이 (머리 위) */
  private topY = 0;

  private look: (typeof LOOKS)[string];
  readonly boss: boolean;
  private slowed = false;
  /** 엘리트 변종: 크고 금빛으로 빛남 */
  elite = false;
  private aura?: Phaser.GameObjects.Image;
  private ring?: Phaser.GameObjects.Image;
  /** 36단계: 체력바를 컨테이너 밖에 따로 그리나 · 몸 기준 막대 높이 */
  private floatBar = false;
  private barY = 0;
  readonly flying: boolean;
  /** 17단계: 몬스터 진지 (구조물) */
  readonly structure: boolean;
  /** 땅속 (흙더미로 표시, 공격 불가) */
  burrowed = false;
  private shadow?: Phaser.GameObjects.Image;
  /** 37단계: 풀에서 빌린 그림 묶음 (보통 몬스터) — destroy 때 풀로 돌려줌 */
  private parts?: Parts;

  /** 22단계: AI 마을 건물 (마을 색을 입힌 건물 그림) */
  readonly rivalBuilding: boolean;
  private rivalKey?: string;
  /** 마을 색 (건물 그림에 곱함) */
  private baseTint = 0xffffff;
  /** 25단계: 움직이지 않는 요새 건물 — 가벼운 update */
  private settled = false;
  /** 25단계: 마을 색 (요새 깃발·방패 · 집 그림 tint) */
  private teamColor = 0xffffff;
  private lvText?: Phaser.GameObjects.Text;
  private hpShown = true;

  /** 24단계: AI 플레이어 (직업 그림 + 팀 색 테두리 + 이름표) */
  readonly aiCls?: string;
  private outline?: Phaser.GameObjects.Sprite;
  private aiLabel?: Phaser.GameObjects.Text;
  private outlineFrame?: Phaser.Textures.Frame;

  constructor(private scene: Phaser.Scene, readonly kind: MonsterKind, x: number, y: number, rival?: RivalLook) {
    const def = MONSTERS[kind];
    this.rivalBuilding = !!def.rival && !!def.structure;
    this.rivalKey = rival && rival.team > 0 ? RIVAL_KEYS[rival.team - 1] : undefined;
    const r = def.radius;
    this.boss = !!def.boss;
    this.flying = !!def.flying;
    this.look = LOOKS[kind] ?? LOOKS.zombie;
    this.interp = new Interpolator(x, y);
    this.aiCls = kind === "rv_ai" ? rival?.look || "warrior" : undefined;
    const sprite = this.aiCls ? playerSprite(this.aiCls) : MONSTER_SPRITES[kind];
    this.structure = !!def.structure;
    // 37단계: 보통 몬스터는 풀에서 그림·그림자·체력바·컨테이너를 빌려 씀 (밤 웨이브가 몰려올 때 새로 만들지 않게)
    const parts = !this.rivalBuilding && !this.structure && !this.boss && !this.aiCls ? takeParts(scene) : undefined;
    this.parts = parts;
    if (this.rivalBuilding) {
      // 22단계: AI 마을 건물 — 기존 건물 그림에 마을 색. 촌장 집은 마을 그림 (2x2 칸)
      this.body = scene.add.sprite(0, 0, "zombie");
      this.teamColor = rival?.color ?? (this.rivalKey ? RIVALS[this.rivalKey as keyof typeof RIVALS].tint : 0xffffff);
      this.setRivalLook(rival?.look ?? "", rival?.lv ?? 1);
    } else if (this.structure && !(sprite && scene.textures.exists(animKey(sprite.base, "walk")))) {
      // 17단계: 몬스터 진지 (움직이지 않음, 깃발만 펄럭)
      this.body = scene.add.sprite(0, 26, "adv_camp", 0).setOrigin(0.5, 0.78).setScale(1.5);
      this.baseScale = 1.5;
      if (scene.anims.exists("adv_camp_idle")) this.body.anims.play("adv_camp_idle");
    } else if (sprite && scene.textures.exists(animKey(sprite.base, "walk"))) {
      this.sprite = sprite;
      this.baseScale = sprite.scale;
      this.body = (parts ? parts.body.setTexture(animKey(sprite.base, "walk"), 0) : scene.add.sprite(0, 0, animKey(sprite.base, "walk"), 0)).setOrigin(0.5, sprite.originY).setScale(sprite.scale);
      this.body.anims.play(animKey(sprite.base, "walk"));
    } else {
      // 그림 파일이 없으면 예전처럼 코드로 그린 텍스처
      const key = scene.textures.exists(kind) ? kind : "zombie";
      if (parts) {
        parts.body.anims.stop();
        this.body = parts.body.setTexture(key).setOrigin(0.5).setScale(1);
      } else this.body = scene.add.sprite(0, 0, key);
    }
    this.topY = this.rivalBuilding ? (kind === "rv_hall" ? -40 : -22) : this.structure && !this.sprite ? -88 : sprite ? sprite.top - 6 : -r - 8;
    const barW = this.boss ? 24 : this.rivalBuilding ? (kind === "rv_hall" ? 60 : 28) : this.structure && !this.sprite ? 100 : Math.max(24, r * 2);
    this.bar = parts ? parts.bar.reset(barW, 0xff8aa8) : new HealthBar(scene, 0, this.topY, barW, 0xff8aa8);
    this.bar.set(1);
    // AI 마을 건물: 다치기 전에는 체력바를 숨김 (벽이 많아서)
    if (this.rivalBuilding) this.showBar(false);
    // 보스는 화면 위 큰 체력바로 표시 (62단계: 덩굴 여왕의 가짜 분신도 진짜처럼)
    if (this.boss || kind === "venom_clone") this.bar.setOwnerVisible(false);
    // 36단계: 움직이는 보통 몬스터의 체력바는 컨테이너 밖 한 층(위)에 모아 그림 → 체력바끼리 한 번에 묶여 그려짐
    //         (몬스터 그림 사이사이에 끼어 있으면 폰에서는 몬스터마다 그리기 호출이 2번씩 늘어남)
    this.floatBar = !this.boss && !this.rivalBuilding && !this.structure;
    this.barY = this.topY;
    if (this.floatBar) this.bar.setDepth(BAR_DEPTH).setPosition(x, y + this.barY);
    if (parts) {
      this.container = parts.container.setPosition(x, y);
      this.container.addToDisplayList();
      for (const o of this.bar.objects) o.addToDisplayList();
    } else this.container = scene.add.container(x, y, this.floatBar ? [this.body] : [this.body, ...this.bar.objects]);
    if (kind === "rv_hall") {
      // 업그레이드 단계 (작은 숫자) — 25단계: 벽·탑이 많아져서 촌장 집에만
      this.lvText = scene.add.text(kind === "rv_hall" ? 26 : 11, kind === "rv_hall" ? 22 : 9, "", { fontSize: "10px", fontStyle: "bold", color: "#ffffff", stroke: "#000000", strokeThickness: 3 }).setOrigin(0.5);
      this.container.add(this.lvText);
      this.setRivalLv(rival?.lv ?? 1);
    }
    // 발밑 그림자 (날아다니는 몹은 땅에 흐리게, 몸은 떠 있음)
    if (parts) {
      this.shadow = parts.shadow.setPosition(0, r * 0.55).setDisplaySize(r * 2.1, r * 0.75).setAlpha(this.flying ? 0.35 : 0.7);
    } else if (!this.structure) {
      this.shadow = scene.add.image(0, r * 0.55, "shadow").setDisplaySize(r * 2.1, r * 0.75).setAlpha(this.flying ? 0.35 : 0.7);
      this.container.addAt(this.shadow, 0);
    }
    if (this.flying) this.body.setY(-FLY_HEIGHT);
    if (this.aiCls && sprite) this.makeAiLook(rival?.color ?? 0xffffff, rival?.lv ?? 1, sprite);
    // 보스: 부드러운 별빛 후광. 밤의 어둠 위에 그려서 어두울수록 진하게 번짐
    if (this.boss || kind === "venom_clone") {
      this.halo = scene.add.image(x, y, "glow").setTint(BOSS_HALO).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(r * 6.5, r * 6.5).setAlpha(0.25).setDepth(938);
      scene.tweens.add({ targets: this.halo, scale: this.halo.scale * 1.12, duration: 700, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }
    // 그림 파일이 없을 때만: 예전처럼 코드로 그린 눈
    if (!this.sprite && !this.structure) this.eyes = scene.add.image(x, y, "eyes").setDepth(950).setAlpha(0.9).setScale(this.look.eyeScale ?? 1);

    // 등장 연출 (보스는 커지면서)
    this.container.setAlpha(0);
    scene.tweens.add({ targets: this.container, alpha: 1, duration: this.boss ? 900 : 400 });
    if (this.boss) {
      this.body.setScale(this.baseScale * 0.3);
      scene.tweens.add({ targets: this.body, scale: this.baseScale, duration: 900, ease: "Back.Out" });
    }
  }

  /**
   * 24단계: AI 플레이어 — 몸 뒤에 팀 색 실루엣(테두리), 발밑 팀 색 고리, 머리 위 이름표 "AI 사냥꾼 Lv12"
   */
  private makeAiLook(color: number, lv: number, sp: SpriteSpec) {
    const ry = PLAYER_RADIUS - 3;
    const ring = this.scene.add.graphics();
    ring.fillStyle(color, 0.35).fillEllipse(0, ry, PLAYER_RADIUS * 2.2, PLAYER_RADIUS * 0.95);
    ring.lineStyle(2, color, 0.95).strokeEllipse(0, ry, PLAYER_RADIUS * 2.2, PLAYER_RADIUS * 0.95);
    this.outline = this.scene.add.sprite(0, 1, this.body.texture.key, 0).setOrigin(0.5, sp.originY).setScale(sp.scale * 1.12).setTintFill(color);
    const at = this.container.getIndex(this.body);
    this.container.addAt(this.outline, at);
    this.container.addAt(ring, at);
    const hex = `#${color.toString(16).padStart(6, "0")}`;
    this.aiLabel = this.scene.add
      .text(0, this.topY - 5, aiName(this.aiCls!, lv), { fontSize: "11px", fontFamily: "sans-serif", fontStyle: "bold", color: hex, stroke: "#000000", strokeThickness: 3 })
      .setOrigin(0.5, 1);
    this.container.add(this.aiLabel);
  }

  // ───────────────────────── 25단계: 매복 (풀숲) · 사냥꾼 ─────────────────────────
  private bush?: Phaser.GameObjects.Image;
  private hunterTag?: Phaser.GameObjects.GameObject[];
  /** 45단계: 신사의 결투 남은 횟수 (🧤×2 · 🧤×1 · 기다리는 초) — 보스 머리 위 */
  private gloveTag?: Phaser.GameObjects.Text;
  setGloveTag(text: string) {
    if (!text) {
      this.gloveTag?.setVisible(false);
      return;
    }
    if (!this.gloveTag) {
      this.gloveTag = this.scene.add
        .text(0, this.topY - 30, "", { fontSize: "15px", fontStyle: "bold", color: "#fff3c4", stroke: "#4a2f6a", strokeThickness: 4 })
        .setOrigin(0.5, 1);
      this.container.add(this.gloveTag);
    }
    if (this.gloveTag.text !== text) this.gloveTag.setText(text);
    this.gloveTag.setVisible(true);
  }

  /** 26단계: 정예 특성 이름표 · 보호막 */
  private affixTag?: Phaser.GameObjects.Text;
  private shieldFx?: Phaser.GameObjects.Arc;
  /** 테스트·확인용: 지금 이름표 */
  affixText = "";
  private wildLook = "";

  /** 들판 몬스터 겉모습: "lurk" = 풀숲에 숨음 (몸은 안 보이고 풀숲만 바스락), "hunter" = 끝까지 쫓아오는 사냥꾼 표시 */
  setWildLook(look: string) {
    if (this.rivalBuilding || this.aiCls || look === this.wildLook) return;
    const was = this.wildLook;
    this.wildLook = look;
    if (look === "lurk") {
      makeBushTexture(this.scene);
      this.bush = this.scene.add.image(0, 8, "ambush_bush").setOrigin(0.5, 1);
      this.container.add(this.bush);
      this.container.each((o: Phaser.GameObjects.GameObject) => {
        if (o !== this.bush) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(false);
      });
      this.showBar(false);
      this.scene.tweens.add({ targets: this.bush, angle: { from: -4, to: 4 }, duration: 380 + Math.random() * 200, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      return;
    }
    if (was === "lurk" && this.bush) {
      // 튀어나옴: 풀숲이 흩어지고 몸이 보임
      const b = this.bush;
      this.bush = undefined;
      this.scene.tweens.killTweensOf(b);
      this.scene.tweens.add({ targets: b, scale: 1.6, alpha: 0, duration: 260, onComplete: () => b.destroy() });
      this.container.each((o: Phaser.GameObjects.GameObject) => {
        if (o !== b) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(true);
      });
      this.showBar(true);
      this.hpShown = true;
    }
    if (look === "hunter" && !this.hunterTag) {
      const r = MONSTERS[this.kind].radius;
      // 34단계: 부드러운 화면이면 빨강 대신 연한 주황, 깜박이지 않음
      const soft = isSoftScreen();
      const rc = soft ? 0xffa040 : 0xff3b30;
      // 36단계: 한 번 그려 둔 그림으로 (Graphics 대신)
      const rw = Math.round(r * 2.6);
      const rh = Math.round(r * 1.1);
      const ring = this.scene.add.image(0, r * 0.55, ringTexture(this.scene, `hunter_ring_${rw}_${rh}_${rc}`, rw + 8, rh + 8, (g, cx, cy) => {
        g.lineStyle(3, rc, 0.95).strokeEllipse(cx, cy, rw, rh);
        g.fillStyle(rc, 0.22).fillEllipse(cx, cy, rw, rh);
      }));
      const label = takeLabel(this.scene, `🎯 사냥꾼 ${MONSTERS[this.kind].name}`, "12px", soft ? "#ffb14a" : "#ff6a5a").setPosition(0, this.topY - 6);
      this.container.addAt(ring, 0);
      this.container.add(label);
      this.hunterTag = [ring, label];
      if (soft) ring.setAlpha(0.85);
      else this.scene.tweens.add({ targets: ring, alpha: { from: 1, to: 0.45 }, duration: 420, yoyo: true, repeat: -1 });
    }
  }

  /** 26단계: 정예 특성 이름표 ("💨빠른 · 💥폭발하는 늑대") — 멀수록 특성이 많음 */
  setAffix(keys: string) {
    const list = parseAffixes(keys);
    const text = list.length ? `${list.map((k) => AFFIXES[k].icon + AFFIXES[k].name).join(" · ")} ${MONSTERS[this.kind]?.name ?? ""}` : "";
    if (text === this.affixText) return;
    this.affixText = text;
    // 37단계: 이름표는 풀에서 (같은 글이면 다시 그리지 않음 — 글 그리기·텍스처 올리기가 웨이브 렉의 큰 몫이었음)
    if (this.affixTag) {
      this.container.remove(this.affixTag);
      giveLabel(this.affixTag);
      this.affixTag = undefined;
    }
    if (!text) return;
    const color = list.length >= 3 ? "#ff9f43" : list.length === 2 ? "#ffd84a" : "#fff2b0";
    this.affixTag = takeLabel(this.scene, text, "11px", color).setVisible(this.detail);
    this.container.add(this.affixTag);
    this.affixTag.y = this.topY * ELITE.sizeMul - 10;
  }

  /** 26단계: 보호막 켜짐 (파란 방울) */
  setShield(on: boolean) {
    if (!on) {
      if (this.shieldFx) {
        this.scene.tweens.killTweensOf(this.shieldFx);
        this.shieldFx.destroy();
        this.shieldFx = undefined;
      }
      return;
    }
    if (this.shieldFx) return;
    const r = MONSTERS[this.kind].radius * ELITE.sizeMul + 10;
    // 62단계: 불새 화로 보호막은 주황빛 (빨강 없이)
    const fire = this.kind === "fire_guardian";
    this.shieldFx = this.scene.add.circle(0, -r * 0.35, r).setStrokeStyle(3, fire ? 0xffd27a : 0x9ad0ff, 0.95).setFillStyle(fire ? 0xffb347 : 0x6fb6ff, 0.22);
    this.container.add(this.shieldFx);
    this.scene.tweens.add({ targets: this.shieldFx, alpha: { from: 1, to: 0.6 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.InOut" }); // 55단계: 천천히
  }

  get lurking() {
    return this.wildLook === "lurk";
  }

  /** AI 플레이어 레벨업 → 이름표 */
  setAiLevel(lv: number) {
    if (this.aiCls) this.aiLabel?.setText(aiName(this.aiCls, lv));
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
    if (this.rivalBuilding) this.showBar(hp < maxHp - 0.5);
  }

  private showBar(on: boolean) {
    if (on === this.hpShown) return;
    this.hpShown = on;
    this.bar.setOwnerVisible(on);
  }

  /** 22단계: AI 마을 건물 그림 (업그레이드되면 바뀜: 나무 벽 → 돌 벽 …) */
  setRivalLook(look: string, lv = 1) {
    if (!this.rivalBuilding) return;
    const fort = parseFortLook(look);
    if (fort) {
      // 25단계: 요새 그림 (마을 색을 입힌 깃발·방패). 아래 가운데가 칸 바닥 (촌장 집은 2x2 칸 바닥)
      this.body.setTexture(fortTexture(this.scene, fort.tier, fort.part, this.teamColor)).setOrigin(0.5, 1).setScale(1);
      this.body.setPosition(0, this.kind === "rv_hall" ? TILE_SIZE : TILE_SIZE / 2);
      this.baseTint = 0xffffff;
      this.baseScale = 1;
      this.applyTint();
      this.setRivalLv(lv);
      return;
    }
    this.baseTint = this.kind === "rv_hall" ? 0xffffff : this.teamColor;
    if (this.kind === "rv_hall") {
      const key = this.rivalKey ?? "penguin";
      // 촌장 집: 64x64, 가운데가 칸 모서리 (2x2 칸을 덮음)
      this.body.setTexture(rivalHallKey(key, look === "ruined")).setOrigin(0.5, 1).setPosition(0, TILE_SIZE);
      this.body.setScale(1);
    } else {
      const tex = this.scene.textures.exists(look) ? look : "building_default";
      this.body.setTexture(tex).setOrigin(0.5, 1).setPosition(0, TILE_SIZE / 2);
      if (this.kind === "rv_trap") this.body.setAlpha(0.85);
      // 기존 건물 그림 폭에 맞춤 (팩 그림은 32px 이 아닐 수도)
      const w = this.body.width || TILE_SIZE;
      this.body.setScale(w > TILE_SIZE + 8 ? TILE_SIZE / w : 1);
      // 26단계: 전초기지 깃발 (마을 깃발 그림을 크게)
      if (look.endsWith("_flag")) {
        this.body.setScale(1.7);
        this.baseTint = 0xffffff;
      }
    }
    this.baseScale = this.body.scaleX;
    this.applyTint();
    this.setRivalLv(lv);
  }

  setRivalLv(lv: number) {
    this.lvText?.setText(lv > 1 ? `${lv}` : "");
  }

  /** darkness: 현재 밤 어둡기 (0~1). 어두울수록 실루엣이 진해진다 */
  /** 28단계: 화면 밖일 때 마지막으로 자리를 갱신한 때 */
  private offAt = 0;

  /** 28단계: 화면 안에 그려지는 중 */
  get onScreen() {
    return !this.culled && this.container.visible;
  }

  /** 28단계: 몬스터가 몰리면 그림자 빼기 (가볍게) */
  setLite(on: boolean) {
    this.shadow?.setVisible(!on);
  }

  /** 36단계: 몬스터가 많을 때 가까운 것만 자세히 — detail = 정예 후광·특성 이름표, bar = 체력바 */
  private detail = true;
  private barAllowed = true;
  setDetail(detail: boolean, bar: boolean) {
    if (detail !== this.detail) {
      this.detail = detail;
      this.aura?.setVisible(detail);
      this.affixTag?.setVisible(detail);
    }
    if (bar !== this.barAllowed) {
      this.barAllowed = bar;
      this.bar.setSuppressed(!bar);
    }
  }
  get detailOn() {
    return this.detail;
  }

  /** 56단계: 히든 보스 몸 — 그림은 SkyDragonView 가 따로 그림 (여기선 자리만 따라감: 피해 숫자 · 효과 위치) */
  private secret = false;
  setSecret() {
    this.secret = true;
    this.container.setVisible(false);
    this.eyes?.setVisible(false);
    this.halo?.setVisible(false);
    if (this.floatBar) this.bar.setCulled(true);
  }

  update(now: number, darkness = 0) {
    if (this.secret) {
      const pos = this.interp.sample(now);
      this.container.setPosition(pos.x, pos.y).setVisible(false);
      return;
    }
    // 25단계: AI 요새 건물은 움직이지 않음 → 효과가 없으면 화면 안/밖만 보고 끝 (벽·탑이 수백 개여도 가볍게)
    if (this.settled && this.flashUntil === 0 && !this.squashing && this.lungeT0 === 0 && Math.abs(darkness - this.darkness) <= 0.02 && !(darkness === 0 && this.darkness !== 0)) {
      const v = this.scene.cameras.main.worldView;
      const x = this.container.x;
      const y = this.container.y;
      const off = x < v.x - 80 || x > v.right + 80 || y < v.y - 100 || y > v.bottom + 80;
      if (off !== this.culled) {
        this.culled = off;
        this.container.setVisible(!off);
        this.setListed(!off);
      }
      return;
    }
    // 28단계: 화면 밖 몬스터는 0.1초에 한 번만 (안 보이니 자리만 대강 따라가면 됨 · 몰이·밤 웨이브 렉 줄이기)
    if (this.culled && now - this.offAt < OFF_SCREEN_MS) return;
    this.offAt = now;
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
    // 화면 밖 몬스터: 자리만 갱신하고 그리기·애니메이션은 건너뜀
    const v = this.scene.cameras.main.worldView;
    const off = x < v.x - 80 || x > v.right + 80 || y < v.y - 100 || y > v.bottom + 80;
    if (off) {
      if (!this.culled) {
        this.culled = true;
        this.container.setVisible(false);
        this.eyes?.setVisible(false);
        this.halo?.setVisible(false);
        if (this.floatBar) this.bar.setCulled(true);
      }
      this.container.setPosition(x, y);
      this.halo?.setPosition(x, y);
      // 요새 건물: 처음부터 화면 밖이어도 나타나기가 끝나면 가벼운 길로 · 그리기 목록에서 빼 둠
      if (this.rivalBuilding) {
        this.setListed(false);
        if (!this.settled && this.container.alpha >= 1) this.settled = true;
      }
      return;
    }
    if (this.culled) {
      this.culled = false;
      this.container.setVisible(true);
      this.setListed(true);
      this.halo?.setVisible(true);
      if (this.floatBar) this.bar.setCulled(false);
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
      this.body.setScale(sc * (1.1 - 0.1 * e), sc * (0.9 + 0.1 * e));
    }
    // 날아다니는 몹은 벽·사람 위에 그림 (어둠 아래)
    // 51단계: 깊이는 바뀔 때만 (바꿀 때마다 그리기 목록 전체를 다시 정렬함 — 몰려서 서 있는 몬스터가 많으면 매 프레임 정렬하던 것 줄이기)
    const depth = (this.flying ? 600 : this.burrowed || this.kind === "rv_trap" ? 4 : 10) + (this.rivalBuilding ? TILE_SIZE / 2 : 0) / 10000 + Math.round(y) / 10000;
    this.container.setPosition(x, y);
    if (this.container.depth !== depth) this.container.setDepth(depth);
    if (this.flying) this.body.setY(-FLY_HEIGHT + Math.sin(now / 180) * 3);
    if (this.floatBar) this.bar.setPosition(x, y + this.barY);

    const t = this.scene.time.now;
    const dx = x - prevX;
    const dy = y - prevY;
    const moved = Math.hypot(dx, dy) > 0.3;
    if (moved) this.movingUntil = t + 150;
    if (this.faceAngle !== undefined) {
      this.facingRight = Math.cos(this.faceAngle) >= 0;
    } else if (moved && Math.abs(dx) > 0.3) {
      this.facingRight = dx > 0;
    }

    let wobble = 0;
    const sp = this.sprite;
    if (this.structure && !sp) {
      // 진지: 가만히
    } else if (sp && !this.burrowed) {
      // 62단계: 수호자마다 움직임이 다름 (불새 = 둥실 · 거북 = 뒤뚱 · 덩굴 = 살랑 · 마법사 = 떠다님)
      if (this.guardianMove) this.guardianMotion(now, moved || t < this.movingUntil);
      this.animate(t);
      // 그림은 모두 왼쪽을 봄 → 오른쪽으로 갈 때 뒤집기
      this.body.setFlipX(this.facingRight);
      if (this.outline) {
        // 테두리 실루엣: 몸과 같은 칸 · 방향 · 움찔
        if (this.outlineFrame !== this.body.frame) {
          this.outlineFrame = this.body.frame;
          this.outline.setTexture(this.body.texture.key, this.body.frame.name);
        }
        const om = this.allyName ? 1.07 : 1.12;
        this.outline.setFlipX(this.facingRight).setScale(this.body.scaleX * om, this.body.scaleY * om);
        // 42단계: 그림(우리 편)은 테두리가 무지개빛으로 천천히 돎 (빨강을 건너뛰는 파스텔)
        if (this.allyName) this.outline.setTintFill(allyHue(t));
      }
      // 감속되면 애니메이션도 느리게
      this.body.anims.timeScale = this.slowed ? 0.45 : 1;
    } else {
      // 그림 파일이 없는 몹: 걷는 흔들림 (감속되면 느리게)
      const look = this.look;
      this.body.setFlipX(!this.facingRight);
      wobble = Math.sin(now / (look.wobbleMs * (this.slowed ? 2.5 : 1))) * look.wobbleDeg;
      this.body.setAngle(wobble);
      this.eyes?.setPosition(x + (this.facingRight ? look.eyeX : -look.eyeX), y + look.eyeY + this.body.y);
    }

    // 밤: 포근한 남색으로 살짝, 보스 후광은 진하게
    if (Math.abs(darkness - this.darkness) > 0.02 || (darkness === 0 && this.darkness !== 0)) {
      this.darkness = darkness;
      if (t >= this.flashUntil) this.applyTint();
    }
    if (this.gimFace) this.gimFace.setRotation(this.faceAngle ?? 0);
    if (this.halo) this.halo.setPosition(x, y + this.body.y - MONSTERS[this.kind].radius * 0.5).setAlpha((0.18 + darkness * 0.35) * this.container.alpha);
    // 요새 건물: 처음 자리 잡고 나타나기가 끝나면 다음부터 가벼운 길로
    if (this.rivalBuilding && !this.settled && this.container.alpha >= 1) this.settled = true;
  }

  /** 걷기 / 멈춤 (공격·피격 중에는 그대로) */
  private animate(t: number) {
    const sp = this.sprite!;
    if (t < this.actionUntil) return;
    if (t < this.movingUntil || sp.base === "slime" || sp.frame >= 112) {
      // 움직이는 중 (슬라임·보스는 가만히 있어도 꿈틀)
      this.body.anims.play(animKey(sp.base, "walk"), true);
    } else {
      this.body.anims.stop();
      this.body.setTexture(animKey(sp.base, "walk"), 0);
    }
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
    const phaseMul = this.phase > 0 && GUARDIAN_LOOK[this.kind] ? 1.08 : this.phase > 0 && this.kind !== "moon" ? PHASE_LOOK[Math.min(this.phase, PHASE_LOOK.length - 1)].scale : 1;
    return this.baseScale * (this.elite ? ELITE.sizeMul : 1) * phaseMul;
  }

  /** 공격 모션: 대상 쪽으로 살짝 튀어나갔다 돌아옴 */
  attack(tx: number, ty: number) {
    const dx = tx - this.container.x;
    const dy = ty - this.container.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = this.sprite;
    if (sp && !this.burrowed) {
      // 공격 그림 (준비 → 타격 → 회복, 약 250ms)
      if (Math.abs(dx) > 1) this.facingRight = dx > 0;
      this.actionUntil = this.scene.time.now + 260;
      this.body.anims.play(animKey(sp.base, "attack"));
    }
    this.lungeDir.x = dx / d;
    this.lungeDir.y = dy / d;
    this.lungeT0 = this.scene.time.now;
  }
  private lungeDir = { x: 0, y: 0 };
  private lungeT0 = 0;
  private culled = false;
  /** 25단계: 화면 밖 요새 건물은 그리기 목록에서 아예 빼 둠 (벽·탑이 수백 개라 매 프레임 깊이 정렬·순회가 무거움) */
  private listed = true;
  private setListed(on: boolean) {
    if (!this.rivalBuilding || on === this.listed) return;
    this.listed = on;
    if (on) this.container.addToDisplayList();
    else this.container.removeFromDisplayList();
  }
  private squashUntil = 0;

  private flashUntil = 0;
  hit() {
    const sp = this.sprite;
    if (!sp) {
      this.body.setTintFill(0xffffff);
      this.flashUntil = this.scene.time.now + 70;
      return;
    }
    if (this.burrowed) return;
    // 맞는 그림 (2칸, 첫 칸이 밝음). 자주 맞으므로 끝나기 전에는 다시 시작하지 않음
    const t = this.scene.time.now;
    if (t >= this.actionUntil) {
      this.actionUntil = t + 160;
      this.body.anims.play(animKey(sp.base, "hit"));
    }
    if (!this.boss && !this.squashing) {
      // 일반 몹: 살짝 움찔
      const sc = this.currentScale();
      this.squashing = true;
      this.body.setScale(sc * 1.1, sc * 0.9);
      this.squashUntil = t + 120;
    }
  }
  private squashing = false;

  /** 감속 함정에 걸림: 파랗게 */
  setSlowed(slowed: boolean) {
    this.slowed = slowed;
    this.applyTint();
  }

  /** 보스 패턴 준비 동작: 부르르 떨며 빨갛게 (33단계 부드러운 화면: 연노랑) */
  windup(ms: number) {
    this.body.setTint(isSoftScreen() ? 0xffe9a0 : 0xff8080);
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

  /** 41단계 상자 고양이: 멍해진 적 머리 위에 "?" (ms 동안) */
  private huhText?: Phaser.GameObjects.Text;
  private huhTimer?: Phaser.Time.TimerEvent;
  huh(ms: number) {
    const top = this.sprite ? this.sprite.top : -30;
    if (!this.huhText) {
      this.huhText = this.scene.add
        .text(0, top - 6, "?", { fontFamily: "sans-serif", fontSize: "20px", fontStyle: "bold", color: "#fff6c8", stroke: "#3a2a60", strokeThickness: 4 })
        .setOrigin(0.5, 1);
      this.container.add(this.huhText);
    }
    this.huhText.setVisible(true).setScale(0.4).setY(top - 6);
    this.scene.tweens.add({ targets: this.huhText, scale: 1, duration: 220, ease: "Back.Out" });
    this.huhTimer?.remove();
    this.huhTimer = this.scene.time.delayedCall(ms, () => this.huhText?.setVisible(false));
  }

  /** 41단계 시점 비틀기: 종이처럼 납작하게 넘어짐 (ms 동안) → 다시 일어남 */
  private flatTween?: Phaser.Tweens.Tween;
  flatten(ms: number) {
    this.flatTween?.stop();
    this.container.setScale(1, 1);
    this.flatTween = this.scene.tweens.chain({
      targets: this.container,
      tweens: [
        { scaleY: 0.22, scaleX: 1.25, duration: 220, ease: "Quad.In" },
        { scaleY: 0.22, duration: Math.max(0, ms - 520) },
        { scaleY: 1, scaleX: 1, duration: 300, ease: "Back.Out" },
      ],
    }) as unknown as Phaser.Tweens.Tween;
  }

  // ───────────────────────── 42단계: 숨은 화가 ─────────────────────────

  /** 그림(우리 편 보스): 무지개 테두리 + 이름표 "🎨 그림 골렘" */
  private allyName?: string;
  private allyLabel?: Phaser.GameObjects.Text;
  setAlly() {
    if (this.allyName) return;
    this.allyName = MONSTERS[this.kind]?.name ?? "";
    const sp = this.sprite;
    if (sp && !this.outline) {
      this.outline = this.scene.add.sprite(0, this.body.y, this.body.texture.key, 0).setOrigin(0.5, sp.originY).setScale(sp.scale * 1.07).setTintFill(allyHue(0));
      this.container.addAt(this.outline, this.container.getIndex(this.body));
    }
    this.halo?.setTint(0xbfe6ff);
    this.allyLabel = this.scene.add
      .text(0, this.topY - 8, `🎨 그림 ${this.allyName}`, { fontSize: "13px", fontFamily: "sans-serif", fontStyle: "bold", color: "#fff6ff", stroke: "#5a3a8a", strokeThickness: 4 })
      .setOrigin(0.5, 1);
    this.container.add(this.allyLabel);
  }
  get isAlly() {
    return !!this.allyName;
  }

  /** 43-2단계 여우신사 반짝 인사 "팬": 머리 위 💕 + 이름표 "🎩 팬 ○○○" */
  private fanHeart?: Phaser.GameObjects.Text;
  setFan() {
    if (this.fanHeart) return;
    this.setAlly();
    this.allyLabel?.setText(`${FOX_FAN.label} ${this.allyName}`).setStroke("#7a3a6a", 4);
    this.fanHeart = this.scene.add.text(0, this.topY - 26, FOX_FAN.heart, { fontSize: "16px", fontFamily: "sans-serif" }).setOrigin(0.5, 1);
    this.container.add(this.fanHeart);
    this.scene.tweens.add({ targets: this.fanHeart, y: this.topY - 32, duration: 500, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  }
  get isFan() {
    return !!this.fanHeart;
  }
  get allyLabelText() {
    return this.allyLabel?.text ?? "";
  }

  /** 오늘의 영감 "몬스터 댄스 타임": ms 동안 좌우로 흔들흔들 + 음표 */
  private danceTween?: Phaser.Tweens.Tween;
  private danceNote?: Phaser.GameObjects.Text;
  dance(ms: number) {
    this.danceTween?.stop();
    this.container.setAngle(0);
    this.danceTween = this.scene.tweens.add({
      targets: this.container, angle: { from: -12, to: 12 }, duration: 260, yoyo: true, repeat: Math.max(0, Math.floor(ms / 520) - 1), ease: "Sine.InOut",
      onComplete: () => this.container.setAngle(0), onStop: () => this.container.setAngle(0),
    });
    const top = this.sprite ? this.sprite.top : -30;
    if (!this.danceNote) {
      this.danceNote = this.scene.add.text(0, top - 4, "♪", { fontFamily: "sans-serif", fontSize: "18px", fontStyle: "bold", color: "#fff2a0", stroke: "#4a3070", strokeThickness: 4 }).setOrigin(0.5, 1);
      this.container.add(this.danceNote);
    }
    this.danceNote.setVisible(true);
    this.scene.time.delayedCall(ms, () => this.danceNote?.setVisible(false));
  }

  // ───────────────────────── 43단계: 여우신사 ─────────────────────────

  /** 지목: 머리 위 👉 (ms 동안 · 그동안 아군이 주는 피해 +) */
  private markText?: Phaser.GameObjects.Text;
  private markTimer?: Phaser.Time.TimerEvent;
  mark(ms: number) {
    const top = this.sprite ? this.sprite.top : -30;
    if (!this.markText) {
      this.markText = this.scene.add.text(-14, top - 2, "👉", { fontFamily: "sans-serif", fontSize: "18px" }).setOrigin(0.5, 1);
      this.container.add(this.markText);
    }
    this.markText.setVisible(true).setScale(0.4).setY(top - 2);
    this.scene.tweens.add({ targets: this.markText, scale: 1, duration: 200, ease: "Back.Out" });
    this.markTimer?.remove();
    this.markTimer = this.scene.time.delayedCall(ms, () => this.markText?.setVisible(false));
  }
  unmark() {
    this.markTimer?.remove();
    this.markText?.setVisible(false);
  }
  get marked() {
    return !!this.markText?.visible;
  }

  /** 반짝 인사: 같이 손을 흔들며 멈춤 — 머리 위 👋 + 좌우로 살랑 (ms 동안) */
  private waveText?: Phaser.GameObjects.Text;
  private waveTween?: Phaser.Tweens.Tween;
  waveHello(ms: number) {
    const top = this.sprite ? this.sprite.top : -30;
    if (!this.waveText) {
      this.waveText = this.scene.add.text(10, top - 4, "👋", { fontFamily: "sans-serif", fontSize: "20px" }).setOrigin(0.5, 1);
      this.container.add(this.waveText);
    }
    this.waveText.setVisible(true).setY(top - 4).setAngle(0);
    this.waveTween?.stop();
    this.waveTween = this.scene.tweens.add({
      targets: this.waveText, angle: { from: -20, to: 20 }, duration: 220, yoyo: true, repeat: Math.max(0, Math.floor(ms / 440) - 1), ease: "Sine.InOut",
      onComplete: () => this.waveText?.setVisible(false), onStop: () => this.waveText?.setAngle(0),
    });
    this.scene.time.delayedCall(ms, () => this.waveText?.setVisible(false));
    this.dance(ms);
    this.danceNote?.setVisible(false);
  }
  get waving() {
    return !!this.waveText?.visible;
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
    else if (this.sprite) this.body.setTexture(animKey(this.sprite.base, "walk"), 0).setOrigin(0.5, this.sprite.originY);
    else this.body.setTexture(this.kind);
    this.eyes?.setVisible(!burrowed);
    this.bar.setOwnerVisible(!burrowed && !this.boss);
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
    this.eyes?.setScale((this.look.eyeScale ?? 1) * (elite ? 1.25 : 1)).setTint(elite ? 0xffd040 : 0xffffff);
    const r = MONSTERS[this.kind].radius;
    // 체력바를 커진 몸 위로
    this.barY = this.topY * s;
    if (this.floatBar) this.bar.setPosition(this.container.x, this.container.y + this.barY);
    else this.bar.objects.forEach((o) => ((o as unknown as Phaser.GameObjects.Components.Transform).y = this.barY));
    if (elite && !this.aura) {
      // 금빛 후광 (밝은 곳에서도 보이게 진하게) + 발밑 금색 고리
      this.aura = this.scene.add.image(0, 0, "glow").setTint(0xffb020).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(r * 5.5, r * 5.5).setAlpha(1).setVisible(this.detail);
      // 36단계: 고리는 한 번 그려 둔 그림으로 (Graphics 는 매 프레임 다시 그려서 몬스터가 많으면 무거움)
      const rr = Math.round(r * s + 5);
      const ring = this.scene.add.image(0, 0, ringTexture(this.scene, `elite_ring_${rr}`, rr * 2 + 8, rr * 2 + 8, (g, cx, cy) => {
        g.lineStyle(5, 0x8a5a00, 0.6).strokeCircle(cx, cy, rr);
        g.lineStyle(2.5, 0xffd84a, 1).strokeCircle(cx, cy, rr);
      }));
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

  // ───────────────────────── 62단계: 수호자 모습 · 기믹 ─────────────────────────

  private get guardianMove() {
    return !!GUARDIAN_LOOK[this.kind] || this.kind === "venom_clone";
  }
  private airOn = false;
  private airTween?: Phaser.Tweens.Tween;
  /** 걷는 모양: 몸 높이 · 기울기 (하늘에 뜬 불새는 airY 만큼 더 위) */
  private airY = 0;
  private guardianMotion(now: number, moving: boolean) {
    const k = this.kind === "venom_clone" ? "venom_guardian" : this.kind;
    let y = 0;
    let ang = 0;
    if (k === "fire_guardian") y = -16 + Math.sin(now / 260) * 6;
    else if (k === "shadow_guardian") y = -10 + Math.sin(now / 420) * 5;
    else if (k === "frost_guardian") ang = moving ? Math.sin(now / 260) * 4 : 0;
    else if (k === "venom_guardian") ang = Math.sin(now / 640) * 4;
    this.body.setY(y + this.airY);
    this.body.setAngle(ang);
  }

  /** 불새 급강하: 하늘로 날아오름 (그림자만 남음) → 내려꽂힘 */
  setAir(on: boolean) {
    if (on === this.airOn) return;
    this.airOn = on;
    this.airTween?.stop();
    if (on) this.airTween = this.scene.tweens.add({ targets: this, airY: -260, duration: 650, ease: "Quad.In" });
    else this.airTween = this.scene.tweens.add({ targets: this, airY: 0, duration: 180, ease: "Quad.In" });
    this.scene.tweens.add({ targets: this.body, alpha: on ? 0.25 : 1, duration: on ? 650 : 160 });
  }

  private gimTag?: Phaser.GameObjects.Text;
  private gimRing?: Phaser.GameObjects.Image;
  private gimFace?: Phaser.GameObjects.Image;
  private gimHaze?: Phaser.GameObjects.Image;
  /** 테스트·확인용: 기믹 표시 글 */
  gimText = "";
  /** 기믹 상태 (서버 schema.gim): 불새 = 타는 화로 수 · 거북 = 등껍질 % · 마법사 = 1 어둠 / 2 빛 */
  setGim(v: number) {
    const r = MONSTERS[this.kind].radius;
    let text = "";
    if (this.kind === "fire_guardian") text = v > 0 ? `🔥 화로 ${v}개` : "";
    else if (this.kind === "frost_guardian") {
      text = v > 0 ? `❄️ 등껍질 ${v}%` : "";
      if (v > 0 && !this.gimRing) {
        const rr = Math.round(r * 1.25);
        this.gimRing = this.scene.add.image(0, -r * 0.3, ringTexture(this.scene, `ice_shell_${rr}`, rr * 2 + 10, rr * 2 + 10, (g, cx, cy) => {
          g.lineStyle(6, 0x8fd8ff, 0.35).strokeCircle(cx, cy, rr);
          g.lineStyle(2.5, 0xe8fbff, 0.9).strokeCircle(cx, cy, rr);
        }));
        this.container.addAt(this.gimRing, 0);
        // 머리(약점) 쪽 표시: 노란 화살표 모양 부채꼴 (바라보는 쪽으로 돎)
        const fr = Math.round(r * 1.6);
        this.gimFace = this.scene.add.image(0, r * 0.2, ringTexture(this.scene, `turtle_head_${fr}`, fr * 2 + 8, fr * 2 + 8, (g, cx, cy) => {
          g.fillStyle(0xffe066, 0.28);
          g.slice(cx, cy, fr, -0.55, 0.55, false).fillPath();
          g.lineStyle(2, 0xffe066, 0.85);
          g.beginPath().arc(cx, cy, fr, -0.55, 0.55).strokePath();
        }));
        this.container.addAt(this.gimFace, 0);
      }
      if (this.gimRing) this.gimRing.setAlpha(0.35 + (v / 100) * 0.65);
      if (v <= 0 && this.gimRing) {
        const ring = this.gimRing;
        const face = this.gimFace;
        this.gimRing = undefined;
        this.gimFace = undefined;
        this.scene.tweens.add({ targets: [ring, face], alpha: 0, scale: 1.4, duration: 500, onComplete: () => (ring.destroy(), face?.destroy()) });
      }
    } else if (this.kind === "shadow_guardian") {
      const dark = v === 1;
      text = dark ? "🌑 어둠 속 (안 맞음)" : v === 2 ? "💡 빛 안!" : "";
      if (!this.gimHaze) {
        this.gimHaze = this.scene.add.image(0, -r * 0.6, "glow").setTint(0x2a1a5a).setDisplaySize(r * 5, r * 5).setAlpha(0);
        this.container.addAt(this.gimHaze, 0);
      }
      this.scene.tweens.add({ targets: this.gimHaze, alpha: dark ? 0.75 : 0, duration: 600 });
      this.scene.tweens.add({ targets: this.body, alpha: dark ? 0.55 : 1, duration: 600 });
    }
    if (text === this.gimText) return;
    this.gimText = text;
    if (!text) {
      this.gimTag?.setVisible(false);
      return;
    }
    if (!this.gimTag) {
      this.gimTag = this.scene.add
        .text(0, this.topY - 10, "", { fontSize: "13px", fontStyle: "bold", color: "#fff3c4", stroke: "#3a2a50", strokeThickness: 4 })
        .setOrigin(0.5, 1);
      this.container.add(this.gimTag);
    }
    this.gimTag.setText(text).setVisible(true);
  }

  private phase = 0;
  private phaseAura?: Phaser.GameObjects.Image;
  /** 끝판왕 페이즈: 커지고 색이 바뀌며 뒤에 붉은/보랏빛 후광 */
  setPhase(phase: number) {
    if (phase === this.phase) return;
    // 25단계: 달님은 페이즈마다 그림이 바뀜 (쿨쿨 → 뒤척뒤척 → 버럭), 크기·색은 그대로
    if (this.kind === "moon" && this.sprite) {
      this.phase = phase;
      this.sprite = { ...this.sprite, base: `moon_p${Math.min(3, phase + 1)}` };
      this.actionUntil = 0;
      this.body.anims.play(animKey(this.sprite.base, "walk"));
      if (this.halo) this.halo.setTint(phase >= 2 ? 0xff7050 : phase === 1 ? 0xffd070 : 0xfff2b0);
      return;
    }
    // 62단계: 수호자는 체력 50% 아래에서 다른 그림 (화남) + 금빛 후광 (붉은색 없이 · 천천히)
    if (GUARDIAN_LOOK[this.kind] && this.sprite) {
      this.phase = phase;
      const art = GUARDIAN_LOOK[this.kind]!;
      const base = phase > 0 ? `${art}_rage` : art;
      if (this.scene.textures.exists(animKey(base, "walk"))) {
        this.sprite = { ...this.sprite, base };
        this.actionUntil = 0;
        this.body.anims.play(animKey(base, "walk"));
      }
      this.scene.tweens.killTweensOf(this.body);
      this.squashing = false;
      this.scene.tweens.add({ targets: this.body, scale: (phase > 0 ? 1.08 : 1) * this.baseScale, duration: 700, ease: "Back.Out" });
      if (phase > 0 && !this.phaseAura) {
        const r = MONSTERS[this.kind].radius;
        this.phaseAura = this.scene.add.image(0, -r * 0.4, "glow").setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(r * 5, r * 5).setTint(0xffd24a).setAlpha(0.7);
        this.container.addAt(this.phaseAura, 0);
        this.scene.tweens.add({ targets: this.phaseAura, alpha: 0.4, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      }
      this.applyTint();
      return;
    }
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
    let tint = this.baseTint;
    if (this.phase > 0 && this.kind !== "moon" && !GUARDIAN_LOOK[this.kind]) tint = PHASE_LOOK[Math.min(this.phase, PHASE_LOOK.length - 1)].tint;
    else if (this.slowed) tint = 0x8ab8ff;
    else if (this.elite) tint = 0xffe0a0;
    // 밤에는 포근한 남색으로 살짝 (무섭지 않게 최대 60%)
    if ((this.sprite || this.rivalBuilding) && this.darkness > 0.01) tint = mixColor(tint, NIGHT_TINT, Math.min(0.6, this.darkness * 0.7));
    if (tint === 0xffffff) this.body.clearTint();
    else this.body.setTint(tint);
  }

  destroy() {
    if (this.bush) this.scene.tweens.killTweensOf(this.bush);
    if (this.shieldFx) this.scene.tweens.killTweensOf(this.shieldFx);
    if (this.hunterTag) this.scene.tweens.killTweensOf(this.hunterTag[0]);
    if (this.aura) this.scene.tweens.killTweensOf([this.aura, this.ring]);
    if (this.phaseAura) this.scene.tweens.killTweensOf(this.phaseAura);
    this.airTween?.stop();
    if (this.gimHaze) this.scene.tweens.killTweensOf(this.gimHaze);
    if (this.invulnFx) this.scene.tweens.killTweensOf(this.invulnFx);
    if (this.halo) {
      this.scene.tweens.killTweensOf(this.halo);
      this.halo.destroy();
    }
    // 사라지는 연기
    const puff = this.scene.add.image(this.container.x, this.container.y, "puff").setDepth(this.container.depth);
    this.scene.tweens.add({ targets: puff, scale: 2.2, alpha: 0, duration: 400, onComplete: () => puff.destroy() });
    this.eyes?.destroy();
    if (this.parts) {
      // 37단계: 풀로 돌려줌 — 이름표도 풀로, 나머지 덧붙인 것(정예 후광·고리·풀숲 등)만 없앰
      const labels = [this.affixTag, this.hunterTag?.[1] as Phaser.GameObjects.Text | undefined].filter((t): t is Phaser.GameObjects.Text => !!t);
      for (const t of labels) {
        this.container.remove(t);
        giveLabel(t);
      }
      this.affixTag = undefined;
      giveParts(this.parts);
      this.parts = undefined;
      return;
    }
    this.container.destroy();
    if (this.floatBar) this.bar.destroy();
  }

  /** 37단계: 게임 시작 때 미리 만들어 두기 — 그림 묶음 풀 · 정예·사냥꾼 고리 그림 */
  static prewarm(scene: Phaser.Scene, n = 90) {
    for (let i = poolOf(scene).parts.length; i < n; i++) giveParts(makeParts(scene));
    // 정예·사냥꾼 이름표 글 상자도 몇 개 (만드는 비용을 미리)
    const labels = poolOf(scene).labels;
    const made: Phaser.GameObjects.Text[] = [];
    for (let i = labels.length; i < 16; i++) made.push(scene.add.text(0, 0, " ", { fontSize: "11px", fontStyle: "bold", color: "#fff2b0", stroke: "#000000", strokeThickness: 4 }).setOrigin(0.5, 1));
    for (const t of made) giveLabel(t);
    for (const def of Object.values(MONSTERS)) {
      if (def.structure || def.rival) continue;
      const r = def.radius;
      const rr = Math.round(r * ELITE.sizeMul + 5);
      ringTexture(scene, `elite_ring_${rr}`, rr * 2 + 8, rr * 2 + 8, (g, cx, cy) => {
        g.lineStyle(5, 0x8a5a00, 0.6).strokeCircle(cx, cy, rr);
        g.lineStyle(2.5, 0xffd84a, 1).strokeCircle(cx, cy, rr);
      });
    }
  }
}

/** 두 색을 t(0~1) 만큼 섞기 */
function mixColor(a: number, b: number, t: number) {
  const ch = (c: number, sh: number) => (c >> sh) & 0xff;
  const m = (sh: number) => Math.round(ch(a, sh) + (ch(b, sh) - ch(a, sh)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

/** 25단계: 매복 풀숲 그림 (코드로) */
function makeBushTexture(scene: Phaser.Scene) {
  if (scene.textures.exists("ambush_bush")) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const blobs: [number, number, number, number][] = [
    [12, 24, 11, 0x2f7a3a], [30, 22, 12, 0x2f7a3a], [21, 15, 12, 0x3c9448], [10, 18, 8, 0x3c9448], [33, 16, 8, 0x3c9448],
    [18, 10, 7, 0x58b35e], [27, 11, 6, 0x58b35e],
  ];
  for (const [x, y, r, c] of blobs) {
    g.fillStyle(c, 1);
    g.fillCircle(x, y, r);
  }
  g.fillStyle(0x1f5528, 1);
  g.fillRect(4, 30, 34, 4);
  // 반짝이는 눈 두 쌍 (자세히 보면 보임)
  g.fillStyle(0xfff3a0, 0.85);
  g.fillCircle(16, 20, 1.6);
  g.fillCircle(21, 20, 1.6);
  g.generateTexture("ambush_bush", 42, 34);
  g.destroy();
}

/** 36단계: 따로 그리는 몬스터 체력바 층 (몬스터·사람 위, 밤 어둠 위) */
const BAR_DEPTH = 949;

/** 36단계: 고리·테두리 그림을 한 번만 그려 텍스처로 (같은 크기는 같이 씀) */
function ringTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics, cx: number, cy: number) => void): string {
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g, w / 2, h / 2);
  g.generateTexture(key, w, h);
  g.destroy();
  return key;
}


// ───────── 37단계: 몬스터 그림 풀 ─────────
/** 보통 몬스터 하나의 그림 묶음: 컨테이너 [그림자, 몸] + 따로 그리는 체력바 */
interface Parts {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  bar: HealthBar;
}
const POOL_MAX = 220;
const LABEL_MAX = 60;
const pools = new WeakMap<Phaser.Scene, { parts: Parts[]; labels: Phaser.GameObjects.Text[] }>();
function poolOf(scene: Phaser.Scene) {
  let p = pools.get(scene);
  if (!p) {
    p = { parts: [], labels: [] };
    pools.set(scene, p);
    // 장면이 끝나면 (타이틀로 나가기) 풀도 비움
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => pools.delete(scene));
  }
  return p;
}

function makeParts(scene: Phaser.Scene): Parts {
  const body = scene.add.sprite(0, 0, "zombie");
  const shadow = scene.add.image(0, 0, "shadow");
  const container = scene.add.container(0, 0, [shadow, body]);
  const bar = new HealthBar(scene, 0, 0, 24, 0xff8aa8).setDepth(BAR_DEPTH);
  return { container, body, shadow, bar };
}

function takeParts(scene: Phaser.Scene): Parts {
  return poolOf(scene).parts.pop() ?? makeParts(scene);
}

function giveParts(p: Parts) {
  const scene = p.container.scene;
  if (!scene) return;
  const pool = poolOf(scene);
  scene.tweens.killTweensOf([p.container, p.body, p.shadow]);
  // 덧붙인 것(정예 후광·고리·풀숲·보호막 등) 없앰
  for (const o of [...p.container.list]) {
    if (o === p.body || o === p.shadow) continue;
    scene.tweens.killTweensOf(o);
    o.destroy();
  }
  if (pool.parts.length >= POOL_MAX) {
    p.container.destroy();
    p.bar.destroy();
    return;
  }
  p.body.anims.stop();
  p.body.setPosition(0, 0).setAngle(0).setFlip(false, false).clearTint().setAlpha(1).setVisible(true);
  p.shadow.setVisible(true).setAlpha(0.7);
  p.container.setAlpha(1).setScale(1).setAngle(0).setVisible(true);
  p.container.removeFromDisplayList();
  p.bar.setCulled(false);
  for (const o of p.bar.objects) o.removeFromDisplayList();
  pool.parts.push(p);
}

function takeLabel(scene: Phaser.Scene, text: string, size: string, color: string): Phaser.GameObjects.Text {
  const pool = poolOf(scene).labels;
  const key = `${size}|${color}|${text}`;
  let i = pool.findIndex((t) => t.getData("k") === key);
  if (i < 0) i = pool.length - 1;
  const t = i >= 0 ? pool.splice(i, 1)[0] : scene.add.text(0, 0, "", { fontSize: size, fontStyle: "bold", color, stroke: "#000000", strokeThickness: 4 }).setOrigin(0.5, 1);
  if (t.getData("k") !== key) {
    // 글이 다를 때만 다시 그림
    t.setFontSize(size).setColor(color).setText(text);
    t.setData("k", key);
  }
  return t.setVisible(true).setAlpha(1).setScale(1);
}

function giveLabel(t: Phaser.GameObjects.Text) {
  const scene = t.scene;
  if (!scene) return;
  scene.tweens.killTweensOf(t);
  const pool = poolOf(scene).labels;
  if (pool.length >= LABEL_MAX) return void t.destroy();
  t.removeFromDisplayList();
  pool.push(t);
}

/** 42단계: 그림 테두리 색 — 노랑 → 초록 → 하늘 → 보라 → 분홍 사이를 오감 (빨강 없음) */
export function allyHue(t: number): number {
  const h = 0.13 + 0.75 * (0.5 + 0.5 * Math.sin(t / 700));
  return Phaser.Display.Color.HSVToRGB(h, 0.45, 1).color;
}
