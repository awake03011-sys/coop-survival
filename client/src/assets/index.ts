import Phaser from "phaser";
import { CANVAS_TEXTURES, SHAPE_TEXTURES } from "./textures";
import { createAnimations, HIDDEN_ART, preloadSprites, SMOOTH_ART, SMOOTH_MONSTER_KEYS, SMOOTH_PLAYERS } from "./sprites";
import { ORE_COLORS, ORE_ROCK, REGIONS, type OreType } from "../../../shared/src/constants";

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

/** 49단계: 2배로 크게 그린 필드 그림 (부드러운 그림, 화면에는 0.5배로). 광석 바위 4종도 ore_vein 에서 만들어 같은 크기 */
export const HD_FIELD_SCALE = 0.5;
const HD_FIELD = new Set(["tree", "tree_2", "tree_3", "stump", "rock", "rubble", ...["ore_vein", "copper_vein", "gold_vein", "crystal_node"].flatMap((k) => [k, `${k}_remains`])]);
export const fieldScale = (key: string) => (HD_FIELD.has(key) ? HD_FIELD_SCALE : 1);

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
  // 18단계: 상점 · 알파카 상인 · 별사탕 코인 · 물건 아이콘
  scene.load.spritesheet("shop_building", "assets/shop/shop_building.png", { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet("merchant_walk", "assets/shop/merchant_walk.png", { frameWidth: 56, frameHeight: 56 });
  scene.load.spritesheet("merchant_wave", "assets/shop/merchant_attack.png", { frameWidth: 56, frameHeight: 56 });
  scene.load.spritesheet("merchant_hit", "assets/shop/merchant_hit.png", { frameWidth: 56, frameHeight: 56 });
  scene.load.spritesheet("coin16", "assets/shop/coin16.png", { frameWidth: 16, frameHeight: 16 });
  scene.load.spritesheet("shop_items", "assets/shop/items.png", { frameWidth: 24, frameHeight: 24 });
  // 26단계: 포탈 (파랑 = 연 곳 · 주황 = 마을, 48x64 × 6칸) · 환생 나비 아이콘
  scene.load.spritesheet("portal_blue", "assets/portal/portal_blue.png", { frameWidth: 48, frameHeight: 64 });
  scene.load.spritesheet("portal_orange", "assets/portal/portal_orange.png", { frameWidth: 48, frameHeight: 64 });
  // 27단계: 장비 아이콘 (24) · 떨어진 장비 가방 drop_<등급> (20) · 등급 테두리 frame_<등급> (28)
  for (const k of EQUIP_KEYS) scene.load.image(k, `assets/equip/${k}.png`);
  // 19단계: 펫 마당 (펫 집 · 울타리 · 밥그릇 · 물그릇) — 텍스처 키 = 건물 종류
  for (const k of YARD_KEYS) scene.load.image(k, `assets/yard/${k}.png`);
}

/** 27단계: 장비 그림 */
const RARITY_FILE_KEYS = ["common", "uncommon", "rare", "epic", "legendary"];
export const EQUIP_KEYS = [
  "weapon_sword", "weapon_bow", "weapon_hammer", "weapon_pickaxe", "weapon_wand", "armor_helm", "armor_body", "armor_boots", "acc_ring", "acc_amulet",
  ...RARITY_FILE_KEYS.map((r) => `drop_${r}`),
  ...RARITY_FILE_KEYS.map((r) => `frame_${r}`),
];

/** 19단계: 펫 마당 그림 */
export const YARD_KEYS = ["pet_house", "fence_h", "fence_v", "fence_gate", "bowl_food", "bowl_water"];

/** 17단계: 모험 모드 그림 키 (픽셀 그림이라 번지지 않게) */
const ADV_KEYS = ["portal_blue", "portal_orange", "adv_ground", "adv_props", "adv_waystone", "adv_camp", "shop_building", "merchant_walk", "merchant_wave", "merchant_hit", "coin16", "shop_items", ...YARD_KEYS, ...REGIONS.map((r) => `adv_tree_${r.id}`)];

/** Scene.create 에서 호출: 파일로 불러오지 않은 텍스처를 코드로 그린다 */
export function createTextures(scene: Phaser.Scene) {
  recolorOres(scene);
  // 픽셀 그림은 확대해도 번지지 않게
  for (const key of [...Object.keys(ASSET_FILES), ...ADV_KEYS, ...EQUIP_KEYS, ...HIDDEN_ART]) {
    if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  // 41단계: 3D 렌더 그림(상자 고양이)은 부드럽게
  for (const key of [...SMOOTH_ART, ...SMOOTH_MONSTER_KEYS, ...HD_FIELD, ...Object.keys(SMOOTH_PLAYERS).flatMap((b) => [`${b}_walk`, `${b}_attack`, `${b}_hit`])]) {
    if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  createAnimations(scene);
  // 17단계: 몬스터 진지 (깃발 펄럭 2칸) · 순간이동 돌 (켜짐 3칸 반복)
  if (scene.textures.exists("adv_camp") && !scene.anims.exists("adv_camp_idle")) {
    scene.anims.create({ key: "adv_camp_idle", frames: scene.anims.generateFrameNumbers("adv_camp", { frames: [0, 1] }), frameRate: 3, repeat: -1 });
  }
  if (scene.textures.exists("adv_waystone") && !scene.anims.exists("adv_waystone_on")) {
    scene.anims.create({ key: "adv_waystone_on", frames: scene.anims.generateFrameNumbers("adv_waystone", { frames: [1, 2, 3] }), frameRate: 5, repeat: -1 });
  }

  // 18단계: 상점 간판 · 알파카 상인 · 코인 회전
  const anim = (key: string, tex: string, frames: number[], rate: number, repeat = -1) => {
    if (scene.textures.exists(tex) && !scene.anims.exists(key)) scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(tex, { frames }), frameRate: rate, repeat });
  };
  anim("shop_sign", "shop_building", [0, 1], 2);
  anim("merchant_walk", "merchant_walk", [0, 1, 2, 3], 6);
  anim("merchant_idle", "merchant_walk", [0], 1);
  anim("merchant_wave", "merchant_wave", [0, 1, 2, 1], 7, 1);
  anim("coin_spin", "coin16", [0, 1, 2, 3], 8);
  anim("portal_blue_spin", "portal_blue", [0, 1, 2, 3, 4, 5], 10);
  anim("portal_orange_spin", "portal_orange", [0, 1, 2, 3, 4, 5], 10);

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

// ───────── 33단계: 광석 바위 색 = 자원 아이콘 색 ─────────

import { drawOreShape } from "./oreShapes";

/** 광석 바위 그림(ore_vein.png)의 색 → 바꿀 자리 */
const ORE_SRC = {
  rock: ["#5f7160", "#8d977f", "#4e484a"], // 몸통 · 밝은 쪽 · 그늘
  speck: ["#ef914f", "#d14b34", "#f1c471", "#f2eaf1"], // 가운데 · 그늘 · 밝은 쪽 · 반짝임
};
/** 노드 종류 → 광석 */
export const ORE_NODES: Record<string, OreType> = { ore_vein: "ore", copper_vein: "copper_ore", gold_vein: "gold_ore", crystal_node: "crystal_ore" };

const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/**
 * 모든 광석 바위를 같은 바위 그림(ore_vein.png)에서 만든다: 바위는 ORE_ROCK, 박힌 광석은 ORE_COLORS (자원 아이콘과 같은 색).
 * 예전에는 구리 바위가 주황 바위에 초록 점, 수정이 청록 바위에 분홍 결정이라 아이콘과 달라 헷갈렸다.
 */
function recolorOres(scene: Phaser.Scene) {
  const game = scene.game as Phaser.Game & { __oresRecolored?: boolean };
  if (game.__oresRecolored || !scene.textures.exists("ore_vein") || !scene.textures.exists("ore_vein_remains")) return;
  game.__oresRecolored = true;
  const rockTo = [ORE_ROCK.body, ORE_ROCK.light, ORE_ROCK.shade].map(hex);
  const src = scene.textures.get("ore_vein").getSourceImage() as HTMLImageElement;
  const srcRem = scene.textures.get("ore_vein_remains").getSourceImage() as HTMLImageElement;
  const make = (key: string, img: HTMLImageElement, speckTo: number[][] | null) => {
    const from = [...ORE_SRC.rock, ...ORE_SRC.speck].map(hex);
    const to = [...rockTo, ...(speckTo ?? ORE_SRC.speck.map(hex))];
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.createCanvas(key, img.width, img.height)!;
    const ctx = tex.getContext();
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      for (let j = 0; j < from.length; j++) {
        const f = from[j];
        if (d[i] === f[0] && d[i + 1] === f[1] && d[i + 2] === f[2]) {
          d[i] = to[j][0];
          d[i + 1] = to[j][1];
          d[i + 2] = to[j][2];
          break;
        }
      }
    }
    ctx.putImageData(data, 0, 0);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  };
  for (const [node, type] of Object.entries(ORE_NODES)) {
    const k = ORE_COLORS[type];
    // 36단계: 원래 점(광석 색)은 바위 색으로 지우고, 그 위에 광석마다 다른 모양을 그림 (철 네모 · 구리 동글 · 수정 뾰족 · 금 별)
    make(node, src, [ORE_ROCK.light, ORE_ROCK.shade, ORE_ROCK.light, ORE_ROCK.light].map(hex));
    const tex = scene.textures.get(node) as Phaser.Textures.CanvasTexture;
    const ctx = tex.getContext();
    const sc = src.width / 48;
    for (const [x, y, r] of [[17, 22, 5.5], [31, 17, 4.5], [29, 29, 4]] as [number, number, number][]) drawOreShape(ctx, type, x * sc, y * sc, r * sc, k, "rgba(20,18,28,0.95)", Math.max(1, sc));
    tex.refresh();
    make(`${node}_remains`, srcRem, null);
  }
}
