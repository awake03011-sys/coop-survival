// ───────────────────────── 42단계: 히든 캐릭터 3 "숨은 화가" ─────────────────────────
// 공격 버튼이 없는 대신 액자 테두리 · 그림 소환 · 오늘의 영감 · 그림 복권 이젤.
// 숫자는 모두 여기 한곳. 강함은 다른 직업과 맞춤 (공격을 못 하니 액자 피해 + 그림 보스로 채움).

import type { BossKind } from "./difficulty";
import type { Stock } from "./resources";
import { TTEOK_PARTY } from "./hiddenPlus";

/** 패시브 "액자 테두리": 몸 주변 네모(한 변 = half × 2) 안의 적은 물감 범벅 → tickMs 마다 피해 (초당 dps) */
export const PAINT_FRAME = {
  half: 72,
  /** 43-2단계: 8 → 12 (+50%) */
  dps: 12,
  tickMs: 500,
  /** 보스는 이 배율 (아주 단단해서 거의 안 닳아 보이는 걸 막으려 최대 체력 비율도 같이) */
  bossMul: 1,
} as const;

/** 스킬1 "그림 소환": 랜덤 일반 보스가 그림으로 나와 우리 편으로 싸움 */
export const PAINT_SUMMON = {
  /** 나올 수 있는 일반 보스 (끝판왕 · 달님은 빼고) — 원래 강함의 power */
  pool: ["golem", "lich"] as BossKind[],
  /** 원래 보스 대비 강함 (체력 · 피해) */
  power: 0.7,
  /**
   * 43단계(42단계 보완): 모서리 수호자도 나옴 — 원래 강함의 guardianPower.
   * 그림에는 모서리 구역 규칙(구역 밖 공격 막기)이 없음 (그림이 때리는 적에게도 구역 규칙 안 씀)
   */
  guardians: ["fire_guardian", "frost_guardian", "venom_guardian", "shadow_guardian"] as BossKind[],
  guardianPower: 0.5,
  /** 43-2단계: 30초 → 45초 · 동시에 max 마리까지 (넘으면 가장 오래된 그림이 녹음) */
  lifeMs: 45000,
  max: 2,
  /** 화가 앞 이만큼에 그려짐 */
  ahead: 70,
  /** 적을 찾는 거리 · 적이 없으면 화가를 따라다니는 거리 */
  seek: 460,
  follow: 110,
  /** 화가에게서 이보다 멀어지면 돌아옴 */
  leash: 620,
} as const;

/** 스킬2 "오늘의 영감" 결과 — 무리별 확률 · 무리 안에서는 weight 비율 */
export type InspireGroup = "good" | "bad" | "odd";
export type InspireId =
  | "rainbow_rain" | "candy_rain" | "cool_reset" | "happy_feet"
  | "tiny" | "slippery" | "nap"
  | "dance" | "hats" | "sketch" | "duck" | "mystery";

export interface InspireDef {
  id: InspireId;
  group: InspireGroup;
  name: string;
  icon: string;
  weight: number;
  /** 지속 시간 (ms, 없으면 한 번에 끝) */
  durMs?: number;
  /** 범위 (px) */
  radius?: number;
  heal?: number;
  coins?: number;
  speedMul?: number;
  /** 보스는 이만큼만 (춤) */
  bossMs?: number;
  damage?: number;
  /** 고무 오리: 지나가는 길 폭 · 길이 · 튕겨내는 거리 */
  width?: number;
  length?: number;
  knock?: number;
}

export const INSPIRE_GROUP_CHANCE: Record<InspireGroup, number> = { good: 0.5, bad: 0.15, odd: 0.35 };

// prettier-ignore
export const INSPIRES: InspireDef[] = [
  // ── 좋은 것 ──
  { id: "rainbow_rain", group: "good", name: "무지개 비",       icon: "🌈", weight: 1, radius: 320, heal: 40 },
  { id: "candy_rain",   group: "good", name: "별사탕 비",       icon: "🍬", weight: 1, coins: 6 },
  { id: "cool_reset",   group: "good", name: "쿨타임 싹 초기화", icon: "⏰", weight: 1, radius: 360 },
  { id: "happy_feet",   group: "good", name: "신나는 발걸음",    icon: "👟", weight: 1, durMs: 10000, radius: 360, speedMul: 1.3 },
  // ── 나쁜 것 (무섭지 않게) ──
  { id: "tiny",         group: "bad",  name: "꼬마 화가",       icon: "🐣", weight: 1, durMs: 10000, speedMul: 0.6 },
  { id: "slippery",     group: "bad",  name: "미끌미끌 물감 비", icon: "💦", weight: 1, durMs: 10000 },
  { id: "nap",          group: "bad",  name: "꾸벅꾸벅 낮잠",    icon: "💤", weight: 1, durMs: 5000 },
  // ── 이상한 것 ──
  { id: "dance",        group: "odd",  name: "몬스터 댄스 타임", icon: "🕺", weight: 1, durMs: 10000, radius: 520, bossMs: 3000 },
  { id: "hats",         group: "odd",  name: "모자 파티",       icon: "🎩", weight: 1, durMs: 30000 },
  { id: "sketch",       group: "odd",  name: "연필 스케치 세상", icon: "✏️", weight: 1, durMs: 10000 },
  { id: "duck",         group: "odd",  name: "고무 오리 대행진", icon: "🦆", weight: 1, durMs: 2600, width: 70, length: 1400, knock: 110, damage: 12 },
  { id: "mystery",      group: "odd",  name: "이름표가 ???",    icon: "❓", weight: 1, durMs: 10000 },
];

export const INSPIRE_BY_ID = Object.fromEntries(INSPIRES.map((d) => [d.id, d])) as Record<InspireId, InspireDef>;

/** 오늘의 영감 뽑기 (rnd 두 번: 무리 → 무리 안) */
export function rollInspire(rnd: () => number = Math.random): InspireDef {
  let r = rnd();
  let group: InspireGroup = "odd";
  for (const g of ["good", "bad", "odd"] as InspireGroup[]) {
    if (r < INSPIRE_GROUP_CHANCE[g]) { group = g; break; }
    r -= INSPIRE_GROUP_CHANCE[g];
  }
  const list = INSPIRES.filter((d) => d.group === group);
  const total = list.reduce((a, d) => a + d.weight, 0);
  let t = rnd() * total;
  for (const d of list) {
    if (t < d.weight) return d;
    t -= d.weight;
  }
  return list[list.length - 1];
}

/** 플레이어 상태 비트 (schema Player.paint) — 서버 · 클라이언트 예측이 같은 값으로 이동 속도를 계산 */
/** 43-2단계: tteok 떡방아 잔치 빨라짐 · box 깜짝 상자 속 · tea 티타임 무적 (화면 표시용) */
export const PAINT_BIT = { happy: 1, tiny: 2, slippery: 4, nap: 8, tteok: 16, box: 32, tea: 64, rush: 128 } as const;
/** 61단계: "질주" 비트 (유니콘 무지개 질주 · 전사 가시 함성) 이동 속도 배율 */
export const RUSH_SPEED_MUL = 1.3;

/** 상태 비트에 따른 이동 속도 배율 (낮잠이면 0 = 못 움직임) */
export function paintSpeedMul(bits: number | undefined): number {
  const b = bits ?? 0;
  if (b & PAINT_BIT.nap) return 0;
  let m = 1;
  if (b & PAINT_BIT.happy) m *= INSPIRE_BY_ID.happy_feet.speedMul ?? 1;
  if (b & PAINT_BIT.tiny) m *= INSPIRE_BY_ID.tiny.speedMul ?? 1;
  if (b & PAINT_BIT.tteok) m *= TTEOK_PARTY.speedMul;
  if (b & PAINT_BIT.rush) m *= RUSH_SPEED_MUL;
  return m;
}

/** 미끌미끌: 입력이 한 틱에 이만큼만 따라옴 (클라이언트가 보내기 전에 부드럽게 → 서버 · 예측이 같은 입력을 씀) */
export const SLIPPERY_FOLLOW = 0.09;

/** 그림 복권 이젤 (화가만 · 한 판에 하나) — 게임 안 재료로만, 진짜 돈과 무관 */
export const LOTTERY = {
  /** 한 사람이 하루에 긁을 수 있는 장수 */
  perDay: 3,
  /** 이젤과 이 거리 안에서 긁기 */
  range: 120,
} as const;

export type LotteryPrizeId = "res" | "candy" | "buff" | "gear" | "none";

export interface LotteryPrize {
  id: LotteryPrizeId;
  name: string;
  icon: string;
  weight: number;
  stock?: Partial<Stock>;
  coins?: number;
  /** 별 물약 효과처럼 잠깐 빨라짐 (초) */
  speedSec?: number;
  /** 장비 최소 등급 (0 보통 · 1 고급 · 2 희귀 · 3 영웅 · 4 전설) */
  gearMinR?: number;
}

// prettier-ignore
export const LOTTERY_PRIZES: LotteryPrize[] = [
  { id: "res",   name: "자원 묶음",      icon: "🎁", weight: 34, stock: { wood: 20, stone: 15, food: 10 } },
  { id: "candy", name: "별사탕",         icon: "🍬", weight: 20, coins: 5 },
  { id: "buff",  name: "반짝 버프",      icon: "⚡", weight: 16, speedSec: 30 },
  { id: "gear",  name: "좋은 장비",      icon: "⚔️", weight: 5,  gearMinR: 2 },
  { id: "none",  name: "다음 기회에! 🍀", icon: "🍀", weight: 25 },
];

/** 43-2단계 "신사의 안목": 좋은 상품(좋은 장비) 확률을 goodBonus 만큼 올리고 그만큼 꽝을 줄임 */
export function lotteryPrizes(goodBonus = 0): LotteryPrize[] {
  if (!goodBonus) return LOTTERY_PRIZES;
  const total = LOTTERY_PRIZES.reduce((a, p) => a + p.weight, 0);
  const add = total * goodBonus;
  return LOTTERY_PRIZES.map((p) => (p.id === "gear" ? { ...p, weight: p.weight + add } : p.id === "none" ? { ...p, weight: Math.max(0, p.weight - add) } : p));
}

export function rollLottery(rnd: () => number = Math.random, goodBonus = 0): LotteryPrize {
  const list = lotteryPrizes(goodBonus);
  const total = list.reduce((a, p) => a + p.weight, 0);
  let t = rnd() * total;
  for (const p of list) {
    if (t < p.weight) return p;
    t -= p.weight;
  }
  return list[list.length - 1];
}

// ───────────────────────── 48단계: 네 번째 스킬 "명화 낙하" ─────────────────────────
// 스킬을 누르고 땅을 찍으면(PC 마우스 · 폰 탭, 취소 가능) → 모두의 화면에 화가 눈 컷인 →
// 찍은 자리에 무지개 표적 원이 delayMs 동안 좁아짐 → 하늘에서 거대한 물감 통이 "펑!"
// 아군 · 봇 · 건물은 안 다침. 터진 자리는 물감 바닥이 남아 몬스터가 느려짐.
export const MASTER_DROP = {
  /** 재료: 팀 창고의 광석 종류마다 이만큼씩 */
  cost: 1000,
  ores: ["ore", "copper_ore", "gold_ore", "crystal_ore"] as (keyof Stock)[],
  cooldownMs: 180_000,
  /** 한 판에 최대 */
  perRun: 5,
  /** 화가에게서 이 거리 안을 찍을 수 있음 (px) */
  castRange: 900,
  /** 표적 원이 좁아지는 시간 → 떨어짐 (ms) */
  delayMs: 10_000,
  /** 터지는 범위 (px) · 표적 원이 끝에 좁아지는 크기 */
  radius: 350,
  endRadius: 70,
  /** 일반 몬스터 피해 (거의 다 쓰러짐) · 보스는 최대 체력 비율 · 끝판왕은 더 적게 */
  normalDamage: 3000,
  bossFrac: 0.3,
  finalFrac: 0.15,
  /** 끝판왕 (생존 천둥 먹구름 왕 · 모험 잠꾸러기 달님) */
  finals: ["overlord", "moon"] as string[],
  /** 물감 바닥: 남는 시간 · 그 위 몬스터 속도 배율 (보스는 덜 느려짐) · 다시 거는 간격 */
  puddleMs: 10_000,
  slowMul: 0.45,
  slowEveryMs: 400,
  /** 컷인 시간 (ms) */
  cutinMs: 800,
} as const;

/** 광석이 모자란 양 (없으면 빈 목록) */
export function masterDropShort(stock: Partial<Record<string, number>>): { id: string; need: number }[] {
  return MASTER_DROP.ores.map((id) => ({ id: id as string, need: Math.max(0, MASTER_DROP.cost - Math.floor(stock[id] ?? 0)) })).filter((s) => s.need > 0);
}
