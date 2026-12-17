// 56단계: 무한 생존 히든 보스 (내부 이름 "별빛 용" / sky) — 숫자 · 대사는 모두 여기 한곳.
//
// - 무한 n일째가 everyDays 의 배수인 밤, 한밤중(밤의 atNightFrac 지점)에 나타남. 나올 때마다 growth 만큼 더 셈
// - 머리 + 두 앞발만 화면 위쪽 1/3 에 (몸은 화면 밖). 머리와 앞발은 따로 맞음
// - 앞발: 내려친 뒤 stayMs 동안 땅에 남음 (그때만 맞음). 둘 다 쓰러지면 머리가 내려와 weakMs 동안 약해짐
// - 공격은 모두 warnMs 전에 노란 점선으로 예고, 늘 피할 빈틈이 있음
// - 서버는 몸 3개(머리 · 앞발 둘)와 공격 판정만. 불꽃 입자는 화면(클라이언트)에서만
import type { MonsterKind } from "./difficulty";

export type SkyPattern = "sweep" | "fan" | "paws" | "meteor";
export type SkyPart = "head" | "pawL" | "pawR";

export const SKY = {
  name: "별빛 용",
  /** 무한 n일째 (n % everyDays === 0) 밤에 */
  everyDays: 30,
  /** 밤의 이 지점에 등장 (0.5 = 한밤중 12시) */
  atNightFrac: 0.5,
  /** 등장 이만큼 전에 여우신사가 나와서 도발 */
  foxLeadMs: 10_000,
  /** 등장 연출 (어두워짐 · 별 모임 · 내려옴) 동안은 공격 안 함. 부드러운 화면이면 짧게 (화면만) */
  introMs: 5000,
  softIntroMs: 2000,

  // ── 세기 ──
  /** 최종 보스(천둥 먹구름 왕) 체력 · 패턴 피해의 몇 배 (함께 / 혼자) — 맵 난이도 배율도 곱함 */
  hpMul: { team: 3, solo: 2 },
  dmgMul: { team: 3, solo: 2 },
  /** 기준 체력 = 최종 보스 체력 × (1 + 인원 보정 × (사람 수 − 1)) */
  baseHp: 40_000,
  hpPerPlayer: 0.6,
  /** 다시 나올 때마다 (2번째 ×1.25, 3번째 ×1.5 …) 체력 · 피해 */
  growth: 0.25,
  /** 하늘에 있는 머리는 맞기 어려움 (받는 피해 배율) · 내려와 약해진 머리 */
  skyTakeMul: 0.5,
  weakTakeMul: 2,

  // ── 몸 ──
  /** 판정용 위치: 살아 있는 사람들 가운데에서 위로 이만큼 (화면 위쪽 1/3 쯤) */
  headUp: 250,
  /** 앞발이 하늘에 있을 때 머리 양옆으로 */
  pawSide: 230,
  headRadius: 70,
  pawRadius: 46,
  /** 앞발 체력 = 머리 최대 체력 × pawHpFrac */
  pawHpFrac: 0.05,
  /** 내려친 앞발이 땅에 남는 시간 (페이즈마다 × stayMul) */
  stayMs: 4500,
  /** 두 앞발이 쓰러지면 머리가 내려와 이 시간 동안 약해짐 (공격 안 함). 끝나면 앞발 체력 가득 */
  weakMs: 8000,
  /** 머리가 따라가는 빠르기 (px/초) */
  followSpeed: 220,

  // ── 공격 ──
  /** 모든 공격 예고 시간 (노란 점선) */
  warnMs: 1500,
  /** 공격 간격 (공격 시작부터 다음 공격 시작까지, 무작위) */
  everyMs: [3600, 4800] as [number, number],
  /** 페이즈: 체력이 below 아래 → 간격 × everyMul · 남는 시간 × stayMul · 두 패턴 섞기 */
  phases: [
    { below: 1, name: "", everyMul: 1, stayMul: 1, mix: false },
    { below: 0.5, name: "💫 별빛이 거세져요!", everyMul: 0.8, stayMul: 0.85, mix: true },
    { below: 0.25, name: "🌠 마지막 별빛!", everyMul: 0.65, stayMul: 0.75, mix: true },
  ],
  /** 섞어 쓰는 짝 (늘 빈틈이 남는 것만) */
  mixPairs: [["sweep", "meteor"], ["fan", "meteor"], ["paws", "meteor"], ["paws", "fan"]] as [SkyPattern, SkyPattern][],
  /** 기본 피해 (× dmgMul × 맵 난이도 피해 배율 × 다시 나온 배율). 건물 · 재단은 build */
  sweep: {
    name: "별불꽃 쓸기", damage: 55, build: 160,
    /** 쓸고 가는 넓이 (가운데 기준 좌우) · 위아래 (사람들 가운데 기준) */
    halfW: 560, top: -230, bottom: 330,
    /** 불벽 두께 · 지나가는 시간 */
    thick: 70, sweepMs: 1400,
    /** 빈틈 (가로 줄) 1~2개 · 높이 */
    gaps: [1, 2] as [number, number], gapH: 100,
  },
  fan: {
    name: "부채 불꽃", damage: 45, build: 120,
    /** 줄기 수 (화나면 +1) · 벌어진 각도 · 길이 · 굵기 · 타는 시간 */
    count: 5, spreadDeg: 80, length: 760, width: 44, burnMs: 900,
  },
  paws: {
    name: "앞발 내려치기", damage: 65, build: 400,
    /** 내려친 자리 · 둥근 충격파 (고리가 퍼짐, 피해 waveMul) */
    radius: 120, waveR: 280, waveMs: 600, waveW: 36, waveMul: 0.5,
    /** 왼발 다음 오른발까지 */
    gapMs: 900,
    /** 재단을 노릴 확률 (재단이 살아 있을 때) */
    altarChance: 0.25,
  },
  meteor: {
    name: "별똥 비", damage: 50, build: 220,
    /** 떨어질 원 수 (화나면 +extra) · 반지름 · 퍼짐 */
    count: 6, extra: 3, radius: 72, spread: 260,
    /** 건물 · 재단 · 봇을 노리는 원 수 */
    onBuildings: 2,
  },

  // ── 보상 ──
  /** 이기면 그 자리 모두에게 환생 포인트 (× 난이도 배율 × (1 + cycleBonus × (몇 번째 − 1))) · 숨은 친구 +20% */
  rewardPoints: 400,
  cycleBonus: 0.5,
  /** 처음 이기면 생기는 칭호 (이름 위) */
  title: "🌌 별빛 용 사냥꾼",
  recordName: "별빛 용을 물리친 날",
} as const;

/** 몸 3개 (몬스터 종류) */
export const SKY_KINDS: Record<SkyPart, MonsterKind> = { head: "sky_head", pawL: "sky_paw", pawR: "sky_paw" };

/** 무한 n일째가 등장하는 날인가 → 몇 번째 (1, 2, …) · 아니면 0 */
export function skyCycle(n: number): number {
  return n > 0 && n % SKY.everyDays === 0 ? n / SKY.everyDays : 0;
}

/** 몇 번째 등장의 세기 배율 */
export function skyGrowth(cycle: number): number {
  return 1 + SKY.growth * Math.max(0, cycle - 1);
}

/** 머리 최대 체력 (사람 수 · 맵 난이도 체력 배율 · 몇 번째) */
export function skyHp(players: number, diffHpMul: number, cycle: number): number {
  const n = Math.max(1, players);
  const mul = n > 1 ? SKY.hpMul.team : SKY.hpMul.solo;
  return Math.round(SKY.baseHp * (1 + SKY.hpPerPlayer * (n - 1)) * mul * diffHpMul * skyGrowth(cycle));
}

/** 피해 배율 (사람 수 · 맵 난이도 피해 배율 · 몇 번째) */
export function skyDamageMul(players: number, diffDmgMul: number, cycle: number): number {
  return (players > 1 ? SKY.dmgMul.team : SKY.dmgMul.solo) * diffDmgMul * skyGrowth(cycle);
}

/** 체력 비율 → 페이즈 (0, 1, 2) */
export function skyPhase(frac: number): number {
  let ph = 0;
  SKY.phases.forEach((p, i) => {
    if (frac < p.below) ph = i;
  });
  return ph;
}

/** 이긴 보상 (난이도 배율 · 몇 번째) — 숨은 친구 보너스 전 */
export function skyReward(diffMul: number, cycle: number): number {
  return Math.round(SKY.rewardPoints * diffMul * (1 + SKY.cycleBonus * Math.max(0, cycle - 1)));
}

// ───────────────────────── 여우신사의 도발 (대사는 여기서 고치고 늘리면 됨) ─────────────────────────

export const FOX_TAUNT = {
  /** 한 글자씩 (ms) · 다 나온 뒤 남는 시간 */
  typeMs: 55,
  holdMs: 3200,
  /** 등장 전: 무작위 하나 */
  intro: [
    "설마… 이걸 깨려고 하시는 건 아니시죠? 훗.",
    "여기까지 오신 건 칭찬해 드리죠. 하지만 여기까지랍니다. 훗.",
    "하늘을 한번 올려다보시겠어요? …아, 벌써 늦었군요. 훗.",
  ],
  /** 이겼을 때 (조금 당황) */
  win: ["…이, 이번만 봐 드리는 겁니다. 훗…"],
  /** 졌을 때: 첫 줄 + 응원 한 줄 (무작위) */
  lose: ["그러니까 말씀드렸잖아요. 훗."],
  cheer: [
    "…뭐, 다음엔 이길 수도 있겠지요. 앞발부터 노려 보시길.",
    "다음 별빛 밤엔… 조금은 기대해 드리죠.",
    "포기만 안 하시면, 언젠가는요. 훗.",
  ],
};

export type FoxTauntKind = "intro" | "win" | "lose";
