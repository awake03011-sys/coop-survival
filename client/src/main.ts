import Phaser from "phaser";
import { Client, Room } from "colyseus.js";
import { getServerUrl } from "./config";
import { GameScene } from "./scenes/GameScene";
import { LocalStorageProgressStore } from "./progress/ProgressStore";
import { Progression } from "./progress/Progression";
import { lastClass, setupClassPicker } from "./ui/classPicker";
import { setupHud } from "./ui/hud";
import { setupRebirth } from "./ui/rebirth";

/** 모바일(터치 위주) 기기인지: 조이스틱/액션 버튼 표시 여부 */
const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
document.body.classList.toggle("touch", isTouchDevice);

const overlay = document.getElementById("overlay")!;
const overlayText = document.getElementById("overlay-text")!;
const overlayAction = document.getElementById("overlay-action") as HTMLAnchorElement;

function showError(message: string) {
  overlay.hidden = false;
  overlayText.textContent = message;
  overlayAction.href = window.location.pathname; // ?room 없이 → 새 방
  overlayAction.hidden = false;
}

async function connect(progression: Progression): Promise<Room> {
  const client = new Client(getServerUrl());
  // 환생 능력치를 접속할 때 서버로 보낸다 (서버가 최대치 검사 후 적용)
  const options = { levels: progression.levels, cls: lastClass() };
  const params = new URLSearchParams(window.location.search);
  const code = params.get("room")?.trim().toUpperCase();

  if (code) {
    try {
      return await client.joinById(code, options);
    } catch (err) {
      console.error(err);
      throw new Error(`방 "${code}" 에 들어갈 수 없어요. (없는 방이거나 4명이 꽉 찼어요)`);
    }
  }

  const room = await client.create("game", options);
  // 주소창을 ?room=CODE 로 바꿔서 그대로 공유할 수 있게
  params.set("room", room.roomId);
  window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
  return room;
}

async function start() {
  // 진행 상황 저장소: 나중에 계정/스팀 저장으로 바꿀 때는 이 줄만 바꾸면 된다
  const progression = await Progression.load(new LocalStorageProgressStore());

  let room: Room;
  try {
    room = await connect(progression);
  } catch (err) {
    showError(err instanceof Error ? err.message : "서버에 접속할 수 없어요.");
    return;
  }

  // 첫 상태(맵 크기 등)를 받은 뒤 게임 시작
  if (!room.state?.mapWidth) {
    await new Promise<void>((resolve) => room.onStateChange.once(() => resolve()));
  }

  overlay.hidden = true;
  setupHud(room);
  setupRebirth(room, progression);
  setupClassPicker(room);

  room.onLeave((code) => {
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
    input: { activePointers: 3 },
    scene: [new GameScene(room)],
  });

  // ?debug=1 이면 콘솔/자동 테스트에서 상태를 볼 수 있게 노출
  if (new URLSearchParams(window.location.search).has("debug")) {
    Object.assign(window, { __game: { room, game, progression } });
  }
}

start();
