import { Room } from "colyseus.js";
import type { SaveMeta } from "../../../shared/src/save";
import { rememberSave } from "../progress/savedGames";
import { showAnnounce, showToast } from "./hud";
import { showTitle, TitleChoice } from "./title";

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
      goTitle(room);
    });
  }

  room.onMessage("savedExit", async (e: { code: string; day: number }) => {
    saveBtn.textContent = "💾 저장 완료!";
    showToast(`💾 저장했어요 (${e.code} · ${e.day}일차). 타이틀의 "이어하기" 에서 다시 할 수 있어요`, 3000);
    // 타이틀로 (방 코드 없이 → 이어하기 목록이 보임). 저장은 이미 끝났으니 바로.
    window.setTimeout(() => goTitle(room), 250);
  });
}

/**
 * 23단계: 타이틀로 "바로" 나가기.
 * 예전엔 서버가 나가기를 받아 줄 때까지 기다린 뒤(room.leave 의 응답) 페이지를 통째로 다시 불러서
 * (HTML·게임 코드 다시 받기) 폰 인터넷에서는 한참 걸렸다.
 * 이제는 나가기 신호만 보내 두고 기다리지 않고, 같은 페이지에서 곧장 타이틀을 띄운다.
 * 뒤처리(빈 방 정리·자동 저장)는 서버가 알아서. 타이틀에서 고른 다음에야 새로 불러오며 그 선택으로 바로 시작.
 */
let leaving = false;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let game: any;
/** 게임 (Phaser.Game) — 타이틀로 나갈 때 멈추려고 */
export function registerGame(g: unknown) {
  game = g;
}

const PENDING_KEY = "coop-survival.pendingChoice";

export function goTitle(room: Room) {
  if (leaving) return;
  leaving = true;
  // 1) 게임 화면을 바로 치우고 타이틀
  document.body.classList.add("at-title");
  document.body.classList.remove("adventure");
  for (const id of ["settings-modal", "pause-overlay", "controls-guide"]) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }
  window.history.replaceState(null, "", window.location.pathname);
  void showTitle({}).then((choice) => {
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(choice));
    } catch {
      /* 저장 못 하면 타이틀이 한 번 더 나옴 */
    }
    window.location.replace(window.location.pathname);
  });
  // 2) 뒤처리: 서버에 나가기 신호 (응답은 기다리지 않음) · 게임 멈춤
  try {
    room.removeAllListeners();
    void room.leave(true).catch(() => undefined);
  } catch {
    /* 이미 끊긴 방 */
  }
  // 게임은 지우지 않고 멈추기만 (그리는 도중 지우면 WebGL 오류) · 키 가로채기도 풀어서 타이틀 글자 입력이 되게
  try {
    game?.loop?.sleep();
    game?.input?.keyboard?.clearCaptures?.();
    if (game?.input?.keyboard) game.input.keyboard.enabled = false;
    game?.sound?.pauseAll?.();
  } catch {
    /* 무시 */
  }
}

/** 타이틀로 나간 뒤 타이틀에서 고른 것 (새로 불러온 페이지에서 한 번만) */
export function takePendingChoice(): TitleChoice | undefined {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return undefined;
    sessionStorage.removeItem(PENDING_KEY);
    const c = JSON.parse(raw);
    if (c?.mode === "join" && typeof c.code === "string") return { mode: "join", code: c.code };
    if (c?.mode === "create") return c as TitleChoice;
  } catch {
    /* 무시 */
  }
  return undefined;
}
