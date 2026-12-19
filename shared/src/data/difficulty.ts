// 난이도: 몬스터 능력치, 밤마다 나오는 몬스터 수/체력, 인원수 보정, 스폰 방식.
// 난이도 조정은 이 파일의 숫자만 바꾸면 된다.

import type { Stock } from "./resources";

export type MonsterKind =
  | "zombie" | "wolf" | "skeleton"
  // 8-B: 공성 몹 (건물 우선)
  | "troll" | "bomb_bat" | "mole"
  // 8-B: 특수 몹
  | "spider" | "shield" | "shaman" | "slime" | "slime_small" | "giant_bat"
  | "golem" | "lich"
  // 9단계: 네 모서리 수호자 + 끝판왕 (data/guardians.ts)
  | "fire_guardian" | "frost_guardian" | "venom_guardian" | "shadow_guardian" | "overlord"
  // 62단계: 수호자 기믹 (불새 화로 · 덩굴 여왕 가짜 분신)
  | "fire_brazier" | "venom_clone"
  // 17단계 모험 모드: 몬스터 진지 (움직이지 않는 건물 — 부수면 정복)
  | "camp"
  // 22단계: AI 라이벌 마을 주민 (마을마다 그림) · 기지 건물 (움직이지 않음, 기존 건물 그림에 마을 색)
  | "rv_ai"
  | "rv_hall" | "rv_wall" | "rv_door" | "rv_turret" | "rv_trap" | "rv_hut"
  // 25단계: 모험 모드 최종 보스 (체력·기술은 data/moon.ts, 움직임은 서버 MoonBoss)
  | "moon"
  // 56단계: 무한 생존 히든 보스 몸 (머리 · 앞발 — 움직임·기술은 서버 SkyDragon, 숫자는 data/skyDragon.ts)
  | "sky_head" | "sky_paw";
export type BossKind = "golem" | "lich" | "fire_guardian" | "frost_guardian" | "venom_guardian" | "shadow_guardian" | "overlord";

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
  /** 처음 만났을 때 알림에 나오는 설명 */
  description?: string;
  /** 공성 몹: 플레이어보다 가장 가까운 건물을 먼저 노림 */
  siege?: boolean;
  /** 날아다님: 벽·나무·바위 위로 곧장 넘어옴 */
  flying?: boolean;
  /** 땅굴: 땅속으로 벽 아래를 지나 기지 안쪽에서 튀어나옴 (땅속에선 공격받지 않음). speed: 땅속 속도 */
  burrow?: { speed: number };
  /** 자폭: 건물(없으면 플레이어)에 닿으면 터짐 (반경 안 플레이어·건물 피해, 처치 보상 없음) */
  bomb?: { radius: number; damage: number; buildingDamage: number };
  /** 독 뱉기: range 안 플레이어 발밑에 delayMs 뒤 독 장판 (radius, durationMs 동안 초당 dps) */
  poison?: { range: number; cooldownMs: number; radius: number; dps: number; durationMs: number; delayMs: number };
  /** 방패: 정면(바라보는 쪽)에서 맞으면 피해 × frontMul */
  shield?: { frontMul: number };
  /** 치유: cooldownMs 마다 radius 안 몬스터 체력 frac 회복. 플레이어와 keepAway 거리 유지 */
  healer?: { radius: number; frac: number; cooldownMs: number; keepAway: number };
  /** 분열: 죽으면 into 를 count 마리 */
  split?: { into: MonsterKind; count: number };
  /** 17단계: 움직이지도 공격하지도 않는 구조물 (몬스터 진지). 도감·길들이기·처치 수에서 빠짐 */
  structure?: boolean;
  /** 22단계: AI 라이벌 마을 (주민·기지 건물). 도감·길들이기·처치 수·밤 정리에서 빠짐. 체력·공격은 마을 세기로 정함 */
  rival?: boolean;
  /** 56단계: 숨은 보스 몸 — 도감 · 미니맵 · 처치 수에서 빠짐 */
  secret?: boolean;
}

// prettier-ignore
export const MONSTERS: Record<MonsterKind, MonsterDef> = {
  //        이름      반경        속도        체력     피해          건물 피해            공격 간격               식량
  zombie: { name: "외짝 양말 유령", radius: 13, speed: 58,  hp: 70, damage: 12, buildingDamage: 8, attackCooldownMs: 1000, food: 0,  knockback: 7 },
  wolf:   { name: "도토리 도둑 다람쥐", radius: 11, speed: 135, hp: 28, damage: 7,  buildingDamage: 3, attackCooldownMs: 650,  food: 3, knockback: 14 },
  // 해골 궁수: 사거리 170 (사냥꾼 활 300 · 화살 포탑 230 보다 확실히 짧음). 가까이 가면 도망
  skeleton: { name: "새총 너구리", radius: 12, speed: 72, hp: 38, damage: 5, buildingDamage: 4, attackCooldownMs: 1000, food: 0, knockback: 10,
    ranged: { range: 170, flee: 105, damage: 9, cooldownMs: 1700, speed: 300, hitRadius: 18 } },
  // ── 8-B 공성 몹 (3일차부터) ──
  troll: { name: "바위곰", radius: 17, speed: 50, hp: 240, damage: 16, buildingDamage: 60, attackCooldownMs: 1300, food: 4, knockback: 3, siege: true,
    description: "벽을 먼저 부숴요 (건물에 큰 피해)" },
  bomb_bat: { name: "풍선 박쥐", radius: 10, speed: 120, hp: 22, damage: 0, buildingDamage: 0, attackCooldownMs: 1000, food: 0, knockback: 12, siege: true, flying: true,
    bomb: { radius: 70, damage: 22, buildingDamage: 160 }, description: "벽으로 날아와 폭발해요 — 다가오기 전에 쏘세요" },
  mole: { name: "고글 두더지", radius: 12, speed: 62, hp: 80, damage: 12, buildingDamage: 18, attackCooldownMs: 900, food: 2, knockback: 8,
    burrow: { speed: 85 }, description: "벽 아래로 파고들어 기지 안에서 튀어나와요" },
  // ── 8-B 특수 몹 ──
  spider: { name: "털실 거미", radius: 12, speed: 85, hp: 50, damage: 8, buildingDamage: 4, attackCooldownMs: 800, food: 1, knockback: 10,
    poison: { range: 160, cooldownMs: 3800, radius: 42, dps: 8, durationMs: 4500, delayMs: 600 }, description: "독 장판을 뱉어요 (회복 토템 근처는 독 면역)" },
  shield: { name: "냄비뚜껑 감자기사", radius: 14, speed: 52, hp: 110, damage: 14, buildingDamage: 10, attackCooldownMs: 1100, food: 0, knockback: 3,
    shield: { frontMul: 0.25 }, description: "정면 공격은 막아요 — 옆이나 뒤를 노리세요" },
  shaman: { name: "잠꾸러기 버섯", radius: 12, speed: 60, hp: 70, damage: 6, buildingDamage: 4, attackCooldownMs: 1200, food: 0, knockback: 10,
    healer: { radius: 180, frac: 0.15, cooldownMs: 3000, keepAway: 130 }, description: "뒤에서 주변 몬스터를 회복시켜요 — 먼저 잡으세요" },
  slime: { name: "심술 젤리", radius: 15, speed: 55, hp: 90, damage: 10, buildingDamage: 8, attackCooldownMs: 1000, food: 1, knockback: 9,
    split: { into: "slime_small", count: 2 }, description: "죽으면 꼬마 심술 젤리 둘로 나뉘어요" },
  slime_small: { name: "꼬마 심술 젤리", radius: 9, speed: 78, hp: 30, damage: 5, buildingDamage: 3, attackCooldownMs: 800, food: 0, knockback: 14 },
  giant_bat: { name: "솜털 박쥐", radius: 14, speed: 105, hp: 55, damage: 10, buildingDamage: 0, attackCooldownMs: 800, food: 1, knockback: 12, flying: true,
    description: "벽 위로 날아서 넘어와요" },
  // ── 보스 (BOSSES 표에 패턴) ──
  golem: { name: "바위곰 대왕", radius: 30, speed: 46, hp: 1200, damage: 22, buildingDamage: 60, attackCooldownMs: 1200, food: 40, knockback: 0, boss: true },
  lich:  { name: "마녀 고양이", radius: 22, speed: 60, hp: 900,  damage: 14, buildingDamage: 25, attackCooldownMs: 1000, food: 30, knockback: 2, boss: true },
  // ── 9단계: 수호자 (둥지를 지킴, 체력은 날짜와 무관하게 고정 × 인원수 보정) ──
  // 62단계: 네 수호자 모습·크기·움직임이 완전히 다름 (불새 · 거북 · 덩굴 · 마법사)
  fire_guardian:   { name: "불꽃 불새", radius: 38, speed: 92, hp: 14000, damage: 46, buildingDamage: 120, attackCooldownMs: 1000, food: 60, knockback: 0, boss: true },
  frost_guardian:  { name: "얼음 거북 대장", radius: 42, speed: 40, hp: 16000, damage: 52, buildingDamage: 140, attackCooldownMs: 1500, food: 60, knockback: 0, boss: true },
  venom_guardian:  { name: "가시덩굴 여왕", radius: 36, speed: 52, hp: 12000, damage: 40, buildingDamage: 100, attackCooldownMs: 1100, food: 60, knockback: 0, boss: true },
  shadow_guardian: { name: "그림자 마법사", radius: 24, speed: 96, hp: 11000, damage: 40, buildingDamage: 90, attackCooldownMs: 1000, food: 60, knockback: 0, boss: true },
  // 62단계 수호자 기믹: 불새 둥지의 화로 (다 끄면 보호막이 벗겨짐) · 덩굴 여왕의 가짜 분신 (그림자가 없음)
  fire_brazier:    { name: "불꽃 화로", radius: 22, speed: 0, hp: 1400, damage: 0, buildingDamage: 0, attackCooldownMs: 60000, food: 0, knockback: 0, structure: true },
  venom_clone:     { name: "가시덩굴 여왕", radius: 36, speed: 0, hp: 1, damage: 0, buildingDamage: 0, attackCooldownMs: 60000, food: 0, knockback: 0, structure: true },
  // ── 9단계: 끝판왕 (제단에서 소환, 3페이즈) ──
  camp: { name: "몬스터 진지", radius: 46, speed: 0, hp: 1000, damage: 0, buildingDamage: 0, attackCooldownMs: 60000, food: 0, knockback: 0, structure: true },
  // 22단계 AI 라이벌 마을 (체력·피해는 RivalSystem 이 마을 세기로 다시 정함 — data/rivals.ts)
  // 24단계: AI 플레이어 (그림은 직업 = schema.look, 능력치는 data/rivals.ts aiStats)
  rv_ai:       { name: "AI 플레이어",   radius: 13, speed: 150, hp: 60, damage: 5, buildingDamage: 8, attackCooldownMs: 900, food: 0, knockback: 4, rival: true },
  rv_hall:   { name: "촌장 집", radius: 30, speed: 0, hp: 400, damage: 0, buildingDamage: 0, attackCooldownMs: 60000, food: 0, knockback: 0, structure: true, rival: true },
  rv_wall:   { name: "마을 벽", radius: 15, speed: 0, hp: 75, damage: 0, buildingDamage: 0, attackCooldownMs: 60000, food: 0, knockback: 0, structure: true, rival: true },
  rv_door:   { name: "마을 문", radius: 15, speed: 0, hp: 75, damage: 0, buildingDamage: 0, attackCooldownMs: 60000, food: 0, knockback: 0, structure: true, rival: true },
  rv_turret: { name: "마을 포탑", radius: 15, speed: 0, hp: 125, damage: 0, buildingDamage: 0, attackCooldownMs: 1300, food: 0, knockback: 0, structure: true, rival: true },
  rv_trap:   { name: "마을 함정", radius: 13, speed: 0, hp: 60, damage: 0, buildingDamage: 0, attackCooldownMs: 900, food: 0, knockback: 0, structure: true, rival: true },
  rv_hut:    { name: "마을 건물", radius: 15, speed: 0, hp: 100, damage: 0, buildingDamage: 0, attackCooldownMs: 60000, food: 0, knockback: 0, structure: true, rival: true },
  moon: { name: "잠꾸러기 달님", radius: 74, speed: 46, hp: 65000, damage: 40, buildingDamage: 0, attackCooldownMs: 700, food: 0, knockback: 0, boss: true,
    description: "체력이 저장돼요 — 몇 주에 걸쳐 조금씩 깎아요. 기술 예고(노랑·보라 표시)를 보고 피하세요" },
  overlord: { name: "천둥 먹구름 왕", radius: 40, speed: 72, hp: 40000, damage: 60, buildingDamage: 200, attackCooldownMs: 1000, food: 100, knockback: 0, boss: true },
  // 56단계: 무한 생존 히든 보스 (진짜 체력은 서버 SkyDragon — 몸은 맞는 판정만)
  sky_head: { name: "별빛 용", radius: 70, speed: 0, hp: 65000, damage: 0, buildingDamage: 0, attackCooldownMs: 60000, food: 0, knockback: 0, boss: true, secret: true },
  sky_paw: { name: "별빛 용의 앞발", radius: 46, speed: 0, hp: 65000, damage: 0, buildingDamage: 0, attackCooldownMs: 60000, food: 0, knockback: 0, boss: true, secret: true },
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
   * 37단계: 한 틱에 다 내보내지 않고 spreadMs 동안 나눠서 (총 수는 같음)
   */
  raid: { atFrac: 0.5, warnMs: 6000, countFrac: 0.45, min: 6, spread: 140, spreadMs: 3000 },
  /**
   * 엘리트 변종: 몬스터마다 chance 확률로 크고 빛나는 강화판.
   * 확률 = base + perDay·(n-1), 최대 max. 체력·공격 배율, 크기, 처치 보상은 아래 ELITE 표
   */
  eliteChance: { base: 0.04, perDay: 0.012, max: 0.16 },
  /**
   * 밤마다 "많이 나오는 몹": featuredFromDay 일차부터 그날 나올 수 있는 몹 중 featuredCount 종류를 골라 비중 × featuredMul.
   * (날마다 몹 조합이 달라짐. 밤 시작 알림에 표시)
   */
  featured: { fromDay: 2, count: 1, countFromDay: 6, count2: 2, mul: 3 },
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
  /** 28단계: 밤 웨이브는 이만큼씩 한 방향에서 무리로 (무리 안 퍼짐 px) */
  groupSize: 4,
  groupSpread: 70,
  /** 37단계: 무리 안에서도 한 마리씩 이 간격(ms)으로 (한 틱에 여러 마리가 한꺼번에 들어오면 화면이 끊김) */
  groupGapMs: 120,
  /** 38단계: 한 틱(50ms)에 새로 나오는 밤 웨이브·습격 몬스터 최대 수 (화면 한 프레임에 몰려 생기지 않게) */
  maxSpawnPerTick: 3,
} as const;

/** 인원수 보정 표에서 n명 값 (표보다 많으면 마지막 값) */
function perPlayers(table: readonly number[], playerCount: number) {
  const n = Math.max(1, Math.round(playerCount));
  return table[Math.min(n, table.length) - 1];
}

/**
 * 63단계: 인원별 세기 올리기 (1명, 2명, 3명, 4명) — 혼자 ×1.2 · 4명 ×1.3, 2·3명은 그 사이.
 * 몹 수는 렉 때문에 늘리지 않고 (DIFFICULTY.players.countMul · maxAlive 그대로) 체력·공격력에만 곱한다.
 * 밤 몹 · 밤 보스 · 무한 보스 (waveFor) / 수호자 · 최종 보스 (MonsterSystem) / 30일 히든 보스 (skyHp · skyDamageMul) 모두.
 */
export const PARTY_BOOST = {
  hpMul: [1.2, 1.23, 1.27, 1.3],
  damageMul: [1.2, 1.23, 1.27, 1.3],
};

/** 63단계: n명일 때 더 곱하는 체력 · 공격력 배율 */
export function partyBoost(playerCount: number): { hp: number; dmg: number } {
  return { hp: perPlayers(PARTY_BOOST.hpMul, playerCount), dmg: perPlayers(PARTY_BOOST.damageMul, playerCount) };
}

/** n일차 밤: 몬스터 수 / 체력·공격·속도 배율 / 종류 비율 / 엘리트 확률 / 대규모 습격 수 */
// ───────────────────────── 15단계: 난이도 선택 (방 만들 때) ─────────────────────────
// 밤 몬스터 수·체력·피해 배율. 보스·수호자·끝판왕도 hpMul / damageMul 을 함께 받는다.
export type GameDifficulty = "easy" | "normal" | "hard" | "nightmare" | "hell";

// prettier-ignore
export const GAME_DIFFICULTIES: Record<GameDifficulty, { name: string; icon: string; description: string; countMul: number; hpMul: number; damageMul: number }> = {
  easy:   { name: "쉬움",   icon: "🌱", description: "몬스터 수·체력·피해가 크게 줄어요 (처음 하는 친구와 함께)", countMul: 0.55, hpMul: 0.6, damageMul: 0.5 },
  normal: { name: "보통",   icon: "⭐", description: "원래 세기",                                             countMul: 1,    hpMul: 1,   damageMul: 1 },
  hard:   { name: "어려움", icon: "🔥", description: "몬스터가 더 많고 튼튼하고 아파요",                         countMul: 1.4,  hpMul: 1.4, damageMul: 1.35 },
  // 21단계: 어려움보다 위
  nightmare: { name: "악몽", icon: "💀", description: "어려움보다 훨씬 많고 단단하고 아파요 (환생을 많이 한 팀에게)", countMul: 1.8, hpMul: 1.9, damageMul: 1.7 },
  // 63단계: 악몽보다 한 단계 위 (몹 수는 maxAlive 를 넘지 않으니 렉은 같고, 체력·공격력이 더 오름)
  hell: { name: "헬", icon: "☄️", description: "악몽보다 한 단계 위 — 더 많고 단단하고 아파요 · 배고픔·건설도 느려요 (환생 점수 더 많이)", countMul: 2.1, hpMul: 2.5, damageMul: 2.1 },
};
export const GAME_DIFFICULTY_IDS = Object.keys(GAME_DIFFICULTIES) as GameDifficulty[];

export function isGameDifficulty(v: unknown): v is GameDifficulty {
  return typeof v === "string" && v in GAME_DIFFICULTIES;
}

export function difficultyOf(v: unknown) {
  return GAME_DIFFICULTIES[isGameDifficulty(v) ? v : "normal"];
}

/** 34단계: 생존의 낮 몰이(2일차부터 하루 1번, 어려움·악몽 2번)를 없앤 대신 밤 몬스터 수 보정 */
export const NIGHT_SWARM_BONUS = {
  fromDay: 2,
  /** 몬스터 수 × mul */
  mul: 1.1,
  /** 그리고 + flat 마리 (낮 몰이가 많던 어려움·악몽은 더) */
  flat: { easy: 6, normal: 10, hard: 16, nightmare: 20, hell: 24 } as Record<GameDifficulty, number>,
};

export function waveFor(day: number, playerCount: number, difficulty: GameDifficulty = "normal") {
  const d = Math.max(0, day - 1);
  const D = DIFFICULTY;
  const G = difficultyOf(difficulty);
  const countMul = perPlayers(D.players.countMul, playerCount) * G.countMul;
  const baseCount = D.count.base + D.count.linear * d + D.count.quad * d * d;
  // 34단계: 낮 몰이를 없앤 만큼 밤 웨이브를 조금 늘림 (2일차부터: ×mul + 난이도별 flat)
  const nb = NIGHT_SWARM_BONUS;
  const count = day >= nb.fromDay ? Math.round(baseCount * countMul * nb.mul + (nb.flat[difficulty] ?? nb.flat.normal)) : Math.round(baseCount * countMul);
  const pb = partyBoost(playerCount);
  const hpMultiplier = (1 + D.hp.linear * d + D.hp.quad * d * d) * perPlayers(D.players.hpMul, playerCount) * G.hpMul * pb.hp;
  const damageMultiplier = (1 + D.damage.linear * d + D.damage.quad * d * d) * G.damageMul * pb.dmg;
  const speedMultiplier = Math.min(D.speed.max, 1 + D.speed.perDay * d);
  const eliteChance = Math.min(D.eliteChance.max, D.eliteChance.base + D.eliteChance.perDay * d);
  const raidCount = Math.max(Math.round(D.raid.min * countMul), Math.round(count * D.raid.countFrac));
  return { count, hpMultiplier, damageMultiplier, speedMultiplier, eliteChance, raidCount };
}

// ───────────────────────── 날짜별 몹 조합 ─────────────────────────
// fromDay 일차부터 등장. 비중 = weight + perDay·(n-fromDay), 최대 max. 비중이 클수록 자주 나옴.
// 공성 몹(바위곰·풍선 박쥐·고글 두더지)은 3일차부터 섞여 나온다.

// prettier-ignore
export const SPAWN_TABLE: { kind: MonsterKind; fromDay: number; weight: number; perDay: number; max: number }[] = [
  { kind: "zombie",    fromDay: 1, weight: 10, perDay: -0.6, max: 10 },
  { kind: "wolf",      fromDay: 1, weight: 3,  perDay: 0.5,  max: 6 },
  { kind: "skeleton",  fromDay: 2, weight: 1.5, perDay: 0.4, max: 4 },
  { kind: "spider",    fromDay: 2, weight: 1.2, perDay: 0.3, max: 3 },
  { kind: "slime",     fromDay: 2, weight: 1.2, perDay: 0.3, max: 3 },
  { kind: "troll",     fromDay: 3, weight: 0.8, perDay: 0.25, max: 2.5 },
  { kind: "bomb_bat",  fromDay: 3, weight: 1,   perDay: 0.25, max: 2.5 },
  { kind: "mole",      fromDay: 3, weight: 0.8, perDay: 0.2, max: 2 },
  { kind: "shield",    fromDay: 3, weight: 1,   perDay: 0.3, max: 3 },
  { kind: "giant_bat", fromDay: 4, weight: 1,   perDay: 0.3, max: 3 },
  { kind: "shaman",    fromDay: 4, weight: 0.6, perDay: 0.15, max: 1.5 },
];

/** 공성 몹 (건물 우선) */
export const SIEGE_KINDS: MonsterKind[] = ["troll", "bomb_bat", "mole"];

/** n일차 밤 몹 비중표 (featured: 그날 많이 나오는 몹 → 비중 × featured.mul) */
export function rosterFor(day: number, featured: readonly MonsterKind[] = []): { kind: MonsterKind; weight: number }[] {
  const out: { kind: MonsterKind; weight: number }[] = [];
  for (const row of SPAWN_TABLE) {
    if (day < row.fromDay) continue;
    let w = Math.max(0.5, Math.min(row.max, row.weight + row.perDay * (day - row.fromDay)));
    if (featured.includes(row.kind)) w *= DIFFICULTY.featured.mul;
    out.push({ kind: row.kind, weight: w });
  }
  return out;
}

/** n일차 밤에 많이 나올 몹 고르기 (좀비 제외, 그날 나올 수 있는 것 중). rand: 0~1 난수 */
export function pickFeatured(day: number, rand: () => number = Math.random): MonsterKind[] {
  const F = DIFFICULTY.featured;
  if (day < F.fromDay) return [];
  const pool = SPAWN_TABLE.filter((r) => r.kind !== "zombie" && day >= r.fromDay).map((r) => r.kind);
  // 그날 새로 등장하는 몹이 있으면 우선 (새 몹 소개)
  const fresh = SPAWN_TABLE.filter((r) => r.fromDay === day).map((r) => r.kind);
  const n = day >= F.countFromDay ? F.count2 : F.count;
  const out: MonsterKind[] = [];
  const pickFrom = (list: MonsterKind[]) => {
    while (out.length < n && list.length > 0) {
      const k = list.splice(Math.floor(rand() * list.length), 1)[0];
      if (!out.includes(k)) out.push(k);
    }
  };
  pickFrom(fresh);
  pickFrom(pool);
  return out;
}

/** 비중표에서 하나 뽑기 */
export function rollKind(roster: { kind: MonsterKind; weight: number }[], rand: () => number = Math.random): MonsterKind {
  const total = roster.reduce((s, r) => s + r.weight, 0);
  let x = rand() * total;
  for (const r of roster) {
    x -= r.weight;
    if (x <= 0) return r.kind;
  }
  return roster[roster.length - 1]?.kind ?? "zombie";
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
  /** 돌진: 잠깐 멈췄다가 목표 방향으로 빠르게 (부딪힌 플레이어 피해, 건물 큰 피해)
   *  55단계 stunMs: 벽(나무·바위·건물 · 둥지 구역 끝)에 부딪히면 그동안 기절 (공격 기회) */
  | { id: "charge"; name: string; speed: number; durationMs: number; damage: number; windupMs: number; buildingDamage: number; stunMs?: number }
  /** 탄막: 사방으로 뼈 화살. 55단계 gap: 한쪽에 이만큼 탄을 비워 틈을 만듦 (그 틈으로 피함) */
  | { id: "barrage"; name: string; count: number; damage: number; speed: number; range: number; waves: number; gap?: number }
  /** 소환: 주변에 졸개. 55단계 shield: 부른 졸개가 살아 있는 동안 보스에 보호막 (졸개를 다 잡으면 벗겨짐) */
  | { id: "summon"; name: string; kind: MonsterKind; count: number; kinds?: MonsterKind[]; elite?: boolean; shield?: boolean }
  /** 55단계 부채꼴 탄: 가장 가까운 대상 쪽으로 spread(도) 안에 count 발씩 waves 번 (번갈아 반 칸씩 엇갈려 틈이 생김) */
  | { id: "fan"; name: string; count: number; spread: number; damage: number; speed: number; range: number; waves: number; intervalMs: number }
  /** 55단계 장판: 보스 둘레 radius 안 바닥 전체가 delayMs 뒤 터짐 — 미리 표시한 안전지대(safe 개, safeRadius) 안만 무사 */
  | { id: "zones"; name: string; radius: number; safe: number; safeRadius: number; damage: number; delayMs: number }
  /** 순간이동: 플레이어 근처로 */
  | { id: "blink"; name: string; distance: number }
  // ── 9단계 ──
  /** 독 웅덩이: range 안 플레이어 발밑마다 (+ 주변 extra 개) delayMs 뒤 독 장판 */
  | { id: "puddles"; name: string; range: number; extra: number; radius: number; dps: number; durationMs: number; delayMs: number }
  // ── 62단계 수호자 전용 ──
  /** 급강하: 하늘로 날아올라(맞지 않음) 대상 자리에 내려꽂힘 → 둘레 피해 + 불 고리(ringCount 개 장판) */
  | { id: "dive"; name: string; radius: number; damage: number; delayMs: number; buildingDamage: number; ringRadius: number; ringCount: number; ringPuddle: number; ringDps: number; ringMs: number }
  /** 얼음 바닥: 플레이어 발밑(+extra) 에 얼음판 (피해 없음, 위에서는 느려짐 · 65단계) */
  | { id: "icefloor"; name: string; range: number; extra: number; radius: number; delayMs: number; durationMs: number }
  /** 덩굴 채찍: 보스에서 count 갈래 직선 (길이 length, 폭 width) — delayMs 뒤 피해 + rootMs 동안 묶임(느려짐) */
  | { id: "vines"; name: string; count: number; length: number; width: number; damage: number; delayMs: number; rootMs: number }
  /** 분신: 똑같이 생긴 가짜 count 개와 자리를 섞음 (진짜만 그림자). 가짜를 때리면 터져 독, 진짜를 때리면 들킴 */
  | { id: "clones"; name: string; count: number; distance: number; durationMs: number; puddleRadius: number; puddleDps: number; puddleMs: number; caughtStunMs: number }
  /** 나선 탄막: arms 갈래로 intervalMs 마다 쏘며 turn 라디안씩 돎 */
  | { id: "spiral"; name: string; arms: number; waves: number; intervalMs: number; turn: number; damage: number; speed: number; range: number }
  /** 고리 파동: 보스 중심에서 바깥으로 퍼지는 고리 (rings 개, 고리 사이 gap, 두께 width, stepMs 간격) */
  | { id: "nova"; name: string; rings: number; gap: number; width: number; damage: number; delayMs: number; stepMs: number };

/** 패턴 공통 꾸밈/부가 효과 (보스 종류별 테마) */
export interface PatternFx {
  /** 폭발/탄 그림 (불·얼음·독·암흑·혼돈) */
  fx?: "fire" | "ice" | "venom" | "shadow" | "chaos";
  /** 맞은 플레이어를 ms 동안 느리게 (서리) */
  chillMs?: number;
}

/** 끝판왕 페이즈: 체력 비율이 below 이하가 되면 이 페이즈로 (패턴·간격·속도가 바뀜) */
export interface BossPhase {
  below: number;
  name: string;
  patterns: (BossPattern & PatternFx)[];
  everyMul: number;
  speedMul: number;
  /** 페이즈가 바뀔 때 소환하는 졸개 */
  summon?: { kinds: MonsterKind[]; count: number };
  /** 45-2단계 수호자 "화남": 패턴을 시작할 때 이 확률로 다른 패턴 하나를 같이 (섞어 쓰기) */
  mix?: number;
  /** 화남 표시 (💢) · 바뀔 때 무적 시간 (없으면 FINAL.phaseInvulnMs) */
  rage?: boolean;
  invulnMs?: number;
}

export interface BossDef {
  /** 패턴 사이 간격 (ms) */
  patternEveryMs: [number, number];
  patterns: (BossPattern & PatternFx)[];
  /** 끝판왕: 2·3 페이즈 (patterns 가 1페이즈) */
  phases?: BossPhase[];
  /** 패턴을 시작할 수 있는 거리 (기본 650) */
  engage?: number;
  hpMul: number;
  /** 처치 보상: 팀 창고 (보관 한도 무시) */
  reward: Partial<Stock>;
  /** 처치 보상: 모두의 처치 수 + (환생 포인트로 이어짐) */
  bonusKills: number;
  /** 처치 보상: 모두에게 능력 선택 하나 더 */
  bonusPerk: boolean;
}

export const BOSSES = {
  golem: {
    // 45-2단계: 간격 20% 짧게 + 기술 2개 (땅울림 · 두더지 부르기)
    patternEveryMs: [2800, 4400],
    hpMul: 1,
    patterns: [
      { id: "slam", name: "내려찍기", radius: 120, damage: 30, delayMs: 1100, buildingDamage: 150 },
      { id: "boulders", name: "바위 던지기", count: 4, radius: 50, damage: 24, delayMs: 1300, range: 520 },
      { id: "charge", name: "돌진", speed: 330, durationMs: 1100, damage: 28, windupMs: 700, buildingDamage: 250 },
      { id: "nova", name: "땅울림", rings: 3, gap: 80, width: 32, damage: 24, delayMs: 1000, stepMs: 400 },
      { id: "summon", name: "두더지 부르기", kind: "mole", count: 3 },
    ],
    reward: { gold: 12, crystal: 4, iron: 25, copper: 15 },
    bonusKills: 15,
    bonusPerk: true,
  },
  lich: {
    // 45-2단계: 간격 20% 짧게 + 기술 2개 (별사탕 나선 · 냄비 떨구기)
    patternEveryMs: [2400, 3840],
    hpMul: 1,
    patterns: [
      { id: "barrage", name: "별사탕 탄막", count: 14, damage: 12, speed: 260, range: 380, waves: 2 },
      { id: "summon", name: "새총 너구리 소환", kind: "skeleton", count: 4 },
      { id: "blink", name: "순간이동", distance: 150 },
      { id: "spiral", name: "별사탕 나선", arms: 3, waves: 9, intervalMs: 230, turn: 0.34, damage: 11, speed: 240, range: 400 },
      { id: "boulders", name: "냄비 떨구기", count: 4, radius: 46, damage: 18, delayMs: 1200, range: 480 },
    ],
    reward: { gold: 15, crystal: 8, copper: 20, iron: 20 },
    bonusKills: 20,
    bonusPerk: true,
  },
} as Record<BossKind, BossDef>;

// 9단계 수호자·끝판왕 패턴 (둥지 위치·보상은 data/guardians.ts)
Object.assign(BOSSES, {
  // 45-2단계: 기술 3개씩 더 · 간격(쿨타임) 약 35% 짧게 · 체력 50% 아래 "화남" (GUARDIAN_RAGE 표)
  // 55단계: 수호자마다 성격이 다른 기술 2~3개 (돌진형 · 원거리형 · 장판형 · 소환형) + 체력 50% 아래 하나 더 (GUARDIAN_RAGE_EXTRA)
  //        모든 기술은 노란 표시로 미리 알려 줌 · 맵 난이도에 따른 강화는 GUARDIAN_DIFF
  // 62단계: 네 수호자가 완전히 다른 보스 — 기술 3개 + 고유 기믹 1개 (GUARDIAN_GIMMICK) + 체력 50% 아래 모습이 바뀜
  // 불새 = 하늘형: 하늘에서 급강하해 불 고리를 남김 · 기믹: 둥지 둘레 화로 3개를 다 꺼야 보호막이 벗겨짐
  fire_guardian: {
    patternEveryMs: [2100, 2900], hpMul: 1, engage: 560,
    patterns: [
      { id: "dive", name: "불새 급강하", radius: 110, damage: 52, delayMs: 1300, buildingDamage: 260, ringRadius: 150, ringCount: 8, ringPuddle: 34, ringDps: 26, ringMs: 4500, fx: "fire" },
      { id: "fan", name: "불꽃 깃털", count: 7, spread: 80, damage: 26, speed: 320, range: 520, waves: 3, intervalMs: 420, fx: "fire" },
      { id: "boulders", name: "화염 운석", count: 5, radius: 58, damage: 42, delayMs: 1300, range: 560, fx: "fire" },
    ],
    reward: {}, bonusKills: 0, bonusPerk: false,
  },
  // 거북 = 단단한 탱커: 느리지만 등껍질 회전 · 얼음 바닥(느려짐) · 기믹: 등껍질 얼음을 다 깨기 전엔 머리(앞)만 약점
  frost_guardian: {
    patternEveryMs: [2300, 3200], hpMul: 1, engage: 560,
    patterns: [
      { id: "charge", name: "등껍질 회전", speed: 420, durationMs: 1300, damage: 55, windupMs: 900, buildingDamage: 350, stunMs: 1800, fx: "ice", chillMs: 1500 },
      { id: "icefloor", name: "얼음 바닥", range: 560, extra: 4, radius: 78, delayMs: 900, durationMs: 9000, fx: "ice" },
      { id: "barrage", name: "눈꽃 고리", count: 22, damage: 24, speed: 240, range: 480, waves: 2, gap: 4, fx: "ice", chillMs: 2500 },
    ],
    reward: {}, bonusKills: 0, bonusPerk: false,
  },
  // 덩굴 = 장판·속박형: 덩굴 채찍(묶임) · 독 웅덩이 · 독 늪 · 기믹: 분신 셋 중 그림자가 있는 진짜 찾기
  venom_guardian: {
    patternEveryMs: [2300, 3200], hpMul: 1, engage: 540,
    patterns: [
      { id: "vines", name: "덩굴 채찍", count: 5, length: 380, width: 46, damage: 40, delayMs: 1100, rootMs: 1600, fx: "venom" },
      { id: "puddles", name: "독 웅덩이", range: 560, extra: 4, radius: 60, dps: 22, durationMs: 6000, delayMs: 900, fx: "venom" },
      { id: "zones", name: "독 늪 장판", radius: 400, safe: 3, safeRadius: 70, damage: 60, delayMs: 1900, fx: "venom" },
      { id: "clones", name: "분신 셋", count: 2, distance: 170, durationMs: 9000, puddleRadius: 64, puddleDps: 24, puddleMs: 5000, caughtStunMs: 2200, fx: "venom" },
    ],
    reward: {}, bonusKills: 0, bonusPerk: false,
  },
  // 마법사 = 순간이동형: 작고 빠름 · 그림자 걸음 · 암흑 구슬 · 그림자 손 · 기믹: 빛이 없는 곳에서는 맞지 않음
  shadow_guardian: {
    patternEveryMs: [2000, 2800], hpMul: 1, engage: 560,
    patterns: [
      { id: "blink", name: "그림자 걸음", distance: 140 },
      { id: "spiral", name: "암흑 구슬", arms: 4, waves: 10, intervalMs: 240, turn: 0.32, damage: 22, speed: 250, range: 460, fx: "shadow" },
      { id: "boulders", name: "그림자 손", count: 5, radius: 56, damage: 40, delayMs: 1200, range: 540, fx: "shadow" },
    ],
    reward: {}, bonusKills: 0, bonusPerk: false,
  },
  overlord: {
    patternEveryMs: [2600, 3600], hpMul: 1, engage: 900,
    patterns: [
      { id: "barrage", name: "천둥 구슬", count: 24, damage: 26, speed: 280, range: 520, waves: 2, fx: "chaos" },
      { id: "slam", name: "대지 붕괴", radius: 170, damage: 60, delayMs: 1100, buildingDamage: 400, fx: "chaos" },
      { id: "charge", name: "먹구름 돌진", speed: 460, durationMs: 1100, damage: 60, windupMs: 700, buildingDamage: 500, fx: "chaos" },
    ],
    phases: [
      {
        below: 0.66, name: "2페이즈: 네 원소의 분노", everyMul: 0.8, speedMul: 1.15,
        summon: { kinds: ["troll", "shield", "spider", "skeleton"], count: 6 },
        patterns: [
          { id: "boulders", name: "화염 운석우", count: 10, radius: 62, damage: 50, delayMs: 1200, range: 700, fx: "fire" },
          { id: "spiral", name: "혼돈 나선", arms: 5, waves: 12, intervalMs: 200, turn: 0.28, damage: 26, speed: 280, range: 560, fx: "chaos" },
          { id: "nova", name: "서리 파동", rings: 5, gap: 90, width: 36, damage: 45, delayMs: 900, stepMs: 340, fx: "ice", chillMs: 3000 },
          { id: "slam", name: "대지 붕괴", radius: 180, damage: 65, delayMs: 1000, buildingDamage: 400, fx: "chaos" },
          { id: "charge", name: "먹구름 돌진", speed: 500, durationMs: 1100, damage: 65, windupMs: 650, buildingDamage: 500, fx: "chaos" },
        ],
      },
      {
        below: 0.33, name: "3페이즈: 혼돈 각성", everyMul: 0.6, speedMul: 1.35,
        summon: { kinds: ["giant_bat", "bomb_bat", "shaman", "slime"], count: 8 },
        patterns: [
          { id: "blink", name: "차원 도약", distance: 140 },
          { id: "spiral", name: "멸망의 나선", arms: 6, waves: 16, intervalMs: 170, turn: 0.26, damage: 28, speed: 300, range: 600, fx: "shadow" },
          { id: "puddles", name: "역병의 비", range: 700, extra: 6, radius: 62, dps: 26, durationMs: 6000, delayMs: 800, fx: "venom" },
          { id: "nova", name: "종말의 파동", rings: 6, gap: 90, width: 38, damage: 55, delayMs: 800, stepMs: 300, fx: "chaos" },
          { id: "boulders", name: "화염 운석우", count: 14, radius: 64, damage: 55, delayMs: 1100, range: 760, fx: "fire" },
          { id: "barrage", name: "천둥 구슬", count: 30, damage: 28, speed: 300, range: 600, waves: 3, fx: "chaos" },
        ],
      },
    ],
    reward: {}, bonusKills: 0, bonusPerk: false,
  },
} satisfies Partial<Record<BossKind, BossDef>>);

/**
 * 45-2단계: 모서리 수호자 "화남" — 체력이 below 아래로 내려가면
 * 패턴 간격 × everyMul · 이동 속도 × speedMul · 패턴을 시작할 때 mix 확률로 다른 패턴 하나를 같이 (섞어 쓰기)
 * (화가가 그림으로 부른 수호자는 패턴을 안 쓰므로 상관없음)
 */
export const GUARDIAN_RAGE = { below: 0.5, name: "💢 화남!", everyMul: 0.8, speedMul: 1.2, mix: 0, invulnMs: 700 };

/** 55단계: 체력 50% 아래(화남)에서 하나 더 쓰는 기술 */
export const GUARDIAN_RAGE_EXTRA: Record<"fire_guardian" | "frost_guardian" | "venom_guardian" | "shadow_guardian", BossPattern & PatternFx> = {
  fire_guardian: { id: "spiral", name: "불꽃 소용돌이", arms: 3, waves: 10, intervalMs: 230, turn: 0.34, damage: 22, speed: 260, range: 460, fx: "fire" },
  frost_guardian: { id: "nova", name: "서리 파동", rings: 4, gap: 90, width: 36, damage: 40, delayMs: 1000, stepMs: 380, fx: "ice", chillMs: 2500 },
  venom_guardian: { id: "nova", name: "독가루 파동", rings: 4, gap: 88, width: 34, damage: 40, delayMs: 1000, stepMs: 380, fx: "venom" },
  shadow_guardian: { id: "slam", name: "어둠 폭발", radius: 150, damage: 50, delayMs: 1100, buildingDamage: 250, fx: "shadow" },
};

/**
 * 62단계: 수호자 고유 기믹 숫자
 * - fire: 둥지 둘레 화로 count 개 (dist px). 하나라도 타면 보호막 (받는 피해 × GUARDIAN_SHIELD.takeMul). 다 끄면 relightMs 뒤 다시 붙음
 * - frost: 등껍질 얼음 = 최대 체력 × shellFrac. 다 깨기 전엔 머리(앞, headDot) 쪽 공격만 체력이 깎이고 나머지는 얼음만 깎임. turnRate = 머리 돌리는 빠르기 (라디안/초)
 *          65단계: 얼음 바닥 위에서는 이동 속도 × iceSpeedMul (미끄러짐 대신 느려짐)
 * - venom: 분신 기술 (BOSSES.venom_guardian 의 "clones") — 진짜만 그림자
 * - shadow: 빛(조명 건물 · 제단 불꽃 · 무지개빛 · 빛 스킬) 밖에서는 맞지 않음. 스킬을 쓰면 그 둘레 flashRadius 가 flashMs 동안 밝아짐
 *           litMoveMs 동안 계속 빛 안에 있으면 그림자 걸음으로 빠져나가려 함
 */
export const GUARDIAN_GIMMICK = {
  fire: { count: 3, dist: 240, relightMs: 60000 },
  frost: { shellFrac: 0.3, headDot: 0.45, turnRate: 1.0, iceSpeedMul: 0.6 },
  shadow: { flashRadius: 300, flashMs: 5000, hintGapMs: 3000, litMoveMs: 8000 },
};


/**
 * 55단계: 맵 난이도에 따른 수호자 강화 (기본 난이도 배율 위에 더 곱함)
 * - hpMul · damageMul: 체력 · 공격력 / everyMul: 기술 사이 간격 (작을수록 빠름) / tempoMul: 예고 시간 (작을수록 빠름)
 * - mix: 기술을 시작할 때 다른 제자리 기술 하나를 같이 쓸 확률 (높은 난이도에서 섞어 씀)
 */
export const GUARDIAN_DIFF: Record<string, { hpMul: number; damageMul: number; everyMul: number; tempoMul: number; mix: number }> = {
  easy: { hpMul: 0.85, damageMul: 0.85, everyMul: 1.2, tempoMul: 1.15, mix: 0 },
  normal: { hpMul: 1, damageMul: 1, everyMul: 1, tempoMul: 1, mix: 0 },
  // 70단계: 어려움 이상에서 수호자 피해를 더 크게 (헬에서 너무 약했음) — 1.15/1.35/1.6 → 1.4/1.9/2.6
  hard: { hpMul: 1.25, damageMul: 1.4, everyMul: 0.85, tempoMul: 0.9, mix: 0.3 },
  nightmare: { hpMul: 1.6, damageMul: 1.9, everyMul: 0.7, tempoMul: 0.8, mix: 0.5 },
  hell: { hpMul: 2, damageMul: 2.6, everyMul: 0.6, tempoMul: 0.72, mix: 0.65 },
};

/**
 * 70단계: 수호자 지속 피해(불 고리 · 독 웅덩이) — 0.5초마다 한 번에 받는 피해 (맵 난이도별 고정값).
 * 예전에는 dps × 0.5초 에서 방어력(%)·레벨 방어력(고정)이 빠져 1 로 보이던 문제 → 방어력에 줄지 않는 고정값으로.
 */
export const GUARDIAN_DOT: Record<GameDifficulty, number> = { easy: 2, normal: 4, hard: 7, nightmare: 11, hell: 15 };

/** 55단계 소환형 보스 보호막: 부른 졸개가 살아 있는 동안 받는 피해 배율 (0 = 전혀 안 들어감) */
export const GUARDIAN_SHIELD = { takeMul: 0.1 };

for (const k of ["fire_guardian", "frost_guardian", "venom_guardian", "shadow_guardian"] as const) {
  const b = (BOSSES as Record<string, BossDef>)[k];
  const { below, name, everyMul, speedMul, mix, invulnMs } = GUARDIAN_RAGE;
  b.phases = [{ below, name: `${MONSTERS[k].name} ${name}`, everyMul, speedMul, mix, invulnMs, rage: true, patterns: [...b.patterns, GUARDIAN_RAGE_EXTRA[k]] }];
}

/**
 * 45-2단계: 보스 공격 예고 색 (빨간색은 쓰지 않음)
 * - ground: 땅에 떨어지는 것 (원 · 돌진 띠 · 파동 고리) = 노랑
 * - volley: 보스 몸에서 쏘는 탄막 · 소환 = 연노랑 (55단계: 모든 예고를 노란색으로)
 * - safe: 55단계 장판 기술의 안전지대 (연두)
 */
export const BOSS_WARN = { ground: 0xffd84a, volley: 0xffe98a, safe: 0x8dffb0, barrageMs: 650 };

const BOSS_ORDER: BossKind[] = ["golem", "lich"];

/** n일차 밤의 보스 (없으면 null) */
export function bossFor(day: number): BossKind | null {
  if (day <= 0 || day % BOSS_EVERY !== 0) return null;
  return BOSS_ORDER[(day / BOSS_EVERY - 1) % BOSS_ORDER.length];
}

export function isBossKind(kind: string): kind is BossKind {
  return kind in BOSSES;
}

/** 14단계: 보스 패턴 표의 피해 값(damage·buildingDamage·dps)만 배율을 곱한 복사본 (15일차 끝판왕 3배) */
export function scaleBossDamage(def: BossDef, mul: number): BossDef {
  const scale = <T extends object>(p: T): T => {
    const out = { ...p } as Record<string, unknown>;
    for (const k of ["damage", "buildingDamage", "dps"]) if (typeof out[k] === "number") out[k] = Math.round((out[k] as number) * mul);
    return out as T;
  };
  return {
    ...def,
    patterns: def.patterns.map(scale),
    phases: def.phases?.map((ph) => ({ ...ph, patterns: ph.patterns.map(scale) })),
  };
}

/** 55단계: 보스 기술 예고 시간(delayMs · windupMs · intervalMs · stepMs)에 배율 (난이도가 높을수록 빨라짐) */
export function scaleBossTempo(def: BossDef, mul: number): BossDef {
  if (mul === 1) return def;
  const scale = <T extends object>(p: T): T => {
    const out = { ...p } as Record<string, unknown>;
    for (const k of ["delayMs", "windupMs", "intervalMs", "stepMs"]) if (typeof out[k] === "number") out[k] = Math.max(250, Math.round((out[k] as number) * mul));
    return out as T;
  };
  return {
    ...def,
    patterns: def.patterns.map(scale),
    phases: def.phases?.map((ph) => ({ ...ph, patterns: ph.patterns.map(scale) })),
  };
}

/**
 * 33단계: 몬스터가 건물을 노리는 규칙 (모든 몬스터 · 생존과 모험 공통)
 * - 가장 가까운 플레이어(봇 포함)가 playerNear 보다 멀고, scan 안에 건물이 있으면 그 건물을 친다.
 * - 둥지 몬스터(수호자·졸개)는 둥지 범위(leash) 안의 건물만 노린다.
 * - 건물 부수기 몬스터(공성 몹)는 예전처럼 플레이어보다 건물을 먼저 노린다.
 */
export const BUILDING_AGGRO = {
  /** 이 안에 플레이어가 있으면 플레이어를 먼저 노림 (px) */
  playerNear: 7 * 32,
  /** 몬스터에서 이 거리 안의 건물만 노림 (px) */
  scan: 9 * 32,
  /** 노릴 건물을 다시 고르는 간격 (ms) */
  retargetMs: 700,
  /** 포탑: 자기를 때린 몬스터를 이 시간 동안 먼저 노림 (ms) */
  turretRevengeMs: 6000,
};
