import Phaser from "phaser";
import { ASSET_FILES, fieldScale, ORE_ART, oreArtKeys, ORE_NODES } from "../assets";
import { ORE_COLORS, RESOURCE_TYPES, resourceHitPoint } from "../../../shared/src/constants";

/** 자원 종류별 텍스처 (살아있을 때 / 캐낸 뒤) */
const LOOKS: Record<string, { main: string; remains: string }> = {
  tree: { main: "tree", remains: "stump" },
  // 50단계: 돌·광석 노드는 ore-art 그림 (assets/ores/)
  ...Object.fromEntries(Object.keys(ORE_ART).map((k) => [k, { main: oreArtKeys(k).main, remains: oreArtKeys(k).remains }])),
};

/** 나무/돌/철광석 하나의 화면 표시 */
export class ResourceView {
  private main: Phaser.GameObjects.Image;
  private remains: Phaser.GameObjects.Image;
  private shakeTween?: Phaser.Tweens.Tween;
  private baseScale = 1;
  /** 50단계: 캐면서 줄어듦 (남은 체력 1 → 1배, 0 → 0.82배) · 금 간 단계 (0 · 1 · 2) */
  private hpMul = 1;
  private crack = 0;
  /** 50단계: ore-art 그림 노드 (돌·광석) */
  readonly art: boolean;
  /** 33단계: 광석이면 이름 · 색 (가까이 가거나 마우스를 올리면 작게 보여 줌) */
  readonly oreName: string | null;
  readonly oreColor: string | null;

  constructor(
    private scene: Phaser.Scene,
    readonly kind: string,
    readonly x: number,
    readonly y: number,
    alive: boolean,
    /** 17단계 모험 모드: 지역 나무 그림 키 (32x48, 밑동이 아래쪽 가운데) */
    skin?: string,
  ) {
    const ore = ORE_NODES[kind];
    this.oreName = ore ? RESOURCE_TYPES[ore].label : null;
    this.oreColor = ore ? ORE_COLORS[ore].light : null;
    const isTree = kind === "tree";
    this.art = kind in ORE_ART && scene.textures.exists(oreArtKeys(kind).main);
    const look = LOOKS[kind] ?? LOOKS.rock;
    let main = look.main;
    // 나무는 자리마다 모양이 조금 다르게 (둥근 나무 / 소나무 / 연두 나무)
    if (isTree) {
      const roll = (Math.abs(Math.floor(x * 7 + y * 13)) % 10);
      const variant = roll < 6 ? "tree" : roll < 8 ? "tree_2" : "tree_3";
      if (scene.textures.exists(variant)) main = variant;
    }
    // 원점을 밑동에 맞춰 y 정렬(깊이)이 자연스럽게. 팩 그림은 아래쪽 끝이 밑동
    // 33단계: 광석 바위는 모두 팩 그림(ore_vein.png)에서 만듦 (금 포함)
    const packed = !!ASSET_FILES[main] || this.art;
    const advTree = isTree && skin && scene.textures.exists(skin);
    this.main = advTree
      ? scene.add.image(x, y + 8, skin).setOrigin(0.5, 0.97).setScale(1.5)
      : scene.add
          .image(x, y + (isTree ? 6 : 10), main)
          .setOrigin(0.5, this.art ? 0.93 : packed ? 0.96 : isTree ? 74 / 80 : 34 / 40)
          .setScale(fieldScale(main));
    this.baseScale = this.main.scaleX;
    this.remains = scene.add.image(x, y + 6, look.remains).setOrigin(0.5, this.art ? 0.8 : ASSET_FILES[look.remains] ? 0.9 : 20 / 24).setScale(fieldScale(look.remains));

    const depth = 10 + y / 10000;
    this.main.setDepth(depth);
    this.remains.setDepth(depth);
    this.setAlive(alive, false);
  }

  get alive() {
    return this.main.visible;
  }

  /** 37단계: 판정 막대(밑동~그림 위쪽)에서 (px, py) 에 가장 가까운 점 — 이쪽으로 조준 */
  hitPoint(px: number, py: number) {
    return resourceHitPoint(this.kind, this.x, this.y, px, py);
  }

  setAlive(alive: boolean, animate = true) {
    this.main.setVisible(alive);
    this.remains.setVisible(!alive);
    if (alive) this.setHp(1);
    if (alive && animate) {
      // 다시 자라나는 연출
      const full = this.baseScale;
      this.main.setScale(0.2 * full);
      this.scene.tweens.add({ targets: this.main, scale: full, duration: 500, ease: "Back.Out" });
    }
  }

  /**
   * 23단계: 화면 밖이면 그리기 목록에서 뺌.
   * Phaser 는 화면 밖 그림도 매 프레임 깊이 정렬·그리기 준비를 해서, 넓어진 생존 맵(자원 1000개+)에서 렉의 큰 원인이었다.
   */
  private onScreen = true;
  setOnScreen(on: boolean) {
    if (on === this.onScreen) return;
    this.onScreen = on;
    if (on) {
      this.main.addToDisplayList();
      this.remains.addToDisplayList();
    } else {
      this.main.removeFromDisplayList();
      this.remains.removeFromDisplayList();
    }
  }

  /**
   * 50단계: 남은 체력 비율 (1 = 처음 · 0 = 다 캠) — 돌·광석 노드는 조금씩 작아지고 금이 감.
   * 다 캐면 사라지고 부스러기만 남는 것은 그대로 (setAlive)
   */
  setHp(frac: number) {
    if (!this.art) return;
    const f = Math.max(0, Math.min(1, frac));
    const crack = f > 0.67 ? 0 : f > 0.34 ? 1 : 2;
    if (crack !== this.crack) {
      this.crack = crack;
      const k = oreArtKeys(this.kind);
      const key = crack === 0 ? k.main : crack === 1 ? k.c1 : k.c2;
      if (this.scene.textures.exists(key)) this.main.setTexture(key);
    }
    const mul = 0.82 + 0.18 * f;
    if (mul === this.hpMul) return;
    this.hpMul = mul;
    this.main.setScale(this.baseScale * mul);
  }

  /** 테스트용: 금 간 단계 · 크기 배율 */
  get hpLook() {
    return { crack: this.crack, mul: this.hpMul, key: this.main.texture.key, scale: this.main.scaleX / this.baseScale };
  }

  setHighlight(on: boolean) {
    // 33단계: 광석은 노란 물들이기 대신 살짝 키움 (물들이면 철이 금처럼 보여서 색이 헷갈림)
    if (this.oreName || this.art) {
      const base = this.baseScale * this.hpMul;
      if (this.main.scaleX >= base * 0.95) this.main.setScale(on ? base * 1.08 : base);
      return;
    }
    if (on) this.main.setTint(0xfff2b0);
    else this.main.clearTint();
  }

  hit() {
    this.shakeTween?.stop();
    this.main.setAngle(0);
    this.shakeTween = this.scene.tweens.add({
      targets: this.main,
      angle: { from: -6, to: 6 },
      duration: 60,
      yoyo: true,
      repeat: 1,
      onComplete: () => this.main.setAngle(0),
    });
  }

  destroy() {
    this.shakeTween?.stop();
    this.main.destroy();
    this.remains.destroy();
  }
}
