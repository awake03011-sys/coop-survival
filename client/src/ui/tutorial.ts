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
      pc: "👣 WASD 로 움직여 보세요",
      touch: "👣 왼쪽 아래를 끌어서 움직여 보세요",
      done: () => moved >= MOVE_GOAL,
    },
    {
      get pc() {
        return `💨 ${keyLabel("dash")} 로 대시해 보세요 (움직이는 방향으로 휙! 멈춰 있으면 바라보는 방향)`;
      },
      touch: "💨 오른쪽 💨 대시 버튼을 눌러 보세요 (조이스틱 방향으로 휙!)",
      done: () => dashed,
    },
    {
      pc: "🌲 나무 가까이 가서 마우스 왼쪽 클릭으로 목재를 모으세요",
      touch: "🌲 나무 가까이 가서 ⚔️ 버튼으로 목재를 모으세요",
      progress: () => `${Math.min(wood, WOOD_GOAL)}/${WOOD_GOAL}`,
      done: () => wood >= WOOD_GOAL,
    },
    {
      pc: "🔨 B 를 눌러 건설 모드를 열어 보세요",
      touch: "🔨 🔨 건설 버튼을 눌러 보세요",
      done: () => buildModeOpened,
    },
    {
      pc: "🧱 아래 바에서 벽을 고르고, 땅을 클릭해서 지어 보세요",
      touch: "🧱 아래 바에서 벽을 고르고, 땅을 탭한 뒤 🧱 설치 버튼을 누르세요",
      done: () => builtAny,
    },
    {
      pc: "🔥 '🔥생존·지원' 분류에서 모닥불을 지으세요. 밤에는 불빛 근처가 안전해요",
      touch: "🔥 건설 바의 '🔥생존·지원' 에서 모닥불을 지으세요. 밤에는 불빛 근처가 안전해요",
      done: () => builtCampfire,
    },
    {
      pc: "✨ Q 로 직업 스킬을 써 보세요 (쿨타임이 있어요)",
      touch: "✨ 파란 스킬 버튼으로 직업 스킬을 써 보세요 (쿨타임이 있어요)",
      done: () => usedSkill,
    },
    {
      pc: "📋 Tab 으로 큰 메뉴를 열어 보세요 (가방·장비·요리·펫·도감·모자·지도)",
      touch: "📋 ☰ 메뉴 버튼을 눌러 보세요 (가방·장비·요리·펫·도감·모자·지도)",
      done: () => openedMenu,
    },
    {
      pc: "✋ 무언가 가까이 가면 'E ...' 안내가 떠요. E 를 눌러 보세요 (방금 지은 모닥불 옆도 돼요)",
      touch: "✋ 무언가 가까이 가면 ✋ 버튼 그림이 바뀌어요. 눌러 보세요 (방금 지은 모닥불 옆도 돼요)",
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
      stepEl.textContent = "완료!";
      textEl.textContent = "✅ 준비 끝! 밤이 오면 몬스터가 몰려와요. 모닥불을 벽으로 둘러싸고 함께 버티세요";
      skipBtn.textContent = "닫기";
      return;
    }
    const step = STEPS[index];
    stepEl.textContent = `튜토리얼 ${index + 1}/${STEPS.length}`;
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
