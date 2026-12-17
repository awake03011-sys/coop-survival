/**
 * 55단계: 숨은 친구는 업적으로 영구 해금 (여러 판에 걸쳐 쌓임 · 서버가 세고 서버에 저장 — 환생 점수 옆)
 * - 상자 고양이: 스킬 100번
 * - 아기 달토끼: 몬스터 10,000마리
 * - 여우신사: 무한 생존 30일 버티기
 * - 숨은 화가: 나무·돌·철광석·식량을 각각 100,000개 모으기
 * 운영자 모드를 쓴 판은 세지 않음. 수치는 여기서 조정합니다.
 */
import type { HiddenKey } from "./classes";

/** 숨은 화가 조건에 쓰는 자원 */
export const ACH_GATHER = ["wood", "stone", "ore", "food"] as const;
export type AchGatherRes = (typeof ACH_GATHER)[number];
const GATHER_NAME: Record<AchGatherRes, string> = { wood: "나무", stone: "돌", ore: "철광석", food: "식량" };

/** 서버가 쌓는 기록 (플레이어 id 마다) */
export interface AchStats {
  skills: number;
  kills: number;
  endlessDays: number;
  gather: Record<AchGatherRes, number>;
  /** 해금한 숨은 친구 */
  unlocked: HiddenKey[];
}

export type AchStat = "skills" | "kills" | "endlessDays" | "gather";

export const HIDDEN_ACH: Record<HiddenKey, { stat: AchStat; goal: number; text: string; unit: string }> = {
  box: { stat: "skills", goal: 100, text: "스킬을 100번 쓰기", unit: "스킬" },
  moon: { stat: "kills", goal: 10_000, text: "몬스터 10,000마리 잡기", unit: "몬스터" },
  fox: { stat: "endlessDays", goal: 30, text: "무한 생존 30일 버티기 (여러 판 합쳐서)", unit: "무한 생존" },
  admin: { stat: "gather", goal: 100_000, text: "나무·돌·철광석·식량을 각각 100,000개 모으기", unit: "자원" },
};

/** 해금 조건을 보는 순서 */
export const HIDDEN_ACH_ORDER: HiddenKey[] = ["box", "moon", "fox", "admin"];

export function emptyAchStats(): AchStats {
  return { skills: 0, kills: 0, endlessDays: 0, gather: { wood: 0, stone: 0, ore: 0, food: 0 }, unlocked: [] };
}

const fmt = (n: number) => Math.floor(n).toLocaleString("ko-KR");

/** 지금 값 · 목표 · 다 됐나 · 화면에 쓸 한 줄 (예: "몬스터 3,240 / 10,000") */
export function achProgress(key: HiddenKey, s: AchStats): { cur: number; goal: number; done: boolean; line: string; detail?: string } {
  const a = HIDDEN_ACH[key];
  if (a.stat === "gather") {
    const cur = Math.min(...ACH_GATHER.map((r) => s.gather[r] ?? 0));
    const detail = ACH_GATHER.map((r) => `${GATHER_NAME[r]} ${fmt(Math.min(a.goal, s.gather[r] ?? 0))}`).join(" · ");
    return { cur, goal: a.goal, done: cur >= a.goal, line: `가장 적은 자원 ${fmt(Math.min(cur, a.goal))} / ${fmt(a.goal)}`, detail };
  }
  const cur = s[a.stat];
  return { cur, goal: a.goal, done: cur >= a.goal, line: `${a.unit} ${fmt(Math.min(cur, a.goal))} / ${fmt(a.goal)}${a.stat === "endlessDays" ? "일" : a.stat === "skills" ? "번" : ""}` };
}
