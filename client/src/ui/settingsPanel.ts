import { sfx } from "../audio/sfx";
import { onSettingsChange, setTutorialDone, updateSettings } from "../settings";
import { effectiveUiScale } from "./uiScale";
import { BUILD_HOTKEYS, BUILD_MENUS, BUILDINGS, KEY_LIST } from "../../../shared/src/constants";

const $id = (id: string) => document.getElementById(id)!;

/** 설정 창 (타이틀과 게임 중 ⚙️ 버튼에서 열림) */
export function setupSettingsPanel() {
  const modal = $id("settings-modal");
  const sfxRange = $id("set-sfx") as HTMLInputElement;
  const musicRange = $id("set-music") as HTMLInputElement;
  const shakeBox = $id("set-shake") as HTMLInputElement;
  const softBox = $id("set-soft") as HTMLInputElement;
  const photoNames = $id("set-photo-names") as HTMLInputElement;
  const photoBars = $id("set-photo-bars") as HTMLInputElement;
  const perfBox = $id("set-perf") as HTMLInputElement;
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
    photoNames.checked = s.photoHideNames;
    photoBars.checked = s.photoHideBars;
    perfBox.checked = s.perfHud;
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
  photoNames.addEventListener("change", () => updateSettings({ photoHideNames: photoNames.checked }));
  photoBars.addEventListener("change", () => updateSettings({ photoHideBars: photoBars.checked }));
  perfBox.addEventListener("change", () => updateSettings({ perfHud: perfBox.checked }));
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

  // 33단계: 단축키 목록 (데이터 파일에서 자동으로)
  const hkList = $id("hotkey-list");
  // 38단계: 조작법(도움말) 화면에도 전체 단축키 표
  const guideKeys = guide.querySelector<HTMLElement>(".guide-keys .hk-body");
  if (guideKeys) renderHotkeyList(guideKeys);
  $id("set-hotkeys").addEventListener("click", () => {
    sfx.click();
    renderHotkeyList(hkList.querySelector(".hk-body")!);
    hkList.hidden = false;
  });
  hkList.querySelector(".guide-close")!.addEventListener("click", () => (hkList.hidden = true));
  hkList.addEventListener("click", (e) => {
    if (e.target === hkList) hkList.hidden = true;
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
    const hk = document.getElementById("hotkey-list");
    if (hk && !hk.hidden) {
      hk.hidden = true;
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

/** 33단계: 단축키 목록 화면 내용 */
function renderHotkeyList(body: HTMLElement) {
  body.textContent = "";
  const table = (title: string, rows: [string, string][]) => {
    const h = document.createElement("h3");
    h.textContent = title;
    const t = document.createElement("table");
    t.className = "hk-table";
    for (const [k, v] of rows) {
      const tr = t.insertRow();
      tr.insertCell().textContent = k;
      tr.insertCell().textContent = v;
    }
    const wrap = document.createElement("div");
    wrap.append(h, t);
    return wrap;
  };
  const cols = document.createElement("div");
  cols.className = "hk-cols";
  for (const g of KEY_LIST) cols.append(table(g.group, g.keys));
  for (const m of BUILD_MENUS) {
    const rows = BUILD_HOTKEYS[m.id].map(([k, kind]) => [`${m.key} → ${k}`, `${BUILDINGS[kind].icon} ${BUILDINGS[kind].name}${BUILDINGS[kind].adventureOnly ? " (모험)" : ""}`] as [string, string]);
    cols.append(table(`${m.icon} ${m.name} (${m.key})`, rows));
  }
  body.append(cols);
}
