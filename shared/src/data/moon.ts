// 25단계: 모험 모드 최종 보스 "잠꾸러기 달님" (11시 구석, LANDMARKS final_lair).
// - 체력은 끝판왕(천둥 먹구름 왕)의 수천 배. 저장돼서 몇 주에 걸쳐 조금씩 깎음 (도망쳐도 그대로, 아무도 없을 때만 아주 천천히 회복)
// - 기술을 쉴 새 없이 쏨 (짧은 쿨타임) → 근접하기 거의 불가능. 모든 공격은 노랑·보라 예고가 먼저 보임 (45-2단계: 빨간색 안 씀)
// - 45-2단계: 페이즈마다 새 패턴 (자장가 음표 · 별빛 소용돌이 · 쉬지 않는 별비 탄막) · 쉬는 틈 줄임
// - 숫자만 바꾸면 조정됨. 서버: server/src/adventure/MoonBoss.ts · 화면: client/src/adventure/MoonView.ts

import { MONSTERS } from "./difficulty";

export type MoonSkill = "star" | "zzz" | "pillow" | "crescent" | "meteor" | "beam" | "summon" | "lullaby" | "spiral";
export type MoonShotKind = "star" | "zzz" | "crescent";

export interface MoonPhaseDef {
  /** 체력 비율이 이 값 이하가 되면 이 페이즈 */
  below: number;
  name: string;
  /** 쓰는 기술 */
  skills: MoonSkill[];
  /** 기술 사이 간격 (ms) · 쿨타임·예고 시간 배율 · 탄 속도 배율 */
  gapMs: number;
  cdMul: number;
  warnMul: number;
  speedMul: number;
}

// prettier-ignore
export const MOON = {
  name: "잠꾸러기 달님",
  /** 끝판왕 체력 × 2500 = 1억 (몇 주에 걸쳐 깎는 체력) */
  hp: MONSTERS.overlord.hp * 2500,
  /** 아무도 둘레(sleepDist)에 없을 때만 회복: 한 시간에 최대 체력의 0.01% (하루 0.24%) — 실제 시간 기준, 꺼 둔 동안도 (최대 30일치) */
  regenPerHour: 0.0001,
  regenMaxHours: 24 * 30,
  /** 몸 반지름 (그림 224px) · 둥지에서 벗어나지 않는 거리 · 플레이어와 두려는 거리 */
  radius: 74,
  leash: 380,
  keepDist: 250,
  speed: 46,
  /** 이 거리 안에 플레이어가 오면 깨어남 (화면 위 큰 체력바) · 모두 이보다 멀어지면 15초 뒤 잠듦 */
  wakeDist: 900,
  sleepDist: 1500,
  sleepAfterMs: 15000,
  /** 깨어난 뒤 첫 기술까지 */
  openMs: 1600,
  /** 몸에 닿으면: 피해 · 간격 · 밀려남 */
  touch: { damage: 40, everyMs: 700, push: 90 },
  /** 기술 (피해는 거리 피해 배율이 또 곱해짐 → 먼 구석이라 3~4대면 쓰러짐) */
  star:     { cdMs: 1700, warnMs: 450, count: 16, perPhase: 6, speed: 230, range: 620, radius: 12, damage: 26, waves: 2 },
  zzz:      { cdMs: 1500, warnMs: 380, count: 3, spread: 0.32, speed: 150, range: 560, radius: 18, damage: 14, slowMs: 2600 },
  pillow:   { cdMs: 2300, warnMs: 900, radius: 84, damage: 34, push: 140, close: 220, extra: 2 },
  crescent: { cdMs: 2500, warnMs: 450, count: 3, spread: 0.42, speed: 380, outMs: 1150, radius: 16, damage: 30 },
  meteor:   { cdMs: 3200, warnMs: 1150, perPlayer: 4, scatter: 190, radius: 62, damage: 40 },
  beam:     { cdMs: 11000, warnMs: 1000, arms: 2, length: 600, width: 26, turn: 0.95, durationMs: 4200, tickMs: 350, damage: 22 },
  /** 45-2단계 1페이즈 새 패턴: 자장가 음표 — 한 명에게 부채꼴 음표를 volleys 번 연달아 (방향은 예고 때 정해짐 → 옆으로 비키면 됨) */
  lullaby:  { cdMs: 2600, warnMs: 600, volleys: 3, everyMs: 240, count: 5, spread: 0.2, speed: 270, range: 600, radius: 12, damage: 18 },
  /** 45-2단계 2페이즈 새 패턴: 별빛 소용돌이 — arms 갈래 별이 돌면서 waves 번 (갈래 사이가 넓어 사이로 피함) */
  spiral:   { cdMs: 4200, warnMs: 700, arms: 4, waves: 14, everyMs: 150, turn: 0.2, speed: 220, range: 640, radius: 12, damage: 20 },
  summon:   { cdMs: 12000, warnMs: 700, count: 4, kinds: ["wolf", "troll", "spider", "giant_bat", "shaman"] as const, max: 10 },
  /**
   * 45-2단계 3페이즈 새 패턴: 쉬지 않는 별비 — everyMs 마다 달 둘레로 별 고리 (다른 기술과 함께 계속)
   * - 고리에는 늘 gapSlots 칸이 비어 있는 "피할 길"이 있고, 웨이브마다 turn 라디안씩만 움직임 (길 너비보다 작게 → 따라가면 됨)
   * - flipEvery 웨이브마다 도는 방향이 바뀜 · 회전 광선을 쏘는 동안은 피할 길이 beamExtra 칸 더 넓어짐 (광선은 길이 600 밖으로 물러나 피함)
   * - 매 웨이브 warnMs 전에 보라 고리 + 피할 길(흰 부채꼴) 예고
   */
  storm:    { everyMs: 520, warnMs: 380, count: 24, gapSlots: 5, beamExtra: 3, turn: 0.1, flipEvery: 8, speed: 200, range: 720, radius: 11, damage: 16 },
  phases: [
    { below: 1.0,  name: "1페이즈 쿨쿨",     skills: ["star", "zzz", "pillow", "lullaby"], gapMs: 480, cdMul: 0.85, warnMul: 1, speedMul: 1 },
    { below: 0.66, name: "2페이즈 뒤척뒤척", skills: ["star", "zzz", "pillow", "lullaby", "crescent", "meteor", "spiral"], gapMs: 360, cdMul: 0.72, warnMul: 0.92, speedMul: 1.12 },
    { below: 0.33, name: "3페이즈 버럭",     skills: ["star", "zzz", "pillow", "lullaby", "crescent", "meteor", "spiral", "beam", "summon"], gapMs: 260, cdMul: 0.58, warnMul: 0.85, speedMul: 1.25 },
  ] as MoonPhaseDef[],
  /** 이 페이즈부터 쉬지 않는 별비 */
  stormFrom: 2,
  /** 페이즈가 바뀔 때 잠깐 무적 (연출) */
  phaseInvulnMs: 2200,
  /** 처치 보상: 특별 모자 · 코인 */
  hat: "hat_moon_nightcap",
  coins: 5000,
};

/** 체력 비율 → 페이즈 번호 (0~2) */
export function moonPhase(frac: number): number {
  let ph = 0;
  for (let i = 0; i < MOON.phases.length; i++) if (frac <= MOON.phases[i].below) ph = i;
  return ph;
}

/** 꺼 둔 동안 회복 (실제 시간 ms) → 새 체력 */
export function moonRegen(hp: number, elapsedMs: number): number {
  const hours = Math.min(MOON.regenMaxHours, Math.max(0, elapsedMs / 3_600_000));
  return Math.min(MOON.hp, hp + MOON.hp * MOON.regenPerHour * hours);
}

/** 화면 표시용 남은 체력 % (깎인 게 작아도 보이게 소수 넷째 자리까지) */
export function moonPercent(hp: number): string {
  const p = (hp / MOON.hp) * 100;
  return p >= 99.99995 ? "100%" : `${p.toFixed(4)}%`;
}
