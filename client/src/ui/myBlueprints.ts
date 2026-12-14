/**
 * 30단계: 내 배치도 (브라우저 저장, 최대 10개)
 * 형식: { version: 1, list: [{ id, at, bp: { v, name, mode, parts } }] }
 */
import { CUSTOM_BP_MAX, validateCustom, type CustomBlueprint } from "../../../shared/src/data/customBlueprints";

export const MY_BP_KEY = "coop-survival.blueprints.v1";

export interface MyBlueprint {
  id: string;
  /** 마지막으로 저장한 때 (ms) */
  at: number;
  bp: CustomBlueprint;
}

export function loadMyBlueprints(): MyBlueprint[] {
  try {
    const raw = JSON.parse(localStorage.getItem(MY_BP_KEY) ?? "null") as { version?: number; list?: unknown[] } | null;
    if (!raw || raw.version !== 1 || !Array.isArray(raw.list)) return [];
    const out: MyBlueprint[] = [];
    for (const e of raw.list) {
      const o = e as { id?: unknown; at?: unknown; bp?: unknown };
      const bp = validateCustom(o?.bp);
      if (!bp || typeof o.id !== "string") continue;
      out.push({ id: o.id, at: typeof o.at === "number" ? o.at : 0, bp });
      if (out.length >= CUSTOM_BP_MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

function write(list: MyBlueprint[]) {
  try {
    localStorage.setItem(MY_BP_KEY, JSON.stringify({ version: 1, list: list.slice(0, CUSTOM_BP_MAX) }));
  } catch {
    /* 저장 공간이 없으면 무시 */
  }
}

/** 저장 (id 가 있으면 덮어쓰기). 꽉 차면 null */
export function saveMyBlueprint(bp: CustomBlueprint, id?: string): MyBlueprint | null {
  const list = loadMyBlueprints();
  const i = id ? list.findIndex((e) => e.id === id) : -1;
  const entry: MyBlueprint = { id: i >= 0 ? list[i].id : `m${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, at: Date.now(), bp };
  if (i >= 0) list[i] = entry;
  else {
    if (list.length >= CUSTOM_BP_MAX) return null;
    list.push(entry);
  }
  write(list);
  return entry;
}

export function deleteMyBlueprint(id: string) {
  write(loadMyBlueprints().filter((e) => e.id !== id));
}
