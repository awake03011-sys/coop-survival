import { getStateCallbacks, Room } from "colyseus.js";
import { MAX_PLAYERS } from "../../../shared/src/constants";

export function setupHud(room: Room) {
  const hud = document.getElementById("hud")!;
  const codeEl = document.getElementById("room-code")!;
  const countEl = document.getElementById("player-count")!;
  const copyBtn = document.getElementById("copy-link") as HTMLButtonElement;
  const woodEl = document.getElementById("stock-wood")!;
  const stoneEl = document.getElementById("stock-stone")!;

  hud.hidden = false;
  codeEl.textContent = room.roomId;

  const $ = getStateCallbacks(room);
  const updateCount = () => (countEl.textContent = `${room.state.players.size}/${MAX_PLAYERS}`);
  $(room.state).players.onAdd(updateCount);
  $(room.state).players.onRemove(updateCount);
  updateCount();

  $(room.state).listen("wood", (v: number, prev: number) => setStock(woodEl, v, prev));
  $(room.state).listen("stone", (v: number, prev: number) => setStock(stoneEl, v, prev));

  copyBtn.addEventListener("click", async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${room.roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      flash(copyBtn, "복사됨!");
    } catch {
      window.prompt("이 링크를 친구에게 보내세요", url);
    }
  });
}

function setStock(el: HTMLElement, value: number, prev: number | undefined) {
  el.textContent = String(value);
  if (prev !== undefined && value > prev) {
    el.classList.remove("bump");
    void el.offsetWidth; // 애니메이션 재시작
    el.classList.add("bump");
  }
}

function flash(btn: HTMLButtonElement, text: string) {
  const original = btn.textContent;
  btn.textContent = text;
  setTimeout(() => (btn.textContent = original), 1200);
}

let toastTimer: number | undefined;
export function showToast(message: string) {
  const el = document.getElementById("toast")!;
  el.textContent = message;
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), 1500);
}
