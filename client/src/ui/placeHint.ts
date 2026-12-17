/**
 * 55-10단계: 짓기 안내 글자 — 커서·짓는 자리를 가리지 않게 화면 위쪽 가장자리에 작은 한 줄.
 * 글이 바뀌면 또렷하게 나왔다가 몇 초 뒤 흐려진다 (깜박임 없이 천천히).
 */
const DIM_AFTER_MS = 3000;
let el: HTMLDivElement | null = null;
let last = "";
let timer = 0;
let follow = 0;

function ensure(): HTMLDivElement {
  if (el) return el;
  el = document.createElement("div");
  el.id = "place-hint";
  el.hidden = true;
  document.body.appendChild(el);
  return el;
}

/** 화면 위 가운데의 HUD(날짜·방 코드 줄 등) 바로 아래 — 위쪽 가장자리에 붙이되 HUD 글자와 겹치지 않게 */
function topEdge(self: HTMLElement): number {
  const w = self.getBoundingClientRect().width || 200;
  const xs = [0, 0.25, 0.5, 0.75, 1].map((f) => window.innerWidth / 2 - w / 2 + w * f);
  const limit = Math.min(170, window.innerHeight * 0.25);
  const skip = (e: Element) => e === self || self.contains(e) || e.tagName === "CANVAS" || e === document.body || e === document.documentElement || !!e.closest("#game");
  let top = 2;
  // 위에서부터 내려가며 HUD 에 닿는 동안 그 아래로 (한 번 빈 줄이 나오면 멈춤)
  for (let y = 2; y < limit; y += 3) {
    let hitBottom = 0;
    for (const x of xs) {
      const hit = document.elementsFromPoint(x, y).find((e) => !skip(e));
      if (hit) hitBottom = Math.max(hitBottom, Math.ceil(hit.getBoundingClientRect().bottom));
    }
    if (hitBottom) {
      top = Math.max(top, hitBottom + 2);
      y = Math.max(y, hitBottom - 1);
    } else if (y >= top && y > 30) break;
  }
  return top;
}

/** 매 프레임 불러도 됨: 글이 바뀔 때만 DOM 을 건드림. 빈 글이면 숨김 */
export function placeHint(text: string) {
  if (text === last) return;
  last = text;
  const d = ensure();
  window.clearTimeout(timer);
  if (!text) {
    d.hidden = true;
    window.clearInterval(follow);
    follow = 0;
    return;
  }
  d.textContent = text;
  d.hidden = false;
  d.style.top = `${topEdge(d)}px`;
  // 알림(토스트)이 떴다 사라지면 자리를 다시 잡음
  if (!follow) follow = window.setInterval(() => { if (el && !el.hidden) el.style.top = `${topEdge(el)}px`; }, 700);
  d.classList.remove("dim");
  timer = window.setTimeout(() => d.classList.add("dim"), DIM_AFTER_MS);
}
