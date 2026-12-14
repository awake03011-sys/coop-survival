// ───────────────────────── 15단계: 꾸미기 (모자 · 이모티콘) · 업적 ─────────────────────────
// - 모자: hats/ 그림 8종 + 같은 그림에 색만 바꾼 7종 = 15종 (업적마다 하나씩)
// - 업적·도감은 브라우저에 저장 (client/src/progress/collection.ts). 서버는 쓴 모자 이름만 검사해서 모두에게 보여 줌
// - 이모티콘: T 키(폰은 😊 버튼)로 골라 머리 위에 2초

export interface HatDef {
  name: string;
  /** 그림 (client/public/assets/sprites/hats/<image>.png) */
  image: string;
  /** 색 바꾸기 (0xRRGGBB 곱하기). 없으면 원래 색 */
  tint?: number;
  /** 21단계: 환생 포인트 꾸미기 상점에서 사는 모자 (가격) */
  shop?: number;
  /** 25단계: 특별한 일로만 얻는 모자 (얻는 법 — 깜짝 선물·상점에 안 나옴) */
  special?: string;
}

// prettier-ignore
export const HATS = {
  hat_flower:        { name: "꽃 화관",        image: "hat_flower" },
  hat_party:         { name: "파티 모자",      image: "hat_party" },
  hat_crown:         { name: "보석 왕관",      image: "hat_crown" },
  hat_ribbon:        { name: "분홍 리본",      image: "hat_ribbon" },
  hat_witch:         { name: "마법 모자",      image: "hat_witch" },
  hat_chef:          { name: "요리사 모자",    image: "hat_chef" },
  hat_sunglasses:    { name: "선글라스",       image: "hat_sunglasses" },
  hat_bear_ears:     { name: "곰돌이 귀",      image: "hat_bear_ears" },
  hat_flower_sunset: { name: "노을 화관",      image: "hat_flower", tint: 0xffc080 },
  hat_party_sky:     { name: "하늘 파티 모자", image: "hat_party", tint: 0x9ad8ff },
  hat_crown_star:    { name: "별빛 왕관",      image: "hat_crown", tint: 0xdfe6ff },
  hat_ribbon_mint:   { name: "민트 리본",      image: "hat_ribbon", tint: 0x9effd0 },
  hat_ribbon_lemon:  { name: "레몬 리본",      image: "hat_ribbon", tint: 0xfff07a },
  hat_witch_berry:   { name: "딸기 마법 모자", image: "hat_witch", tint: 0xffa8d0 },
  hat_chef_peach:    { name: "복숭아 요리사 모자", image: "hat_chef", tint: 0xffcfb8 },
  // 21단계: 환생 포인트 꾸미기 상점 모자 (능력 없음)
  hat_crown_gold:    { name: "황금 왕관",       image: "hat_crown", tint: 0xffd84a, shop: 40 },
  hat_crown_rose:    { name: "장미 왕관",       image: "hat_crown", tint: 0xff9ac0, shop: 30 },
  hat_witch_night:   { name: "밤하늘 마법 모자", image: "hat_witch", tint: 0x8f9cff, shop: 25 },
  hat_party_gold:    { name: "반짝 파티 모자",   image: "hat_party", tint: 0xffe08a, shop: 20 },
  hat_bear_ears_snow:{ name: "눈곰 귀",         image: "hat_bear_ears", tint: 0xe8f2ff, shop: 20 },
  hat_flower_star:   { name: "별꽃 화관",       image: "hat_flower", tint: 0xc8d8ff, shop: 15 },
  // 25단계: 모험 모드 최종 보스 처치 보상
  hat_moon_nightcap: { name: "달님의 수면 모자", image: "hat_nightcap", special: "모험 모드 최종 보스 잠꾸러기 달님 처치" },
} satisfies Record<string, HatDef>;
export type HatId = keyof typeof HATS;
export const HAT_IDS = Object.keys(HATS) as HatId[];

export function isHatId(v: unknown): v is HatId {
  return typeof v === "string" && v in HATS;
}

// prettier-ignore
export const EMOTES = {
  emote_heart:  { name: "하트" },
  emote_help:   { name: "도와줘" },
  emote_gather: { name: "여기 모여" },
  emote_good:   { name: "좋아" },
  emote_laugh:  { name: "하하" },
  emote_sleepy: { name: "졸려" },
} satisfies Record<string, { name: string }>;
export type EmoteId = keyof typeof EMOTES;
export const EMOTE_IDS = Object.keys(EMOTES) as EmoteId[];
/** 머리 위에 보이는 시간 / 다시 쓸 수 있는 간격 (도배 방지) */
export const EMOTE_SHOW_MS = 2000;
export const EMOTE_COOLDOWN_MS = 700;

export function isEmoteId(v: unknown): v is EmoteId {
  return typeof v === "string" && v in EMOTES;
}

/**
 * 업적: 이 브라우저에 쌓이는 기록으로 판정. stat 이 target 이상이면 달성 → hat 보상.
 * stat 은 client/src/progress/collection.ts 가 세는 이름.
 */
export interface AchievementDef {
  name: string;
  description: string;
  icon: string;
  stat: string;
  target: number;
  hat: HatId;
}

// prettier-ignore
export const ACHIEVEMENTS: Record<string, AchievementDef> = {
  first_night:  { name: "첫 밤 버티기",   icon: "🌙", description: "처음으로 밤을 버티고 아침 맞기",       stat: "nights",    target: 1,   hat: "hat_flower" },
  first_kill:   { name: "첫 사냥",       icon: "⚔️", description: "몬스터 처음 잡기",                     stat: "kills",     target: 1,   hat: "hat_party" },
  kills_100:    { name: "백 마리 사냥꾼", icon: "💯", description: "몬스터 100마리 잡기 (모든 판 합쳐서)",  stat: "kills",     target: 100, hat: "hat_ribbon" },
  week:         { name: "일주일 생존",    icon: "📅", description: "7일차 아침까지 살아남기",               stat: "bestDay",   target: 7,   hat: "hat_flower_sunset" },
  boss:         { name: "보스 처치",      icon: "👑", description: "보스(바위곰 대왕·마녀 고양이) 쓰러뜨리기", stat: "bosses",    target: 1,   hat: "hat_crown" },
  guardian:     { name: "수호자 처치",    icon: "💠", description: "네 모서리 수호자 하나 쓰러뜨리기",       stat: "guardians", target: 1,   hat: "hat_witch" },
  clear:        { name: "15일 클리어",    icon: "🏆", description: "천둥 먹구름 왕을 쓰러뜨리고 클리어",     stat: "clears",    target: 1,   hat: "hat_crown_star" },
  pet:          { name: "펫 친구",       icon: "🐾", description: "밤 손님을 펫으로 길들이기",             stat: "pets",      target: 1,   hat: "hat_bear_ears" },
  level10:      { name: "Lv 10",         icon: "⭐", description: "한 판에서 Lv 10 되기",                 stat: "bestLevel", target: 10,  hat: "hat_party_sky" },
  builder50:    { name: "꼬마 건축가",    icon: "🏠", description: "건물 50개 짓기 (모든 판 합쳐서)",       stat: "builds",    target: 50,  hat: "hat_ribbon_mint" },
  gather300:    { name: "부지런한 손",    icon: "🧺", description: "자원 300번 캐기 (모든 판 합쳐서)",      stat: "gathers",   target: 300, hat: "hat_ribbon_lemon" },
  forge:        { name: "대장간 장인",    icon: "⚒️", description: "무기를 3강까지 강화하기",              stat: "bestWeapon", target: 3,  hat: "hat_chef" },
  dex10:        { name: "몬스터 박사",    icon: "📖", description: "도감에 10종 등록하기",                 stat: "dex",       target: 10,  hat: "hat_sunglasses" },
  emote:        { name: "인사쟁이",      icon: "💬", description: "이모티콘 10번 쓰기",                   stat: "emotes",    target: 10,  hat: "hat_witch_berry" },
  decorator:    { name: "꾸미기 장인",    icon: "🌷", description: "꾸미기 건물 5개 짓기",                 stat: "decors",    target: 5,   hat: "hat_chef_peach" },
};
export type AchievementId = keyof typeof ACHIEVEMENTS;
export const ACHIEVEMENT_IDS = Object.keys(ACHIEVEMENTS);
