// ───────────────────────── 건물 데이터 ─────────────────────────
// 한 줄이 건물 하나. 숫자만 바꾸면 밸런스가 바뀌고, 줄을 추가하면 새 건물이 생긴다.
// (새 건물은 client/src/textures.ts 에 같은 이름의 텍스처를 그려 주면 된다. 없으면 기본 상자로 그림)
//
// 기능은 필드로 조합한다:
//   passable   : 지나갈 수 있는 쪽 (문 = 플레이어만, 함정 = 둘 다)
//   requires   : 기술 단계. 이 건물들이 완성돼 있어야 지을 수 있다
//   light      : 밤에 밝히는 반경
//   trap       : 위에 올라선 몬스터에게 피해 (쓸 때마다 함정도 닳음)
//   turret     : 사거리 안 가장 가까운 몬스터에게 화살
//   production : 주기마다 자원 생산 (consumes 가 있으면 소비해서 변환 = 제련)
//   storage    : 창고 보관량 증가
//   spawnPoint : 아침에 쓰러졌던 사람이 여기서 부활
//   heal       : 주변 플레이어 체력 회복
//   smelter    : 화로. 창고의 광석을 SMELT_RECIPES (resources.ts) 순서대로 번갈아 제련
//   harvester  : 주변 나무/돌/광석을 주기마다 1씩 캐서 창고로 (공격 없음)
//   forge      : 대장간. 근처에서 팀 무기 강화 (WEAPON_UPGRADES)
//   vision     : 감시탑. 근처에 서 있으면 화면이 넓어짐 (시야 확장)
//   thorns     : 가시 벽. 닿아 있는 몬스터에게 주기마다 피해
//   aura       : 화염 포탑. 사거리 안 몬스터 모두에게 주기마다 피해
//   cleanse    : 회복 토템. 범위 안 플레이어는 독에 걸리지 않음 (heal 과 함께)
//   buff       : 버프 깃발. 범위 안 플레이어 공격력 ×damageMul
//   repairer   : 수리 로봇 작업장. 주기마다 범위 안 가장 많이 부서진 건물 수리 (13-A: 재료 소모 없음)
//   boost      : 우물. 범위 안 농장 생산 속도 ×mul, 밤에도 생산
//   teleport   : 텔레포트 패드. 지은 순서대로 2개씩 연결 (1↔2, 3↔4 …), 올라서면 짝 패드로 이동
//
// 기술 단계 (requires 로 정해짐):
//   1단계 기본   : 나무 벽 · 돌 벽 · 문 · 작업대 · 창고 · 모닥불 · 침대
//   2단계 작업대 : 가시 함정 · 화살 포탑 · 화로 · 농장 · 치료소 · 감시탑
//   3단계 화로   : 철 벽 · 감속 함정 · 대장간 · 자동 채집기 · 조명탑      (철·구리)
//   4단계 대장간 : 금 벽 · 폭발 함정 · 대포 포탑 · 마법 포탑              (금·수정)
//   8-B 추가     : 바리케이드(1단계) · 가시 벽 · 우물 · 회복 토템(2단계)
//                  화염 포탑 · 얼음 포탑 · 수리 로봇 작업장(3단계) · 버프 깃발 · 텔레포트 패드(4단계)

import type { ResourceType, Stock } from "./resources";

export type BuildingCategory = "defense" | "trap" | "production" | "survival" | "decor";

export const BUILDING_CATEGORIES: { id: BuildingCategory; name: string; icon: string }[] = [
  { id: "defense", name: "벽", icon: "🛡️" },
  { id: "trap", name: "함정·포탑", icon: "🏹" },
  { id: "production", name: "생산·편의", icon: "⚒️" },
  { id: "survival", name: "생존·지원", icon: "🔥" },
  { id: "decor", name: "꾸미기", icon: "🌷" },
];

export type BuildingKind =
  | "wood_wall" | "stone_wall" | "door" | "iron_wall" | "gold_wall"
  | "spike_trap" | "slow_trap" | "explosive_trap" | "arrow_turret" | "cannon_turret" | "magic_turret"
  | "workbench" | "furnace" | "farm" | "storage" | "blacksmith" | "auto_harvester"
  | "campfire" | "bed" | "healer" | "watchtower" | "lamp_tower"
  // 8-B
  | "barricade" | "spike_wall" | "flame_turret" | "frost_turret"
  | "heal_totem" | "war_banner" | "repair_workshop" | "well" | "teleport_pad"
  // 15단계: 꾸미기 (기능 없이 예쁘기만)
  | "deco_flowerbed" | "deco_fountain" | "deco_flag" | "deco_lanterns"
  // 18단계: 모험 모드 상점 (2x2)
  | "shop"
  // 19단계: 꾸미기 8종 추가 · 펫 마당 (펫 집 · 울타리 · 밥그릇 · 물그릇)
  | "deco_bench" | "deco_swing" | "deco_picnic" | "deco_mailbox" | "deco_lamp" | "deco_flower_arch" | "deco_duck_pond" | "deco_rainbow"
  | "pet_house" | "fence_h" | "fence_v" | "fence_gate" | "bowl_food" | "bowl_water"
  // 42단계: 숨은 화가 전용 그림 복권 이젤
  | "easel"
  // 60단계: 30일 히든 보스가 나와 있을 때만
  | "sky_ballista";

export interface BuildingDef {
  name: string;
  icon: string;
  category: BuildingCategory;
  description: string;
  cost: Partial<Stock>;
  maxHp: number;
  /**
   * 다 짓는 데 걸리는 시간(초, 보통 난이도). 짓는 동안에는 기능이 꺼져 있고 체력도 낮다.
   * 61단계: 스타크래프트 SCV 건설 시간의 절반쯤 — 벽·작은 건물 5~8 · 보급/창고류 10 · 포탑 9~12 · 생산 20~23 · 큰 건물 30~35.
   * 맵 난이도 배율은 BUILD_TIME_MUL (건설 봇 · 배치도도 같은 시간)
   */
  buildTime: number;
  requires?: BuildingKind[];
  passable?: { player?: boolean; monster?: boolean };
  light?: number;
  /**
   * 함정: 위에 올라선 몬스터에게 피해. 쓸 때마다 wear 만큼 닳음.
   * slow: 밟은 몬스터를 느리게 (속도 배율 mul, ms 동안)
   * explode: 밟으면 터져서 반경 안 몬스터 모두에게 피해를 주고 사라짐 (한 번 쓰고 끝)
   */
  trap?: { damage: number; cooldownMs: number; wear: number; slow?: { mul: number; ms: number }; explode?: { radius: number } };
  /**
   * 포탑: 사거리 안 가장 가까운 몬스터를 쏨.
   * splash: 맞은 자리 반경 안 모두에게 피해 (대포) / chain: 가까운 다른 몬스터로 번개가 튐 (마법)
   */
  turret?: {
    range: number; damage: number; cooldownMs: number; projectile?: "arrow" | "cannon" | "magic" | "frost";
    splash?: number; chain?: { count: number; range: number };
    /** 얼음: 맞은 몬스터 감속 (속도 × mul, ms 동안) */
    slow?: { mul: number; ms: number };
  };
  /** 가시 벽: 닿아 있는(가장자리 사이 reach px 안) 몬스터에게 intervalMs 마다 피해 */
  thorns?: { damage: number; intervalMs: number; reach: number };
  /** 화염 포탑: 사거리 안 몬스터 모두에게 intervalMs 마다 피해 */
  aura?: { range: number; damage: number; intervalMs: number };
  /** 회복 토템: 범위(heal.radius) 안 플레이어 독 면역 + 걸린 독 해제 */
  cleanse?: boolean;
  /** 버프 깃발: 범위 안 플레이어 공격 피해 × damageMul */
  buff?: { radius: number; damageMul: number };
  /** 수리 로봇: intervalMs 마다 범위 안 가장 많이 부서진 건물 amount 수리 (13-A: 재료 소모 없음) */
  repairer?: { radius: number; amount: number; intervalMs: number };
  /** 우물: 범위 안 농장 생산 속도 × mul, 밤에도 생산 */
  boost?: { radius: number; mul: number; night: boolean };
  /** 텔레포트 패드 (같은 사람이 다시 쓰려면 cooldownMs) */
  teleport?: { cooldownMs: number };
  production?: { intervalMs: number; gives: Partial<Record<ResourceType, number>>; consumes?: Partial<Record<ResourceType, number>>; dayOnly?: boolean };
  smelter?: boolean;
  /** mul: 한 번 캘 때 채집량 배율 (사람이 캐는 것보다 적게) */
  harvester?: { radius: number; intervalMs: number; amount: number };
  forge?: boolean;
  vision?: { radius: number; zoom: number };
  storage?: number;
  spawnPoint?: boolean;
  heal?: { radius: number; perSec: number };
  /** 18단계: 차지하는 칸 수 (한 변, 기본 1). (tx, ty) 는 왼쪽 위 칸 */
  size?: number;
  /** 18단계: 모험 모드에서만 지을 수 있음 */
  adventureOnly?: boolean;
  /** 18단계: 한 세계에 하나만 */
  unique?: boolean;
  /** 19단계: 다시 짓지 않고 옮기기 · 돌리기 가능 (꾸미기 · 펫 마당) */
  movable?: boolean;
  /** 42단계: 이 직업만 지을 수 있음 */
  classOnly?: string;
  /** 42단계: 그림 복권 (누구나 가까이서 긁기) */
  lottery?: boolean;
  /** 60단계: 30일 히든 보스가 나와 있는 동안만 지을 수 있음 (용이 사라지면 같이 사라짐) */
  skyOnly?: boolean;
}

/**
 * 28단계: 포탑이 보스·수호자·AI 플레이어를 쏠 때 (체력이 수천~수만이라 그냥 쏘면 거의 안 닳아 보임)
 * 한 발 피해 = max(포탑 피해 × damageMul, 상대 최대 체력 × maxHpFrac)
 */
export const TURRET_VS_BIG = { damageMul: 3, maxHpFrac: 0.002 } as const;

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  // ── 벽 ──
  wood_wall: {
    name: "나무 벽", icon: "🚧", category: "defense", description: "기본 벽",
    cost: { wood: 5 }, maxHp: 150, buildTime: 5,
  },
  stone_wall: {
    name: "돌 벽", icon: "🧱", category: "defense", description: "튼튼한 벽",
    cost: { stone: 5 }, maxHp: 400, buildTime: 7,
  },
  door: {
    name: "문", icon: "🚪", category: "defense", description: "플레이어만 통과",
    cost: { wood: 8 }, maxHp: 150, buildTime: 6, passable: { player: true },
  },
  iron_wall: {
    name: "철 벽", icon: "⛓️", category: "defense", description: "아주 튼튼한 벽",
    cost: { iron: 3, stone: 2 }, maxHp: 900, buildTime: 8, requires: ["furnace"],
  },
  barricade: {
    name: "바리케이드", icon: "⚠️", category: "defense", description: "싸고 빨리 짓지만 약함 (급할 때)",
    cost: { wood: 2 }, maxHp: 70, buildTime: 5,
  },
  spike_wall: {
    name: "가시 벽", icon: "🌵", category: "defense", description: "닿은 몬스터에게 피해 (0.7초마다 8)",
    cost: { wood: 6, stone: 6 }, maxHp: 320, buildTime: 7, requires: ["workbench"],
    thorns: { damage: 8, intervalMs: 700, reach: 10 },
  },
  gold_wall: {
    name: "금 벽", icon: "🏰", category: "defense", description: "가장 튼튼한 벽 (보스도 오래 버팀)",
    cost: { gold: 3, stone: 6 }, maxHp: 1800, buildTime: 8, requires: ["blacksmith"],
  },

  // ── 함정 · 포탑 ──
  spike_trap: {
    name: "가시 함정", icon: "📌", category: "trap", description: "밟은 몬스터에게 피해",
    cost: { wood: 6, stone: 3 }, maxHp: 120, buildTime: 6, requires: ["workbench"],
    passable: { player: true, monster: true },
    trap: { damage: 12, cooldownMs: 800, wear: 4 },
  },
  slow_trap: {
    name: "감속 함정", icon: "🕸️", category: "trap", description: "밟은 몬스터 60% 감속 (1.5초)",
    cost: { wood: 6, copper: 2 }, maxHp: 160, buildTime: 6, requires: ["furnace"],
    passable: { player: true, monster: true },
    trap: { damage: 0, cooldownMs: 300, wear: 1, slow: { mul: 0.4, ms: 1500 } },
  },
  explosive_trap: {
    name: "폭발 함정", icon: "💣", category: "trap", description: "밟으면 폭발 (주변 피해 70, 1회용)",
    cost: { copper: 3, stone: 5, gold: 1 }, maxHp: 60, buildTime: 7, requires: ["blacksmith"],
    passable: { player: true, monster: true },
    trap: { damage: 70, cooldownMs: 0, wear: 0, explode: { radius: 80 } },
  },
  arrow_turret: {
    name: "화살 포탑", icon: "🏹", category: "trap", description: "자동으로 화살 발사",
    cost: { wood: 15, iron: 4 }, maxHp: 250, buildTime: 9, requires: ["workbench"],
    turret: { range: 230, damage: 9, cooldownMs: 900, projectile: "arrow" },
  },
  cannon_turret: {
    name: "대포 포탑", icon: "💥", category: "trap", description: "느리지만 범위 피해",
    cost: { iron: 8, copper: 6, stone: 10 }, maxHp: 400, buildTime: 11, requires: ["blacksmith"],
    turret: { range: 250, damage: 32, cooldownMs: 2400, projectile: "cannon", splash: 60 },
  },
  flame_turret: {
    name: "화염 포탑", icon: "🌋", category: "trap", description: "가까운 몬스터 모두를 태움 (범위 115)",
    cost: { iron: 5, copper: 4, stone: 8 }, maxHp: 320, buildTime: 10, requires: ["furnace"], light: 120,
    aura: { range: 115, damage: 7, intervalMs: 500 },
  },
  frost_turret: {
    name: "얼음 포탑", icon: "❄️", category: "trap", description: "맞은 몬스터 50% 감속 (2초)",
    cost: { iron: 4, copper: 5, stone: 6 }, maxHp: 280, buildTime: 10, requires: ["furnace"],
    turret: { range: 220, damage: 6, cooldownMs: 1000, projectile: "frost", slow: { mul: 0.5, ms: 2000 } },
  },
  magic_turret: {
    name: "마법 포탑", icon: "🔮", category: "trap", description: "번개가 3마리에게 튐",
    cost: { crystal: 4, gold: 2, copper: 4 }, maxHp: 350, buildTime: 12, requires: ["blacksmith"],
    turret: { range: 280, damage: 16, cooldownMs: 1100, projectile: "magic", chain: { count: 3, range: 120 } },
  },

  // ── 생산 ──
  workbench: {
    name: "작업대", icon: "🛠️", category: "production", description: "2단계 건물이 열림",
    cost: { wood: 20, stone: 5 }, maxHp: 200, buildTime: 20,
  },
  furnace: {
    name: "화로", icon: "♨️", category: "production", description: "광석 제련 (철·구리·금·수정), 3단계 열림",
    cost: { stone: 20 }, maxHp: 300, buildTime: 21, requires: ["workbench"], light: 110,
    smelter: true,
  },
  farm: {
    name: "농장", icon: "🌾", category: "production", description: "낮에 식량 1 (5초)",
    cost: { wood: 10 }, maxHp: 80, buildTime: 10, requires: ["workbench"], passable: { player: true },
    production: { intervalMs: 5000, gives: { food: 1 }, dayOnly: true },
  },
  storage: {
    name: "창고", icon: "📦", category: "production", description: "자원 보관량 +100",
    cost: { wood: 25, stone: 10 }, maxHp: 250, buildTime: 10, storage: 100,
  },
  blacksmith: {
    name: "대장간", icon: "⚒️", category: "production", description: "근처에서 팀 무기 강화 (G), 4단계 열림",
    cost: { stone: 20, iron: 8, copper: 4 }, maxHp: 350, buildTime: 23, requires: ["furnace"], light: 90,
    forge: true,
  },
  auto_harvester: {
    name: "자동 채집기", icon: "⚙️", category: "production", description: "공격은 안 해요 · 주변 자원을 3초마다 1씩 캠",
    cost: { wood: 10, iron: 6, copper: 4 }, maxHp: 200, buildTime: 21, requires: ["furnace"],
    harvester: { radius: 110, intervalMs: 3000, amount: 1 },
  },

  well: {
    name: "우물", icon: "⛲", category: "production", description: "주변 농장 생산 1.6배 + 밤에도 생산",
    cost: { stone: 12, wood: 6 }, maxHp: 220, buildTime: 10, requires: ["workbench"],
    boost: { radius: 160, mul: 1.6, night: true },
  },
  teleport_pad: {
    name: "텔레포트 패드", icon: "🌀", category: "production", description: "지은 순서대로 2개씩 연결, 올라서면 이동",
    cost: { crystal: 1, copper: 4, stone: 6 }, maxHp: 200, buildTime: 22, requires: ["blacksmith"],
    passable: { player: true, monster: true }, light: 70,
    teleport: { cooldownMs: 1500 },
  },

  shop: {
    name: "상점", icon: "🏪", category: "production", description: "알파카 상인이 와요 · 코인으로 사고팔기 (가까이서 G)",
    cost: { wood: 30, stone: 20 }, maxHp: 600, buildTime: 32, size: 2, adventureOnly: true, unique: true, light: 140,
  },

  // 42단계: 숨은 화가 전용 · 한 판에 하나 — 누구나 가까이서 "긁기" (한 사람 하루 3장, 게임 안 재료로만)
  easel: {
    name: "그림 복권 이젤", icon: "🎨", category: "production", description: "숨은 화가만 · 하나만 · 가까이서 긁기 (한 사람 하루 3장)",
    cost: { wood: 20, stone: 10 }, maxHp: 300, buildTime: 20, unique: true, classOnly: "painter", lottery: true, movable: true,
  },

  // 60단계: 30일 히든 보스가 나와 있는 동안만 — 머리를 자동으로 겨눔 (쏘는 법은 SKY.ballista)
  sky_ballista: {
    name: "별 사냥 노포", icon: "🌠", category: "trap", description: "용이 나와 있을 때만 · 용 머리를 자동으로 겨눔 · 별가루를 넣으면 큰 화살",
    cost: { wood: 30, stone: 20 }, maxHp: 500, buildTime: 12, skyOnly: true,
  },

  // ── 생존 · 지원 ──
  deco_flowerbed: {
    name: "꽃밭", icon: "🌷", category: "decor", description: "기능 없음 · 예쁜 꽃밭 (지나갈 수 있음)",
    cost: { wood: 3 }, maxHp: 40, buildTime: 5, passable: { player: true, monster: true },
  },
  deco_fountain: {
    name: "분수", icon: "⛲", category: "decor", description: "기능 없음 · 졸졸 흐르는 분수",
    cost: { stone: 5 }, maxHp: 80, buildTime: 6,
  },
  deco_flag: {
    name: "깃발", icon: "🚩", category: "decor", description: "기능 없음 · 펄럭이는 깃발 (지나갈 수 있음)",
    cost: { wood: 2 }, maxHp: 40, buildTime: 5, passable: { player: true, monster: true },
  },
  deco_lanterns: {
    name: "등불 줄", icon: "🏮", category: "decor", description: "기능 없음 · 반짝이는 등불 장식 (지나갈 수 있음)",
    cost: { wood: 3 }, maxHp: 40, buildTime: 5, passable: { player: true, monster: true },
  },
  // 19단계: 꾸미기 8종 (그네는 앉으면 흔들림 · 오리 연못 · 우체통은 하루 한 번 편지 · 가로등은 밤에 빛)
  deco_bench: {
    name: "쿠션 벤치", icon: "💺", category: "decor", description: "분홍 쿠션 벤치 (지나갈 수 있음)",
    cost: { wood: 6 }, maxHp: 60, buildTime: 5, passable: { player: true, monster: true },
  },
  deco_swing: {
    name: "그네", icon: "🎠", category: "decor", description: "올라서면 흔들흔들 (지나갈 수 있음)",
    cost: { wood: 10 }, maxHp: 60, buildTime: 6, passable: { player: true, monster: true },
  },
  deco_picnic: {
    name: "피크닉 돗자리", icon: "🧺", category: "decor", description: "맛있는 소풍 돗자리 (지나갈 수 있음)",
    cost: { wood: 4, food: 4 }, maxHp: 40, buildTime: 5, passable: { player: true, monster: true },
  },
  deco_mailbox: {
    name: "우체통", icon: "📮", category: "decor", description: "하루에 한 번 편지(작은 선물)가 와요",
    cost: { wood: 6, stone: 2 }, maxHp: 80, buildTime: 6, unique: true,
  },
  deco_lamp: {
    name: "가로등", icon: "🏮", category: "decor", description: "밤에 은은하게 빛나요",
    cost: { stone: 6, wood: 2 }, maxHp: 80, buildTime: 6, light: 200,
  },
  deco_flower_arch: {
    name: "꽃 아치", icon: "💐", category: "decor", description: "알록달록 꽃 아치 (지나갈 수 있음)",
    cost: { wood: 8, food: 2 }, maxHp: 60, buildTime: 6, passable: { player: true, monster: true },
  },
  deco_duck_pond: {
    name: "오리 연못", icon: "🐤", category: "decor", description: "아기 오리가 헤엄쳐요",
    cost: { stone: 10 }, maxHp: 100, buildTime: 7,
  },
  deco_rainbow: {
    name: "무지개 구름", icon: "🌈", category: "decor", description: "반짝이는 무지개 (지나갈 수 있음)",
    cost: { wood: 10, stone: 10 }, maxHp: 80, buildTime: 7, passable: { player: true, monster: true },
  },
  // 19단계 펫 마당 (21단계: 생존 모드에서도): 펫 집이 있으면 펫을 여러 마리 키우고, 쉬는 펫이 집 근처에서 놂
  pet_house: {
    name: "펫 집", icon: "🏠", category: "decor", description: "펫 마당 · 펫을 여러 마리 키워요 (데리고 다닐 펫 바꾸기)",
    cost: { wood: 25, stone: 10 }, maxHp: 300, buildTime: 30, size: 2, unique: true,
  },
  fence_h: {
    name: "울타리 (가로)", icon: "🚧", category: "decor", description: "펫 마당 울타리 · 돌리면 세로",
    cost: { wood: 2 }, maxHp: 80, buildTime: 5,
  },
  fence_v: {
    name: "울타리 (세로)", icon: "🚧", category: "decor", description: "펫 마당 울타리 · 돌리면 가로",
    cost: { wood: 2 }, maxHp: 80, buildTime: 5,
  },
  fence_gate: {
    name: "울타리 문", icon: "🚪", category: "decor", description: "사람만 지나가는 울타리 문",
    cost: { wood: 4 }, maxHp: 100, buildTime: 5, passable: { player: true },
  },
  bowl_food: {
    name: "밥그릇", icon: "🥣", category: "decor", description: "펫 쿠키를 넣으면 쉬는 펫 기분·경험치 UP",
    cost: { wood: 2, stone: 2 }, maxHp: 40, buildTime: 5, passable: { player: true, monster: true },
  },
  bowl_water: {
    name: "물그릇", icon: "💧", category: "decor", description: "근처 펫 기분이 천천히 내려가요",
    cost: { stone: 3 }, maxHp: 40, buildTime: 5, passable: { player: true, monster: true },
  },
  campfire: {
    name: "모닥불", icon: "🔥", category: "survival", description: "넓게 밝힘",
    cost: { wood: 10 }, maxHp: 60, buildTime: 5, light: 420,
  },
  bed: {
    name: "침대", icon: "🛏️", category: "survival", description: "아침에 여기서 부활",
    cost: { wood: 15 }, maxHp: 100, buildTime: 6, passable: { player: true }, spawnPoint: true,
  },
  healer: {
    name: "치료소", icon: "💚", category: "survival", description: "주변 체력 회복 (초당 4)",
    cost: { wood: 20, stone: 10, food: 10 }, maxHp: 200, buildTime: 10, requires: ["workbench"],
    heal: { radius: 110, perSec: 4 },
  },
  watchtower: {
    name: "감시탑", icon: "🗼", category: "survival", description: "근처에 서면 시야가 넓어짐",
    cost: { wood: 25, stone: 10 }, maxHp: 300, buildTime: 10, requires: ["workbench"], light: 160,
    vision: { radius: 96, zoom: 0.68 },
  },
  heal_totem: {
    name: "회복 토템", icon: "🗿", category: "survival", description: "주변 회복 (초당 2) + 독 면역",
    cost: { wood: 15, stone: 10, food: 5 }, maxHp: 220, buildTime: 10, requires: ["workbench"], light: 80,
    heal: { radius: 140, perSec: 2 }, cleanse: true,
  },
  repair_workshop: {
    name: "수리 로봇 작업장", icon: "🤖", category: "survival", description: "주변 건물 자동 수리 (2초마다 30, 재료 소모 없음)",
    cost: { iron: 6, copper: 5, stone: 10 }, maxHp: 260, buildTime: 22, requires: ["furnace"],
    repairer: { radius: 200, amount: 30, intervalMs: 2000 },
  },
  war_banner: {
    name: "버프 깃발", icon: "🚩", category: "survival", description: "주변 플레이어 공격력 +25%",
    cost: { gold: 2, copper: 4, wood: 10 }, maxHp: 200, buildTime: 10, requires: ["blacksmith"],
    buff: { radius: 150, damageMul: 1.25 },
  },
  lamp_tower: {
    name: "조명탑", icon: "💡", category: "survival", description: "모닥불보다 훨씬 넓게 밝힘",
    cost: { stone: 8, iron: 3, copper: 3 }, maxHp: 220, buildTime: 10, requires: ["furnace"], light: 680,
  },
};

/**
 * 대장간 무기 강화 (팀 공용, 이번 판 한정). index 0 = 1강.
 * damage: 그 단계까지의 총 추가 피해 (근접·활·스킬 모두)
 */
export const WEAPON_UPGRADES: { cost: Partial<Stock>; damage: number }[] = [
  { cost: { iron: 10, copper: 5 }, damage: 3 },
  { cost: { copper: 10, gold: 3 }, damage: 6 },
  { cost: { gold: 8, crystal: 2 }, damage: 10 },
  { cost: { gold: 12, crystal: 6 }, damage: 15 },
  { cost: { gold: 15, crystal: 12 }, damage: 21 },
  // 13-A: 6~8강은 비용이 확 비싸다 (금·수정 수십 개 → 창고를 더 지어야 모을 수 있음)
  { cost: { gold: 30, crystal: 25 }, damage: 28 },
  { cost: { gold: 50, crystal: 40 }, damage: 36 },
  { cost: { gold: 80, crystal: 60 }, damage: 46 },
];

export function weaponBonus(level: number): number {
  return level <= 0 ? 0 : WEAPON_UPGRADES[Math.min(level, WEAPON_UPGRADES.length) - 1].damage;
}

/** 대장간에서 강화할 수 있는 거리 */
export const FORGE_RANGE = 128;

export const BUILDING_KINDS = Object.keys(BUILDINGS) as BuildingKind[];

export function isBuildingKind(v: unknown): v is BuildingKind {
  return typeof v === "string" && v in BUILDINGS;
}

export function buildingsIn(category: BuildingCategory, adventure = false, cls?: string, sky = false): BuildingKind[] {
  // 42단계: 직업 전용 건물(그림 복권 이젤)은 cls 를 넘기면 그 직업에게만 (서버 쪽 목록 등 cls 없이 부르면 모두)
  // 60단계: 용이 나와 있을 때만 짓는 건물은 sky 일 때만
  return BUILDING_KINDS.filter((k) => BUILDINGS[k].category === category && (adventure || !BUILDINGS[k].adventureOnly) && (!BUILDINGS[k].classOnly || cls === undefined || BUILDINGS[k].classOnly === cls) && (!BUILDINGS[k].skyOnly || sky));
}

/**
 * 60단계: 용이 나와 있을 때만 짓는 건물(별 사냥 노포)의 값 · 짓는 빠르기 — 건설가는 반값 · 2배 빠르게, 다른 직업은 그대로.
 * (평소 건설가 할인 · 빠르기 대신 이 값. 레벨 · 능력 할인은 그대로 곱함)
 */
export const SKY_BUILD = { builderCostMul: 0.5, builderSpeedMul: 2 } as const;
export function skyBuildMuls(kind: string, cls: string, classCostMul: number, classSpeedMul: number, costMul: number, speedMul: number): { cost: number; speed: number } {
  if (!BUILDINGS[kind as BuildingKind]?.skyOnly) return { cost: costMul, speed: speedMul };
  const b = cls === "builder";
  return {
    cost: (costMul / (classCostMul || 1)) * (b ? SKY_BUILD.builderCostMul : 1),
    speed: (speedMul / (classSpeedMul || 1)) * (b ? SKY_BUILD.builderSpeedMul : 1),
  };
}

/** 18단계: 건물이 차지하는 칸들 ((tx, ty) = 왼쪽 위) */
// 58단계: 55-9단계의 "포탑끼리 붙여 짓기 금지"는 없앰 — 포탑도 다른 건물처럼 바로 옆에 지을 수 있음
//   (원래 뜻은 포탑이 ×10·×100 으로 합쳐지지 않게 → 포탑은 합치기에서 뺌: MERGE.kinds)

/** 공격 건물(포탑)인가 */
export function isTurretKind(kind: string): boolean {
  return !!BUILDINGS[kind as BuildingKind]?.turret;
}

export function buildingTiles(kind: string, tx: number, ty: number): { tx: number; ty: number }[] {
  const n = BUILDINGS[kind as BuildingKind]?.size ?? 1;
  const out: { tx: number; ty: number }[] = [];
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) out.push({ tx: tx + dx, ty: ty + dy });
  return out;
}

/** 건물 가운데 (px) */
export function buildingCenter(kind: string, tx: number, ty: number, tile = 32): { x: number; y: number } {
  const n = BUILDINGS[kind as BuildingKind]?.size ?? 1;
  return { x: (tx + n / 2) * tile, y: (ty + n / 2) * tile };
}

/** 철거하면 돌려받는 비율 */
export const DEMOLISH_REFUND = 0.5;

/** 철거 환불량 (원래 비용 기준, 내림) */
export function refundFor(kind: BuildingKind): Partial<Stock> {
  const refund: Partial<Stock> = {};
  for (const [id, amount] of Object.entries(BUILDINGS[kind].cost) as [ResourceType, number][]) {
    const r = Math.floor(amount * DEMOLISH_REFUND);
    if (r > 0) refund[id] = r;
  }
  return refund;
}

/** 이 건물이 이동하는 쪽(플레이어/몬스터)을 막는가 */
export type Mover = "player" | "monster";
export function blocksMover(kind: string, mover: Mover): boolean {
  const def = BUILDINGS[kind as BuildingKind];
  if (!def) return true;
  return !def.passable?.[mover];
}

/** 17단계: 건설 바 툴팁/건물 정보창에 보여 줄 자세한 설명 (모든 건물) */
export const BUILDING_HELP: Record<BuildingKind, string> = {
  wood_wall: "몬스터 길을 막는 가장 기본 벽이에요. 싸고 빨리 지어지지만 약해서 자주 고쳐야 해요.",
  stone_wall: "나무 벽보다 훨씬 튼튼한 벽이에요. 밤이 깊어지면 주 방어선으로 쓰기 좋아요.",
  door: "플레이어만 지나갈 수 있고 몬스터는 막아요. 울타리 안팎을 드나드는 출입구로 쓰세요.",
  iron_wall: "철로 만든 아주 튼튼한 벽이에요. 힘센 몬스터가 모이는 곳에 세우세요.",
  barricade: "아주 싸고 금방 지어지는 임시 벽이에요. 체력이 약해서 급할 때 구멍을 막는 용도예요.",
  spike_wall: "벽이면서 닿아 있는 몬스터에게 0.7초마다 피해를 줘요. 막으면서 동시에 공격해요.",
  gold_wall: "가장 튼튼한 벽이에요. 보스의 공격도 오래 버텨요.",
  spike_trap: "몬스터가 밟으면 피해를 줘요. 쓸 때마다 함정도 조금씩 닳아요. 지나갈 수 있어요.",
  slow_trap: "밟은 몬스터를 1.5초 동안 60% 느리게 해요. 포탑 앞에 깔면 효과가 커요.",
  explosive_trap: "밟으면 한 번 폭발해서 주변 몬스터에게 큰 피해를 줘요. 쓰고 나면 사라져요.",
  arrow_turret: "사거리 안 가장 가까운 몬스터에게 자동으로 화살을 쏴요. 사람이 없어도 지켜줘요.",
  cannon_turret: "느리게 쏘지만 맞은 곳 주변까지 범위 피해를 줘요. 몰려오는 무리에 좋아요.",
  flame_turret: "가까이 있는 모든 몬스터를 한꺼번에 태워요. 사거리는 짧지만 여러 마리에 강해요.",
  frost_turret: "맞은 몬스터를 2초 동안 50% 느리게 해요. 다른 포탑과 함께 쓰면 좋아요.",
  magic_turret: "번개가 몬스터 3마리에게 튕겨요. 무리를 상대할 때 가장 강한 포탑이에요.",
  workbench: "기술 1단계. 이걸 지으면 함정·포탑·화로·농장·치료소 같은 2단계 건물이 열려요.",
  furnace: "광석을 넣으면 자동으로 철·구리·금·수정으로 녹여요. 창고에 광석이 있으면 알아서 제련해요. G 로 열어서 이 화로가 녹일 광석을 고를 수 있어요. 10개를 합치면 한 번에 10배. 3단계 건물이 열려요.",
  farm: "낮 동안 5초마다 식량을 1씩 만들어요. 우물 옆에 지으면 더 빨라져요.",
  storage: "가지고 다닐 수 있는 자원 보관량이 +100 늘어요. 많이 지을수록 더 많이 모아요. 10개를 합치면 1칸에 10배.",
  blacksmith: "대장간 근처에서 G (폰은 ✋ 상호작용 버튼)를 누르면 팀 모두의 무기를 강화해요. 근접·활·스킬 피해가 함께 올라요. 4단계 건물이 열려요.",
  auto_harvester: "주변의 나무·돌·광석을 3초마다 1씩 자동으로 캐서 창고로 보내요. 공격은 하지 않아요.",
  well: "주변 농장의 생산 속도가 1.6배가 되고 밤에도 식량을 만들어요.",
  teleport_pad: "지은 순서대로 2개씩 짝이 돼요(1↔2, 3↔4…). 올라서면 짝 패드로 순간이동해요.",
  deco_flowerbed: "꾸미기용 꽃밭이에요. 기능은 없고 지나갈 수 있어요.",
  deco_fountain: "꾸미기용 분수예요. 기능은 없어요.",
  deco_flag: "꾸미기용 깃발이에요. 기능은 없고 지나갈 수 있어요. (공격력이 오르는 건 '버프 깃발')",
  deco_lanterns: "꾸미기용 등불 줄이에요. 기능은 없고 지나갈 수 있어요.",
  deco_bench: "분홍 쿠션 벤치예요. 지나갈 수 있어요. 마을 예쁨 점수 +2.",
  deco_swing: "그네예요. 위에 올라서면 흔들흔들 흔들려요. 예쁨 +3.",
  deco_picnic: "소풍 돗자리예요. 지나갈 수 있어요. 예쁨 +3.",
  deco_mailbox: "하루에 한 번(아침) 편지가 와요. 가까이 가면 작은 선물(코인·펫 간식·물약, 생존 모드는 식량)을 받아요. 하나만 지을 수 있어요. 예쁨 +2.",
  deco_lamp: "밤에 주변을 은은하게 밝혀요. 예쁨 +2.",
  deco_flower_arch: "알록달록 꽃 아치예요. 지나갈 수 있어요. 예쁨 +4.",
  deco_duck_pond: "아기 오리가 헤엄치는 연못이에요. 예쁨 +5.",
  deco_rainbow: "반짝이는 무지개 구름이에요. 예쁨 +6.",
  pet_house: "모험 모드 전용 2x2 건물이에요. 지으면 펫을 여러 마리(최대 6) 길들일 수 있고, 데리고 다니지 않는 펫은 집 근처에서 놀아요. 집 가까이에서 G 를 눌러 데리고 다닐 펫을 바꿔요.",
  fence_h: "펫 마당을 두르는 울타리예요. 사람·몬스터 모두 막아요. 건설 모드에서 가리키고 돌리면 세로가 돼요.",
  fence_v: "펫 마당을 두르는 세로 울타리예요. 돌리면 가로가 돼요.",
  fence_gate: "울타리 문이에요. 사람만 지나갈 수 있어요.",
  bowl_food: "펫 쿠키를 넣어 두면(눌러서 넣기) 5분 동안 근처에서 쉬는 펫들 기분이 오르고 천천히 경험치를 얻어요.",
  bowl_water: "근처에 있는 펫들의 기분이 절반 속도로 내려가요.",
  campfire: "밤에 주변을 넓게 밝혀요. 어두우면 몬스터가 잘 안 보이니 기지 곳곳에 두세요.",
  bed: "쓰러진 동료가 아침에 이 침대에서 부활해요. 침대가 없으면 기본 위치에서 살아나요.",
  healer: "주변에 있는 플레이어의 체력을 초당 4씩 회복해요.",
  watchtower: "근처에 서 있으면 화면이 넓어져서 멀리서 오는 몬스터를 미리 볼 수 있어요.",
  heal_totem: "주변 플레이어를 초당 2씩 회복하고 독에 걸리지 않게 해요.",
  repair_workshop: "범위 안에서 가장 많이 부서진 건물을 2초마다 30씩 자동으로 고쳐요. 재료는 안 들어요.",
  war_banner: "범위 안 플레이어의 공격력이 +25% 올라요. 전투가 벌어지는 곳 가까이에 세우세요.",
  lamp_tower: "모닥불보다 훨씬 넓게 밝혀요. 밤에 먼 곳까지 환해져요.",
  sky_ballista: "하늘에 별빛 용이 나와 있는 동안만 지을 수 있어요. 용 머리를 자동으로 겨눠 화면 위쪽까지 쏴요. 별가루를 든 채 가까이서 공격하면 넣을 수 있고, 넣은 만큼 큰 화살이 나가요 (없으면 약한 화살). 건설가는 반값 · 2배 빠르게 지어요. 용이 사라지면 노포도 사라져요.",
  easel: "숨은 화가만 한 판에 하나 지을 수 있는 이젤이에요. 누구나 가까이서 G(폰은 ✋)로 은색 칸을 긁으면 자원 묶음 · 별사탕 · 반짝 버프 · 가끔 좋은 장비가 나와요. 한 사람 하루 3장 · 게임 안 재료로만.",
  shop: "모험 모드 전용, 마을 건설 구역에 하나만 지을 수 있는 2x2 건물이에요. 알파카 상인이 와서 별사탕 코인으로 씨앗·물약·펫 간식 등을 팔고, 남는 자원·농작물을 사 줘요. 근처에서 G (폰은 ✋ 상호작용 버튼).",
};

/** 기술 단계: 아직 안 지은 선행 건물 (다 있으면 빈 배열) */
export function missingRequirements(kind: BuildingKind, completed: ReadonlySet<string>): BuildingKind[] {
  return (BUILDINGS[kind].requires ?? []).filter((r) => !completed.has(r));
}

/**
 * 21단계: 같은 종류 건물 합치기 — 같은 단계(merged) 건물 count 개 → 1개 (단계 +1, 효과 ×count).
 * kinds: 합칠 수 있는 건물 · colors: 단계별 색 (1단계부터) · hpMul: 단계마다 최대 체력 배율
 */
export const MERGE = {
  count: 10,
  maxTier: 3,
  // 50단계: 생산(농장·자동 채집기)도 합침 (벽·함정은 합치면 방어에 구멍이 나서 빼요)
  // 58단계: 포탑은 합치지 않음 — 업그레이드(U)로만 강해짐
  kinds: ["storage", "furnace", "farm", "auto_harvester"] as BuildingKind[],
  /** 58단계: 예전에 합친 단계를 저장에서 그대로 살려 두는 건물 (더 합치지는 않음) — 합칠 수 있는 건물 + 예전에 합치던 포탑 */
  keepKinds: ["storage", "furnace", "farm", "auto_harvester", "arrow_turret", "cannon_turret", "flame_turret", "frost_turret", "magic_turret"] as BuildingKind[],
  colors: [0xffd84a, 0x8fd8ff, 0xc8a0ff],
  names: ["금빛", "하늘빛", "보랏빛"],
  hpMul: 2,
  /** 같은 단계 건물을 찾는 거리 (타일) — 0 이면 맵 전체 */
  rangeTiles: 0,
  /** 50단계: 자동 합치기 — 다 지은 뒤 이만큼 지나야 합침 · 합쳐서 빈 자리는 이만큼 뒤에 다시 지음 (같은 자리 짓기↔합치기 간격) */
  autoGapMs: 2000,
  /** 자동 합치기 검사 간격 (건물이 바뀌었을 때만, 이 간격보다 자주 하지 않음) */
  autoCheckMs: 1000,
  /** 한 번 검사에 합치는 최대 묶음 수 (나머지는 다음 검사에) */
  autoPerCheck: 2,
  /** 빈자리 다시 짓기 목록 최대 */
  rebuildMax: 200,
};

/** 합친 단계의 효과 배율 (0단계 ×1, 1단계 ×10 …) */
export function mergeMul(tier: number): number {
  return Math.pow(MERGE.count, Math.max(0, Math.min(MERGE.maxTier, tier | 0)));
}

export function canMerge(kind: string): boolean {
  return (MERGE.kinds as string[]).includes(kind);
}

/** 58단계: 저장된 합친 단계를 살려 둘 건물인가 (예전에 합친 포탑 포함) */
export function keepsMerged(kind: string): boolean {
  return (MERGE.keepKinds as string[]).includes(kind);
}

/** 화로에서 고를 수 있는 광석 ("" = 있는 것 번갈아) */
export const FURNACE_ORES = ["", "ore", "copper_ore", "gold_ore", "crystal_ore"] as const;

/** 61단계: 맵 난이도별 건설 시간 배율 (쉬움 ×0.8 · 보통 ×1 · 어려움 ×1.2 · 악몽 ×1.4 · 헬 ×1.6 — 헬은 63단계에서 생김, 자리만) */
export const BUILD_TIME_MUL: Record<string, number> = { easy: 0.8, normal: 1, hard: 1.2, nightmare: 1.4, hell: 1.6 };

/** 61단계: 이 난이도에서 다 짓는 시간 (초, 건설 속도 보너스 전) */
export function buildTimeOf(kind: BuildingKind, difficulty?: string): number {
  return BUILDINGS[kind].buildTime * (BUILD_TIME_MUL[difficulty ?? "normal"] ?? 1);
}
