import { foxTip } from "../../../shared/src/data/gentfox";

/** 43단계: "🎩 여우신사의 한마디" — 로딩 화면 · 도움말에 게임 요령 한 줄 (팁 목록은 shared/src/data/gentfox.ts) */
let last = -1;

/** box 안의 .ft-text 에 새 팁을 넣고 보이게 (바로 전 팁과 겹치지 않게) */
export function showFoxTip(box: HTMLElement | null) {
  if (!box) return;
  const t = foxTip(last);
  last = t.i;
  const text = box.querySelector<HTMLElement>(".ft-text");
  if (text) text.textContent = t.text;
  box.dataset.tip = String(t.i);
  box.hidden = false;
}
