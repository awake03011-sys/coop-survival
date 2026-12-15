import { codeLabel, KEY_ACTIONS, KEY_GROUP_NAMES, type KeyGroup } from "../../../shared/src/data/hotkeys";
import { sfx } from "../audio/sfx";
import { getBinds, keyCode, onKeysChange, resetKeys, setCapturing, setKey } from "../keymap";

/**
 * 39단계: 설정 → ⌨️ 키 설정
 *   항목을 누르고 원하는 키를 누르면 바뀜. 이미 쓰는 키면 "이미 ○○에 쓰고 있어요, 서로 바꿀까요?"
 *   기본값으로 되돌리기 · 브라우저에 저장 (keymap.ts)
 */
let root: HTMLDivElement | undefined;
let waiting: { id: string; btn: HTMLButtonElement } | undefined;

export function isKeySettingsOpen() {
  return !!root && !root.hidden;
}

export function openKeySettings() {
  if (!root) build();
  render();
  root!.hidden = false;
}

export function closeKeySettings() {
  stopWaiting();
  if (root) root.hidden = true;
}

function build() {
  root = document.createElement("div");
  root.id = "key-settings";
  root.hidden = true;
  root.innerHTML = `
    <div class="modal-card guide-card ks-card">
      <h2>⌨️ 키 설정</h2>
      <p class="ks-help">바꿀 동작을 누르고 원하는 키를 누르세요 · Esc = 그만두기</p>
      <div class="ks-body"></div>
      <div class="ks-ask" hidden><span class="ks-ask-text"></span>
        <button type="button" class="title-btn primary ks-swap">서로 바꾸기</button>
        <button type="button" class="title-btn ghost ks-no">그만두기</button></div>
      <div class="ks-foot">
        <button type="button" class="title-btn ghost ks-reset">기본값으로 되돌리기</button>
        <button type="button" class="title-btn primary ks-close">닫기</button>
      </div>
    </div>`;
  document.body.append(root);
  root.querySelector(".ks-close")!.addEventListener("click", () => closeKeySettings());
  root.querySelector(".ks-reset")!.addEventListener("click", () => {
    sfx.click();
    resetKeys();
  });
  root.addEventListener("click", (e) => {
    if (e.target === root) closeKeySettings();
  });
  onKeysChange(() => isKeySettingsOpen() && render());
  // 다음 키 받기 (게임·다른 창보다 먼저)
  window.addEventListener(
    "keydown",
    (e) => {
      if (!waiting) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      const w = waiting;
      if (e.code === "Escape") return stopWaiting();
      stopWaiting();
      const clash = setKey(w.id, e.code);
      if (!clash) return sfx.click();
      ask(w.id, e.code, clash.name, !!clash.fixed || (clash.alt ?? []).includes(e.code));
    },
    { capture: true },
  );
}

function ask(id: string, code: string, otherName: string, cannot: boolean) {
  const box = root!.querySelector<HTMLDivElement>(".ks-ask")!;
  const text = box.querySelector(".ks-ask-text")!;
  const swap = box.querySelector<HTMLButtonElement>(".ks-swap")!;
  text.textContent = cannot ? `${codeLabel(code)} 키는 이미 "${otherName}"에 쓰고 있어서 바꿀 수 없어요` : `${codeLabel(code)} 키는 이미 "${otherName}"에 쓰고 있어요, 서로 바꿀까요?`;
  swap.hidden = cannot;
  box.hidden = false;
  swap.onclick = () => {
    box.hidden = true;
    setKey(id, code, true);
    sfx.click();
  };
  box.querySelector<HTMLButtonElement>(".ks-no")!.onclick = () => (box.hidden = true);
}

function stopWaiting() {
  if (waiting) waiting.btn.classList.remove("waiting");
  waiting = undefined;
  setCapturing(false);
  if (root && isKeySettingsOpen()) render();
}

function render() {
  const body = root!.querySelector(".ks-body")!;
  body.textContent = "";
  const binds = getBinds();
  for (const g of Object.keys(KEY_GROUP_NAMES) as KeyGroup[]) {
    const sec = document.createElement("div");
    sec.className = "ks-group";
    const h = document.createElement("h3");
    h.textContent = KEY_GROUP_NAMES[g];
    sec.append(h);
    for (const a of KEY_ACTIONS.filter((x) => x.group === g)) {
      const row = document.createElement("div");
      row.className = "ks-row";
      row.dataset.action = a.id;
      const name = document.createElement("span");
      name.className = "ks-name";
      name.textContent = a.name;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ks-key" + (binds[a.id] ? " changed" : "");
      btn.textContent = codeLabel(keyCode(a.id));
      btn.disabled = !!a.fixed;
      btn.addEventListener("click", () => {
        if (waiting) stopWaiting();
        root!.querySelector<HTMLDivElement>(".ks-ask")!.hidden = true;
        waiting = { id: a.id, btn };
        setCapturing(true);
        btn.classList.add("waiting");
        btn.textContent = "키를 누르세요…";
      });
      row.append(name, btn);
      if (a.alt?.length) {
        const alt = document.createElement("small");
        alt.className = "ks-alt";
        alt.textContent = `+ ${a.alt.map(codeLabel).join(" · ")}`;
        row.append(alt);
      }
      sec.append(row);
    }
    body.append(sec);
  }
}
