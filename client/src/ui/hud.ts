import { Room } from "colyseus.js";

export function setupHud(room: Room) {
  const hud = document.getElementById("hud")!;
  const codeEl = document.getElementById("room-code")!;
  const countEl = document.getElementById("player-count")!;
  const copyBtn = document.getElementById("copy-link") as HTMLButtonElement;

  hud.hidden = false;
  codeEl.textContent = room.roomId;

  const updateCount = () => {
    const n = room.state?.players?.size ?? 0;
    countEl.textContent = `${n}/4`;
  };
  room.onStateChange(updateCount);
  updateCount();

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

function flash(btn: HTMLButtonElement, text: string) {
  const original = btn.textContent;
  btn.textContent = text;
  setTimeout(() => (btn.textContent = original), 1200);
}
