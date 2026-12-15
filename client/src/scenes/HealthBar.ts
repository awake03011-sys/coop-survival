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
  /** 36단계: 몬스터가 많을 때 먼 것은 체력바를 숨김 (가까운 것만) */
  private suppressed = false;
  private always = false;
  private owner = true;
  private culled = false;

  /** fixedColor: 체력이 줄어도 색을 바꾸지 않음 (건설 진행 막대 등) */
  constructor(scene: Phaser.Scene, x: number, y: number, private width: number, private color = 0x4cd964, private fixedColor = false) {
    this.bg = scene.add.image(x, y, "__WHITE").setOrigin(0.5).setDisplaySize(width + 2, 5).setTint(0x000000).setAlpha(0.6);
    this.fill = scene.add.image(x - width / 2, y, "__WHITE").setOrigin(0, 0.5).setDisplaySize(width, 3).setTint(color);
    // 33단계: F9 사진 모드에서 숨김 (설정)
    markHealthBar(this.bg);
    markHealthBar(this.fill);
  }

  /** 37단계: 풀에서 다시 쓸 때 (너비·색 다시, 상태 처음으로) */
  reset(width: number, color: number) {
    this.width = width;
    this.color = color;
    this.ratio = -1;
    this.suppressed = false;
    this.always = false;
    this.owner = true;
    this.culled = false;
    this.bg.setDisplaySize(width + 2, 5);
    this.fill.setDisplaySize(width, 3).setTint(color);
    this.apply();
    return this;
  }

  get objects() {
    return [this.bg, this.fill];
  }

  set(ratio: number, alwaysShow = false) {
    const r = Phaser.Math.Clamp(ratio, 0, 1);
    this.always = alwaysShow;
    const changed = r !== this.ratio;
    this.ratio = r;
    this.apply();
    if (!changed) return;
    this.fill.setDisplaySize(Math.max(0.01, this.width * r), 3);
    this.fill.setTint(this.fixedColor || r > 0.5 ? this.color : r > 0.25 ? 0xffcc00 : isSoftScreen() ? 0xff9f40 : 0xff3b30);
  }

  /** 보일지: 주인이 켰고 · 숨기지 않았고 · 화면 안이고 · (늘 보이기 또는 다쳤을 때) */
  private apply() {
    const show = this.owner && !this.suppressed && !this.culled && (this.always || (this.ratio >= 0 && this.ratio < 1));
    this.bg.setVisible(show);
    this.fill.setVisible(show);
  }

  /** 주인(몬스터 등)이 숨김/보임 (땅속·풀숲·보스) */
  setOwnerVisible(on: boolean) {
    this.owner = on;
    this.apply();
  }

  /** 36단계: 몬스터가 많을 때 먼 것은 숨김 (숨겨도 값은 계속 받음) */
  setSuppressed(on: boolean) {
    this.suppressed = on;
    this.apply();
  }

  /** 36단계: 화면 밖 (따로 그리는 체력바) */
  setCulled(on: boolean) {
    this.culled = on;
    this.apply();
  }

  /** 36단계: 컨테이너 밖에서 따로 그릴 때 자리 (가운데 x, 막대 y) */
  setPosition(x: number, y: number) {
    this.bg.setPosition(x, y);
    this.fill.setPosition(x - this.width / 2, y);
  }

  setDepth(d: number) {
    this.bg.setDepth(d);
    this.fill.setDepth(d);
    return this;
  }

  destroy() {
    this.bg.destroy();
    this.fill.destroy();
  }
}
