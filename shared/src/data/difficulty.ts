// 난이도: 몬스터 능력치, 밤마다 나오는 몬스터 수/체력, 인원수 보정, 스폰 방식.
// 난이도 조정은 이 파일의 숫자만 바꾸면 된다.

export type MonsterKind = "zombie" | "wolf";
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
}

// prettier-ignore
export const MONSTERS: Record<MonsterKind, MonsterDef> = {
  //        이름      반경        속도        체력     피해          건물 피해            공격 간격               식량
  zombie: { name: "좀비", radius: 13, speed: 58,  hp: 70, damage: 12, buildingDamage: 8, attackCooldownMs: 1000, food: 0 },
  wolf:   { name: "늑대", radius: 11, speed: 135, hp: 28, damage: 7,  buildingDamage: 3, attackCooldownMs: 650,  food: 3 },
};

/** 몬스터 공격 사거리 (가장자리 사이 거리) */
export const MONSTER_REACH = 6;

export const DIFFICULTY = {
  /**
   * 1명 기준 n일차 밤 몬스터 수 = base + linear·(n-1) + quad·(n-1)²
   * (quad 가 있어서 날이 갈수록 가파르게 늘어남)
   */
  count: { base: 6, linear: 3, quad: 0.6 },
  /** n일차 체력 배율 = 1 + linear·(n-1) + quad·(n-1)² */
  hp: { linear: 0.3, quad: 0.03 },
  /** 늑대 비율 = base + perDay·(n-1), 최대 max */
  wolfRatio: { base: 0.25, perDay: 0.05, max: 0.5 },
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

/** n일차 밤의 몬스터 수 / 체력 배율 / 늑대 비율 */
export function waveFor(day: number, playerCount: number) {
  const d = Math.max(0, day - 1);
  const D = DIFFICULTY;
  const baseCount = D.count.base + D.count.linear * d + D.count.quad * d * d;
  const count = Math.round(baseCount * perPlayers(D.players.countMul, playerCount));
  const hpMultiplier = (1 + D.hp.linear * d + D.hp.quad * d * d) * perPlayers(D.players.hpMul, playerCount);
  const wolfRatio = Math.min(D.wolfRatio.max, D.wolfRatio.base + D.wolfRatio.perDay * d);
  return { count, hpMultiplier, wolfRatio };
}
