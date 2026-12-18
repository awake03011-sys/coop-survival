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
import { CLASSES } from "./classes";
import { PERK_IDS, PERKS, PerkId, perkStats, rollPerks } from "./perks";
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
  /** 마을 색 (건물 tint · 지도 · 24단계 AI 플레이어 테두리) */
  tint: number;
}

// prettier-ignore
export const RIVALS: Record<RivalKey, RivalDef> = {
  penguin:  { name: "펭귄 마을",     icon: "🐧", clock: 6,  mult: 2,  tint: 0x78beff },
  redpanda: { name: "레서판다 마을", icon: "🦊", clock: 3,  mult: 4,  tint: 0xdc5a46 },
  otter:    { name: "수달 마을",     icon: "🌊", clock: 7,  mult: 6,  tint: 0x5ab4aa },
  sheep:    { name: "양 마을",       icon: "🐑", clock: 1,  mult: 8,  tint: 0xf5e196 },
  hippo:    { name: "하마 마을",     icon: "🦛", clock: 9,  mult: 10, tint: 0xaa78dc },
  dragon:   { name: "꼬마용 마을",   icon: "🐲", clock: 12, mult: 12, tint: 0xffc83c },
};

export function isRivalKey(v: unknown): v is RivalKey {
  return typeof v === "string" && (RIVAL_KEYS as string[]).includes(v);
}

export const RIVAL = {
  /** 모험 모드: 맵 가운데에서 촌장 집까지 거리 (맵 한 변 비율) */
  radiusFrac: 0.4,
  /** 촌장 집 둘레: 자원·진지·돌이 생기지 않음 (칸) — 25단계: 마을마다 요새 크기 (fortSpec().clear), 이건 가장 작은 요새 */
  clearTiles: 12,
  /** 영역 (깃발 경계 · 안전 구역 · 진지 몬스터 안 생김) (칸) — 25단계: fortSpec().territory */
  territoryTiles: 11,
  /** 실제로 나타나는 거리 / 사라지는 거리 (px) */
  loadDist: 1500,
  unloadDist: 2200,
  /** 한 마을에서 동시에 움직이는 AI 플레이어 수 상한 (24단계: 팀은 4명) */
  maxActive: 4,
  /** AI 플레이어: 집을 지키는 범위 / 더 따라가지 않는 범위 (px) */
  aggro: 360,
  leash: 440,
  /** 쓰러진 AI 플레이어가 본부(촌장 집)에서 다시 나오는 시간 (ms) */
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

  // ── 전투 수치 (×mult 가 곱해짐) ── AI 플레이어 수치는 AI_TEAM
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
/** 25단계: 요새 그림 부분 (fortress/t{1..4}_{wall,tower,gate,hall}) — 문은 성문 그림 왼쪽/오른쪽 반 */
export type FortPart = "wall" | "tower" | "gate_l" | "gate_r" | "hall";
export interface RivalPlanItem {
  role: RivalRole;
  dx: number;
  dy: number;
  /** 체력·비용 기준 건물 (레벨마다 바뀌는 건 rivalBaseKind) */
  look: BuildingKind | "hall";
  /** 25단계: 요새 그림 (없으면 기존 건물 그림 + 마을 색) */
  part?: FortPart;
}

const HUTS: [number, number, BuildingKind][] = [
  [-3, -3, "farm"], [2, -3, "storage"], [2, 2, "workbench"], [-3, 2, "furnace"],
  [-4, 0, "campfire"], [3, 0, "farm"], [0, -4, "bed"], [0, 3, "storage"],
];
const TURRETS: [number, number][] = [[-5, -5], [4, -5], [4, 4], [-5, 4], [-1, -6], [5, -1], [0, 5], [-6, 0]];

// ───────────────────────── 25단계: AI 요새 ─────────────────────────
// 세기가 높을수록: 성벽 겹 수 (×2~4 한 겹 · ×6~8 이중 · ×10~12 삼중) · 성벽 위 탑(포탑) 간격이 좁아짐 · 바깥 함정 띠
// 성문은 위·아래 (2칸, 양옆에 성문 탑). 모퉁이마다 탑.

export interface FortSpec {
  rings: number;
  /** 성벽 반지름 (칸): 벽은 -R ~ R-1 사각형 둘레 */
  wallR: number[];
  /** 성벽 위 탑 간격 (칸) */
  spacing: number;
  /** 바깥 함정 띠 반지름 (칸) */
  trapR: number;
  /** 영역 (깃발 · 지을 수 없음) · 자원·진지가 안 생기는 범위 (칸) */
  territory: number;
  clear: number;
}

export function fortSpec(mult: number): FortSpec {
  const rings = mult <= 4 ? 1 : mult <= 8 ? 2 : 3;
  const wallR = [7, 10, 13].slice(0, rings);
  const spacing = mult <= 2 ? 6 : mult <= 4 ? 5 : mult <= 8 ? 4 : 3;
  const trapR = wallR[rings - 1] + 2;
  return { rings, wallR, spacing, trapR, territory: trapR + 2, clear: trapR + 3 };
}

/** 요새 단계 이름 */
export const FORT_TIER_NAMES = ["", "나무 울타리", "돌 성벽", "탑 성벽", "금빛 요새"];
/** 가까이 가면 경고 (영역 + 이 칸 안) · 다시 경고하려면 이만큼 멀어져야 */
export const FORT_WARN = { nearTiles: 9, resetTiles: 18 };

/** 요새 겉모습 단계 1~4 (나무 울타리 → 돌 성벽 → 탑 성벽 → 금빛 요새): 업그레이드 레벨, 세기가 높으면 더 높게 시작 */
export function fortressTier(level: number, mult: number): number {
  const floor = mult >= 12 ? 3 : mult >= 8 ? 2 : 1;
  return Math.max(1, Math.min(4, Math.max(level, floor)));
}

/** 성벽 한 겹 (문에서 양쪽으로 둘러치는 순서). 탑: 모퉁이 · 성문 양옆 · spacing 칸마다 */
function ringItems(R: number, spacing: number): RivalPlanItem[] {
  const lo = -R;
  const hi = R - 1;
  const ring: { dx: number; dy: number; door: boolean; side: number; t: number; order: number }[] = [];
  for (let t = lo; t <= hi; t++) {
    const mid = t === -1 || t === 0;
    const dist = mid ? 0 : t < -1 ? -1 - t : t;
    // 위(0)·아래(2)만 문
    ring.push({ dx: t, dy: lo, door: mid, side: 0, t, order: dist * 4 + 0 });
    ring.push({ dx: hi, dy: t, door: false, side: 1, t, order: dist * 4 + 1 });
    ring.push({ dx: t, dy: hi, door: mid, side: 2, t, order: dist * 4 + 2 });
    ring.push({ dx: lo, dy: t, door: false, side: 3, t, order: dist * 4 + 3 });
  }
  const seen = new Set<string>();
  ring.sort((a, b) => a.order - b.order);
  const out: RivalPlanItem[] = [];
  for (const w of ring) {
    const k = `${w.dx},${w.dy}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (w.door) {
      out.push({ role: "door", dx: w.dx, dy: w.dy, look: "door", part: w.t === -1 ? "gate_l" : "gate_r" });
      continue;
    }
    const corner = (w.dx === lo || w.dx === hi) && (w.dy === lo || w.dy === hi);
    const gateSide = (w.side === 0 || w.side === 2) && (w.t === -2 || w.t === 1);
    // 모퉁이에서부터 spacing 칸마다
    const fromCorner = Math.min(w.t - lo, hi - w.t);
    const tower = corner || gateSide || (fromCorner > 1 && fromCorner % spacing === 0);
    if (tower) out.push({ role: "turret", dx: w.dx, dy: w.dy, look: "arrow_turret", part: "tower" });
    else out.push({ role: "wall", dx: w.dx, dy: w.dy, look: "wood_wall", part: "wall" });
  }
  return out;
}

/** 바깥 함정 띠: 한 칸 걸러 (성문 앞은 비움) */
function trapBand(R: number): RivalPlanItem[] {
  const out: RivalPlanItem[] = [];
  const lo = -R;
  const hi = R - 1;
  for (let t = lo; t <= hi; t += 2) {
    const gate = t >= -3 && t <= 2;
    if (!gate) {
      out.push({ role: "trap", dx: t, dy: lo, look: "spike_trap" });
      out.push({ role: "trap", dx: t, dy: hi, look: "spike_trap" });
    }
    out.push({ role: "trap", dx: lo, dy: t, look: "spike_trap" });
    out.push({ role: "trap", dx: hi, dy: t, look: "spike_trap" });
  }
  const seen = new Set<string>();
  return out.filter((it) => {
    const k = `${it.dx},${it.dy}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * 짓는 순서대로 기지 계획. 촌장 집(2×2)은 (dx,dy) = (-1,-1)~(0,0) 칸, 가운데 = 칸 모서리 (hx, hy).
 * 안쪽 성벽 → 집·포탑 → 바깥 성벽들 → 함정 띠
 */
function makePlan(f: FortSpec): RivalPlanItem[] {
  const plan: RivalPlanItem[] = [{ role: "hall", dx: 0, dy: 0, look: "hall", part: "hall" }];
  const hut = (i: number) => plan.push({ role: "hut", dx: HUTS[i][0], dy: HUTS[i][1], look: HUTS[i][2] });
  const turret = (i: number) => plan.push({ role: "turret", dx: TURRETS[i][0], dy: TURRETS[i][1], look: "arrow_turret", part: "tower" });
  for (let i = 0; i < 4; i++) hut(i);
  turret(0);
  turret(2);
  ringItems(f.wallR[0], f.spacing).forEach((it, i) => {
    plan.push(it);
    if (i === 20) turret(1);
    if (i === 34) turret(3);
  });
  for (let i = 4; i < 8; i++) hut(i);
  for (let i = 4; i < 8; i++) turret(i);
  for (let r = 1; r < f.rings; r++) plan.push(...ringItems(f.wallR[r], f.spacing));
  plan.push(...trapBand(f.trapR));
  return plan;
}

const PLANS = new Map<string, RivalPlanItem[]>();
/** 이 세기 마을의 기지 계획 (같은 모양은 함께 씀) */
export function rivalPlan(mult: number): RivalPlanItem[] {
  const f = fortSpec(mult);
  const key = `${f.rings},${f.spacing}`;
  let p = PLANS.get(key);
  if (!p) PLANS.set(key, (p = makePlan(f)));
  return p;
}

/** 22단계 기준 계획 (세기 ×2) — 숫자 성장 속도 기준 */
export const RIVAL_PLAN: RivalPlanItem[] = rivalPlan(2);

/** 체력·비용 기준 건물 (벽: 나무 → 돌 → 철 → 금, 포탑: 화살 → 대포 → 마법) */
export function rivalBaseKind(item: RivalPlanItem, level: number): string {
  if (item.role === "wall") return level >= 5 ? "gold_wall" : level >= 4 ? "iron_wall" : level >= 2 ? "stone_wall" : "wood_wall";
  if (item.role === "turret") return level >= 5 ? "magic_turret" : level >= 3 ? "cannon_turret" : "arrow_turret";
  return item.look;
}

/** 화면 그림: 요새 부분이면 "fort:단계:부분" (클라이언트가 마을 색을 입힌 그림으로), 아니면 건물 그림 */
export function rivalLook(item: RivalPlanItem, level: number, mult = 2): string {
  if (item.part) return `fort:${fortressTier(level, mult)}:${item.part}`;
  return rivalBaseKind(item, level);
}

/** "fort:3:tower" → { tier: 3, part: "tower" } */
export function parseFortLook(look: string): { tier: number; part: FortPart } | null {
  if (!look.startsWith("fort:")) return null;
  const [, t, part] = look.split(":");
  return { tier: Math.max(1, Math.min(4, Number(t) || 1)), part: part as FortPart };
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
export function rivalUpgradeCost(built: number, level: number, plan: RivalPlanItem[] = RIVAL_PLAN): number {
  if (level >= UPGRADE_MAX_LEVEL) return Infinity;
  const step = UPGRADE_COST[level - 1];
  const extra = Object.values(step.extra).reduce((a, b) => a + (b ?? 0), 0);
  let sum = 0;
  // 25단계: 요새가 커져도 업그레이드가 너무 비싸지지 않게 22단계 기준 크기까지만 셈
  const n = Math.min(built, plan.length, RIVAL_PLAN.length);
  for (let i = 0; i < n; i++) {
    const it = plan[i];
    if (it.role === "hall" || it.role === "hut") continue;
    sum += planItemCost(it) * step.costMul + extra * 0.25;
  }
  return Math.ceil(sum * RIVAL.upgradeCostMul);
}

// ───────────────────────── 26단계: 영토 확장 (전초기지) ─────────────────────────

/**
 * AI 마을은 시간이 지나면 본진 밖에 전초기지(작은 성벽 · 모퉁이 포탑 · 가운데 깃발)를 지어 영토를 넓힘.
 * 모험: 가장 가까운 이웃 마을 쪽으로 사슬처럼 뻗어 나감 → 영토가 맞닿으면 AI 끼리 싸움 (깃발 체력이 줄어 무너짐).
 * 깃발을 부수면 전초기지가 무너지고 그 땅을 되찾음 (보상). 멀리 있으면 숫자로만 (위치 · 깃발 체력).
 */
export const OUTPOST = {
  /** 영역 반지름 (칸) — 지도에 마을 색 · 지을 수 없음 */
  territory: 16,
  /** 사슬 간격 (칸): 앞 전초기지 · 본진에서 이만큼 */
  step: 34,
  /** 성벽 반지름 (칸): -R..R 사각형 둘레, 모퉁이 4곳 포탑, 각 변 가운데는 입구 */
  wallR: 3,
  /** 계획의 이만큼을 지어야 확장 시작 */
  startBuiltFrac: 0.3,
  /** 다음 전초기지까지 (게임 시각) */
  everyMinMs: 5 * 60_000,
  everyMaxMs: 8 * 60_000,
  /** 최대 수 = maxBase + floor(세기 / 2) (×2 → 5, ×12 → 10) */
  maxBase: 4,
  /** 깃발 체력 = 촌장 집 체력 × coreHpMul */
  coreHpMul: 0.5,
  /** 생존 악몽 (작은 맵): 영역 · 간격 · 최대 수 · 간격 시간 · 우리 기지(맵 가운데)에서 이만큼 떨어져야 */
  survival: { territory: 10, step: 22, max: 3, everyMs: 150_000, baseClearTiles: 40 },
  /** 부순 보상 (× 세기): 코인 · 모두 경험치 · 환생 포인트 */
  reward: { coinsPerMult: 60, xpPerMult: 25, rebirthBase: 2, rebirthPerMult: 0.5 },
  /** AI 끼리 싸움: 맞닿은 전초기지 깃발이 초당 잃는 체력 비율 × (상대 세기 ÷ 내 세기) */
  warPerSec: 0.004,
  /** 25단계 요새처럼 센 마을은 이미 몇 개 지은 채로 (모험 새 세계): floor((세기 - 2) / 4) */
  headStartPer: 4,
};

export type OutpostRole = "wall" | "turret" | "flag";
export interface OutpostPart {
  role: OutpostRole;
  dx: number;
  dy: number;
}

/** 전초기지 모양 (가운데 칸 기준): 둘레 벽 · 모퉁이 포탑 · 각 변 가운데 입구 · 가운데 깃발 */
export function outpostLayout(R = OUTPOST.wallR): OutpostPart[] {
  const out: OutpostPart[] = [{ role: "flag", dx: 0, dy: 0 }];
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      if (Math.abs(dx) !== R && Math.abs(dy) !== R) continue;
      if (dx === 0 || dy === 0) continue; // 입구
      out.push({ role: Math.abs(dx) === R && Math.abs(dy) === R ? "turret" : "wall", dx, dy });
    }
  }
  return out;
}

/** 이 세기 마을의 최대 전초기지 수 */
export function outpostMax(mult: number, survival = false): number {
  return survival ? OUTPOST.survival.max : OUTPOST.maxBase + Math.floor(mult / 2);
}

/** 모험 모드: 마을 촌장 집 가운데 (칸 모서리 좌표) */
export function rivalHallTile(key: RivalKey, mapTiles: number): { tx: number; ty: number } {
  const a = (RIVALS[key].clock / 12) * Math.PI * 2;
  const r = RIVAL.radiusFrac * mapTiles;
  const c = mapTiles / 2;
  return { tx: Math.round(c + Math.sin(a) * r), ty: Math.round(c - Math.cos(a) * r) };
}

/** 22단계 생존 모드 (악몽 · 63단계 헬): 12시 꼬마용 마을 */
export const SURVIVAL_RIVAL = {
  key: "dragon" as RivalKey,
  /** 맵 위쪽 가운데: 촌장 집 칸 (맵 위에서 tyFromTop 칸) */
  tyFromTop: 13,
  /** 세기: 1일차 multStart → multEnd (rampDays 일차에 도달) */
  multStart: 2,
  multEnd: 8,
  rampDays: 7,
  /** 63단계: 헬은 더 세게 (1일차 multStart → rampDays 일차 multEnd). 요새 모양은 악몽과 같게 (multEnd 기준 — 건물 수가 늘면 렉) */
  hell: { multStart: 3, multEnd: 10 },
  /** 생존 맵은 하루가 짧아서 더 빨리 자람 (1분 포인트 배율) */
  incomeMul: 3,
  /** 쓰러진 AI 플레이어가 본부에서 다시 나오는 시간 (무한 부활) */
  respawnMs: 15_000,
  /** 24단계: 생존 악몽 AI 팀 색 (빨강) */
  tint: 0xe84a4a,
  /** 촌장 집을 부수면 이 날 수 동안 조용함 (그 뒤 레벨 1부터 다시) */
  quietDays: 2,
  /** 촌장 집을 부순 보상 (팀 창고 · 모두에게 경험치) */
  reward: { wood: 200, stone: 200, iron: 40, gold: 15, food: 80 },
  rewardXp: 300,
};

/** 생존 모드 꼬마용 마을이 나오는 난이도 (악몽 · 헬) */
export function hasSurvivalRival(difficulty: string): boolean {
  return difficulty === "nightmare" || difficulty === "hell";
}

/** 생존 모드 꼬마용 마을의 그날 세기 (악몽: 1일차 ×2 → 7일차 ×8 · 헬: ×3 → ×10) */
export function survivalRivalMult(day: number, difficulty = "nightmare"): number {
  const s = SURVIVAL_RIVAL;
  const a = difficulty === "hell" ? s.hell.multStart : s.multStart;
  const b = difficulty === "hell" ? s.hell.multEnd : s.multEnd;
  const t = Math.max(0, Math.min(1, (day - 1) / (s.rampDays - 1)));
  return Math.round((a + (b - a) * t) * 10) / 10;
}

/** 끝판왕 경쟁 표시: AI 마을의 성장 정도 (0~100) — 지은 건물 · 업그레이드 · 세기 */
export function rivalProgress(built: number, level: number, mult: number): number {
  const b = Math.min(1, built / rivalPlan(mult).length);
  const l = (level - 1) / Math.max(1, UPGRADE_MAX_LEVEL - 1);
  return Math.max(0, Math.min(100, Math.round((b * 0.6 + l * 0.4) * (0.55 + (mult / 12) * 0.45) * 100)));
}

/** AI 플레이어·건물을 쓰러뜨린 경험치 (AI 플레이어는 × 마을 세기 + 그 AI 레벨) */
export const RIVAL_XP = { resident: 3, perAiLevel: 2, building: 2 };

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
 * 27단계: AI 는 우리 마을·기지로 쳐들어오지 않음 (생존·모험, 모든 난이도 — 몬스터 무리도 보내지 않음).
 * 자기 본진과 영토 안에서만 사냥·채집·건설·업그레이드·영토 확장을 하고,
 * 우리가 영토에 들어와 전초기지를 공격하면 그때 가까운 AI 가 지키러 와서 싸움.
 */
export const GUARD = {
  /** 전초기지 건물이 이 시간 안에 맞았으면 "공격받는 중" */
  hitMs: 4000,
  /** 지키러 가는 AI 수 (한 전초기지에) */
  count: 2,
  /** 조용해진 뒤 이만큼 더 머물다 본진으로 */
  stayMs: 15_000,
  /** 전초기지 성벽 바깥으로 이 칸 수까지 쫓아가 싸움 */
  aggroPad: 8,
};

/**
 * 27단계 모험: 항복한 AI 마을은 days 일 뒤 아침에 "재건" 경고와 함께 다시 기지를 세움 (레벨 1부터).
 * 다시 일어날 때마다 세기가 한 단계 강해짐 (×2 → ×3 …, 최대 maxMult). 재건 전까지는 안전 구역 유지.
 * 다시 정복하면 확정 장비 등급이 재건 횟수만큼 높아짐 (equipment.ts GEAR_DROP.rebuildBonusR).
 */
export const REBUILD = {
  days: 5,
  multStep: 1,
  maxMult: 14,
  maxTimes: 12,
};

export function rebuiltMult(baseMult: number, rebuilds: number): number {
  return Math.min(REBUILD.maxMult, baseMult + rebuilds * REBUILD.multStep);
}

/** 끝판왕 경쟁: 우리 마을 진행도 (가 본 지역 · 정복한 진지 · 끝판왕) 0~100 */
export function ourRaceProgress(regionsFound: number, regionsTotal: number, campsConquered: number, campsTotal: number, finalDown: boolean): number {
  if (finalDown) return 100;
  const r = regionsTotal > 0 ? Math.max(0, regionsFound - 1) / Math.max(1, regionsTotal - 1) : 0;
  const c = campsTotal > 0 ? campsConquered / campsTotal : 0;
  return Math.max(0, Math.min(99, Math.round((r * 0.5 + c * 0.5) * 100)));
}

// ───────────────────────── 24단계: AI 플레이어 팀 ─────────────────────────
// 마을 주민(동물) 대신 우리처럼 직업을 가진 AI 플레이어 4명 (전사·사냥꾼·건축가·채집가).
// - 경험치로 레벨업, 레벨업마다 능력 하나 (직업에 맞는 것 먼저), 직업 스킬·대시를 씀
// - 멀리 있을 때는 숫자로만 성장 (분당 경험치), 가까이 가면 실제로 나타나 채집·사냥·건설·업그레이드
// - 쓰러지면 respawnMs 뒤 본부(촌장 집)에서 부활
// - 세기 배수(마을 mult)는 그대로 체력·피해에 곱해짐

export type AiClass = "warrior" | "hunter" | "builder" | "gatherer";
export const AI_CLASSES: AiClass[] = ["warrior", "hunter", "builder", "gatherer"];

export function isAiClass(v: unknown): v is AiClass {
  return typeof v === "string" && (AI_CLASSES as string[]).includes(v);
}

export const AI_TEAM = {
  /** 최고 레벨 (우리와 같음) */
  maxLevel: 40,
  /** 숫자 성장: 1분마다 경험치 = xpPerMin + 세기 × xpPerMult (생존은 × incomeMul) */
  xpPerMin: 10,
  xpPerMult: 2,
  /** 실제로 나타나 있을 때: 채집 한 번 · 몬스터 처치 (× 몬스터 경험치) · 건물 수리/짓기 */
  gatherXp: 1,
  killXpMul: 1,
  buildXp: 2,
  /** 체력 = (baseHp + 직업 체력 + 능력 + 레벨당) × 세기 × hpMul */
  baseHp: 60,
  hpPerLevel: 4,
  hpMul: 0.75,
  /** 피해 = (baseDamage + 능력 피해 × 0.5) × (1 + 레벨당 비율) × 직업 근접 배율 × 세기 */
  baseDamage: 5,
  damagePerLevel: 0.025,
  /** 공격 간격 (우리보다 느리게 · 능력 "빠른 손놀림"으로 빨라짐) */
  attackCooldownMs: 900,
  /** 걷는 속도 (우리 180) */
  speed: 150,
  /** 사냥꾼 활 */
  bowRange: 260,
  arrowSpeed: 430,
  /** 스킬 쿨타임 배율 (우리보다 조금 느리게) */
  skillCdMul: 1.3,
  /** 스킬 피해·회복 배율 (× 세기) */
  skillDamageMul: 0.35,
  skillHealMul: 0.5,
  /** 대시: 거리 · 쿨타임 · 이보다 멀면 붙으러 · 체력이 이 비율 아래면 피하기 */
  dash: { distance: 110, cooldownMs: 3500, far: 200, fleeHp: 0.35 },
  /** 아무도 없을 때 일하러 가는 범위 (촌장 집에서 px) */
  workRange: 560,
  /** 건축가: 한 번 두드릴 때 수리 (최대 체력 비율) */
  hammerFrac: 0.06,
  /** 새로 지은 건물은 이 체력 비율로 시작 → 건축가가 두드려 완성 */
  newBuildingFrac: 0.35,
  /** 직업별로 먼저 고르는 능력 (앞일수록 먼저, 없으면 랜덤) */
  perkPref: {
    warrior: ["whirl_master", "sharp_blade", "tough_body", "iron_skin", "swift_strikes", "vampire", "critical_eye"],
    hunter: ["eagle_eye", "sharp_blade", "critical_eye", "swift_strikes", "light_feet", "lucky_dodge"],
    builder: ["fix_master", "tough_body", "iron_skin", "focus", "sharp_blade", "second_wind"],
    gatherer: ["second_wind", "tough_body", "focus", "lucky_dodge", "light_feet"], // 64단계: 따뜻한 손길 없앰
  } as Record<AiClass, PerkId[]>,
};

/** AI 플레이어 한 명 (숫자 상태 · 저장) */
export interface AiMemberData {
  cls: AiClass;
  level: number;
  xp: number;
  /** 고른 능력 횟수 (PERK_IDS 순서) */
  perks: number[];
}

/** 이름표: "AI 사냥꾼 Lv12" */
export function aiName(cls: string, level: number): string {
  const name = CLASSES[cls as AiClass]?.name ?? "플레이어";
  return `AI ${name} Lv${level}`;
}

/** AI 레벨업 경험치 (우리와 같음: leveling.ts xpToNext) */
export function aiXpToNext(level: number): number {
  return 30 + 20 * (Math.max(1, level) - 1);
}

/** 레벨업 능력 고르기: 3개 중 직업에 맞는 것 (없으면 첫째) */
export function aiPickPerk(cls: AiClass, stacks: number[], rnd: () => number = Math.random): PerkId | null {
  const choices = rollPerks(stacks, cls, 3, rnd);
  if (choices.length === 0) return null;
  for (const id of AI_TEAM.perkPref[cls]) if (choices.includes(id)) return id;
  return choices[0];
}

export function emptyAiPerks(): number[] {
  return PERK_IDS.map(() => 0);
}

/** 능력 이름 (레벨업 알림) */
export function perkLabel(id: PerkId): string {
  return `${PERKS[id].icon} ${PERKS[id].name}`;
}

/** AI 플레이어 능력치 (세기 mult 포함) */
export function aiStats(cls: AiClass, level: number, perks: number[], mult: number) {
  const c = CLASSES[cls];
  const ps = perkStats(perks);
  const t = AI_TEAM;
  const lv = Math.max(1, level);
  const hp = Math.min(RIVAL.hpCap, Math.round((t.baseHp + c.hpBonus + ps.maxHp + t.hpPerLevel * (lv - 1)) * mult * t.hpMul));
  const dmgBase = (t.baseDamage + ps.damage * 0.5) * (1 + t.damagePerLevel * (lv - 1)) * mult;
  const skill = c.skill;
  return {
    hp,
    /** 근접 (전사 ×1.5) */
    damage: Math.max(1, Math.round(dmgBase * c.meleeMul)),
    /** 활 (사냥꾼) */
    bowDamage: Math.max(1, Math.round(dmgBase * ((c.bow?.damage ?? 10) / 10))),
    bowRange: Math.round(t.bowRange * (1 + ps.bowRange)),
    attackCooldownMs: Math.round(t.attackCooldownMs / (1 + ps.attackSpeed)),
    speed: Math.round(t.speed * (1 + ps.moveSpeed)),
    /** 받는 피해 ÷ armor (마을 세기 방어 + 능력 강철 피부) */
    armor: (1 + (mult - 1) * RIVAL.armorPerMult) / Math.max(0.5, 1 - ps.armor),
    dodge: ps.dodge,
    crit: ps.crit,
    lifesteal: ps.lifesteal,
    /** 초당 회복 */
    regen: ps.regen * mult * 0.5,
    skillCooldownMs: Math.round(skill.cooldownMs * t.skillCdMul * (1 - ps.skillCooldown)),
    skillDamage: Math.round((skill.damage ?? 0) * (1 + ps.skillPower) * mult * t.skillDamageMul * (1 + 0.02 * (lv - 1))),
    skillHeal: Math.round(((skill.heal ?? 0) + ps.skillHeal) * mult * t.skillHealMul),
    repairMul: 1 + ps.repairPower,
    dashCooldownMs: Math.round(t.dash.cooldownMs * (1 - ps.dashCd)),
  };
}

export type AiStats = ReturnType<typeof aiStats>;
