// ───────────────────────── 25단계: 모험 모드 스릴 ─────────────────────────
// 마을에서 멀어질수록 위험해짐: 몬스터 피해 · 안개 · 매복 · 끝까지 쫓아오는 사냥꾼 · 늪 · 화산 함정.
// 쓰러지면 팀 가방 코인 절반을 그 자리에 떨어뜨림 (다시 가서 주워야 함).
// 난이도: 쉬움은 코인을 잃지 않고 피해 약하게, 악몽은 전부 최대로. 수치는 모두 여기서.

import { AdvGeometry, inLair, lookRegionIndex, REGIONS, valueNoise } from "./adventure";

type Diff = "easy" | "normal" | "hard" | "nightmare" | "hell";
const T = 32;

export const THRILL = {
  /** 몬스터 피해 배율 = 1 + k × 위험도² (지역 dmgMul 에 더해서) */
  distDmg: { easy: 0.3, normal: 2.2, hard: 2.8, nightmare: 3.5, hell: 4.2 } as Record<Diff, number>,
  /** 한 대 최소 피해 = 최대 체력 × 비율 (위험도 from → to 사이 0 → max). 먼 지역(그림자 땅)은 3~4대면 쓰러짐 */
  hitFloor: { from: 0.3, to: 0.85, max: { easy: 0.08, normal: 0.26, hard: 0.3, nightmare: 0.34, hell: 0.38 } as Record<Diff, number> },
  /** 쓰러지면 떨어뜨리는 코인 비율 (쉬움은 안 잃음) */
  dropFrac: { easy: 0, normal: 0.5, hard: 0.5, nightmare: 0.5, hell: 0.5 } as Record<Diff, number>,
  /** 떨어뜨린 코인 줍는 거리 (px) */
  bagPickDist: 46,
  /** 안개: 위험도 from 부터 시야 반지름이 nearTiles → farTiles 로 좁아지고 안개가 짙어짐 */
  mist: { from: 0.12, nearTiles: 16, farTiles: { easy: 10, normal: 7, hard: 6.5, nightmare: 5.5, hell: 5 } as Record<Diff, number>, maxAlpha: 0.86 },
  /** 풀숲 매복: 위험도 from 부터, 플레이어 앞쪽 풀숲에 숨어 있다가 가까이 오면 튀어나옴 */
  ambush: {
    from: 0.12,
    /** 한 플레이어에게 매복을 까는 간격 (ms) — 난이도 배율로 나눔 */
    everyMs: 26_000,
    /** 무리 크기: 2 + 위험도 × perDanger */
    size: 2,
    perDanger: 4,
    /** 플레이어 앞쪽 이 거리에 숨음 · 이만큼 가까워지면 튀어나옴 (px) */
    ahead: 360,
    trigger: 120,
    /** 아무도 안 오면 이만큼 뒤 사라짐 */
    lifeMs: 60_000,
    countMul: { easy: 0.6, normal: 1, hard: 1.25, nightmare: 1.5, hell: 1.75 } as Record<Diff, number>,
  },
  /** 사냥꾼: 지역(숲부터)마다 1마리, 플레이어를 끝까지 쫓아옴 (마을 안전 구역에 들어가면 포기) */
  hunter: {
    /** 지역에 들어와서 이만큼 뒤 나타남 · 쓰러뜨리면 다시 나오기까지 */
    appearMs: 20_000,
    respawnMs: 240_000,
    /** 지역 몬스터 체력 × hpMul · 피해 × dmgMul · 빠르기 × speedMul */
    hpMul: 9,
    dmgMul: 1.6,
    speedMul: 1.12,
    /** 이 거리에서 나타남 (px) */
    spawnDist: 720,
    /** 지역마다 사냥꾼 종류 (숲 → 그림자 땅) */
    kinds: ["wolf", "wolf", "troll", "spider", "troll", "giant_bat"] as string[],
    /** 처치 보상: 코인 (× 지역 번호) · 경험치 */
    coinsPerRegion: 40,
    xpPerRegion: 60,
  },
  /** 늪: 안개 늪 지역의 진흙 칸에 서 있으면 초당 최대 체력 비율만큼 피해 */
  swamp: { region: "swamp", noise: 0.6, scale: 5, dpsFrac: { easy: 0.02, normal: 0.045, hard: 0.055, nightmare: 0.07, hell: 0.085 } as Record<Diff, number>, tickMs: 500 },
  /** 화산: 잿빛 화산 지역에서 플레이어 둘레 바닥이 갈라짐 (빨간 예고 → 불기둥) */
  volcano: {
    region: "ashland",
    everyMs: { easy: 4200, normal: 2600, hard: 2100, nightmare: 1600, hell: 1300 } as Record<Diff, number>,
    warnMs: 1300,
    radius: 50,
    /** 한 번에 몇 곳 (가끔 발밑) */
    count: 2,
    near: 260,
    /** 최대 체력 비율 피해 */
    hitFrac: { easy: 0.12, normal: 0.24, hard: 0.28, nightmare: 0.34, hell: 0.4 } as Record<Diff, number>,
  },
};

function diff(d: string): Diff {
  return d === "easy" || d === "hard" || d === "nightmare" || d === "hell" ? d : "normal";
}

/** 위험도 ★1~5 (화면 위) */
export function dangerStars(danger: number): number {
  return Math.max(1, Math.min(5, 1 + Math.floor(danger * 5)));
}

/** 몬스터 한 대 피해 (위험도 · 난이도 · 맞는 사람 최대 체력) */
export function thrillDamage(amount: number, danger: number, maxHp: number, difficulty: string): number {
  const d = diff(difficulty);
  const mul = 1 + THRILL.distDmg[d] * danger * danger;
  const f = THRILL.hitFloor;
  const t = Math.max(0, Math.min(1, (danger - f.from) / (f.to - f.from)));
  const floor = maxHp * THRILL.hitFloor.max[d] * t;
  return Math.round(Math.max(amount * mul, floor));
}

/** 시야 반지름 (칸) · 안개 짙기 0~1 */
export function mistAt(danger: number, difficulty: string): { tiles: number; alpha: number } {
  const m = THRILL.mist;
  const t = Math.max(0, Math.min(1, (danger - m.from) / (1 - m.from)));
  const e = Math.sqrt(t);
  return { tiles: m.nearTiles + (m.farTiles[diff(difficulty)] - m.nearTiles) * e, alpha: m.maxAlpha * e };
}

const SWAMP_INDEX = REGIONS.findIndex((r) => r.id === THRILL.swamp.region);
/** 늪 진흙 칸인가 (서버·화면이 같은 계산) */
export function isBog(g: AdvGeometry, tx: number, ty: number): boolean {
  if (lookRegionIndex(g, tx, ty) !== SWAMP_INDEX) return false;
  if (inLair(g, (tx + 0.5) * T, (ty + 0.5) * T)) return false; // 25단계: 달님 둥지 빈 터
  return valueNoise(9137, tx / THRILL.swamp.scale, ty / THRILL.swamp.scale) > THRILL.swamp.noise;
}

/** 이 자리가 화산 지역인가 */
export function isVolcano(g: AdvGeometry, x: number, y: number): boolean {
  if (inLair(g, x, y)) return false;
  return REGIONS[lookRegionIndex(g, Math.floor(x / T), Math.floor(y / T))]?.id === THRILL.volcano.region;
}

export function thrillDiff(d: string) {
  return diff(d);
}
