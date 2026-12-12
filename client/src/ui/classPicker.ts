import { getStateCallbacks, Room } from "colyseus.js";
import { CLASS_IDS, CLASS_LEVEL_BONUS, CLASSES, ClassId, DEFAULT_CLASS, isClassId } from "../../../shared/src/constants";
import { showToast } from "./hud";

const KEY = "coop-survival.class";
const $id = (id: string) => document.getElementById(id)!;

/** 지난번에 고른 직업 (접속할 때 기본값으로 보냄) */
export function lastClass(): ClassId {
  try {
    const v = window.localStorage.getItem(KEY);
    return isClassId(v) ? v : DEFAULT_CLASS;
  } catch {
    return DEFAULT_CLASS;
  }
}

function remember(cls: ClassId) {
  try {
    window.localStorage.setItem(KEY, cls);
  } catch {
    // 저장 못 해도 게임에는 지장 없음
  }
}

/**
 * 직업 선택.
 * - 접속 직후: 카드 4장 모달 (고를 때까지 표시)
 * - 게임 오버 화면: "다음 판 직업" 버튼 줄
 */
export function setupClassPicker(room: Room) {
  const $ = getStateCallbacks(room);
  const modal = $id("class-modal");
  const cards = $id("class-cards");
  const row = $id("gameover-class");

  const choose = (cls: ClassId) => {
    remember(cls);
    room.send("chooseClass", { cls });
  };

  const preselect = lastClass();
  for (const id of CLASS_IDS) {
    const def = CLASSES[id];
    const card = document.createElement("button");
    card.type = "button";
    card.className = "class-card";
    card.dataset.cls = id;
    card.classList.toggle("selected", id === preselect);
    const add = (cls: string, text: string) => {
      const el = document.createElement("span");
      el.className = cls;
      el.textContent = text;
      card.append(el);
    };
    add("c-icon", def.icon);
    add("c-name", def.name);
    add("c-desc", def.description);
    add("c-skill", `${def.skill.icon} ${def.skill.name} (${def.skill.cooldownMs / 1000}초): ${def.skill.description}`);
    add("c-level", `⬆️ 레벨업마다 ${CLASS_LEVEL_BONUS[id].text}`);
    card.addEventListener("click", () => choose(id));
    cards.append(card);
  }

  const label = document.createElement("span");
  label.textContent = "다음 판 직업:";
  row.append(label);
  const rowButtons = new Map<ClassId, HTMLButtonElement>();
  for (const id of CLASS_IDS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.cls = id;
    btn.textContent = `${CLASSES[id].icon} ${CLASSES[id].name}`;
    btn.title = CLASSES[id].description;
    btn.addEventListener("click", () => choose(id));
    row.append(btn);
    rowButtons.set(id, btn);
  }

  $(room.state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId !== room.sessionId) return;
    $(player).listen("picking", (picking: boolean) => {
      modal.hidden = !picking;
    });
    $(player).listen("cls", (cls: string, prev: string | undefined) => {
      rowButtons.forEach((btn, id) => btn.classList.toggle("selected", id === cls));
      if (prev !== undefined && isClassId(cls) && room.state.gameOver) showToast(`다음 판은 ${CLASSES[cls].icon} ${CLASSES[cls].name}!`);
    });
  });

  room.onMessage("classError", (e: { reason: string }) => showToast(e.reason));
}
