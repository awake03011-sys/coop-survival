// 33단계: PC 건설 단축키 (스타크래프트식) — 이 파일 한곳에서 정한다.
//   B = 기본 건물 메뉴, V = 고급 건물 메뉴. 메뉴가 열린 상태에서 글자 키를 누르면 그 건물이 손에 잡힌다.
//   같은 메뉴 안에서 글자가 겹치면 안 된다 (테스트 t33e 가 검사). 메뉴를 여는 B · V 글자는 쓰지 않는다.
//   꾸미기 건물은 단축키 없이 건설 바(🌷 꾸미기 탭)에서 고른다.
import type { BuildingKind } from "./buildings";

export type BuildMenuId = "basic" | "advanced";

export const BUILD_MENUS: { id: BuildMenuId; key: string; name: string; icon: string }[] = [
  { id: "basic", key: "B", name: "기본 건물", icon: "🔨" },
  { id: "advanced", key: "V", name: "고급 건물", icon: "⚙️" },
];

/** 메뉴별 [글자, 건물] (보이는 순서 그대로) */
export const BUILD_HOTKEYS: Record<BuildMenuId, [string, BuildingKind][]> = {
  basic: [
    ["W", "wood_wall"], // Wall
    ["E", "stone_wall"],
    ["D", "door"], // Door
    ["R", "barricade"], // baRricade
    ["S", "storage"], // Storage
    ["C", "workbench"], // Craft
    ["U", "furnace"], // fUrnace
    ["F", "farm"], // Farm
    ["L", "well"], // weLL
    ["Q", "campfire"],
    ["N", "bed"], // Nap
    ["H", "healer"], // Heal
    ["T", "watchtower"], // Tower
    ["P", "shop"], // shoP (모험 모드만)
  ],
  advanced: [
    ["T", "arrow_turret"], // Turret
    ["C", "cannon_turret"], // Cannon
    ["F", "flame_turret"], // Fire
    ["Z", "frost_turret"], // freeZe
    ["M", "magic_turret"], // Magic
    ["S", "spike_trap"], // Spike
    ["D", "slow_trap"], // Decelerate
    ["X", "explosive_trap"], // eXplosive
    ["I", "iron_wall"], // Iron
    ["G", "gold_wall"], // Gold
    ["Q", "spike_wall"],
    ["K", "blacksmith"], // smith
    ["A", "auto_harvester"], // Auto
    ["P", "teleport_pad"], // Pad
    ["H", "heal_totem"], // Heal
    ["O", "repair_workshop"], // rObot
    ["N", "war_banner"], // baNNer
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

/** 설정 → "⌨️ 단축키 목록" 화면에 보이는 PC 키 (건설 단축키는 위 표에서 자동으로 붙음) */
export const KEY_LIST: { group: string; keys: [string, string][] }[] = [
  {
    group: "기본",
    keys: [
      ["W A S D · 방향키", "움직이기"],
      ["왼쪽 클릭", "공격·채집 (건설 중엔 짓기)"],
      ["오른쪽 클릭", "철거 (건설 중) · 봇 손대지 않기 (평소)"],
      ["Space", "대시 (건설 중엔 짓기)"],
      ["Q", "스킬"],
      ["E", "상호작용"],
      ["Tab", "메뉴 (건설 중엔 건물 분류 바꾸기)"],
      ["1 ~ 4", "빠른 칸 (건설 중엔 건물 고르기)"],
      ["K", "📐 배치도 · 🤖 봇 창"],
      ["Enter", "채팅"],
      ["Esc", "닫기 · 건설 취소 · 일시정지"],
      ["휠", "확대·축소"],
    ],
  },
  {
    group: "건설",
    keys: [
      ["B", "기본 건물 메뉴 (건설 모드 켜기/끄기)"],
      ["V", "고급 건물 메뉴"],
      ["메뉴에서 글자", "그 건물을 손에 잡기"],
      ["Shift + 놓기", "같은 건물 계속 짓기 (안 누르면 한 번 짓고 손에서 놓음)"],
      ["Esc", "메뉴 닫기 · 건설 취소"],
    ],
  },
  {
    group: "사진 (스팀용)",
    keys: [
      ["F9", "UI 모두 숨기기 / 다시 보이기"],
      ["F10", "지금 화면을 PNG 로 저장"],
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
