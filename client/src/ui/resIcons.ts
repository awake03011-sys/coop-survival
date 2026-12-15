import { ORE_COLORS, ORE_ROCK, RESOURCE_TYPES, RESOURCE_TYPE_IDS, type OreType, type ResourceType, type Stock } from "../../../shared/src/constants";

/**
 * 자원 아이콘: 이모지 대신 캔버스로 직접 그린 작은 그림.
 * (🪵🪨 같은 최신 이모지는 윈도우 10 에서 □ 로 나오므로, HUD·건설 바·알림의 자원 표시는 전부 이 그림을 쓴다)
 *
 * 서버가 보내는 문구("재료가 부족해요 (🌲 5)")에도 자원 이모지가 들어가므로,
 * richHtml / setRich 가 RESOURCE_TYPES 의 이모지를 찾아 그림으로 바꿔 준다.
 */

const SIZE = 64; // 그리는 크기 (화면에는 1.15em 정도로 줄여서 → 고해상도 화면에서도 선명)

type Ctx = CanvasRenderingContext2D;

function rockShape(c: Ctx, base: string, shade: string, light: string) {
  c.fillStyle = shade;
  c.beginPath();
  c.moveTo(8, 46); c.lineTo(14, 22); c.lineTo(30, 12); c.lineTo(48, 16); c.lineTo(58, 36); c.lineTo(52, 54); c.lineTo(20, 56);
  c.closePath();
  c.fill();
  c.fillStyle = base;
  c.beginPath();
  c.moveTo(11, 44); c.lineTo(16, 24); c.lineTo(30, 15); c.lineTo(46, 19); c.lineTo(55, 36); c.lineTo(49, 50); c.lineTo(21, 52);
  c.closePath();
  c.fill();
  c.fillStyle = light;
  c.beginPath();
  c.moveTo(17, 26); c.lineTo(30, 17); c.lineTo(42, 20); c.lineTo(28, 30);
  c.closePath();
  c.fill();
}

/** 둥근 사각형 경로 (오래된 브라우저엔 ctx.roundRect 가 없음) */
function roundRect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function outline(c: Ctx, draw: () => void, width = 4, color = "rgba(10,14,30,0.85)") {
  c.save();
  c.lineJoin = "round";
  c.strokeStyle = color;
  c.lineWidth = width;
  draw();
  c.stroke();
  c.restore();
}

/** 33단계: 광석 아이콘 — 맵의 광석 바위와 같은 바위 · 같은 광석 색 (shared ORE_COLORS) */
function ore(c: Ctx, type: OreType) {
  const k = ORE_COLORS[type];
  rockShape(c, ORE_ROCK.body, ORE_ROCK.shade, ORE_ROCK.light);
  const dots: [number, number, number][] = [[24, 36, 7], [41, 30, 6], [37, 45, 5], [20, 47, 4]];
  for (const [x, y, r] of dots) {
    c.fillStyle = k.dark;
    c.beginPath(); c.arc(x + 0.8, y + 0.8, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = k.mid;
    c.beginPath(); c.arc(x, y, r * 0.85, 0, Math.PI * 2); c.fill();
    c.fillStyle = k.light;
    c.beginPath(); c.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2); c.fill();
    c.fillStyle = k.shine;
    c.beginPath(); c.arc(x - r * 0.4, y - r * 0.45, r * 0.18, 0, Math.PI * 2); c.fill();
  }
}

function ingot(c: Ctx, top: string, front: string, side: string, shine: string) {
  // 위에서 비스듬히 본 사다리꼴 주괴
  const body = () => {
    c.beginPath();
    c.moveTo(6, 46); c.lineTo(16, 24); c.lineTo(52, 24); c.lineTo(58, 46); c.closePath();
  };
  outline(c, body, 5);
  c.fillStyle = front; body(); c.fill();
  c.fillStyle = top;
  c.beginPath(); c.moveTo(16, 24); c.lineTo(52, 24); c.lineTo(48, 32); c.lineTo(20, 32); c.closePath(); c.fill();
  c.fillStyle = side;
  c.beginPath(); c.moveTo(48, 32); c.lineTo(52, 24); c.lineTo(58, 46); c.lineTo(52, 46); c.closePath(); c.fill();
  c.fillStyle = shine;
  c.fillRect(22, 27, 16, 2.5);
}

/** 33단계: 녹인 주괴도 광석과 같은 색 */
function oreIngot(c: Ctx, type: OreType) {
  const k = ORE_COLORS[type];
  ingot(c, k.light, k.mid, k.dark, k.shine);
}

function gem(c: Ctx, x: number, y: number, s: number, base: string, light: string, dark: string) {
  const shape = () => {
    c.beginPath();
    c.moveTo(x - 14 * s, y - 6 * s); c.lineTo(x - 7 * s, y - 14 * s); c.lineTo(x + 7 * s, y - 14 * s); c.lineTo(x + 14 * s, y - 6 * s); c.lineTo(x, y + 16 * s);
    c.closePath();
  };
  outline(c, shape, 4);
  c.fillStyle = base; shape(); c.fill();
  c.fillStyle = light;
  c.beginPath(); c.moveTo(x - 7 * s, y - 14 * s); c.lineTo(x + 7 * s, y - 14 * s); c.lineTo(x + 3 * s, y - 6 * s); c.lineTo(x - 3 * s, y - 6 * s); c.closePath(); c.fill();
  c.fillStyle = dark;
  c.beginPath(); c.moveTo(x + 3 * s, y - 6 * s); c.lineTo(x + 14 * s, y - 6 * s); c.lineTo(x, y + 16 * s); c.closePath(); c.fill();
}

const DRAW: Record<ResourceType, (c: Ctx) => void> = {
  wood: (c) => {
    // 통나무 두 개 쌓은 모양
    for (const [y, len] of [[38, 44], [22, 38]] as const) {
      const x0 = 8;
      outline(c, () => { c.beginPath(); roundRect(c, x0, y - 9, len, 18, 8); }, 5);
      c.fillStyle = "#8a5a2b"; c.beginPath(); roundRect(c, x0, y - 9, len, 18, 8); c.fill();
      c.fillStyle = "#a8743c"; c.fillRect(x0 + 6, y - 6, len - 14, 3);
      // 나무 단면 (나이테)
      c.fillStyle = "#e9c48a"; c.beginPath(); c.ellipse(x0 + len, y, 7, 9, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#b9874f"; c.lineWidth = 2;
      c.beginPath(); c.ellipse(x0 + len, y, 3.5, 4.5, 0, 0, Math.PI * 2); c.stroke();
    }
  },
  stone: (c) => {
    outline(c, () => { c.beginPath(); c.moveTo(8, 46); c.lineTo(14, 22); c.lineTo(30, 12); c.lineTo(48, 16); c.lineTo(58, 36); c.lineTo(52, 54); c.lineTo(20, 56); c.closePath(); }, 4);
    rockShape(c, "#9aa1ab", "#5f6670", "#c8cdd4");
  },
  ore: (c) => ore(c, "ore"),
  iron: (c) => oreIngot(c, "ore"),
  food: (c) => {
    // 고기 (뼈 달린 다리살)
    c.save();
    c.translate(32, 32);
    c.rotate(-0.6);
    outline(c, () => { c.beginPath(); c.ellipse(-6, 0, 19, 15, 0, 0, Math.PI * 2); }, 5);
    c.fillStyle = "#f1ece0";
    c.fillRect(8, -4, 18, 8);
    c.beginPath(); c.arc(27, -5, 5, 0, Math.PI * 2); c.arc(27, 5, 5, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#b5532e"; c.beginPath(); c.ellipse(-6, 0, 18, 14, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#d97a4a"; c.beginPath(); c.ellipse(-10, -4, 9, 6, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  },
  meal: (c) => {
    // 김이 나는 그릇
    c.strokeStyle = "rgba(255,255,255,0.85)"; c.lineWidth = 3; c.lineCap = "round";
    for (const x of [24, 34, 44]) {
      c.beginPath(); c.moveTo(x, 22); c.bezierCurveTo(x - 5, 16, x + 5, 12, x, 6); c.stroke();
    }
    outline(c, () => { c.beginPath(); c.moveTo(8, 30); c.lineTo(56, 30); c.quadraticCurveTo(54, 56, 32, 56); c.quadraticCurveTo(10, 56, 8, 30); c.closePath(); }, 5);
    c.fillStyle = "#c0743a"; c.beginPath(); c.moveTo(8, 30); c.lineTo(56, 30); c.quadraticCurveTo(54, 56, 32, 56); c.quadraticCurveTo(10, 56, 8, 30); c.fill();
    c.fillStyle = "#f2b441"; c.beginPath(); c.ellipse(32, 30, 24, 5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#e0532f"; c.beginPath(); c.arc(25, 30, 3, 0, Math.PI * 2); c.arc(38, 29, 3, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#4caf50"; c.beginPath(); c.arc(31, 31, 2.5, 0, Math.PI * 2); c.fill();
  },
  copper_ore: (c) => ore(c, "copper_ore"),
  copper: (c) => oreIngot(c, "copper_ore"),
  gold_ore: (c) => ore(c, "gold_ore"),
  gold: (c) => oreIngot(c, "gold_ore"),
  crystal_ore: (c) => ore(c, "crystal_ore"),
  crystal: (c) => gem(c, 32, 30, 1.45, ORE_COLORS.crystal_ore.mid, ORE_COLORS.crystal_ore.light, ORE_COLORS.crystal_ore.dark),
  carrot: (c) => {
    c.fillStyle = "#4caf50";
    for (const a of [-0.5, 0, 0.5]) {
      c.save(); c.translate(40, 18); c.rotate(a); c.beginPath(); c.ellipse(0, -8, 4, 10, 0, 0, Math.PI * 2); c.fill(); c.restore();
    }
    const body = () => { c.beginPath(); c.moveTo(30, 18); c.quadraticCurveTo(52, 16, 48, 28); c.lineTo(14, 56); c.quadraticCurveTo(10, 56, 12, 50); c.closePath(); };
    outline(c, body, 5);
    c.fillStyle = "#f28a2e"; body(); c.fill();
    c.strokeStyle = "#c9651a"; c.lineWidth = 2;
    for (const [x, y] of [[30, 30], [24, 38], [19, 46]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6, y + 3); c.stroke(); }
  },
  berry: (c) => {
    const body = () => { c.beginPath(); c.moveTo(12, 24); c.quadraticCurveTo(32, 10, 52, 24); c.quadraticCurveTo(50, 46, 32, 58); c.quadraticCurveTo(14, 46, 12, 24); c.closePath(); };
    outline(c, body, 5);
    c.fillStyle = "#e8394f"; body(); c.fill();
    c.fillStyle = "#ffe48a";
    for (const [x, y] of [[22, 28], [32, 26], [42, 28], [26, 38], [38, 38], [32, 48]]) { c.beginPath(); c.arc(x, y, 1.8, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = "#4caf50";
    c.beginPath(); c.moveTo(18, 18); c.lineTo(32, 24); c.lineTo(46, 18); c.lineTo(38, 12); c.lineTo(32, 18); c.lineTo(26, 12); c.closePath(); c.fill();
  },
  sunflower: (c) => {
    c.fillStyle = "#4caf50"; c.fillRect(30, 40, 4, 20);
    outline(c, () => { c.beginPath(); c.arc(32, 28, 22, 0, Math.PI * 2); }, 5);
    c.fillStyle = "#ffcf2e";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.beginPath(); c.ellipse(32 + Math.cos(a) * 13, 28 + Math.sin(a) * 13, 8, 4.5, a, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = "#7a4a1e"; c.beginPath(); c.arc(32, 28, 9, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#5a3412";
    for (const [x, y] of [[29, 25], [35, 26], [31, 31], [36, 31]]) { c.beginPath(); c.arc(x, y, 1.5, 0, Math.PI * 2); c.fill(); }
  },
};

const urls = new Map<ResourceType, string>();

/** 자원 아이콘 그림 주소 (data: URL, 처음 쓸 때 한 번 그림) */
export function resIconUrl(id: ResourceType): string {
  let url = urls.get(id);
  if (!url) {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const c = canvas.getContext("2d")!;
    DRAW[id](c);
    url = canvas.toDataURL("image/png");
    urls.set(id, url);
  }
  return url;
}

/** <img> 요소 하나 */
export function resIcon(id: ResourceType): HTMLImageElement {
  const img = document.createElement("img");
  img.className = "ri";
  img.src = resIconUrl(id);
  img.alt = RESOURCE_TYPES[id].label;
  img.title = RESOURCE_TYPES[id].label;
  img.draggable = false;
  return img;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

/** 자원 이모지 → 자원 id (변형 선택자 FE0F 가 붙은 것/안 붙은 것 모두) */
const EMOJI_TO_ID = new Map<string, ResourceType>();
for (const id of RESOURCE_TYPE_IDS) {
  const e = RESOURCE_TYPES[id].icon;
  EMOJI_TO_ID.set(e, id);
  EMOJI_TO_ID.set(e.replace(/️/g, ""), id);
}
/** 26단계: 환생 포인트 = 환생 나비 그림 (문구의 🦋 → 그림) */
export const BUTTERFLY = "🦋";
export const BUTTERFLY_SRC = "assets/ui/rebirth_butterfly16.png";
export function butterflyHtml(big = false) {
  return `<img class="ri bfly" src="${big ? "assets/ui/rebirth_butterfly24.png" : BUTTERFLY_SRC}" alt="환생 포인트" title="환생 포인트" draggable="false">`;
}
const EMOJI_RE = new RegExp(
  [BUTTERFLY, ...EMOJI_TO_ID.keys()]
    .sort((a, b) => b.length - a.length)
    .map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
  "gu",
);

function imgHtml(id: ResourceType) {
  const label = RESOURCE_TYPES[id].label;
  return `<img class="ri" src="${resIconUrl(id)}" alt="${label}" title="${label}" draggable="false">`;
}

/** 문구 안의 자원 이모지를 그림으로 바꾼 HTML (나머지 글자는 그대로, 안전하게 이스케이프) */
export function richHtml(text: string): string {
  return escapeHtml(text).replace(EMOJI_RE, (m) => (m === BUTTERFLY ? butterflyHtml() : imgHtml(EMOJI_TO_ID.get(m)!)));
}

/** 요소의 글자를 자원 그림이 들어간 문구로 */
export function setRich(el: Element, text: string) {
  if (!EMOJI_RE.test(text)) {
    el.textContent = text;
  } else {
    el.innerHTML = richHtml(text);
  }
  EMOJI_RE.lastIndex = 0;
}

/** "그림 5 그림 2" 비용 표시 HTML */
export function stockHtml(s: Partial<Stock>, sign = ""): string {
  return RESOURCE_TYPE_IDS.filter((id) => (s[id] ?? 0) > 0)
    .map((id) => `<span class="ri-amt">${imgHtml(id)}${sign}${s[id]}</span>`)
    .join(" ");
}

/** 그림을 쓸 수 없는 곳(마우스 툴팁 title 속성)용: "목재 5, 돌 2" */
export function stockText(s: Partial<Stock>, sign = ""): string {
  return RESOURCE_TYPE_IDS.filter((id) => (s[id] ?? 0) > 0)
    .map((id) => `${RESOURCE_TYPES[id].label} ${sign}${s[id]}`)
    .join(", ");
}
