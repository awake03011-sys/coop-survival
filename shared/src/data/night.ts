/**
 * 28단계: 새로 들어온 사람 보호 · 생존 밤의 어둠 규칙
 * 수치는 여기서 조정합니다.
 */


/** 새로 들어오거나(중간 참가 포함) 부활하면 잠깐 무적 (몸이 반짝임) */
export const SPAWN_SAFE = {
  /** 무적 시간 (ms) */
  ms: 10000,
} as const;

/**
 * 생존 모드 밤: 모닥불·조명탑(·가로등) 빛 밖에 있으면 능력치가 떨어짐
 * - 빛 반경은 건물의 light 값 (화면에 보이는 불빛 크기와 같음) × lightMul
 * - 쓰러진(유령) 상태와 모험 모드는 해당 없음
 */
export const DARKNESS = {
  /** 생존 모드에서만 */
  survivalOnly: true,
  /** 이 건물들의 빛 안이면 능력치 그대로 */
  sources: ["campfire", "lamp_tower", "deco_lamp"] as string[],
  /** 빛 반경 배율 (1 = 보이는 불빛 크기 그대로) */
  lightMul: 1,
  /** 빛 밖일 때 공격력 배율 (0.5 = 50% 하락) */
  attackMul: 0.5,
  /** 빛 밖일 때 이동 속도 배율 */
  speedMul: 0.5,
  /** 빛 안/밖 다시 확인하는 간격 (ms) */
  checkMs: 200,
} as const;

/**
 * 39단계: 유니콘 능력 보유 직업(유니콘 · 아기 달토끼)은 생존 밤에 몸 주변에 무지개빛 불빛을 냄
 * - 다른 조명 건물처럼 어둠을 밝히고, 이 빛 안의 아군(본인·다른 사람·봇)은 빛 밖 패널티를 받지 않음
 * - 쓰러진(유령) 상태면 빛이 꺼짐
 */
export const UNICORN_LIGHT = {
  /** 빛 반경 (px) — 작은 횃불 정도 (가로등 200 · 모닥불 420) */
  radius: 130,
  /** 무지개 색이 한 바퀴 도는 시간 (ms, 화면 표시용) */
  cycleMs: 3000,
} as const;

/**
 * 50단계: 제단 영원의 불꽃 (생존 모드만)
 * - 제단 위에서 늘 타는 불꽃: 부서지지 않고(건물이 아님) 최종 보스가 나와도 꺼지거나 약해지지 않음
 * - 빛 범위 (52단계: 조명탑 배수 → px): 1일차 420px(모닥불 정도)에서 시작해 15일차 600px 까지 조금씩 넓어짐 (그 뒤로는 그대로)
 * - 다른 조명처럼 이 빛 안이면 밤 패널티가 없음 (화면 빛·범위 원과 서버 "빛 안" 판정이 모두 altarFlameRadius × DARKNESS.lightMul)
 */
export const ALTAR_FLAME = {
  /** 빛 반경 (px): 1일차 · growDays 일차부터 */
  startPx: 420,
  endPx: 600,
  /** 이 날까지 넓어짐 (1일차 = 시작) */
  growDays: 15,
} as const;

/** 그 날의 제단 불꽃 빛 반경 (px) */
export function altarFlameRadius(day: number): number {
  const t = Math.max(0, Math.min(1, ((day || 1) - 1) / (ALTAR_FLAME.growDays - 1)));
  return Math.round(ALTAR_FLAME.startPx + (ALTAR_FLAME.endPx - ALTAR_FLAME.startPx) * t);
}
