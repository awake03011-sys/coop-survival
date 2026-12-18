import type { Room } from "colyseus.js";
import {
  isPetKind,
  moodHearts,
  PET_GROW,
  PET_MAX_LV,
  PET_STAGES,
  PET_YARD,
  petDisplayName,
  petLevelProgress,
  petStage,
  PETS,
  PetKind,
} from "../../../shared/src/constants";
import { showToast } from "./hud";
import { savedMyPetHidden, setMyPetHidden } from "../petHide";

/**
 * 19단계: 펫 창 — 내 펫을 누르거나(P · 펫 배지) 열기
 * - 이름 짓기 (머리 위에 작게), 레벨 · 경험치 막대 · 다음 단계, 능력 세기, 기분 하트, 쓰다듬기
 * - 모험 모드: 펫 마당에서 쉬는 펫 목록 + 펫 집 근처에서 "데리고 다니기"
 */

let panel: HTMLDivElement | undefined;
let room: Room | undefined;
let timer = 0;
let renderKey = "";
let nearHouse: () => boolean = () => false;

export function isPetPanelOpen() {
  return !!panel && !panel.hidden;
}

export function closePetPanel() {
  if (panel) panel.hidden = true;
  window.clearInterval(timer);
}

export function openPetPanel(r: Room, opts: { nearHouse?: () => boolean } = {}) {
  room = r;
  if (opts.nearHouse) nearHouse = opts.nearHouse;
  if (!panel) build();
  panel!.hidden = false;
  renderKey = "";
  render();
  window.clearInterval(timer);
  timer = window.setInterval(render, 300);
}

/** 펫 그림 (걷기 시트 첫 칸) */
export function petPicHtml(kind: string, lv: number, size = 48) {
  const stage = petStage(lv).id;
  const base = stage === "baby" ? kind : `${kind}_${stage}`;
  return `<span class="pet-pic" style="width:${size}px;height:${size}px;background-image:url(assets/sprites/pets/${base}_walk.png);background-size:${size * 4}px ${size}px"></span>`;
}

export function heartsHtml(mood: number) {
  const n = moodHearts(mood);
  return `<span class="pet-hearts" title="기분 ${mood}/100">${"❤️".repeat(n)}${"♡".repeat(5 - n)}</span>`;
}

function build() {
  panel = document.createElement("div");
  panel.id = "pet-panel";
  panel.hidden = true;
  panel.innerHTML = `
    <div class="pet-head"><b>🐾 내 펫</b><small>P · 펫을 눌러서 열기</small><button type="button" class="pet-hide" title="숨겨도 펫 능력은 그대로예요"></button><button type="button" class="pet-close" aria-label="닫기">✕</button></div>
    <div class="pet-main"></div>
    <div class="pet-yard"></div>`;
  document.body.appendChild(panel);
  panel.querySelector(".pet-close")!.addEventListener("click", closePetPanel);
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  panel.addEventListener("keydown", (e) => {
    e.stopPropagation(); // 이름을 쓰는 동안 게임 키가 눌리지 않게
    const t = e.target as HTMLElement;
    if (e.key === "Enter" && t.classList.contains("pet-name-input")) saveName();
    if (e.key === "Escape") closePetPanel();
  });
  panel.addEventListener("keyup", (e) => e.stopPropagation());
  panel.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest("button");
    if (!t || !room) return;
    if (t.classList.contains("pet-name-save")) saveName();
    else if (t.classList.contains("pet-pat")) room.send("petPat");
    else if (t.classList.contains("pet-hide")) {
      const on = !myPetHidden();
      setMyPetHidden(room, on);
      showToast(on ? "🙈 내 펫을 숨겼어요 (모두의 화면에서 안 보여요 · 능력은 그대로)" : "👀 내 펫이 다시 보여요");
      renderKey = "";
      window.setTimeout(render, 150);
    }
    else if (t.classList.contains("pet-rest")) room.send("petRest");
    else if (t.dataset.swap) {
      if (!nearHouse()) return showToast("🏠 펫 집 가까이에서 바꿀 수 있어요");
      room.send("petSwap", { key: t.dataset.swap });
    }
  });
}

/** 지금 내 펫이 숨겨져 있는지 (펫이 있으면 서버 값, 없으면 저장해 둔 값) */
function myPetHidden(): boolean {
  if (!room) return false;
  let hidden: boolean | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  room.state.pets?.forEach((p: any) => {
    if (p.owner === room!.sessionId && hidden === undefined) hidden = !!p.hidden;
  });
  return hidden ?? savedMyPetHidden() ?? false;
}

function saveName() {
  const input = panel?.querySelector<HTMLInputElement>(".pet-name-input");
  if (!input || !room) return;
  room.send("petName", { name: input.value });
  input.blur();
  showToast(input.value.trim() ? `🐾 이름을 "${input.value.trim()}"(으)로 지었어요` : "🐾 기본 이름으로 돌아갔어요");
}

function render() {
  if (!panel || !room || panel.hidden) return;
  const s = room.state;
  const me = room.sessionId;
  const pet = s.pets?.get(me);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const resting: { key: string; p: any }[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  s.pets?.forEach((p: any, key: string) => {
    if (p.owner === me && p.resting) resting.push({ key, p });
  });
  // 21단계: 생존 모드에서도 펫 집 · 펫 마당
  const adv = true;
  const near = adv && nearHouse();
  const hiddenNow = myPetHidden();
  const key = JSON.stringify([pet && [pet.kind, pet.xp, pet.name, pet.mood, pet.happy], resting.map((r) => [r.key, r.p.kind, r.p.xp, r.p.mood, r.p.name]), near, adv, hiddenNow]);
  if (key === renderKey) return;
  renderKey = key;
  // 44단계: 숨기기 / 보이기 버튼
  const hideBtn = panel.querySelector<HTMLButtonElement>(".pet-hide")!;
  hideBtn.textContent = hiddenNow ? "👀 보이기" : "🙈 숨기기";
  hideBtn.classList.toggle("on", hiddenNow);
  const main = panel.querySelector<HTMLDivElement>(".pet-main")!;
  const focused = document.activeElement?.classList.contains("pet-name-input");
  if (!pet || !isPetKind(pet.kind)) {
    main.innerHTML = `<p class="pet-empty">데리고 다니는 펫이 없어요.<br><small>밤 손님 가까이에서 G(상호작용)를 눌러 회복식이나 🍪 펫 쿠키를 주면 길들일 수 있어요.</small></p>`;
  } else if (!focused) {
    const kind = pet.kind as PetKind;
    const lv = pet.lv || 1;
    const st = petStage(lv);
    const prog = petLevelProgress(pet.xp);
    const next = PET_STAGES.find((d) => d.minLv > lv);
    main.innerHTML = `
      <div class="pet-card">
        ${petPicHtml(kind, lv, 72)}
        <div class="pet-info">
          <div class="pet-title"><b>${escapeHtml(petDisplayName(kind, lv, pet.name))}</b> <span class="lv">Lv${lv}${lv >= PET_MAX_LV ? " (최고)" : ""}</span></div>
          <div class="pet-sub">${st.name} ${PETS[kind].icon} · 능력 세기 ×${st.power}${pet.happy ? " · 🍪 신남" : ""}</div>
          <div class="pet-xp"><i style="width:${Math.round((prog.cur / prog.need) * 100)}%"></i><span>${lv >= PET_MAX_LV ? "다 자랐어요" : `경험치 ${prog.cur}/${prog.need}`}</span></div>
          <div class="pet-sub">${next ? `Lv${next.minLv}이 되면 ${next.name}이 돼요 (능력 ×${next.power})` : "어른이 됐어요!"}</div>
          <div class="pet-mood">기분 ${heartsHtml(pet.mood)}</div>
        </div>
      </div>
      <div class="pet-ability">${PETS[kind].icon} ${PETS[kind].ability}</div>
      <div class="pet-name-row">
        <input class="pet-name-input" maxlength="${PET_GROW.nameMax}" placeholder="${petDisplayName(kind, lv)}" value="${escapeHtml(pet.name)}" aria-label="펫 이름" />
        <button type="button" class="pet-name-save">이름 짓기</button>
        <button type="button" class="pet-pat">🤚 쓰다듬기</button>
      </div>
      ${adv ? `<button type="button" class="pet-rest" ${near ? "" : "disabled"}>🏡 펫 마당에서 쉬게 하기</button>` : ""}
      <small class="pet-tip">같이 싸우고 · 🍮 말랑 젤리를 먹이고 · 쓰다듬으면 자라요. 오래 안 놀아주면 기분이 내려가요.</small>`;
  }
  const yard = panel.querySelector<HTMLDivElement>(".pet-yard")!;
  if (!adv) {
    yard.innerHTML = "";
    return;
  }
  const total = resting.length + (pet ? 1 : 0);
  yard.innerHTML = `
    <div class="yard-head"><b>🏡 펫 마당</b> <small>${total}/${PET_YARD.maxPets}마리 · ${near ? "펫 집 근처: 바꿀 수 있어요" : "펫 집 가까이에서 데리고 다닐 펫을 바꿔요"}</small></div>
    ${
      resting.length === 0
        ? `<p class="pet-empty"><small>쉬는 펫이 없어요. 🏠 펫 집을 지으면 펫을 여러 마리 길들일 수 있어요.</small></p>`
        : `<div class="yard-list">${resting
            .map(({ key: k, p }) => {
              const kind = isPetKind(p.kind) ? p.kind : "pet_jelly";
              return `<div class="yard-row" data-key="${k}">${petPicHtml(kind, p.lv || 1, 40)}<div><b>${escapeHtml(petDisplayName(kind, p.lv || 1, p.name))}</b> <span class="lv">Lv${p.lv || 1}</span><br>${heartsHtml(p.mood)}</div><button type="button" data-swap="${k}" ${near ? "" : "disabled"}>데리고 다니기</button></div>`;
            })
            .join("")}</div>`
    }`;
}

function escapeHtml(s: string) {
  return (s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
