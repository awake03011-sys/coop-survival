// 33단계: PC 건설 단축키 (스타크래프트식) — 이 파일 한곳에서 정한다.
//   B = 기본 건물 메뉴, V = 방어 건물 메뉴, N = 특수 건물 메뉴 (37단계). 메뉴가 열린 상태에서 글자 키를 누르면 그 건물이 손에 잡힌다.
//   37단계: 메뉴 글자에 이동키 W A S D 와 늘 쓰는 키(Q 스킬 · E 상호작용 · K 봇 창 · X 두 번째 스킬 · 메뉴를 여는 B V N)는 쓰지 않는다.
//           숫자도 쓰지 않는다. 그래서 메뉴를 연 채로 WASD 로 움직여도 건물이 잡히지 않는다 (테스트 t37k 가 검사).
//   되도록 건물 이름(영어·한글 소리)의 첫 글자. 꾸미기 건물은 단축키 없이 건설 바(🌷 꾸미기 탭)에서 고른다.
import type { BuildingKind } from "./buildings";

export type BuildMenuId = "basic" | "advanced" | "special";

export const BUILD_MENUS: { id: BuildMenuId; key: string; name: string; icon: string }[] = [
  { id: "basic", key: "B", name: "기본 건물", icon: "🔨" },
  { id: "advanced", key: "V", name: "방어 건물", icon: "⚙️" },
  { id: "special", key: "N", name: "특수 건물", icon: "✨" },
];

/** 이동키 (메뉴 글자로 쓰면 안 됨) */
export const MOVE_KEYS = ["W", "A", "S", "D"];
/** 메뉴가 열려 있어도 늘 제 일을 하는 키 (메뉴 글자로 쓰면 안 됨) */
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
  ],
  special: [
    ["F", "blacksmith"], // Forge
    ["G", "auto_harvester"], // Gather
    ["T", "teleport_pad"], // Teleport
    ["H", "heal_totem"], // Heal
    ["R", "repair_workshop"], // Repair
    ["C", "war_banner"], // Cheer
    ["L", "lamp_tower"], // Lamp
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

// ───────── 38단계: 스타크래프트식 명령 버튼판 (PC 오른쪽 아래 3×5) ─────────
//   지금 고른 것(내 캐릭터 · 건물 · 봇)에 따라 버튼이 바뀐다. 글자 키는 고른 것 안에서만 뜻이 있음 (스타크래프트처럼).
//   W A S D 는 어디서도 쓰지 않음. 키 이름: 글자 한 개 · "Shift" · "Space" · "Tab" · "Esc" · "Enter" · "F2" 같은 기능키.

export type CommandContext = "self" | "building" | "bot";

export interface CommandDef {
  /** 누르는 키 */
  key: string;
  /** 하는 일 (GameScene 이 이 id 로 실행) */
  id: string;
  icon: string;
  name: string;
}

/** 15칸 (3줄 × 5칸) · null = 빈칸 */
export const COMMAND_CARD: Record<CommandContext, (CommandDef | null)[]> = {
  self: [
    { key: "Q", id: "skill", icon: "✨", name: "스킬" },
    { key: "X", id: "skill2", icon: "💢", name: "두 번째 스킬" },
    { key: "E", id: "interact", icon: "🤝", name: "상호작용" },
    { key: "Shift", id: "dash", icon: "💨", name: "대시" },
    { key: "K", id: "bots", icon: "🤖", name: "배치도·봇" },
    { key: "B", id: "buildBasic", icon: "🔨", name: "기본 건설" },
    { key: "V", id: "buildDefense", icon: "⚙️", name: "방어 건설" },
    { key: "N", id: "buildSpecial", icon: "✨", name: "특수 건설" },
    { key: "Tab", id: "menu", icon: "☰", name: "메뉴" },
    { key: "Enter", id: "chat", icon: "💬", name: "채팅" },
    { key: "F2", id: "camSelf", icon: "🎯", name: "내 위치" },
    { key: "Space", id: "camAlert", icon: "❗", name: "알림 위치" },
    { key: "F3", id: "perf", icon: "📊", name: "성능 표시" },
    { key: "F9", id: "photo", icon: "📷", name: "UI 숨기기" },
    { key: "F10", id: "gameMenu", icon: "⏸️", name: "게임 메뉴" },
  ],
  building: [
    { key: "U", id: "upgrade", icon: "⬆️", name: "업그레이드" },
    { key: "R", id: "repair", icon: "🔧", name: "수리" },
    { key: "M", id: "move", icon: "✥", name: "옮기기" },
    { key: "G", id: "merge", icon: "✨", name: "합치기" },
    { key: "X", id: "demolish", icon: "🗑️", name: "철거" },
    { key: "T", id: "rotate", icon: "↻", name: "돌리기" },
    { key: "Tab", id: "nextSame", icon: "🔁", name: "같은 건물 다음" },
    null,
    null,
    { key: "Esc", id: "cancel", icon: "✖️", name: "취소" },
    { key: "F2", id: "camSelf", icon: "🎯", name: "내 위치" },
    { key: "Space", id: "camAlert", icon: "❗", name: "알림 위치" },
    null,
    null,
    null,
  ],
  bot: [
    { key: "C", id: "camBot", icon: "🎥", name: "봇 보기" },
    { key: "K", id: "bots", icon: "🤖", name: "봇 창" },
    null,
    null,
    { key: "Esc", id: "cancel", icon: "✖️", name: "취소" },
    null,
    null,
    null,
    null,
    null,
    { key: "F2", id: "camSelf", icon: "🎯", name: "내 위치" },
    { key: "Space", id: "camAlert", icon: "❗", name: "알림 위치" },
    null,
    null,
    null,
  ],
};

/** 38단계: 게임 전체(늘 켜진) 단축키 — 서로 겹치지 않고 W A S D 와도 안 겹침 (t38k 가 검사) */
export const GLOBAL_KEYS: [string, string][] = [
  ["Esc", "취소 · 창 닫기 · 일시정지"],
  ["F2", "내 캐릭터로 카메라"],
  ["Space", "마지막 알림 위치로 카메라 (한 번 더: 그 전 알림)"],
  ["F3", "성능 표시"],
  ["F9", "UI 모두 숨기기"],
  ["F10", "게임 메뉴"],
  ["F12", "지금 화면 PNG 저장"],
  ["Shift", "대시 (건설 중엔 Shift + 놓기 = 같은 건물 계속)"],
  ["Enter", "채팅"],
  ["Q", "스킬"],
  ["X", "두 번째 스킬 (내 캐릭터를 골랐을 때)"],
  ["E", "상호작용"],
  ["K", "배치도 · 봇 창"],
  ["B", "기본 건설 메뉴"],
  ["V", "방어 건설 메뉴"],
  ["N", "특수 건설 메뉴"],
];

/** 38단계: 부대 (스타크래프트처럼) — Ctrl + 숫자 = 지금 고른 건물·봇을 그 번호에 · 숫자 = 다시 고르기 · 숫자 두 번 = 그 위치로 카메라 */
export const GROUP_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
/** 숫자 두 번 사이 시간 (ms) */
export const GROUP_DOUBLE_MS = 400;

/** 설정 → "⌨️ 단축키 목록" 화면에 보이는 PC 키 (건설 단축키는 위 표에서 자동으로 붙음) */
export const KEY_LIST: { group: string; ctx?: CommandContext; keys: [string, string][] }[] = [
  {
    group: "기본",
    keys: [
      ["W A S D · 방향키", "움직이기"],
      ["왼쪽 클릭", "공격·채집 (건물·봇을 누르면 고르기 · 건설 중엔 짓기)"],
      ["오른쪽 클릭", "철거 (건설 중) · 봇 손대지 않기 (평소)"],
      ["Shift", "대시 (건설 중엔 Shift + 놓기 = 같은 건물 계속)"],
      ["Q", "스킬"],
      ["X", "두 번째 스킬"],
      ["E", "상호작용"],
      ["Tab", "메뉴 (건설 중엔 건물 분류 바꾸기 · 건물을 골랐으면 같은 건물 다음)"],
      ["1 ~ 4", "빠른 칸 (건설 중엔 건물 고르기 · 부대를 정한 번호는 부대)"],
      ["K", "📐 배치도 · 🤖 봇 창"],
      ["Enter", "채팅"],
      ["Esc", "취소 · 창 닫기 · 일시정지"],
      ["휠", "확대·축소"],
    ],
  },
  {
    group: "카메라 · 부대 (스타크래프트식)",
    keys: [
      ["F2", "내 캐릭터로 카메라 (움직여도 돌아옴)"],
      ["Space", "마지막 알림 위치로 카메라 (한 번 더: 그 전 알림)"],
      ["Ctrl + 숫자", "고른 건물·봇을 부대로 지정"],
      ["숫자", "부대 다시 고르기"],
      ["숫자 두 번", "그 부대 위치로 카메라"],
    ],
  },
  {
    group: "건설",
    keys: [
      ["B", "기본 건물 메뉴 (건설 모드 켜기/끄기)"],
      ["V", "방어 건물 메뉴 (포탑·함정·강한 벽)"],
      ["N", "특수 건물 메뉴 (대장간·텔레포트·조명탑 등)"],
      ["메뉴에서 글자", "그 건물을 손에 잡기 (메뉴를 연 채로 WASD 로 움직일 수 있음)"],
      ["Shift + 놓기", "같은 건물 계속 짓기 (안 누르면 한 번 짓고 손에서 놓음)"],
      ["Esc", "메뉴 닫기 · 건설 취소"],
    ],
  },
  {
    group: "건물을 골랐을 때 (명령 버튼판)",
    ctx: "building",
    keys: [
      ["U", "업그레이드"], ["R", "수리"], ["M", "옮기기"], ["G", "합치기"], ["X", "철거"], ["T", "돌리기 (꾸미기)"], ["Tab", "같은 건물 다음"],
    ],
  },
  {
    group: "봇을 골랐을 때 (명령 버튼판)",
    ctx: "bot",
    keys: [
      ["C", "봇 보기 (카메라)"], ["K", "봇 창"],
    ],
  },
  {
    group: "화면",
    keys: [
      ["F3", "성능 표시 (렉 측정 · 📋 기록 복사)"],
      ["F9", "UI 모두 숨기기 / 다시 보이기"],
      ["F10", "게임 메뉴"],
      ["F12", "지금 화면을 PNG 로 저장"],
    ],
  },
  {
    group: "고급 단축키 (설정에서 켜면)",
    keys: [
      ["C", "요리"], ["R", "밤 준비"], ["F", "강화"], ["G", "순간이동"], ["H", "건네주기"], ["T", "이모티콘"],
      ["Y", "길들이기"], ["O", "상점"], ["I", "가방"], ["Z", "물약"], ["P", "펫"], ["U", "업그레이드"],
    ],
  },
];
