import Phaser from "phaser";
import { MONSTERS } from "../../../shared/src/constants";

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

/** 불러올 그림 (이름, 폴더, 칸 크기) */
const ART: { base: string; dir: string; frame: number }[] = [
  ...PLAYER_CLASSES.map((b) => ({ base: b, dir: "players", frame: 56 })),
  ...MONSTER_ART.map((b) => ({ base: b, dir: "monsters", frame: 56 })),
  ...BOSS_ART.map((b) => ({ base: b, dir: "bosses", frame: 112 })),
];

/** 모든 스프라이트 텍스처 키 (테스트·확인용) */
export function spriteKeys(): string[] {
  return ART.flatMap((a) => STATES.map((s) => `${a.base}_${s.state}`));
}

export function preloadSprites(scene: Phaser.Scene) {
  for (const a of ART) {
    for (const s of STATES) {
      scene.load.spritesheet(`${a.base}_${s.state}`, `assets/sprites/${a.dir}/${a.base}_${s.state}.png`, { frameWidth: a.frame, frameHeight: a.frame });
    }
  }
}

/** Scene.create 에서: 애니메이션 만들기 */
export function createAnimations(scene: Phaser.Scene) {
  const anims = scene.anims;
  for (const a of ART) {
    for (const s of STATES) {
      const key = `${a.base}_${s.state}`;
      if (!scene.textures.exists(key) || anims.exists(key)) continue;
      anims.create({ key, frames: anims.generateFrameNumbers(key, { start: 0, end: s.frames - 1 }), frameRate: s.frameRate, repeat: s.repeat });
    }
  }
}

export const animKey = (base: string, state: SheetState) => `${base}_${state}`;
