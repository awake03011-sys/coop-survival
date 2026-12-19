// 33단계: PC 건설 단축키 (스타크래프트식) — 이 파일 한곳에서 정한다.
//   B = 기본 건물 메뉴, V = 방어 건물 메뉴, N = 특수 건물 메뉴 (37단계). 메뉴가 열린 상태에서 글자 키를 누르면 그 건물이 손에 잡힌다.
//   37단계: 메뉴 글자에 이동키 W A S D 와 늘 쓰는 키(Q 스킬 · E 두 번째 스킬 · K 봇 창 · X · 메뉴를 여는 B V N)는 쓰지 않는다.
//   64단계: 상호작용은 G · 궁극기는 R — 둘 다 메뉴 글자로도 쓰여서, 건설 메뉴가 열려 있는 동안은 메뉴 글자가 먼저 (R 과 같은 규칙).
//           숫자도 쓰지 않는다. 그래서 메뉴를 연 채로 WASD 로 움직여도 건물이 잡히지 않는다 (테스트 t37k 가 검사).
//   되도록 건물 이름(영어·한글 소리)의 첫 글자. 꾸미기 건물은 단축키 없이 건설 바(🌷 꾸미기 탭)에서 고른다.
import type { BuildingKind } from "./buildings";

export type BuildMenuId = "basic" | "advanced" | "special";

export const BUILD_MENUS: { id: BuildMenuId; key: string; action: string; name: string; icon: string }[] = [
  { id: "basic", key: "B", action: "buildBasic", name: "기본 건물", icon: "🔨" },
  { id: "advanced", key: "V", action: "buildDefense", name: "방어 건물", icon: "⚙️" },
  { id: "special", key: "N", action: "buildSpecial", name: "특수 건물", icon: "✨" },
];

/** 이동키 (메뉴 글자로 쓰면 안 됨) */
export const MOVE_KEYS = ["W", "A", "S", "D"];
/** 메뉴가 열려 있어도 늘 제 일을 하는 키 (메뉴 글자로 쓰면 안 됨 · 64단계: R·G 는 메뉴가 열려 있으면 메뉴 글자가 먼저) */
export const ALWAYS_KEYS = ["Q", "E", "K", "X"];

/** 메뉴별 [글자, 건물] (보이는 순서 그대로) */
export const BUILD_HOTKEYS: Record<BuildMenuId, [string, BuildingKind][]> = {
  basic: [
    ["L", "wood_wall"], // Log wall (나무 벽)
    ["R", "stone_wall"], // Rock wall
    ["G", "door"], // Gate
    ["Y", "barricade"], // Y 자 말뚝
    ["O", "storage"], // stOrage
    ["J", "workbench"], // 작업대 (Jakeopdae)
    ["F", "furnace"], // Furnace
    ["M", "farm"], // 밭 Meadow
    ["U", "well"], // 우물 (Umul)
    ["C", "campfire"], // Campfire
    ["Z", "bed"], // Zzz
    ["H", "healer"], // Healer
    ["T", "watchtower"], // Tower
    ["P", "shop"], // shoP (모험 모드만)
  ],
  advanced: [
    ["T", "arrow_turret"], // Turret
    ["C", "cannon_turret"], // Cannon
    ["F", "flame_turret"], // Fire
    ["Z", "frost_turret"], // freeZe
    ["M", "magic_turret"], // Magic
    ["P", "spike_trap"], // sPike
    ["L", "slow_trap"], // sLow
    ["O", "explosive_trap"], // bOOm
    ["I", "iron_wall"], // Iron
    ["G", "gold_wall"], // Gold
    ["R", "spike_wall"], // Razor wall
    ["Y", "sky_ballista"], // skY — 60단계: 용이 나와 있을 때만 보임 (61단계: S 는 아래로 걷기와 겹쳐 Y 로)
  ],
  special: [
    ["F", "blacksmith"], // Forge
    ["G", "auto_harvester"], // Gather
    ["T", "teleport_pad"], // Teleport
    ["H", "heal_totem"], // Heal
    ["R", "repair_workshop"], // Repair
    ["C", "war_banner"], // Cheer
    ["L", "lamp_tower"], // Lamp
    ["P", "easel"], // Painter — 54단계: 숨은 화가만 보임 (그림 복권 이젤)
  ],
};

/** 건물 → 단축키 (메뉴 글자 + 건물 글자), 없으면 null */
export function hotkeyOf(kind: string): { menu: BuildMenuId; menuKey: string; key: string } | null {
  for (const m of BUILD_MENUS) {
    const hit = BUILD_HOTKEYS[m.id].find(([, k]) => k === kind);
    if (hit) return { menu: m.id, menuKey: m.key, key: hit[0] };
  }
  return null;
}

/** 메뉴 안에서 글자 → 건물 */
export function hotkeyKind(menu: BuildMenuId, key: string): BuildingKind | null {
  const up = key.toUpperCase();
  return BUILD_HOTKEYS[menu].find(([k]) => k === up)?.[1] ?? null;
}

// ───────── 38단계: 스타크래프트식 명령 버튼판 · 39단계: 키 설정 ─────────
//   모든 동작을 KEY_ACTIONS 한곳에 적고, 기본 키는 KeyboardEvent.code 로 적는다 ("KeyW", "Space", "F2" …).
//   사람이 설정 → ⌨️ 키 설정 에서 바꾸면 그 키를 브라우저에 저장 (client/src/keymap.ts).
//   명령 버튼판 · 도움말 표 · 건물 창 버튼의 노란 글자는 모두 지금 키를 따라간다.

export type CommandContext = "self" | "building" | "bot";

export type KeyGroup = "move" | "basic" | "build" | "camera" | "screen" | "building" | "bot" | "adv" | "duel";

export interface KeyAction {
  id: string;
  name: string;
  group: KeyGroup;
  /** 기본 키 (KeyboardEvent.code) */
  code: string;
  /** 늘 함께 쓰는 키 (바꿀 수 없음, 예: 이동의 방향키) */
  alt?: string[];
  /** 이 동작은 그 것을 골랐을 때만 (명령 버튼판) */
  ctx?: "building" | "bot";
  /** 고급 단축키 (설정에서 켜면) */
  adv?: boolean;
  /** 바꿀 수 없음 (Esc) */
  fixed?: boolean;
}

export const KEY_GROUP_NAMES: Record<KeyGroup, string> = {
  move: "움직이기",
  basic: "기본",
  build: "건설",
  camera: "카메라",
  screen: "화면",
  building: "건물을 골랐을 때 (명령 버튼판)",
  bot: "봇을 골랐을 때 (명령 버튼판)",
  adv: "고급 단축키 (설정에서 켜면)",
  duel: "결투 (신사의 결투 화면에서만)",
};

export const KEY_ACTIONS: KeyAction[] = [
  { id: "up", name: "위로", group: "move", code: "KeyW", alt: ["ArrowUp"] },
  { id: "left", name: "왼쪽으로", group: "move", code: "KeyA", alt: ["ArrowLeft"] },
  { id: "down", name: "아래로", group: "move", code: "KeyS", alt: ["ArrowDown"] },
  { id: "right", name: "오른쪽으로", group: "move", code: "KeyD", alt: ["ArrowRight"] },
  { id: "dash", name: "대시", group: "basic", code: "Space" },
  { id: "dash2", name: "대시 (두 번째 키)", group: "basic", code: "ShiftLeft", alt: ["ShiftRight"] },
  { id: "skill", name: "스킬", group: "basic", code: "KeyQ" },
  // 64단계: 스킬 키는 Q · E · R 나란히 (두 번째 스킬 X → E · 상호작용 E → G)
  { id: "skill2", name: "두 번째 스킬", group: "basic", code: "KeyE" },
  // 61단계: 모든 직업 궁극기 = R (숨은 친구의 C · 화가의 F 칸이 여기로 합쳐짐). 고급 단축키 "밤 준비"는 비게 된 F 로
  { id: "ult", name: "궁극기", group: "basic", code: "KeyR" },
  { id: "interact", name: "상호작용", group: "basic", code: "KeyG" },
  // 45단계: 여우신사 — 보스 근처에서 결투 신청 (비어 있던 J)
  { id: "duelChallenge", name: "🧤 결투 신청 (여우신사)", group: "basic", code: "KeyJ" },
  { id: "bots", name: "배치도·봇 창", group: "basic", code: "KeyK" },
  // 68단계: [직업 바꾸기] (보조 직업이 있고 혼자일 때) — 건물을 고르면 그 건물의 [돌리기]가 먼저
  { id: "swapClass", name: "🔁 직업 바꾸기", group: "basic", code: "KeyT" },
  // 70단계: 게임 속도 ×1 → ×2 → ×3 (여럿이면 방장만)
  { id: "gameSpeed", name: "⏩ 게임 속도 바꾸기", group: "basic", code: "Equal" },
  { id: "menu", name: "메뉴", group: "basic", code: "Tab" },
  { id: "chat", name: "채팅", group: "basic", code: "Enter", alt: ["NumpadEnter"] },
  { id: "quick1", name: "빠른 칸 1", group: "basic", code: "Digit1" },
  { id: "quick2", name: "빠른 칸 2", group: "basic", code: "Digit2" },
  { id: "quick3", name: "빠른 칸 3", group: "basic", code: "Digit3" },
  { id: "quick4", name: "빠른 칸 4", group: "basic", code: "Digit4" },
  { id: "cancel", name: "취소 · 창 닫기 · 일시정지", group: "basic", code: "Escape", fixed: true },
  { id: "buildBasic", name: "기본 건설 메뉴", group: "build", code: "KeyB" },
  { id: "buildDefense", name: "방어 건설 메뉴", group: "build", code: "KeyV" },
  { id: "buildSpecial", name: "특수 건설 메뉴", group: "build", code: "KeyN" },
  { id: "camSelf", name: "내 캐릭터로 카메라", group: "camera", code: "F2" },
  { id: "perf", name: "성능 표시", group: "screen", code: "F3" },
  { id: "photo", name: "UI 숨기기", group: "screen", code: "F9" },
  { id: "gameMenu", name: "게임 메뉴", group: "screen", code: "F10" },
  { id: "screenshot", name: "화면 PNG 저장", group: "screen", code: "F12" },
  { id: "upgrade", name: "업그레이드", group: "building", code: "KeyU", ctx: "building" },
  { id: "repair", name: "수리", group: "building", code: "KeyR", ctx: "building" },
  { id: "move", name: "옮기기", group: "building", code: "KeyM", ctx: "building" },
  // 64단계: G 가 상호작용이 되어 합치기는 비어 있던 H (Hap-chigi)
  { id: "merge", name: "합치기", group: "building", code: "KeyH", ctx: "building" },
  { id: "demolish", name: "철거", group: "building", code: "KeyX", ctx: "building" },
  { id: "rotate", name: "돌리기", group: "building", code: "KeyT", ctx: "building" },
  { id: "nextSame", name: "같은 건물 다음", group: "building", code: "Tab", ctx: "building" },
  { id: "camBot", name: "봇 보기", group: "bot", code: "KeyC", ctx: "bot" },
  { id: "advCook", name: "요리", group: "adv", code: "KeyL", adv: true },
  { id: "advReady", name: "밤 준비", group: "adv", code: "KeyF", adv: true },
  { id: "advForge", name: "강화", group: "adv", code: "KeyM", adv: true },
  // 64단계: G 가 상호작용이 되어 순간이동은 비어 있던 C
  { id: "advWarp", name: "순간이동", group: "adv", code: "KeyC", adv: true },
  { id: "advGive", name: "건네주기", group: "adv", code: "KeyH", adv: true },
  // 68단계: T 는 [직업 바꾸기] · X 는 늘 쓰는 키(철거)라 비어 있던 ` 로
  { id: "advEmote", name: "이모티콘", group: "adv", code: "Backquote", adv: true },
  { id: "advTame", name: "길들이기", group: "adv", code: "KeyY", adv: true },
  { id: "advShop", name: "상점", group: "adv", code: "KeyO", adv: true },
  { id: "advBag", name: "가방", group: "adv", code: "KeyI", adv: true },
  { id: "advPotion", name: "물약", group: "adv", code: "KeyZ", adv: true },
  { id: "advPet", name: "펫", group: "adv", code: "KeyP", adv: true },
  { id: "advUpgrade", name: "업그레이드", group: "adv", code: "KeyU", adv: true },
  // 45단계: 결투 화면에서만 쓰는 키 (평소 키와 따로 — 결투 키끼리만 겹치면 안 됨)
  { id: "duelUp", name: "점프 (↑)", group: "duel", code: "KeyW", alt: ["ArrowUp"] },
  { id: "duelLeft", name: "왼쪽 (←)", group: "duel", code: "KeyA", alt: ["ArrowLeft"] },
  { id: "duelDown", name: "앉기 · 막기 (↓)", group: "duel", code: "KeyS", alt: ["ArrowDown"] },
  { id: "duelRight", name: "오른쪽 (→)", group: "duel", code: "KeyD", alt: ["ArrowRight"] },
  { id: "duelLight", name: "약공격 찌르기", group: "duel", code: "KeyJ" },
  { id: "duelHeavy", name: "강공격 반짝 손등치기", group: "duel", code: "KeyK" },
  { id: "duelDash", name: "대시", group: "duel", code: "KeyU" },
  { id: "duelSuper", name: "필살기", group: "duel", code: "KeyI" },
  { id: "duelCheer", name: "📣 응원 (관중)", group: "duel", code: "Space" },
];

export const KEY_ACTION_BY_ID: Record<string, KeyAction> = Object.fromEntries(KEY_ACTIONS.map((a) => [a.id, a]));

/** 골랐을 때(건물·봇) 버튼판 키가 가려도 되는 늘 켜진 동작 (스타크래프트처럼 고른 것의 명령이 먼저) */
export const SHADOWABLE = new Set(["skill2", "ult", "menu", "bots", "swapClass"]);
/** 설정에서 고를 수 없는 키 */
export const RESERVED_CODES = new Set(["Escape", "MetaLeft", "MetaRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "ContextMenu", "CapsLock", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9"]);

/** 동작 id → 지금 키 목록 (바꾼 키 + 늘 함께 쓰는 키) */
export type KeyBinds = Record<string, string>;
export function codesOf(binds: KeyBinds, id: string): string[] {
  const a = KEY_ACTION_BY_ID[id];
  if (!a) return [];
  const main = a.fixed ? a.code : binds[id] ?? a.code;
  return [main, ...(a.alt ?? [])];
}

/** 두 동작이 같은 키를 쓰면 안 되는지 (같이 켜져 있을 수 있는 동작끼리만 겹침) */
export function canClash(a: KeyAction, b: KeyAction): boolean {
  if (a.id === b.id) return false;
  // 45단계: 결투 키는 결투 화면에서만 → 결투 키끼리만 겹침
  if (a.group === "duel" || b.group === "duel") return a.group === b.group;
  if (a.ctx || b.ctx) {
    if (a.ctx && b.ctx) return a.ctx === b.ctx;
    const g = a.ctx ? b : a;
    if (g.adv) return false; // 고른 것의 명령이 고급 단축키를 가림
    return !SHADOWABLE.has(g.id);
  }
  return true; // 늘 켜진 키 · 고급 단축키끼리, 서로
}

/** code 를 쓰려 할 때 겹치는 동작 (없으면 undefined) */
export function keyClash(binds: KeyBinds, id: string, code: string): KeyAction | undefined {
  const me = KEY_ACTION_BY_ID[id];
  if (!me) return;
  return KEY_ACTIONS.find((o) => canClash(me, o) && codesOf(binds, o.id).includes(code));
}

/** 모든 겹침 [동작, 동작, 키] (기본값은 비어 있어야 함 · t39k 가 검사) */
export function allClashes(binds: KeyBinds): [string, string, string][] {
  const out: [string, string, string][] = [];
  for (const a of KEY_ACTIONS)
    for (const b of KEY_ACTIONS) {
      if (a.id >= b.id || !canClash(a, b)) continue;
      const bc = codesOf(binds, b.id);
      for (const c of codesOf(binds, a.id)) if (bc.includes(c)) out.push([a.id, b.id, c]);
    }
  return out;
}

/** KeyboardEvent.code → 보이는 이름 */
export function codeLabel(code: string): string {
  if (!code) return "-";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return "숫자판 " + code.slice(6);
  const named: Record<string, string> = {
    Space: "Space", ShiftLeft: "Shift", ShiftRight: "오른쪽 Shift", Tab: "Tab", Enter: "Enter", Escape: "Esc",
    ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Backquote: "`", Minus: "-", Equal: "=",
    BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/",
    Backspace: "Backspace", Delete: "Delete", Insert: "Insert", Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown",
  };
  return named[code] ?? code;
}

export interface CommandDef {
  /** 하는 일 = 키 설정의 동작 id (키는 지금 설정에서) */
  id: string;
  icon: string;
  name: string;
}

/** 15칸 (3줄 × 5칸) · null = 빈칸 */
export const COMMAND_CARD: Record<CommandContext, (CommandDef | null)[]> = {
  self: [
    { id: "skill", icon: "✨", name: "스킬" },
    { id: "skill2", icon: "💢", name: "두 번째 스킬" },
    { id: "ult", icon: "🌟", name: "궁극기" },
    { id: "interact", icon: "🤝", name: "상호작용" },
    { id: "dash", icon: "💨", name: "대시" },
    { id: "bots", icon: "🤖", name: "배치도·봇" },
    { id: "buildBasic", icon: "🔨", name: "기본 건설" },
    { id: "buildDefense", icon: "⚙️", name: "방어 건설" },
    { id: "buildSpecial", icon: "✨", name: "특수 건설" },
    { id: "menu", icon: "☰", name: "메뉴" },
    { id: "chat", icon: "💬", name: "채팅" },
    { id: "camSelf", icon: "🎯", name: "내 위치" },
    { id: "screenshot", icon: "🖼️", name: "사진 저장" },
    { id: "photo", icon: "📷", name: "UI 숨기기" },
    { id: "gameMenu", icon: "⏸️", name: "게임 메뉴" },
  ],
  building: [
    { id: "upgrade", icon: "⬆️", name: "업그레이드" },
    { id: "repair", icon: "🔧", name: "수리" },
    { id: "move", icon: "✥", name: "옮기기" },
    { id: "merge", icon: "✨", name: "합치기" },
    { id: "demolish", icon: "🗑️", name: "철거" },
    { id: "rotate", icon: "↻", name: "돌리기" },
    { id: "nextSame", icon: "🔁", name: "같은 건물 다음" },
    null,
    null,
    { id: "cancel", icon: "✖️", name: "취소" },
    { id: "camSelf", icon: "🎯", name: "내 위치" },
    null,
    null,
    null,
    null,
  ],
  bot: [
    { id: "camBot", icon: "🎥", name: "봇 보기" },
    { id: "bots", icon: "🤖", name: "봇 창" },
    null,
    null,
    { id: "cancel", icon: "✖️", name: "취소" },
    null,
    null,
    null,
    null,
    null,
    { id: "camSelf", icon: "🎯", name: "내 위치" },
    null,
    null,
    null,
    null,
  ],
};

/** 38단계: 부대 (스타크래프트처럼) — Ctrl + 숫자 = 지금 고른 건물·봇을 그 번호에 · 숫자 = 다시 고르기 · 숫자 두 번 = 그 위치로 카메라 */
export const GROUP_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
/** 숫자 두 번 사이 시간 (ms) */
export const GROUP_DOUBLE_MS = 400;

/** 도움말 · 단축키 목록 표 (지금 키로) */
export function keyListFor(binds: KeyBinds): { group: string; ctx?: CommandContext; keys: [string, string][] }[] {
  const lab = (id: string) => codesOf(binds, id).map(codeLabel).join(" · ");
  const out: { group: string; ctx?: CommandContext; keys: [string, string][] }[] = [];
  for (const g of Object.keys(KEY_GROUP_NAMES) as KeyGroup[]) {
    const rows: [string, string][] = KEY_ACTIONS.filter((a) => a.group === g).map((a) => [lab(a.id), a.name]);
    if (g === "move") rows.push(["왼쪽 클릭", "공격·채집 (건물·봇을 누르면 고르기 · 건설 중엔 짓기)"], ["오른쪽 클릭", "철거 (건설 중) · 봇 손대지 않기 (평소)"], ["휠", "확대·축소"]);
    if (g === "build") rows.push(["메뉴에서 글자", "그 건물을 손에 잡기 (메뉴를 연 채로 움직일 수 있음)"], ["Shift + 놓기", "같은 건물 계속 짓기"]);
    if (g === "camera") rows.push(["Ctrl + 숫자", "고른 건물·봇을 부대로 지정"], ["숫자", "부대 다시 고르기"], ["숫자 두 번", "그 부대 위치로 카메라"]);
    out.push({ group: KEY_GROUP_NAMES[g], ctx: g === "building" ? "building" : g === "bot" ? "bot" : undefined, keys: rows });
  }
  return out;
}

/** 기본 키로 만든 표 */
export const KEY_LIST = keyListFor({});
