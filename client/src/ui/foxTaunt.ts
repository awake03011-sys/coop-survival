// 56단계: 히든 보스 직전 · 이겼을 때 · 졌을 때 — 화면 아래 대화창에 여우신사 (초상 + 말풍선, 한 글자씩).
// 나비넥타이를 고쳐 매며 "훗". 클릭하거나 아무 키나 누르면 넘어감 (싸움은 멈추지 않음). 대사는 shared/src/data/skyDragon.ts
import { FOX_TAUNT, type FoxTauntKind } from "../../../shared/src/data/skyDragon";
import { isSoftScreen } from "../settings";

let box: HTMLDivElement | null = null;
let textEl: HTMLSpanElement;
let huh: HTMLSpanElement;
let queue: string[] = [];
let typing = 0;
let holdTimer = 0;
let full = "";
let shown = 0;

function ensure() {
  if (box) return box;
  box = document.createElement("div");
  box.id = "fox-taunt";
  box.hidden = true;
  box.innerHTML = `
    <div class="ftaunt-portrait"><img src="assets/hidden/gentfox_reveal_x2.png" alt="" draggable="false"><i class="ftaunt-hand"></i><span class="ftaunt-huh">훗</span></div>
    <div class="ftaunt-bubble"><b class="ftaunt-name">🎩 여우신사</b><span class="ftaunt-text"></span><small class="ftaunt-skip">클릭 · 아무 키나 누르면 넘어가요</small></div>`;
  document.body.append(box);
  textEl = box.querySelector(".ftaunt-text")!;
  huh = box.querySelector(".ftaunt-huh")!;
  // 넘기기: 클릭 · 아무 키 (게임 입력은 막지 않음 — 싸움은 계속)
  const skip = () => {
    if (!box || box.hidden || performance.now() - shown < 250) return;
    if (typing) {
      finishTyping();
      return;
    }
    next();
  };
  window.addEventListener("keydown", skip, true);
  window.addEventListener("pointerdown", skip, true);
  return box;
}

function finishTyping() {
  window.clearInterval(typing);
  typing = 0;
  textEl.textContent = full;
  window.clearTimeout(holdTimer);
  holdTimer = window.setTimeout(next, FOX_TAUNT.holdMs);
}

function next() {
  window.clearInterval(typing);
  window.clearTimeout(holdTimer);
  typing = 0;
  const line = queue.shift();
  if (line === undefined) {
    box!.classList.add("leaving");
    holdTimer = window.setTimeout(() => {
      if (!box) return;
      box.hidden = true;
      box.classList.remove("leaving");
    }, 350);
    return;
  }
  full = line;
  textEl.textContent = "";
  shown = performance.now();
  // "훗" 이 들어간 줄: 나비넥타이 고쳐 매기 + "훗"
  const smug = line.includes("훗");
  box!.classList.remove("smug");
  void box!.offsetWidth; // 애니메이션 다시
  box!.classList.toggle("smug", smug);
  huh.textContent = smug ? "훗" : "";
  let i = 0;
  const chars = [...line];
  typing = window.setInterval(() => {
    i++;
    textEl.textContent = chars.slice(0, i).join("");
    if (i >= chars.length) finishTyping();
  }, FOX_TAUNT.typeMs);
}

/** 서버가 정한 대사 번호로 보여 줌 (모두 같은 줄) */
export function showFoxTaunt(kind: FoxTauntKind, line: number, cheer?: number) {
  const el = ensure();
  const lines = FOX_TAUNT[kind];
  queue = [lines[Math.max(0, Math.min(lines.length - 1, line | 0))] ?? lines[0]];
  if (kind === "lose") queue.push(FOX_TAUNT.cheer[Math.max(0, Math.min(FOX_TAUNT.cheer.length - 1, (cheer ?? 0) | 0))]);
  el.classList.toggle("flustered", kind === "win");
  el.classList.toggle("soft", isSoftScreen());
  el.classList.remove("leaving");
  el.hidden = false;
  next();
}

/** 테스트 · 디버그: 지금 보이는 글 */
export function foxTauntText(): string {
  return box && !box.hidden ? textEl.textContent ?? "" : "";
}
