import { prof } from "./Prof";
import {
  scaleBossDamage,
  ENDLESS,
  endlessBossMul,
  endlessDay,
  endlessScale,
  PET,
  TAME_INTO,
  type PetKind,
  difficultyOf,
  partyBoost,
  isGameDifficulty,
  type GameDifficulty,
  BOSS_DELAY_MS,
  BossDef,
  bossFor,
  BossKind,
  BossPattern,
  ALTAR,
  BOSSES,
  BOSS_WARN,
  BossPhase,
  blocksMover,
  buildingTiles,
  FINAL,
  NEST,
  isGuardianKind,
  BOSS_ZONE,
  NESTS,
  BUILDING_AGGRO,
  PatternFx,
  DIFFICULTY,
  ELITE,
  MAP_SIZE,
  MONSTER_REACH,
  MONSTERS,
  MonsterDef,
  MonsterKind,
  PLAYER_RADIUS,
  TILE_SIZE,
  ALTAR_HP,
  ALTAR_TARGET_ID,
  finalSpawnAt,
  GUARDIAN_DIFF,
  GUARDIAN_DOT,
  GUARDIAN_SHIELD,
  GUARDIAN_GIMMICK,
  scaleBossTempo,
  pickFeatured,
  rollKind,
  rosterFor,
  waveFor,
  type Wave,
  AI_TEAM,
  CLASSES,
  skillById,
  type AiClass,
  type AiStats,
  AFFIX,
  type AffixKey,
} from "../../../shared/src/constants";
import type {
  BlastEvent,
  BossGimmickEvent,
  BossCastEvent,
  BossSpawnEvent,
  MonsterAttackEvent,
  MonsterHealEvent,
  MonsterHitEvent,
  MoleSurfaceEvent,
  PoisonEvent,
  ProjectileEndEvent,
  ProjectileEvent,
  RaidEvent,
  DashEvent,
  ShotEvent,
  SkillEvent,
} from "../../../shared/src/messages";
import { CollisionWorld, distanceToTile, findFreeSpot, moveCircle } from "../../../shared/src/movement";
import { SpatialGrid } from "../../../shared/src/spatial";
import { PAINT_SUMMON } from "../../../shared/src/data/painter";
import { GameState, Monster, Player } from "../rooms/schema";
import { FlowField } from "./FlowField";

/** GameRoom 이 몬스터 시스템에 제공하는 기능 */
export interface MonsterContext {
  state: GameState;
  world: CollisionWorld;
  /** 나무/돌이 있어 지나갈 수 없는 칸 인덱스 */
  blockedCells(): Iterable<number>;
  /** (tx, ty) 칸의 건물 id (몬스터를 막는 건물만) */
  buildingIdAt(tx: number, ty: number): string | undefined;
  /** 모든 건물 (공성 몹 목표 찾기, 자폭 피해). 몬스터를 막지 않는 건물도 포함 */
  forEachBuilding(cb: (id: string, tx: number, ty: number) => void): void;
  /** (tx, ty) 칸의 건물 id (막지 않는 건물 포함) */
  anyBuildingIdAt(tx: number, ty: number): string | undefined;
  /** by: 때린 몬스터 id (33단계: 포탑이 그 몬스터를 먼저 노림) */
  damageBuilding(id: string, amount: number, by?: string): void;
  damagePlayer(sessionId: string, amount: number, opts?: { dot?: boolean }): void;
  /** 29단계: 플레이어 말고도 노릴 대상 (도우미 봇 — id 는 "bot:…") */
  extraTargets?(): { id: string; p: { x: number; y: number } }[];
  /** 회복 토템 범위 안: 독에 걸리지 않음 */
  poisonImmune(sessionId: string): boolean;
  /** 몬스터가 죽음. by: 플레이어 sessionId 또는 건물 id */
  onKilled(kind: MonsterKind, by: string, x: number, y: number, elite: boolean, id?: string): void;
  broadcast(type: string, message: unknown): void;
  /** 게임 시각 (ms, 일시정지 동안 멈춤) */
  now(): number;
  /** 39-3단계: 공격자(플레이어 · 봇 · 건물) 자리. human: 사람 플레이어. 모르면 null (구역 검사 안 함) */
  attackerPos?(by: string): { x: number; y: number; human: boolean } | null;
  /** 43-2단계: 팬이 사라짐 → 경험치 (owner 는 여우신사) */
  onFanBye?(kind: MonsterKind, owner: string, x: number, y: number, elite: boolean): void;
  /** 39-3단계: 보스 구역 밖에서 때려서 막힘 (알림) */
  onZoneBlocked?(by: string, monsterId: string): void;
  /** 서리: 플레이어를 ms 동안 느리게 */
  chillPlayer(sessionId: string, ms: number): void;
  /** 62단계 그림자 마법사: (x, y) 가 조명(조명 건물 · 제단 불꽃 · 무지개빛) 안인가 — 낮밤 상관없음 */
  lightAt?(x: number, y: number): boolean;
  /** 24단계 AI 채집가: (cx, cy) 에서 range 안, (x, y) 에서 가장 가까운 살아 있는 자원 */
  aiFindNode?(x: number, y: number, cx: number, cy: number, range: number, skip?: string): { id: string; x: number; y: number; r: number } | null;
  /** AI 채집가가 자원을 한 번 캠 (우리 창고에는 안 들어감). false: 이미 없어짐 */
  aiHitNode?(id: string, by: string): boolean;
  /** 43-2단계 깜짝 상자: 상자 속에 숨은 플레이어는 몬스터가 대상으로 삼지 않음 (무적은 아님) */
  untargetable?(sessionId: string): boolean;
  /** 43-2단계 "3D라서": 투사체가 이 플레이어를 옆으로 비껴 지나감 (true 면 맞지 않음, 표시는 쪽에서) */
  deflectShot?(sessionId: string): boolean;
  /** 55단계: 몬스터가 1순위로 노리는 제단 자리 (생존 모드 · 살아 있을 때만, 아니면 null). 맞으면 damagePlayer(ALTAR_TARGET_ID) */
  altarTarget?(): { x: number; y: number } | null;
}

/** 24단계: AI 플레이어 (RivalSystem 이 정한 직업·능력치) */
interface AiRuntime {
  cls: AiClass;
  stats: AiStats;
  skillAt: number;
  dashAt: number;
  regenFrac: number;
  /** 일: 자원 / 고칠 건물 / 걸어갈 자리 · 다시 고르는 시각 */
  job?: { kind: "node" | "bld" | "walk"; id?: string; x: number; y: number; r: number };
  jobAt: number;
  /** 사냥감 (들판 몬스터) · 다시 찾는 시각 */
  prey?: string;
  preyAt: number;
  /** 막힌 채로 걷는 시간 (일 바꾸기) */
  stuckMs: number;
  stuckCount: number;
  /** 칸 길찾기: 목표 칸 · 경유점 · 다시 찾는 시각 */
  pathKey?: string;
  path?: { x: number; y: number }[] | null;
  pathAt: number;
  /** 못 가는 자원 (다음엔 다른 자원) */
  skipNode?: string;
  /** 25단계: 일하는 범위 · 바깥 성벽 반지름 (요새 크기마다, px) */
  work: number;
  wallR: number;
}

/** AI 플레이어가 RivalSystem 에 알려 주는 일 (경험치) */
export interface AiHooks {
  xp(id: string, amount: number): void;
}

type Pattern = BossPattern & PatternFx;

/** 보스가 지금 하고 있는 패턴 */
type P<K extends BossPattern["id"]> = Extract<BossPattern, { id: K }> & PatternFx;
type BossAction =
  | { type: "slam"; p: P<"slam">; at: number; x: number; y: number }
  | { type: "boulders"; p: P<"boulders">; at: number; spots: { x: number; y: number }[] }
  | { type: "charge"; p: P<"charge">; dashAt: number; until: number; dx: number; dy: number; hit: Set<string> }
  | { type: "barrage"; p: P<"barrage">; nextAt: number; wavesLeft: number; gapAt: number }
  | { type: "spiral"; p: P<"spiral">; nextAt: number; wavesLeft: number; angle: number }
  | { type: "nova"; p: P<"nova">; x: number; y: number; at: number; ring: number }
  // 55단계
  | { type: "fan"; p: P<"fan">; nextAt: number; wavesLeft: number; dx: number; dy: number }
  | { type: "zones"; p: P<"zones">; at: number; x: number; y: number; safe: { x: number; y: number }[] }
  // 62단계 수호자 전용
  | { type: "dive"; p: P<"dive">; at: number; x: number; y: number }
  | { type: "vines"; p: P<"vines">; at: number; lines: { x1: number; y1: number; x2: number; y2: number }[] }
  | { type: "clones"; p: P<"clones">; until: number; nextAt: number };

/** 62단계 수호자 고유 기믹 상태 */
type GuardianGim =
  /** 불새: 둥지 둘레 화로 (살아 있는 동안 보호막) · 다 꺼진 뒤 다시 붙는 시각 */
  | { kind: "fire"; braziers: Set<string>; relightAt: number; x: number; y: number }
  /** 거북: 등껍질 얼음 (0 이 되면 어디든 맞음) */
  | { kind: "frost"; shell: number; shellMax: number }
  /** 덩굴 여왕: 지금 나와 있는 가짜 분신 */
  | { kind: "venom"; clones: Set<string> }
  /** 마법사: 빛 안에 들어온 시각 (0 = 어둠) · 안내를 마지막으로 보낸 시각 */
  | { kind: "shadow"; litSince: number; hintAt: number; escape?: boolean };

interface BossRuntime {
  kind: BossKind;
  def: BossDef;
  nextPatternAt: number;
  action?: BossAction;
  lastPattern?: string;
  /** 지금 쓰는 패턴 / 간격 배율 / 속도 배율 (끝판왕 페이즈마다 바뀜) */
  patterns: Pattern[];
  everyMul: number;
  speedMul: number;
  /** 끝판왕: 지금 페이즈 (0 = 1페이즈) */
  phase: number;
  /** 45-2단계 수호자 화남: 패턴을 섞어 쓸 확률 · 같이 쓰는 두 번째 패턴 */
  mix: number;
  side?: BossAction;
  /** 55단계 소환형: 보호막을 걸어 주는 졸개 id (다 잡으면 보호막이 벗겨짐) */
  guards?: Set<string>;
  /** 55단계: 맵 난이도 강화 (수호자만) */
  gdiff?: { everyMul: number; mix: number };
  /** 62단계: 수호자 고유 기믹 (처음 생각할 때 만듦) */
  gim?: GuardianGim;
}

/** 둥지 몬스터: 둥지 가운데와 범위 (멀리 따라오지 않음) */
/** 33단계: 몬스터가 노리는 건물 */
interface BTarget {
  id: string;
  tx: number;
  ty: number;
  x: number;
  y: number;
}

/** 33단계: 건물 칸 묶음 (8칸 × 8칸) — 가까운 건물을 빨리 찾기 */
const BIDX_CELL = 8;
const BIDX_MS = 400;

interface HomeInfo {
  nest: number;
  x: number;
  y: number;
  aggro: number;
  leash: number;
  /** 마지막으로 플레이어가 범위 안에 있던 시각 (회복은 한동안 아무도 없을 때) */
  seenAt: number;
  regenFrac: number;
}

interface MonsterRuntime {
  id: string;
  kind: MonsterKind;
  /** 36단계: 멀리 있을 때 몇 번째 틱에 움직이나 (0~2) · 건너뛴 시간 (ms) */
  farPhase?: number;
  /** 46단계: 원거리 시야 검사 결과를 잠깐 (0.15초) 기억 */
  losAt?: number;
  losOk?: boolean;
  farAcc?: number;
  /** 51단계: 몰림 — 지난번 밀어내기에서 겹친 이웃 수 · 앞으로 못 나아간 횟수 (몰려서 기다리는 중이면 2틱에 한 번만 생각) */
  crowd?: number;
  stuckN?: number;
  /** 51단계: 몰렸을 때 옆으로 퍼지는 방향 (1 / -1, 몬스터마다 고정) */
  spreadSide?: number;
  /** 25단계 모험 스릴: 풀숲에 숨은 매복 무리 (무리 번호) · 끝까지 쫓아오는 사냥꾼 (지역 번호) */
  lurk?: number;
  hunter?: number;
  /** 25단계 최종 보스 달님: 움직임·기술은 MoonBoss 가 직접 (여기선 생각하지 않음). 피해는 sink 로 넘김 (진짜 체력은 1억이라 schema 는 비율만) */
  external?: boolean;
  sink?: (amount: number, by: string) => { frac: number; dead: boolean; dealt?: number };
  /** 그날 배율(공격·속도)과 엘리트 배율이 적용된 능력치 */
  def: MonsterDef;
  elite: boolean;
  schema: Monster;
  x: number;
  y: number;
  lastAttackAt: number;
  /** 감속 함정 */
  slowUntil: number;
  slowMul: number;
  /** 13-B: 기절 (이 시각까지 움직이지도 공격하지도 못함) */
  stunUntil: number;
  /** 20단계: 지금 받아먹는 중 (다른 사람이 같이 못 길들임) */
  taming?: boolean;
  /** 41단계 상자 고양이: 이미 "이게 뭐지?" 했음 (적마다 한 번) · 시점 비틀기로 납작해진 동안 받는 피해 배율 */
  puzzled?: boolean;
  paperUntil?: number;
  paperMul?: number;
  /** 43단계 여우신사 "지목": 이 시각까지 👉 — 받는 피해 ×mul (표시한 여우신사 by) */
  mark?: { by: string; until: number; mul: number };
  /** 원거리: 도망치는 중 (너무 가까우면 시작, 사거리 중간쯤까지 벌어지면 멈춤) */
  fleeing?: boolean;
  /** 62단계: 가짜 분신 · 화로의 주인 보스 id */
  gimOf?: string;
  /** 62단계 거북: 머리를 천천히 돌림 (지난번 돈 시각) */
  faceAt?: number;
  boss?: BossRuntime;
  /** 바라보는 방향 (방패병 정면 판정) */
  faceX: number;
  faceY: number;
  /** 특수 능력 (독 뱉기 / 치유) 마지막 사용 시각 */
  lastSpecialAt: number;
  /** 공성 몹: 노리는 건물 */
  siege?: { id: string; tx: number; ty: number; x: number; y: number };
  siegeRetargetAt: number;
  /** 33단계: 플레이어가 가까이 없을 때 노리는 가까운 건물 (null = 둘레에 없음) */
  bTarget?: BTarget | null;
  bRetargetAt?: number;
  /** 공성 몹: 나무/바위에 막혀 잠깐 길찾기로 우회하는 중 */
  detourUntil: number;
  /** 땅굴 두더지: 땅속이면 목표 지점과 최대 시각 */
  burrow?: { x: number; y: number; until: number; retargetAt: number };
  /** 9단계: 둥지 몬스터 (수호자·졸개) */
  home?: HomeInfo;
  /** 39-3단계: 보스 구역 (밖에서 때리면 피해 0) · 사람이 구역 안에서 마지막으로 때린 시각 */
  zone?: { x: number; y: number; r: number };
  zoneFightAt?: number;
  /** 9단계: 아침이 와도 사라지지 않음 (둥지 몬스터 · 끝판왕) */
  persistent?: boolean;
  /** 16단계 모험 모드: 들판에서 생긴 몬스터 (가까운 플레이어만 쫓고, 모두에게서 멀어지면 사라짐) */
  wild?: boolean;
  /** 17단계 모험 모드: 이 진지(site id)의 진지 자체 또는 지키는 몬스터 */
  campSite?: string;
  /** 9단계: 이 시각까지 무적 (끝판왕 페이즈 전환) */
  invulnUntil?: number;
  /** 22단계: AI 라이벌 마을 (주민 · 기지 건물 · 습격 부대) */
  rival?: RivalInfo;
  /** 24단계: AI 플레이어 */
  ai?: AiRuntime;
  /** 26단계: 정예 특성 */
  affix?: AffixRuntime;
  /** 26단계: 필드 이벤트 몬스터 (몰이 · 별똥별 · 미스터리 상자) — 남은 수를 셈 */
  tag?: string;
  /** 36단계: 보스가 도발에 걸렸는지 (도발 id · 다시 정하는 시각 · 걸림) */
  tauntRoll?: { key: string; until: number; ok: boolean };
  /** 42단계: 숨은 화가의 "그림" — 우리 편 (주인 · 사라지는 시각 · 맞받아치기 시각) */
  ally?: { owner: string; until: number; hurtAt: number; base?: number; power?: number; fan?: boolean };
}

/** 36단계: AI 근접 직업(전사 등)이 일하다가 알아채는 거리 (사냥꾼은 활 사거리) */
const AI_SIGHT = 200;

/** 36단계: 도발 (호위봇 · 전사 "가시 함성") — 반경 안 몬스터가 이 대상을 1순위로 노림 */
export interface Taunt {
  id: string;
  x: number;
  y: number;
  r: number;
  /** 보스가 걸릴 확률 (1 = 항상) · 보스가 끌려오는 시간 (도발 시작부터, ms) · 확률을 다시 굴리는 간격 */
  bossChance: number;
  bossMs: number;
  rollMs: number;
  since: number;
}

/** 26단계: 정예 특성 상태 */
interface AffixRuntime {
  keys: Set<AffixKey>;
  /** 보호막: 다음에 켜지거나 꺼지는 시각 */
  shieldAt: number;
  shieldOn: boolean;
  splitDone: boolean;
}

/** 22단계: AI 마을 몬스터 정보 (RivalSystem 이 정함) */
export interface RivalInfo {
  /** 마을 번호 (1~6) */
  team: number;
  role: "res" | "bld" | "raid";
  /** 받는 피해 ÷ armor */
  armor: number;
  /** 포탑: 사거리 · 간격 · 피해 */
  turret?: { range: number; cooldownMs: number; damage: number };
  /** 함정: 밟은 플레이어에게 간격마다 피해 */
  trap?: { radius: number; cooldownMs: number; damage: number };
  /** AI 플레이어: 할 일 하는 자리 (아무도 없고 할 일이 없을 때 가서 도구질) */
  work?: { x: number; y: number };
  /** 마지막으로 맞은 시각 (수리 기다리기) */
  hitAt: number;
}

/** 독 장판 (at 부터 until 까지) */
interface Puddle {
  x: number;
  y: number;
  radius: number;
  dps: number;
  at: number;
  until: number;
  /** 62단계: 불 고리 · 얼음 바닥 (얼음은 피해 없이 미끄러짐) */
  kind?: "venom" | "fire" | "ice";
  /** 70단계: 수호자 지속 피해 — 0.5초마다 이 값 그대로 (방어력에 줄지 않음 · GUARDIAN_DOT) */
  tick?: number;
}

/** 방패병이 도는 속도 (라디안/초) */
const SHIELD_TURN_RATE = 2.2;
/** 공성 몹 목표 다시 찾는 간격 */
const SIEGE_RETARGET_MS = 600;
/** 독 장판 피해 간격 */
const PUDDLE_TICK_MS = 500;
/** 두더지가 땅속에 있을 수 있는 최대 시간 */
const BURROW_MAX_MS = 25_000;

interface SpawnSpec {
  kind: MonsterKind;
  hp: number;
  elite?: boolean;
}

/** 오늘 밤 대규모 습격 일정 (밤 시작부터 흐른 시간 기준) */
interface RaidPlan {
  warnAtMs: number;
  atMs: number;
  count: number;
  warned: boolean;
  /** 몰려오는 방향 (플레이어 무리 중심에서 바깥쪽 단위 벡터) */
  dirX: number;
  dirY: number;
}

interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 남은 비행 거리 */
  left: number;
  damage: number;
  /** 맞으면 느려짐 (서리) */
  chillMs?: number;
  /** 22단계: AI 마을 포탑 화살 (자기 마을 벽을 지나감) */
  pass?: boolean;
  /** 43-2단계 "3D라서": 이미 비껴 지나간 플레이어 (다시 맞지 않음) */
  missed?: string;
}

const FLOW_INTERVAL_MS = 400;
/** 46단계: 길찾기를 한 틱에 이만큼 칸만 계산 (130×130 맵 ≈ 4~6틱에 나눠) */
const FLOW_STEP_BUDGET = 4000;
/** 36단계: 모든 플레이어·봇에서 이만큼(px) 넘게 떨어진 몬스터는 FAR_EVERY 틱에 한 번만 생각·이동 (안 보이는 곳 · 서버 계산·보내는 데이터 줄이기) */
const FAR_PX = 1000;
const FAR_EVERY = 3;
/** 46단계: 더 멀면 (화면 두 개 넘게) 4틱에 한 번 */
const VERY_FAR_PX = 1600;
const VERY_FAR_EVERY = 4;
/** 46단계: 제자리 몬스터 밀어내기 간격 (틱) */
const STILL_EVERY = 3;
/** 51단계: 한곳에 몰린 몬스터 — 겹친 이웃이 이만큼이면 "몰림" */
const CROWD_N = 5;
/** 51단계: 몰려서 앞으로 못 나아가는(막혀서 기다리는) 몬스터는 이 틱마다 한 번만 생각·이동 */
const CROWD_EVERY = 2;
/** 51단계: 밀어내기에서 셈하는 겹친 이웃 최대 수 (수십 마리가 한 점에 쌓여도 몬스터마다 일이 일정하게) */
const SEP_MAX = 8;
/** 51단계: 이만큼 넘게 겹치면 옆으로 살짝 퍼짐 (속도 비율) */
const SPREAD_N = 7;
const SPREAD_SPEED = 0.45;
/** 51단계: 몰린 몬스터는 위치가 이만큼(px) 넘게 바뀌어야 보냄 (밀어내기로 1px 씩 떨리는 것까지 매 틱 보내지 않게) */
const CROWD_SYNC_PX = 2;
/** 16단계: 들판 몬스터가 플레이어를 알아채는 거리 */
const WILD_AGGRO = 1000;
/** 36단계: 봇이 대상이면 이 거리 안에선 길찾기 지도 대신 곧장 (도발 반경보다 조금 넓게) */
const BOT_DIRECT_CHASE = 320;
/** 이 거리 안이면 길찾기 대신 플레이어에게 곧장 */
const DIRECT_CHASE_DIST = TILE_SIZE * 1.5;
/** 투사체 판정 반경 (플레이어 몸 + 여유) */
const PROJECTILE_HIT = PLAYER_RADIUS + 5;
/** 투사체 이동 검사 간격 (px) */
const PROJECTILE_STEP = 10;
/** 보스가 패턴을 쓰기 시작하는 거리 (플레이어와) */
const BOSS_ENGAGE_DIST = 650;

export class MonsterSystem {
  private monsters = new Map<string, MonsterRuntime>();
  private grid = new SpatialGrid<MonsterRuntime>(64);
  /** 46단계: 밀어내기 후보 담는 재사용 배열 */
  private sepBuf: MonsterRuntime[] = [];
  /** 46단계: 길찾기용 건물 칸 (재사용) */
  private flowBuildings: { tx: number; ty: number; hp: number }[] = [];
  private flow = new FlowField();
  /** 16단계: 맵 한 변 (px). 모험 모드는 configureMap 으로 바꿈 */
  private mapPx = MAP_SIZE;
  private flowTimer = 0;
  private flowDirty = true;
  /** 23단계: 지난 길찾기 때 플레이어 칸 · 그대로였던 횟수 */
  private flowKey = "";
  private flowStill = 0;
  private spawnQueue: SpawnSpec[] = [];
  private spawnTimer = 0;
  /** 28단계: 밤 웨이브 무리 (같은 방향에서 groupSize 마리) */
  private groupSpot?: { x: number; y: number };
  private groupLeft = 0;
  private spawnInterval = 1000;
  private nextId = 1;
  private projectiles: Projectile[] = [];
  private nextProjectileId = 1;
  /** 25단계: 투사체 돌려 쓰기 · 이번 틱에 쏜 것 (한꺼번에 보냄) */
  private freeProjectiles: Projectile[] = [];
  private shotQueue: ProjectileEvent[] = [];
  /** 25단계: 플레이어가 둘레에 있는 AI 요새 팀 */
  private rivalAwake = new Set<number>();
  /** 오늘 밤 나올 보스 (밤 시작 후 BOSS_DELAY_MS 뒤) */
  private bossPending?: { kind: BossKind; hp: number; inMs: number; dmgMul?: number; endless?: boolean };
  /** 오늘 밤 배율들 (보스 소환물에도 적용) */
  private wave: Wave = waveFor(1, 1);
  /** 종류·엘리트별 능력치 (밤마다 다시 계산) */
  private defCache = new Map<string, MonsterDef>();
  private raid?: RaidPlan;
  /** 밤이 시작되고 흐른 시간 */
  private nightElapsedMs = 0;
  /** 보스는 나무/돌을 밟고 지나간다 (건물만 막힘) */
  private bossWorld: CollisionWorld;
  /** 날아다니는 몹 / 땅속 두더지: 아무것도 막지 않음 */
  private freeWorld: CollisionWorld = { isSolidTile: () => false, forEachObstacleNear: () => {} };
  /** 오늘 밤 몹 비중표 */
  private roster = rosterFor(1);
  private puddles: Puddle[] = [];
  private puddleTimer = 0;
  /** 9단계: 둥지별 졸개 다시 채울 시각 */
  private nestRefillAt: number[] = [];
  /** 9단계: 끝판왕 소환 대기 (ms 남음) */
  private finalPending?: { inMs: number; damageMul: number };
  /** 24단계: AI 플레이어 경험치 → RivalSystem */
  aiHooks?: AiHooks;
  /** 26단계: 정예가 생길 때 특성 개수 (모험: 위험도 · 생존: 날짜). 없으면 특성 없음 */
  affixCount?: (x: number, y: number) => number;
  /** 26단계: 특성 있는 몬스터 (보호막 깜빡임만 여기서 돌림) */
  private affixed = new Set<MonsterRuntime>();
  /** 26단계: 폭발하는 정예가 남긴 폭발 (예고 뒤 터짐) */
  private blasts: { x: number; y: number; r: number; dmg: number; at: number }[] = [];
  /** 26단계: 이벤트 태그별 살아 있는 수 */
  private tagCount = new Map<string, number>();
  /** 33단계: 건물 칸 묶음 (BIDX_MS 마다 다시 만듦) */
  private bIdx = new Map<number, BTarget[]>();
  private bIdxAt = -Infinity;

  /** 59-2단계: 운영자 한 방 (때린 사람 id → 켜져 있나) */
  oneHitBy?: (by: string) => boolean;

  constructor(private ctx: MonsterContext) {
    this.bossWorld = { isSolidTile: ctx.world.isSolidTile, forEachObstacleNear: () => {} };
  }

  get count() {
    return this.monsters.size;
  }

  /** 16단계 모험 모드: 아주 큰 맵. 길찾기는 플레이어 둘레 flowMaxCost 칸까지만 */
  configureMap(tiles: number, flowMaxCost: number) {
    this.mapPx = tiles * TILE_SIZE;
    this.bossWorld.mapPx = this.mapPx;
    this.freeWorld.mapPx = this.mapPx;
    this.flow = new FlowField(tiles, flowMaxCost);
    this.flowDirty = true;
  }

  /** 16단계 모험 모드: 지역 배율로 들판 몬스터 하나 */
  spawnWild(kind: MonsterKind, x: number, y: number, mul: { hp: number; dmg: number }, elite: boolean): string {
    const base = MONSTERS[kind];
    // 21단계: 모험 모드도 세계마다 고른 난이도 (쉬움·보통·어려움·악몽)
    const dm = this.difficultyDef;
    const hp = Math.min(65000, Math.max(1, Math.round(base.hp * mul.hp * dm.hpMul * (elite ? ELITE.hpMul : 1))));
    const id = this.spawn({ kind, hp, elite }, { x, y }, this.buildDef(kind, elite, mul.dmg * dm.damageMul, 1));
    const m = this.monsters.get(id)!;
    m.wild = true;
    return id;
  }

  /** 17단계 모험 모드: 몬스터 진지 (움직이지 않는 구조물, 부수면 정복) */
  spawnCamp(site: string, x: number, y: number, hp: number): string {
    const id = this.spawn({ kind: "camp", hp: Math.min(65000, Math.round(hp * this.difficultyDef.hpMul)) }, { x, y }, MONSTERS.camp);
    const m = this.monsters.get(id)!;
    m.persistent = true;
    m.campSite = site;
    return id;
  }

  /** 17단계: 진지를 지키는 몬스터 (진지 둘레만 지키고, 모두에게서 멀어지면 사라짐) */
  spawnCampGuard(site: string, home: { x: number; y: number; aggro: number; leash: number }, kind: MonsterKind, mul: { hp: number; dmg: number }, elite: boolean): string {
    const a = Math.random() * Math.PI * 2;
    const d = 70 + Math.random() * 110;
    const id = this.spawnWild(kind, home.x + Math.cos(a) * d, home.y + Math.sin(a) * d, mul, elite);
    const m = this.monsters.get(id)!;
    if (m.burrow) {
      m.burrow = undefined;
      m.schema.burrowed = false;
    }
    m.home = { nest: -1, x: home.x, y: home.y, aggro: home.aggro, leash: home.leash, seenAt: 0, regenFrac: 0 };
    m.campSite = site;
    return id;
  }

  /** 17단계: 진지의 지키는 몬스터 수 (진지 자체 제외) */
  countCampGuards(site: string): number {
    let n = 0;
    this.monsters.forEach((m) => {
      if (m.campSite === site && !m.def.structure) n++;
    });
    return n;
  }

  /** 17단계: 진지와 지키는 몬스터를 모두 없앰 (멀어져서 내리거나, 정복 후 무리가 흩어짐) */
  removeCamp(site: string, guardsOnly = false) {
    for (const [id, m] of [...this.monsters]) {
      if (m.campSite !== site) continue;
      if (guardsOnly && m.def.structure) continue;
      this.remove(id);
    }
  }

  /** 17단계: 이 몬스터가 살아 있는지 */
  has(id: string) {
    return this.monsters.has(id);
  }

  // ───────────────────────── 25단계: 모험 스릴 (매복 · 사냥꾼) ─────────────────────────

  /** 매복이 튀어나오는 거리 (px) */
  ambushTrigger = 120;
  private ambushSeq = 1;

  /** 풀숲 매복 무리: 숨어서 가만히 있다가 (화면엔 흔들리는 풀숲) 가까이 오거나 맞으면 한꺼번에 튀어나옴 */
  spawnAmbush(spots: { kind: MonsterKind; x: number; y: number; elite: boolean }[], mul: { hp: number; dmg: number }): number {
    const group = this.ambushSeq++;
    for (const s of spots) {
      const id = this.spawnWild(s.kind, s.x, s.y, mul, s.elite);
      const m = this.monsters.get(id)!;
      if (m.burrow) {
        m.burrow = undefined;
        m.schema.burrowed = false;
      }
      m.lurk = group;
      m.schema.look = "lurk";
    }
    return group;
  }

  revealAmbush(group: number) {
    let n = 0;
    let x = 0;
    let y = 0;
    this.monsters.forEach((m) => {
      if (m.lurk !== group) return;
      m.lurk = undefined;
      m.schema.look = "";
      x += m.x;
      y += m.y;
      n++;
    });
    if (n > 0) this.ctx.broadcast("ambush", { x: Math.round(x / n), y: Math.round(y / n), n });
  }

  /** 아직 숨어 있는 매복 무리 (무리 번호 → 몬스터 수) */
  lurkingGroups(): Map<number, { n: number; x: number; y: number }> {
    const out = new Map<number, { n: number; x: number; y: number }>();
    this.monsters.forEach((m) => {
      if (m.lurk === undefined) return;
      const g = out.get(m.lurk) ?? { n: 0, x: m.x, y: m.y };
      g.n++;
      out.set(m.lurk, g);
    });
    return out;
  }

  removeAmbush(group: number) {
    for (const [id, m] of [...this.monsters]) if (m.lurk === group) this.remove(id);
  }

  /** 사냥꾼: 들판 몬스터처럼 잠들거나 멀어져서 사라지지 않고 끝까지 쫓아옴 (더 빠르고 셈) */
  spawnHunter(kind: MonsterKind, x: number, y: number, mul: { hp: number; dmg: number }, region: number, speedMul: number): string {
    const id = this.spawnWild(kind, x, y, mul, true);
    const m = this.monsters.get(id)!;
    m.wild = false;
    m.hunter = region;
    m.persistent = true;
    if (m.burrow) {
      m.burrow = undefined;
      m.schema.burrowed = false;
    }
    m.def = { ...m.def, speed: m.def.speed * speedMul };
    m.schema.look = "hunter";
    return id;
  }

  /** 25단계: 최종 보스 달님 몸 (맞는 판정만 여기 — 움직임·기술은 MoonBoss). hp 는 0~65000 비율 */
  spawnExternal(kind: MonsterKind, x: number, y: number, frac: number, sink: NonNullable<MonsterRuntime["sink"]>, zone?: { x: number; y: number; r: number }): string {
    const def = { ...MONSTERS[kind], boss: false };
    const id = this.spawn({ kind, hp: 65000 }, { x, y }, def);
    const m = this.monsters.get(id)!;
    m.def = { ...def, boss: true }; // 감속·기절에 덜 걸림 (보스 패턴은 없음)
    m.external = true;
    m.persistent = true;
    m.sink = sink;
    m.zone = zone;
    m.schema.hp = Math.max(1, Math.round(frac * 65000));
    return id;
  }

  /** 25단계: 바깥에서 움직이는 몬스터 (달님) 자리 · 페이즈 · 무적 · 체력 비율 */
  setExternal(id: string, o: { x?: number; y?: number; phase?: number; invuln?: boolean; frac?: number; face?: number }) {
    const m = this.monsters.get(id);
    if (!m) return;
    if (o.x !== undefined && o.y !== undefined) {
      const ox = m.x;
      const oy = m.y;
      m.x = o.x;
      m.y = o.y;
      // 68단계: 근처 찾기 칸도 바로 옮김 (틱 사이에 옮긴 몸 — 30일 히든 보스 머리 — 도 바로 맞게)
      this.grid.move(m, ox, oy);
      this.syncPosition(m);
    }
    if (o.phase !== undefined) m.schema.phase = o.phase;
    if (o.invuln !== undefined) {
      m.schema.invuln = o.invuln;
      m.invulnUntil = o.invuln ? Number.MAX_SAFE_INTEGER : undefined;
    }
    if (o.frac !== undefined) m.schema.hp = Math.max(1, Math.round(o.frac * m.schema.maxHp));
    if (o.face !== undefined) m.schema.face = o.face;
  }

  /** (x, y) 둘레 r 안의 몬스터 수 (달님 소환 상한) */
  countNear(x: number, y: number, r: number): number {
    let n = 0;
    this.monsters.forEach((m) => {
      if (!m.external && !m.def.structure && Math.hypot(m.x - x, m.y - y) <= r) n++;
    });
    return n;
  }

  /** 사냥꾼 위치 (없으면 null) */
  hunterPos(id: string): { x: number; y: number; region: number } | null {
    const m = this.monsters.get(id);
    return m && m.hunter !== undefined ? { x: m.x, y: m.y, region: m.hunter } : null;
  }

  /** 16단계: (x, y) 둘레 r 안의 들판 몬스터 수 */
  countWildNear(x: number, y: number, r: number): number {
    let n = 0;
    this.monsters.forEach((m) => {
      if (m.wild && Math.hypot(m.x - x, m.y - y) <= r) n++;
    });
    return n;
  }

  /** 16단계: 모든 플레이어에게서 dist 보다 먼 들판 몬스터는 사라짐 (보이지 않는 곳에 쌓이지 않게) */
  despawnFar(players: { x: number; y: number }[], dist: number) {
    for (const [id, m] of [...this.monsters]) {
      if (!m.wild) continue;
      if (players.every((p) => Math.hypot(p.x - m.x, p.y - m.y) > dist)) this.remove(id);
    }
  }

  /** 건물이 생기거나 부서졌을 때 → 다음 틱에 길찾기 다시 계산 */
  /** 46단계: 건물 체력만 바뀜 → 다음 정기 계산(0.4초)에 반영 (플레이어가 가만히 있어도 건너뛰지 않음) */
  markHpChanged() {
    this.flowHpDirty = true;
  }
  private flowHpDirty = false;

  markDirty() {
    this.flowDirty = true;
  }

  /** 밤 시작: 몬스터 줄 세우기 + 대규모 습격·보스 일정. nightMs: 이번 밤 길이 */
  startWave(day: number, playerCount: number, nightMs: number) {
    // 53단계: 무한 생존 — 몹 수·조합은 최종 보스를 이긴 날 기준 (늘리지 않음), 체력·공격력·정예 비율만 날마다
    const from = this.ctx.state.endlessFrom;
    const n = endlessDay(day, from);
    const baseDay = from > 0 ? from : day;
    const wave = waveFor(baseDay, playerCount, this.difficulty);
    if (from > 0) {
      const sc = endlessScale(n);
      wave.hpMultiplier *= sc.hp;
      wave.damageMultiplier *= sc.dmg;
      wave.eliteChance = Math.min(Math.max(wave.eliteChance, ENDLESS.eliteMax), wave.eliteChance + sc.elite);
    }
    this.wave = wave;
    this.defCache.clear();
    // 날짜별 몹 조합: 그날 나올 수 있는 몹 + "오늘 밤 많이 나오는 몹"
    const featured = pickFeatured(baseDay);
    this.roster = rosterFor(baseDay, featured);
    if (from > 0) {
      const strong = endlessScale(n).strong;
      if (strong > 1) for (const r of this.roster) if (ENDLESS.strongKinds.includes(r.kind)) r.weight *= strong;
    }
    this.ctx.state.featured = featured.join(",");
    this.spawnQueue = [];
    for (let i = 0; i < wave.count; i++) this.spawnQueue.push(this.rollSpec());
    this.spawnInterval = Math.min(DIFFICULTY.maxSpawnIntervalMs, DIFFICULTY.spawnSpreadMs / Math.max(1, wave.count));
    this.spawnTimer = 0;
    this.groupLeft = 0;
    this.nightElapsedMs = 0;

    const R = DIFFICULTY.raid;
    const atMs = nightMs * R.atFrac;
    const ang = Math.random() * Math.PI * 2;
    this.raid = { warnAtMs: Math.max(0, atMs - R.warnMs), atMs, count: wave.raidCount, warned: false, dirX: Math.cos(ang), dirY: Math.sin(ang) };

    let boss = from > 0 ? null : bossFor(day);
    this.bossPending = boss ? { kind: boss, hp: this.bossHp(boss), inMs: BOSS_DELAY_MS } : undefined;
    // 53단계: 무한 10일마다 예전 보스 하나가 무작위로 조금 더 세게
    const bmul = from > 0 ? endlessBossMul(n) : 0;
    if (bmul > 0) {
      boss = ENDLESS.bossPool[Math.floor(Math.random() * ENDLESS.bossPool.length)];
      this.bossPending = { kind: boss, hp: Math.min(65000, Math.round(this.bossHp(boss) * bmul)), inMs: BOSS_DELAY_MS, dmgMul: bmul, endless: true };
    }
    return { ...wave, boss, featured, bossMul: bmul };
  }

  /** 일반 몬스터 하나: 종류(그날 비중표) + 엘리트 여부 */
  private rollSpec(): SpawnSpec {
    const wave = this.wave;
    const kind = rollKind(this.roster);
    const elite = Math.random() < wave.eliteChance;
    return { kind, hp: this.scaledHp(kind, elite), elite };
  }

  /** 26단계: 생존 몰이 · 미스터리 상자 — 오늘 밤 비중표로 몬스터 하나 고르기 */
  rollSurvival(): { kind: MonsterKind; elite: boolean } {
    const s = this.rollSpec();
    return { kind: s.kind, elite: !!s.elite };
  }

  /** 테스트용: 대규모 습격 경고를 지금 바로 (경고 후 warnMs 뒤 습격) */
  raidNow() {
    if (!this.raid) {
      const ang = Math.random() * Math.PI * 2;
      this.raid = { warnAtMs: 0, atMs: 0, count: this.wave.raidCount, warned: false, dirX: Math.cos(ang), dirY: Math.sin(ang) };
    }
    this.raid.warned = false;
    this.raid.warnAtMs = this.nightElapsedMs;
    this.raid.atMs = this.nightElapsedMs + DIFFICULTY.raid.warnMs;
  }

  /** 모두 없앰 (새 판). keepPersistent: 아침 — 둥지 몬스터와 끝판왕은 남김 */
  clearAll(keepPersistent = false) {
    this.spawnQueue = [];
    this.raidQueue = [];
    this.raid = undefined;
    this.bossPending = undefined;
    this.puddles = [];
    this.ctx.state.players.forEach((p) => (p.poisoned = false));
    this.blasts = [];
    for (const [id, m] of [...this.monsters]) {
      if (keepPersistent && m.persistent) continue;
      this.remove(id);
    }
    for (const p of this.projectiles) this.endProjectile(p);
    this.projectiles = [];
    if (!keepPersistent) this.finalPending = undefined;
    this.updateHostiles();
  }

  // ───────────────────────── 22단계: AI 라이벌 마을 ─────────────────────────

  /** AI 마을 몬스터 (주민 / 기지 건물 / 습격 부대). def 는 마을 세기로 다시 정한 능력치 */
  spawnRival(o: {
    kind: MonsterKind; x: number; y: number; hp: number; maxHp?: number; damage?: number; info: Omit<RivalInfo, "hitAt">;
    look?: string; lv?: number; home?: { x: number; y: number; aggro: number; leash: number }; siege?: boolean;
    ai?: { cls: AiClass; stats: AiStats; work?: number; wallR?: number };
  }): string {
    const base = MONSTERS[o.kind];
    const def: MonsterDef = { ...base };
    if (o.damage !== undefined) {
      def.damage = o.damage;
      def.buildingDamage = Math.round(o.damage * 1.6);
    }
    if (o.siege) def.siege = true;
    const hp = Math.max(1, Math.min(65000, Math.round(o.hp)));
    const id = this.spawn({ kind: o.kind, hp }, { x: o.x, y: o.y }, def);
    const m = this.monsters.get(id)!;
    if (base.structure) {
      // 구조물은 정확히 그 자리 (밀려나지 않게)
      m.x = o.x;
      m.y = o.y;
      this.syncPosition(m);
    }
    m.schema.maxHp = Math.max(hp, Math.min(65000, Math.round(o.maxHp ?? hp)));
    m.persistent = true;
    m.rival = { ...o.info, hitAt: 0 };
    m.schema.team = o.info.team;
    m.schema.lv = o.lv ?? 0;
    m.schema.look = o.look ?? "";
    if (o.home) m.home = { nest: -1, x: o.home.x, y: o.home.y, aggro: o.home.aggro, leash: o.home.leash, seenAt: 0, regenFrac: 0 };
    if (o.ai) {
      const now = this.ctx.now();
      m.ai = { cls: o.ai.cls, stats: o.ai.stats, skillAt: now + 2500, dashAt: now + 1000, regenFrac: 0, jobAt: 0, preyAt: 0, stuckMs: 0, stuckCount: 0, pathAt: 0, work: o.ai.work ?? AI_TEAM.workRange, wallR: o.ai.wallR ?? 7 * TILE_SIZE };
      this.applyAiStats(m, o.ai.stats);
    }
    return id;
  }

  // ───────────────────────── 24단계: AI 플레이어 ─────────────────────────

  private applyAiStats(m: MonsterRuntime, st: AiStats) {
    m.def = { ...m.def, speed: st.speed, damage: st.damage, buildingDamage: Math.round(st.damage * 1.6), attackCooldownMs: st.attackCooldownMs };
    if (m.ai) m.ai.stats = st;
    if (m.rival) m.rival.armor = st.armor;
  }

  /** 레벨업 · 세기 변화: 능력치 다시 (최대 체력이 늘면 그만큼 체력도) */
  updateAi(id: string, st: AiStats, lv: number) {
    const m = this.monsters.get(id);
    if (!m?.ai) return;
    this.applyAiStats(m, st);
    this.updateRival(id, { maxHp: st.hp, lv });
  }

  isAi(id: string) {
    return !!this.monsters.get(id)?.ai;
  }

  /** AI 플레이어: 집 지키기 (home) ↔ 습격 (raid: 우리 건물 공격) */
  setAiMode(id: string, mode: "home" | "raid", home?: { x: number; y: number; aggro: number; leash: number }) {
    const m = this.monsters.get(id);
    if (!m?.ai || !m.rival) return;
    m.rival.role = mode === "home" ? "res" : "raid";
    m.def = { ...m.def, siege: mode === "raid" };
    m.ai.job = undefined;
    if (mode === "home" && home) m.home = { nest: -1, ...home, seenAt: 0, regenFrac: 0 };
    else m.home = undefined;
  }

  /** 디버그 · 테스트: AI 가 지금 하는 일 */
  aiDebug(id: string) {
    const m = this.monsters.get(id);
    if (!m?.ai) return null;
    return { x: Math.round(m.x), y: Math.round(m.y), job: m.ai.job?.kind ?? null, jx: Math.round(m.ai.job?.x ?? 0), jy: Math.round(m.ai.job?.y ?? 0), prey: m.ai.prey ?? null, mode: m.rival?.role };
  }

  /** AI 위치 (레벨업 알림) */
  posOf(id: string): { x: number; y: number } | null {
    const m = this.monsters.get(id);
    return m ? { x: m.x, y: m.y } : null;
  }

  private thinkAi(m: MonsterRuntime, all: { id: string; p: Player }[], dt: number, now: number) {
    const ai = m.ai!;
    const st = ai.stats;
    // 능력 "끈기": 초당 회복
    if (st.regen > 0 && m.schema.hp < m.schema.maxHp) {
      ai.regenFrac += st.regen * dt;
      const add = Math.floor(ai.regenFrac);
      if (add > 0) {
        ai.regenFrac -= add;
        m.schema.hp = Math.min(m.schema.maxHp, m.schema.hp + add);
      }
    }
    const h = m.home;
    if (!h) {
      // 습격: 가까운 플레이어와 싸우고, 없으면 우리 건물 부수기
      const { target, dist } = this.nearestTarget(m, all);
      if (target && dist < 240) return this.aiFight(m, ai, target, dist, all, dt, now, true);
      return this.thinkSiege(m, all, dt, now);
    }
    const fromHome = Math.hypot(m.x - h.x, m.y - h.y);
    // 36단계 버그 수정: 예전엔 "마을 둘레(aggro) 안"의 대상만 봤는데, AI 는 그보다 먼 곳(ai.work)까지 일하러 나가서
    //   일하는 AI 바로 옆(사정거리 안)에 플레이어·봇이 와도 공격하지 않았음 → AI 자기 시야(사냥꾼은 활 사거리)도 봄
    const sight = ai.cls === "hunter" ? st.bowRange : AI_SIGHT;
    const roam = Math.max(h.leash, ai.work);
    let foe: { id: string; p: Player } | null = null;
    let fd = Infinity;
    for (const t of all) {
      const d = Math.hypot(t.p.x - m.x, t.p.y - m.y);
      if (d >= fd) continue;
      const nearMe = d <= sight;
      if (!nearMe && Math.hypot(t.p.x - h.x, t.p.y - h.y) > h.aggro) continue;
      fd = d;
      foe = t;
    }
    if (foe && fromHome <= roam + 40) {
      h.seenAt = now;
      this.aiFight(m, ai, foe, fd, all, dt, now, false);
      const d = Math.hypot(m.x - h.x, m.y - h.y);
      if (d > roam) {
        m.x = h.x + ((m.x - h.x) / d) * roam;
        m.y = h.y + ((m.y - h.y) / d) * roam;
        this.syncPosition(m);
      }
      return;
    }
    // 36단계: 우리 건물이 AI 시야 안에 있으면 부수러 감 (AI 마을 땅에 지은 건물 포함)
    if (fromHome <= roam + 40) {
      const b = this.nearbyBuilding(m, now);
      if (b && Math.hypot(b.x - m.x, b.y - m.y) <= sight && Math.hypot(b.x - h.x, b.y - h.y) <= roam) {
        h.seenAt = now;
        return void this.goHitBuilding(m, b, all, dt, now);
      }
    }
    if (fromHome > ai.work + 60) {
      // 멀리 나왔음 (습격 끝) → 집으로
      ai.job = undefined;
      this.aiWalk(m, h, h.x, h.y, dt, now, all, 1.2);
      return;
    }
    this.aiWork(m, ai, all, dt, now);
  }

  /** 치명타 */
  private aiHit(ai: AiRuntime, base: number) {
    return ai.stats.crit > 0 && Math.random() < ai.stats.crit ? base * 2 : base;
  }

  private aiLifesteal(m: MonsterRuntime, ai: AiRuntime, dealt: number) {
    if (ai.stats.lifesteal <= 0 || dealt <= 0) return;
    m.schema.hp = Math.min(m.schema.maxHp, m.schema.hp + Math.max(1, Math.round(dealt * ai.stats.lifesteal)));
  }

  /** 플레이어와 싸움: 스킬 → 대시 → 활(사냥꾼) / 근접 */
  private aiFight(m: MonsterRuntime, ai: AiRuntime, t: { id: string; p: Player }, dist: number, all: { id: string; p: Player }[], dt: number, now: number, raid: boolean) {
    const st = ai.stats;
    this.face(m, t.p.x - m.x, t.p.y - m.y);
    if (now >= ai.skillAt && this.aiSkill(m, ai, t, dist, all, now)) ai.skillAt = now + st.skillCooldownMs;
    if (now >= ai.dashAt) {
      const low = m.schema.hp < m.schema.maxHp * AI_TEAM.dash.fleeHp;
      if (low && dist < 100) this.aiDash(m, ai, m.x - t.p.x, m.y - t.p.y, now);
      else if (!low && ai.cls !== "hunter" && dist > AI_TEAM.dash.far && dist < AI_TEAM.dash.far + 220) this.aiDash(m, ai, t.p.x - m.x, t.p.y - m.y, now);
    }
    const d = dist || 1;
    if (ai.cls === "hunter") {
      const range = st.bowRange;
      let dx = 0;
      let dy = 0;
      if (dist < 110) {
        dx = (m.x - t.p.x) / d;
        dy = (m.y - t.p.y) / d;
      } else if (dist > range * 0.85) {
        if (m.home) {
          this.aiFightShoot(m, ai, t, dist, now);
          return void this.aiWalk(m, m.home, t.p.x, t.p.y, dt, now, all, 1);
        }
        dx = (t.p.x - m.x) / d;
        dy = (t.p.y - m.y) / d;
      }
      this.aiFightShoot(m, ai, t, dist, now);
      this.move(m, dx, dy, dt, now, all, raid);
      return;
    }
    const reach = m.def.radius + PLAYER_RADIUS + MONSTER_REACH;
    if (dist <= reach) {
      if (now - m.lastAttackAt >= st.attackCooldownMs) {
        m.lastAttackAt = now;
        const dmg = this.aiHit(ai, st.damage);
        this.ctx.damagePlayer(t.id, dmg);
        this.aiLifesteal(m, ai, dmg);
        this.emitAttack(m, t.p.x, t.p.y);
      }
      this.move(m, 0, 0, dt, now, all, false);
      return;
    }
    if (m.home) return void this.aiWalk(m, m.home, t.p.x, t.p.y, dt, now, all, 1);
    this.move(m, (t.p.x - m.x) / d, (t.p.y - m.y) / d, dt, now, all, raid);
  }

  /** 사냥꾼: 사거리 안 + 시야가 트였으면 화살 */
  private aiFightShoot(m: MonsterRuntime, ai: AiRuntime, t: { id: string; p: Player }, dist: number, now: number) {
    const st = ai.stats;
    if (dist > st.bowRange || now - m.lastAttackAt < st.attackCooldownMs || !this.lineOfSight(m.x, m.y, t.p.x, t.p.y)) return;
    m.lastAttackAt = now;
    this.fireProjectile(m.x, m.y - 6, t.p.x - m.x, t.p.y - (m.y - 6), AI_TEAM.arrowSpeed, st.bowRange + 30, this.aiHit(ai, st.bowDamage), "arrow");
    this.emitAttack(m, t.p.x, t.p.y);
  }

  /** 직업 스킬 (쓰면 true) */
  private aiSkill(m: MonsterRuntime, ai: AiRuntime, t: { id: string; p: Player } | null, dist: number, all: { id: string; p: Player }[], now: number): boolean {
    const st = ai.stats;
    const skill = aiSkillDef(ai.cls);
    const r = skill.radius ?? 0;
    let ax = t ? t.p.x - m.x : m.faceX;
    let ay = t ? t.p.y - m.y : m.faceY;
    const al = Math.hypot(ax, ay) || 1;
    ax /= al;
    ay /= al;
    switch (ai.cls) {
      case "warrior": {
        // 회오리 베기: 둘레 플레이어 + 들판 몬스터
        let hit = 0;
        for (const c of all) {
          if (Math.hypot(c.p.x - m.x, c.p.y - m.y) <= r + PLAYER_RADIUS) {
            this.ctx.damagePlayer(c.id, this.aiHit(ai, st.skillDamage));
            hit++;
          }
        }
        const prey: MonsterRuntime[] = [];
        this.grid.query(m.x, m.y, r + 30, (o) => {
          if (o !== m && this.isPrey(o) && Math.hypot(o.x - m.x, o.y - m.y) <= r + o.def.radius) prey.push(o);
        });
        for (const o of prey) {
          const od = Math.hypot(o.x - m.x, o.y - m.y) || 1;
          this.damage(o.id, this.aiHit(ai, st.skillDamage), m.id, (o.x - m.x) / od, (o.y - m.y) / od);
          hit++;
        }
        if (hit === 0) return false;
        break;
      }
      case "hunter": {
        // 화살 세례: 목표 쪽으로 부채꼴
        if (!t || dist > st.bowRange + 40) return false;
        const n = skill.arrows ?? 7;
        const spread = ((skill.spreadDeg ?? 50) * Math.PI) / 180;
        const base = Math.atan2(ay, ax);
        for (let i = 0; i < n; i++) {
          const a = base - spread / 2 + (spread * i) / Math.max(1, n - 1);
          this.fireProjectile(m.x, m.y - 6, Math.cos(a), Math.sin(a), AI_TEAM.arrowSpeed, (skill.range ?? 320), st.skillDamage, "arrow");
        }
        break;
      }
      case "builder": {
        // 긴급 보수: 둘레 우리 팀 건물
        const ratio = (skill.repairRatio ?? 0.35) * st.repairMul;
        let fixed = 0;
        this.monsters.forEach((o) => {
          if (o.rival?.team !== m.rival?.team || !o.def.structure || o.schema.hp >= o.schema.maxHp * 0.85) return;
          if (Math.hypot(o.x - m.x, o.y - m.y) > r + 20) return;
          o.schema.hp = Math.min(o.schema.maxHp, o.schema.hp + Math.round(o.schema.maxHp * ratio));
          fixed++;
        });
        if (fixed === 0) return false;
        this.aiHooks?.xp(m.id, AI_TEAM.buildXp * fixed);
        break;
      }
      case "gatherer": {
        // 약초 치료: 나와 둘레 같은 팀 AI (누가 다쳤을 때만)
        const team: MonsterRuntime[] = [];
        let hurt = false;
        this.grid.query(m.x, m.y, r + 20, (o) => {
          if (!o.ai || o.rival?.team !== m.rival?.team || Math.hypot(o.x - m.x, o.y - m.y) > r) return;
          team.push(o);
          if (o.schema.hp < o.schema.maxHp * 0.7) hurt = true;
        });
        if (!hurt) return false;
        const ids: string[] = [];
        for (const o of team) {
          const add = Math.min(o.schema.maxHp - o.schema.hp, st.skillHeal);
          if (add <= 0) continue;
          o.schema.hp += add;
          ids.push(o.id);
        }
        this.ctx.broadcast("monsterHeal", { id: m.id, x: Math.round(m.x), y: Math.round(m.y), radius: r, ids } satisfies MonsterHealEvent);
        break;
      }
    }
    const e: SkillEvent = { id: m.id, skill: skill.id, x: Math.round(m.x), y: Math.round(m.y), ax: Math.round(ax * 100) / 100, ay: Math.round(ay * 100) / 100, cooldownMs: st.skillCooldownMs, cls: ai.cls };
    this.ctx.broadcast("skill", e);
    this.emitAttack(m, m.x + ax * 20, m.y + ay * 20);
    return true;
  }

  /** 대시: 잘게 나눠 벽을 뚫지 않게 */
  private aiDash(m: MonsterRuntime, ai: AiRuntime, dx: number, dy: number, now: number) {
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const sx = m.x;
    const sy = m.y;
    const steps = 9;
    const step = AI_TEAM.dash.distance / steps;
    const world = this.worldFor(m);
    for (let i = 0; i < steps; i++) {
      const p = moveCircle(m.x, m.y, ux * step, uy * step, m.def.radius, world);
      m.x = p.x;
      m.y = p.y;
    }
    this.syncPosition(m);
    ai.dashAt = now + ai.stats.dashCooldownMs;
    const e: DashEvent = { id: m.id, x: Math.round(sx), y: Math.round(sy), dx: Math.round(ux * 100) / 100, dy: Math.round(uy * 100) / 100, cls: ai.cls };
    this.ctx.broadcast("dash", e);
  }

  /** 사냥감: 들판·밤 몬스터 (AI 마을 것·진지·보스·둥지·땅속 빼고) */
  private isPrey(o: MonsterRuntime) {
    return !o.rival && !o.external && !o.def.structure && !o.boss && !o.burrow && !o.home && !o.campSite && !o.taming;
  }

  /**
   * 마을 둘레 칸 길찾기 (BFS, 8방향 · 모서리 끼임 없이). 마을 문은 AI 가 지나감, 벽·집은 돌아감.
   * 결과: 방향이 바뀌는 칸 가운데들 (마지막 = 목표)
   */
  private aiPathTo(m: MonsterRuntime, gx: number, gy: number): { x: number; y: number }[] | null {
    const T = TILE_SIZE;
    const sx = Math.floor(m.x / T);
    const sy = Math.floor(m.y / T);
    let tx = Math.floor(gx / T);
    let ty = Math.floor(gy / T);
    const M = 4;
    const x0 = Math.min(sx, tx) - M;
    const y0 = Math.min(sy, ty) - M;
    const w = Math.abs(sx - tx) + M * 2 + 1;
    const hgt = Math.abs(sy - ty) + M * 2 + 1;
    if (w * hgt > 3600) return null;
    const solid = (x: number, y: number) => x < x0 || y < y0 || x >= x0 + w || y >= y0 + hgt || this.ctx.world.isSolidTile(x, y, "monster");
    // 목표 칸이 막혀 있으면 (나무·건물 옆) 가장 가까운 빈 칸
    if (solid(tx, ty)) {
      let best: [number, number] | null = null;
      let bd = Infinity;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (solid(tx + dx, ty + dy)) continue;
        const d = Math.hypot((tx + dx + 0.5) * T - m.x, (ty + dy + 0.5) * T - m.y);
        if (d < bd) {
          bd = d;
          best = [tx + dx, ty + dy];
        }
      }
      if (!best) return null;
      [tx, ty] = best;
    }
    const prev = new Int32Array(w * hgt).fill(-1);
    const idx = (x: number, y: number) => (y - y0) * w + (x - x0);
    const start = idx(sx, sy);
    const goal = idx(tx, ty);
    prev[start] = start;
    const queue = [start];
    for (let qi = 0; qi < queue.length && prev[goal] < 0; qi++) {
      const c = queue[qi];
      const cx = (c % w) + x0;
      const cy = Math.floor(c / w) + y0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (solid(nx, ny) || (dx && dy && (solid(cx + dx, cy) || solid(cx, cy + dy)))) continue;
        const n = idx(nx, ny);
        if (prev[n] >= 0) continue;
        prev[n] = c;
        queue.push(n);
      }
    }
    if (prev[goal] < 0) return null;
    const cells: number[] = [];
    for (let c = goal; c !== start; c = prev[c]) cells.push(c);
    cells.reverse();
    const out: { x: number; y: number }[] = [];
    let ldx = 0;
    let ldy = 0;
    let px = sx;
    let py = sy;
    cells.forEach((c, i) => {
      const cx = (c % w) + x0;
      const cy = Math.floor(c / w) + y0;
      const dx = cx - px;
      const dy = cy - py;
      if (i > 0 && (dx !== ldx || dy !== ldy)) out.push({ x: (px + 0.5) * T, y: (py + 0.5) * T });
      ldx = dx;
      ldy = dy;
      px = cx;
      py = cy;
    });
    out.push({ x: gx, y: gy });
    return out;
  }

  /** 목표로 걷기 (칸 길찾기로 문·건물을 돌아서). 오래 막히면 일 다시 고르기 */
  private aiWalk(m: MonsterRuntime, _h: HomeInfo, gx: number, gy: number, dt: number, now: number, all: { id: string; p: Player }[], speedMul = 0.8) {
    const ai = m.ai!;
    const key = `${Math.floor(gx / TILE_SIZE)},${Math.floor(gy / TILE_SIZE)}`;
    if ((key !== ai.pathKey && now >= ai.pathAt) || (!ai.path && now >= ai.pathAt)) {
      ai.pathKey = key;
      ai.pathAt = now + 500;
      ai.path = Math.hypot(gx - m.x, gy - m.y) < TILE_SIZE * 1.5 ? null : this.aiPathTo(m, gx, gy);
    }
    let g = { x: gx, y: gy };
    if (ai.path && ai.pathKey === key) {
      while (ai.path.length > 1 && Math.hypot(ai.path[0].x - m.x, ai.path[0].y - m.y) < 10) ai.path.shift();
      g = ai.path.length > 1 ? ai.path[0] : { x: gx, y: gy };
    }
    const d = Math.hypot(g.x - m.x, g.y - m.y);
    if (d < 4) return void this.move(m, 0, 0, dt, now, all, false);
    this.face(m, g.x - m.x, g.y - m.y);
    const progress = this.move(m, (g.x - m.x) / d, (g.y - m.y) / d, dt, now, all, false, null, m.def.speed * speedMul);
    if (progress < 0.25) {
      ai.stuckMs += dt * 1000;
      if (ai.stuckMs > 1500) {
        // 막힘: 길 다시 찾고, 그래도 안 되면 다른 일
        ai.stuckMs = 0;
        ai.path = undefined;
        ai.pathAt = now;
        if (++ai.stuckCount >= 2) {
          ai.stuckCount = 0;
          if (ai.job?.kind === "node") ai.skipNode = ai.job.id;
          ai.job = undefined;
          ai.jobAt = now + 400;
        }
      }
    } else {
      ai.stuckMs = 0;
      if (progress > 0.6) ai.stuckCount = 0;
    }
  }

  /** 가까운 플레이어가 없을 때: 사냥 → 직업 일 (채집 · 수리/건설 · 순찰) */
  private aiWork(m: MonsterRuntime, ai: AiRuntime, all: { id: string; p: Player }[], dt: number, now: number) {
    const h = m.home!;
    const st = ai.stats;
    // 사냥감 (0.4초마다 다시 찾음)
    let prey = ai.prey ? this.monsters.get(ai.prey) : undefined;
    if (prey && (!this.isPrey(prey) || Math.hypot(prey.x - h.x, prey.y - h.y) > ai.work)) prey = undefined;
    if (now >= ai.preyAt) {
      ai.preyAt = now + 500;
      // 사냥꾼·전사: 마을 일하는 범위 전체를 지킴, 채집가·건축가: 바로 옆만
      const look = ai.cls === "hunter" || ai.cls === "warrior" ? Infinity : 200;
      let pd = Infinity;
      prey = undefined;
      this.grid.query(h.x, h.y, ai.work, (o) => {
        if (!this.isPrey(o) || Math.hypot(o.x - h.x, o.y - h.y) > ai.work) return;
        const d = Math.hypot(o.x - m.x, o.y - m.y);
        if (d < pd && d <= look) {
          pd = d;
          prey = o;
        }
      });
    }
    ai.prey = prey?.id;
    if (prey) {
      const p = prey;
      const pd = Math.hypot(p.x - m.x, p.y - m.y) || 1;
      this.face(m, p.x - m.x, p.y - m.y);
      if (ai.cls === "warrior" && now >= ai.skillAt && pd < (aiSkillDef("warrior").radius ?? 80)) {
        if (this.aiSkill(m, ai, null, pd, all, now)) ai.skillAt = now + st.skillCooldownMs;
        return;
      }
      if (ai.cls === "hunter" && pd <= st.bowRange) {
        if (now - m.lastAttackAt >= st.attackCooldownMs) {
          m.lastAttackAt = now;
          const dmg = this.aiHit(ai, st.bowDamage);
          const e: ShotEvent = { x1: Math.round(m.x), y1: Math.round(m.y - 6), x2: Math.round(p.x), y2: Math.round(p.y), by: m.id, kind: "arrow" };
          this.ctx.broadcast("shot", e);
          this.emitAttack(m, p.x, p.y);
          this.damage(p.id, dmg, m.id, (p.x - m.x) / pd, (p.y - m.y) / pd, dmg > st.bowDamage);
        }
        return void this.move(m, 0, 0, dt, now, all, false);
      }
      const reach = m.def.radius + p.def.radius + MONSTER_REACH;
      if (pd > reach) return void this.aiWalk(m, h, p.x, p.y, dt, now, all, 1);
      if (now - m.lastAttackAt >= st.attackCooldownMs) {
        m.lastAttackAt = now;
        const dmg = this.aiHit(ai, st.damage);
        this.emitAttack(m, p.x, p.y);
        const r = this.damage(p.id, dmg, m.id, (p.x - m.x) / pd, (p.y - m.y) / pd, dmg > st.damage);
        this.aiLifesteal(m, ai, r.dealt);
      }
      return void this.move(m, 0, 0, dt, now, all, false);
    }
    // 건축가: 긴급 보수 (다친 건물이 많을 때)
    if (ai.cls === "builder" && now >= ai.skillAt && ai.job?.kind === "bld") {
      if (this.aiSkill(m, ai, null, 0, all, now)) ai.skillAt = now + st.skillCooldownMs;
    }
    // 직업 일 고르기
    const job = ai.job;
    if (job?.kind === "bld" && (!this.monsters.has(job.id!) || this.monsters.get(job.id!)!.schema.hp >= this.monsters.get(job.id!)!.schema.maxHp)) ai.job = undefined;
    if (!ai.job || now >= ai.jobAt) this.aiPickJob(m, ai, h, now);
    const j = ai.job;
    if (!j) return void this.move(m, 0, 0, dt, now, all, false);
    const d = Math.hypot(j.x - m.x, j.y - m.y);
    const near = j.kind === "walk" ? 10 : j.r + m.def.radius + 8;
    if (d > near) return void this.aiWalk(m, h, j.x, j.y, dt, now, all, j.kind === "walk" ? 0.6 : 0.85);
    this.move(m, 0, 0, dt, now, all, false);
    this.face(m, j.x - m.x, j.y - m.y);
    if (j.kind === "node") {
      // 채집 (1초마다 한 번)
      if (now - m.lastAttackAt < 1000) return;
      m.lastAttackAt = now;
      this.emitAttack(m, j.x, j.y);
      if (!this.ctx.aiHitNode?.(j.id!, m.id)) {
        ai.job = undefined;
        ai.jobAt = now + 300;
        return;
      }
      this.aiHooks?.xp(m.id, AI_TEAM.gatherXp);
    } else if (j.kind === "bld") {
      // 망치질 수리 · 새 건물 짓기 (0.9초마다)
      if (now - m.lastAttackAt < 900) return;
      m.lastAttackAt = now;
      const b = this.monsters.get(j.id!);
      if (!b) return void (ai.job = undefined);
      this.emitAttack(m, b.x, b.y);
      b.schema.hp = Math.min(b.schema.maxHp, b.schema.hp + Math.max(1, Math.round(b.schema.maxHp * AI_TEAM.hammerFrac * st.repairMul)));
      if (b.schema.hp >= b.schema.maxHp) {
        this.aiHooks?.xp(m.id, AI_TEAM.buildXp);
        ai.job = undefined;
      }
    } else if (j.kind === "walk") {
      // 일하는 자리: 가끔 도구질
      if (j.id === "work" && now - m.lastAttackAt >= 2400) {
        m.lastAttackAt = now;
        this.emitAttack(m, m.x + (m.faceX >= 0 ? 10 : -10), m.y);
      }
    }
  }

  /** 직업별 일: 채집가 = 자원, 건축가 = 다친/짓는 건물, 사냥꾼 = 벽 밖 순찰, 전사 = 벽 안 순찰 */
  private aiPickJob(m: MonsterRuntime, ai: AiRuntime, h: HomeInfo, now: number) {
    ai.jobAt = now + 5000 + Math.random() * 3000;
    if (ai.cls === "gatherer") {
      if (ai.job?.kind === "node") return; // 다 캘 때까지
      const n = this.ctx.aiFindNode?.(m.x, m.y, h.x, h.y, ai.work, ai.skipNode);
      if (n) return void (ai.job = { kind: "node", id: n.id, x: n.x, y: n.y, r: n.r });
    }
    if (ai.cls === "builder") {
      if (ai.job?.kind === "bld") return;
      let best: MonsterRuntime | null = null;
      let bf = 0.97;
      this.monsters.forEach((o) => {
        if (o.rival?.team !== m.rival?.team || !o.def.structure) return;
        const f = o.schema.hp / Math.max(1, o.schema.maxHp);
        if (f < bf) {
          bf = f;
          best = o;
        }
      });
      if (best) {
        const b = best as MonsterRuntime;
        ai.jobAt = now + 20_000;
        return void (ai.job = { kind: "bld", id: b.id, x: b.x, y: b.y, r: b.def.radius });
      }
      const w = m.rival?.work;
      if (w) return void (ai.job = { kind: "walk", id: "work", x: w.x, y: w.y, r: 0 });
    }
    // 순찰: 전사·채집가(자원 없음)는 벽 안, 사냥꾼은 벽 밖
    const a = Math.random() * Math.PI * 2;
    const out = ai.cls === "hunter";
    // 25단계: 벽 밖 = 바깥 성벽 · 함정 띠 너머
    const r = out ? ai.wallR + 110 + Math.random() * 140 : 70 + Math.random() * 110;
    ai.job = { kind: "walk", x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r, r: 0 };
  }

  /** AI 마을 몬스터 능력치 바꾸기 (업그레이드 · 세기 변화) */
  updateRival(id: string, o: { maxHp?: number; hp?: number; lv?: number; look?: string; damage?: number; info?: Partial<RivalInfo> }) {
    const m = this.monsters.get(id);
    if (!m?.rival) return;
    if (o.maxHp !== undefined) {
      const max = Math.max(1, Math.min(65000, Math.round(o.maxHp)));
      const add = max - m.schema.maxHp;
      m.schema.maxHp = max;
      m.schema.hp = Math.max(1, Math.min(max, m.schema.hp + Math.max(0, add)));
    }
    if (o.hp !== undefined) m.schema.hp = Math.max(1, Math.min(m.schema.maxHp, Math.round(o.hp)));
    if (o.lv !== undefined) m.schema.lv = o.lv;
    if (o.look !== undefined) m.schema.look = o.look;
    if (o.damage !== undefined && o.damage !== m.def.damage) {
      m.def = { ...m.def, damage: o.damage, buildingDamage: Math.round(o.damage * 1.6) };
    }
    if (o.info) Object.assign(m.rival, o.info);
  }

  /** AI 마을 몬스터 상태 (없으면 null) */
  rivalState(id: string): { x: number; y: number; hp: number; maxHp: number; hitAt: number; role: RivalInfo["role"] } | null {
    const m = this.monsters.get(id);
    if (!m?.rival) return null;
    return { x: m.x, y: m.y, hp: m.schema.hp, maxHp: m.schema.maxHp, hitAt: m.rival.hitAt, role: m.rival.role };
  }

  /** AI 마을 몬스터 없애기 (마을이 숫자로 돌아감 · 항복) — role 을 주면 그것만 */
  removeRival(team: number, role?: RivalInfo["role"]) {
    for (const [id, m] of [...this.monsters]) {
      if (m.rival?.team !== team) continue;
      if (role && m.rival.role !== role) continue;
      this.remove(id);
    }
    this.updateHostiles();
  }

  /** 61단계: 운영자 [몬스터 모두 없애기] — 땅속·길들이는 중이라 맞지 않은 적도 지움 (우리 편 그림은 두기) */
  adminSweep(id: string) {
    const m = this.monsters.get(id);
    if (m && !m.ally) this.removeOne(id);
  }
  removeOne(id: string) {
    if (!this.monsters.has(id)) return;
    this.remove(id);
    this.updateHostiles();
  }

  /** 포탑: 사거리 안 가장 가까운 플레이어에게 화살 (자기 마을 벽은 지나감) */
  private rivalTurret(m: MonsterRuntime, t: NonNullable<RivalInfo["turret"]>, targets: { id: string; p: Player }[], now: number) {
    if (now - m.lastAttackAt < t.cooldownMs) return;
    let best: { id: string; p: Player } | null = null;
    let bd = t.range;
    for (const c of targets) {
      const d = Math.hypot(c.p.x - m.x, c.p.y - m.y);
      if (d <= bd) {
        bd = d;
        best = c;
      }
    }
    if (!best) return;
    m.lastAttackAt = now;
    // 25단계: 탑 꼭대기에서 (공격 동작 메시지는 안 보냄 — 화살만)
    this.fireProjectile(m.x, m.y - 22, best.p.x - m.x, best.p.y - (m.y - 22), 430, t.range + 30, t.damage, "bone", undefined, true);
  }

  /** 함정: 밟고 있는 플레이어에게 간격마다 피해 */
  private rivalTrap(m: MonsterRuntime, t: NonNullable<RivalInfo["trap"]>, targets: { id: string; p: Player }[], now: number) {
    if (now - m.lastAttackAt < t.cooldownMs) return;
    let hit = false;
    for (const c of targets) {
      if (Math.abs(c.p.x - m.x) > t.radius + PLAYER_RADIUS || Math.abs(c.p.y - m.y) > t.radius + PLAYER_RADIUS) continue;
      if (Math.hypot(c.p.x - m.x, c.p.y - m.y) > t.radius + PLAYER_RADIUS) continue;
      this.ctx.damagePlayer(c.id, t.damage);
      hit = true;
    }
    if (hit) {
      m.lastAttackAt = now;
      this.emitAttack(m, m.x, m.y);
    }
  }

  /**
   * 주민이 일하는 시늉: 마을 둘레(aggro) 안 들판 몬스터가 있으면 사냥, 없으면 일하는 자리로 가서 도구질.
   * true: 할 일을 했음
   */
  private rivalWork(m: MonsterRuntime, all: { id: string; p: Player }[], dt: number, now: number): boolean {
    const h = m.home!;
    // 사냥: 마을 둘레에 들어온 들판 몬스터 (다른 마을 것·진지는 빼고)
    let prey: MonsterRuntime | null = null;
    let pd = Infinity;
    this.grid.query(m.x, m.y, 260, (o) => {
      if (o === m || o.rival || o.def.structure || o.boss || o.burrow || o.home) return;
      if (Math.hypot(o.x - h.x, o.y - h.y) > h.aggro) return;
      const d = Math.hypot(o.x - m.x, o.y - m.y);
      if (d < pd) {
        pd = d;
        prey = o;
      }
    });
    if (prey) {
      const p = prey as MonsterRuntime;
      const reach = m.def.radius + p.def.radius + MONSTER_REACH;
      if (pd > reach) {
        this.move(m, (p.x - m.x) / pd, (p.y - m.y) / pd, dt, now, all, false);
      } else if (now - m.lastAttackAt >= m.def.attackCooldownMs) {
        m.lastAttackAt = now;
        this.emitAttack(m, p.x, p.y);
        this.damage(p.id, m.def.damage, "", (p.x - m.x) / (pd || 1), (p.y - m.y) / (pd || 1));
      }
      return true;
    }
    const w = m.rival?.work;
    if (!w) return false;
    const d = Math.hypot(w.x - m.x, w.y - m.y);
    if (d > 14) {
      this.move(m, (w.x - m.x) / d, (w.y - m.y) / d, dt, now, all, false, null, m.def.speed * 0.6);
    } else {
      this.move(m, 0, 0, dt, now, all, false);
      // 도구질 (2.4초마다)
      if (now - m.lastAttackAt >= 2400) {
        m.lastAttackAt = now;
        this.emitAttack(m, w.x + (m.faceX >= 0 ? 10 : -10), w.y);
      }
    }
    return true;
  }

  /** 주민에게 일할 자리 주기 */
  setRivalWork(id: string, x: number, y: number) {
    const m = this.monsters.get(id);
    if (m?.rival) m.rival.work = { x, y };
  }

  /** 이 마을의 살아 있는 주민 · 습격 부대 수 */
  countRival(team: number, role: RivalInfo["role"]): number {
    let n = 0;
    this.monsters.forEach((m) => {
      if (m.rival?.team === team && m.rival.role === role) n++;
    });
    return n;
  }

  /** 이 마을 주민 id (일 나눠주기) */
  rivalIds(team: number, role: RivalInfo["role"]): string[] {
    const out: string[] = [];
    this.monsters.forEach((m) => {
      if (m.rival?.team === team && m.rival.role === role) out.push(m.id);
    });
    return out;
  }

  // ───────────────────────── 9단계: 둥지 · 끝판왕 ─────────────────────────

  /** 새 판: 네 모서리 둥지에 수호자 + 졸개 */
  /** downMask: 이미 쓰러뜨린 둥지 (비트, 이어하기) */
  spawnNests(downMask = 0) {
    const now = this.ctx.now();
    this.nestRefillAt = NESTS.map((_n, i) => ((downMask >> i) & 1 ? Infinity : now + NEST.minionRespawnMs));
    NESTS.forEach((nest, i) => {
      if ((downMask >> i) & 1) return;
      const kind = nest.guardian;
      const id = this.spawn({ kind, hp: this.guardianHp(kind) }, { x: nest.x, y: nest.y });
      this.makeHome(this.monsters.get(id)!, i, NEST.aggroRadius, NEST.leashRadius);
      for (let k = 0; k < NEST.minionCount; k++) this.spawnMinion(i);
    });
    this.updateHostiles();
  }

  private makeHome(m: MonsterRuntime, nest: number, aggro: number, leash: number) {
    const n = NESTS[nest];
    m.home = { nest, x: n.x, y: n.y, aggro, leash, seenAt: 0, regenFrac: 0 };
    m.persistent = true;
    m.schema.nest = nest;
    if (m.boss) m.zone = { x: n.x, y: n.y, r: BOSS_ZONE.nestRadius };
  }

  private spawnMinion(nest: number) {
    const n = NESTS[nest];
    const kind = n.minions[Math.floor(Math.random() * n.minions.length)];
    const elite = Math.random() < NEST.minionEliteChance;
    const hp = Math.min(65000, Math.round(MONSTERS[kind].hp * NEST.minionHpMul * (elite ? ELITE.hpMul : 1)));
    const a = Math.random() * Math.PI * 2;
    const d = 70 + Math.random() * 150;
    const id = this.spawn({ kind, hp, elite }, { x: n.x + Math.cos(a) * d, y: n.y + Math.sin(a) * d });
    const m = this.monsters.get(id)!;
    // 두더지도 둥지에선 땅 위에서 지킴
    if (m.burrow) {
      m.burrow = undefined;
      m.schema.burrowed = false;
    }
    this.makeHome(m, nest, NEST.minionAggro, NEST.leashRadius - 40);
  }

  /** 수호자 체력: 고정 × 인원수 보정 */
  private guardianHp(kind: BossKind, party = true) {
    const players = Math.max(1, this.ctx.state.players.size);
    // 55단계: 모서리 수호자는 맵 난이도에 따라 더 (GUARDIAN_DIFF)
    const gmul = isGuardianKind(kind) ? (GUARDIAN_DIFF[this.difficulty]?.hpMul ?? 1) : 1;
    // 63단계: 인원별 세기 (혼자 ×1.2 … 4명 ×1.3)
    return Math.min(65000, Math.round(MONSTERS[kind].hp * (1 + NEST.hpPerPlayer * (players - 1)) * difficultyOf(this.difficulty).hpMul * gmul * (party ? partyBoost(players).hp : 1)));
  }

  /** 인원이 바뀌면 수호자·끝판왕 체력 비율 그대로 다시 맞춤 */
  rescaleBosses() {
    this.monsters.forEach((m) => {
      if (!m.boss || !(m.home || m.kind === "overlord")) return;
      const max = this.guardianHp(m.kind as BossKind);
      if (max === m.schema.maxHp) return;
      const frac = m.schema.hp / Math.max(1, m.schema.maxHp);
      m.schema.maxHp = max;
      m.schema.hp = Math.max(1, Math.round(max * frac));
    });
  }

  /** 제단에서 끝판왕 소환 (summonDelayMs 뒤 등장) */
  summonFinal(damageMul = 1, replaceBoss = false) {
    this.finalPending = { inMs: FINAL.summonDelayMs, damageMul };
    // 14단계: 15일차 밤 끝판왕은 그날 밤 일반 보스 대신 (일반 몬스터는 그대로)
    if (replaceBoss) this.bossPending = undefined;
  }

  /** 디버그: 살아 있는 보스들의 몸통 피해 · 패턴 피해 */
  bossDamageInfo() {
    const out: { kind: string; damage: number; patterns: number[] }[] = [];
    this.monsters.forEach((m) => {
      if (!m.boss) return;
      out.push({ kind: m.kind, damage: m.def.damage, patterns: m.boss.patterns.map((p) => (p as { damage?: number; dps?: number }).damage ?? (p as { dps?: number }).dps ?? 0) });
    });
    return out;
  }

  /** 15단계: 이 방의 난이도 */
  /** 21단계: 지금 난이도 배율 (모험 모드 들판·진지) */
  /** 70단계 운영자: 내 발밑에 수호자 독 웅덩이 (지금 맵 난이도의 고정 지속 피해) · 돌려줌 = 0.5초마다 피해 */
  debugGuardianPuddle(x: number, y: number): number {
    const now = this.ctx.now();
    const tick = GUARDIAN_DOT[this.difficulty as GameDifficulty] ?? GUARDIAN_DOT.normal;
    this.puddles.push({ x, y, radius: 70, dps: tick * 2, at: now, until: now + 4000, kind: "venom", tick });
    const e: PoisonEvent = { x1: Math.round(x), y1: Math.round(y), x: Math.round(x), y: Math.round(y), radius: 70, delayMs: 0, durationMs: 4000 };
    this.ctx.broadcast("poison", e);
    return tick;
  }

  /** 70단계: 수호자가 남긴 지속 피해면 맵 난이도별 고정 피해 (아니면 undefined → 예전처럼 dps) */
  guardianTick(m: MonsterRuntime): number | undefined {
    return isGuardianKind(m.kind) ? GUARDIAN_DOT[this.difficulty as GameDifficulty] ?? GUARDIAN_DOT.normal : undefined;
  }

  get difficultyDef() {
    return difficultyOf(this.difficulty);
  }

  private get difficulty(): GameDifficulty {
    return isGameDifficulty(this.ctx.state.difficulty) ? this.ctx.state.difficulty : "normal";
  }

  get finalSummoning() {
    return !!this.finalPending;
  }

  /** 28단계: 밤 웨이브 몬스터 수 (둥지·AI 기지/주민·몰이/상자(tag)·들판 몬스터 빼고) */
  waveAlive(): number {
    let n = 0;
    this.monsters.forEach((m) => {
      if (!m.home && !m.rival && !m.tag && !m.wild && !m.external && !m.ally) n++;
    });
    return n;
  }

  /** 28단계 디버그: 몬스터 수 나눠 보기 (밤 웨이브 상한 점검) */
  stats() {
    const by: Record<string, number> = {};
    let total = 0;
    this.monsters.forEach((m) => {
      total++;
      const g = m.ally ? "ally" : m.rival ? `rival_${m.rival.role}` : m.home ? (m.home.nest >= 0 ? "nest" : "home") : m.tag ? `tag_${m.tag}` : m.wild ? "wild" : m.def.structure ? "structure" : "hostile";
      by[g] = (by[g] ?? 0) + 1;
    });
    return { total, queue: this.spawnQueue.length, by, hostiles: this.ctx.state.hostiles, cap: DIFFICULTY.maxAlive, wave: this.wave?.count ?? 0, mix: this.mixCount };
  }

  /** 밤이 정리됐는지: 남은 스폰·습격·보스 없음 + 둥지 밖 몬스터 0 */
  nightCleared(): boolean {
    return this.spawnQueue.length === 0 && this.raidQueue.length === 0 && !this.raid && !this.bossPending && !this.finalPending && this.ctx.state.hostiles === 0;
  }

  /** 아직 남은 것 (아침 투표 불가 이유) */
  nightBlocker(): string | null {
    if (this.raid || this.raidQueue.length > 0) return "대규모 습격이 아직 남았어요";
    if (this.bossPending) return "보스가 아직 나오지 않았어요";
    if (this.finalPending) return "끝판왕이 소환되는 중이에요";
    if (this.spawnQueue.length > 0) return "몬스터가 아직 더 몰려와요";
    if (this.ctx.state.hostiles > 0) return `남은 몬스터 ${this.ctx.state.hostiles}마리를 먼저 처치하세요`;
    return null;
  }

  private updateHostiles() {
    let n = 0;
    this.monsters.forEach((m) => {
      if (!m.home && !m.ally && (!m.rival || m.rival.role === "raid")) n++;
    });
    if (this.ctx.state.hostiles !== n) this.ctx.state.hostiles = n;
  }

  /** 둥지 졸개 다시 채우기 (수호자가 살아있는 동안) */
  private refillNests(now: number) {
    if (this.nestRefillAt.length === 0) return;
    NESTS.forEach((_n, i) => {
      if (now < this.nestRefillAt[i]) return;
      this.nestRefillAt[i] = now + NEST.minionRespawnMs;
      let guardian = false;
      let minions = 0;
      this.monsters.forEach((m) => {
        if (m.home?.nest !== i) return;
        if (m.boss) guardian = true;
        else minions++;
      });
      if (guardian && minions < NEST.minionCount) this.spawnMinion(i);
    });
  }

  /**
   * 둥지 몬스터: 둥지 범위 안 플레이어만 노림. 아무도 없거나 너무 멀어지면 둥지로 돌아감.
   * 한동안 아무도 없으면 수호자는 천천히 회복.
   */
  private thinkHome(m: MonsterRuntime, all: { id: string; p: Player }[], dt: number, now: number) {
    const h = m.home!;
    const near = all.filter((t) => Math.hypot(t.p.x - h.x, t.p.y - h.y) <= h.aggro);
    const fromHome = Math.hypot(m.x - h.x, m.y - h.y);
    if (near.length > 0) h.seenAt = now;
    // 62단계: 수호자 보스 — 보스 구역(사정거리) 안 건물도 부숨. 사람이 가까이(BUILDING_AGGRO.playerNear) 있으면 사람 먼저
    if (m.boss && h.nest >= 0 && m.zone && !m.ally) {
      const zoneHome: HomeInfo = { ...h, leash: m.zone.r };
      let pd = Infinity;
      for (const t of near) pd = Math.min(pd, Math.hypot(t.p.x - m.x, t.p.y - m.y));
      if (pd > BUILDING_AGGRO.playerNear && fromHome <= m.zone.r) {
        const b = this.nearbyBuilding(m, now, zoneHome, m.zone.r * 2); // 구역 어디든 (보스 자리에서 구역 지름까지)
        if (b && Math.hypot(b.x - m.x, b.y - m.y) < pd) {
          if (m.boss.action) return void this.thinkBoss(m, near, dt, now);
          // 패턴 차례면 건물 자리를 노림 (내려찍기 · 돌진은 건물에도 피해)
          if (now >= m.boss.nextPatternAt && Math.hypot(b.x - m.x, b.y - m.y) <= (m.boss.def.engage ?? BOSS_ENGAGE_DIST)) {
            this.bFake.p.x = b.x;
            this.bFake.p.y = b.y;
            this.startPattern(m, m.boss, this.bFake, near.length > 0 ? near : [this.bFake], now);
            if (m.boss.action) return;
          }
          this.goHitBuilding(m, b, near, dt, now);
          this.leashHome(m, { ...zoneHome, leash: m.zone.r - 20 });
          this.buildingHits++;
          return;
        }
      }
    }
    // 33단계: 둥지 범위(leash) 안에 지은 건물 — 아무도 없으면 (공성 몹은 늘) 부수러 감.
    // 예전에는 둥지 몬스터가 플레이어만 노려서, 둥지 옆 창고·포탑 바로 옆에 서 있기만 했음
    if (!m.rival && fromHome <= h.leash + 40 && (near.length === 0 || m.def.siege)) {
      const b = this.nearbyBuilding(m, now, h);
      if (b) {
        if (m.boss) m.boss.action = undefined;
        this.goHitBuilding(m, b, near.length > 0 ? near : all, dt, now);
        this.leashHome(m, h);
        return;
      }
    }
    if (near.length === 0 || fromHome > h.leash + 40) {
      // 22단계: AI 마을 주민은 아무도 없으면 일하는 시늉 (사냥 → 채집·농사)
      if (m.rival && fromHome <= h.leash + 40 && this.rivalWork(m, all, dt, now)) return;
      // 집으로 (패턴 중이면 마저 끝내지 않고 취소)
      if (m.boss) m.boss.action = undefined;
      if (fromHome > 12) {
        this.move(m, (h.x - m.x) / fromHome, (h.y - m.y) / fromHome, dt, now, all, false, null, m.def.speed * 1.4);
      } else this.move(m, 0, 0, dt, now, all, false);
      // 아무도 없으면 회복 (수호자만)
      if (m.boss && near.length === 0 && now - h.seenAt > NEST.regenDelayMs && m.schema.hp < m.schema.maxHp) {
        h.regenFrac += m.schema.maxHp * NEST.regenPerSec * dt;
        const add = Math.floor(h.regenFrac);
        h.regenFrac -= add;
        m.schema.hp = Math.min(m.schema.maxHp, m.schema.hp + add);
      }
      return;
    }
    if (m.boss) this.thinkBoss(m, near, dt, now);
    else if (m.def.bomb) this.thinkBomb(m, near, dt, now);
    else this.think(m, near, dt, now);
    this.leashHome(m, h);
  }

  /** 범위 밖으로 끌려나가지 않게 */
  private leashHome(m: MonsterRuntime, h: HomeInfo) {
    const d = Math.hypot(m.x - h.x, m.y - h.y);
    if (d > h.leash) {
      m.x = h.x + ((m.x - h.x) / d) * h.leash;
      m.y = h.y + ((m.y - h.y) / d) * h.leash;
      this.syncPosition(m);
    }
  }

  // ───────────────────────── 33단계: 가까운 건물 노리기 ─────────────────────────

  /** 건물 칸 묶음 다시 만들기 (BIDX_MS 마다 한 번) */
  private buildingIndex(now: number) {
    if (now - this.bIdxAt < BIDX_MS) return this.bIdx;
    this.bIdxAt = now;
    this.bIdx.clear();
    this.ctx.forEachBuilding((id, tx, ty) => {
      const k = Math.floor(tx / BIDX_CELL) * 65536 + Math.floor(ty / BIDX_CELL);
      let list = this.bIdx.get(k);
      if (!list) this.bIdx.set(k, (list = []));
      list.push({ id, tx, ty, x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE });
    });
    return this.bIdx;
  }

  /**
   * 몬스터 둘레(BUILDING_AGGRO.scan) 가장 가까운 건물. retargetMs 마다만 다시 고름 (그 사이 부서지면 바로 다시).
   * home 이 있으면 둥지 범위(leash) 안 건물만.
   */
  private nearbyBuilding(m: MonsterRuntime, now: number, home?: HomeInfo, scan = BUILDING_AGGRO.scan): BTarget | null {
    const cur = m.bTarget;
    if (cur && this.ctx.anyBuildingIdAt(cur.tx, cur.ty) !== cur.id) m.bRetargetAt = 0;
    if (m.bTarget !== undefined && now < (m.bRetargetAt ?? 0)) return m.bTarget;
    // 몬스터마다 다시 고르는 때를 조금씩 흩음 (한 틱에 몰리지 않게)
    m.bRetargetAt = now + BUILDING_AGGRO.retargetMs * (0.8 + Math.random() * 0.4);
    const idx = this.buildingIndex(now);
    const r = scan;
    const cs = BIDX_CELL * TILE_SIZE;
    const c0x = Math.floor((m.x - r) / cs);
    const c1x = Math.floor((m.x + r) / cs);
    const c0y = Math.floor((m.y - r) / cs);
    const c1y = Math.floor((m.y + r) / cs);
    let best: BTarget | null = null;
    let bestD = r;
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cy = c0y; cy <= c1y; cy++) {
        const list = idx.get(cx * 65536 + cy);
        if (!list) continue;
        for (const b of list) {
          const d = Math.hypot(b.x - m.x, b.y - m.y);
          if (d >= bestD) continue;
          if (home && Math.hypot(b.x - home.x, b.y - home.y) > home.leash) continue;
          bestD = d;
          best = b;
        }
      }
    }
    m.bTarget = best;
    return best;
  }

  /**
   * 건물로 걸어가서 부숨 (공성 몹과 같은 방식): 곧장 걷다 길을 막는 벽은 그 벽부터, 나무·바위에 막히면 잠깐 길찾기로 우회.
   * 바로 옆 플레이어는 쳐냄.
   */
  private goHitBuilding(m: MonsterRuntime, t: BTarget, targets: { id: string; p: Player }[], dt: number, now: number) {
    const { def } = m;
    this.face(m, t.x - m.x, t.y - m.y);
    if (distanceToTile(m.x, m.y, t.tx, t.ty) <= def.radius + MONSTER_REACH) {
      if (now - m.lastAttackAt >= def.attackCooldownMs) {
        m.lastAttackAt = now;
        this.ctx.damageBuilding(t.id, def.buildingDamage, m.id);
        this.emitAttack(m, t.x, t.y);
      }
      this.move(m, 0, 0, dt, now, targets, false);
      return;
    }
    if (targets.length > 0) {
      const { target, dist } = this.nearestTarget(m, targets);
      if (dist <= def.radius + PLAYER_RADIUS + MONSTER_REACH && now - m.lastAttackAt >= def.attackCooldownMs) {
        m.lastAttackAt = now;
        this.hitPlayer(m, target.id, def.damage);
        this.emitAttack(m, target.p.x, target.p.y);
      }
    }
    let goalX = t.x;
    let goalY = t.y;
    let step: ReturnType<FlowField["nextStep"]> = null;
    if (now < m.detourUntil && !def.flying) {
      step = this.flow.nextStep(Math.floor(m.x / TILE_SIZE), Math.floor(m.y / TILE_SIZE));
      if (step) {
        goalX = (step.tx + 0.5) * TILE_SIZE;
        goalY = (step.ty + 0.5) * TILE_SIZE;
      }
    }
    const gd = Math.hypot(goalX - m.x, goalY - m.y) || 1;
    const progress = this.move(m, (goalX - m.x) / gd, (goalY - m.y) / gd, dt, now, targets, !def.flying, step);
    if (progress < 0.3 && now >= m.detourUntil) m.detourUntil = now + 1500;
  }

  /** 끝판왕 페이즈: 체력이 기준 아래로 내려가면 다음 페이즈 (잠깐 무적 + 졸개 소환) */
  private checkPhase(m: MonsterRuntime) {
    const boss = m.boss;
    const phases = boss?.def.phases;
    if (!boss || !phases) return;
    const frac = m.schema.hp / Math.max(1, m.schema.maxHp);
    const next = phases[boss.phase];
    if (!next || frac > next.below) return;
    boss.phase++;
    this.applyPhase(m, boss, next);
  }

  private applyPhase(m: MonsterRuntime, boss: BossRuntime, ph: BossPhase) {
    const now = this.ctx.now();
    boss.patterns = ph.patterns;
    boss.everyMul = ph.everyMul * (boss.gdiff?.everyMul ?? 1);
    boss.speedMul = ph.speedMul;
    m.def = { ...m.def, speed: MONSTERS[m.kind].speed * ph.speedMul };
    boss.mix = Math.max(ph.mix ?? 0, boss.gdiff?.mix ?? 0);
    boss.action = undefined;
    boss.side = undefined;
    const inv = ph.invulnMs ?? FINAL.phaseInvulnMs;
    boss.nextPatternAt = now + inv + 600;
    m.invulnUntil = now + inv;
    m.schema.invuln = true;
    m.schema.phase = boss.phase;
    if (ph.summon) {
      for (let i = 0; i < ph.summon.count; i++) {
        const kind = ph.summon.kinds[i % ph.summon.kinds.length];
        const a = (i / ph.summon.count) * Math.PI * 2;
        const d = m.def.radius + 60 + Math.random() * 40;
        this.spawn({ kind, hp: this.scaledHp(kind, true) * 2, elite: true }, { x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d });
      }
    }
    this.ctx.broadcast("bossPhase", { id: m.id, phase: boss.phase, name: ph.name, x: Math.round(m.x), y: Math.round(m.y), rage: ph.rage || undefined, invulnMs: inv });
  }

  // ───────────────────────── 42단계: 숨은 화가 "그림" (우리 편 보스) ─────────────────────────

  /** 63단계: 우리 편 그림을 만드는 중 (인원별 세기 안 곱함) */
  private spawnNoParty = false;

  /** 그림 소환: 보스를 power 배 세기로, 우리 편으로. 그림 id */
  spawnAlly(kind: BossKind, x: number, y: number, owner: string, power: number, lifeMs: number): string {
    // 43단계: 모서리 수호자는 수호자 체력 기준 (구역 규칙 zone 은 붙이지 않음)
    // 63단계: 우리 편이라 인원별 세기(적만 강해짐)는 빼고
    const base = PAINT_SUMMON.guardians.includes(kind) ? this.guardianHp(kind, false) : this.bossHp(kind, false);
    const hp = Math.max(1, Math.round(base * power));
    this.spawnNoParty = true;
    const id = this.spawn({ kind, hp }, { x, y });
    this.spawnNoParty = false;
    const m = this.monsters.get(id)!;
    m.boss = undefined; // 보스 기술(패턴)은 쓰지 않고 몸으로만 싸움
    m.def = { ...m.def, damage: Math.max(1, Math.round(m.def.damage * power)) };
    m.ally = { owner, until: this.ctx.now() + lifeMs, hurtAt: 0, base, power };
    m.persistent = true; // 아침이 와도 남음 (30초 뒤 저절로 녹음)
    m.schema.ally = true;
    this.updateHostiles();
    return id;
  }

  /** 그 사람의 그림 (없으면 undefined) */
  allyOf(owner: string): string | undefined {
    for (const m of this.monsters.values()) if (m.ally?.owner === owner && !m.ally.fan) return m.id;
    return undefined;
  }

  /** 43-2단계: 그 사람의 그림들 (오래된 것부터 · 팬 제외) */
  alliesOf(owner: string): string[] {
    const out: { id: string; until: number }[] = [];
    for (const m of this.monsters.values()) if (m.ally?.owner === owner && !m.ally.fan) out.push({ id: m.id, until: m.ally.until });
    return out.sort((a, b) => a.until - b.until).map((a) => a.id);
  }

  /** 그림이 녹아 사라짐 (melt 이벤트) · 43-2단계: 팬은 하트를 날리며 사라짐 (경험치는 줌) */
  meltAlly(id: string, why: "time" | "hurt" | "replace" = "time") {
    const m = this.monsters.get(id);
    if (!m?.ally) return;
    if (m.ally.fan) {
      this.ctx.broadcast("fanBye", { id, x: Math.round(m.x), y: Math.round(m.y), kind: m.kind, owner: m.ally.owner });
      this.ctx.onFanBye?.(m.kind, m.ally.owner, m.x, m.y, !!m.elite);
    } else this.ctx.broadcast("paintMelt", { id, x: Math.round(m.x), y: Math.round(m.y), kind: m.kind, why });
    this.remove(id);
  }

  /**
   * 43-2단계 여우신사 반짝 인사 "팬": 보통 몬스터 하나를 lifeMs 동안 우리 편으로 (그림처럼 싸움 · 보스 · 건물형 · 진지 몹 제외).
   * 성공하면 true
   */
  makeFan(id: string, owner: string, lifeMs: number): boolean {
    const m = this.monsters.get(id);
    if (!m || m.ally || m.def.boss || m.boss || m.def.structure || m.rival || m.ai || m.home || m.campSite || m.burrow || m.taming || m.zone) return false;
    m.ally = { owner, until: this.ctx.now() + lifeMs, hurtAt: 0, fan: true };
    m.persistent = true;
    m.stunUntil = 0;
    m.mark = undefined;
    m.schema.fan = 1;
    m.schema.ally = true;
    this.updateHostiles();
    return true;
  }

  /** 테스트용: 그림 정보 */
  allyInfo() {
    const now = this.ctx.now();
    const out: { id: string; kind: string; owner: string; hp: number; maxHp: number; damage: number; left: number; x: number; y: number; base: number; power: number; zone: boolean; fan: boolean }[] = [];
    for (const m of this.monsters.values()) {
      if (m.ally) out.push({ id: m.id, kind: m.kind, owner: m.ally.owner, hp: m.schema.hp, maxHp: m.schema.maxHp, damage: m.def.damage, left: Math.max(0, Math.round(m.ally.until - now)), x: Math.round(m.x), y: Math.round(m.y), base: m.ally.base ?? 0, power: m.ally.power ?? 0, zone: !!m.zone, fan: !!m.ally.fan });
    }
    return out;
  }

  /**
   * 그림의 생각: 가까운 적에게 가서 때림 (처치 보상은 주인에게). 적이 없으면 주인을 따라감.
   * 닿아 있는 적은 1초마다 그림을 맞받아침 (그래서 체력이 의미가 있음)
   */
  private thinkAlly(m: MonsterRuntime, dt: number, now: number) {
    const a = m.ally!;
    if (now >= a.until) return this.meltAlly(m.id, "time");
    const S = PAINT_SUMMON;
    const owner = this.ctx.state.players.get(a.owner);
    let best: MonsterRuntime | undefined;
    let bestD: number = S.seek;
    let hurt = 0;
    this.grid.query(m.x, m.y, S.seek + 40, (o) => {
      if (o === m || o.ally || o.burrow || o.taming || !this.monsters.has(o.id)) return;
      if (o.def.structure && !o.rival && !o.campSite) return;
      const d = Math.hypot(o.x - m.x, o.y - m.y);
      if (d <= m.def.radius + o.def.radius + MONSTER_REACH && !o.def.structure && !(o.stunUntil > now)) hurt += o.def.damage;
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    });
    if (hurt > 0 && now - a.hurtAt >= 1000) {
      a.hurtAt = now;
      m.schema.hp = Math.max(0, m.schema.hp - Math.round(hurt));
      this.ctx.broadcast("monsterHit", { id: m.id, by: "", damage: Math.round(hurt), killed: m.schema.hp === 0 } satisfies MonsterHitEvent);
      if (m.schema.hp === 0) return this.meltAlly(m.id, "hurt");
    }
    // 주인이 너무 멀면 (순간이동 등) 옆으로
    if (owner && !owner.dead && Math.hypot(owner.x - m.x, owner.y - m.y) > S.leash) {
      m.x = owner.x + 40;
      m.y = owner.y + 10;
      this.syncPosition(m);
      return;
    }
    if (best) {
      const t = best as MonsterRuntime;
      const dx = t.x - m.x;
      const dy = t.y - m.y;
      const d = Math.hypot(dx, dy) || 1;
      this.face(m, dx, dy);
      if (d <= m.def.radius + t.def.radius + MONSTER_REACH + 4) {
        if (now - m.lastAttackAt >= m.def.attackCooldownMs) {
          m.lastAttackAt = now;
          this.emitAttack(m, t.x, t.y);
          // 43단계: 그림이 때릴 때는 모서리 구역 규칙(구역 밖 공격 막기)을 쓰지 않음
          this.zoneBypass = true;
          this.damage(t.id, m.def.damage, a.owner, dx / d, dy / d);
          this.zoneBypass = false;
        }
        return;
      }
      this.move(m, dx / d, dy / d, dt, now, [], false);
      return;
    }
    if (owner && !owner.dead) {
      const dx = owner.x - m.x;
      const dy = owner.y - m.y;
      const d = Math.hypot(dx, dy);
      if (d > S.follow) this.move(m, dx / d, dy / d, dt, now, [], false);
    }
  }

  /** 43-2단계 테스트: (x,y) 에서 220 떨어진 곳에서 그쪽으로 투사체 하나 */
  debugShot(x: number, y: number, damage: number) {
    this.fireProjectile(x - 220, y, 1, 0, 430, 440, damage, "bone");
  }

  /** 테스트용: 지정 위치에 몬스터 하나 */
  spawnAt(kind: MonsterKind, x: number, y: number, elite = false) {
    const boss = !!MONSTERS[kind].boss;
    return this.spawn({ kind, hp: boss ? this.bossHp(kind as BossKind) : this.scaledHp(kind, elite), elite: elite && !boss }, { x, y });
  }

  // ───────────────────────── 59-2단계: 운영자 도구 ─────────────────────────

  /**
   * 운영자: 보스를 바로 부름. mul = 세기(체력·공격 배율) · hpFrac = 처음 체력 비율.
   * final: 최종 보스 자리(12시)에서 · 아니면 (x, y). endless: 무한 모드 다시 나오는 보스 표시
   */
  adminBoss(kind: BossKind, at: { x: number; y: number } | null, mul: number, hpFrac: number, o: { endless?: boolean } = {}): string {
    const base = kind === "overlord" || isGuardianKind(kind) ? this.guardianHp(kind) : this.bossHp(kind);
    const max = Math.max(1, Math.min(65000, Math.round(base * mul)));
    const id = this.spawn({ kind, hp: max }, at ?? finalSpawnAt());
    const m = this.monsters.get(id)!;
    m.schema.hp = Math.max(1, Math.round(max * Math.max(0.01, Math.min(1, hpFrac))));
    if (kind === "overlord") m.persistent = true;
    m.def = { ...m.def };
    if (mul !== 1 && m.boss) {
      m.def.damage = Math.round(m.def.damage * mul);
      m.def.buildingDamage = Math.round(m.def.buildingDamage * mul);
      m.boss.def = scaleBossDamage(m.boss.def, mul);
      m.boss.patterns = m.boss.def.patterns;
    }
    // 체력을 깎아서 불렀으면 그 체력에 맞는 페이즈로
    while (m.boss?.def.phases && m.boss.def.phases[m.boss.phase] && m.schema.hp / max <= m.boss.def.phases[m.boss.phase].below) this.checkPhase(m);
    const e: BossSpawnEvent = { id, kind, endless: o.endless || undefined };
    this.ctx.broadcast("bossSpawn", e);
    return id;
  }

  /** 운영자: 살아 있는 적 보스 id (우리 편 그림 · 히든 보스 몸은 빼고) */
  adminBossIds(): string[] {
    const out: string[] = [];
    this.monsters.forEach((m, id) => {
      if (m.boss && !m.ally && !m.sink) out.push(id);
    });
    return out;
  }

  /** 운영자: 보스 체력 반으로 (페이즈 넘김 확인 포함) */
  /** 운영자: (x, y) 에서 가장 가까운 수호자 보스와 그 둥지 자리 */
  nearestGuardian(x: number, y: number): { kind: MonsterKind; x: number; y: number; nx: number; ny: number } | null {
    let best: { kind: MonsterKind; x: number; y: number; nx: number; ny: number } | null = null;
    let bd = Infinity;
    for (const m of this.monsters.values()) {
      if (!m.boss || !m.home || m.home.nest < 0 || m.schema.hp <= 0) continue;
      const d = Math.hypot(m.schema.x - x, m.schema.y - y);
      if (d < bd) { bd = d; best = { kind: m.schema.kind as MonsterKind, x: m.schema.x, y: m.schema.y, nx: m.home.x, ny: m.home.y }; }
    }
    return best;
  }

  /** 62단계 운영자: 가장 가까운 수호자 (둥지 · 운영자가 부른 것 모두, 우리 편 그림 빼고) */
  nearestGuardianId(x: number, y: number, kind?: string): string | null {
    let best: string | null = null;
    let bd = Infinity;
    for (const m of this.monsters.values()) {
      if (!m.boss || m.ally || !isGuardianKind(m.kind) || (kind && m.kind !== kind)) continue;
      const d = Math.hypot(m.x - x, m.y - y);
      if (d < bd) {
        bd = d;
        best = m.id;
      }
    }
    return best;
  }

  adminBossHalf(): number {
    const ids = this.adminBossIds();
    for (const id of ids) {
      const m = this.monsters.get(id)!;
      m.schema.hp = Math.max(1, Math.floor(m.schema.hp / 2));
      this.checkPhase(m);
    }
    return ids.length;
  }

  /** 운영자: 보스를 다음 페이즈로 (페이즈가 없거나 마지막이면 그대로). 넘긴 수 */
  adminBossNextPhase(): number {
    let n = 0;
    for (const id of this.adminBossIds()) {
      const m = this.monsters.get(id)!;
      const next = m.boss!.def.phases?.[m.boss!.phase];
      if (!next) continue;
      m.schema.hp = Math.max(1, Math.min(m.schema.hp, Math.floor(m.schema.maxHp * next.below)));
      this.checkPhase(m);
      n++;
    }
    return n;
  }

  /** 운영자: 몹 멈추기 (보스 포함 · 같은 시간) / 풀기 */
  adminFreeze(on: boolean, ms: number, now: number) {
    this.monsters.forEach((m) => {
      if (m.ally || m.external) return;
      m.stunUntil = on ? Math.max(m.stunUntil, now + ms) : 0;
    });
  }

  /** 테스트용: 웨이브처럼 화면 밖 링에 하나 (최대 수 제한 무시) */
  spawnRandom(kind: MonsterKind, elite = false) {
    this.spawn({ kind, hp: this.scaledHp(kind, elite), elite });
  }

  /** 범위 안 몬스터 후보 (땅속 두더지는 제외: 맞출 수 없음) */
  forEachNear(x: number, y: number, range: number, cb: (id: string, m: { x: number; y: number; radius: number; boss: boolean }) => void) {
    this.grid.query(x, y, range + 32, (m) => {
      if (this.monsters.has(m.id) && !m.burrow && !m.ally) cb(m.id, { x: m.x, y: m.y, radius: m.def.radius, boss: !!m.def.boss });
    });
  }

  /** 21단계 전사 대시: 살짝 밀쳐냄 (보스·건물형은 안 밀림) */
  shove(id: string, dx: number, dy: number, dist: number) {
    const m = this.monsters.get(id);
    if (!m || m.def.boss || m.def.structure || m.taming) return;
    const p = moveCircle(m.x, m.y, dx * dist, dy * dist, m.def.radius, this.worldFor(m));
    m.x = p.x;
    m.y = p.y;
    this.syncPosition(m);
  }

  /** 피해 계산용 정보 (보스 여부, 남은 체력 비율) */
  info(id: string): { boss: boolean; hpFrac: number; kind: MonsterKind; maxHp: number; ai: boolean; external: boolean } | null {
    const m = this.monsters.get(id);
    if (!m) return null;
    return { boss: !!m.def.boss || m.kind === "overlord", hpFrac: m.schema.hp / Math.max(1, m.schema.maxHp), kind: m.kind, maxHp: m.schema.maxHp, ai: !!m.ai, external: !!m.external };
  }

  /** 기절 (별똥별 비). 보스는 짧게(30%)만 */
  stun(id: string, ms: number, now: number) {
    const m = this.monsters.get(id);
    if (!m) return;
    m.stunUntil = Math.max(m.stunUntil, now + (m.def.boss ? ms * 0.3 : ms));
  }

  /** 39단계 보름달 점프: 재우기 (기절과 같음). 보스는 bossMs 만, 끝판왕은 안 잠. 잠들었으면 true */
  sleep(id: string, ms: number, bossMs: number, now: number): boolean {
    const m = this.monsters.get(id);
    if (!m || m.kind === "overlord") return false;
    m.stunUntil = Math.max(m.stunUntil, now + (m.def.boss ? bossMs : ms));
    return true;
  }

  /** 41단계: 멍해짐 ("?") — 기절과 같음. 보스는 30%, 끝판왕(밤의 군주 · 달님)은 안 됨. 멍해졌으면 true */
  daze(id: string, ms: number, now: number): boolean {
    const m = this.monsters.get(id);
    if (!m || m.external || m.kind === "overlord") return false;
    m.stunUntil = Math.max(m.stunUntil, now + (m.def.boss ? ms * 0.3 : ms));
    return true;
  }

  /** 43단계 여우신사 "지목": 👉 표시 (새로 표시하면 그 여우신사의 것이 됨). 붙었으면 true */
  mark(id: string, by: string, ms: number, mul: number, now: number): boolean {
    const m = this.monsters.get(id);
    if (!m || m.ally || m.burrow) return false;
    m.mark = { by, until: now + ms, mul };
    return true;
  }

  /** 43단계: 그 여우신사가 붙인 표시만 떼기 (다른 여우신사가 다시 붙였으면 그대로) */
  unmark(id: string, by: string) {
    const m = this.monsters.get(id);
    if (m?.mark?.by === by) m.mark = undefined;
  }

  /** 43단계: 지금 👉 가 붙어 있나 (붙인 사람) */
  markOf(id: string): string | undefined {
    const m = this.monsters.get(id);
    return m?.mark && this.ctx.now() < m.mark.until ? m.mark.by : undefined;
  }

  /**
   * 43단계 여우신사 "반짝 인사": 같이 손을 흔들며 멈춤 (보스는 bossMs). 끝판왕(밤의 군주 · 달님)은 멈추지 않음 → "final"
   */
  waveHello(id: string, ms: number, bossMs: number, now: number): "stop" | "final" | false {
    const m = this.monsters.get(id);
    if (!m || m.ally || m.burrow || m.schema.burrowed || m.def.structure) return false;
    if (m.external || m.kind === "overlord") return "final";
    m.stunUntil = Math.max(m.stunUntil, now + (m.def.boss ? bossMs : ms));
    return "stop";
  }

  /** 43단계 테스트: 👉 · 멈춤 남은 시간 */
  foxInfo() {
    const now = this.ctx.now();
    const out: { id: string; kind: string; hp: number; maxHp: number; stun: number; mark: number; by: string; x: number; y: number }[] = [];
    for (const m of this.monsters.values()) out.push({
      id: m.id, kind: m.kind, hp: m.schema.hp, maxHp: m.schema.maxHp, x: Math.round(m.x * 10) / 10, y: Math.round(m.y * 10) / 10,
      stun: Math.max(0, Math.round(m.stunUntil - now)),
      mark: m.mark ? Math.max(0, Math.round(m.mark.until - now)) : 0, by: m.mark?.by ?? "",
    });
    return out;
  }

  /** 41단계 테스트: 몬스터별 기절·종이 남은 시간 */
  boxInfo() {
    const now = this.ctx.now();
    const out: { id: string; kind: string; hp: number; stun: number; paper: number; mul: number; puzzled: boolean }[] = [];
    for (const m of this.monsters.values()) out.push({
      id: m.id, kind: m.kind, hp: m.schema.hp,
      stun: Math.max(0, Math.round(m.stunUntil - now)),
      paper: Math.max(0, Math.round((m.paperUntil ?? 0) - now)), mul: m.paperMul ?? 1, puzzled: !!m.puzzled,
    });
    return out;
  }

  /** 41단계 "이게 뭐지?": 상자 고양이를 처음 본 적만 (적마다 한 번). 멍해졌으면 true */
  puzzle(id: string, ms: number, now: number): boolean {
    const m = this.monsters.get(id);
    if (!m || m.puzzled || m.burrow || m.schema.burrowed) return false;
    m.puzzled = true;
    return this.daze(id, ms, now);
  }

  /** 41단계 차원 발 내려찍기: 기절 (보스는 bossMs, 끝판왕은 피해만) */
  stomp(id: string, ms: number, bossMs: number, now: number) {
    const m = this.monsters.get(id);
    if (!m || m.external || m.kind === "overlord") return;
    m.stunUntil = Math.max(m.stunUntil, now + (m.def.boss ? bossMs : ms));
  }

  /**
   * 41단계 시점 비틀기: 종이처럼 납작 — ms 동안 받는 피해 ×mul, 움직이지 못함 (보스는 bossMs 만, 끝판왕은 피해 배율만).
   * 납작해졌으면 true
   */
  flatten(id: string, ms: number, bossMs: number, mul: number, now: number): boolean {
    const m = this.monsters.get(id);
    if (!m || m.burrow || m.schema.burrowed) return false;
    m.paperUntil = now + ms;
    m.paperMul = mul;
    if (!m.external && m.kind !== "overlord") m.stunUntil = Math.max(m.stunUntil, now + (m.def.boss ? bossMs : ms));
    return true;
  }

  /** 펫 길들이기: 길들일 수 있으면 펫 종류 (일반 밤 손님만, 20단계: 체력 조건 없음) */
  tameable(id: string): PetKind | null {
    const m = this.monsters.get(id);
    if (!m || m.boss || m.elite || m.home || m.persistent || m.schema.burrowed) return null;
    const into = TAME_INTO[m.kind];
    if (!into) return null;
    if (m.taming) return null; // 다른 사람이 먹이는 중
    return into;
  }

  /** 20단계: 받아먹는 동안 멈춤 */
  startTaming(id: string, ms: number, now: number) {
    const m = this.monsters.get(id);
    if (!m) return;
    m.taming = true;
    m.stunUntil = Math.max(m.stunUntil, now + ms);
  }

  endTaming(id: string) {
    const m = this.monsters.get(id);
    if (m) m.taming = false;
  }

  /** 남은 체력 비율 (없으면 null) */
  hpFrac(id: string): number | null {
    const m = this.monsters.get(id);
    return m ? m.schema.hp / Math.max(1, m.schema.maxHp) : null;
  }

  /** 길들여진 몬스터는 처치 없이 사라짐 */
  removeTamed(id: string) {
    if (!this.monsters.has(id)) return;
    this.remove(id);
    this.markDirty();
  }

  /** 감속 함정 */
  slow(id: string, mul: number, ms: number, now: number) {
    const m = this.monsters.get(id);
    if (!m) return;
    const boss = m.def.boss ? 0.5 : 1; // 보스는 덜 느려짐
    m.slowMul = 1 - (1 - mul) * boss;
    m.slowUntil = Math.max(m.slowUntil, now + ms);
    m.schema.slowed = true;
  }

  /** 39-3단계 디버그: 구역 검사 건너뛰기 (nuke 테스트 명령) */
  zoneBypass = false;
  /** 62단계: 시험용 피해 (debug nuke · 결투 결과 · 운영자 모두 없애기) — 수호자 기믹(보호막·등껍질 등) 무시 */
  gimBypass = false;

  /**
   * 39-3단계: 봇이 이 몬스터를 공격해도 되는가.
   * 구역이 있는 보스는 사람이 구역 안에 있고, 최근(fightMs) 구역 안에서 이 보스를 때렸을 때만
   */
  botMayAttack(id: string): boolean {
    const m = this.monsters.get(id);
    if (!m?.zone) return true;
    if (m.zoneFightAt === undefined || this.ctx.now() - m.zoneFightAt > BOSS_ZONE.fightMs) return false;
    const z = m.zone;
    let inside = false;
    this.ctx.state.players.forEach((p) => {
      if (!inside && !p.dead && !p.picking && Math.hypot(p.x - z.x, p.y - z.y) <= z.r) inside = true;
    });
    return inside;
  }

  /** 43단계 디버그: 그 자리에 보스 구역 붙이기 (모서리 수호자처럼) */
  debugZone(id: string, r: number) {
    const m = this.monsters.get(id);
    if (m && !m.ally) m.zone = { x: m.x, y: m.y, r };
  }

  /** 39-3단계 디버그: 보스 구역 정보 */
  zoneInfo(id: string) {
    const m = this.monsters.get(id);
    return m?.zone ? { ...m.zone, fightAt: m.zoneFightAt ?? 0, botOk: this.botMayAttack(id) } : null;
  }

  /** 45단계 결투 결과: 보스 구역 · 페이즈 무적과 상관없이 피해 */
  forceDamage(id: string, amount: number, by: string): { dealt: number; killed: boolean } {
    const m = this.monsters.get(id);
    if (!m) return { dealt: 0, killed: false };
    const zb = this.zoneBypass;
    const inv = m.invulnUntil;
    this.zoneBypass = true;
    this.gimBypass = true;
    m.invulnUntil = 0;
    const r = this.damage(id, amount, by, 0, 0);
    this.zoneBypass = zb;
    this.gimBypass = false;
    if (!r.killed) m.invulnUntil = inv;
    return r;
  }

  /** 몬스터에게 피해. 실제로 깎인 체력과 사망 여부 */
  damage(id: string, amount: number, by: string, knockX: number, knockY: number, crit = false): { dealt: number; killed: boolean } {
    // 25단계: 숨은 매복 몬스터를 때리면 무리가 튀어나옴
    const lm = this.monsters.get(id);
    if (lm?.lurk !== undefined) this.revealAmbush(lm.lurk);
    const m = this.monsters.get(id);
    // 42단계: 우리 편 그림은 플레이어·포탑·스킬에 맞지 않음
    if (!m || m.burrow || m.ally) return { dealt: 0, killed: false };
    // 59-2단계: 운영자 [나] 한 방에 쓰러뜨리기
    if (this.oneHitBy?.(by)) amount = Math.max(amount, 1e9);
    // 20단계: 길들이는 1초 동안(받아먹는 중)은 맞지 않음 → 펫·포탑·동료가 잡아 버려서 회복식만 날아가는 일 없게
    if (m.taming) return { dealt: 0, killed: false };
    // 41단계 시점 비틀기: 납작해진 동안 받는 피해 증가
    if (m.paperUntil && this.ctx.now() < m.paperUntil) amount *= m.paperMul ?? 1;
    // 43단계 여우신사 "지목": 👉 붙은 동안 모두가 주는 피해 증가
    if (m.mark && this.ctx.now() < m.mark.until) amount *= m.mark.mul;
    // 39-3단계: 보스 구역 — 구역 밖 공격자는 피해 0 (💫 방어막). 사람이 구역 안에서 때리면 "싸우는 중"
    if (m.zone && !this.zoneBypass) {
      const a = this.ctx.attackerPos?.(by);
      if (a) {
        if (Math.hypot(a.x - m.zone.x, a.y - m.zone.y) > m.zone.r) {
          this.ctx.broadcast("monsterHit", { id, by, damage: 0, killed: false, blocked: true, zone: true } satisfies MonsterHitEvent);
          this.ctx.onZoneBlocked?.(by, id);
          return { dealt: 0, killed: false };
        }
        if (a.human) m.zoneFightAt = this.ctx.now();
      }
    }
    // 끝판왕 페이즈 전환 중 무적
    if (m.invulnUntil && this.ctx.now() < m.invulnUntil) {
      this.ctx.broadcast("monsterHit", { id, by, damage: 0, killed: false, blocked: true } satisfies MonsterHitEvent);
      return { dealt: 0, killed: false };
    }
    // 62단계 수호자 기믹 (가짜 분신 · 하늘의 불새 · 거북 등껍질 · 어둠 속 마법사 · 화로 보호막)
    let gimHit: MonsterHitEvent["gim"];
    let gimBlocked = false;
    if (!this.gimBypass && (m.boss?.gim || m.schema.air || m.kind === "venom_clone")) {
      const gb = this.gimBlock(m, id, by, amount, knockX, knockY);
      if (gb.blocked && gb.amount <= 0) {
        this.ctx.broadcast("monsterHit", { id, by, damage: gb.shellHit ?? 0, killed: false, blocked: true, gim: gb.gim } satisfies MonsterHitEvent);
        if (m.home) m.home.seenAt = this.ctx.now();
        return { dealt: 0, killed: false };
      }
      amount = gb.amount;
      gimHit = gb.gim;
      gimBlocked = gb.blocked;
    }
    // 25단계: 달님 — 진짜 체력은 MoonBoss 가 가짐 (schema.hp 는 0~65000 비율)
    if (m.sink) {
      const amt = Math.max(0, Math.round(amount));
      const r = m.sink(amt, by);
      // 56단계: sink 가 실제 피해를 정해 줄 수 있음 (히든 보스 머리: 하늘에선 덜 · 약해지면 더)
      const got = r.dealt ?? amt;
      m.schema.hp = r.dead ? 0 : Math.max(1, Math.round(r.frac * m.schema.maxHp));
      this.ctx.broadcast("monsterHit", { id, by, damage: got, killed: r.dead, crit: crit || undefined, blocked: got === 0 && amt > 0 ? true : undefined } satisfies MonsterHitEvent);
      if (r.dead) {
        this.remove(id);
        this.updateHostiles();
      }
      return { dealt: got, killed: r.dead };
    }
    if (m.home) m.home.seenAt = this.ctx.now(); // 맞는 중엔 회복 안 함
    // 24단계: AI 플레이어 능력 "살랑 피하기"
    if (m.ai && m.ai.stats.dodge > 0 && Math.random() < m.ai.stats.dodge) {
      this.ctx.broadcast("monsterHit", { id, by, damage: 0, killed: false, blocked: true } satisfies MonsterHitEvent);
      return { dealt: 0, killed: false };
    }
    // 22단계: AI 마을 방어력 (마을 세기)
    if (m.rival) {
      amount /= m.rival.armor;
      m.rival.hitAt = this.ctx.now();
    }
    // 방패병: 공격이 정면(바라보는 쪽)에서 오면 피해 감소. 넉백 방향 = 공격자 → 몬스터
    let blocked = gimBlocked;
    // 26단계: 정예 특성 보호막
    if (m.affix?.shieldOn) {
      blocked = true;
      amount *= AFFIX.shield.takeMul;
    }
    // 55단계 소환형 보스: 부른 졸개가 살아 있는 동안 보호막
    if (m.boss?.guards && m.boss.guards.size > 0) {
      blocked = true;
      amount *= GUARDIAN_SHIELD.takeMul;
    }
    if (m.def.shield && (knockX !== 0 || knockY !== 0) && -(knockX * m.faceX + knockY * m.faceY) > 0.35) {
      blocked = true;
      amount *= m.def.shield.frontMul;
    }
    const dealt = Math.min(m.schema.hp, Math.max(0, Math.round(amount)));
    m.schema.hp -= dealt;
    const killed = m.schema.hp === 0;
    const event: MonsterHitEvent = { id, by, damage: Math.round(amount), killed, crit: crit || undefined, blocked: blocked || undefined, gim: gimHit };
    this.ctx.broadcast("monsterHit", event);

    if (killed) {
      this.remove(id);
      // 26단계: 폭발하는 정예 — 잠깐 뒤 둘레가 터짐 (빨간 원 예고)
      if (m.affix?.keys.has("explode")) {
        const E = AFFIX.explode;
        const dmg = Math.max(E.minDamage, Math.round(m.def.damage * E.damageMul));
        this.blasts.push({ x: m.x, y: m.y, r: E.radius, dmg, at: this.ctx.now() + E.delayMs });
        this.ctx.broadcast("eliteBlast", { x: Math.round(m.x), y: Math.round(m.y), r: E.radius, ms: E.delayMs });
      }
      this.ctx.onKilled(m.kind, by, m.x, m.y, m.elite, id);
      // 분열 슬라임: 작은 슬라임으로 나뉨
      const split = m.def.split;
      if (split) {
        for (let i = 0; i < split.count; i++) {
          const a = (i / split.count) * Math.PI * 2 + Math.random() * 0.6;
          const d = m.def.radius * 0.8;
          this.spawn({ kind: split.into, hp: this.scaledHp(split.into, false) }, { x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d });
        }
      }
      this.updateHostiles();
      return { dealt, killed };
    }
    if (m.boss?.def.phases) this.checkPhase(m);
    // 26단계: 분신하는 정예 — 체력 절반에서 한 번
    if (m.affix?.keys.has("split") && !m.affix.splitDone && m.schema.hp <= m.schema.maxHp * AFFIX.split.atFrac) {
      m.affix.splitDone = true;
      this.splitClones(m);
    }
    if (blocked) return { dealt, killed }; // 막으면 밀리지 않음
    const k = m.def.knockback;
    if (k > 0) {
      const p = moveCircle(m.x, m.y, knockX * k, knockY * k, m.def.radius, this.worldFor(m));
      m.x = p.x;
      m.y = p.y;
      this.syncPosition(m);
    }
    return { dealt, killed };
  }

  /** 62단계 우주 차원: 마을 몬스터는 모두 멈춤 — 판정 칸만 새로 (용 몸은 무대에 있음) */
  frozenTick() {
    this.grid.clear();
    this.monsters.forEach((m) => this.grid.insert(m));
    this.flushShots();
    this.flushAttacks();
  }

  update(dtMs: number, now: number) {
    this.updateInner(dtMs, now);
    this.flushShots();
    this.flushAttacks();
  }

  /** 46단계: 이번 틱 몬스터 공격 몸짓을 한 메시지로 */
  private flushAttacks() {
    const n = this.attackQueue.length;
    if (n === 0) return;
    if (n === 1) this.ctx.broadcast("monsterAttack", this.attackQueue[0]);
    else this.ctx.broadcast("monsterAttacks", this.attackQueue);
    this.attackQueue = [];
  }

  /** 25단계: 이번 틱에 쏜 투사체를 한 메시지로 (포탑이 많아도 메시지 수가 늘지 않게) */
  private flushShots() {
    const n = this.shotQueue.length;
    if (n === 0) return;
    if (n === 1) this.ctx.broadcast("projectile", this.shotQueue[0]);
    else this.ctx.broadcast("projectiles", this.shotQueue);
    this.shotQueue = [];
  }

  /** 25단계: 이 팀(AI 요새) 둘레에 플레이어가 있음 → 포탑·함정 계산 (없으면 건너뜀) */
  setRivalAwake(team: number, on: boolean) {
    if (on) this.rivalAwake.add(team);
    else this.rivalAwake.delete(team);
  }

  private updateInner(dtMs: number, now: number) {
    const { state } = this.ctx;
    prof.start("mon.spawn");

    // ── 스폰 ──
    // 38단계: 밤 웨이브 + 습격 합쳐 한 틱에 최대 maxSpawnPerTick 마리 (남은 몬스터는 다음 틱으로, 총 수는 같음)
    this.spawnBudget = DIFFICULTY.maxSpawnPerTick;
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dtMs;
      // 28단계: 상한은 밤 웨이브 몬스터만 셈 (둥지·AI 기지·몰이·상자 몬스터가 상한을 다 써서 밤 웨이브가 안 나오던 문제)
      let alive = this.spawnTimer <= 0 ? this.waveAlive() : 0;
      while (this.spawnTimer <= 0 && this.spawnQueue.length > 0 && alive < DIFFICULTY.maxAlive && this.spawnBudget > 0) {
        alive++;
        this.spawnBudget--;
        // 28단계: 한 방향에서 몇 마리씩 무리로 (한 마리씩 흩어져 나오면 포탑이 화면 밖에서 다 잡아 밤이 비어 보임)
        if (this.groupLeft <= 0 || !this.groupSpot) {
          this.groupSpot = this.pickSpawnPoint(24);
          this.groupLeft = DIFFICULTY.groupSize;
        }
        this.groupLeft--;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * DIFFICULTY.groupSpread;
        const at = { x: Math.max(30, Math.min(this.mapPx - 30, this.groupSpot.x + Math.cos(a) * r)), y: Math.max(30, Math.min(this.mapPx - 30, this.groupSpot.y + Math.sin(a) * r)) };
        this.spawn(this.spawnQueue.shift()!, at);
        // 37단계: 무리 안에서도 한 마리씩 조금 간격을 두고 (무리 사이 간격은 그만큼 줄여 총 시간은 같게)
        if (this.groupLeft > 0) {
          this.spawnTimer += DIFFICULTY.groupGapMs;
          continue;
        }
        this.spawnTimer += Math.max(0, this.spawnInterval * DIFFICULTY.groupSize - DIFFICULTY.groupGapMs * (DIFFICULTY.groupSize - 1));
      }
    }
    this.nightElapsedMs += dtMs;
    this.updateRaid();
    this.drainRaidQueue(dtMs);
    if (this.bossPending) {
      this.bossPending.inMs -= dtMs;
      if (this.bossPending.inMs <= 0) {
        const { kind, hp, dmgMul, endless } = this.bossPending;
        this.bossPending = undefined;
        const id = this.spawn({ kind, hp });
        // 53단계: 무한 생존에서 다시 나온 보스는 공격도 조금 더 세게 (몸통 · 모든 패턴)
        const m = this.monsters.get(id);
        if (m && dmgMul && dmgMul !== 1) {
          m.def = { ...m.def, damage: Math.round(m.def.damage * dmgMul), buildingDamage: Math.round(m.def.buildingDamage * dmgMul) };
          if (m.boss) {
            m.boss.def = scaleBossDamage(m.boss.def, dmgMul);
            m.boss.patterns = m.boss.def.patterns;
          }
        }
        const e: BossSpawnEvent = { id, kind, endless: endless || undefined };
        this.ctx.broadcast("bossSpawn", e);
      }
    }

    if (this.finalPending) {
      this.finalPending.inMs -= dtMs;
      if (this.finalPending.inMs <= 0) {
        const pending = this.finalPending;
        this.finalPending = undefined;
        const kind: BossKind = "overlord";
        // 55단계: 12시 AI 컴퓨터 마을 바로 아래에서 나와 제단 쪽으로 내려옴 (예전: 제단 바로 아래)
        const id = this.spawn({ kind, hp: this.guardianHp(kind) }, finalSpawnAt());
        const m = this.monsters.get(id)!;
        m.persistent = true;
        m.def = { ...m.def }; // 페이즈마다 속도가 바뀜 (공용 표를 건드리지 않게)
        // 14단계: 15일차에 저절로 온 끝판왕은 피해량 배율 (몸통 공격 + 모든 패턴·페이즈)
        const mul = pending.damageMul;
        if (mul !== 1 && m.boss) {
          m.def.damage = Math.round(m.def.damage * mul);
          m.def.buildingDamage = Math.round(m.def.buildingDamage * mul);
          m.boss.def = scaleBossDamage(m.boss.def, mul);
          m.boss.patterns = m.boss.def.patterns;
        }
        const e: BossSpawnEvent = { id, kind };
        this.ctx.broadcast("bossSpawn", e);
      }
    }
    this.refillNests(now);
    prof.stop("mon.spawn");

    const dt = dtMs / 1000;
    prof.start("mon.proj");
    this.updateProjectiles(dt, now);
    this.updatePuddles(dtMs, now);
    this.updateIce(dtMs, now);
    this.updateAffixes(now);
    this.updateHostiles();
    prof.stop("mon.proj");
    if (this.monsters.size === 0) return;

    const targets: { id: string; p: Player }[] = [];
    state.players.forEach((p, id) => {
      if (!p.dead && !this.ctx.untargetable?.(id)) targets.push({ id, p });
    });
    if (this.ctx.extraTargets) for (const t of this.ctx.extraTargets()) targets.push(t as { id: string; p: Player });
    // 55단계: 제단 (targets 에는 넣지 않고 nearestTarget 이 우선순위로 고름)
    const altarAt = this.ctx.altarTarget?.() ?? null;
    if (altarAt) {
      this.altar.p.x = altarAt.x;
      this.altar.p.y = altarAt.y;
    }
    this.altarOn = !!altarAt;
    if (targets.length === 0 && !this.altarOn) {
      // 43-2단계: 모두 깜짝 상자 속이어도 근처 찾기(짠! · 스킬)는 되게 공간 분할은 갱신
      this.grid.clear();
      this.monsters.forEach((m) => this.grid.insert(m));
      return;
    }

    // ── 길찾기 (플로우 필드): 주기적으로 / 건물 변화 시 한 번만 계산 ──
    this.flowTimer -= dtMs;
    // 23단계: 넓어진 생존 맵(130칸)에서 길찾기가 1.7배 무거워짐 → 플레이어가 같은 칸에 있으면 0.4초마다 다시 계산하지 않고
    // 2초마다만 (나무가 베이는 등 칸 변화 반영). 건물 변화(flowDirty)는 그대로 바로 계산.
    if (!this.flowDirty && this.flowTimer <= 0) {
      const key = targets.map((t) => `${Math.floor(t.p.x / TILE_SIZE)},${Math.floor(t.p.y / TILE_SIZE)}`).join(";");
      this.flowStill = key === this.flowKey ? this.flowStill + 1 : 0;
      this.flowKey = key;
      if (this.flowStill > 0 && this.flowStill % 5 !== 0 && !this.flowHpDirty) this.flowTimer = FLOW_INTERVAL_MS;
    }
    // 46단계: 계산 중에 건물이 또 바뀌면 지금 것을 끝낸 뒤 다시 (계속 처음부터 하다 끝나지 않는 일 막기)
    if ((this.flowDirty || this.flowTimer <= 0) && !this.flow.computing) {
      prof.start("mon.flow");
      const buildings = this.flowBuildings;
      buildings.length = 0;
      // 함정처럼 몬스터가 밟고 지나가는 건물은 길을 막지 않는다
      state.buildings.forEach((b) => {
        if (!blocksMover(b.kind, "monster")) return;
        // 18단계: 2x2 건물(상점)은 모든 칸
        for (const t of buildingTiles(b.kind, b.tx, b.ty)) buildings.push({ tx: t.tx, ty: t.ty, hp: b.hp });
      });
      this.flow.setCells(this.ctx.blockedCells(), buildings);
      // 46단계: 한 틱에 다 하지 않고 여러 틱에 나눠 (다 될 때까지 몬스터는 지난 길을 씀)
      // 55단계: 제단이 있으면 길찾기 지도는 제단을 향함 (사람은 가까이 오면 곧장 쫓아감)
      this.flow.begin(this.altarOn ? [this.altar.p] : targets.map((t) => t.p));
      this.flowTimer = FLOW_INTERVAL_MS;
      this.flowDirty = false;
      this.flowHpDirty = false;
      prof.stop("mon.flow");
    }
    if (this.flow.computing) {
      prof.start("mon.flow");
      this.flow.step(FLOW_STEP_BUDGET);
      prof.stop("mon.flow");
    }

    // ── 공간 분할 갱신 (몬스터끼리 밀어내기용) ──
    prof.start("mon.grid");
    this.grid.clear();
    this.monsters.forEach((m) => this.grid.insert(m));
    this.tickNo++;
    prof.stop("mon.grid");

    prof.start("mon.ai");
    this.monsters.forEach((m) => {
      if (m.slowUntil && now >= m.slowUntil) {
        m.slowUntil = 0;
        m.schema.slowed = false;
      }
      if (!this.monsters.has(m.id)) return; // 이번 틱에 자폭함
      if (m.external) return; // 25단계: 달님 (MoonBoss 가 움직임)
      if (m.ally) return void this.thinkAlly(m, dt, now);
      if (m.def.structure) {
        // 22단계: AI 마을 포탑·함정 (움직이지 않고 플레이어를 공격)
        // 25단계: 아무도 둘레에 없는 요새의 포탑·함정은 건너뜀
        if (m.rival && !this.rivalAwake.has(m.rival.team)) return;
        if (m.rival?.turret) this.rivalTurret(m, m.rival.turret, targets, now);
        else if (m.rival?.trap) this.rivalTrap(m, m.rival.trap, targets, now);
        return; // 17단계: 진지는 가만히 (맞기만 함)
      }
      if (m.invulnUntil && now >= m.invulnUntil) {
        m.invulnUntil = undefined;
        m.schema.invuln = false;
      }
      if (m.stunUntil && now < m.stunUntil) return; // 기절: 가만히 서 있음
      // 25단계: 풀숲 매복 — 가까이 오면 무리 전체가 튀어나옴, 그 전에는 가만히
      if (m.lurk !== undefined) {
        for (const t of targets) {
          if (Math.abs(t.p.x - m.x) < this.ambushTrigger && Math.abs(t.p.y - m.y) < this.ambushTrigger && Math.hypot(t.p.x - m.x, t.p.y - m.y) <= this.ambushTrigger) {
            this.revealAmbush(m.lurk);
            break;
          }
        }
        if (m.lurk !== undefined) return;
      }
      // 55단계: 사람이 아무도 없고 제단만 있을 때 제단을 노리지 않는 몬스터는 가만히
      if (targets.length === 0 && !this.usesAltar(m)) return void this.move(m, 0, 0, dt, now, targets, false);
      if (m.wild && !this.wildAwake(m, targets)) {
        // 33단계: 플레이어는 멀어도 바로 둘레에 건물이 있으면 부수러 감
        const b = this.nearbyBuilding(m, now);
        if (b) return void this.goHitBuilding(m, b, targets, dt, now);
        return void this.move(m, 0, 0, dt, now, targets, false);
      }
      // 36단계: 멀리 있는 보통 몬스터는 3틱에 한 번 (그만큼 길게 움직임) — 몬스터마다 틱을 엇갈려 고르게
      // 46단계: 거리별로 더 넓게 — 1000px 밖 3틱, 1600px 밖 4틱에 한 번 (한 번에 움직이는 거리는 벽을 넘지 않게 28px 까지)
      let mdt = dt;
      let every = !m.ai && !m.home && !m.boss && !m.hunter ? this.farEvery(m, targets) : 1;
      // 51단계: 한곳에 몰린 몬스터 · 막혀서 앞으로 못 나아가는 몬스터 (가까워도) 는 2틱에 한 번 — 무리가 반씩 번갈아 생각
      //        (원거리 몬스터는 쏘는 때가 어긋나지 않게 제외)
      if (every < CROWD_EVERY && !m.ai && !m.boss && !m.def.ranged && ((m.crowd ?? 0) >= CROWD_N || (m.stuckN ?? 0) >= 3)) {
        every = CROWD_EVERY;
        this.crowdTicks++;
      }
      if (every > 1) {
        m.farPhase ??= Math.floor(Math.random() * 12);
        m.farAcc = (m.farAcc ?? 0) + dtMs;
        if ((this.tickNo + m.farPhase) % every !== 0) return;
        mdt = Math.min(m.farAcc, dtMs * every, (28 / Math.max(1, m.def.speed)) * 1000) / 1000;
        m.farAcc = 0;
        this.farTicks++;
      } else m.farAcc = 0;
      if (m.ai) this.thinkAi(m, targets, mdt, now);
      else if (m.home) this.thinkHome(m, targets, mdt, now);
      else if (m.boss) {
        prof.start("mon.boss");
        this.thinkBoss(m, targets, mdt, now);
        prof.stop("mon.boss");
      }
      else if (m.burrow) this.thinkBurrow(m, targets, mdt, now);
      else if (m.def.bomb) this.thinkBomb(m, targets, mdt, now);
      // 36단계: 도발에 걸린 건물 부수기 몬스터는 도발한 쪽으로
      else if (m.def.siege && !(this.taunts.length > 0 && this.tauntTarget(m, targets))) this.thinkSiege(m, targets, mdt, now);
      else this.think(m, targets, mdt, now);
    });
    prof.stop("mon.ai");
  }

  /** 36단계: 틱 번호 · 멀어서 몰아서 움직인 횟수 (확인용) */
  private tickNo = 0;
  farTicks = 0;
  /** 51단계: 몰려서 건너뛴 생각 수 (확인용) */
  crowdTicks = 0;
  /** 51단계 측정: 지금 몰린(겹친 이웃 CROWD_N 넘게) · 막혀 기다리는 몬스터 수 · 몰려서 2틱에 한 번이 된 누적 수 */
  crowdStats() {
    let crowded = 0;
    let stuck = 0;
    let maxCrowd = 0;
    this.monsters.forEach((m) => {
      if ((m.crowd ?? 0) >= CROWD_N) crowded++;
      if ((m.stuckN ?? 0) >= 2) stuck++;
      maxCrowd = Math.max(maxCrowd, m.crowd ?? 0);
    });
    return { crowded, stuck, maxCrowd, throttled: this.crowdTicks };
  }
  private farEvery(m: MonsterRuntime, targets: { id: string; p: Player }[]): number {
    let d = Infinity;
    for (const t of targets) {
      const c = Math.max(Math.abs(t.p.x - m.x), Math.abs(t.p.y - m.y));
      if (c < d) d = c;
    }
    return d < FAR_PX ? 1 : d < VERY_FAR_PX ? FAR_EVERY : VERY_FAR_EVERY;
  }

  /** 16단계: 들판 몬스터는 가까운(WILD_AGGRO) 플레이어가 있을 때만 움직임 */
  private wildAwake(m: MonsterRuntime, targets: { id: string; p: Player }[]) {
    for (const t of targets) if (Math.hypot(t.p.x - m.x, t.p.y - m.y) <= WILD_AGGRO) return true;
    return false;
  }

  // ───────────────────────── 8-B 특수 몹 ─────────────────────────

  /** 가장 가까운 건물 (공성 몹 목표) */
  private nearestBuilding(x: number, y: number) {
    let best: { id: string; tx: number; ty: number; x: number; y: number } | null = null;
    let bestD = Infinity;
    this.ctx.forEachBuilding((id, tx, ty) => {
      const bx = (tx + 0.5) * TILE_SIZE;
      const by = (ty + 0.5) * TILE_SIZE;
      const d = Math.hypot(bx - x, by - y);
      if (d < bestD) {
        bestD = d;
        best = { id, tx, ty, x: bx, y: by };
      }
    });
    return best as { id: string; tx: number; ty: number; x: number; y: number } | null;
  }

  private updateSiegeTarget(m: MonsterRuntime, now: number) {
    if (now < m.siegeRetargetAt) return m.siege;
    m.siegeRetargetAt = now + SIEGE_RETARGET_MS;
    m.siege = this.nearestBuilding(m.x, m.y) ?? undefined;
    return m.siege;
  }

  /**
   * 파괴 트롤: 플레이어보다 가장 가까운 건물을 먼저 부순다.
   * 곧장 걸어가다 길을 막는 벽은 그 벽부터 부수고, 나무/바위에 막히면 잠깐 길찾기로 우회.
   * 건물이 하나도 없으면 일반 몬스터처럼 플레이어를 쫓는다.
   */
  private thinkSiege(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const t = this.updateSiegeTarget(m, now);
    if (!t) return this.think(m, targets, dt, now);
    // 바로 옆 플레이어는 쳐내기 (건물 부수는 중에도)
    const { target, dist } = this.nearestTarget(m, targets);
    this.face(m, t.x - m.x, t.y - m.y);
    const { def } = m;
    if (distanceToTile(m.x, m.y, t.tx, t.ty) <= def.radius + MONSTER_REACH) {
      if (now - m.lastAttackAt >= def.attackCooldownMs) {
        m.lastAttackAt = now;
        this.ctx.damageBuilding(t.id, def.buildingDamage, m.id);
        this.emitAttack(m, t.x, t.y);
      }
      this.move(m, 0, 0, dt, now, targets, false);
      return;
    }
    if (dist <= def.radius + PLAYER_RADIUS + MONSTER_REACH && now - m.lastAttackAt >= def.attackCooldownMs) {
      m.lastAttackAt = now;
      this.hitPlayer(m, target.id, def.damage);
      this.emitAttack(m, target.p.x, target.p.y);
    }
    let goalX = t.x;
    let goalY = t.y;
    let step: ReturnType<FlowField["nextStep"]> = null;
    if (now < m.detourUntil) {
      step = this.flow.nextStep(Math.floor(m.x / TILE_SIZE), Math.floor(m.y / TILE_SIZE));
      if (step) {
        goalX = (step.tx + 0.5) * TILE_SIZE;
        goalY = (step.ty + 0.5) * TILE_SIZE;
      }
    }
    const gd = Math.hypot(goalX - m.x, goalY - m.y) || 1;
    const progress = this.move(m, (goalX - m.x) / gd, (goalY - m.y) / gd, dt, now, targets, true, step);
    // 앞에 건물 없이 막힘 (나무·바위) → 1.5초 우회
    if (progress < 0.3 && now >= m.detourUntil) m.detourUntil = now + 1500;
  }

  /** 자폭 박쥐: 가장 가까운 건물(없으면 플레이어)로 날아가 닿으면 폭발 */
  private thinkBomb(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const bomb = m.def.bomb!;
    const t = this.updateSiegeTarget(m, now);
    const { target, dist } = this.nearestTarget(m, targets);
    const touchPlayer = dist <= m.def.radius + PLAYER_RADIUS + 2;
    const touchBuilding = !!t && distanceToTile(m.x, m.y, t.tx, t.ty) <= m.def.radius + 2;
    if (touchPlayer || touchBuilding) {
      this.remove(m.id); // 처치 보상 없음
      this.blast(m.x, m.y, bomb.radius, bomb.damage, "bomb", targets, bomb.buildingDamage, true);
      return;
    }
    const gx = t ? t.x : target.p.x;
    const gy = t ? t.y : target.p.y;
    const gd = Math.hypot(gx - m.x, gy - m.y) || 1;
    this.move(m, (gx - m.x) / gd, (gy - m.y) / gd, dt, now, targets, false);
  }

  /**
   * 땅굴 두더지: 땅속으로 벽 아래를 지나 기지 한가운데(가장 가까운 건물 주변 건물들의 중심)에서 튀어나옴.
   * 건물이 없으면 가장 가까운 플레이어 옆으로.
   */
  private thinkBurrow(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const b = m.burrow!;
    if (now >= b.retargetAt) {
      b.retargetAt = now + 1500;
      const near = this.nearestBuilding(m.x, m.y);
      if (near) {
        // 그 건물 주변(200px) 건물들의 중심 = 기지 안쪽
        let sx = 0;
        let sy = 0;
        let n = 0;
        this.ctx.forEachBuilding((_id, tx, ty) => {
          const x = (tx + 0.5) * TILE_SIZE;
          const y = (ty + 0.5) * TILE_SIZE;
          if (Math.hypot(x - near.x, y - near.y) > 200) return;
          sx += x;
          sy += y;
          n++;
        });
        b.x = sx / n;
        b.y = sy / n;
      } else {
        const { target } = this.nearestTarget(m, targets);
        b.x = target.p.x;
        b.y = target.p.y;
      }
    }
    const d = Math.hypot(b.x - m.x, b.y - m.y);
    if (d <= 24 || now >= b.until) {
      this.surface(m);
      return;
    }
    const want = Math.min(d, m.def.burrow!.speed * dt * (now < m.slowUntil ? m.slowMul : 1));
    m.x += ((b.x - m.x) / d) * want;
    m.y += ((b.y - m.y) / d) * want;
    this.syncPosition(m);
  }

  /** 두더지가 땅 위로: 가까운 빈칸에서 튀어나옴 */
  private surface(m: MonsterRuntime) {
    const spot = findFreeSpot(m.x, m.y, m.def.radius, this.ctx.world, "monster");
    m.x = spot.x;
    m.y = spot.y;
    m.burrow = undefined;
    m.schema.burrowed = false;
    m.lastAttackAt = this.ctx.now() - m.def.attackCooldownMs / 2; // 나오자마자 때리진 않게
    this.syncPosition(m);
    const e: MoleSurfaceEvent = { id: m.id, x: Math.round(m.x), y: Math.round(m.y) };
    this.ctx.broadcast("moleSurface", e);
  }

  /** 독 거미: 사거리 안 플레이어 발밑에 독 뱉기 (벽 너머로도 포물선) */
  private trySpit(m: MonsterRuntime, target: { id: string; p: Player }, dist: number, now: number) {
    const poison = m.def.poison!;
    if (dist > poison.range || now - m.lastSpecialAt < poison.cooldownMs) return;
    m.lastSpecialAt = now;
    const at = now + poison.delayMs;
    this.puddles.push({ x: target.p.x, y: target.p.y, radius: poison.radius, dps: poison.dps, at, until: at + poison.durationMs });
    const e: PoisonEvent = {
      x1: Math.round(m.x), y1: Math.round(m.y), x: Math.round(target.p.x), y: Math.round(target.p.y),
      radius: poison.radius, delayMs: poison.delayMs, durationMs: poison.durationMs,
    };
    this.ctx.broadcast("poison", e);
    this.emitAttack(m, target.p.x, target.p.y);
  }

  /** 독 장판: 0.5초마다 위에 있는 플레이어에게 피해 (회복 토템 근처는 면역) */
  private updatePuddles(dtMs: number, now: number) {
    if (this.puddles.length === 0) return;
    this.puddleTimer -= dtMs;
    if (this.puddleTimer > 0) return;
    this.puddleTimer = PUDDLE_TICK_MS;
    this.puddles = this.puddles.filter((pd) => now < pd.until);
    const poisoned = new Set<string>();
    for (const pd of this.puddles) {
      if (now < pd.at || pd.dps <= 0) continue;
      this.ctx.state.players.forEach((p, id) => {
        if (p.dead || poisoned.has(id)) return;
        if (Math.hypot(p.x - pd.x, p.y - pd.y) > pd.radius + PLAYER_RADIUS * 0.5) return;
        if (this.ctx.poisonImmune(id)) return;
        poisoned.add(id);
        if (pd.tick) this.ctx.damagePlayer(id, pd.tick, { dot: true });
        else this.ctx.damagePlayer(id, Math.max(1, Math.round((pd.dps * PUDDLE_TICK_MS) / 1000)));
      });
    }
    this.ctx.state.players.forEach((p, id) => (p.poisoned = poisoned.has(id)));
  }

  /** 치유 주술사: 주기마다 주변 몬스터(보스 제외) 회복 */
  private tryHeal(m: MonsterRuntime, now: number) {
    const h = m.def.healer!;
    if (now - m.lastSpecialAt < h.cooldownMs) return;
    const ids: string[] = [];
    this.grid.query(m.x, m.y, h.radius + 32, (o) => {
      if (o.def.boss || o.burrow || !this.monsters.has(o.id)) return;
      if (o.schema.hp >= o.schema.maxHp || Math.hypot(o.x - m.x, o.y - m.y) > h.radius) return;
      o.schema.hp = Math.min(o.schema.maxHp, o.schema.hp + Math.max(1, Math.round(o.schema.maxHp * h.frac)));
      ids.push(o.id);
    });
    if (ids.length === 0) return;
    m.lastSpecialAt = now;
    const e: MonsterHealEvent = { id: m.id, x: Math.round(m.x), y: Math.round(m.y), radius: h.radius, ids };
    this.ctx.broadcast("monsterHeal", e);
  }

  /** 바라보는 방향. maxTurn(라디안)이 있으면 그만큼만 돈다 */
  private face(m: MonsterRuntime, dx: number, dy: number, maxTurn?: number) {
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return;
    // 62단계 거북: 몸이 무거워 머리를 천천히 돌림 (뒤·옆으로 돌아가 등껍질을 깰 틈)
    if (m.boss?.gim?.kind === "frost") {
      const now = this.ctx.now();
      maxTurn = GUARDIAN_GIMMICK.frost.turnRate * Math.min(0.25, Math.max(0, (now - (m.faceAt ?? now)) / 1000));
      m.faceAt = now;
    }
    let ang = Math.atan2(dy, dx);
    if (maxTurn !== undefined) {
      const cur = Math.atan2(m.faceY, m.faceX);
      let diff = ang - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ang = cur + Math.max(-maxTurn, Math.min(maxTurn, diff));
    }
    m.faceX = Math.cos(ang);
    m.faceY = Math.sin(ang);
    if (m.def.shield || m.boss?.gim?.kind === "frost") m.schema.face = Math.round(((ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 256) % 256;
  }

  // ───────────────────────── 일반 몬스터 ─────────────────────────

  /** 36단계: 지금 걸린 도발 (GameRoom 이 매 틱 채움) */
  taunts: Taunt[] = [];

  /** 36단계: 도발 대상 (반경 안 · 대상 목록에 있는 것만). 끝판왕(페이즈 보스·달님)은 제외, 보스는 확률·짧게 */
  private tauntTarget(m: MonsterRuntime, targets: { id: string; p: Player }[]) {
    if (m.external || (m.boss?.def.phases && !m.home) || m.rival || m.ai || m.def.structure) return null;
    const now = this.ctx.now();
    let best: { id: string; p: Player } | null = null;
    let bd = Infinity;
    for (const t of this.taunts) {
      const d = Math.hypot(t.x - m.x, t.y - m.y);
      if (d > t.r + m.def.radius || d >= bd) continue;
      if (m.boss || m.def.boss) {
        if (now - t.since > t.bossMs) continue;
        const key = `${t.id}:${t.since}`;
        if (!m.tauntRoll || m.tauntRoll.key !== key || now >= m.tauntRoll.until) m.tauntRoll = { key, until: now + t.rollMs, ok: Math.random() < t.bossChance };
        if (!m.tauntRoll.ok) continue;
      }
      const hit = targets.find((x) => x.id === t.id);
      if (!hit) continue;
      best = hit;
      bd = d;
    }
    return best;
  }

  private nearestTarget(m: MonsterRuntime, targets: { id: string; p: Player }[]) {
    if (this.taunts.length > 0) {
      const t = this.tauntTarget(m, targets);
      if (t) {
        this.nearOut.target = t;
        this.nearOut.dist = Math.hypot(t.p.x - m.x, t.p.y - m.y);
        return this.nearOut;
      }
    }
    let target = targets[0];
    let dist = Infinity;
    for (let k = 0; k < targets.length; k++) {
      const t = targets[k];
      const d = Math.hypot(t.p.x - m.x, t.p.y - m.y);
      if (d < dist) {
        dist = d;
        target = t;
      }
    }
    // 55단계: 생존 모드 밤 몬스터는 제단이 1순위 — 가까이(가는 길 바로 앞)에 사람·봇이 있을 때만 그쪽 먼저.
    // 거리는 "제단 가장자리까지"를 사람 크기로 바꾼 값 (그래야 사람용 공격 거리 계산이 그대로 맞음)
    if (this.altarOn && this.usesAltar(m) && dist > ALTAR_HP.personNear) {
      target = this.altar;
      dist = Math.max(0, Math.hypot(this.altar.p.x - m.x, this.altar.p.y - m.y) - ALTAR_HP.radius + PLAYER_RADIUS);
    }
    // 46단계: 결과 객체를 재사용 (부르는 쪽은 바로 꺼내 씀 — 몬스터마다 틱마다 새 객체를 만들지 않게)
    this.nearOut.target = target;
    this.nearOut.dist = dist;
    return this.nearOut;
  }
  private nearOut: { target: { id: string; p: Player }; dist: number } = { target: undefined as unknown as { id: string; p: Player }, dist: 0 };
  /** 55단계: 제단 (대상 하나를 재사용) */
  private altar: { id: string; p: Player } = { id: ALTAR_TARGET_ID, p: { x: 0, y: 0 } as unknown as Player };
  private altarOn = false;
  /** 55단계: 제단을 노리는 몬스터 (야생·둥지·AI 마을·사냥꾼·바깥 조종 몬스터·팬은 예전처럼 사람만) */
  private usesAltar(m: MonsterRuntime): boolean {
    return !m.wild && !m.home && !m.rival && !m.ai && !m.external && !m.hunter && !m.ally && !m.def.structure;
  }
  /** 55단계: 확인용 — 몬스터가 지금 노리는 대상 id */
  targetOf(id: string): string | null {
    const m = this.monsters.get(id);
    if (!m) return null;
    const targets: { id: string; p: Player }[] = [];
    this.ctx.state.players.forEach((p, pid) => {
      if (!p.dead && !this.ctx.untargetable?.(pid)) targets.push({ id: pid, p });
    });
    if (this.ctx.extraTargets) for (const t of this.ctx.extraTargets()) targets.push(t as { id: string; p: Player });
    if (targets.length === 0 && !this.altarOn) return null;
    return this.nearestTarget(m, targets).target?.id ?? null;
  }

  private think(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const { def } = m;
    const { target, dist: targetDist } = this.nearestTarget(m, targets);
    // 33단계: 가까이 플레이어가 없고 둘레에 건물이 있으면 그 건물부터 (모든 종류 · 낮밤 상관없이)
    if (targetDist > BUILDING_AGGRO.playerNear && !m.rival && !m.ai && target.id !== ALTAR_TARGET_ID) {
      const b = this.nearbyBuilding(m, now);
      if (b) return this.goHitBuilding(m, b, targets, dt, now);
    }
    const reach = def.radius + PLAYER_RADIUS + MONSTER_REACH;
    // 방패병은 천천히 돈다 (빙 돌아 옆·뒤를 치면 막지 못함)
    this.face(m, target.p.x - m.x, target.p.y - m.y, def.shield ? SHIELD_TURN_RATE * dt : undefined);
    if (def.poison) this.trySpit(m, target, targetDist, now);
    if (def.healer) {
      this.tryHeal(m, now);
      // 플레이어와 거리 유지: 너무 가까우면 물러나고, 적당하면 제자리
      const k = def.healer.keepAway;
      if (targetDist > reach && targetDist < k + 50) {
        const d = targetDist || 1;
        const away = targetDist < k ? 1 : 0;
        this.move(m, ((m.x - target.p.x) / d) * away, ((m.y - target.p.y) / d) * away, dt, now, targets, false);
        return;
      }
    }

    if (targetDist <= reach) {
      // 근접 공격 (원거리 몬스터도 붙으면 때림)
      if (now - m.lastAttackAt >= def.attackCooldownMs) {
        m.lastAttackAt = now;
        this.hitPlayer(m, target.id, def.damage);
        this.emitAttack(m, target.p.x, target.p.y);
      }
      if (!def.ranged) {
        this.move(m, 0, 0, dt, now, targets);
        return;
      }
    }

    // 원거리: 사거리 안 + 시야가 트였으면 멈춰서 쏘고, 너무 가까우면 도망
    const r = def.ranged;
    if (r && targetDist <= r.range && this.losCached(m, target.p.x, target.p.y, now)) {
      let dirX = 0;
      let dirY = 0;
      if (targetDist < r.flee) m.fleeing = true;
      else if (targetDist > (r.flee + r.range) / 2) m.fleeing = false;
      if (m.fleeing) {
        const d = targetDist || 1;
        dirX = (m.x - target.p.x) / d;
        dirY = (m.y - target.p.y) / d;
      } else if (now - m.lastAttackAt >= r.cooldownMs) {
        m.lastAttackAt = now;
        this.fireProjectile(m.x, m.y, target.p.x - m.x, target.p.y - m.y, r.speed, r.range + 40, r.damage, "bone", m.affix?.keys.has("frost") ? AFFIX.frost.chillMs : undefined);
        this.emitAttack(m, target.p.x, target.p.y);
      }
      this.move(m, dirX, dirY, dt, now, targets, false);
      return;
    }

    // 쫓아가기 (플로우 필드)
    let goalX = target.p.x;
    let goalY = target.p.y;
    let step: ReturnType<FlowField["nextStep"]> = null;
    // 날아다니는 몹은 벽 위로 곧장
    // 36단계: 길찾기 지도는 사람을 향함 → 대상이 봇(도발한 호위봇 등)이고 가까우면 곧장 감
    // 55단계: 제단이 지도의 목적지일 때는 사람도 가까우면 곧장
    const botNear = targetDist < BOT_DIRECT_CHASE && (!this.ctx.state.players.has(target.id) || this.altarOn) && target.id !== ALTAR_TARGET_ID;
    if (targetDist > DIRECT_CHASE_DIST && !def.flying && !m.home && !botNear) {
      step = this.flow.nextStep(Math.floor(m.x / TILE_SIZE), Math.floor(m.y / TILE_SIZE));
      if (step) {
        goalX = (step.tx + 0.5) * TILE_SIZE;
        goalY = (step.ty + 0.5) * TILE_SIZE;
      }
    }
    let dirX = 0;
    let dirY = 0;
    const gd = Math.hypot(goalX - m.x, goalY - m.y);
    if (gd > 0.001) {
      dirX = (goalX - m.x) / gd;
      dirY = (goalY - m.y) / gd;
    }
    this.move(m, dirX, dirY, dt, now, targets, !def.flying, step);
  }

  /**
   * 이동 + 몬스터끼리 밀어내기 + 플레이어와 겹치지 않기.
   * attackBlocking: 길이 건물로 막혔으면 그 건물을 공격
   */
  private move(
    m: MonsterRuntime,
    dirX: number,
    dirY: number,
    dt: number,
    now: number,
    targets: { id: string; p: Player }[],
    attackBlocking = true,
    step: ReturnType<FlowField["nextStep"]> = null,
    speedOverride?: number,
  ): number {
    const { def } = m;
    // 46단계: 제자리에서 때리는 몬스터(밤에 절반쯤)는 밀어내기·충돌을 3틱에 한 번만 (자리는 거의 그대로라서)
    if (dirX === 0 && dirY === 0 && !def.boss) {
      m.farPhase ??= Math.floor(Math.random() * 12);
      if ((this.tickNo + m.farPhase) % STILL_EVERY !== 0) return 1;
    }
    prof.start("mon.move.sep");
    let sepX = 0;
    let sepY = 0;
    const team = m.rival?.team;
    // 46단계: 콜백 함수를 만들지 않고 재사용 배열로 (몬스터 300마리 × 틱마다 → 가비지 줄이기)
    const near = this.sepBuf;
    const nn = this.grid.queryInto(m.x, m.y, def.radius + 34, near);
    const weightMe = def.boss ? 0 : -1;
    let crowd = 0;
    let crowdX = 0;
    let crowdY = 0;
    for (let k = 0; k < nn; k++) {
      const o = near[k];
      near[k] = undefined as unknown as MonsterRuntime;
      // 51단계: 겹친 이웃은 SEP_MAX 마리까지만 셈 (나머지는 버퍼만 비움)
      if (crowd >= SEP_MAX) continue;
      if (o === m || o.burrow) continue;
      // 24단계: 자기 마을 문·함정 (칸 충돌로 막힐 건 이미 막힘) 에는 밀리지 않음
      if (team && o.def.structure && o.rival?.team === team) continue;
      const dx = m.x - o.x;
      const dy = m.y - o.y;
      const min = def.radius + o.def.radius;
      if (dx >= min || dx <= -min || dy >= min || dy <= -min) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= min) continue;
      crowd++;
      crowdX += o.x;
      crowdY += o.y;
      // 보스는 졸개에게 밀리지 않는다
      const weight = weightMe === 0 ? 0 : o.def.boss ? 1 : 0.5;
      if (d < 0.001) {
        sepX += Math.random() - 0.5;
        sepY += Math.random() - 0.5;
      } else {
        const push = ((min - d) / d) * weight;
        sepX += dx * push;
        sepY += dy * push;
      }
    }
    m.crowd = crowd;
    const speed = (speedOverride ?? def.speed) * (now < m.slowUntil ? m.slowMul : 1);
    // 51단계: 너무 많이 겹쳤으면 (한 점에 쌓임) 가려던 방향의 옆으로 살짝 퍼짐 — 무리 가운데에서 멀어지는 쪽
    if (crowd >= SPREAD_N && !def.boss && !def.structure && weightMe !== 0) {
      const cx = m.x - crowdX / crowd;
      const cy = m.y - crowdY / crowd;
      let sx = -dirY;
      let sy = dirX;
      if (sx === 0 && sy === 0) {
        sx = cx;
        sy = cy;
      } else {
        m.spreadSide ??= Math.random() < 0.5 ? -1 : 1;
        // 무리 가운데 반대쪽 옆으로 (가운데에 딱 있으면 몬스터마다 정해 둔 쪽)
        const side = Math.abs(sx * cx + sy * cy) > 0.5 ? Math.sign(sx * cx + sy * cy) : m.spreadSide;
        sx *= side;
        sy *= side;
      }
      const sl = Math.hypot(sx, sy);
      if (sl > 0.001) {
        const k = (speed * SPREAD_SPEED * dt) / sl;
        sepX += sx * k;
        sepY += sy * k;
      }
    }

    prof.stop("mon.move.sep");
    prof.start("mon.move.col");
    const want = speed * dt;
    const startX = m.x + sepX;
    const startY = m.y + sepY;
    const world = this.worldFor(m);
    const p = moveCircle(startX, startY, dirX * want, dirY * want, def.radius, world);
    prof.stop("mon.move.col");

    // 플레이어를 밀지는 않고, 몬스터만 비켜선다 (플레이어 예측과 어긋나지 않게)
    for (const t of targets) {
      const dx = p.x - t.p.x;
      const dy = p.y - t.p.y;
      const d = Math.hypot(dx, dy);
      const min = def.radius + PLAYER_RADIUS;
      if (d < min && d > 0.001) {
        p.x += (dx / d) * (min - d);
        p.y += (dy / d) * (min - d);
      }
    }
    m.x = Math.max(def.radius, Math.min(this.mapPx - def.radius, p.x));
    m.y = Math.max(def.radius, Math.min(this.mapPx - def.radius, p.y));
    this.syncPosition(m);

    // ── 길이 건물로 막혔으면 건물 공격 ──
    if (want <= 0 || (dirX === 0 && dirY === 0)) {
      m.stuckN = 0;
      return 1;
    }
    const progress = (p.x - startX) * dirX + (p.y - startY) * dirY;
    // 51단계: 몰려서 앞으로 못 나아감 (밀어내기 포함 실제 움직임이 가려던 거리의 1/4 미만)
    const real = (m.x - (startX - sepX)) * dirX + (m.y - (startY - sepY)) * dirY;
    m.stuckN = real < want * 0.25 ? Math.min(10, (m.stuckN ?? 0) + 1) : 0;
    if (!attackBlocking) return progress / want;
    let buildingId: string | undefined;
    let btx = 0;
    let bty = 0;
    if (step?.building) {
      btx = step.tx;
      bty = step.ty;
      buildingId = this.ctx.buildingIdAt(btx, bty);
    } else if (progress < want * 0.3) {
      // 막혀서 못 가는 중: 앞에 건물이 있으면 그걸 부순다
      btx = Math.floor((m.x + dirX * (def.radius + 8)) / TILE_SIZE);
      bty = Math.floor((m.y + dirY * (def.radius + 8)) / TILE_SIZE);
      buildingId = this.ctx.buildingIdAt(btx, bty);
    }
    if (buildingId && distanceToTile(m.x, m.y, btx, bty) <= def.radius + MONSTER_REACH) {
      if (now - m.lastAttackAt >= def.attackCooldownMs) {
        m.lastAttackAt = now;
        this.ctx.damageBuilding(buildingId, def.buildingDamage, m.id);
        this.emitAttack(m, (btx + 0.5) * TILE_SIZE, (bty + 0.5) * TILE_SIZE);
      }
      return 1; // 막혔지만 부수는 중
    }
    return progress / want;
  }

  /** 46단계: 원거리 몬스터의 시야 검사 (선 위 칸 수십 개)를 틱마다 하지 않고 0.15초 동안 기억 */
  private losCached(m: MonsterRuntime, x: number, y: number, now: number) {
    if (m.losAt !== undefined && now < m.losAt) return !!m.losOk;
    m.losOk = this.lineOfSight(m.x, m.y, x, y);
    m.losAt = now + 150;
    return m.losOk;
  }

  /** 두 점 사이에 몬스터를 막는 건물이 없는지 (원거리 공격 가능 여부) */
  private lineOfSight(x1: number, y1: number, x2: number, y2: number) {
    // 투사체와 같은 직선 위의 점들 (투사체는 PROJECTILE_STEP 마다 검사하므로 그 절반 간격) → 벽 모서리를 스치는 경우도 놓치지 않음
    const d = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / d;
    const uy = (y2 - y1) / d;
    for (let s = PROJECTILE_STEP / 2; s < d; s += PROJECTILE_STEP / 2) {
      if (this.ctx.world.isSolidTile(Math.floor((x1 + ux * s) / TILE_SIZE), Math.floor((y1 + uy * s) / TILE_SIZE), "monster")) return false;
    }
    return true;
  }

  // ───────────────────────── 투사체 ─────────────────────────

  private fireProjectile(x: number, y: number, dx: number, dy: number, speed: number, range: number, damage: number, kind: ProjectileEvent["kind"], chillMs?: number, pass = false) {
    const d = Math.hypot(dx, dy) || 1;
    const vx = (dx / d) * speed;
    const vy = (dy / d) * speed;
    const p = this.freeProjectiles.pop() ?? ({} as Projectile);
    Object.assign(p, { id: this.nextProjectileId++, x, y, vx, vy, left: range, damage, chillMs, pass, missed: undefined });
    this.projectiles.push(p);
    const e: ProjectileEvent = {
      id: p.id,
      x1: Math.round(x),
      y1: Math.round(y),
      x2: Math.round(x + (dx / d) * range),
      y2: Math.round(y + (dy / d) * range),
      speed,
      kind,
    };
    this.shotQueue.push(e);
  }

  private updateProjectiles(dt: number, _now: number) {
    if (this.projectiles.length === 0) return;
    const alive: { id: string; p: Player }[] = [];
    this.ctx.state.players.forEach((p, id) => {
      if (!p.dead) alive.push({ id, p });
    });
    // 36단계: 화살·투사체가 도우미 봇에도 맞음 (예전엔 사람만)
    if (this.ctx.extraTargets) for (const t of this.ctx.extraTargets()) alive.push(t as { id: string; p: Player });
    // 25단계: 새 배열을 만들지 않고 제자리에서 (끝난 것은 돌려 쓰기)
    const step = (pr: Projectile): boolean => {
      const speed = Math.hypot(pr.vx, pr.vy);
      let dist = Math.min(pr.left, speed * dt);
      pr.left -= dist;
      // 빠르게 날아도 사이에 있는 플레이어/벽을 건너뛰지 않게 잘게 나눠서
      while (dist > 0) {
        const s = Math.min(PROJECTILE_STEP, dist);
        dist -= s;
        pr.x += (pr.vx / speed) * s;
        pr.y += (pr.vy / speed) * s;
        if (pr.x < 0 || pr.y < 0 || pr.x > this.mapPx || pr.y > this.mapPx) return false;
        for (const t of alive) {
          if (Math.hypot(t.p.x - pr.x, t.p.y - pr.y) <= PROJECTILE_HIT) {
            if (pr.missed === t.id) continue;
            if (this.ctx.deflectShot?.(t.id)) {
              pr.missed = t.id;
              continue;
            }
            this.ctx.damagePlayer(t.id, pr.damage);
            if (pr.chillMs) this.ctx.chillPlayer(t.id, pr.chillMs);
            this.endProjectile(pr);
            return false;
          }
        }
        // 55단계: 제단에도 맞음
        if (this.altarOn && Math.abs(this.altar.p.x - pr.x) <= ALTAR_HP.radius + 5 && Math.abs(this.altar.p.y - pr.y) <= ALTAR_HP.radius + 5) {
          this.ctx.damagePlayer(ALTAR_TARGET_ID, pr.damage);
          this.endProjectile(pr);
          return false;
        }
        if (!pr.pass && this.ctx.world.isSolidTile(Math.floor(pr.x / TILE_SIZE), Math.floor(pr.y / TILE_SIZE), "monster")) {
          this.endProjectile(pr);
          return false;
        }
      }
      return pr.left > 0;
    };
    let w = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i];
      if (step(pr)) this.projectiles[w++] = pr;
      else if (this.freeProjectiles.length < 200) this.freeProjectiles.push(pr);
    }
    this.projectiles.length = w;
  }

  private endProjectile(pr: Projectile) {
    const e: ProjectileEndEvent = { id: pr.id, x: Math.round(pr.x), y: Math.round(pr.y) };
    this.ctx.broadcast("projectileEnd", e);
  }

  // ───────────────────────── 보스 ─────────────────────────

  private thinkBoss(m: MonsterRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const boss = m.boss!;
    // 62단계: 수호자 고유 기믹 (둥지 수호자 · 운영자가 부른 수호자 모두)
    if (isGuardianKind(m.kind)) {
      if (!boss.gim) this.initGimmick(m, boss, now);
      this.updateGimmick(m, boss, now);
    }
    const { target, dist } = this.nearestTarget(m, targets);
    // 62단계 마법사: 빛 안에 오래 있으면 그림자 걸음으로 빠져나감
    if (boss.gim?.kind === "shadow" && boss.gim.escape) {
      boss.gim.escape = false;
      const blink = boss.patterns.find((p) => p.id === "blink");
      if (blink && !boss.action && targets.length > 0) this.castPattern(m, boss, blink, target, targets, now, 1000);
    }
    // 55단계 소환형: 보호막을 걸어 준 졸개를 다 잡으면 보호막이 벗겨짐
    if (boss.guards) {
      for (const g of boss.guards) if (!this.monsters.has(g)) boss.guards.delete(g);
      if (boss.guards.size === 0) {
        boss.guards = undefined;
        m.schema.shield = false;
        this.ctx.broadcast("bossShield", { id: m.id, on: false, x: Math.round(m.x), y: Math.round(m.y) });
      }
    }

    // 45-2단계: 화남 — 같이 쓰는 두 번째 패턴 (제자리 패턴만)
    if (boss.side) {
      const main = boss.action;
      boss.action = boss.side;
      this.runBossAction(m, boss, targets, dt, now);
      boss.side = boss.action;
      boss.action = main;
    }
    if (boss.action) {
      this.runBossAction(m, boss, targets, dt, now);
      return;
    }
    if (now >= boss.nextPatternAt && dist <= (boss.def.engage ?? BOSS_ENGAGE_DIST)) {
      this.startPattern(m, boss, target, targets, now);
      if (boss.action) return;
    }
    // 패턴 사이에는 일반 몬스터처럼 쫓아가서 때림
    this.think(m, targets, dt, now);
  }

  private startPattern(m: MonsterRuntime, boss: BossRuntime, target: { id: string; p: Player }, targets: { id: string; p: Player }[], now: number) {
    // 같은 패턴이 연달아 나오지 않게
    // 45-2단계: 둥지에 졸개가 이미 기본 수만큼 있으면 부르기 대신 다른 기술 (간격이 짧아져 졸개만 쌓이지 않게)
    let crowd = false;
    if (m.home) {
      let n = 0;
      this.monsters.forEach((o) => o.home?.nest === m.home!.nest && !o.boss && n++);
      crowd = n >= NEST.minionCount;
    }
    // 55단계: 보호막 졸개가 아직 살아 있으면 또 부르지 않음
    const choices = boss.patterns.filter((p) => p.name !== boss.lastPattern && !(crowd && p.id === "summon") && !(p.id === "summon" && p.shield && boss.guards));
    const p = choices[Math.floor(Math.random() * choices.length)] ?? boss.patterns[0];
    boss.lastPattern = p.name;
    const lo = boss.def.patternEveryMs[0] * boss.everyMul;
    const hi = boss.def.patternEveryMs[1] * boss.everyMul;
    boss.nextPatternAt = now + lo + Math.random() * (hi - lo);
    this.castPattern(m, boss, p, target, targets, now, lo);
    // 45-2단계 화남: 다른 제자리 패턴 하나를 같이 (돌진·순간이동·소환은 빼고)
    if (boss.mix > 0 && !boss.side && Math.random() < boss.mix) {
      const others = boss.patterns.filter((q) => q.name !== p.name && q.id !== "charge" && q.id !== "blink" && q.id !== "summon" && q.id !== "dive" && q.id !== "clones");
      const q = others[Math.floor(Math.random() * others.length)];
      if (q) {
        const main = boss.action;
        boss.action = undefined;
        this.castPattern(m, boss, q, target, targets, now, lo);
        boss.side = boss.action;
        boss.action = main;
        this.mixCount++;
      }
    }
  }

  /** 62단계: 수호자가 건물을 노릴 때 패턴 대상 (재사용) · 건물을 노린 틱 수 (테스트) */
  private bFake: { id: string; p: Player } = { id: "bld", p: { x: 0, y: 0 } as unknown as Player };
  buildingHits = 0;
  /** 45-2단계: 화남으로 섞어 쓴 횟수 (테스트) */
  mixCount = 0;

  private castPattern(m: MonsterRuntime, boss: BossRuntime, p: Pattern, target: { id: string; p: Player }, targets: { id: string; p: Player }[], now: number, lo: number) {
    const cast: BossCastEvent = { id: m.id, pattern: p.id, name: p.name, x: Math.round(m.x), y: Math.round(m.y), fx: p.fx };

    switch (p.id) {
      case "slam":
        boss.action = { type: "slam", p, at: now + p.delayMs, x: m.x, y: m.y };
        Object.assign(cast, { radius: p.radius, delayMs: p.delayMs });
        break;
      case "boulders": {
        const spots: { x: number; y: number }[] = [];
        const near = targets.filter((t) => Math.hypot(t.p.x - m.x, t.p.y - m.y) <= p.range);
        for (let i = 0; i < p.count; i++) {
          const t = near.length > 0 ? near[i % near.length] : target;
          // 첫 바퀴는 발밑, 그다음은 주변에 흩뿌림
          const spread = i < near.length ? 0 : 60 + Math.random() * 60;
          const a = Math.random() * Math.PI * 2;
          spots.push({ x: Math.round(t.p.x + Math.cos(a) * spread), y: Math.round(t.p.y + Math.sin(a) * spread) });
        }
        boss.action = { type: "boulders", p, at: now + p.delayMs, spots };
        Object.assign(cast, { radius: p.radius, delayMs: p.delayMs, spots });
        break;
      }
      case "charge": {
        const d = Math.hypot(target.p.x - m.x, target.p.y - m.y) || 1;
        const dx = (target.p.x - m.x) / d;
        const dy = (target.p.y - m.y) / d;
        boss.action = { type: "charge", p, dashAt: now + p.windupMs, until: now + p.windupMs + p.durationMs, dx, dy, hit: new Set() };
        Object.assign(cast, {
          delayMs: p.windupMs,
          dx: Math.round(dx * 100) / 100,
          dy: Math.round(dy * 100) / 100,
          length: Math.round((p.speed * p.durationMs) / 1000),
          radius: m.def.radius,
        });
        break;
      }
      case "barrage":
        boss.action = { type: "barrage", p, nextAt: now + BOSS_WARN.barrageMs, wavesLeft: p.waves, gapAt: Math.random() * Math.PI * 2 };
        Object.assign(cast, { delayMs: BOSS_WARN.barrageMs, count: p.count, gap: p.gap, angle: Math.round(((boss.action as { gapAt: number }).gapAt) * 100) / 100 });
        break;
      case "fan": {
        // 55단계 부채꼴: 가까운 대상(제단 포함) 쪽으로
        const d = Math.hypot(target.p.x - m.x, target.p.y - m.y) || 1;
        const dx = (target.p.x - m.x) / d;
        const dy = (target.p.y - m.y) / d;
        boss.action = { type: "fan", p, nextAt: now + BOSS_WARN.barrageMs, wavesLeft: p.waves, dx, dy };
        Object.assign(cast, { delayMs: BOSS_WARN.barrageMs, dx: Math.round(dx * 100) / 100, dy: Math.round(dy * 100) / 100, length: p.range, spread: p.spread, count: p.count });
        break;
      }
      case "zones": {
        // 55단계 장판: 보스 둘레 바닥 전체 — 안전지대(서로 떨어진 자리) 몇 곳만 무사
        const safe: { x: number; y: number }[] = [];
        const base = Math.random() * Math.PI * 2;
        for (let i = 0; i < p.safe; i++) {
          const a = base + (i / p.safe) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
          const r = p.radius * (0.45 + Math.random() * 0.3);
          safe.push({ x: Math.round(m.x + Math.cos(a) * r), y: Math.round(m.y + Math.sin(a) * r) });
        }
        boss.action = { type: "zones", p, at: now + p.delayMs, x: m.x, y: m.y, safe };
        Object.assign(cast, { radius: p.radius, delayMs: p.delayMs, spots: safe, safeRadius: p.safeRadius });
        break;
      }
      case "summon": {
        // 둥지 수호자가 부른 졸개는 둥지를 지킴 (너무 많아지지 않게 둥지당 최대 수까지)
        let room = p.count;
        if (m.home) {
          let n = 0;
          this.monsters.forEach((o) => o.home?.nest === m.home!.nest && !o.boss && n++);
          room = Math.max(0, Math.min(p.count, NEST.minionCount * 2 - n));
        }
        for (let i = 0; i < room; i++) {
          const a = (i / p.count) * Math.PI * 2 + Math.random() * 0.5;
          const d = m.def.radius + 40 + Math.random() * 30;
          const kind = p.kinds ? p.kinds[i % p.kinds.length] : p.kind;
          const hp = m.home ? Math.round(MONSTERS[kind].hp * NEST.minionHpMul * (p.elite ? ELITE.hpMul : 1)) : this.scaledHp(kind, !!p.elite);
          const id = this.spawn({ kind, hp: Math.min(65000, hp), elite: p.elite }, { x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d });
          const s = this.monsters.get(id)!;
          if (s.burrow) {
            s.burrow = undefined;
            s.schema.burrowed = false;
          }
          if (m.home) this.makeHome(s, m.home.nest, NEST.minionAggro, NEST.leashRadius - 40);
          // 55단계 소환형: 이 졸개들이 살아 있는 동안 보스에 보호막
          if (p.shield) (boss.guards ??= new Set()).add(id);
        }
        if (p.shield && boss.guards && boss.guards.size > 0) {
          m.schema.shield = true;
          this.ctx.broadcast("bossShield", { id: m.id, on: true, x: Math.round(m.x), y: Math.round(m.y), n: boss.guards.size });
        }
        boss.nextPatternAt = now + lo;
        break;
      }
      case "puddles": {
        // 범위 안 플레이어 발밑 + 주변에 흩뿌림
        const near = targets.filter((t) => Math.hypot(t.p.x - m.x, t.p.y - m.y) <= p.range);
        const spots: { x: number; y: number }[] = near.map((t) => ({ x: Math.round(t.p.x), y: Math.round(t.p.y) }));
        for (let i = 0; i < p.extra; i++) {
          const t = near.length > 0 ? near[i % near.length].p : target.p;
          const a = Math.random() * Math.PI * 2;
          const d = 70 + Math.random() * 110;
          spots.push({ x: Math.round(t.x + Math.cos(a) * d), y: Math.round(t.y + Math.sin(a) * d) });
        }
        const at = now + p.delayMs;
        for (const sp of spots) {
          this.puddles.push({ x: sp.x, y: sp.y, radius: p.radius, dps: p.dps, at, until: at + p.durationMs, tick: this.guardianTick(m) });
          const e: PoisonEvent = { x1: Math.round(m.x), y1: Math.round(m.y), x: sp.x, y: sp.y, radius: p.radius, delayMs: p.delayMs, durationMs: p.durationMs };
          this.ctx.broadcast("poison", e);
        }
        Object.assign(cast, { radius: p.radius, delayMs: p.delayMs, spots });
        break;
      }
      case "spiral":
        boss.action = { type: "spiral", p, nextAt: now + BOSS_WARN.barrageMs, wavesLeft: p.waves, angle: Math.random() * Math.PI * 2 };
        Object.assign(cast, { delayMs: BOSS_WARN.barrageMs });
        break;
      case "nova": {
        boss.action = { type: "nova", p, x: m.x, y: m.y, at: now + p.delayMs, ring: 0 };
        const rings: number[] = [];
        for (let i = 1; i <= p.rings; i++) rings.push(i * p.gap);
        Object.assign(cast, { delayMs: p.delayMs, rings, width: p.width, stepMs: p.stepMs });
        break;
      }
      // ── 62단계 수호자 전용 ──
      case "dive": {
        // 하늘로 날아올라(맞지 않음) 대상 자리에 내려꽂힘 — 둥지 구역 밖으로는 안 나감
        let x = target.p.x;
        let y = target.p.y;
        if (m.home && m.home.nest >= 0) {
          const d = Math.hypot(x - m.home.x, y - m.home.y);
          const lim = Math.max(0, m.home.leash - m.def.radius - 10);
          if (d > lim) {
            x = m.home.x + ((x - m.home.x) / d) * lim;
            y = m.home.y + ((y - m.home.y) / d) * lim;
          }
        }
        const pos = moveCircle(x, y, 0, 0, m.def.radius, this.bossWorld);
        boss.action = { type: "dive", p, at: now + p.delayMs, x: pos.x, y: pos.y };
        m.schema.air = true;
        Object.assign(cast, { radius: p.radius, delayMs: p.delayMs, spots: [{ x: Math.round(pos.x), y: Math.round(pos.y) }], ring: p.ringRadius });
        break;
      }
      case "icefloor": {
        // 플레이어 발밑 + 주변에 미끄러운 얼음판 (피해 없음)
        const near = targets.filter((t) => Math.hypot(t.p.x - m.x, t.p.y - m.y) <= p.range);
        const spots: { x: number; y: number }[] = near.map((t) => ({ x: Math.round(t.p.x), y: Math.round(t.p.y) }));
        for (let i = 0; i < p.extra; i++) {
          const t = near.length > 0 ? near[i % near.length].p : target.p;
          const a = Math.random() * Math.PI * 2;
          const d = 90 + Math.random() * 120;
          spots.push({ x: Math.round(t.x + Math.cos(a) * d), y: Math.round(t.y + Math.sin(a) * d) });
        }
        const at = now + p.delayMs;
        for (const sp of spots) {
          this.puddles.push({ x: sp.x, y: sp.y, radius: p.radius, dps: 0, at, until: at + p.durationMs, kind: "ice" });
          const e: PoisonEvent = { x1: Math.round(m.x), y1: Math.round(m.y), x: sp.x, y: sp.y, radius: p.radius, delayMs: p.delayMs, durationMs: p.durationMs, kind: "ice" };
          this.ctx.broadcast("poison", e);
        }
        Object.assign(cast, { radius: p.radius, delayMs: p.delayMs, spots });
        break;
      }
      case "vines": {
        // 보스에서 여러 갈래 직선 — 첫 갈래는 대상 쪽
        const base = Math.atan2(target.p.y - m.y, target.p.x - m.x);
        const lines: { x1: number; y1: number; x2: number; y2: number }[] = [];
        for (let i = 0; i < p.count; i++) {
          const a = base + (i / p.count) * Math.PI * 2;
          lines.push({ x1: Math.round(m.x), y1: Math.round(m.y), x2: Math.round(m.x + Math.cos(a) * p.length), y2: Math.round(m.y + Math.sin(a) * p.length) });
        }
        boss.action = { type: "vines", p, at: now + p.delayMs, lines };
        Object.assign(cast, { delayMs: p.delayMs, lines, width: p.width });
        break;
      }
      case "clones": {
        // 똑같이 생긴 가짜 count 개와 자리를 섞음 (진짜만 그림자)
        const g = boss.gim?.kind === "venom" ? boss.gim : undefined;
        if (!g) break;
        this.popClones(g);
        const n = p.count + 1;
        const base = Math.random() * Math.PI * 2;
        const spots: { x: number; y: number }[] = [];
        for (let i = 0; i < n; i++) {
          const a = base + (i / n) * Math.PI * 2;
          let x = m.x + Math.cos(a) * p.distance;
          let y = m.y + Math.sin(a) * p.distance;
          if (m.home && m.home.nest >= 0) {
            const d = Math.hypot(x - m.home.x, y - m.home.y);
            const lim = Math.max(0, m.home.leash - m.def.radius - 10);
            if (d > lim) {
              x = m.home.x + ((x - m.home.x) / d) * lim;
              y = m.home.y + ((y - m.home.y) / d) * lim;
            }
          }
          const q = moveCircle(x, y, 0, 0, m.def.radius, this.bossWorld);
          spots.push({ x: Math.round(q.x), y: Math.round(q.y) });
        }
        const real = Math.floor(Math.random() * n);
        for (let i = 0; i < n; i++) {
          if (i === real) continue;
          const id = this.spawn({ kind: "venom_clone", hp: 1 }, spots[i]);
          const c = this.monsters.get(id)!;
          c.gimOf = m.id;
          c.zone = m.zone;
          c.persistent = m.persistent;
          c.schema.hp = m.schema.hp;
          c.schema.maxHp = m.schema.maxHp;
          c.schema.nest = m.schema.nest;
          c.schema.phase = m.schema.phase;
          g.clones.add(id);
        }
        m.x = spots[real].x;
        m.y = spots[real].y;
        this.syncPosition(m);
        boss.action = { type: "clones", p, until: now + p.durationMs, nextAt: now + 1500 };
        Object.assign(cast, { spots, radius: m.def.radius, delayMs: p.durationMs });
        break;
      }
      case "blink": {
        // 가장 멀리 있는 플레이어 근처로 (뒤에 숨은 사람도 노림)
        let far = target;
        let farDist = -1;
        for (const t of targets) {
          const d = Math.hypot(t.p.x - m.x, t.p.y - m.y);
          if (d > farDist) {
            farDist = d;
            far = t;
          }
        }
        const a = Math.random() * Math.PI * 2;
        const pos = moveCircle(far.p.x + Math.cos(a) * p.distance, far.p.y + Math.sin(a) * p.distance, 0, 0, m.def.radius, this.bossWorld);
        Object.assign(cast, { spots: [{ x: Math.round(pos.x), y: Math.round(pos.y) }] });
        m.x = pos.x;
        m.y = pos.y;
        this.syncPosition(m);
        boss.nextPatternAt = now + 1200; // 순간이동 직후 바로 다음 패턴
        break;
      }
    }
    this.ctx.broadcast("bossCast", cast);
  }

  private runBossAction(m: MonsterRuntime, boss: BossRuntime, targets: { id: string; p: Player }[], dt: number, now: number) {
    const a = boss.action!;
    switch (a.type) {
      // ── 62단계 수호자 전용 ──
      case "dive": {
        if (now < a.at) return;
        m.x = a.x;
        m.y = a.y;
        this.syncPosition(m);
        m.schema.air = false;
        this.blast(a.x, a.y, a.p.radius, a.p.damage, "fire", targets, a.p.buildingDamage, true);
        // 내려앉은 자리 둘레에 불 고리
        const until = now + a.p.ringMs;
        for (let i = 0; i < a.p.ringCount; i++) {
          const ang = (i / a.p.ringCount) * Math.PI * 2;
          const x = Math.round(a.x + Math.cos(ang) * a.p.ringRadius);
          const y = Math.round(a.y + Math.sin(ang) * a.p.ringRadius);
          this.puddles.push({ x, y, radius: a.p.ringPuddle, dps: a.p.ringDps, at: now, until, kind: "fire", tick: this.guardianTick(m) });
          const e: PoisonEvent = { x1: Math.round(a.x), y1: Math.round(a.y), x, y, radius: a.p.ringPuddle, delayMs: 0, durationMs: a.p.ringMs, kind: "fire" };
          this.ctx.broadcast("poison", e);
        }
        boss.action = undefined;
        return;
      }
      case "vines": {
        if (now < a.at) return;
        const w = a.p.width / 2 + PLAYER_RADIUS * 0.5;
        for (const t of targets) {
          const hit = a.lines.some((l) => segDist(t.p.x, t.p.y, l.x1, l.y1, l.x2, l.y2) <= w);
          if (!hit) continue;
          this.ctx.damagePlayer(t.id, a.p.damage);
          if (!t.id.startsWith("bot:") && t.id !== ALTAR_TARGET_ID) this.ctx.chillPlayer(t.id, a.p.rootMs);
        }
        this.ctx.broadcast("vineLash", { id: m.id, lines: a.lines, width: a.p.width });
        boss.action = undefined;
        return;
      }
      case "clones": {
        const g = boss.gim?.kind === "venom" ? boss.gim : undefined;
        if (!g || g.clones.size === 0 || now >= a.until) {
          if (g) this.popClones(g);
          boss.action = undefined;
          return;
        }
        // 숨어 있는 동안: 꽃 하나(진짜일 수도 · 가짜일 수도)가 가까운 사람 발밑에 작은 독
        if (now >= a.nextAt && targets.length > 0) {
          a.nextAt = now + 1700;
          const ids = [m.id, ...g.clones];
          const src = this.monsters.get(ids[Math.floor(Math.random() * ids.length)]) ?? m;
          const t = targets[Math.floor(Math.random() * targets.length)];
          if (Math.hypot(t.p.x - src.x, t.p.y - src.y) <= 600) {
            const r = Math.round(a.p.puddleRadius * 0.8);
            this.puddles.push({ x: t.p.x, y: t.p.y, radius: r, dps: a.p.puddleDps, at: now + 800, until: now + 800 + a.p.puddleMs, kind: "venom", tick: this.guardianTick(m) });
            const e: PoisonEvent = { x1: Math.round(src.x), y1: Math.round(src.y), x: Math.round(t.p.x), y: Math.round(t.p.y), radius: r, delayMs: 800, durationMs: a.p.puddleMs };
            this.ctx.broadcast("poison", e);
          }
        }
        return;
      }
      case "slam":
        if (now < a.at) return;
        this.blast(a.x, a.y, a.p.radius, a.p.damage, a.p.fx ?? "slam", targets, a.p.buildingDamage, false, a.p.chillMs);
        boss.action = undefined;
        return;
      case "boulders":
        if (now < a.at) return;
        for (const s of a.spots) this.blast(s.x, s.y, a.p.radius, a.p.damage, a.p.fx ?? "boulder", targets, 0, false, a.p.chillMs);
        boss.action = undefined;
        return;
      case "spiral": {
        if (now < a.nextAt) return;
        for (let i = 0; i < a.p.arms; i++) {
          const ang = a.angle + (i / a.p.arms) * Math.PI * 2;
          this.fireProjectile(m.x, m.y, Math.cos(ang), Math.sin(ang), a.p.speed, a.p.range, a.p.damage, a.p.fx ?? "orb", a.p.chillMs);
        }
        a.angle += a.p.turn;
        a.wavesLeft--;
        a.nextAt = now + a.p.intervalMs;
        if (a.wavesLeft <= 0) boss.action = undefined;
        return;
      }
      case "nova": {
        if (now < a.at) return;
        const r = (a.ring + 1) * a.p.gap;
        this.blast(a.x, a.y, r + a.p.width / 2, a.p.damage, a.p.fx ?? "slam", targets, 0, false, a.p.chillMs, Math.max(0, r - a.p.width / 2));
        a.ring++;
        a.at = now + a.p.stepMs;
        if (a.ring >= a.p.rings) boss.action = undefined;
        return;
      }
      case "fan": {
        if (now < a.nextAt) return;
        const n = Math.max(1, a.p.count);
        const spread = (a.p.spread * Math.PI) / 180;
        const base = Math.atan2(a.dy, a.dx);
        // 번갈아 반 칸씩 엇갈려 쏨 → 탄 사이 틈이 자리를 바꿈
        const half = a.wavesLeft % 2 === 0 ? 0.5 : 0;
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0.5 : (i + half) / (n - 1 + (half ? 1 : 0));
          const ang = base - spread / 2 + spread * Math.min(1, t);
          this.fireProjectile(m.x, m.y, Math.cos(ang), Math.sin(ang), a.p.speed, a.p.range, a.p.damage, a.p.fx ?? "orb", a.p.chillMs);
        }
        a.wavesLeft--;
        a.nextAt = now + a.p.intervalMs;
        if (a.wavesLeft <= 0) boss.action = undefined;
        return;
      }
      case "zones": {
        if (now < a.at) return;
        // 안전지대 밖이면서 장판 안인 대상만 피해
        const inSafe = (x: number, y: number, r: number) => a.safe.some((sp) => Math.hypot(x - sp.x, y - sp.y) <= a.p.safeRadius - r);
        for (const t of targets) {
          if (Math.hypot(t.p.x - a.x, t.p.y - a.y) > a.p.radius + PLAYER_RADIUS * 0.5) continue;
          if (inSafe(t.p.x, t.p.y, PLAYER_RADIUS * 0.5)) continue;
          this.ctx.damagePlayer(t.id, a.p.damage);
          if (a.p.chillMs) this.ctx.chillPlayer(t.id, a.p.chillMs);
        }
        if (this.altarOn && Math.hypot(this.altar.p.x - a.x, this.altar.p.y - a.y) <= a.p.radius + ALTAR_HP.radius && !inSafe(this.altar.p.x, this.altar.p.y, 0)) {
          this.ctx.damagePlayer(ALTAR_TARGET_ID, a.p.damage);
        }
        const e: BlastEvent = { x: Math.round(a.x), y: Math.round(a.y), radius: a.p.radius, kind: a.p.fx ?? "venom" };
        this.ctx.broadcast("blast", e);
        boss.action = undefined;
        return;
      }
      case "barrage": {
        if (now < a.nextAt) return;
        const n = a.p.count;
        const offset = a.wavesLeft % 2 === 0 ? 0 : Math.PI / n;
        // 55단계 gap: gapAt 방향 둘레 탄을 비워서 빠져나갈 틈
        const gapN = a.p.gap ?? 0;
        for (let i = 0; i < n; i++) {
          const ang = offset + (i / n) * Math.PI * 2;
          if (gapN > 0) {
            let diff = Math.abs(((ang - a.gapAt + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
            diff = Math.min(diff, Math.PI * 2 - diff);
            if (diff <= (gapN / 2 / n) * Math.PI * 2) continue;
          }
          this.fireProjectile(m.x, m.y, Math.cos(ang), Math.sin(ang), a.p.speed, a.p.range, a.p.damage, a.p.fx ?? "orb", a.p.chillMs);
        }
        a.wavesLeft--;
        a.nextAt = now + 650;
        if (a.wavesLeft <= 0) boss.action = undefined;
        return;
      }
      case "charge": {
        if (now < a.dashAt) return; // 준비 동작 (멈춰 있음)
        if (now >= a.until) {
          boss.action = undefined;
          return;
        }
        const want = a.p.speed * dt;
        const p = moveCircle(m.x, m.y, a.dx * want, a.dy * want, m.def.radius, this.bossWorld);
        const progress = (p.x - m.x) * a.dx + (p.y - m.y) * a.dy;
        m.x = p.x;
        m.y = p.y;
        this.syncPosition(m);
        for (const t of targets) {
          if (a.hit.has(t.id)) continue;
          if (Math.hypot(t.p.x - m.x, t.p.y - m.y) <= m.def.radius + PLAYER_RADIUS + 4) {
            a.hit.add(t.id);
            this.ctx.damagePlayer(t.id, a.p.damage);
            if (a.p.chillMs) this.ctx.chillPlayer(t.id, a.p.chillMs);
          }
        }
        // 55단계 돌진형: 둥지 구역 끝도 벽처럼 (더 나가지 않고 부딪힘)
        const leash = m.home && m.home.nest >= 0 ? Math.hypot(m.x - m.home.x, m.y - m.home.y) >= m.home.leash : false;
        // 벽에 부딪힘: 그 벽에 큰 피해를 주고 멈춤
        if (progress < want * 0.3 || leash) {
          const btx = Math.floor((m.x + a.dx * (m.def.radius + 8)) / TILE_SIZE);
          const bty = Math.floor((m.y + a.dy * (m.def.radius + 8)) / TILE_SIZE);
          const id = this.ctx.buildingIdAt(btx, bty);
          if (id) this.ctx.damageBuilding(id, a.p.buildingDamage);
          const e: BlastEvent = { x: Math.round(m.x + a.dx * m.def.radius), y: Math.round(m.y + a.dy * m.def.radius), radius: 40, kind: a.p.fx ?? "slam" };
          this.ctx.broadcast("blast", e);
          boss.action = undefined;
          // 55단계: 벽에 부딪혀 잠깐 기절 (공격 기회)
          if (a.p.stunMs) {
            m.stunUntil = Math.max(m.stunUntil, now + a.p.stunMs);
            boss.nextPatternAt = Math.max(boss.nextPatternAt, now + a.p.stunMs + 400);
            this.ctx.broadcast("bossStun", { id: m.id, ms: a.p.stunMs, x: Math.round(m.x), y: Math.round(m.y) });
            this.stunCount++;
          }
        }
        return;
      }
    }
  }

  /** 55단계: 돌진형 보스가 벽에 부딪혀 기절한 횟수 (테스트) */
  stunCount = 0;

  // ───────────────────────── 62단계: 수호자 고유 기믹 ─────────────────────────

  /** 빛 스킬로 밝아진 곳 (그림자 마법사) */
  private flashes: { x: number; y: number; r: number; until: number }[] = [];

  private gimText(m: MonsterRuntime, kind: BossGimmickEvent["kind"], text: string) {
    const e: BossGimmickEvent = { id: m.id, kind, text, x: Math.round(m.x), y: Math.round(m.y) };
    this.ctx.broadcast("bossGimmick", e);
  }

  private initGimmick(m: MonsterRuntime, boss: BossRuntime, now: number) {
    switch (m.kind) {
      case "fire_guardian": {
        const c = m.home ?? { x: m.x, y: m.y };
        boss.gim = { kind: "fire", braziers: new Set(), relightAt: 0, x: c.x, y: c.y };
        this.lightBraziers(m, boss.gim);
        break;
      }
      case "frost_guardian": {
        const shellMax = Math.max(1, Math.round(m.schema.maxHp * GUARDIAN_GIMMICK.frost.shellFrac));
        boss.gim = { kind: "frost", shell: shellMax, shellMax };
        m.schema.gim = 100;
        m.schema.face = Math.round(((Math.atan2(m.faceY, m.faceX) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 256) % 256;
        break;
      }
      case "venom_guardian":
        boss.gim = { kind: "venom", clones: new Set() };
        break;
      case "shadow_guardian":
        boss.gim = { kind: "shadow", litSince: 0, hintAt: 0 };
        m.schema.gim = this.shadowLit(m.x, m.y, now) ? 2 : 1;
        break;
    }
  }

  /** 불새 화로를 둥지 둘레에 (이미 있는 건 그대로) */
  private lightBraziers(m: MonsterRuntime, g: Extract<GuardianGim, { kind: "fire" }>) {
    const G = GUARDIAN_GIMMICK.fire;
    const hp = Math.min(65000, Math.round(MONSTERS.fire_brazier.hp * (GUARDIAN_DIFF[this.difficulty]?.hpMul ?? 1)));
    const base = Math.random() * Math.PI * 2;
    for (let i = g.braziers.size; i < G.count; i++) {
      const a = base + (i / G.count) * Math.PI * 2;
      const id = this.spawn({ kind: "fire_brazier", hp }, { x: g.x + Math.cos(a) * G.dist, y: g.y + Math.sin(a) * G.dist });
      const b = this.monsters.get(id)!;
      b.gimOf = m.id;
      b.zone = m.zone;
      // 70단계: 보스가 살아 있는 동안 화로는 낮·밤과 상관없이 남음 (아침에 사라지던 문제)
      b.persistent = m.persistent;
      b.schema.nest = m.schema.nest;
      g.braziers.add(id);
    }
    m.schema.gim = g.braziers.size;
    m.schema.shield = g.braziers.size > 0;
  }

  private updateGimmick(m: MonsterRuntime, boss: BossRuntime, now: number) {
    const g = boss.gim;
    if (!g) return;
    if (g.kind === "fire") {
      let out = false;
      for (const id of g.braziers) if (!this.monsters.has(id)) {
        g.braziers.delete(id);
        out = true;
      }
      if (out) {
        m.schema.gim = g.braziers.size;
        if (g.braziers.size === 0) {
          m.schema.shield = false;
          g.relightAt = now + GUARDIAN_GIMMICK.fire.relightMs;
          this.gimText(m, "brazierAll", "🔥 화로가 모두 꺼졌어요! 불새 보호막이 벗겨졌어요");
        } else this.gimText(m, "brazierOut", `🔥 화로 하나 꺼짐 — 남은 화로 ${g.braziers.size}개`);
      }
      if (g.braziers.size === 0 && g.relightAt > 0 && now >= g.relightAt) {
        g.relightAt = 0;
        this.lightBraziers(m, g);
        this.gimText(m, "brazierRelit", "🔥 불새가 화로에 다시 불을 붙였어요! (보호막)");
      }
    } else if (g.kind === "shadow") {
      const lit = this.shadowLit(m.x, m.y, now);
      if (lit && !g.litSince) g.litSince = now;
      if (!lit) g.litSince = 0;
      const v = lit ? 2 : 1;
      if (m.schema.gim !== v) m.schema.gim = v;
      // 빛 안에 오래 있으면 그림자 걸음으로 빠져나가려 함
      if (lit && now - g.litSince >= GUARDIAN_GIMMICK.shadow.litMoveMs && !boss.action) {
        g.litSince = now;
        g.escape = true;
      }
    } else if (g.kind === "venom") {
      for (const id of g.clones) if (!this.monsters.has(id)) g.clones.delete(id);
    }
  }

  /** 그림자 마법사가 빛 안인가 (조명 · 빛 스킬로 밝아진 곳) */
  private shadowLit(x: number, y: number, now: number): boolean {
    if (this.flashes.length > 0) {
      this.flashes = this.flashes.filter((f) => now < f.until);
      if (this.flashes.some((f) => Math.hypot(x - f.x, y - f.y) <= f.r)) return true;
    }
    return this.ctx.lightAt?.(x, y) ?? false;
  }

  /** 62단계: 플레이어가 스킬을 씀 → 둘레가 잠깐 밝아짐 (그림자 마법사가 맞음) */
  skillFlash(x: number, y: number, r = GUARDIAN_GIMMICK.shadow.flashRadius, ms = GUARDIAN_GIMMICK.shadow.flashMs) {
    const now = this.ctx.now();
    this.flashes = this.flashes.filter((f) => now < f.until);
    if (this.flashes.length >= 40) this.flashes.shift();
    this.flashes.push({ x, y, r, until: now + ms });
  }

  /** 가짜 분신 · 진짜를 들킴: 분신을 모두 없앰 */
  private popClones(g: Extract<GuardianGim, { kind: "venom" }>) {
    for (const id of g.clones) this.remove(id);
    g.clones.clear();
  }

  /** 62단계 기믹에 걸린 공격: 막혔으면 true (피해 0) */
  private gimBlock(m: MonsterRuntime, id: string, by: string, amount: number, knockX: number, knockY: number): { blocked: boolean; amount: number; gim?: MonsterHitEvent["gim"]; shellHit?: number } {
    const now = this.ctx.now();
    // 가짜 분신: 맞으면 터지며 독 웅덩이 (주인 보스의 분신 기술 숫자)
    if (m.kind === "venom_clone") {
      const owner = m.gimOf ? this.monsters.get(m.gimOf) : undefined;
      const a = owner?.boss?.action?.type === "clones" ? owner.boss.action.p : undefined;
      if (a) {
        this.puddles.push({ x: m.x, y: m.y, radius: a.puddleRadius, dps: a.puddleDps, at: now + 300, until: now + 300 + a.puddleMs, kind: "venom", tick: owner ? this.guardianTick(owner) : undefined });
        const e: PoisonEvent = { x1: Math.round(m.x), y1: Math.round(m.y), x: Math.round(m.x), y: Math.round(m.y), radius: a.puddleRadius, delayMs: 300, durationMs: a.puddleMs };
        this.ctx.broadcast("poison", e);
      }
      if (owner) this.gimText(m, "fake", "🌿 가짜예요! 그림자가 있는 진짜를 찾아요");
      if (owner?.boss?.gim?.kind === "venom") owner.boss.gim.clones.delete(id);
      this.remove(id);
      return { blocked: true, amount: 0, gim: "fake" };
    }
    const boss = m.boss;
    if (m.schema.air) return { blocked: true, amount: 0, gim: "air" };
    const g = boss?.gim;
    if (!g) return { blocked: false, amount };
    if (g.kind === "frost" && g.shell > 0) {
      // 공격 방향: 공격자 자리 → 보스 (없으면 넉백 방향). 머리(바라보는 쪽)에서 오면 그대로 맞음
      let kx = knockX;
      let ky = knockY;
      const a = this.ctx.attackerPos?.(by);
      if (a) {
        const d = Math.hypot(m.x - a.x, m.y - a.y);
        if (d > 1) {
          kx = (m.x - a.x) / d;
          ky = (m.y - a.y) / d;
        }
      }
      if ((kx !== 0 || ky !== 0) && -(kx * m.faceX + ky * m.faceY) > GUARDIAN_GIMMICK.frost.headDot) return { blocked: false, amount };
      const hit = Math.min(g.shell, Math.max(0, Math.round(amount)));
      g.shell -= hit;
      m.schema.gim = Math.ceil((g.shell / g.shellMax) * 100);
      if (g.shell <= 0) {
        m.schema.gim = 0;
        m.stunUntil = Math.max(m.stunUntil, now + 2500);
        if (boss) boss.nextPatternAt = Math.max(boss.nextPatternAt, now + 2900);
        this.gimText(m, "shellBreak", "❄️ 등껍질 얼음이 깨졌어요! 이제 어디를 때려도 맞아요");
      }
      return { blocked: true, amount: 0, gim: "shell", shellHit: hit };
    }
    if (g.kind === "venom" && g.clones.size > 0 && boss) {
      // 진짜를 찾음: 분신이 사라지고 잠깐 멈칫
      this.popClones(g);
      if (boss.action?.type === "clones") boss.action = undefined;
      const st = (boss.patterns.find((p) => p.id === "clones") as P<"clones"> | undefined)?.caughtStunMs ?? 2000;
      m.stunUntil = Math.max(m.stunUntil, now + st);
      boss.nextPatternAt = Math.max(boss.nextPatternAt, now + st + 600);
      this.gimText(m, "caught", "🌿 진짜를 찾았어요! 덩굴 여왕이 멈칫해요");
      return { blocked: false, amount };
    }
    if (g.kind === "shadow" && !this.shadowLit(m.x, m.y, now)) {
      if (now - g.hintAt >= GUARDIAN_GIMMICK.shadow.hintGapMs) {
        g.hintAt = now;
        this.gimText(m, "dark", "🌑 어둠 속이라 안 맞아요 — 조명이나 빛 스킬로 비추세요!");
      }
      return { blocked: true, amount: 0, gim: "dark" };
    }
    if (g.kind === "fire" && g.braziers.size > 0) return { blocked: true, amount: amount * GUARDIAN_SHIELD.takeMul, gim: "fire" };
    return { blocked: false, amount };
  }

  /** 65단계: 얼음 바닥 위 플레이어는 느려짐 (onIce → 이동 속도 × iceSpeedMul · 화면 예측도 같은 값) */
  private updateIce(_dtMs: number, now: number) {
    const ice = this.puddles.filter((pd) => pd.kind === "ice" && now >= pd.at && now < pd.until);
    this.ctx.state.players.forEach((p) => {
      const on = !p.dead && ice.length > 0 && ice.some((pd) => Math.hypot(p.x - pd.x, p.y - pd.y) <= pd.radius);
      if (p.onIce !== on) p.onIce = on;
    });
  }

  /** 62단계 운영자·테스트: 수호자 기믹 상태 */
  gimInfo(id: string) {
    const m = this.monsters.get(id);
    const g = m?.boss?.gim;
    if (!m || !g) return null;
    return {
      kind: g.kind, gim: m.schema.gim, shield: m.schema.shield, air: m.schema.air,
      braziers: g.kind === "fire" ? [...g.braziers] : undefined,
      shell: g.kind === "frost" ? g.shell : undefined, shellMax: g.kind === "frost" ? g.shellMax : undefined,
      clones: g.kind === "venom" ? [...g.clones] : undefined,
      lit: g.kind === "shadow" ? this.shadowLit(m.x, m.y, this.ctx.now()) : undefined,
      face: { x: Math.round(m.faceX * 100) / 100, y: Math.round(m.faceY * 100) / 100 },
      stunned: this.ctx.now() < m.stunUntil, phase: m.schema.phase,
    };
  }

  /** 62단계 운영자: 불새 화로 모두 끄기 · 거북 등껍질 깨기 · 덩굴 여왕 분신 부르기 */
  adminGimmick(op: "brazierOff" | "shellBreak" | "clones", near: { x: number; y: number }): string | null {
    const kind = op === "brazierOff" ? "fire_guardian" : op === "shellBreak" ? "frost_guardian" : "venom_guardian";
    let best: MonsterRuntime | undefined;
    let bd = Infinity;
    this.monsters.forEach((o) => {
      if (o.kind !== kind || !o.boss || o.ally) return;
      const d = Math.hypot(o.x - near.x, o.y - near.y);
      if (d < bd) {
        bd = d;
        best = o;
      }
    });
    const m = best;
    if (!m || !m.boss) return null;
    const now = this.ctx.now();
    if (!m.boss.gim) this.initGimmick(m, m.boss, now);
    const g = m.boss.gim!;
    if (g.kind === "fire") {
      for (const id of [...g.braziers]) {
        const b = this.monsters.get(id);
        this.remove(id);
      }
      this.updateGimmick(m, m.boss, now);
      return m.id;
    }
    if (g.kind === "frost") {
      g.shell = 1;
      this.gimBlock(m, m.id, "admin", 1, 0, 0);
      return m.id;
    }
    if (g.kind === "venom") {
      const p = m.boss.patterns.find((q) => q.id === "clones") ?? (BOSSES.venom_guardian.patterns.find((q) => q.id === "clones") as Pattern | undefined);
      if (!p) return null;
      const targets: { id: string; p: Player }[] = [];
      this.ctx.state.players.forEach((pl, pid) => {
        if (!pl.dead) targets.push({ id: pid, p: pl });
      });
      const target = targets[0] ?? { id: "x", p: { x: m.x + 100, y: m.y } as unknown as Player };
      m.boss.action = undefined;
      m.boss.side = undefined;
      this.castPattern(m, m.boss, p, target, targets, now, 1000);
      return m.id;
    }
    return null;
  }

  /** 55단계 테스트: 보스에게 이 이름의 기술을 지금 쓰게 함 (화남 기술 포함) */
  debugCast(id: string, name: string): boolean {
    const m = this.monsters.get(id);
    const boss = m?.boss;
    if (!m || !boss) return false;
    const all = [...boss.def.patterns, ...(boss.def.phases ?? []).flatMap((ph) => ph.patterns)];
    const p = all.find((q) => q.name === name);
    if (!p) return false;
    const targets: { id: string; p: Player }[] = [];
    this.ctx.state.players.forEach((pl, pid) => {
      if (!pl.dead) targets.push({ id: pid, p: pl });
    });
    if (targets.length === 0) return false;
    const { target } = this.nearestTarget(m, targets);
    boss.action = undefined;
    boss.side = undefined;
    boss.nextPatternAt = this.ctx.now() + 60_000;
    this.castPattern(m, boss, p, target, targets, this.ctx.now(), 1000);
    return true;
  }

  /** 55단계 테스트: 보스 상태 */
  debugBossInfo(id: string) {
    const m = this.monsters.get(id);
    const boss = m?.boss;
    if (!m || !boss) return null;
    return {
      kind: m.kind, patterns: boss.patterns.map((p) => p.name), everyMul: boss.everyMul, mix: boss.mix, phase: boss.phase,
      guards: boss.guards?.size ?? 0, shield: m.schema.shield, stunned: this.ctx.now() < m.stunUntil, stunCount: this.stunCount,
      hp: m.schema.hp, maxHp: m.schema.maxHp, damage: m.def.damage, x: Math.round(m.x), y: Math.round(m.y), action: boss.action?.type ?? null,
      home: m.home ? { x: m.home.x, y: m.home.y, leash: m.home.leash } : null,
    };
  }

  /** 범위 피해 (플레이어 + 선택적으로 건물) */
  private blast(
    x: number, y: number, radius: number, damage: number, kind: BlastEvent["kind"], targets: { id: string; p: Player }[],
    buildingDamage = 0, anyBuilding = false, chillMs = 0, inner = 0,
  ) {
    for (const t of targets) {
      const d = Math.hypot(t.p.x - x, t.p.y - y);
      if (d > radius + PLAYER_RADIUS * 0.5 || (inner > 0 && d < inner - PLAYER_RADIUS * 0.5)) continue;
      this.ctx.damagePlayer(t.id, damage);
      if (chillMs > 0) this.ctx.chillPlayer(t.id, chillMs);
    }
    // 55단계: 몬스터 폭발은 제단에도
    if (this.altarOn) {
      const d = Math.hypot(this.altar.p.x - x, this.altar.p.y - y);
      if (d <= radius + ALTAR_HP.radius && !(inner > 0 && d < inner - ALTAR_HP.radius)) this.ctx.damagePlayer(ALTAR_TARGET_ID, damage);
    }
    if (buildingDamage > 0) {
      const r = Math.ceil(radius / TILE_SIZE);
      const tx0 = Math.floor(x / TILE_SIZE);
      const ty0 = Math.floor(y / TILE_SIZE);
      for (let ty = ty0 - r; ty <= ty0 + r; ty++) {
        for (let tx = tx0 - r; tx <= tx0 + r; tx++) {
          if (distanceToTile(x, y, tx, ty) > radius) continue;
          const id = anyBuilding ? this.ctx.anyBuildingIdAt(tx, ty) : this.ctx.buildingIdAt(tx, ty);
          if (id) this.ctx.damageBuilding(id, buildingDamage);
        }
      }
    }
    const e: BlastEvent = { x: Math.round(x), y: Math.round(y), radius, kind, inner: inner > 0 ? Math.round(inner) : undefined };
    this.ctx.broadcast("blast", e);
  }

  // ───────────────────────── 스폰 ─────────────────────────

  private scaledHp(kind: MonsterKind, elite: boolean) {
    return Math.min(65000, Math.max(1, Math.round(MONSTERS[kind].hp * this.wave.hpMultiplier * (elite ? ELITE.hpMul : 1))));
  }

  /** 그날 배율(공격·속도) + 엘리트 배율을 적용한 능력치. 보스는 그대로 (패턴 표로 따로 조정) */
  private scaledDef(kind: MonsterKind, elite: boolean): MonsterDef {
    const base = MONSTERS[kind];
    if (base.boss) return base;
    const key = `${kind}|${elite}`;
    let def = this.defCache.get(key);
    if (!def) {
      def = this.buildDef(kind, elite, this.wave.damageMultiplier, this.wave.speedMultiplier);
      this.defCache.set(key, def);
    }
    return def;
  }

  /** 배율(공격·속도) + 엘리트 배율을 적용한 능력치 */
  private buildDef(kind: MonsterKind, elite: boolean, damageMul: number, speedMul: number): MonsterDef {
    const base = MONSTERS[kind];
    if (base.boss) return base;
    {
      const dmg = damageMul * (elite ? ELITE.damageMul : 1);
      const spd = speedMul * (elite ? ELITE.speedMul : 1);
      const def: MonsterDef = {
        ...base,
        radius: elite ? Math.round(base.radius * ELITE.sizeMul) : base.radius,
        speed: base.speed * spd,
        damage: Math.round(base.damage * dmg),
        buildingDamage: Math.round(base.buildingDamage * dmg),
        knockback: elite ? base.knockback * ELITE.knockbackMul : base.knockback,
        ranged: base.ranged && { ...base.ranged, damage: Math.round(base.ranged.damage * dmg) },
        bomb: base.bomb && { ...base.bomb, damage: Math.round(base.bomb.damage * dmg), buildingDamage: Math.round(base.bomb.buildingDamage * dmg) },
        poison: base.poison && { ...base.poison, dps: Math.round(base.poison.dps * dmg) },
      };
      return def;
    }
  }

  // ───────────────────────── 대규모 습격 ─────────────────────────

  private updateRaid() {
    const raid = this.raid;
    if (!raid) return;
    if (!raid.warned && this.nightElapsedMs >= raid.warnAtMs) {
      raid.warned = true;
      const e: RaidEvent = { stage: "warning", inMs: Math.round(raid.atMs - this.nightElapsedMs), dirX: raid.dirX, dirY: raid.dirY, count: raid.count };
      this.ctx.broadcast("raid", e);
    }
    if (raid.warned && this.nightElapsedMs >= raid.atMs) {
      this.raid = undefined;
      this.spawnRaid(raid);
    }
  }

  /** 살아있는 플레이어 무리 중심에서 raid 방향으로 화면 밖에 한꺼번에 */
  private spawnRaid(raid: RaidPlan) {
    let cx = 0;
    let cy = 0;
    let n = 0;
    this.ctx.state.players.forEach((p) => {
      if (p.dead) return;
      cx += p.x;
      cy += p.y;
      n++;
    });
    if (n === 0) return;
    cx /= n;
    cy /= n;
    const { min, max } = DIFFICULTY.spawnDistance;
    const spread = DIFFICULTY.raid.spread;
    // 서버 성능 보호: 최대 수보다 조금 더까지만
    const count = Math.min(raid.count, Math.max(0, DIFFICULTY.maxAlive + 60 - this.waveAlive()));
    // 옆으로 벌려 세울 방향
    const sx = -raid.dirY;
    const sy = raid.dirX;
    for (let i = 0; i < count; i++) {
      const d = min + Math.random() * (max - min) * 0.4;
      const side = (Math.random() * 2 - 1) * spread * 2;
      const back = Math.random() * spread;
      const x = cx + raid.dirX * (d + back) + sx * side;
      const y = cy + raid.dirY * (d + back) + sy * side;
      const spec = this.rollSpec();
      const r = MONSTERS[spec.kind].radius * 1.4 + 2;
      // 37단계: 바로 내보내지 않고 줄 세움 → spreadMs 동안 나눠서 (drainRaidQueue)
      this.raidQueue.push({ spec, at: { x: Math.max(r, Math.min(this.mapPx - r, x)), y: Math.max(r, Math.min(this.mapPx - r, y)) } });
    }
    this.raidPerMs = this.raidQueue.length / Math.max(1, DIFFICULTY.raid.spreadMs);
    this.raidCarry = 1; // 첫 마리는 바로
    const e: RaidEvent = { stage: "start", inMs: 0, dirX: raid.dirX, dirY: raid.dirY, count };
    this.ctx.broadcast("raid", e);
  }

  /** 37단계: 습격 몬스터를 몇 초에 걸쳐 나눠서 내보냄 */
  private raidQueue: { spec: SpawnSpec; at: { x: number; y: number } }[] = [];
  /** 38단계: 이번 틱에 더 내보낼 수 있는 밤 웨이브·습격 몬스터 수 */
  private spawnBudget = 3;
  private raidPerMs = 0;
  private raidCarry = 0;
  private drainRaidQueue(dtMs: number) {
    if (this.raidQueue.length === 0) return;
    this.raidCarry += this.raidPerMs * dtMs;
    while (this.raidCarry >= 1 && this.raidQueue.length > 0 && this.spawnBudget > 0) {
      this.raidCarry -= 1;
      this.spawnBudget--;
      const q = this.raidQueue.shift()!;
      this.spawn(q.spec, q.at);
    }
  }

  /** 테스트용: 줄 서 있는 습격 몬스터 수 */
  raidQueued() {
    return this.raidQueue.length;
  }

  private bossHp(kind: BossKind, party = true) {
    const players = Math.max(1, this.ctx.state.players.size);
    // 보스 체력: 그날 몬스터 체력 배율 × 보스 배율 (uint16 한도 안에서)
    // 53단계: 무한 생존은 오늘 밤 배율 (클리어한 날 기준 + 무한 날짜만큼)
    // 63단계: party=false (우리 편 그림) 이면 인원별 세기를 뺌
    const hpMul = (this.ctx.state.endlessFrom > 0 ? this.wave.hpMultiplier : waveFor(this.ctx.state.day, players, this.difficulty).hpMultiplier) / (party ? 1 : partyBoost(players).hp);
    return Math.min(65000, Math.round(MONSTERS[kind].hp * BOSSES[kind].hpMul * hpMul));
  }

  private emitAttack(m: MonsterRuntime, x: number, y: number) {
    const event: MonsterAttackEvent = { id: m.id, x: Math.round(x), y: Math.round(y) };
    // 46단계: 틱마다 모아서 한 메시지로 (밤에 수백 마리가 벽을 치면 초당 수백 개 메시지였음)
    this.attackQueue.push(event);
  }
  private attackQueue: MonsterAttackEvent[] = [];

  /**
   * 스폰 위치: 살아있는 플레이어 한 명을 골라, 화면 밖 거리(DIFFICULTY.spawnDistance)의 링 위.
   * 맵이 넓어도 몬스터가 금방 도착하고, 다른 플레이어 바로 옆에서 튀어나오지 않게 모든 플레이어와 최소 거리를 지킨다.
   */
  private pickSpawnPoint(radius: number): { x: number; y: number } {
    const alive: Player[] = [];
    this.ctx.state.players.forEach((p) => {
      if (!p.dead) alive.push(p);
    });
    const { min, max } = DIFFICULTY.spawnDistance;
    const inset = radius + 2;
    let fallback: { x: number; y: number } | null = null;
    for (let attempt = 0; attempt < 24 && alive.length > 0; attempt++) {
      const anchor = alive[Math.floor(Math.random() * alive.length)];
      const a = Math.random() * Math.PI * 2;
      const d = min + Math.random() * (max - min);
      const x = Math.max(inset, Math.min(this.mapPx - inset, anchor.x + Math.cos(a) * d));
      const y = Math.max(inset, Math.min(this.mapPx - inset, anchor.y + Math.sin(a) * d));
      let nearest = Infinity;
      for (const p of alive) nearest = Math.min(nearest, Math.hypot(p.x - x, p.y - y));
      if (nearest >= min * 0.8) return { x, y };
      fallback ??= { x, y };
    }
    if (fallback) return fallback;
    // 살아있는 플레이어가 없으면 맵 가장자리
    const t = Math.random() * this.mapPx;
    return Math.random() < 0.5 ? { x: t, y: inset } : { x: inset, y: t };
  }

  private spawn({ kind, hp, elite = false }: SpawnSpec, at?: { x: number; y: number }, defOverride?: MonsterDef): string {
    const def = defOverride ?? this.scaledDef(kind, elite);
    const spot = at ?? this.pickSpawnPoint(def.radius);
    const boss = def.boss ? kind as BossKind : undefined;
    const p = moveCircle(spot.x, spot.y, 0, 0, def.radius, boss ? this.bossWorld : def.flying || def.burrow || def.structure ? this.freeWorld : this.ctx.world);

    const schema = new Monster();
    schema.kind = kind;
    schema.hp = hp;
    schema.maxHp = hp;
    schema.elite = elite;
    const id = `m${this.nextId++}`;
    const now = this.ctx.now();
    const m: MonsterRuntime = {
      id, kind, def, elite, schema, x: p.x, y: p.y, lastAttackAt: 0, slowUntil: 0, slowMul: 1, stunUntil: 0,
      faceX: 1, faceY: 0, lastSpecialAt: now - (def.poison?.cooldownMs ?? def.healer?.cooldownMs ?? 0) / 2, siegeRetargetAt: 0, detourUntil: 0,
    };
    if (boss) {
      // 15단계 난이도: 보스·수호자·끝판왕 피해도 배율 (몸통 + 패턴)
      // 55단계: 모서리 수호자는 맵 난이도에 따라 공격력 · 기술 빠르기 · 섞어 쓰기 (GUARDIAN_DIFF)
      const gd = isGuardianKind(boss) ? GUARDIAN_DIFF[this.difficulty] : undefined;
      // 63단계: 인원별 세기 (혼자 ×1.2 … 4명 ×1.3) — 체력은 bossHp · guardianHp 에서
      const dmul = difficultyOf(this.difficulty).damageMul * (gd?.damageMul ?? 1) * (this.spawnNoParty ? 1 : partyBoost(this.ctx.state.players.size).dmg);
      let def = dmul === 1 ? BOSSES[boss] : scaleBossDamage(BOSSES[boss], dmul);
      if (gd) def = scaleBossTempo(def, gd.tempoMul);
      if (dmul !== 1) m.def = { ...m.def, damage: Math.round(m.def.damage * dmul), buildingDamage: Math.round(m.def.buildingDamage * dmul) };
      m.boss = { kind: boss, def, nextPatternAt: now + 2500, patterns: def.patterns, everyMul: gd?.everyMul ?? 1, speedMul: 1, phase: 0, mix: gd?.mix ?? 0 };
      if (gd) m.boss.gdiff = { everyMul: gd.everyMul, mix: gd.mix };
    }
    if (def.burrow) {
      m.burrow = { x: p.x, y: p.y, until: now + BURROW_MAX_MS, retargetAt: 0 };
      schema.burrowed = true;
    }
    this.syncPosition(m);
    this.monsters.set(id, m);
    this.ctx.state.monsters.set(id, schema);
    // 26단계: 정예 특성 (마을에서 멀수록 · 날이 갈수록 많이)
    if (elite && !boss && !def.structure && !def.rival && this.affixCount) {
      const n = this.affixCount(p.x, p.y);
      if (n > 0) this.applyAffixes(m, rollAffixesFor(n, def));
    }
    return id;
  }

  // ───────────────────────── 26단계: 정예 특성 · 이벤트 태그 ─────────────────────────

  private applyAffixes(m: MonsterRuntime, keys: AffixKey[]) {
    if (keys.length === 0) return;
    const now = this.ctx.now();
    m.affix = { keys: new Set(keys), shieldAt: now + AFFIX.shield.everyMs * (0.3 + Math.random() * 0.5), shieldOn: false, splitDone: false };
    if (m.affix.keys.has("fast")) {
      m.def = { ...m.def, speed: m.def.speed * AFFIX.fast.speedMul, attackCooldownMs: Math.round(m.def.attackCooldownMs * AFFIX.fast.cooldownMul) };
    }
    m.schema.affix = keys.join(",");
    this.affixed.add(m);
  }

  /** 디버그 · 테스트: 이 몬스터의 특성을 바꿈 (정예로) */
  setAffixes(id: string, keys: AffixKey[]) {
    const m = this.monsters.get(id);
    if (!m || m.boss || m.def.structure) return false;
    if (!m.elite) {
      m.elite = true;
      m.schema.elite = true;
    }
    if (m.affix) {
      this.affixed.delete(m);
      m.affix = undefined;
      m.schema.shield = false;
    }
    this.applyAffixes(m, keys);
    return true;
  }

  affixesOf(id: string): AffixKey[] {
    const m = this.monsters.get(id);
    return m?.affix ? [...m.affix.keys] : [];
  }

  /** 근접 한 대 (특성: 흡혈 · 얼리는) */
  private hitPlayer(m: MonsterRuntime, target: string, amount: number) {
    this.ctx.damagePlayer(target, amount);
    const a = m.affix;
    if (!a) return;
    if (a.keys.has("frost")) this.ctx.chillPlayer(target, AFFIX.frost.chillMs);
    if (a.keys.has("vamp") && m.schema.hp < m.schema.maxHp) {
      m.schema.hp = Math.min(m.schema.maxHp, m.schema.hp + Math.max(1, Math.round(m.schema.maxHp * AFFIX.vamp.healFrac)));
    }
  }

  /** 보호막 깜빡임 · 폭발 */
  private updateAffixes(now: number) {
    for (const m of this.affixed) {
      const a = m.affix!;
      if (!a.keys.has("shield") || now < a.shieldAt) continue;
      a.shieldOn = !a.shieldOn;
      a.shieldAt = now + (a.shieldOn ? AFFIX.shield.onMs : AFFIX.shield.everyMs - AFFIX.shield.onMs);
      m.schema.shield = a.shieldOn;
    }
    if (this.blasts.length === 0) return;
    const due = this.blasts.filter((b) => now >= b.at);
    if (due.length === 0) return;
    this.blasts = this.blasts.filter((b) => now < b.at);
    this.ctx.state.players.forEach((p, id) => {
      if (p.dead) return;
      for (const b of due) if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + PLAYER_RADIUS * 0.5) this.ctx.damagePlayer(id, b.dmg);
    });
  }

  /** 분신: 같은 종류 둘 (정예 아님, 같은 태그·집) */
  private splitClones(m: MonsterRuntime) {
    const n = AFFIX.split.count;
    const hp = Math.max(1, Math.round(m.schema.maxHp * AFFIX.split.hpFrac));
    const def = m.def.boss ? m.def : { ...m.def, radius: MONSTERS[m.kind].radius };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.8;
      const d = m.def.radius + 14;
      const cid = this.spawn({ kind: m.kind, hp, elite: false }, { x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d }, def);
      const c = this.monsters.get(cid)!;
      c.wild = m.wild;
      c.campSite = m.campSite;
      if (m.home) c.home = { ...m.home };
      if (c.burrow) {
        c.burrow = undefined;
        c.schema.burrowed = false;
      }
      if (m.tag) this.tagMonster(c, m.tag);
    }
    this.ctx.broadcast("eliteSplit", { id: m.id, x: Math.round(m.x), y: Math.round(m.y) });
  }

  private tagMonster(m: MonsterRuntime, tag: string) {
    m.tag = tag;
    this.tagCount.set(tag, (this.tagCount.get(tag) ?? 0) + 1);
  }

  /**
   * 26단계: 이벤트 몬스터 하나. mul 이 있으면 모험 들판 몬스터 (지역 배율), 없으면 생존 (그날 배율).
   * 들판 몬스터처럼 멀어지면 사라지지 않게 wild 는 끔 (태그가 다 없어져야 이벤트가 끝나므로)
   */
  spawnTagged(tag: string, kind: MonsterKind, x: number, y: number, elite: boolean, mul?: { hp: number; dmg: number }): string {
    const id = mul ? this.spawnWild(kind, x, y, mul, elite) : this.spawn({ kind, hp: this.scaledHp(kind, elite), elite }, { x, y });
    const m = this.monsters.get(id)!;
    m.wild = false;
    if (m.burrow) {
      m.burrow = undefined;
      m.schema.burrowed = false;
    }
    this.tagMonster(m, tag);
    return id;
  }

  countTag(tag: string): number {
    return this.tagCount.get(tag) ?? 0;
  }

  removeTag(tag: string) {
    for (const [id, m] of [...this.monsters]) if (m.tag === tag) this.remove(id);
    this.tagCount.delete(tag);
  }

  private worldFor(m: MonsterRuntime) {
    return m.boss ? this.bossWorld : m.def.flying || m.burrow ? this.freeWorld : this.ctx.world;
  }

  private remove(id: string) {
    const m = this.monsters.get(id);
    if (m?.affix) this.affixed.delete(m);
    // 62단계: 수호자가 사라지면 화로 · 분신도 같이
    const g = m?.boss?.gim;
    if (g && (g.kind === "fire" || g.kind === "venom")) {
      const ids = g.kind === "fire" ? g.braziers : g.clones;
      const list = [...ids];
      ids.clear();
      for (const o of list) if (o !== id) this.remove(o);
    }
    if (m?.tag) {
      const n = (this.tagCount.get(m.tag) ?? 1) - 1;
      if (n > 0) this.tagCount.set(m.tag, n);
      else this.tagCount.delete(m.tag);
    }
    this.monsters.delete(id);
    this.ctx.state.monsters.delete(id);
  }

  /** 46단계: 값이 바뀔 때만 상태에 씀 (제자리 몬스터는 보낼 것도 바뀐 표시도 없게) */
  private syncPosition(m: MonsterRuntime) {
    const x = Math.round(m.x);
    const y = Math.round(m.y);
    // 51단계: 몰린 몬스터가 밀어내기로 1px 씩 떠는 건 보내지 않음 (보내는 양 · 화면 쪽 처리 줄이기)
    if ((m.crowd ?? 0) >= CROWD_N && Math.abs(m.schema.x - x) < CROWD_SYNC_PX && Math.abs(m.schema.y - y) < CROWD_SYNC_PX) return;
    if (m.schema.x !== x) m.schema.x = x;
    if (m.schema.y !== y) m.schema.y = y;
  }
}

/** 26단계: 특성 고르기 — 분신은 큰 몸(보스급)엔 안 붙이고, 원거리엔 흡혈 대신 다른 것 */
function rollAffixesFor(n: number, def: MonsterDef): AffixKey[] {
  const pool: AffixKey[] = ["fast", "explode", "split", "shield", "vamp", "frost"];
  const ban = new Set<AffixKey>();
  if (def.ranged) ban.add("vamp");
  if (def.bomb) ban.add("explode");
  if (def.split) ban.add("split");
  const can = pool.filter((k) => !ban.has(k));
  const out: AffixKey[] = [];
  while (out.length < n && can.length > 0) out.push(can.splice(Math.floor(Math.random() * can.length), 1)[0]);
  return out;
}

/** 61단계: AI 플레이어는 직업의 옛 대표 스킬을 그대로 씀 (사람의 Q · E · R 자리가 바뀌어도) */
const AI_SKILL_ID = { warrior: "whirlwind", hunter: "volley", builder: "mass_repair", gatherer: "heal_aura" } as const;
function aiSkillDef(cls: AiClass) {
  return skillById(cls, AI_SKILL_ID[cls]) ?? CLASSES[cls].skill;
}

/** 62단계 덩굴 채찍: 점 (px, py) 에서 선분 (x1,y1)-(x2,y2) 까지 거리 */
function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0;
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}
