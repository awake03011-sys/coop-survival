import type { Room } from "colyseus.js";
import {
  beautyPrice,
  SHOP_MEAL,
  beautyTier,
  ITEM_IDS,
  ITEMS,
  ItemId,
  itemPrice,
  RESOURCE_TYPE_IDS,
  RESOURCE_TYPES,
  ResourceType,
  SELL_PRICES,
  sellValue,
  SHOP,
} from "../../../shared/src/constants";
import type { ShopDoneEvent } from "../../../shared/src/messages";
import { sfx } from "../audio/sfx";
import { FOX_EYE, foxPrice } from "../../../shared/src/data/gentfox";
import { resIcon } from "./resIcons";
import { renderBlueprintCards } from "./blueprintPanel";

/**
 * 18단계: 알파카 상점 창 — [사기] [팔기]
 * - 사기: 코인(팀 공용)으로 물건을 사서 내 가방에. 오늘의 특가는 하루마다 바뀜
 * - 팔기: 팀 창고의 남는 자원·농작물을 코인으로
 * 서버가 거리·코인·개수를 다시 확인한다 (shopBuy / shopSell)
 */

let modal: HTMLDivElement | undefined;
let room: Room | undefined;
let tab: "buy" | "sell" | "bp" = "buy";
let renderKey = "";
let timer = 0;
let noteTimer = 0;

/** 물건 아이콘 (items.png 한 줄 시트) */
export function itemIcon(id: string, size = 40): HTMLElement {
  const i = document.createElement("i");
  i.className = "item-ic";
  const idx = ITEM_IDS.indexOf(id as ItemId);
  i.style.width = `${size}px`;
  i.style.height = `${size}px`;
  i.style.backgroundSize = `${ITEM_IDS.length * size}px ${size}px`;
  i.style.backgroundPosition = `${-idx * size}px 0`;
  return i;
}

function coinIc() {
  const i = document.createElement("i");
  i.className = "coin-ic";
  return i;
}

export function isShopOpen() {
  return !!modal && !modal.hidden;
}

export function closeShop() {
  if (modal) modal.hidden = true;
  window.clearInterval(timer);
}

export function openShop(r: Room) {
  room = r;
  if (!modal) build();
  modal!.hidden = false;
  renderKey = "";
  render();
  window.clearInterval(timer);
  // 코인·창고·가방이 바뀌면 다시 그림
  timer = window.setInterval(render, 250);
}

function build() {
  modal = document.createElement("div");
  modal.id = "shop-modal";
  modal.hidden = true;
  modal.innerHTML = `
    <div class="modal-card shop-card">
      <div class="shop-head">
        <b>🏪 알파카 상점</b>
        <span class="shop-coins" title="별사탕 코인 (팀 공용)"></span>
        <button type="button" class="shop-close" aria-label="닫기">✕</button>
      </div>
      <div class="shop-tabs">
        <button type="button" data-tab="buy">🛒 사기</button>
        <button type="button" data-tab="sell">💰 팔기</button>
        <button type="button" data-tab="bp">📐 배치도</button>
      </div>
      <p class="shop-sub"></p>
      <div class="shop-list"></div>
      <div class="shop-note" hidden></div>
    </div>`;
  document.body.append(modal);
  modal.addEventListener("pointerdown", (e) => {
    if (e.target === modal) closeShop();
  });
  modal.querySelector(".shop-close")!.addEventListener("click", closeShop);
  for (const b of Array.from(modal.querySelectorAll<HTMLButtonElement>(".shop-tabs button"))) {
    b.addEventListener("click", () => {
      tab = b.dataset.tab as "buy" | "sell" | "bp";
      renderKey = "";
      render();
    });
  }
  room?.onMessage("shopDone", (e: ShopDoneEvent) => {
    sfx.cash();
    const what = e.kind === "buyMeal" ? `🍲 회복식 ×${e.n} 샀어요 (−${e.coins} 코인) · 팀 창고에 들어갔어요` : e.kind === "buy" ? `${ITEMS[e.item as ItemId]?.name ?? e.item} ×${e.n} 샀어요 (−${e.coins} 코인) · 🎒 가방(메뉴 Tab)에 들어갔어요` : `${RESOURCE_TYPES[e.res as ResourceType]?.label ?? e.res} ${e.n}개 팔았어요 (+${e.coins} 코인)`;
    note(what);
  });
}

function note(text: string) {
  const el = modal?.querySelector<HTMLElement>(".shop-note");
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  el.classList.remove("pop");
  void el.offsetWidth;
  el.classList.add("pop");
  window.clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => (el.hidden = true), 2600);
}

function render() {
  if (!modal || !room || modal.hidden) return;
  const s = room.state;
  const me = s.players.get(room.sessionId);
  const deals = String(s.deals ?? "").split(",").filter(Boolean);
  const bag: Record<string, number> = {};
  me?.bag?.forEach((v: number, k: string) => (bag[k] = v));
  const stock = RESOURCE_TYPE_IDS.map((id) => s[id] ?? 0).join(",");
  const key = [tab, s.coins, s.bots?.queue, deals.join(","), JSON.stringify(bag), stock, s.beauty, s.meal, s.storageCap].join("|");
  if (key === renderKey) return;
  renderKey = key;

  const coins = modal.querySelector(".shop-coins")!;
  coins.textContent = "";
  coins.append(coinIc(), String(s.coins ?? 0));
  for (const b of Array.from(modal.querySelectorAll<HTMLButtonElement>(".shop-tabs button"))) b.classList.toggle("selected", b.dataset.tab === tab);
  const sub = modal.querySelector(".shop-sub")!;
  const list = modal.querySelector<HTMLElement>(".shop-list")!;
  list.textContent = "";
  list.dataset.tab = tab;

  if (tab === "bp") {
    // 29단계: 배치도 — 건축봇이 본진 둘레에 지어 줌
    sub.textContent = "📐 배치도를 사면 건축봇이 마을 둘레에 차례로 지어요 (자원은 팀 창고에서) · 진행은 K 키 창에서";
    renderBlueprintCards(list, room);
    return;
  }
  if (tab === "buy") {
    const tier = beautyTier(s.beauty ?? 0);
    sub.textContent =
      `✨ 오늘의 특가 ${deals.length}개는 ${Math.round((1 - SHOP.dealMul) * 100)}% 할인! (하루마다 바뀌어요) · 산 물건은 내 가방으로` +
      (tier.shopDiscount > 0 ? ` · 🌸 ${tier.name}: 모두 ${Math.round(tier.shopDiscount * 100)}% 더 할인` : "") +
      (me?.cls === "gentfox" ? ` · 🎩 신사의 안목: ${Math.round(FOX_EYE.shopDiscount * 100)}% 더 할인` : "");
    // 회복식 (팀 창고로 바로)
    {
      const price = foxPrice(beautyPrice(SHOP_MEAL.price, s.beauty ?? 0), me?.cls);
      const row = document.createElement("div");
      row.className = "shop-row";
      row.dataset.item = "meal";
      const ic = document.createElement("span");
      ic.className = "item-ic meal-ic";
      ic.style.cssText = "width:40px;height:40px;background:none;font-size:30px;line-height:40px;text-align:center";
      ic.textContent = SHOP_MEAL.icon;
      const info = document.createElement("div");
      info.className = "shop-info";
      const name = document.createElement("b");
      name.textContent = SHOP_MEAL.name;
      const desc = document.createElement("small");
      desc.textContent = `${SHOP_MEAL.desc} · 창고에 ${s.meal ?? 0}개`;
      info.append(name, desc);
      const priceEl = document.createElement("span");
      priceEl.className = "shop-price";
      priceEl.append(coinIc(), String(price));
      const btns = document.createElement("div");
      btns.className = "shop-btns";
      for (const n of [1, 5]) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = n === 1 ? "사기" : `×${n}`;
        b.disabled = (s.coins ?? 0) < price * n || (s.meal ?? 0) + n > (s.storageCap ?? 100);
        b.title = `${SHOP_MEAL.name} ${n}개 — ${price * n} 코인`;
        b.addEventListener("click", () => room!.send("shopBuyMeal", { n }));
        btns.append(b);
      }
      row.append(ic, info, priceEl, btns);
      list.append(row);
    }
    // 특가 먼저
    const order = [...ITEM_IDS].sort((a, b) => Number(deals.includes(b)) - Number(deals.includes(a)));
    for (const id of order) {
      const def = ITEMS[id];
      // 19단계: 마을 예쁨 점수 할인
      const price = foxPrice(beautyPrice(itemPrice(id, deals), s.beauty ?? 0), me?.cls);
      const deal = deals.includes(id) || price < def.price;
      const row = document.createElement("div");
      row.className = "shop-row" + (deal ? " deal" : "");
      row.dataset.item = id;
      const info = document.createElement("div");
      info.className = "shop-info";
      const name = document.createElement("b");
      name.textContent = def.name;
      if (deals.includes(id)) {
        const tag = document.createElement("span");
        tag.className = "deal-tag";
        tag.textContent = "오늘의 특가";
        name.append(" ", tag);
      }
      const desc = document.createElement("small");
      desc.textContent = def.desc + (bag[id] ? ` · 가방에 ${bag[id]}개` : "");
      info.append(name, desc);
      const priceEl = document.createElement("span");
      priceEl.className = "shop-price";
      if (deal) {
        const old = document.createElement("s");
        old.textContent = String(def.price);
        priceEl.append(old, " ");
      }
      priceEl.append(coinIc(), String(price));
      const btns = document.createElement("div");
      btns.className = "shop-btns";
      for (const n of [1, 5]) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = n === 1 ? "사기" : `×${n}`;
        b.disabled = (s.coins ?? 0) < price * n || (bag[id] ?? 0) + n > SHOP.maxStack;
        b.title = `${def.name} ${n}개 — ${price * n} 코인`;
        b.addEventListener("click", () => room!.send("shopBuy", { item: id, n }));
        btns.append(b);
      }
      row.append(itemIcon(id), info, priceEl, btns);
      list.append(row);
    }
  } else {
    sub.textContent = "팀 창고의 남는 자원·농작물을 코인으로 바꿔요 (코인은 팀 공용)";
    let any = false;
    for (const id of RESOURCE_TYPE_IDS) {
      const unit = SELL_PRICES[id];
      const have = s[id] ?? 0;
      if (!unit || have <= 0) continue;
      any = true;
      const row = document.createElement("div");
      row.className = "shop-row";
      row.dataset.res = id;
      const ic = resIcon(id);
      ic.classList.add("sell-ic");
      const info = document.createElement("div");
      info.className = "shop-info";
      const name = document.createElement("b");
      name.textContent = `${RESOURCE_TYPES[id].label} ${have}개`;
      const desc = document.createElement("small");
      desc.textContent = unit >= 1 ? `1개 = ${unit} 코인` : `${Math.round(1 / unit)}개 = 1 코인`;
      info.append(name, desc);
      const btns = document.createElement("div");
      btns.className = "shop-btns";
      const step = unit >= 1 ? 1 : Math.round(1 / unit);
      const opts: [string, number][] = [[`×${step * (unit >= 1 ? 1 : 2)}`, step * (unit >= 1 ? 1 : 2)], ["절반", Math.floor(have / 2)], ["전부", have]];
      for (const [label, n] of opts) {
        const b = document.createElement("button");
        b.type = "button";
        const v = sellValue(id, Math.min(n, have));
        b.textContent = label;
        b.title = `${Math.min(n, have)}개 → ${v} 코인`;
        b.disabled = v < 1;
        b.addEventListener("click", () => room!.send("shopSell", { res: id, n: Math.min(n, have) }));
        const small = document.createElement("small");
        small.textContent = v >= 1 ? `+${v}` : "";
        b.append(small);
        btns.append(b);
      }
      row.append(ic, info, btns);
      list.append(row);
    }
    if (!any) {
      const empty = document.createElement("p");
      empty.className = "shop-empty";
      empty.textContent = "팔 수 있는 자원이 없어요";
      list.append(empty);
    }
  }
}
