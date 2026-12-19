// 27단계: 장비 — 생존 모드는 환생처럼 브라우저(플레이어)별로 저장해서 다음 판 · 다른 방에도 가져감.
// 69단계: 기본은 "판이 끝나면 사라짐" (GEAR_CARRY_BETWEEN_RUNS = false) — 그때는 가져가지도, 저장하지도 않음.
// 모험 모드는 세계 저장에 들어가므로 여기 저장하지 않음. "환생 끄고 시작"한 방은 장비도 끄고 시작 (저장해 둔 것은 그대로 둠).
import { Room } from "colyseus.js";
import { emptyTotals, GEAR_CARRY_BETWEEN_RUNS, GEAR_SLOTS, gearTotals, GearItem, GearSlot, GearTotals } from "../../../shared/src/constants";

const KEY = "coop-survival.gear.v1";

export interface GearView {
  eq: Record<GearSlot, GearItem | null>;
  bag: GearItem[];
  bagMax: number;
  totals: GearTotals;
}

/** 지금 내 장비 (서버가 "gearState" 로 알려 줌) */
export const myGear: GearView = {
  eq: { weapon: null, helm: null, body: null, boots: null, ring: null, amulet: null },
  bag: [],
  bagMax: 24,
  totals: emptyTotals(),
};
const listeners: (() => void)[] = [];
export function onGearChange(fn: () => void) {
  listeners.push(fn);
}

export function loadCarriedGear(): unknown {
  if (!GEAR_CARRY_BETWEEN_RUNS) return undefined;
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}

export function watchGear(room: Room) {
  room.onMessage("gearState", (e: { eq: Record<GearSlot, GearItem | null>; bag: GearItem[]; bagMax: number }) => {
    myGear.eq = e.eq;
    myGear.bag = e.bag;
    myGear.bagMax = e.bagMax;
    myGear.totals = gearTotals(GEAR_SLOTS.map((s) => e.eq[s]));
    for (const fn of listeners) fn();
    // 생존 모드 (환생 켬) 만 브라우저에 저장
    const st = room.state as { mode?: string; noRebirth?: boolean };
    if (!GEAR_CARRY_BETWEEN_RUNS || st.mode === "adventure" || st.noRebirth) return;
    try {
      const strip = (it: GearItem) => {
        const { id: _id, ...rest } = it;
        return rest;
      };
      const eq = GEAR_SLOTS.map((s) => e.eq[s]).filter((x): x is GearItem => !!x).map(strip);
      window.localStorage.setItem(KEY, JSON.stringify({ eq, bag: e.bag.map(strip) }));
    } catch {
      // 저장 못 해도 이번 판은 계속
    }
  });
}
