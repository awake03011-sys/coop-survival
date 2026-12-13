import type { Room } from "colyseus.js";
import { BUILDINGS, BuildingKind, FREE_PREFIX, HATS, isHatId, ITEM_IDS, ITEMS, ItemId } from "../../../shared/src/constants";
import { sfx } from "../audio/sfx";
import { collection } from "../progress/collection";
import { showAnnounce, showToast } from "./hud";
import { itemIcon } from "./shopPanel";
import { assignQuick, quickSlots } from "./quickbar";

/**
 * 18단계: 개인 가방 — 상점에서 산 물건 (물약·씨앗·펫 간식·선물·두루마리) + 꾸미기 설치권
 * - 메뉴(Tab · ☰)의 🎒 탭에서 열고, 칸을 누르면 사용
 * - 20단계: 물건 아래 1~4 를 누르면 빠른 사용 칸에 넣기 (화면 아래, 숫자키 1~4)
 * - 깜짝 선물: 이 브라우저에 있는 모자 목록을 보내면 서버가 없는 모자 중 하나를 골라 줌
 */

let panel: HTMLDivElement | undefined;
let room: Room | undefined;
let timer = 0;
let renderKey = "";
let slots: ItemId[] = [];
let listening = false;

export function isBagOpen() {
  return !!panel && !panel.hidden;
}

export function closeBag() {
  if (panel) panel.hidden = true;
  window.clearInterval(timer);
}

/** 선물·꾸미기 상자 결과 알림 (가방을 안 열어도 받게 처음 한 번 등록) */
export function listenBag(r: Room) {
  if (listening) return;
  listening = true;
  room = r;
  r.onMessage("gotHat", (e: { hat: string }) => {
    if (!isHatId(e.hat)) return;
    collection.giftHat(e.hat);
    sfx.powerUp();
    showAnnounce(`🎁 ${HATS[e.hat].name}!`, "깜짝 선물에서 모자가 나왔어요 — 👒 꾸미기에서 써 보세요");
  });
  r.onMessage("gotDeco", (e: { kind: string }) => {
    const def = BUILDINGS[e.kind as BuildingKind];
    if (!def) return;
    sfx.powerUp();
    showAnnounce(`📦 ${def.icon} ${def.name} 설치권!`, "건설(B) → 🌷 꾸미기에서 공짜로 지을 수 있어요");
  });
}

export function openBag(r: Room) {
  room = r;
  listenBag(r);
  if (!panel) build();
  panel!.hidden = false;
  renderKey = "";
  render();
  window.clearInterval(timer);
  timer = window.setInterval(render, 250);
}

/** 물건 쓰기 (가방에 없으면 안내) */
export function useItemNow(r: Room, id: ItemId) {
  room = r;
  listenBag(r);
  const me = r.state.players.get(r.sessionId);
  if (!((me?.bag?.get(id) ?? 0) > 0)) return showToast(`가방에 ${ITEMS[id].name}이(가) 없어요 (🏪 상점에서 사요)`);
  r.send("useItem", id === "gift_hat" ? { item: id, owned: collection.ownedHats() } : { item: id });
}

/** 숫자키: 가방 칸 번호로 쓰기 */
export function useBagSlot(r: Room, index: number) {
  const id = slots[index];
  if (id) useItemNow(r, id as ItemId);
}

function build() {
  panel = document.createElement("div");
  panel.id = "bag-panel";
  panel.hidden = true;
  panel.innerHTML = `
    <div class="bag-head"><b>🎒 내 가방</b><small>누르면 쓰기 · 아래 1~4 = 빠른 칸에 넣기</small><button type="button" class="bag-close" aria-label="닫기">✕</button></div>
    <div class="bag-slots"></div>
    <div class="bag-tickets"></div>
    <p class="bag-empty" hidden>비어 있어요 — 마을의 🏪 상점에서 물건을 사 보세요</p>`;
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  document.body.append(panel);
  panel.querySelector(".bag-close")!.addEventListener("click", closeBag);
}

function render() {
  if (!panel || !room || panel.hidden) return;
  const me = room.state.players.get(room.sessionId);
  const bag: Record<string, number> = {};
  me?.bag?.forEach((v: number, k: string) => (bag[k] = v));
  const key = JSON.stringify(bag) + quickSlots().join(",");
  if (key === renderKey) return;
  renderKey = key;

  slots = ITEM_IDS.filter((id) => (bag[id] ?? 0) > 0);
  const box = panel.querySelector(".bag-slots")!;
  box.textContent = "";
  slots.forEach((id, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "bag-slot";
    b.dataset.item = id;
    b.title = `${ITEMS[id].name} — ${ITEMS[id].desc}`;
    const n = document.createElement("b");
    n.textContent = String(bag[id]);
    const name = document.createElement("small");
    name.textContent = ITEMS[id].name;
    b.append(itemIcon(id, 36), n, name);
    b.addEventListener("click", () => useItemNow(room!, id));
    // 20단계: 빠른 사용 칸에 넣기
    const wrap = document.createElement("div");
    wrap.className = "bag-cell";
    const q = document.createElement("div");
    q.className = "bag-quick";
    const cur = quickSlots();
    for (let s = 0; s < 4; s++) {
      const qb = document.createElement("button");
      qb.type = "button";
      qb.textContent = String(s + 1);
      qb.title = `${s + 1}번 빠른 칸에 넣기`;
      qb.dataset.quick = String(s);
      if (cur[s] === id) qb.classList.add("on");
      qb.addEventListener("click", (e) => {
        e.stopPropagation();
        assignQuick(s, id);
        renderKey = "";
        render();
      });
      q.append(qb);
    }
    wrap.append(b, q);
    box.append(wrap);
    void i;
  });
  const tickets = panel.querySelector(".bag-tickets")!;
  tickets.textContent = "";
  for (const [k, v] of Object.entries(bag)) {
    if (!k.startsWith(FREE_PREFIX) || v <= 0) continue;
    const def = BUILDINGS[k.slice(FREE_PREFIX.length) as BuildingKind];
    if (!def) continue;
    const t = document.createElement("span");
    t.className = "bag-ticket";
    t.textContent = `🎟️ ${def.icon} ${def.name} 설치권 ×${v}`;
    t.title = "건설(B) → 🌷 꾸미기에서 공짜로 지어요";
    tickets.append(t);
  }
  panel.querySelector<HTMLElement>(".bag-empty")!.hidden = slots.length > 0 || tickets.childElementCount > 0;
}
