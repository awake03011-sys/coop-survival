import Phaser from "phaser";
import { CANVAS_TEXTURES, SHAPE_TEXTURES } from "./textures";
import { createAnimations, preloadSprites } from "./sprites";
import { REGIONS } from "../../../shared/src/constants";

export { GRASS_VARIANTS } from "./textures";

/**
 * 그림 파일로 바꿀 텍스처 목록 (키 → 경로).
 *
 * 예) 나무를 그림으로 바꾸려면 client/public/assets/tree.png (64x80, 밑동이 아래쪽 가운데) 를 넣고
 *     tree: "assets/tree.png",
 * 를 추가한다. 여기 적힌 키는 코드로 그리지 않고 파일을 그대로 쓴다.
 * 키와 크기는 assets/textures.ts 의 SHAPE_TEXTURES / CANVAS_TEXTURES 를 참고.
 */
/** 11단계: Ninja Adventure (pixel-boy, CC0) 타일셋에서 잘라 온 그림 (scripts/pack-assets.py) */
const PACK_TILES = [
  "grass",
  "tree", "tree_2", "tree_3", "stump", "rock", "rubble",
  "ore_vein", "ore_vein_remains", "copper_vein", "copper_vein_remains", "crystal_node", "crystal_node_remains",
  "wood_wall", "stone_wall", "door", "workbench", "furnace", "blacksmith", "storage", "bed", "campfire",
  "arrow_turret", "cannon_turret", "frost_turret", "flame_turret", "magic_turret", "watchtower", "lamp_tower", "heal_totem",
];

export const ASSET_FILES: Record<string, string> = Object.fromEntries(PACK_TILES.map((k) => [k, `assets/tiles/${k}.png`]));

/** 모든 텍스처 키 (코드로 그리는 것 + 파일) */
export const TEXTURE_KEYS = [...new Set([...Object.keys(SHAPE_TEXTURES), ...Object.keys(CANVAS_TEXTURES), ...Object.keys(ASSET_FILES)])];

/** Scene.preload 에서 호출: 그림 파일 불러오기 */
export function preloadAssets(scene: Phaser.Scene) {
  for (const [key, url] of Object.entries(ASSET_FILES)) scene.load.image(key, url);
  preloadSprites(scene);
  // 17단계 모험 모드: 지역 바닥(지역 6줄 × 변형 4칸) · 장식 · 지역 나무 · 순간이동 돌 · 몬스터 진지
  scene.load.image("adv_ground", "assets/adventure/ground.png");
  scene.load.spritesheet("adv_props", "assets/adventure/props.png", { frameWidth: 32, frameHeight: 32 });
  for (const r of REGIONS) scene.load.image(`adv_tree_${r.id}`, `assets/adventure/tree_${r.id}.png`);
  scene.load.spritesheet("adv_waystone", "assets/adventure/waystone.png", { frameWidth: 32, frameHeight: 64 });
  scene.load.spritesheet("adv_camp", "assets/adventure/monster_camp.png", { frameWidth: 96, frameHeight: 96 });
}

/** 17단계: 모험 모드 그림 키 (픽셀 그림이라 번지지 않게) */
const ADV_KEYS = ["adv_ground", "adv_props", "adv_waystone", "adv_camp", ...REGIONS.map((r) => `adv_tree_${r.id}`)];

/** Scene.create 에서 호출: 파일로 불러오지 않은 텍스처를 코드로 그린다 */
export function createTextures(scene: Phaser.Scene) {
  // 픽셀 그림은 확대해도 번지지 않게
  for (const key of [...Object.keys(ASSET_FILES), ...ADV_KEYS]) {
    if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  createAnimations(scene);
  // 17단계: 몬스터 진지 (깃발 펄럭 2칸) · 순간이동 돌 (켜짐 3칸 반복)
  if (scene.textures.exists("adv_camp") && !scene.anims.exists("adv_camp_idle")) {
    scene.anims.create({ key: "adv_camp_idle", frames: scene.anims.generateFrameNumbers("adv_camp", { frames: [0, 1] }), frameRate: 3, repeat: -1 });
  }
  if (scene.textures.exists("adv_waystone") && !scene.anims.exists("adv_waystone_on")) {
    scene.anims.create({ key: "adv_waystone_on", frames: scene.anims.generateFrameNumbers("adv_waystone", { frames: [1, 2, 3] }), frameRate: 5, repeat: -1 });
  }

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
