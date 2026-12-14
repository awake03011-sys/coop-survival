import type { Room } from "colyseus.js";
import {
  BLUEPRINT_IDS,
  BLUEPRINT_QUEUE_MAX,
  BLUEPRINTS,
  BOT_ROLES,
  BUILDINGS,
  blueprintCost,
  classOf,
  isBlueprintId,
  type BlueprintId,
  type BotRole,
} from "../../../shared/src/constants";
import { sfx } from "../audio/sfx";
import { stockHtml } from "./resIcons";

/**
 * 29단계: 📐 배치도 · 🤖 봇
 * - 배치도 카드: 미리보기(배치 데이터로 자동 — 건물 아이콘을 작은 격자에) · 가격 · 필요한 자원 합계 · 사기
 * - 대기열: 진행률 · 일시정지 · 취소 · 순서 바꾸기
 * - 채집봇 우선 자원 · 파티 목록(사람 + 봇 + 지금 하는 일)
 * 창 열기: K 키 · Tab 메뉴 "📐 배치도" · 오른쪽 위 파티 목록의 📐 버튼 · 모험 상점 "📐 배치도" 탭
 */

export interface QueueEntry {
  u: number;
  id: BlueprintId;
  /** 부분마다 0 = 아직 · 1 = 지음 · 2 = 막혀서 건너뜀 */
  d: string;
  p: boolean;
}

export function parseQueue(raw: string | undefined): QueueEntry[] {
  try {
    const q = JSON.parse(raw || "[]");
    return Array.isArray(q) ? q.filter((e) => isBlueprintId(e?.id)) : [];
  } catch {
    return [];
  }
}

const PREF_OPTS: { id: string; label: string }[] = [
  { id: "", label: "🤖 알아서" },
  { id: "wood", label: "🌲 나무" },
  { id: "stone", label: "🪨 돌" },
  { id: "ore", label: "⛏️ 광석" },
];

// ───────── 미리보기 그림 (배치 데이터로 자동) ─────────

const previewCache = new Map<string, string>();

/** 배치도 미리보기: 건물 아이콘을 작게 줄여 격자에 (본진 자리는 분홍 점). data URL 로 캐시 */
export function blueprintPreview(id: BlueprintId, size = 120): HTMLImageElement {
  const key = `${id}:${size}`;
  let url = previewCache.get(key);
  if (!url) {
    const parts = BLUEPRINTS[id].parts;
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
  img.alt = BLUEPRINTS[id].name;
  return img;
}

/** 배치도 사기 카드들 (상점 탭 · 배치도 창 둘 다) */
export function renderBlueprintCards(list: HTMLElement, room: Room) {
  const s = room.state;
  const coins = s.coins ?? 0;
  const qn = parseQueue(s.bots?.queue).length;
  list.textContent = "";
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
    buy.innerHTML = `<i class="coin-ic"></i>${def.price}`;
    buy.disabled = coins < def.price || qn >= BLUEPRINT_QUEUE_MAX;
    buy.title = qn >= BLUEPRINT_QUEUE_MAX ? `대기열은 ${BLUEPRINT_QUEUE_MAX}장까지` : coins < def.price ? "별사탕 코인이 모자라요" : "사서 대기열에 넣기";
    buy.addEventListener("click", () => {
      sfx.click();
      room.send("bpBuy", { id });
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

export function openBlueprints(r: Room) {
  room = r;
  if (!panel) build();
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
    <div class="bp-sec"><h4>🌿 채집봇이 먼저 캘 자원</h4><div class="bp-pref"></div></div>
    <div class="bp-sec"><h4>📋 짓는 순서 (대기열)</h4><div class="bp-queue"></div></div>
    <div class="bp-sec"><h4>🛒 배치도 사기 <small>건축봇이 본진 둘레에 차례로 지어요 · 자원은 팀 창고에서</small></h4><div class="bp-cards"></div></div>`;
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  panel.addEventListener("wheel", (e) => e.stopPropagation());
  document.body.append(panel);
  panel.querySelector(".bag-close")!.addEventListener("click", () => closeBlueprints());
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
  if (!panel || panel.hidden || !room) return;
  const s = room.state;
  const bots: string[] = [];
  s.bots?.list?.forEach((b: any) => bots.push(`${b.role}|${b.lv}|${b.dead}|${b.task}`));
  const players: string[] = [];
  s.players.forEach((p: any) => players.push(`${p.name}|${p.cls}|${p.lv}|${p.dead}`));
  const k = [s.coins, s.bots?.queue, s.bots?.pref, bots.join(";"), players.join(";")].join("#");
  if (k === key) return;
  key = k;
  const coins = panel.querySelector(".bp-coins")!;
  coins.innerHTML = `<i class="coin-ic"></i>${s.coins ?? 0}`;
  renderParty(panel.querySelector(".bp-party")!, room, false);
  panel.querySelectorAll<HTMLButtonElement>(".bp-pref button").forEach((b) => b.classList.toggle("on", b.dataset.pref === (s.bots?.pref ?? "")));
  renderQueue(panel.querySelector(".bp-queue")!, room);
  renderBlueprintCards(panel.querySelector(".bp-cards")!, room);
}

function renderQueue(el: HTMLElement, r: Room) {
  const q = parseQueue(r.state.bots?.queue);
  el.textContent = "";
  if (!q.length) {
    el.innerHTML = `<p class="bp-empty">비어 있어요. 아래에서 배치도를 사면 건축봇이 지어요 (최대 ${BLUEPRINT_QUEUE_MAX}장)</p>`;
    return;
  }
  q.forEach((e, i) => {
    const def = BLUEPRINTS[e.id];
    const done = [...e.d].filter((c) => c === "1").length;
    const skip = [...e.d].filter((c) => c === "2").length;
    const total = e.d.length;
    const row = document.createElement("div");
    row.className = "bp-row" + (e.p ? " paused" : "");
    row.dataset.u = String(e.u);
    const pct = Math.round((done / Math.max(1, total)) * 100);
    row.innerHTML = `<span class="bp-n">${i + 1}</span><b>${def.icon} ${def.name}</b>
      <span class="bp-bar"><i style="width:${pct}%"></i></span>
      <small>${done}/${total}${skip ? ` · 건너뜀 ${skip}` : ""}${e.p ? " · ⏸ 멈춤" : ""}</small>`;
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
    el.append(row);
  });
}

/** 파티 목록 (사람 + 봇 + 봇이 지금 하는 일) */
function renderParty(el: HTMLElement, r: Room, compact: boolean) {
  const s = r.state;
  el.textContent = "";
  s.players.forEach((p: any, id: string) => {
    const row = document.createElement("div");
    row.className = "party-row human" + (p.dead ? " dead" : "") + (id === r.sessionId ? " me" : "");
    row.textContent = `${p.cls ? classOf(p.cls).icon : "❔"} ${p.name} Lv${p.lv ?? 1}${id === r.sessionId ? " (나)" : ""}`;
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

// ───────── 오른쪽 위 파티 목록 (늘 보임) ─────────

let party: HTMLDivElement | undefined;
let partyKey = "";

export function setupPartyList(r: Room) {
  room = r;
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
  s.players.forEach((p: any) => parts.push(`${p.name}|${p.cls}|${p.lv}|${p.dead}`));
  s.bots?.list?.forEach((b: any) => parts.push(`${b.role}|${b.lv}|${b.dead}|${b.task}`));
  const k = parts.join(";");
  if (k === partyKey) return;
  partyKey = k;
  renderParty(party.querySelector(".party-rows")!, room, true);
}
