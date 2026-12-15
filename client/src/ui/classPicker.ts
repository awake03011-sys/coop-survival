import { getStateCallbacks, Room } from "colyseus.js";
import {
  CLASS_IDS,
  CLASS_LEVEL_BONUS,
  CLASSES,
  ClassId,
  DEFAULT_CLASS,
  HIDDEN_CLASS,
  isClassId,
} from "../../../shared/src/constants";
import { isRevealPlaying, playHiddenReveal } from "./hiddenReveal";
import { showToast } from "./hud";
import { WHISPER_SWIPE_PX, whisper, type WhisperStep } from "../../../shared/src/data/whisper";

const KEY = "coop-survival.class";
/** 39단계: 히든 직업 해금 (플레이어별 영구, 브라우저에 저장 · 서버 저장에도 기록) */
const HIDDEN_KEY = "coop-survival.hidden.v1";
const $id = (id: string) => document.getElementById(id)!;

export function isHiddenUnlocked(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markHiddenUnlocked() {
  try {
    window.localStorage.setItem(HIDDEN_KEY, "1");
  } catch {
    // 저장 못 해도 이번 접속 동안은 서버가 기억
  }
}

/** 고를 수 있는 직업인가 (히든은 해금한 뒤에만) */
const canPick = (id: ClassId) => !CLASSES[id].hidden || isHiddenUnlocked();

/** 지난번에 고른 직업 (접속할 때 기본값으로 보냄) */
export function lastClass(): ClassId {
  try {
    const v = window.localStorage.getItem(KEY);
    return isClassId(v) && canPick(v) ? v : DEFAULT_CLASS;
  } catch {
    return DEFAULT_CLASS;
  }
}

function remember(cls: ClassId) {
  try {
    window.localStorage.setItem(KEY, cls);
  } catch {
    // 저장 못 해도 게임에는 지장 없음
  }
}

/** 숨은 친구 둘째 단계: 방향키 → 방향 (규칙은 whisper.ts) */
const KEY_STEP: Record<string, WhisperStep> = { ArrowUp: "u", ArrowDown: "d", ArrowLeft: "l", ArrowRight: "r" };

/**
 * 직업 선택.
 * - 접속 직후: 카드 모달 (고를 때까지 표시)
 * - 게임 오버 화면: "다음 판 직업" 버튼 줄
 */
export function setupClassPicker(room: Room) {
  const $ = getStateCallbacks(room);
  const modal = $id("class-modal");
  const cards = $id("class-cards");
  const row = $id("gameover-class");

  const choose = (cls: ClassId) => {
    remember(cls);
    room.send("chooseClass", { cls });
  };

  const preselect = lastClass();
  const cardOf = new Map<ClassId, HTMLButtonElement>();
  const addCard = (id: ClassId, fresh = false) => {
    if (cardOf.has(id)) return;
    const def = CLASSES[id];
    const card = document.createElement("button");
    card.type = "button";
    card.className = "class-card";
    card.dataset.cls = id;
    card.classList.toggle("selected", id === preselect);
    const add = (cls: string, text: string) => {
      const el = document.createElement("span");
      el.className = cls;
      el.textContent = text;
      card.append(el);
    };
    if (def.hidden) {
      card.classList.add("hidden-friend");
      if (fresh) card.classList.add("new");
      const art = document.createElement("span");
      art.className = "c-art";
      card.append(art);
    } else add("c-icon", def.icon);
    add("c-name", def.name);
    add(
      "c-desc",
      def.hidden ? "🌟 유니콘의 모든 능력 + 달토끼 능력" : def.description,
    );
    add(
      "c-skill",
      `${def.skill.icon} ${def.skill.name} (${def.skill.cooldownMs / 1000}초): ${def.skill.description}`,
    );
    if (def.hidden && def.skill2)
      add(
        "c-skill",
        `${def.skill2.icon} ${def.skill2.name} (두 번째 스킬): ${def.skill2.description}`,
      );
    if (def.hidden && def.tteok)
      add(
        "c-desc",
        "🍡 떡 던지기: 맞은 몬스터 2초 느려짐 · 아군이 맞으면 체력 조금",
      );
    add("c-level", `⬆️ 레벨업마다 ${CLASS_LEVEL_BONUS[id].text}`);
    card.addEventListener("click", () => choose(id));
    cards.append(card);
    cardOf.set(id, card);
    cards.style.setProperty("--cols", String(cardOf.size));
  };
  for (const id of CLASS_IDS) if (canPick(id)) addCard(id);

  const label = document.createElement("span");
  label.textContent = "다음 판 직업:";
  row.append(label);
  const rowButtons = new Map<ClassId, HTMLButtonElement>();
  const addRowButton = (id: ClassId) => {
    if (rowButtons.has(id)) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.cls = id;
    btn.textContent = `${CLASSES[id].icon} ${CLASSES[id].name}`;
    btn.title = CLASSES[id].description;
    btn.addEventListener("click", () => choose(id));
    row.append(btn);
    rowButtons.set(id, btn);
  };
  for (const id of CLASS_IDS) if (canPick(id)) addRowButton(id);

  /** 해금되면 직업 칸·다음 판 버튼에 히든 친구 추가 */
  const showHidden = (fresh: boolean) => {
    addCard(HIDDEN_CLASS, fresh);
    addRowButton(HIDDEN_CLASS);
  };

  $(room.state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId !== room.sessionId) return;
    $(player).listen("picking", (picking: boolean) => {
      modal.hidden = !picking;
    });
    $(player).listen("cls", (cls: string, prev: string | undefined) => {
      rowButtons.forEach((btn, id) =>
        btn.classList.toggle("selected", id === cls),
      );
      if (prev !== undefined && isClassId(cls) && room.state.gameOver)
        showToast(`다음 판은 ${CLASSES[cls].icon} ${CLASSES[cls].name}!`);
    });
  });

  room.onMessage("classError", (e: { reason: string }) => showToast(e.reason));

  // ── 39단계: 숨은 친구 ──
  // 해금 연출은 방 안 모두에게, 해금(영구 저장)도 그 방에 있던 모두에게 (39-2단계)
  room.onMessage("hiddenUnlocked", (e: { quiet?: boolean }) => {
    markHiddenUnlocked();
    if (e.quiet || !isRevealPlaying()) showHidden(false);
  });
  room.onMessage("hiddenReveal", (e: { by?: string[] }) => {
    playHiddenReveal({
      names: e.by,
      onSlot: () => isHiddenUnlocked() && showHidden(true),
    });
  });

  // 39-2단계: 한 사람 · 한 기기로 두 단계 (자세한 값은 whisper.ts).
  // 1단계 = 로고 누르기(마우스·손가락 모두), 2단계 = 방향 입력 (PC 방향키 · 터치 기기 스와이프)
  const rule = whisper();
  let taps: number[] = [];
  let armedAt = -Infinity;
  let seq: WhisperStep[] = [];
  const armed = () => performance.now() - armedAt <= rule.nextMs;
  const step = (d: WhisperStep) => {
    if (modal.hidden || !armed()) return;
    seq.push(d);
    if (seq.length > rule.steps.length) seq = seq.slice(-rule.steps.length);
    if (seq.length === rule.steps.length && seq.every((c, i) => c === rule.steps[i])) {
      seq = [];
      armedAt = -Infinity;
      room.send("secret", { s: 2 });
    }
  };
  $id("class-moon").addEventListener("pointerdown", (e: PointerEvent) => {
    if (modal.hidden || !e.isTrusted) return;
    const now = performance.now();
    taps = taps.filter((t) => now - t <= rule.tapMs);
    taps.push(now);
    if (taps.length >= rule.taps) {
      taps = [];
      seq = [];
      armedAt = now;
      room.send("secret", { s: 1 });
    }
  });
  secretCleanup?.();
  const onKey = (e: KeyboardEvent) => {
    if (modal.hidden || !e.isTrusted || e.repeat) return;
    const d = KEY_STEP[e.code];
    if (d) step(d);
    else if (armed()) seq = [];
  };
  let start: { x: number; y: number } | undefined;
  const onTouchStart = (e: TouchEvent) => {
    if (modal.hidden || e.touches.length !== 1) return (start = undefined);
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const t = e.changedTouches[0];
    if (!start || !t || !e.isTrusted) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    start = undefined;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < WHISPER_SWIPE_PX) return; // 탭은 스와이프 아님
    step(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : dy > 0 ? "d" : "u");
  };
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
  window.addEventListener("touchend", onTouchEnd, { capture: true, passive: true });
  secretCleanup = () => {
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("touchstart", onTouchStart, true);
    window.removeEventListener("touchend", onTouchEnd, true);
  };
}

/** 방을 다시 열 때 이전 방의 입력 감시는 지움 */
let secretCleanup: (() => void) | undefined;
