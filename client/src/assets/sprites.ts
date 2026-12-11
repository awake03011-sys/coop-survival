import Phaser from "phaser";

/**
 * 11단계: Ninja Adventure 에셋 팩(pixel-boy, CC0) 스프라이트 시트와 애니메이션.
 *
 * 파일은 client/public/assets/ (scripts/pack-assets.py 가 팩에서 골라 복사).
 * - 캐릭터 시트 (16x16 칸): 열 = 방향(아래/위/왼/오른쪽), 행 0~3 = 걷기, 행 4 = 공격
 * - 짐승 시트 (16x16 칸): 열 = 방향, 행 0~3 = 걷기 (공격 모션 없음 → 튀어나가기)
 * - 보스: 가로 한 줄 걷기 / 피격 애니메이션 (앞모습만, 좌우는 뒤집기)
 */

export type Dir = "down" | "up" | "left" | "right";
export const DIRS: Dir[] = ["down", "up", "left", "right"];

/** 방향 벡터 → 4방향 */
export function dirOf(dx: number, dy: number): Dir {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "left" : "right";
  return dy < 0 ? "up" : "down";
}

const FRAME = 16;

/** 플레이어 직업별 캐릭터 (none = 직업 고르기 전) */
export const PLAYER_SHEETS: Record<string, string> = {
  none: "pl_none",
  warrior: "pl_warrior",
  hunter: "pl_hunter",
  builder: "pl_builder",
  gatherer: "pl_gatherer",
};
/** 플레이어 그림 배율 (16px → 32px) */
export const PLAYER_SCALE = 2;

export interface MonsterSprite {
  /** char: 캐릭터 시트(공격 있음) / beast: 짐승 시트 / boss: 보스 줄 애니메이션 */
  type: "char" | "beast" | "boss";
  /** 텍스처 키 (보스는 걷기 텍스처, 피격은 `${kind}_hit`) */
  sheet: string;
  scale: number;
  /** 원점 y (0~1): 발밑이 몸 중심보다 조금 아래 오게 */
  originY: number;
  /** 밤에 빛나는 눈 위치: 그림 칸 높이 대비 (위 0 ~ 아래 1), 두 눈 사이 (그림 픽셀) */
  eyeY: number;
  eyeGap: number;
  /** 보스: 걷기 / 피격 프레임 크기 */
  frame?: { w: number; h: number };
  hitFrame?: { w: number; h: number };
  /** 보스: 공격 애니메이션이 있으면 */
  attack?: boolean;
}

const char = (sheet: string, scale: number, eyeY = 0.42, eyeGap = 4): MonsterSprite => ({ type: "char", sheet, scale, originY: 0.72, eyeY, eyeGap });
const beast = (sheet: string, scale: number, eyeY = 0.45, eyeGap = 5, originY = 0.7): MonsterSprite => ({ type: "beast", sheet, scale, originY, eyeY, eyeGap });
const boss = (scale: number, w: number, h: number, eyeY: number, eyeGap: number, hit?: { w: number; h: number }, attack = false): MonsterSprite => ({
  type: "boss", sheet: "", scale, originY: 0.75, eyeY, eyeGap, frame: { w, h }, hitFrame: hit ?? { w, h }, attack,
});

/** 몬스터 종류 → 그림 */
export const MONSTER_SPRITES: Record<string, MonsterSprite> = {
  zombie: char("mo_zombie", 2.25, 0.36, 0),
  skeleton: char("mo_skeleton", 2, 0.4, 5),
  shield: char("mo_shield", 2.5, 0.38, 4),
  shaman: char("mo_shaman", 2, 0.5, 4),
  wolf: beast("mo_wolf", 2, 0.38, 6),
  troll: beast("mo_troll", 3, 0.36, 5),
  bomb_bat: beast("mo_bomb_bat", 1.75, 0.4, 5, 0.6),
  mole: beast("mo_mole", 2, 0.42, 6),
  spider: beast("mo_spider", 2, 0.45, 4),
  slime: beast("mo_slime", 2.5, 0.6, 6),
  slime_small: beast("mo_slime", 1.5, 0.6, 6),
  giant_bat: beast("mo_giant_bat", 2.5, 0.4, 5, 0.6),
  golem: boss(2, 50, 50, 0.5, 0),
  lich: boss(1.8, 50, 50, 0.62, 12),
  fire_guardian: boss(2.3, 50, 50, 0.62, 12),
  frost_guardian: boss(2.2, 96, 48, 0.33, 4),
  venom_guardian: boss(2, 62, 62, 0.42, 12, undefined, true),
  shadow_guardian: boss(1.8, 82, 82, 0.5, 6, { w: 68, h: 68 }),
  overlord: boss(3, 96, 48, 0.33, 4),
};
for (const [kind, s] of Object.entries(MONSTER_SPRITES)) if (s.type === "boss") s.sheet = `${kind}_walk`;

/** 게임 키 → 파일 (캐릭터·짐승 시트) */
const SHEET_FILES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(PLAYER_SHEETS).map(([cls, key]) => [key, `assets/sprites/players/${cls}.png`])),
  mo_zombie: "assets/sprites/monsters/zombie.png",
  mo_skeleton: "assets/sprites/monsters/skeleton.png",
  mo_shield: "assets/sprites/monsters/shield.png",
  mo_shaman: "assets/sprites/monsters/shaman.png",
  mo_wolf: "assets/sprites/monsters/wolf.png",
  mo_troll: "assets/sprites/monsters/troll.png",
  mo_bomb_bat: "assets/sprites/monsters/bomb_bat.png",
  mo_mole: "assets/sprites/monsters/mole.png",
  mo_spider: "assets/sprites/monsters/spider.png",
  mo_slime: "assets/sprites/monsters/slime.png",
  mo_giant_bat: "assets/sprites/monsters/giant_bat.png",
};
/** 캐릭터 시트 (공격 행 있음) */
const CHAR_SHEETS = new Set([...Object.values(PLAYER_SHEETS), "mo_zombie", "mo_skeleton", "mo_shield", "mo_shaman"]);

/** 모든 스프라이트 텍스처 키 (테스트·확인용) */
export function spriteKeys(): string[] {
  const keys = Object.keys(SHEET_FILES);
  for (const [kind, s] of Object.entries(MONSTER_SPRITES)) {
    if (s.type !== "boss") continue;
    keys.push(`${kind}_walk`, `${kind}_hit`);
    if (s.attack) keys.push(`${kind}_attack`);
  }
  return keys;
}

export function preloadSprites(scene: Phaser.Scene) {
  for (const [key, url] of Object.entries(SHEET_FILES)) scene.load.spritesheet(key, url, { frameWidth: FRAME, frameHeight: FRAME });
  for (const [kind, s] of Object.entries(MONSTER_SPRITES)) {
    if (s.type !== "boss") continue;
    scene.load.spritesheet(`${kind}_walk`, `assets/sprites/bosses/${kind}_walk.png`, { frameWidth: s.frame!.w, frameHeight: s.frame!.h });
    scene.load.spritesheet(`${kind}_hit`, `assets/sprites/bosses/${kind}_hit.png`, { frameWidth: s.hitFrame!.w, frameHeight: s.hitFrame!.h });
    if (s.attack) scene.load.spritesheet(`${kind}_attack`, `assets/sprites/bosses/${kind}_attack.png`, { frameWidth: s.frame!.w, frameHeight: s.frame!.h });
  }
}

/** 애니메이션 키 */
export const walkAnim = (sheet: string, dir: Dir) => `${sheet}_walk_${dir}`;
/** 걷기 0번 프레임 (멈춰 있을 때) */
export const idleFrame = (dir: Dir) => DIRS.indexOf(dir);
/** 공격 프레임 (캐릭터 시트 4행) */
export const attackFrame = (dir: Dir) => 16 + DIRS.indexOf(dir);

/** Scene.create 에서: 애니메이션 만들기 + 픽셀이 번지지 않게 */
export function createAnimations(scene: Phaser.Scene) {
  const anims = scene.anims;
  for (const key of spriteKeys()) {
    if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  for (const key of Object.keys(SHEET_FILES)) {
    if (!scene.textures.exists(key)) continue;
    DIRS.forEach((dir, col) => {
      const k = walkAnim(key, dir);
      if (anims.exists(k)) return;
      anims.create({ key: k, frames: anims.generateFrameNumbers(key, { frames: [0, 1, 2, 3].map((row) => row * 4 + col) }), frameRate: CHAR_SHEETS.has(key) ? 8 : 7, repeat: -1 });
    });
  }
  for (const [kind, s] of Object.entries(MONSTER_SPRITES)) {
    if (s.type !== "boss" || !scene.textures.exists(`${kind}_walk`)) continue;
    if (!anims.exists(`${kind}_walk`)) anims.create({ key: `${kind}_walk`, frames: anims.generateFrameNumbers(`${kind}_walk`), frameRate: 8, repeat: -1 });
    if (!anims.exists(`${kind}_hit`) && scene.textures.exists(`${kind}_hit`)) anims.create({ key: `${kind}_hit`, frames: anims.generateFrameNumbers(`${kind}_hit`), frameRate: 14, repeat: 0 });
    if (s.attack && !anims.exists(`${kind}_attack`) && scene.textures.exists(`${kind}_attack`)) anims.create({ key: `${kind}_attack`, frames: anims.generateFrameNumbers(`${kind}_attack`), frameRate: 12, repeat: 0 });
  }
}

/** 이 텍스처가 캐릭터 시트인지 (공격 프레임 있음) */
export const hasAttackRow = (sheet: string) => CHAR_SHEETS.has(sheet);
