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

let started = false;
let last = "";

export function applyUiScale() {
  const narrow = isNarrow();
  const scale = effectiveUiScale();
  const key = `${narrow}|${scale}`;
  if (key === last) return;
  last = key;
  document.body.classList.toggle("narrow", narrow);
  document.documentElement.style.setProperty("--ui-scale", String(scale));
}

export function startUiScale() {
  if (started) return;
  started = true;
  onSettingsChange(() => applyUiScale());
  window.addEventListener("resize", applyUiScale);
  applyUiScale();
}
