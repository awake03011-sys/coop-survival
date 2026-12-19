// ───────────────────────── 능력 (레벨업 보상) ─────────────────────────
// 14단계: 레벨업할 때마다 각자 랜덤 능력 3개 중 1개를 고른다. (보스·수호자 처치 보너스도 그대로)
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
//   ── 14단계 추가 ──
//   xpGain       경험치 +비율           dodge       피해를 통째로 피할 확률
//   buildCost    건설 비용 -비율        bowRange    활 사거리 +비율
//   skillHeal    약초 치료 회복량 +값    auraHeal    반짝이 오라 회복량 +값
//   ── 17단계 정리 (겹치는 능력을 합침: 같은 효과는 한 능력만 남김) ──
//   skillPower   스킬 피해 +비율        repairPower 수리량 +비율 (망치 수리·긴급 보수)
//   auraRadius   반짝이 오라 범위 +비율
//   ── 21단계 대시 ──
//   dashCharge   대시 충전 +횟수        dashCd      대시 쿨타임 -비율

import { hasUnicornPowers, type ClassId } from "./classes";

export type PerkId =
  // 모두 (효과가 서로 겹치지 않게: 한 효과당 능력 하나)
  | "swift_strikes" | "sharp_blade" | "vampire" | "master_builder" | "herbal_gather"
  | "tough_body" | "light_feet" | "lucky_hands" | "second_wind" | "focus" | "critical_eye" | "iron_skin"
  | "quick_learner" | "lucky_dodge" | "thrifty"
  // 21단계: 대시 (뒤에 붙여야 저장된 능력 순서가 안 바뀜)
  | "dash_more" | "dash_quick"
  // 직업 전용 (그 직업만의 효과)
  | "piercing_arrow" | "eagle_eye"
  | "whirl_master"
  | "healer_heart"
  | "fix_master"
  | "glitter_more" | "wide_glitter";

/**
 * 17단계 이전 저장 파일의 능력 순서 (옛 저장은 "고른 횟수"를 이 순서로 저장했다).
 * 옛 저장을 불러올 때만 쓰고, 새 PERK_IDS 로 옮긴다 (없어진 능력은 사라짐). 바꾸지 말 것.
 */
export const LEGACY_PERK_ORDER = [
  "swift_strikes", "sharp_blade", "vampire", "piercing_arrow", "master_builder", "herbal_gather",
  "tough_body", "light_feet", "lucky_hands", "second_wind", "focus", "critical_eye", "iron_skin",
  "quick_learner", "lucky_dodge", "kill_snack", "thrifty", "sturdy_heart", "night_owl", "big_swing",
  "eagle_eye", "quick_draw", "hunter_snack",
  "berserker", "guard_stance", "whirl_master",
  "green_thumb", "healer_heart", "forager_luck",
  "architect", "penny_pincher", "sturdy_tools",
  "prism", "glitter_more", "stardust",
] as const;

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
  xpGain: number;
  dodge: number;
  buildCost: number;
  bowRange: number;
  skillHeal: number;
  auraHeal: number;
  skillPower: number;
  repairPower: number;
  auraRadius: number;
  dashCharge: number;
  dashCd: number;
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
  /** 64단계: 없앤 능력 (고를 수 없고, 옛 저장에 있어도 효과 없음) */
  retired?: boolean;
}

// prettier-ignore
export const PERKS: Record<PerkId, PerkDef> = {
  // ── 모두 ──
  swift_strikes:  { name: "빠른 손놀림", icon: "⚡", description: "공격 속도 +12%",          maxStacks: 4, effect: { attackSpeed: 0.12 } },
  sharp_blade:    { name: "날카로운 날", icon: "🗡️", description: "공격 피해 +3",            maxStacks: 5, effect: { damage: 3 } },
  vampire:        { name: "흡혈",       icon: "🦇", description: "공격으로 준 피해의 8%만큼 체력 회복 (몬스터를 때릴 때)", maxStacks: 3, effect: { lifesteal: 0.08 } },
  master_builder: { name: "숙련 목수",   icon: "🔨", description: "건설 속도 +35%",          maxStacks: 3, effect: { buildSpeed: 0.35 } },
  // 64단계: 없앰 (자리만 남김 — 네트워크·저장 순서가 안 바뀌게 · 고를 수 없고 효과도 없음)
  herbal_gather:  { name: "약초 채집",   icon: "🌿", description: "자원을 캘 때마다 체력 +2",  maxStacks: 0, effect: { gatherHeal: 2 }, retired: true },
  tough_body:     { name: "튼튼한 몸",   icon: "❤️", description: "최대 체력 +20",           maxStacks: 4, effect: { maxHp: 20 } },
  light_feet:     { name: "가벼운 발",   icon: "👟", description: "이동 속도 +7%",           maxStacks: 3, effect: { moveSpeed: 0.07 } },
  lucky_hands:    { name: "풍족한 손",   icon: "🍀", description: "채집량 +30%",             maxStacks: 3, effect: { gather: 0.3 } },
  second_wind:    { name: "끈기",       icon: "💗", description: "밤에도 초당 체력 +1 회복",  maxStacks: 3, effect: { regen: 1 } },
  focus:          { name: "집중",       icon: "🌀", description: "스킬 쿨타임 -15% (궁극기 포함)",         maxStacks: 3, effect: { skillCooldown: 0.15 } },
  critical_eye:   { name: "급소 찌르기", icon: "🎯", description: "15% 확률로 피해 2배",       maxStacks: 3, effect: { crit: 0.15 } },
  iron_skin:      { name: "강철 피부",   icon: "🛡️", description: "받는 피해 -10%",          maxStacks: 4, effect: { armor: 0.1 } },
  quick_learner:  { name: "빠른 배움",   icon: "📚", description: "경험치 +20%",             maxStacks: 3, effect: { xpGain: 0.2 } },
  lucky_dodge:    { name: "살랑 피하기", icon: "🍃", description: "10% 확률로 피해를 피함",   maxStacks: 3, effect: { dodge: 0.1 } },
  thrifty:        { name: "알뜰 살림",   icon: "💰", description: "내가 지을 때 건설 비용 -6%", maxStacks: 4, effect: { buildCost: 0.06 } },
  // ── 직업 전용: 그 직업만의 효과 ──
  piercing_arrow: { name: "관통 화살",   icon: "🏹", description: "화살이 몬스터 1마리 더 관통", maxStacks: 3, effect: { pierce: 1 }, classes: ["hunter"] },
  eagle_eye:      { name: "매의 눈",     icon: "🦅", description: "활 사거리 +15%",           maxStacks: 3, effect: { bowRange: 0.15 }, classes: ["hunter"] },
  whirl_master:   { name: "스킬 달인",   icon: "🌪️", description: "스킬 피해 +25% (회오리)",  maxStacks: 3, effect: { skillPower: 0.25 }, classes: ["warrior"] },
  // 64단계: 없앰 (자리만 남김)
  healer_heart:   { name: "따뜻한 손길", icon: "💚", description: "약초 치료 회복량 +15",      maxStacks: 0, effect: { skillHeal: 15 }, classes: ["gatherer"], retired: true },
  fix_master:     { name: "튼튼한 수리", icon: "🧰", description: "수리량 +40% (망치 수리·긴급 보수)", maxStacks: 3, effect: { repairPower: 0.4 }, classes: ["builder"] },
  glitter_more:   { name: "반짝반짝",   icon: "✨", description: "오라 회복량 +2",            maxStacks: 3, effect: { auraHeal: 2 }, classes: ["unicorn"] },
  wide_glitter:   { name: "넓은 반짝이", icon: "🌈", description: "반짝이 오라 범위 +20%",     maxStacks: 3, effect: { auraRadius: 0.2 }, classes: ["unicorn"] },
  // ── 21단계: 대시 (모두) ──
  // 61단계: 대시는 모든 직업 2번 고정 → 더는 안 나옴 (최대 0). 이미 고른 판은 대시 쿨타임 -10% 로 바뀜
  dash_more:      { name: "한 번 더 휙", icon: "💨", description: "대시 쿨타임 -10% (옛 \"대시 충전 +1\")", maxStacks: 0, effect: { dashCd: 0.1 } },
  dash_quick:     { name: "재빠른 숨",   icon: "🌬️", description: "대시 쿨타임 -15%",          maxStacks: 3, effect: { dashCd: 0.15 } },
};

/** 순서가 곧 네트워크 동기화 순서(Player.perks 배열 인덱스). 저장 파일은 perkVer 로 구분하니 17단계처럼 정리해도 된다 */
export const PERK_IDS = Object.keys(PERKS) as PerkId[];

/** 한 번에 보여주는 선택지 수 */
export const PERK_CHOICES = 3;
/** 받는 피해 감소 최대치 */
export const MAX_ARMOR = 0.5;
/** 피하기 확률 최대치 */
export const MAX_DODGE = 0.3;

export function isPerkId(v: unknown): v is PerkId {
  return typeof v === "string" && v in PERKS;
}

export function emptyPerkStats(): PerkStats {
  return { attackSpeed: 0, damage: 0, lifesteal: 0, pierce: 0, buildSpeed: 0, gatherHeal: 0, maxHp: 0, moveSpeed: 0, gather: 0, regen: 0, skillCooldown: 0, crit: 0, armor: 0, xpGain: 0, dodge: 0, buildCost: 0, bowRange: 0, skillHeal: 0, auraHeal: 0, skillPower: 0, repairPower: 0, auraRadius: 0, dashCharge: 0, dashCd: 0 };
}

/** 고른 횟수 (PERK_IDS 순서 배열) → 합산 효과 */
export function perkStats(stacks: ArrayLike<number> | Iterable<number> | undefined): PerkStats {
  const out = emptyPerkStats();
  if (!stacks) return out;
  let i = 0;
  for (const n of Array.from(stacks as Iterable<number>)) {
    const id = PERK_IDS[i++];
    if (!id || !n || PERKS[id].retired) continue;
    for (const [k, v] of Object.entries(PERKS[id].effect) as [keyof PerkStats, number][]) out[k] += v * n;
  }
  out.armor = Math.min(MAX_ARMOR, out.armor);
  out.skillCooldown = Math.min(0.6, out.skillCooldown);
  out.dodge = Math.min(MAX_DODGE, out.dodge);
  return out;
}

/**
 * 고를 수 있는 능력 중 랜덤 n개 (최대 중첩·직업 제한 제외).
 * stacks: PERK_IDS 순서 고른 횟수, rnd: 0~1 난수
 */
export function rollPerks(stacks: ArrayLike<number>, cls: string, n = PERK_CHOICES, rnd: () => number = Math.random): PerkId[] {
  const pool = PERK_IDS.filter((id, i) => {
    const def = PERKS[id];
    if (def.retired || (stacks[i] ?? 0) >= def.maxStacks) return false;
    // 39단계: 유니콘 전용 능력은 "유니콘 능력 보유" 직업(아기 달토끼)도 받음
    return !def.classes || def.classes.includes(cls as ClassId) || (def.classes.includes("unicorn") && hasUnicornPowers(cls));
  });
  const out: PerkId[] = [];
  while (out.length < n && pool.length > 0) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}

/** 이동 속도 배율 (클라이언트 예측과 서버가 같은 값을 써야 함) */
export function perkSpeedMul(stacks: ArrayLike<number> | Iterable<number> | undefined): number {
  return 1 + perkStats(stacks).moveSpeed;
}

/** 저장된 "고른 횟수" 배열 → 지금의 PERK_IDS 순서 배열 (옛 저장이면 옛 순서에서 옮김, 없어진 능력은 버림) */
export function migratePerkStacks(saved: number[] | undefined, perkVer: number | undefined): number[] {
  const out = PERK_IDS.map(() => 0);
  if (!saved) return out;
  if (perkVer === PERK_VERSION) {
    for (let i = 0; i < out.length; i++) out[i] = PERKS[PERK_IDS[i]].retired ? 0 : Math.max(0, saved[i] ?? 0);
    return out;
  }
  saved.forEach((n, i) => {
    const id = LEGACY_PERK_ORDER[i];
    const j = id ? PERK_IDS.indexOf(id as PerkId) : -1;
    if (j >= 0) out[j] = Math.min(PERKS[PERK_IDS[j]].maxStacks, Math.max(0, n));
  });
  return out;
}

/** 저장 형식 버전: 2 = 17단계 정리 이후 (PERK_IDS 순서 그대로) */
export const PERK_VERSION = 2;
