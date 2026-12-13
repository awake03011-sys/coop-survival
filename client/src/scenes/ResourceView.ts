import Phaser from "phaser";
import { ASSET_FILES } from "../assets";

/** 자원 종류별 텍스처 (살아있을 때 / 캐낸 뒤) */
const LOOKS: Record<string, { main: string; remains: string }> = {
  tree: { main: "tree", remains: "stump" },
  rock: { main: "rock", remains: "rubble" },
  ore_vein: { main: "ore_vein", remains: "ore_vein_remains" },
  copper_vein: { main: "copper_vein", remains: "copper_vein_remains" },
  gold_vein: { main: "gold_vein", remains: "gold_vein_remains" },
  crystal_node: { main: "crystal_node", remains: "crystal_node_remains" },
};

/** 나무/돌/철광석 하나의 화면 표시 */
export class ResourceView {
  private main: Phaser.GameObjects.Image;
  private remains: Phaser.GameObjects.Image;
  private shakeTween?: Phaser.Tweens.Tween;
  private baseScale = 1;

  constructor(
    private scene: Phaser.Scene,
    readonly kind: string,
    readonly x: number,
    readonly y: number,
    alive: boolean,
    /** 17단계 모험 모드: 지역 나무 그림 키 (32x48, 밑동이 아래쪽 가운데) */
    skin?: string,
  ) {
    const isTree = kind === "tree";
    const look = LOOKS[kind] ?? LOOKS.rock;
    let main = look.main;
    // 나무는 자리마다 모양이 조금 다르게 (둥근 나무 / 소나무 / 연두 나무)
    if (isTree) {
      const roll = (Math.abs(Math.floor(x * 7 + y * 13)) % 10);
      const variant = roll < 6 ? "tree" : roll < 8 ? "tree_2" : "tree_3";
      if (scene.textures.exists(variant)) main = variant;
    }
    // 원점을 밑동에 맞춰 y 정렬(깊이)이 자연스럽게. 팩 그림은 아래쪽 끝이 밑동
    const packed = !!ASSET_FILES[main];
    const advTree = isTree && skin && scene.textures.exists(skin);
    this.main = advTree
      ? scene.add.image(x, y + 8, skin).setOrigin(0.5, 0.97).setScale(1.5)
      : scene.add
          .image(x, y + (isTree ? 6 : 10), main)
          .setOrigin(0.5, packed ? 0.96 : isTree ? 74 / 80 : 34 / 40);
    this.baseScale = this.main.scaleX;
    this.remains = scene.add.image(x, y + 6, look.remains).setOrigin(0.5, ASSET_FILES[look.remains] ? 0.9 : 20 / 24);

    const depth = 10 + y / 10000;
    this.main.setDepth(depth);
    this.remains.setDepth(depth);
    this.setAlive(alive, false);
  }

  setAlive(alive: boolean, animate = true) {
    this.main.setVisible(alive);
    this.remains.setVisible(!alive);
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

  setHighlight(on: boolean) {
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
