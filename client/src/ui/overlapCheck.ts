// 67단계: 가로 화면(PC 1920×1080 · 1366×768 · 스팀 덱 1280×800 · 가로 폰 · 가로 아이패드)에서
// 화면 위 버튼 · 칸 · 막대가 서로 겹치는지 찾는 도구.
// - 🛠 운영자 [나] 탭 [📐 화면 겹침 검사]: 겹친 곳을 노란 점선 상자로 5초 보여 주고 목록을 알림으로
// - 자동 테스트(t67b)는 window.__overlapCheck() 로 같은 검사를 씀
// 버튼 아래에 붙은 작은 글자(예: "직업 바꾸기")도 버튼의 일부로 셈 (글자끼리 겹쳐도 겹침)

/** 검사하는 조각: 이름 · 고르는 방법 */
export const OVERLAP_PIECES: [string, string][] = [
  ["위 정보창", "#hud"],
  ["체력 줄", "#hp"],
  ["작은 지도", "#minimap"],
  ["작은 지도 아래 줄", "#hud-mini"],
  ["모서리 아이콘", "#corner-icons"],
  ["함께하는 사람", "#party-list"],
  ["보스 체력 줄", "#boss-bar"],
  ["보스 예고", "#boss-warning"],
  ["제단 알림", "#altar-alert.show"],
  ["능력 줄", "#perk-row"],
  ["물약 줄", "#potion-row"],
  ["빠른 칸", "#quickbar"],
  ["직업 바꾸기", "#btn-swap-class"],
  ["스킬 1", "#btn-skill"],
  ["스킬 2", "#btn-skill2"],
  ["궁극기", "#btn-ult"],
  ["대시", "#btn-dash"],
  ["공격", "#btn-action"],
  ["상호작용", "#btn-interact"],
  ["건설", "#btn-build"],
  ["메뉴", "#btn-menu"],
  ["채팅 버튼", "#btn-chat"],
  ["이모티콘", "#btn-emote"],
  ["명령 버튼판", "#cmd-card"],
  ["도움말 줄", "#help"],
  ["운영자 버튼", "#admin-btn"],
  // 69단계: 초보자 안내 말풍선 · 지금 할 일
  ["초보자 안내", "#tutorial"],
  ["지금 할 일", "#todo-line"],
];

export interface OverlapRect { name: string; sel: string; x: number; y: number; w: number; h: number }
export interface Overlap { a: string; b: string; w: number; h: number }

function visibleBox(el: Element | null): DOMRect | null {
  if (!(el instanceof HTMLElement)) return null;
  if (el.hidden || el.closest("[hidden]")) return null;
  const cs = getComputedStyle(el);
  if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return r;
}

/** 조각 하나의 화면 속 상자 (아래 작은 글자까지 합침) · 안 보이면 null */
function pieceRect(sel: string): DOMRect | null {
  const el = document.querySelector(sel);
  let r = visibleBox(el);
  if (!r || !el) return null;
  let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
  for (const s of el.querySelectorAll(":scope > small, :scope > .lbl")) {
    const q = visibleBox(s);
    if (!q || !(s as HTMLElement).textContent?.trim()) continue;
    x0 = Math.min(x0, q.left); y0 = Math.min(y0, q.top); x1 = Math.max(x1, q.right); y1 = Math.max(y1, q.bottom);
  }
  // 화면 밖으로 나간 부분은 빼고
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(window.innerWidth, x1); y1 = Math.min(window.innerHeight, y1);
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  r = new DOMRect(x0, y0, x1 - x0, y1 - y0);
  return r;
}

/** 보이는 조각들 */
export function overlapRects(): OverlapRect[] {
  const out: OverlapRect[] = [];
  for (const [name, sel] of OVERLAP_PIECES) {
    const r = pieceRect(sel);
    if (r) out.push({ name, sel, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
  }
  return out;
}

/** 서로 겹치는 조각 짝 (가로 · 세로 모두 tol px 넘게 겹칠 때) */
export function findOverlaps(tol = 3): Overlap[] {
  const rs = overlapRects();
  const out: Overlap[] = [];
  for (let i = 0; i < rs.length; i++)
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      // 한쪽이 다른 쪽 안에 든 묶음(예: 폰 모서리 아이콘 안의 메뉴 버튼)은 겹침이 아님
      const ea = document.querySelector(a.sel), eb = document.querySelector(b.sel);
      if (ea && eb && (ea.contains(eb) || eb.contains(ea))) continue;
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (w > tol && h > tol) out.push({ a: a.name, b: b.name, w, h });
    }
  return out;
}

/** 운영자 버튼: 겹친 곳을 노란 점선 상자로 5초 (빨강 없음 · 깜빡임 없음) */
export function showOverlaps(): Overlap[] {
  const list = findOverlaps();
  const rs = new Map(overlapRects().map((r) => [r.name, r]));
  const layer = document.createElement("div");
  layer.id = "overlap-layer";
  Object.assign(layer.style, { position: "fixed", inset: "0", zIndex: "950", pointerEvents: "none" } as Partial<CSSStyleDeclaration>);
  const names = new Set(list.flatMap((o) => [o.a, o.b]));
  for (const n of names) {
    const r = rs.get(n);
    if (!r) continue;
    const box = document.createElement("div");
    Object.assign(box.style, {
      position: "absolute", left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px`,
      border: "2px dashed #ffd84a", background: "rgba(255, 216, 74, 0.12)", boxSizing: "border-box",
      font: "bold 11px sans-serif", color: "#fff3b0", textShadow: "0 1px 2px #000",
    } as Partial<CSSStyleDeclaration>);
    box.textContent = n;
    layer.append(box);
  }
  document.body.append(layer);
  window.setTimeout(() => layer.remove(), 5000);
  return list;
}

if (new URLSearchParams(window.location.search).has("debug")) Object.assign(window, { __overlapCheck: findOverlaps, __overlapRects: overlapRects });
