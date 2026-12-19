/**
 * 31단계: 배치도 장터
 * - 30단계 배치도 형식(v:1)을 그대로 서버에 올려요.
 * - 가격·제한·속도 제한은 여기서 바꿔요 (서버·화면이 같이 씀).
 */
import type { BuildingKind } from "./buildings";
import { BLUEPRINTS, BLUEPRINT_IDS } from "./blueprints";
import { partCells, turnKind, type CustomMode } from "./customBlueprints";

/** 올릴 때 고를 수 있는 가격 (환생 포인트) */
export const MARKET_PRICES = [0, 10, 20, 30, 50] as const;
/** 한 사람이 동시에 올려 둘 수 있는 수 */
export const MARKET_MAX_PER_USER = 5;
/** 이보다 건물이 적으면 못 올림 */
export const MARKET_MIN_PARTS = 5;
/** 한 번에 불러오는 수 */
export const MARKET_PAGE = 20;
/** 서로 다른 사람의 신고가 이만큼 쌓이면 자동으로 숨김 */
export const MARKET_REPORT_HIDE = 3;
/** 목록 캐시 (ms) */
export const MARKET_CACHE_MS = 30_000;
/** 속도 제한 (ms) */
export const MARKET_RATE = { upload: 60_000, buy: 1_000, like: 1_000, report: 1_000 } as const;

export type MarketSort = "hot" | "new" | "cheap";
export type MarketReason = "name" | "copy" | "etc";
export const MARKET_REASONS: Record<MarketReason, string> = { name: "이름이 이상함", copy: "똑같은 배치 베끼기", etc: "기타 (직접 적기)" };
/** 71단계: "기타" 신고 사유 최대 글자 수 */
export const MARKET_REPORT_NOTE_MAX = 100;

/** 71단계: "기타" 사유 검사 (화면·서버 같이 씀). 문제 없으면 "" */
export function reportNoteProblem(note: unknown, hasBad: (s: string) => boolean): string {
  if (typeof note !== "string") return "사유를 적어 주세요";
  const t = note.trim();
  if (!t) return "사유를 적어 주세요";
  if ([...t].length > MARKET_REPORT_NOTE_MAX) return `사유는 ${MARKET_REPORT_NOTE_MAX}자까지 적을 수 있어요`;
  if (hasBad(t)) return "사유에 쓸 수 없는 말이 있어요";
  return "";
}

/** 71단계: 직접 적는 가격도 같은 한도 안에서 (무료 0 ~ 가장 비싼 버튼 50, 정수) */
export const MARKET_PRICE_MIN = 0;
export const MARKET_PRICE_MAX = MARKET_PRICES[MARKET_PRICES.length - 1];

export function isMarketPrice(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= MARKET_PRICE_MIN && v <= MARKET_PRICE_MAX;
}

/** 71단계: 직접 적은 가격 글 → 숫자 (틀리면 null) */
export function parseMarketPrice(raw: string): number | null {
  const t = raw.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = Number(t);
  return isMarketPrice(n) ? n : null;
}

/** 장터 카드 하나 (서버 → 화면) */
export interface MarketItem {
  id: string;
  v: number;
  name: string;
  /** 만든 사람 닉네임 */
  author: string;
  mode: CustomMode;
  parts: { kind: BuildingKind; dx: number; dy: number }[];
  price: number;
  likes: number;
  sales: number;
  /** 올린 때 (ms) */
  at: number;
  /** 요청한 사람 기준 */
  mine?: boolean;
  owned?: boolean;
  liked?: boolean;
  reported?: boolean;
}

/** 내 장터 (만든 사람용) */
export interface MarketMineItem extends MarketItem {
  /** 받은 포인트 합 */
  earned: number;
  reports: number;
  hidden: boolean;
  /** 71단계: "기타" 신고 사유 (최대 10개) */
  notes?: string[];
}

// ───────── 모양 해시 (돌리기·뒤집기·옮기기만 한 것은 같은 것으로) ─────────

/** 8가지 (돌리기 4 × 뒤집기 2) 중 k 번째 변환 */
function tf(k: number, x: number, y: number): [number, number] {
  const m = k >= 4;
  const r = k % 4;
  let a = m ? -x : x;
  let b = y;
  for (let i = 0; i < r; i++) [a, b] = [-b, a];
  return [a, b];
}

/**
 * 배치 모양의 기준 문자열: 8가지 변환마다 (건물 칸을 변환 → 맨 왼쪽 위를 0,0 으로) 정렬한 글 중 가장 작은 것.
 * 울타리는 90°/270° 돌리면 가로↔세로가 바뀜.
 */
export function canonicalShape(parts: readonly { kind: BuildingKind; dx: number; dy: number }[]): string {
  let best = "";
  for (let k = 0; k < 8; k++) {
    const odd = k % 2 === 1;
    const items: { kind: string; x: number; y: number }[] = [];
    for (const p of parts) {
      const cells = partCells(p).map((c) => tf(k, c.dx, c.dy));
      const x = Math.min(...cells.map((c) => c[0]));
      const y = Math.min(...cells.map((c) => c[1]));
      items.push({ kind: odd ? turnKind(p.kind) : p.kind, x, y });
    }
    const mx = Math.min(...items.map((i) => i.x));
    const my = Math.min(...items.map((i) => i.y));
    const s = items
      .map((i) => `${i.kind}@${i.x - mx},${i.y - my}`)
      .sort()
      .join(";");
    if (!best || s < best) best = s;
  }
  return best;
}

/** cyrb53 (빠른 문자열 해시) */
function cyrb53(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** 모양 해시 (28자) */
export function shapeHash(parts: readonly { kind: BuildingKind; dx: number; dy: number }[]): string {
  const s = canonicalShape(parts);
  return cyrb53(s, 1).toString(16).padStart(14, "0") + cyrb53(s, 2).toString(16).padStart(14, "0");
}

/** 추천 배치도 6종의 모양 (그대로 올리는 건 막음) */
export const PRESET_HASHES: ReadonlySet<string> = new Set(BLUEPRINT_IDS.map((id) => shapeHash(BLUEPRINTS[id].parts)));
