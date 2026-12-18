import { KEY_ACTION_BY_ID, allClashes, codeLabel, codesOf, keyClash, RESERVED_CODES, type KeyAction, type KeyBinds } from "../../shared/src/data/hotkeys";

/**
 * 39단계: 키 설정 — 동작별 키를 브라우저에 저장하고, 게임 전체가 여기서 키를 확인한다.
 *   isKey(e, "dash") · held("up") · label("skill") · setKey · resetKeys
 */
const STORE = "coop-survival.keys.v1";

let binds: KeyBinds = load();
const listeners = new Set<() => void>();
const down = new Set<string>();

function load(): KeyBinds {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    const out: KeyBinds = {};
    if (raw && typeof raw === "object")
      for (const [id, code] of Object.entries(raw)) {
        const a = KEY_ACTION_BY_ID[id];
        if (a && !a.fixed && typeof code === "string" && code && !RESERVED_CODES.has(code)) out[id] = code;
      }
    // 64단계: 기본 키가 바뀌어(스킬2 X → E · 상호작용 E → G …) 예전에 저장한 키와 겹치면, 겹친 저장 키는 기본값으로
    for (let guard = 0; guard < 50; guard++) {
      const c = allClashes(out)[0];
      if (!c) break;
      const drop = c[0] in out ? c[0] : c[1];
      if (!(drop in out)) break;
      delete out[drop];
    }
    return out;
  } catch {
    return {};
  }
}

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(binds));
  } catch {
    /* 저장 못 해도 이번 판은 그대로 */
  }
  for (const f of listeners) f();
}

export function getBinds(): KeyBinds {
  return binds;
}

/** 이 동작의 지금 키 (첫 번째) */
export function keyCode(id: string): string {
  return codesOf(binds, id)[0] ?? "";
}

/** 이 동작의 보이는 키 이름 (예: "Q", "Space") */
export function label(id: string): string {
  return codeLabel(keyCode(id));
}

/** 이 키 입력이 그 동작인지 (Ctrl·Alt·Meta 를 같이 누르면 아님) */
export function isKey(e: KeyboardEvent, id: string): boolean {
  if (e.ctrlKey || e.altKey || e.metaKey) return false;
  return codesOf(binds, id).includes(e.code);
}

/** 그 동작 키를 누르고 있는지 (이동 · Space 공격) */
export function held(id: string): boolean {
  for (const c of codesOf(binds, id)) if (down.has(c)) return true;
  return false;
}

export function heldCode(code: string): boolean {
  return down.has(code);
}

/** 키 바꾸기. 겹치면 바꾸지 않고 겹치는 동작을 돌려줌 (swap = 서로 바꾸기) */
export function setKey(id: string, code: string, swap = false): KeyAction | undefined {
  const a = KEY_ACTION_BY_ID[id];
  if (!a || a.fixed || RESERVED_CODES.has(code)) return;
  const other = keyClash(binds, id, code);
  if (other && !swap) return other;
  const old = keyCode(id);
  binds = { ...binds, [id]: code };
  if (other) {
    if (other.fixed || (other.alt ?? []).includes(code)) {
      // 바꿀 수 없는 키를 가져가려 함 → 되돌림
      binds = { ...binds, [id]: old };
      return other;
    }
    binds[other.id] = old;
  }
  for (const k of Object.keys(binds)) if (binds[k] === KEY_ACTION_BY_ID[k]?.code) delete binds[k];
  save();
  return undefined;
}

export function resetKeys() {
  binds = {};
  save();
}

export function onKeysChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** 키 설정 화면이 다음 키를 기다리는 중이면 게임은 키를 무시 */
let capturing = false;
export function setCapturing(on: boolean) {
  capturing = on;
}
export function isCapturing() {
  return capturing;
}

// 누르고 있는 키 (입력칸에 글 쓰는 중은 빼고)
if (typeof window !== "undefined") {
  window.addEventListener(
    "keydown",
    (e) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      down.add(e.code);
    },
    { capture: true },
  );
  window.addEventListener("keyup", (e) => down.delete(e.code), { capture: true });
  window.addEventListener("blur", () => down.clear());
  document.addEventListener("visibilitychange", () => down.clear());
}

export function clearHeld() {
  down.clear();
}
