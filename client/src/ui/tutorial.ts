import { getStateCallbacks, Room } from "colyseus.js";
import { label as keyLabel } from "../keymap";
import { sfx } from "../audio/sfx";
import { gameEvents } from "../gameEvents";
import { isSoftScreen, isTutorialDone, setTutorialDone } from "../settings";
import { MEAL_RECIPE } from "../../../shared/src/constants";

/**
 * 69단계: 처음 하는 사람을 위한 짧은 안내 (5단계).
 * 화면 아래 작은 말풍선 + 가리키는 화살표 + [다음]/[건너뛰기]. 안내 중에도 게임은 그대로 진행된다.
 * 처음 접속한 사람에게만 자동으로 (설정 [안내 다시 보기] · 운영자 [안내 처음부터] 로 다시).
 * 그리고 첫날 동안 화면 왼쪽 위에 "지금 할 일" 한 줄.
 */
interface Step {
  title: string;
  /** PC 안내 */
  pc: () => string;
  /** 폰 안내 */
  touch: () => string;
  /** 화살표가 가리킬 곳 (없으면 화살표 없음) — "me" = 내 캐릭터 (화면 가운데) */
  target: () => string | null;
  /** 해 봤으면 ✅ (다음으로 넘어가는 건 [다음]) */
  done: () => boolean;
}

const MOVE_GOAL = 120;

const $id = (id: string) => document.getElementById(id)!;
const touch = () => document.body.classList.contains("touch");
/** 보이는 요소인가 (숨김 · 크기 0 이면 아님) */
const visible = (sel: string) => {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || el.closest("[hidden]")) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

export function setupTutorial(room: Room) {
  const box = $id("tutorial");
  const textEl = $id("tutorial-text");
  const stepEl = $id("tutorial-step");
  const skipBtn = $id("tutorial-skip") as HTMLButtonElement;
  const nextBtn = $id("tutorial-next") as HTMLButtonElement;
  const arrow = document.createElement("div");
  arrow.id = "tut-arrow";
  arrow.hidden = true;
  arrow.setAttribute("aria-hidden", "true");
  document.body.appendChild(arrow);
  const todo = $id("todo-line");

  const state = room.state as any;
  let moved = 0;
  let gathered = false;
  let ate = false;
  let rebirthOpened = false;
  let picking = true;
  const has = (pred: (kind: string) => boolean) => {
    let found = false;
    state.buildings?.forEach((b: { kind: string }) => {
      if (!found && pred(b.kind)) found = true;
    });
    return found;
  };
  const hasWall = () => has((k) => k.includes("wall"));

  const STEPS: Step[] = [
    {
      title: "움직이고 캐기",
      pc: () => `👣 WASD 로 걷고, 🌲 나무·⛰️ 돌 옆에서 마우스 왼쪽 클릭으로 공격·채집해요. 💨 ${keyLabel("dash")} 는 대시라네`,
      touch: () => "👣 화면 왼쪽 아래를 끌어서 걷고, 🌲 나무·⛰️ 돌 옆에서 ⚔️ 버튼으로 공격·채집해요. 💨 버튼은 대시라네",
      target: () => (touch() ? "#btn-action" : "me"),
      done: () => moved >= MOVE_GOAL && gathered,
    },
    {
      title: "첫 건물 짓기",
      pc: () => `🔨 ${keyLabel("buildBasic")} 키(또는 건설 버튼)로 지어요. 순서는 🛠️ 작업대 → 🌾 농장 → 🧱 벽 이라네`,
      touch: () => "🔨 건설 버튼으로 지어요. 순서는 🛠️ 작업대 → 🌾 농장 → 🧱 벽 이라네",
      target: () => "#btn-build",
      done: () => has((k) => k === "workbench") && has((k) => k === "farm") && hasWall(),
    },
    {
      title: "식량 → 요리 → 먹기",
      pc: () => `🌾 농장은 낮마다 🍖 식량을 만들어요. ${keyLabel("menu")} 메뉴 → 🍳 요리 에서 [🍖 식량 ${MEAL_RECIPE.food}개로 회복식] → 배고프면 [😋 하나 먹기] (숫자키 1 로도 먹어요)`,
      touch: () => `🌾 농장은 낮마다 🍖 식량을 만들어요. ☰ 메뉴 → 🍳 요리 에서 [🍖 식량 ${MEAL_RECIPE.food}개로 회복식] → 배고프면 [😋 하나 먹기]`,
      target: () => "#btn-menu",
      done: () => ate,
    },
    {
      title: "밤에는 제단 지키기",
      pc: () => "🌙 밤이 오면 몬스터가 몰려와요. 맵 가운데 🔮 제단이 부서지면 지니까, 벽과 모닥불로 제단을 함께 지켜요 (첫날 낮엔 오지 않아요)",
      touch: () => "🌙 밤이 오면 몬스터가 몰려와요. 맵 가운데 🔮 제단이 부서지면 지니까, 벽과 모닥불로 제단을 함께 지켜요 (첫날 낮엔 오지 않아요)",
      target: () => (visible("#altar-badge") ? "#altar-badge" : null),
      done: () => false,
    },
    {
      title: "환생 상점",
      pc: () => "🦋 판이 끝나면 환생 포인트를 받아요. 위쪽 🦋 환생 버튼(또는 일시정지 메뉴)에서 영구 능력을 사서 다음 판을 더 쉽게!",
      touch: () => "🦋 판이 끝나면 환생 포인트를 받아요. ☰ 메뉴 → 🌟 환생 에서 영구 능력을 사서 다음 판을 더 쉽게!",
      target: () => (touch() ? "#btn-menu" : "#btn-rebirth"),
      done: () => rebirthOpened,
    },
  ];

  let active = false;
  let index = 0;
  let arrowTimer = 0;

  const placeArrow = () => {
    if (!active) {
      arrow.hidden = true;
      return;
    }
    const t = STEPS[index]?.target();
    let x = 0;
    let y = 0;
    let up = false;
    if (t === "me") {
      const c = document.querySelector("#game canvas, canvas")?.getBoundingClientRect();
      if (!c) return void (arrow.hidden = true);
      x = c.left + c.width / 2;
      y = c.top + c.height / 2 - 44; // 머리 위
    } else if (t && visible(t)) {
      const r = document.querySelector(t)!.getBoundingClientRect();
      x = r.left + r.width / 2;
      // 위쪽 절반에 있는 것은 아래에서 위로 가리킴
      up = r.top + r.height / 2 < window.innerHeight / 2;
      y = up ? r.bottom + 4 : r.top - 4;
    } else {
      arrow.hidden = true;
      return;
    }
    arrow.hidden = false;
    arrow.textContent = up ? "⬆" : "⬇";
    arrow.classList.toggle("up", up);
    arrow.classList.toggle("soft", isSoftScreen());
    arrow.style.left = `${Math.round(x)}px`;
    arrow.style.top = `${Math.round(y)}px`;
    arrow.dataset.target = t ?? "";
  };

  const render = () => {
    if (!active) return;
    const step = STEPS[index];
    const mark = step.done() ? " ✅" : "";
    stepEl.textContent = `🎩 안내 ${index + 1}/${STEPS.length} · ${step.title}${mark}`;
    textEl.textContent = touch() ? step.touch() : step.pc();
    nextBtn.textContent = index === STEPS.length - 1 ? "끝" : "다음";
    box.dataset.step = String(index + 1);
    placeArrow();
  };

  const finish = () => {
    if (!active) return;
    active = false;
    window.clearInterval(arrowTimer);
    setTutorialDone(true);
    box.hidden = true;
    arrow.hidden = true;
  };

  const begin = () => {
    if (active || isTutorialDone()) return;
    active = true;
    index = 0;
    box.hidden = false;
    render();
    window.clearInterval(arrowTimer);
    // 화살표가 가리키는 버튼이 움직이거나 생겨도 따라감 · ✅ 갱신
    arrowTimer = window.setInterval(render, 400);
  };

  const pop = () => {
    box.classList.remove("pop");
    void box.offsetWidth;
    if (!isSoftScreen()) box.classList.add("pop");
  };

  nextBtn.addEventListener("click", () => {
    if (!active) return;
    if (index >= STEPS.length - 1) return finish();
    index++;
    sfx.ding();
    pop();
    render();
  });
  skipBtn.addEventListener("click", () => finish());

  gameEvents.on("moved", (e) => {
    moved += e.distance;
  });
  gameEvents.on("harvest", () => {
    gathered = true;
  });
  room.onMessage("ate", () => {
    ate = true;
  });
  document.getElementById("btn-rebirth")?.addEventListener("click", () => (rebirthOpened = true));
  document.getElementById("pause-rebirth")?.addEventListener("click", () => (rebirthOpened = true));

  // ───────── 지금 할 일 (첫날 동안 · 생존 모드) ─────────
  const todoText = (): string | null => {
    if (state.mode === "adventure" || state.gameOver || state.day !== 1 || picking) return null;
    if (state.phase === "night") return "🌙 몬스터가 와요! 🔮 제단을 함께 지켜요";
    if (!has((k) => k === "workbench")) return `🛠️ 작업대를 지어 보세요 (${touch() ? "🔨 건설 버튼" : `${keyLabel("buildBasic")} 건설`} · 목재 20 · 돌 5)`;
    if (!has((k) => k === "farm")) return "🌾 농장을 지어 보세요 (식량이 나와요)";
    if (!hasWall()) return "🧱 벽을 지어 제단 둘레를 막아 보세요";
    const meal = Number(state.meal ?? 0);
    const food = Number(state.food ?? 0);
    if (meal <= 0 && food < MEAL_RECIPE.food) return `🍖 농장에서 식량을 모아요 (${food}/${MEAL_RECIPE.food})`;
    if (meal <= 0) return "🍳 메뉴 → 요리 에서 회복식을 만들어요";
    return "🔮 해가 지기 전에 제단 둘레를 준비해요";
  };
  const renderTodo = () => {
    const t = todoText();
    todo.hidden = !t;
    if (t) {
      const html = `<small>지금 할 일</small> ${t}`;
      if (todo.innerHTML !== html) todo.innerHTML = html;
    }
  };
  window.setInterval(renderTodo, 500);

  // 시작 조건: 직업을 고른 뒤 (안내 중에도 게임은 그대로). 게임 오버면 끝
  const $ = getStateCallbacks(room);
  const evaluate = () => {
    if (state.gameOver) {
      if (active) finish();
      return;
    }
    if (!picking) begin();
    renderTodo();
  };
  $(state).listen("phase", evaluate);
  $(state).listen("day", evaluate);
  $(state).listen("gameOver", evaluate);
  $(state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId !== room.sessionId) return;
    $(player).listen("picking", (v: boolean) => {
      picking = v;
      evaluate();
    });
  });

  // 설정의 "안내 다시 보기" · 운영자 "안내 처음부터"
  window.addEventListener("tutorial:restart", () => {
    setTutorialDone(false);
    finish();
    setTutorialDone(false);
    if (!state.gameOver) begin();
  });
}
