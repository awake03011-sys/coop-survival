/**
 * 30단계: 내가 만드는 배치도 (게임 시작 전 "📐 배치도 만들기")
 * - 좌표는 본진 칸 기준 상대 좌표 (dx, dy) — 기존 추천 배치도(blueprints.ts)와 같음
 * - 목록 순서 = 짓는 순서
 * - 데이터에 버전 번호(v)를 넣어 둠 → 나중에 서버(31단계 장터)에 올릴 때도 같은 형식
 * - 공유 코드: "BP1." 로 시작하는 짧은 문자열 (이름 · 모드 · 건물 목록 · 확인 글자)
 */
import { BUILDINGS, type BuildingKind } from "./buildings";
import type { ResourceType } from "./resources";
import { FENCE_TURN } from "./petgrow";

export const CUSTOM_BP_VERSION = 1;
/** 브라우저에 저장할 수 있는 내 배치도 수 */
export const CUSTOM_BP_MAX = 10;
/** 이름 최대 글자 수 */
export const CUSTOM_NAME_MAX = 12;
/** 건물 최대 개수 (32단계: 80 → 200). 편집기·서버 검사·공유 코드·장터가 모두 이 값 하나를 쓴다 */
export const CUSTOM_PARTS_MAX = 200;
/** 본진에서 가로·세로로 이만큼까지 (격자 25×25) */
export const CUSTOM_RANGE = 12;
/** 본진 둘레 (|dx|,|dy| ≤ 이 값) 는 비워 둠 (모두가 나타나는 자리) */
export const CUSTOM_BASE_CLEAR = 1;

export type CustomMode = "survival" | "adventure";

export interface CustomPart {
  kind: BuildingKind;
  dx: number;
  dy: number;
}

export interface CustomBlueprint {
  /** 데이터 형식 버전 */
  v: number;
  name: string;
  mode: CustomMode;
  parts: CustomPart[];
}

/**
 * 공유 코드에서 건물 번호 → 종류. 뒤에만 덧붙일 것 (순서를 바꾸면 옛 코드가 깨짐)
 */
export const CUSTOM_KINDS: readonly BuildingKind[] = [
  "wood_wall", "stone_wall", "door", "iron_wall", "barricade", "spike_wall", "gold_wall",
  "spike_trap", "slow_trap", "explosive_trap", "arrow_turret", "cannon_turret", "flame_turret", "frost_turret", "magic_turret",
  "workbench", "furnace", "farm", "storage", "blacksmith", "auto_harvester", "well", "teleport_pad",
  "deco_flowerbed", "deco_fountain", "deco_flag", "deco_lanterns", "deco_bench", "deco_swing", "deco_picnic", "deco_lamp",
  "deco_flower_arch", "deco_duck_pond", "deco_rainbow", "fence_h", "fence_v", "fence_gate", "bowl_food", "bowl_water",
  "campfire", "bed", "healer", "watchtower", "heal_totem", "repair_workshop", "war_banner", "lamp_tower",
].filter((k) => k in BUILDINGS) as BuildingKind[];

/** 그 모드에서 배치도에 넣을 수 있는 건물인가 (하나만 지을 수 있는 건물·모험 전용은 제외) */
export function customKindAllowed(kind: string, mode: CustomMode): kind is BuildingKind {
  if (!(CUSTOM_KINDS as readonly string[]).includes(kind)) return false;
  const def = BUILDINGS[kind as BuildingKind];
  if (!def || def.unique) return false;
  if (mode === "survival" && def.adventureOnly) return false;
  return true;
}

export function customKinds(mode: CustomMode): BuildingKind[] {
  return CUSTOM_KINDS.filter((k) => customKindAllowed(k, mode));
}

/** 건물이 차지하는 상대 칸들 */
export function partCells(p: { kind: BuildingKind; dx: number; dy: number }): { dx: number; dy: number }[] {
  const s = BUILDINGS[p.kind].size ?? 1;
  const out: { dx: number; dy: number }[] = [];
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) out.push({ dx: p.dx + x, dy: p.dy + y });
  return out;
}

/** 이 칸에 놓을 수 있나 (범위 안 · 본진 자리 아님) */
export function cellOk(dx: number, dy: number): boolean {
  if (Math.abs(dx) > CUSTOM_RANGE || Math.abs(dy) > CUSTOM_RANGE) return false;
  if (Math.abs(dx) <= CUSTOM_BASE_CLEAR && Math.abs(dy) <= CUSTOM_BASE_CLEAR) return false;
  return true;
}

/** 이름 다듬기: 앞뒤 공백·줄바꿈·꺾쇠 제거, 최대 12자 */
export function cleanCustomName(v: unknown): string {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").trim() : "";
  return [...s].slice(0, CUSTOM_NAME_MAX).join("");
}

/**
 * 검사하고 다듬어서 돌려줌 (틀리면 null). 서버도 같은 함수로 검사
 * - 버전 · 모드 · 이름 · 건물 종류 · 범위 · 겹침 · 개수
 */
export function validateCustom(raw: unknown): CustomBlueprint | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== CUSTOM_BP_VERSION) return null;
  const mode = o.mode === "adventure" ? "adventure" : o.mode === "survival" ? "survival" : null;
  if (!mode) return null;
  const name = cleanCustomName(o.name);
  if (!name) return null;
  if (!Array.isArray(o.parts) || o.parts.length < 1 || o.parts.length > CUSTOM_PARTS_MAX) return null;
  const used = new Set<string>();
  const parts: CustomPart[] = [];
  for (const p of o.parts) {
    if (!p || typeof p !== "object") return null;
    const { kind, dx, dy } = p as Record<string, unknown>;
    if (typeof kind !== "string" || !customKindAllowed(kind, mode)) return null;
    if (!Number.isInteger(dx) || !Number.isInteger(dy)) return null;
    const part = { kind, dx: dx as number, dy: dy as number };
    for (const c of partCells(part)) {
      const k = `${c.dx},${c.dy}`;
      if (!cellOk(c.dx, c.dy) || used.has(k)) return null;
      used.add(k);
    }
    parts.push(part);
  }
  return { v: CUSTOM_BP_VERSION, name, mode, parts };
}

/** 다 짓는 데 필요한 총 재료 */
export function customCost(parts: readonly { kind: BuildingKind }[]): Partial<Record<ResourceType, number>> {
  const out: Partial<Record<ResourceType, number>> = {};
  for (const p of parts) {
    for (const [r, n] of Object.entries(BUILDINGS[p.kind].cost) as [ResourceType, number][]) out[r] = (out[r] ?? 0) + n;
  }
  return out;
}

/** "방어 먼저": 필요한 생산 건물(작업대·화로) → 벽·문 → 포탑·함정 → 나머지 (같은 무리 안에서는 놓은 순서) */
export function defenseFirst<T extends { kind: BuildingKind }>(parts: readonly T[]): T[] {
  const need = new Set<string>();
  for (const p of parts) for (const r of BUILDINGS[p.kind].requires ?? []) need.add(r);
  const rank = (p: T) => {
    const def = BUILDINGS[p.kind];
    if (need.has(p.kind)) return 0;
    if (def.category === "defense") return 1;
    if (def.category === "trap") return 2;
    return 3;
  };
  return parts.map((p, i) => ({ p, i, r: rank(p) })).sort((a, b) => a.r - b.r || a.i - b.i).map((e) => e.p);
}

/** 건물 하나 돌리기 (울타리 가로↔세로). 돌려도 같은 건물은 그대로 */
export function turnKind(kind: BuildingKind): BuildingKind {
  return (FENCE_TURN[kind] as BuildingKind | undefined) ?? kind;
}

/** 배치 전체를 시계 방향 90° (본진 기준). 크기 2 건물은 왼쪽 위 칸을 맞춰 줌 */
export function rotateAll(parts: readonly CustomPart[]): CustomPart[] {
  return parts.map((p) => {
    const s = BUILDINGS[p.kind].size ?? 1;
    // (x, y) → (-y, x), 크기 s 건물은 덮는 칸 범위를 돌린 뒤 왼쪽 위
    return { kind: turnKind(p.kind), dx: -(p.dy + s - 1), dy: p.dx };
  });
}

// ───────── 공유 코드 ─────────

const B36 = "0123456789abcdefghijklmnopqrstuvwxyz";
const OFF = 18; // dx, dy 에 더해서 0..35 로

function b64urlEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): string | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function check2(s: string): string {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1296;
  return B36[Math.floor(h / 36)] + B36[h % 36];
}

/** 배치도 → 공유 코드 ("BP1.<이름>.<모드><건물들>.<확인>") */
export function encodeCustom(bp: CustomBlueprint): string {
  let body = bp.mode === "adventure" ? "a" : "s";
  for (const p of bp.parts) {
    const k = CUSTOM_KINDS.indexOf(p.kind);
    body += B36[Math.floor(k / 36)] + B36[k % 36] + B36[p.dx + OFF] + B36[p.dy + OFF];
  }
  const head = `BP${CUSTOM_BP_VERSION}.${b64urlEncode(bp.name)}.${body}`;
  return `${head}.${check2(head)}`;
}

/** 공유 코드 최대 길이: 건물 하나가 4글자 + 이름(base64, 12자·글자당 최대 3바이트) + 머리말·검사 글자 + 여유 */
const CODE_MAX_LEN = CUSTOM_PARTS_MAX * 4 + 160;

/** 공유 코드 → 배치도 (잘못된 코드면 null) */
export function decodeCustom(code: unknown): CustomBlueprint | null {
  if (typeof code !== "string") return null;
  const s = code.replace(/\s+/g, "");
  if (s.length > CODE_MAX_LEN) return null;
  const m = /^BP(\d+)\.([A-Za-z0-9_-]+)\.([as])([0-9a-z]*)\.([0-9a-z]{2})$/.exec(s);
  if (!m) return null;
  const head = s.slice(0, s.lastIndexOf("."));
  if (check2(head) !== m[5]) return null;
  if (Number(m[1]) !== CUSTOM_BP_VERSION) return null;
  const name = b64urlDecode(m[2]);
  if (name === null) return null;
  const body = m[4];
  if (body.length % 4 !== 0) return null;
  const parts: { kind: string; dx: number; dy: number }[] = [];
  for (let i = 0; i < body.length; i += 4) {
    const k = B36.indexOf(body[i]) * 36 + B36.indexOf(body[i + 1]);
    const kind = CUSTOM_KINDS[k];
    if (!kind) return null;
    parts.push({ kind, dx: B36.indexOf(body[i + 2]) - OFF, dy: B36.indexOf(body[i + 3]) - OFF });
  }
  return validateCustom({ v: CUSTOM_BP_VERSION, name, mode: m[3] === "a" ? "adventure" : "survival", parts });
}
