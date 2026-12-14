/**
 * 29단계: 도우미 봇
 * - 봇 수 = 4 - (접속한 사람 수), 최소 0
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
} as const;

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
export function botRolesFor(humanClasses: string[]): BotRole[] {
  const n = Math.max(0, BOTS.teamSize - humanClasses.length);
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
