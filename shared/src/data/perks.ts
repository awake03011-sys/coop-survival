// ───────────────────────── 하루 생존 보상 (능력) ─────────────────────────
// 아침마다(밤을 버티면) 각자 랜덤 능력 3개 중 1개를 고른다.
// - 이번 판 한정: 새 판이 시작되면 모두 사라짐
// - 환생 능력치와 별개로 그 위에 더해짐 (같은 능력을 여러 번 고르면 중첩)
// - 줄을 추가하면 새 능력이 생긴다. effect 의 값은 "한 번 고를 때마다" 더해지는 양.
//
// effect 키 (PerkStats):
//   attackSpeed  공격 속도 +비율        damage      공격 피해 +값 (근접·활·스킬)
//   lifesteal    준 피해의 비율만큼 회복  pierce      활이 몬스터를 관통하는 수
//   buildSpeed   건설 속도 +비율        gatherHeal  채집할 때마다 체력 회복
//   maxHp        최대 체력 +값          moveSpeed   이동 속도 +비율
//   gather       채집량 +비율           regen       밤에도 초당 체력 회복
//   skillCooldown 스킬 쿨타임 -비율     crit        치명타 확률 (피해 2배)
//   armor        받는 피해 -비율

import type { ClassId } from "./classes";

export type PerkId =
  | "swift_strikes" | "sharp_blade" | "vampire" | "piercing_arrow" | "master_builder" | "herbal_gather"
  | "tough_body" | "light_feet" | "lucky_hands" | "second_wind" | "focus" | "critical_eye" | "iron_skin";

export interface PerkStats {
  attackSpeed: number;
  damage: number;
  lifesteal: number;
  pierce: number;
  buildSpeed: number;
  gatherHeal: number;
  maxHp: number;
  moveSpeed: number;
  gather: number;
  regen: number;
  skillCooldown: number;
  crit: number;
  armor: number;
}

export interface PerkDef {
  name: string;
  icon: string;
  description: string;
  /** 최대 몇 번까지 고를 수 있는지 */
  maxStacks: number;
  effect: Partial<PerkStats>;
  /** 이 직업에게만 나옴 (없으면 모두) */
  classes?: ClassId[];
}

// prettier-ignore
export const PERKS: Record<PerkId, PerkDef> = {
  swift_strikes:  { name: "빠른 손놀림", icon: "⚡", description: "공격 속도 +12%",          maxStacks: 4, effect: { attackSpeed: 0.12 } },
  sharp_blade:    { name: "날카로운 날", icon: "🗡️", description: "공격 피해 +3",            maxStacks: 5, effect: { damage: 3 } },
  vampire:        { name: "흡혈",       icon: "🩸", description: "준 피해의 8%만큼 체력 회복", maxStacks: 3, effect: { lifesteal: 0.08 } },
  piercing_arrow: { name: "관통 화살",   icon: "🏹", description: "화살이 몬스터 1마리 더 관통", maxStacks: 3, effect: { pierce: 1 }, classes: ["hunter"] },
  master_builder: { name: "숙련 목수",   icon: "🔨", description: "건설 속도 +35%",          maxStacks: 3, effect: { buildSpeed: 0.35 } },
  herbal_gather:  { name: "약초 채집",   icon: "🌿", description: "채집할 때마다 체력 +2",     maxStacks: 3, effect: { gatherHeal: 2 } },
  tough_body:     { name: "튼튼한 몸",   icon: "❤️", description: "최대 체력 +20",           maxStacks: 4, effect: { maxHp: 20 } },
  light_feet:     { name: "가벼운 발",   icon: "👟", description: "이동 속도 +7%",           maxStacks: 3, effect: { moveSpeed: 0.07 } },
  lucky_hands:    { name: "풍족한 손",   icon: "🪓", description: "채집량 +30%",             maxStacks: 3, effect: { gather: 0.3 } },
  second_wind:    { name: "끈기",       icon: "💗", description: "밤에도 초당 체력 +1 회복",  maxStacks: 3, effect: { regen: 1 } },
  focus:          { name: "집중",       icon: "🌀", description: "스킬 쿨타임 -15%",         maxStacks: 3, effect: { skillCooldown: 0.15 } },
  critical_eye:   { name: "급소 찌르기", icon: "🎯", description: "15% 확률로 피해 2배",       maxStacks: 3, effect: { crit: 0.15 } },
  iron_skin:      { name: "강철 피부",   icon: "🛡️", description: "받는 피해 -10%",          maxStacks: 4, effect: { armor: 0.1 } },
};

/** 순서가 곧 네트워크 동기화 순서(Player.perks 배열 인덱스)이므로 바꾸지 말고 뒤에만 추가할 것 */
export const PERK_IDS = Object.keys(PERKS) as PerkId[];

/** 한 번에 보여주는 선택지 수 */
export const PERK_CHOICES = 3;
/** 받는 피해 감소 최대치 */
export const MAX_ARMOR = 0.5;

export function isPerkId(v: unknown): v is PerkId {
  return typeof v === "string" && v in PERKS;
}

export function emptyPerkStats(): PerkStats {
  return { attackSpeed: 0, damage: 0, lifesteal: 0, pierce: 0, buildSpeed: 0, gatherHeal: 0, maxHp: 0, moveSpeed: 0, gather: 0, regen: 0, skillCooldown: 0, crit: 0, armor: 0 };
}

/** 고른 횟수 (PERK_IDS 순서 배열) → 합산 효과 */
export function perkStats(stacks: ArrayLike<number> | Iterable<number> | undefined): PerkStats {
  const out = emptyPerkStats();
  if (!stacks) return out;
  let i = 0;
  for (const n of Array.from(stacks as Iterable<number>)) {
    const id = PERK_IDS[i++];
    if (!id || !n) continue;
    for (const [k, v] of Object.entries(PERKS[id].effect) as [keyof PerkStats, number][]) out[k] += v * n;
  }
  out.armor = Math.min(MAX_ARMOR, out.armor);
  out.skillCooldown = Math.min(0.6, out.skillCooldown);
  return out;
}

/**
 * 고를 수 있는 능력 중 랜덤 n개 (최대 중첩·직업 제한 제외).
 * stacks: PERK_IDS 순서 고른 횟수, rnd: 0~1 난수
 */
export function rollPerks(stacks: ArrayLike<number>, cls: string, n = PERK_CHOICES, rnd: () => number = Math.random): PerkId[] {
  const pool = PERK_IDS.filter((id, i) => {
    const def = PERKS[id];
    if ((stacks[i] ?? 0) >= def.maxStacks) return false;
    return !def.classes || def.classes.includes(cls as ClassId);
  });
  const out: PerkId[] = [];
  while (out.length < n && pool.length > 0) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}

/** 이동 속도 배율 (클라이언트 예측과 서버가 같은 값을 써야 함) */
export function perkSpeedMul(stacks: ArrayLike<number> | Iterable<number> | undefined): number {
  return 1 + perkStats(stacks).moveSpeed;
}
