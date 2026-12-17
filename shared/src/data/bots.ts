/**
 * 29단계: 도우미 봇 (29-2단계: 환생 상점에서 사야 나오고, 판 후반에 도착)
 * - 봇 수 = min(사람들이 산 봇 수의 합, 4 - 접속한 사람 수)
 * - 38단계: 🦄 유니콘은 개인 봇(자기가 산 봇, 최대 3개)과 팀 봇을 둘 다 받음
 *          팀 봇 수 = min(모든 사람이 산 봇 합(유니콘 포함), 4 - 사람 수) · 혼자 유니콘 봇 3 → 개인 3 + 팀 3 = 6
 *          개인 봇은 주인이 있음 (이름표 "🦄 주인의 봇", 호위·화살봇은 주인을 따라다님, 건축·채집봇은 기지에서 일함)
 *          렉이 생기지 않게 한 방의 전체 봇 수는 BOTS.roomMax 까지 (개인 봇 먼저)
 * - "환생 능력 끄고 시작" 방에는 봇이 없음
 * - 역할은 사람이 맡지 않은 역할부터: 건축봇(건축가 없으면) → 채집봇(채집가 없으면) → 전투(36단계: 전사 있으면 화살봇, 사냥꾼 있으면 호위봇, 둘 다 없으면 호위봇 → 화살봇)
 * - 생존·모험 모두. 난이도 계산 인원수에는 넣지 않음
 * 수치는 여기서 조정합니다.
 */

export type BotRole = "builder" | "gatherer" | "guard" | "archer";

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
  // 36단계: 원거리 봇 (사냥꾼 모습)
  archer: { name: "화살봇", cls: "hunter", icon: "🏹" },
};

/** 역할을 채우는 순서 (사람이 맡은 역할은 뒤로) */
export const BOT_ROLE_ORDER: BotRole[] = ["builder", "gatherer", "guard", "archer"];

/** 34단계: 건물을 통과해서 다니는 봇 역할 (건축봇만). 나무·돌·맵 가장자리는 그대로 막힘 */
export const BOT_PASS_ROLES: readonly string[] = ["builder"];
/** 건물과 겹쳐 있는 동안 봇 그림 불투명도 (0.4 = 60% 투명) */
export const BOT_PASS_ALPHA = 0.4;

export const BOTS = {
  /** 팀 인원 (사람 + 봇) */
  teamSize: 4,
  /** 37단계: 한 방의 전체 봇 수 상한 (유니콘 개인 봇 포함, 렉 방지) */
  roomMax: 8,
  /** 38단계: 유니콘 개인 봇 역할 (산 봇 수만큼 앞에서부터) — 전투봇은 주인을 따라다님 */
  personalRoles: ["guard", "archer", "gatherer"] as BotRole[],
  /** 서버 AI 판단 간격 (ms) */
  thinkMs: 250,
  /** 쓰러지면 본진에서 부활까지 (ms) */
  respawnMs: 30_000,
  /** 직업 그림 크기 배율 */
  scale: 0.8,
  /** 이동 속도 (px/초) */
  speed: 165,
  /** 체력: 기본 + 레벨마다 (36단계: 호위봇은 ×guardMul) */
  hp: { base: 90, perLv: 12, guardMul: 3 },
  /** 공격 피해: 기본 + 레벨마다 (호위봇은 ×guardMul) */
  damage: { base: 7, perLv: 1.5, guardMul: 1.6 },
  /** 공격·채집 간격 (ms) */
  attackMs: 650,
  /** 공격이 닿는 거리 (몸 가장자리 사이, px) */
  reach: 30,
  /** 1초마다 체력 회복 (최대 체력 비율) */
  regenFrac: 0.01,

  // ── 채집봇 ──
  /** 한 번에 들고 다니는 양 (가득 차면 창고로) · 36단계: 20 → 60 (3배) */
  carryMax: 60,
  /** 36단계: 채집 간격 (ms) · 650 → 217 (3배 빠르게) */
  gatherMs: 217,
  /** 36단계: 한 번 캘 때 얻는 양 배수 (사람 채집가보다 걷는 시간이 길어서 보정) · 측정: e2e/t36g (목표: 혼자 할 때 사람 채집가의 70~80%) */
  gatherAmountMul: 1.6,
  /** 36단계: 창고(본진)까지 이보다 멀면 가까운 저장 건물에 내려놓음 (px) */
  farDrop: 32 * 12,
  /** 37단계: 이만큼(ms) 제자리에 막혀 있으면 건물 통과 (건물 때문일 때만) · 나무·돌·맵 끝 때문이면 다른 자원으로 */
  ghostAfterMs: 1500,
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
  /**
   * 58단계: 건축봇 나눠 짓기 — 한 봇이 맡은(예약한) 짓기 자리·수리 건물은 다른 봇이 고르지 않음.
   * staleMs: 이만큼 진척(가까워짐·짓기·수리)이 없으면 예약 풀기 · skipMs: 예약이 풀린 봇은 그 일을 이만큼 안 고름
   * spreadPx: 다른 봇이 맡은 자리에서 이 거리 안이면 덜 고름(흩어지게) · window: 배치도에서 순서대로 앞의 몇 칸 중에서 고름
   * orderPx: 배치도 순서가 한 칸 뒤일 때마다 이만큼 먼 것으로 침 (순서를 대체로 지킴)
   */
  claim: { staleMs: 20_000, skipMs: 10_000, spreadPx: 32 * 5, spreadCost: 32 * 20, window: 6, orderPx: 48 },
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
  /** 36단계 호위봇: 방어력 (받는 피해에서 빼는 값) · 받는 피해 배율 (0.6 = 40% 감소) */
  guardArmor: 4,
  guardDamageTakenMul: 0.6,
  /** 36단계 호위봇 도발: 이 거리 안 몬스터는 호위봇을 먼저 노림 (보스는 bossChance 확률, 끝판왕은 제외) */
  taunt: { radius: 200, bossChance: 0.5, rollMs: 4000 },
  /** 36단계 호위봇: 밤에 본진에서 바깥쪽(몬스터가 오는 쪽)으로 이만큼 앞에 섬 (px) */
  guardFront: 32 * 5,

  // ── 36단계: 화살봇 (사냥꾼 활: 사거리 300, 피해 10) ──
  archer: {
    /** 피해 = 사냥꾼 활 피해 × 2.5 (레벨에 따라 조금씩 오름) */
    damageMul: 2.5,
    /** 사거리 (px) · 쏘는 간격 (ms) */
    range: 420,
    attackMs: 420,
    /** 몬스터가 이보다 가까우면 뒤로 물러남 (px) */
    retreat: 150,
    /** 호위봇 뒤 이만큼 (px) */
    behindGuard: 70,
    /** 밤: 본진에서 이만큼 안쪽 (성벽 안, px) */
    nightRadius: 32 * 4,
    /** 화살 속도 (px/초) */
    speed: 640,
  },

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

/** 33단계: 봇은 판을 시작할 때부터 함께해요 (예전 29-2단계의 생존 6일차 · 모험 화로/레벨 10 조건은 없앰) */
export const BOT_LOCK_HINT = "환생 상점에서 도우미 봇을 구입하세요";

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

export function botMaxHp(lv: number, role?: BotRole): number {
  return Math.round((BOTS.hp.base + BOTS.hp.perLv * (lv - 1)) * (role === "guard" ? BOTS.hp.guardMul : 1));
}

/** 36단계: 화살봇 피해의 기준 (사냥꾼 활 피해) */
export const ARCHER_BOT_BASE = 10;

export function botDamage(lv: number, role: BotRole): number {
  if (role === "archer") return Math.round(ARCHER_BOT_BASE * BOTS.archer.damageMul * (1 + 0.06 * (lv - 1)));
  return Math.round((BOTS.damage.base + BOTS.damage.perLv * (lv - 1)) * (role === "guard" ? BOTS.damage.guardMul : 1));
}

/** 36단계: 호위봇이 받는 피해 (방어력 빼고 × 배율, 최소 1) */
export function guardBotDamageTaken(amount: number): number {
  return Math.max(1, Math.round(Math.max(1, amount - BOTS.guardArmor) * BOTS.guardDamageTakenMul));
}

/**
 * 봇 역할 목록: 사람 직업들을 보고, 사람이 맡지 않은 역할부터.
 * 봇이 셋보다 많지 않으므로, 모자라면 나머지 역할을 차례로 (사람이 맡은 역할도) 채움.
 */
export function botRolesFor(humanClasses: string[], cap: number = BOTS.teamSize, overTeam = false): BotRole[] {
  // 37단계: overTeam = 유니콘이 데려온 봇처럼 "4 - 사람 수" 한도 밖이어도 cap 개를 모두 만든다
  const n = Math.max(0, overTeam ? cap : Math.min(cap, BOTS.teamSize - humanClasses.length));
  const has = (c: string[]) => humanClasses.some((h) => c.includes(h));
  const missing: BotRole[] = [];
  if (!has(["builder"])) missing.push("builder");
  if (!has(["gatherer"])) missing.push("gatherer");
  // 36단계: 전투 — 사람 중 전사가 있으면 화살봇, 사냥꾼이 있으면 호위봇, 둘 다 없으면 호위봇 먼저 (그다음 화살봇)
  const war = has(["warrior"]);
  const hun = has(["hunter"]);
  if (war && !hun) missing.push("archer");
  else if (hun && !war) missing.push("guard");
  else if (!war && !hun) missing.push("guard", "archer");
  const rest = BOT_ROLE_ORDER.filter((r) => !missing.includes(r));
  const order = [...missing, ...rest];
  const out: BotRole[] = [];
  for (let i = 0; i < n; i++) out.push(order[i % order.length]);
  return out;
}

/** 29-2단계: 팀 봇 수 = min(모든 사람이 산 봇 수의 합, 4 - 사람 수) */
export function teamBotCount(ownedSum: number, humans: number): number {
  return Math.max(0, Math.min(ownedSum, BOTS.teamSize - humans));
}

/**
 * 38단계: 한 방의 봇 계획 = 팀 봇 + 유니콘마다 개인 봇
 *   ownedSum     = 모든 사람(유니콘 포함)이 산 봇 수의 합 → 팀 봇 수 (지금 규칙)
 *   unicornOwned = 유니콘마다 산 봇 수 → 그 유니콘의 개인 봇 (각자 최대 3)
 *   전체는 BOTS.roomMax 까지: 개인 봇을 먼저 채우고 남는 만큼 팀 봇
 */
export function botPlan(ownedSum: number, humans: number, unicornOwned: readonly number[] = [], butlers = 0): { team: number; personal: number[]; total: number; butlers: number } {
  let left = BOTS.roomMax;
  // 43-2단계: 여우신사 집사 봇이 가장 먼저 (방 전체 상한에 포함)
  const bt = Math.min(left, Math.max(0, Math.floor(butlers) || 0));
  left -= bt;
  const personal = unicornOwned.map((n) => {
    const k = Math.min(left, Math.max(0, Math.min(Math.floor(n) || 0, BOT_SHOP_MAX)));
    left -= k;
    return k;
  });
  const team = Math.min(left, teamBotCount(ownedSum, humans));
  return { team, personal, total: bt + team + personal.reduce((s, k) => s + k, 0), butlers: bt };
}

/** 38단계: 개인 봇 이름표 */
export function personalBotName(ownerName: string): string {
  return `🦄 ${ownerName || "유니콘"}의 봇`;
}

/** 고른 역할 (앞에서부터) + 모자라면 자동 역할로 채움 */
export function pickBotRoles(chosen: BotRole[], auto: BotRole[], n: number): BotRole[] {
  const out: BotRole[] = [];
  for (let i = 0; i < n; i++) out.push(chosen[i] ?? auto[i] ?? BOT_ROLE_ORDER[i % BOT_ROLE_ORDER.length]);
  return out;
}

export function isBotRole(v: unknown): v is BotRole {
  return v === "builder" || v === "gatherer" || v === "guard" || v === "archer";
}
