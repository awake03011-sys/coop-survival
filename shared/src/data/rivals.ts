// ───────────────────────── 22단계: AI 라이벌 마을 ─────────────────────────
// 모험 모드: 세계 둘레 6곳 (시계 방향 위치 · 세기 배수). 생존 모드: 악몽 난이도일 때만 12시에 꼬마용 마을 1곳.
//
// 렉 방지:
// - 플레이어가 멀리 있으면 마을은 "숫자"로만 자란다 (자원 → 건물 목록 · 레벨 · 주민 수). 실제 몬스터·건물은 없음
// - 누군가 loadDist 안에 오면 그때까지 쌓인 만큼의 기지(구조물)와 주민이 실제로 나타나고, 모두 unloadDist 밖으로 가면 다시 숫자로
// - 한 마을에서 실제로 움직이는 주민은 maxActive 명까지
//
// 수치는 모두 여기서 조정한다.

import { BuildingKind, BUILDINGS } from "./buildings";
import { UPGRADE_COST, UPGRADE_MAX_LEVEL } from "./upgrades";

export type RivalKey = "penguin" | "redpanda" | "otter" | "sheep" | "hippo" | "dragon";
export const RIVAL_KEYS: RivalKey[] = ["penguin", "redpanda", "otter", "sheep", "hippo", "dragon"];

export interface RivalDef {
  name: string;
  icon: string;
  /** 위치 (시계 방향, 맵 가운데 기준) */
  clock: number;
  /** 세기 배수: 주민 체력·공격, 건물 체력·방어, 최고 업그레이드 단계 */
  mult: number;
  /** 마을 색 (건물 tint · 지도) */
  tint: number;
  /** 주민 이름 */
  resident: string;
}

// prettier-ignore
export const RIVALS: Record<RivalKey, RivalDef> = {
  penguin:  { name: "펭귄 마을",     icon: "🐧", clock: 6,  mult: 2,  tint: 0x78beff, resident: "펭귄 주민" },
  redpanda: { name: "레서판다 마을", icon: "🦊", clock: 3,  mult: 4,  tint: 0xdc5a46, resident: "레서판다 주민" },
  otter:    { name: "수달 마을",     icon: "🌊", clock: 7,  mult: 6,  tint: 0x5ab4aa, resident: "수달 주민" },
  sheep:    { name: "양 마을",       icon: "🐑", clock: 1,  mult: 8,  tint: 0xf5e196, resident: "양 주민" },
  hippo:    { name: "하마 마을",     icon: "🦛", clock: 9,  mult: 10, tint: 0xaa78dc, resident: "하마 주민" },
  dragon:   { name: "꼬마용 마을",   icon: "🐲", clock: 12, mult: 12, tint: 0xffc83c, resident: "꼬마용 주민" },
};

export function isRivalKey(v: unknown): v is RivalKey {
  return typeof v === "string" && (RIVAL_KEYS as string[]).includes(v);
}

export const RIVAL = {
  /** 모험 모드: 맵 가운데에서 촌장 집까지 거리 (맵 한 변 비율) */
  radiusFrac: 0.4,
  /** 촌장 집 둘레: 자원·진지·돌이 생기지 않음 (칸) */
  clearTiles: 12,
  /** 영역 (깃발 경계 · 안전 구역 · 진지 몬스터 안 생김) (칸) */
  territoryTiles: 12,
  /** 실제로 나타나는 거리 / 사라지는 거리 (px) */
  loadDist: 1500,
  unloadDist: 2200,
  /** 한 마을에서 동시에 움직이는 주민 수 상한 */
  maxActive: 20,
  /** 주민 수 = minResidents + 지은 건물 수 / buildingsPerResident (상한 maxActive) */
  minResidents: 3,
  buildingsPerResident: 4,
  /** 주민: 집을 지키는 범위 / 더 따라가지 않는 범위 (px) */
  aggro: 360,
  leash: 440,
  /** 쓰러진 주민이 다시 나오는 시간 (ms) */
  residentRespawnMs: 25_000,

  // ── 숫자 성장 (자원 포인트) ──
  /** 처음 자원 포인트 · 1분마다 버는 포인트 (+ 지은 건물 하나당 incomePerBuilding) */
  startPoints: 40,
  incomePerMin: 24,
  incomePerBuilding: 0.25,
  /** 성장 계산 간격 (ms, 게임 시각) */
  simEveryMs: 2000,
  /** 업그레이드 비용 배율 (우리보다 싸게) */
  upgradeCostMul: 0.6,
  /** 부서진 건물을 다시 짓기까지 (ms) · 다시 짓는 비용 배율 */
  rebuildMs: 45_000,
  rebuildCostMul: 0.5,
  /** 실제로 나타나 있을 때: 다친 건물 수리 (초당 최대 체력 비율, 공격받지 않은 지 repairDelayMs 지나면) */
  repairPerSec: 0.02,
  repairDelayMs: 8000,

  // ── 전투 수치 (×mult 가 곱해짐) ──
  residentHp: 45,
  residentDamage: 5,
  /** 건물 체력 = BUILDINGS 체력 × 레벨 배율 × mult × buildingHpMul (촌장 집은 hallHp 기준) */
  buildingHpMul: 0.5,
  hallHp: 400,
  /** 방어력: 받는 피해 ÷ (1 + (mult-1) × armorPerMult) */
  armorPerMult: 0.06,
  /** 포탑: 사거리 · 간격 · 피해(×레벨 배율 × mult) */
  turretRange: 220,
  turretCooldownMs: 1300,
  turretDamage: 2.2,
  /** 함정: 밟으면 간격마다 피해 */
  trapDamage: 2.5,
  trapCooldownMs: 900,
  trapRadius: 18,
  /** uint16 상한 */
  hpCap: 65000,
};

/** 기지 건물 하나 (촌장 집 칸 기준 상대 위치) */
export type RivalRole = "hall" | "hut" | "wall" | "door" | "turret" | "trap";
export interface RivalPlanItem {
  role: RivalRole;
  dx: number;
  dy: number;
  /** 화면 그림 (기존 건물 그림 · 레벨마다 바뀌는 건 rivalLook) */
  look: BuildingKind | "hall";
}

const HUTS: [number, number, BuildingKind][] = [
  [-3, -3, "farm"], [2, -3, "storage"], [2, 2, "workbench"], [-3, 2, "furnace"],
  [-4, 0, "campfire"], [3, 0, "farm"], [0, -4, "bed"], [0, 3, "storage"],
];
const TURRETS: [number, number][] = [[-5, -5], [4, -5], [4, 4], [-5, 4], [-1, -6], [5, -1], [0, 5], [-6, 0]];
const WALL_R = 7;
const TRAPS: [number, number][] = [[-1, -9], [0, -9], [8, -1], [8, 0], [-1, 8], [0, 8], [-9, -1], [-9, 0]];

/**
 * 짓는 순서대로 기지 계획. 촌장 집(2×2)은 (dx,dy) = (-1,-1)~(0,0) 칸, 가운데 = 칸 모서리 (hx, hy).
 * 벽은 -WALL_R ~ WALL_R-1 사각형 둘레, 가운데 두 칸은 문.
 */
function makePlan(): RivalPlanItem[] {
  const plan: RivalPlanItem[] = [{ role: "hall", dx: 0, dy: 0, look: "hall" }];
  const hut = (i: number) => plan.push({ role: "hut", dx: HUTS[i][0], dy: HUTS[i][1], look: HUTS[i][2] });
  const turret = (i: number) => plan.push({ role: "turret", dx: TURRETS[i][0], dy: TURRETS[i][1], look: "arrow_turret" });
  for (let i = 0; i < 4; i++) hut(i);
  turret(0);
  turret(2);
  // 벽: 문부터 양쪽으로 둘러침 (위·오른쪽·아래·왼쪽 차례로 조금씩)
  const lo = -WALL_R;
  const hi = WALL_R - 1;
  const ring: { dx: number; dy: number; door: boolean; order: number }[] = [];
  for (let t = lo; t <= hi; t++) {
    const door = t === -1 || t === 0;
    const dist = door ? 0 : t < -1 ? -1 - t : t;
    ring.push({ dx: t, dy: lo, door, order: dist * 4 + 0 });
    ring.push({ dx: hi, dy: t, door, order: dist * 4 + 1 });
    ring.push({ dx: t, dy: hi, door, order: dist * 4 + 2 });
    ring.push({ dx: lo, dy: t, door, order: dist * 4 + 3 });
  }
  // 모서리 중복 제거
  const seen = new Set<string>();
  ring.sort((a, b) => a.order - b.order);
  const walls = ring.filter((w) => {
    const k = `${w.dx},${w.dy}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  walls.forEach((w, i) => {
    plan.push({ role: w.door ? "door" : "wall", dx: w.dx, dy: w.dy, look: w.door ? "door" : "wood_wall" });
    if (i === 20) turret(1);
    if (i === 34) turret(3);
  });
  for (let i = 4; i < 8; i++) hut(i);
  for (let i = 4; i < 8; i++) turret(i);
  for (const [dx, dy] of TRAPS) plan.push({ role: "trap", dx, dy, look: "spike_trap" });
  return plan;
}

export const RIVAL_PLAN: RivalPlanItem[] = makePlan();

/** 레벨에 따라 바뀌는 그림 (벽: 나무 → 돌 → 철 → 금, 포탑: 화살 → 대포 → 마법) */
export function rivalLook(item: RivalPlanItem, level: number): string {
  if (item.role === "wall") return level >= 5 ? "gold_wall" : level >= 4 ? "iron_wall" : level >= 2 ? "stone_wall" : "wood_wall";
  if (item.role === "turret") return level >= 5 ? "magic_turret" : level >= 3 ? "cannon_turret" : "arrow_turret";
  return item.look;
}

/** 이 세기의 마을이 올릴 수 있는 최고 업그레이드 단계 (×2 → 2, ×12 → 5) */
export function rivalMaxLevel(mult: number): number {
  return Math.min(UPGRADE_MAX_LEVEL, 1 + Math.ceil(mult / 3));
}

/** 계획 한 칸을 짓는 데 드는 포인트 (건물 원래 비용 합) */
export function planItemCost(item: RivalPlanItem): number {
  if (item.role === "hall") return 0;
  const cost = BUILDINGS[item.look as BuildingKind]?.cost ?? {};
  return Object.values(cost).reduce((a, b) => a + (b ?? 0), 0);
}

/** 지금까지 지은 방어 건물(벽·문·포탑·함정)을 level → level+1 로 올리는 포인트 (우리 업그레이드 비용 × upgradeCostMul) */
export function rivalUpgradeCost(built: number, level: number): number {
  if (level >= UPGRADE_MAX_LEVEL) return Infinity;
  const step = UPGRADE_COST[level - 1];
  const extra = Object.values(step.extra).reduce((a, b) => a + (b ?? 0), 0);
  let sum = 0;
  for (let i = 0; i < Math.min(built, RIVAL_PLAN.length); i++) {
    const it = RIVAL_PLAN[i];
    if (it.role === "hall" || it.role === "hut") continue;
    sum += planItemCost(it) * step.costMul + extra * 0.25;
  }
  return Math.ceil(sum * RIVAL.upgradeCostMul);
}

/** 모험 모드: 마을 촌장 집 가운데 (칸 모서리 좌표) */
export function rivalHallTile(key: RivalKey, mapTiles: number): { tx: number; ty: number } {
  const a = (RIVALS[key].clock / 12) * Math.PI * 2;
  const r = RIVAL.radiusFrac * mapTiles;
  const c = mapTiles / 2;
  return { tx: Math.round(c + Math.sin(a) * r), ty: Math.round(c - Math.cos(a) * r) };
}

/** 22단계 생존 모드 (악몽 전용): 12시 꼬마용 마을 */
export const SURVIVAL_RIVAL = {
  key: "dragon" as RivalKey,
  /** 맵 위쪽 가운데: 촌장 집 칸 (맵 위에서 tyFromTop 칸) */
  tyFromTop: 13,
  /** 세기: 1일차 multStart → multEnd (rampDays 일차에 도달) */
  multStart: 2,
  multEnd: 8,
  rampDays: 7,
  /** 생존 맵은 하루가 짧아서 더 빨리 자람 (1분 포인트 배율) */
  incomeMul: 3,
  /** 밤마다 습격 부대 (주민) 수: base + 하루에 perDay (상한 max) */
  raid: { base: 3, perDay: 1, max: 12, delayMs: 20_000 },
  /** 주민 다시 나오는 시간 (무한 부활) */
  respawnMs: 15_000,
  /** 촌장 집을 부수면 이 날 수 동안 조용함 (그 뒤 처음부터 다시) */
  quietDays: 2,
  /** 촌장 집을 부순 보상 (팀 창고 · 모두에게 경험치) */
  reward: { wood: 200, stone: 200, iron: 40, gold: 15, food: 80 },
  rewardXp: 300,
};

/** 생존 모드 꼬마용 마을의 그날 세기 (1일차 ×2 → 7일차 ×8) */
export function survivalRivalMult(day: number): number {
  const s = SURVIVAL_RIVAL;
  const t = Math.max(0, Math.min(1, (day - 1) / (s.rampDays - 1)));
  return Math.round((s.multStart + (s.multEnd - s.multStart) * t) * 10) / 10;
}

/** 끝판왕 경쟁 표시: AI 마을의 성장 정도 (0~100) — 지은 건물 · 업그레이드 · 세기 */
export function rivalProgress(built: number, level: number, mult: number): number {
  const b = Math.min(1, built / RIVAL_PLAN.length);
  const l = (level - 1) / Math.max(1, UPGRADE_MAX_LEVEL - 1);
  return Math.max(0, Math.min(100, Math.round((b * 0.6 + l * 0.4) * (0.55 + (mult / 12) * 0.45) * 100)));
}

/** AI 마을 주민·건물을 쓰러뜨린 경험치 (주민은 × 마을 세기) */
export const RIVAL_XP = { resident: 3, building: 2 };

/** 항복 보상 (× 마을 세기). 자원은 팀 창고 (보관 한도 무시), 경험치·환생 포인트는 모두에게 */
export const RIVAL_SURRENDER = {
  coinsPerMult: 60,
  reward: { wood: 50, stone: 50, iron: 8, gold: 3, food: 30 } as Record<string, number>,
  xpPerMult: 80,
  rebirthPerMult: 3,
  /** 항복한 마을 둘레 안전 구역 (칸): 야생 몬스터가 생기지 않음 */
  safeTiles: 28,
  /** 촌장 집 아래 순간이동 돌 (칸) */
  stoneDy: 3,
};

/**
 * 관계 (모험 모드)
 * - 쉬움·보통 = 라이벌: 우리 마을로 직접 오지 않고 가끔 몬스터 무리만 보냄
 * - 어려움·악몽 = 적: 강해지면 (minBuilt) 주민 부대가 경고 뒤 우리 마을 건물을 공격
 * 둘 다 누군가 우리 마을 가까이 있을 때만 (없으면 1분 뒤 다시 봄)
 */
export const RIVAL_RAID = {
  firstMs: 8 * 60_000,
  /** 마을마다 첫 습격을 조금씩 늦춤 */
  staggerMs: 100_000,
  everyMinMs: 7 * 60_000,
  everyMaxMs: 12 * 60_000,
  retryMs: 60_000,
  /** 우리 마을에서 이 거리 안에 플레이어가 있어야 */
  homeDist: 1400,
  /** 우리 마을에서 이만큼 떨어진 곳 (AI 마을 쪽)에서 나타남 */
  spawnDist: 640,
  /** 라이벌: 몬스터 무리 크기 = base + 세기 × perMult */
  monsters: { base: 2, perMult: 0.5, minBuilt: 12 },
  /** 적: 경고 뒤 부대 (마을 레벨 · 세기만큼, 상한) */
  squad: { base: 3, perLevel: 2, max: 12, minBuilt: 30, warnMs: 20_000 },
};

/** 끝판왕 경쟁: 우리 마을 진행도 (가 본 지역 · 정복한 진지 · 끝판왕) 0~100 */
export function ourRaceProgress(regionsFound: number, regionsTotal: number, campsConquered: number, campsTotal: number, finalDown: boolean): number {
  if (finalDown) return 100;
  const r = regionsTotal > 0 ? Math.max(0, regionsFound - 1) / Math.max(1, regionsTotal - 1) : 0;
  const c = campsTotal > 0 ? campsConquered / campsTotal : 0;
  return Math.max(0, Math.min(99, Math.round((r * 0.5 + c * 0.5) * 100)));
}
