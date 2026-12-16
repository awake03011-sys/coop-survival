import { gameEvents } from "../gameEvents";
import type { Room } from "colyseus.js";
import { CROP_IDS, CROP_MEAL_COST, CROP_MEAL_COST_GATHERER, classOf, MEAL_HEAL, MEAL_RECIPE, MEAL_RECIPE_GATHERER, MEAL_YIELD_GATHERER } from "../../../shared/src/constants";
import { sfx } from "../audio/sfx";
import { closeBag, isBagOpen, openBag } from "./bagPanel";
import { closePetPanel, isPetPanelOpen, openPetPanel } from "./petPanel";
import { openCollection } from "./collectionPanel";
import { closeGear, isGearOpen, openGear } from "./gearPanel";
import { closeBlueprints, isBlueprintsOpen, openBlueprints } from "./blueprintPanel";

/**
 * 20단계: 큰 메뉴 하나 (PC Tab · 폰 ☰)
 * 위쪽 탭 줄: 🎒 가방(모험) · ⚔️ 장비 · 🍳 요리 · 🐾 펫 · 📖 도감 · 👒 모자 · 🗺️ 지도
 * 탭을 누르면 그 창이 열리고, 창을 닫으면(Esc · ✕) 탭 줄도 사라진다.
 */

export type MenuTab = "bag" | "gear" | "cook" | "pet" | "bp" | "dex" | "hat" | "map" | "rebirth";

const TABS: { id: MenuTab; icon: string; name: string; advOnly?: boolean; touchOnly?: boolean }[] = [
  { id: "bag", icon: "🎒", name: "가방", advOnly: true },
  // 27단계: 장비 (생존·모험 모두)
  { id: "gear", icon: "⚔️", name: "장비" },
  { id: "cook", icon: "🍳", name: "요리" },
  { id: "pet", icon: "🐾", name: "펫" },
  // 29단계: 배치도 · 봇 (K)
  { id: "bp", icon: "📐", name: "배치도" },
  { id: "dex", icon: "📖", name: "도감" },
  { id: "hat", icon: "👒", name: "모자" },
  { id: "map", icon: "🗺️", name: "지도" },
  // 40-2단계: 폰은 위쪽 줄에 환생 버튼이 없어서 메뉴 탭으로 (PC 는 상태 줄 버튼 그대로)
  { id: "rebirth", icon: "🌟", name: "환생", touchOnly: true },
];

const isTouch = () => document.body.classList.contains("touch");
const rebirthModal = () => document.getElementById("rebirth-modal");

export interface MenuHooks {
  nearPetHouse: () => boolean;
  setMapBig: (on: boolean) => void;
  isMapBig: () => boolean;
}

let room: Room | undefined;
let hooks: MenuHooks | undefined;
let adventure = false;
let bar: HTMLDivElement | undefined;
let cook: HTMLDivElement | undefined;
let active = false;
let current: MenuTab | undefined;
let last: MenuTab | undefined;
let cookTimer = 0;
let cookKey = "";

export function setupMainMenu(r: Room, adv: boolean, h: MenuHooks) {
  room = r;
  adventure = adv;
  hooks = h;
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "menu-tabs";
    bar.hidden = true;
    // 창을 누른 게 뒤의 게임(표지판·공격)으로 새지 않게
    bar.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.append(bar);
  }
  bar.textContent = "";
  for (const t of TABS) {
    if (t.advOnly && !adv) continue;
    if (t.touchOnly && !isTouch()) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.tab = t.id;
    b.innerHTML = `<span>${t.icon}</span><small>${t.name}</small>`;
    b.addEventListener("click", () => {
      if (ghostClick()) return;
      showTab(t.id);
    });
    bar.append(b);
  }
  const x = document.createElement("button");
  x.type = "button";
  x.className = "menu-close";
  x.setAttribute("aria-label", "메뉴 닫기");
  x.textContent = "✕";
  x.addEventListener("click", () => {
    if (ghostClick()) return;
    closeMenu();
  });
  bar.append(x);
}

/**
 * 40-2단계: ☰ 는 누르는 순간(pointerdown) 열려서, 손을 뗄 때 오는 click 이 그 자리에 새로 뜬 탭을 눌러 버림
 * (UI 를 작게 하면 ☰ 자리가 탭 줄 안) → 연 직후 잠깐은 탭 click 을 무시
 */
let openedAt = 0;
const ghostClick = () => performance.now() - openedAt < 350;

export function isMenuOpen() {
  return active;
}

export function isCookOpen() {
  return !!cook && !cook.hidden;
}

export function toggleMenu() {
  if (active) return closeMenu();
  openMenu();
}

export function openMenu(tab?: MenuTab) {
  if (!bar) return;
  active = true;
  bar.hidden = false;
  openedAt = performance.now();
  document.body.classList.add("menu-open");
  showTab(tab ?? last ?? (adventure ? "bag" : "cook"));
  gameEvents.emit("menu", { open: true });
}

export function closeMenu() {
  active = false;
  current = undefined;
  if (bar) bar.hidden = true;
  document.body.classList.remove("menu-open");
  closeAll();
}

/** 다른 창이 모두 닫혔으면 탭 줄도 닫기 (매 프레임) */
export function updateMainMenu() {
  if (!active) return;
  if (!anyOpen()) {
    active = false;
    current = undefined;
    if (bar) bar.hidden = true;
    document.body.classList.remove("menu-open");
  }
}

function anyOpen() {
  const col = document.getElementById("collection-modal");
  return isBagOpen() || isGearOpen() || isBlueprintsOpen() || isCookOpen() || isPetPanelOpen() || (!!col && !col.hidden) || !!hooks?.isMapBig() || !!(rebirthModal() && !rebirthModal()!.hidden);
}

function closeAll() {
  if (isBagOpen()) closeBag();
  if (isGearOpen()) closeGear();
  if (isBlueprintsOpen()) closeBlueprints();
  if (isPetPanelOpen()) closePetPanel();
  closeCook();
  const col = document.getElementById("collection-modal");
  if (col) col.hidden = true;
  if (hooks?.isMapBig()) hooks.setMapBig(false);
  const rb = rebirthModal();
  if (rb) rb.hidden = true;
}

function showTab(tab: MenuTab) {
  if (!room) return;
  sfx.click();
  closeAll();
  active = true;
  if (bar) bar.hidden = false;
  document.body.classList.add("menu-open");
  current = tab;
  last = tab;
  bar?.querySelectorAll<HTMLButtonElement>("button[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  // 40-2단계: 폰 탭 줄은 가로로 밀어서 넘김 → 고른 탭이 보이게
  //   (scrollIntoView 는 화면 전체까지 밀어 버려서 탭 줄만 직접 밈)
  const btn = bar?.querySelector<HTMLButtonElement>(`button[data-tab="${tab}"]`);
  if (bar && btn && isTouch()) {
    const closeW = (bar.querySelector(".menu-close") as HTMLElement | null)?.offsetWidth ?? 0;
    const L = btn.offsetLeft;
    const R = L + btn.offsetWidth;
    if (L < bar.scrollLeft) bar.scrollLeft = Math.max(0, L - 4);
    else if (R > bar.scrollLeft + bar.clientWidth - closeW) bar.scrollLeft = R - bar.clientWidth + closeW + 4;
  }
  switch (tab) {
    case "bag":
      openBag(room);
      break;
    case "gear":
      openGear(room);
      break;
    case "cook":
      openCook();
      break;
    case "pet":
      openPetPanel(room, { nearHouse: () => !!hooks?.nearPetHouse() });
      break;
    case "bp":
      openBlueprints(room);
      break;
    case "dex":
      openCollection("dex");
      break;
    case "hat":
      openCollection("achv");
      break;
    case "map":
      hooks?.setMapBig(true);
      break;
    case "rebirth":
      (document.getElementById("btn-rebirth") as HTMLButtonElement | null)?.click();
      break;
  }
}

export function currentMenuTab() {
  return current;
}

// ───────── 🍳 요리 탭 ─────────

function openCook() {
  if (!cook) buildCook();
  cook!.hidden = false;
  cookKey = "";
  renderCook();
  window.clearInterval(cookTimer);
  cookTimer = window.setInterval(renderCook, 250);
}

function closeCook() {
  if (cook) cook.hidden = true;
  window.clearInterval(cookTimer);
}

function buildCook() {
  cook = document.createElement("div");
  cook.id = "cook-panel";
  cook.hidden = true;
  cook.innerHTML = `
    <div class="bag-head"><b>🍳 요리</b><small>회복식은 팀 창고에 모여요</small><button type="button" class="bag-close" aria-label="닫기">✕</button></div>
    <p class="cook-have"></p>
    <div class="cook-btns">
      <button type="button" data-cook="food"></button>
      <button type="button" data-cook="crop"></button>
      <button type="button" data-cook="eat"></button>
    </div>
    <p class="cook-note"></p>`;
  cook.addEventListener("pointerdown", (e) => e.stopPropagation());
  document.body.append(cook);
  cook.querySelector(".bag-close")!.addEventListener("click", () => closeCook());
  cook.querySelector('[data-cook="food"]')!.addEventListener("click", () => room?.send("cook", { crop: false }));
  cook.querySelector('[data-cook="crop"]')!.addEventListener("click", () => room?.send("cook", { crop: true }));
  cook.querySelector('[data-cook="eat"]')!.addEventListener("click", () => room?.send("eat"));
}

function renderCook() {
  if (!cook || cook.hidden || !room) return;
  const s = room.state;
  const me = s.players.get(room.sessionId);
  const gatherer = !!classOf(me?.cls).canCook;
  const food = gatherer ? MEAL_RECIPE_GATHERER.food : MEAL_RECIPE.food;
  const cropN = gatherer ? CROP_MEAL_COST_GATHERER : CROP_MEAL_COST;
  const n = gatherer ? MEAL_YIELD_GATHERER : 1;
  const crops = CROP_IDS.reduce((a, c) => a + (s[c] ?? 0), 0);
  const key = [s.meal, s.food, crops, gatherer].join(",");
  if (key === cookKey) return;
  cookKey = key;
  cook.querySelector(".cook-have")!.textContent = `🍲 회복식 ${s.meal ?? 0}개 · 🍖 식량 ${s.food ?? 0} · 🥕 농작물 ${crops}`;
  const fb = cook.querySelector<HTMLButtonElement>('[data-cook="food"]')!;
  fb.innerHTML = `🍖 식량 ${food}개로<br><b>회복식 ${n}개</b>`;
  fb.disabled = (s.food ?? 0) < food;
  const cb = cook.querySelector<HTMLButtonElement>('[data-cook="crop"]')!;
  cb.innerHTML = `🥕 농작물 ${cropN}개로<br><b>회복식 ${n}개</b>`;
  cb.disabled = crops < cropN;
  const eb = cook.querySelector<HTMLButtonElement>('[data-cook="eat"]')!;
  eb.innerHTML = `😋 하나 먹기<br><b>체력 +${MEAL_HEAL}</b>`;
  eb.disabled = (s.meal ?? 0) <= 0;
  cook.querySelector(".cook-note")!.textContent = gatherer
    ? "🌿 채집가는 재료가 절반만 들고 2개씩 나와요 · 회복식은 펫 길들이기에도 써요"
    : "회복식은 빠른 칸 1번(숫자키 1)으로 먹고, 펫 길들이기에도 써요";
}
