// ───────────────────────── 26단계: 더 몰아치게 ─────────────────────────
// 몰이 이벤트 (사방에서 30초) · 정예 특성 (디아블로식) · 연속 처치 콤보 · 필드 이벤트 (별똥별 · 저주받은 상자).
// 모험 모드 위주, 생존에는 몰이 · 정예 특성 · 콤보 · 저주받은 상자를 낮에. 수치는 모두 여기서.

type Diff = "easy" | "normal" | "hard" | "nightmare" | "hell";

// ── 정예 특성 ──
export type AffixKey = "fast" | "explode" | "split" | "shield" | "vamp" | "frost";

export interface AffixDef {
  /** 이름표에 붙는 말 (예: "빠른 · 폭발하는 늑대") */
  name: string;
  icon: string;
  /** 이름표 글자색 */
  color: string;
  desc: string;
}

// prettier-ignore
export const AFFIXES: Record<AffixKey, AffixDef> = {
  fast:    { name: "빠른",     icon: "💨", color: "#8fe3ff", desc: "이동 +45% · 공격 간격 -20%" },
  explode: { name: "폭발하는", icon: "💥", color: "#ff8a3d", desc: "쓰러지면 잠깐 뒤 둘레가 터져요 (빨간 원에서 벗어나요)" },
  split:   { name: "분신하는", icon: "👥", color: "#d9a6ff", desc: "체력이 절반이 되면 분신 둘이 튀어나와요" },
  shield:  { name: "보호막",   icon: "🛡️", color: "#9ad0ff", desc: "몇 초마다 보호막 (그동안 피해 80% 막음)" },
  vamp:    { name: "흡혈",     icon: "🦇", color: "#ff5a6e", desc: "때릴 때마다 체력을 빨아 회복해요" },
  frost:   { name: "얼리는",   icon: "❄️", color: "#bfe8ff", desc: "맞으면 한동안 느려져요" },
};
export const AFFIX_KEYS = Object.keys(AFFIXES) as AffixKey[];

export const AFFIX = {
  fast: { speedMul: 1.45, cooldownMul: 0.8 },
  explode: { delayMs: 800, radius: 90, damageMul: 2.2, minDamage: 18 },
  split: { atFrac: 0.5, count: 2, hpFrac: 0.3 },
  /** 보호막: everyMs 마다 onMs 동안 켜짐 · 그동안 받는 피해 × takeMul */
  shield: { everyMs: 6500, onMs: 2600, takeMul: 0.2 },
  /** 흡혈: 한 대 칠 때마다 최대 체력 × healFrac */
  vamp: { healFrac: 0.07 },
  frost: { chillMs: 1500 },
  /** 생존: 이 날부터 특성 2개 · 3개 */
  survivalDay2: 5,
  survivalDay3: 10,
  /** 모험: 위험도가 이만큼 넘으면 특성 2개 · 3개 (마을에서 멀수록 많이) */
  advDanger2: 0.3,
  advDanger3: 0.6,
} as const;

/** 모험: 위험도(0~1) → 특성 개수 1~3 */
export function affixCountAdv(danger: number): number {
  return danger >= AFFIX.advDanger3 ? 3 : danger >= AFFIX.advDanger2 ? 2 : 1;
}

/** 생존: 날짜 → 특성 개수 1~3 */
export function affixCountSurvival(day: number): number {
  return day >= AFFIX.survivalDay3 ? 3 : day >= AFFIX.survivalDay2 ? 2 : 1;
}

/** 특성 n 개 고르기 (겹치지 않게). ranged: 원거리 몹 (분신은 근접만 어울림 — 그래도 허용) */
export function rollAffixes(n: number, rand: () => number = Math.random): AffixKey[] {
  const pool = [...AFFIX_KEYS];
  const out: AffixKey[] = [];
  while (out.length < n && pool.length > 0) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return out;
}

/** "fast,explode" → ["fast","explode"] (모르는 건 버림) */
export function parseAffixes(s: string): AffixKey[] {
  if (!s) return [];
  return s.split(",").filter((k): k is AffixKey => k in AFFIXES);
}

/** 이름표: "빠른 · 폭발하는" */
export function affixLabel(keys: AffixKey[]): string {
  return keys.map((k) => AFFIXES[k].name).join(" · ");
}

// ── 연속 처치 콤보 ──
export const COMBO = {
  /** 이 시간 안에 다음 처치를 하면 콤보 이어짐 */
  windowMs: 3000,
  /** 콤보 n 일 때 처치 경험치 보너스 = min(maxBonus, (n-1) × perKill) */
  perKill: 0.04,
  maxBonus: 1.5,
  /** 이 콤보부터 화면에 숫자 */
  showFrom: 3,
  /** 큰 콤보: 화면 연출 + 보너스 코인(모험)·자원(생존) + 경험치 */
  milestones: [10, 25, 50, 100, 200] as readonly number[],
  milestoneCoins: [20, 60, 150, 400, 900] as readonly number[],
  milestoneXp: [40, 120, 300, 700, 1500] as readonly number[],
  /** 생존: 큰 콤보 때 목재·돌 */
  milestoneRes: [15, 40, 90, 200, 400] as readonly number[],
} as const;

/** 콤보 n → 처치 경험치 보너스 비율 (0 = 없음) */
export function comboBonus(n: number): number {
  return Math.min(COMBO.maxBonus, Math.max(0, n - 1) * COMBO.perKill);
}

// ── 몰이 이벤트 ──
export const SWARM = {
  /** 경고 뒤 시작까지 */
  warnMs: 5000,
  /** 몰려오는 시간 */
  durationMs: 30_000,
  /** 이 간격마다 한 무리 (사방 중 한 곳) */
  burstEveryMs: 1100,
  /** 한 무리 마리 수 (난이도) */
  burst: { easy: 2, normal: 3, hard: 4, nightmare: 5, hell: 5 } as Record<Diff, number>,
  /** 몰이 몬스터가 한꺼번에 살아 있을 수 있는 최대 (렉 방지) */
  maxAlive: { easy: 30, normal: 40, hard: 50, nightmare: 60, hell: 60 } as Record<Diff, number>,
  /** 나오는 거리 (px, 화면 밖) */
  spawnMin: 620,
  spawnMax: 760,
  /** 정예 비율 (지역 정예 확률에 더함) */
  eliteBonus: 0.06,
  /** 모험: 들판에 있으면 이 간격으로 (난이도마다 나눔) */
  advEveryMs: 7 * 60_000,
  advFirstMs: 4 * 60_000,
  advEveryDiv: { easy: 0.7, normal: 1, hard: 1.3, nightmare: 1.6, hell: 1.9 } as Record<Diff, number>,
  /** 모험: 마을에서 이만큼(위험도) 넘게 나가 있어야 */
  advMinDanger: 0.1,
  /** 생존: 이 날부터 낮에 하루 한 번 (어려움·악몽은 두 번).
   *  34단계: 생존의 낮 몰이는 없앰 (survivalDay: false) — 그만큼 밤 웨이브를 늘림 (difficulty.ts NIGHT_SWARM_BONUS) */
  survivalDay: false,
  survivalFromDay: 2,
  /** 생존: 낮이 이만큼 지난 뒤 · 남은 낮이 이만큼 있어야 */
  survivalAfterFrac: 0.25,
  survivalMinLeftMs: 45_000,
  /** 끝까지 버티면 보물상자 · 버틴 사람이 이 반경 안에 있어야 (모두 멀리 도망가면 실패) */
  holdRadius: 1400,
} as const;

// ── 필드 이벤트 (모험) ──
export const METEOR = {
  /** 들판에서 이 간격마다 (난이도 나눔은 SWARM.advEveryDiv 공유) */
  everyMs: 6 * 60_000,
  firstMs: 2.5 * 60_000,
  /** 떨어지는 곳: 플레이어에게서 이만큼 */
  distMin: 700,
  distMax: 1300,
  /** 예고 뒤 떨어짐 · 떨어진 곳 피해 반경 */
  fallMs: 6000,
  radius: 110,
  hitFrac: 0.3,
  /** 몰려드는 몬스터 수 (지역 배율) · 정예 확률 */
  guards: 8,
  guardsPerRegion: 2,
  eliteChance: 0.25,
  /** 열지 않으면 사라짐 */
  lifeMs: 5 * 60_000,
} as const;

/**
 * 55단계: 미스터리 상자 (저주받은 상자 대신) — 가까이 가면 열림.
 * mobChance 확률로 몬스터 무리, 아니면 자원 조금 (LOOT.kinds.mystery) · jackpotChance 확률로 모든 자원이 창고 한도까지 가득 (큰 축하)
 */
export const MYSTERY = {
  /** 모험: 들판에서 이 간격마다 근처에 하나 (최대 maxAlive 개 동시) */
  everyMs: 5 * 60_000,
  firstMs: 3 * 60_000,
  distMin: 500,
  distMax: 900,
  maxAlive: 2,
  lifeMs: 6 * 60_000,
  /** 생존: 이 날부터 낮에 하루 한 번 (맵 가운데에서 25~45칸) */
  survivalFromDay: 2,
  survivalMinTiles: 25,
  survivalMaxTiles: 45,
  /** 몬스터가 나올 확률 (30~40%) · 마리 수 (+지역) · 정예 확률 */
  mobChance: 0.35,
  mobs: 6,
  mobsPerRegion: 2,
  eliteChance: 0.15,
  /** 대박: 모든 자원 창고 한도까지 (1%) */
  jackpotChance: 0.01,
} as const;

/** 보물상자 (몰이 · 별똥별 · 미스터리 상자) 보상 */
export const LOOT = {
  /** 이만큼 가까이 가면 열림 */
  openRadius: 46,
  /** 열지 않으면 사라짐 */
  lifeMs: 4 * 60_000,
  // prettier-ignore
  kinds: {
    swarm:  { name: "몰이 보물상자", coins: 40,  coinsPerRegion: 50,  xp: 60,  xpPerRegion: 40,  items: 1, rebirth: 0, res: 40 },
    meteor: { name: "별똥별 조각",   coins: 30,  coinsPerRegion: 45,  xp: 50,  xpPerRegion: 35,  items: 1, rebirth: 0, res: 30 },
    mystery: { name: "미스터리 상자", coins: 35, coinsPerRegion: 40, xp: 40, xpPerRegion: 30, items: 1, rebirth: 0, res: 45 },
  },
  /** 보상 물건 (랜덤) */
  items: ["potion_heal", "potion_speed", "potion_power", "pet_cookie", "pet_jelly", "teleport_scroll", "deco_box"] as readonly string[],
} as const;
export type LootKind = keyof typeof LOOT.kinds;
