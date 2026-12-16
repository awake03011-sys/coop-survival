import { getSettings, onSettingsChange, UI_SCALE_NARROW } from "../settings";

/**
 * 30단계: 창·알림 크기
 * - 폰처럼 좁은 화면(가로 760 미만 또는 세로 500 미만)은 기본 70%, 창은 화면 가운데를 가리지 않게 위·옆으로
 * - 설정의 "UI 크기"(50~120%)를 고르면 그 값 (0 = 자동)
 * CSS 변수 --ui-scale 과 body.narrow 로 적용 (style.css "30단계" 부분)
 */
export function isNarrow(): boolean {
  return window.innerWidth < 760 || window.innerHeight < 500;
}

export function effectiveUiScale(): number {
  const s = getSettings().uiScale;
  return s > 0 ? s : isNarrow() ? UI_SCALE_NARROW : 1;
}

/**
 * 40-2단계: 폰 · 아이패드 화면 배치(40단계)가 따라가는 배율
 * 자동 기본값(폰 70% · 큰 화면 100%)일 때 1 → 40단계 모양 그대로, 50% 면 작게 · 120% 면 크게
 */
export function hudScale(): number {
  return effectiveUiScale() / (isNarrow() ? UI_SCALE_NARROW : 1);
}

let started = false;
let last = "";

export function applyUiScale() {
  const narrow = isNarrow();
  const scale = effectiveUiScale();
  const k = hudScale();
  const key = `${narrow}|${scale}|${k}`;
  if (key === last) return;
  last = key;
  document.body.classList.toggle("narrow", narrow);
  document.documentElement.style.setProperty("--ui-scale", String(scale));
  // 40-2단계: 메뉴 창 배율(너무 작거나 크지 않게) · 화면 배치 배율(--hud-k)은 layout.ts 가 화면에 들어가는지 보고 정함
  document.documentElement.style.setProperty("--panel-k", String(Math.round(Math.min(1.4, Math.max(0.72, k)) * 1000) / 1000));
  window.dispatchEvent(new Event("hud-scale"));
}

export function startUiScale() {
  if (started) return;
  started = true;
  onSettingsChange(() => applyUiScale());
  window.addEventListener("resize", applyUiScale);
  applyUiScale();
}
