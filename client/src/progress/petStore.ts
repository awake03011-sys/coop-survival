// 21단계: 생존 모드 펫을 플레이어(브라우저)별로 저장 → 다음 판 · 다른 방에도 데려감
// (모험 모드 펫은 세계 저장에 들어가므로 여기 저장하지 않음)
import { getStateCallbacks, Room } from "colyseus.js";
import { isPetKind, PET_YARD } from "../../../shared/src/constants";

export interface CarriedPet {
  kind: string;
  xp: number;
  name: string;
  mood: number;
  /** 데리고 다니던 펫 */
  active: boolean;
}

const KEY = "coop-survival.pets.v1";

export function loadCarriedPets(): CarriedPet[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p) => p && typeof p === "object" && isPetKind(p.kind))
      .slice(0, PET_YARD.maxPets)
      .map((p) => ({ kind: p.kind, xp: Number(p.xp) || 0, name: typeof p.name === "string" ? p.name : "", mood: Number(p.mood) || 0, active: p.active === true }));
  } catch {
    return [];
  }
}

function save(list: CarriedPet[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 저장 못 해도 이번 판은 계속
  }
}

/** 생존 모드: 내 펫들이 바뀔 때마다 (조금 모았다가) 브라우저에 저장 */
export function watchCarriedPets(room: Room) {
  const state = room.state;
  const $ = getStateCallbacks(room);
  let timer = 0;
  const snapshot = () => {
    timer = 0;
    if (state.mode === "adventure") return;
    // 판이 끝나는 중(아무도 없음)에 지우지 않도록: 상태가 비었으면 그대로 둠
    if (!state.players.get(room.sessionId)) return;
    const list: CarriedPet[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    state.pets.forEach((p: any, key: string) => {
      if (p.owner !== room.sessionId || !isPetKind(p.kind)) return;
      list.push({ kind: p.kind, xp: p.xp, name: p.name, mood: p.mood, active: key === room.sessionId });
    });
    list.sort((a, b) => Number(b.active) - Number(a.active));
    save(list.slice(0, PET_YARD.maxPets));
  };
  const schedule = () => {
    if (!timer) timer = window.setTimeout(snapshot, 800);
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $(state).pets.onAdd((pet: any) => {
    if (pet.owner !== room.sessionId) return;
    schedule();
    // 23단계: 위치가 바뀔 때마다(매 틱) 저장하던 것을 → 저장할 값이 바뀔 때만
    for (const f of ["kind", "xp", "name", "mood"]) $(pet).listen(f, schedule);
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $(state).pets.onRemove((pet: any) => {
    if (pet.owner === room.sessionId) schedule();
  });
}
