/**
 * 30단계: 내 배치도 (브라우저 저장, 최대 10개)
 * 형식: { version: 1, list: [{ id, at, bp: { v, name, mode, parts }, src? }] }
 * 31단계: 장터에서 산 배치도는 src(장터 id·만든 사람)를 달고 영구로 들어간다. 10개 제한에 세지 않는다.
 *        고쳐 쓸 수는 있지만(src 유지) 장터에 다시 올리거나 공유 코드를 만들 수는 없다.
 */
import { applyBpOrder } from "../../../shared/src/data/bpOrder";
import { CUSTOM_BP_MAX, validateCustom, type CustomBlueprint } from "../../../shared/src/data/customBlueprints";

export const MY_BP_KEY = "coop-survival.blueprints.v1";
/** 산 배치도 최대 수 (저장 공간 보호용) */
const BOUGHT_MAX = 300;

export interface BoughtFrom {
  /** 장터 배치도 id */
  mid: string;
  author: string;
}

export interface MyBlueprint {
  id: string;
  /** 마지막으로 저장한 때 (ms) */
  at: number;
  bp: CustomBlueprint;
  /** 31단계: 🛒 장터에서 산 것 (고친 것도 그대로) */
  src?: BoughtFrom;
}

function readSrc(v: unknown): BoughtFrom | undefined {
  const o = v as { mid?: unknown; author?: unknown } | null;
  if (!o || typeof o !== "object" || typeof o.mid !== "string" || !o.mid) return undefined;
  return { mid: o.mid.slice(0, 40), author: typeof o.author === "string" ? o.author.slice(0, 20) : "" };
}

export function loadMyBlueprints(): MyBlueprint[] {
  try {
    const raw = JSON.parse(localStorage.getItem(MY_BP_KEY) ?? "null") as { version?: number; list?: unknown[] } | null;
    if (!raw || raw.version !== 1 || !Array.isArray(raw.list)) return [];
    const out: MyBlueprint[] = [];
    let own = 0;
    let bought = 0;
    for (const e of raw.list) {
      const o = e as { id?: unknown; at?: unknown; bp?: unknown; src?: unknown };
      const bp = validateCustom(o?.bp);
      if (!bp || typeof o.id !== "string") continue;
      const src = readSrc(o.src);
      if (src ? bought >= BOUGHT_MAX : own >= CUSTOM_BP_MAX) continue;
      if (src) bought++;
      else own++;
      out.push({ id: o.id, at: typeof o.at === "number" ? o.at : 0, bp, ...(src ? { src } : {}) });
    }
    return out;
  } catch {
    return [];
  }
}

/** 10개 제한에 세는 것 (내가 만든 것)만 */
export function ownCount(list = loadMyBlueprints()) {
  return list.filter((e) => !e.src).length;
}

function write(list: MyBlueprint[]) {
  try {
    localStorage.setItem(MY_BP_KEY, JSON.stringify({ version: 1, list }));
  } catch {
    /* 저장 공간이 없으면 무시 */
  }
}

function newId() {
  return `m${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

/** 저장 (id 가 있으면 덮어쓰기). 꽉 차면 null. src: 산 배치도를 고친 것이면 그 표시를 이어 간다 */
export function saveMyBlueprint(bp: CustomBlueprint, id?: string, src?: BoughtFrom): MyBlueprint | null {
  const list = loadMyBlueprints();
  const i = id ? list.findIndex((e) => e.id === id) : -1;
  const keepSrc = i >= 0 ? list[i].src ?? src : src;
  const entry: MyBlueprint = { id: i >= 0 ? list[i].id : newId(), at: Date.now(), bp, ...(keepSrc ? { src: keepSrc } : {}) };
  if (i >= 0) list[i] = entry;
  else {
    if (!keepSrc && ownCount(list) >= CUSTOM_BP_MAX) return null;
    list.push(entry);
  }
  write(list);
  return entry;
}

/** 31단계: 장터에서 산 배치도 넣기 (이미 있으면 그대로) */
export function addBoughtBlueprint(bp: CustomBlueprint, src: BoughtFrom): MyBlueprint {
  const list = loadMyBlueprints();
  const had = list.find((e) => e.src?.mid === src.mid);
  if (had) return had;
  const entry: MyBlueprint = { id: newId(), at: Date.now(), bp, src };
  list.push(entry);
  write(list);
  return entry;
}

export function hasBought(mid: string) {
  return loadMyBlueprints().some((e) => e.src?.mid === mid);
}

/** 71단계: 순서 열쇠 — 만든 것은 저장 id, 산 것은 "m:" + 장터 id (다른 기기에서도 같음) */
export function entryKey(e: MyBlueprint): string {
  return e.src ? `m:${e.src.mid}`.slice(0, 48) : e.id;
}

/** 71단계: 순서대로 다시 저장 (열쇠 목록 차례로, 빠진 것은 뒤에). 바뀌었으면 true */
export function setMyBlueprintOrder(order: readonly string[]): boolean {
  const list = loadMyBlueprints();
  const next = applyBpOrder(list, order, entryKey);
  if (next.every((e, i) => e === list[i])) return false;
  write(next);
  return true;
}

export function deleteMyBlueprint(id: string) {
  write(loadMyBlueprints().filter((e) => e.id !== id));
}
