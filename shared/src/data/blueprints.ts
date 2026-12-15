/**
 * 29단계: 배치도 (상점에서 별사탕 코인으로 사면 건축봇이 본진 둘레에 차례로 지어 줌)
 * - 좌표는 본진 칸 기준 상대 좌표 (dx, dy). 목록 순서대로 지음 → 필요한 건물(작업대·화로)을 앞에
 * - 미리보기 그림은 이 데이터로 자동으로 그림 (건물 아이콘을 격자에)
 * 배치도를 늘리려면 여기에 하나 더 넣기만 하면 됩니다.
 */
import { BUILDINGS, type BuildingKind } from "./buildings";
import type { ResourceType } from "./resources";

export interface BlueprintPart {
  kind: BuildingKind;
  dx: number;
  dy: number;
}

export interface BlueprintDef {
  name: string;
  icon: string;
  /** 별사탕 코인 */
  price: number;
  desc: string;
  parts: BlueprintPart[];
}

const P = (kind: BuildingKind, dx: number, dy: number): BlueprintPart => ({ kind, dx, dy });

/** 반지름 r 둥근 고리 위 칸들 (위 → 시계 방향), gates 자리는 문 */
function ring(r: number, kind: BuildingKind, gate?: BuildingKind): BlueprintPart[] {
  const seen = new Set<string>();
  const cells: { dx: number; dy: number; a: number }[] = [];
  for (let dy = -r - 1; dy <= r + 1; dy++) {
    for (let dx = -r - 1; dx <= r + 1; dx++) {
      const d = Math.hypot(dx, dy);
      if (d < r - 0.5 || d >= r + 0.5) continue;
      const k = `${dx},${dy}`;
      if (seen.has(k)) continue;
      seen.add(k);
      cells.push({ dx, dy, a: (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2) });
    }
  }
  cells.sort((p, q) => p.a - q.a);
  return cells.map((c) => P(gate && ((c.dx === 0 && Math.abs(c.dy) === r) || (c.dy === 0 && Math.abs(c.dx) === r)) ? gate : kind, c.dx, c.dy));
}

/** 가로줄 */
function row(kind: BuildingKind, y: number, x0: number, x1: number): BlueprintPart[] {
  const out: BlueprintPart[] = [];
  for (let x = x0; x <= x1; x++) out.push(P(kind, x, y));
  return out;
}

export const BLUEPRINT_IDS = ["basic_line", "ring_wall", "turret_fort", "farm_complex", "factory", "light_village"] as const;
export type BlueprintId = (typeof BLUEPRINT_IDS)[number];

export const BLUEPRINTS: Record<BlueprintId, BlueprintDef> = {
  basic_line: {
    name: "기본 방어선",
    icon: "🧱",
    price: 40,
    desc: "북쪽 나무 벽 한 줄 + 화살 포탑 2 + 모닥불",
    parts: [P("workbench", -3, -3), P("campfire", 0, -4), ...row("wood_wall", -7, -5, 5), P("arrow_turret", -3, -6), P("arrow_turret", 3, -6)],
  },
  ring_wall: {
    name: "원형 성벽",
    icon: "⭕",
    price: 90,
    desc: "본진을 빙 두르는 돌 벽 (동서남북 문)",
    parts: ring(8, "stone_wall", "door"),
  },
  turret_fort: {
    name: "포탑 요새",
    icon: "🏹",
    price: 120,
    desc: "화살 포탑 8 + 가시 함정 8 (작업대·화로 포함)",
    parts: [
      P("workbench", -3, -3), P("furnace", 3, -3),
      P("arrow_turret", 0, -5), P("arrow_turret", 5, 0), P("arrow_turret", 0, 5), P("arrow_turret", -5, 0),
      P("arrow_turret", 4, -4), P("arrow_turret", 4, 4), P("arrow_turret", -4, 4), P("arrow_turret", -4, -4),
      P("spike_trap", 0, -7), P("spike_trap", 7, 0), P("spike_trap", 0, 7), P("spike_trap", -7, 0),
      P("spike_trap", 5, -5), P("spike_trap", 5, 5), P("spike_trap", -5, 5), P("spike_trap", -5, -5),
    ],
  },
  farm_complex: {
    name: "농장 단지",
    icon: "🌾",
    price: 60,
    desc: "농장 6 + 우물 + 울타리 (작업대 포함)",
    parts: [
      P("workbench", -3, -3), P("well", 7, 0),
      P("farm", 4, -2), P("farm", 5, -2), P("farm", 6, -2), P("farm", 4, 2), P("farm", 5, 2), P("farm", 6, 2),
      ...row("fence_h", -3, 3, 7), ...row("fence_h", 3, 3, 7),
    ],
  },
  factory: {
    name: "생산 공장",
    icon: "🏭",
    price: 110,
    desc: "화로 2 · 창고 2 · 자동 채집기 2 · 대장간",
    parts: [
      P("workbench", -3, -3), P("furnace", -5, 2), P("furnace", -5, 4), P("storage", -3, 4), P("storage", -1, 4),
      P("auto_harvester", -7, 0), P("auto_harvester", -7, 4), P("blacksmith", -3, 6),
    ],
  },
  light_village: {
    name: "빛의 마을",
    icon: "💡",
    price: 70,
    desc: "모닥불 4 · 가로등 8 · 조명탑 2 — 밤에도 어둠 속이 줄어요",
    parts: [
      P("campfire", 5, 5), P("campfire", -5, 5), P("campfire", 5, -5), P("campfire", -5, -5),
      P("deco_lamp", 0, -9), P("deco_lamp", 6, -6), P("deco_lamp", 9, 0), P("deco_lamp", 6, 6),
      P("deco_lamp", 0, 9), P("deco_lamp", -6, 6), P("deco_lamp", -9, 0), P("deco_lamp", -6, -6),
      P("workbench", -3, -3), P("furnace", 3, -3), P("lamp_tower", 9, 9), P("lamp_tower", -9, -9),
    ],
  },
};

export function isBlueprintId(v: unknown): v is BlueprintId {
  return typeof v === "string" && (BLUEPRINT_IDS as readonly string[]).includes(v);
}

/** 다 짓는 데 필요한 총 재료 (기본 비용 합) */
export function blueprintCost(id: BlueprintId): Partial<Record<ResourceType, number>> {
  const out: Partial<Record<ResourceType, number>> = {};
  for (const p of BLUEPRINTS[id].parts) {
    for (const [r, n] of Object.entries(BUILDINGS[p.kind].cost) as [ResourceType, number][]) out[r] = (out[r] ?? 0) + n;
  }
  return out;
}

/** 대기열에 쌓을 수 있는 배치도 수 */
export const BLUEPRINT_QUEUE_MAX = 6;

/** 생존 모드: 별사탕 코인을 버는 곳 (상점이 없어서) — 밤을 버티면 아침에 + (기본 + 날짜마다) */
export const SURVIVAL_COINS = { dawnBase: 30, perDay: 6 } as const;

/**
 * 36단계: 배치도 자유 배치 — 한 부분(dx, dy, 크기 size)을 기준 칸 (ax, ay) 에 r(0~3, 시계 방향 90°씩) 돌려 놓은 칸.
 * 건물 왼쪽 위 칸을 돌린 뒤 크기만큼 당겨서 돌려도 같은 모양이 된다.
 */
export function placedPartTile(p: { dx: number; dy: number }, size: number, ax: number, ay: number, r: number): { tx: number; ty: number } {
  const k = size - 1;
  let x = p.dx;
  let y = p.dy;
  switch (((r % 4) + 4) % 4) {
    case 1:
      [x, y] = [-p.dy - k, p.dx];
      break;
    case 2:
      [x, y] = [-p.dx - k, -p.dy - k];
      break;
    case 3:
      [x, y] = [p.dy, -p.dx - k];
      break;
  }
  return { tx: ax + x, ty: ay + y };
}
