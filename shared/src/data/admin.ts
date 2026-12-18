/**
 * 59-2단계: 운영자 도구 (🛠) 목록·숫자 — 서버와 화면이 같이 씀.
 * 새 기능이 생기면 여기와 운영자 도구에 시험 버튼을 같이 추가한다 (README · CLAUDE.md 규칙).
 */
import { BOSSES, DIFFICULTY, GUARDIAN_RAGE_EXTRA, partyBoost, type MonsterKind } from "./difficulty";
import { NEST } from "./guardians";
import { SKY, skyDamageMul, skyHp } from "./skyDragon";

/** [보스] 탭에서 부를 수 있는 보스 */
export const ADMIN_BOSSES = [
  { id: "fire_guardian", name: "🔥 화염 둥지 · 불꽃 불새" },
  { id: "frost_guardian", name: "❄️ 서리 둥지 · 얼음 거북 대장" },
  { id: "venom_guardian", name: "☠️ 맹독 둥지 · 가시덩굴 여왕" },
  { id: "shadow_guardian", name: "🌑 암흑 둥지 · 그림자 마법사" },
  { id: "final", name: "👑 최종 보스" },
  { id: "sky", name: "🌌 30일 히든 보스" },
  { id: "endless_golem", name: "♾️ 무한 보스 · 바위곰 대왕" },
  { id: "endless_lich", name: "♾️ 무한 보스 · 마녀 고양이" },
  { id: "duel1", name: "🧤 여우신사 결투 1번째" },
  { id: "duel2", name: "🧤 여우신사 결투 2번째" },
] as const;
export type AdminBossId = (typeof ADMIN_BOSSES)[number]["id"];
export const isAdminBoss = (v: unknown): v is AdminBossId => ADMIN_BOSSES.some((b) => b.id === v);

/** 결투 상대 (생존 모드에서 부를 수 있는 결투 보스) */
export const ADMIN_DUEL_KINDS = ["fire_guardian", "frost_guardian", "venom_guardian", "shadow_guardian", "overlord"] as const;

/** 부를 때 세기(난이도 배율) · 체력 비율 */
export const ADMIN_BOSS_MULS = [1, 1.5, 2, 3] as const;
export const ADMIN_BOSS_HP = [0.1, 0.5, 1] as const;

/** [몹] 탭: 부를 수 있는 몹 · 한 번에 최대 */
/** 이름은 화면에서 MONSTERS[kind].name 으로 */
export const ADMIN_MOBS: MonsterKind[] = ["zombie", "wolf", "skeleton", "troll", "bomb_bat", "mole", "spider", "shield", "shaman", "slime", "giant_bat", "golem", "lich"];
export const ADMIN_MOB_MAX = 100;

/** [시간] 탭: 시간 빠르기 (0 = 멈춤) */
export const ADMIN_TIME_SCALES = [0, 1, 2, 5] as const;

/** [나] 탭: 빠른 이동 배율 */
export const ADMIN_FAST_MUL = 1.8;

/** [마을] 탭: 봇 한 번에 최대 */
export const ADMIN_BOT_MAX = 6;

/** 몹 멈추기: 이 간격마다 다시 기절 (ms) */
export const ADMIN_FREEZE_MS = 1500;

/** 59-3단계: 30일 히든 보스 기술 바로 쓰기 (운영자 [보스] 탭) */
export const ADMIN_SKY_CASTS = ["paws", "breath", "x", "meteor", "roar"] as const;
export const ADMIN_SKY_CAST_NAMES: Record<(typeof ADMIN_SKY_CASTS)[number], string> = {
  paws: "🐾 추적 앞발",
  breath: "🌠 별빛 브레스",
  x: "✖ X자 브레스",
  meteor: "☄️ 별똥 비",
  roar: "🌌 별의 포효",
};

/** 62단계: 수호자 4마리 기술 바로 쓰기 (운영자 [보스] 탭) — "<보스>|<기술 이름>" (체력 50% 아래 기술 포함) */
export const ADMIN_GUARDIANS = ["fire_guardian", "frost_guardian", "venom_guardian", "shadow_guardian"] as const;
export const ADMIN_GUARD_CASTS: { kind: (typeof ADMIN_GUARDIANS)[number]; name: string }[] = ADMIN_GUARDIANS.flatMap((kind) =>
  [...BOSSES[kind].patterns, GUARDIAN_RAGE_EXTRA[kind]].map((p) => ({ kind, name: p.name })),
);
/** 62단계: 수호자 기믹 시험 버튼 */
export const ADMIN_GUARD_GIMS = ["brazierOff", "shellBreak", "clones"] as const;
export type AdminGuardGim = (typeof ADMIN_GUARD_GIMS)[number];
/** 62단계: 그림자 마법사 시험용 조명 (내 옆에 다 지은 조명탑) */
export const ADMIN_LIGHT_KIND = "lamp_tower";

/** 63단계 [몹] 탭 "👥 인원별 세기 보기": 1~4명 배율 표 (보통 난이도 · 혼자 = 기준). 숫자는 difficulty.ts PARTY_BOOST 등에서 */
export interface PartyRow { n: number; count: number; mobHp: number; mobDmg: number; guardHp: number; guardDmg: number; skyHp: number; skyDmg: number }
export function partyTable(): PartyRow[] {
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return [1, 2, 3, 4].map((n) => {
    const pb = partyBoost(n);
    return {
      n,
      count: DIFFICULTY.players.countMul[n - 1],
      mobHp: r2(DIFFICULTY.players.hpMul[n - 1] * pb.hp),
      mobDmg: r2(pb.dmg),
      guardHp: r2((1 + NEST.hpPerPlayer * (n - 1)) * pb.hp),
      guardDmg: r2(pb.dmg),
      skyHp: r2(skyHp(n, 1, 1) / SKY.baseHp),
      skyDmg: r2(skyDamageMul(n, 1, 1)),
    };
  });
}
