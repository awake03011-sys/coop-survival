// ───────────────────────── 직업 데이터 ─────────────────────────
// 직업은 판마다 고를 수 있고, 같은 직업을 여러 명이 골라도 된다.
// 환생 능력치는 직업과 별개로 그 위에 공통 적용된다.

export type ClassId = "warrior" | "hunter" | "builder" | "gatherer" | "unicorn" | "moonbunny" | "boxcat" | "painter" | "gentfox";
export type SkillId = "whirlwind" | "volley" | "mass_repair" | "heal_aura" | "star_rain" | "thorn_roar" | "moon_jump" | "paw_stomp" | "paper_tilt" | "paint_summon" | "inspire" | "gent_grace" | "sparkle_wave" | "tteok_party" | "surprise_box" | "tea_time" | "masterpiece_drop"
  // 61단계: 모든 직업 스킬 2개 + 궁극기
  | "rainbow_rush" | "sparkle_shield" | "shield_wall" | "master_touch" | "wind_step" | "bounty_hands" | "arrow_rain" | "sky_hunt" | "giant_rage";

export interface SkillDef {
  id: SkillId;
  name: string;
  /** 61단계: 쿨타임 대신 "채집 게이지" — 자원을 이만큼 캐면 다시 쓸 수 있음 (채집가 풍요의 손) */
  gauge?: number;
  icon: string;
  description: string;
  cooldownMs: number;
  /** 효과 범위 (px) */
  radius?: number;
  damage?: number;
  heal?: number;
  /** 건물 최대 체력 대비 수리 비율 */
  repairRatio?: number;
  /** 화살 세례: 화살 수 / 퍼지는 각도 / 사거리 */
  arrows?: number;
  spreadDeg?: number;
  range?: number;
  /** 별똥별 비: 기절 시간 / 팀 창고에 모든 자원 이만큼씩 추가 */
  stunMs?: number;
  grantEach?: number;
  /** 36단계 가시 함성: 도발 시간 · 그동안 받는 피해 배율 · 보스가 끌려오는 시간 (ms) */
  durationMs?: number;
  takenMul?: number;
  bossMs?: number;
  /** 39단계 보름달 점프: 순간이동 거리(px) · 재우는 시간 · 보스는 이만큼만 (끝판왕은 안 잠) */
  jump?: number;
  sleepMs?: number;
  bossSleepMs?: number;
  /** 41단계 차원 발 내려찍기: 고를 수 있는 거리(px) · 그림자가 커지는 시간(ms) · 보스 기절 시간 */
  castRange?: number;
  delayMs?: number;
  bossStunMs?: number;
  /** 43-2단계: 밤마다 1번 (밤에는 그 밤에 안 썼으면 쿨타임과 상관없이 · 낮에는 cooldownMs) */
  nightOnce?: boolean;
  /** 61단계 긴급 시공: 근처 건물 건설 시간을 이만큼 줄임 (0.2 = -20%) */
  buildBoost?: number;
  /** 61단계 보호막: 건물 최대 체력의 이 비율만큼 피해를 막음 */
  shieldFrac?: number;
  /** 61단계 풍요의 손: 채집량 배율 · 한 번 칠 때 캐는 횟수 (캐는 속도) */
  gatherMul?: number;
  hits?: number;
  /** 61단계 화살비 · 하늘 사냥: 느려짐 배율 · 시간 · 피해 간격(ms) · 화살 물결 반폭(px) · 연달아 쏘는 수 · 간격 · 다 쏠 수 있는 시간 */
  slowMul?: number;
  slowMs?: number;
  tickMs?: number;
  width?: number;
  shots?: number;
  everyMs?: number;
  windowMs?: number;
  /** 61단계 전사: 이동 속도 배율 (가시 함성) · 연속으로 맞히면 줄어드는 쿨타임(ms, 한 번에) · 최대 */
  speedMul?: number;
  cdCut?: number;
  cdCutMax?: number;
  /** 61단계 거인의 분노: 최대 체력 배율 · 근접 피해 배율 · 몸 크기 · 주변 피해 (tickMs 마다 radius 안) */
  hpMul?: number;
  meleeMul?: number;
  scale?: number;
  auraDamage?: number;
  /** 70단계 거인의 분노: 쓰는 동안 한 번에 받는 피해 최대 (어떤 공격이든) */
  hitCap?: number;
}

export interface ClassDef {
  name: string;
  icon: string;
  description: string;
  /** 최대 체력 추가 */
  hpBonus: number;
  /** 근접 공격 피해 배율 */
  meleeMul: number;
  /** 채집량 배율 */
  gatherMul: number;
  /** 건설 비용 배율 */
  buildCostMul: number;
  /** 건설 속도 배율 */
  buildSpeedMul: number;
  /** 몬스터 사냥 시 식량 배율 */
  huntFoodMul: number;
  /** 원거리 활 (사거리 안 몬스터를 쏨) */
  /** 활 (사냥꾼) · 61단계 새총 (채집가, kind "pebble") */
  bow?: { range: number; damage: number; kind?: "pebble" };
  /** 건물 수리 (공격 버튼으로 내 팀 건물을 때리면 수리, 목재 소모) */
  repair?: { amount: number; woodCost: number };
  /** 61단계: 동시에 지을 수 있는 짓기 자리 수 (없으면 1 · 건축가 5 — 가까운 곳부터) */
  parallelBuilds?: number;
  /** 식량으로 회복식 만들기 */
  canCook?: boolean;
  /** 13-B 무지개 빔: 조준 방향 일직선 위 모든 몬스터를 꿰뚫는 원거리 공격 */
  beam?: { range: number; damage: number };
  /** 13-B 반짝이 오라: 주변 살아있는 동료(본인 포함) 체력을 1초마다 healMin~healMax 회복 */
  aura?: { radius: number; healMin: number; healMax: number };
  /** 받는 피해 배율 (기본 1) */
  damageTakenMul?: number;
  /** 이동 속도 배율 (기본 1) */
  speedMul?: number;
  /** 39단계 떡 던지기: 사거리 안 첫 몬스터에게 떡 → 피해 + 느려짐. 날아가는 길의 아군은 체력 조금 회복 */
  tteok?: { range: number; damage: number; slowMul: number; slowMs: number; allyHeal: number };
  /**
   * 39단계: "유니콘 능력 보유" 표시. 이 표시가 있으면 유니콘 전용 규칙(밤 무지개빛·빛 안 아군 패널티 없음·
   * 개인 봇 특권·유니콘 전용 능력/무기 등)을 모두 받는다. 유니콘에 능력이 늘면 여기만 보고 처리할 것.
   */
  unicornPowers?: boolean;
  /** 39단계: 히든 직업 — 해금하기 전에는 직업 선택 화면에 안 나옴 */
  hidden?: boolean;
  /** 41단계: 어느 비밀로 열리나 (moon: 아기 달토끼 · box: 상자 고양이 · admin: 숨은 화가) */
  secret?: HiddenKey;
  /** 41단계: 직업 칸의 한 줄 설명 (없으면 description) */
  short?: string;
  /** 41단계: 이 직업처럼 장비를 낌 (상자 고양이 → 전사 무기) */
  gearLike?: ClassId;
  /** 41단계 3D 냥냥펀치: 근접으로 맞은 적이 이 확률로 dazeMs 동안 멍해짐 ("?") */
  punch?: { dazeChance: number; dazeMs: number };
  /** 41단계 "이게 뭐지?": 처음 radius 안에 들어온 적은 dazeMs 동안 멍해짐 (적마다 한 번) */
  puzzle?: { radius: number; dazeMs: number };
  /** 42단계 숨은 화가: 공격 버튼이 없음 (붓 휘두르는 시늉만, 피해 없음) */
  noAttack?: boolean;
  /** 42단계 "액자 테두리": 몸 주변 네모 안의 적에게 초당 피해 (값은 data/painter.ts PAINT_FRAME) */
  paintFrame?: boolean;
  /** 43단계 여우신사 "지목": 원거리 약한 피해 + 👉 표시 (값은 data/gentfox.ts FOX_POINT) */
  foxPoint?: boolean;
  skill: SkillDef;
  /** 36단계: 두 번째 스킬 (64단계부터 E 키 / 폰 버튼) */
  skill2?: SkillDef;
  /**
   * 61단계: 궁극기 (R 키 / 폰의 큰 버튼) — 모든 직업. 쓰면 짧은 컷인(초상화 + 이름).
   * (43-2단계 숨은 친구의 세 번째 스킬 · 48단계 화가의 네 번째 스킬이 여기로 옮겨 옴)
   */
  ult?: SkillDef;
}

/** 61단계: 유니콘의 별똥별 비 — 가장 센 스킬이라 궁극기로 (아기 달토끼는 두 번째 스킬로 그대로) */
const STAR_RAIN: SkillDef = {
  id: "star_rain", name: "별똥별 비", icon: "🌠", description: "주변 적에게 큰 피해 + 잠깐 기절, 팀 창고에 모든 자원 +30",
  cooldownMs: 20000, radius: 220, damage: 70, stunMs: 2000, grantEach: 30,
};

/** 무지개 유니콘 (아기 달토끼가 그대로 물려받음) */
const UNICORN: ClassDef = {
    name: "무지개 유니콘", icon: "🦄", description: "무지개 빔 관통 공격 · 반짝이 오라로 동료 회복 · 받는 피해 -50% · 빠른 발 · 개인 봇(산 봇)도 데려옴",
    hpBonus: -20, // 64단계: 받는 피해 -50% 라 맨 몸 체력은 가장 낮게 (실제로 버티는 양은 160 쯤)
    meleeMul: 1, gatherMul: 1, buildCostMul: 1, buildSpeedMul: 1, huntFoodMul: 1,
    beam: { range: 280, damage: 9 },
    aura: { radius: 150, healMin: 3, healMax: 5 },
    damageTakenMul: 0.5,
    speedMul: 1.25,
    // 61단계: 스킬1 · 스킬2 는 새로 (가벼운 지원), 별똥별 비는 궁극기로
    skill: {
      id: "rainbow_rush", name: "무지개 질주", icon: "🌈", description: "나와 주변 동료(봇 포함) 5초 동안 이동 속도 +30%",
      // speedMul 은 설명 숫자용 (실제 배율은 painter.ts RUSH_SPEED_MUL 과 같게)
      cooldownMs: 14000, radius: 200, durationMs: 5000, speedMul: 1.3,
    },
    skill2: {
      id: "sparkle_shield", name: "반짝 방패", icon: "💠", description: "나와 주변 동료(봇 포함) 6초 동안 받는 피해 -30%",
      cooldownMs: 18000, radius: 180, durationMs: 6000, takenMul: 0.7,
    },
    ult: STAR_RAIN,
    unicornPowers: true,
};

export const CLASSES: Record<ClassId, ClassDef> = {
  warrior: {
    name: "전사", icon: "🗡️", description: "체력 +50, 근접 피해 ×1.5",
    hpBonus: 60, // 64단계: 가장 높게 (50 → 60)
    meleeMul: 1.5, gatherMul: 1, buildCostMul: 1, buildSpeedMul: 1, huntFoodMul: 1,
    // 61단계 Q 가시 함성 강화: 끌어오기 + 받는 피해 -50% + 5초 동안 이동 속도 +30%
    skill: {
      id: "thorn_roar", name: "가시 함성", icon: "🦔", description: "주변 몬스터를 5초 동안 나에게 끌어오고 받는 피해 -50% · 이동 속도 +30% (보스는 잠깐만)",
      cooldownMs: 15000, radius: 220, durationMs: 5000, takenMul: 0.5, bossMs: 1500, speedMul: 1.3,
    },
    // 61단계 X 회오리 베기 강화: 조금 넓게 · 빠르게 두 번 · 연속으로 맞히면 쿨타임이 조금씩 줄어듦
    skill2: {
      id: "whirlwind", name: "회오리 베기", icon: "🌀", description: "주변 몬스터를 빠르게 두 번 베고 밀쳐냄 · 연속으로 맞히면 쿨타임이 조금씩 줄어듦",
      cooldownMs: 3500, radius: 95, damage: 10, hits: 2, cdCut: 400, cdCutMax: 1000,
    },
    // 61단계 R 거인의 분노: 20초 동안 몸이 커지고 최대 체력 +50% · 주변 적에게 계속 피해 · 근접 피해 ×1.5
    ult: {
      id: "giant_rage", name: "거인의 분노", icon: "💪", description: "20초 동안 몸이 커지고 최대 체력 +50% · 주변 적에게 계속 피해 · 근접 피해 ×1.5 · 어떤 공격이든 한 번에 받는 피해 최대 10",
      cooldownMs: 120000, durationMs: 20000, hpMul: 1.5, meleeMul: 1.5, scale: 1.35, radius: 90, auraDamage: 10, tickMs: 500, hitCap: 10,
    },
  },
  hunter: {
    name: "사냥꾼", icon: "🏹", description: "활로 멀리서 공격, 사냥 식량 ×2",
    hpBonus: 15, // 64단계: 0 → 15
    meleeMul: 1, gatherMul: 1, buildCostMul: 1, buildSpeedMul: 1, huntFoodMul: 2,
    bow: { range: 300, damage: 10 },
    skill: {
      id: "volley", name: "화살 세례", icon: "🎯", description: "조준 방향으로 화살 7발",
      cooldownMs: 10000, arrows: 7, spreadDeg: 50, range: 320, damage: 14,
    },
    // 61단계 X 화살비: 조준한 곳 둘레에 3초 동안 화살 (범위 피해 + 살짝 느려짐)
    skill2: {
      // 64단계: 아이콘 우산 → 비구름
      id: "arrow_rain", name: "화살비", icon: "🌧️", description: "조준한 곳 둘레에 3초 동안 화살이 쏟아짐 (범위 피해 + 살짝 느려짐)",
      cooldownMs: 12000, radius: 110, castRange: 320, durationMs: 3000, tickMs: 500, damage: 14, slowMul: 0.7, slowMs: 700,
    },
    // 61단계 R 하늘 사냥: 조준 방향으로 화면 끝까지 넓은 화살 물결 — 3번까지 (1초 간격)
    ult: {
      id: "sky_hunt", name: "하늘 사냥", icon: "🦅", description: "조준한 방향으로 화면 끝까지 크고 넓은 화살 물결 (큰 피해 + 2초 느려짐 · 보스도) — R 을 다시 눌러 3번까지 (1초 간격)",
      cooldownMs: 90000, range: 900, width: 70, damage: 100, slowMul: 0.5, slowMs: 2000, shots: 3, everyMs: 1000, windowMs: 8000,
    },
  },
  builder: {
    name: "건축가", icon: "🔨", description: "건설 비용 -25%, 건설 속도 ×1.5, 5곳 동시 건설, 건물 수리",
    hpBonus: 30, // 64단계: 전사 다음 (0 → 30)
    meleeMul: 1, gatherMul: 1, buildCostMul: 0.75, buildSpeedMul: 1.5, huntFoodMul: 1,
    parallelBuilds: 5,
    repair: { amount: 25, woodCost: 1 },
    skill: {
      // 61단계: 예전 "긴급 보수"(수리)에 건설 가속을 합침 — id 는 그대로 (AI 팀·저장 호환)
      id: "mass_repair", name: "긴급 시공", icon: "🧰", description: "10초 동안 주변 건물 건설 시간 -20% · 최대 체력 35% 수리",
      cooldownMs: 20000, radius: 160, repairRatio: 0.35, durationMs: 10000, buildBoost: 0.2,
    },
    skill2: {
      id: "shield_wall", name: "보호막", icon: "🔰", description: "조준한 곳 근처 건물에 보호막 (최대 체력 30%만큼 막음 · 8초)",
      cooldownMs: 20000, radius: 120, castRange: 200, shieldFrac: 0.3, durationMs: 8000,
    },
    ult: {
      // 64단계: 60초가 아니라 영구 (쓸 때마다 포탑 하나 · 이미 금빛인 포탑은 다시 못 고름)
      id: "master_touch", name: "장인의 손길", icon: "🏅", description: "포탑 하나를 영원히 금빛 포탑으로 — 맞힌 일반 몹 즉사 (보스 제외 · 범위 포탑은 한 번에 한 마리 · 이미 금빛인 포탑은 못 고름)",
      cooldownMs: 300000, range: 260, castRange: 260,
    },
  },
  gatherer: {
    name: "채집가", icon: "🌿", description: "채집량 ×1.5, 요리 재료 절반 · 회복식 2개씩 · 새총",
    hpBonus: 15, // 64단계: 0 → 15
    meleeMul: 1, gatherMul: 1.5, buildCostMul: 1, buildSpeedMul: 1, huntFoodMul: 1,
    canCook: true,
    // 61단계 새총: 사냥꾼 활(사거리 300 · 10)보다 조금 약하게
    bow: { range: 260, damage: 9, kind: "pebble" },
    skill: {
      // 64단계: 누르면 바로 대시 (대시 충전 2번을 쓰지 않는 별도 대시)
      id: "wind_step", name: "바람걸음", icon: "🍃", description: "누르면 바로 바람처럼 대시 (대시 충전을 쓰지 않음)",
      cooldownMs: 16000,
    },
    skill2: {
      id: "heal_aura", name: "약초 치료", icon: "💚", description: "나와 주변 동료 체력 40 회복",
      cooldownMs: 18000, radius: 130, heal: 40,
    },
    ult: {
      // 쿨타임 대신 채집 게이지: 64단계부터 캘 때마다 1칸 (gauge 200 → 한 번에 0.5%)
      id: "bounty_hands", name: "풍요의 손", icon: "🌾", description: "10초 동안 채집량 ×3 · 캐는 속도 ×2 (캘 때마다 게이지가 조금씩 참)",
      cooldownMs: 0, gauge: 200, durationMs: 10000, gatherMul: 3, hits: 2,
    },
  },
  // 무지개 유니콘: 딸이 만든 직업. 팀을 살리는 지원형 + 관통 빔
  unicorn: UNICORN,
  // 39단계 히든: 아기 달토끼 — 유니콘의 모든 능력(UNICORN 을 그대로 물려받음) + 떡 던지기 · 보름달 점프
  moonbunny: {
    ...UNICORN,
    name: "아기 달토끼", icon: "🐰",
    description: "유니콘의 모든 능력 + 달토끼 능력 · 떡 던지기(맞은 몬스터 느려짐, 아군은 체력 조금) · 보름달 점프(순간이동 + 주변 몬스터 재우기)",
    hpBonus: -10, // 64단계: 유니콘(-20)보다 조금 높게 (받는 피해 -50% 그대로)
    beam: undefined,
    tteok: { range: 260, damage: 9, slowMul: 0.5, slowMs: 2000, allyHeal: 4 },
    hidden: true,
    secret: "moon",
    short: "유니콘 능력 + 떡 던지기 · 보름달 점프 · 떡방아 잔치",
    skill: {
      id: "moon_jump", name: "보름달 점프", icon: "🌕", description: "짧게 순간이동 · 내려앉은 자리 주변 몬스터를 3초 재움 (보스 1초, 끝판왕 제외)",
      cooldownMs: 12000, jump: 150, radius: 120, sleepMs: 3000, bossSleepMs: 1000,
    },
    // 유니콘 스킬(별똥별 비)은 두 번째 스킬 키
    skill2: STAR_RAIN,
    // 43-2단계: 떡방아 잔치 (값은 data/hiddenPlus.ts TTEOK_PARTY) — 61단계: 궁극기
    ult: {
      id: "tteok_party", name: "떡방아 잔치", icon: "🍡",
      description: "하늘에서 떡이 우수수! 주변 아군(봇 포함) 배고픔 가득 · 체력 40% 회복 · 10초 동안 이동 속도 +15% (밤마다 1번 · 낮에는 쿨타임 90초)",
      cooldownMs: 90000, nightOnce: true,
    },
  },
  // 41단계 히든: 상자 고양이 — 2D 세상에 잘못 들어온 3D 친구. 유니콘 능력은 없고 자기 능력만 (근접 · 전사 무기)
  boxcat: {
    name: "상자 고양이", icon: "📦",
    description: "2D 세상에 잘못 들어온 3D 친구 · 3D 냥냥펀치(20% 확률로 적이 1초 멍해짐) · 처음 다가온 적은 \"이게 뭐지?\" 하고 1초 멍해짐 · 3D라서 몬스터 투사체가 30% 확률로 비껴 지나감 · 체력 +30",
    short: "3D 냥냥펀치 · 차원 발 내려찍기 · 시점 비틀기 · 깜짝 상자",
    hpBonus: 35, // 64단계: 30 → 35 (근접 숨은 친구)
    meleeMul: 1.35, gatherMul: 1, buildCostMul: 1, buildSpeedMul: 1, huntFoodMul: 1,
    punch: { dazeChance: 0.2, dazeMs: 1000 },
    puzzle: { radius: 90, dazeMs: 1000 },
    gearLike: "warrior",
    hidden: true,
    secret: "box",
    skill: {
      id: "paw_stomp", name: "차원 발 내려찍기", icon: "🐾",
      description: "고른 자리에 그림자가 커진 뒤 거대한 3D 고양이 발이 \"쿵\" — 넓은 범위 큰 피해 + 1.5초 기절 (보스는 절반, 끝판왕은 피해만)",
      cooldownMs: 14000, castRange: 230, delayMs: 800, radius: 110, damage: 55, stunMs: 1500, bossStunMs: 750,
    },
    // 61단계: 시점 비틀기가 가장 세서 궁극기 · 깜짝 상자는 두 번째 스킬로
    ult: {
      id: "paper_tilt", name: "시점 비틀기", icon: "🌀",
      description: "3초 동안 세상이 3D로 기울어짐 — 주변 적은 종이처럼 납작하게 넘어져 못 움직이고 받는 피해 +30%",
      cooldownMs: 25000, radius: 240, durationMs: 3000, takenMul: 1.3, bossMs: 1000,
    },
    // 43-2단계: 깜짝 상자 (값은 data/hiddenPlus.ts SURPRISE_BOX)
    skill2: {
      id: "surprise_box", name: "깜짝 상자", icon: "🎁",
      description: "상자 속에 쏙! 4초 동안 몬스터가 나를 못 노려요 (움직일 수 있음 · 무적은 아님). 끝나거나 다시 누르면 \"짠!\" 튀어나와 주변 몬스터를 크게 밀쳐 내요",
      cooldownMs: 20000,
    },
  },
  // 42단계 히든: 숨은 화가 (숨은 관리자) — 공격은 못 하고, 그림으로 싸움. 유니콘 능력 없음
  painter: {
    name: "숨은 화가", icon: "🎨",
    description: "공격은 못 해요(붓 휘두르는 시늉만) · 몸 주변 무지개 액자 안의 적은 물감 범벅이 되어 계속 피해 · 그림으로 보스를 불러 우리 편으로 · 체력 +20",
    short: "액자 테두리 · 그림 소환 · 오늘의 영감 · 복권 이젤",
    hpBonus: 15, // 64단계: 20 → 15 (직접 안 싸움)
    meleeMul: 0, gatherMul: 1, buildCostMul: 1, buildSpeedMul: 1, huntFoodMul: 1,
    speedMul: 1.05,
    noAttack: true,
    paintFrame: true,
    gearLike: "unicorn",
    hidden: true,
    secret: "admin",
    skill: {
      id: "paint_summon", name: "그림 소환", icon: "🖌️",
      description: "붓으로 쓱쓱 — 랜덤 보스가 \"그림\"으로 나와 45초 동안 우리 편으로 싸워요 (일반 보스는 원래의 70% · 모서리 수호자는 50% · 동시에 2마리까지)",
      cooldownMs: 30000, durationMs: 45000,
    },
    skill2: {
      id: "inspire", name: "오늘의 영감", icon: "💡",
      description: "랜덤으로 하나! 좋은 것 50% · 나쁜 것 15% · 이상한 것 35% (무지개 비 · 별사탕 비 · 고무 오리 …)",
      cooldownMs: 20000,
    },
    // 48단계: 명화 낙하 (값은 data/painter.ts MASTER_DROP) — 61단계: 궁극기
    ult: {
      id: "masterpiece_drop", name: "명화 낙하", icon: "🖼️",
      description: "땅을 찍으면 10초 뒤 하늘에서 거대한 물감 통이 펑! 넓은 범위 몬스터에게 아주 큰 피해 (보스 30% · 끝판왕 15%) + 10초 물감 바닥 (몬스터 느려짐) · 재료: 광석 종류마다 1000개 · 한 판 5번",
      cooldownMs: 180000, radius: 350, delayMs: 10000, castRange: 900,
    },
  },
  // 43단계 히든: 여우신사 — 사용자가 직접 그린 안내 마스코트. 지휘하는 신사 (유니콘 능력 없음)
  gentfox: {
    name: "여우신사", icon: "🎩",
    description: "지목(원거리 약한 공격) — 맞은 적에 👉 5초, 그동안 모두가 주는 피해 +40% (한 번에 5마리) · 신사의 품격으로 아군 버프 · 반짝 인사로 몬스터 멈춤 + 팬 한 마리 · 🤵 집사 봇 · 가까운 봇 지휘 · 상점 할인 · 체력 +10",
    short: "지목 👉 · 신사의 품격 · 반짝 인사 · 티타임",
    hpBonus: 15, // 64단계: 10 → 15
    meleeMul: 1, gatherMul: 1, buildCostMul: 1, buildSpeedMul: 1, huntFoodMul: 1,
    speedMul: 1.05,
    foxPoint: true,
    gearLike: "hunter",
    hidden: true,
    secret: "fox",
    skill: {
      id: "gent_grace", name: "신사의 품격", icon: "🎀",
      description: "나비넥타이를 고치면 — 주변 아군(봇 포함) 8초 동안 공격 속도 +20% · 받는 피해 -20%",
      cooldownMs: 18000, radius: 220, durationMs: 8000, takenMul: 0.8,
    },
    skill2: {
      id: "sparkle_wave", name: "반짝 인사", icon: "👋",
      description: "반짝 손 흔들기 — 주변 몬스터가 3초 동안 같이 손을 흔들며 멈춰요 (보스 1초, 끝판왕은 안 멈춤). 멈춘 몬스터 중 1마리는 \"팬\"이 되어 10초 동안 우리 편으로 싸워요",
      cooldownMs: 22000, radius: 200, durationMs: 3000, bossMs: 1000,
    },
    // 43-2단계: 티타임 (값은 data/gentfox.ts FOX_TEA) — 61단계: 궁극기
    ult: {
      id: "tea_time", name: "티타임", icon: "☕",
      description: "차를 따르고 — 주변 아군과 봇이 3초 동안 무적 + 최대 체력의 50% 회복 (밤마다 1번 · 낮에는 쿨타임 60초)",
      cooldownMs: 60000, nightOnce: true,
    },
  },
};

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];
/** 39단계: 히든 직업 (아기 달토끼) */
export const HIDDEN_CLASS: ClassId = "moonbunny";
/** 41단계: 히든 직업은 둘 — 비밀마다 하나 */
export type HiddenKey = "moon" | "box" | "admin" | "fox";
export const HIDDEN_KEYS: HiddenKey[] = ["moon", "box", "admin", "fox"];
export const HIDDEN_OF: Record<HiddenKey, ClassId> = { moon: "moonbunny", box: "boxcat", admin: "painter", fox: "gentfox" };
/** 방 상태 hidden 의 비트 (1: 아기 달토끼 · 2: 상자 고양이 · 4: 숨은 화가 · 8: 여우신사) */
export const HIDDEN_BIT: Record<HiddenKey, number> = { moon: 1, box: 2, admin: 4, fox: 8 };
/** 히든 직업이면 그 비밀 (아니면 undefined) */
export function hiddenKeyOf(id: string | undefined): HiddenKey | undefined {
  return isClassId(id) && CLASSES[id].hidden ? (CLASSES[id].secret ?? "moon") : undefined;
}
export const DEFAULT_CLASS: ClassId = "warrior";

/**
 * 64단계: 직업 2개 (주 직업 + 보조 직업) · 혼자일 때만 [직업 바꾸기]
 * cooldownMs: 바꾼 뒤 다시 바꿀 수 있을 때까지 · channelMs: 싸우는 중이면 이만큼 바꾸는 동작
 * fightMs: 최근 이 시간 안에 맞았거나 때렸으면 싸우는 중 · fightRadius: 이 안에 몬스터가 있으면 싸우는 중
 */
export const CLASS_SWAP = { cooldownMs: 5_000, channelMs: 3_000, fightMs: 5_000, fightRadius: 320 } as const;

export function isClassId(v: unknown): v is ClassId {
  return typeof v === "string" && v in CLASSES;
}

export function classOf(id: string | undefined): ClassDef {
  return CLASSES[isClassId(id) ? id : DEFAULT_CLASS];
}

/** 61단계: 쿨타임 글 (직업 설명용) — "12초" · "2분" · "밤마다 1번 · 낮 90초" · 게이지 */
export function skillCdText(s: SkillDef): string {
  const t = (ms: number) => (ms >= 60000 ? `${Math.round((ms / 60000) * 10) / 10}분` : `${Math.round(ms / 100) / 10}초`);
  if (s.gauge) return `${s.gauge}번 캐면 다시 (한 번에 ${Math.round(1000 / s.gauge) / 10}%)`;
  return s.nightOnce ? `밤마다 1번 · 낮 ${t(s.cooldownMs)}` : t(s.cooldownMs);
}

/**
 * 64단계: 스킬 숫자 설명 — 데이터에서 바로 만들어서, 값을 바꾸면 설명도 같이 바뀜.
 * 예: "피해 14 · 범위 110 · 지속 3초 · 쿨타임 12초"
 */
export function skillStats(s: SkillDef): string[] {
  const sec = (ms: number) => `${Math.round(ms / 100) / 10}초`;
  const pct = (m: number) => `${Math.round(Math.abs(m) * 100)}%`;
  const out: string[] = [];
  if (s.damage) out.push(`피해 ${s.damage}${s.arrows ? ` × ${s.arrows}발` : ""}${s.tickMs && s.durationMs ? ` (${sec(s.tickMs)}마다)` : ""}`);
  if (s.auraDamage) out.push(`주변 피해 ${s.auraDamage} (${sec(s.tickMs ?? 500)}마다)`);
  if (s.heal) out.push(`회복 ${s.heal}`);
  if (s.repairRatio) out.push(`수리 최대 체력 ${pct(s.repairRatio)}`);
  if (s.shieldFrac) out.push(`막는 양 건물 체력 ${pct(s.shieldFrac)}`);
  if (s.takenMul !== undefined && s.takenMul < 1) out.push(`방어 받는 피해 -${pct(1 - s.takenMul)}`);
  if (s.hpMul && s.hpMul > 1) out.push(`최대 체력 +${pct(s.hpMul - 1)}`);
  if (s.meleeMul && s.meleeMul > 1) out.push(`근접 피해 ×${s.meleeMul}`);
  if (s.speedMul && s.speedMul > 1) out.push(`이동 속도 +${pct(s.speedMul - 1)}`);
  if (s.gatherMul && s.gatherMul > 1) out.push(`채집량 ×${s.gatherMul}`);
  if (s.buildBoost) out.push(`건설 시간 -${pct(s.buildBoost)}`);
  if (s.stunMs) out.push(`기절 ${sec(s.stunMs)}`);
  if (s.sleepMs) out.push(`재우기 ${sec(s.sleepMs)}${s.bossSleepMs ? ` (보스 ${sec(s.bossSleepMs)})` : ""}`);
  if (s.slowMul && s.slowMul < 1) out.push(`느려짐 -${pct(1 - s.slowMul)}${s.slowMs ? ` ${sec(s.slowMs)}` : ""}`);
  if (s.shots && s.shots > 1) out.push(`${s.shots}발${s.everyMs ? ` (${sec(s.everyMs)} 간격)` : ""}`);
  if (s.radius) out.push(`범위 ${s.radius}`);
  else if (s.range) out.push(`거리 ${s.range}`);
  if (s.jump) out.push(`이동 거리 ${s.jump}`);
  if (s.durationMs) out.push(`지속 ${sec(s.durationMs)}`);
  out.push(s.gauge ? `게이지 ${skillCdText(s)}` : `쿨타임 ${skillCdText(s)}`);
  return out;
}

/** 64단계: 숫자 설명 한 줄 */
export function skillStatsText(s: SkillDef): string {
  return skillStats(s).join(" · ");
}

/** 61단계: 이 직업의 스킬 중 id 가 같은 것 (스킬1 · 스킬2 · 궁극기 어디에 있든) */
export function skillById(cls: string | undefined, id: SkillId): SkillDef | undefined {
  const c = classOf(cls);
  return [c.skill, c.skill2, c.ult].find((s) => s?.id === id);
}

/** 61단계: 칸 번호 (1 = Q 스킬1 · 2 = E 스킬2 · 3 = R 궁극기) → 그 칸의 스킬 */
export function skillInSlot(cls: string | undefined, slot: number | undefined): SkillDef | undefined {
  const c = classOf(cls);
  return slot === 2 ? c.skill2 : slot === 3 || slot === 4 ? c.ult : c.skill;
}

/** 39단계: 유니콘 능력 보유 (유니콘 · 아기 달토끼) */
export function hasUnicornPowers(id: string | undefined): boolean {
  return isClassId(id) && !!CLASSES[id].unicornPowers;
}

/** 70단계: 궁극기 연출 — 쓰는 동안(지속 시간이 없는 궁극기는 이만큼) 몸이 은은하게 빛나고 발밑 고리가 줄어듦 */
export const ULT_FX = {
  /** 지속 시간이 없는 궁극기의 빛 시간 (ms) */
  instantMs: 3000,
  /** 빛 맥박 한 번 (밝아졌다 어두워짐) ms — 1초에 2번 이하 (500 이상) */
  pulseMs: 900,
  /** 화면 가장자리 금빛 테두리 (ms) */
  edgeMs: 1200,
  /** 금빛 */
  color: 0xffd76a,
};

/** 70단계: 궁극기 연출 시간 (ms) — 지속 시간 → 연속 쏘기 창 → 떨어지는 시간 → 기본 */
export function ultFxMs(def: SkillDef | undefined): number {
  if (!def) return ULT_FX.instantMs;
  return def.durationMs ?? def.windowMs ?? def.delayMs ?? ULT_FX.instantMs;
}

