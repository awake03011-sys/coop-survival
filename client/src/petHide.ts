import type { Room } from "colyseus.js";
import { PET_HIDE } from "../../shared/src/constants";

/**
 * 44단계: 내 펫 숨기기 (펫 창 "🙈 숨기기 / 👀 보이기").
 * 숨기면 모두의 화면에서 안 보이고 능력은 그대로. 고른 값은 브라우저에 저장해 다음 판 · 이어하기에도 보냄.
 * (다른 사람 펫 숨기기는 설정 hideOtherPets — 내 화면에서만)
 */

/** 저장된 값 (한 번도 누르지 않았으면 undefined → 서버 저장값 그대로) */
export function savedMyPetHidden(): boolean | undefined {
  try {
    const v = window.localStorage.getItem(PET_HIDE.storageKey);
    return v === "1" ? true : v === "0" ? false : undefined;
  } catch {
    return undefined;
  }
}

export function setMyPetHidden(room: Room, on: boolean) {
  try {
    window.localStorage.setItem(PET_HIDE.storageKey, on ? "1" : "0");
  } catch {
    /* 저장 못 해도 이번 판에는 적용 */
  }
  room.send("petHide", { on });
}

/** 방에 들어오면 한 번: 저장해 둔 값이 있으면 서버에 알림 */
export function sendSavedPetHidden(room: Room) {
  const v = savedMyPetHidden();
  if (v !== undefined) room.send("petHide", { on: v });
}
