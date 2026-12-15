import { sfx } from "../audio/sfx";
import { onSettingsChange, setTutorialDone, updateSettings } from "../settings";
import { effectiveUiScale } from "./uiScale";

const $id = (id: string) => document.getElementById(id)!;

/** 설정 창 (타이틀과 게임 중 ⚙️ 버튼에서 열림) */
export function setupSettingsPanel() {
  const modal = $id("settings-modal");
  const sfxRange = $id("set-sfx") as HTMLInputElement;
  const musicRange = $id("set-music") as HTMLInputElement;
  const shakeBox = $id("set-shake") as HTMLInputElement;
  const softBox = $id("set-soft") as HTMLInputElement;
  const sfxVal = $id("set-sfx-val");
  const musicVal = $id("set-music-val");
  const tutorialBtn = $id("set-tutorial") as HTMLButtonElement;
  const advBox = $id("set-advkeys") as HTMLInputElement;
  const spaceBox = $id("set-spaceattack") as HTMLInputElement;
  const spaceRow = $id("set-spaceattack-row");
  const guide = $id("controls-guide");
  const uiRange = $id("set-uiscale") as HTMLInputElement;
  const uiVal = $id("set-uiscale-val");
  const uiAuto = $id("set-uiscale-auto") as HTMLButtonElement;

  onSettingsChange((s) => {
    sfxRange.value = String(Math.round(s.sfxVolume * 100));
    musicRange.value = String(Math.round(s.musicVolume * 100));
    sfxVal.textContent = `${Math.round(s.sfxVolume * 100)}%`;
    musicVal.textContent = `${Math.round(s.musicVolume * 100)}%`;
    shakeBox.checked = s.shake;
    softBox.checked = s.softScreen;
    document.body.classList.toggle("soft-screen", s.softScreen);
    advBox.checked = s.advancedKeys;
    spaceBox.checked = s.spaceAttack;
    spaceRow.hidden = !s.advancedKeys;
    // 30단계: UI 크기 (자동이면 지금 화면에 맞는 값을 보여 줌)
    const pct = Math.round(effectiveUiScale() * 100);
    if (document.activeElement !== uiRange) uiRange.value = String(pct);
    uiVal.textContent = `${pct}%${s.uiScale > 0 ? "" : " (자동)"}`;
    uiAuto.disabled = s.uiScale <= 0;
  });
  uiRange.addEventListener("input", () => updateSettings({ uiScale: Number(uiRange.value) / 100 }));
  uiAuto.addEventListener("click", (e) => {
    e.preventDefault();
    sfx.click();
    updateSettings({ uiScale: 0 });
  });

  sfxRange.addEventListener("input", () => updateSettings({ sfxVolume: Number(sfxRange.value) / 100 }));
  // 효과음 크기는 놓았을 때 한 번 들려준다
  sfxRange.addEventListener("change", () => sfx.buildDone());
  musicRange.addEventListener("input", () => updateSettings({ musicVolume: Number(musicRange.value) / 100 }));
  shakeBox.addEventListener("change", () => updateSettings({ shake: shakeBox.checked }));
  softBox.addEventListener("change", () => updateSettings({ softScreen: softBox.checked }));
  advBox.addEventListener("change", () => updateSettings({ advancedKeys: advBox.checked }));
  spaceBox.addEventListener("change", () => updateSettings({ spaceAttack: spaceBox.checked }));
  // 20단계: 조작법 그림
  $id("set-guide").addEventListener("click", () => {
    sfx.click();
    guide.hidden = false;
  });
  guide.querySelector(".guide-close")!.addEventListener("click", () => (guide.hidden = true));
  guide.addEventListener("click", (e) => {
    if (e.target === guide) guide.hidden = true;
  });

  tutorialBtn.addEventListener("click", () => {
    setTutorialDone(false);
    window.dispatchEvent(new Event("tutorial:restart"));
    tutorialBtn.textContent = "튜토리얼을 다시 켰어요 (1일차 낮)";
    setTimeout(() => (tutorialBtn.textContent = "튜토리얼 다시 보기"), 2000);
  });

  const close = () => {
    modal.hidden = true;
    sfx.click();
  };
  $id("settings-close").addEventListener("click", close);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!guide.hidden) {
      guide.hidden = true;
      e.stopImmediatePropagation();
      return;
    }
    if (!modal.hidden) close();
  });

  for (const btn of document.querySelectorAll<HTMLElement>("[data-open-settings]")) {
    btn.addEventListener("click", () => openSettings());
  }
}

export function openSettings() {
  sfx.click();
  $id("settings-modal").hidden = false;
}
