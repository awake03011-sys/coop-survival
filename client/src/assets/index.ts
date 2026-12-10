import Phaser from "phaser";
import { CANVAS_TEXTURES, SHAPE_TEXTURES } from "./textures";

export { GRASS_VARIANTS } from "./textures";

/**
 * 그림 파일로 바꿀 텍스처 목록 (키 → 경로).
 *
 * 예) 나무를 그림으로 바꾸려면 client/public/assets/tree.png (64x80, 밑동이 아래쪽 가운데) 를 넣고
 *     tree: "assets/tree.png",
 * 를 추가한다. 여기 적힌 키는 코드로 그리지 않고 파일을 그대로 쓴다.
 * 키와 크기는 assets/textures.ts 의 SHAPE_TEXTURES / CANVAS_TEXTURES 를 참고.
 */
export const ASSET_FILES: Record<string, string> = {
  // tree: "assets/tree.png",
};

/** 모든 텍스처 키 (코드로 그리는 것 + 파일) */
export const TEXTURE_KEYS = [...new Set([...Object.keys(SHAPE_TEXTURES), ...Object.keys(CANVAS_TEXTURES), ...Object.keys(ASSET_FILES)])];

/** Scene.preload 에서 호출: 그림 파일 불러오기 */
export function preloadAssets(scene: Phaser.Scene) {
  for (const [key, url] of Object.entries(ASSET_FILES)) scene.load.image(key, url);
}

/** Scene.create 에서 호출: 파일로 불러오지 않은 텍스처를 코드로 그린다 */
export function createTextures(scene: Phaser.Scene) {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  for (const [key, tex] of Object.entries(SHAPE_TEXTURES)) {
    if (scene.textures.exists(key)) continue;
    g.clear();
    tex.draw(g);
    g.generateTexture(key, tex.width, tex.height);
  }
  g.destroy();

  for (const [key, tex] of Object.entries(CANVAS_TEXTURES)) {
    if (scene.textures.exists(key)) continue;
    const canvas = scene.textures.createCanvas(key, tex.width, tex.height)!;
    tex.draw(canvas.getContext());
    canvas.refresh();
  }
}
