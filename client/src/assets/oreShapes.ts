import type { OreType } from "../../../shared/src/constants";

/**
 * 36단계: 광석마다 색뿐 아니라 "모양"도 다르게 (색을 구분하기 어려워도 알아보게)
 * - 철: 네모난 덩어리 · 구리: 동글동글한 알갱이 · 수정: 뾰족한 결정 기둥 · 금: 별
 * 맵의 광석 바위와 자원 아이콘이 같은 그림을 씀. 흑백에서도 모양으로 구분됨.
 */
export const ORE_SHAPE: Record<OreType, "square" | "round" | "spike" | "star"> = {
  ore: "square",
  copper_ore: "round",
  crystal_ore: "spike",
  gold_ore: "star",
};

type Ctx = CanvasRenderingContext2D;
type Colors = { mid: string; dark: string; light: string; shine: string };

function starPath(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.48;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
}

/** 광석 한 덩어리 (x, y 가운데, r 크기). edge: 테두리 색 (흑백에서도 모양이 보이게 진한 테두리) */
export function drawOreShape(c: Ctx, type: OreType, x: number, y: number, r: number, k: Colors, edge = "rgba(20,18,28,0.9)", lw = Math.max(1, r * 0.28)) {
  const shape = ORE_SHAPE[type];
  c.save();
  c.lineJoin = "round";
  c.strokeStyle = edge;
  c.lineWidth = lw;
  if (shape === "square") {
    // 네모난 덩어리: 윗면(밝음) + 옆면(어두움)
    const s = r * 1.5;
    c.fillStyle = k.mid;
    c.fillRect(x - s / 2, y - s / 2, s, s);
    c.strokeRect(x - s / 2, y - s / 2, s, s);
    c.fillStyle = k.light;
    c.fillRect(x - s / 2 + lw / 2, y - s / 2 + lw / 2, s - lw, s * 0.3);
    c.fillStyle = k.dark;
    c.fillRect(x + s / 2 - s * 0.28, y - s / 2 + s * 0.3, s * 0.28 - lw / 2, s * 0.7 - lw / 2);
    c.fillStyle = k.shine;
    c.fillRect(x - s / 2 + s * 0.18, y - s / 2 + s * 0.08, s * 0.2, s * 0.14);
  } else if (shape === "round") {
    // 동글동글한 알갱이 세 개
    const parts: [number, number, number][] = [[-0.45, 0.2, 0.62], [0.45, 0.25, 0.55], [0, -0.35, 0.6]];
    for (const [dx, dy, rs] of parts) {
      const px = x + dx * r;
      const py = y + dy * r;
      const pr = r * rs;
      c.fillStyle = k.mid;
      c.beginPath(); c.arc(px, py, pr, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = k.light;
      c.beginPath(); c.arc(px - pr * 0.3, py - pr * 0.3, pr * 0.42, 0, Math.PI * 2); c.fill();
    }
  } else if (shape === "spike") {
    // 뾰족한 결정 기둥 세 개 (가운데가 제일 큼)
    const cols: [number, number, number][] = [[-0.55, 0.75, -0.35], [0, 1.15, 0], [0.55, 0.8, 0.35]];
    for (const [dx, h, tilt] of cols) {
      const bx = x + dx * r;
      const by = y + r * 0.75;
      const w = r * 0.42;
      const tipX = bx + tilt * r * 0.5;
      const tipY = by - h * r * 1.6;
      c.fillStyle = k.mid;
      c.beginPath();
      c.moveTo(bx - w, by); c.lineTo(bx - w + tilt * r * 0.3, by - h * r * 1.05); c.lineTo(tipX, tipY); c.lineTo(bx + w + tilt * r * 0.3, by - h * r * 1.05); c.lineTo(bx + w, by);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = k.light;
      c.beginPath();
      c.moveTo(bx - w * 0.4, by - lw); c.lineTo(bx - w * 0.4 + tilt * r * 0.3, by - h * r * 1.0); c.lineTo(tipX, tipY + lw); c.lineTo(bx + tilt * r * 0.2, by - lw);
      c.closePath(); c.fill();
    }
  } else {
    // 별
    c.fillStyle = k.mid;
    starPath(c, x, y, r * 1.15); c.fill(); c.stroke();
    c.fillStyle = k.light;
    starPath(c, x - r * 0.12, y - r * 0.12, r * 0.55); c.fill();
  }
  c.restore();
}
