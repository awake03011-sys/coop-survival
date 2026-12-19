/**
 * 20단계: 화면 겹침 정리 (PC·폰·아이패드 가로·세로)
 * - 미니맵: 위 HUD(자원·창고 숫자)·체력 줄과 겹치면 그 아래로
 * - 체력 줄: HUD 와 겹치면 그 아래로
 * - 왼쪽 아래: 능력(업그레이드 수치) → 펫 표시 → 이모티콘·채팅 순서로 아래에서 위로 쌓기
 * 화면 크기·HUD 높이가 바뀔 수 있어서 자주(0.3초) 다시 잰다. 바뀐 게 없으면 DOM 을 건드리지 않음.
 */

import { hudScale } from "./uiScale";

const $ = (id: string) => document.getElementById(id);

function shown(el: HTMLElement | null): el is HTMLElement {
  return !!el && !el.hidden && getComputedStyle(el).display !== "none";
}

function overlaps(a: DOMRect, b: DOMRect, pad = 4) {
  return a.left < b.right + pad && a.right + pad > b.left && a.top < b.bottom + pad && a.bottom + pad > b.top;
}

function setPx(el: HTMLElement, prop: "top" | "bottom" | "left" | "right" | "width", v: number | null) {
  const want = v === null ? "" : `${Math.round(v)}px`;
  if (el.style[prop] !== want) el.style[prop] = want;
}

/** 23단계: CSS 변수는 값이 바뀔 때만 (같은 값이라도 넣으면 문서 전체 스타일을 다시 계산함) */
const cssVars = new Map<string, string>();
function setVar(name: string, value: string) {
  if (cssVars.get(name) === value) return;
  cssVars.set(name, value);
  document.documentElement.style.setProperty(name, value);
}

let started = false;
let hudSizeKey = "";

export function startLayout() {
  if (started) return;
  started = true;
  const run = () => layout();
  window.addEventListener("resize", run);
  window.addEventListener("hud-scale", run);
  window.setInterval(run, 300);
  run();
}

export function layout() {
  const touch = document.body.classList.contains("touch");
  const hud = $("hud");
  const hp = $("hp");
  const mm = $("minimap");
  // 40단계: 폰 · 아이패드는 정보창을 한 줄로 접어 두고 자리를 CSS 로 고정 → 상태 줄 아래 작은 줄만 쌓기
  if (touch) return phoneLayout();
  if (!shown(hud)) return;
  const hudR = hud.getBoundingClientRect();

  // 체력 줄: HUD 와 겹치면 그 아래 (폰은 CSS 가 이미 HUD 아래)
  if (hp && !touch) {
    setPx(hp, "top", null);
    if (shown(hp) && overlaps(hp.getBoundingClientRect(), hudR)) setPx(hp, "top", hudR.bottom + 6);
  }

  // 28단계: 물약 줄 · 어둠 표시는 체력 줄 바로 아래에 차례로 (겹치지 않게)
  {
    let top = shown(hp) ? hp.getBoundingClientRect().bottom + 6 : hudR.bottom + 6;
    // 69단계: 첫날 "지금 할 일" 이 맨 위
    for (const id of ["todo-line", "potion-row", "dark-row"]) {
      const el = document.getElementById(id);
      if (!el || !shown(el)) continue;
      setPx(el, "top", top);
      top = el.getBoundingClientRect().bottom + 4;
    }
  }

  // 미니맵: 오른쪽 위 → 겹치면 HUD·체력 줄 아래
  if (shown(mm) && !mm.classList.contains("big")) {
    // 오른쪽 위 맨 위에 먼저 두어 보고, HUD·체력 줄과 겹치면 그 아래로 (폰 세로는 대개 아래로, 가로는 맨 위)
    setPx(mm, "top", 10);
    let r = mm.getBoundingClientRect();
    // HUD 아래로 내리면 체력 줄과 새로 겹칠 수 있어서 겹침이 없어질 때까지 (최대 3번)
    for (let i = 0; i < 3; i++) {
      let bottom = 0;
      if (overlaps(r, hudR)) bottom = Math.max(bottom, hudR.bottom);
      if (shown(hp) && overlaps(r, hp.getBoundingClientRect())) bottom = Math.max(bottom, hp.getBoundingClientRect().bottom);
      if (bottom <= 0) break;
      setPx(mm, "top", bottom + 6);
      r = mm.getBoundingClientRect();
    }
    setVar("--minimap-bottom", `${Math.round(r.bottom)}px`);
  } else if (shown(mm)) {
    setPx(mm, "top", Math.max(10, hudR.bottom + 6));
  }

  // 왼쪽 아래 쌓기 (아래 → 위)
  const perk = $("perk-row");
  const pet = $("pet-badge");
  const emote = $("btn-emote");
  const chat = $("chat");
  const quick = $("quickbar");
  const help = $("help");
  const h = window.innerHeight;
  // PC: 빠른 칸은 아래 설명 줄 위
  if (quick) {
    quick.style.transform = "";
    setPx(quick, "left", null);
    setPx(quick, "bottom", shown(help) ? h - help.getBoundingClientRect().top + 6 : 14);
  }
  for (const el of [perk, pet]) {
    if (!el) continue;
    el.classList.remove("squeezed");
    if (el.style.maxWidth) el.style.maxWidth = "";
    if (el.style.boxSizing) el.style.boxSizing = "";
  }
  // 21단계: 아래 설명 줄이 두 줄로 길어져 왼쪽까지 오면 그 위부터 쌓기
  let y = 14;
  if (shown(help)) {
    const hr = help.getBoundingClientRect();
    if (hr.left < 360) y = h - hr.top + 6;
  }
  if (shown(perk)) {
    setPx(perk, "bottom", y);
    y = h - perk.getBoundingClientRect().top + 6;
  }
  if (shown(pet)) {
    setPx(pet, "bottom", y);
    y = h - pet.getBoundingClientRect().top + 6;
  }
  if (emote) setPx(emote, "bottom", y);
  if (chat) setPx(chat, "bottom", y);
  topHud = hudR;
  const topEnd = placeTopCenter(hudR.bottom);
  placeAdminButton();
  placeTutorial(topEnd);
}

/**
 * 67단계: 위쪽을 덮는 상자들(정보창 · 보스 줄 · 제단 알림)의 화면 속 상자 — 세상에 그리는 막대(제단 체력)가 그 밑에 숨지 않게
 */
let topHud: DOMRect | null = null;
let topStack: DOMRect[] = [];
export function topHudRects(): DOMRect[] {
  return topHud ? [topHud, ...topStack] : topStack;
}

/**
 * 67단계: 보스 체력 줄 → 보스 예고 → 제단 알림을 위 정보창 바로 아래 가운데에 차례로 쌓음 (서로 · 미니맵과 안 겹치게).
 * 예전엔 셋 다 고정 자리(위에서 104 · 112px)라 보스와 제단 알림이 겹쳤고, 폰 가로에선 보스 줄이 왼쪽 버튼들을 덮었음.
 * 돌려주는 값: 쌓은 것의 아래 끝 (보이는 게 없으면 시작 높이)
 */
function placeTopCenter(startBottom: number): number {
  const w = window.innerWidth;
  const mm = $("minimap");
  const mmR = shown(mm) && !mm.classList.contains("big") ? mm.getBoundingClientRect() : null;
  const corner = $("corner-icons");
  const cr = shown(corner) ? corner.getBoundingClientRect() : null;
  let top = startBottom + 6;
  topStack = [];
  for (const id of ["boss-bar", "boss-warning", "altar-alert"]) {
    const el = $(id);
    if (!el) continue;
    setPx(el, "top", top);
    setPx(el, "width", null);
    const visible = shown(el) && (id !== "altar-alert" || el.classList.contains("show"));
    if (!visible) continue;
    // 67단계: 30일 히든 보스 체력 줄은 화면 아래 가운데 (위쪽은 용 얼굴 자리) — 자리가 없으면 원래대로 위
    if (id === "boss-bar") {
      const bottom = el.classList.contains("sky") && document.body.classList.contains("sky-fight") && placeBottomBar(el);
      el.classList.toggle("at-bottom", bottom);
      if (bottom) continue;
      setPx(el, "top", top);
      setPx(el, "width", null);
    }
    let r = el.getBoundingClientRect();
    // 같은 높이에 있는 오른쪽 미니맵 · 아이콘 묶음 왼쪽까지만 (가운데 맞춤이라 양쪽을 똑같이 줄임)
    let right = w - 8;
    if (mmR && r.top < mmR.bottom + 4 && r.bottom > mmR.top - 4) right = Math.min(right, mmR.left - 10);
    if (cr && r.top < cr.bottom + 4 && r.bottom > cr.top - 4) right = Math.min(right, cr.left - 10);
    const half = Math.min(right - w / 2, w / 2 - 8);
    if (r.width / 2 > half && half > 60) {
      setPx(el, "width", 2 * half);
      r = el.getBoundingClientRect();
    }
    topStack.push(r);
    top = r.bottom + 6;
  }
  // "보스 등장" 같은 큰 알림(가운데 · 잠깐)이 쌓은 줄을 덮으면 그 아래로
  for (const id of ["announce", "soft-notice", "toast"]) {
    const ann = $(id);
    if (!ann) continue;
    setPx(ann, "top", null);
    if (!shown(ann) || !topStack.length) continue;
    const r = ann.getBoundingClientRect();
    if (r.top >= top) continue;
    // 위치 기준점(위 끝 · 가운데)에 따라 같은 만큼 내림
    const base = parseFloat(getComputedStyle(ann).top) || 0;
    setPx(ann, "top", base + (top - r.top));
  }
  // 잠깐 뜨는 알림도 제단 체력 막대가 피하도록 위쪽 상자에 넣음
  for (const id of ["announce", "soft-notice"]) {
    const ann = $(id);
    if (shown(ann) && topStack.length) topStack.push(ann.getBoundingClientRect());
  }
  return top - 6;
}

/**
 * 40단계: 폰 · 아이패드 (body.touch)
 * - 위쪽: 한 줄 정보(#hud-mini) · 상태 줄(#hp) · 오른쪽 위 아이콘(#corner-icons) · 미니맵 자리는 CSS
 * - 상태 줄 바로 아래 작은 줄로 물약 · 어둠 · 능력 · 튜토리얼 · 펫 표시를 차례로 (미니맵과 같은 높이면 그 왼쪽까지)
 *   왼쪽 💬·😊 줄까지 내려오면 그 칸은 접어 둠
 * - 빠른 칸 · 💬 · 😊 · 버튼 묶음은 CSS 자리 그대로 (예전 단계에서 넣은 인라인 위치는 지움)
 */
/**
 * 40-2단계: 폰 화면 배치 배율 (--hud-k) — 설정의 UI 크기를 따라가되,
 * 크게 했을 때 화면에 다 들어가지 않으면(서로 겹치거나 화면 밖) 들어갈 때까지 조금씩 줄임 (기본 크기 1 아래로는 안 줄임)
 */
let fitKey = "";
let hudK = 1;
/** 누르는 버튼(부채꼴 · 💬😊 · 빠른 칸 · 조이스틱)은 이보다 작아지지 않음 → 44px 칸이 36px 아래로 안 내려감 */
const TAP_MIN_K = 36 / 44;
const tapK = (k: number) => Math.max(k, TAP_MIN_K);
/** 지금 누르는 버튼 배율 (조이스틱이 씀) */
export function currentTapK() {
  return tapK(hudK);
}
function setHudK(k: number) {
  const v = String(Math.round(k * 1000) / 1000);
  if (cssVars.get("--hud-k") === v) return;
  setVar("--hud-k", v);
  setVar("--tap-k", String(Math.round(tapK(k) * 1000) / 1000));
  window.dispatchEvent(new Event("hud-k"));
}
function hudCrowded(k: number) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const rects: DOMRect[] = [];
  for (const id of ["hud-mini", "hp", "corner-icons", "minimap", "quickbar", "btn-chat", "btn-emote", "btn-action", "btn-skill", "btn-dash", "btn-interact", "btn-skill2", "btn-ult", "btn-build"]) {
    const el = $(id);
    if (!shown(el) || (id === "minimap" && el.classList.contains("big"))) continue;
    const r = el.getBoundingClientRect();
    // 미니맵은 자리가 모자라면 작아지기만 하니, 너무 작아져도 "안 들어감"
    if (id === "minimap" && r.width < 80) return true;
    if (r.width < 1 || r.height < 1) continue;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) return true;
    rects.push(r);
  }
  // 조이스틱 자리 (VirtualJoystick: 가장자리 22 + 반지름 50, 누르는 버튼 배율)
  const t = tapK(k);
  const R = 50 * t;
  const c = { x: 22 * t + R, y: H - 22 * t - R };
  rects.push(new DOMRect(c.x - R, c.y - R, 2 * R, 2 * R));
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) if (overlaps(rects[i], rects[j], 0)) return true;
  return false;
}
const FAN_IDS = ["btn-action", "btn-skill", "btn-dash", "btn-interact", "btn-skill2", "btn-ult", "btn-build"];
/** 빠른 칸이 오른쪽 아래 부채꼴 버튼에 닿으면 (UI 를 크게 했을 때) 부채꼴 위로 올림 */
function placeQuickbar() {
  const quick = $("quickbar");
  if (!quick) return;
  setPx(quick, "left", null);
  setPx(quick, "bottom", null);
  if (quick.style.transform) quick.style.transform = "";
  if (!shown(quick)) return;
  const q = quick.getBoundingClientRect();
  let fanTop = Infinity;
  let hit = false;
  for (const id of FAN_IDS) {
    const el = $(id);
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1) continue;
    fanTop = Math.min(fanTop, r.top);
    if (overlaps(q, r, 2)) hit = true;
  }
  if (hit && fanTop < Infinity) setPx(quick, "bottom", window.innerHeight - fanTop + 6);
}
function fitHudScale() {
  const want = hudScale();
  const key = `${want}|${window.innerWidth}x${window.innerHeight}`;
  if (key !== fitKey) {
    fitKey = key;
    hudK = want;
    setHudK(hudK);
  }
  placeQuickbar();
  const floor = Math.min(want, 1);
  if (hudK <= floor + 0.001 || !hudCrowded(hudK)) return;
  // 들어가는 가장 큰 배율을 반으로 나눠 찾기 (floor 는 늘 들어간다고 봄)
  const tryK = (k: number) => {
    setHudK(k);
    placeQuickbar();
    return !hudCrowded(k);
  };
  let lo = floor;
  let hi = hudK;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    if (tryK(mid)) lo = mid;
    else hi = mid;
  }
  hudK = Math.floor(lo * 100) / 100;
  tryK(hudK);
}

function phoneLayout() {
  fitHudScale();
  const hp = $("hp");
  const mini = $("hud-mini");
  const corner = $("corner-icons");
  const mm = $("minimap");
  const h = window.innerHeight;
  const w = window.innerWidth;
  let topBottom = 0;
  for (const el of [mini, hp, corner]) if (shown(el)) topBottom = Math.max(topBottom, el.getBoundingClientRect().bottom);
  setVar("--hud-bottom", `${Math.round(topBottom || 70)}px`);
  const mmR = shown(mm) && !mm.classList.contains("big") ? mm.getBoundingClientRect() : null;
  if (mmR) setVar("--minimap-bottom", `${Math.round(mmR.bottom)}px`);

  const quick = $("quickbar");
  const chat = $("chat");
  const emote = $("btn-emote");
  const chatBtn = $("btn-chat");
  for (const el of [emote, chatBtn]) {
    if (!el) continue;
    setPx(el, "left", null);
    setPx(el, "bottom", null);
    el.classList.remove("layout-hidden");
  }
  quick?.classList.remove("layout-hidden");
  if (chat && !chat.classList.contains("typing")) {
    setPx(chat, "left", null);
    setPx(chat, "bottom", null);
  }
  // 건설 바가 💬 · 😊 를 덮으면 건설하는 동안만 숨김 (바를 닫으면 다시 보임)
  const bb = $("build-bar");
  const br = shown(bb) ? bb.getBoundingClientRect() : null;
  for (const el of [emote, chatBtn]) {
    if (!el || !br) continue;
    const r = el.getBoundingClientRect();
    if (r.left < br.right && br.left < r.right && r.top < br.bottom && br.top < r.bottom) el.classList.add("layout-hidden");
  }
  // 왼쪽 💬 줄 위 끝 (여기까지 내려오면 접기)
  let limit = h - 8;
  for (const el of [chatBtn, emote, quick]) if (shown(el)) limit = Math.min(limit, el.getBoundingClientRect().top - 6);
  // 오른쪽 위 아이콘 묶음과 같은 높이면 그 왼쪽까지만
  const cr = shown(corner) ? corner.getBoundingClientRect() : null;

  // 67단계: 보스 줄 · 제단 알림은 위쪽 묶음 바로 아래 가운데 → 왼쪽 작은 줄들은 그 아래부터
  topHud = new DOMRect(0, 0, w, topBottom || 70);
  const stackBottom = placeTopCenter(topBottom || 70);
  placeSwapButton();
  placeAdminButton();
  let top = Math.max(shown(hp) ? hp.getBoundingClientRect().bottom : topBottom, stackBottom) + 4;
  for (const id of ["potion-row", "dark-row", "perk-row", "pet-badge"]) {
    const el = $(id);
    if (!el) continue;
    el.classList.remove("squeezed");
    if (!shown(el)) continue;
    if (el.style.bottom !== "auto") el.style.bottom = "auto";
    setPx(el, "top", top);
    setPx(el, "left", 6);
    let right = w - 6;
    if (mmR && top < mmR.bottom + 4) right = Math.min(right, mmR.left - 8);
    if (cr && top < cr.bottom + 4) right = Math.min(right, cr.left - 8);
    const k = 1;
    const maxW = (right - 6) / k;
    const want = `${Math.max(120, Math.round(maxW))}px`;
    if (el.style.boxSizing !== "border-box") el.style.boxSizing = "border-box";
    if (el.style.maxWidth !== want) el.style.maxWidth = want;
    const r = el.getBoundingClientRect();
    if (r.bottom > limit) {
      el.classList.add("squeezed");
      continue;
    }
    top = r.bottom + 4;
  }
  // 69단계: 폰은 왼쪽 줄이 빽빽해서 "지금 할 일" 은 위 정보창(보스 줄 · 제단 알림) 바로 아래 가운데
  let topEnd = stackBottom;
  const todo = $("todo-line");
  todo?.classList.remove("squeezed");
  if (shown(todo)) {
    const k = Math.max(0.3, parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ui-scale")) || 1);
    let left = 8;
    let right = w - 8;
    if (shown(hp)) left = Math.max(left, Math.min(w / 2 - 120, hp.getBoundingClientRect().right + 8));
    if (mmR) right = Math.min(right, mmR.left - 8);
    if (cr) right = Math.min(right, cr.left - 8);
    const half = Math.min(w / 2 - left, right - w / 2);
    const mw = `${Math.max(160, Math.floor((half * 2) / k))}px`;
    if (todo.style.maxWidth !== mw) todo.style.maxWidth = mw;
    if (todo.style.bottom !== "auto") todo.style.bottom = "auto";
    setPx(todo, "top", stackBottom + 4);
    const tw = todo.getBoundingClientRect().width;
    setPx(todo, "left", w / 2 - tw / 2);
    // 보스 줄 · 제단 알림이 길게 쌓여 버튼 자리까지 내려가면 접음 (그 사이엔 안 보여도 괜찮음)
    const tr = todo.getBoundingClientRect();
    const clash = ["btn-swap-class", "admin-btn", "btn-chat", "btn-emote", "quickbar", ...FAN_IDS].some((id) => {
      const o = $(id);
      return shown(o) && !o.closest("[hidden]") && overlaps(tr, o.getBoundingClientRect(), 2);
    });
    if (clash || tr.bottom > h * 0.45) todo.classList.add("squeezed");
    else topEnd = tr.bottom;
  }
  placeTutorial(topEnd);
}

/**
 * 69단계: 초보자 안내 말풍선 — 화면 아래 가운데. 빠른 칸 · 설명 줄 · 버튼 · 조이스틱과 겹치면 그 위로 올리고,
 * 옆의 것과 겹치면 폭을 줄임 (260px 아래로 줄어야 하면 한 칸 위로). 화면 가운데(45%)보다 위로 가야 하면
 * 위 정보창(보스 줄 · 제단 알림 포함) 바로 아래 가운데로.
 */
function placeTutorial(topEnd: number) {
  const el = $("tutorial");
  if (!shown(el)) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const cx = w / 2;
  const k = Math.max(0.3, parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ui-scale")) || 1);
  const ids = ["quickbar", "help", "cmd-card", "btn-emote", "btn-chat", "chat", "perk-row", "pet-badge", "btn-swap-class", "admin-btn", "party-list", "btn-menu", "boss-bar", ...FAN_IDS];
  const obs: DOMRect[] = [];
  for (const id of ids) {
    const o = $(id);
    if (!shown(o) || o.closest("[hidden]")) continue;
    const r = o.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    let x0 = r.left;
    let x1 = r.right;
    let y1 = r.bottom;
    const lbl = o.querySelector(":scope > small");
    if (lbl && lbl.textContent?.trim()) {
      const q = lbl.getBoundingClientRect();
      x0 = Math.min(x0, q.left);
      x1 = Math.max(x1, q.right);
      y1 = Math.max(y1, q.bottom);
    }
    obs.push(new DOMRect(x0, r.top, x1 - x0, y1 - r.top));
  }
  if (document.body.classList.contains("touch")) {
    const tk = parseFloat(getComputedStyle(document.body).getPropertyValue("--tap-k")) || 1;
    const size = (22 + 2 * (50 + 46)) * tk;
    obs.push(new DOMRect(0, h - size, size, size));
  }
  // CSS 기본 폭(줄이기 전)으로 잰 높이
  if (el.style.maxWidth) el.style.maxWidth = "";
  const want = Math.min(460 * k, w - 24);
  const hgt = el.getBoundingClientRect().height + 8 * k; // 폭이 줄면 한 줄 늘 수 있어 넉넉히
  let bottomY = h - 8;
  for (let i = 0; i < 12; i++) {
    const topY = bottomY - hgt;
    if (topY < h * 0.45) break;
    const band = obs.filter((o) => o.top < bottomY + 4 && o.bottom > topY - 4);
    const mid = band.filter((o) => o.left < cx + 130 && o.right > cx - 130);
    if (mid.length) {
      bottomY = Math.min(...mid.map((o) => o.top)) - 6;
      continue;
    }
    let half = want / 2;
    for (const o of band) half = Math.min(half, o.left >= cx ? o.left - cx - 8 : cx - o.right - 8);
    if (half * 2 < 260) {
      bottomY = Math.min(...band.map((o) => o.top)) - 6;
      continue;
    }
    if (el.style.top !== "auto") el.style.top = "auto";
    setPx(el, "bottom", h - bottomY);
    const mw = `${Math.floor((half * 2) / k)}px`;
    if (el.style.maxWidth !== mw) el.style.maxWidth = mw;
    el.classList.remove("at-top");
    return;
  }
  // 아래에 자리가 없음 → 위 정보창 아래 가운데
  el.classList.add("at-top");
  if (el.style.bottom !== "auto") el.style.bottom = "auto";
  setPx(el, "top", topEnd + 6);
  const mw = `${Math.floor(Math.min(want, w - 24) / k)}px`;
  if (el.style.maxWidth !== mw) el.style.maxWidth = mw;
}

/**
 * 67단계: 폰 · 아이패드 가로 — [직업 바꾸기] 가 부채꼴 버튼(특히 큰 궁극기)에 깔리면 궁극기 왼쪽으로 옮김.
 * 아래 작은 글자("직업 바꾸기")까지 겹치지 않게 봄.
 */
function placeSwapButton() {
  const swap = $("btn-swap-class");
  if (!swap) return;
  setPx(swap, "right", null);
  setPx(swap, "bottom", null);
  if (!shown(swap)) return;
  const box = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const lbl = el.querySelector("small");
    if (!lbl || !lbl.textContent?.trim()) return r;
    const q = lbl.getBoundingClientRect();
    const x0 = Math.min(r.left, q.left);
    return new DOMRect(x0, r.top, Math.max(r.right, q.right) - x0, Math.max(r.bottom, q.bottom) - r.top);
  };
  const fans: DOMRect[] = [];
  for (const id of FAN_IDS) {
    const el = $(id);
    if (!shown(el)) continue;
    const r = box(el);
    if (r.width > 1) fans.push(r);
  }
  const hit = (r: DOMRect) => fans.some((f) => overlaps(r, f, 2));
  if (!hit(box(swap))) return;
  const ult = $("btn-ult");
  if (!shown(ult)) return;
  const u = ult.getBoundingClientRect();
  const sr = swap.getBoundingClientRect();
  const W = window.innerWidth;
  const H = window.innerHeight;
  // 궁극기 왼쪽 같은 높이 → 안 되면 조금 위 · 아래로
  for (const dy of [0, -sr.height * 0.6, sr.height * 0.6]) {
    setPx(swap, "right", W - u.left + 12);
    setPx(swap, "bottom", H - (u.top + u.height / 2 + sr.height / 2) - dy);
    if (!hit(box(swap))) return;
  }
}

/**
 * 67단계: 🛠 운영자 버튼(왼쪽 가장자리 · 높이 44%)이 💬 · 😊 · 빠른 칸 · 왼쪽 작은 줄과 겹치면 빈 높이로 옮김.
 * 위 → 아래로 8px 씩 내려 보며 처음 빈 곳 (없으면 원래 자리).
 */
function placeAdminButton() {
  const btn = $("admin-btn");
  if (!btn) return;
  setPx(btn, "top", null);
  if (!shown(btn)) return;
  const others: DOMRect[] = [];
  for (const id of ["btn-chat", "btn-emote", "quickbar", "hp", "hud", "hud-mini", "potion-row", "dark-row", "perk-row", "pet-badge", "tutorial", "todo-line", "chat"]) {
    const el = $(id);
    if (shown(el)) others.push(el.getBoundingClientRect());
  }
  // 폰 · 아이패드: 왼쪽 아래 조이스틱 자리 (그림이라 DOM 상자가 없음 · VirtualJoystick 의 잡는 반경 기준)
  if (document.body.classList.contains("touch")) {
    const k = parseFloat(getComputedStyle(document.body).getPropertyValue("--tap-k")) || 1;
    const size = (22 + 2 * (50 + 46)) * k;
    others.push(new DOMRect(0, window.innerHeight - size, size, size));
  }
  const r0 = btn.getBoundingClientRect();
  const hit = (top: number) => others.some((o) => overlaps(new DOMRect(r0.left, top, r0.width, r0.height), o, 2));
  if (!hit(r0.top)) return;
  const h = window.innerHeight;
  let best: number | null = null;
  for (let top = 8; top + r0.height < h - 8; top += 8) {
    if (hit(top)) continue;
    if (best === null || Math.abs(top - r0.top) < Math.abs(best - r0.top)) best = top;
  }
  if (best !== null) setPx(btn, "top", best);
}

/**
 * 67단계: 히든 보스 체력 줄을 화면 아래 가운데에 — 빠른 칸 · 설명 줄 · 명령 버튼판 · 부채꼴 버튼 · 조이스틱과 안 겹치게.
 * 가운데를 막는 것이 있으면 그 위로, 옆의 것과 겹치면 양쪽을 똑같이 줄임 (240px 아래로 줄어야 하면 한 칸 위로).
 * 화면 가운데(55%)보다 위로 올라가야 하면 포기 (false → 원래대로 위 정보창 아래)
 */
function placeBottomBar(el: HTMLElement): boolean {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const cx = w / 2;
  const obs: DOMRect[] = [];
  const ids = ["quickbar", "help", "cmd-card", "btn-emote", "btn-chat", "chat", "perk-row", "pet-badge", "potion-row", "dark-row", "tutorial", "btn-swap-class", "admin-btn", "party-list", ...FAN_IDS];
  for (const id of ids) {
    const o = $(id);
    if (!shown(o)) continue;
    const r = o.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    let x0 = r.left;
    let x1 = r.right;
    let y1 = r.bottom;
    const lbl = o.querySelector(":scope > small");
    if (lbl && lbl.textContent?.trim()) {
      const q = lbl.getBoundingClientRect();
      x0 = Math.min(x0, q.left);
      x1 = Math.max(x1, q.right);
      y1 = Math.max(y1, q.bottom);
    }
    obs.push(new DOMRect(x0, r.top, x1 - x0, y1 - r.top));
  }
  if (document.body.classList.contains("touch")) {
    const k = parseFloat(getComputedStyle(document.body).getPropertyValue("--tap-k")) || 1;
    const size = (22 + 2 * (50 + 46)) * k;
    obs.push(new DOMRect(0, h - size, size, size));
  }
  const r0 = el.getBoundingClientRect();
  const hgt = r0.height;
  const want = r0.width;
  let bottomY = h - 8;
  for (let i = 0; i < 10; i++) {
    const topY = bottomY - hgt;
    if (topY < h * 0.55) return false;
    const band = obs.filter((o) => o.top < bottomY + 4 && o.bottom > topY - 4);
    const mid = band.filter((o) => o.left < cx + 120 && o.right > cx - 120);
    if (mid.length) {
      bottomY = Math.min(...mid.map((o) => o.top)) - 6;
      continue;
    }
    let half = want / 2;
    for (const o of band) half = Math.min(half, o.left >= cx ? o.left - cx - 8 : cx - o.right - 8);
    if (half * 2 < 240) {
      bottomY = Math.min(...band.map((o) => o.top)) - 6;
      continue;
    }
    setPx(el, "top", topY);
    if (half * 2 < want - 1) setPx(el, "width", half * 2);
    // 처음 한 번 뜨는 안내(화면 아래)는 그 위로
    const hint = $("sky-hint");
    if (hint) hint.style.bottom = `${Math.round(h - topY + 8)}px`;
    return true;
  }
  return false;
}
