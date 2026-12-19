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
  PLAYER_MAX_HP,
  skillStatsText,
  type SkillDef,
} from "../../../shared/src/constants";
import { isRevealPlaying, playHiddenReveal } from "./hiddenReveal";
import { showToast } from "./hud";
import { label as keyLabel } from "../keymap";
import { type AchStats, achProgress, emptyAchStats, HIDDEN_ACH } from "../../../shared/src/data/achievements";
import { HIDDEN_BONUS } from "../../../shared/src/data/hiddenPlus";

const KEY = "coop-survival.class";
/**
 * 55-8단계: 숨은 친구는 사람마다 업적으로 영구 해금 — 해금 여부는 서버 기록(내 Player.unlocked 비트)에만 있음.
 * 39단계의 브라우저 해금 기록은 더 쓰지 않고 지움.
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

/** 64단계: 지난번 보조 직업 ("" = 없음 · 68단계: null = 아직 안 고름) */
const KEY_SUB = "coop-survival.class2";
function lastSub(): ClassId | "" | null {
  try {
    const v = window.localStorage.getItem(KEY_SUB);
    if (v === null) return null;
    return isClassId(v) ? v : "";
  } catch {
    return null;
  }
}

function remember(cls: ClassId) {
  try {
    window.localStorage.setItem(KEY, cls);
  } catch {
    // 저장 못 해도 게임에는 지장 없음
  }
}

/**
 * 직업 선택.
 * - 접속 직후: 카드 모달 (고를 때까지 표시)
 * - 게임 오버 화면: "다음 판 직업" 버튼 줄
 */
export function setupClassPicker(room: Room) {
  const $ = getStateCallbacks(room);
  /** 55-8단계: 내가 업적으로 해금한 숨은 친구 (서버가 준 내 Player.unlocked 비트) */
  const myOpen = (key: HiddenKey) => ((Number(room.state.players.get(room.sessionId)?.unlocked) || 0) & HIDDEN_BIT[key]) !== 0;
  /** 고를 수 있는 직업인가 (숨은 친구는 해금한 뒤에만) */
  const canPick = (id: ClassId) => {
    const key = hiddenKeyOf(id);
    return !key || myOpen(key);
  };
  /** 55-8단계: 서버가 보내 준 내 업적 기록 (잠긴 칸을 누르면 조건 · 진행도) */
  let achStats: AchStats = emptyAchStats();
  const modal = $id("class-modal");
  const cards = $id("class-cards");
  const row = $id("gameover-class");

  // 64단계: 보조 직업 (혼자 할 때 [직업 바꾸기]로 바꿔 씀)
  // 68단계: 순서 ① 주 직업 카드 → ② 보조 직업 → ③ [▶ 시작] (카드를 눌러도 바로 시작하지 않음)
  let sub: ClassId | "" | null = lastSub();
  let main: ClassId | undefined;
  const subRow = document.createElement("div");
  subRow.id = "class-sub";
  subRow.className = "class-sub";
  const subLabel = document.createElement("span");
  subLabel.className = "cs-label";
  subLabel.textContent = "🎒 보조 직업:";
  subLabel.title = "혼자 할 때 화면의 [직업 바꾸기]로 주 직업과 바꿔 쓸 수 있어요 (혼자 시작해 보조 직업을 고르면 나중에 사람이 들어와도 계속 · 여럿이 시작한 판은 주 직업만)";
  subRow.append(subLabel);
  const subChips = new Map<string, HTMLButtonElement>();
  const markSub = () => refreshSteps();
  const addSubChip = (id: ClassId | "") => {
    if (subChips.has(id)) return;
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.sub = id;
    b.textContent = id ? CLASSES[id].icon : "없음";
    b.title = id ? `${CLASSES[id].name} (보조 직업)` : "보조 직업 없이";
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (id && id === main) return showToast("주 직업과 보조 직업은 달라야 해요");
      sub = id;
      try {
        window.localStorage.setItem(KEY_SUB, id);
      } catch {
        // 저장 못 해도 괜찮음
      }
      markSub();
    });
    subRow.append(b);
    subChips.set(id, b);
    markSub();
  };
  const subHint = document.createElement("small");
  subHint.className = "cs-hint";
  // 68단계: 단계 안내 · [▶ 시작] 줄 (카드 아래)
  const startRow = document.createElement("div");
  startRow.id = "class-start-row";
  const summary = document.createElement("span");
  summary.className = "cs-summary";
  const startBtn = document.createElement("button");
  startBtn.type = "button";
  startBtn.id = "class-start";
  startBtn.textContent = "▶ 시작";
  startRow.append(summary, startBtn);
  cards.after(subRow);
  subRow.after(subHint);
  subHint.after(startRow);

  const choose = (cls: ClassId) => {
    remember(cls);
    const cls2 = sub && sub !== cls && canPick(sub) ? sub : undefined;
    room.send("chooseClass", cls2 ? { cls, cls2 } : { cls });
  };
  const ready = () => !!main && sub !== null && sub !== main;
  /** 68단계: 지금 단계에 맞게 카드 · 보조 칩 · 시작 버튼 */
  function refreshSteps() {
    cardOf.forEach((c, k) => c.classList.toggle("selected", k === main));
    subChips.forEach((b, k) => {
      const same = !!k && k === main;
      b.classList.toggle("on", k === sub);
      b.classList.toggle("same", same);
      b.disabled = same;
      b.title = same ? `${CLASSES[k as ClassId].name} — 주 직업과 같아서 고를 수 없어요` : k ? `${CLASSES[k as ClassId].name} (보조 직업)` : "보조 직업 없이";
    });
    subRow.classList.toggle("step-on", !!main && sub === null);
    modal.dataset.step = !main ? "1" : sub === null ? "2" : "3";
    subHint.textContent = !main ? "① 위에서 주 직업을 골라 주세요" : sub === null ? "② 보조 직업을 골라 주세요 (없어도 돼요)" : "③ [▶ 시작] 을 누르면 시작해요";
    const nm = (id: ClassId | "" | null | undefined) => (id ? `${CLASSES[id].icon} ${CLASSES[id].name}` : id === "" ? "없음" : "—");
    summary.textContent = `주 직업: ${nm(main)} · 보조: ${nm(sub)}`;
    startBtn.disabled = !ready();
    detail.querySelectorAll<HTMLButtonElement>(".cd-go").forEach((g) => (g.disabled = !ready()));
  }
  const selectMain = (id: ClassId) => {
    main = id;
    if (sub === id) sub = null;
    refreshSteps();
  };
  const start = () => {
    if (!main) return showToast("먼저 주 직업을 골라 주세요");
    if (sub === null) return showToast("보조 직업을 골라 주세요 (없음도 돼요)");
    choose(main);
  };
  startBtn.addEventListener("click", start);

  // 41단계: 작은 카드 (아이콘 · 이름 · 한 줄) — 자세한 설명은 아래 칸에 펼침
  // PC: 마우스를 올리면 펼쳐지고 누르면 시작 · 터치: 한 번 누르면 펼쳐지고, 한 번 더(또는 "시작") 누르면 시작
  const detail = document.createElement("div");
  detail.id = "class-detail";
  detail.hidden = true;
  startRow.after(detail); // 68단계: 카드 → 보조 직업 → [▶ 시작] → 자세한 설명
  let openId: ClassId | undefined;
  const showDetail = (id: ClassId | undefined, pinned: boolean) => {
    if (!id) {
      detail.hidden = true;
      openId = undefined;
      cardOf.forEach((c) => c.classList.remove("open"));
      return;
    }
    const card = cardOf.get(id);
    if (card?.classList.contains("locked")) return showLocked(id);
    const more = card?.querySelector(".c-more");
    if (!card || !more) return;
    detail.innerHTML = "";
    const head = document.createElement("div");
    head.className = "cd-head";
    head.textContent = `${CLASSES[id].icon} ${CLASSES[id].name}`;
    detail.append(head, ...[...more.children].map((n) => n.cloneNode(true)));
    if (pinned) {
      // 터치: 설명 아래에도 [▶ 시작] (손가락이 닿는 곳) · PC 는 위의 [▶ 시작] 줄만
      if (touchNow()) {
        const go = document.createElement("button");
        go.type = "button";
        go.className = "cd-go";
        go.textContent = "▶ 시작";
        go.disabled = !ready();
        go.addEventListener("click", start);
        detail.append(go);
      }
      openId = id;
      cardOf.forEach((c, k) => c.classList.toggle("open", k === id));
    }
    detail.dataset.cls = id;
    detail.hidden = false;
    // 낮은 화면(가로 폰): 펼친 설명이 창 아래로 넘치면 창 안에서만 내려 보여 줌 (페이지는 안 움직임)
    if (pinned && touchNow()) {
      const box = modal.querySelector<HTMLElement>(".modal-card");
      if (box && box.scrollHeight > box.clientHeight) box.scrollTop = box.scrollHeight;
    }
  };
  /** 55-8단계: 잠긴 숨은 친구 — 조건과 지금까지 모은 수 (예: 몬스터 3,240 / 10,000) */
  const showLocked = (id: ClassId) => {
    const key = hiddenKeyOf(id);
    if (!key) return;
    const pr = achProgress(key, achStats);
    detail.innerHTML = "";
    const line = (cls: string, text: string) => {
      const el = document.createElement("span");
      el.className = cls;
      el.textContent = text;
      detail.append(el);
    };
    line("cd-head", "❓ 아직 만나지 못한 숨은 친구");
    line("c-desc cd-cond", `🏆 해금 조건: ${HIDDEN_ACH[key].text}`);
    line("c-desc cd-prog", `지금까지: ${pr.line}`);
    if (pr.detail) line("c-desc cd-prog-detail", pr.detail);
    const bar = document.createElement("span");
    bar.className = "cd-bar";
    const fill = document.createElement("i");
    fill.style.width = `${Math.round(Math.min(1, pr.cur / pr.goal) * 100)}%`;
    bar.append(fill);
    detail.append(bar);
    line("c-desc", "여러 판에 걸쳐 쌓여요 · 한 번 해금하면 계속 고를 수 있어요");
    openId = id;
    cardOf.forEach((c, k) => c.classList.toggle("open", k === id));
    detail.dataset.cls = id;
    detail.hidden = false;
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
  /** 55-8단계: 아직 잠긴 숨은 친구 칸 — "?" (누르면 조건 · 진행도) */
  const addLockedCard = (id: ClassId) => {
    if (cardOf.has(id)) return;
    const card = document.createElement("button");
    card.type = "button";
    card.className = "class-card hidden-friend locked";
    card.dataset.cls = id;
    card.dataset.locked = "1";
    card.setAttribute("aria-label", "잠긴 숨은 친구 — 해금 조건 보기");
    for (const [cls, text] of [["c-icon c-q", "?"], ["c-name", "???"], ["c-short", "숨은 친구"]]) {
      const el = document.createElement("span");
      el.className = cls;
      el.textContent = text;
      card.append(el);
    }
    card.addEventListener("click", () => (openId === id ? showDetail(undefined, false) : showLocked(id)));
    cards.append(card);
    cardOf.set(id, card);
    layoutCards();
  };
  const layoutCards = () => {
    // 43단계: 9개부터는 두 줄 (PC 5칸 · 폰 세로 3칸 · 가로 폰은 한 줄)
    const n = cardOf.size;
    cards.style.setProperty("--cols", String(n <= 8 ? n : Math.ceil(n / 2)));
    cards.style.setProperty("--n", String(n));
    cards.dataset.n = String(n);
    placeFox();
  };
  const addCard = (id: ClassId, fresh = false) => {
    const old = cardOf.get(id);
    if (old && !old.classList.contains("locked")) return;
    const def = CLASSES[id];
    const card = document.createElement("button");
    card.type = "button";
    card.className = "class-card";
    card.dataset.cls = id;
    card.classList.toggle("selected", id === main);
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
    // 64단계: 시작 체력 (데이터에서 자동)
    add(more, "c-stats", `❤️ 시작 최대 체력 ${PLAYER_MAX_HP + def.hpBonus}${def.damageTakenMul && def.damageTakenMul < 1 ? ` · 방어 받는 피해 -${Math.round((1 - def.damageTakenMul) * 100)}%` : ""}`);
    // 61단계: 모든 직업 스킬1(Q) · 스킬2(E) · 궁극기(R) — 64단계
    // 64단계: 스킬마다 숫자 한 줄 (shared 데이터에서 바로 · 값을 바꾸면 여기도 바뀜)
    const skillLine = (sk: SkillDef, key: string) => {
      add(more, "c-skill", `${sk.icon} ${sk.name} (${key}): ${sk.description}`);
      add(more, "c-stats", `📊 ${skillStatsText(sk)}`);
    };
    skillLine(def.skill, keyLabel("skill"));
    if (def.skill2) skillLine(def.skill2, keyLabel("skill2"));
    if (def.ult) skillLine(def.ult, `궁극기 ${keyLabel("ult")}`);
    if (def.hidden) add(more, "c-desc", `${HIDDEN_BONUS.label}: 이 친구로 끝낸 판은 환생 포인트 +${HIDDEN_BONUS.pct}%`);
    if (def.tteok) add(more, "c-desc", "🍡 떡 던지기: 맞은 몬스터 2초 느려짐 · 아군이 맞으면 체력 조금");
    if (def.puzzle) add(more, "c-desc", "❓ 이게 뭐지?: 처음 다가온 적은 1초 멍해짐 (적마다 한 번) · 🐾 옆으로 비켜서기(대시): 0.6초 무적");
    add(more, "c-level", `⬆️ 레벨업마다 ${CLASS_LEVEL_BONUS[id].text}`);
    card.append(more);
    card.addEventListener("click", () => {
      // 39-4단계: 게임 중 숨은 친구로 한 번 바꾸기는 바로
      if (swapTo) return choose(id);
      // 68단계: 누르면 주 직업으로 고르기만 (시작은 [▶ 시작])
      selectMain(id);
      showDetail(id, true);
    });
    card.addEventListener("mouseenter", () => {
      if (!touchNow() && !openId) showDetail(id, false);
    });
    card.addEventListener("mouseleave", () => {
      if (!touchNow() && !openId) showDetail(restId(), false);
    });
    // 숨은 친구는 맨 뒤 — 잠긴 "?" 칸이 있던 자리에 그대로
    if (old) {
      old.replaceWith(card);
      if (openId === id) showDetail(undefined, false);
    } else cards.append(card);
    cardOf.set(id, card);
    layoutCards();
  };
  for (const id of CLASS_IDS) if (canPick(id)) addCard(id);
  for (const id of CLASS_IDS) if (!canPick(id)) addLockedCard(id);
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
  addSubChip("");
  for (const id of CLASS_IDS) if (canPick(id)) addSubChip(id);
  refreshSteps();
  (window as unknown as { __classStep?: () => unknown }).__classStep = () => ({ main, sub, ready: ready(), step: modal.dataset.step });

  /** 해금되면 직업 칸·다음 판 버튼에 히든 친구 추가 */
  const showHidden = (cls: ClassId, fresh: boolean) => {
    addCard(cls, fresh);
    addRowButton(cls);
    addSubChip(cls);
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
    startRow.hidden = false;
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
    startRow.hidden = true;
    cardOf.forEach((c, k) => c.classList.toggle("swap-ok", k === cls));
    keepBtn.hidden = false;
    modal.hidden = false;
    showToast(`${CLASSES[cls].icon} 지금 ${CLASSES[cls].name}(으)로 바꿀 수 있어요 (한 번만)`, 3200);
  };

  $(room.state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId !== room.sessionId) return;
    $(player).listen("picking", (picking: boolean) => {
      if (swapTo && !picking) return;
      if (picking && modal.hidden) {
        // 68단계: 고르기 화면을 새로 열 때마다 ① 주 직업부터
        main = undefined;
        refreshSteps();
      }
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

  // ── 55-8단계: 숨은 친구는 업적으로 영구 해금 (서버가 세고 서버에 저장) ──
  // 들어올 때 서버 기록에서 내 unlocked 비트가 옴 → 해금한 친구는 바로 고를 수 있게
  const syncUnlocked = () => {
    if (isRevealPlaying()) return;
    for (const key of Object.keys(HIDDEN_OF) as HiddenKey[]) if (myOpen(key)) showHidden(HIDDEN_OF[key], false);
  };
  $(room.state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId === room.sessionId) $(player).listen("unlocked" as never, syncUnlocked);
  });
  room.onMessage("achInfo", (e: { stats?: AchStats }) => {
    if (e?.stats) achStats = { ...emptyAchStats(), ...e.stats, gather: { ...emptyAchStats().gather, ...(e.stats.gather ?? {}) } };
    (window as unknown as { __ach?: AchStats }).__ach = achStats;
    if (openId && cardOf.get(openId)?.classList.contains("locked")) showLocked(openId);
  });
  // 64단계: 해금 연출 나누기 — 판 도중엔 짧은 한 줄만, 큰 연출은 다음에 직업 고르기 화면을 열 때 한 번
  const bigReveal = (cls: ClassId) => {
    const key = hiddenKeyOf(cls) ?? "moon";
    const me = room.state.players.get(room.sessionId);
    showToast(`🏆 업적 달성! ${HIDDEN_ACH[key].text} — 숨은 친구 ${CLASSES[cls].icon} ${CLASSES[cls].name} 해금`, 5000);
    playHiddenReveal({
      cls,
      names: me?.name ? [me.name] : [],
      onSlot: () => showHidden(cls, true),
    });
  };
  const playPending = () => {
    const list = takePendingReveals();
    if (!list.length) return;
    // 여러 명이면 하나씩 (앞 연출이 끝난 뒤)
    const next = () => {
      const cls = list.shift();
      if (!cls) return;
      if (isRevealPlaying()) {
        list.unshift(cls);
        return void setTimeout(next, 800);
      }
      bigReveal(cls);
      if (list.length) setTimeout(next, 1500);
    };
    next();
  };
  $(room.state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId !== room.sessionId) return;
    $(player).listen("picking", (picking: boolean) => {
      if (picking) setTimeout(playPending, 400);
    });
  });
  room.onMessage("achUnlock", (e: { key?: string; cls?: string }) => {
    const cls: ClassId = isClassId(e.cls) && CLASSES[e.cls].hidden ? e.cls : HIDDEN_OF.moon;
    const me = room.state.players.get(room.sessionId);
    if (me?.picking) return bigReveal(cls); // 직업 고르는 화면이면 바로 큰 연출
    // 판 도중: 싸움을 방해하지 않게 한 줄만 · 직업 칸은 조용히 열어 둠
    addPendingReveal(cls);
    showHidden(cls, false);
    showToast("🎉 새 친구가 해금됐어요!", 2600);
    (window as unknown as { __unlockLine?: number }).__unlockLine = ((window as unknown as { __unlockLine?: number }).__unlockLine ?? 0) + 1;
  });
  void offerSwap;
}

/** 64단계: 판 도중에 해금한 숨은 친구 — 다음 직업 고르기 화면에서 큰 연출 (브라우저에 기억) */
const PENDING_REVEAL = "coop-survival.pendingReveal.v1";
function readPending(): ClassId[] {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_REVEAL) ?? "[]");
    return Array.isArray(v) ? v.filter((c): c is ClassId => isClassId(c) && !!CLASSES[c].hidden) : [];
  } catch {
    return [];
  }
}
function addPendingReveal(cls: ClassId) {
  const list = readPending();
  if (!list.includes(cls)) list.push(cls);
  try {
    localStorage.setItem(PENDING_REVEAL, JSON.stringify(list));
  } catch {
    /* 저장 못 하면 연출만 빠짐 */
  }
}
function takePendingReveals(): ClassId[] {
  const list = readPending();
  try {
    localStorage.removeItem(PENDING_REVEAL);
  } catch {
    /* 그대로 */
  }
  return list;
}
