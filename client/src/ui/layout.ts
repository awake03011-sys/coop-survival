/**
 * 20단계: 화면 겹침 정리 (PC·폰·아이패드 가로·세로)
 * - 미니맵: 위 HUD(자원·창고 숫자)·체력 줄과 겹치면 그 아래로
 * - 체력 줄: HUD 와 겹치면 그 아래로
 * - 왼쪽 아래: 능력(업그레이드 수치) → 펫 표시 → 이모티콘·채팅 순서로 아래에서 위로 쌓기
 * 화면 크기·HUD 높이가 바뀔 수 있어서 자주(0.3초) 다시 잰다. 바뀐 게 없으면 DOM 을 건드리지 않음.
 */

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
  window.setInterval(run, 300);
  run();
}

export function layout() {
  const touch = document.body.classList.contains("touch");
  const hud = $("hud");
  const hp = $("hp");
  const mm = $("minimap");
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
  const w = window.innerWidth;
  if (touch) {
    // 빠른 칸: 조이스틱(왼쪽 168px)과 버튼 묶음 사이에 들어가면 맨 아래, 아니면 💬·😊 줄 위
    const ctl = $("controls");
    const ctlLeft = shown(ctl) ? ctl.getBoundingClientRect().left : w;
    let chatBottom = 176;
    if (shown(quick)) {
      const qw = quick.getBoundingClientRect().width;
      const gapL = 168;
      const gapR = ctlLeft - 6;
      quick.style.transform = "none";
      if (gapR - gapL >= qw) {
        setPx(quick, "left", gapL + (gapR - gapL - qw) / 2);
        setPx(quick, "bottom", 8);
      } else {
        setPx(quick, "left", 12);
        setPx(quick, "bottom", 176 + 46);
        chatBottom = 176 + 46 + quick.getBoundingClientRect().height + 6;
      }
    }
    // 건설 바가 떠 있으면 💬·😊 줄은 그 위로
    const bb = $("build-bar");
    if (shown(bb)) {
      const br = bb.getBoundingClientRect();
      if (br.left < 100) chatBottom = Math.max(chatBottom, h - br.top + 6);
    }
    // 21단계: 가로 화면처럼 낮을 때 HUD 가 길어져 체력 줄이 💬·😊 줄과 겹치면 HUD 를 줄임 (인원·난이도 숨김)
    // 23단계: 줄인 HUD 를 잠깐 풀었다 다시 줄이는 깜빡임(스타일 재계산)은 크기가 바뀔 때만
    const sizeKey = `${w}x${h}:${chatBottom}`;
    const syncHud = () => setVar("--hud-bottom", `${Math.round(hud.getBoundingClientRect().bottom)}px`);
    if (sizeKey !== hudSizeKey || !hud.classList.contains("compact")) {
      hudSizeKey = sizeKey;
      hud.classList.remove("compact");
      syncHud();
      if (shown(hp) && hp.getBoundingClientRect().bottom + 4 > h - chatBottom - 38) {
        hud.classList.add("compact");
        syncHud();
      }
    } else syncHud();
    // 35단계: HUD 를 줄여도 체력 줄이 💬·😊 줄에 닿으면 (폰 가로처럼 아주 낮은 화면)
    // 그 줄을 맨 아래 조이스틱 오른쪽 빈 곳으로 내림 (빠른 칸이 그 오른쪽에 있을 때만)
    let rowLeft: number | null = null;
    let rowHidden = false;
    if (shown(hp) && hp.getBoundingClientRect().bottom + 4 > h - chatBottom - 38) {
      const qr = shown(quick) ? quick.getBoundingClientRect() : null;
      const ROW_L = 168, ROW_W = 2 * 44;
      // 건설 바가 그 자리를 덮으면 내리지 않음 (건설 바 위쪽 줄 그대로)
      const br = shown(bb) ? bb.getBoundingClientRect() : null;
      const barHit = !!br && br.left < ROW_L + ROW_W && br.right > ROW_L && br.bottom > h - 12 - 38 - 4;
      if (!barHit && (!qr || qr.left >= ROW_L + ROW_W || qr.bottom < h - 60)) {
        rowLeft = ROW_L;
        chatBottom = 12;
      } else if (barHit) {
        // 건설 바까지 떠서 둘 곳이 없으면 건설하는 동안만 💬·😊 버튼을 숨김 (바를 닫으면 다시 보임)
        rowHidden = true;
      }
    }
    // 폰: 위 왼쪽에 체력 → 튜토리얼 → 능력 → 펫 표시 순으로 쌓기
    //  - 오른쪽 미니맵과 같은 높이면 미니맵 왼쪽까지만 (넘치면 줄바꿈)
    //  - 아래 💬·😊 줄까지 내려오면 그 칸은 접어 둔다 (가로 화면처럼 좁을 때 · 펫은 메뉴의 펫 탭에서 볼 수 있음)
    const mmR = shown(mm) && !mm.classList.contains("big") ? mm.getBoundingClientRect() : null;
    const limit = h - chatBottom - 38 - 6;
    let top = shown(hp) ? hp.getBoundingClientRect().bottom + 6 : hudR.bottom + 6;
    for (const el of [tut, perk, pet]) {
      if (!el) continue;
      el.classList.remove("squeezed");
      if (!shown(el)) continue;
      setPx(el, "bottom", null);
      el.style.bottom = "auto";
      setPx(el, "top", top);
      const left = el.getBoundingClientRect().left;
      const maxW = mmR && top < mmR.bottom + 4 ? mmR.left - 8 - left : w - 12 - left;
      const want = `${Math.max(120, Math.round(maxW))}px`;
      if (el.style.boxSizing !== "border-box") el.style.boxSizing = "border-box";
      if (el.style.maxWidth !== want) el.style.maxWidth = want;
      const r = el.getBoundingClientRect();
      if (r.bottom > limit) {
        el.classList.add("squeezed");
        continue;
      }
      top = r.bottom + 6;
    }
    const chatBtn = $("btn-chat");
    if (chat && !chat.classList.contains("typing")) {
      setPx(chat, "bottom", rowLeft === null ? chatBottom : chatBottom + 46);
      setPx(chat, "left", rowLeft);
    }
    for (const el of [emote, chatBtn]) el?.classList.toggle("layout-hidden", rowHidden);
    if (emote) {
      setPx(emote, "bottom", chatBottom);
      setPx(emote, "left", rowLeft === null ? null : rowLeft + 44);
    }
    if (chatBtn) {
      setPx(chatBtn, "bottom", chatBottom);
      setPx(chatBtn, "left", rowLeft);
    }
    return;
  }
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
