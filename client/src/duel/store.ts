import type { DuelFx } from "../../../shared/src/duel";

/** 45단계: 서버가 보낸 결투 상태 (화면 · HUD 가 함께 읽음) */
export interface DuelStartMsg {
  fox: string;
  foxName: string;
  hat: string;
  boss: string;
  kind: string;
  bossName: string;
  round: number;
}
/** snapshot(): f/b = [x, y, face, act, move, mt, hp, gauge, inv, combo] · p = [id, kind, x, y, dir, wait, mine] */
export interface DuelSnap {
  ph: "intro" | "fight" | "outro" | "done";
  tl: number;
  f: [number, number, number, string, string, number, number, number, number, number];
  b: [number, number, number, string, string, number, number, number, number, number];
  p: [number, string, number, number, number, number, number][];
  ch: number;
  ro: number;
  lk: number;
  /** 48단계 무대 기술: 떨어지는 것 [id, 종류, x, y, 예고 0~1, 반쪽 너비] · 독 웅덩이 [x, 반쪽 너비, 남은 0.1초] */
  hd?: [number, string, number, number, number, number][];
  pd?: [number, number, number][];
}
export interface DuelEndMsg {
  win: boolean;
  reason: string;
  fox: string;
  boss: string;
  kind: string;
  bossName: string;
  wins: number;
  used: number;
  effect: string;
}

export const duelStore = {
  active: false,
  start: null as DuelStartMsg | null,
  snap: null as DuelSnap | null,
  /** 화면이 아직 그리지 않은 것들 */
  fx: [] as DuelFx[],
  cheers: [] as string[],
  emotes: [] as { id: string; emote: string }[],
  end: null as DuelEndMsg | null,
  /** 결투가 시작된 때 (performance.now) */
  startedAt: 0,
};
