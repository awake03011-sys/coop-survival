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
//   harvester  : 주변 나무/돌/광석을 주기마다 한 번씩 캐서 창고로
//   forge      : 대장간. 근처에서 팀 무기 강화 (WEAPON_UPGRADES)
//   vision     : 감시탑. 근처에 서 있으면 화면이 넓어짐 (시야 확장)
//
// 기술 단계 (requires 로 정해짐):
//   1단계 기본   : 나무 벽 · 돌 벽 · 문 · 작업대 · 창고 · 모닥불 · 침대
//   2단계 작업대 : 가시 함정 · 화살 포탑 · 화로 · 농장 · 치료소 · 감시탑
//   3단계 화로   : 철 벽 · 감속 함정 · 대장간 · 자동 채집기 · 조명탑      (철·구리)
//   4단계 대장간 : 금 벽 · 폭발 함정 · 대포 포탑 · 마법 포탑              (금·수정)

import type { ResourceType, Stock } from "./resources";

export type BuildingCategory = "defense" | "trap" | "production" | "survival";

export const BUILDING_CATEGORIES: { id: BuildingCategory; name: string; icon: string }[] = [
  { id: "defense", name: "벽", icon: "🛡️" },
  { id: "trap", name: "함정·포탑", icon: "🏹" },
  { id: "production", name: "생산", icon: "⚒️" },
  { id: "survival", name: "생존", icon: "🔥" },
];

export type BuildingKind =
  | "wood_wall" | "stone_wall" | "door" | "iron_wall" | "gold_wall"
  | "spike_trap" | "slow_trap" | "explosive_trap" | "arrow_turret" | "cannon_turret" | "magic_turret"
  | "workbench" | "furnace" | "farm" | "storage" | "blacksmith" | "auto_harvester"
  | "campfire" | "bed" | "healer" | "watchtower" | "lamp_tower";

export interface BuildingDef {
  name: string;
  icon: string;
  category: BuildingCategory;
  description: string;
  cost: Partial<Stock>;
  maxHp: number;
  /** 다 짓는 데 걸리는 시간(초). 짓는 동안에는 기능이 꺼져 있고 체력도 낮다 */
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
  turret?: { range: number; damage: number; cooldownMs: number; projectile?: "arrow" | "cannon" | "magic"; splash?: number; chain?: { count: number; range: number } };
  production?: { intervalMs: number; gives: Partial<Record<ResourceType, number>>; consumes?: Partial<Record<ResourceType, number>>; dayOnly?: boolean };
  smelter?: boolean;
  /** mul: 한 번 캘 때 채집량 배율 (사람이 캐는 것보다 적게) */
  harvester?: { radius: number; intervalMs: number; mul: number };
  forge?: boolean;
  vision?: { radius: number; zoom: number };
  storage?: number;
  spawnPoint?: boolean;
  heal?: { radius: number; perSec: number };
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  // ── 벽 ──
  wood_wall: {
    name: "나무 벽", icon: "🚧", category: "defense", description: "기본 벽",
    cost: { wood: 5 }, maxHp: 150, buildTime: 1.5,
  },
  stone_wall: {
    name: "돌 벽", icon: "🧱", category: "defense", description: "튼튼한 벽",
    cost: { stone: 5 }, maxHp: 400, buildTime: 2.5,
  },
  door: {
    name: "문", icon: "🚪", category: "defense", description: "플레이어만 통과",
    cost: { wood: 8 }, maxHp: 150, buildTime: 2, passable: { player: true },
  },
  iron_wall: {
    name: "철 벽", icon: "⛓️", category: "defense", description: "아주 튼튼한 벽",
    cost: { iron: 3, stone: 2 }, maxHp: 900, buildTime: 4, requires: ["furnace"],
  },
  gold_wall: {
    name: "금 벽", icon: "🏰", category: "defense", description: "가장 튼튼한 벽 (보스도 오래 버팀)",
    cost: { gold: 3, stone: 6 }, maxHp: 1800, buildTime: 5, requires: ["blacksmith"],
  },

  // ── 함정 · 포탑 ──
  spike_trap: {
    name: "가시 함정", icon: "📌", category: "trap", description: "밟은 몬스터에게 피해",
    cost: { wood: 6, stone: 3 }, maxHp: 120, buildTime: 2, requires: ["workbench"],
    passable: { player: true, monster: true },
    trap: { damage: 12, cooldownMs: 800, wear: 4 },
  },
  slow_trap: {
    name: "감속 함정", icon: "🕸️", category: "trap", description: "밟은 몬스터 60% 감속 (1.5초)",
    cost: { wood: 6, copper: 2 }, maxHp: 160, buildTime: 2, requires: ["furnace"],
    passable: { player: true, monster: true },
    trap: { damage: 0, cooldownMs: 300, wear: 1, slow: { mul: 0.4, ms: 1500 } },
  },
  explosive_trap: {
    name: "폭발 함정", icon: "💣", category: "trap", description: "밟으면 폭발 (주변 피해 70, 1회용)",
    cost: { copper: 3, stone: 5, gold: 1 }, maxHp: 60, buildTime: 2, requires: ["blacksmith"],
    passable: { player: true, monster: true },
    trap: { damage: 70, cooldownMs: 0, wear: 0, explode: { radius: 80 } },
  },
  arrow_turret: {
    name: "화살 포탑", icon: "🏹", category: "trap", description: "자동으로 화살 발사",
    cost: { wood: 15, iron: 4 }, maxHp: 250, buildTime: 5, requires: ["workbench"],
    turret: { range: 230, damage: 9, cooldownMs: 900, projectile: "arrow" },
  },
  cannon_turret: {
    name: "대포 포탑", icon: "💥", category: "trap", description: "느리지만 범위 피해",
    cost: { iron: 8, copper: 6, stone: 10 }, maxHp: 400, buildTime: 6, requires: ["blacksmith"],
    turret: { range: 250, damage: 32, cooldownMs: 2400, projectile: "cannon", splash: 60 },
  },
  magic_turret: {
    name: "마법 포탑", icon: "🔮", category: "trap", description: "번개가 3마리에게 튐",
    cost: { crystal: 4, gold: 2, copper: 4 }, maxHp: 350, buildTime: 6, requires: ["blacksmith"],
    turret: { range: 280, damage: 16, cooldownMs: 1100, projectile: "magic", chain: { count: 3, range: 120 } },
  },

  // ── 생산 ──
  workbench: {
    name: "작업대", icon: "🛠️", category: "production", description: "2단계 건물이 열림",
    cost: { wood: 20, stone: 5 }, maxHp: 200, buildTime: 4,
  },
  furnace: {
    name: "화로", icon: "♨️", category: "production", description: "광석 제련 (철·구리·금·수정), 3단계 열림",
    cost: { stone: 20 }, maxHp: 300, buildTime: 4, requires: ["workbench"], light: 110,
    smelter: true,
  },
  farm: {
    name: "농장", icon: "🌾", category: "production", description: "낮에 식량 1 (5초)",
    cost: { wood: 10 }, maxHp: 80, buildTime: 3, requires: ["workbench"], passable: { player: true },
    production: { intervalMs: 5000, gives: { food: 1 }, dayOnly: true },
  },
  storage: {
    name: "창고", icon: "📦", category: "production", description: "자원 보관량 +100",
    cost: { wood: 25, stone: 10 }, maxHp: 250, buildTime: 4, storage: 100,
  },
  blacksmith: {
    name: "대장간", icon: "⚒️", category: "production", description: "근처에서 팀 무기 강화 (F), 4단계 열림",
    cost: { stone: 20, iron: 8, copper: 4 }, maxHp: 350, buildTime: 5, requires: ["furnace"], light: 90,
    forge: true,
  },
  auto_harvester: {
    name: "자동 채집기", icon: "⚙️", category: "production", description: "주변 자원을 6초마다 조금씩 캠",
    cost: { wood: 10, iron: 6, copper: 4 }, maxHp: 200, buildTime: 5, requires: ["furnace"],
    harvester: { radius: 110, intervalMs: 6000, mul: 0.6 },
  },

  // ── 생존 ──
  campfire: {
    name: "모닥불", icon: "🔥", category: "survival", description: "넓게 밝힘",
    cost: { wood: 10 }, maxHp: 60, buildTime: 1, light: 420,
  },
  bed: {
    name: "침대", icon: "🛏️", category: "survival", description: "아침에 여기서 부활",
    cost: { wood: 15 }, maxHp: 100, buildTime: 3, passable: { player: true }, spawnPoint: true,
  },
  healer: {
    name: "치료소", icon: "💚", category: "survival", description: "주변 체력 회복 (초당 4)",
    cost: { wood: 20, stone: 10, food: 10 }, maxHp: 200, buildTime: 4, requires: ["workbench"],
    heal: { radius: 110, perSec: 4 },
  },
  watchtower: {
    name: "감시탑", icon: "🗼", category: "survival", description: "근처에 서면 시야가 넓어짐",
    cost: { wood: 25, stone: 10 }, maxHp: 300, buildTime: 4, requires: ["workbench"], light: 160,
    vision: { radius: 96, zoom: 0.68 },
  },
  lamp_tower: {
    name: "조명탑", icon: "💡", category: "survival", description: "모닥불보다 훨씬 넓게 밝힘",
    cost: { stone: 8, iron: 3, copper: 3 }, maxHp: 220, buildTime: 4, requires: ["furnace"], light: 680,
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

export function buildingsIn(category: BuildingCategory): BuildingKind[] {
  return BUILDING_KINDS.filter((k) => BUILDINGS[k].category === category);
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

/** 기술 단계: 아직 안 지은 선행 건물 (다 있으면 빈 배열) */
export function missingRequirements(kind: BuildingKind, completed: ReadonlySet<string>): BuildingKind[] {
  return (BUILDINGS[kind].requires ?? []).filter((r) => !completed.has(r));
}
