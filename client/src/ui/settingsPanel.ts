import { sfx } from "../audio/sfx";
import { getBinds, label as keyLabel, onKeysChange } from "../keymap";
import { closeKeySettings, isKeySettingsOpen, openKeySettings } from "./keySettings";
import { onSettingsChange, setTutorialDone, updateSettings } from "../settings";
import { effectiveUiScale } from "./uiScale";
import { BUILD_HOTKEYS, BUILD_MENUS, BUILDINGS, keyListFor } from "../../../shared/src/constants";
import { showFoxTip } from "./foxTips";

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
  const floatBox = $id("set-floatstick") as HTMLInputElement;
  const hidePetsBox = $id("set-hidepets") as HTMLInputElement;
  const rangeBox = $id("set-range") as HTMLInputElement;
  const playTimeBox = $id("set-playtime") as HTMLInputElement;
  const autoMergeBox = $id("set-automerge") as HTMLInputElement;
  const cursorSel = $id("set-cursor") as HTMLSelectElement;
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
    floatBox.checked = s.floatStick;
    hidePetsBox.checked = s.hideOtherPets;
    rangeBox.checked = s.showRange;
    playTimeBox.checked = s.showPlayTime;
    cursorSel.value = String(s.cursorSize);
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
  floatBox.addEventListener("change", () => updateSettings({ floatStick: floatBox.checked }));
  hidePetsBox.addEventListener("change", () => updateSettings({ hideOtherPets: hidePetsBox.checked }));
  rangeBox.addEventListener("change", () => updateSettings({ showRange: rangeBox.checked }));
  playTimeBox.addEventListener("change", () => updateSettings({ showPlayTime: playTimeBox.checked }));
  cursorSel.addEventListener("change", () => updateSettings({ cursorSize: Number(cursorSel.value) }));
  // 50단계: 자동 합치기는 팀 설정 (게임 화면이 서버로 보내고, 서버 값이 바뀌면 다시 표시)
  autoMergeBox.addEventListener("change", () => window.dispatchEvent(new CustomEvent("automerge:set", { detail: autoMergeBox.checked })));
  window.addEventListener("automerge:state", (e) => (autoMergeBox.checked = (e as CustomEvent<boolean>).detail !== false));
  // 70단계: 게임 속도 (팀 설정 · 여럿이면 방장만) — 게임 화면이 서버로 보내고, 서버 값이 바뀌면 다시 표시
  const speedSel = $id("set-gamespeed") as HTMLSelectElement;
  speedSel.addEventListener("change", () => window.dispatchEvent(new CustomEvent("gamespeed:set", { detail: Number(speedSel.value) })));
  window.addEventListener("gamespeed:state", (e) => {
    const d = (e as CustomEvent<{ x: number; can: boolean; max: number }>).detail;
    speedSel.value = String(d.x);
    speedSel.disabled = !d.can;
    speedSel.title = d.can ? "" : "여럿이 할 때는 방장만 바꿀 수 있어요";
    for (const o of [...speedSel.options]) o.disabled = Number(o.value) > d.max;
  });
  const speedKey = () => ($id("set-gamespeed-key").textContent = keyLabel("gameSpeed"));
  speedKey();
  onKeysChange(speedKey);
  advBox.addEventListener("change", () => updateSettings({ advancedKeys: advBox.checked }));
  spaceBox.addEventListener("change", () => updateSettings({ spaceAttack: spaceBox.checked }));
  // 20단계: 조작법 그림
  $id("set-guide").addEventListener("click", () => {
    sfx.click();
    showFoxTip(document.getElementById("guide-tip"));
    guide.hidden = false;
  });
  guide.querySelector(".guide-close")!.addEventListener("click", () => (guide.hidden = true));
  guide.addEventListener("click", (e) => {
    if (e.target === guide) guide.hidden = true;
  });

  // 39단계: 키 설정
  $id("set-keys").addEventListener("click", () => {
    sfx.click();
    openKeySettings();
  });
  // 33단계: 단축키 목록 (데이터 파일에서 자동으로)
  const hkList = $id("hotkey-list");
  // 38단계: 조작법(도움말) 화면에도 전체 단축키 표
  const guideKeys = guide.querySelector<HTMLElement>(".guide-keys .hk-body");
  if (guideKeys) renderHotkeyList(guideKeys);
  // 39단계: 화면 아래 도움말 줄도 지금 키로
  const helpLine = () => {
    const h = document.getElementById("help");
    if (!h) return;
    const k = (id: string) => `<b>${keyLabel(id)}</b>`;
    h.innerHTML = `${["up", "left", "down", "right"].map(keyLabel).join("")} 이동 · 클릭 공격·채집 (건물·봇 클릭 = 고르기) · ${k("dash")}·${k("dash2")} 대시 · ${k("camSelf")} 내 위치 · ${k("interact")} 상호작용 · ${k("menu")} 메뉴 · ${k("skill")} 스킬 · ${k("skill2")} 두 번째 스킬 · ${k("ult")} 궁극기 · ${keyLabel("buildBasic")}·${keyLabel("buildDefense")}·${keyLabel("buildSpecial")} 건설 · 휠 확대 · ${keyLabel("chat")} 채팅 · Esc 닫기 · 설정 → 🎮 키 설정`;
  };
  helpLine();
  // 39단계: 키를 바꾸면 도움말 표 · 단축키 목록도 지금 키로
  onKeysChange(() => {
    helpLine();
    if (guideKeys) renderHotkeyList(guideKeys);
    if (!hkList.hidden) renderHotkeyList(hkList.querySelector(".hk-body")!);
  });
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
    tutorialBtn.textContent = "안내를 처음부터 다시 보여 줘요";
    setTimeout(() => (tutorialBtn.textContent = "안내 다시 보기"), 2000);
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
    if (isKeySettingsOpen()) {
      closeKeySettings();
      e.stopImmediatePropagation();
      return;
    }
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
  for (const g of keyListFor(getBinds())) cols.append(table(g.group, g.keys));
  for (const m of BUILD_MENUS) {
    const rows = BUILD_HOTKEYS[m.id].map(([k, kind]) => [`${keyLabel(m.action)} → ${k}`, `${BUILDINGS[kind].icon} ${BUILDINGS[kind].name}${BUILDINGS[kind].adventureOnly ? " (모험)" : ""}${BUILDINGS[kind].classOnly ? " (숨은 화가)" : ""}${BUILDINGS[kind].skyOnly ? " (용이 나와 있을 때)" : ""}`] as [string, string]);
    cols.append(table(`${m.icon} ${m.name} (${keyLabel(m.action)})`, rows));
  }
  body.append(cols);
}
