import { EMOTE_IDS, EMOTES, EmoteId } from "../../../shared/src/constants";
import { sfx } from "../audio/sfx";

const $id = (id: string) => document.getElementById(id)!;

let open = false;

export function isEmotePickerOpen() {
  return open;
}

/**
 * 15단계: 이모티콘 고르기 — T 키(폰은 😊 버튼)로 열고, 하나 누르면 머리 위에 2초.
 */
export function setupEmotePicker(send: (emote: EmoteId) => void) {
  const picker = $id("emote-picker");
  const btn = $id("btn-emote") as HTMLButtonElement;
  btn.hidden = false;
  for (const id of EMOTE_IDS) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.emote = id;
    b.title = EMOTES[id].name;
    const img = document.createElement("img");
    img.src = `assets/sprites/emotes/${id}.png`;
    img.alt = EMOTES[id].name;
    const label = document.createElement("span");
    label.textContent = EMOTES[id].name;
    b.append(img, label);
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      send(id);
      setOpen(false);
    });
    picker.append(b);
  }
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleEmotePicker();
  });
}

function setOpen(v: boolean) {
  open = v;
  $id("emote-picker").hidden = !v;
}

export function toggleEmotePicker() {
  sfx.click();
  setOpen(!open);
}

export function closeEmotePicker() {
  setOpen(false);
}
