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

function setPx(el: HTMLElement, prop: "top" | "bottom" | "left", v: number | null) {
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
    for (const id of ["potion-row", "dark-row"]) {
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
  const tut = $("tutorial");
  const h = window.innerHeight;
  // PC: 빠른 칸은 아래 설명 줄 위
  if (quick) {
    quick.style.transform = "";
    setPx(quick, "left", null);
    setPx(quick, "bottom", shown(help) ? h - help.getBoundingClientRect().top + 6 : 14);
  }
  for (const el of [tut, perk, pet]) {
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
  for (const id of ["hud-mini", "hp", "corner-icons", "minimap", "quickbar", "btn-chat", "btn-emote", "btn-action", "btn-skill", "btn-dash", "btn-interact", "btn-skill2", "btn-skill3", "btn-skill4", "btn-build"]) {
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
const FAN_IDS = ["btn-action", "btn-skill", "btn-dash", "btn-interact", "btn-skill2", "btn-skill3", "btn-skill4", "btn-build"];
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

  let top = (shown(hp) ? hp.getBoundingClientRect().bottom : topBottom) + 4;
  for (const id of ["potion-row", "dark-row", "perk-row", "tutorial", "pet-badge"]) {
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
    // 43-2단계: 튜토리얼은 --ui-scale 로 줄여 그리니, 남는 자리(화면 px)를 줄이기 전 px 로 바꿔야 그만큼 넓게 씀
    const k = id === "tutorial" ? Math.max(0.3, parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ui-scale")) || 1) : 1;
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
}
