import type { Room } from "colyseus.js";
import {
  BLUEPRINT_IDS,
  BLUEPRINT_QUEUE_MAX,
  BLUEPRINTS,
  BOT_ROLE_ORDER,
  BOT_ROLES,
  BOTS,
  BUILDINGS,
  BOT_LOCK_HINT,
  blueprintCost,
  classOf,
  isBlueprintId,
  MERGE,
  type BlueprintId,
  type BotRole,
} from "../../../shared/src/constants";
import { sfx } from "../audio/sfx";
import { stockHtml } from "./resIcons";
import { customCost, decodeCustom } from "../../../shared/src/data/customBlueprints";
import type { BlueprintPart } from "../../../shared/src/data/blueprints";
import { entryKey, loadMyBlueprints, type MyBlueprint } from "./myBlueprints";
import { isDragSorting, makeDragSortable } from "./dragSort";
import { pullBpOrder, saveBpOrder } from "../net/bpOrderApi";
import { showToast } from "./hud";

/**
 * 29단계: 📐 배치도 · 🤖 봇
 * - 배치도 카드: 미리보기(배치 데이터로 자동 — 건물 아이콘을 작은 격자에) · 가격 · 필요한 자원 합계 · 사기
 * - 대기열: 진행률 · 일시정지 · 취소 · 순서 바꾸기
 * - 채집봇 우선 자원 · 파티 목록(사람 + 봇 + 지금 하는 일)
 * 창 열기: K 키 · Tab 메뉴 "📐 배치도" · 오른쪽 위 파티 목록의 📐 버튼 · 모험 상점 "📐 배치도" 탭
 */

// ───────── 29-2단계: 내가 산 봇 수 · 잠금 ─────────

let ownedBots = 0;
/** main.ts 가 환생 진행에서 알려 줌 (잠금 안내 글에 씀) */
export function setOwnedBots(n: number) {
  ownedBots = n;
}
export function myOwnedBots() {
  return ownedBots;
}

/** 배치도가 잠겨 있으면 그 이유 (열려 있으면 null) */
export function blueprintLock(r: Room): { title: string; hint: string } | null {
  const t = r.state.bots;
  if (!t) return null;
  // 33단계: 봇은 판 시작부터 와요. 잠금 안내는 "환생 상점에서 도우미 봇을 구입하세요" 하나만
  // (봇을 샀는데도 못 오는 두 경우 — 환생 능력 끄고 시작 · 사람이 4명 — 만 그 까닭을 알려 줌)
  if (!t.unlocked || (t.list?.size ?? 0) === 0) {
    if (t.owned > 0 && r.state.noRebirth) return { title: "🔒 환생 능력 끄고 시작한 판이라 봇이 없어요", hint: "" };
    if (t.owned > 0 && t.unlocked) return { title: "🔒 사람이 4명이라 봇 자리가 없어요", hint: "" };
    return { title: `🔒 ${BOT_LOCK_HINT}`, hint: "" };
  }
  return null;
}

function lockBanner(lock: { title: string; hint: string }) {
  const el = document.createElement("div");
  el.className = "bp-lock";
  el.innerHTML = `<b></b>${lock.hint ? "<small></small>" : ""}`;
  el.querySelector("b")!.textContent = lock.title;
  if (lock.hint) el.querySelector("small")!.textContent = lock.hint;
  return el;
}

export interface QueueEntry {
  u: number;
  id: BlueprintId | "custom";
  /** 30단계: 이름 · 아이콘 · 건물 목록 (추천 배치도는 데이터에서, 내 배치도는 공유 코드에서) */
  name: string;
  icon: string;
  parts: readonly BlueprintPart[];
  /** 부분마다 0 = 아직 · 1 = 지음 · 2 = 막혀서 건너뜀 */
  d: string;
  p: boolean;
  /** 36단계: 놓은 자리 (없으면 본진 칸) · 돌림 0~3 */
  ax?: number;
  ay?: number;
  r?: number;
  /** 50단계: 계속 키우기 (0 = 꺼짐) · 한 번 다 지음 · 합친 횟수 · 지금 가장 높은 단계 */
  g?: 0;
  f?: 1;
  mc?: number;
  top?: number;
}

/** 36단계: 배치도 자유 배치 — 게임 화면이 받아서 유령 건물을 마우스·손가락에 붙임 */
export interface BlueprintPlaceRequest {
  name: string;
  parts: readonly BlueprintPart[];
  /** 위치 옮기기: 옮기는 배치도 번호 · 지금 자리 */
  u?: number;
  at?: { tx: number; ty: number; r: number };
  send(at: { tx: number; ty: number; r: number }): void;
}
let placer: ((req: BlueprintPlaceRequest) => void) | undefined;
export function setBlueprintPlacer(fn: ((req: BlueprintPlaceRequest) => void) | undefined) {
  placer = fn;
}
/** 자리 고르기로 넘기기 (게임 화면이 없으면 예전처럼 본진 기준으로 바로) */
function startPlace(req: BlueprintPlaceRequest, fallback: () => void) {
  if (!placer) return fallback();
  closeBlueprints();
  placer(req);
}

export function parseQueue(raw: string | undefined): QueueEntry[] {
  try {
    const q = JSON.parse(raw || "[]");
    if (!Array.isArray(q)) return [];
    const out: QueueEntry[] = [];
    for (const e of q) {
      const id: unknown = e?.id;
      if (isBlueprintId(id)) {
        const def = BLUEPRINTS[id];
        out.push({ ...e, name: def.name, icon: def.icon, parts: def.parts });
      } else if (e?.id === "custom") {
        const c = decodeCustom(e.c);
        if (c) out.push({ ...e, name: c.name, icon: "📁", parts: c.parts });
      }
    }
    return out;
  } catch {
    return [];
  }
}

/** 71단계: 화면에 보이는 배치도 유령 칸 수 (GameScene 유령 그리기와 같은 기준) */
export function ghostCount(q: QueueEntry[]): number {
  let n = 0;
  for (const e of q) {
    if (e.f && e.g === 0) continue;
    for (const c of e.d) if (c !== "1") n++;
  }
  return n;
}

/** 71단계: [배치도 취소] — 안 지은 유령을 한꺼번에 지움 (지은 건물은 그대로) */
export function cancelAllGhosts(r: Room) {
  const n = ghostCount(parseQueue(r.state.bots?.queue));
  if (!n) return showToast("👻 지울 배치도 유령이 없어요", 1500);
  if (!confirm(`아직 안 지은 배치도 유령 ${n}칸을 모두 지울까요?\n이미 지은 건물은 그대로 남아요.`)) return;
  sfx.click();
  r.send("bpCtl", { op: "cancelAll" });
}

const PREF_OPTS: { id: string; label: string }[] = [
  { id: "", label: "🤖 알아서" },
  { id: "wood", label: "🌲 나무" },
  { id: "stone", label: "⛰️ 돌" },
  { id: "ore", label: "⛏️ 광석" },
];

// ───────── 미리보기 그림 (배치 데이터로 자동) ─────────

const previewCache = new Map<string, string>();

/** 배치도 미리보기: 건물 아이콘을 작게 줄여 격자에 (본진 자리는 분홍 점). data URL 로 캐시 */
export function blueprintPreview(id: BlueprintId, size = 120): HTMLImageElement {
  return partsPreview(id, BLUEPRINTS[id].parts, size, BLUEPRINTS[id].name);
}

/** 30단계: 건물 목록으로 미리보기 (내 배치도도) */
export function partsPreview(cacheKey: string, parts: readonly BlueprintPart[], size: number, alt: string): HTMLImageElement {
  const key = `${cacheKey}:${size}`;
  let url = previewCache.get(key);
  if (!url) {
    let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
    for (const p of parts) {
      const s = BUILDINGS[p.kind].size ?? 1;
      x0 = Math.min(x0, p.dx);
      y0 = Math.min(y0, p.dy);
      x1 = Math.max(x1, p.dx + s - 1);
      y1 = Math.max(y1, p.dy + s - 1);
    }
    const span = Math.max(x1 - x0 + 1, y1 - y0 + 1) + 2;
    const dpr = 2;
    const c = document.createElement("canvas");
    c.width = c.height = size * dpr;
    const g = c.getContext("2d")!;
    g.scale(dpr, dpr);
    const cell = size / span;
    const ox = (size - (x1 - x0 + 1) * cell) / 2 - x0 * cell;
    const oy = (size - (y1 - y0 + 1) * cell) / 2 - y0 * cell;
    g.fillStyle = "#6c9a4e";
    g.fillRect(0, 0, size, size);
    g.strokeStyle = "rgba(255,255,255,0.12)";
    g.lineWidth = 0.5;
    for (let i = 0; i <= span; i++) {
      const v = ((ox % cell) + cell) % cell + i * cell;
      g.beginPath();
      g.moveTo(v, 0);
      g.lineTo(v, size);
      g.stroke();
      const w = ((oy % cell) + cell) % cell + i * cell;
      g.beginPath();
      g.moveTo(0, w);
      g.lineTo(size, w);
      g.stroke();
    }
    // 본진 자리
    g.fillStyle = "#ff86b4";
    g.beginPath();
    g.arc(ox + cell / 2, oy + cell / 2, Math.max(2, cell * 0.35), 0, Math.PI * 2);
    g.fill();
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const p of parts) {
      const s = BUILDINGS[p.kind].size ?? 1;
      const x = ox + p.dx * cell;
      const y = oy + p.dy * cell;
      g.fillStyle = "rgba(40,28,20,0.35)";
      g.fillRect(x + 0.5, y + 0.5, cell * s - 1, cell * s - 1);
      g.font = `${Math.max(5, cell * s * 0.86)}px sans-serif`;
      g.fillText(BUILDINGS[p.kind].icon, x + (cell * s) / 2, y + (cell * s) / 2 + 0.5);
    }
    url = c.toDataURL();
    previewCache.set(key, url);
  }
  const img = document.createElement("img");
  img.className = "bp-preview";
  img.src = url;
  img.width = size;
  img.height = size;
  img.alt = alt;
  return img;
}

/** 배치도 사기 카드들 (상점 탭 · 배치도 창 둘 다) */
export function renderBlueprintCards(list: HTMLElement, room: Room) {
  const s = room.state;
  const coins = s.coins ?? 0;
  const qn = parseQueue(s.bots?.queue).length;
  list.textContent = "";
  // 29-2단계: 봇이 오기 전에는 자물쇠 + 조건
  const lock = blueprintLock(room);
  if (lock) list.append(lockBanner(lock));
  for (const id of BLUEPRINT_IDS) {
    const def = BLUEPRINTS[id];
    const card = document.createElement("div");
    card.className = "bp-card";
    card.dataset.bp = id;
    card.append(blueprintPreview(id));
    const info = document.createElement("div");
    info.className = "bp-info";
    const counts = new Map<string, number>();
    for (const p of def.parts) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
    const what = [...counts].map(([k, n]) => `${BUILDINGS[k as keyof typeof BUILDINGS].icon}×${n}`).join(" ");
    info.innerHTML = `<b>${def.icon} ${def.name}</b><small>${def.desc}</small><small class="bp-what">${what} (건물 ${def.parts.length}개)</small><small class="bp-cost">필요한 자원: ${stockHtml(blueprintCost(id))}</small>`;
    const buy = document.createElement("button");
    buy.type = "button";
    buy.className = "bp-buy";
    buy.innerHTML = `${lock ? "🔒 " : ""}<i class="coin-ic"></i>${def.price}`;
    buy.disabled = !!lock || coins < def.price || qn >= BLUEPRINT_QUEUE_MAX;
    buy.title = lock ? lock.title : qn >= BLUEPRINT_QUEUE_MAX ? `대기열은 ${BLUEPRINT_QUEUE_MAX}장까지` : coins < def.price ? "별사탕 코인이 모자라요" : "사서 대기열에 넣기";
    buy.addEventListener("click", () => {
      sfx.click();
      // 36단계: 누르면 유령 건물을 원하는 곳에 놓기
      startPlace({ name: `${def.icon} ${def.name}`, parts: def.parts, send: (at) => room.send("bpBuy", { id, at }) }, () => room.send("bpBuy", { id }));
    });
    info.append(buy);
    card.append(info);
    list.append(card);
  }
}

// ───────── 📐 배치도 · 🤖 봇 창 ─────────

let panel: HTMLDivElement | undefined;
let room: Room | undefined;
let timer = 0;
let key = "";
/** 30단계: 아래쪽 탭 · 내 배치도 (창을 열 때 브라우저 저장에서 읽음) */
let tab: "shop" | "mine" = "shop";
let mine: MyBlueprint[] = [];
const heard = new WeakSet<Room>();

export function isBlueprintsOpen() {
  return !!panel && !panel.hidden;
}

export function closeBlueprints() {
  if (panel) panel.hidden = true;
  window.clearInterval(timer);
}

export function toggleBlueprints(r: Room) {
  if (isBlueprintsOpen()) closeBlueprints();
  else openBlueprints(r);
}

export function openBlueprints(r: Room, which?: "shop" | "mine") {
  room = r;
  if (!panel) build();
  if (which) tab = which;
  mine = loadMyBlueprints();
  // 71단계: 서버에 맡긴 순서로 맞춤
  void pullBpOrder().then((changed) => {
    if (!changed) return;
    mine = loadMyBlueprints();
    key = "";
    render();
  });
  if (!heard.has(r)) {
    heard.add(r);
    r.onMessage("bpQueued", (e: { name?: string }) => showToast(`📁 "${e?.name ?? ""}" 배치도를 대기열에 넣었어요 (무료)`));
  }
  panel!.hidden = false;
  key = "";
  render();
  window.clearInterval(timer);
  timer = window.setInterval(render, 250);
}

function build() {
  panel = document.createElement("div");
  panel.id = "bp-panel";
  panel.hidden = true;
  panel.innerHTML = `
    <div class="bag-head"><b>📐 배치도 · 🤖 봇</b><span class="shop-coins bp-coins"></span><button type="button" class="bag-close" aria-label="닫기">✕</button></div>
    <div class="bp-sec"><h4>🤖 파티</h4><div class="bp-party"></div></div>
    <div class="bp-sec"><h4>⚙️ 봇 설정 <button type="button" class="bp-roles-btn">🤖 역할 바꾸기</button></h4><div class="bp-set">
      <label><input type="checkbox" data-set="allowUp"> 업그레이드 허용 <small>포탑·성벽부터, 낮은 레벨부터 고르게</small></label>
      <label><input type="checkbox" data-set="autoMerge"> 자동 합치기 <small>같은 종류·같은 단계 다 지은 건물이 10개 모이면 바로 한 단계 높은 건물 1개로 (빈 9자리는 건축봇이 다시 지어요)</small></label>
      <label><input type="checkbox" data-set="allowMerge"> 건축봇 합치기 허용 <small>자동 합치기가 꺼져 있어도 건축봇이 10개를 모아 합쳐요</small></label>
      <label><input type="checkbox" data-set="allowClear"> 막힌 건물 철거 허용 <small>배치도 자리를 막은 우리 건물을 철거하고 재료를 모두 돌려받아요 (🔒·작업대·화로·대장간·쓰는 중인 건물은 건너뜀)</small></label>
      <label class="bp-reserve">자원 보존 <input type="range" min="0" max="${BOTS.reserveMax}" step="10" data-set="reserve"> <b class="bp-reserve-v"></b> <small>업그레이드·합치기·수리 때 각 자원을 이만큼 남겨요</small></label>
      <p class="bp-tip">🔒 건물을 우클릭(폰: 길게 누르기)하면 봇이 그 건물을 건드리지 않아요</p>
      <p class="bp-tip bp-rebuild" hidden></p>
    </div></div>
    <div class="bp-sec"><h4>🌿 채집봇이 먼저 캘 자원</h4><div class="bp-pref"></div></div>
    <div class="bp-sec"><h4>📋 짓는 순서 (대기열)</h4><div class="bp-queue"></div></div>
    <div class="bp-sec"><div class="bp-tabs"><button type="button" data-tab="shop" class="on">🛒 추천 배치도</button><button type="button" data-tab="mine">📁 내 배치도</button></div>
      <p class="bp-tabnote"><small>건축봇이 본진 둘레에 차례로 지어요 · 자원은 팀 창고에서</small></p>
      <div class="bp-cards"></div><div class="bp-mine" hidden></div></div>`;
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  panel.addEventListener("wheel", (e) => e.stopPropagation());
  document.body.append(panel);
  panel.querySelector(".bag-close")!.addEventListener("click", () => closeBlueprints());
  // 30단계: 🛒 추천 배치도 / 📁 내 배치도
  panel.querySelectorAll<HTMLButtonElement>(".bp-tabs button").forEach((b) =>
    b.addEventListener("click", () => {
      sfx.click();
      tab = b.dataset.tab === "mine" ? "mine" : "shop";
      if (tab === "mine") mine = loadMyBlueprints();
      key = "";
      render();
    }),
  );
  panel.querySelector(".bp-roles-btn")!.addEventListener("click", () => {
    sfx.click();
    if (room) openRolePicker(room, false);
  });
  panel.querySelectorAll<HTMLInputElement>(".bp-set input").forEach((inp) => {
    const send = () => {
      const k = inp.dataset.set!;
      room?.send("botSet", { [k]: inp.type === "checkbox" ? inp.checked : Number(inp.value) });
    };
    inp.addEventListener(inp.type === "range" ? "change" : "input", send);
    if (inp.type === "range") inp.addEventListener("input", () => (panel!.querySelector(".bp-reserve-v")!.textContent = `${inp.value}%`));
  });
  const pref = panel.querySelector(".bp-pref")!;
  for (const o of PREF_OPTS) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.pref = o.id;
    b.textContent = o.label;
    b.addEventListener("click", () => {
      sfx.click();
      room?.send("botPref", { res: o.id });
    });
    pref.append(b);
  }
}

function render() {
  if (!panel || panel.hidden || !room || isDragSorting()) return;
  const s = room.state;
  const bots: string[] = [];
  s.bots?.list?.forEach((b: any) => bots.push(`${b.role}|${b.lv}|${b.dead}|${b.task}`));
  const players: string[] = [];
  s.players.forEach((p: any) => players.push(`${p.name}|${p.cls}|${p.lv}|${p.dead}`));
  const t = s.bots;
  const k = [s.coins, t?.queue, t?.pref, t?.unlocked, t?.owned, t?.allowUp, t?.allowMerge, t?.allowClear, t?.autoMerge, t?.rebuildN, t?.reserve, tab, mine.map(entryKey).join(","), s.mode, bots.join(";"), players.join(";")].join("#");
  if (k === key) return;
  key = k;
  const coins = panel.querySelector(".bp-coins")!;
  coins.innerHTML = `<i class="coin-ic"></i>${s.coins ?? 0}`;
  renderParty(panel.querySelector(".bp-party")!, room, false);
  panel.querySelectorAll<HTMLButtonElement>(".bp-pref button").forEach((b) => b.classList.toggle("on", b.dataset.pref === (s.bots?.pref ?? "")));
  renderQueue(panel.querySelector(".bp-queue")!, room);
  // 29-2단계: 봇 설정
  const set = (name: string) => panel!.querySelector<HTMLInputElement>(`.bp-set input[data-set="${name}"]`)!;
  set("allowUp").checked = t?.allowUp !== false;
  set("allowMerge").checked = t?.allowMerge !== false;
  set("allowClear").checked = t?.allowClear !== false;
  set("autoMerge").checked = t?.autoMerge !== false;
  const rb = panel.querySelector<HTMLElement>(".bp-rebuild")!;
  rb.hidden = !t?.rebuildN;
  rb.textContent = `🔁 합쳐서 빈 자리 ${t?.rebuildN ?? 0}곳 — 자원 보존 비율보다 많으면 건축봇이 기본 단계로 다시 지어요`;
  const rv = set("reserve");
  if (document.activeElement !== rv) rv.value = String(t?.reserve ?? BOTS.reserveDefault);
  panel.querySelector(".bp-reserve-v")!.textContent = `${rv.value}%`;
  (panel.querySelector(".bp-roles-btn") as HTMLButtonElement).disabled = !(t?.list?.size > 0);
  panel.querySelectorAll<HTMLButtonElement>(".bp-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  const cards = panel.querySelector<HTMLElement>(".bp-cards")!;
  const mineEl = panel.querySelector<HTMLElement>(".bp-mine")!;
  cards.hidden = tab !== "shop";
  mineEl.hidden = tab !== "mine";
  if (tab === "shop") renderBlueprintCards(cards, room);
  else renderMine(mineEl, room);
}

/** 30단계: 📁 내 배치도 — 무료, 봇 대기열에 */
function renderMine(list: HTMLElement, r: Room) {
  list.textContent = "";
  const lock = blueprintLock(r);
  if (lock) list.append(lockBanner(lock));
  const roomMode = r.state.mode === "adventure" ? "adventure" : "survival";
  const qn = parseQueue(r.state.bots?.queue).length;
  if (!mine.length) {
    const p = document.createElement("p");
    p.className = "bp-empty";
    p.textContent = "아직 내 배치도가 없어요. 타이틀 화면의 📐 배치도 만들기에서 만들 수 있어요 (최대 10개)";
    list.append(p);
    return;
  }
  mine.forEach((e, n) => {
    const bp = e.bp;
    const card = document.createElement("div");
    card.className = "bp-card mine";
    card.dataset.my = e.id;
    card.dataset.key = entryKey(e);
    // 71단계: 1번·2번… + 끌어서 순서 바꾸기 (타이틀의 배치도 만들기와 같은 순서 · 서버에 저장)
    const h = document.createElement("button");
    h.type = "button";
    h.className = "drag-h";
    h.title = "끌어서 순서 바꾸기 (↑↓ 키도 돼요)";
    h.setAttribute("aria-label", "순서 바꾸기");
    h.innerHTML = `<span class="drag-n">${n + 1}</span>⠿`;
    card.append(h, partsPreview(`my:${e.id}:${e.at}`, bp.parts, 120, bp.name));
    const info = document.createElement("div");
    info.className = "bp-info";
    const counts = new Map<string, number>();
    for (const p of bp.parts) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
    const what = [...counts].map(([k, n]) => `${BUILDINGS[k as keyof typeof BUILDINGS].icon}×${n}`).join(" ");
    info.innerHTML = `<b class="bp-myname"></b><small>${bp.mode === "adventure" ? "🗺️ 모험용" : "🔥 생존용"} · 무료</small><small class="bp-what">${what} (건물 ${bp.parts.length}개)</small><small class="bp-cost">필요한 자원: ${stockHtml(customCost(bp.parts))}</small>`;
    info.querySelector(".bp-myname")!.textContent = e.src ? `🛒 ${bp.name} (구입함)` : `📁 ${bp.name}`;
    const wrong = bp.mode !== roomMode;
    const add = document.createElement("button");
    add.type = "button";
    add.className = "bp-buy";
    add.textContent = `${lock ? "🔒 " : ""}무료 · 대기열에 넣기`;
    add.disabled = !!lock || wrong || qn >= BLUEPRINT_QUEUE_MAX;
    add.title = lock ? lock.title : wrong ? (bp.mode === "adventure" ? "모험용 배치도예요" : "생존용 배치도예요") : qn >= BLUEPRINT_QUEUE_MAX ? `대기열은 ${BLUEPRINT_QUEUE_MAX}장까지` : "대기열에 넣기";
    add.addEventListener("click", () => {
      sfx.click();
      startPlace({ name: `📁 ${bp.name}`, parts: bp.parts, send: (at) => r.send("bpBuy", { id: "custom", bp, at }) }, () => r.send("bpBuy", { id: "custom", bp }));
    });
    if (wrong) {
      const w = document.createElement("small");
      w.className = "bp-wrong";
      w.textContent = bp.mode === "adventure" ? "모험 모드에서 쓸 수 있어요" : "생존 모드에서 쓸 수 있어요";
      info.append(w);
    }
    info.append(add);
    card.append(info);
    list.append(card);
  });
  makeDragSortable(list, {
    row: ".bp-card.mine",
    done: (keys) => {
      saveBpOrder(keys);
      mine = loadMyBlueprints();
      showToast("↕️ 내 배치도 순서를 바꿨어요", 1200);
    },
  });
}

function renderQueue(el: HTMLElement, r: Room) {
  const q = parseQueue(r.state.bots?.queue);
  el.textContent = "";
  if (!q.length) {
    el.innerHTML = `<p class="bp-empty">비어 있어요. 아래에서 배치도를 사면 건축봇이 지어요 (최대 ${BLUEPRINT_QUEUE_MAX}장)</p>`;
    return;
  }
  // 71단계: 🧹 배치도 취소 (안 지은 유령 모두)
  const ghosts = ghostCount(q);
  if (ghosts > 0) {
    const bar = document.createElement("div");
    bar.className = "bp-qbar";
    const b = document.createElement("button");
    b.type = "button";
    b.className = "bp-cancel-all";
    b.textContent = `🧹 배치도 취소 (안 지은 유령 ${ghosts}칸)`;
    b.title = "아직 안 지은 배치도 유령을 모두 지워요. 이미 지은 건물은 그대로예요";
    b.addEventListener("click", () => cancelAllGhosts(r));
    bar.append(b);
    el.append(bar);
  }
  q.forEach((e, i) => {
    const done = [...e.d].filter((c) => c === "1").length;
    const skip = [...e.d].filter((c) => c === "2").length;
    const total = e.d.length;
    const row = document.createElement("div");
    row.className = "bp-row" + (e.p ? " paused" : "");
    row.dataset.u = String(e.u);
    const pct = Math.round((done / Math.max(1, total)) * 100);
    // 50단계: 다 지은 뒤 · 계속 키우기 · 합친 횟수 · 가장 높은 단계
    const grow = e.g !== 0;
    const state = e.f ? (grow ? " · 🌱 계속 키우는 중" : " · ✅ 다 지음 (멈춤)") : "";
    const top = e.top ? `${MERGE.names[Math.min(e.top, MERGE.names.length) - 1] ?? ""} ${e.top}단계` : "기본";
    row.innerHTML = `<span class="bp-n">${i + 1}</span><b class="bp-qname"></b>
      <span class="bp-bar"><i style="width:${pct}%"></i></span>
      <small>${done}/${total}${skip ? ` · 건너뜀 ${skip}` : ""}${e.p ? " · ⏸ 멈춤" : ""}${state}</small>
      <small class="bp-grow-info">합친 횟수 <b class="bp-mc">${e.mc ?? 0}</b> · 지금 가장 높은 단계 <b class="bp-top">${top}</b></small>`;
    row.querySelector(".bp-qname")!.textContent = `${e.icon} ${e.name}`;
    const btn = (label: string, title: string, op: string, dir?: number, dis = false) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.title = title;
      b.dataset.op = op + (dir ? String(dir) : "");
      b.disabled = dis;
      b.addEventListener("click", () => {
        sfx.click();
        r.send("bpCtl", { op, u: e.u, dir });
      });
      row.append(b);
    };
    btn("▲", "먼저 짓기", "move", -1, i === 0);
    btn("▼", "나중에 짓기", "move", 1, i === q.length - 1);
    btn(e.p ? "▶" : "⏸", e.p ? "다시 짓기" : "일시정지", "pause");
    btn("✕", "취소 (이미 지은 건물은 그대로)", "cancel");
    // 50단계: 계속 키우기 (짓기 → 10개 합치기 → 빈자리 다시 짓기 반복)
    const gl = document.createElement("label");
    gl.className = "bp-grow";
    gl.title = "켜면 다 지은 뒤에도 합쳐서 빈 칸을 다시 지어요 (자원 보존 비율을 지킴). 끄면 한 번 다 지은 뒤 멈춰요";
    gl.innerHTML = `<input type="checkbox" data-grow="${e.u}"${grow ? " checked" : ""}> 🌱 계속 키우기`;
    gl.querySelector("input")!.addEventListener("change", () => {
      sfx.click();
      r.send("bpCtl", { op: "grow", u: e.u });
    });
    row.append(gl);
    // 36단계: 이미 놓은 배치도 위치 옮기기
    const mv = document.createElement("button");
    mv.type = "button";
    mv.className = "bp-relocate";
    mv.textContent = "📍 위치 옮기기";
    mv.title = "유령 건물을 원하는 곳으로 옮겨요 (이미 지은 건물은 그대로)";
    mv.addEventListener("click", () => {
      sfx.click();
      const t = r.state.bots;
      startPlace(
        { name: `${e.icon} ${e.name}`, parts: e.parts, u: e.u, at: { tx: e.ax ?? t?.bx ?? 0, ty: e.ay ?? t?.by ?? 0, r: e.r ?? 0 }, send: (at) => r.send("bpCtl", { op: "relocate", u: e.u, at }) },
        () => undefined,
      );
    });
    row.append(mv);
    el.append(row);
  });
}

/** 파티 목록 (사람 + 봇 + 봇이 지금 하는 일) */
function renderParty(el: HTMLElement, r: Room, compact: boolean) {
  const s = r.state;
  el.textContent = "";
  const iHost = s.run?.host === r.sessionId;
  s.players.forEach((p: any, id: string) => {
    const row = document.createElement("div");
    row.className = "party-row human" + (p.dead ? " dead" : "") + (id === r.sessionId ? " me" : "");
    const host = s.run?.host === id ? "👑 " : "";
    const label = document.createElement("span");
    label.className = "pr-name";
    label.textContent = `${host}${p.cls ? classOf(p.cls).icon : "❔"} ${p.name} Lv${p.lv ?? 1}${id === r.sessionId ? " (나)" : ""}`;
    row.append(label);
    // 55단계: 방장은 언제든 다른 사람을 내보낼 수 있음 (확인 창)
    if (iHost && id !== r.sessionId) {
      const kick = document.createElement("button");
      kick.type = "button";
      kick.className = "pr-kick";
      kick.dataset.kick = id;
      kick.textContent = "내보내기";
      kick.title = `${p.name} 님 내보내기 (이 판에 다시 못 들어와요)`;
      kick.addEventListener("click", (e) => {
        e.stopPropagation();
        sfx.click();
        openKickConfirm(r, id, p.name);
      });
      row.append(" ", kick);
    }
    el.append(row);
  });
  s.bots?.list?.forEach((b: any, id: string) => {
    const row = document.createElement("div");
    row.className = "party-row bot" + (b.dead ? " dead" : "");
    row.dataset.bot = id;
    row.dataset.role = b.role;
    const role = BOT_ROLES[b.role as BotRole];
    const name = document.createElement("span");
    name.className = "pr-name";
    name.textContent = `⚙️${role?.icon ?? ""} ${b.name} Lv${b.lv}`;
    const task = document.createElement("small");
    task.className = "pr-task";
    task.textContent = b.task || "…";
    row.append(name, compact ? " " : "", task);
    el.append(row);
  });
}

// ───────── 55단계: 내보내기 확인 창 ─────────

let kickBox: HTMLDivElement | undefined;

export function openKickConfirm(r: Room, id: string, name: string) {
  if (!kickBox) {
    kickBox = document.createElement("div");
    kickBox.id = "kick-confirm";
    kickBox.innerHTML = `<div class="kick-card"><p class="kick-q"></p><p class="kick-sub">이 판에는 다시 들어올 수 없어요</p><div class="kick-btns"><button type="button" class="kick-yes">내보내기</button><button type="button" class="kick-no">취소</button></div></div>`;
    kickBox.addEventListener("pointerdown", (e) => e.stopPropagation());
    kickBox.querySelector(".kick-no")!.addEventListener("click", () => (kickBox!.hidden = true));
    document.body.append(kickBox);
  }
  kickBox.querySelector(".kick-q")!.textContent = `${name} 님을 내보낼까요?`;
  const yes = kickBox.querySelector<HTMLButtonElement>(".kick-yes")!;
  yes.onclick = () => {
    r.send("kick", { id });
    kickBox!.hidden = true;
  };
  kickBox.hidden = false;
}

// ───────── 오른쪽 위 파티 목록 (늘 보임) ─────────

let party: HTMLDivElement | undefined;
const heardCancel = new WeakSet<Room>();
let partyKey = "";

export function setupPartyList(r: Room) {
  room = r;
  if (!heardCancel.has(r)) {
    heardCancel.add(r);
    // 71단계: 누가 배치도를 취소했는지 모두에게
    r.onMessage("bpCancelled", (e: { removed?: number; ghosts?: number; by?: string }) => {
      if (!e?.removed) return showToast("👻 지울 배치도 유령이 없었어요", 1500);
      showToast(`🧹 ${e.by ? `${e.by} 님이 ` : ""}배치도 ${e.removed}장의 유령 ${e.ghosts ?? 0}칸을 지웠어요 (지은 건물은 그대로)`, 3000);
    });
  }
  if (!party) {
    party = document.createElement("div");
    party.id = "party-list";
    party.innerHTML = `<button type="button" class="party-bp" title="배치도 · 봇 창 (K)">📐 배치도 <kbd>K</kbd></button><div class="party-rows"></div>`;
    party.addEventListener("pointerdown", (e) => e.stopPropagation());
    party.querySelector(".party-bp")!.addEventListener("click", () => {
      sfx.click();
      if (room) toggleBlueprints(room);
    });
    document.body.append(party);
  }
  partyKey = "";
}

/** 매 프레임 불러도 됨 (바뀐 게 있을 때만 DOM) */
export function updatePartyList() {
  if (!party || !room) return;
  const s = room.state;
  const parts: string[] = [];
  s.players.forEach((p: any, id: string) => parts.push(`${id}|${p.name}|${p.cls}|${p.lv}|${p.dead}`));
  parts.push(`H${s.run?.host ?? ""}`);
  s.bots?.list?.forEach((b: any) => parts.push(`${b.role}|${b.lv}|${b.dead}|${b.task}`));
  const lock = blueprintLock(room);
  parts.push(lock ? `L${lock.title}` : "U");
  const k = parts.join(";");
  if (k === partyKey) return;
  partyKey = k;
  const btn = party.querySelector<HTMLButtonElement>(".party-bp")!;
  btn.innerHTML = `${lock ? "🔒" : "📐"} 배치도 <kbd>K</kbd>`;
  btn.title = lock ? `${lock.title}${lock.hint ? ` · ${lock.hint}` : ""}` : "배치도 · 봇 창 (K)";
  renderParty(party.querySelector(".party-rows")!, room, true);
}

// ───────── 29-2단계: 🤖 역할 고르기 창 (봇 도착 때 · 봇 설정의 "역할 바꾸기") ─────────

let picker: HTMLDivElement | undefined;

export function isRolePickerOpen() {
  return !!picker && !picker.hidden;
}

export function closeRolePicker() {
  if (picker) picker.hidden = true;
}

export function openRolePicker(r: Room, arrived: boolean, roles?: string[]) {
  const t = r.state.bots;
  let cur: string[] = [];
  // 38단계: 유니콘 개인 봇은 역할이 정해져 있어서 팀 봇만
  t?.list?.forEach((b: any) => { if (!b.owner) cur.push(b.role); });
  // 도착 알림이 봇 목록보다 먼저 올 수 있어서 알림에 든 역할을 씀
  if (roles && roles.length > cur.length) cur = roles.slice();
  const n = cur.length;
  if (n === 0) return;
  const chosen = cur.slice();
  if (!picker) {
    picker = document.createElement("div");
    picker.id = "bot-roles";
    picker.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.append(picker);
  }
  picker.hidden = false;
  picker.innerHTML = `<div class="br-box"><h3>${arrived ? "🤖 도우미 봇이 도착했어요!" : "🤖 봇 역할 바꾸기"}</h3><p>봇 ${n}대에게 일을 정해 주세요</p><div class="br-slots"></div><div class="br-foot"><button type="button" class="br-ok">좋아요</button></div></div>`;
  const slots = picker.querySelector(".br-slots")!;
  const draw = () => {
    slots.textContent = "";
    for (let i = 0; i < n; i++) {
      const row = document.createElement("div");
      row.className = "br-slot";
      row.dataset.slot = String(i);
      const lab = document.createElement("span");
      lab.textContent = `봇 ${i + 1}`;
      row.append(lab);
      for (const role of BOT_ROLE_ORDER) {
        const def = BOT_ROLES[role];
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.role = role;
        b.className = chosen[i] === role ? "on" : "";
        b.innerHTML = `${def.icon} ${role === "builder" ? "건축" : role === "gatherer" ? "채집" : role === "guard" ? "호위" : "화살"}`;
        b.title = def.name;
        b.addEventListener("click", () => {
          sfx.click();
          chosen[i] = role;
          draw();
        });
        row.append(b);
      }
      slots.append(row);
    }
  };
  draw();
  picker.querySelector(".br-ok")!.addEventListener("click", () => {
    sfx.click();
    r.send("botRoles", { roles: chosen });
    closeRolePicker();
  });
}
