/**
 * 21단계: 대시 (Space · 폰 대시 버튼)
 * - 이동 중인 방향, 멈춰 있으면 바라보는 방향으로 짧고 빠르게 이동
 * - 충전(횟수)이 하나씩 다시 차오름 · 아주 짧은 무적 · 벽·건물은 통과 못 함
 * 수치는 여기서 조정합니다.
 */
export const DASH = {
  /** 대시가 이어지는 틱 수 (1틱 = 50ms) */
  ticks: 3,
  /** 기본 대시 거리 (px) */
  distance: 110,
  /** 충전 하나가 다시 차는 시간 (ms) */
  cooldownMs: 3000,
  /** 대시 시작부터 무적 (ms) — 59단계: 0.25초 (모든 공격에 같은 규칙 · 히든 보스는 이 타이밍으로 피함) */
  invulnMs: 250,
  /** 쿨타임 최소 (능력·환생으로 줄여도 이 밑으로는 안 내려감) */
  minCooldownMs: 1200,
  /** 61단계: 최대 충전 — 모든 직업 2번 (환생·보상으로 늘지 않음 · 채집가 "바람걸음"만 잠깐 +1) */
  maxCharges: 2,
};

export interface DashClassDef {
  /** 충전 횟수 */
  charges: number;
  /** 거리 배율 */
  distanceMul: number;
  /** 전사: 부딪친 적을 밀쳐냄 (px) */
  shove?: number;
  /** 유니콘: 지나간 자리에 무지개 반짝이 */
  rainbow?: boolean;
  /** 41단계 상자 고양이 "옆으로 비켜서기": 무적 시간 (ms, 기본 DASH.invulnMs) · 깊이 방향으로 비켜서는 연출 */
  invulnMs?: number;
  sidestep?: boolean;
}

export const DASH_CLASSES: Record<string, DashClassDef> = {
  warrior: { charges: 2, distanceMul: 1, shove: 46 },
  hunter: { charges: 2, distanceMul: 1 },
  builder: { charges: 2, distanceMul: 1 },
  gatherer: { charges: 2, distanceMul: 1.5 },
  unicorn: { charges: 2, distanceMul: 1, rainbow: true },
  moonbunny: { charges: 2, distanceMul: 1, rainbow: true },
  boxcat: { charges: 2, distanceMul: 0.8, invulnMs: 600, sidestep: true },
  painter: { charges: 2, distanceMul: 1 },
  gentfox: { charges: 2, distanceMul: 1 },
};

export function dashClass(cls: string | undefined): DashClassDef {
  return DASH_CLASSES[cls ?? ""] ?? DASH_CLASSES.warrior;
}

/** 한 틱 대시로 더 움직이는 거리 */
export function dashStepDistance(cls: string | undefined): number {
  return (DASH.distance * dashClass(cls).distanceMul) / DASH.ticks;
}

/** 충전 수 — 61단계: 모든 직업 최대 2번. extra = 잠깐 더 쓸 수 있는 횟수 (채집가 "바람걸음" +1) */
export function dashCharges(cls: string | undefined, extra = 0): number {
  return Math.max(1, Math.min(DASH.maxCharges, dashClass(cls).charges)) + Math.max(0, Math.round(extra));
}

/** 충전 쿨타임 (ms, 감소 비율 0~) */
export function dashCooldown(reduce: number): number {
  return Math.max(DASH.minCooldownMs, Math.round(DASH.cooldownMs * (1 - reduce)));
}
