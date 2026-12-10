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

import type { ResourceType, Stock } from "./resources";

export type BuildingCategory = "defense" | "production" | "survival";

export const BUILDING_CATEGORIES: { id: BuildingCategory; name: string; icon: string }[] = [
  { id: "defense", name: "방어", icon: "🛡️" },
  { id: "production", name: "생산", icon: "⚒️" },
  { id: "survival", name: "생존", icon: "🔥" },
];

export type BuildingKind =
  | "wood_wall" | "stone_wall" | "door" | "iron_wall" | "spike_trap" | "arrow_turret"
  | "workbench" | "furnace" | "farm" | "storage"
  | "campfire" | "bed" | "healer";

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
  trap?: { damage: number; cooldownMs: number; wear: number };
  turret?: { range: number; damage: number; cooldownMs: number };
  production?: { intervalMs: number; gives: Partial<Record<ResourceType, number>>; consumes?: Partial<Record<ResourceType, number>>; dayOnly?: boolean };
  storage?: number;
  spawnPoint?: boolean;
  heal?: { radius: number; perSec: number };
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  // ── 방어 ──
  wood_wall: {
    name: "나무 벽", icon: "🪵", category: "defense", description: "기본 벽",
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
    name: "철 벽", icon: "⛓️", category: "defense", description: "가장 튼튼한 벽",
    cost: { iron: 3, stone: 2 }, maxHp: 900, buildTime: 4, requires: ["furnace"],
  },
  spike_trap: {
    name: "가시 함정", icon: "📌", category: "defense", description: "밟은 몬스터에게 피해",
    cost: { wood: 6, stone: 3 }, maxHp: 120, buildTime: 2, requires: ["workbench"],
    passable: { player: true, monster: true },
    trap: { damage: 12, cooldownMs: 800, wear: 4 },
  },
  arrow_turret: {
    name: "화살 포탑", icon: "🏹", category: "defense", description: "자동으로 화살 발사",
    cost: { wood: 15, iron: 4 }, maxHp: 250, buildTime: 5, requires: ["workbench"],
    turret: { range: 230, damage: 9, cooldownMs: 900 },
  },

  // ── 생산 ──
  workbench: {
    name: "작업대", icon: "🛠️", category: "production", description: "다음 단계 건물이 열림",
    cost: { wood: 20, stone: 5 }, maxHp: 200, buildTime: 4,
  },
  furnace: {
    name: "화로", icon: "♨️", category: "production", description: "철광석 1 → 철 1 (2.5초)",
    cost: { stone: 20 }, maxHp: 300, buildTime: 4, requires: ["workbench"], light: 110,
    production: { intervalMs: 2500, consumes: { ore: 1 }, gives: { iron: 1 } },
  },
  farm: {
    name: "농장", icon: "🌾", category: "production", description: "낮에 식량 1 (5초)",
    cost: { wood: 10 }, maxHp: 80, buildTime: 3, requires: ["workbench"], passable: { player: true },
    production: { intervalMs: 5000, gives: { food: 1 }, dayOnly: true },
  },
  storage: {
    name: "창고", icon: "📦", category: "production", description: "자원 보관량 +200",
    cost: { wood: 25, stone: 10 }, maxHp: 250, buildTime: 4, storage: 200,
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
};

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
