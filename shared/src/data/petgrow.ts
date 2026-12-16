// ───────────────────────── 19단계: 펫 키우기 · 펫 마당 · 꾸미기 확장 ─────────────────────────
// 숫자는 이 파일 하나에서 조정한다.
//
// 펫 성장: 같이 싸우기(주인이 몬스터를 잡거나 펫이 능력으로 때림) · 말랑 젤리 · 쓰다듬기로 경험치
//   → 레벨이 오르고, 레벨에 따라 아기 → 어린이 → 어른으로 자라며 그림과 능력 세기가 바뀐다.
// 펫 기분: 하트 0~5개. 쓰다듬기·쿠키로 오르고, 오래 안 놀아주면 조금씩 내려감 (떠나지는 않음)
// 펫 마당(모험 모드): 펫을 여러 마리 길들이고, 데리고 다니는 펫 1마리 외에는 펫 집 근처에서 쉼

import type { PetKind } from "./pets";

export type PetStage = "baby" | "child" | "adult";

export interface PetStageDef {
  id: PetStage;
  name: string;
  /** 이 레벨부터 이 단계 */
  minLv: number;
  /** 능력 세기 배율 (몸통박치기 피해 · 자원 줍기 주기 · 회복량 · 농장 도움 · 털실 범위 · 박쥐 거리) */
  power: number;
  /** 화면 크기 배율 (그림 자체도 단계마다 커짐) */
  scale: number;
}

// prettier-ignore
export const PET_STAGES: PetStageDef[] = [
  { id: "baby",  name: "아기",   minLv: 1, power: 1,   scale: 1 },
  { id: "child", name: "어린이", minLv: 4, power: 1.3, scale: 1.05 },
  { id: "adult", name: "어른",   minLv: 7, power: 1.7, scale: 1.1 },
];

/** 펫 종류 이름 (단계 이름과 합쳐서 "어린이 젤리") */
// prettier-ignore
export const PET_SPECIES: Record<PetKind, string> = {
  pet_jelly: "젤리", pet_squirrel: "다람쥐", pet_bat: "박쥐", pet_shroom: "버섯", pet_cloud: "구름", pet_yarn: "털실",
};

export const PET_GROW = {
  /** 레벨 n 이 되려면 모아야 하는 누적 경험치 (index 0 = Lv1). 마지막이 최고 레벨 */
  levels: [0, 20, 50, 90, 140, 200, 280, 380, 500, 650],
  /** 경험치 얻는 법 */
  xp: {
    /** 주인이 몬스터를 잡음 (펫이 근처에 있을 때) */
    kill: 2,
    /** 정예·보스 */
    eliteKill: 6,
    bossKill: 25,
    /** 펫이 능력으로 적을 때림 (젤리 몸통박치기) */
    hit: 1,
    /** 쓰다듬기 */
    pat: 4,
  },
  /** 주인이 잡은 몬스터가 펫에서 이 거리 안이면 같이 싸운 것 */
  fightRange: 360,
  /** 쓰다듬기: 펫 가까이 (px) · 다시 쓰다듬으려면 (ms) */
  patRange: 90,
  patCooldownMs: 15_000,
  /** 이름 길이 (글자) */
  nameMax: 8,
};

export const PET_MOOD = {
  max: 100,
  /** 처음 길들였을 때 */
  start: 70,
  /** 하트 하나 = 20 (0~5개) */
  heart: 20,
  /** 아무도 안 놀아주면 1분에 이만큼 내려감. 이 값 아래로는 안 내려감 (떠나지 않음) */
  decayPerMin: 3,
  floor: 20,
  /** 물그릇 근처에서 쉬는 펫은 덜 내려감 */
  waterDecayMul: 0.5,
  /** 쓰다듬기 · 쿠키 · 밥그릇 (밥그릇은 1분마다) */
  pat: 12,
  cookie: 30,
  bowlPerMin: 10,
  /** 기분이 이만큼 이상이면 능력 보너스 */
  bonusAt: 80,
  bonusMul: 1.1,
};

/** 펫 마당 (모험 모드) */
export const PET_YARD = {
  /** 한 사람이 키울 수 있는 펫 수 (데리고 다니는 펫 포함) */
  maxPets: 6,
  /** 쉬는 펫이 펫 집 근처를 돌아다니는 반경 (px, 화면에서만) */
  roam: 110,
  /** 펫 집 가까이 (데리고 다닐 펫 바꾸기) */
  useRange: 200,
  /** 밥그릇: 펫 쿠키 1개로 이 시간 동안 채워짐 (초) · 근처 쉬는 펫 경험치 (1분마다) */
  bowlSec: 300,
  bowlRange: 200,
  bowlXpPerMin: 6,
  /** 물그릇 효과 범위 */
  waterRange: 200,
};

/** 누적 경험치 → 레벨 */
export function petLevel(xp: number): number {
  const L = PET_GROW.levels;
  let lv = 1;
  for (let i = 1; i < L.length; i++) if (xp >= L[i]) lv = i + 1;
  return lv;
}
export const PET_MAX_LV = PET_GROW.levels.length;

/** 레벨 → 단계 */
export function petStage(lv: number): PetStageDef {
  let s = PET_STAGES[0];
  for (const d of PET_STAGES) if (lv >= d.minLv) s = d;
  return s;
}

/** 이 레벨 안에서의 경험치 진행 (화면 막대) */
export function petLevelProgress(xp: number): { lv: number; cur: number; need: number } {
  const lv = petLevel(xp);
  const L = PET_GROW.levels;
  if (lv >= L.length) return { lv, cur: 1, need: 1 };
  return { lv, cur: xp - L[lv - 1], need: L[lv] - L[lv - 1] };
}

/** 하트 개수 (0~5) */
export function moodHearts(mood: number): number {
  return Math.max(0, Math.min(5, Math.round(mood / PET_MOOD.heart)));
}

/** 이름 정리: 앞뒤 공백 · 조종 문자 · 꺾쇠 빼고 nameMax 글자까지 */
export function cleanPetName(v: unknown): string {
  if (typeof v !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[<>]/g, "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return [...s].slice(0, PET_GROW.nameMax).join("");
}

/** 화면에 보일 이름: 지은 이름이 없으면 "어린이 젤리" */
export function petDisplayName(kind: PetKind, lv: number, name?: string): string {
  return name || `${petStage(lv).name} ${PET_SPECIES[kind]}`;
}

// ───────────────────────── 꾸미기 확장 · 예쁨 점수 ─────────────────────────

/** 꾸미기 건물 하나당 예쁨 점수 (없는 꾸미기는 1점) */
// prettier-ignore
export const BEAUTY_POINTS: Record<string, number> = {
  deco_flowerbed: 1, deco_flag: 1, deco_lanterns: 2, deco_fountain: 4,
  deco_bench: 2, deco_swing: 3, deco_picnic: 3, deco_mailbox: 2, deco_lamp: 2,
  deco_flower_arch: 4, deco_duck_pond: 5, deco_rainbow: 6,
  fence_h: 0.5, fence_v: 0.5, fence_gate: 1, bowl_food: 1, bowl_water: 1, pet_house: 4,
};

/** 예쁨 점수 단계별 혜택 (점수 이상이면). 앞에서부터 차례로 열림 */
// prettier-ignore
export const BEAUTY_TIERS: { at: number; name: string; shopDiscount: number; moodMul: number; desc: string }[] = [
  { at: 0,   name: "수수한 마을",   shopDiscount: 0,    moodMul: 1,   desc: "꾸미기 건물을 지어 보세요" },
  { at: 10,  name: "아늑한 마을",   shopDiscount: 0,    moodMul: 0.7, desc: "펫 기분이 천천히 내려가요" },
  { at: 25,  name: "예쁜 마을",     shopDiscount: 0.05, moodMul: 0.7, desc: "상점 5% 할인 · 펫 기분 천천히" },
  { at: 45,  name: "반짝이는 마을", shopDiscount: 0.1,  moodMul: 0.5, desc: "상점 10% 할인 · 펫 기분 아주 천천히" },
  { at: 70,  name: "동화 속 마을",  shopDiscount: 0.15, moodMul: 0.3, desc: "상점 15% 할인 · 펫 기분 거의 안 내려감" },
];

export function beautyTier(score: number) {
  let t = BEAUTY_TIERS[0];
  for (const d of BEAUTY_TIERS) if (score >= d.at) t = d;
  return t;
}
export function nextBeautyTier(score: number) {
  return BEAUTY_TIERS.find((d) => d.at > score);
}

/** 우체통: 하루에 한 번 편지 (작은 선물) */
export const MAILBOX = {
  /** 편지를 받으러 가까이 (px) */
  range: 60,
  /** 선물 종류와 가중치 — coins 는 [최소, 최대]. 생존 모드는 코인 대신 식량 */
  gifts: [
    { w: 5, coins: [8, 20] as [number, number] },
    { w: 2, item: "pet_cookie" },
    { w: 1, item: "pet_jelly" },
    { w: 1, item: "potion_heal" },
  ] as { w: number; coins?: [number, number]; item?: string }[],
  survivalFood: [5, 12] as [number, number],
};

/** 그네: 이 거리 안에 사람이 서 있으면 흔들림 (화면) */
export const SWING_SIT = 18;
/** 가로등: 밤에 비추는 반경 */
export const LAMP_LIGHT = 200;

/** 예쁨 점수 할인을 넣은 상점 가격 (1개, 반올림 · 최소 1) */
export function beautyPrice(price: number, beauty: number): number {
  const d = beautyTier(beauty).shopDiscount;
  return d > 0 ? Math.max(1, Math.round(price * (1 - d))) : price;
}

/** 꾸미기 건물 점수 합 (다 지은 것만) → 예쁨 점수 */
export function beautyScore(kinds: Iterable<string>): number {
  let sum = 0;
  for (const k of kinds) sum += BEAUTY_POINTS[k] ?? (k.startsWith("deco_") ? 1 : 0);
  return Math.floor(sum);
}

/** 19단계: 옮기기 · 돌리기 되는 건물 (꾸미기 탭 전부) */
export const FENCE_TURN: Record<string, string> = { fence_h: "fence_v", fence_v: "fence_h" };

/** 44단계: 펫 숨기기 (펫 창 버튼 · 설정 "다른 사람 펫도 숨기기") */
export const PET_HIDE = {
  /** 숨긴 펫의 위치는 이 간격(ms)으로만 보냄 (아무도 그리지 않으니 렉 줄이기) */
  syncMs: 1000,
  /** 브라우저 저장 키 (내 펫 숨기기 · 한 번이라도 누르면 저장, 다음 판·이어하기에도) */
  storageKey: "coop-survival.petHidden",
};
