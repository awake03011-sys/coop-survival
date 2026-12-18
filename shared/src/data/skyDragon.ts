// 56단계: 무한 생존 히든 보스 (내부 이름 "별빛 용" / sky) — 숫자 · 대사는 모두 여기 한곳.
//
// - 무한 n일째가 everyDays 의 배수인 밤, 한밤중(밤의 atNightFrac 지점)에 나타남. 나올 때마다 growth 만큼 더 셈
// - 머리 + 두 앞발만 화면 위쪽 1/3 에 (몸은 화면 밖). 머리와 앞발은 따로 맞음
// - 앞발: 연속 내려찍기가 끝나면 stayMs 동안 땅에 남음 (그때만 맞음). 둘 다 쓰러지면 머리가 내려와 weakMs 동안 약해짐
// - 59단계: 처음 보면 절망할 만큼 압도적. 그래도 모든 공격은 노란 예고가 있고, 대시 타이밍(대시 무적)이면 피함.
//   가만히 있으면 반드시 맞음. 대시 쿨타임 안에 두 번 대시가 꼭 필요한 순간은 만들지 않음
// - 서버는 몸 3개(머리 · 앞발 둘)와 공격 판정만. 불꽃 입자는 화면(클라이언트)에서만
import { partyBoost, type MonsterKind } from "./difficulty";

export type SkyPattern = "paws" | "breath" | "meteor" | "roar";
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

  // ── 세기 (59단계: 압도적으로) ──
  /** 최종 보스(천둥 먹구름 왕) 체력의 몇 배 (함께 / 혼자) — 맵 난이도 체력 배율도 곱함 */
  hpMul: { team: 5, solo: 2 },
  /** 60단계: 공격이 약한 직업은 용(머리 · 앞발)에게 주는 피해 × (없으면 1) */
  classDamageMul: { gatherer: 2, builder: 2 } as Record<string, number>,
  /** 건물 피해 배율 (함께 / 혼자) — 사람 · 봇은 아래 hit (최대 체력 비율) */
  dmgMul: { team: 3, solo: 2 },
  /** 기준 체력 = 최종 보스 체력 × (1 + 인원 보정 × (사람 수 − 1)) */
  baseHp: 40_000,
  hpPerPlayer: 0.6,
  /** 다시 나올 때마다 (2번째 ×1.25, 3번째 ×1.5 …) 체력 · 피해 */
  growth: 0.25,
  /** 사람 · 봇이 한 번 맞을 때 최대 체력의 이 비율 (× 맵 난이도 피해 배율 × 다시 나온 배율, 최대 maxHitFrac) */
  maxHitFrac: 0.9,
  /** 재단이 한 번 맞을 때 재단 최대 체력의 이 비율 */
  altarHit: 0.03,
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
  /** 연속 내려찍기가 끝난 뒤 앞발이 땅에 남는 시간 (페이즈마다 × stayMul) — 이때 앞발을 때림 */
  stayMs: 4500,
  /** 두 앞발이 쓰러지면 머리가 내려와 이 시간 동안 약해짐 (공격 안 함). 끝나면 앞발 체력 가득 */
  weakMs: 8000,
  /** 머리가 따라가는 빠르기 (px/초) */
  followSpeed: 220,

  // ── 공격 (모두 예고가 있고, 가만히 있으면 맞음 · 대시 타이밍이면 피함) ──
  /** 대시가 꼭 필요한 공격(브레스)끼리는 대시 쿨타임 + 이만큼 띄움 (대시 쿨타임 안에 두 번 대시가 필요한 순간은 없음) */
  dashSpareMs: 300,
  /** 대시로 아슬아슬하게 피하면 (대시 무적 중에 공격이 몸에 닿음) */
  dodgeText: "✨ 회피!",
  /** 페이즈: 체력이 below 아래. gap = 공격이 끝나고 다음 공격까지 (ms, 무작위)
   *  together: 브레스와 추적 앞발을 동시에 · rain: 별똥 비가 계속 · rage: 브레스 2줄 X자 · 앞발 양쪽이 다른 사람을 */
  phases: [
    { below: 1, name: "", gap: [1200, 1800] as [number, number], stayMul: 1, together: false, rain: false, rage: false },
    { below: 0.5, name: "💫 별빛이 거세져요!", gap: [900, 1400] as [number, number], stayMul: 0.85, together: true, rain: true, rage: false },
    { below: 0.25, name: "🌠 별빛 용이 분노했어요!", gap: [700, 1100] as [number, number], stayMul: 0.75, together: true, rain: true, rage: true },
  ],
  /** 추적 앞발: 그림자가 trackMs 동안 따라오다 멈춤 → lockMs 노란 원 → 내려찍기. 양발 번갈아 count 번 (페이즈별) */
  paws: {
    name: "추적 앞발", hit: 0.35, build: 400,
    trackMs: 1000, lockMs: 500,
    /** 그림자가 따라오는 빠르기 (px/초, 걷는 사람보다 빠름 — 조금 늦게 따라옴) */
    followSpeed: 360,
    /** 페이즈별 [최소, 최대] 횟수 · 다음 발까지 간격 (ms) */
    count: [[4, 5], [5, 6], [6, 6]] as [number, number][],
    gapMs: [800, 700, 550],
    /** 내려찍는 자리 (걸어서 lockMs 안에 빠져나올 수 있는 크기) */
    radius: 58,
    /** 두 겹 충격파: 걷는 사람보다 느리게 퍼짐 (계속 움직이면 안 맞음) */
    rings: [{ r1: 150, ms: 750 }, { r1: 190, ms: 1050 }] as { r1: number; ms: number }[],
    /** 고리 두께 · 피해 · 고리가 내려찍은 자리에서 떨어져 나와 맞기 시작하는 때 (ms) */
    ringW: 18, ringHit: 0.3, ringHitDelayMs: 200,
    /** 땅 갈라짐 자국: 남는 시간 · 크기 · 밟으면 느려짐 (ms 씩 이어서) */
    crackMs: 4000, crackR: 74, crackSlowMs: 350,
    /** 재단을 노릴 확률 (재단이 살아 있을 때, 그 발만 따라오지 않고 재단에) */
    altarChance: 0.15,
  },
  /** 별빛 브레스: 화면 위 가장자리를 따라 움직이는 용이 굵은 세로 광선으로 바닥을 쓸고 감 (틈 없음 → 대시로 뚫기) */
  breath: {
    name: "별빛 브레스", hit: 0.38, build: 300,
    warnMs: 800,
    /** 광선 굵기 (화면 폭 약 1/3 — 판정은 가운데 width) · 그림 굵기 */
    width: 240, drawWidth: 420,
    /** 쓸고 가는 범위 (사람들 가운데에서 좌우 · 위아래) · 빠르기 (px/초) */
    halfW: 900, halfH: 560, speed: 1500,
    /** 분노: 두 줄이 X자 (세로에서 기운 각도) */
    xDeg: 15,
    /** 쓸고 간 자리 별빛 자국 (화면만) */
    trailMs: 1400,
  },
  /** 별똥 비: 떨어질 자리 동그라미 warnMs 예고 */
  meteor: {
    name: "별똥 비", hit: 0.3, build: 220,
    warnMs: 700, radius: 64,
    /** 한 번에 쏟아지는 수 · 퍼짐 · 건물 · 재단 · 봇을 노리는 수 */
    count: 7, spread: 340, onBuildings: 2,
    /** 페이즈 2부터 계속 깔리는 비: 간격 (ms) · 한 번에 */
    rainEveryMs: [1000, 1500] as [number, number], rainCount: 3,
  },
  /** 별의 포효 (큰 기술): 체력 at 마다 한 번. 고개를 들고 chargeMs 모았다가 화면 전체를 덮는 별빛 파도 (위→아래)
   *  안전한 곳은 작은 원 몇 개뿐 (걸어서 닿는 원 + 대시로만 닿는 원). 파도도 대시 타이밍이면 뚫을 수 있음 */
  roar: {
    name: "별의 포효", hit: 0.4, build: 500,
    at: [0.7, 0.4, 0.1],
    chargeMs: 2000,
    safeR: 72,
    /** at 순서대로 안전한 원 수 */
    safe: [3, 3, 2],
    /** 걸어서 닿는 원 (사람에게서) · 대시로만 닿는 원 (걸어서 chargeMs 로는 안 닿고 대시 하나 더하면 닿음) */
    walkDist: [150, 250] as [number, number],
    dashDist: [470, 520] as [number, number],
    /** 파도: 위아래 범위 · 지나가는 시간 · 띠 높이 */
    halfW: 1000, halfH: 600, waveMs: 900, waveH: 150,
  },

  // ── 60단계: 별가루 (모든 직업이 머리를 때릴 수 있게) ──
  /** 앞발이 내려친 자리(갈라진 땅) · 별똥이 떨어진 자리에 생기는 별가루 덩어리.
   *  누구나 캠 (공격 키) · 채집가는 2배 빠르게 · 2배 많이. 든 채로 머리 아래 빛나는 원 안에서 공격 키 = 던지기 */
  /** 60단계: 별 사냥 노포 (건물 sky_ballista) — 용 머리를 자동으로 겨눔.
   *  별가루를 넣으면(든 채 가까이서 공격 키) 다음 화살이 넣은 만큼 큼. 없으면 약한 기본 화살 */
  ballista: {
    /** 노포 ~ 머리 거리가 이 안이면 쏨 (머리는 모두의 가운데 250px 위 — 화면 위쪽까지) */
    range: 1100,
    cooldownMs: 2500,
    /** 기본 화살: 머리 최대 체력 × */
    baseFrac: 0.002,
    /** 별가루 1개 = 머리 최대 체력 × */
    dustFrac: 0.025,
    /** 넣을 수 있는 거리 (노포 가운데에서) · 한 노포에 최대 */
    loadReach: 80,
    maxLoad: 10,
  },
  dust: {
    /** 남는 시간 (ms) · 한 번에 있을 수 있는 수 (넘으면 오래된 것부터 사라짐) */
    lifeMs: 9000, maxNodes: 24,
    /** 앞발 하나 → 덩어리 수 · 별똥 한 자리마다 생길 확률 */
    perSlam: 1, meteorChance: 0.4,
    /** 캐기: work 번 때리면 yield 개 (채집가는 한 번에 gatherWork 만큼 · gatherYield 배) */
    work: 2, gatherWork: 2, yield: 1, gatherYield: 2,
    /** 덩어리 크기 · 캘 수 있는 거리 (내 몸 가장자리에서) */
    radius: 16, reach: 46,
    /** 한 사람이 들 수 있는 최대 */
    carryMax: 5,
    /** 던지기: 별가루 1개 = 머리 최대 체력의 이 비율 (머리 · 앞발 모두). 가진 것을 한꺼번에 던짐 */
    throwFrac: 0.015,
    /** 머리 아래 빛나는 원: 머리에서 아래로 headUp (= 모두의 가운데) · 반지름 */
    circleR: 150,
    /** 땅에 있는 앞발에 던질 수 있는 거리 (앞발 가장자리에서) */
    pawReach: 110,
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
  // 63단계: 인원별 세기 (혼자 ×1.2 … 4명 ×1.3)
  return Math.round(SKY.baseHp * (1 + SKY.hpPerPlayer * (n - 1)) * mul * diffHpMul * skyGrowth(cycle) * partyBoost(n).hp);
}

/** 피해 배율 (사람 수 · 맵 난이도 피해 배율 · 몇 번째) */
export function skyDamageMul(players: number, diffDmgMul: number, cycle: number): number {
  return (players > 1 ? SKY.dmgMul.team : SKY.dmgMul.solo) * diffDmgMul * skyGrowth(cycle) * partyBoost(players).dmg;
}

/** 사람 · 봇이 한 번 맞을 때 최대 체력의 비율 (맵 난이도 피해 배율 · 몇 번째) */
export function skyHitFrac(base: number, diffDmgMul: number, cycle: number): number {
  return Math.min(SKY.maxHitFrac, base * diffDmgMul * skyGrowth(cycle));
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

// ───────────────────────── 62단계: 우주 차원 (별빛 용과 싸우는 곳) ─────────────────────────
// - 여우신사 도발 → 모두가 소용돌이에 빨려 들어감 → 마을(맵) 오른쪽 바깥 멀리 있는 별과 성운의 둥근 무대로
// - 차원에 있는 동안 마을은 멈춤 (몹 · 습격 · 배고픔 · 건설 · 날짜 · 밤 시간)
// - 이기면 소용돌이로 원래 자리에 돌아가 무한 생존이 이어짐 · 모두 쓰러지면 판이 끝남 (그때까지 쌓인 무한 점수는 받음)
// - 별가루 · 별 사냥 노포는 차원에서도 똑같이 (노포는 무대 위에 지음)

/** dim 단계: 0 없음 · 1 빨려 들어가는 중 · 2 차원에서 싸움 · 3 돌아가는 중 */
export type SkyDimStage = 0 | 1 | 2 | 3;

export const SKY_DIM = {
  /** 무대 가운데: 맵 오른쪽 끝에서 이만큼 바깥 (마을이 화면에 절대 안 보이게) · 무대 반지름 */
  gap: 3000,
  radius: 1000,
  /** 빨려 들어감 · 돌아감 (ms) · 부드러운 화면이면 화면만 짧게 */
  swirlInMs: 3200,
  swirlOutMs: 3200,
  softSwirlMs: 1400,
  /** 들어가자마자: 사람들이 가운데에서 이만큼 둥글게 */
  spawnR: 220,
  /** 돌아오면 원래 자리에서 잠깐 무적 (ms) */
  backSafeMs: 3000,
  /** 졌을 때 결과 화면 */
  lostText: "별빛 용에게 쓰러짐",
  /** 두 번째 승리부터: 환생 포인트 × */
  repeatMul: 2.5,
  /** 첫 승리 보상 (영구 · 서버 저장) */
  cloakName: "별빛 망토",
  petName: "아기 별빛 용",
  firstText: "🎁 첫 승리 보상: 🧣 별빛 망토 · 🐉 아기 별빛 용 (영원히 내 것)",
} as const;

/** 우주 차원 무대 가운데 (생존 맵 크기 mapPx 기준) */
export function skyDimCenter(mapPx: number): { x: number; y: number; r: number } {
  return { x: mapPx + SKY_DIM.gap, y: Math.round(mapPx / 2), r: SKY_DIM.radius };
}

/** 이긴 보상 — 두 번째 승리부터 크게 (그 사람이 처음 이긴 게 아니면 × repeatMul) */
export function skyDimReward(diffMul: number, cycle: number, first: boolean): number {
  const base = skyReward(diffMul, cycle);
  return first ? base : Math.round(base * SKY_DIM.repeatMul);
}
