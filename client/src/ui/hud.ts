import { getStateCallbacks, Room } from "colyseus.js";
import { MAX_PLAYERS, MONSTERS, MonsterKind, RESOURCE_TYPE_IDS, RESOURCE_TYPES, weaponBonus } from "../../../shared/src/constants";
import { resIcon, setRich } from "./resIcons";

const $id = (id: string) => document.getElementById(id)!;

export function setupHud(room: Room) {
  const hud = $id("hud");
  const countEl = $id("player-count");
  const copyBtn = $id("copy-link") as HTMLButtonElement;

  hud.hidden = false;
  // 폰 화면에서 HUD 아래 요소들의 기준 (창고 줄이 줄바꿈되면 HUD 가 길어짐)
  const syncHudBottom = () => document.documentElement.style.setProperty("--hud-bottom", `${Math.round(hud.getBoundingClientRect().bottom)}px`);
  new ResizeObserver(syncHudBottom).observe(hud);
  syncHudBottom();
  $id("hp").hidden = false;
  $id("room-code").textContent = room.roomId;

  const $ = getStateCallbacks(room);
  const state = room.state;

  // ── 인원 ──
  const updateCount = () => (countEl.textContent = `${state.players.size}/${MAX_PLAYERS}`);
  $(state).players.onAdd(updateCount);
  $(state).players.onRemove(updateCount);
  updateCount();

  // ── 창고 (자원 데이터로 자동 생성) ──
  const row = $id("stock-row");
  const cells = new Map<string, HTMLElement>();
  for (const id of RESOURCE_TYPE_IDS) {
    const def = RESOURCE_TYPES[id];
    const span = document.createElement("span");
    span.title = def.label;
    span.dataset.res = id;
    span.append(resIcon(id));
    const b = document.createElement("b");
    b.id = `stock-${id}`;
    b.textContent = "0";
    span.append(b);
    row.append(span);
    cells.set(id, span);
    // 상위 자원(구리·금·수정)은 0개면 숨김
    if (def.hideWhenZero) span.hidden = true;
    $(state).listen(id, (v: number, prev: number) => {
      setStock(b, v, prev);
      span.classList.toggle("full", v >= state.storageCap);
      if (def.hideWhenZero) span.hidden = v <= 0;
    });
  }
  const cap = document.createElement("span");
  cap.className = "cap";
  cap.title = "자원 종류별 최대 보관량 (창고를 지으면 늘어나요)";
  row.append(cap);
  $(state).listen("storageCap", (v: number) => {
    cap.textContent = `📦${v}`;
    cells.forEach((span, id) => span.classList.toggle("full", state[id] >= v));
  });

  // ── 낮/밤 ──
  const updatePhase = () => {
    const night = state.phase === "night";
    $id("phase-label").textContent = `${night ? "🌙" : "☀️"} ${state.day}일차 ${night ? "밤" : "낮"}`;
    const sec = Math.ceil(state.phaseLeft / 1000);
    $id("phase-time").textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    hud.classList.toggle("night", night);
  };
  $(state).listen("phaseLeft", updatePhase);
  $(state).listen("day", updatePhase);
  // 새 판이 시작될 때도 phase 가 바뀌므로, 같은 패치에서 gameOver 가 풀렸으면 아침 안내는 생략
  let restartedAt = -Infinity;
  $(state).listen("phase", (phase: string, prev: string | undefined) => {
    updatePhase();
    if (prev === undefined || state.gameOver) return;
    setTimeout(() => {
      if (performance.now() - restartedAt < 1000) return;
      if (phase === "night") {
        // 날짜별 몹 조합: 오늘 밤 많이 나오는 몹
        const featured = String(state.featured ?? "").split(",").filter((k) => k in MONSTERS);
        const names = featured.map((k) => MONSTERS[k as MonsterKind].name).join(" · ");
        announce(`🌙 ${state.day}일차 밤`, names ? `오늘 밤엔 ${names} 무리가 많아요!` : "몬스터가 몰려옵니다! 모닥불 근처로 모이세요");
      }
      else announce(`☀️ ${state.day}일차 아침`, "살아남았어요! 몬스터가 사라졌어요");
    }, 0);
  });

  const monsterEl = $id("monster-count");
  const updateMonsters = () => {
    const n = state.monsters.size;
    monsterEl.hidden = n === 0;
    monsterEl.textContent = `👹 ${n}`;
  };
  $(state).monsters.onAdd(updateMonsters);
  $(state).monsters.onRemove(updateMonsters);

  // ── 무기 강화 단계 (대장간) ──
  const weaponEl = $id("weapon-level");
  $(state).listen("weaponLevel", (lv: number) => {
    weaponEl.hidden = lv <= 0;
    weaponEl.textContent = `⚒️${lv}강 +${weaponBonus(lv)}`;
  });

  // ── 낮 건너뛰기: 준비 완료 (전원이 누르면 바로 밤) ──
  const readyBtn = $id("btn-ready-night") as HTMLButtonElement;
  const readyCount = $id("ready-count");
  const updateReady = () => {
    const me = state.players.get(room.sessionId);
    const show = state.phase === "day" && !state.gameOver && !!me && !me.dead && !me.picking;
    readyBtn.hidden = !show;
    readyCount.textContent = `${state.readyCount}/${Math.max(1, state.readyNeeded)}`;
    readyBtn.classList.toggle("on", !!me?.nightReady);
    readyBtn.firstChild!.textContent = me?.nightReady ? "✅ 준비됨 " : "🌙 준비 ";
  };
  $(state).listen("readyCount", updateReady);
  $(state).listen("readyNeeded", updateReady);
  $(state).listen("phase", updateReady);
  $(state).listen("gameOver", updateReady);
  $(state).players.onAdd((player: any, sessionId: string) => {
    $(player).listen("picking", updateReady);
    $(player).listen("dead", updateReady);
    $(player).listen("nightReady", (ready: boolean, prev: boolean | undefined) => {
      updateReady();
      // 다른 사람이 준비하면 알림
      if (ready && prev === false && sessionId !== room.sessionId && state.phase === "day") {
        showToast(`🌙 ${player.name} 준비 완료 (${state.readyCount}/${state.readyNeeded}) · R 로 함께 준비`);
      }
    });
  });

  // ── 내 체력 / 유령 ──
  $(state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId !== room.sessionId) return;
    $(player).listen("maxHp", () => setHp(player.hp, player.maxHp));
    $(player).listen("hp", (hp: number, prev: number | undefined) => {
      setHp(hp, player.maxHp);
      if (prev !== undefined && hp < prev) hurtFlash();
    });
    $(player).listen("dead", (dead: boolean) => {
      $id("ghost-banner").hidden = !dead || state.gameOver;
    });
  });

  // ── 게임 오버 ──
  const updateGameOver = () => {
    const over = state.gameOver;
    $id("gameover").hidden = !over;
    if (!over) return;
    $id("ghost-banner").hidden = true;
    $id("announce").hidden = true;
    $id("gameover-day").textContent = `${state.day}일차 ${state.phase === "night" ? "밤" : "낮"}에 모두 쓰러졌어요`;
    $id("gameover-survived").textContent = String(state.survivedDays);
    $id("gameover-restart").textContent = `${state.restartIn}초 뒤 새 판이 시작돼요`;
  };
  $(state).listen("gameOver", (over: boolean, prev: boolean | undefined) => {
    updateGameOver();
    if (!over && prev) {
      restartedAt = performance.now();
      announce("새 판 시작!", `${state.day}일차 낮`);
    }
  });
  $(state).listen("restartIn", updateGameOver);

  copyBtn.addEventListener("click", async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${room.roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      flash(copyBtn, "복사됨!");
    } catch {
      window.prompt("이 링크를 친구에게 보내세요", url);
    }
  });
}

function setHp(hp: number, maxHp: number) {
  const ratio = Math.min(1, hp / Math.max(1, maxHp));
  const fill = $id("hp-fill");
  fill.style.width = `${ratio * 100}%`;
  fill.style.backgroundColor = ratio > 0.5 ? "#4cd964" : ratio > 0.25 ? "#ffcc00" : "#ff3b30";
  $id("hp-text").textContent = String(hp);
}

let hurtTimer: number | undefined;
function hurtFlash() {
  const el = $id("hurt-vignette");
  el.classList.add("on");
  window.clearTimeout(hurtTimer);
  hurtTimer = window.setTimeout(() => el.classList.remove("on"), 120);
}

/** 화면 가운데 큰 안내 (보스 등장 등) */
export function showAnnounce(title: string, sub: string) {
  announce(title, sub);
}

function announce(title: string, sub: string) {
  const el = $id("announce");
  el.innerHTML = "";
  el.append(title);
  const small = document.createElement("small");
  setRich(small, sub);
  el.append(small);
  el.hidden = true;
  void el.offsetWidth; // 애니메이션 재시작
  el.hidden = false;
}

function setStock(el: HTMLElement, value: number, prev: number | undefined) {
  el.textContent = String(value);
  if (prev !== undefined && value > prev) {
    el.classList.remove("bump");
    void el.offsetWidth; // 애니메이션 재시작
    el.classList.add("bump");
  }
}

function flash(btn: HTMLButtonElement, text: string) {
  const original = btn.textContent;
  btn.textContent = text;
  setTimeout(() => (btn.textContent = original), 1200);
}

let toastTimer: number | undefined;
export function showToast(message: string, ms = 1500) {
  const el = $id("toast");
  setRich(el, message);
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), ms);
}
