import { getStateCallbacks, Room } from "colyseus.js";
import { label as keyLabel } from "../keymap";
import { sfx } from "../audio/sfx";
import { gameEvents } from "../gameEvents";
import { isTutorialDone, setTutorialDone } from "../settings";

/**
 * 처음 하는 사람용 단계별 힌트.
 * 첫 판 1일차 낮에만 나오고, 다 끝내거나 건너뛰거나 밤이 오면 다시 안 나온다 (설정에서 다시 보기 가능).
 */
interface Step {
  /** PC 안내 */
  pc: string;
  /** 폰 안내 */
  touch: string;
  /** 진행 상황 표시 (예: 3/10) */
  progress?: () => string;
}

const WOOD_GOAL = 10;
const MOVE_GOAL = 120;

const $id = (id: string) => document.getElementById(id)!;

export function setupTutorial(room: Room) {
  const box = $id("tutorial");
  const textEl = $id("tutorial-text");
  const stepEl = $id("tutorial-step");
  const skipBtn = $id("tutorial-skip") as HTMLButtonElement;

  let moved = 0;
  let wood = 0;

  const STEPS: (Step & { done: () => boolean; on?: () => () => void })[] = [
    {
      pc: "흠~ 반갑네! 👣 WASD 로 이리저리 걸어 보게나",
      touch: "흠~ 반갑네! 👣 화면 왼쪽 아래를 끌어서 걸어 보게나",
      done: () => moved >= MOVE_GOAL,
    },
    {
      get pc() {
        return `좋아! 이번엔 💨 ${keyLabel("dash")} 로 대시해 보게나. 걷는 쪽으로 휙! 가는 거라네 (멈춰 있으면 보는 쪽)`;
      },
      touch: "좋아! 이번엔 오른쪽 💨 대시 버튼을 눌러 보게나. 조이스틱 쪽으로 휙! 간다네",
      done: () => dashed,
    },
    {
      pc: "흠~ 집을 지으려면 나무가 필요하다네. 🌲 나무 옆에서 마우스 왼쪽 클릭으로 목재를 모아 보게나",
      touch: "흠~ 집을 지으려면 나무가 필요하다네. 🌲 나무 옆에서 ⚔️ 버튼으로 목재를 모아 보게나",
      progress: () => `${Math.min(wood, WOOD_GOAL)}/${WOOD_GOAL}`,
      done: () => wood >= WOOD_GOAL,
    },
    {
      pc: "훌륭하네! 🔨 B 를 눌러 건설 모드를 열어 보게나",
      touch: "훌륭하네! 🔨 건설 버튼을 눌러 보게나",
      done: () => buildModeOpened,
    },
    {
      pc: "🧱 아래 줄에서 벽을 고르고 땅을 클릭하면 지어진다네. 하나 지어 보게나",
      touch: "🧱 아래 줄에서 벽을 고르고, 땅을 탭한 뒤 🧱 설치 버튼을 누르게나",
      done: () => builtAny,
    },
    {
      pc: "흠~ 밤은 어둡고 무섭다네. '🔥생존·지원' 에서 🔥 모닥불을 지어 두게나. 불빛 옆이 안전하다네",
      touch: "흠~ 밤은 어둡고 무섭다네. 건설 줄의 '🔥생존·지원' 에서 🔥 모닥불을 지어 두게나. 불빛 옆이 안전하다네",
      done: () => builtCampfire,
    },
    {
      pc: "✨ Q 로 직업 스킬을 써 보게나. 한 번 쓰면 잠깐 쉬어야 한다네 (쿨타임)",
      touch: "✨ 파란 스킬 버튼으로 직업 스킬을 써 보게나. 한 번 쓰면 잠깐 쉬어야 한다네 (쿨타임)",
      done: () => usedSkill,
    },
    {
      pc: "📋 Tab 으로 큰 메뉴를 열어 보게나. 가방·장비·요리·펫·도감·모자·지도가 다 있다네",
      touch: "📋 ☰ 메뉴 버튼을 눌러 보게나. 가방·장비·요리·펫·도감·모자·지도가 다 있다네",
      done: () => openedMenu,
    },
    {
      get pc() { return `마지막이라네! ✋ 무언가 가까이 가면 '${keyLabel("interact")} ...' 안내가 뜬다네. ${keyLabel("interact")} 를 눌러 보게나 (방금 지은 모닥불 옆도 좋다네)`; },
      touch: "마지막이라네! ✋ 무언가 가까이 가면 ✋ 버튼 그림이 바뀐다네. 눌러 보게나 (방금 지은 모닥불 옆도 좋다네)",
      done: () => interacted,
    },
  ];

  let buildModeOpened = false;
  let builtAny = false;
  let builtCampfire = false;
  let usedSkill = false;
  let dashed = false;
  let openedMenu = false;
  let interacted = false;

  let active = false;
  let index = 0;
  let finishTimer: number | undefined;

  const touch = () => document.body.classList.contains("touch");

  const render = () => {
    if (!active) return;
    if (index >= STEPS.length) {
      stepEl.textContent = "🎩 안내 완료!";
      textEl.textContent = "✅ 흠~ 준비 끝이라네! 밤이 오면 몬스터가 몰려온다네. 모닥불을 벽으로 둘러싸고 함께 버티게나";
      skipBtn.textContent = "닫기";
      return;
    }
    const step = STEPS[index];
    stepEl.textContent = `🎩 여우신사의 안내 ${index + 1}/${STEPS.length}`;
    textEl.textContent = (touch() ? step.touch : step.pc) + (step.progress ? ` (${step.progress()})` : "");
    skipBtn.textContent = "건너뛰기";
  };

  /** 지금 단계가 끝났는지 확인하고 다음으로 */
  const check = () => {
    if (!active || index >= STEPS.length) return;
    let advanced = false;
    while (index < STEPS.length && STEPS[index].done()) {
      index++;
      advanced = true;
    }
    if (advanced) {
      sfx.ding();
      box.classList.remove("pop");
      void box.offsetWidth;
      box.classList.add("pop");
      if (index >= STEPS.length) {
        setTutorialDone(true);
        finishTimer = window.setTimeout(() => finish(), 8000);
      }
    }
    render();
  };

  const finish = () => {
    if (!active) return;
    active = false;
    window.clearTimeout(finishTimer);
    setTutorialDone(true);
    box.hidden = true;
  };

  const begin = () => {
    if (active || isTutorialDone()) return;
    active = true;
    index = 0;
    moved = 0;
    wood = 0;
    buildModeOpened = builtAny = builtCampfire = usedSkill = openedMenu = interacted = false;
    box.hidden = false;
    render();
  };

  skipBtn.addEventListener("click", () => finish());

  gameEvents.on("moved", (e) => {
    moved += e.distance;
    if (index === 0) check();
  });
  gameEvents.on("harvest", (e) => {
    if (e.resource === "wood") wood += e.amount;
    check();
  });
  gameEvents.on("buildMode", (e) => {
    if (e.on) buildModeOpened = true;
    check();
  });
  gameEvents.on("built", (e) => {
    builtAny = true;
    if (e.kind === "campfire") builtCampfire = true;
    check();
  });
  gameEvents.on("dash", () => {
    dashed = true;
    check();
  });
  gameEvents.on("skill", () => {
    usedSkill = true;
    check();
  });
  gameEvents.on("menu", () => {
    openedMenu = true;
    check();
  });
  gameEvents.on("interact", () => {
    interacted = true;
    check();
  });

  // 시작 조건: 1일차 낮, 직업을 고른 뒤. 밤이 오거나 게임 오버면 끝
  const $ = getStateCallbacks(room);
  const state = room.state;
  let picking = true;
  const evaluate = () => {
    if (state.phase === "night" || state.gameOver) {
      if (active) finish();
      return;
    }
    if (!picking && state.day === 1 && state.phase === "day") begin();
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

  // 설정의 "튜토리얼 다시 보기"
  window.addEventListener("tutorial:restart", () => {
    setTutorialDone(false);
    active = false;
    if (state.phase === "day" && !state.gameOver) begin();
  });
}
