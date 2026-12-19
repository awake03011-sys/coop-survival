import type { Room } from "colyseus.js";
import { RESOURCE_TYPE_IDS, RESOURCE_TYPES } from "../../../shared/src/constants";
import { isMenuOpen } from "./mainMenu";

/**
 * 40단계: 폰 · 아이패드(터치) 화면 정리 — PC 는 그대로.
 * - 위쪽 정보창은 평소 한 줄(#hud-mini): ☀️ 날짜·시간 · 👑 끝판왕까지 · 나무 · 돌 · 식량 · 지금 가장 부족한 자원
 *   누르면 전체 정보(#hud)가 펼쳐지고, 다시 누르거나 3초 뒤 접힘
 * - 방 코드 · 초대 링크 복사 · 준비 버튼은 직업 선택(대기) 화면과 메뉴 안에서만 (#room-strip)
 * - 일시정지 · 모자 · 설정 · 메뉴 버튼은 오른쪽 위 작은 아이콘 묶음(#corner-icons)
 */

const OPEN_MS = 3000;
/** 한 줄에 늘 보이는 자원 */
const MAIN_RES = ["wood", "stone", "food"] as const;

let started = false;
/** 방을 다시 들어가면 새 방 기준으로 (setInterval 은 하나만) */
let current: (() => void) | undefined;

export function isTouchUi() {
  return document.body.classList.contains("touch");
}

export function setupPhoneHud(room: Room) {
  if (!isTouchUi()) return;
  const $ = (id: string) => document.getElementById(id);
  const hud = $("hud")!;

  // ── 한 줄 정보 ──
  let mini = $("hud-mini") as HTMLButtonElement | null;
  if (!mini) {
    mini = document.createElement("button");
    mini.type = "button";
    mini.id = "hud-mini";
    mini.setAttribute("aria-label", "정보 펼치기");
    mini.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.append(mini);
  }
  let closeTimer = 0;
  const setOpen = (open: boolean) => {
    document.body.classList.toggle("hud-open", open);
    window.clearTimeout(closeTimer);
    if (open) closeTimer = window.setTimeout(() => setOpen(false), OPEN_MS);
  };
  mini.onclick = () => setOpen(!document.body.classList.contains("hud-open"));
  // 펼친 정보창을 눌러도 접힘
  hud.onclick = () => {
    if (isTouchUi() && document.body.classList.contains("hud-open")) setOpen(false);
  };
  setOpen(false);

  // ── 오른쪽 위 아이콘 묶음 ──
  let corner = $("corner-icons");
  if (!corner) {
    corner = document.createElement("div");
    corner.id = "corner-icons";
    corner.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.append(corner);
  }
  for (const id of ["btn-menu", "btn-pause", "btn-collection", "btn-settings"]) {
    const el = $(id);
    if (el && el.parentElement !== corner) corner.append(el);
  }

  // ── 방 코드 · 초대 링크 · 준비 (대기 화면 · 메뉴 안에서만) ──
  let strip = $("room-strip");
  if (!strip) {
    strip = document.createElement("div");
    strip.id = "room-strip";
    strip.innerHTML = `<span class="rs-code">방 코드 <b></b> <small></small></span><button type="button" class="rs-copy">🔗 초대 링크 복사</button><button type="button" class="rs-ready"></button>`;
    strip.addEventListener("pointerdown", (e) => e.stopPropagation());
    strip.querySelector(".rs-copy")!.addEventListener("click", () => ($("copy-link") as HTMLButtonElement | null)?.click());
    strip.querySelector(".rs-ready")!.addEventListener("click", () => ($("btn-ready-night") as HTMLButtonElement | null)?.click());
  }
  const stripEl = strip;

  const icon = (id: string) => RESOURCE_TYPES[id as keyof typeof RESOURCE_TYPES]?.icon ?? "";
  let lastKey = "";
  const render = () => {
    if (!isTouchUi()) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = room.state as any;
    const phase = `${$("phase-label")?.textContent ?? ""} ${$("phase-time")?.textContent ?? ""}`.trim();
    const fin = $("final-days");
    const finTxt = fin && !fin.hidden ? (fin.textContent ?? "").replace("끝판왕까지 ", "") : "";
    // 지금 가장 부족한 자원: 나무·돌·식량 말고, 보이는 자원 중 가장 적은 것
    let low = "";
    let lowN = Infinity;
    for (const id of RESOURCE_TYPE_IDS) {
      if ((MAIN_RES as readonly string[]).includes(id)) continue;
      const def = RESOURCE_TYPES[id];
      const n = Number(s[id] ?? 0);
      if (def.hideWhenZero && n <= 0) continue;
      if (n < lowN) {
        lowN = n;
        low = id;
      }
    }
    const res = [...MAIN_RES, ...(low ? [low] : [])].map((id) => `<span class="hm-res" data-res="${id}">${icon(id)}<b>${Number(s[id] ?? 0)}</b></span>`).join("");
    // 68단계: 제단 체력 (맞으면 잠깐 노랗게 — 위쪽 정보 줄의 제단 표시를 따라감)
    const ab = $("altar-badge");
    const altar = ab && !ab.hidden ? `<span class="hm-altar${ab.classList.contains("hit") ? " hit" : ""}${ab.classList.contains("low") ? " low" : ""}">🔮${ab.querySelector("b")?.textContent ?? ""}</span>` : "";
    const key = `${phase}|${finTxt}|${res}|${altar}`;
    if (key !== lastKey) {
      lastKey = key;
      mini!.innerHTML = `<span class="hm-phase">${phase}</span>${finTxt ? `<span class="hm-final">${finTxt}</span>` : ""}${altar}${res}<span class="hm-more">▾</span>`;
    }
    // 방 코드 줄: 메뉴가 열려 있으면 메뉴 탭 줄 위, 직업 고르는 중이면 직업 창 안, 아니면 숨김
    const me = s.players?.get(room.sessionId);
    const tabs = $("menu-tabs");
    const card = document.querySelector("#class-modal .modal-card");
    const classOpen = !$("class-modal")?.hidden;
    const host = isMenuOpen() && tabs && !tabs.hidden ? tabs : classOpen && me?.picking && card ? card : null;
    // 40-2단계: 메뉴에서는 탭 줄 끝(✕ 앞)에 작게 · 직업 창에서는 맨 위
    if (host && stripEl.parentElement !== host) {
      const close = host === tabs ? host.querySelector(".menu-close") : null;
      if (close) host.insertBefore(stripEl, close);
      else host.prepend(stripEl);
    }
    if (!host && stripEl.parentElement) stripEl.remove();
    if (host) {
      stripEl.querySelector(".rs-code b")!.textContent = room.roomId;
      stripEl.querySelector(".rs-code small")!.textContent = $("player-count")?.textContent ?? "";
      const ready = $("btn-ready-night") as HTMLButtonElement | null;
      const rb = stripEl.querySelector(".rs-ready") as HTMLButtonElement;
      rb.hidden = !ready || ready.hidden;
      if (ready && !ready.hidden) {
        rb.textContent = ready.textContent ?? "";
        rb.className = `rs-ready ${ready.className}`;
      }
    }
  };
  current = render;
  render();
  if (!started) {
    started = true;
    window.setInterval(() => current?.(), 250);
  }
}
