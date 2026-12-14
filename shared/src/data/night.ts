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
