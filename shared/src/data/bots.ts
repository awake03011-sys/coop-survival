/**
 * 29단계: 도우미 봇 (29-2단계: 환생 상점에서 사야 나오고, 판 후반에 도착)
 * - 봇 수 = min(사람들이 산 봇 수의 합, 4 - 접속한 사람 수)
 * - "환생 능력 끄고 시작" 방에는 봇이 없음
 * - 역할은 사람이 맡지 않은 역할부터: 건축봇(건축가 없으면) → 채집봇(채집가 없으면) → 호위봇(전사·사냥꾼 없으면)
 * - 생존·모험 모두. 난이도 계산 인원수에는 넣지 않음
 * 수치는 여기서 조정합니다.
 */

export type BotRole = "builder" | "gatherer" | "guard";

export interface BotRoleDef {
  /** 이름표 ("⚙️ 건축봇") */
  name: string;
  /** 그림에 쓰는 직업 (직업 스프라이트를 작게) */
  cls: string;
  /** 파티 목록 아이콘 */
  icon: string;
}

export const BOT_ROLES: Record<BotRole, BotRoleDef> = {
  builder: { name: "건축봇", cls: "builder", icon: "🔨" },
  gatherer: { name: "채집봇", cls: "gatherer", icon: "🌿" },
  guard: { name: "호위봇", cls: "warrior", icon: "🛡️" },
};

/** 역할을 채우는 순서 (사람이 맡은 역할은 뒤로) */
export const BOT_ROLE_ORDER: BotRole[] = ["builder", "gatherer", "guard"];

export const BOTS = {
  /** 팀 인원 (사람 + 봇) */
  teamSize: 4,
  /** 서버 AI 판단 간격 (ms) */
  thinkMs: 250,
  /** 쓰러지면 본진에서 부활까지 (ms) */
  respawnMs: 30_000,
  /** 직업 그림 크기 배율 */
  scale: 0.8,
  /** 이동 속도 (px/초) */
  speed: 165,
  /** 체력: 기본 + 레벨마다 */
  hp: { base: 90, perLv: 12 },
  /** 공격 피해: 기본 + 레벨마다 (호위봇은 ×guardMul) */
  damage: { base: 7, perLv: 1.5, guardMul: 1.6 },
  /** 공격·채집 간격 (ms) */
  attackMs: 650,
  /** 공격이 닿는 거리 (몸 가장자리 사이, px) */
  reach: 30,
  /** 1초마다 체력 회복 (최대 체력 비율) */
  regenFrac: 0.01,

  // ── 채집봇 ──
  /** 한 번에 들고 다니는 양 (가득 차면 본진 창고로) */
  carryMax: 20,
  /** 채집할 자원을 찾는 범위 (본진에서, px) */
  gatherRange: 1400,
  /** 이 거리 안에 몬스터가 오면 도망 (px) */
  fleeRadius: 170,
  /** 도망은 이 시간 동안 (ms) */
  fleeMs: 2500,

  // ── 건축봇 ──
  /** 지을 자리까지 이 거리 안이면 짓기 (px) */
  buildReach: 32 * 3,
  /** 막힌 자리는 이 시간 뒤 다시 시도 (ms) */
  retryMs: 20_000,
  /** 수리: 한 번에 + / 목재 비용 (수리할 게 없거나 목재가 없으면 건너뜀) */
  repair: { amount: 25, woodCost: 1, below: 0.8 },
  /** 본진에서 이 거리 안의 건물만 고침 (px) */
  repairRange: 32 * 18,

  // ── 호위봇 ──
  /** 사람과 이만큼 떨어지면 따라감 (px) */
  /** 먹이를 든 사람이 이 거리 안에 있으면 길들일 수 있는 몬스터는 봇이 양보 */
  tameYield: 140,
  /** 호위봇: 이 거리 안에 다른 사람이 없으면 "혼자 다니는 사람" */
  loneRadius: 450,
  followDist: 90,
  /** 이 거리 안 몬스터와 싸움 (px) */
  engage: 260,
  /** 밤에는 본진 이 거리 안에서 지킴 (px) */
  defendRadius: 32 * 10,

  // ── 29-2단계: 건축봇 판단 ──
  /** 이 체력 비율 이하인 방어 건물은 긴급 수리 */
  urgentBelow: 0.3,
  /** 이 시간 안에 맞은 방어 건물도 "공격받는 중" (ms) */
  urgentHitMs: 5000,
  /** 생존 모드: 밤이 이만큼 남으면 방어 건물 수리·업그레이드 (ms) */
  nightPrepMs: 60_000,
  /** 밤 대비 수리는 이 체력 비율 아래면 */
  prepBelow: 0.95,
  /** 자원 보존 비율 기본값 (%) · 최대 (%) */
  reserveDefault: 30,
  reserveMax: 80,
  /** 업그레이드·합치기·수리를 살피는 범위 (본진에서, px) */
  careRange: 32 * 22,

  // ── 30단계: 막힌 자리 정리 ──
  /** 철거 전에 말풍선을 보여 주는 시간 (ms) */
  clearWarnMs: 900,
} as const;

/** 30단계: 건축봇이 절대 철거하지 않는 본진 핵심 건물 */
export const BOT_NO_CLEAR = ["workbench", "furnace", "blacksmith"];

/**
 * 29-2단계: 환생 상점 "도우미 봇" — n번째 봇 가격 (환생 포인트).
 * 한 판 보상이 보통 40~50 포인트라서: 첫 봇 ≈ 환생 2~3번, 세 대 합계(450) ≈ 환생 10번쯤.
 */
export const BOT_SHOP_PRICES = [100, 150, 200] as const;
export const BOT_SHOP_MAX = BOT_SHOP_PRICES.length;

/** 이미 owned 개를 가졌을 때 다음 봇 가격 (다 샀으면 null) */
export function nextBotPrice(owned: number): number | null {
  return owned >= 0 && owned < BOT_SHOP_MAX ? BOT_SHOP_PRICES[owned] : null;
}

/** 29-2단계: 봇이 도착하는 때 */
export const BOT_ARRIVAL = {
  /** 생존: 이 날 아침부터 */
  survivalDay: 6,
  /** 모험: 이 단계 건물이 열리면 (화로 = 3단계) */
  advTierKind: "furnace",
  advTierName: "본진 3단계 (화로 완성)",
  /** 또는 팀 최고 레벨이 이만큼 */
  advLevel: 10,
} as const;

/** 잠겨 있을 때 보여 줄 조건 글 */
export function botArrivalText(mode: string): string {
  return mode === "adventure"
    ? `${BOT_ARRIVAL.advTierName} 또는 팀 최고 레벨 ${BOT_ARRIVAL.advLevel}이 되면 도착해요`
    : `${BOT_ARRIVAL.survivalDay}일차 아침에 도착해요`;
}

/** 건축봇이 업그레이드할 순서: 0 포탑·성벽 → 1 본진(단계 건물) → 2 생산 → 3 나머지 */
export const BOT_TURRETS = ["arrow_turret", "cannon_turret", "flame_turret", "frost_turret", "magic_turret"];
export const BOT_CORE = ["workbench", "furnace", "blacksmith"];
export function botUpgradeRank(kind: string, category: string): number {
  if (BOT_TURRETS.includes(kind) || category === "defense") return 0;
  if (BOT_CORE.includes(kind)) return 1;
  if (category === "production") return 2;
  return 3;
}

/** 방어 건물 (긴급 수리·밤 대비 대상): 벽·문 + 함정·포탑 */
export function isBotDefense(category: string): boolean {
  return category === "defense" || category === "trap";
}

/** 업그레이드 이름 ("포탑" / "성벽" / 건물 이름) */
export function botUpgradeLabel(kind: string, category: string, name: string): string {
  if (BOT_TURRETS.includes(kind)) return "포탑";
  if (category === "defense") return "성벽";
  return name;
}

/** 봇 레벨 = 팀(사람) 평균 레벨 (반올림, 최소 1) */
export function botLevel(humanLevels: number[]): number {
  if (humanLevels.length === 0) return 1;
  return Math.max(1, Math.round(humanLevels.reduce((a, b) => a + b, 0) / humanLevels.length));
}

export function botMaxHp(lv: number): number {
  return Math.round(BOTS.hp.base + BOTS.hp.perLv * (lv - 1));
}

export function botDamage(lv: number, role: BotRole): number {
  return Math.round((BOTS.damage.base + BOTS.damage.perLv * (lv - 1)) * (role === "guard" ? BOTS.damage.guardMul : 1));
}

/**
 * 봇 역할 목록: 사람 직업들을 보고, 사람이 맡지 않은 역할부터.
 * 봇이 셋보다 많지 않으므로, 모자라면 나머지 역할을 차례로 (사람이 맡은 역할도) 채움.
 */
export function botRolesFor(humanClasses: string[], cap: number = BOTS.teamSize): BotRole[] {
  const n = Math.max(0, Math.min(cap, BOTS.teamSize - humanClasses.length));
  const has = (c: string[]) => humanClasses.some((h) => c.includes(h));
  const missing: BotRole[] = [];
  if (!has(["builder"])) missing.push("builder");
  if (!has(["gatherer"])) missing.push("gatherer");
  if (!has(["warrior", "hunter"])) missing.push("guard");
  const rest = BOT_ROLE_ORDER.filter((r) => !missing.includes(r));
  const order = [...missing, ...rest];
  const out: BotRole[] = [];
  for (let i = 0; i < n; i++) out.push(order[i % order.length]);
  return out;
}

/** 29-2단계: 팀 봇 수 = min(산 봇 수의 합, 4 - 사람 수) */
export function teamBotCount(ownedSum: number, humans: number): number {
  return Math.max(0, Math.min(ownedSum, BOTS.teamSize - humans));
}

/** 고른 역할 (앞에서부터) + 모자라면 자동 역할로 채움 */
export function pickBotRoles(chosen: BotRole[], auto: BotRole[], n: number): BotRole[] {
  const out: BotRole[] = [];
  for (let i = 0; i < n; i++) out.push(chosen[i] ?? auto[i] ?? BOT_ROLE_ORDER[i % BOT_ROLE_ORDER.length]);
  return out;
}

export function isBotRole(v: unknown): v is BotRole {
  return v === "builder" || v === "gatherer" || v === "guard";
}
