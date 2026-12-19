/**
 * 31단계: 🛒 배치도 장터 (📐 배치도 만들기 안의 탭)
 * - 🛒 장터: 카드(미리보기·이름·만든 사람·생존/모험·건물 수·총 자원·가격·👍·판매 수), 정렬·모드, 20개씩 이어 불러오기
 * - 📈 내 장터: 판매 수·받은 포인트·👍·숨김 여부·내리기·받을 포인트
 * - ⬆️ 장터에 올리기 창 (가격 무료/10/20/30/50 · 71단계: 0~50 직접 적기)
 * - 메뉴에 들어오면 판매 수익 받기: "💰 배치도가 팔렸어요! +14"
 */
import { customCost, validateCustom, type CustomBlueprint } from "../../../shared/src/data/customBlueprints";
import { hasBadWord } from "../../../shared/src/data/badwords";
import {
  MARKET_MAX_PER_USER,
  MARKET_MIN_PARTS,
  MARKET_PRICES,
  MARKET_PRICE_MAX,
  MARKET_PRICE_MIN,
  parseMarketPrice,
  MARKET_REASONS,
  MARKET_REPORT_NOTE_MAX,
  reportNoteProblem,
  type MarketItem,
  type MarketMineItem,
  type MarketReason,
  type MarketSort,
} from "../../../shared/src/data/market";
import { marketApi, marketEnabled } from "../net/marketApi";
import type { Progression } from "../progress/Progression";
import { getNickname } from "../settings";
import { butterflyHtml, stockHtml } from "./resIcons";
import { partsPreview } from "./blueprintPanel";
import { addBoughtBlueprint, loadMyBlueprints, type MyBlueprint } from "./myBlueprints";

export const MARKET_OFF_TEXT = "장터를 쓸 수 없어요";

let progression: Progression | null = null;
export function setMarketProgression(p: Progression) {
  progression = p;
}

export interface MarketCtx {
  say(text: string): void;
  /** 산 배치도를 만들기 탭에서 열기 */
  open(e: MyBlueprint): void;
  /** 내 배치도 목록 다시 그리기 */
  refresh(): void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const errText = (e: unknown) => (e instanceof Error ? e.message : "장터에서 문제가 생겼어요");
const modeText = (m: string) => (m === "adventure" ? "🗺️ 모험" : "🔥 생존");
const priceText = (p: number) => (p > 0 ? `${butterflyHtml()} ${p}` : "무료");
const points = () => progression?.points ?? 0;

// ───────── 🛒 장터 ─────────

const state = { sort: "hot" as MarketSort, mode: "" as "" | "survival" | "adventure", offset: 0, more: false, loading: false, gen: 0 };

export async function renderMarket(el: HTMLElement, ctx: MarketCtx) {
  el.textContent = "";
  if (!(await marketEnabled())) {
    el.innerHTML = `<p class="mk-off">${MARKET_OFF_TEXT}</p>`;
    return;
  }
  el.innerHTML = `
    <div class="mk-head">
      <div class="mk-sort" role="radiogroup" aria-label="정렬">
        <button type="button" data-sort="hot">👍 인기순</button>
        <button type="button" data-sort="new">🆕 최신순</button>
        <button type="button" data-sort="cheap">💰 가격 낮은순</button>
      </div>
      <div class="mk-filter" role="radiogroup" aria-label="모드">
        <button type="button" data-mf="">전체</button>
        <button type="button" data-mf="survival">🔥 생존</button>
        <button type="button" data-mf="adventure">🗺️ 모험</button>
      </div>
      <span class="mk-points"></span>
    </div>
    <div class="mk-grid"></div>
    <p class="mk-more"></p>`;
  const grid = el.querySelector<HTMLElement>(".mk-grid")!;
  const more = el.querySelector<HTMLElement>(".mk-more")!;
  const showPoints = () => (el.querySelector(".mk-points")!.innerHTML = `내 포인트 ${butterflyHtml()} <b>${points()}</b>`);
  showPoints();
  const mark = () => {
    el.querySelectorAll<HTMLElement>("[data-sort]").forEach((b) => b.classList.toggle("on", b.dataset.sort === state.sort));
    el.querySelectorAll<HTMLElement>("[data-mf]").forEach((b) => b.classList.toggle("on", b.dataset.mf === state.mode));
  };
  const reload = () => {
    state.offset = 0;
    state.more = false;
    state.loading = false;
    state.gen++;
    grid.textContent = "";
    mark();
    void loadMore();
  };
  const loadMore = async () => {
    if (state.loading) return;
    state.loading = true;
    const gen = state.gen;
    more.textContent = "불러오는 중…";
    try {
      const r = await marketApi.list(state.sort, state.mode, state.offset);
      if (gen !== state.gen) return;
      const mine = loadMyBlueprints();
      for (const it of r.items) grid.appendChild(card(it, mine, ctx, showPoints));
      state.offset += r.items.length;
      state.more = r.more;
      more.textContent = r.more ? "" : state.offset ? `모두 ${r.total}개` : "아직 장터에 배치도가 없어요. 내 배치도에서 ⬆️ 장터에 올리기로 첫 배치도를 올려 보세요!";
    } catch (e) {
      if (gen === state.gen) more.textContent = `❌ ${errText(e)}`;
    } finally {
      if (gen === state.gen) state.loading = false;
    }
    // 화면이 안 찼으면 더 불러오기
    if (gen === state.gen && state.more && el.scrollHeight <= el.clientHeight + 40) void loadMore();
  };
  el.onscroll = () => {
    if (state.more && !state.loading && el.scrollTop + el.clientHeight >= el.scrollHeight - 240) void loadMore();
  };
  el.querySelectorAll<HTMLButtonElement>("[data-sort]").forEach((b) =>
    b.addEventListener("click", () => {
      state.sort = b.dataset.sort as MarketSort;
      reload();
    }),
  );
  el.querySelectorAll<HTMLButtonElement>("[data-mf]").forEach((b) =>
    b.addEventListener("click", () => {
      state.mode = b.dataset.mf as typeof state.mode;
      reload();
    }),
  );
  reload();
}

function card(it: MarketItem, mine: MyBlueprint[], ctx: MarketCtx, showPoints: () => void): HTMLElement {
  const c = document.createElement("div");
  c.className = "mk-card";
  c.dataset.id = it.id;
  c.appendChild(partsPreview(`mk:${it.id}`, it.parts, 84, it.name));
  const info = document.createElement("div");
  info.className = "mk-info";
  info.innerHTML = `
    <b class="mk-name">${esc(it.name)}</b>
    <small class="mk-author">만든 사람 <b>${esc(it.author)}</b></small>
    <span class="mk-tags">${modeText(it.mode)} · 건물 ${it.parts.length}개</span>
    <span class="mk-cost">${stockHtml(customCost(it.parts))}</span>
    <span class="mk-stats"><span class="mk-likes">👍 ${it.likes}</span> · <span class="mk-sales">🛒 ${it.sales}개 팔림</span></span>`;
  const btns = document.createElement("div");
  btns.className = "mk-btns";
  const buy = document.createElement("button");
  buy.type = "button";
  buy.className = "mk-buy";
  const like = document.createElement("button");
  like.type = "button";
  like.className = "mk-like";
  like.title = "좋아요 (산 사람만 한 번)";
  const report = document.createElement("button");
  report.type = "button";
  report.className = "mk-report";
  report.title = "신고";
  report.textContent = "🚩";
  btns.append(buy, like, report);
  c.append(info, btns);

  const local = () => mine.find((e) => e.src?.mid === it.id);
  const paint = () => {
    buy.disabled = false;
    buy.classList.remove("primary", "owned");
    if (it.mine) {
      buy.textContent = "📁 내 배치도";
      buy.disabled = true;
    } else if (it.owned && local()) {
      buy.textContent = "✅ 보유 중";
      buy.classList.add("owned");
    } else if (it.owned) {
      buy.textContent = "📥 다시 받기";
    } else {
      buy.innerHTML = it.price > 0 ? `${priceText(it.price)} 사기` : "🎁 무료 받기";
      buy.classList.add("primary");
    }
    like.textContent = `👍 ${it.likes}`;
    like.classList.toggle("on", !!it.liked);
    like.disabled = !!it.mine || !!it.liked;
    report.disabled = !!it.mine || !!it.reported;
    report.classList.toggle("on", !!it.reported);
    c.querySelector(".mk-likes")!.textContent = `👍 ${it.likes}`;
    c.querySelector(".mk-sales")!.textContent = `🛒 ${it.sales}개 팔림`;
  };
  paint();

  buy.addEventListener("click", async () => {
    if (it.mine) return;
    const have = local();
    if (it.owned && have) return ctx.open(have);
    if (!it.owned && it.price > points()) return ctx.say(`환생 포인트가 모자라요 (필요 ${it.price} · 지금 ${points()})`);
    if (!it.owned && it.price > 0 && !confirm(`"${it.name}"을(를) 환생 포인트 ${it.price}로 살까요?`)) return;
    buy.disabled = true;
    try {
      const r = await marketApi.buy(it.id, points());
      // 서버가 실제로 받은 만큼만 뺀다 (이미 산 것이면 0)
      if (r.charged > 0) progression?.spendPoints(Math.min(r.charged, points()));
      const bp = validateCustom({ v: r.item.v, name: r.item.name, mode: r.item.mode, parts: r.item.parts });
      if (bp) mine.push(addBoughtBlueprint(bp, { mid: it.id, author: r.item.author }));
      if (!r.already) it.sales++;
      it.owned = true;
      showPoints();
      ctx.refresh();
      ctx.say(r.already ? `📥 "${it.name}"을(를) 다시 받았어요` : r.charged > 0 ? `🛒 "${it.name}"을(를) 샀어요! 내 배치도에 들어갔어요 (-${r.charged})` : `🎁 "${it.name}"을(를) 받았어요! 내 배치도에 들어갔어요`);
    } catch (e) {
      ctx.say(`❌ ${errText(e)}`);
    }
    paint();
  });
  like.addEventListener("click", async () => {
    if (!it.owned) return ctx.say("👍은 산 사람(무료는 받은 사람)만 누를 수 있어요");
    like.disabled = true;
    try {
      const r = await marketApi.like(it.id);
      it.likes = r.likes;
      it.liked = true;
      ctx.say("👍 좋아요를 보냈어요");
    } catch (e) {
      ctx.say(`❌ ${errText(e)}`);
    }
    paint();
  });
  report.addEventListener("click", () => {
    if (it.mine || it.reported) return;
    dialog(
      "🚩 신고하기",
      `<p>"${esc(it.name)}" — 이유를 골라 주세요.<br><small>서로 다른 사람의 신고가 3번 쌓이면 장터에서 숨겨져요.</small></p>`,
      (Object.keys(MARKET_REASONS) as MarketReason[]).map((r) => ({
        label: MARKET_REASONS[r],
        value: r,
      })),
      async (reason) => {
        const send = async (note?: string) => {
          try {
            const r = await marketApi.report(it.id, reason as MarketReason, note);
            it.reported = true;
            ctx.say(r.hidden ? "🚩 신고했어요. 신고가 쌓여 장터에서 숨겨졌어요" : "🚩 신고했어요. 고마워요");
            if (r.hidden) c.classList.add("gone");
          } catch (e) {
            ctx.say(`❌ ${errText(e)}`);
          }
          paint();
        };
        // 71단계: 기타 → 사유 적는 칸
        if (reason === "etc") openReportNote(it.name, send);
        else await send();
      },
    );
  });
  return c;
}

/**
 * 71단계: "기타" 신고 사유 창 (최대 100자 · 나쁜 말 필터 — 서버도 다시 검사).
 * send 는 적은 사유로 신고를 보냄 (운영자 도구 시험에서도 씀)
 */
export function openReportNote(name: string, send: (note: string) => void | Promise<void>) {
  setTimeout(() => {
    document.querySelector(".mk-dialog")?.remove();
    const d = document.createElement("div");
    d.className = "mk-dialog mk-note";
    d.innerHTML = `<div class="mk-box"><h3>🚩 기타 사유 적기</h3>
      <p>"${esc(name)}" — 무엇이 문제인지 적어 주세요.</p>
      <textarea class="mk-note-text" maxlength="${MARKET_REPORT_NOTE_MAX}" rows="3" placeholder="예: 설명과 다른 배치예요"></textarea>
      <p class="mk-note-info"><small class="mk-note-warn"></small><small class="mk-note-count">0/${MARKET_REPORT_NOTE_MAX}</small></p>
      <div class="mk-choices"><button type="button" class="primary mk-note-send" disabled>🚩 신고 보내기</button></div>
      <button type="button" class="mk-cancel">취소</button></div>`;
    const ta = d.querySelector<HTMLTextAreaElement>(".mk-note-text")!;
    const btn = d.querySelector<HTMLButtonElement>(".mk-note-send")!;
    const warn = d.querySelector<HTMLElement>(".mk-note-warn")!;
    const count = d.querySelector<HTMLElement>(".mk-note-count")!;
    const check = () => {
      const n = [...ta.value.trim()].length;
      count.textContent = `${n}/${MARKET_REPORT_NOTE_MAX}`;
      const why = n ? reportNoteProblem(ta.value, hasBadWord) : "";
      warn.textContent = why;
      btn.disabled = !n || !!why;
    };
    ta.addEventListener("input", check);
    ta.addEventListener("keydown", (e) => e.stopPropagation());
    btn.addEventListener("click", async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      await send(ta.value.trim());
      d.remove();
    });
    d.querySelector(".mk-cancel")!.addEventListener("click", () => d.remove());
    d.addEventListener("pointerdown", (e) => {
      if (e.target === d) d.remove();
    });
    (document.getElementById("bp-editor") ?? document.body).appendChild(d);
    ta.focus();
  }, 0);
}

// ───────── 📈 내 장터 ─────────

export async function renderMarketMine(el: HTMLElement, ctx: MarketCtx) {
  el.textContent = "";
  el.onscroll = null;
  if (!(await marketEnabled())) {
    el.innerHTML = `<p class="mk-off">${MARKET_OFF_TEXT}</p>`;
    return;
  }
  el.innerHTML = `<p class="mk-more">불러오는 중…</p>`;
  let r: { items: MarketMineItem[]; pending: number };
  try {
    r = await marketApi.mine();
  } catch (e) {
    el.innerHTML = `<p class="mk-more">❌ ${esc(errText(e))}</p>`;
    return;
  }
  const live = r.items.filter((i) => !i.hidden).length;
  const total = r.items.reduce((a, i) => ({ sales: a.sales + i.sales, earned: a.earned + i.earned, likes: a.likes + i.likes }), { sales: 0, earned: 0, likes: 0 });
  el.innerHTML = `
    <div class="mk-mine-head">
      <span>올린 배치도 <b>${live}/${MARKET_MAX_PER_USER}</b></span>
      <span>🛒 판매 <b>${total.sales}</b></span>
      <span>받은 포인트 ${butterflyHtml()} <b>${total.earned}</b></span>
      <span>👍 <b>${total.likes}</b></span>
      ${r.pending > 0 ? `<button type="button" class="primary mk-claim">💰 받을 포인트 +${r.pending} 받기</button>` : ""}
    </div>
    <div class="mk-grid"></div>
    ${r.items.length ? "" : `<p class="mk-more">아직 올린 배치도가 없어요. ✏️ 만들기 탭의 내 배치도에서 ⬆️ 장터에 올리기를 눌러 보세요.</p>`}`;
  el.querySelector(".mk-claim")?.addEventListener("click", async () => {
    await claimMarketEarnings();
    void renderMarketMine(el, ctx);
  });
  const grid = el.querySelector<HTMLElement>(".mk-grid")!;
  for (const it of r.items) {
    const c = document.createElement("div");
    c.className = "mk-card mine" + (it.hidden ? " hidden-item" : "");
    c.dataset.id = it.id;
    c.appendChild(partsPreview(`mk:${it.id}`, it.parts, 84, it.name));
    const info = document.createElement("div");
    info.className = "mk-info";
    info.innerHTML = `
      <b class="mk-name">${esc(it.name)}</b>
      <span class="mk-tags">${modeText(it.mode)} · 건물 ${it.parts.length}개 · ${priceText(it.price)}</span>
      <span class="mk-stats">🛒 판매 <b class="mk-sales">${it.sales}</b> · 받은 포인트 <b class="mk-earned">${it.earned}</b> · 👍 <b class="mk-likes">${it.likes}</b></span>
      <span class="mk-status">${it.hidden ? `🙈 신고 ${it.reports}번으로 숨겨졌어요` : `✅ 장터에 있어요${it.reports ? ` · 🚩 ${it.reports}` : ""}`}</span>
      ${it.notes?.length ? `<small class="mk-notes">🚩 기타 사유: ${it.notes.map((n) => `“${esc(n)}”`).join(" · ")}</small>` : ""}`;
    const btns = document.createElement("div");
    btns.className = "mk-btns";
    const down = document.createElement("button");
    down.type = "button";
    down.className = "mk-unlist";
    down.textContent = "⬇️ 내리기";
    down.addEventListener("click", async () => {
      if (!confirm(`"${it.name}"을(를) 장터에서 내릴까요?\n이미 산 사람은 계속 쓸 수 있어요.`)) return;
      down.disabled = true;
      try {
        await marketApi.unlist(it.id);
        ctx.say(`⬇️ "${it.name}"을(를) 내렸어요`);
        void renderMarketMine(el, ctx);
      } catch (e) {
        down.disabled = false;
        ctx.say(`❌ ${errText(e)}`);
      }
    });
    btns.append(down);
    c.append(info, btns);
    grid.appendChild(c);
  }
}

// ───────── ⬆️ 올리기 ─────────

/** 올리기 전에 브라우저에서 먼저 확인 (서버도 다시 검사함) */
export function uploadProblem(bp: CustomBlueprint | null, bought: boolean): string {
  if (bought) return "🛒 장터에서 산 배치도(고친 것도)는 다시 올릴 수 없어요";
  if (!bp) return "저장할 수 있는 배치도만 올릴 수 있어요";
  if (bp.parts.length < MARKET_MIN_PARTS) return `건물이 ${MARKET_MIN_PARTS}개 이상인 배치도만 올릴 수 있어요 (지금 ${bp.parts.length}개)`;
  if (hasBadWord(bp.name)) return "이름에 쓸 수 없는 말이 있어요. 이름을 바꿔 주세요";
  if (hasBadWord(getNickname())) return "닉네임에 쓸 수 없는 말이 있어요. 설정에서 닉네임을 바꿔 주세요";
  return "";
}

export async function openUploadDialog(bp: CustomBlueprint | null, bought: boolean, ctx: MarketCtx) {
  if (!(await marketEnabled())) return ctx.say(MARKET_OFF_TEXT);
  const why = uploadProblem(bp, bought);
  if (why || !bp) return ctx.say(why);
  dialog(
    "⬆️ 장터에 올리기",
    `<p><b>${esc(bp.name)}</b> · ${modeText(bp.mode)} · 건물 ${bp.parts.length}개<br>만든 사람: <b>${esc(getNickname())}</b></p>
     <p>가격을 골라 주세요 <small>(팔리면 다음에 메뉴에 들어올 때 환생 포인트로 받아요)</small></p>
     <p><small>한 사람당 ${MARKET_MAX_PER_USER}개까지 · 1분에 한 번 · 돌리거나 뒤집기만 한 똑같은 배치는 못 올려요</small></p>`,
    MARKET_PRICES.map((p) => ({ label: p > 0 ? `${p}` : "무료", value: String(p), icon: p > 0 })),
    (v) => up(Number(v)),
  );
  async function up(price: number) {
    try {
      await marketApi.upload(bp!, price, getNickname());
      ctx.say(`⬆️ "${bp!.name}"을(를) 장터에 올렸어요 (${price > 0 ? `${price} 포인트` : "무료"})`);
    } catch (e) {
      ctx.say(`❌ ${errText(e)}`);
    }
  }
  // 71단계: 가격 직접 적기 (같은 한도 0~50 · 서버가 다시 검사)
  const box = document.querySelector<HTMLElement>(".mk-dialog .mk-box");
  if (!box) return;
  const row = document.createElement("div");
  row.className = "mk-price-own";
  row.innerHTML = `<label>✏️ 직접 적기 <input type="number" class="mk-price-in" min="${MARKET_PRICE_MIN}" max="${MARKET_PRICE_MAX}" step="1" inputmode="numeric" placeholder="${MARKET_PRICE_MIN}~${MARKET_PRICE_MAX}" /></label>
    <button type="button" class="primary mk-price-go" disabled>⬆️ 이 가격으로 올리기</button><small class="mk-price-warn"></small>`;
  box.querySelector(".mk-choices")!.after(row);
  const inp = row.querySelector<HTMLInputElement>(".mk-price-in")!;
  const go = row.querySelector<HTMLButtonElement>(".mk-price-go")!;
  const warn = row.querySelector<HTMLElement>(".mk-price-warn")!;
  const check = () => {
    const n = parseMarketPrice(inp.value);
    go.disabled = n === null;
    warn.textContent = inp.value.trim() && n === null ? `${MARKET_PRICE_MIN}~${MARKET_PRICE_MAX} 사이 정수로 적어 주세요` : "";
    if (n !== null) go.innerHTML = n > 0 ? `⬆️ ${butterflyHtml()} ${n} 으로 올리기` : "⬆️ 무료로 올리기";
    return n;
  };
  inp.addEventListener("input", check);
  inp.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") go.click();
  });
  go.addEventListener("click", async () => {
    const n = check();
    if (n === null) return;
    box.querySelectorAll("button").forEach((x) => ((x as HTMLButtonElement).disabled = true));
    await up(n);
    box.closest(".mk-dialog")?.remove();
  });
}

// ───────── 작은 창 ─────────

function dialog(title: string, html: string, choices: { label: string; value: string; icon?: boolean }[], pick: (v: string) => void | Promise<void>) {
  document.querySelector(".mk-dialog")?.remove();
  const d = document.createElement("div");
  d.className = "mk-dialog";
  d.innerHTML = `<div class="mk-box"><h3>${title}</h3>${html}<div class="mk-choices"></div><button type="button" class="mk-cancel">취소</button></div>`;
  const row = d.querySelector(".mk-choices")!;
  for (const ch of choices) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.v = ch.value;
    b.innerHTML = ch.icon ? `${butterflyHtml()} ${esc(ch.label)}` : esc(ch.label);
    b.addEventListener("click", async () => {
      d.querySelectorAll("button").forEach((x) => ((x as HTMLButtonElement).disabled = true));
      await pick(ch.value);
      d.remove();
    });
    row.appendChild(b);
  }
  d.querySelector(".mk-cancel")!.addEventListener("click", () => d.remove());
  d.addEventListener("pointerdown", (e) => {
    if (e.target === d) d.remove();
  });
  (document.getElementById("bp-editor") ?? document.body).appendChild(d);
}

// ───────── 💰 판매 수익 받기 ─────────

let popTimer = 0;
function pop(text: string) {
  let el = document.getElementById("market-pop");
  if (!el) {
    el = document.createElement("div");
    el.id = "market-pop";
    el.addEventListener("pointerdown", () => (el!.hidden = true));
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.hidden = false;
  el.style.animation = "none";
  void el.offsetWidth;
  el.style.animation = "";
  clearTimeout(popTimer);
  popTimer = window.setTimeout(() => (el!.hidden = true), 4000);
}

let claiming = false;
/** 메뉴에 들어올 때: 서버에 쌓인 "받을 포인트"를 받아서 환생 포인트에 더한다 */
export async function claimMarketEarnings(p: Progression | null = progression): Promise<number> {
  if (!p || claiming) return 0;
  claiming = true;
  try {
    if (!(await marketEnabled())) return 0;
    const r = await marketApi.claim();
    if (r.points > 0) {
      p.addPoints(r.points);
      pop(`💰 배치도가 팔렸어요! +${r.points}`);
    }
    return r.points;
  } catch {
    return 0;
  } finally {
    claiming = false;
  }
}
