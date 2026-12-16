/**
 * 50단계: 색깔 있는 게임 커서 (그림 파일 없이 캔버스로 그려 data URL 로)
 * - 기본: 노란 화살표 · 적 위: 주황 칼 · 자원 위: 하늘색 곡괭이 · 아군·건물 위: 분홍 손
 * - 짓기 모드: 연두 망치 · 못 하는 곳: 회색 X
 * - 크기 32 / 48 / 64 (설정) · 어두운 밤에도 보이게 검은 굵은 테두리 + 흰 안쪽 테두리
 */
export type CursorKind = "arrow" | "sword" | "pick" | "hand" | "hammer" | "no";

export const CURSOR_COLORS: Record<CursorKind, string> = {
  arrow: "#ffd84a",
  sword: "#ff9a3c",
  pick: "#7fd4ff",
  hand: "#ff9ad5",
  hammer: "#a8e85a",
  no: "#a0a0a0",
};

/** 클릭 위치 (32 기준 좌표, 크기에 맞춰 늘림) */
const HOT: Record<CursorKind, [number, number]> = {
  arrow: [3, 2],
  sword: [4, 4],
  pick: [6, 6],
  hand: [13, 4],
  hammer: [8, 8],
  no: [16, 16],
};

/** 32x32 좌표계의 모양 (여러 조각) */
function shape(kind: CursorKind, c: CanvasRenderingContext2D) {
  c.beginPath();
  switch (kind) {
    case "arrow":
      c.moveTo(3, 2);
      c.lineTo(3, 25);
      c.lineTo(9, 19);
      c.lineTo(13, 28);
      c.lineTo(17, 26);
      c.lineTo(13, 17);
      c.lineTo(21, 17);
      c.closePath();
      break;
    case "sword":
      // 칼날 (왼쪽 위 끝) · 손잡이 가로대 · 손잡이
      c.moveTo(4, 4);
      c.lineTo(10, 5);
      c.lineTo(21, 16);
      c.lineTo(16, 21);
      c.lineTo(5, 10);
      c.closePath();
      c.moveTo(14, 24);
      c.lineTo(24, 14);
      c.lineTo(27, 17);
      c.lineTo(17, 27);
      c.closePath();
      c.moveTo(21, 23);
      c.lineTo(23, 21);
      c.lineTo(29, 27);
      c.lineTo(27, 29);
      c.closePath();
      break;
    case "pick":
      // 휜 곡괭이 머리 + 자루
      c.moveTo(3, 12);
      c.quadraticCurveTo(10, 2, 22, 3);
      c.lineTo(22, 7);
      c.quadraticCurveTo(12, 7, 7, 14);
      c.closePath();
      c.moveTo(13, 8);
      c.lineTo(17, 6);
      c.lineTo(29, 26);
      c.lineTo(26, 29);
      c.closePath();
      break;
    case "hand":
      // 손바닥 + 집게손가락 (가리키는 손)
      c.moveTo(11, 15);
      c.lineTo(11, 5);
      c.quadraticCurveTo(13, 1, 15, 5);
      c.lineTo(15, 13);
      c.lineTo(23, 14);
      c.quadraticCurveTo(27, 15, 26, 20);
      c.lineTo(25, 26);
      c.quadraticCurveTo(24, 29, 20, 29);
      c.lineTo(13, 29);
      c.quadraticCurveTo(10, 29, 8, 25);
      c.lineTo(5, 18);
      c.quadraticCurveTo(6, 14, 11, 18);
      c.closePath();
      break;
    case "hammer":
      // 망치 머리 + 자루
      c.moveTo(3, 9);
      c.lineTo(11, 1);
      c.lineTo(19, 9);
      c.lineTo(11, 17);
      c.closePath();
      c.moveTo(12, 14);
      c.lineTo(16, 10);
      c.lineTo(29, 25);
      c.lineTo(25, 29);
      c.closePath();
      break;
    case "no":
      c.moveTo(7, 4);
      c.lineTo(16, 13);
      c.lineTo(25, 4);
      c.lineTo(28, 7);
      c.lineTo(19, 16);
      c.lineTo(28, 25);
      c.lineTo(25, 28);
      c.lineTo(16, 19);
      c.lineTo(7, 28);
      c.lineTo(4, 25);
      c.lineTo(13, 16);
      c.lineTo(4, 7);
      c.closePath();
      break;
  }
}

const cache = new Map<string, string>();

/** 커서 그림 (data URL) — 크기마다 한 번만 그림 */
export function cursorUrl(kind: CursorKind, size: number): string {
  const key = `${kind}:${size}`;
  let url = cache.get(key);
  if (url) return url;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const c = cv.getContext("2d")!;
  // 테두리가 잘리지 않게 32 좌표를 조금 줄여서 가운데에
  const k = (size / 32) * 0.9;
  c.translate(size * 0.05, size * 0.05);
  c.scale(k, k);
  c.lineJoin = "round";
  c.lineCap = "round";
  shape(kind, c);
  c.strokeStyle = "rgba(0,0,0,0.92)";
  c.lineWidth = 6;
  c.stroke();
  c.strokeStyle = "#ffffff";
  c.lineWidth = 1.6;
  c.stroke();
  c.fillStyle = CURSOR_COLORS[kind];
  c.fill();
  // 위쪽에 밝은 반짝 (입체감)
  c.globalCompositeOperation = "source-atop";
  c.fillStyle = "rgba(255,255,255,0.28)";
  c.fillRect(0, 0, 32, 12);
  url = cv.toDataURL("image/png");
  cache.set(key, url);
  return url;
}

/** CSS cursor 값 (그림 · 클릭 위치 · 그림이 안 될 때 기본 커서) */
export function cursorCss(kind: CursorKind, size: number): string {
  const [hx, hy] = HOT[kind];
  const k = (size / 32) * 0.9;
  const x = Math.round(size * 0.05 + hx * k);
  const y = Math.round(size * 0.05 + hy * k);
  const fallback = kind === "no" ? "not-allowed" : kind === "hand" ? "pointer" : kind === "hammer" || kind === "pick" ? "crosshair" : "default";
  return `url(${cursorUrl(kind, size)}) ${x} ${y}, ${fallback}`;
}
