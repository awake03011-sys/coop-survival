/**
 * 70단계: 게임 속도 ×1 · ×2 · ×3 (설정 · 단축키). 여럿이 하면 방장만 바꿀 수 있음.
 * 서버는 한 번의 틱(50ms)에 게임을 speed 번 돌림 → 몬스터 · 낮밤 · 건설 · 배고픔 · 쿨타임이 모두 빨라지고,
 * 내 캐릭터 이동도 같은 배율로 빨라짐 (화면 예측과 서버가 같은 배율).
 * max: 3배속에서 서버 틱을 재 보고 렉이 심하면 2 로 (PR · README 에 잰 값)
 */
export const GAME_SPEED = {
  options: [1, 2, 3] as const,
  max: 3,
};
/** 단축키는 hotkeys 의 "gameSpeed" (기본 = 키) — 누를 때마다 ×1 → ×2 → ×3 → ×1 */

export function gameSpeedOk(x: unknown): x is number {
  return typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= GAME_SPEED.max;
}
