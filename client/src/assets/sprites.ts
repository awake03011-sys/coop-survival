import Phaser from "phaser";
import { MONSTERS, RIVAL_KEYS } from "../../../shared/src/constants";

/**
 * 13-B: 귀여운 오리지널 캐릭터 그림 (게임 전용 픽셀 아트, client/public/assets/sprites/).
 *
 * - 몬스터 11종은 56x56 칸, 보스 7종은 112x112 칸 (플레이어 직업은 47단계부터 모두 부드러운 그림: SMOOTH_PLAYERS)
 * - 가로 한 줄 시트: walk 4칸 / attack 3칸 / hit 2칸
 * - 모두 **왼쪽을 봄** → 오른쪽으로 갈 때 좌우 뒤집기. 위/아래도 같은 그림.
 * - 텍스처 키: `<그림이름>_walk` / `_attack` / `_hit`, 애니메이션 키도 같음
 *   (slime_small 은 slime 그림을 작게)
 */
export const PLAYER_CLASSES = ["warrior", "hunter", "builder", "gatherer", "unicorn", "moonbunny", "boxcat", "painter", "gentfox"] as const;
/**
 * 41단계 히든 상자 고양이: 3D 렌더 그림 (112x112 칸) — 0.5배로, LINEAR(부드럽게) 필터로 그림.
 * 다른 캐릭터(픽셀 아트, NEAREST)와 일부러 달라 보이게 (그림자·빛이 입체)
 */
export const SMOOTH_PLAYERS: Record<string, { frame: number; scale: number }> = {
  // 47단계: 기본 캐릭터 6명 새 그림 (사용자가 다듬은 원화) — 128 칸 LINEAR. 요청은 약 0.45배였지만 화가·여우신사(0.48)와 나란히 세우니 작아 보여 0.48 로 맞춤
  warrior: { frame: 128, scale: 0.48 },
  hunter: { frame: 128, scale: 0.48 },
  builder: { frame: 128, scale: 0.48 },
  gatherer: { frame: 128, scale: 0.48 },
  unicorn: { frame: 128, scale: 0.48 },
  moonbunny: { frame: 128, scale: 0.48 },
  boxcat: { frame: 112, scale: 0.5 },
  // 42단계 숨은 화가: 128 칸 부드러운 그림 — 그림 README 대로 0.48배, LINEAR
  painter: { frame: 128, scale: 0.48 },
  // 43단계 여우신사: 사용자가 그린 크레용 그림 — 128 칸 0.48배, LINEAR
  gentfox: { frame: 128, scale: 0.48 },
};
/** 41단계: 상자 고양이 해금 연출 큰 그림(224x224) · 차원 발(256x256) — LINEAR */
export const SMOOTH_ART = ["boxcat_reveal_x2", "stomp_paw", "painter_reveal", "brush_stroke", "easel_lottery", "easel_lottery_open", "gentfox_reveal_x2"] as const;
/** 39단계 히든 아기 달토끼: 떡 투사체(12x12) — NEAREST (해금 연출 큰 그림은 47단계부터 moonbunny_portrait) */
export const HIDDEN_ART = ["proj_tteok"] as const;
/** 47단계: 직업 카드 · 해금 연출에 쓰는 큰 그림 (assets/sprites/players/<키>_portrait.png, 128x128) */
export const portraitUrl = (cls: string) => `assets/sprites/players/${cls}_portrait.png`;
export const PORTRAIT_CLASSES = ["warrior", "hunter", "builder", "gatherer", "unicorn", "moonbunny"] as const;
const MONSTER_ART = ["zombie", "wolf", "skeleton", "troll", "bomb_bat", "mole", "spider", "shield", "shaman", "slime", "giant_bat", "fire_brazier"] as const;
/** 62단계: 수호자 4마리는 체력 50% 아래(화남)에서 다른 그림 (<보스>_rage_walk …) */
export const GUARDIAN_RAGE_ART = ["fire_guardian_rage", "frost_guardian_rage", "venom_guardian_rage", "shadow_guardian_rage"] as const;
const BOSS_ART = ["golem", "lich", "fire_guardian", "frost_guardian", "venom_guardian", "shadow_guardian", "overlord", ...GUARDIAN_RAGE_ART] as const;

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

/**
 * 49단계: 몬스터·보스·달님 새 그림 — 부드러운 그림(LINEAR), 공격 효과가 잘리지 않게 칸이 예전보다 넓음.
 * old = 예전 픽셀 그림 칸, span = 새 칸이 차지하는 크기 (예전 그림 픽셀), frame = 실제 파일 칸.
 * 발밑 자리(원점)·화면 크기·머리 높이(top)는 예전 그림과 똑같이 맞춤
 */
export const SMOOTH_MONSTER = { monster: { old: 56, span: 80, frame: 144 }, boss: { old: 112, span: 160, frame: 256 }, moon: { old: 224, span: 320, frame: 384 } } as const;
const makeSmooth = (base: string, kind: keyof typeof SMOOTH_MONSTER, scale: number): SpriteSpec => {
  const s = SMOOTH_MONSTER[kind];
  return { ...make(base, s.old, scale), frame: s.frame, scale: (scale * s.span) / s.frame };
};

/** 플레이어 그림 (32px 정도 크기로) */
export const PLAYER_SCALE = 0.62;
export const playerSprite = (cls: string | undefined): SpriteSpec => {
  const base = isPlayerArt(cls) ? cls : "warrior";
  const smooth = SMOOTH_PLAYERS[base];
  return smooth ? make(base, smooth.frame, PLAYER_SCALE * smooth.scale) : make(base, 56, PLAYER_SCALE);
};
const isPlayerArt = (c: unknown): c is (typeof PLAYER_CLASSES)[number] => (PLAYER_CLASSES as readonly string[]).includes(c as string);

/** 몬스터 종류 → 그림 (크기는 충돌 반지름에 맞춤) */
export const MONSTER_SPRITES: Record<string, SpriteSpec> = {};
for (const kind of Object.keys(MONSTERS)) {
  const r = MONSTERS[kind as keyof typeof MONSTERS].radius;
  const boss = (BOSS_ART as readonly string[]).includes(kind);
  const base = kind === "slime_small" ? "slime" : kind;
  if (!boss && !(MONSTER_ART as readonly string[]).includes(base)) continue;
  MONSTER_SPRITES[kind] = boss ? makeSmooth(base, "boss", (r * 2.9) / 95) : makeSmooth(base, "monster", (r * 2.6) / 45);
}
// 62단계: 가시덩굴 여왕의 가짜 분신 = 진짜와 똑같은 그림 (그림자만 없음)
MONSTER_SPRITES.venom_clone = MONSTER_SPRITES.venom_guardian;
// 25단계: 최종 보스 잠꾸러기 달님 (224x224 칸, 페이즈마다 moon_p1~p3)
MONSTER_SPRITES.moon = makeSmooth("moon_p1", "moon", 0.95);
/** 달님 기술 그림 (24x24, 광선은 32x16 조각) */
export const MOON_PROJ = ["proj_star", "proj_zzz", "proj_crescent", "proj_pillow", "proj_meteor", "proj_moonbeam"] as const;
// 24단계: AI 마을 주민 그림은 없어지고, AI 플레이어는 직업 그림 (playerSprite) 을 씀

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
export const HAT_ART = ["hat_flower", "hat_party", "hat_crown", "hat_ribbon", "hat_witch", "hat_chef", "hat_sunglasses", "hat_bear_ears", "hat_nightcap"] as const;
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
  // 47단계 새 그림 (128 칸 0.48배) — 56 칸 기준으로 옮긴 자리
  warrior:  { x: 26, y: 7, eyeY: 32 },
  hunter:   { x: 27, y: 8, eyeY: 26 }, // 두 귀 사이
  builder:  { x: 27, y: 5, eyeY: 27 }, // 헬멧 꼭대기, 선글라스는 헬멧 아래 얼굴 눈 높이
  gatherer: { x: 27, y: 4, eyeY: 18 },
  unicorn:  { x: 17, y: 14, eyeY: 26 }, // 뿔 앞 머리 위
  moonbunny: { x: 17, y: 14, eyeY: 25 }, // 두 귀 사이
  // 41단계: 112 칸 그림을 0.5배로 그리니 56 칸 기준 자리 (머리 = 상자 위 고양이)
  boxcat: { x: 27, y: 9, eyeY: 20 },
  // 42단계: 128 칸 0.48배 — 베레모가 칸 위쪽 끝까지 닿아 56 칸 기준으로는 음수
  painter: { x: 28, y: -2, eyeY: 20 },
  // 43단계: 128 칸 0.48배 — 귀 사이 머리 위
  gentfox: { x: 30, y: 4, eyeY: 22 },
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
  ...PLAYER_CLASSES.map((b) => ({ base: b, dir: "players", frame: SMOOTH_PLAYERS[b]?.frame ?? 56 })),
  ...MONSTER_ART.map((b) => ({ base: b, dir: "monsters", frame: SMOOTH_MONSTER.monster.frame })),
  ...BOSS_ART.map((b) => ({ base: b, dir: "bosses", frame: SMOOTH_MONSTER.boss.frame })),
  ...[1, 2, 3].map((n) => ({ base: `moon_p${n}`, dir: "moon", frame: SMOOTH_MONSTER.moon.frame, file: `assets/moon/moon_p${n}` })),
];

/** 49단계: 예전 칸 기준 배율·원점을 쓰는 곳(결투 무대)용 — 새 그림이면 같은 크기·같은 발 위치가 되게 바꿔 줌 */
export function fitSmooth(base: string, scale: number, originY: number) {
  const kind = base.startsWith("moon_p") ? "moon" : (BOSS_ART as readonly string[]).includes(base) ? "boss" : (MONSTER_ART as readonly string[]).includes(base) ? "monster" : null;
  if (!kind) return { scale, originY };
  const s = SMOOTH_MONSTER[kind];
  return { scale: (scale * s.span) / s.frame, originY: ORIGIN_Y + ((originY - ORIGIN_Y) * s.old) / s.span };
}

/** 49단계: 부드럽게(LINEAR) 그릴 몬스터 시트 키 */
export const SMOOTH_MONSTER_KEYS = [...MONSTER_ART, ...BOSS_ART, "moon_p1", "moon_p2", "moon_p3"].flatMap((b) => STATES.map((s) => `${b}_${s.state}`));

/** 22단계: AI 마을 촌장 집(64x64) · 무너진 촌장 집 · 영역 깃발(24x32) 텍스처 키 */
export const rivalHallKey = (key: string, ruined = false) => `rv_${key}_${ruined ? "ruined" : "hall"}`;
export const rivalFlagKey = (key: string) => `rv_${key}_flag`;

/** 25단계: AI 요새 그림 (단계 1~4 × 성벽·탑·성문·촌장 집) — 흰 깃발·방패에 마을 색을 입혀 씀 */
const FORT_SRC = ["wall", "tower", "gate", "hall"] as const;
const fortSrcKey = (tier: number, src: string) => `fort_t${tier}_${src}`;

/**
 * 마을 색을 입힌 요새 그림 텍스처 키 (처음 한 번만 만들고 다시 씀).
 * 흰색(밝은 회색 포함) 부분만 마을 색으로 (밝기 유지). 성문은 왼쪽/오른쪽 반 (문 두 칸에 하나씩)
 */
export function fortTexture(scene: Phaser.Scene, tier: number, part: string, color: number): string {
  const src = part.startsWith("gate") ? "gate" : part;
  const base = fortSrcKey(tier, src);
  const key = `${base}_${part === src ? "" : part.slice(5)}_${color.toString(16)}`;
  if (scene.textures.exists(key)) return key;
  if (!scene.textures.exists(base)) return "building_default";
  const img = scene.textures.get(base).getSourceImage() as HTMLImageElement;
  const half = part === "gate_l" || part === "gate_r";
  const w = half ? Math.floor(img.width / 2) : img.width;
  const h = img.height;
  const sx = part === "gate_r" ? w : 0;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return base;
  const ctx = tex.getContext();
  ctx.drawImage(img, sx, 0, w, h, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;
  const cr = (color >> 16) & 255;
  const cg = (color >> 8) & 255;
  const cb = color & 255;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0 || d[i] <= 215 || d[i + 1] <= 215 || d[i + 2] <= 215) continue;
    const k = (d[i] + d[i + 1] + d[i + 2]) / 765;
    d[i] = Math.round(cr * k);
    d[i + 1] = Math.round(cg * k);
    d[i + 2] = Math.round(cb * k);
  }
  ctx.putImageData(data, 0, 0);
  tex.refresh();
  return key;
}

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
  for (const k of MOON_PROJ) scene.load.image(k, `assets/moon/${k}.png`);
  for (const k of HIDDEN_ART) scene.load.image(k, `assets/hidden/${k}.png`);
  for (const k of SMOOTH_ART) scene.load.image(k, `assets/hidden/${k}.png`);
  for (let t = 1; t <= 4; t++) for (const p of FORT_SRC) scene.load.image(fortSrcKey(t, p), `assets/fortress/t${t}_${p}.png`);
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
