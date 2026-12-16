import Phaser from "phaser";

/**
 * 28단계: 바닥 타일 틈(검은 선) 없애기.
 * 확대·축소나 카메라 소수점 위치에서 GPU 가 타일 바로 바깥 픽셀(옆 타일·투명)을 섞어 그리면 경계에 선이 생긴다.
 * 타일마다 가장자리 1px 을 바깥으로 한 번 더 복사한(extrude) 타일셋을 만들어 쓰면, 섞여도 같은 색이라 안 보인다.
 * → addTilesetImage(name, key, w, h, EXTRUDE_MARGIN, EXTRUDE_SPACING)
 */
export const EXTRUDE_MARGIN = 1;
export const EXTRUDE_SPACING = 2;

/** key 텍스처(가로·세로로 tw×th 타일이 붙어 있음)를 늘린 텍스처 `${key}__ex` 로. 이미 있으면 그대로 */
export function extrudedTileset(scene: Phaser.Scene, key: string, tw: number, th: number, smooth = false): string {
  const out = `${key}__ex`;
  if (scene.textures.exists(out)) return out;
  const src = scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const cols = Math.max(1, Math.floor(src.width / tw));
  const rows = Math.max(1, Math.floor(src.height / th));
  const W = cols * (tw + EXTRUDE_SPACING);
  const H = rows * (th + EXTRUDE_SPACING);
  const canvas = scene.textures.createCanvas(out, W, H)!;
  const ctx = canvas.getContext();
  ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = c * tw;
      const sy = r * th;
      const dx = EXTRUDE_MARGIN + c * (tw + EXTRUDE_SPACING);
      const dy = EXTRUDE_MARGIN + r * (th + EXTRUDE_SPACING);
      // 가운데
      ctx.drawImage(src, sx, sy, tw, th, dx, dy, tw, th);
      // 위·아래·왼쪽·오른쪽 1px
      ctx.drawImage(src, sx, sy, tw, 1, dx, dy - 1, tw, 1);
      ctx.drawImage(src, sx, sy + th - 1, tw, 1, dx, dy + th, tw, 1);
      ctx.drawImage(src, sx, sy, 1, th, dx - 1, dy, 1, th);
      ctx.drawImage(src, sx + tw - 1, sy, 1, th, dx + tw, dy, 1, th);
      // 모서리
      ctx.drawImage(src, sx, sy, 1, 1, dx - 1, dy - 1, 1, 1);
      ctx.drawImage(src, sx + tw - 1, sy, 1, 1, dx + tw, dy - 1, 1, 1);
      ctx.drawImage(src, sx, sy + th - 1, 1, 1, dx - 1, dy + th, 1, 1);
      ctx.drawImage(src, sx + tw - 1, sy + th - 1, 1, 1, dx + tw, dy + th, 1, 1);
    }
  }
  canvas.refresh();
  canvas.setFilter(smooth ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);
  return out;
}
