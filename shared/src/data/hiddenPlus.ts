// ───────────────────────── 43-2단계: 히든 캐릭터는 히든답게 ─────────────────────────
// 네 숨은 친구(아기 달토끼 · 상자 고양이 · 숨은 화가 · 여우신사) 강화 + 공통 보너스.
// 숫자는 모두 여기 한곳 (여우신사 숫자는 gentfox.ts, 화가 숫자는 painter.ts, 스킬 쿨타임은 classes.ts skill3).

/** 숨은 친구로 플레이한 판은 끝날 때 그 사람의 환생 포인트 +pct% */
export const HIDDEN_BONUS = {
  pct: 20,
  label: "🌟 숨은 친구 보너스",
} as const;

/** 환생 포인트에 숨은 친구 보너스를 더한 값 (보너스만 따로) */
export function hiddenBonusOf(total: number): number {
  return Math.round((Math.max(0, total) * HIDDEN_BONUS.pct) / 100);
}

/**
 * 세 번째 스킬의 "밤마다 1번": 밤에는 그 밤에 아직 안 썼으면 쿨타임과 상관없이 쓸 수 있고,
 * 낮에는 보통 쿨타임(classes.ts 의 cooldownMs)을 따름.
 * usedDay: 마지막으로 밤에 쓴 날 (state.day) · readyAt: 낮 쿨타임이 끝나는 시각
 */
export function nightOnceReady(o: { night: boolean; day: number; usedNightDay: number; readyAt: number; now: number }): boolean {
  if (o.night) return o.usedNightDay !== o.day;
  return o.now >= o.readyAt;
}

/** 🐰 아기 달토끼 "떡방아 잔치" (밤마다 1번 · 낮 쿨타임은 classes.ts) */
export const TTEOK_PARTY = {
  radius: 300,
  /** 배고픔을 이 값으로 (최대) */
  hunger: 100,
  /** 최대 체력의 이 비율만큼 회복 */
  healPct: 0.4,
  /** 이동 속도 배율 · 시간 */
  speedMul: 1.15,
  speedMs: 10000,
  /** 떡이 떨어지는 연출 시간 · 떡 수 (화면) */
  fallMs: 1400,
  pieces: 26,
} as const;

/** 🎁 상자 고양이 "깜짝 상자": 상자 속에 숨어 몬스터가 대상으로 못 삼음 (무적 아님) → "짠!" 밀쳐 내기 */
export const SURPRISE_BOX = {
  hideMs: 4000,
  /** "짠!" 범위 · 밀쳐 내는 거리 · 피해 */
  radius: 150,
  knock: 170,
  damage: 40,
  text: "짠!",
} as const;

/** 🎁 상자 고양이 패시브 "3D라서": 몬스터 원거리 투사체가 이 확률로 옆으로 비껴 지나감 */
export const BOX_DEFLECT = {
  chance: 0.3,
  text: "슉~",
} as const;
