// 난이도: 몬스터 능력치, 밤마다 나오는 몬스터 수/체력, 인원수 보정, 스폰 방식.
// 난이도 조정은 이 파일의 숫자만 바꾸면 된다.

import type { Stock } from "./resources";

export type MonsterKind = "zombie" | "wolf" | "skeleton" | "golem" | "lich";
export type BossKind = "golem" | "lich";

export interface MonsterDef {
  name: string;
  radius: number;
  speed: number;
  /** 1일차 기본 체력 (밤이 거듭될수록 DIFFICULTY.hp 배율이 곱해짐) */
  hp: number;
  /** 플레이어에게 주는 피해 */
  damage: number;
  /** 건물에 주는 피해 */
  buildingDamage: number;
  attackCooldownMs: number;
  /** 잡았을 때 팀 창고에 들어오는 식량 (사냥) */
  food: number;
  /** 맞았을 때 밀려나는 거리 (px) */
  knockback: number;
  /**
   * 원거리: range 안이면 멈춰서 쏘고, flee 보다 가까우면 도망감.
   * 화살은 날아가는 동안 피할 수 있다 (도착 지점 hitRadius 안에 있으면 맞음)
   */
  ranged?: { range: number; flee: number; damage: number; cooldownMs: number; speed: number; hitRadius: number };
  /** 보스 (화면 위 큰 체력바) */
  boss?: boolean;
}

// prettier-ignore
export const MONSTERS: Record<MonsterKind, MonsterDef> = {
  //        이름      반경        속도        체력     피해          건물 피해            공격 간격               식량
  zombie: { name: "좀비", radius: 13, speed: 58,  hp: 70, damage: 12, buildingDamage: 8, attackCooldownMs: 1000, food: 0,  knockback: 7 },
  wolf:   { name: "늑대", radius: 11, speed: 135, hp: 28, damage: 7,  buildingDamage: 3, attackCooldownMs: 650,  food: 3, knockback: 14 },
  // 해골 궁수: 사거리 170 (사냥꾼 활 300 · 화살 포탑 230 보다 확실히 짧음). 가까이 가면 도망
  skeleton: { name: "해골 궁수", radius: 12, speed: 72, hp: 38, damage: 5, buildingDamage: 4, attackCooldownMs: 1000, food: 0, knockback: 10,
    ranged: { range: 170, flee: 105, damage: 9, cooldownMs: 1700, speed: 300, hitRadius: 18 } },
  // ── 보스 (BOSSES 표에 패턴) ──
  golem: { name: "바위 골렘", radius: 30, speed: 46, hp: 1200, damage: 22, buildingDamage: 60, attackCooldownMs: 1200, food: 40, knockback: 0, boss: true },
  lich:  { name: "해골 군주", radius: 22, speed: 60, hp: 900,  damage: 14, buildingDamage: 25, attackCooldownMs: 1000, food: 30, knockback: 2, boss: true },
};


/** 몬스터 공격 사거리 (가장자리 사이 거리) */
export const MONSTER_REACH = 6;

export const DIFFICULTY = {
  /**
   * 1명 기준 n일차 밤 몬스터 수 = base + linear·(n-1) + quad·(n-1)²
   * (quad 가 있어서 날이 갈수록 가파르게 늘어남. 1명 기준 1일차 12 · 3일차 25 · 5일차 44 · 10일차 120)
   * + 밤 중간의 대규모 습격 (raid)
   */
  count: { base: 12, linear: 4.5, quad: 0.9 },
  /** n일차 체력 배율 = 1 + linear·(n-1) + quad·(n-1)²  (5일차 ×3.2 · 10일차 ×7.8) */
  hp: { linear: 0.35, quad: 0.045 },
  /** n일차 공격력 배율 (플레이어·건물 피해 모두) = 1 + linear·(n-1) + quad·(n-1)²  (5일차 ×1.6 · 10일차 ×2.4) */
  damage: { linear: 0.11, quad: 0.006 },
  /** n일차 이동 속도 배율 = 1 + perDay·(n-1), 최대 max  (10일차 ×1.3) */
  speed: { perDay: 0.035, max: 1.3 },
  /**
   * 대규모 습격: 밤이 atFrac 만큼 지났을 때, warnMs 동안 경고한 뒤 한 방향에서 한꺼번에 몰려옴.
   * 수 = 그날 밤 몬스터 수 × countFrac (최소 min × 인원수 보정)
   */
  raid: { atFrac: 0.5, warnMs: 6000, countFrac: 0.45, min: 6, spread: 140 },
  /**
   * 엘리트 변종: 몬스터마다 chance 확률로 크고 빛나는 강화판.
   * 확률 = base + perDay·(n-1), 최대 max. 체력·공격 배율, 크기, 처치 보상은 아래 ELITE 표
   */
  eliteChance: { base: 0.04, perDay: 0.012, max: 0.16 },
  /** 늑대 비율 = base + perDay·(n-1), 최대 max */
  wolfRatio: { base: 0.25, perDay: 0.05, max: 0.5 },
  /** 해골 궁수 비율: fromDay 일차부터 base + perDay·(n-fromDay), 최대 max (늑대를 뺀 나머지 중에서) */
  skeletonRatio: { fromDay: 2, base: 0.12, perDay: 0.03, max: 0.35 },
  /**
   * 인원수 보정 (1명, 2명, 3명, 4명). 위에서 구한 수/체력에 곱한다.
   * 예) 4명이면 몬스터 3배, 체력 1.6배
   */
  players: {
    countMul: [1, 1.8, 2.4, 3.0],
    hpMul: [1, 1.2, 1.4, 1.6],
  },
  /** 한 번에 맵에 있을 수 있는 최대 몬스터 수 (서버 성능 보호. 넘으면 죽는 만큼 이어서 나옴) */
  maxAlive: 150,
  /** 한 밤의 몬스터를 이 시간에 걸쳐 나눠서 내보냄 (ms) */
  spawnSpreadMs: 40_000,
  /** 몬스터 사이 최대 스폰 간격 (ms) */
  maxSpawnIntervalMs: 1500,
  /** 플레이어로부터 이 거리(px) 사이의 화면 밖에서 나타남 */
  spawnDistance: { min: 720, max: 980 },
} as const;

/** 인원수 보정 표에서 n명 값 (표보다 많으면 마지막 값) */
function perPlayers(table: readonly number[], playerCount: number) {
  const n = Math.max(1, Math.round(playerCount));
  return table[Math.min(n, table.length) - 1];
}

/** n일차 밤: 몬스터 수 / 체력·공격·속도 배율 / 종류 비율 / 엘리트 확률 / 대규모 습격 수 */
export function waveFor(day: number, playerCount: number) {
  const d = Math.max(0, day - 1);
  const D = DIFFICULTY;
  const countMul = perPlayers(D.players.countMul, playerCount);
  const baseCount = D.count.base + D.count.linear * d + D.count.quad * d * d;
  const count = Math.round(baseCount * countMul);
  const hpMultiplier = (1 + D.hp.linear * d + D.hp.quad * d * d) * perPlayers(D.players.hpMul, playerCount);
  const damageMultiplier = 1 + D.damage.linear * d + D.damage.quad * d * d;
  const speedMultiplier = Math.min(D.speed.max, 1 + D.speed.perDay * d);
  const wolfRatio = Math.min(D.wolfRatio.max, D.wolfRatio.base + D.wolfRatio.perDay * d);
  const S = D.skeletonRatio;
  const skeletonRatio = day < S.fromDay ? 0 : Math.min(S.max, S.base + S.perDay * (day - S.fromDay));
  const eliteChance = Math.min(D.eliteChance.max, D.eliteChance.base + D.eliteChance.perDay * d);
  const raidCount = Math.max(Math.round(D.raid.min * countMul), Math.round(count * D.raid.countFrac));
  return { count, hpMultiplier, damageMultiplier, speedMultiplier, wolfRatio, skeletonRatio, eliteChance, raidCount };
}

export type Wave = ReturnType<typeof waveFor>;

// ───────────────────────── 엘리트 변종 ─────────────────────────

export const ELITE = {
  /** 그날 체력 배율에 곱함 */
  hpMul: 2.6,
  /** 그날 공격 배율에 곱함 (플레이어·건물 피해, 화살 피해) */
  damageMul: 2.2,
  speedMul: 1.1,
  /** 몸 크기 (충돌 반경과 그림) */
  sizeMul: 1.35,
  /** 밀려나는 거리 배율 (묵직하게) */
  knockbackMul: 0.4,
  /** 처치하면 처치한 사람 처치 수 + */
  bonusKills: 3,
  /** 사냥 식량 배율 */
  foodMul: 3,
} as const;

/** 엘리트 처치 보상 (팀 창고, 보관 한도 안에서). 날이 갈수록 희귀 자원 */
export function eliteReward(day: number): Partial<Stock> {
  const r: Partial<Stock> = { wood: 10, stone: 10, ore: 4 };
  if (day >= 3) r.copper_ore = 3;
  if (day >= 5) r.gold_ore = 2;
  if (day >= 8) r.crystal_ore = 1;
  return r;
}

// ───────────────────────── 보스 ─────────────────────────
// BOSS_EVERY 일차마다 (5, 10, 15 …) 밤에 보스가 나온다. 종류는 ORDER 순서대로 돌아가며.
// 체력 = MONSTERS[보스].hp × (그날 일반 몬스터 체력 배율) × hpMul

export const BOSS_EVERY = 5;
/** 밤이 시작되고 보스가 나타나기까지 (ms) */
export const BOSS_DELAY_MS = 6000;

export type BossPattern =
  /** 내려찍기: 경고 원(radius) → delayMs 뒤 범위 피해 */
  | { id: "slam"; name: string; radius: number; damage: number; delayMs: number; buildingDamage: number }
  /** 바위 던지기: 플레이어들 발밑에 경고 원 → 떨어지면 피해 */
  | { id: "boulders"; name: string; count: number; radius: number; damage: number; delayMs: number; range: number }
  /** 돌진: 잠깐 멈췄다가 목표 방향으로 빠르게 (부딪힌 플레이어 피해, 건물 큰 피해) */
  | { id: "charge"; name: string; speed: number; durationMs: number; damage: number; windupMs: number; buildingDamage: number }
  /** 탄막: 사방으로 뼈 화살 */
  | { id: "barrage"; name: string; count: number; damage: number; speed: number; range: number; waves: number }
  /** 소환: 주변에 졸개 */
  | { id: "summon"; name: string; kind: MonsterKind; count: number }
  /** 순간이동: 플레이어 근처로 */
  | { id: "blink"; name: string; distance: number };

export interface BossDef {
  /** 패턴 사이 간격 (ms) */
  patternEveryMs: [number, number];
  patterns: BossPattern[];
  hpMul: number;
  /** 처치 보상: 팀 창고 (보관 한도 무시) */
  reward: Partial<Stock>;
  /** 처치 보상: 모두의 처치 수 + (환생 포인트로 이어짐) */
  bonusKills: number;
  /** 처치 보상: 모두에게 능력 선택 하나 더 */
  bonusPerk: boolean;
}

export const BOSSES: Record<BossKind, BossDef> = {
  golem: {
    patternEveryMs: [3500, 5500],
    hpMul: 1,
    patterns: [
      { id: "slam", name: "내려찍기", radius: 120, damage: 30, delayMs: 1100, buildingDamage: 150 },
      { id: "boulders", name: "바위 던지기", count: 4, radius: 50, damage: 24, delayMs: 1300, range: 520 },
      { id: "charge", name: "돌진", speed: 330, durationMs: 1100, damage: 28, windupMs: 700, buildingDamage: 250 },
    ],
    reward: { gold: 12, crystal: 4, iron: 25, copper: 15 },
    bonusKills: 15,
    bonusPerk: true,
  },
  lich: {
    patternEveryMs: [3000, 4800],
    hpMul: 1,
    patterns: [
      { id: "barrage", name: "뼈 탄막", count: 14, damage: 12, speed: 260, range: 380, waves: 2 },
      { id: "summon", name: "해골 소환", kind: "skeleton", count: 4 },
      { id: "blink", name: "순간이동", distance: 150 },
    ],
    reward: { gold: 15, crystal: 8, copper: 20, iron: 20 },
    bonusKills: 20,
    bonusPerk: true,
  },
};

const BOSS_ORDER: BossKind[] = ["golem", "lich"];

/** n일차 밤의 보스 (없으면 null) */
export function bossFor(day: number): BossKind | null {
  if (day <= 0 || day % BOSS_EVERY !== 0) return null;
  return BOSS_ORDER[(day / BOSS_EVERY - 1) % BOSS_ORDER.length];
}

export function isBossKind(kind: string): kind is BossKind {
  return kind in BOSSES;
}
