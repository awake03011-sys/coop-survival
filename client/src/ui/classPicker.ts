import { getStateCallbacks, Room } from "colyseus.js";
import { PORTRAIT_CLASSES, portraitUrl } from "../assets/sprites";
import {
  CLASS_IDS,
  CLASS_LEVEL_BONUS,
  CLASSES,
  ClassId,
  DEFAULT_CLASS,
  HIDDEN_BIT,
  HIDDEN_OF,
  type HiddenKey,
  hiddenKeyOf,
  isClassId,
} from "../../../shared/src/constants";
import { isRevealPlaying, playHiddenReveal } from "./hiddenReveal";
import { showToast } from "./hud";
import { isKey } from "../keymap";
import { WHISPER_SWIPE_PX, whisper, whisper2, whisper3, whisper4, type WhisperRule, type WhisperStep } from "../../../shared/src/data/whisper";
import { HIDDEN_BONUS } from "../../../shared/src/data/hiddenPlus";

const KEY = "coop-survival.class";
/**
 * 39-4단계: 숨은 친구는 방(판)마다 — 해금 여부는 서버 방 상태(hidden 비트)에만 있음.
 * 39단계의 브라우저 영구 해금 기록은 더 쓰지 않고 지움.
 */
const OLD_HIDDEN_KEY = "coop-survival.hidden.v1";
try {
  window.localStorage.removeItem(OLD_HIDDEN_KEY);
} catch {
  // 못 지워도 더는 읽지 않음
}
const $id = (id: string) => document.getElementById(id)!;

/** 지난번에 고른 직업 (접속할 때 기본값으로 보냄 · 히든 직업은 방마다 새로 찾아야 해서 빼고) */
export function lastClass(): ClassId {
  try {
    const v = window.localStorage.getItem(KEY);
    return isClassId(v) && !CLASSES[v].hidden ? v : DEFAULT_CLASS;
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
// 40-2단계: 방향키 + WASD (늘) + 키 설정에서 바꾼 이동키 — 섞어 눌러도 같은 방향
const KEY_STEP: Record<string, WhisperStep> = {
  ArrowUp: "u",
  ArrowDown: "d",
  ArrowLeft: "l",
  ArrowRight: "r",
  KeyW: "u",
  KeyS: "d",
  KeyA: "l",
  KeyD: "r",
};
const MOVE_STEP: [string, WhisperStep][] = [
  ["up", "u"],
  ["down", "d"],
  ["left", "l"],
  ["right", "r"],
];
function keyStep(e: KeyboardEvent): WhisperStep | undefined {
  if (e.ctrlKey || e.altKey || e.metaKey) return undefined;
  for (const [id, d] of MOVE_STEP) if (isKey(e, id)) return d;
  return KEY_STEP[e.code];
}

/**
 * 직업 선택.
 * - 접속 직후: 카드 모달 (고를 때까지 표시)
 * - 게임 오버 화면: "다음 판 직업" 버튼 줄
 */
export function setupClassPicker(room: Room) {
  const $ = getStateCallbacks(room);
  /** 41단계: 방 상태 hidden 의 비트 (HIDDEN_BIT) */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const roomOpen = (key: HiddenKey) => ((Number((room.state as any).hidden) || 0) & HIDDEN_BIT[key]) !== 0;
  /** 고를 수 있는 직업인가 (히든은 이 방에서 찾은 뒤에만) */
  const canPick = (id: ClassId) => {
    const key = hiddenKeyOf(id);
    return !key || roomOpen(key);
  };
  const modal = $id("class-modal");
  const cards = $id("class-cards");
  const row = $id("gameover-class");

  const choose = (cls: ClassId) => {
    remember(cls);
    room.send("chooseClass", { cls });
  };

  // 41단계: 작은 카드 (아이콘 · 이름 · 한 줄) — 자세한 설명은 아래 칸에 펼침
  // PC: 마우스를 올리면 펼쳐지고 누르면 시작 · 터치: 한 번 누르면 펼쳐지고, 한 번 더(또는 "시작") 누르면 시작
  const detail = document.createElement("div");
  detail.id = "class-detail";
  detail.hidden = true;
  cards.after(detail);
  let openId: ClassId | undefined;
  const showDetail = (id: ClassId | undefined, pinned: boolean) => {
    if (!id) {
      detail.hidden = true;
      openId = undefined;
      cardOf.forEach((c) => c.classList.remove("open"));
      return;
    }
    const card = cardOf.get(id);
    const more = card?.querySelector(".c-more");
    if (!card || !more) return;
    detail.innerHTML = "";
    const head = document.createElement("div");
    head.className = "cd-head";
    head.textContent = `${CLASSES[id].icon} ${CLASSES[id].name}`;
    detail.append(head, ...[...more.children].map((n) => n.cloneNode(true)));
    if (pinned) {
      const go = document.createElement("button");
      go.type = "button";
      go.className = "cd-go";
      go.textContent = "▶ 이 친구로 시작";
      go.addEventListener("click", () => choose(id));
      detail.append(go);
      openId = id;
      cardOf.forEach((c, k) => c.classList.toggle("open", k === id));
    }
    detail.dataset.cls = id;
    detail.hidden = false;
    // 낮은 화면(가로 폰): 펼친 설명이 창 아래로 넘치면 창 안에서만 내려 보여 줌 (페이지는 안 움직임)
    if (pinned) {
      const box = modal.querySelector<HTMLElement>(".modal-card");
      if (box && box.scrollHeight > box.clientHeight) box.scrollTop = box.scrollHeight;
    }
  };
  const touchNow = () => document.body.classList.contains("touch");

  // 43단계: 직업 선택 창 오른쪽 아래 구석에서 빼꼼 보는 여우신사 (카드 창 뒤 · 카드를 가리지 않게)
  const fox = document.createElement("div");
  fox.id = "class-fox";
  fox.setAttribute("aria-hidden", "true");
  const foxArt = document.createElement("div");
  foxArt.className = "cf-art";
  const tie = document.createElement("div");
  tie.id = "fox-tie";
  foxArt.append(tie);
  fox.append(foxArt);
  modal.append(fox);
  const box = modal.querySelector<HTMLElement>(".modal-card")!;
  const FOX = 64;
  function placeFox() {
    if (modal.hidden) return;
    const r = box.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // 오른쪽에 자리가 있으면 창 오른쪽 끝 뒤에서, 없으면 창 아래 끝 밑에서 빼꼼 (머리는 늘 보이게)
    const side = vw - r.right >= 44;
    let x: number;
    let y: number;
    let front = false;
    if (side) {
      x = r.right - 10; // 창 안쪽 여백(12px)만큼만 겹침 → 카드와는 안 겹침
      y = Math.min(r.bottom - FOX - 6, vh - FOX - 2);
    } else {
      x = Math.min(r.right - FOX - 8, vw - FOX - 2);
      y = r.bottom - 6;
      if (y > vh - 44) {
        // 창 아래에 자리가 없으면 화면 아래 끝에서 머리만 (창 위에 · 카드 줄과 겹치지 않게는 CSS 여백으로)
        y = vh - 44;
        front = true;
      }
    }
    fox.classList.toggle("side", side);
    fox.classList.toggle("below", !side);
    fox.classList.toggle("front", front);
    fox.style.left = `${Math.round(Math.max(0, x))}px`;
    fox.style.top = `${Math.round(Math.max(0, y))}px`;
  }
  new ResizeObserver(placeFox).observe(box);
  window.addEventListener("resize", placeFox);
  new MutationObserver(() => {
    if (!modal.hidden) requestAnimationFrame(placeFox);
  }).observe(modal, { attributes: true, attributeFilter: ["hidden"] });
  // 가끔 나비넥타이 만지기 (걷기 그림 둘째 칸)
  const fidget = () => {
    if (!modal.hidden && !fox.classList.contains("away")) {
      foxArt.classList.add("tie");
      window.setTimeout(() => foxArt.classList.remove("tie"), 700);
    }
    window.setTimeout(fidget, 4500 + Math.random() * 2500);
  };
  window.setTimeout(fidget, 2500);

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
    const add = (parent: HTMLElement, cls: string, text: string) => {
      const el = document.createElement("span");
      el.className = cls;
      el.textContent = text;
      parent.append(el);
    };
    if (def.hidden) {
      card.classList.add("hidden-friend");
      if (fresh) card.classList.add("new");
    }
    // 47단계: 기본 캐릭터 6명은 새 큰 그림(<키>_portrait.png), 다른 숨은 친구는 걷기 첫 칸, 그림이 없으면 아이콘
    if ((PORTRAIT_CLASSES as readonly string[]).includes(id)) {
      const art = document.createElement("span");
      art.className = "c-art c-portrait";
      art.style.backgroundImage = `url(${portraitUrl(id)})`;
      card.append(art);
    } else if (def.hidden) {
      const art = document.createElement("span");
      art.className = "c-art";
      card.append(art);
    } else add(card, "c-icon", def.icon);
    add(card, "c-name", def.name);
    add(card, "c-short", def.short ?? def.description);
    // 자세한 설명 (카드 안에는 숨겨 두고, 펼칠 때 아래 칸으로 복사)
    const more = document.createElement("span");
    more.className = "c-more";
    add(more, "c-desc", def.description);
    add(more, "c-skill", `${def.skill.icon} ${def.skill.name} (${def.skill.cooldownMs / 1000}초): ${def.skill.description}`);
    if (def.skill2) add(more, "c-skill", `${def.skill2.icon} ${def.skill2.name} (두 번째 스킬 · ${def.skill2.cooldownMs / 1000}초): ${def.skill2.description}`);
    // 43-2단계: 세 번째 스킬 (숨은 친구) · 밤마다 1번
    if (def.skill3) add(more, "c-skill", `${def.skill3.icon} ${def.skill3.name} (세 번째 스킬 · ${def.skill3.nightOnce ? `밤마다 1번 · 낮 ${def.skill3.cooldownMs / 1000}초` : `${def.skill3.cooldownMs / 1000}초`}): ${def.skill3.description}`);
    if (def.skill4) add(more, "c-skill", `${def.skill4.icon} ${def.skill4.name} (네 번째 스킬 · ${def.skill4.cooldownMs / 60000}분): ${def.skill4.description}`);
    if (def.hidden) add(more, "c-desc", `${HIDDEN_BONUS.label}: 이 친구로 끝낸 판은 환생 포인트 +${HIDDEN_BONUS.pct}%`);
    if (def.tteok) add(more, "c-desc", "🍡 떡 던지기: 맞은 몬스터 2초 느려짐 · 아군이 맞으면 체력 조금");
    if (def.puzzle) add(more, "c-desc", "❓ 이게 뭐지?: 처음 다가온 적은 1초 멍해짐 (적마다 한 번) · 🐾 옆으로 비켜서기(대시): 0.6초 무적");
    add(more, "c-level", `⬆️ 레벨업마다 ${CLASS_LEVEL_BONUS[id].text}`);
    card.append(more);
    card.addEventListener("click", () => {
      if (touchNow() && openId !== id) return showDetail(id, true);
      choose(id);
    });
    card.addEventListener("mouseenter", () => {
      if (!touchNow() && !openId) showDetail(id, false);
    });
    card.addEventListener("mouseleave", () => {
      if (!touchNow() && !openId) showDetail(restId(), false);
    });
    // 히든 친구는 언제나 맨 뒤 (찾은 순서대로)
    cards.append(card);
    cardOf.set(id, card);
    // 43단계: 9개부터는 두 줄 (PC 5칸 · 폰 세로 3칸 · 가로 폰은 한 줄)
    const n = cardOf.size;
    cards.style.setProperty("--cols", String(n <= 8 ? n : Math.ceil(n / 2)));
    cards.style.setProperty("--n", String(n));
    cards.dataset.n = String(n);
    placeFox();
  };
  for (const id of CLASS_IDS) if (canPick(id)) addCard(id);
  // PC: 설명 칸은 늘 보임 (평소엔 지난번 직업) — 마우스를 올려도 카드 자리가 움직이지 않게
  const restId = () => (touchNow() ? undefined : cardOf.has(preselect) ? preselect : DEFAULT_CLASS);
  showDetail(restId(), false);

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
  const showHidden = (cls: ClassId, fresh: boolean) => {
    addCard(cls, fresh);
    addRowButton(cls);
  };

  // 39-4단계: 게임 중에 숨은 친구가 나타나면 직업 칸을 다시 열어 한 번만 그 친구로 바꿀 수 있게
  let swapTo: ClassId | undefined;
  const keepBtn = document.createElement("button");
  keepBtn.type = "button";
  keepBtn.id = "class-keep";
  keepBtn.textContent = "지금 직업 그대로 할게요";
  keepBtn.hidden = true;
  detail.after(keepBtn);
  const closeSwap = () => {
    if (!swapTo) return;
    swapTo = undefined;
    modal.classList.remove("swap");
    cardOf.forEach((c) => c.classList.remove("swap-ok"));
    keepBtn.hidden = true;
    const me = room.state.players.get(room.sessionId);
    modal.hidden = !me?.picking;
  };
  keepBtn.addEventListener("click", closeSwap);
  const offerSwap = (cls: ClassId) => {
    const me = room.state.players.get(room.sessionId);
    if (!me || me.picking || room.state.gameOver || me.cls === cls) return;
    swapTo = cls;
    modal.classList.add("swap");
    cardOf.forEach((c, k) => c.classList.toggle("swap-ok", k === cls));
    keepBtn.hidden = false;
    modal.hidden = false;
    showToast(`${CLASSES[cls].icon} 지금 ${CLASSES[cls].name}(으)로 바꿀 수 있어요 (한 번만)`, 3200);
  };

  $(room.state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId !== room.sessionId) return;
    $(player).listen("picking", (picking: boolean) => {
      if (swapTo && !picking) return;
      modal.hidden = !picking;
      showDetail(picking ? restId() : undefined, false);
    });
    $(player).listen("cls", (cls: string, prev: string | undefined) => {
      rowButtons.forEach((btn, id) =>
        btn.classList.toggle("selected", id === cls),
      );
      if (swapTo && cls === swapTo) closeSwap();
      if (prev !== undefined && isClassId(cls) && room.state.gameOver)
        showToast(`다음 판은 ${CLASSES[cls].icon} ${CLASSES[cls].name}!`);
    });
  });

  room.onMessage("classError", (e: { reason: string }) => showToast(e.reason));

  // ── 39단계: 숨은 친구 (41단계: 둘) ──
  // 해금 연출은 방 안 모두에게, 해금은 그 방(판) 전체에 (방 상태 hidden 비트 — 중간에 들어온 사람 · 이어하기도)
  $(room.state).listen("hidden" as never, () => {
    if (isRevealPlaying()) return;
    for (const key of Object.keys(HIDDEN_OF) as HiddenKey[]) if (roomOpen(key)) showHidden(HIDDEN_OF[key], false);
  });
  room.onMessage("hiddenReveal", (e: { cls?: string; by?: string[] }) => {
    const cls: ClassId = isClassId(e.cls) && CLASSES[e.cls].hidden ? e.cls : HIDDEN_OF.moon;
    const key = hiddenKeyOf(cls) ?? "moon";
    playHiddenReveal({
      cls,
      names: e.by,
      onSlot: () => {
        if (!roomOpen(key)) return;
        showHidden(cls, true);
        offerSwap(cls);
      },
    });
  });

  // 39-2단계: 한 사람 · 한 기기로 두 단계 (자세한 값은 whisper.ts).
  // 1단계 = 로고의 정해진 자리 누르기(마우스·손가락 모두), 2단계 = 방향 입력 (PC 방향키 · WASD · 터치 기기 스와이프)
  // 41단계: 비밀이 둘 — 자리와 순서가 다름. 둘째 단계는 첫 단계를 마친 비밀 하나만 받음
  const secrets: { key: HiddenKey; rule: WhisperRule; spot: string; taps: number[] }[] = [
    { key: "moon", rule: whisper(), spot: "class-moon", taps: [] },
    { key: "box", rule: whisper2(), spot: "class-critters", taps: [] },
    // 42단계: 셋째 비밀은 한 단계뿐 (자리 · 횟수는 whisper.ts) — 직업 선택 창이 열려 있을 때만
    { key: "admin", rule: whisper3(), spot: "set-version", taps: [] },
    // 43단계: 넷째 비밀도 한 단계뿐 (값은 whisper.ts)
    { key: "fox", rule: whisper4(), spot: "fox-tie", taps: [] },
  ];
  let armed: (typeof secrets)[number] | undefined;
  let armedAt = -Infinity;
  let seq: WhisperStep[] = [];
  const isArmed = () => !!armed && performance.now() - armedAt <= armed.rule.nextMs;
  const step = (d: WhisperStep) => {
    if (modal.hidden || !isArmed() || !armed) return;
    const steps = armed.rule.steps;
    seq.push(d);
    if (seq.length > steps.length) seq = seq.slice(-steps.length);
    if (seq.length === steps.length && seq.every((c, i) => c === steps[i])) {
      const key = armed.key;
      seq = [];
      armed = undefined;
      armedAt = -Infinity;
      room.send("secret", { s: 2, k: key });
    }
  };
  for (const sec of secrets) {
    const el = document.getElementById(sec.spot);
    el?.addEventListener("pointerdown", (e: PointerEvent) => {
      if (modal.hidden || !e.isTrusted) return;
      const now = performance.now();
      sec.taps = sec.taps.filter((t) => now - t <= sec.rule.tapMs);
      sec.taps.push(now);
      if (sec.taps.length >= sec.rule.taps) {
        for (const o of secrets) o.taps = [];
        seq = [];
        if (sec.rule.steps.length === 0) {
          armed = undefined;
          armedAt = -Infinity;
          room.send("secret", { s: 1, k: sec.key });
          return;
        }
        armed = sec;
        armedAt = now;
        room.send("secret", { s: 1, k: sec.key });
      }
    });
  }
  secretCleanup?.();
  const onKey = (e: KeyboardEvent) => {
    if (modal.hidden || !e.isTrusted || e.repeat) return;
    const d = keyStep(e);
    if (d) step(d);
    else if (isArmed()) seq = [];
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
