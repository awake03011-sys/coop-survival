import { Room } from "colyseus.js";
import { getStateCallbacks } from "colyseus.js";
import { setEndlessBank, showAnnounce, showToast } from "./hud";
import { goTitle } from "./saveGame";
import { recordEndless } from "../progress/endlessBest";

/**
 * 54단계: 무한 생존 점수 지키기.
 * - 서버가 아침마다 "쌓인 점수"를 장부에 저장하고 "endlessBank" 로 알려 줌 → 화면 위 "♾️ 무한 n일째" 옆에 작게
 * - 언제든 일시정지 창 · 설정의 "🏁 여기서 마치기" (두 번 눌러 확인)
 *   방장: 판이 끝나고 모두 지금까지 쌓인 점수를 받음 · 손님: 나만 받고 타이틀로
 */
export function setupEndlessScore(room: Room) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const state = room.state as any;
  const $ = getStateCallbacks(room);
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-endless-finish]")];
  let done = false;

  const isHost = () => {
    for (const id of state.players.keys()) return id === room.sessionId;
    return false;
  };
  const labelOf = () => (isHost() ? "🏁 여기서 마치기 (모두 끝 · 쌓인 점수 받기)" : "🏁 여기서 마치기 (나만 받고 나가기)");
  const render = () => {
    const show = !done && state.endlessFrom > 0 && !state.gameOver && state.mode !== "adventure";
    for (const b of buttons) {
      b.hidden = !show;
      if (show && !b.dataset.armed) b.textContent = labelOf();
    }
  };
  for (const b of buttons) {
    let armed = 0;
    b.addEventListener("click", () => {
      if (!armed) {
        b.dataset.armed = "1";
        b.textContent = isHost() ? "한 번 더 누르면 모두 끝나요" : "한 번 더 누르면 나만 받고 나가요";
        armed = window.setTimeout(() => {
          armed = 0;
          delete b.dataset.armed;
          b.textContent = labelOf();
        }, 3000);
        return;
      }
      window.clearTimeout(armed);
      armed = 0;
      delete b.dataset.armed;
      b.disabled = true;
      room.send("endlessFinish");
      window.setTimeout(() => (b.disabled = false), 1500);
    });
  }
  $(state).listen("endlessFrom", render);
  $(state).listen("gameOver", render);
  $(state).players.onAdd(() => render());
  $(state).players.onRemove(() => render());
  render();

  room.onMessage("endlessBank", (e: { days: number; points: number; closed?: boolean; humans?: number }) => {
    setEndlessBank(e);
    // 최고 기록 (이 브라우저에도): 내가 실제로 버틴 날 수 · 혼자/함께는 서버 장부와 같게 (이 판에 함께한 최대 인원)
    if (e.days > 0) recordEndless(e.days, e.humans ?? state.players.size);
  });

  room.onMessage("endlessFinished", (e: { by: string; all: boolean; days: number }) => {
    if (e.all) {
      showAnnounce("🏁 여기서 마쳤어요", `${e.by} 님이 무한 생존을 마쳤어요 · 쌓인 점수를 모두 받았어요`);
      return;
    }
    // 손님: 나만 받고 나감 (보상 알림을 볼 시간을 조금 두고)
    done = true;
    render();
    setEndlessBank({ days: e.days, points: 0, closed: true });
    showToast("🏁 여기서 마쳤어요 · 쌓인 무한 점수를 받았어요. 타이틀로 돌아가요", 3000);
    window.setTimeout(() => goTitle(room), 3200);
  });
}
