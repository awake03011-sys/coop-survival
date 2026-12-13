// ───────────────────────── 15단계: 펫 길들이기 ─────────────────────────
// 밤 손님에게 가까이서 회복식(또는 🍪 펫 쿠키)을 주면 확률로 길들여 펫이 된다. (20단계: 체력 조건 없음, 체력이 낮을수록 확률 ↑)
// - 한 사람당 펫 1마리, 주인을 따라다님 (판이 끝나면 사라짐, 판 저장에는 포함)
// - 보스·수호자·끝판왕·엘리트·둥지 몬스터는 길들일 수 없음

import type { MonsterKind } from "./difficulty";

export type PetKind = "pet_jelly" | "pet_squirrel" | "pet_bat" | "pet_shroom" | "pet_cloud" | "pet_yarn";

export interface PetDef {
  name: string;
  icon: string;
  /** 능력 설명 (화면 표시) */
  ability: string;
}

// prettier-ignore
export const PETS: Record<PetKind, PetDef> = {
  pet_jelly:    { name: "아기 젤리",   icon: "💜", ability: "근처 적에게 몸통박치기" },
  pet_squirrel: { name: "아기 다람쥐", icon: "🌰", ability: "가끔 자원을 주워 와요" },
  pet_bat:      { name: "아기 박쥐",   icon: "🦇", ability: "밤에 가까운 몬스터 방향을 알려 줘요" },
  pet_shroom:   { name: "아기 버섯",   icon: "🍄", ability: "주인 체력을 천천히 회복" },
  pet_cloud:    { name: "아기 구름",   icon: "☁️", ability: "근처 농장 식량 생산 증가" },
  pet_yarn:     { name: "아기 털실",   icon: "🧶", ability: "주변 적을 느리게" },
};
export const PET_KINDS = Object.keys(PETS) as PetKind[];

export function isPetKind(v: unknown): v is PetKind {
  return typeof v === "string" && v in PETS;
}

/** 어떤 몬스터를 길들이면 어떤 펫이 되는지 (없는 몬스터는 길들일 수 없음) */
// prettier-ignore
export const TAME_INTO: Partial<Record<MonsterKind, PetKind>> = {
  slime: "pet_jelly", slime_small: "pet_jelly", troll: "pet_jelly",
  wolf: "pet_squirrel", skeleton: "pet_squirrel", mole: "pet_squirrel",
  bomb_bat: "pet_bat", giant_bat: "pet_bat",
  shaman: "pet_shroom", shield: "pet_shroom",
  zombie: "pet_cloud",
  spider: "pet_yarn",
};

export const PET = {
  /** 회복식을 줄 수 있는 거리 (px) */
  tameRange: 80,
  /** 길들일 확률: 체력이 가득이면 chance, 체력이 0에 가까울수록 chanceMax 까지 (실패해도 회복식은 먹음) */
  chance: 0.5,
  chanceMax: 0.7,
  /** 회복식 대신 🍪 펫 쿠키를 줄 때 (더 높음) */
  cookieChance: 0.8,
  cookieChanceMax: 0.95,
  /** 받아먹는 동안 몬스터가 멈춰 있는 시간 (이 시간이 지나면 결과) */
  tameMs: 1000,
  /** 회복식 개수 */
  mealCost: 1,
  /** 주인 뒤 따라다니는 거리 / 너무 멀면 순간이동 */
  followDist: 34,
  teleportDist: 420,
  speed: 260,
  // ── 능력 ──
  jelly: { range: 80, intervalMs: 1200, damage: 8, damagePerDay: 2 },
  squirrel: { intervalMs: 25_000, min: 3, max: 6 },
  bat: { range: 900 },
  shroom: { healPerSec: 1 },
  cloud: { radius: 170, farmMul: 1.6 },
  yarn: { radius: 100, slowMul: 0.55, slowMs: 700 },
};

/** 20단계: 길들이기 성공 확률 (hpFrac: 몬스터 남은 체력 0~1) */
export function tameChance(cookie: boolean, hpFrac: number): number {
  const base = cookie ? PET.cookieChance : PET.chance;
  const max = Math.max(base, cookie ? PET.cookieChanceMax : PET.chanceMax);
  const f = Math.max(0, Math.min(1, hpFrac));
  return Math.min(1, base + (max - base) * (1 - f));
}
