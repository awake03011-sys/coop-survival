// 69단계: 수호자 보상 연출 — 금빛 상자가 열리며 장비 아이콘이 솟아오름 (빨강 없음 · 부드러운 화면이면 반짝임 없이 천천히)
import { Room } from "colyseus.js";
import { formatStock, GEAR_BASE_DEFS, RARITY_COLORS, RARITY_NAMES, SLOT_NAMES, slotOf, type GearBase, type Rarity } from "../../../shared/src/constants";
import type { GuardianGearEvent } from "../../../shared/src/messages";
import { isSoftScreen } from "../settings";
import { gearIconHtml } from "./gearPanel";
import { sfx } from "../audio/sfx";

const SHOW_MS = 4200;
const queue: GuardianGearEvent[] = [];
let box: HTMLDivElement | null = null;
let busy = false;
let hideTimer = 0;

function ensureBox() {
  if (box) return box;
  box = document.createElement("div");
  box.id = "gg-reward";
  box.hidden = true;
  box.setAttribute("role", "status");
  document.body.appendChild(box);
  box.addEventListener("click", () => close());
  return box;
}

function close() {
  if (!box) return;
  window.clearTimeout(hideTimer);
  box.hidden = true;
  box.classList.remove("open");
  busy = false;
  window.setTimeout(next, 200);
}

function next() {
  if (busy) return;
  const e = queue.shift();
  if (!e) return;
  busy = true;
  const el = ensureBox();
  const b = e.item.b as GearBase;
  const r = e.item.r as Rarity;
  const title = e.salvaged ? "이미 +5강! 재료로 바꿨어요" : e.enhanced ? `+${e.item.e}강 강화!` : "수호자의 선물";
  const sub = e.salvaged
    ? `${formatStock(e.salvage ?? {}, "+")} (팀 창고)`
    : `${RARITY_NAMES[r]} ${SLOT_NAMES[slotOf(b)]}${e.equipped ? " · 바로 장착했어요" : e.enhanced ? "" : " · 가방에 넣었어요"}`;
  el.innerHTML = `
    <div class="gg-stage">
      <div class="gg-rays"></div>
      <div class="gg-item">${gearIconHtml({ b, r }, true)}${e.item.e ? `<b class="gg-plus">+${e.item.e}</b>` : ""}</div>
      <div class="gg-chest"><div class="gg-lid"></div><div class="gg-body"><span class="gg-lock"></span></div></div>
    </div>
    <div class="gg-text">
      <small>${title}</small>
      <b style="color:${RARITY_COLORS[r]}">${e.name}</b>
      <span>${sub}</span>
    </div>`;
  el.title = GEAR_BASE_DEFS[b]?.name ?? "";
  el.classList.toggle("soft", isSoftScreen());
  el.classList.remove("open");
  el.hidden = false;
  // 다음 프레임에 열기 (CSS 전환이 보이게)
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => el.classList.add("open")));
  try {
    sfx.twinkle();
  } catch {
    // 소리 없어도 됨
  }
  hideTimer = window.setTimeout(close, SHOW_MS);
}

export function setupGuardianReward(room: Room) {
  room.onMessage("guardianGear", (e: GuardianGearEvent) => {
    queue.push(e);
    // 수호자를 잡았을 때는 "처치!" 안내가 먼저 보이게 조금 뒤에
    window.setTimeout(next, e.index >= 0 ? 1800 : 0);
  });
}

/** 운영자 · 테스트: 지금 보이나 */
export function guardianRewardShown(): boolean {
  return !!box && !box.hidden;
}
