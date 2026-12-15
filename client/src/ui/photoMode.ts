import Phaser from "phaser";
import { getSettings } from "../settings";
import { isCapturing, isKey } from "../keymap";

/**
 * 33단계: 스팀 사진 준비
 *   F9  = 화면 위 UI 를 모두 숨기기 / 다시 보이기 (설정에 따라 머리 위 이름표·체력바도)
 *   F12 = 지금 게임 화면을 PNG 로 저장
 * 이름표·체력바는 그리기 직전 검사(willRender)에서 빼서, 게임 상태(보이기 여부)는 건드리지 않는다.
 */
let on = false;
let patched = false;

export function isPhotoMode() {
  return on;
}

const hideNames = () => on && getSettings().photoHideNames;
const hideBars = () => on && getSettings().photoHideBars;

/** 글자(이름표·데미지 숫자·광석 이름 …)는 사진 모드에서 그리지 않음 */
function patchText() {
  if (patched) return;
  patched = true;
  for (const C of [Phaser.GameObjects.Text, Phaser.GameObjects.BitmapText] as unknown as { prototype: Phaser.GameObjects.GameObject }[]) {
    const orig = C.prototype.willRender;
    C.prototype.willRender = function (this: Phaser.GameObjects.GameObject, cam: Phaser.Cameras.Scene2D.Camera) {
      return !hideNames() && orig.call(this, cam);
    };
  }
}

/** 체력바 그림을 사진 모드에서 빼기 (HealthBar 가 부름) */
export function markHealthBar(img: Phaser.GameObjects.Image) {
  const orig = img.willRender.bind(img);
  img.willRender = (cam: Phaser.Cameras.Scene2D.Camera) => !hideBars() && orig(cam);
}

export function setPhotoMode(v: boolean) {
  on = v;
  document.body.classList.toggle("photo-mode", v);
}

let current: Phaser.Game | null = null;
let listening = false;

/** 판을 시작할 때마다 부름 (사진 모드는 꺼진 채 시작) */
export function setupPhotoMode(game: Phaser.Game) {
  patchText();
  current = game;
  setPhotoMode(false);
  if (listening) return;
  listening = true;
  window.addEventListener(
    "keydown",
    (e) => {
      const photo = isKey(e, "photo");
      if (isCapturing() || (!photo && !isKey(e, "screenshot"))) return;
      e.preventDefault(); // F12 = 개발자 도구 대신 사진 저장
      if (e.repeat || document.body.classList.contains("at-title")) return;
      if (photo) return setPhotoMode(!on);
      if (current) savePng(current);
    },
    { capture: true },
  );
}

/** 지금 화면 → PNG 파일 내려받기 */
export function savePng(game: Phaser.Game) {
  game.renderer.snapshot((img) => {
    const src = (img as HTMLImageElement).src;
    if (!src) return;
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const name = `goodnight-critters-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
    const a = document.createElement("a");
    a.href = src;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    const note = document.getElementById("photo-saved");
    if (note) {
      note.textContent = `📷 사진 저장: ${name}`;
      note.classList.remove("show");
      void note.offsetWidth;
      note.classList.add("show");
    }
    (window as unknown as { __lastPhoto?: string }).__lastPhoto = name;
  }, "image/png");
}
