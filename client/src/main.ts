import Phaser from "phaser";
import { setupViewportFix } from "./ui/viewportFix";
import { Client, Room } from "colyseus.js";
import { getServerUrl } from "./config";
import { GameScene } from "./scenes/GameScene";
import { DuelScene } from "./scenes/DuelScene";
import { LocalStorageProgressStore } from "./progress/ProgressStore";
import { Progression } from "./progress/Progression";
import { audio } from "./audio/engine";
import { music } from "./audio/music";
import { sfx } from "./audio/sfx";
import { getNickname, getPlayerId } from "./settings";
import { registerGame, setupSaveUi, takePendingChoice } from "./ui/saveGame";
import { rememberSave } from "./progress/savedGames";
import { fogStore, setupFog } from "./adventure/fogStore";
import { lastClass, setupClassPicker } from "./ui/classPicker";
import { setupAltarBadge, setupBossBar } from "./ui/bossBar";
import { setupHud } from "./ui/hud";
import { setupPerkPicker } from "./ui/perkPicker";
import { setupRebirth } from "./ui/rebirth";
import { setupGuardianReward } from "./ui/guardianReward";
import { setupEndlessScore } from "./ui/endlessScore";
import { setupSettingsPanel } from "./ui/settingsPanel";
import { setupTransferCode, startProgressCloud } from "./ui/transferCode";
import { setupAdmin, setupAdminField } from "./ui/adminPanel";
import { setupCollectionPanel } from "./ui/collectionPanel";
import { setupBpEditor } from "./ui/bpEditor";
import { claimMarketEarnings } from "./ui/bpMarket";
import { collection, setShopHatCheck } from "./progress/collection";
import { loadCarriedPets, watchCarriedPets } from "./progress/petStore";
import { loadCarriedGear, watchGear } from "./progress/gearStore";
import { lastDifficulty, normalizeRoomCode, showTitle, TitleChoice } from "./ui/title";
import { isGameDifficulty } from "../../shared/src/constants";
import { setupTutorial } from "./ui/tutorial";
import { setOwnedBots } from "./ui/blueprintPanel";
import { startUiScale } from "./ui/uiScale";
import { resIconUrl } from "./ui/resIcons";
import { setPhotoMode, setupPhotoMode } from "./ui/photoMode";
import { showFoxTip } from "./ui/foxTips";
import { setupRotateHint } from "./ui/rotateHint";

/** 모바일(터치 위주) 기기인지: 조이스틱/액션 버튼 표시 여부 */
const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
document.body.classList.toggle("touch", isTouchDevice);

const overlay = document.getElementById("overlay")!;
const overlayText = document.getElementById("overlay-text")!;
const overlayAction = document.getElementById("overlay-action") as HTMLAnchorElement;
// 43단계: 로딩 화면에 여우신사의 한마디
const overlayTip = document.getElementById("overlay-tip");
showFoxTip(overlayTip);

/** 게임 중 연결이 끊겼을 때 (타이틀로 돌아가는 링크) */
/** 68단계: 다른 곳에서 같은 사람으로 접속해서 끊겼을 때 */
const ELSEWHERE_TEXT = "다른 곳에서 접속해서 연결이 끊겼어요. (판은 이어하기로 남아 있어요)";

function showError(message: string) {
  overlay.hidden = false;
  overlayText.textContent = message;
  if (overlayTip) overlayTip.hidden = true;
  overlayAction.href = window.location.pathname;
  overlayAction.textContent = "타이틀로";
  overlayAction.hidden = false;
}

async function connect(progression: Progression, choice: TitleChoice): Promise<Room> {
  const client = new Client(getServerUrl());
  // 환생 능력치를 접속할 때 서버로 보낸다 (서버가 최대치 검사 후 적용)
  // pid: 저장된 판에 다시 들어올 때 내 직업·능력을 찾는 id (브라우저에 저장)
  const options = { levels: progression.levels, cls: lastClass(), name: getNickname(), pid: getPlayerId(), hat: collection.hat, nameColor: progression.nameColor, petDeco: progression.petDeco, pets: loadCarriedPets(), gear: loadCarriedGear(), bots: progression.bots };
  const params = new URLSearchParams(window.location.search);

  if (choice.mode === "join") {
    const code = choice.code;
    try {
      return await client.joinById(code, options);
    } catch (err) {
      // 55단계: 강퇴된 판에는 다시 못 들어감
      if (err instanceof Error && (err.message.includes("강퇴") || err.message.includes("다른 곳에서 접속 중"))) throw new Error(err.message);
      // 열린 방이 없으면: 저장된 판이면 그 코드로 다시 연다 (서버가 재시작되었거나 모두 나갔던 방)
      try {
        return await client.create("game", { ...options, resume: code });
      } catch (resumeErr) {
        const msg = resumeErr instanceof Error ? resumeErr.message : "";
        // 그사이 친구가 먼저 열었으면 그 방으로
        if (msg.includes("이미 열려")) {
          try {
            return await client.joinById(code, options);
          } catch {
            /* 아래 오류로 */
          }
        }
        console.error(err, resumeErr);
        // 54단계: 끝난 판(모두 쓰러짐 · 여기서 마치기)은 다시 열 수 없음
        if (msg.includes("끝난 판")) throw new Error(`방 "${code}" 은 ${msg}`);
        throw new Error(`방 "${code}" 에 들어갈 수 없어요. (없는 방이거나 4명이 꽉 찼어요)`);
      }
    }
  }

  // 15단계: 난이도 (?diff=easy 로도 — 자동 테스트용)
  const qd = params.get("diff");
  const difficulty = choice.mode === "create" ? (isGameDifficulty(qd) ? qd : choice.difficulty ?? lastDifficulty()) : "normal";
  // 16단계: 게임 모드 (?adv=1 로도 — 자동 테스트용) · 마을 이름
  const gameMode = params.has("adv") ? "adventure" : choice.mode === "create" ? choice.gameMode ?? "survival" : "survival";
  const villageName = params.get("village") ?? (choice.mode === "create" ? choice.villageName : undefined);
  // 21단계: 환생 능력 끄고 시작 (?norebirth=1 로도 — 자동 테스트용)
  const rebirth = params.has("norebirth") ? false : choice.mode === "create" ? choice.rebirth !== false : true;
  const room = await client.create("game", { ...options, difficulty, mode: gameMode, villageName, rebirth });
  // 주소창을 ?room=CODE 로 바꿔서 그대로 공유할 수 있게
  params.set("room", room.roomId);
  params.delete("quick");
  window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
  return room;
}

async function start() {
  // 44단계: 타이틀 화면에서도 배경음 상태를 자동 테스트가 볼 수 있게
  if (new URLSearchParams(window.location.search).has("debug")) Object.assign(window, { __audio: { audio, music } });
  // 진행 상황 저장소: 나중에 계정/스팀 저장으로 바꿀 때는 이 줄만 바꾸면 된다
  const progression = await Progression.load(new LocalStorageProgressStore());
  // 29-2단계: 배치도 잠금 안내에 쓰는 "내가 산 봇 수"
  setOwnedBots(progression.bots);
  progression.onChange(() => setOwnedBots(progression.bots));
  // 21단계: 환생 꾸미기 상점에서 산 모자도 "가진 모자"
  setShopHatCheck((hat) => progression.owns(hat));

  setupRotateHint(); // 67단계: 세로로 든 폰이면 "가로로 돌려 주세요" (?quick=1 을 지우기 전에)
  setupSettingsPanel();
  setupAdminField(); // 55-12단계
  setupTransferCode(); // 55-15단계: 이어받기 코드
  startProgressCloud();
  startUiScale();
  setupCollectionPanel();
  setupBpEditor(progression);

  // 타이틀 → 접속. 실패하면 이유를 보여주며 타이틀로 돌아간다
  // (?quick=1 이면 타이틀 없이 바로: 개발/자동 테스트용)
  const params = new URLSearchParams(window.location.search);
  const inviteCode = normalizeRoomCode(params.get("room") ?? "") || undefined;
  // 23단계: 게임 중 "타이틀로 나가기" 뒤 타이틀에서 고른 것 → 바로 시작
  let choice: TitleChoice | undefined = takePendingChoice() ?? (params.has("quick")
    ? inviteCode
      ? { mode: "join", code: inviteCode }
      : { mode: "create" }
    : undefined);
  let error: string | undefined;
  let room: Room | undefined;
  while (!room) {
    if (!choice) {
      overlay.hidden = true;
      // 31단계: 메뉴에 들어오면 장터 판매 수익("받을 포인트")을 받는다
      void claimMarketEarnings(progression);
      choice = await showTitle({ inviteCode, error });
    }
    overlay.hidden = false;
    overlayText.textContent = "서버에 접속 중…";
    overlayAction.hidden = true;
    showFoxTip(overlayTip);
    try {
      room = await connect(progression, choice);
      // 16단계 모험 모드: 접속하자마자 오는 탐험 안개를 놓치지 않게 바로 받을 준비
      setupFog(room);
    } catch (err) {
      error = err instanceof Error ? err.message : "서버에 접속할 수 없어요.";
      choice = undefined;
    }
  }

  // 첫 상태(맵 크기 등)를 받은 뒤 게임 시작
  if (!room.state?.mapWidth) {
    await new Promise<void>((resolve) => room.onStateChange.once(() => resolve()));
  }

  overlay.hidden = true;
  // 16단계 모험 모드: 생존 모드 전용 표시(끝판왕까지 N일 · 핵 · 준비 투표)를 숨기고, 세계를 이어하기 목록에 바로 기억
  if (room.state.mode === "adventure") {
    document.body.classList.add("adventure");
    rememberSave({ code: room.roomId, day: room.state.day, savedAt: Date.now(), players: [getNickname()], cores: 0, mode: "adventure", villageName: room.state.villageName });
  }
  setupHud(room);
  setupAdmin(room); // 55-12단계
  setupRebirth(room, progression);
  watchCarriedPets(room);
  watchGear(room);
  setupGuardianReward(room);
  setupClassPicker(room);
  setupPerkPicker(room);
  setupBossBar(room);
  setupAltarBadge(room);
  setupTutorial(room);
  setupSaveUi(room);
  setupEndlessScore(room); // 54단계

  // 68단계: 같은 사람 id 로 다른 곳(다른 기기 · 다른 탭)에서 들어와서 이쪽은 끊김 — 자동으로 다시 들어가지 않음 (서로 밀어내지 않게)
  let elsewhere = false;
  room.onMessage("elsewhere", () => {
    elsewhere = true;
    showError(ELSEWHERE_TEXT);
  });
  room.onLeave((code) => {
    if (code === 4403) return; // 55단계: 강퇴 — "kicked" 알림에서 타이틀로
    if (code === 4409 || elsewhere) return showError(ELSEWHERE_TEXT);
    if (code !== 1000) showError("서버와 연결이 끊겼어요.");
  });

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#1b2a1b",
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    // 터치 5개까지 (왼손 조이스틱 + 오른손 버튼·탭 + 손바닥 닿는 경우 대비)
    // 20단계: windowEvents 끄기 — 화면 위 창·버튼(DOM)을 누른 게 뒤의 게임(표지판·공격·건설)으로 새지 않게
    input: { activePointers: 5, windowEvents: false },
    // 36단계: 폰도 여러 그림을 한 번에 묶어 그리는 방식으로 (폰 기본값인 "한 번에 그림 1장" 방식은
    //         몬스터 종류가 섞이면 몬스터마다 그리기 호출이 생겨 악몽 밤에 한 프레임 200번이 넘었음)
    render: { autoMobilePipeline: false },
    scene: [new GameScene(room), new DuelScene(room)],
  });
  registerGame(game);
  // 40-2단계: 화면을 돌리거나 주소창이 숨거나 나와도 캔버스 · 카메라가 화면을 꽉 채우게
  const syncViewport = setupViewportFix(game);

  // ?debug=1 이면 콘솔/자동 테스트에서 상태를 볼 수 있게 노출
  // 68단계: F9 UI 숨기기 · F12 사진 저장 — 예전엔 ?debug=1 일 때만 켜져서 실제 게임에선 F9 가 안 먹었음
  setupPhotoMode(game);
  if (new URLSearchParams(window.location.search).has("debug")) {
    Object.assign(window, { __game: { syncViewport, room, game, progression, audio, music, sfx, fog: fogStore, resIconUrl, setPhotoMode } });
  }
}

start();
