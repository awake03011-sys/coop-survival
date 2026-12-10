// 클라이언트와 서버가 함께 쓰는 게임 상수.
// 이동/충돌 계산이 양쪽에서 똑같아야 클라이언트 예측이 서버 결과와 일치한다.

export const TILE_SIZE = 32;
export const MAP_TILES = 50;
export const MAP_SIZE = TILE_SIZE * MAP_TILES;
export const MAX_PLAYERS = 4;

/** 서버 시뮬레이션 & 클라이언트 입력 전송 간격 (20Hz) */
export const TICK_MS = 50;
export const TICK_DT = TICK_MS / 1000;

export const PLAYER_RADIUS = 13;
export const PLAYER_SPEED = 180; // px/s
/** 쓰러진 뒤 유령 상태 이동 속도 (벽 통과) */
export const GHOST_SPEED = 220;
export const PLAYER_MAX_HP = 100;
/** 플레이어 한 번 공격 피해 */
export const PLAYER_DAMAGE = 12;
/** 공격 판정 각도: 조준 방향과의 cos 값이 이보다 커야 맞음 (~70°) */
export const ATTACK_ARC_COS = 0.35;
/** 낮에 초당 체력 회복 */
export const DAY_REGEN_PER_SEC = 2;

/** 빛 반경 (밤) */
export const PLAYER_LIGHT_RADIUS = 150;

/** 공격(채집) 쿨다운 */
export const ATTACK_COOLDOWN_MS = 350;
/** 캐릭터 가장자리 ~ 대상 가장자리 사이 허용 거리 (벽 한 칸 너머의 몬스터까지 닿음) */
export const ATTACK_REACH = 34;

/** 캐릭터 중심 ~ 설치할 타일 중심 최대 거리 */
export const BUILD_RANGE = TILE_SIZE * 5;

// 자원·건물·직업 정의는 표 형태 데이터 파일로 분리했다 (숫자만 바꿔 밸런스 조정)
export * from "./data/resources";
export * from "./data/buildings";
export * from "./data/classes";

/** 건설 직후 체력 비율 (다 지어질수록 최대 체력까지 오름) */
export const CONSTRUCTION_START_HP = 0.2;

// ───────────────────────── 낮/밤 ─────────────────────────

export type Phase = "day" | "night";
export const DAY_MS = 3 * 60_000;
export const NIGHT_MS = 2 * 60_000;
/** 해질녘/새벽에 어두워지고 밝아지는 시간 */
export const TWILIGHT_MS = 12_000;
/** 밤 최대 어둡기 (0~1). 폰 화면에서도 지형과 나무 윤곽이 보이는 정도 */
export const NIGHT_DARKNESS = 0.62;
/** 전멸 후 새 판까지 (환생 화면에서 능력치를 찍을 시간. 모두 "바로 시작" 을 누르면 즉시) */
export const RESTART_DELAY_MS = 30_000;

// ───────────────────────── 몬스터 ─────────────────────────

export type MonsterKind = "zombie" | "wolf";
export interface MonsterDef {
  name: string;
  radius: number;
  speed: number;
  hp: number;
  /** 플레이어에게 주는 피해 */
  damage: number;
  /** 건물에 주는 피해 */
  buildingDamage: number;
  attackCooldownMs: number;
  /** 잡았을 때 팀 창고에 들어오는 식량 (사냥) */
  food: number;
}

export const MONSTERS: Record<MonsterKind, MonsterDef> = {
  zombie: { name: "좀비", radius: 13, speed: 58, hp: 60, damage: 12, buildingDamage: 8, attackCooldownMs: 1000, food: 0 },
  wolf: { name: "늑대", radius: 11, speed: 135, hp: 24, damage: 7, buildingDamage: 3, attackCooldownMs: 650, food: 3 },
};

/** 몬스터 공격 사거리 (가장자리 사이 거리) */
export const MONSTER_REACH = 6;
export const MAX_MONSTERS = 80;

/** n일차 밤의 몬스터 수 / 체력 배율 / 늑대 비율 */
export function waveFor(day: number, playerCount: number) {
  const players = Math.max(1, playerCount);
  const count = Math.min(MAX_MONSTERS, Math.round((4 + 3 * (day - 1)) * (0.7 + 0.3 * players)));
  const hpMultiplier = 1 + 0.25 * (day - 1);
  const wolfRatio = Math.min(0.5, 0.25 + 0.05 * (day - 1));
  return { count, hpMultiplier, wolfRatio };
}
