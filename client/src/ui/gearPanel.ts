import type { Room } from "colyseus.js";
import {
  canEquip,
  compareGear,
  GEAR,
  GEAR_BASE_DEFS,
  GEAR_SLOTS,
  GEAR_STAT_DEFS,
  GEAR_STATS,
  gearName,
  gearLines,
  ENHANCE,
  gearScore,
  GearItem,
  GearSlot,
  GearStat,
  LEGEND_DEFS,
  LegendFx,
  RARITY_COLORS,
  RARITY_KEYS,
  RARITY_NAMES,
  RESOURCE_TYPES,
  sellPrice,
  SLOT_NAMES,
  slotOf,
  statText,
} from "../../../shared/src/constants";
import { sfx } from "../audio/sfx";
import { myGear, onGearChange } from "../progress/gearStore";

/**
 * 27단계: 장비 창 (메뉴 Tab → ⚔️ 장비)
 * - 왼쪽: 장착 6칸 (등급 테두리 frame_<등급>) · 합계
 * - 오른쪽: 가방 장비 목록 (최대 24)
 * - 아래: 고른 장비 자세히 — 가방 장비는 지금 장착한 것과 비교 (좋아지면 초록, 나빠지면 빨강) · 장착 / 팔기(모험·상점) / 분해
 * - 맨 아래: 동료 장비 (Player.gear — 누구나 봄)
 */

let panel: HTMLDivElement | undefined;
let room: Room | undefined;
let selected: { from: "eq" | "bag" | "mate"; id: string; item?: GearItem } | undefined;
let timer = 0;
let mateKey = "";
let hooked = false;

export function isGearOpen() {
  return !!panel && !panel.hidden;
}

export function closeGear() {
  if (panel) panel.hidden = true;
  window.clearInterval(timer);
}

export function openGear(r: Room) {
  room = r;
  if (!panel) build();
  if (!hooked) {
    hooked = true;
    onGearChange(() => isGearOpen() && render());
  }
  panel!.hidden = false;
  mateKey = "";
  render();
  window.clearInterval(timer);
  timer = window.setInterval(renderMates, 500);
}

/** 아이콘 (등급 테두리 + 그림). big 은 장착 칸 */
export function gearIconHtml(item: Pick<GearItem, "b" | "r"> | null, big = false, label = ""): string {
  if (!item) return `<span class="gear-ic empty${big ? " big" : ""}">${label}</span>`;
  const frame = `assets/equip/frame_${RARITY_KEYS[item.r]}.png`;
  const icon = `assets/equip/${GEAR_BASE_DEFS[item.b].icon}.png`;
  return `<span class="gear-ic r${item.r}${big ? " big" : ""}" style="background-image:url(${frame})"><img src="${icon}" alt="" draggable="false"></span>`;
}

function build() {
  panel = document.createElement("div");
  panel.id = "gear-panel";
  panel.hidden = true;
  panel.innerHTML = `
    <div class="bag-head"><b>⚔️ 장비</b><small class="gear-sum"></small><button type="button" class="bag-close" aria-label="닫기">✕</button></div>
    <div class="gear-body">
      <div class="gear-eq"></div>
      <div class="gear-bagwrap"><div class="gear-bagtitle"></div><div class="gear-bag"></div></div>
    </div>
    <div class="gear-detail"></div>
    <div class="gear-mates"></div>`;
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  document.body.append(panel);
  panel.querySelector(".bag-close")!.addEventListener("click", () => closeGear());
  panel.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-gid],[data-act]");
    if (!t || !room) return;
    if (t.dataset.act) return act(t.dataset.act);
    const from = t.dataset.from as "eq" | "bag" | "mate";
    const id = t.dataset.gid!;
    let item: GearItem | undefined;
    if (from === "mate") {
      const [sid, i] = id.split("#");
      item = mateItems(sid)[Number(i)];
    }
    selected = { from, id, item };
    sfx.click();
    render();
  });
}

function act(a: string) {
  if (!room || !selected) return;
  if (a === "equip") room.send("gearEquip", { id: selected.id });
  else if (a === "unequip") room.send("gearUnequip", { slot: selected.id });
  else if (a === "sell") room.send("gearSell", { id: selected.id });
  else if (a === "salvage") room.send("gearSalvage", { id: selected.id });
  sfx.click();
  if (a !== "equip" && a !== "unequip") selected = undefined;
  else if (a === "equip") {
    const it = myGear.bag.find((x) => x.id === selected!.id);
    if (it) selected = { from: "eq", id: slotOf(it.b) };
  } else selected = undefined;
}

function me() {
  return room?.state.players.get(room.sessionId);
}

function render() {
  if (!panel || panel.hidden || !room) return;
  const adv = room.state.mode === "adventure";
  const t = myGear.totals;
  const sum: string[] = [];
  for (const s of GEAR_STATS) if (t[s]) sum.push(statText(s, t[s]));
  for (const f of t.fx) sum.push(`${LEGEND_DEFS[f].icon} ${LEGEND_DEFS[f].name}`);
  panel.querySelector(".gear-sum")!.textContent = sum.length > 0 ? sum.join(" · ") : "장착한 장비가 없어요 — AI 기지·정예·보스에게서 얻어요";
  // 장착 6칸
  const eq = panel.querySelector(".gear-eq")!;
  eq.innerHTML = GEAR_SLOTS.map((s) => {
    const it = myGear.eq[s];
    const on = selected?.from === "eq" && selected.id === s ? " on" : "";
    return `<button type="button" class="gear-slot${on}" data-from="eq" data-gid="${s}">${gearIconHtml(it, true, SLOT_NAMES[s])}<small>${it ? gearName(it) : SLOT_NAMES[s]}</small></button>`;
  }).join("");
  // 가방
  panel.querySelector(".gear-bagtitle")!.textContent = `🎒 가방 ${myGear.bag.length}/${myGear.bagMax}`;
  const cls = me()?.cls ?? "";
  panel.querySelector(".gear-bag")!.innerHTML =
    myGear.bag.length === 0
      ? `<p class="bag-empty">비어 있어요</p>`
      : myGear.bag
          .map((it) => {
            const on = selected?.from === "bag" && selected.id === it.id ? " on" : "";
            const no = canEquip(it, cls) ? "" : " noequip";
            const better = canEquip(it, cls) && gearScore(it) > (myGear.eq[slotOf(it.b)] ? gearScore(myGear.eq[slotOf(it.b)]!) : -1) ? `<i class="up">▲</i>` : "";
            return `<button type="button" class="gear-cell${on}${no}" data-from="bag" data-gid="${it.id}" title="${gearName(it)}">${gearIconHtml(it)}${better}</button>`;
          })
          .join("");
  renderDetail(adv);
  renderMates();
}

function lines(it: GearItem) {
  const out = gearLines(it).map(([s, v]) => `<li>${statText(s, v)}</li>`);
  if (it.e) out.unshift(`<li class="enh">⭐ +${it.e}강 (능력치 +${Math.round(ENHANCE.perLevel * it.e * 100)}%)</li>`);
  if (it.fx) out.push(`<li class="fx">✦ ${LEGEND_DEFS[it.fx as LegendFx].icon} <b>${LEGEND_DEFS[it.fx as LegendFx].name}</b>: ${LEGEND_DEFS[it.fx as LegendFx].desc}</li>`);
  return `<ul>${out.join("")}</ul>`;
}

function itemCard(it: GearItem, title = "") {
  const def = GEAR_BASE_DEFS[it.b];
  const who = def.cls ? ` · ${clsName(def.cls)} 전용` : "";
  return `<div class="gear-card">${gearIconHtml(it, true)}<div><b style="color:${RARITY_COLORS[it.r]}">${gearName(it)}</b><small>${title}${RARITY_NAMES[it.r]} · ${SLOT_NAMES[slotOf(it.b)]}${who}</small>${lines(it)}</div></div>`;
}

function clsName(c: string) {
  return ({ warrior: "전사", hunter: "사냥꾼", builder: "건축가", gatherer: "채집가", unicorn: "유니콘", moonbunny: "아기 달토끼", boxcat: "상자 고양이", painter: "숨은 화가", gentfox: "여우신사" } as Record<string, string>)[c] ?? c;
}

function renderDetail(adv: boolean) {
  const box = panel!.querySelector(".gear-detail")!;
  if (!selected) {
    box.innerHTML = `<p class="gear-hint">장비를 누르면 자세히 보고, 지금 장착한 것과 비교해요 (▲ = 더 좋아 보임)</p>`;
    return;
  }
  if (selected.from === "mate") {
    box.innerHTML = selected.item ? itemCard(selected.item, "동료 장비 · ") : "";
    return;
  }
  if (selected.from === "eq") {
    const it = myGear.eq[selected.id as GearSlot];
    if (!it) {
      box.innerHTML = `<p class="gear-hint">${SLOT_NAMES[selected.id as GearSlot]} 칸이 비어 있어요</p>`;
      return;
    }
    box.innerHTML = `${itemCard(it, "장착 중 · ")}<div class="gear-btns"><button type="button" data-act="unequip">빼기 (가방으로)</button></div>`;
    return;
  }
  const it = myGear.bag.find((x) => x.id === selected!.id);
  if (!it) {
    selected = undefined;
    box.innerHTML = "";
    return;
  }
  const cur = myGear.eq[slotOf(it.b)];
  const diffs = compareGear(it, cur);
  const cmp = diffs.length === 0 && !it.fx && !cur?.fx
    ? `<p class="gear-same">지금 장착한 것과 능력치가 같아요</p>`
    : `<ul class="gear-cmp">${diffs
        .map(({ stat, diff }) => {
          const d = GEAR_STAT_DEFS[stat];
          // 줄어드는 게 좋은 것도 값이 클수록 좋음 (예: 쿨타임 -10% > -5%)
          const good = diff > 0;
          return `<li class="${good ? "good" : "bad"}">${d.icon} ${d.name} ${diff > 0 ? "▲" : "▼"} ${Math.abs(diff)}${d.pct ? "%" : ""}</li>`;
        })
        .join("")}${it.fx !== cur?.fx ? `${it.fx ? `<li class="good">${LEGEND_DEFS[it.fx].icon} ${LEGEND_DEFS[it.fx].name} 얻음</li>` : ""}${cur?.fx ? `<li class="bad">${LEGEND_DEFS[cur.fx].icon} ${LEGEND_DEFS[cur.fx].name} 잃음</li>` : ""}` : ""}</ul>`;
  const cls = me()?.cls ?? "";
  const ok = canEquip(it, cls);
  const salv = Object.entries(GEAR.salvage[it.r]).map(([k, n]) => `${RESOURCE_TYPES[k as keyof typeof RESOURCE_TYPES]?.icon ?? k}${n}`).join(" ");
  box.innerHTML = `
    <div class="gear-compare">
      <div class="col new">${itemCard(it, "새 장비 · ")}</div>
      <div class="col cur">${cur ? itemCard(cur, "지금 · ") : `<p class="gear-hint">${SLOT_NAMES[slotOf(it.b)]} 칸이 비어 있어요</p>`}</div>
    </div>
    <div class="gear-cmpwrap"><b>바꾸면</b>${cmp}</div>
    <div class="gear-btns">
      <button type="button" data-act="equip" ${ok ? "" : "disabled"} title="${ok ? "" : "다른 직업의 무기예요"}">${ok ? "장착" : `🚫 ${clsName(GEAR_BASE_DEFS[it.b].cls ?? "")} 전용`}</button>
      ${adv ? `<button type="button" data-act="sell">💰 팔기 ${sellPrice(it)}</button>` : ""}
      <button type="button" data-act="salvage">🔧 분해 ${salv}</button>
    </div>
    ${adv ? `<p class="gear-hint">팔기는 상점 가까이에서만 돼요</p>` : `<p class="gear-hint">생존 모드엔 상점이 없어서 분해만 돼요 (재료는 팀 창고로)</p>`}`;
}

// ───────── 동료 장비 ─────────

function mateItems(sid: string): GearItem[] {
  const p = room?.state.players.get(sid);
  if (!p?.gear) return [];
  try {
    const arr = JSON.parse(p.gear) as [string, number, [GearStat, number][], string?][];
    return arr.map((a, i) => ({ id: `${sid}#${i}`, b: a[0], r: a[1], s: a[2], fx: a[3] }) as GearItem);
  } catch {
    return [];
  }
}

function renderMates() {
  if (!panel || panel.hidden || !room) return;
  const rows: string[] = [];
  let key = "";
  room.state.players.forEach((p: { name: string; gear: string; cls: string }, sid: string) => {
    if (sid === room!.sessionId) return;
    key += `${sid}:${p.gear};`;
    const items = mateItems(sid);
    const icons = items.map((it, i) => `<button type="button" class="gear-cell" data-from="mate" data-gid="${sid}#${i}" title="${gearName(it)}">${gearIconHtml(it)}</button>`).join("");
    const score = items.reduce((a, it) => a + gearScore(it), 0);
    rows.push(`<div class="gear-mate"><b>${escapeHtml(p.name)}</b><small>${clsName(p.cls)} · 장비 점수 ${score}</small><div class="gear-mate-row">${icons || "<small>장비 없음</small>"}</div></div>`);
  });
  if (key === mateKey) return;
  mateKey = key;
  panel.querySelector(".gear-mates")!.innerHTML = rows.length > 0 ? `<div class="gear-bagtitle">👥 동료 장비</div>${rows.join("")}` : "";
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
