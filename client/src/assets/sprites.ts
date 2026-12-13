import Phaser from "phaser";
import { MONSTERS, RIVAL_KEYS } from "../../../shared/src/constants";

/**
 * 13-B: 귀여운 오리지널 캐릭터 그림 (게임 전용 픽셀 아트, client/public/assets/sprites/).
 *
 * - 플레이어 직업 5종·몬스터 11종은 56x56 칸, 보스 7종은 112x112 칸
 * - 가로 한 줄 시트: walk 4칸 / attack 3칸 / hit 2칸
 * - 모두 **왼쪽을 봄** → 오른쪽으로 갈 때 좌우 뒤집기. 위/아래도 같은 그림.
 * - 텍스처 키: `<그림이름>_walk` / `_attack` / `_hit`, 애니메이션 키도 같음
 *   (slime_small 은 slime 그림을 작게)
 */
export const PLAYER_CLASSES = ["warrior", "hunter", "builder", "gatherer", "unicorn"] as const;
const MONSTER_ART = ["zombie", "wolf", "skeleton", "troll", "bomb_bat", "mole", "spider", "shield", "shaman", "slime", "giant_bat"] as const;
const BOSS_ART = ["golem", "lich", "fire_guardian", "frost_guardian", "venom_guardian", "shadow_guardian", "overlord"] as const;

export type SheetState = "walk" | "attack" | "hit";
const STATES: { state: SheetState; frames: number; frameRate: number; repeat: number }[] = [
  { state: "walk", frames: 4, frameRate: 8, repeat: -1 },
  { state: "attack", frames: 3, frameRate: 12, repeat: 0 },
  { state: "hit", frames: 2, frameRate: 14, repeat: 0 },
];

export interface SpriteSpec {
  /** 그림 이름 (텍스처 키 앞부분) */
  base: string;
  /** 칸 크기 (56 / 112) */
  frame: number;
  /** 화면 배율 */
  scale: number;
  /** 원점 y (0~1): 발밑이 몸 중심보다 조금 아래 오게 */
  originY: number;
  /** 머리 꼭대기 (원점 기준, 화면 픽셀, 음수) — 체력바·이름표 위치 */
  top: number;
}

const ORIGIN_Y = 0.8;
/** 칸 안에서 그림이 차지하는 높이 (대략) / 머리 위 빈 칸 */
const make = (base: string, frame: number, scale: number): SpriteSpec => ({
  base, frame, scale, originY: ORIGIN_Y,
  top: -(frame * ORIGIN_Y - frame * 0.07) * scale,
});

/** 플레이어 그림 (32px 정도 크기로) */
export const PLAYER_SCALE = 0.62;
export const playerSprite = (cls: string | undefined): SpriteSpec => make(isPlayerArt(cls) ? cls : "warrior", 56, PLAYER_SCALE);
const isPlayerArt = (c: unknown): c is (typeof PLAYER_CLASSES)[number] => (PLAYER_CLASSES as readonly string[]).includes(c as string);

/** 몬스터 종류 → 그림 (크기는 충돌 반지름에 맞춤) */
export const MONSTER_SPRITES: Record<string, SpriteSpec> = {};
for (const kind of Object.keys(MONSTERS)) {
  const r = MONSTERS[kind as keyof typeof MONSTERS].radius;
  const boss = (BOSS_ART as readonly string[]).includes(kind);
  const base = kind === "slime_small" ? "slime" : kind;
  if (!boss && !(MONSTER_ART as readonly string[]).includes(base)) continue;
  MONSTER_SPRITES[kind] = boss ? make(base, 112, (r * 2.9) / 95) : make(base, 56, (r * 2.6) / 45);
}
/** 22단계: AI 마을 주민 (assets/rival/<마을>_walk.png …, 텍스처 키 rv_<마을>_walk) */
for (const key of RIVAL_KEYS) {
  const kind = `rv_${key}` as keyof typeof MONSTERS;
  MONSTER_SPRITES[kind] = make(kind, 56, (MONSTERS[kind].radius * 2.6) / 45);
}

/** 15단계: 펫 6종 (56x56 칸, 플레이어보다 작게 그려져 있음 → 같은 배율) */
export const PET_ART = ["pet_jelly", "pet_squirrel", "pet_bat", "pet_shroom", "pet_cloud", "pet_yarn"] as const;
/** 19단계: 단계별 그림 (아기는 원래 그림, 어린이·어른은 <펫>_child / <펫>_adult) */
export const PET_GROWN_STAGES = ["child", "adult"] as const;
export const petSprite = (kind: string, stage = "baby", scale = 1): SpriteSpec => {
  const k = (PET_ART as readonly string[]).includes(kind) ? kind : "pet_jelly";
  const base = stage === "child" || stage === "adult" ? `${k}_${stage}` : k;
  return make(base, 56, PLAYER_SCALE * scale);
};

/** 15단계: 모자(32x24) · 이모티콘(24x24) · 꾸미기 건물(48x48 2칸) */
export const HAT_ART = ["hat_flower", "hat_party", "hat_crown", "hat_ribbon", "hat_witch", "hat_chef", "hat_sunglasses", "hat_bear_ears"] as const;
export const EMOTE_ART = ["emote_heart", "emote_help", "emote_gather", "emote_good", "emote_laugh", "emote_sleepy"] as const;
export const DECOR_ART = [
  "deco_flowerbed", "deco_fountain", "deco_flag", "deco_lanterns",
  // 19단계 꾸미기 8종
  "deco_bench", "deco_swing", "deco_picnic", "deco_mailbox", "deco_lamp", "deco_flower_arch", "deco_duck_pond", "deco_rainbow",
] as const;
/** 19단계: 늘 움직이지 않는 꾸미기 (그네는 사람이 앉을 때만, 우체통은 편지가 올 때 2번째 칸) */
export const DECOR_STILL = new Set<string>(["deco_bench", "deco_swing", "deco_picnic", "deco_mailbox", "deco_lamp"]);

/**
 * 15단계 모자 얹는 자리: 직업마다 머리 꼭대기 (56x56 칸 안 픽셀, 왼쪽을 보는 그림 기준).
 * eyeY: 선글라스 높이. 화면 위치는 hatOffset() 으로 (오른쪽을 보면 x 를 뒤집음)
 */
// prettier-ignore
const HEAD: Record<string, { x: number; y: number; eyeY: number }> = {
  warrior:  { x: 28, y: 12, eyeY: 21 },
  hunter:   { x: 28, y: 12, eyeY: 21 },
  builder:  { x: 28, y: 9, eyeY: 30 }, // 헬멧 꼭대기(10줄)에 얹고, 선글라스는 헬멷 아래 얼굴 눈 높이
  gatherer: { x: 28, y: 11, eyeY: 18 },
  unicorn:  { x: 25, y: 11, eyeY: 19 },
};
/** 모자 크기 배율 (32x24 그림) — 16단계 수정: 이전보다 1.5배 */
export const HAT_SCALE = PLAYER_SCALE * 0.8 * 1.5;

/** 모자 위치 (캐릭터 원점 기준 화면 좌표) */
export function hatOffset(cls: string | undefined, hat: string, facingRight: boolean) {
  const h = HEAD[cls ?? "warrior"] ?? HEAD.warrior;
  const glasses = hat === "hat_sunglasses";
  const fx = (h.x - 28) * PLAYER_SCALE;
  // 모자 아래쪽 가운데를 머리 꼭대기에 (조금 겹치게), 선글라스는 눈 높이 가운데
  const y = ((glasses ? h.eyeY : h.y + 3) - 56 * ORIGIN_Y) * PLAYER_SCALE;
  return { x: facingRight ? -fx : fx, y, originY: glasses ? 0.5 : 1 };
}

/** 불러올 그림 (이름, 폴더, 칸 크기) */
const ART: { base: string; dir: string; frame: number; file?: string }[] = [
  ...PET_ART.map((b) => ({ base: b, dir: "pets", frame: 56 })),
  ...PET_ART.flatMap((b) => PET_GROWN_STAGES.map((st) => ({ base: `${b}_${st}`, dir: "pets", frame: 56 }))),
  ...PLAYER_CLASSES.map((b) => ({ base: b, dir: "players", frame: 56 })),
  ...MONSTER_ART.map((b) => ({ base: b, dir: "monsters", frame: 56 })),
  ...BOSS_ART.map((b) => ({ base: b, dir: "bosses", frame: 112 })),
  ...RIVAL_KEYS.map((k) => ({ base: `rv_${k}`, dir: "", frame: 56, file: `assets/rival/${k}` })),
];

/** 22단계: AI 마을 촌장 집(64x64) · 무너진 촌장 집 · 영역 깃발(24x32) 텍스처 키 */
export const rivalHallKey = (key: string, ruined = false) => `rv_${key}_${ruined ? "ruined" : "hall"}`;
export const rivalFlagKey = (key: string) => `rv_${key}_flag`;

/** 모든 스프라이트 텍스처 키 (테스트·확인용) */
export function spriteKeys(): string[] {
  return ART.flatMap((a) => STATES.map((s) => `${a.base}_${s.state}`));
}

export function preloadSprites(scene: Phaser.Scene) {
  for (const h of HAT_ART) scene.load.image(h, `assets/sprites/hats/${h}.png`);
  for (const e of EMOTE_ART) scene.load.image(e, `assets/sprites/emotes/${e}.png`);
  for (const d of DECOR_ART) scene.load.spritesheet(d, `assets/sprites/decor/${d}.png`, { frameWidth: 48, frameHeight: 48 });
  for (const k of RIVAL_KEYS) {
    scene.load.image(rivalHallKey(k), `assets/rival/${k}_hall.png`);
    scene.load.image(rivalHallKey(k, true), `assets/rival/${k}_hall_ruined.png`);
    scene.load.image(rivalFlagKey(k), `assets/rival/${k}_flag.png`);
  }
  for (const a of ART) {
    for (const s of STATES) {
      const url = a.file ? `${a.file}_${s.state}.png` : `assets/sprites/${a.dir}/${a.base}_${s.state}.png`;
      scene.load.spritesheet(`${a.base}_${s.state}`, url, { frameWidth: a.frame, frameHeight: a.frame });
    }
  }
}

/** Scene.create 에서: 애니메이션 만들기 */
export function createAnimations(scene: Phaser.Scene) {
  const anims = scene.anims;
  // 15단계 꾸미기 건물: 2칸 반복 (분수 물결·깃발 펄럭임)
  for (const d of DECOR_ART) {
    if (scene.textures.exists(d) && !anims.exists(d)) anims.create({ key: d, frames: anims.generateFrameNumbers(d, { start: 0, end: 1 }), frameRate: 3, repeat: -1 });
  }
  for (const a of ART) {
    for (const s of STATES) {
      const key = `${a.base}_${s.state}`;
      if (!scene.textures.exists(key) || anims.exists(key)) continue;
      anims.create({ key, frames: anims.generateFrameNumbers(key, { start: 0, end: s.frames - 1 }), frameRate: s.frameRate, repeat: s.repeat });
    }
  }
}

export const animKey = (base: string, state: SheetState) => `${base}_${state}`;
