import { Room } from "colyseus.js";
import type { SaveMeta } from "../../../shared/src/save";
import { rememberSave } from "../progress/savedGames";
import { showAnnounce, showToast } from "./hud";

const $id = (id: string) => document.getElementById(id)!;

/**
 * 10단계: 판 저장 알림 · "저장하고 나가기" · 이어하기 안내.
 * 서버가 아침마다 자동 저장하면 "saved" 가 오고, 이어하기 목록(브라우저)에 기억해 둔다.
 */
export function setupSaveUi(room: Room) {
  const saveBtn = $id("pause-save") as HTMLButtonElement;
  const label = saveBtn.textContent ?? "";

  room.onMessage("saved", (m: SaveMeta & { reason: string }) => {
    rememberSave({ code: m.code, day: m.day, savedAt: m.savedAt, players: m.players, cores: m.cores, mode: m.mode, villageName: m.villageName });
    if (m.reason === "dawn") showToast(`💾 자동 저장됨 (${m.day}일차 아침)`, 2200);
  });

  room.onMessage("resumed", (e: { day: number }) => {
    showAnnounce("💾 이어하기", `${e.day}일차 아침부터 다시 시작해요 · 직업과 능력을 되찾았어요`);
  });

  room.onMessage("saveError", (e: { reason: string }) => {
    showToast(`⚠️ ${e.reason}`, 3000);
    saveBtn.disabled = false;
    saveBtn.textContent = label;
  });

  saveBtn.addEventListener("click", () => {
    saveBtn.disabled = true;
    saveBtn.textContent = "💾 저장 중…";
    room.send("saveAndExit");
  });

  // 20단계: 저장하지 않고 타이틀로 (두 번 눌러 확인)
  ($id("set-exit") as HTMLButtonElement).hidden = false;
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-exit-title]")) {
    const text = b.textContent ?? "";
    let armed = 0;
    b.addEventListener("click", async () => {
      if (!armed) {
        b.textContent = "한 번 더 누르면 나가요 (저장 안 함)";
        armed = window.setTimeout(() => {
          armed = 0;
          b.textContent = text;
        }, 3000);
        return;
      }
      window.clearTimeout(armed);
      b.disabled = true;
      await room.leave(true).catch(() => undefined);
      window.location.assign(window.location.pathname);
    });
  }

  room.onMessage("savedExit", async (e: { code: string; day: number }) => {
    saveBtn.textContent = "💾 저장 완료!";
    showToast(`💾 저장했어요 (${e.code} · ${e.day}일차). 타이틀의 "이어하기" 에서 다시 할 수 있어요`, 3000);
    await room.leave(true).catch(() => undefined);
    // 타이틀로 (방 코드 없이 → 이어하기 목록이 보임)
    window.setTimeout(() => window.location.assign(window.location.pathname), 600);
  });
}
