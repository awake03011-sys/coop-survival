import type { Room } from "colyseus.js";
import type { ScratchResult } from "../../../shared/src/messages";
import { sfx } from "../audio/sfx";
import { showToast } from "./hud";

/**
 * 42단계 그림 복권 이젤: "긁기" → 은색 칸을 손가락/마우스로 문질러 긁는 연출 → 결과
 * (긁은 뒤 그림 easel_lottery_open.png 의 별 자리에 상품 아이콘).
 * 게임 안 재료로만 주고받음 (진짜 돈과 무관). 결과는 서버가 정함 — 화면은 보여주기만.
 */
const SIZE = 240;
/** 긁는 칸 (그림 안 비율) — 이젤 화판 부분 */
const PANEL = { x: 0.2, y: 0.12, w: 0.6, h: 0.5 };
/** 상품 아이콘 자리 = 긁은 뒤 그림의 별 가운데 */
const STAR = { x: 0.5, y: 0.37 };

let el: HTMLDivElement | undefined;
let unsub: (() => void) | undefined;

export function closeScratch() {
  if (el) el.hidden = true;
  unsub?.();
  unsub = undefined;
}

export function isScratchOpen() {
  return !!el && !el.hidden;
}

export function openScratch(room: Room, buildingId: string, onLeft: (left: number) => void) {
  if (!el) {
    el = document.createElement("div");
    el.id = "scratch-card";
    document.body.appendChild(el);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isScratchOpen()) closeScratch();
    });
  }
  el.hidden = false;
  el.innerHTML = `
    <div class="sc-box">
      <div class="sc-title">🎨 그림 복권 <small>게임 안 선물만 나와요</small></div>
      <div class="sc-art" style="width:${SIZE}px;height:${SIZE}px">
        <img class="sc-open" src="assets/hidden/easel_lottery_open.png" alt="" draggable="false" />
        <div class="sc-prize" style="left:${STAR.x * 100}%;top:${STAR.y * 100}%"></div>
        <canvas class="sc-cover" width="${SIZE}" height="${SIZE}"></canvas>
      </div>
      <div class="sc-msg">은색 칸을 손가락이나 마우스로 문질러 긁어요!</div>
      <div class="sc-btns"><button type="button" class="sc-all">✨ 한 번에 긁기</button><button type="button" class="sc-close">닫기</button></div>
    </div>`;
  const box = el;
  const msg = box.querySelector<HTMLDivElement>(".sc-msg")!;
  const prizeEl = box.querySelector<HTMLDivElement>(".sc-prize")!;
  const canvas = box.querySelector<HTMLCanvasElement>(".sc-cover")!;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  box.querySelector(".sc-close")!.addEventListener("click", closeScratch);
  box.addEventListener("pointerdown", (e) => {
    if (e.target === box) closeScratch();
  });

  // 덮개: 긁기 전 그림 (은색 칸 + 물감) 을 그대로 캔버스에
  const closed = new Image();
  closed.src = "assets/hidden/easel_lottery.png";
  closed.onload = () => {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(closed, 0, 0, SIZE, SIZE);
  };

  let result: ScratchResult | undefined;
  let revealed = false;
  const reveal = () => {
    if (revealed || !result?.ok) return;
    revealed = true;
    canvas.classList.add("gone");
    const win = result.prize !== "none";
    msg.innerHTML = "";
    const b = document.createElement("b");
    b.textContent = win ? `${result.icon} ${result.name} 당첨!` : `${result.name}`;
    msg.append(b, document.createTextNode(` · 오늘 ${result.left}장 남았어요`));
    box.querySelector<HTMLButtonElement>(".sc-all")!.hidden = true;
    sfx.lotto(win);
    if (win) showToast(`🎨 그림 복권: ${result.icon} ${result.name}`);
  };

  // 서버에 긁기 (한 장 씀) — 결과는 은색 칸 아래에 미리 깔아 둠
  const onResult = (r: ScratchResult) => {
    result = r;
    onLeft(r.left);
    if (!r.ok) {
      msg.textContent = r.reason ?? "지금은 긁을 수 없어요";
      canvas.classList.add("off");
      box.querySelector<HTMLButtonElement>(".sc-all")!.hidden = true;
      return;
    }
    prizeEl.textContent = r.prize === "none" ? "🍀" : r.icon ?? "🎁";
    prizeEl.classList.toggle("none", r.prize === "none");
  };
  unsub?.();
  unsub = room.onMessage("scratchResult", onResult);
  room.send("scratch", { id: buildingId });

  // 문질러 긁기: 지나간 자리를 지움 → 화판의 절반쯤 긁히면 다 열림
  let down = false;
  let last: { x: number; y: number } | null = null;
  let strokes = 0;
  const pos = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE };
  };
  const rub = (p: { x: number; y: number }) => {
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo((last ?? p).x, (last ?? p).y);
    ctx.lineTo(p.x + 0.1, p.y + 0.1);
    ctx.stroke();
    ctx.globalCompositeOperation = "source-over";
    last = p;
    if (++strokes % 4 === 0) sfx.scratch(0.7);
    if (strokes % 6 === 0 && scratchedFrac() > 0.45) reveal();
  };
  const scratchedFrac = () => {
    const x = Math.round(PANEL.x * SIZE);
    const y = Math.round(PANEL.y * SIZE);
    const w = Math.round(PANEL.w * SIZE);
    const h = Math.round(PANEL.h * SIZE);
    const data = ctx.getImageData(x, y, w, h).data;
    let clear = 0;
    let n = 0;
    for (let i = 3; i < data.length; i += 4 * 8) {
      n++;
      if (data[i] < 40) clear++;
    }
    return n ? clear / n : 0;
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (!result?.ok) return;
    down = true;
    last = null;
    canvas.setPointerCapture(e.pointerId);
    rub(pos(e));
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (down) rub(pos(e));
  });
  const up = () => {
    down = false;
    last = null;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  box.querySelector(".sc-all")!.addEventListener("click", () => {
    if (!result?.ok) return;
    reveal();
  });
}
