import Phaser from "phaser";
import { NIGHT_DARKNESS, TWILIGHT_MS } from "../../../shared/src/constants";

/** bright: 가운데를 한 번 더 지워 더 밝게 (모닥불). 여러 빛은 지우기가 겹쳐서 자연스럽게 합쳐진다 */
export type Light = { x: number; y: number; radius: number; flicker?: boolean; bright?: boolean };

/** 어둠은 경계가 부드러워서 저해상도로 그린 뒤 늘려도 티가 안 난다 */
const SCALE = 4;
/** 어둠을 다시 그리는 간격. 그 사이 카메라가 움직여도 되도록 화면보다 넉넉하게 그린다 */
const REDRAW_MS = 33;
const MARGIN = 96;
/** 감시탑 시야 확장(줌 아웃)까지 덮을 수 있게 이 배율 기준으로 크기를 잡는다 */
const MIN_ZOOM = 0.6;

/**
 * 밤의 어둠. RenderTexture 를 어둡게 칠한 뒤, 빛(모닥불/플레이어) 자리만 부드럽게 지운다.
 * - 1/4 해상도로 그림
 * - 매 프레임이 아니라 30Hz 로 다시 그림. 텍스처를 월드 좌표에 고정해 두므로
 *   다시 그리지 않는 프레임에도 카메라 이동에 맞춰 어둠/빛 위치가 어긋나지 않는다.
 * - 화면 안에 보이는 빛만 처리
 */
export class NightOverlay {
  private rt: Phaser.GameObjects.RenderTexture;
  private lastDraw = -Infinity;

  constructor(private scene: Phaser.Scene) {
    this.rt = scene.add.renderTexture(0, 0, 1, 1).setOrigin(0).setScale(SCALE).setDepth(900);
    this.onResize();
    scene.scale.on("resize", this.onResize, this);
    scene.events.once("shutdown", () => scene.scale.off("resize", this.onResize, this));
  }

  private onResize() {
    const { width, height } = this.scene.scale;
    this.rt.resize(Math.ceil((width / MIN_ZOOM + MARGIN * 2) / SCALE), Math.ceil((height / MIN_ZOOM + MARGIN * 2) / SCALE));
    this.lastDraw = -Infinity;
  }

  /** 낮/밤 상태로부터 어둡기 (0 = 대낮, NIGHT_DARKNESS = 한밤) */
  static darkness(phase: string, phaseLeft: number, phaseDuration: number): number {
    const twilight = Math.min(TWILIGHT_MS, phaseDuration * 0.25);
    if (phase === "day") {
      // 해질녘: 낮이 끝나갈수록 어두워짐
      if (phaseLeft >= twilight) return 0;
      return NIGHT_DARKNESS * (1 - phaseLeft / twilight);
    }
    // 새벽: 밤이 끝나갈수록 밝아짐
    if (phaseLeft >= twilight) return NIGHT_DARKNESS;
    return NIGHT_DARKNESS * (phaseLeft / twilight);
  }

  update(darkness: number, lights: Light[], time: number) {
    const visible = darkness > 0.01;
    this.rt.setVisible(visible);
    if (!visible) return;
    this.rt.setAlpha(darkness);
    if (time - this.lastDraw < REDRAW_MS) return;
    this.lastDraw = time;

    // 화면보다 MARGIN 만큼 넓은 영역을 월드 좌표에 고정해서 그림
    const view = this.scene.cameras.main.worldView;
    const ox = Math.floor(view.x - MARGIN);
    const oy = Math.floor(view.y - MARGIN);
    const w = view.width + MARGIN * 2;
    const h = view.height + MARGIN * 2;
    this.rt.setPosition(ox, oy);

    // 불투명하게 다시 칠하면 지난 구멍도 덮이므로 clear 가 필요 없다 (어둡기는 오브젝트 alpha)
    this.rt.fill(0x060b22, 1); // 푸르스름한 밤

    for (const l of lights) {
      let r = l.radius;
      if (l.flicker) r *= 1 + Math.sin(time / 90 + l.x) * 0.03 + Math.sin(time / 37 + l.y) * 0.02;
      const sx = l.x - ox;
      const sy = l.y - oy;
      if (sx < -r || sy < -r || sx > w + r || sy > h + r) continue; // 화면 밖
      this.rt.stamp("light", undefined, sx / SCALE, sy / SCALE, { scale: (r * 2) / 256 / SCALE, erase: true });
      if (l.bright) {
        this.rt.stamp("light", undefined, sx / SCALE, sy / SCALE, { scale: r / 256 / SCALE, erase: true });
      }
    }
  }
}
