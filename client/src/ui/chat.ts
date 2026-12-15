import type { Room } from "colyseus.js";
import { isCapturing, isKey } from "../keymap";

const $id = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** 13-A: 채팅 — Enter(폰은 💬 버튼)로 입력, 왼쪽 아래에 최근 메시지, 머리 위 말풍선은 GameScene 이 그림 */
export interface ChatMessage {
  id: string;
  name: string;
  text: string;
  color: number;
}

const LOG_LINES = 5;
/** 이 시간이 지나면 로그 줄이 흐려짐 / 사라짐 (입력 중에는 모두 보임) */
const FADE_MS = 12000;
const PLAYER_CSS = ["#ff6b6b", "#5aa9ff", "#ffd34d", "#6bdc7b"];

export function setupChat(room: Room, onMessage: (m: ChatMessage) => void, onTyping: (typing: boolean) => void) {
  const root = $id("chat");
  const log = $id("chat-log");
  const form = $id<HTMLFormElement>("chat-form");
  const input = $id<HTMLInputElement>("chat-input");
  const btn = $id<HTMLButtonElement>("btn-chat");
  root.hidden = false;
  btn.hidden = false;

  const isOpen = () => !form.hidden;
  const open = (): void => {
    if (isOpen()) return;
    form.hidden = false;
    root.classList.add("typing");
    input.value = "";
    input.focus();
    document.body.classList.add("chatting");
    onTyping(true);
  };
  const close = () => {
    if (!isOpen()) return;
    form.hidden = true;
    root.classList.remove("typing");
    input.blur();
    document.body.classList.remove("chatting");
    onTyping(false);
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (text) room.send("chat", { text });
    close();
  });
  input.addEventListener("keydown", (e) => {
    e.stopPropagation(); // 게임 키(WASD 등)로 새지 않게
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  });
  btn.addEventListener("click", () => (isOpen() ? close() : open()));

  // Enter 로 열기 (다른 입력창에 글 쓰는 중이거나 시작 화면이면 무시)
  window.addEventListener(
    "keydown",
    (e) => {
      if (!isKey(e, "chat") || e.repeat || e.isComposing || isCapturing()) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      if (!$id("title").hidden) return;
      e.preventDefault();
      open();
    },
    true,
  );

  const lines: { el: HTMLElement; at: number }[] = [];
  const add = (m: ChatMessage) => {
    const el = document.createElement("div");
    el.className = "chat-line";
    const name = document.createElement("b");
    name.textContent = m.name;
    name.style.color = PLAYER_CSS[m.color % PLAYER_CSS.length];
    const text = document.createElement("span");
    text.textContent = ` ${m.text}`; // textContent: 글자가 HTML 로 해석되지 않음
    el.append(name, text);
    log.append(el);
    lines.push({ el, at: performance.now() });
    while (lines.length > LOG_LINES) lines.shift()!.el.remove();
    onMessage(m);
  };
  room.onMessage("chat", (m: ChatMessage) => add(m));

  // 오래된 줄은 흐리게
  setInterval(() => {
    const now = performance.now();
    for (const l of lines) l.el.classList.toggle("old", now - l.at > FADE_MS);
  }, 1000);

  return { isOpen, open, close };
}
