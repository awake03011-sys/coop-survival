// 클라이언트와 서버가 함께 쓰는 게임 상수.
// 이동/충돌 계산이 양쪽에서 똑같아야 클라이언트 예측이 서버 결과와 일치한다.

export const TILE_SIZE = 32;
// 맵 크기·지형은 data/world.ts, 난이도(몬스터)는 data/difficulty.ts
export * from "./data/world";
export * from "./data/difficulty";
import { MAP_TILES } from "./data/world";
export const MAP_SIZE = TILE_SIZE * MAP_TILES;
export const MAX_PLAYERS = 4;

/** 서버 시뮬레이션 & 클라이언트 입력 전송 간격 (20Hz) */
export const TICK_MS = 50;
/**
 * 38단계: 휘두르기 그림의 타격 순간 (ms) — 공격 그림 3칸 · 초당 12칸 → 2번째 칸이 시작하는 83ms.
 * 채집 효과(깡 소리 · 조각 · 흔들림 · +숫자)를 서버 답을 기다리지 않고 이때 바로 보여 준다.
 */
export const SWING_IMPACT_MS = 83;
/** 38단계: 서버가 채집을 확인해 주지 않으면 이만큼(+ 핑 2배) 뒤 화면 예측을 조용히 되돌림 */
export const HARVEST_CONFIRM_MS = 350;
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
/** 37단계: 채집 — 플레이어 가장자리 ~ 자원 그림 판정(RESOURCE_HIT) 사이 허용 거리 */
export const HARVEST_REACH = PLAYER_RADIUS + ATTACK_REACH;
/** 37단계: 서버는 화면보다 이만큼 넉넉히 본다 (화면은 내 위치를 먼저 움직여 보여 주므로, 걷다가 때리면 서버 위치가 조금 뒤처져 있음) */
export const HARVEST_LAG_SLACK = 18;
/** 37단계: 이 거리 안이면 (딱 붙어 있으면) 방향과 상관없이 캠 */
export const HARVEST_TOUCH_GAP = PLAYER_RADIUS + 6;

/** 13-A: 회복식을 건네줄 수 있는 동료와의 거리 */
export const GIVE_RANGE = 96;

/** 캐릭터 중심 ~ 설치할 타일 중심 최대 거리 */
export const BUILD_RANGE = TILE_SIZE * 8;

// 자원·건물·직업 정의는 표 형태 데이터 파일로 분리했다 (숫자만 바꿔 밸런스 조정)
export * from "./data/resources";
export * from "./data/buildings";
export * from "./data/rivals";
export * from "./data/classes";
export * from "./data/perks";
export * from "./data/leveling";
export * from "./data/pets";
export * from "./data/cosmetics";
export * from "./data/rebirthShop";
export * from "./data/adventure";
export * from "./data/shop";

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

// 9단계: 수호자 둥지 · 제단 · 끝판왕 / 건물 업그레이드
export * from "./data/guardians";
export * from "./data/upgrades";
export * from "./data/hunger";
export * from "./data/petgrow";
export * from "./data/dash";
export * from "./data/thrill";
export * from "./data/moon";
export * from "./data/frenzy";
export * from "./data/equipment";
export * from "./data/night";
export * from "./data/bots";
export * from "./data/blueprints";
export * from "./data/hotkeys";
export * from "./data/endless";
export * from "./data/altar";
