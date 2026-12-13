// ───────────────────────── 21단계: 환생 포인트 꾸미기 상점 ─────────────────────────
// 남는 환생 포인트로 사는 꾸미기 보상 (능력은 없음). 산 것은 브라우저(환생 진행)에 저장.
// - 모자: data/cosmetics.ts 의 HATS 중 shop 가격이 있는 것
// - 이름표 색: 머리 위 이름 색
// - 펫 장식: 내 펫 머리 위 작은 장식

import { HATS, HAT_IDS, type HatId } from "./cosmetics";

// prettier-ignore
export const NAME_COLORS = {
  name_gold:  { name: "금빛 이름표",   color: "#ffd84a", cost: 15 },
  name_pink:  { name: "벚꽃 이름표",   color: "#ff9ad0", cost: 10 },
  name_sky:   { name: "하늘 이름표",   color: "#8fd8ff", cost: 10 },
  name_mint:  { name: "민트 이름표",   color: "#8fffc8", cost: 10 },
  name_violet:{ name: "보랏빛 이름표", color: "#c8a0ff", cost: 12 },
} satisfies Record<string, { name: string; color: string; cost: number }>;
export type NameColorId = keyof typeof NAME_COLORS;
export const NAME_COLOR_IDS = Object.keys(NAME_COLORS) as NameColorId[];
export function isNameColorId(v: unknown): v is NameColorId {
  return typeof v === "string" && v in NAME_COLORS;
}

// prettier-ignore
export const PET_DECOS = {
  deco_bow:    { name: "펫 리본",     icon: "🎀", cost: 12 },
  deco_crown:  { name: "펫 왕관",     icon: "👑", cost: 20 },
  deco_flower: { name: "펫 꽃",       icon: "🌸", cost: 10 },
  deco_star:   { name: "펫 별",       icon: "⭐", cost: 15 },
  deco_heart:  { name: "펫 하트",     icon: "💖", cost: 12 },
} satisfies Record<string, { name: string; icon: string; cost: number }>;
export type PetDecoId = keyof typeof PET_DECOS;
export const PET_DECO_IDS = Object.keys(PET_DECOS) as PetDecoId[];
export function isPetDecoId(v: unknown): v is PetDecoId {
  return typeof v === "string" && v in PET_DECOS;
}

/** 상점에서 파는 모자 */
export const SHOP_HAT_IDS = HAT_IDS.filter((h) => (HATS[h] as { shop?: number }).shop !== undefined) as HatId[];

export type CosmeticKind = "hat" | "name" | "pet";
export interface CosmeticItem {
  id: string;
  kind: CosmeticKind;
  name: string;
  icon: string;
  cost: number;
}

/** 상점 목록 (화면 순서) */
export function cosmeticItems(): CosmeticItem[] {
  return [
    ...SHOP_HAT_IDS.map((id) => ({ id, kind: "hat" as const, name: HATS[id].name, icon: "👒", cost: (HATS[id] as { shop?: number }).shop! })),
    ...NAME_COLOR_IDS.map((id) => ({ id, kind: "name" as const, name: NAME_COLORS[id].name, icon: "🏷️", cost: NAME_COLORS[id].cost })),
    ...PET_DECO_IDS.map((id) => ({ id, kind: "pet" as const, name: PET_DECOS[id].name, icon: PET_DECOS[id].icon, cost: PET_DECOS[id].cost })),
  ];
}

export function cosmeticCost(id: string): number | null {
  return cosmeticItems().find((c) => c.id === id)?.cost ?? null;
}
