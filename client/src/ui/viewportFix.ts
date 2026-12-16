import type Phaser from "phaser";

/**
 * 40-2단계: 폰을 돌리면 게임 화면(캔버스)이 예전 크기로 남아 오른쪽이 까맣게 되던 문제
 * - 돌리는 도중(orientationchange · resize) 에는 브라우저가 아직 옛 크기를 알려 줄 때가 있어서,
 *   한 번 옛 크기로 맞춰지면 Phaser 는 "바뀐 게 없다"고 보고 다시 맞추지 않았다.
 * - 그래서 resize · orientationchange · visualViewport(주소창이 숨거나 나올 때) 가 오면
 *   바로 · 다음 프레임 · 0.1 · 0.3 · 0.7 · 1.5초 뒤에 화면 크기와 캔버스 · 카메라 크기를 비교해서 다르면 다시 맞춘다.
 * - 혹시 놓쳐도 1초마다 한 번 확인 (다르면 맞춤 · 같으면 아무것도 안 함)
 */
export function setupViewportFix(game: Phaser.Game) {
  const host = document.getElementById("game");

  const sync = () => {
    const w = Math.round(window.innerWidth);
    const h = Math.round(window.innerHeight);
    if (w < 1 || h < 1) return;
    // 돌린 뒤 페이지가 옆으로 밀려 있으면 (iOS) 제자리로
    if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
    const scale = game.scale;
    // 화면 전체를 그리는 카메라: 각 장면의 main 카메라 + 따로 자리를 정하지 않은 카메라
    const cams = game.scene
      .getScenes(true)
      .flatMap((s) => (s.cameras?.cameras ?? []).filter((c) => c === s.cameras.main || !(c as unknown as { _customViewport: boolean })._customViewport));
    const camWrong = cams.some((c) => Math.round(c.width) !== w || Math.round(c.height) !== h);
    if (Math.round(scale.width) === w && Math.round(scale.height) === h && !camWrong) return;
    // 게임 자리(#game)를 화면 크기로 못 박고 Phaser 에게 다시 재게 함
    if (host) {
      host.style.width = `${w}px`;
      host.style.height = `${h}px`;
    }
    scale.getParentBounds();
    scale.refresh();
    if (Math.round(scale.width) !== w || Math.round(scale.height) !== h) scale.resize(w, h);
    for (const c of cams) c.setSize(w, h);
  };

  let timers: number[] = [];
  const burst = () => {
    for (const t of timers) window.clearTimeout(t);
    sync();
    requestAnimationFrame(sync);
    timers = [100, 300, 700, 1500].map((ms) => window.setTimeout(sync, ms));
  };

  window.addEventListener("resize", burst);
  window.addEventListener("orientationchange", burst);
  window.visualViewport?.addEventListener("resize", burst);
  screen.orientation?.addEventListener?.("change", burst);
  window.setInterval(sync, 1000);
  burst();
  return sync;
}
