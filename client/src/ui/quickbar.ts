import type { Room } from "colyseus.js";
import { isItemId, ITEMS, ItemId } from "../../../shared/src/constants";
import { getQuickSlots, setQuickSlots } from "../settings";
import { showToast } from "./hud";
import { useItemNow } from "./bagPanel";
import { itemIcon } from "./shopPanel";

/**
 * 20단계: 빠른 사용 칸 (화면 아래 1~4)
 * - 기본: 1 = 🍲 회복식 먹기, 2 = 하트 물약
 * - 가방(메뉴 → 🎒)에서 물건 옆 1~4 버튼으로 칸에 넣기
 * - PC 는 숫자키 1~4, 폰·아이패드는 칸을 누르기
 */

let room: Room | undefined;
let bar: HTMLDivElement | undefined;
let slots = getQuickSlots();
let renderKey = "";
let adventure = false;
/** 21단계: 회복식 먹기 쿨타임 (서버가 "ate" 로 알려 줌) */
let eatReadyAt = 0;

export function setupQuickbar(r: Room, adv: boolean) {
  room = r;
  adventure = adv;
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "quickbar";
    document.body.append(bar);
  }
  renderKey = "";
  r.onMessage("ate", (e: { cooldownMs: number }) => {
    eatReadyAt = performance.now() + (e?.cooldownMs ?? 0);
    renderKey = "";
  });
  render();
}

export function setQuickbarVisible(on: boolean) {
  if (bar) bar.hidden = !on;
}

export function quickSlots(): readonly string[] {
  return slots;
}

/** 칸에 넣기 (같은 물건이 다른 칸에 있으면 그 칸은 비움) */
export function assignQuick(index: number, id: string) {
  if (index < 0 || index > 3) return;
  slots = slots.map((v) => (v === id ? "" : v));
  slots[index] = id;
  setQuickSlots(slots);
  renderKey = "";
  render();
  showToast(`${index + 1}번 칸에 ${quickName(id)}을(를) 넣었어요`);
}

function quickName(id: string) {
  if (id === "meal") return "🍲 회복식";
  return isItemId(id) ? ITEMS[id].name : id;
}

/** 칸 쓰기 (숫자키 1~4 · 칸 누르기) */
export function useQuick(index: number) {
  const id = slots[index];
  if (!room) return;
  if (!id) return showToast(`${index + 1}번 칸이 비어 있어요 (메뉴 → 🎒 가방에서 넣어요)`);
  if (id === "meal") {
    if ((room.state.meal ?? 0) <= 0) return showToast("회복식이 없어요 (메뉴 → 🍳 요리)");
    const wait = eatReadyAt - performance.now();
    if (wait > 0) return showToast(`천천히 먹어요 (${Math.ceil(wait / 1000)}초 뒤)`);
    room.send("eat");
    return;
  }
  if (!isItemId(id)) return;
  if (!adventure) return showToast("가방 물건은 모험 모드에서 써요");
  useItemNow(room, id as ItemId);
}

/** 개수 표시 갱신 (매 프레임 불러도 바뀔 때만 다시 그림) */
export function updateQuickbar() {
  render();
}

function count(id: string): number {
  if (!room || !id) return 0;
  if (id === "meal") return room.state.meal ?? 0;
  const me = room.state.players.get(room.sessionId);
  return me?.bag?.get(id) ?? 0;
}

function render() {
  if (!bar || !room) return;
  const counts = slots.map(count);
  const eatWait = Math.max(0, Math.ceil((eatReadyAt - performance.now()) / 1000));
  const key = slots.join(",") + "|" + counts.join(",") + "|" + eatWait;
  if (key === renderKey) return;
  renderKey = key;
  bar.textContent = "";
  slots.forEach((id, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "quick-slot" + (id ? "" : " empty") + (id && counts[i] <= 0 ? " none" : "");
    b.dataset.slot = String(i);
    b.dataset.item = id;
    b.title = id ? `${quickName(id)} (${i + 1})` : `빈 칸 (${i + 1}) — 가방에서 넣어요`;
    if (id === "meal") {
      const ic = document.createElement("span");
      ic.className = "quick-emoji";
      ic.textContent = "🍲";
      b.append(ic);
    } else if (id && isItemId(id)) {
      b.append(itemIcon(id, 30));
    }
    if (id === "meal" && eatWait > 0) {
      b.classList.add("cooling");
      const cd = document.createElement("i");
      cd.className = "quick-cd";
      cd.textContent = String(eatWait);
      b.append(cd);
    }
    if (id) {
      const n = document.createElement("b");
      n.textContent = String(counts[i]);
      b.append(n);
    }
    const k = document.createElement("span");
    k.className = "key";
    k.textContent = String(i + 1);
    b.append(k);
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      useQuick(i);
    });
    bar!.append(b);
  });
}
