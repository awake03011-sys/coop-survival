// ───────────────────────── 16단계: 모험 모드 (넓은 세상 · 우리 마을) ─────────────────────────
// 생존 모드(밤 웨이브 · 15일 엔딩)와 별개로, 한 세계를 몇 주 동안 이어서 하는 모드.
// - 아주 넓은 맵을 청크(CHUNK_TILES 칸)로 나눠, 플레이어 근처 청크만 서버 상태에 올린다 (멀리 있는 자원은 보내지도 그리지도 않음)
// - 자원은 세계 씨앗(seed)으로 청크마다 똑같이 다시 만들 수 있어서, 저장은 "바뀐 것"(캔 자원·없앤 자원)만 한다
// - 마을은 오른쪽 아래(5시) 구석, 11시 방향으로 멀어질수록 위험한 지역 (REGIONS)
//
// 앞으로 넣기 쉬운 구조:
// - 지역: REGIONS 에 한 줄 추가 (위험도 구간 · 몬스터 · 자원 · 땅 색)
// - 상점·던전 같은 장소: LANDMARKS 에 한 줄 추가 (위험도 / 위치) → 지도에 표시, 서버에서 기능을 붙이면 됨
// - 최종 보스: LANDMARKS 의 final_lair (11시 끝) — 25단계 잠꾸러기 달님 (data/moon.ts)

import type { MonsterKind } from "./difficulty";
import type { ResourceKind, Stock } from "./resources";

export type GameMode = "survival" | "adventure";

export const GAME_MODES: Record<GameMode, { name: string; icon: string; description: string }> = {
  survival: { name: "생존 모드", icon: "🌙", description: "밤마다 몰려오는 몬스터를 막고 15일을 버텨요" },
  adventure: { name: "모험 모드", icon: "🗺️", description: "우리 마을을 꾸미고 넓은 세상을 모험해요 · 게임 오버 없이 계속 저장" },
};

export function isGameMode(v: unknown): v is GameMode {
  return v === "survival" || v === "adventure";
}

/** 타일 크기 (constants.ts 와 같음 — 여기서 import 하면 순환이 생겨서 숫자로) */
const T = 32;

export const ADV = {
  /**
   * 맵 한 변의 타일 수. 측정해서 정한 값 (README "모험 모드 맵 크기 측정" 참고).
   * 몬스터·펫 좌표를 16비트(0~65535px)로 보내므로 2047 칸이 상한 → 청크(18칸) 배수 1998 칸 = 63,936px.
   * 환경변수 ADV_MAP_TILES 로 새 세계 크기를 바꿀 수 있음 (이미 만든 세계는 저장된 크기 그대로)
   */
  mapTiles: 1998,
  minMapTiles: 128,
  maxMapTiles: 2034,
  /** 청크 한 변 (타일). 자원 배치 칸(CELL_TILES)의 배수 */
  chunkTiles: 18,
  /** 플레이어 칸에서 이 청크 거리(체비셰프) 안이면 불러옴 / 이보다 멀면 내림 */
  loadRadius: 2,
  unloadRadius: 3,
  /** 청크 불러오기/내리기 검사 간격 */
  chunkCheckMs: 400,

  /** 탐험 안개: 칸 하나 = 4×4 타일. 플레이어 주변 이 반경(타일)이 드러남 */
  fogCellTiles: 4,
  revealRadiusTiles: 13,
  fogCheckMs: 250,

  /** 마을 위치 (맵 비율, 5시 방향 = 오른쪽 아래 구석) */
  villageFx: 0.9,
  villageFy: 0.93,
  /** 마을 가운데: 이 반경(타일) 안은 자원 없음 */
  villageClearTiles: 7,
  /** 건설 가능 구역 반경 (타일) — 마을 둘레 넓게 */
  buildRadiusTiles: 48,
  /** 이 반경(타일) 안에서는 몬스터가 생기지 않음 */
  safeRadiusTiles: 16,

  /** 몬스터: 플레이어 주변 이 거리(px)에서 조금씩 생기고, 모든 플레이어에게서 이보다 멀어지면 사라짐 */
  spawnMinDist: 620,
  spawnMaxDist: 900,
  despawnDist: 1700,
  /** 쓰러지면 이만큼 뒤에 마을(침대)에서 부활 */
  reviveMs: 6000,
  /** 자동 저장 간격 */
  saveIntervalMs: 60_000,
  /** 마을 이름 최대 글자 수 */
  villageNameMax: 12,
  defaultVillageName: "우리 마을",
};

/** 자원 배치 칸 (3×3 타일에 자원 최대 1개, 가운데 타일 근처) → 자원끼리 항상 지나갈 틈이 있음 */
export const CELL_TILES = 3;

// ───────────────────────── 지역 (위험도) ─────────────────────────

export interface RegionDef {
  id: string;
  name: string;
  icon: string;
  /** 위험도 구간 [from, to) — 마을 0 → 11시 끝 1 */
  from: number;
  /** 땅 색 (지도 · 바닥 타일 틴트) */
  ground: number;
  /** 별 개수 (화면 표시) */
  stars: number;
  /** 자원: 3×3 칸에 자원이 있을 확률 + 종류 비중 */
  fill: number;
  resources: Partial<Record<ResourceKind, number>>;
  /** 몬스터: 종류 비중 */
  monsters: Partial<Record<MonsterKind, number>>;
  /** 플레이어 한 명 주변에 동시에 있을 수 있는 수 / 새로 생기는 간격(ms) */
  maxNear: number;
  spawnEveryMs: number;
  /** 체력·공격 배율 · 엘리트 확률 */
  hpMul: number;
  dmgMul: number;
  eliteChance: number;
  /** 17단계: 이 지역의 몬스터 진지 수 · 순간이동 돌 수 */
  camps: number;
  stones: number;
  /** 17단계: 진지 체력(1명 기준) · 지키는 몬스터 수 · 정복 보상 (모두에게 경험치 + 팀 창고, 보관 한도 무시) */
  camp: { hp: number; guards: number; xp: number; reward: Partial<Stock> };
}

// prettier-ignore
export const REGIONS: RegionDef[] = [
  { id: "meadow", name: "마을 들판", icon: "🏡", from: 0, ground: 0x7cc56a, stars: 0, fill: 0.32,
    resources: { tree: 6, rock: 3, ore_vein: 1.2 },
    monsters: { zombie: 2, wolf: 1 }, maxNear: 1, spawnEveryMs: 40_000, hpMul: 0.45, dmgMul: 0.4, eliteChance: 0,
    camps: 2, stones: 2, camp: { hp: 300, guards: 2, xp: 60, reward: { wood: 40, stone: 30, food: 20 } } },
  { id: "forest", name: "속삭이는 숲", icon: "🌳", from: 0.12, ground: 0x4f9a4a, stars: 1, fill: 0.55,
    resources: { tree: 9, rock: 2, ore_vein: 1.5, copper_vein: 0.6 },
    monsters: { zombie: 3, wolf: 3, slime: 1 }, maxNear: 3, spawnEveryMs: 14_000, hpMul: 0.8, dmgMul: 0.7, eliteChance: 0.02,
    camps: 5, stones: 3, camp: { hp: 700, guards: 3, xp: 120, reward: { wood: 80, stone: 40, food: 30, ore: 15 } } },
  { id: "hills", name: "바위 언덕", icon: "⛰️", from: 0.32, ground: 0x9a9a6a, stars: 2, fill: 0.5,
    resources: { rock: 5, ore_vein: 3, copper_vein: 2, tree: 2, gold_vein: 0.5 },
    monsters: { skeleton: 3, wolf: 2, mole: 1, spider: 1 }, maxNear: 4, spawnEveryMs: 10_000, hpMul: 1.2, dmgMul: 1, eliteChance: 0.05,
    camps: 7, stones: 3, camp: { hp: 1400, guards: 4, xp: 200, reward: { stone: 80, ore: 40, copper_ore: 20, iron: 10 } } },
  { id: "swamp", name: "안개 늪", icon: "🌫️", from: 0.52, ground: 0x5f7f6a, stars: 3, fill: 0.45,
    resources: { tree: 3, rock: 2, copper_vein: 2, gold_vein: 1.2, crystal_node: 0.5 },
    monsters: { spider: 3, shaman: 2, slime: 2, bomb_bat: 1, shield: 1 }, maxNear: 5, spawnEveryMs: 8_000, hpMul: 1.8, dmgMul: 1.4, eliteChance: 0.08,
    camps: 8, stones: 3, camp: { hp: 2400, guards: 5, xp: 300, reward: { copper_ore: 40, gold_ore: 15, crystal_ore: 8, food: 40 } } },
  { id: "ashland", name: "잿빛 화산", icon: "🌋", from: 0.72, ground: 0x8a6a5a, stars: 4, fill: 0.4,
    resources: { rock: 3, ore_vein: 2, gold_vein: 2, crystal_node: 1, tree: 1.2 },
    monsters: { troll: 2, giant_bat: 2, shield: 2, skeleton: 2 }, maxNear: 6, spawnEveryMs: 7_000, hpMul: 2.6, dmgMul: 1.8, eliteChance: 0.12,
    camps: 8, stones: 3, camp: { hp: 3800, guards: 6, xp: 440, reward: { iron: 40, gold_ore: 30, crystal_ore: 15 } } },
  { id: "shadow", name: "그림자 땅", icon: "🌑", from: 0.88, ground: 0x5a4f72, stars: 5, fill: 0.4,
    resources: { rock: 2, gold_vein: 2, crystal_node: 2, tree: 1 },
    monsters: { troll: 2, giant_bat: 2, shaman: 2, shield: 2, spider: 2 }, maxNear: 7, spawnEveryMs: 6_000, hpMul: 3.6, dmgMul: 2.3, eliteChance: 0.18,
    camps: 6, stones: 2, camp: { hp: 5500, guards: 7, xp: 620, reward: { iron: 40, gold: 30, crystal: 20 } } },
];

export function regionFor(danger: number): RegionDef {
  return REGIONS[regionIndex(danger)];
}

export function regionIndex(danger: number): number {
  let i = 0;
  for (let k = 0; k < REGIONS.length; k++) if (danger >= REGIONS[k].from) i = k;
  return i;
}

/** 지역 이름 + 별 ("🌳 속삭이는 숲 ★") */
export function regionTitle(r: RegionDef): string {
  return `${r.icon} ${r.name}${r.stars > 0 ? ` ${"★".repeat(r.stars)}` : ""}`;
}

/** 지도에 표시할 장소. 앞으로 상점·던전·최종 보스를 여기에 추가 (지금은 마을과 "?" 자리만) */
export interface LandmarkDef {
  id: string;
  name: string;
  icon: string;
  /** 맵 비율 위치 */
  fx: number;
  fy: number;
  /** 아직 준비 중 (지도에 "?" 로만) */
  comingSoon?: boolean;
}

export const LANDMARKS: LandmarkDef[] = [
  // 25단계: 최종 보스 잠꾸러기 달님 (data/moon.ts)
  { id: "final_lair", name: "잠꾸러기 달님", icon: "🌙", fx: 0.07, fy: 0.07 },
];

/** 25단계: 달님 둥지 둘레 빈 터 (나무·진지·들판 몬스터·늪·화산 함정 없음) */
export const LAIR = { arenaTiles: 22 };

export function lairSpot(g: { mapPx: number }) {
  const l = LANDMARKS.find((m) => m.id === "final_lair")!;
  return { x: l.fx * g.mapPx, y: l.fy * g.mapPx };
}

/** (x, y) 가 달님 둥지 빈 터 (+ pad 칸) 안인가 */
export function inLair(g: { mapPx: number }, x: number, y: number, padTiles = 0): boolean {
  const l = lairSpot(g);
  const r = (LAIR.arenaTiles + padTiles) * 32;
  return Math.abs(l.x - x) < r && Math.abs(l.y - y) < r && Math.hypot(l.x - x, l.y - y) < r;
}

// ───────────────────────── 위치 계산 ─────────────────────────

export interface AdvGeometry {
  mapTiles: number;
  mapPx: number;
  villageX: number;
  villageY: number;
  /** 마을에서 가장 먼 모서리까지 거리 (위험도 1) */
  maxDist: number;
}

export function advGeometry(mapTiles: number): AdvGeometry {
  const mapPx = mapTiles * T;
  const villageX = (Math.floor(mapTiles * ADV.villageFx) + 0.5) * T;
  const villageY = (Math.floor(mapTiles * ADV.villageFy) + 0.5) * T;
  const maxDist = Math.hypot(villageX, villageY);
  return { mapTiles, mapPx, villageX, villageY, maxDist };
}

/** 위험도 0(마을) ~ 1(11시 끝) */
export function dangerAt(g: AdvGeometry, x: number, y: number): number {
  return Math.max(0, Math.min(1, Math.hypot(x - g.villageX, y - g.villageY) / g.maxDist));
}

export function inBuildZone(g: AdvGeometry, tx: number, ty: number): boolean {
  return Math.hypot((tx + 0.5) * T - g.villageX, (ty + 0.5) * T - g.villageY) <= ADV.buildRadiusTiles * T;
}

/** 마을 표지판 칸 (가운데) — 여기엔 건물을 지을 수 없음 */
export function signTile(g: AdvGeometry): { tx: number; ty: number } {
  return { tx: Math.floor(g.villageX / T), ty: Math.floor(g.villageY / T) };
}

// ───────────────────────── 결정적 난수 (세계 씨앗) ─────────────────────────

/** 정수 해시 → 0 ~ 2^32-1 */
export function hash3(seed: number, a: number, b: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (a + 0x7f4a7c15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13) ^ (b + 0x165667b1), 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function mulberry32(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 부드러운 값 노이즈 0~1 (숲이 모여 있게) */
export function valueNoise(seed: number, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const r = (a: number, b: number) => hash3(seed, a, b) / 4294967296;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = r(x0, y0) + (r(x0 + 1, y0) - r(x0, y0)) * sx;
  const bottom = r(x0, y0 + 1) + (r(x0 + 1, y0 + 1) - r(x0, y0 + 1)) * sx;
  return top + (bottom - top) * sy;
}

function pickWeighted<K extends string>(table: Partial<Record<K, number>>, roll: number): K | null {
  let total = 0;
  for (const k in table) total += table[k] ?? 0;
  let x = roll * total;
  for (const k in table) {
    x -= table[k] ?? 0;
    if (x < 0) return k;
  }
  return null;
}

export function rollMonster(region: RegionDef, roll: number): MonsterKind {
  return pickWeighted(region.monsters, roll) ?? "zombie";
}

export interface ChunkNode {
  /** 세계에서 하나뿐인 id (자원 칸 좌표) */
  id: string;
  kind: ResourceKind;
  x: number;
  y: number;
}

export function chunkCount(mapTiles: number) {
  return Math.ceil(mapTiles / ADV.chunkTiles);
}

/**
 * 청크 하나의 자원 (세계 씨앗으로 항상 똑같이 나옴). 서버만 씀.
 * 자원 칸(3×3 타일)마다 확률(지역 fill × 숲 노이즈)로 하나, 가운데 타일 안에서 조금 흔들림.
 */
export function generateChunk(seed: number, g: AdvGeometry, cx: number, cy: number): ChunkNode[] {
  const out: ChunkNode[] = [];
  const cellsPerChunk = ADV.chunkTiles / CELL_TILES;
  const maxCell = Math.floor(g.mapTiles / CELL_TILES);
  for (let j = 0; j < cellsPerChunk; j++) {
    for (let i = 0; i < cellsPerChunk; i++) {
      const gx = cx * cellsPerChunk + i;
      const gy = cy * cellsPerChunk + j;
      if (gx >= maxCell || gy >= maxCell) continue;
      // 맵 가장자리 한 줄은 비움
      if (gx === 0 || gy === 0 || gx === maxCell - 1 || gy === maxCell - 1) continue;
      const rnd = mulberry32(hash3(seed, gx, gy));
      const tx = gx * CELL_TILES + 1;
      const ty = gy * CELL_TILES + 1;
      const x = (tx + 0.5) * T + Math.round((rnd() - 0.5) * 24);
      const y = (ty + 0.5) * T + Math.round((rnd() - 0.5) * 24);
      const fromVillage = Math.hypot(x - g.villageX, y - g.villageY) / T;
      if (fromVillage < ADV.villageClearTiles) continue;
      const danger = dangerAt(g, x, y);
      const region = regionFor(danger);
      const forest = valueNoise(seed + 77, gx / 7, gy / 7);
      let p = region.fill * (0.35 + forest * 1.3);
      // 마을 가까이는 드물게 (건설 공간)
      if (fromVillage < ADV.villageClearTiles * 3) p *= 0.4;
      if (rnd() >= p) continue;
      const kind = pickWeighted(region.resources, rnd());
      if (!kind) continue;
      out.push({ id: `c${gx}_${gy}`, kind, x, y });
    }
  }
  return out;
}

// ───────────────────────── 탐험 안개 ─────────────────────────

export function fogSize(mapTiles: number) {
  const n = Math.ceil(mapTiles / ADV.fogCellTiles);
  return { cols: n, rows: n };
}

/** 비트 배열 → base64 (브라우저 · Node 공용) */
export function bitsToBase64(bits: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bits.length; i += 0x8000) s += String.fromCharCode(...bits.subarray(i, i + 0x8000));
  return btoa(s); // 브라우저 · Node 16+ 모두 있음
}

export function base64ToBits(b64: string, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let bin = "";
  try {
    bin = atob(b64);
  } catch {
    bin = "";
  }
  for (let i = 0; i < Math.min(length, bin.length); i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function fogGet(bits: Uint8Array, idx: number): boolean {
  return (bits[idx >> 3] & (1 << (idx & 7))) !== 0;
}

export function fogSet(bits: Uint8Array, idx: number) {
  bits[idx >> 3] |= 1 << (idx & 7);
}

/** 마을 이름 정리 (앞뒤 공백, 제어문자, 길이) */
export function sanitizeVillageName(v: unknown): string {
  if (typeof v !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  return [...s].slice(0, ADV.villageNameMax).join("");
}

// ───────────────────────── 17단계: 지역 풍경 · 진지 · 순간이동 돌 ─────────────────────────

/** 바닥 무늬·장식·나무 겉모습용 고정 씨앗 (화면 전용 — 세계마다 같아도 됨) */
const LOOK_SEED = 4242;

/**
 * 바닥·나무에 쓰는 지역 번호. 경계 근처는 칸마다 조금씩 흔들어서 두 지역 타일이 섞여 깔림
 * (게임 규칙(몬스터 세기)은 흔들지 않은 regionFor 를 씀)
 */
export function lookRegionIndex(g: AdvGeometry, tx: number, ty: number): number {
  const maxTiles = g.maxDist / T;
  const danger = dangerAt(g, (tx + 0.5) * T, (ty + 0.5) * T);
  // 큰 물결(경계선이 구불구불) + 작은 덩어리(풀밭 조각이 섞여 들어감) + 칸마다 아주 조금(가장자리가 들쭉날쭉)
  const wave = (valueNoise(LOOK_SEED, tx / 13, ty / 13) - 0.5) * (34 / maxTiles);
  const blob = (valueNoise(LOOK_SEED + 7, tx / 3, ty / 3) - 0.5) * (22 / maxTiles);
  const grain = (hash3(LOOK_SEED + 1, tx, ty) / 4294967296 - 0.5) * (5 / maxTiles);
  return regionIndex(danger + wave + blob + grain);
}

/** 바닥 타일 변형 0~3 (칸마다 고정) */
export function groundVariant(tx: number, ty: number): number {
  const r = hash3(LOOK_SEED + 2, tx, ty) / 4294967296;
  return r < 0.55 ? 0 : r < 0.8 ? 1 : r < 0.93 ? 2 : 3;
}

/** 작은 장식(꽃·버섯·자갈…)이 있는 칸인지. 자원 자리(3×3 칸 가운데)와 마을 가운데는 피함 */
export function hasProp(g: AdvGeometry, tx: number, ty: number): boolean {
  if (tx % CELL_TILES === 1 && ty % CELL_TILES === 1) return false;
  if (Math.hypot((tx + 0.5) * T - g.villageX, (ty + 0.5) * T - g.villageY) < 4 * T) return false;
  return hash3(LOOK_SEED + 3, tx, ty) / 4294967296 < 0.028;
}

export type SiteType = "camp" | "stone";

/** 진지 · 순간이동 돌 (세계 씨앗으로 정해짐) */
export interface AdvSiteDef {
  id: string;
  type: SiteType;
  x: number;
  y: number;
  /** REGIONS 번호 */
  region: number;
}

export const SITE = {
  /** 마을 기본 돌: 표지판에서 (dx, dy) 칸 */
  villageStone: { dx: -3, dy: -1 },
  /** 진지끼리 / 다른 장소와 최소 거리 (칸) */
  campGapTiles: 40,
  stoneGapTiles: 26,
  /** 마을에서 최소 거리 (칸) — 안전 구역 밖 */
  villageGapTiles: ADV.safeRadiusTiles + 16,
  /** 진지: 플레이어가 이 거리(px) 안에 오면 진지·무리가 나타나고, 모두 이보다 멀어지면 사라짐 (체력 원래대로) */
  campLoadDist: 1250,
  campUnloadDist: 1900,
  /** 지키는 몬스터: 진지 둘레 이 범위에서 플레이어를 노리고 / 이보다 멀리 따라가지 않음 */
  guardAggro: 380,
  guardLeash: 470,
  /** 지키는 몬스터 다시 채우기 간격 (진지가 살아 있는 동안) */
  guardRefillMs: 25_000,
  /** 인원 한 명 늘 때마다 진지 체력 + */
  campHpPerPlayer: 0.4,
  /** 정복한 진지 둘레 안전 구역 (칸) — 몬스터가 생기지 않음 */
  safeRadiusTiles: 14,
  /** 자원이 생기지 않는 둘레 (칸) */
  campClearTiles: 4,
  stoneClearTiles: 2,
  /** 돌을 만지는 거리 / 순간이동 버튼이 뜨는 거리 (px) */
  touchDist: 56,
  useDist: 96,
  /** 26단계: 지역마다 순간이동 돌을 더 (원래 수 × extraStoneMul, 가장 빈 곳부터 골고루) */
  extraStoneMul: 1.5,
  extraStoneGapTiles: 30,
};

/**
 * 세계의 진지·돌 자리. 씨앗으로 항상 똑같이 나옴 (저장에는 정복/켜짐 상태만).
 * 지역마다 region.camps / region.stones 개를 서로 떨어뜨려 놓는다 (마을·최종 보스 자리와도 떨어짐)
 */
export function generateSites(seed: number, g: AdvGeometry, avoid?: (x: number, y: number) => boolean): AdvSiteDef[] {
  const out: AdvSiteDef[] = [];
  const st = signTile(g);
  const vs = SITE.villageStone;
  out.push({ id: "stone_village", type: "stone", x: (st.tx + vs.dx + 0.5) * T, y: (st.ty + vs.dy + 0.5) * T, region: 0 });
  const rnd = mulberry32(hash3(seed, 901, 17));
  const need = REGIONS.map((r) => ({ camp: r.camps, stone: r.stones }));
  const count = REGIONS.map(() => ({ camp: 0, stone: 0 }));
  const lair = LANDMARKS.find((l) => l.id === "final_lair");
  const margin = 6;
  const span = g.mapTiles - margin * 2;
  let left = need.reduce((a, n) => a + n.camp + n.stone, 0);
  for (let tries = 0; tries < 80_000 && left > 0; tries++) {
    const tx = margin + Math.floor(rnd() * span);
    const ty = margin + Math.floor(rnd() * span);
    const x = (tx + 0.5) * T;
    const y = (ty + 0.5) * T;
    const ri = regionIndex(dangerAt(g, x, y));
    const type: SiteType | null = count[ri].camp < need[ri].camp ? "camp" : count[ri].stone < need[ri].stone ? "stone" : null;
    if (!type) continue;
    if (Math.hypot(x - g.villageX, y - g.villageY) < SITE.villageGapTiles * T) continue;
    if (lair && (Math.hypot(x - lair.fx * g.mapPx, y - lair.fy * g.mapPx) < SITE.campGapTiles * T || inLair(g, x, y, 4))) continue;
    let ok = true;
    for (const o of out) {
      const gap = type === "camp" && o.type === "camp" ? SITE.campGapTiles : SITE.stoneGapTiles;
      if (Math.hypot(o.x - x, o.y - y) < gap * T) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    count[ri][type]++;
    left--;
    out.push({ id: `${type}_${REGIONS[ri].id}_${count[ri][type]}`, type, x, y, region: ri });
  }
  addExtraStones(seed, g, out, avoid);
  return out;
}

/**
 * 26단계: 순간이동 돌 더 (원래 자리 · id 는 그대로 두고 따로 씨앗으로).
 * 지역마다 후보를 많이 뽑아 이미 있는 돌에서 가장 먼 곳부터 → 너무 먼 빈 곳이 없게 골고루
 */
function addExtraStones(seed: number, g: AdvGeometry, out: AdvSiteDef[], avoid?: (x: number, y: number) => boolean) {
  const rnd = mulberry32(hash3(seed, 2605, 31));
  const lair = LANDMARKS.find((l) => l.id === "final_lair");
  const margin = 8;
  const span = g.mapTiles - margin * 2;
  // 지역별 후보 자리
  const cands: { x: number; y: number }[][] = REGIONS.map(() => []);
  for (let i = 0; i < 9000; i++) {
    const x = (margin + Math.floor(rnd() * span) + 0.5) * T;
    const y = (margin + Math.floor(rnd() * span) + 0.5) * T;
    if (Math.hypot(x - g.villageX, y - g.villageY) < SITE.villageGapTiles * T) continue;
    if (lair && (Math.hypot(x - lair.fx * g.mapPx, y - lair.fy * g.mapPx) < SITE.campGapTiles * T || inLair(g, x, y, 4))) continue;
    if (avoid?.(x, y)) continue;
    cands[regionIndex(dangerAt(g, x, y))].push({ x, y });
  }
  REGIONS.forEach((r, ri) => {
    const n = Math.ceil(r.stones * SITE.extraStoneMul);
    for (let k = 1; k <= n; k++) {
      let best: { x: number; y: number } | null = null;
      let bestD = 0;
      for (const c of cands[ri]) {
        let d = Infinity;
        for (const o of out) {
          const dd = Math.hypot(o.x - c.x, o.y - c.y);
          // 진지 바로 옆은 피함
          if (o.type === "camp" && dd < SITE.stoneGapTiles * T) {
            d = -1;
            break;
          }
          if (o.type === "stone" && dd < d) d = dd;
        }
        if (d > bestD) {
          bestD = d;
          best = c;
        }
      }
      if (!best || bestD < SITE.extraStoneGapTiles * T) break;
      out.push({ id: `stone_${r.id}_x${k}`, type: "stone", x: best.x, y: best.y, region: ri });
    }
  });
}

/** 진지 체력 (인원 보정) */
export function campHp(region: RegionDef, players: number): number {
  return Math.min(65000, Math.round(region.camp.hp * (1 + SITE.campHpPerPlayer * Math.max(0, players - 1))));
}

/**
 * 26단계: 모험 모드 환생 포인트 (게임 오버 없이 그때그때, 같은 보상은 한 번만).
 * 진지 정복 · 지역 첫 발견 · 사냥꾼 처치는 지역 번호(1~5)가 클수록 많이. 달님은 체력 1% 깎을 때마다.
 * (AI 마을 항복 · 전초기지는 rivals.ts)
 */
export const ADV_REBIRTH = {
  campPerRegion: 2,
  campBase: 1,
  regionFoundPerRegion: 3,
  hunterPerRegion: 2,
  moonPerPct: 1,
};

/** 26단계: 포탈 두루마리 (귀환 두루마리 대신) */
export const PORTAL = {
  /** 이 거리 안으로 들어가면 반대쪽 포탈로 (px) */
  enterRadius: 24,
  /** 도착: 반대쪽 포탈 아래로 이만큼 (다시 바로 들어가지 않게) */
  arriveOffset: 48,
  /** 파란 포탈은 쓴 사람 앞(위)에 이만큼 */
  openOffset: 64,
  /** 마을 주황 포탈: 마을 가운데에서 이 거리 둘레 */
  villageRing: 110,
};
