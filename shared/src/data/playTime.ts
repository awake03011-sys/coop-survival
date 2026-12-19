/**
 * 71단계: 플레이 시간 (이 판을 한 시간) — 화면 구석 작게 · 결과 화면.
 * 서버가 실제 시간으로 셈 (게임 속도와 상관없이 · 멈춤·끝난 뒤는 안 셈 · 저장·이어하기에 이어짐)
 */
export const PLAY_TIME = {
  /** 설정 기본값 (켜짐) */
  defaultOn: true,
} as const;

/** 초 → "1:23:45" (시간은 늘 보임 · 분·초는 두 자리) */
export function formatPlayTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}
