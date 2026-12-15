import { isSoftScreen } from "../settings";
import Phaser from "phaser";
import { markHealthBar } from "../ui/photoMode";

/**
 * 머리 위 작은 체력바 (컨테이너 자식으로 붙여 씀)
 *
 * 28단계: 사각형(Rectangle) 대신 흰 텍스처(__WHITE) 그림에 색을 입혀 그림.
 * 사각형은 그림(스프라이트)과 다른 그리기 방식이라 몬스터마다 "그림 → 사각형 → 그림"으로 바뀌며
 * 한 번에 묶어 그리지 못했음 (몬스터 300마리 = 그리기 호출 1000번 넘게). 그림이면 한 번에 묶임.
 */
export class HealthBar {
  readonly bg: Phaser.GameObjects.Image;
  readonly fill: Phaser.GameObjects.Image;
  private ratio = -1;

  /** fixedColor: 체력이 줄어도 색을 바꾸지 않음 (건설 진행 막대 등) */
  constructor(scene: Phaser.Scene, x: number, y: number, private width: number, private color = 0x4cd964, private fixedColor = false) {
    this.bg = scene.add.image(x, y, "__WHITE").setOrigin(0.5).setDisplaySize(width + 2, 5).setTint(0x000000).setAlpha(0.6);
    this.fill = scene.add.image(x - width / 2, y, "__WHITE").setOrigin(0, 0.5).setDisplaySize(width, 3).setTint(color);
    // 33단계: F9 사진 모드에서 숨김 (설정)
    markHealthBar(this.bg);
    markHealthBar(this.fill);
  }

  get objects() {
    return [this.bg, this.fill];
  }

  set(ratio: number, alwaysShow = false) {
    const r = Phaser.Math.Clamp(ratio, 0, 1);
    const show = alwaysShow || r < 1;
    this.bg.setVisible(show);
    this.fill.setVisible(show);
    if (r === this.ratio) return;
    this.ratio = r;
    this.fill.setDisplaySize(Math.max(0.01, this.width * r), 3);
    this.fill.setTint(this.fixedColor || r > 0.5 ? this.color : r > 0.25 ? 0xffcc00 : isSoftScreen() ? 0xff9f40 : 0xff3b30);
  }

  destroy() {
    this.bg.destroy();
    this.fill.destroy();
  }
}
