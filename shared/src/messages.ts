import type { BuildingKind, ResourceType } from "./constants";

// 클라이언트 → 서버
export interface InputMessage {
  seq: number;
  x: number;
  y: number;
}
export interface AttackMessage {
  /** 조준 방향 (정규화된 벡터) */
  ax: number;
  ay: number;
}
export interface BuildMessage {
  kind: BuildingKind;
  tx: number;
  ty: number;
}

// 서버 → 클라이언트
export interface SwingEvent {
  id: string;
  ax: number;
  ay: number;
}
/** 21단계: 대시 시작 (효과용) */
export interface DashEvent {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  cls: string;
}
export interface HarvestEvent {
  nodeId: string;
  by: string;
  resource: ResourceType;
  amount: number;
  /** 창고가 가득 차서 일부/전부 버려짐 */
  full?: boolean;
  /** 건설 자리라서 남은 자원을 한 번에 캐고 치움 (노드가 사라짐) */
  cleared?: boolean;
}
export interface BuildErrorEvent {
  reason: string;
}
export interface MonsterHitEvent {
  id: string;
  by: string;
  damage: number;
  /** 치명타 (능력) */
  crit?: boolean;
  /** 이 공격으로 죽었는지 (사망 효과음/파티클) */
  killed?: boolean;
  /** 방패병이 정면에서 막음 (피해 감소) */
  blocked?: boolean;
  /** 39-3단계: 보스 구역 밖에서 때려서 막힘 (피해 0, 💫 방어막) */
  zone?: boolean;
  /** 62단계 수호자 기믹으로 막힘: shell 거북 등껍질 · dark 어둠 속 마법사 · fake 가짜 분신 · air 하늘의 불새 · fire 화로 보호막 */
  gim?: "shell" | "dark" | "fake" | "air" | "fire";
}
export interface MonsterAttackEvent {
  id: string;
  /** 공격 대상 위치 (모션 방향) */
  x: number;
  y: number;
}

/** 화살 (사냥꾼/포탑): 시각 효과용. 피해는 monsterHit 로 따로 옴 */
/** 16단계 모험 모드: 처음 들어올 때 탐험 안개 전체 (비트 배열 base64, 1 = 가 본 곳) */
export interface FogInitEvent {
  cols: number;
  rows: number;
  /** 안개 칸 한 변 (px) */
  cellPx: number;
  data: string;
}

/** 16단계: 새로 드러난 안개 칸 (row * cols + col) */
export interface FogEvent {
  c: number[];
}

/** 17단계: 유니콘 반짝이 오라가 1초마다 터질 때 (범위 표시 + 회복받은 동료 머리 위 하트) */
export interface AuraEvent {
  /** 유니콘 플레이어 id */
  id: string;
  /** 실제 적용된 반경 (능력 "넓은 반짝이" 포함) */
  radius: number;
  /** 이번에 회복받은 플레이어 id */
  healed: string[];
}

export interface ShotEvent {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** 쏜 사람 sessionId 또는 포탑 건물 id */
  by: string;
  /** 모양: 화살(기본) / 대포알 / 마법 번개 */
  kind?: "arrow" | "cannon" | "magic" | "frost" | "rainbow" | "tteok" | "point" | "pebble" | "sky";
}

/** 적의 투사체 (해골 화살, 보스 탄막). 날아가는 동안 피할 수 있다 */
export interface ProjectileEvent {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** px/s */
  speed: number;
  kind: "bone" | "orb" | "fire" | "ice" | "venom" | "shadow" | "chaos" | "arrow";
}
/** 투사체가 중간에 멈춤 (맞았거나 벽에 막힘) */
export interface ProjectileEndEvent {
  id: number;
  x: number;
  y: number;
}
/** 보스 패턴 시작: 경고 표시 */
export interface BossCastEvent {
  id: string;
  pattern: string;
  name: string;
  x: number;
  y: number;
  /** 경고 원 반경 */
  radius?: number;
  /** 이 시간 뒤에 터짐 */
  delayMs?: number;
  /** 여러 곳 (바위 던지기) */
  spots?: { x: number; y: number }[];
  /** 돌진 방향과 거리 */
  dx?: number;
  dy?: number;
  length?: number;
  /** 9단계: 테마 (불·얼음·독·암흑·혼돈) */
  fx?: string;
  /** 고리 파동: 고리 반경들, 두께, 고리 사이 간격(ms) */
  rings?: number[];
  width?: number;
  stepMs?: number;
  /** 62단계 덩굴 채찍: 선분들 (보스 → 끝) · 급강하 불 고리 반경 */
  lines?: { x1: number; y1: number; x2: number; y2: number }[];
  ring?: number;
  /** 55단계: 장판 안전지대 반경 (spots = 안전지대) · 부채꼴 각도(도) · 탄 수 · 원형 탄막의 틈(탄 수)과 그 방향(라디안) */
  safeRadius?: number;
  spread?: number;
  count?: number;
  gap?: number;
  angle?: number;
}
/** 폭발/충격 (보스 내려찍기, 바위, 폭발 함정, 대포) */
export interface BlastEvent {
  x: number;
  y: number;
  radius: number;
  kind: "slam" | "boulder" | "explosion" | "cannon" | "bomb" | "fire" | "ice" | "venom" | "shadow" | "chaos";
  /** 고리 모양 (안쪽 반경, 9단계 고리 파동) */
  inner?: number;
}
/** 독 거미가 뱉은 독: (x1,y1) → (x,y) 에 delayMs 뒤 떨어져 durationMs 동안 장판 */
export interface PoisonEvent {
  x1: number;
  y1: number;
  x: number;
  y: number;
  radius: number;
  delayMs: number;
  durationMs: number;
  /** 62단계: 장판 종류 (없으면 독) — fire 불 고리 · ice 얼음 바닥 (위에서는 느려짐) */
  kind?: "venom" | "fire" | "ice";
}
/** 62단계 수호자 기믹 알림 (화로 꺼짐 · 등껍질 깨짐 · 분신 들킴 · 어둠 속) */
export interface BossGimmickEvent {
  id: string;
  kind: "brazierOut" | "brazierAll" | "brazierRelit" | "shellBreak" | "caught" | "fake" | "dark" | "lit";
  text: string;
  x: number;
  y: number;
}
/** 치유 주술사가 주변 몬스터 회복 */
export interface MonsterHealEvent {
  id: string;
  x: number;
  y: number;
  radius: number;
  /** 회복된 몬스터 id */
  ids: string[];
}
/** 땅굴 두더지가 땅 위로 튀어나옴 */
export interface MoleSurfaceEvent {
  id: string;
  x: number;
  y: number;
}
/** 수리 로봇이 건물을 고침 */
export interface RepairBeamEvent {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
/** 화염 포탑이 주변을 태움 */
export interface FlameEvent {
  by: string;
  x: number;
  y: number;
  range: number;
}
/** 텔레포트 패드로 이동 */
export interface TeleportEvent {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
export interface BossSpawnEvent {
  id: string;
  kind: string;
  /** 53단계: 무한 생존에서 다시 나온 예전 보스 (조금 더 셈) */
  endless?: boolean;
}
/** 대규모 습격: warning (inMs 뒤 dir 방향에서 몰려옴) → start (한꺼번에 나타남) */
export interface RaidEvent {
  stage: "warning" | "start";
  inMs: number;
  /** 플레이어 무리에서 습격이 오는 방향 (단위 벡터, 화면 기준 y 는 아래가 +) */
  dirX: number;
  dirY: number;
  count: number;
}
/** 엘리트 몬스터 처치 (by: 잡은 플레이어 또는 건물 id) */
export interface EliteKilledEvent {
  x: number;
  y: number;
  kind: string;
  by: string;
  reward: Partial<Record<ResourceType, number>>;
  bonusKills: number;
}
export interface BossDefeatedEvent {
  kind: string;
  reward: Partial<Record<ResourceType, number>>;
  bonusKills: number;
  bonusPerk: boolean;
}
/** 스킬 사용 (모두에게) */
export interface SkillEvent {
  id: string;
  skill: string;
  x: number;
  y: number;
  ax: number;
  ay: number;
  cooldownMs: number;
  /** 24단계: AI 플레이어 스킬 (id 가 몬스터 id) */
  cls?: string;
  /** 36단계: 두 번째 스킬 (전사 가시 함성) · 43-2단계: 세 번째 스킬 (숨은 친구) */
  slot?: 1 | 2 | 3 | 4;
  /** 48단계 명화 낙하: 이번 판에 남은 횟수 */
  left?: number;
  /** 43-2단계: 밤마다 1번 스킬을 밤에 썼으면 그 날 (클라이언트가 그 밤 동안 버튼을 막음) · 효과 반경 */
  night?: number;
  r?: number;
  /** 39단계 보름달 점프: 뛴 자리 (x,y 는 내려앉은 자리) · 잠든 몬스터 위치 [x,y,x,y...] */
  x0?: number;
  y0?: number;
  zz?: number[];
  /** 41단계 차원 발 내려찍기: 발이 떨어질 자리 */
  tx?: number;
  ty?: number;
  /** 41단계 시점 비틀기: 납작해진 몬스터 id · 시간 (ms) */
  flat?: string[];
  dur?: number;
  /** 42단계 그림 소환: 그림(우리 편 보스) id · 보스 종류 */
  ally?: string;
  kind?: string;
  /** 42단계 오늘의 영감: 나온 결과 */
  inspire?: string;
  /** 43단계 신사의 품격: 받은 아군 (사람 · 봇 id) · 반짝 인사: 멈춘 몬스터 id */
  ids?: string[];
  waved?: string[];
  /** 43-2단계 반짝 인사: 팬이 된 몬스터 id */
  fan?: string;
}
/** 42단계 숨은 화가 "오늘의 영감" 결과 (모두에게) */
export interface InspireEvent {
  /** INSPIRES id · 무리 · 이름 · 아이콘 */
  id: string;
  group: string;
  name: string;
  icon: string;
  /** 부른 화가 (sessionId) · 자리 */
  by: string;
  x: number;
  y: number;
  /** 지속 (ms, 0 = 한 번) · 범위 */
  ms: number;
  r?: number;
  /** 영향을 받은 플레이어 (쿨타임 초기화 · 신나는 발걸음 · 무지개 비) / 춤추는 몬스터 */
  ids?: string[];
  mons?: string[];
  /** 고무 오리: 굴러가는 방향 (1 = 오른쪽) */
  dir?: number;
}
/** 42단계 그림 복권 긁기 결과 (긁은 사람에게만) */
export interface ScratchResult {
  ok: boolean;
  reason?: string;
  prize?: string;
  name?: string;
  icon?: string;
  /** 오늘 남은 장수 */
  left: number;
}
/** 41단계 상자 고양이: 멍해진 몬스터 머리 위에 "?" (first: 처음 본 적 "이게 뭐지?") */
export interface HuhEvent {
  ids: string[];
  ms: number;
  first?: boolean;
}
/** 수리/치료 같은 숫자 띄우기 */
export interface FloatEvent {
  x: number;
  y: number;
  text: string;
  color: string;
  by?: string;
}

// ───────────────────────── 9단계 ─────────────────────────

/** 수호자 처치 (index: NESTS 순서) */
export interface GuardianDefeatedEvent {
  index: number;
  kind: string;
  reward: Record<string, number>;
  bonusKills: number;
  perks: number;
  cores: number;
}
/** 69단계: 수호자 보상 장비 (받은 사람에게만) — 상자가 열리며 장비가 솟아오름 */
export interface GuardianGearEvent {
  /** NESTS 순서 (-1 = 운영자 도구) */
  index: number;
  /** 받은 (또는 강화된) 장비 — id 없음 */
  item: { b: string; r: number; s: [string, number][]; fx?: string; e?: number };
  name: string;
  enhanced: boolean;
  /** 이미 +5강 (또는 가방이 가득) → 재료로 바꿈 (팀 창고) */
  salvaged: boolean;
  salvage?: Record<string, number>;
  equipped: boolean;
}
/** 65단계: 보스 구역에 고급 자원이 솟아남 (index: NESTS 순서 · 구역 가운데·반지름 · 새 자원) */
export interface ZoneBloomEvent {
  index: number;
  x: number;
  y: number;
  r: number;
  nodes: { id: string; kind: string; x: number; y: number }[];
}
/** 끝판왕 페이즈 전환 */
export interface BossPhaseEvent {
  id: string;
  phase: number;
  name: string;
  x: number;
  y: number;
  /** 45-2단계: 모서리 수호자 화남 (💢) */
  rage?: boolean;
  invulnMs?: number;
}
/** 제단에서 끝판왕 소환 시작 (inMs 뒤 등장) */
export interface FinalSummonEvent {
  by: string;
  inMs: number;
  /** 14단계: 15일차 밤에 저절로 (피해량 3배) */
  auto?: boolean;
}
/** 15단계: 펫 길들이기 시도 결과 */
/** 20단계: 길들이기 시작 (몬스터가 1초 동안 멈춰 받아먹음) */
export interface TameStartEvent {
  by: string;
  id: string;
  x: number;
  y: number;
  cookie: boolean;
  ms: number;
  /** 이번 성공 확률 (0~1) */
  chance: number;
}
export interface TameEvent {
  by: string;
  x: number;
  y: number;
  ok: boolean;
  kind: string;
}
/** 15단계: 이모티콘 */
export interface EmoteEvent {
  id: string;
  emote: string;
}
/** 14단계: 판 안 레벨업 */
export interface LevelUpEvent {
  id: string;
  lv: number;
  x: number;
  y: number;
}
/** 게임 클리어 */
export interface GameClearEvent {
  days: number;
  team: { name: string; kills: number; cls: string }[];
  totalKills: number;
}

/** 17단계 모험 모드: 몬스터 진지 정복 (모두에게) */
export interface CampConqueredEvent {
  id: string;
  region: number;
  x: number;
  y: number;
  /** 마지막 한 방을 친 사람 이름 */
  by: string;
  reward: Record<string, number>;
  xp: number;
  /** 18단계: 받은 별사탕 코인 */
  coins?: number;
  /** 26단계: 받은 환생 포인트 */
  points?: number;
}

/** 17단계: 순간이동 돌이 켜짐 */
export interface StoneLitEvent {
  id: string;
  region: number;
  by: string;
}

/** 17단계: 팀이 새 지역을 처음 발견 */
export interface RegionFoundEvent {
  region: number;
  by: string;
  /** 26단계: 받은 환생 포인트 */
  points?: number;
}

/** 18단계: 코인 줍기 */
export interface CoinPickEvent {
  id: string;
  by: string;
  v: number;
  x: number;
  y: number;
}

/** 18단계: 상점에서 사고팔기 성공 */
export interface ShopDoneEvent {
  kind: "buy" | "buyMeal" | "sell";
  item?: string;
  res?: string;
  n: number;
  coins: number;
}

/** 18단계: 농작물 수확 */
export interface CropHarvestEvent {
  x: number;
  y: number;
  crop: string;
  n: number;
  by: string;
}
