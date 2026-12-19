// 10단계: 판 저장·이어하기 — 저장 파일 모양 (서버가 쓰고 읽음, 클라이언트는 목록용 SaveMeta 만 봄)

/** 저장 형식 버전 (모양이 바뀌면 올리고, 옛 버전은 읽을 때 변환) */
export const SAVE_VERSION = 1;

/** 이어하기 목록에 보이는 요약 */
export interface SaveMeta {
  /** 16단계: 모험 모드 세계면 "adventure" (없으면 생존) */
  mode?: string;
  /** 16단계: 마을 이름 (모험 모드) */
  villageName?: string;
  /** 15단계: 난이도 */
  difficulty?: string;
  /** 21단계: 환생 능력 끄고 시작한 방 */
  noRebirth?: boolean;
  code: string;
  day: number;
  /** 저장 시각 (ms, Date.now) */
  savedAt: number;
  /** 팀원 이름 */
  players: string[];
  /** 모은 수호자의 핵 */
  cores: number;
  /** 53단계: 무한 생존 n일째 (없으면 무한 모드 아님) */
  endless?: number;
}

export interface SavedResource {
  id: string;
  kind: string;
  x: number;
  y: number;
  hp: number;
  alive: boolean;
}

export interface SavedBuilding {
  id: string;
  kind: string;
  tx: number;
  ty: number;
  hp: number;
  maxHp: number;
  /** 1레벨 최대 체력 (업그레이드 배율의 기준) */
  baseMaxHp: number;
  level: number;
  /** 0~1 건설 진행도 */
  progress: number;
  /** 지은 사람의 플레이어 id (접속할 때마다 바뀌는 sessionId 가 아니라 브라우저에 저장된 id) */
  owner: string;
  /** 18단계 농장: 심은 농작물 · 자란 시간 (ms) */
  crop?: string;
  grow?: number;
  /** 19단계: 꾸미기 돌림 · 우체통 편지 · 밥그릇 남은 초 */
  rot?: number;
  letter?: boolean;
  fill?: number;
  /** 21단계: 화로 광석 · 합친 단계 */
  ore?: string;
  merged?: number;
  /** 29-2단계: 봇이 건드리지 않기 */
  botLock?: boolean;
  /** 64단계: 건축가 장인의 손길 (영구 금빛 포탑) */
  gold?: boolean;
}

export interface SavedPlayer {
  pid: string;
  name: string;
  cls: string;
  /** 64단계: 보조 직업 (없으면 보조 없음) */
  cls2?: string;
  /** 70단계: 혼자 시작해서 보조 직업을 골랐음 (사람이 들어와도 계속 바꾸기) */
  subKeep?: boolean;
  /** 능력 (PERK_IDS 순서의 고른 횟수) */
  perks: number[];
  /** 능력 저장 형식 (없으면 17단계 이전 순서) */
  perkVer?: number;
  /** 아직 못 고른 능력 선택 (지금 선택지 포함) */
  perkPending: number;
  kills: number;
  /** 36단계: 직접 잡은 수 (보스 보너스 빼고, 환생 점수 내역) */
  direct?: number;
  /** 36단계: 배고픔 */
  hunger?: number;
  x: number;
  y: number;
  hp: number;
  /** 환생 "불굴" 을 아직 안 썼는지 */
  secondLife: boolean;
  /** 14단계: 판 안 레벨 · 경험치 (옛 저장에는 없음 → Lv1) */
  lv?: number;
  xp?: number;
  /** 15단계: 펫 종류 (없으면 펫 없음) */
  pet?: string;
  /** 18단계: 펫 경험치 (말랑 젤리) · 개인 가방 */
  petXp?: number;
  bag?: Record<string, number>;
  /** 19단계: 펫 이름 · 기분 / 펫 마당에서 쉬는 펫들 (모험 모드) */
  petName?: string;
  petMood?: number;
  /** 44단계: 펫 숨기기 */
  petHidden?: boolean;
  yard?: { kind: string; xp?: number; name?: string; mood?: number }[];
  /** 27단계: 장비 (장착 · 가방) — 서버가 다시 검사해서 불러옴 */
  gear?: { eq: unknown[]; bag: unknown[] };
}

export interface SaveData {
  version: number;
  code: string;
  savedAt: number;
  day: number;
  stock: Record<string, number>;
  weaponLevel: number;
  guardiansDown: number;
  cores: number;
  nextBuildingId: number;
  nextResourceId: number;
  /** 36단계: 환생 점수용 — 포탑·봇·함정·펫이 잡은 수 · 잡은 보스 수 */
  score?: { helper: number; bosses: number };
  resources: SavedResource[];
  buildings: SavedBuilding[];
  players: SavedPlayer[];
  /** 15단계: 난이도 (옛 저장에는 없음 → 보통) */
  difficulty?: string;
  noRebirth?: boolean;
  /** 21단계: 생존 맵 크기 (없으면 옛 100칸 → 새 맵 가운데로 옮김) */
  mapTiles?: number;
  /** 16단계: 모험 모드 세계 (생존 모드 판이면 없음) */
  adventure?: SavedAdventure;
  /** 22단계: 생존 모드 악몽 — 꼬마용 마을 */
  survivalRival?: SavedRival;
  /** 29단계: 생존 모드 별사탕 코인 (모험은 adventure.coins) · 도우미 봇 · 배치도 대기열 */
  coins?: number;
  bots?: unknown;
  /** 53단계: 무한 생존 — 최종 보스를 이긴 날 · 그때 받은 환생 점수 (플레이어 id → 점수) */
  endless?: { from: number; pts?: Record<string, number>; sky?: number; skyNow?: [number, number] };
  /** 54단계: 판 고유 번호 (무한 점수 장부 — 서버에만 있음) */
  runId?: string;
  /** 55-12단계: 운영자 기능을 쓴 판 (환생 점수·업적·기록 없음) */
  adminUsed?: boolean;
  /** 71단계: 이 판을 한 시간 (ms) */
  playMs?: number;
}

/**
 * 16단계: 모험 모드 세계. 자원은 씨앗으로 다시 만들 수 있어서 바뀐 것만 저장한다.
 * 몇 주 동안 이어서 하도록 저장소(Upstash)에 압축해서 둔다 (SaveStore).
 */
export interface SavedAdventure {
  seed: number;
  mapTiles: number;
  villageName: string;
  /** 탐험 안개 비트 (base64, 1 = 가 본 곳) */
  fog: string;
  /** 캐서 없어진 자원: [id, 다시 자라기까지 남은 ms] */
  dead: [string, number][];
  /** 건물을 지어서 영영 없어진 자원 id */
  gone: string[];
  /** 지금까지 흐른 게임 시간 (ms) */
  playMs: number;
  /** 17단계: 정복한 진지 id · 켜진 순간이동 돌 id · 가 본 지역 id (옛 저장에는 없음) */
  camps?: string[];
  stones?: string[];
  regions?: string[];
  /** 18단계: 별사탕 코인 (팀 공용) */
  coins?: number;
  /** 22단계: AI 라이벌 마을 (옛 저장에는 없음 → 처음부터) */
  rivals?: SavedRival[];
  /** 25단계: 떨어뜨린 코인 가방 [주인, x, y, 코인] */
  bags?: [string, number, number, number][];
  /** 25단계: 최종 보스 남은 체력 비율 · 처치함 · 처치한 날 · 함께한 팀원 */
  /** 25단계: 최종 보스 달님 (체력은 계속 저장 · at: 저장한 실제 시각 → 꺼 둔 동안 아주 천천히 회복) */
  moon?: { hp: number; at?: number; down?: boolean; firstAt?: number; downAt?: number; day?: number; team?: string[]; paid?: number; duel?: [number, number] };
}

/** 22단계: AI 마을 하나의 숫자 상태 */
export interface SavedRival {
  key: string;
  /** 자원 포인트 · 지은 계획 칸 수 · 업그레이드 단계 */
  points: number;
  built: number;
  level: number;
  /** 부서져서 다시 지을 계획 칸: [번호, 남은 ms] */
  destroyed: [number, number][];
  /** 촌장 집 남은 체력 비율 */
  hall: number;
  surrendered: boolean;
  /** (27단계에서 습격이 없어짐 — 옛 저장에만 있음, 읽지 않음) */
  raidIn?: number;
  /** 생존 모드: 조용한 날이 끝나는 날짜 */
  quietUntilDay?: number;
  /** 27단계: 촌장 집이 무너진 횟수 · 재건한 횟수 (모험: 재건마다 세기 +1, quietUntilDay = 재건하는 날) */
  hallDowns?: number;
  rebuilds?: number;
  /** 24단계: AI 플레이어 4명 [직업, 레벨, 경험치, 능력 횟수] */
  team?: [string, number, number, number[]][];
  /** 26단계: 전초기지 [번호, 칸 x, 칸 y, 깃발 체력 비율] · 다음 전초기지까지 남은 ms · 다음 번호 */
  outposts?: [number, number, number, number][];
  outpostIn?: number;
  outpostSeq?: number;
}

/** 브라우저 플레이어 id 모양 (서버가 검사) */
export function isPlayerId(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{8,40}$/.test(v);
}

/** 방 코드 모양 (영문 대문자·숫자 4~8자) */
export function isRoomCode(v: unknown): v is string {
  return typeof v === "string" && /^[A-Z0-9]{4,8}$/.test(v);
}
