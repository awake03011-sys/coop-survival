import { prof } from "../game/Prof";
import { ADMIN_TRY, adminEnabled, adminKeyMatches, adminTokenExp, adminTryOk, adminWaitSec, cleanNotice, makeAdminToken } from "../admin/AdminKey";
import { Client, Room, ServerError, matchMaker } from "@colyseus/core";
import {
  ALTAR,
  partyTable,
  ADMIN_BOSS_HP,
  ADMIN_BOSS_MULS,
  ADMIN_BOT_MAX,
  ADMIN_DUEL_KINDS,
  ADMIN_FAST_MUL,
  ADMIN_FREEZE_MS,
  ADMIN_SKY_CASTS,
  ADMIN_GUARD_CASTS,
  ADMIN_GUARD_GIMS,
  ADMIN_LIGHT_KIND,
  type AdminGuardGim,
  ADMIN_SKY_CAST_NAMES,
  ADMIN_MOBS,
  ADMIN_MOB_MAX,
  ADMIN_TIME_SCALES,
  isAdminBoss,
  endlessBossMul,
  HIDDEN_KEYS,
  BOT_SHOP_MAX,
  BOT_LOCK_HINT,
  AdvSiteDef,
  REGIONS,
  canUpgrade,
  CHILL_MUL,
  FINAL,
  GUARDIAN_REWARD,
  ZONE_LOOT,
  isGuardianKind,
  NEST,
  NESTS,
  inBossZone,
  UPGRADE_MAX_LEVEL,
  upgradeCost,
  levelStats,
  ATTACK_ARC_COS,
  ATTACK_COOLDOWN_MS,
  ATTACK_REACH,
  HARVEST_REACH,
  HARVEST_LAG_SLACK,
  HARVEST_TOUCH_GAP,
  resourceGap,
  resourceHitPoint,
  BASE_STORAGE,
  BOSSES,
  BUILD_RANGE,
  GIVE_RANGE,
  BUILDINGS,
  BOSS_ZONE,
  buildingTiles,
  blocksMover,
  canPay,
  classOf,
  skillById,
  skillInSlot,
  DAY_REGEN_PER_SEC,
  DEFAULT_CLASS,
  EDGE_MARGIN,
  FORGE_RANGE,
  isBossKind,
  ELITE,
  eliteReward,
  isPerkId,
  PERK_IDS,
  PERK_VERSION,
  migratePerkStacks,
  PERKS,
  perkSpeedMul,
  perkStats,
  PerkStats,
  rollPerks,
  isHatId,
  isEmoteId,
  EMOTE_COOLDOWN_MS,
  isPetKind,
  PET,
  tameChance,
  PETS,
  type PetKind,
  isGameDifficulty,
  GAME_DIFFICULTIES,
  difficultyOf,
  type GameDifficulty,
  ADV,
  isGameMode,
  sanitizeVillageName,
  ChunkNode,
  LEVEL,
  xpToNext,
  killXp,
  AI_TEAM,
  buildXpFor,
  levelBonus,
  LevelBonus,
  personalCostMul,
  WEAPON_UPGRADES,
  weaponBonus,
  formatStock,
  isBuildingKind,
  isClassId,
  CLASS_SWAP,
  GAME_SPEED,
  gameSpeedOk,
  GUARDIAN_DIFF,
  MAP_SIZE,
  MAP_TILES,
  OLD_MAP_TILES,
  RESOURCE_COUNT_MUL,
  MAX_PLAYERS,
  MEAL_HEAL,
  EAT_COOLDOWN_MS,
  MEAL_RECIPE,
  MEAL_RECIPE_GATHERER,
  MEAL_YIELD_GATHERER,
  MONSTERS,
  MonsterKind,
  PLAYER_RADIUS,
  RESOURCE_TYPE_IDS,
  RESOURCE_TYPES,
  RESOURCES,
  refundFor,
  resourceDensityAt,
  ResourceKind,
  Stock,
  TICK_DT,
  TICK_MS,
  TILE_SIZE,
  COIN,
  SHOP,
  ITEMS,
  isItemId,
  itemPrice,
  dailyDeals,
  sellValue,
  SELL_PRICES,
  POTION,
  PET_TREAT,
  PET_YARD,
  cleanPetName,
  beautyTier,
  beautyPrice,
  beautyScore,
  FENCE_TURN,
  MAILBOX,
  petDisplayName,
  CROPS,
  CROP_IDS,
  cropOfSeed,
  CROP_MEAL_COST,
  CROP_MEAL_COST_GATHERER,
  SHOP_MEAL,
  FARM_PLANT_DIST,
  FARM_HARVEST_DIST,
  FREE_PREFIX,
  buildingCenter,
  buildingsIn,
  skyBuildMuls,
  HAT_IDS,
  regionIndex,
  dangerAt,
  DASH,
  HATS,
  isNameColorId,
  isPetDecoId,
  dashClass,
  dashStepDistance,
  dashCharges,
  dashCooldown,
  MERGE,
  mergeMul,
  canMerge,
  keepsMerged,
  FURNACE_ORES,
  RIVAL_KEYS,
  RIVALS,
  rivalHallTile,
  rivalProgress,
  fortressTier,
  RIVAL_XP,
  THRILL,
  MOON,
  type MoonSkill,
  thrillDamage,
  thrillDiff,
  RIVAL_SURRENDER,
  RIVAL,
  SURVIVAL_RIVAL,
  survivalRivalMult,
  hasSurvivalRival,
  OUTPOST,
  inLair,
  PORTAL,
  ADV_REBIRTH,
  COMBO,
  comboBonus,
  LOOT,
  type LootKind,
  affixCountAdv,
  affixCountSurvival,
  parseAffixes,
  regionFor,
  rollMonster,
} from "../../../shared/src/constants";
import type { ItemId, CropId, ResourceType } from "../../../shared/src/constants";
import type { BuildingKind, ClassDef } from "../../../shared/src/constants";
import type {
  BossDefeatedEvent, EliteKilledEvent, FinalSummonEvent, FloatEvent, GameClearEvent, GuardianDefeatedEvent, GuardianGearEvent, ZoneBloomEvent, HarvestEvent, AuraEvent, ShotEvent, SkillEvent, InspireEvent, ScratchResult, SwingEvent, TameEvent, TameStartEvent, EmoteEvent, TeleportEvent,
  CampConqueredEvent, StoneLitEvent, RegionFoundEvent, DashEvent,
} from "../../../shared/src/messages";
import { CollisionWorld, circleIntersectsTile, clampInput, findFreeSpot, isStuck, moveCircle, moveStep } from "../../../shared/src/movement";
import { sanitizeName } from "../../../shared/src/names";
import { blueprintSpotBlocked, objectParticle, resourcesOnTile, subjectParticle, validatePlacement } from "../../../shared/src/placement";
import { isAltarTile } from "../../../shared/src/data/guardians";
import { AdventureWorld, clampTiles, nodeRadius } from "../adventure/AdventureWorld";
import { MoonBoss, MoonEndingEvent } from "../adventure/MoonBoss";
import {
  buildCost,
  computeReward,
  damageFor,
  damageBonusFor,
  DEEP,
  classPowerFor,
  nightShieldFor,
  sturdyFor,
  turretUpFor,
  emptyLevels,
  gatherMultiplier,
  maxHpFor,
  RebirthReward,
  SPECIAL,
  speedFor,
  STAT_IDS,
  startBonusFor,
  StatLevels,
  totalLevel,
  validateLevels,
} from "../../../shared/src/rebirth";
import { SpatialGrid } from "../../../shared/src/spatial";
import { config } from "../config";
import { FlowField } from "../game/FlowField";
import { MonsterSystem, type Taunt } from "../game/MonsterSystem";
import { FieldEvents, FieldEventContext } from "../game/FieldEvents";
import { GearSystem } from "../game/GearSystem";
import { MASTER_DROP, PAINT_BIT, PAINT_FRAME, PAINT_SUMMON, INSPIRE_BY_ID, LOTTERY, masterDropShort, paintSpeedMul, rollInspire, rollLottery, type InspireId } from "../../../shared/src/data/painter";
import { type SkillDef, CLASSES, DARKNESS, altarFlameRadius, UNICORN_LIGHT, hasUnicornPowers, HIDDEN_OF, HIDDEN_BIT, hiddenKeyOf, type HiddenKey, SPAWN_SAFE, BLUEPRINTS, BLUEPRINT_IDS, BOTS, SURVIVAL_COINS, isBlueprintId, buildingArmor, HUNGER, hungerPerMs, hungerMealFill, starveDamage } from "../../../shared/src/constants";
import { emptyTotals, ENHANCE, GEAR, GEAR_BASES, GEAR_CARRY_BETWEEN_RUNS, GEAR_DROP, GUARDIAN_GEAR, sanitizeGear, GEAR_SLOTS, gearName, LEGEND, LEGEND_FX, makeGear, REBUILD, rebuiltMult, rollRarity, sellPrice } from "../../../shared/src/constants";
import type { GearBase, GearItem, GearSlot, GearTotals, LegendFx, Rarity } from "../../../shared/src/constants";
import { PetSystem } from "../game/PetSystem";
import { DuelSystem } from "../game/DuelSystem";
import { BotSystem, parseBlueprintAt, type BlueprintAt, type BotSave, type CareInfo } from "../game/BotSystem";
import { Structures } from "../game/Structures";
import { Building, CoinDrop, GameState, LostBag, OutpostSite, Player, PortalState, ResourceNode, RivalSite } from "./schema";
import { Outpost, RivalContext, RivalSystem, RivalVillage } from "../game/RivalSystem";
import { lastPack, packSave, saves } from "../save/SaveStore";
import { isPlayerId, isRoomCode, SAVE_VERSION } from "../../../shared/src/save";
import type { SaveData, SavedPlayer, SavedRival, SaveMeta } from "../../../shared/src/save";
import type { StatId } from "../../../shared/src/rebirth";
import { type AchStats, achProgress, emptyAchStats, HIDDEN_ACH_ORDER } from "../../../shared/src/data/achievements";
import { FOX_BUTLER, FOX_COMMAND, FOX_EYE, FOX_FAN, FOX_GRACE, FOX_POINT, FOX_POO, FOX_TEA, FOX_WAVE, foxPrice } from "../../../shared/src/data/gentfox";
import { BOX_DEFLECT, SURPRISE_BOX, TTEOK_PARTY, hiddenBonusOf, nightOnceReady } from "../../../shared/src/data/hiddenPlus";
import type { BossKind } from "../../../shared/src/data/difficulty";
import { GUARDIAN_GIMMICK } from "../../../shared/src/data/difficulty";
import { endlessDay, endlessPoints } from "../../../shared/src/data/endless";
import { NAME_RANK_MAX, NAME_RANK_RULE, NAME_RANKS, endlessRankFor, isNameRank } from "../../../shared/src/data/nameRank";
import { formatPlayTime } from "../../../shared/src/data/playTime";
import { ALTAR_HP, ALTAR_TARGET_ID, altarMaxHp } from "../../../shared/src/data/altar";
import { transferCodes } from "../save/IdLink";
import { endlessLedger, type AchDelta, type EndlessPayout } from "../save/EndlessLedger";
import { REBIRTH_SCORE } from "../../../shared/src/data/rebirthScore";
import { SkyDragon } from "../game/SkyDragon";
import { FOX_TAUNT, SKY, SKY_DIM, skyCycle, skyDimCenter, skyDimReward, type FoxTauntKind, type SkyPattern } from "../../../shared/src/data/skyDragon";

// 헷갈리는 글자(0/O, 1/I)는 제외
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 4;

/** 한 틱에 처리할 최대 입력 수 (네트워크 지연으로 몰려 온 입력 따라잡기용) */
/** 13-A: 회복식을 건넬 수 있는 거리 / 채팅 최대 글자 수 */
const CHAT_MAX = 80;
const MAX_INPUTS_PER_TICK = 3;
const MAX_QUEUED_INPUTS = 10;

/** 21단계: d = 이번 입력에서 대시 시작 (dx,dy 방향) / b = 대시 중인 입력 */
type QueuedInput = { seq: number; x: number; y: number; d?: { x: number; y: number }; b?: boolean; f?: boolean };
type PlayerRuntime = {
  /** 36단계: 직접 잡은 수 (환생 점수 내역 · 보스 보너스 처치 빼고) */
  directKills?: number;
  /** 36단계: 배고픔 소수점 누적 · 굶주림 피해 타이머 */
  hungerFrac?: number;
  starveMs?: number;
  /** 68단계: 배고픔 피해 소수 부분 (쉬움 0.5 등) */
  starveFrac?: number;
  queue: QueuedInput[];
  lastQueuedSeq: number;
  lastAttackAt: number;
  regen: number;
  /** 지금 적용 중인 환생 능력치 (서버 검증 완료) */
  levels: StatLevels;
  /** 판 도중에 바꾼 능력치: 다음 판부터 적용 */
  pending?: StatLevels;
  /** 채집량 배율의 소수점 누적분 */
  gatherFrac: number;
  /** 스킬을 다시 쓸 수 있는 시각 */
  skillReadyAt: number;
  /** 36단계: 두 번째 스킬 (전사 가시 함성) · 도발 시작/끝 시각 */
  skill2ReadyAt?: number;
  /** 43-2단계: 세 번째 스킬 (숨은 친구) · 밤에 마지막으로 쓴 날 (밤마다 1번) */
  skill3ReadyAt?: number;
  skill3NightDay?: number;
  /** 48단계: 네 번째 스킬 (숨은 화가 "명화 낙하") · 이번 판에 쓴 수 */
  skill4ReadyAt?: number;
  skill4Used?: number;
  /** 43-2단계 깜짝 상자: 상자 속에 숨어 있는 끝 시각 (그동안 몬스터가 대상으로 못 삼음) */
  boxUntil?: number;
  /** 43-2단계 티타임: 무적 끝 시각 */
  teaUntil?: number;
  /** 39-4단계: 게임 중에 숨은 친구가 나타났을 때 한 번만 아기 달토끼로 바꿀 수 있음 */
  /** 41단계: 게임 중에 숨은 친구가 나타나서 한 번만 바꿀 수 있는 히든 직업 */
  hiddenSwap?: string;
  /** 55-8단계: 아직 서버 기록에 안 쓴 업적 수 (모아서 가끔 씀) */
  achD?: AchDelta;
  roarSince?: number;
  roarUntil?: number;
  /** 61단계 유니콘 "반짝 방패": 받는 피해 배율 · 끝 시각 */
  guardUntil?: number;
  guardMul?: number;
  /** 61단계 채집가 "바람걸음": 대시 +1 끝 시각 */
  windUntil?: number;
  /** 64단계 채집가 바람걸음: 이때까지 충전 안 쓰는 대시 한 번 */
  freeDashUntil?: number;
  /** 61단계 채집가 풍요의 손: 이때까지 채집량 ×3 · 캐는 속도 ×2 */
  bountyUntil?: number;
  /** 61단계 사냥꾼 하늘 사냥: 남은 발 · 다음 발을 쏠 수 있는 시각 · 다 쏠 수 있는 끝 시각 */
  skyLeft?: number;
  skyNextAt?: number;
  skyUntil?: number;
  /** 61단계 전사: 거인의 분노 끝 · 최대 체력 배율 · 근접 배율 · 다음 주변 피해 / 회오리 연속 명중 · 마지막 시각 · 다음 쿨타임 감소 */
  giantUntil?: number;
  /** 64단계 직업 2개: 마지막으로 맞은 시각 (싸우는 중 판단) · 다시 바꿀 수 있는 시각 · 바꾸기 끝나는 시각 · 직업마다 쿨타임 */
  hurtAt?: number;
  swapReadyAt?: number;
  swapAt?: number;
  cdStore?: Record<string, { s1: number; s2: number; s3: number; s4: number; g: number; night: number }>;
  giantHpMul?: number;
  giantMeleeMul?: number;
  giantTickAt?: number;
  whirlStreak?: number;
  whirlLastAt?: number;
  nextCdCut?: number;
  /** 디버그: 피해 안 받음 */
  god?: boolean;
  /** 59-2단계 운영자 [나]: 한 방에 쓰러뜨리기 · 스킬 쿨타임 없음 · 배고픔 끄기 */
  oneHit?: boolean;
  noCd?: boolean;
  noHunger?: boolean;
  /** 능력(레벨업 보상) 합산 효과 */
  perk: PerkStats;
  /** 14단계: 직업별 레벨업 보너스 (레벨·직업이 바뀔 때 다시 계산) */
  lvBonus: LevelBonus;
  /** 흡혈 회복의 소수점 누적 */
  lifeFrac: number;
  /** 밤 회복(능력)의 소수점 누적 */
  nightRegen: number;
  /** 경험치 소수점 누적 (능력 "빠른 배움") */
  xpFrac?: number;
  /** 철거로 회수하지 못한 경험치 */
  xpDebt?: number;
  /** 텔레포트 패드: 다시 쓸 수 있는 시각 / 지금 서 있는 패드 (내려서야 다시 탈 수 있음) */
  padReadyAt: number;
  onPad?: string;
  /** 버프 깃발 공격력 배율 */
  buffMul: number;
  /** 서리: 이 시각까지 느려짐 (게임 시각) */
  chillUntil: number;
  /** 10단계: 브라우저에 저장된 플레이어 id (저장·이어하기에서 사람을 알아봄) */
  pid: string;
  /** 16단계 모험 모드: 쓰러진 뒤 이 게임 시각에 마을(침대)에서 부활 */
  reviveAt?: number;
  /** 21단계 대시: 남은 대시 틱 / 방향 / 다음 충전 시각 / 무적 끝 (게임 시각) / 전사 밀치기 한 몬스터 */
  dashLeft?: number;
  dashDir?: { x: number; y: number };
  dashRefillAt?: number;
  dashInvulnUntil?: number;
  /** 28단계: 새로 들어옴·부활 무적이 끝나는 게임 시각 */
  safeUntil?: number;
  dashShoved?: Set<string>;
  /** 27단계: 장착한 장비 합계 (% 는 정수 %) */
  gear: GearTotals;
  /** 29-2단계: 이 사람이 환생 상점에서 산 도우미 봇 수 (0~3, 환생 끄고 시작한 방은 0) */
  bots: number;
  /** 27단계 전설 "불길": 마지막으로 불을 놓은 자리 */
  flameAt?: { x: number; y: number };
  /** 42단계 오늘의 영감: 상태 비트가 끝나는 게임 시각 (PAINT_BIT 이름별) · 모자 파티 전 모자 */
  paintUntil?: Partial<Record<keyof typeof PAINT_BIT, number>>;
  hatBack?: { hat: string; party: string; until: number };
  /** 43단계 여우신사: 신사의 품격 끝 · 그 효과의 받는 피해 배율 · "푸~" 쿨 · 내가 붙인 👉 (오래된 순) */
  graceUntil?: number;
  graceTaken?: number;
  pooAt?: number;
  marks?: string[];
};
type ResourceEntry = { id: string; node: ResourceNode; x: number; y: number; r: number };


/** 68단계: 같은 사람이 다른 곳에서 들어오면 먼저 쪽이 나갈 때까지 이만큼 기다림 */
const ELSEWHERE_WAIT_MS = 3000;

export class GameRoom extends Room<GameState> {
  maxClients = MAX_PLAYERS;
  state = new GameState();

  private runtime = new Map<string, PlayerRuntime>();
  /** "tx,ty" → 건물 id / 종류 */
  private occupancy = new Map<string, { id: string; kind: string }>();
  /** 50단계: 자동 합치기 — 건물이 바뀔 때만 검사 (매 틱 아님) · 다 지은 시각 (같은 자리 짓기↔합치기 간격) */
  private mergeDirty = true;
  private mergeCheckAt = 0;
  private builtAt = new Map<string, number>();
  /** 죽은 자원 노드의 재생 시각 */
  private respawnAt = new Map<string, number>();
  /** 자원 위치 색인 (충돌 검사 최적화) */
  private resourceGrid = new SpatialGrid<ResourceEntry>(TILE_SIZE * 4);
  private resourceEntries: ResourceEntry[] = [];
  /** 16단계: id → 자원 (모험 모드 청크를 자주 올리고 내림) */
  private resourceById = new Map<string, ResourceEntry>();
  /** 16단계 모험 모드 세계 (생존 모드면 없음) */
  private adv?: AdventureWorld;
  /** 26단계: 필드 이벤트 (몰이 · 별똥별 · 미스터리 상자 · 보물상자) — 처음 쓸 때 만듦 */
  private fieldEventsRt?: FieldEvents;
  /** 27단계: 장비 (사람마다 장착 · 가방 · 개인 드롭) */
  private gearRt?: GearSystem;
  private get gear(): GearSystem {
    return (this.gearRt ??= new GearSystem({
      now: () => this.gameTime,
      send: (sid, type, msg) => this.clients.find((c) => c.sessionId === sid)?.send(type, msg),
      onTotals: (sid, totals, eq) => this.onGearTotals(sid, totals, eq),
      player: (sid) => {
        const p = this.state.players.get(sid);
        return p ? { x: p.x, y: p.y, cls: p.cls, dead: p.dead || p.picking, name: p.name } : null;
      },
    }));
  }
  /** 27단계 전설 "불길": 대시 자리에 남은 불 */
  private flames: { x: number; y: number; until: number; by: string; dmg: number; nextAt: number }[] = [];
  private get fieldEvents(): FieldEvents {
    return (this.fieldEventsRt ??= new FieldEvents(this.fieldEventContext()));
  }
  /** 26단계: 연속 처치 콤보 (sessionId → 콤보 수 · 마지막 처치 시각) */
  private combos = new Map<string, { n: number; at: number; best: number }>();
  private lootSeq = 1;
  /** 25단계: 모험 모드 최종 보스 잠꾸러기 달님 */
  private moon?: MoonBoss;
  /** 56단계: 무한 생존 히든 보스 (생존 모드만) · 마지막으로 나온 등장 번호 · 여우가 도발한 등장 번호 */
  private sky!: SkyDragon;
  private skyDone = 0;
  private skyFox = 0;
  /** 62단계: 우주 차원 (없으면 마을에서 평소대로) — 들어가기 전 자리는 사람마다 */
  private dim: { stage: 1 | 2 | 3; until: number; cycle: number; homes: Map<string, { x: number; y: number }>; opts: { frac?: number; quick?: boolean; mul?: number }; win: boolean } | null = null;
  /** 22단계: AI 라이벌 마을 (모험 모드 6곳 · 생존 악몽 1곳) */
  private rivals?: RivalSystem;
  /** 맵 한 변 (px / 타일). 모험 모드는 훨씬 큼 */
  private mapPx = MAP_SIZE;
  private mapTiles = Math.round(MAP_SIZE / TILE_SIZE);
  private autosaveAt = 0;
  private nextBuildingId = 1;
  private nextResourceId = 1;
  /** 판 번호 (환생 보상 중복 방지용 id) */
  private gameNumber = 0;
  /** 53단계: 최종 보스를 이겼을 때 받은 환생 점수 (플레이어 id → 점수) — 무한 생존 결과 화면에 함께 보여 줌 */
  private clearPts = new Map<string, number>();
  /** 54단계: 판 고유 번호 (무한 점수 장부) — 새 판마다 새로, 이어하기는 저장된 것 */
  private runId = GameRoom.newRunId();
  private static newRunId() {
    return `r${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 6).toString(36)}`;
  }
  /** 53단계: "계속 살아남아 볼까요?" 묻는 중 · 고르는 사람(방장) — 화면에는 Player.endlessPick 으로 */
  private endlessAsk = false;
  private endlessHostSid = "";
  private get endlessHost(): string {
    return this.endlessHostSid;
  }
  private set endlessHost(sid: string) {
    this.endlessHostSid = sid;
    this.state.players.forEach((p, id) => (p.endlessPick = this.endlessAsk && id === sid));
  }
  /** 틱 처리 시간 기록 (디버그 perf 명령용) */
  private tickTimes: number[] = [];
  /** 71단계: 이 판을 한 시간 (ms) */
  private playMs = 0;
  /** 게임 시각 (ms). 일시정지 동안 멈춤 → 보스 패턴·쿨타임이 멈춘 동안 흘러가지 않음 */
  private gameTime = 0;
  /** 10단계: 지금 접속해 있지 않은 팀원 (불러온 판 / 나간 사람). 다시 들어오면 이어서 */
  private absent = new Map<string, SavedPlayer>();
  /** 저장 중복 방지 (자동 저장과 "저장하고 나가기" 가 겹칠 때 순서대로) */
  private saving: Promise<unknown> = Promise.resolve();
  /** 이어하기로 여는 중인 방 코드 (같은 코드를 동시에 두 번 열지 않게) */
  private static opening = new Set<string>();
  /** 55-12단계: 이 서버에 열린 방 (운영자: 방 목록 · 모두에게 공지) */
  static live = new Set<GameRoom>();
  /** 55-12단계: 운영자로 들어온 창 (sessionId) — 명령마다 서버가 다시 확인 */
  private adminSids = new Set<string>();
  /** 59-2단계: 운영자 시간 빠르기 (0 멈춤 · 1 · 2 · 5) · 몹 멈춤 */
  private adminTime = 1;
  private adminFrozen = false;
  private adminFreezeAt = 0;
  /** 20단계: 지금 몬스터에게 먹이는 중인 사람 */
  private tamingBy = new Set<string>();

  private world: CollisionWorld = {
    isSolidTile: (tx, ty, mover) => {
      const b = this.occupancy.get(`${tx},${ty}`);
      if (b) {
        // 68단계: 짓기 전·짓는 중인 유령 건물은 사람·봇이 지나감 (다 지어진 순간부터 막음 · 몬스터는 그대로 막힘)
        if (mover === "player" && (this.state.buildings.get(b.id)?.progress ?? 100) < 100) return false;
        return blocksMover(b.kind, mover);
      }
      // 22단계: AI 마을 벽·건물 (플레이어는 문도 막힘)
      return !!this.rivals && this.rivals.solidAt(tx, ty, mover === "player" ? "player" : "monster");
    },
    forEachObstacleNear: (x, y, range, cb) => {
      this.resourceGrid.query(x, y, range, (e) => {
        if (e.node.alive) cb(e.x, e.y, e.r);
      });
    },
    mapPx: MAP_SIZE,
  };

  private monsters: MonsterSystem = new MonsterSystem({
    state: this.state,
    world: this.world,
    blockedCells: () => this.blockedCells(),
    buildingIdAt: (tx, ty) => {
      // 몬스터를 막는 건물만 공격 대상 (함정은 밟고 지나감)
      const b = this.occupancy.get(`${tx},${ty}`);
      return b && blocksMover(b.kind, "monster") ? b.id : undefined;
    },
    forEachBuilding: (cb) => this.state.buildings.forEach((b, id) => cb(id, b.tx, b.ty)),
    anyBuildingIdAt: (tx, ty) => this.occupancy.get(`${tx},${ty}`)?.id,
    damageBuilding: (id, amount, by) => this.damageBuilding(id, amount, by),
    damagePlayer: (id, amount, opts) => this.damagePlayer(id, amount, opts),
    // 29단계: 도우미 봇도 몬스터가 노림
    extraTargets: () => this.bots.targets(),
    // 55단계: 생존 모드 제단 (살아 있을 때)
    altarTarget: () => (!this.adv && !this.altarNoAggro && this.state.run.altarHp > 0 && !this.state.gameOver ? ALTAR : null),
    // 43-2단계 깜짝 상자: 상자 속이면 대상으로 못 삼음
    untargetable: (id) => {
      const rt = this.runtime.get(id);
      return !!rt?.boxUntil && this.gameTime < rt.boxUntil;
    },
    // 43-2단계 상자 고양이 "3D라서": 투사체가 가끔 옆으로 비껴 지나감
    deflectShot: (id) => {
      const p = this.state.players.get(id);
      if (!p || p.cls !== "boxcat" || Math.random() >= BOX_DEFLECT.chance) return false;
      this.floatAt(p.x, p.y - 34, BOX_DEFLECT.text, "#cfe8ff");
      this.broadcast("boxDodge", { id });
      return true;
    },
    poisonImmune: (id): boolean => {
      const p = this.state.players.get(id);
      return !!p && this.structures.cleanses(p.x, p.y);
    },
    onKilled: (kind, by, x, y, elite, id) => this.onMonsterKilled(kind, by, x, y, elite, id),
    // 43-2단계: 팬이 하트를 날리며 사라지면 여우신사에게 경험치
    onFanBye: (kind, owner, _x, _y, elite) => {
      if (this.state.players.has(owner)) this.addXp(owner, killXp(kind, elite));
    },
    // 39-3단계: 보스 구역 — 공격자 자리 (플레이어 · 봇 · 건물). 쏜 투사체도 쏜 사람 자리로 판정
    attackerPos: (by) => {
      const p = this.state.players.get(by);
      if (p) return { x: p.x, y: p.y, human: true };
      if (by.startsWith("bot:")) {
        const b = this.state.bots.list.get(by);
        return b ? { x: b.x, y: b.y, human: false } : null;
      }
      const b = this.state.buildings.get(by);
      if (b) {
        const half = ((BUILDINGS[b.kind as BuildingKind]?.size ?? 1) * TILE_SIZE) / 2;
        return { x: b.tx * TILE_SIZE + half, y: b.ty * TILE_SIZE + half, human: false };
      }
      return null;
    },
    onZoneBlocked: (by) => this.zoneNotice(by),
    broadcast: (type, message) => this.broadcast(type, message),
    now: () => this.gameTime,
    chillPlayer: (id, ms) => {
      const p = this.state.players.get(id);
      const rt = this.runtime.get(id);
      if (!p || !rt || p.dead) return;
      rt.chillUntil = Math.max(rt.chillUntil, this.gameTime + ms);
      p.chilled = true;
    },
    // 62단계 그림자 마법사: 조명 안 (낮밤 상관없이)
    lightAt: (x, y) => this.lightSourceAt(x, y),
    // 24단계: AI 채집가
    aiFindNode: (x, y, cx, cy, range, skip) => {
      let best: ResourceEntry | null = null;
      let bd = Infinity;
      this.resourceGrid.query(cx, cy, range, (e) => {
        if (!e.node.alive || e.id === skip || Math.hypot(e.x - cx, e.y - cy) > range) return;
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < bd) {
          bd = d;
          best = e;
        }
      });
      const b = best as ResourceEntry | null;
      return b ? { id: b.id, x: b.x, y: b.y, r: b.r } : null;
    },
    aiHitNode: (id, by) => this.aiHitNode(id, by),
  });

  /** 45단계: 여우신사 신사의 결투 (결투 중엔 바깥 세상이 멈춤) */
  private duels: DuelSystem = new DuelSystem({
    state: this.state,
    now: () => this.gameTime,
    broadcast: (type, msg) => this.broadcast(type, msg),
    monsters: this.monsters,
    moonUse: () => this.moon?.duel,
    onEnd: () => {
      // 결투 동안 쌓인 이동 입력은 버림 (돌아오자마자 휙 움직이지 않게)
      this.runtime.forEach((rt) => (rt.queue.length = 0));
    },
  });

  /** 15단계: 펫 */
  private pets: PetSystem = new PetSystem({
    state: this.state,
    monsters: this.monsters,
    now: () => this.gameTime,
    gain: (amount) => this.gain(amount),
    floatAt: (x, y, text, color, by) => this.floatAt(x, y, text, color, by),
    broadcast: (type, message) => this.broadcast(type, message),
    // 19단계: 마을 예쁨 점수 → 기분 천천히 / 펫 집 / 밥그릇·물그릇
    moodDecayMul: () => beautyTier(this.state.beauty).moodMul,
    // 21단계: 생존 모드는 펫 집이 없으면 시작 지점(맵 가운데) 근처에서 쉼
    yardHome: () => this.petHouseCenter() ?? (this.adv ? null : { x: this.mapPx / 2, y: this.mapPx / 2 + 70 }),
    bowlsNear: (x, y) => this.bowlsNear(x, y),
    // 21단계 환생 "펫 키우기"
    petXpMul: (owner) => 1 + (this.runtime.get(owner)?.levels.pet_xp ?? 0) * SPECIAL.petXpPerLv,
  });

  private structures: Structures = new Structures({
    state: this.state,
    monsters: this.monsters,
    canPay: (cost) => canPay(this.stock(), cost),
    hasRoom: (amount) => RESOURCE_TYPE_IDS.every((id) => (amount[id] ?? 0) <= 0 || this.state[id] < this.state.storageCap),
    pay: (cost) => this.pay(cost),
    gain: (amount) => this.gain(amount),
    destroy: (id) => this.removeBuilding(id),
    // 21단계 환생 "포탑 정비" (팀에서 가장 높은 사람 기준)
    turretMul: () => 1 + turretUpFor(this.teamBestLevel("turret_up")),
    // 61단계: 플레이어가 놓은 짓기 자리는 동시에 1곳 (건축가 5곳 · 가까운 곳부터). 떠난 사람·봇은 제한 없음
    builderOf: (owner) => {
      const p = this.state.players.get(owner);
      if (!p) return null;
      return { parallel: Math.max(1, classOf(p.cls).parallelBuilds ?? 1), x: p.x, y: p.y };
    },
    onCompleted: (_kind, id) => {
      this.builtAt.set(id, this.gameTime);
      // 68단계: 다 지어진 순간 그 자리에 있던 사람·봇은 바깥으로 살짝 밀어냄 (바로 지어지는 건물은 등록이 끝난 뒤)
      this.clock.setTimeout(() => this.pushOutOfBuilding(id), 0);
      this.mergeDirty = true;
      this.updateStorageCap();
      this.monsters.markDirty();
    },
    broadcast: (type, message) => this.broadcast(type, message),
    harvestNear: (x, y, radius, by, amount) => this.harvestNear(x, y, radius, by, amount),
    farmBoost: (x, y) => this.pets.farmBoost(x, y),
  });

  /** 29단계: 도우미 봇 · 배치도 */
  private bots: BotSystem = new BotSystem({
    state: this.state,
    world: this.world,
    now: () => this.gameTime,
    mapPx: () => this.mapPx,
    base: () => this.botBase(),
    night: () => this.state.phase === "night",
    isLit: (x, y) => this.litAt(x, y),
    nearestEnemy: (x, y, range, attack) => {
      let best: { id: string; x: number; y: number; r: number; dist: number } | null = null;
      // 62-3단계: 12시 AI 마을(건물·AI 팀)도 칠 수 있음 — 몹·보스가 없을 때만 (우선순위 가장 낮음)
      let rival: { id: string; x: number; y: number; r: number; dist: number } | null = null;
      this.monsters.forEachNear(x, y, range, (id, m) => {
        const info = this.monsters.info(id);
        if (!info || info.kind === "camp") return;
        if (MONSTERS[info.kind]?.rival) {
          if (!attack || !this.botMayHitRival(id)) return;
          const d = Math.hypot(m.x - x, m.y - y);
          if (d <= range + m.radius && (!rival || d < rival.dist)) rival = { id, x: m.x, y: m.y, r: m.radius, dist: d };
          return;
        }
        // 39-3단계: 구역 보스는 사람이 구역 안에서 싸울 때만 공격 (도망칠 때는 그대로 봄)
        if (attack && !this.monsters.botMayAttack(id)) return;
        // 사람이 먹이(회복식·펫 쿠키)를 들고 바로 옆에 있는 길들일 수 있는 몬스터는 양보 (길들이려는 걸 봇이 잡지 않게)
        if (this.monsters.tameable(id) && this.someoneTaming(m.x, m.y)) return;
        const d = Math.hypot(m.x - x, m.y - y);
        if (d <= range + m.radius && (!best || d < best.dist)) best = { id, x: m.x, y: m.y, r: m.radius, dist: d };
      });
      return (best ?? rival) as { id: string; x: number; y: number; r: number; dist: number } | null;
    },
    hitMonster: (id, damage, by, kx, ky) => {
      this.monsters.damage(id, damage, by, kx, ky);
    },
    enemiesNear: (x, y, range) => {
      const out: { id: string; x: number; y: number; r: number; dist: number; pri: number }[] = [];
      this.monsters.forEachNear(x, y, range, (id, m) => {
        const info = this.monsters.info(id);
        const def = info && MONSTERS[info.kind];
        if (!info || !def || info.kind === "camp") return;
        // 62-3단계: 12시 AI 마을(건물·AI 팀)도 쏨 — 우선순위 0 (몹·보스가 사거리 안에 있으면 그쪽 먼저)
        const rv = !!def.rival;
        if (rv ? !this.botMayHitRival(id) : def.structure) return;
        if (!rv && !this.monsters.botMayAttack(id)) return; // 39-3단계
        if (this.monsters.tameable(id) && this.someoneTaming(m.x, m.y)) return;
        const d = Math.hypot(m.x - x, m.y - y);
        if (d > range + m.radius) return;
        out.push({ id, x: m.x, y: m.y, r: m.radius, dist: d, pri: rv ? 0 : def.siege || def.ranged || def.bomb ? 2 : 1 });
      });
      return out;
    },
    threatDir: () => this.threatDir(),
    nodeAlive: (id) => !!this.resourceById.get(id)?.node.alive,
    findNode: (x, y, cx, cy, range, prefer, ok, skip, full) => {
      let best: ResourceEntry | null = null;
      let bd = Infinity;
      let bestPref: ResourceEntry | null = null;
      let bdp = Infinity;
      this.resourceGrid.query(cx, cy, range, (e) => {
        if (!e.node.alive || skip.has(e.id) || Math.hypot(e.x - cx, e.y - cy) > range) return;
        const d = Math.hypot(e.x - x, e.y - y);
        const gives = RESOURCES[e.node.kind as ResourceKind].gives;
        if (full?.has(gives)) return; // 53단계: 창고가 꽉 찬 자원은 건너뜀
        // 46단계: 빛 검사(밤)는 무거워서 지금까지 찾은 것보다 가까울 때만
        if (!(d < bd || (prefer && gives === prefer && d < bdp)) || !ok(e.x, e.y)) return;
        if (prefer && gives === prefer && d < bdp) {
          bdp = d;
          bestPref = e;
        }
        if (d < bd) {
          bd = d;
          best = e;
        }
      });
      const b = (bestPref ?? best) as ResourceEntry | null;
      return b ? { id: b.id, x: b.x, y: b.y, r: b.r, gives: RESOURCES[b.node.kind as ResourceKind].gives } : null;
    },
    hitNode: (id, by) => this.botHitNode(id, by),
    deposit: (res, amount) => this.gain({ [res]: amount })[res] ?? 0,
    dropSpot: (x, y) => {
      // 36단계: 본진과 저장 건물(창고) 중 가까운 곳
      const home = this.botBase();
      let best: { x: number; y: number } | null = home;
      let bd = Math.hypot(home.x - x, home.y - y);
      this.state.buildings.forEach((b) => {
        if (b.kind !== "storage" || b.progress < 100) return;
        const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
        const d = Math.hypot(c.x - x, c.y - y);
        if (d < bd) {
          bd = d;
          best = c;
        }
      });
      return best ?? home;
    },
    stock: () => this.stock(),
    buildingAt: (tx, ty) => this.occupancy.get(`${tx},${ty}`)?.kind,
    mergedAt: (tx, ty) => {
      const o = this.occupancy.get(`${tx},${ty}`);
      return o ? (this.state.buildings.get(o.id)?.merged ?? -1) : -1;
    },
    tryBuild: (kind, tx, ty, bot) => this.botBuild(kind, tx, ty, bot),
    blockers: (kind, tx, ty) => this.botBlockers(kind, tx, ty),
    demolish: (id) => this.botDemolish(id),
    placeBlocked: (kind, tx, ty) => blueprintSpotBlocked(kind, tx, ty, this.mapTiles, this.buildZoneCheck()),
    care: (range) => {
      const base = this.botBase();
      const out: CareInfo[] = [];
      this.structures.forEachNear(base.x, base.y, range, (st) => {
        if (st.progress < 1) return;
        const b = st.schema;
        out.push({
          id: st.id, kind: st.kind, category: st.def.category, name: st.def.name, x: st.cx, y: st.cy, size: st.def.size ?? 1,
          hp: b.hp, maxHp: b.maxHp, level: b.level, merged: b.merged, locked: b.botLock, hitAt: this.buildingHitAt.get(st.id) ?? 0,
        });
      });
      return out;
    },
    upgrade: (id) => this.upgradeBuilding(id, "bot") === null,
    merge: (id) => this.mergeBuildings(id, "bot", true) === null,
    ownedTotal: () => {
      let n = 0;
      this.state.players.forEach((_p, sid) => (n += this.runtime.get(sid)?.bots ?? 0));
      return n;
    },
    // 38단계: 유니콘마다 산 봇 수 (개인 봇)
    foxes: () => {
      const out: { id: string; name: string; x: number; y: number; dead: boolean }[] = [];
      this.state.players.forEach((p, sid) => {
        if (p.cls === "gentfox" && !p.picking) out.push({ id: sid, name: p.name, x: p.x, y: p.y, dead: p.dead });
      });
      return out;
    },
    unicorns: () => {
      const out: { id: string; name: string; n: number }[] = [];
      this.state.players.forEach((p, sid) => {
        if (hasUnicornPowers(p.cls)) out.push({ id: sid, name: p.name, n: this.runtime.get(sid)?.bots ?? 0 });
      });
      return out;
    },
    nightIn: () => (!this.adv && this.state.phase === "day" && !this.state.gameOver ? this.state.phaseLeft : Infinity),
    repair: (id, amount, woodCost) => {
      if (this.state.wood < woodCost) return false;
      if (!this.structures.repair(id, amount)) return false;
      this.pay({ wood: woodCost });
      const st = this.structures.get(id);
      if (st) this.floatAt(st.cx, st.cy - 20, `🔧 +${amount}`, "#7ee0ff");
      return true;
    },
    humans: () => {
      const out: { id: string; x: number; y: number; cls: string; lv: number }[] = [];
      this.state.players.forEach((p, id) => {
        if (!p.dead) out.push({ id, x: p.x, y: p.y, cls: p.cls, lv: p.lv });
      });
      return out;
    },
    float: (x, y, text, color) => this.floatAt(x, y, text, color),
    broadcast: (type, msg) => this.broadcast(type, msg),
  });

  async onCreate(options?: { resume?: unknown; difficulty?: unknown; mode?: unknown; villageName?: unknown; rebirth?: unknown }) {
    GameRoom.live.add(this);
    this.sky = new SkyDragon(this.skyContext());
    this.monsters.oneHitBy = (by) => !!this.runtime.get(by)?.oneHit;
    this.state.mapWidth = MAP_SIZE;
    // 26단계: 정예 특성 개수 (모험: 마을에서 멀수록 · 생존: 날이 갈수록)
    this.monsters.affixCount = (x, y) => (this.adv ? affixCountAdv(dangerAt(this.adv.geo, x, y)) : affixCountSurvival(this.state.day));
    // 15단계: 방 만들 때 고른 난이도 (이어하기는 저장된 값)
    this.state.difficulty = isGameDifficulty(options?.difficulty) ? options.difficulty : "normal";
    // 21단계: "환생 능력 끄고 시작"
    this.state.noRebirth = options?.rebirth === false;
    this.state.mapHeight = MAP_SIZE;
    if (options?.resume !== undefined) {
      // 이어하기: 저장된 방 코드 그대로 다시 열기
      const code = String(options.resume).toUpperCase();
      if (!isRoomCode(code)) throw new Error("잘못된 방 코드예요");
      if (GameRoom.opening.has(code) || (await matchMaker.query({ roomId: code })).length > 0) throw new Error("이미 열려 있는 방이에요");
      GameRoom.opening.add(code);
      try {
        const data = await saves.load(code);
        if (!data) throw new Error("저장된 판이 없어요");
        this.roomId = code;
        this.restore(data);
        // 54단계: 끝난 판(모두 쓰러짐 · 여기서 마치기)은 다시 열 수 없음 · 장부보다 예전 날로 돌아가지 않음
        const run = await endlessLedger.getRun(this.runId).catch(() => null);
        if (run?.ended) {
          this.runClosed = true; // 방이 치워질 때(onDispose) 다시 저장하지 않게
          await saves.remove(code).catch(() => undefined);
          throw new Error("이미 끝난 판이에요 (다시 이어할 수 없어요)");
        }
        if (run && this.state.endlessFrom > 0 && run.day > endlessDay(this.state.day, this.state.endlessFrom)) {
          console.log(`[room ${code}] endless resume: day ${this.state.day} → ${this.state.endlessFrom + run.day} (장부)`);
          this.state.day = this.state.endlessFrom + run.day;
        }
      } finally {
        GameRoom.opening.delete(code);
      }
    } else {
      // 친구 초대용 짧은 방 코드 (예: ABCD) 를 roomId 로 사용
      this.roomId = await this.generateRoomCode();
      if (isGameMode(options?.mode) && options.mode === "adventure") {
        // 16단계: 모험 모드 새 세계 (크기는 ADV_MAP_TILES 로 바꿀 수 있음 — 측정·테스트용)
        const tiles = clampTiles(process.env.ADV_MAP_TILES ?? ADV.mapTiles);
        const seed = (Math.random() * 0xffffffff) >>> 0;
        this.state.villageName = sanitizeVillageName(options?.villageName) || ADV.defaultVillageName;
        this.setupAdventure(new AdventureWorld(this.advContext(), seed, tiles));
        this.newAdventure();
      } else this.newGame();
    }

    this.setPatchRate(TICK_MS);
    this.setSimulationInterval(() => {
      const t0 = performance.now();
      // 70단계: 게임 속도 ×N — 한 틱에 게임을 N 번 돌림 (몹 · 낮밤 · 건설 · 쿨타임 모두 N 배)
      const n = gameSpeedOk(this.state.run.speed) ? this.state.run.speed : 1;
      for (let i = 0; i < n; i++) this.update();
      // 71단계: 플레이 시간 (실제 시간 — 게임 속도와 상관없이 한 틱 = TICK_MS · 멈춤·끝난 뒤·아무도 없을 때는 안 셈)
      if (!this.state.paused && !this.state.gameOver && this.state.players.size > 0) {
        this.playMs += TICK_MS;
        const sec = Math.floor(this.playMs / 1000);
        if (sec !== this.state.run.playSec) this.state.run.playSec = sec;
      }
      const ms = performance.now() - t0;
      this.tickTimes.push(ms);
      if (this.tickTimes.length > 200) this.tickTimes.shift();
      prof.endTick(ms);
    }, TICK_MS);
    // 55-8단계: 업적 수는 20초마다 서버 기록에
    this.clock.setInterval(() => this.flushAllAch(), 20_000);

    // 일시정지 동안에는 게임 행동을 받지 않음 (설정·환생·능력 선택 등은 됨)
    const act = (fn: (client: Client, msg: unknown) => void) => (client: Client, msg: unknown) => {
      if (this.state.paused || this.duels.active || this.duels.isDazed(client.sessionId)) return;
      // 68단계: 30일 히든 보스 머리는 공격한 사람 화면 기준 자리(그 사람 머리 위)로 판정
      this.asSeenBy(client.sessionId, () => fn(client, msg));
    };
    this.onMessage("input", (client, msg: unknown) => this.handleInput(client, msg));
    this.onMessage("attack", act((client, msg) => this.handleAttack(client, msg)));
    // 38단계: 핑 (왕복 시간 재기) + 서버 틱 시간 (성능 표시 F3)
    this.onMessage("ping", (client, msg: unknown) => {
      const t = Number((msg as { t?: unknown } | null)?.t);
      if (!Number.isFinite(t)) return;
      const tt = this.tickTimes.slice(-100);
      const avg = tt.reduce((a, b) => a + b, 0) / Math.max(1, tt.length);
      client.send("pong", { t, tickAvg: Math.round(avg * 100) / 100, tickMax: Math.round(Math.max(0, ...tt) * 100) / 100, monsters: this.monsters.count, bots: this.state.bots.list.size });
    });
    this.onMessage("build", act((client, msg) => this.handleBuild(client, msg)));
    this.onMessage("demolish", act((client, msg) => this.handleDemolish(client, msg)));
    this.onMessage("upgrade", act((client, msg) => this.handleUpgrade(client, msg)));
    this.onMessage("upgradeAll", act((client, msg) => this.handleUpgradeAll(client, msg)));
    // 38단계: 명령 버튼판 R = 고른 건물 수리 (목재 1 = 체력 25, 건축봇 수리와 같은 값)
    this.onMessage("repairBld", act((client, msg) => this.handleRepair(client, msg)));
    this.onMessage("furnaceOre", act((client, msg) => this.handleFurnaceOre(client, msg)));
    this.onMessage("merge", act((client, msg) => this.handleMerge(client, msg)));
    this.onMessage("summonFinal", act((client) => this.handleSummonFinal(client)));
    this.onMessage("pause", (client, msg: unknown) => this.handlePause(client, msg));
    this.onMessage("gameSpeed", (client, msg: unknown) => this.handleGameSpeed(client, msg));
    this.onMessage("setStats", (client, msg: unknown) => this.handleSetStats(client, msg));
    this.onMessage("ready", (client) => this.handleReady(client));
    this.onMessage("overChoice", act((client, msg) => this.handleOverChoice(client, msg)));
    this.onMessage("kick", act((client, msg) => this.handleKick(client, msg)));
    // 55-12단계: 운영자 모드 (ADMIN_KEY 가 없으면 완전히 꺼짐)
    this.onMessage("adminLogin", (client, msg: unknown) => this.handleAdminLogin(client, msg));
    this.onMessage("admin", (client, msg: unknown) => this.handleAdmin(client, msg));
    // 59-1단계: 저장해 둔 운영자 토큰으로 다시 확인 · 운영자 끄기
    this.onMessage("adminToken", (client, msg: unknown) => this.handleAdminToken(client, msg));
    this.onMessage("adminLogout", (client) => {
      this.adminSids.delete(client.sessionId);
      client.send("adminResult", { op: "logout", ok: true });
    });
    // 53단계: 최종 보스 뒤 "계속 살아남아 볼까요?" — 방장만
    this.onMessage("endlessChoice", (client, msg: unknown) => this.handleEndlessChoice(client, msg));
    // 54단계: 무한 생존 "여기서 마치기" (방장: 모두 끝 · 손님: 그 사람만 받고 나감)
    this.onMessage("endlessFinish", (client) => void this.handleEndlessFinish(client));
    this.onMessage("nextDifficulty", (client, msg: unknown) => this.handleNextDifficulty(client, msg));
    this.onMessage("chooseClass", (client, msg: unknown) => this.handleChooseClass(client, msg));
    this.onMessage("swapClass", (client) => this.handleSwapClass(client));
    this.onMessage("skill", act((client, msg) => this.handleSkill(client, msg)));
    this.onMessage("skill2", act((client, msg) => this.handleSkill2(client, msg)));
    // 61단계: 궁극기 (R) — 옛 이름 skill3 · skill4 도 같은 곳으로
    this.onMessage("ult", act((client, msg) => this.useSkillSlot(client, msg, 3)));
    this.onMessage("skill3", act((client, msg) => this.useSkillSlot(client, msg, 3)));
    this.onMessage("skill4", act((client, msg) => this.useSkillSlot(client, msg, 3)));
    // 45단계: 신사의 결투 — 신청 · 결투 입력 · 폰 기술 버튼 · 관중 응원
    this.onMessage("duelStart", (client, msg: unknown) => {
      const id = (msg as { id?: unknown } | null)?.id;
      if (typeof id !== "string") return;
      const err = this.duels.start(client.sessionId, id);
      if (err) client.send("buildError", { reason: err });
    });
    this.onMessage("duelInput", (client, msg: unknown) => this.duels.input(client.sessionId, msg));
    this.onMessage("duelTech", (client, msg: unknown) => this.duels.tech(client.sessionId, msg));
    this.onMessage("duelCheer", (client) => this.duels.cheer(client.sessionId));
    // 44단계: 내 펫 숨기기 / 보이기 (모두의 화면에서 · 능력은 그대로)
    this.onMessage("petHide", (client, msg: { on?: unknown }) => {
      if (!this.state.players.has(client.sessionId)) return;
      this.pets.setHidden(client.sessionId, msg?.on === true);
    });
    // 39단계: 히든 친구 (직업 선택 화면에서 터치 기기 + 키보드 기기 합동)
    this.onMessage("scratch", act((client, msg) => this.handleScratch(client, msg)));
    this.onMessage("cook", act((client, msg) => this.handleCook(client, msg)));
    this.onMessage("takeMail", act((client) => this.handleTakeMail(client)));
    this.onMessage("shopBuyMeal", act((client, msg) => this.handleShopBuyMeal(client, msg)));
    this.onMessage("eat", act((client) => this.handleEat(client)));
    this.onMessage("giveMeal", act((client, msg) => this.handleGiveMeal(client, msg)));
    this.onMessage("tame", act((client, msg) => this.handleTame(client, msg)));
    // 19단계: 펫 쓰다듬기 · 이름 짓기
    this.onMessage("petPat", act((client) => {
      const err = this.pets.pat(client.sessionId);
      if (err) client.send("buildError", { reason: err });
    }));
    this.onMessage("petName", act((client, msg) => this.handlePetName(client, msg)));
    // 19단계 펫 마당 (모험 모드): 데리고 다닐 펫 바꾸기 · 쉬게 하기 · 밥그릇에 쿠키
    this.onMessage("petSwap", act((client, msg) => this.handlePetSwap(client, msg)));
    this.onMessage("petRest", act((client) => this.handlePetRest(client)));
    this.onMessage("fillBowl", act((client, msg) => this.handleFillBowl(client, msg)));
    // 19단계 꾸미기: 옮기기 · 돌리기
    this.onMessage("moveBuilding", act((client, msg) => this.handleMoveBuilding(client, msg)));
    this.onMessage("rotateBuilding", act((client, msg) => this.handleRotateBuilding(client, msg)));
    this.onMessage("setHat", (client, msg: unknown) => {
      const p = this.state.players.get(client.sessionId);
      const hat = (msg as { hat?: unknown } | null)?.hat;
      if (p && (hat === "" || isHatId(hat))) {
        p.hat = hat as string;
        const hrt = this.runtime.get(client.sessionId);
        if (hrt) hrt.hatBack = undefined; // 모자 파티 중에 직접 바꾸면 그 모자 그대로
      }
    });
    // 21단계: 이름표 색 · 펫 장식 바꾸기
    this.onMessage("setLook", (client, msg: unknown) => {
      const p = this.state.players.get(client.sessionId);
      const m = (msg ?? {}) as { nameColor?: unknown; petDeco?: unknown };
      if (!p) return;
      if (m.nameColor === "" || isNameColorId(m.nameColor)) p.nameColor = m.nameColor as string;
      if (m.petDeco === "" || isPetDecoId(m.petDeco)) p.petDeco = m.petDeco as string;
    });
    this.onMessage("emote", (client, msg: unknown) => this.handleEmote(client, msg));
    this.onMessage("chat", (client, msg: unknown) => this.handleChat(client, msg));
    this.onMessage("nightReady", act((client, msg) => this.handleNightReady(client, msg)));
    this.onMessage("choosePerk", (client, msg: unknown) => this.handleChoosePerk(client, msg));
    this.onMessage("upgradeWeapon", act((client) => this.handleUpgradeWeapon(client)));
    this.onMessage("saveAndExit", (client) => this.handleSaveAndExit(client));
    this.onMessage("renameVillage", (client, msg: unknown) => this.handleRenameVillage(client, msg));
    this.onMessage("warp", act((client, msg) => this.handleWarp(client, msg)));
    // 18단계: 상점 · 가방
    this.onMessage("shopBuy", act((client, msg) => this.handleShopBuy(client, msg)));
    this.onMessage("shopSell", act((client, msg) => this.handleShopSell(client, msg)));
    // 27단계: 장비
    this.onMessage("gearEquip", (client, msg: unknown) => this.handleGear(client, "equip", msg));
    this.onMessage("gearUnequip", (client, msg: unknown) => this.handleGear(client, "unequip", msg));
    this.onMessage("gearSell", (client, msg: unknown) => this.handleGear(client, "sell", msg));
    this.onMessage("gearSalvage", (client, msg: unknown) => this.handleGear(client, "salvage", msg));
    this.onMessage("useItem", act((client, msg) => this.handleUseItem(client, msg)));
    // 29단계: 배치도 · 봇
    this.onMessage("bpBuy", (client, msg: unknown) => this.handleBlueprintBuy(client, msg));
    this.onMessage("bpCtl", (client, msg: unknown) => {
      const m = (msg ?? {}) as { op?: unknown; u?: unknown; dir?: unknown; at?: unknown };
      if (!this.state.players.has(client.sessionId)) return;
      // 71단계: [배치도 취소] 안 지은 유령 모두 지우기 (지은 건물은 그대로)
      if (m.op === "cancelAll") {
        const r = this.bots.cancelGhosts();
        this.broadcast("bpCancelled", { ...r, by: this.state.players.get(client.sessionId)?.name ?? "" });
        return;
      }
      this.bots.control(m.op, m.u, m.dir, parseBlueprintAt(m.at, this.mapTiles));
    });
    this.onMessage("botPref", (client, msg: unknown) => {
      if (this.state.players.has(client.sessionId)) this.bots.setPref((msg as { res?: unknown } | null)?.res);
    });
    // 29-2단계: 봇 역할 고르기 · 봇 설정 · 건물 잠금 ("봇이 건드리지 않기")
    this.onMessage("botRoles", (client, msg: unknown) => {
      if (this.state.players.has(client.sessionId)) this.bots.setRoles((msg as { roles?: unknown } | null)?.roles);
    });
    this.onMessage("botSet", (client, msg: unknown) => {
      if (!this.state.players.has(client.sessionId)) return;
      this.bots.setSettings(msg);
      this.mergeDirty = true; // 50단계: 자동 합치기를 켜면 바로 검사
    });
    // 30단계: 지금 창을 열어 쓰고 있는 건물 (봇이 철거하지 않게)
    this.onMessage("usingBld", (client, msg: unknown) => {
      const id = (msg as { id?: unknown } | null)?.id;
      if (typeof id === "string" && id && this.state.buildings.has(id)) this.usingBld.set(client.sessionId, id);
      else this.usingBld.delete(client.sessionId);
    });
    this.onMessage("botLock", (client, msg: unknown) => {
      if (!this.state.players.has(client.sessionId)) return;
      const id = (msg as { id?: unknown } | null)?.id;
      const b = typeof id === "string" ? this.state.buildings.get(id) : undefined;
      if (!b) return;
      b.botLock = !b.botLock;
      client.send("botLocked", { id, on: b.botLock, name: BUILDINGS[b.kind as BuildingKind]?.name ?? b.kind });
    });
    if (config.debugCommands) {
      this.onMessage("debug", (client, msg: unknown) => this.handleDebug(client, msg));
      console.log(`[room ${this.roomId}] ⚠️ DEBUG_COMMANDS 켜짐`);
    }

    console.log(`[room ${this.roomId}] created`);
  }

  /** 55단계: 강퇴된 사람 (플레이어 id) — 이 방(판)에는 다시 못 들어옴 */
  private kicked = new Set<string>();

  /** 55단계: 강퇴된 사람은 들어오기 전에 막음 */
  async onAuth(_client: Client, options?: { pid?: unknown }, context?: { ip?: unknown }) {
    if (isPlayerId(options?.pid) && this.kicked.has(options.pid)) throw new ServerError(4403, "강퇴되어 이 판에는 다시 들어갈 수 없어요");
    // 68단계: 같은 사람 id 는 한 번에 한 곳에서만 — 먼저 들어온 쪽(다른 방 · 같은 방 모두)을 내보내고, 나갈 때까지 잠깐 기다림
    //         (먼저 쪽이 나가며 남긴 진행을 새로 들어온 쪽이 이어받음)
    if (isPlayerId(options?.pid) && !(await GameRoom.takeOver(options.pid))) throw new ServerError(4409, "이미 다른 곳에서 접속 중이에요. 잠시 뒤 다시 해 주세요");
    // 55-8단계: 업적(숨은 친구 해금) 기록을 미리 읽어 둠 — 들어오자마자 직업을 고를 수 있게
    const ach = isPlayerId(options?.pid) ? await endlessLedger.getAch(options.pid).catch(() => emptyAchStats()) : emptyAchStats();
    return { ach, ip: typeof context?.ip === "string" ? context.ip : "" };
  }

  onJoin(client: Client, options?: { levels?: unknown; cls?: unknown; name?: unknown; pid?: unknown; hat?: unknown; nameColor?: unknown; petDeco?: unknown; pets?: unknown; gear?: unknown; bots?: unknown }) {
    const player = new Player();
    player.color = this.nextFreeColor();
    player.name = sanitizeName(options?.name) || `P${player.color + 1}`;
    const spawn = this.adv ? this.adv.villageSpot() : this.findSpawnPoint();
    player.x = spawn.x;
    player.y = spawn.y;

    // 환생 능력치: 최대치를 넘는 등 잘못된 값이면 통째로 거부하고 0 레벨로 시작
    let levels = emptyLevels();
    if (options?.levels !== undefined) {
      const checked = validateLevels(options.levels);
      if (checked.ok) levels = this.state.noRebirth ? emptyLevels() : checked.levels;
      else {
        client.send("statsRejected", { reason: checked.reason });
        console.log(`[room ${this.roomId}] ${client.sessionId} stats rejected: ${checked.reason}`);
      }
    }
    // 직업: 지난번 고른 직업으로 시작하고, 직업 선택 화면에서 확정 (picking 동안은 바꿀 수 있음)
    player.cls = isClassId(options?.cls) ? options.cls : DEFAULT_CLASS;
    // 15단계: 꾸미기 모자 (업적 보상, 브라우저에 저장 → 이름만 검사)
    player.hat = isHatId(options?.hat) ? options.hat : "";
    player.nameColor = isNameColorId(options?.nameColor) ? options.nameColor : "";
    player.petDeco = isPetDecoId(options?.petDeco) ? options.petDeco : "";
    player.picking = true;
    const rt: PlayerRuntime = {
      queue: [], lastQueuedSeq: 0, lastAttackAt: 0, regen: 0, levels, gatherFrac: 0, skillReadyAt: 0,
      perk: perkStats(undefined), lvBonus: levelBonus(DEFAULT_CLASS, 1), lifeFrac: 0, nightRegen: 0, padReadyAt: 0, buffMul: 1, chillUntil: 0,
      pid: isPlayerId(options?.pid) ? options.pid : `s-${client.sessionId}`,
      gear: emptyTotals(),
      bots: this.state.noRebirth ? 0 : Math.max(0, Math.min(BOT_SHOP_MAX, Math.floor(Number(options?.bots) || 0))),
    };
    // 55-8단계: 업적으로 해금한 숨은 친구만 (서버 영구 기록 · 디버그로 연 것)
    const ach = (client.auth as { ach?: AchStats } | undefined)?.ach;
    player.unlocked = this.debugBits;
    for (const k of ach?.unlocked ?? []) player.unlocked |= HIDDEN_BIT[k];
    if (!this.classOpen(player.cls, player)) player.cls = DEFAULT_CLASS;
    this.resetPerks(player, rt);
    this.applyLevels(player, rt, levels);
    player.hp = player.maxHp;
    player.secondLife = levels.second_life > 0;
    // 68단계: 거의 동시에 두 곳에서 들어온 경우 — 먼저 들어온 쪽을 내보냄 (같은 방에 같은 사람 둘 없음)
    if (isPlayerId(rt.pid)) for (const o of GameRoom.sessionsOf(rt.pid)) o.room.kickElsewhere(o.sid);
    // 이어하기: 저장된 팀원이면 직업·능력·위치·처치 수를 되살림 (같은 id 가 이미 접속 중이면 새 사람으로)
    const back = this.state.gameOver || [...this.runtime.values()].some((r) => r.pid === rt.pid) ? undefined : this.absent.get(rt.pid);
    if (back) {
      this.absent.delete(rt.pid);
      this.restorePlayer(client.sessionId, player, rt, back);
    }
    // 판 첫날 낮에 들어오면 시작 자원 보너스도 넣어준다
    const firstDay = !back && !this.state.gameOver && this.state.day === config.startDay && this.state.phase === "day";
    if (firstDay) {
      this.addStock(startBonusFor(levels.startRes));
      this.state.meal += Math.round(levels.lunchbox * SPECIAL.lunchboxPerLv);
    }
    // 21단계: 생존 모드 — 브라우저에 저장된 내 펫들 (지난 판·다른 방에서 키운 펫도 데려옴)
    if (!this.adv && !back && !this.pets.has(client.sessionId)) this.carryPets(client.sessionId, player, options?.pets);
    // 21단계 환생 "펫 간식 주머니": 판(세계)에 새로 들어올 때 펫 쿠키
    if (!back && (firstDay || this.adv) && levels.pet_cookie > 0) this.bagAdd(player, "pet_cookie", Math.round(levels.pet_cookie * SPECIAL.petCookiePerLv));

    this.state.players.set(client.sessionId, player);
    this.syncHost();
    this.runtime.set(client.sessionId, rt);
    this.grantSafe(client.sessionId);
    // 62단계: 별빛 무대 중이면 무대로 · 소용돌이 중이면 같이 감
    if (this.dim) {
      this.dimPlaceJoiner(client.sessionId);
      this.clock.setTimeout(() => {
        if (!this.clients.some((c) => c === client) || !this.dim) return;
        const sk = this.state.run.sky;
        client.send("skyDim", { stage: this.dim.stage, ms: Math.max(0, this.dim.until - this.gameTime), x: sk.dimX, y: sk.dimY, r: sk.dimR, join: true });
      }, 900);
    }
    // 27단계: 장비 — 이어하기면 저장한 것 (69단계: 판이 끝나면 사라지는 게 기본 — GEAR_CARRY_BETWEEN_RUNS 를 켜야 브라우저에 저장된 것을 가져옴)
    if (back?.gear) this.gear.load(client.sessionId, back.gear, player.cls);
    else if (GEAR_CARRY_BETWEEN_RUNS && !this.adv && !this.state.noRebirth) this.gear.load(client.sessionId, options?.gear, player.cls);
    this.gear.changed(client.sessionId);
    this.clock.setTimeout(() => this.clients.some((c) => c === client) && this.gear.resend(client.sessionId), 900);
    if (firstDay) this.placeFreeBuildings(client.sessionId, player, levels.free_building);
    // 16단계 모험 모드: 탐험 안개 전체 + 주변 청크 바로 불러오기
    if (this.adv) {
      client.send("fogInit", this.adv.fogInit());
      this.adv.syncChunksNow();
    }
    // 판 도중에 들어오면 지난 날들의 경험치를 따라잡기로 (최대 5일치) — 모험 모드는 레벨이 계속 남으므로 없음
    if (!this.state.gameOver && !back && !this.adv) this.addXp(client.sessionId, LEVEL.dayXp * Math.min(LEVEL.catchUpDays, this.state.day - config.startDay), true);
    // 클라이언트가 화면을 다 준비한 뒤 받도록 조금 늦게
    if (back) this.clock.setTimeout(() => this.clients.some((c) => c === client) && client.send("resumed", { day: this.state.day }), 1000);
    this.monsters.markDirty();
    this.monsters.rescaleBosses();
    // 45단계: 결투 중에 들어오면 관중석으로 (화면 준비 뒤)
    if (this.duels.active) this.clock.setTimeout(() => this.clients.some((c) => c === client) && this.duels.sendSnapshot(client), 1000);
    if (this.masterDrops.length) this.clock.setTimeout(() => this.clients.some((c) => c === client) && this.sendMasterDrops(client), 1000);
    // 54단계: 지난 판에서 못 받은 무한 점수 (창을 닫았거나 끊겼던 판) + 지금 판의 쌓인 점수 표시
    void this.endlessOnJoin(client, rt.pid);
    void this.skyTitleOnJoin(client, rt.pid);
    void this.nameRankOnJoin(client, rt.pid);
    if (ach) this.clock.setTimeout(() => this.clients.some((c) => c === client) && client.send("achInfo", { stats: ach }), 600);
    // 60단계: 30일 히든 보스가 와 있으면 지금 별가루 자리
    if (this.sky.active) this.clock.setTimeout(() => this.clients.some((c) => c === client) && client.send("skyDust", { list: this.sky.dustList() }), 800);
    console.log(`[room ${this.roomId}] ${client.sessionId} joined (${this.clients.length}/${this.maxClients})`);
  }

  onLeave(client: Client) {
    this.adminSids.delete(client.sessionId);
    this.elsewhereSids.delete(client.sessionId);
    // 나간 사람의 진행은 기억해 두고 (다시 들어오면 이어서), 건물 주인도 플레이어 id 로
    const leaving = this.state.players.get(client.sessionId);
    const lrt = this.runtime.get(client.sessionId);
    if (lrt) void this.flushAch(client.sessionId, lrt);
    if (leaving && lrt && !this.state.gameOver) {
      this.absent.set(lrt.pid, this.snapshotPlayer(leaving, lrt, client.sessionId));
      this.state.buildings.forEach((b) => {
        if (b.owner === client.sessionId) b.owner = lrt.pid;
      });
    }
    this.usingBld.delete(client.sessionId);
    this.pets.remove(client.sessionId); // 다시 들어오면 저장해 둔 펫으로 되살림
    this.gear.remove(client.sessionId);
    this.adv?.forgetPlayer(client.sessionId);
    this.closePortal(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.runtime.delete(client.sessionId);
    this.syncHost();
    // 53단계: 고르던 방장이 나가면 다음 사람이 방장
    if (this.endlessAsk && this.endlessHost === client.sessionId) this.endlessHost = this.hostSid();
    this.monsters.markDirty();
    this.monsters.rescaleBosses();
    if (this.state.players.size === 0) this.state.paused = false;
    this.checkGameOver();
    this.updateNightReady();
    console.log(`[room ${this.roomId}] ${client.sessionId} left`);
  }

  /** 54단계: 끝난 판을 억지로 열려다 막힌 방 — 저장하지 않음 */
  private runClosed = false;

  async onDispose() {
    GameRoom.live.delete(this);
    // 모두 나가면 마지막 상태를 저장 (게임 오버면 저장 안 함)
    if (!this.state.gameOver && this.absent.size > 0) await this.saveGame("leave").catch(() => undefined);
    await this.saving.catch(() => undefined);
    console.log(`[room ${this.roomId}] disposed`);
  }

  // ───────────────────────── 시뮬레이션 ─────────────────────────

  /** 46단계: 상태 보내기(직렬화 · 바뀐 값만) 시간도 잰다 */
  override broadcastPatch() {
    const t0 = performance.now();
    const r = super.broadcastPatch();
    prof.once("sync(patch)", performance.now() - t0);
    return r;
  }

  private update() {
    // 0) 일시정지: 아무것도 움직이지 않음 (13-A: 시간 제한 없이 누가 풀 때까지 계속 멈춤)
    if (this.state.paused) return;
    // 45단계: 결투 중엔 바깥 세상(몬스터 · 시간 · 밤 진행)이 멈추고 결투만 돌아감
    if (this.duels.active) return this.duels.tick(TICK_MS);
    this.gameTime += TICK_MS;
    const now = this.gameTime;
    // 62단계: 우주 차원 — 마을(몹 · 습격 · 배고픔 · 건설 · 날짜 · 밤 시간)은 멈추고 차원 싸움만 돎
    if (this.dim) return this.updateDim(now);
    this.duels.syncGloves();
    this.updateSafe();
    this.updateDark(now);
    this.updateMasterDrops(now);
    this.updateArrowRains(now);
    this.updateGiants(now);
    this.updateSwaps(now);

    // 1) 이동: 클라이언트가 보낸 입력을 순서대로 같은 moveStep 으로 처리 (서버 권한)
    prof.start("players");
    this.movePlayers(now);
    prof.stop("players");
    // 2) 끝남 → 55단계: 자동 새 판 없음 (방장이 [다시 시작] / [타이틀로])
    if (this.state.gameOver) return;
    this.updateAfterPlayers(now);
  }

  /** 1) 이동: 클라이언트가 보낸 입력을 순서대로 같은 moveStep 으로 처리 (서버 권한) */
  private movePlayers(now: number) {
    this.state.players.forEach((player, sessionId) => {
      const rt = this.runtime.get(sessionId);
      if (!rt) return;
      // 45단계: 결투에 져서 어질어질 — 움직이지 못함 (입력은 받은 걸로 처리해 화면이 기다리지 않게)
      if (player.dazed && this.duels.isDazed(sessionId)) {
        const last = rt.queue[rt.queue.length - 1];
        if (last) player.lastSeq = last.seq;
        rt.queue.length = 0;
        return;
      }
      for (let i = 0; i < MAX_INPUTS_PER_TICK && rt.queue.length > 0; i++) {
        const input = rt.queue.shift()!;
        const chill = (player.chilled && !player.dead ? CHILL_MUL : 1) * (player.onIce && !player.dead ? GUARDIAN_GIMMICK.frost.iceSpeedMul : 1);
        const haste = (player.speedSec > 0 && !player.dead ? POTION.speed.mul : 1) * (player.dark && !player.dead ? DARKNESS.speedMul : 1);
        // 21단계: 대시 (입력에 실려 와서 클라이언트 예측과 같은 틱에 같은 만큼 움직임)
        // 42단계: 오늘의 영감 "낮잠" 중엔 대시도 못 함 (클라이언트 예측도 같음)
        if (input.d && !(player.paint & PAINT_BIT.nap)) this.startDash(sessionId, player, rt, input.d, !!input.f);
        let boost: { x: number; y: number } | undefined;
        if ((rt.dashLeft ?? 0) > 0 && (input.b || input.d) && rt.dashDir) {
          const step = dashStepDistance(player.cls);
          boost = { x: rt.dashDir.x * step, y: rt.dashDir.y * step };
          rt.dashLeft!--;
        }
        const next = moveStep(player.x, player.y, input, TICK_DT, this.world, player.dead, speedFor(rt.levels.speed) * perkSpeedMul(player.perks) * chill * haste * (classOf(player.cls).speedMul ?? 1) * (1 + player.gearSpd / 100) * paintSpeedMul(player.paint) * (player.fast ? ADMIN_FAST_MUL : 1) * this.state.run.speed, boost);
        if (boost && rt.gear.fx.includes("flame")) this.dropFlame(sessionId, rt, player.x, player.y);
        if (boost) this.dashShove(sessionId, player, rt, next);
        player.x = next.x;
        player.y = next.y;
        player.lastSeq = input.seq;
      }
      this.unstick(player);
      this.refillDash(player, rt, now);
      if (player.chilled && (now >= rt.chillUntil || player.dead)) player.chilled = false;
      this.checkTeleport(sessionId, player, rt, now);
      // 버프 깃발 범위
      rt.buffMul = player.dead ? 1 : this.structures.buffAt(player.x, player.y);
      player.buffed = rt.buffMul > 1;
    });
  }

  /** 이동 뒤 나머지 (오라 · 낮밤 · 몹 · 건물 · 회복 · 자원) */
  private updateAfterPlayers(now: number) {
    // 2.5) 13-B 유니콘 반짝이 오라: 1초마다 주변 동료(본인 포함) 체력 3~5 회복
    if (now - this.lastAuraAt >= 1000) {
      this.lastAuraAt = now;
      this.state.players.forEach((u, uid) => {
        const aura = classOf(u.cls).aura;
        if (!aura || u.dead) return;
        // 14단계: 레벨업 보너스(레벨마다 +1) + 능력 "반짝반짝"
        const urt = this.runtime.get(uid);
        const extra = (urt?.lvBonus.auraHeal ?? 0) + (urt?.perk.auraHeal ?? 0);
        const radius = aura.radius * (1 + (urt?.perk.auraRadius ?? 0));
        const healed: string[] = [];
        this.state.players.forEach((p, pid) => {
          if (p.dead || p.hp >= p.maxHp || Math.hypot(p.x - u.x, p.y - u.y) > radius) return;
          p.hp = Math.min(p.maxHp, p.hp + extra + aura.healMin + Math.floor(Math.random() * (aura.healMax - aura.healMin + 1)));
          healed.push(pid);
        });
        const ev: AuraEvent = { id: uid, radius, healed };
        this.broadcast("aura", ev);
      });
    }

    // 3) 낮/밤 (16단계 모험 모드: 밤 웨이브 없이 어두워지기만)
    // 59-2단계: 운영자 시간 빠르기 (0 = 멈춤 · ×2 · ×5)
    this.state.phaseLeft = Math.max(0, this.state.phaseLeft - TICK_MS * this.adminTime);
    this.adminTick();
    if (this.state.phaseLeft === 0) {
      if (this.state.phase === "day") this.adv ? this.startAdventureNight() : this.startNight();
      else this.startDay(this.state.day + 1);
    }
    prof.start("world");
    if (this.adv) this.updateAdventure(now);
    // 27단계: 떨어진 장비 줍기 · 전설 불길
    this.gear.update();
    if (this.flames.length > 0) this.updateFlames(now);
    if (this.rivals) {
      if (!this.adv) this.updateSurvivalRival();
      else this.updateRivalRebuild();
      this.rivals.update(TICK_MS, this.adv ? 1 : SURVIVAL_RIVAL.incomeMul);
      this.syncRivalSites();
    }

    // 4) 몬스터 / 건물 (건설, 함정, 포탑, 생산, 치료)
    this.updateTaunts(now);
    this.updatePuzzle(now);
    this.updatePaint(now);
    this.updateBoxes(now);
    this.updateHunger(TICK_MS);
    prof.stop("world");
    prof.start("monsters");
    this.monsters.update(TICK_MS, now);
    // 56단계: 무한 생존 히든 보스 (등장 시각 확인 · 몸 · 공격 판정)
    if (!this.adv) {
      this.updateSkyTrigger();
      this.sky.update(TICK_MS);
    }
    // 60단계: 히든 보스가 없으면 든 별가루도 없음 · 별 사냥 노포도 사라짐
    if (!this.sky.active) this.state.players.forEach((p) => p.starDust > 0 && (p.starDust = 0));
    this.updateBallistas(now);
    prof.stop("monsters");
    prof.start("events+pets");
    this.fieldEvents.update(TICK_MS);
    this.pets.update(TICK_MS, this.state.phase === "night");
    prof.stop("events+pets");
    prof.start("bots");
    if (!this.state.gameOver) this.bots.update(TICK_MS);
    // 50단계: 자동 합치기 (건물이 바뀌었을 때만, 1초에 한 번까지)
    if (this.mergeDirty && this.gameTime >= this.mergeCheckAt) {
      this.mergeCheckAt = this.gameTime + MERGE.autoCheckMs;
      prof.start("autoMerge");
      this.autoMergeCheck();
      prof.stop("autoMerge");
    }
    prof.stop("bots");
    prof.start("structures");
    this.updateDecor();
    this.structures.update(TICK_MS, now);
    prof.stop("structures");
    if (this.state.finalState === 1 && !this.monsters.finalSummoning) this.state.finalState = 2;
    // 밤 정리: 남은 몬스터 0 + 습격·보스 끝 → 아침 투표 가능 (모험 모드는 없음)
    const dawn = !this.adv && this.state.phase === "night" && this.monsters.nightCleared();
    if (dawn !== this.state.dawnVote) {
      this.state.dawnVote = dawn;
      if (!dawn) this.resetNightReady();
      else this.updateNightReady();
    }

    // 5) 체력 회복: 낮 기본 회복 + 능력 "끈기" (밤에도)
    const day = this.state.phase === "day";
    this.state.players.forEach((p, id) => {
      const rt = this.runtime.get(id);
      if (!rt || p.dead || p.hp >= p.maxHp) return;
      // 36단계: 배고픔 0 이면 저절로 회복하지 않음 (낮 기본 회복·끈기 모두) → 먹어야 다시 회복
      if (p.hunger <= 0) return;
      const perSec = (day ? DAY_REGEN_PER_SEC : 0) + rt.perk.regen;
      if (perSec <= 0) return;
      rt.regen += perSec * TICK_DT;
      if (rt.regen >= 1) {
        const add = Math.floor(rt.regen);
        rt.regen -= add;
        p.hp = Math.min(p.maxHp, p.hp + add);
      }
    });

    // 6) 자원 재생
    this.respawnAt.forEach((at, id) => {
      if (now < at) return;
      const node = this.state.resources.get(id);
      if (!node) return void this.respawnAt.delete(id);

      const def = RESOURCES[node.kind as ResourceKind];
      let blocked = false;
      this.state.players.forEach((p) => {
        if (Math.hypot(p.x - node.x, p.y - node.y) < def.radius + PLAYER_RADIUS + 2) blocked = true;
      });
      this.monsters.forEachNear(node.x, node.y, 48, (_id, m) => {
        if (Math.hypot(m.x - node.x, m.y - node.y) < def.radius + m.radius + 2) blocked = true;
      });
      if (blocked) {
        this.respawnAt.set(id, now + 2000); // 누가 서 있으면 잠시 뒤 다시 시도
        return;
      }
      node.hp = def.hp;
      node.alive = true;
      this.respawnAt.delete(id);
      this.monsters.markDirty();
    });
  }

  private startNight() {
    this.state.dawnVote = false;
    // 몹 조합(featured)을 먼저 정해 두고 밤으로 (밤 시작 안내에 표시)
    const wave = this.monsters.startWave(this.state.day, this.state.players.size, config.nightMs);
    this.state.phase = "night";
    this.state.phaseDuration = config.nightMs;
    this.state.phaseLeft = config.nightMs;
    this.resetNightReady();
    // 환생 "밤의 보호막"
    this.state.players.forEach((p, id) => {
      const rt = this.runtime.get(id);
      if (rt && !p.dead) p.shield = nightShieldFor(rt.levels.night_shield);
    });
    // 14단계 15일 엔딩: 15일차 밤이면 끝판왕이 저절로 (아직 안 불렀을 때만, 피해량 3배)
    if (this.state.day >= FINAL.autoDay && this.state.finalState === 0 && !this.state.endlessFrom) {
      this.state.finalState = 1;
      this.monsters.summonFinal(FINAL.autoDamageMul, true);
      const e: FinalSummonEvent = { by: "", inMs: FINAL.summonDelayMs, auto: true };
      this.broadcast("finalSummon", e);
      console.log(`[room ${this.roomId}] day ${this.state.day}: final boss arrives (auto, dmg x${FINAL.autoDamageMul})`);
    }
    console.log(
      `[room ${this.roomId}] day ${this.state.day} night: ${wave.count} monsters + raid ${wave.raidCount}` +
        ` (hp x${wave.hpMultiplier.toFixed(2)}, dmg x${wave.damageMultiplier.toFixed(2)}, speed x${wave.speedMultiplier.toFixed(2)}, elite ${Math.round(wave.eliteChance * 100)}%)` +
        `${wave.boss ? ` + boss ${wave.boss}` : ""}${wave.featured.length ? ` featured ${wave.featured.join(",")}` : ""}`,
    );
  }

  private startDay(day: number) {
    this.state.day = day;
    // 18단계: 오늘의 특가 (하루마다 바뀜)
    if (this.adv) this.state.deals = dailyDeals(this.adv.seed, day).join(",");
    // 19단계: 우체통에 오늘의 편지
    this.state.buildings.forEach((b) => {
      if (b.kind === "deco_mailbox" && b.progress >= 100) b.letter = true;
    });
    this.state.phase = "day";
    this.state.phaseDuration = config.dayMs;
    this.state.phaseLeft = config.dayMs;
    // 55단계: 아침마다 제단 체력 가득 (날이 갈수록 최대 체력이 늘어남)
    this.resetAltar();
    // 아침: 몬스터는 사라지고 (둥지 몬스터·끝판왕은 남음), 쓰러진 플레이어는 부활
    this.state.dawnVote = false;
    if (!this.adv) {
      this.monsters.clearAll(true);
      this.fieldEvents.monstersCleared();
    }
    this.state.players.forEach((p, id) => {
      p.shield = 0; // 밤의 보호막은 그 밤만
      if (!p.dead || this.adv) return; // 모험 모드: 부활은 따로 (몇 초 뒤 마을에서)
      p.dead = false;
      this.grantSafe(id);
      p.hp = p.maxHp;
      // 침대가 있으면 침대에서 부활 (내 침대 우선)
      const bed = this.structures.spawnPointFor(id, p);
      if (bed) {
        p.x = bed.x;
        p.y = bed.y;
      }
      this.unstick(p); // 유령일 때 벽 안에 있었으면 가까운 빈칸으로
    });
    this.resetNightReady();
    // 14단계 하루 생존 보상: 밤을 버텼으면 모두에게 경험치 (레벨업하면 능력 선택) — 새 판 첫날 제외
    if (day > config.startDay && !this.state.gameOver && !this.restoring) {
      this.state.players.forEach((_p, id) => this.addXp(id, LEVEL.dayXp));
      // 29단계: 생존 모드는 상점이 없어서 — 밤을 버티면 별사탕 코인 (배치도 사기)
      if (!this.adv) {
        const coins = SURVIVAL_COINS.dawnBase + SURVIVAL_COINS.perDay * day;
        this.state.coins = Math.min(4_000_000_000, this.state.coins + coins);
        this.broadcast("dawnCoins", { coins });
      }
      // 54단계: 무한 생존 — 아침마다 지금 있는 사람마다 "쌓인 점수" 하루 더 (서버 장부에 저장)
      if (this.state.endlessFrom > 0) void this.bankEndlessDay();
      // 71단계: 이름 색 칭호 — 헬 15일 버티기 (15번째 밤을 넘긴 아침) · 무한 10/100/200일 넘기기
      if (!this.adv) {
        if (this.state.difficulty === "hell" && day - 1 >= NAME_RANK_RULE.hellDays) this.awardNameRank(1, `헬 ${NAME_RANK_RULE.hellDays}일 버티기`);
        const en = endlessDay(day, this.state.endlessFrom);
        const er = endlessRankFor(en);
        if (er > 0) this.awardNameRank(er, `무한 ${en}일 넘기기`);
      }
      // 10단계: 아침마다 자동 저장
      void this.saveGame("dawn").catch(() => undefined);
    }
  }

  /** 새 판: 맵/건물/자원/몬스터 초기화 */
  private newGame() {
    this.state.adminUsed = false; // 55-12단계: 새 판은 깨끗하게
    this.playMs = 0; // 71단계: 플레이 시간도 새로
    this.state.run.playSec = 0;
    this.sky.reset();
    if (this.dim) this.dimRestore(this.dim, false);
    this.skyDone = 0;
    this.skyFox = 0;
    this.monsters.clearAll();
    this.fieldEvents.reset();
    this.combos.clear();
    // 27단계: 떨어진 장비는 치움 · 69단계: 장비는 그 판에서만 (GEAR_CARRY_BETWEEN_RUNS 를 켜면 다음 판에도 그대로)
    this.gear.clearDrops();
    if (!GEAR_CARRY_BETWEEN_RUNS) this.gear.clearAll();
    this.flames = [];
    for (const id of [...this.state.buildings.keys()]) this.state.buildings.delete(id);
    this.occupancy.clear();
    this.structures.clear();
    for (const id of [...this.state.resources.keys()]) this.state.resources.delete(id);
    this.respawnAt.clear();
    this.generateResources();
    // 21단계: 펫은 판이 끝나도 그대로 (플레이어별로 브라우저에도 저장돼서 다른 방에도 데려감)
    this.buildXpAwards.clear();
    this.recentDemolish.clear();

    this.gameNumber++;
    this.runId = GameRoom.newRunId(); // 54단계
    this.scoreHelper = 0;
    this.scoreBosses = 0;
    this.runtime.forEach((rt) => (rt.directKills = 0));
    this.state.players.forEach((p) => (p.hunger = HUNGER.max));
    // 21단계: 게임이 끝난 화면에서 고른 다음 판 난이도
    if (isGameDifficulty(this.state.nextDifficulty)) this.state.difficulty = this.state.nextDifficulty;
    this.state.nextDifficulty = "";
    this.absent.clear(); // 새 판: 지난 판 팀원 진행은 버림
    this.state.weaponLevel = 0;
    // 수호자 진행 상황은 한 판 안에서만
    this.state.guardiansDown = 0;
    this.state.cores = 0;
    this.state.finalState = 0;
    this.state.victory = false;
    this.state.paused = false;
    // 59-2단계: 운영자 시간 빠르기 · 몹 멈춤은 새 판에서 원래대로
    this.adminTime = 1;
    this.adminFrozen = false;
    // 53단계: 무한 생존 끝
    this.state.endlessFrom = 0;
    this.endlessAsk = false;
    this.endlessHost = "";
    this.clearPts.clear();
    // 시작 자원은 기본 자원(목재·돌·철광석·철·식량)만
    for (const id of RESOURCE_TYPE_IDS) this.state[id] = id === "meal" || RESOURCE_TYPES[id].hideWhenZero ? 0 : config.startResources;
    this.state.players.forEach((p, id) => {
      const rt = this.runtime.get(id);
      if (rt) this.resetPerks(p, rt);
    });
    this.updateStorageCap();
    this.state.gameOver = false;
    this.state.run.restartIn = 0;
    this.state.run.lost = "";
    this.state.run.altarHp = 0;
    this.startDay(config.startDay);
    this.setupSurvivalRival();
    this.bots.reset();

    this.state.players.forEach((p, id) => {
      const rt = this.runtime.get(id);
      if (rt) {
        // 판 도중에 바꾼 환생 능력치는 새 판부터
        if (rt.pending) this.applyLevels(p, rt, rt.pending);
        rt.pending = undefined;
        rt.gatherFrac = 0;
        rt.skillReadyAt = 0;
        // 48단계 명화 낙하: 한 판에 5번 · 쿨타임도 새 판에서 처음부터
        rt.skill4ReadyAt = 0;
        rt.skill4Used = 0;
        rt.padReadyAt = 0;
        rt.onPad = undefined;
        this.addStock(startBonusFor(rt.levels.startRes));
        if (rt.levels.pet_cookie > 0) this.bagAdd(p, "pet_cookie", Math.round(rt.levels.pet_cookie * SPECIAL.petCookiePerLv));
        this.state.meal += Math.round(rt.levels.lunchbox * SPECIAL.lunchboxPerLv);
        p.secondLife = rt.levels.second_life > 0;
      }
      const spawn = this.findSpawnPoint();
      p.x = spawn.x;
      p.y = spawn.y;
      this.pets.moveTo(id, p.x - PET.followDist, p.y);
      p.hp = p.maxHp;
      p.dead = false;
      p.kills = 0;
      p.ready = false;
      p.shield = 0;
      p.poisoned = false;
      p.chilled = false;
    });
    if (config.nests) this.monsters.spawnNests();
    // 환생 "시작 건물"
    this.state.players.forEach((p, id) => {
      const rt = this.runtime.get(id);
      if (rt) this.placeFreeBuildings(id, p, rt.levels.free_building);
    });
    this.resetNightReady();
    this.monsters.markDirty();
  }

  /**
   * 살아있는 플레이어가 건물/자원에 끼어 있으면 가장 가까운 빈칸으로 밀어낸다.
   * (보통 이동 중 충돌 처리로 겹치지 않지만, 유령 상태로 벽 안에 있다가 부활하는 등의 경우 대비.
   *  좁은 틈에서 살짝 눌리는 정도(6px 이하)는 무시)
   */
  /** 68단계: 막 완성된 건물 칸에 몸이 걸친 사람 · 도우미 봇을 가장 가까운 빈자리로 */
  private pushOutOfBuilding(id: string) {
    const b = this.state.buildings.get(id);
    if (!b || !blocksMover(b.kind, "player")) return;
    const tiles = buildingTiles(b.kind as BuildingKind, b.tx, b.ty);
    const hit = (x: number, y: number) => tiles.some((t) => circleIntersectsTile(x, y, PLAYER_RADIUS, t.tx, t.ty));
    this.state.players.forEach((p) => {
      if (p.dead || !hit(p.x, p.y)) return;
      const spot = findFreeSpot(p.x, p.y, PLAYER_RADIUS, this.world, "player");
      p.x = spot.x;
      p.y = spot.y;
      this.pushedOut++;
    });
    this.state.bots.list.forEach((o) => {
      if (o.dead || !hit(o.x, o.y)) return;
      const spot = findFreeSpot(o.x, o.y, PLAYER_RADIUS, this.world, "player");
      o.x = Math.round(spot.x);
      o.y = Math.round(spot.y);
      this.pushedOut++;
    });
  }
  /** 테스트용: 완성될 때 밀어낸 수 */
  private pushedOut = 0;

  private unstick(p: Player) {
    if (p.dead || !isStuck(p.x, p.y, PLAYER_RADIUS, this.world, "player", 6)) return;
    const spot = findFreeSpot(p.x, p.y, PLAYER_RADIUS, this.world, "player");
    p.x = spot.x;
    p.y = spot.y;
  }

  private applyLevels(p: Player, rt: PlayerRuntime, levels: StatLevels) {
    // 21단계: 환생 능력 끄고 시작한 방은 모두 0 레벨 (환생 레벨·포인트는 플레이어에게 그대로 저장)
    if (this.state.noRebirth) levels = emptyLevels();
    rt.levels = levels;
    p.levels.clear();
    for (const id of STAT_IDS) p.levels.push(levels[id]);
    p.level = totalLevel(levels);
    this.refreshMaxHp(p, rt);
  }

  /** 최대 체력 = 환생 체력 + 직업 보너스 + 능력 */
  private refreshMaxHp(p: Player, rt: PlayerRuntime) {
    const base = maxHpFor(rt.levels.hp) + classOf(p.cls).hpBonus + rt.perk.maxHp + (rt.gear?.hp ?? 0);
    // 61단계 거인의 분노: 최대 체력 +50% (끝나면 원래대로)
    const giant = (rt.giantUntil ?? 0) > this.gameTime ? (rt.giantHpMul ?? 1) : 1;
    p.maxHp = Math.round(base * giant);
    p.hp = Math.min(p.hp, p.maxHp);
  }

  /** 환생 "시작 자원": 목재·돌 (보관 한도와 무관하게 넣어준다) */
  private addStock(amount: number) {
    this.state.wood += amount;
    this.state.stone += amount;
  }

  // ───────────────────────── 창고 ─────────────────────────

  private stock(): Stock {
    const s = {} as Stock;
    for (const id of RESOURCE_TYPE_IDS) s[id] = this.state[id];
    return s;
  }

  private pay(cost: Partial<Stock>) {
    for (const id of RESOURCE_TYPE_IDS) this.state[id] = Math.max(0, this.state[id] - (cost[id] ?? 0));
  }

  /** 창고에 넣기. 보관 한도를 넘는 만큼은 버려진다. 실제로 들어간 양을 돌려줌 */
  private gain(amount: Partial<Stock>): Partial<Stock> {
    const added: Partial<Stock> = {};
    for (const id of RESOURCE_TYPE_IDS) {
      const want = amount[id] ?? 0;
      if (want <= 0) continue;
      const room = Math.max(0, this.state.storageCap - this.state[id]);
      const got = Math.min(want, room);
      this.state[id] += got;
      if (got > 0) added[id] = got;
    }
    return added;
  }

  private updateStorageCap() {
    this.state.storageCap = BASE_STORAGE + this.structures.storageBonus();
  }

  /** 사냥: 몬스터를 잡으면 식량. 잡은 사람은 처치 수 +1. 보스는 큰 보상 */
  private onMonsterKilled(kind: MonsterKind, by: string, x: number, y: number, elite: boolean, id?: string) {
    // 22단계: AI 마을 건물·주민
    if (MONSTERS[kind]?.rival) {
      // 24단계: AI 플레이어 = 세기 + 그 AI 레벨만큼 경험치
      const who = id && kind === "rv_ai" ? this.rivals?.memberOf(id) : undefined;
      const lv = who?.mb.level ?? 1;
      const mult = who?.v.mult ?? 2;
      // 27단계: 벽·탑·포탑 등 AI 기지 건물은 낮은 확률로 장비 (촌장 집·전초기지 깃발은 따로)
      const part = id && MONSTERS[kind].structure ? this.rivals?.partOf(id) : undefined;
      if (id && this.rivals) this.rivals.onKilled(id, by);
      if (part && part.role === "part" && this.state.players.has(by)) this.dropGearAll(x, y, part.v.mult, 0, GEAR_DROP.rivalPart);
      const p = this.state.players.get(by);
      if (!MONSTERS[kind].structure) this.countScoreKill(by);
      if (p && !MONSTERS[kind].structure) {
        p.kills++;
        this.addXp(by, Math.round(RIVAL_XP.resident * mult + RIVAL_XP.perAiLevel * (lv - 1)));
      } else if (p) this.addXp(by, RIVAL_XP.building);
      return;
    }
    // 24단계: AI 플레이어가 잡은 몬스터 → 그 AI 경험치 (우리 팀 식량·처치 수 아님)
    if (this.rivals && this.monsters.isAi(by)) {
      this.rivals.giveXpTo(by, killXp(kind, elite) * AI_TEAM.killXpMul);
      return;
    }
    // 25단계: 끝까지 쫓아오던 사냥꾼을 쓰러뜨림 → 모두에게 코인·경험치
    const hunterRegion = id && this.adv ? this.adv.hunterKilled(id) : null;
    if (hunterRegion !== null) {
      const coins = THRILL.hunter.coinsPerRegion * hunterRegion;
      const xp = THRILL.hunter.xpPerRegion * hunterRegion;
      this.state.coins += coins;
      this.state.players.forEach((_p, pid) => this.addXp(pid, xp));
      // 26단계: 환생 포인트
      const points = ADV_REBIRTH.hunterPerRegion * hunterRegion;
      this.grantRebirth(`hunter-${id}-${Math.round(this.gameTime)}`, points, `${REGIONS[hunterRegion]?.name ?? ""} 사냥꾼 처치`);
      this.broadcast("hunterDown", { region: hunterRegion, by: this.state.players.get(by)?.name ?? "", coins, xp, points });
    }
    // 17단계: 몬스터 진지를 부숨 → 정복 (처치 수·경험치는 정복 보상으로)
    if (kind === "camp") {
      this.adv?.conquerAt(x, y, by);
      return;
    }
    const p = this.state.players.get(by);
    if (p) p.kills++;
    this.countScoreKill(by);
    // 26단계: 연속 처치 콤보
    if (p) this.comboKill(by, kind, elite);
    // 27단계 전설 "생명": 처치하면 체력 회복
    const lrt = p ? this.runtime.get(by) : undefined;
    if (p && lrt?.gear.fx.includes("life") && !p.dead && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + Math.max(1, Math.round(p.maxHp * LEGEND.life.healFrac)));
    // 18단계 모험 모드: 가끔 별사탕 코인 (강한 지역일수록 자주·많이)
    if (this.adv) this.maybeDropCoins(x, y, elite);
    // 14단계: 일반 몬스터는 잡은 사람에게 경험치 (보스·수호자·끝판왕은 아래에서 모두에게)
    const krt = p && this.runtime.get(by);
    if (p && krt && !isBossKind(kind)) this.addXp(by, killXp(kind, elite));
    // 19단계: 펫과 같이 싸움 → 펫 경험치
    if (p) this.pets.onOwnerKill(by, x, y, isBossKind(kind) ? "boss" : elite ? "elite" : "normal");
    // 환생 "현상금": 확률로 기본 자원
    const brt = p && this.runtime.get(by);
    if (brt && brt.levels.bounty > 0 && Math.random() < Math.min(1, brt.levels.bounty * SPECIAL.bounty.chancePerLv)) {
      const res = (["wood", "stone", "ore"] as const)[Math.floor(Math.random() * 3)];
      this.gain({ [res]: SPECIAL.bounty.amount });
    }
    const food = Math.round(MONSTERS[kind].food * (p ? classOf(p.cls).huntFoodMul : 1) * (elite ? ELITE.foodMul : 1));
    if (food > 0) this.gain({ food });
    if (elite) this.onEliteKilled(kind, by, x, y);
    // 27단계: 정예 (특성마다 조금 더) · 사냥꾼 · 보스는 가끔 장비
    if (p) {
      const power = this.gearPowerAt(x, y);
      if (hunterRegion !== null) this.dropGearAll(x, y, power + 1, 1, GEAR_DROP.hunter);
      else if (isBossKind(kind)) this.dropGearAll(x, y, power + 2, 1, GEAR_DROP.boss);
      else if (elite) this.dropGearAll(x, y, power, 0, GEAR_DROP.elite + (id ? this.monsters.affixesOf(id).length : 0) * GEAR_DROP.elitePerAffix);
    }
    if (isGuardianKind(kind)) this.onGuardianKilled(kind, x, y);
    else if (kind === "overlord") this.onFinalKilled(x, y);
    else if (isBossKind(kind)) this.onBossKilled(kind, x, y);
  }

  /** 17단계: 진지 정복 — 팀 창고 보상(보관 한도 무시) + 모두에게 경험치, 둘레는 안전 구역 */
  private onCampConquered(site: AdvSiteDef, by: string) {
    const reg = REGIONS[site.region];
    for (const [id, amount] of Object.entries(reg.camp.reward) as [keyof Stock, number][]) this.state[id] += amount;
    this.state.players.forEach((_p, id) => this.addXp(id, reg.camp.xp));
    const coins = COIN.camp[site.region] ?? 0;
    this.state.coins += coins;
    // 26단계: 환생 포인트 (진지마다 한 번)
    const points = ADV_REBIRTH.campBase + ADV_REBIRTH.campPerRegion * site.region;
    this.grantRebirth(`camp-${site.id}`, points, `${reg.name} 진지 정복`);
    const e: CampConqueredEvent = { id: site.id, region: site.region, x: Math.round(site.x), y: Math.round(site.y), by: this.state.players.get(by)?.name ?? "", reward: reg.camp.reward as Record<string, number>, xp: reg.camp.xp, coins, points };
    this.broadcast("campConquered", e);
    this.floatAt(site.x, site.y - 70, "🌸 진지 정복!", "#ffb0d8");
    console.log(`[room ${this.roomId}] camp ${site.id} conquered`);
    void this.saveGame("auto").catch(() => undefined);
  }

  /** 17단계: 켜진 순간이동 돌 근처에서 → 다른 켜진 돌로 */
  private handleWarp(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    const adv = this.adv;
    if (!p || !adv || p.dead || p.picking) return;
    const from = adv.stoneNear(p.x, p.y);
    if (!from) return client.send("buildError", { reason: "순간이동 돌 가까이에서만 쓸 수 있어요" });
    const toId = (msg as { to?: unknown } | null)?.to;
    const to = typeof toId === "string" ? adv.site(toId) : undefined;
    if (!to || to.type !== "stone" || !adv.lit.has(to.id)) return client.send("buildError", { reason: "아직 켜지 않은 돌이에요 (먼저 가서 만져야 해요)" });
    if (to.id === from.id) return;
    const spot = findFreeSpot(to.x, to.y + 44, PLAYER_RADIUS, this.world, "player") ?? { x: to.x, y: to.y + 44 };
    const e: TeleportEvent = { id: client.sessionId, x1: Math.round(p.x), y1: Math.round(p.y), x2: Math.round(spot.x), y2: Math.round(spot.y) };
    p.x = spot.x;
    p.y = spot.y;
    this.broadcast("teleport", e);
    adv.syncChunksNow();
    adv.revealAround([p]);
    client.send("warped", { id: to.id, region: to.region });
  }

  /** 수호자 처치: 수호자의 핵 + 큰 보상 (팀 창고, 보관 한도 무시) + 모두 처치 수 + 능력 선택 */
  private onGuardianKilled(kind: string, x: number, y: number) {
    const index = NESTS.findIndex((n) => n.guardian === kind);
    if (index < 0 || this.state.guardiansDown & (1 << index)) return;
    this.state.guardiansDown |= 1 << index;
    this.state.cores++;
    this.scoreBosses++;
    for (const [id, amount] of Object.entries(GUARDIAN_REWARD.stock) as [keyof Stock, number][]) this.state[id] += amount;
    this.state.players.forEach((p) => {
      p.kills += GUARDIAN_REWARD.bonusKills;
      this.offerPerks(p, GUARDIAN_REWARD.perks);
    });
    this.state.players.forEach((_p, id) => this.addXp(id, LEVEL.guardianXp));
    const e: GuardianDefeatedEvent = {
      index, kind, reward: GUARDIAN_REWARD.stock as Record<string, number>, bonusKills: GUARDIAN_REWARD.bonusKills, perks: GUARDIAN_REWARD.perks, cores: this.state.cores,
    };
    this.broadcast("guardianDefeated", e);
    // 69단계: 그 판에 참여한 모두에게 장비 (같은 장비면 +1강)
    this.giveGuardianGear(index);
    // 65단계: 그 보스 구역에만 고급 자원이 솟아남
    this.bloomZone(index);
    this.floatAt(x, y - 50, `💠 수호자의 핵 (${this.state.cores}/${FINAL.coresNeeded})`, "#7fe0ff");
    console.log(`[room ${this.roomId}] guardian ${kind} defeated on day ${this.state.day} (cores ${this.state.cores})`);
  }

  /** 69단계: 수호자 보상 장비 — 지금 있는 모두 + 잠깐 나간 사람(돌아오면 받아 있음). 등급은 맵 난이도 */
  private giveGuardianGear(index: number, only?: string, base?: GearBase) {
    const r = GUARDIAN_GEAR.rarity[this.state.difficulty] ?? GUARDIAN_GEAR.rarity.normal;
    const salvageOf = () => GEAR.salvage[r] ?? {};
    const addSalvage = (mat: Record<string, number>) => this.gain(mat as Partial<Stock>);
    this.state.players.forEach((p, sid) => {
      if (only && sid !== only) return;
      const res = this.gear.reward(sid, r, p.cls, Math.random, base);
      const salvage = res.salvaged ? salvageOf() : undefined;
      if (salvage) addSalvage(salvage);
      const client = this.clients.find((c) => c.sessionId === sid);
      const ev: GuardianGearEvent = { index, item: res.item, name: gearName(res.item), enhanced: res.enhanced, salvaged: res.salvaged, salvage, equipped: res.equipped };
      client?.send("guardianGear", ev);
    });
    if (only) return;
    for (const a of this.absent.values()) {
      const saved = {
        eq: (a.gear?.eq ?? []).map((x) => sanitizeGear(x)).filter((x): x is Omit<GearItem, "id"> => !!x),
        bag: (a.gear?.bag ?? []).map((x) => sanitizeGear(x)).filter((x): x is Omit<GearItem, "id"> => !!x),
      };
      const res = this.gear.rewardSaved(saved, r, a.cls);
      if (res.salvaged) addSalvage(salvageOf());
      a.gear = saved;
    }
  }

  /** 끝판왕 처치 = 게임 클리어 (클리어 화면 + 큰 환생 포인트) */
  private onFinalKilled(x: number, y: number) {
    if (this.state.gameOver || this.state.endlessFrom > 0) return;
    this.floatAt(x, y - 60, "🏆 천둥 먹구름 왕 처치!", "#ffd84a");
    this.state.victory = true;
    this.state.gameOver = true;
    this.flushAllAch();
    this.state.finalState = 0;
    this.state.dawnVote = false;
    this.state.survivedDays = this.state.day;
    this.monsters.clearAll();
    const team = [...this.state.players.values()].map((p) => ({ name: p.name, kills: p.kills, cls: p.cls }));
    const e: GameClearEvent = { days: this.state.day, team, totalKills: team.reduce((s, t) => s + t.kills, 0) };
    this.broadcast("gameClear", e);
    console.log(`[room ${this.roomId}] GAME CLEAR on day ${this.state.day}`);
    this.sendRewards(FINAL.clearBonus);
    // 53단계: 축하 화면 뒤 "계속 살아남아 볼까요?" (생존 모드 · 방장이 고름 · 안 고르면 그대로 새 판)
    if (!this.adv) {
      this.endlessAsk = true;
      this.endlessHost = this.hostSid();
    }
  }

  /** 53단계: 방장 = 지금 방에 있는 사람 중 가장 먼저 들어온 사람 (55단계: state.run.host 로 모두에게 알림) */
  private hostSid(): string {
    const h = this.state.run.host;
    if (h && this.state.players.has(h)) return h;
    for (const id of this.state.players.keys()) return id;
    return "";
  }

  /** 55단계: 방장이 나가면 다음 사람 (들어온 순서) */
  private syncHost() {
    const h = this.state.run.host;
    if (h && this.state.players.has(h)) return;
    let next = "";
    for (const id of this.state.players.keys()) {
      next = id;
      break;
    }
    if (this.state.run.host !== next) this.state.run.host = next;
  }

  /** 53단계: 방장이 "계속하기" / "마을로 돌아가기" */
  private handleEndlessChoice(client: Client, msg: unknown) {
    if (!this.endlessAsk || !this.state.gameOver || this.adv) return;
    if (client.sessionId !== this.endlessHost) return;
    const go = (msg as { go?: unknown } | null)?.go === true;
    this.endlessAsk = false;
    this.endlessHost = "";
    if (!go) {
      // 마을로 돌아가기: 예전처럼 클리어 화면 → 새 판 (바로 시작 버튼 · 남은 시간)
      this.broadcast("endlessChosen", { go: false });
      return;
    }
    // 계속하기: 날짜가 이어지고 (무한 1일째부터), 쓰러진 사람은 일어남
    this.state.endlessFrom = this.state.day;
    // 71단계: 무한 모드 들어가기 → 하늘색 이름
    this.awardNameRank(2, "무한 모드 들어가기");
    this.state.gameOver = false;
    this.state.victory = false;
    this.state.run.restartIn = 0;
    this.state.players.forEach((p, id) => {
      p.ready = false;
      if (!p.dead) return;
      p.dead = false;
      p.hp = p.maxHp;
      this.grantSafe(id);
      const bed = this.structures.spawnPointFor(id, p);
      if (bed) {
        p.x = bed.x;
        p.y = bed.y;
      }
      this.unstick(p);
    });
    this.broadcast("endlessChosen", { go: true, from: this.state.endlessFrom });
    console.log(`[room ${this.roomId}] endless survival from day ${this.state.endlessFrom}`);
    void this.saveGame("endless").catch(() => undefined);
  }

  /** 엘리트 처치: 팀 창고에 자원 (보관 한도 안에서) + 잡은 사람 처치 수 보너스 */
  private onEliteKilled(kind: MonsterKind, by: string, x: number, y: number) {
    const got = this.gain(eliteReward(this.state.day));
    const p = this.state.players.get(by);
    if (p) p.kills += ELITE.bonusKills;
    const e: EliteKilledEvent = { x: Math.round(x), y: Math.round(y), kind, by, reward: got, bonusKills: p ? ELITE.bonusKills : 0 };
    this.broadcast("eliteKilled", e);
  }

  /** 보스 처치: 팀 창고에 희귀 자원(보관 한도 무시) + 모두 처치 수 + 능력 선택 하나 더 */
  private onBossKilled(kind: keyof typeof BOSSES, x: number, y: number) {
    const def = BOSSES[kind];
    this.scoreBosses++;
    for (const [id, amount] of Object.entries(def.reward) as [keyof Stock, number][]) this.state[id] += amount;
    this.state.players.forEach((p) => {
      p.kills += def.bonusKills;
      if (def.bonusPerk) this.offerPerks(p, 1);
    });
    this.state.players.forEach((_p, id) => this.addXp(id, LEVEL.bossXp));
    const e: BossDefeatedEvent = { kind, reward: def.reward, bonusKills: def.bonusKills, bonusPerk: def.bonusPerk };
    this.broadcast("bossDefeated", e);
    this.floatAt(x, y - 40, `👑 ${MONSTERS[kind].name} 처치!`, "#ffd84a");
    console.log(`[room ${this.roomId}] boss ${kind} defeated on day ${this.state.day}`);
  }

  /** 55단계: 제단이 맞음 — 체력이 0 이 되면 패배. 맞는 동안 화면 가장자리 알림 (ALTAR_HP.alertEveryMs 마다 한 번) */
  private altarAlertAt = -Infinity;
  altarGod = config.altarGod;
  /** 55단계 테스트용: 몹이 제단을 노리지 않게 (사람만 쫓는 예전 동작을 보는 옛 테스트) */
  altarNoAggro = false;
  private damageAltar(amount: number) {
    const run = this.state.run;
    if (this.adv || this.state.gameOver || run.altarHp <= 0 || amount <= 0) return;
    if (!this.altarGod) run.altarHp = Math.max(0, run.altarHp - Math.max(1, Math.round(amount)));
    if (this.gameTime - this.altarAlertAt >= ALTAR_HP.alertEveryMs) {
      this.altarAlertAt = this.gameTime;
      this.broadcast("altarHit", { hp: run.altarHp, max: run.altarMax });
    }
    if (run.altarHp <= 0) {
      console.log(`[room ${this.roomId}] altar destroyed on day ${this.state.day}`);
      this.gameOverNow("altar");
    }
  }

  /** 55단계: 그 날 제단 체력 (아침마다 가득) */
  private resetAltar() {
    const run = this.state.run;
    if (this.adv) {
      run.altarMax = 0;
      run.altarHp = 0;
      return;
    }
    run.altarMax = altarMaxHp(this.state.day, this.state.difficulty);
    if (ALTAR_HP.healAtDawn || run.altarHp <= 0) run.altarHp = run.altarMax;
    else run.altarHp = Math.min(run.altarHp, run.altarMax);
  }

  private checkGameOver() {
    if (this.adv || this.state.gameOver || this.state.players.size === 0) return;
    let anyAlive = false;
    this.state.players.forEach((p) => {
      if (!p.dead) anyAlive = true;
    });
    if (anyAlive) return;
    this.gameOverNow("dead");
  }

  /** 패배 (모두 쓰러짐 · 55단계: 제단이 부서짐) */
  private gameOverNow(why: "dead" | "altar") {
    if (this.adv || this.state.gameOver) return;
    // 56단계: 히든 보스와 싸우다 짐 → 여우신사 한마디 (보스는 조용히 사라짐)
    if (this.sky.active) {
      this.foxTaunt("lose");
      this.sky.reset();
    }
    // 62단계: 우주 차원에서 모두 쓰러짐 → 판이 끝남 (원래 자리로만 옮겨 둠 · 그때까지 쌓인 무한 점수는 받음)
    const inDim = !!this.dim;
    if (this.dim) {
      this.dimRestore(this.dim, false);
      this.broadcast("skyDim", { stage: 0, win: false });
    }
    this.state.gameOver = true;
    this.state.run.lost = inDim ? "sky" : why;
    this.flushAllAch();
    this.state.victory = false;
    this.state.dawnVote = false;
    this.state.survivedDays = this.state.day - 1;
    console.log(`[room ${this.roomId}] game over on day ${this.state.day}${this.state.endlessFrom ? ` (endless ${endlessDay(this.state.day, this.state.endlessFrom)})` : ""}`);
    if (this.state.endlessFrom > 0) this.sendEndlessRewards();
    else this.sendRewards();
  }

  /**
   * 53단계: 무한 생존이 끝남 — 최종 보스 점수(클리어 때 이미 받음)에 무한 하루마다 추가 점수.
   * 하루 점수는 1인당이라 혼자·함께 같음 (기존 규칙: 날짜 점수는 인원 보정 없음) · 난이도 배율 · 숨은 친구 +20%
   */
  private sendEndlessRewards(how?: "finish") {
    this.saving = this.saving.then(() => saves.remove(this.roomId)).catch((err) => console.error(`[room ${this.roomId}] save remove failed`, err));
    const runId = this.runId;
    const clients = [...this.clients];
    // 54단계: 장부에서 "쌓인 점수 − 이미 받은 점수" 만 (같은 사람이 두 창이어도 사람 id 로 한 번) · 판은 끝남으로
    void (async () => {
      await endlessLedger.end(runId).catch(() => undefined);
      const paid = new Set<string>();
      for (const client of clients) {
        const p = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!p || !rt) continue;
        // 같은 사람(사람 id)의 두 번째 창: 점수는 첫 창에만
        if (paid.has(rt.pid)) {
          client.send("notice", { text: "🦋 무한 점수는 다른 창에서 받았어요" });
          continue;
        }
        paid.add(rt.pid);
        const pay = this.state.adminUsed ? null : await endlessLedger.payout(runId, rt.pid, { hidden: !!classOf(p.cls).hidden }).catch(() => null);
        const best = await endlessLedger.getBest(rt.pid).catch(() => undefined);
        this.sendEndlessReward(client, pay, rt.pid, how, best, endlessDay(this.state.day, this.state.endlessFrom));
      }
    })();
  }

  /** 54단계: 무한 점수 지급 한 건을 환생 보상으로 보냄 (pay 가 없으면 0 점 — 이미 다 받음) */
  private sendEndlessReward(client: Client, pay: EndlessPayout | null, pid: string, how: "early" | "late" | "finish" | undefined, best: { solo: number; team: number } | undefined, daysNow: number) {
    const p = this.state.players.get(client.sessionId);
    const diffMul = pay?.diffMul ?? REBIRTH_SCORE.difficultyMul[this.state.difficulty as GameDifficulty] ?? 1;
    const bonus = pay?.points ?? 0;
    const days = pay?.to ?? daysNow;
    const reward: RebirthReward = {
      // 같은 지급(같은 판 · 같은 사람 · 같은 날까지)은 같은 id → 브라우저에서도 두 번 안 더함
      rewardId: `endless-${pay?.runId ?? this.runId}-${pid}-${pay ? `${pay.from}-${pay.to}` : "none"}`,
      survivedDays: this.state.survivedDays, kills: this.runtime.get(client.sessionId)?.directKills ?? 0, base: bonus, catchUp: 0, total: bonus,
      myLevel: p?.level ?? 1, teamAverage: p?.level ?? 1,
      endless: {
        days, bonus, clearPoints: how === "late" ? 0 : this.clearPts.get(pid) ?? 0, from: this.state.endlessFrom,
        humans: pay?.humans ?? Math.max(1, this.state.players.size), diffMul, paidDays: pay?.from ?? days, how, best,
      },
    };
    if (pay?.hidden && bonus > 0) {
      reward.hiddenBonus = hiddenBonusOf(reward.total);
      reward.total += reward.hiddenBonus;
    }
    this.sendRebirth(client, reward);
  }

  /** 54단계: 아침 — 지금 있는 사람마다 쌓인 날 +1 (장부), 각자 화면에 쌓인 점수 */
  private async bankEndlessDay() {
    if (this.state.adminUsed) return; // 55-12단계: 운영자 사용 판은 기록 없음
    const n = endlessDay(this.state.day, this.state.endlessFrom);
    if (n <= 0 || this.adv) return;
    const pids: { pid: string; hidden: boolean }[] = [];
    this.state.players.forEach((p, sid) => {
      const rt = this.runtime.get(sid);
      if (rt && isPlayerId(rt.pid)) pids.push({ pid: rt.pid, hidden: !!classOf(p.cls).hidden });
      // 55-8단계: 업적 — 무한 생존 하루 버팀 (그 자리에 있던 사람)
      if (rt) this.achAdd(rt, "endlessDays", 1);
    });
    const diffMul = REBIRTH_SCORE.difficultyMul[this.state.difficulty as GameDifficulty] ?? 1;
    const run = await endlessLedger.dawn(this.runId, n, pids, diffMul, this.state.players.size).catch((err) => {
      console.error(`[room ${this.roomId}] endless bank failed`, err);
      return null;
    });
    if (run) this.sendEndlessBanks(run.people, run.diffMul, run.humans);
  }

  /** 54단계: 각 사람 화면에 "쌓인 무한 점수" (사람 id 마다) */
  private sendEndlessBanks(people: Record<string, { earned: number; paid: number; closed?: boolean }>, diffMul: number, humans: number, only?: Client) {
    for (const client of only ? [only] : this.clients) {
      const rt = this.runtime.get(client.sessionId);
      const me = rt && people[rt.pid];
      const earned = me?.earned ?? 0;
      client.send("endlessBank", { days: earned, points: endlessPoints(earned, diffMul), paid: me ? endlessPoints(me.paid, diffMul) : 0, closed: !!me?.closed, humans });
    }
  }

  // ───────────────────────── 56단계: 무한 생존 히든 보스 ─────────────────────────

  /** 이어하기로 다시 나올 히든 보스 (처음 틱에서 몸을 만듦 — 사람이 들어온 뒤) */
  private skyResume?: { cycle: number; frac: number };

  private skyContext() {
    return {
      state: this.state,
      monsters: this.monsters,
      now: () => this.gameTime,
      broadcast: (type: string, message: unknown) => this.broadcast(type, message),
      damagePlayer: (id: string, amount: number) => this.damagePlayer(id, amount),
      damageBuilding: (id: string, amount: number) => this.damageBuilding(id, amount),
      anyBuildingIdAt: (tx: number, ty: number) => this.occupancy.get(`${tx},${ty}`)?.id,
      forEachBuilding: (cb: (id: string, tx: number, ty: number) => void) => this.state.buildings.forEach((b, id) => cb(id, b.tx, b.ty)),
      // 62단계: 우주 차원엔 봇 · 제단이 없음 (마을에 남아 멈춰 있음)
      botTargets: () => (this.dim ? [] : this.bots.targets()),
      altar: () => (!this.adv && !this.dim && this.state.run.altarHp > 0 && !this.state.gameOver ? ALTAR : null),
      difficulty: () => {
        const d = difficultyOf(this.state.difficulty);
        return { hpMul: d.hpMul, damageMul: d.damageMul };
      },
      onWin: (cycle: number) => this.onSkyWin(cycle),
      maxHpOf: (id: string) => {
        if (id === ALTAR_TARGET_ID) return this.state.run.altarMax;
        if (this.bots.isBot(id)) return this.state.bots.list.get(id)?.maxHp ?? 100;
        return this.state.players.get(id)?.maxHp ?? 100;
      },
      dashInvuln: (id: string) => {
        const rt = this.runtime.get(id);
        return !!rt?.dashInvulnUntil && this.gameTime < rt.dashInvulnUntil;
      },
      slowPlayer: (id: string, ms: number) => {
        const p = this.state.players.get(id);
        const rt = this.runtime.get(id);
        if (!p || !rt || p.dead) return;
        rt.chillUntil = Math.max(rt.chillUntil, this.gameTime + ms);
        p.chilled = true;
      },
    };
  }

  private skyNowSave(): [number, number] | undefined {
    const s = this.sky?.toSave();
    return s ? [s.cycle, s.frac] : undefined;
  }

  /** 무한 n일째(30일마다) 밤 한가운데: 10초 전 여우신사 도발 → 등장 */
  private updateSkyTrigger() {
    if (this.skyResume && this.state.players.size > 0 && !this.state.gameOver) {
      const r = this.skyResume;
      this.skyResume = undefined;
      if (!this.sky.active && !this.dim) this.enterDim(r.cycle, { frac: r.frac, quick: true });
      return;
    }
    if (this.state.gameOver || this.state.endlessFrom <= 0 || this.state.phase !== "night" || this.sky.active) return;
    const cycle = skyCycle(endlessDay(this.state.day, this.state.endlessFrom));
    if (cycle <= 0 || cycle <= this.skyDone) return;
    const at = this.state.phaseDuration * (1 - SKY.atNightFrac);
    if (this.skyFox < cycle && this.state.phaseLeft <= at + SKY.foxLeadMs) {
      this.skyFox = cycle;
      this.foxTaunt("intro");
    }
    if (this.state.phaseLeft <= at && !this.dim) {
      this.skyDone = cycle;
      // 62단계: 소용돌이 → 우주 차원에서 싸움
      this.enterDim(cycle);
      console.log(`[room ${this.roomId}] day ${this.state.day}: hidden boss #${cycle} — into the space stage`);
    }
  }

  // ───────────────────────── 62단계: 우주 차원 ─────────────────────────

  /** 소용돌이 시작 → swirlInMs 뒤 모두 무대로 (그동안 마을은 멈춤 · 아무도 못 움직임) */
  private enterDim(cycle: number, opts: { frac?: number; quick?: boolean; mul?: number } = {}) {
    if (this.dim || this.adv || this.state.gameOver) return;
    const homes = new Map<string, { x: number; y: number }>();
    this.state.players.forEach((p, id) => homes.set(id, { x: p.x, y: p.y }));
    const ms = opts.quick ? Math.round(SKY_DIM.swirlInMs / 2) : SKY_DIM.swirlInMs;
    this.dim = { stage: 1, until: this.gameTime + ms, cycle, homes, opts, win: false };
    const c = skyDimCenter(MAP_SIZE);
    const sk = this.state.run.sky;
    sk.dim = 1;
    sk.dimX = c.x;
    sk.dimY = c.y;
    sk.dimR = c.r;
    // 마을에 떨어진 별가루 · 들고 있던 것 정리
    this.state.players.forEach((p) => (p.starDust = 0));
    this.broadcast("skyDim", { stage: 1, ms });
  }

  /** 우주 차원 한 틱 */
  private updateDim(now: number) {
    const d = this.dim!;
    if (d.stage !== 2) {
      // 소용돌이 중: 입력은 받은 걸로만 (화면이 기다리지 않게)
      this.state.players.forEach((p, id) => {
        const rt = this.runtime.get(id);
        if (!rt) return;
        const last = rt.queue[rt.queue.length - 1];
        if (last) p.lastSeq = last.seq;
        rt.queue.length = 0;
      });
      this.monsters.frozenTick();
      if (now >= d.until) {
        if (d.stage === 1) this.dimArrive();
        else this.dimReturn();
      }
      return;
    }
    this.updateSafe();
    // 별빛 무대: 밤 어둠 규칙 없음
    this.state.players.forEach((p) => p.dark && (p.dark = false));
    this.updateArrowRains(now);
    this.updateGiants(now);
    prof.start("players");
    this.movePlayers(now);
    prof.stop("players");
    if (this.state.gameOver) return;
    this.monsters.frozenTick();
    this.sky.update(TICK_MS);
    // 보스가 사라졌는데(운영자 · 오류) 아직 무대면 돌아감
    if (this.dim?.stage === 2 && !this.sky.active) this.dimLeave(false);
    this.updateBallistas(now);
    this.structures.update(TICK_MS, now, true);
  }

  /** 소용돌이 끝 → 모두 무대 가운데에 둥글게 · 용 등장 */
  private dimArrive() {
    const d = this.dim!;
    const c = skyDimCenter(MAP_SIZE);
    this.world.arena = { x: c.x, y: c.y, r: c.r };
    d.stage = 2;
    const ids = [...this.state.players.keys()];
    ids.forEach((id, i) => {
      const p = this.state.players.get(id)!;
      if (!d.homes.has(id)) d.homes.set(id, { x: p.x, y: p.y });
      const a = (i / Math.max(1, ids.length)) * Math.PI * 2 + Math.PI / 2;
      p.x = Math.round(c.x + Math.cos(a) * SKY_DIM.spawnR);
      p.y = Math.round(c.y + Math.sin(a) * SKY_DIM.spawnR);
    });
    this.state.run.sky.dim = 2;
    this.sky.spawn(d.cycle, d.opts);
    this.broadcast("skyDim", { stage: 2, x: c.x, y: c.y, r: c.r });
    console.log(`[room ${this.roomId}] space stage: hidden boss #${d.cycle} (hp ${Math.round(this.sky.max)})`);
  }

  /** 늦게 들어온 사람: 싸우는 중이면 무대로 (돌아갈 자리는 들어온 자리) */
  private dimPlaceJoiner(id: string) {
    const d = this.dim;
    const p = this.state.players.get(id);
    if (!d || !p) return;
    d.homes.set(id, { x: p.x, y: p.y });
    if (d.stage !== 2 || !this.world.arena) return;
    const a = Math.random() * Math.PI * 2;
    p.x = Math.round(this.world.arena.x + Math.cos(a) * SKY_DIM.spawnR);
    p.y = Math.round(this.world.arena.y + Math.sin(a) * SKY_DIM.spawnR);
  }

  /** 이김 (또는 운영자가 보스를 없앰) → 소용돌이로 돌아감 */
  private dimLeave(win: boolean) {
    const d = this.dim;
    if (!d || d.stage === 3) return;
    d.stage = 3;
    d.win = win;
    d.until = this.gameTime + SKY_DIM.swirlOutMs;
    this.state.run.sky.dim = 3;
    this.broadcast("skyDim", { stage: 3, ms: SKY_DIM.swirlOutMs, win });
  }

  /** 원래 자리로 · 쓰러졌던 사람도 일어남 · 무대의 노포는 사라짐 → 마을이 다시 돎 */
  private dimReturn() {
    const d = this.dim;
    if (!d) return;
    this.dimRestore(d, true);
    this.broadcast("skyDim", { stage: 0, win: d.win });
    void this.saveGame("dawn").catch(() => undefined);
  }

  private dimRestore(d: NonNullable<GameRoom["dim"]>, revive: boolean) {
    this.dim = null;
    this.world.arena = null;
    const sk = this.state.run.sky;
    sk.dim = 0;
    this.state.players.forEach((p, id) => {
      const h = d.homes.get(id) ?? this.structures.spawnPointFor(id, p) ?? { x: ALTAR.x, y: ALTAR.y + 120 };
      p.x = Math.round(h.x);
      p.y = Math.round(h.y);
      p.starDust = 0;
      const rt = this.runtime.get(id);
      if (rt) rt.queue.length = 0;
      if (revive && p.dead) {
        p.dead = false;
        p.hp = p.maxHp;
      }
      if (revive) {
        this.grantSafe(id);
        if (rt) rt.safeUntil = Math.max(rt.safeUntil ?? 0, this.gameTime + SKY_DIM.backSafeMs);
      }
      this.unstick(p);
    });
    // 무대 위 별 사냥 노포는 무대와 함께 사라짐
    const gone: string[] = [];
    this.state.buildings.forEach((b, id) => {
      if (BUILDINGS[b.kind as BuildingKind]?.skyOnly) gone.push(id);
    });
    for (const id of gone) this.removeBuilding(id);
  }

  /** 여우신사 대사 (모두 같은 줄) */
  private foxTaunt(kind: FoxTauntKind) {
    const pick = (a: readonly string[]) => Math.floor(Math.random() * a.length);
    const line = pick(FOX_TAUNT[kind]);
    this.broadcast("skyFox", { kind, line, cheer: kind === "lose" ? pick(FOX_TAUNT.cheer) : undefined });
  }

  /** 이김 → 그 자리 모두에게 환생 포인트 · 기록 · 칭호 (54단계 규칙: 판 번호 · 장부 · 운영자 판은 없음) */
  private onSkyWin(cycle: number) {
    const n = endlessDay(this.state.day, this.state.endlessFrom);
    console.log(`[room ${this.roomId}] hidden boss #${cycle} defeated on endless day ${n}`);
    this.foxTaunt("win");
    this.broadcast("skyWin", { cycle, day: n });
    // 62단계: 소용돌이로 원래 자리에 돌아감 (돌아간 뒤 저장)
    if (this.dim) this.dimLeave(true);
    else void this.saveGame("dawn").catch(() => undefined);
    if (this.state.adminUsed) {
      this.broadcast("notice", { text: "🛠 운영자 기능을 쓴 판이라 환생 점수·업적·기록이 없어요" });
      return;
    }
    const runId = this.runId;
    const diffMul = REBIRTH_SCORE.difficultyMul[this.state.difficulty as GameDifficulty] ?? 1;

    const clients = [...this.clients];
    void (async () => {
      const done = new Set<string>();
      for (const client of clients) {
        const p = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!p || !rt || !isPlayerId(rt.pid) || done.has(rt.pid)) continue;
        done.add(rt.pid);
        const got = await endlessLedger.skyWin(runId, cycle, rt.pid, n).catch(() => null);
        if (!got) {
          client.send("notice", { text: `${SKY.title} 보상은 이미 받았어요` });
          continue;
        }
        p.title = SKY.title;
        // 62단계: 처음 이기면 별빛 망토 · 아기 별빛 용 (영구 — 이긴 기록이 곧 보상) · 두 번째부터는 큰 환생 포인트
        if (got.first) {
          p.starGift = 3;
          client.send("skyGift", { text: SKY_DIM.firstText });
        }
        const base = skyDimReward(diffMul, cycle, got.first);
        const r: RebirthReward = {
          rewardId: `sky-${runId}-${cycle}-${rt.pid}`,
          survivedDays: 0, kills: 0, base, catchUp: 0, total: base, myLevel: p.level, teamAverage: p.level,
          bonus: `${SKY.name} 처치 (${cycle}번째${got.first ? "" : ` · ${got.record.wins}번째 승리 ×${SKY_DIM.repeatMul}`})`,
        };
        if (classOf(p.cls).hidden) {
          r.hiddenBonus = hiddenBonusOf(r.total);
          r.total += r.hiddenBonus;
        }
        this.sendRebirth(client, r);
        client.send("skyRecord", { ...got.record, first: got.first, title: SKY.title, points: r.total });
      }
    })();
  }

  /** 71단계: 들어올 때 이름 색 칭호 (서버 장부) */
  private async nameRankOnJoin(client: Client, pid: string) {
    if (!isPlayerId(pid)) return;
    const rank = await endlessLedger.getRank(pid).catch(() => 0);
    const p = this.state.players.get(client.sessionId);
    if (p && rank > p.nameRank) p.nameRank = rank;
  }

  /**
   * 71단계: 이름 색 칭호 주기 — 지금 판에 있는 사람 모두 (사람 id 로 서버에 영구 저장, 더 높을 때만).
   * 운영자 사용 판·모험 모드는 기록하지 않음.
   */
  private awardNameRank(rank: number, why: string) {
    if (this.state.adminUsed || this.adv || !(rank >= 1 && rank <= NAME_RANK_MAX)) return;
    for (const client of this.clients) {
      const rt = this.runtime.get(client.sessionId);
      if (!rt || !isPlayerId(rt.pid)) continue;
      void endlessLedger.raiseRank(rt.pid, rank).then(
        (r) => {
          const p = this.state.players.get(client.sessionId);
          if (!p || r.rank <= p.nameRank) return;
          p.nameRank = r.rank;
          if (r.up) client.send("nameRankUp", { rank: r.rank, why });
        },
        (err) => console.error(`[room ${this.roomId}] name rank save failed`, err),
      );
    }
  }

  /** 들어올 때: 히든 보스를 이긴 적이 있으면 칭호 */
  private async skyTitleOnJoin(client: Client, pid: string) {
    if (!isPlayerId(pid)) return;
    const rec = await endlessLedger.getSky(pid).catch(() => null);
    const p = this.state.players.get(client.sessionId);
    if (!rec || !p) return;
    p.title = SKY.title;
    p.starGift = 3;
    client.send("skyRecord", { ...rec, first: false, title: SKY.title });
  }

  /** 54단계: 들어올 때 — 다른 판에서 못 받은 점수를 주고, 지금 무한 판이면 쌓인 점수를 보여 줌 */
  private async endlessOnJoin(client: Client, pid: string) {
    if (!isPlayerId(pid)) return;
    try {
      const pays = await endlessLedger.claimOthers(pid, this.runId);
      for (const pay of pays) {
        if (!this.clients.includes(client)) return;
        const best = await endlessLedger.getBest(pid).catch(() => undefined);
        this.sendEndlessReward(client, pay, pid, "late", best, pay.to);
      }
      if (this.state.endlessFrom > 0 && this.clients.includes(client)) {
        const run = await endlessLedger.getRun(this.runId);
        if (run) this.sendEndlessBanks(run.people, run.diffMul, run.humans, client);
      }
    } catch (err) {
      console.error(`[room ${this.roomId}] endless join claim failed`, err);
    }
  }

  /** 54단계: "여기서 마치기" — 방장은 판을 끝내고 모두 받음 · 손님은 그 사람만 받고 나감 */
  private async handleEndlessFinish(client: Client) {
    if (this.adv || this.state.endlessFrom <= 0 || this.state.gameOver) return;
    const p = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    if (!p || !rt) return;
    if (client.sessionId === this.hostSid()) {
      // 방장: 모두 끝 — 쓰러진 것처럼 결과 화면 (남은 시간 뒤 새 판)
      this.state.gameOver = true;
      this.state.victory = false;
      this.state.dawnVote = false;
      this.state.paused = false;
      this.state.survivedDays = this.state.day;
      this.monsters.clearAll();
      this.broadcast("endlessFinished", { by: p.name, all: true, days: endlessDay(this.state.day, this.state.endlessFrom) });
      console.log(`[room ${this.roomId}] endless finished by host on day ${this.state.day} (endless ${endlessDay(this.state.day, this.state.endlessFrom)})`);
      this.sendEndlessRewards("finish");
      return;
    }
    // 손님: 그 사람(사람 id)만 지금까지 쌓인 점수를 받고, 이 판에서는 더 쌓이지 않음 → 나감
    const pay = this.state.adminUsed ? null : await endlessLedger.payout(this.runId, rt.pid, { close: true, hidden: !!classOf(p.cls).hidden }).catch(() => null);
    const best = await endlessLedger.getBest(rt.pid).catch(() => undefined);
    const mine = this.clients.filter((c) => this.runtime.get(c.sessionId)?.pid === rt.pid);
    // 점수는 누른 창에만 (같은 사람의 다른 창은 함께 나감)
    this.sendEndlessReward(client, pay, rt.pid, "early", best, endlessDay(this.state.day, this.state.endlessFrom));
    for (const c of mine) c.send("endlessFinished", { by: p.name, all: false, days: pay?.to ?? 0 });
    // 멈춤 창에서 눌렀으면 멈춘 채로 나가지 않게 (남은 사람은 계속)
    if (this.state.paused && this.state.pausedBy === p.name) this.setPaused(false, p.name);
    this.broadcast("notice", { text: `🏁 ${p.name} 님이 여기서 마쳤어요` }, { except: mine });
    console.log(`[room ${this.roomId}] ${rt.pid} finished endless early (${pay?.to ?? 0} days, +${pay?.points ?? 0})`);
  }

  /** 36단계: 환생 점수 — 포탑·봇·함정·펫이 잡은 수 · 잡은 보스 수 (판마다 0 부터) */
  private scoreHelper = 0;
  private scoreBosses = 0;

  /** 36단계: 우리 팀이 잡은 몬스터 한 마리 (사람이면 그 사람 직접 처치, 아니면 포탑·봇·함정·펫) */
  private countScoreKill(by: string) {
    const rt = this.state.players.has(by) ? this.runtime.get(by) : undefined;
    if (rt) {
      rt.directKills = (rt.directKills ?? 0) + 1;
      this.achAdd(rt, "kills", 1);
    } else if (by && !/^m\d/.test(by)) this.scoreHelper++; // 몬스터(AI 마을 포탑 등)가 잡은 건 빼고
  }

  /** 게임 오버: 생존 일수 · 팀 처치 · 보스 · 난이도 · 인원 보정으로 환생 포인트 (36단계, 저장은 각 클라이언트가) */
  private sendRewards(clearBonus = 0) {
    // 끝난 판(전멸·클리어)은 이어할 수 없음
    this.saving = this.saving.then(() => saves.remove(this.roomId)).catch((err) => console.error(`[room ${this.roomId}] save remove failed`, err));
    const players = [...this.state.players.values()];
    const teamAverage = players.reduce((sum, p) => sum + p.level, 0) / Math.max(1, players.length);
    let humanKills = 0;
    this.state.players.forEach((_p, sid) => (humanKills += this.runtime.get(sid)?.directKills ?? 0));
    for (const a of this.absent.values()) humanKills += a.direct ?? 0;
    for (const client of this.clients) {
      const p = this.state.players.get(client.sessionId);
      if (!p) continue;
      const mine = this.runtime.get(client.sessionId)?.directKills ?? 0;
      const reward: RebirthReward = {
        rewardId: `${this.roomId}-${this.gameNumber}-${client.sessionId}`,
        ...computeReward(
          { survivedDays: this.state.survivedDays, myKills: mine, mateKills: Math.max(0, humanKills - mine), helperKills: this.scoreHelper, bosses: this.scoreBosses, difficulty: this.state.difficulty as GameDifficulty, humans: Math.max(1, players.length) },
          p.level, Math.round(teamAverage * 10) / 10, clearBonus,
        ),
      };
      // 43-2단계: 숨은 친구로 플레이한 판은 환생 포인트 +20%
      if (classOf(p.cls).hidden) {
        reward.hiddenBonus = hiddenBonusOf(reward.total);
        reward.total += reward.hiddenBonus;
      }
      // 53단계: 최종 보스 점수 기억 (무한 생존 결과 화면)
      const rtp = this.runtime.get(client.sessionId);
      if (clearBonus > 0 && rtp) this.clearPts.set(rtp.pid, reward.total);
      this.sendRebirth(client, reward);
    }
  }

  /** opts.debug: 디버그 자살 (무적·감소 무시) · opts.raw: 위험 지형 (25단계 거리 배율 없음) */
  // ───────────────────────── 29단계: 봇 · 배치도 ─────────────────────────

  /** 본진: 생존은 맵 가운데, 모험은 마을 가운데 */
  /** 29단계: 길들일 먹이를 가진 사람이 (x,y) 가까이 있나 */
  private someoneTaming(x: number, y: number): boolean {
    let yes = false;
    this.state.players.forEach((p) => {
      if (yes || p.dead || Math.hypot(p.x - x, p.y - y) > BOTS.tameYield) return;
      if ((this.state.meal ?? 0) > 0 || (p.bag?.get("pet_cookie") ?? 0) > 0) yes = true;
    });
    return yes;
  }

  /** 62-3단계: 봇이 칠 수 있는 AI 마을 몬스터 (항복해서 무너진 본부는 아님) */
  private botMayHitRival(id: string): boolean {
    const m = this.state.monsters.get(id);
    return !!m && m.hp > 0 && m.look !== "ruined";
  }

  private botBase(): { x: number; y: number } {
    if (this.adv) return { x: this.adv.geo.villageX, y: this.adv.geo.villageY };
    // 생존: 맵 가운데(시작 자리)에서 4칸 아래 — 바로 위의 제단과 배치도가 겹치지 않게
    return { x: this.mapPx / 2, y: this.mapPx / 2 + 4 * TILE_SIZE };
  }

  /** 36단계: 본진에서 몬스터가 주로 오는 쪽 (0.5초마다 다시 셈, 둘레에 없으면 null) */
  private threatCache: { at: number; dir: { x: number; y: number } | null } = { at: -1, dir: null };
  private threatDir(): { x: number; y: number } | null {
    const now = this.gameTime;
    if (now - this.threatCache.at < 500 && this.threatCache.at >= 0) return this.threatCache.dir;
    const base = this.botBase();
    let sx = 0;
    let sy = 0;
    this.monsters.forEachNear(base.x, base.y, 32 * 30, (id, m) => {
      const info = this.monsters.info(id);
      if (!info || MONSTERS[info.kind]?.rival || MONSTERS[info.kind]?.structure) return;
      const dx = m.x - base.x;
      const dy = m.y - base.y;
      const d = Math.hypot(dx, dy) || 1;
      // 가까운 몬스터일수록 크게
      sx += dx / d / Math.max(1, d / 200);
      sy += dy / d / Math.max(1, d / 200);
    });
    const l = Math.hypot(sx, sy);
    const dir = l > 0.05 ? { x: sx / l, y: sy / l } : null;
    this.threatCache = { at: now, dir };
    return dir;
  }

  /** 생존 밤 규칙: 빛(모닥불·조명탑·가로등) 안인가. 모험·낮이면 늘 true */
  private litAt(x: number, y: number): boolean {
    if ((DARKNESS.survivalOnly && this.adv) || this.state.phase !== "night") return true;
    return this.lightSourceAt(x, y);
  }

  /** 62단계: 조명(제단 불꽃 · 조명 건물 · 무지개빛) 안인가 — 낮밤과 상관없이 (그림자 마법사) */
  private lightSourceAt(x: number, y: number): boolean {
    // 50단계: 제단 영원의 불꽃 (생존 모드 · 부서지지 않고 최종 보스가 나와도 그대로)
    if (!this.adv && Math.hypot(x - ALTAR.x, y - ALTAR.y) <= altarFlameRadius(this.state.day) * DARKNESS.lightMul) return true; // 52단계: 화면 빛·범위 원과 같은 값
    let lit = false;
    this.state.buildings.forEach((b) => {
      if (lit || b.progress < 100 || !DARKNESS.sources.includes(b.kind)) return;
      const r = (BUILDINGS[b.kind as BuildingKind]?.light ?? 0) * DARKNESS.lightMul;
      const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
      if (Math.hypot(x - c.x, y - c.y) <= r) lit = true;
    });
    if (lit) return true;
    // 39단계: 유니콘 능력 보유 직업의 무지개빛 (봇도 이 빛 안이면 밝은 곳으로 봄)
    return this.unicornLights().some((l) => Math.hypot(x - l.x, y - l.y) <= l.r);
  }

  /** 39단계: 밤에 무지개빛을 내는 사람들 (유니콘 능력 보유 · 살아 있음 · 직업 고른 뒤) */
  private unicornLights(): { x: number; y: number; r: number }[] {
    const out: { x: number; y: number; r: number }[] = [];
    this.state.players.forEach((p) => {
      if (!p.dead && !p.picking && hasUnicornPowers(p.cls)) out.push({ x: p.x, y: p.y, r: UNICORN_LIGHT.radius });
    });
    return out;
  }

  /** 30단계: 내 배치도 — 무료, 봇 대기열에 */
  private handleCustomBlueprint(client: Client, bp: unknown, at?: BlueprintAt) {
    if (!this.state.bots.unlocked) return client.send("buildError", { reason: `🔒 ${BOT_LOCK_HINT}` });
    if (this.state.bots.list.size === 0) {
      return client.send("buildError", { reason: this.state.bots.owned > 0 ? (this.state.noRebirth ? "환생 능력 끄고 시작한 판이라 봇이 없어요" : "사람이 4명이라 봇 자리가 없어요") : `🔒 ${BOT_LOCK_HINT}` });
    }
    const err = this.bots.buyCustom(bp, this.adv ? "adventure" : "survival", at);
    if (err) return client.send("buildError", { reason: err });
    const name = (bp as { name?: unknown })?.name;
    client.send("bpQueued", { name: typeof name === "string" ? name : "" });
  }

  private handleBlueprintBuy(client: Client, msg: unknown) {
    if (!this.state.players.has(client.sessionId) || this.state.gameOver) return;
    const id = (msg as { id?: unknown } | null)?.id;
    // 36단계: 놓을 자리 · 돌림 (없으면 본진 기준 — 예전처럼)
    const at = parseBlueprintAt((msg as { at?: unknown }).at, this.mapTiles);
    if (id === "custom") return this.handleCustomBlueprint(client, (msg as { bp?: unknown }).bp, at);
    if (!isBlueprintId(id)) return;
    const def = BLUEPRINTS[id];
    // 배치도는 봇이 있어야 (봇이 없으면 지을 사람이 없음). 33단계: 봇은 판 시작부터 옴
    if (!this.state.bots.unlocked) return client.send("buildError", { reason: `🔒 ${BOT_LOCK_HINT}` });
    if (this.state.bots.list.size === 0) {
      return client.send("buildError", { reason: this.state.bots.owned > 0 ? (this.state.noRebirth ? "환생 능력 끄고 시작한 판이라 봇이 없어요" : "사람이 4명이라 봇 자리가 없어요") : `🔒 ${BOT_LOCK_HINT}` });
    }
    if (this.state.coins < def.price) return client.send("buildError", { reason: `별사탕 코인이 모자라요 (${def.price}개 필요)` });
    const err = this.bots.buy(id, at);
    if (err) return client.send("buildError", { reason: err });
    this.state.coins -= def.price;
    this.broadcast("blueprintBought", { id, name: def.name, by: this.state.players.get(client.sessionId)?.name ?? "" });
  }

  /** 봇이 자원을 한 번 캠 → 봇이 들고 다닐 양 (창고에는 아직 안 들어감) */
  private botFrac = { gatherFrac: 0 };
  private botHitNode(id: string, by: string): { gives: ResourceType; amount: number } | null {
    const entry = this.resourceById.get(id);
    if (!entry || !entry.node.alive) return null;
    const { node } = entry;
    const def = RESOURCES[node.kind as ResourceKind];
    node.hp = Math.max(0, node.hp - 1);
    this.botFrac.gatherFrac += def.perHit * classOf("gatherer").gatherMul * BOTS.gatherAmountMul;
    const amount = Math.floor(this.botFrac.gatherFrac + 1e-9);
    this.botFrac.gatherFrac -= amount;
    const event: HarvestEvent = { nodeId: id, by, resource: def.gives, amount: 0 };
    this.broadcast("harvest", event);
    if (node.hp === 0) {
      node.alive = false;
      this.respawnAt.set(id, this.gameTime + this.resRespawnMs(node, def.respawnMs));
      this.monsters.markDirty();
    }
    return { gives: def.gives, amount };
  }

  /** 봇이 짓기: 사람이 짓는 것과 같은 검사 · 팀 창고에서 재료 (경험치 없음) */
  private botBuild(kind: BuildingKind, tx: number, ty: number, bot: { x: number; y: number }): import("../game/BotSystem").BuildResult {
    const def = BUILDINGS[kind];
    const cost = buildCost(kind, 0, classOf("builder").buildCostMul);
    const stock = this.stock();
    const missing: Partial<Record<ResourceType, number>> = {};
    for (const [res, n] of Object.entries(cost) as [ResourceType, number][]) if ((stock[res] ?? 0) < n) missing[res] = n - (stock[res] ?? 0);
    if (Object.keys(missing).length) return { wait: missing };
    const error = validatePlacement(kind, tx, ty, {
      isOccupied: (x, y) => this.occupancy.has(`${x},${y}`),
      players: [...this.state.players.values()].filter((p) => !p.dead),
      builder: bot,
      stock,
      discountLevel: 0,
      classCostMul: classOf("builder").buildCostMul,
      completed: this.structures.completed,
      mapTiles: this.mapTiles,
      zoneCheck: this.buildZoneCheck(),
      adventure: !!this.adv,
      hasKind: (k) => [...this.state.buildings.values()].some((b) => b.kind === k),
      free: false,
    });
    if (error) return { blocked: error };
    this.pay(cost);
    const tiles = buildingTiles(kind, tx, ty);
    for (const t of tiles) this.clearResourcesAt(t.tx, t.ty, "bot", this.botFrac, 1);
    const building = new Building();
    building.kind = kind;
    building.tx = tx;
    building.ty = ty;
    building.maxHp = def.maxHp;
    building.hp = building.maxHp;
    building.owner = "bot";
    const id = `b${this.nextBuildingId++}`;
    this.structures.add(id, building, classOf("builder").buildSpeedMul);
    this.state.buildings.set(id, building);
    for (const t of tiles) this.occupancy.set(`${t.tx},${t.ty}`, { id, kind });
    this.monsters.markDirty();
    // 68단계: 짓는 중이면 지나갈 수 있으니 다 지어질 때 밀어냄
    if (building.progress >= 100) this.state.players.forEach((p) => {
      if (p.dead || !tiles.some((t) => circleIntersectsTile(p.x, p.y, PLAYER_RADIUS, t.tx, t.ty))) return;
      const spot = findFreeSpot(p.x, p.y, PLAYER_RADIUS, this.world, "player");
      p.x = spot.x;
      p.y = spot.y;
    });
    return { ok: true };
  }

  /** 28단계: 새로 들어옴(중간 참가)·부활하면 잠깐 무적 — 시간은 data/night.ts */
  private grantSafe(id: string) {
    const p = this.state.players.get(id);
    const rt = this.runtime.get(id);
    if (!p || !rt || config.noSpawnSafe) return;
    rt.safeUntil = this.gameTime + SPAWN_SAFE.ms;
    p.safe = true;
  }

  private updateSafe() {
    this.state.players.forEach((p, id) => {
      if (!p.safe) return;
      const rt = this.runtime.get(id);
      if (!rt?.safeUntil || this.gameTime >= rt.safeUntil || p.dead) p.safe = false;
    });
  }

  /** 28단계: 생존 밤 — 모닥불·조명탑 빛 밖이면 dark (공격력·이동 속도 하락, 수치는 data/night.ts) */
  private nextDarkCheck = 0;
  private updateDark(now: number) {
    if (now < this.nextDarkCheck) return;
    this.nextDarkCheck = now + DARKNESS.checkMs;
    const active = (!DARKNESS.survivalOnly || !this.adv) && this.state.phase === "night" && !this.state.gameOver;
    const lights: { x: number; y: number; r: number }[] = [];
    if (active) {
      this.state.buildings.forEach((b) => {
        if (b.progress < 100 || !DARKNESS.sources.includes(b.kind)) return;
        const r = (BUILDINGS[b.kind as BuildingKind]?.light ?? 0) * DARKNESS.lightMul;
        if (r <= 0) return;
        const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
        lights.push({ x: c.x, y: c.y, r });
      });
      // 55단계: 제단 영원의 불꽃도 (예전에는 litAt 에만 있고 여기서 빠져 불빛 안인데도 패널티가 걸렸음)
      if (!this.adv) lights.push({ x: ALTAR.x, y: ALTAR.y, r: altarFlameRadius(this.state.day) * DARKNESS.lightMul });
      // 39단계: 유니콘 능력 보유 직업은 스스로 빛남 → 본인과 빛 안 아군은 패널티 없음
      lights.push(...this.unicornLights());
    }
    this.state.players.forEach((p) => {
      const dark = active && !p.dead && !lights.some((l) => Math.hypot(p.x - l.x, p.y - l.y) <= l.r);
      if (p.dark !== dark) p.dark = dark;
    });
  }

  private damagePlayer(sessionId: string, amount: number, opts: { debug?: boolean; raw?: boolean; dot?: boolean } = {}) {
    // 55단계: 제단
    if (sessionId === ALTAR_TARGET_ID) return this.damageAltar(amount);
    // 29단계: 도우미 봇
    if (this.bots.isBot(sessionId)) return this.bots.damage(sessionId, amount);
    const dbgKill = !!opts.debug;
    // 21단계: 대시 직후 아주 짧은 무적
    const drt = this.runtime.get(sessionId);
    if (drt?.dashInvulnUntil && this.gameTime < drt.dashInvulnUntil && !dbgKill) return;
    // 28단계: 새로 들어옴·부활 직후 무적
    if (drt?.safeUntil && this.gameTime < drt.safeUntil && !dbgKill) return;
    // 43-2단계 여우신사 "티타임": 잠깐 무적
    if (drt?.teaUntil && this.gameTime < drt.teaUntil && !dbgKill) return;
    const p = this.state.players.get(sessionId);
    if (!p || p.dead || this.state.gameOver) return;
    // 65단계: 직업을 고르는 중(아직 판에 들어오지 않음)에는 피해 없음 — 입장 무적이 끝난 뒤 고르기 창에 오래 있거나
    // 범위 공격에 맞아 "들어오기 전에 쓰러진" 상태(체력 가득인데 쓰러짐)가 되던 문제
    if (p.picking && !dbgKill) return;
    const rt = this.runtime.get(sessionId);
    if (rt?.god && !dbgKill) return;
    if (rt) rt.hurtAt = this.gameTime;
    // 25단계 모험 스릴: 마을에서 멀수록 몬스터 피해가 크게 (먼 지역은 3~4대면 쓰러짐)
    if (this.adv && !dbgKill && !opts.raw) amount = thrillDamage(amount, dangerAt(this.adv.geo, p.x, p.y), p.maxHp, this.state.difficulty);
    // 위험 지형(늪·화산)은 방어·회피로 줄지 않음 (보호막은 그대로)
    const plain = dbgKill || !!opts.raw;
    // 능력 "강철 피부" + 환생 "단단한 몸": 받는 피해 감소 (자살 디버그 255 는 그대로)
    const reduce = (rt?.perk.armor ?? 0) + (rt?.levels.tough ?? 0) * SPECIAL.toughPerLv + (rt?.gear.def ?? 0) / 100;
    // 70단계: 수호자 지속 피해(dot)는 고정값이라 방어력(%)·레벨 방어력(고정)에 줄지 않음
    if (!plain && !opts.dot && reduce > 0) amount = Math.max(1, Math.round(amount * (1 - Math.min(0.8, reduce))));
    // 13-B 무지개 유니콘: 받는 피해 50% 감소
    const classMul = classOf(p.cls).damageTakenMul;
    if (!plain && classMul !== undefined) amount = Math.max(1, Math.round(amount * classMul));
    // 36단계: 전사 "가시 함성" 동안 받는 피해 -50%
    if (!plain && rt?.roarUntil && this.gameTime < rt.roarUntil) amount = Math.max(1, Math.round(amount * (skillById(p.cls, "thorn_roar")?.takenMul ?? 1)));
    // 43단계: 여우신사 "신사의 품격" 동안 받는 피해 감소
    if (!plain && rt?.graceUntil && this.gameTime < rt.graceUntil) amount = Math.max(1, Math.round(amount * (rt.graceTaken ?? 1)));
    if (!plain && rt?.guardUntil && this.gameTime < rt.guardUntil) amount = Math.max(1, Math.round(amount * (rt.guardMul ?? 1)));
    // 14단계: 능력 "살랑 피하기" (통째로 피함) / 전사 레벨업 보너스 "방어력" (고정값, 최소 1)
    if (!plain && rt && rt.perk.dodge > 0 && Math.random() < rt.perk.dodge) {
      this.floatAt(p.x, p.y - 30, "🍃 피함!", "#b8ffb0", sessionId);
      return;
    }
    if (!plain && !opts.dot && rt && rt.lvBonus.flatArmor > 0) amount = Math.max(1, amount - rt.lvBonus.flatArmor);
    // 70단계 전사 "거인의 분노": 쓰는 동안 어떤 공격이든 한 번에 받는 피해 최대 hitCap (위험 지형 포함 · 디버그 자살 제외)
    if (!dbgKill && rt?.giantUntil !== undefined && this.gameTime < rt.giantUntil) {
      const cap = (skillById(p.cls, "giant_rage") ?? CLASSES.warrior.ult)?.hitCap;
      if (cap !== undefined) amount = Math.min(amount, cap);
    }
    // 환생 "밤의 보호막": 먼저 흡수
    if (!dbgKill && p.shield > 0) {
      const absorbed = Math.min(p.shield, amount);
      p.shield -= absorbed;
      amount -= absorbed;
      if (amount <= 0) return;
    }
    p.hp = Math.max(0, p.hp - amount);
    // 43단계 여우신사: 맞으면 가끔 "푸~"
    if (rt && p.hp > 0 && p.cls === "gentfox" && !dbgKill && this.gameTime >= (rt.pooAt ?? 0) && (this.pooAlways || Math.random() < FOX_POO.chance)) {
      rt.pooAt = this.gameTime + FOX_POO.cooldownMs;
      this.broadcast("foxPoo", { id: sessionId, text: FOX_POO.text });
    }
    // 환생 "불굴": 쓰러질 피해를 받으면 한 판에 한 번 체력 50% 로 즉시 부활 (디버그 자살은 제외)
    if (p.hp === 0 && p.secondLife && !dbgKill) {
      p.secondLife = false;
      p.hp = Math.max(1, Math.round(p.maxHp * SPECIAL.secondLife.hpFrac));
      this.floatAt(p.x, p.y - 34, "💫 불굴! 부활", "#ffe066");
      this.broadcast("secondLife", { id: sessionId, x: Math.round(p.x), y: Math.round(p.y) });
      return;
    }
    if (p.hp === 0) {
      p.dead = true;
      p.nightReady = false;
      // 16단계 모험 모드: 게임 오버 없음 → 잠시 뒤 마을(침대가 있으면 침대)에서 부활
      if (this.adv && rt) {
        this.dropLostBag(p);
        rt.reviveAt = this.gameTime + ADV.reviveMs;
        this.clients.find((c) => c.sessionId === sessionId)?.send("advDown", { inMs: ADV.reviveMs });
      }
      this.monsters.markDirty();
      this.checkGameOver();
      this.updateNightReady();
    }
  }

  /** 46단계 측정용: 건물이 부서지지 않음 (디버그 "bldGod") — 같은 장면을 오래 재려고 */
  private bldGod = false;

  private damageBuilding(id: string, amount: number, by?: string) {
    const b = this.state.buildings.get(id);
    if (!b) return;
    if (by) this.structures.hitBy(id, by, this.gameTime);
    // 36단계: 건물 방어력 (업그레이드 레벨마다, 최소 1은 들어감)
    const armor = buildingArmor(b.level);
    if (armor > 0 && amount > 0) amount = Math.max(1, amount - armor);
    // 61단계 건축가 보호막: 먼저 막음
    amount = this.structures.absorb(id, amount, this.gameTime);
    if (amount <= 0) return;
    // 46단계 디버그(성능 재현): 맞기는 그대로 하되 부서지지는 않게 (체력 1 남김)
    b.hp = Math.max(this.bldGod ? 1 : 0, b.hp - amount);
    this.buildingHitAt.set(id, this.gameTime);
    if (b.hp === 0) this.removeBuilding(id);
    // 46단계: 맞은 것만으로는 길찾기를 바로 다시 하지 않음 (체력에 따른 길 비용은 0.4초 안에 반영) —
    // 예전엔 밤에 벽을 치는 몬스터 때문에 거의 틱마다 길찾기 전체를 다시 계산했음. 부서지면(removeBuilding) 바로.
    else this.monsters.markHpChanged();
  }

  private removeBuilding(id: string) {
    const b = this.state.buildings.get(id);
    if (!b) return;
    this.state.buildings.delete(id);
    this.buildXpAwards.delete(id);
    this.buildingHitAt.delete(id);
    this.builtAt.delete(id);
    this.mergeDirty = true;
    for (const t of buildingTiles(b.kind, b.tx, b.ty)) this.occupancy.delete(`${t.tx},${t.ty}`);
    this.structures.remove(id);
    this.updateStorageCap();
    this.monsters.markDirty();
  }

  private *blockedCells(): Iterable<number> {
    for (const e of this.resourceEntries) {
      if (e.node.alive) yield Math.floor(e.y / TILE_SIZE) * this.mapTiles + Math.floor(e.x / TILE_SIZE);
    }
    if (this.rivals) yield* this.rivals.blockedCells(this.mapTiles);
  }

  // ───────────────────────── 메시지 처리 ─────────────────────────

  private handleInput(client: Client, msg: unknown) {
    const rt = this.runtime.get(client.sessionId);
    if (!rt || typeof msg !== "object" || msg === null) return;
    const { seq, x, y, d, b, f } = msg as Record<string, unknown>;
    if (typeof seq !== "number" || !Number.isInteger(seq) || seq <= rt.lastQueuedSeq) return;

    const v = clampInput(Number(x), Number(y));
    rt.lastQueuedSeq = seq;
    const q: QueuedInput = { seq, x: v.x, y: v.y };
    if (d && typeof d === "object") {
      const dv = d as Record<string, unknown>;
      const dir = clampInput(Number(dv.x), Number(dv.y));
      const len = Math.hypot(dir.x, dir.y);
      if (len > 0.01) q.d = { x: dir.x / len, y: dir.y / len };
    }
    if (b === true || b === 1) q.b = true;
    if (q.d && (f === true || f === 1)) q.f = true; // 64단계: 바람걸음 대시
    rt.queue.push(q);
    if (rt.queue.length > MAX_QUEUED_INPUTS) rt.queue.shift(); // 과도한 입력(스피드핵) 방지
  }

  // ───────────────────────── 21단계: 대시 ─────────────────────────

  /** 최대 충전·쿨타임 (직업 + 능력 + 환생) */
  private dashLimits(player: Player, rt: PlayerRuntime) {
    const rb = this.rebirthDash(rt);
    // 61단계: 모든 직업 최대 2번 (환생 · 능력으로 늘지 않음) · 채집가 "바람걸음" 동안만 +1
    const max = dashCharges(player.cls, (rt.windUntil ?? 0) > this.gameTime ? 1 : 0);
    const cd = dashCooldown(rt.perk.dashCd + rb.cd + rt.gear.dash / 100);
    return { max, cd };
  }

  /** 환생 스킬의 대시 보너스 — 61단계: 쿨타임만 (대시 횟수 +1 은 없어짐) */
  private rebirthDash(rt: PlayerRuntime): { cd: number } {
    return { cd: rt.levels.dash_cd_r * SPECIAL.dashCdPerLv };
  }

  /** 21단계: 팀에서 가장 높은 환생 레벨 (포탑 정비·초록 손처럼 팀 전체에 쓰이는 것) */
  private teamBestLevel(id: StatId): number {
    let best = 0;
    this.runtime.forEach((rt, sid) => {
      if (this.state.players.has(sid)) best = Math.max(best, rt.levels[id] ?? 0);
    });
    return best;
  }

  private startDash(sessionId: string, player: Player, rt: PlayerRuntime, dir: { x: number; y: number }, free = false) {
    if (player.dead || this.state.gameOver || player.picking) return;
    if ((rt.dashLeft ?? 0) > 0) return;
    if (free) {
      // 64단계 채집가 "바람걸음": 스킬을 쓴 직후 한 번 — 충전(2번)은 그대로 둠
      if (!(rt.freeDashUntil && rt.freeDashUntil > this.gameTime)) return;
      rt.freeDashUntil = 0;
    } else {
      if (player.dashCharges <= 0) return;
      const { max, cd } = this.dashLimits(player, rt);
      if (player.dashCharges >= max) rt.dashRefillAt = this.gameTime + cd;
      player.dashCharges--;
    }
    rt.dashLeft = DASH.ticks;
    rt.dashDir = dir;
    rt.dashInvulnUntil = this.gameTime + (dashClass(player.cls).invulnMs ?? DASH.invulnMs);
    rt.dashShoved = new Set();
    const e: DashEvent = { id: sessionId, x: player.x, y: player.y, dx: dir.x, dy: dir.y, cls: player.cls };
    this.broadcast("dash", e);
  }

  /** 충전이 하나씩 다시 참 */
  private refillDash(player: Player, rt: PlayerRuntime, now: number) {
    const { max, cd } = this.dashLimits(player, rt);
    if (player.dashMax !== max) {
      player.dashMax = max;
      if (player.dashCharges > max) player.dashCharges = max;
    }
    if (player.dashCharges >= max) {
      if (player.dashFill !== 100) player.dashFill = 100;
      return;
    }
    if (rt.dashRefillAt === undefined) rt.dashRefillAt = now + cd;
    if (now >= rt.dashRefillAt) {
      player.dashCharges++;
      rt.dashRefillAt = player.dashCharges < max ? now + cd : undefined;
    }
    const fill = rt.dashRefillAt === undefined ? 100 : Math.max(0, Math.min(99, Math.floor(100 - ((rt.dashRefillAt - now) / cd) * 100)));
    if (player.dashFill !== fill) player.dashFill = fill;
  }

  /** 전사 대시: 부딪친 적을 살짝 밀쳐냄 (보스는 안 밀림) */
  private dashShove(sessionId: string, player: Player, rt: PlayerRuntime, pos: { x: number; y: number }) {
    const shove = dashClass(player.cls).shove;
    if (!shove || !rt.dashDir) return;
    this.monsters.forEachNear(pos.x, pos.y, PLAYER_RADIUS + 40, (id, m) => {
      if (Math.hypot(m.x - pos.x, m.y - pos.y) > PLAYER_RADIUS + m.radius + 6) return;
      // 처음 부딪치면 밀쳐내고, 대시가 이어지는 동안은 앞에 두고 같이 밀고 감 (뒤로 빠지지 않게)
      const first = !rt.dashShoved?.has(id);
      rt.dashShoved?.add(id);
      this.monsters.shove(id, rt.dashDir!.x, rt.dashDir!.y, first ? shove : dashStepDistance(player.cls));
      this.monsters.stun(id, 250, this.gameTime);
    });
    void sessionId;
  }

  /**
   * 공격 버튼 (직업에 따라):
   * 1) 사냥꾼: 활 사거리 안(조준 방향)에 몬스터가 있으면 화살
   * 2) 근처 몬스터 → 조준 방향 부채꼴 안을 모두 근접 공격 (전사는 피해 ×1.5)
   * 3) 건축가: 손상됐거나 짓는 중인 건물을 가리키면 수리 (목재 소모)
   * 4) 그 외: 자원 채집 (채집가 ×1.5, 환생 채집량)
   */
  private handleAttack(client: Client, msg: unknown) {
    const rt = this.runtime.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!rt || !player || player.dead || this.state.gameOver) return;

    const now = this.gameTime;
    // 능력 "빠른 손놀림": 공격 속도 (0.8: 네트워크 지터 감안)
    const graceAspd = rt.graceUntil && now < rt.graceUntil ? FOX_GRACE.aspd : 0; // 43단계 신사의 품격
    if (now - rt.lastAttackAt < (ATTACK_COOLDOWN_MS * 0.8) / (1 + rt.perk.attackSpeed + rt.gear.aspd / 100 + graceAspd)) return;
    rt.lastAttackAt = now;

    const aim = this.readAim(msg);
    const hasAim = aim.x !== 0 || aim.y !== 0;
    const cls = classOf(player.cls);

    const swing: SwingEvent = { id: client.sessionId, ax: aim.x, ay: aim.y };
    this.broadcast("swing", swing, { except: client });

    // 60단계: 30일 히든 보스 — 별가루 던지기 (머리 아래 원 · 땅의 앞발) · 별가루 캐기 (모든 직업)
    if (this.sky.stage === 2 && this.skyDustAttack(client.sessionId, player)) return;

    // 42단계 숨은 화가: 공격 없음 — 붓 휘두르기 시늉만 (몬스터 피해 0). 나무·돌 채집은 그대로
    if (cls.noAttack) {
      const res = this.findHarvestTarget(player, hasAim ? aim : null);
      if (res) this.harvest(client.sessionId, rt, res.entry, cls, now);
      return;
    }

    // 0) 13-B 무지개 빔: 조준 방향(없으면 가장 가까운 몬스터 쪽) 일직선 위 모든 몬스터를 관통
    if (cls.beam) {
      let dir = hasAim ? aim : null;
      if (!dir) {
        const near = this.nearestMonster(player.x, player.y, cls.beam.range);
        if (near) {
          const d = near.dist || 1;
          dir = { x: (near.x - player.x) / d, y: (near.y - player.y) / d };
        }
      }
      const hits = dir ? this.rayHits(player.x, player.y, dir.x, dir.y, cls.beam.range, 12) : [];
      if (dir && hits.length > 0) {
        const damage = cls.beam.damage + damageBonusFor(rt.levels.damage) + this.bonusDamage(rt);
        const shot: ShotEvent = {
          x1: Math.round(player.x), y1: Math.round(player.y),
          x2: Math.round(player.x + dir.x * cls.beam.range), y2: Math.round(player.y + dir.y * cls.beam.range),
          by: client.sessionId, kind: "rainbow",
        };
        this.broadcast("shot", shot);
        for (const h of hits) this.hitMonster(client.sessionId, rt, h.id, damage, dir.x, dir.y);
        return;
      }
    }

    // 0-b) 39단계 떡 던지기 (아기 달토끼): 몬스터는 피해 + 느려짐, 날아가는 길의 아군은 체력 조금
    if (cls.tteok && this.throwTteok(client.sessionId, rt, player, cls.tteok, hasAim ? aim : null)) return;

    // 0-c) 43단계 여우신사 "지목": 원거리 약한 피해 + 👉 (맞힐 적이 없으면 채집으로)
    if (cls.foxPoint && this.foxPoint(client.sessionId, rt, player, hasAim ? aim : null)) return;

    // 1) 활 (능력 "관통 화살": 일직선 위 몬스터 여러 마리)
    if (cls.bow) {
      let dir = hasAim ? aim : null;
      if (!dir) {
        const near = this.nearestMonster(player.x, player.y, cls.bow.range * (1 + rt.perk.bowRange));
        if (near) {
          const d = near.dist || 1;
          dir = { x: (near.x - player.x) / d, y: (near.y - player.y) / d };
        }
      }
      // 21단계: 보스는 사거리 증가 능력을 무시 (기본 사거리 안에서만 맞음) → 보스 공격 범위 밖에서 일방적으로 때리기 막기
      const baseRange = cls.bow.range;
      const hits = (dir ? this.rayHits(player.x, player.y, dir.x, dir.y, baseRange * (1 + rt.perk.bowRange), 10) : []).filter(
        (h) => h.dist <= baseRange || !this.monsters.info(h.id)?.boss,
      );
      if (hits.length > 0) {
        const n = 1 + Math.round(rt.perk.pierce);
        const damage = cls.bow.damage + damageBonusFor(rt.levels.damage) + this.bonusDamage(rt);
        const shown = hits.slice(0, n);
        // 화살 그림은 하나 (마지막으로 맞는 몬스터까지 관통)
        shown.forEach((h, i) => this.fireArrow(client.sessionId, rt, player, h, damage, i === shown.length - 1, cls.bow!.kind));
        return;
      }
    }

    // 2) 근접
    const hits: { id: string; dx: number; dy: number }[] = [];
    this.monsters.forEachNear(player.x, player.y, PLAYER_RADIUS + 20 + ATTACK_REACH, (id, m) => {
      const dx = m.x - player.x;
      const dy = m.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > PLAYER_RADIUS + m.radius + ATTACK_REACH) return;
      const close = d < PLAYER_RADIUS + m.radius + 2;
      if (hasAim && !close && (dx * aim.x + dy * aim.y) / (d || 1) < ATTACK_ARC_COS) return;
      hits.push({ id, dx: dx / (d || 1), dy: dy / (d || 1) });
    });
    if (hits.length > 0) {
      const giant = (rt.giantUntil ?? 0) > now ? (rt.giantMeleeMul ?? 1) : 1; // 61단계 거인의 분노
      const damage = Math.round((damageFor(rt.levels.damage) + this.bonusDamage(rt)) * cls.meleeMul * giant);
      for (const h of hits) this.hitMonster(client.sessionId, rt, h.id, damage, h.dx, h.dy);
      // 41단계 상자 고양이 3D 냥냥펀치: 맞은 적이 가끔 멍해짐 ("?")
      if (cls.punch) {
        const huh = hits.filter((h) => Math.random() < cls.punch!.dazeChance && this.monsters.daze(h.id, cls.punch!.dazeMs, now)).map((h) => h.id);
        if (huh.length > 0) this.broadcast("huh", { ids: huh, ms: cls.punch.dazeMs });
      }
      return;
    }

    // 3) 수리 대상 / 4) 자원 중 더 가까운 것
    const resource = this.findHarvestTarget(player, hasAim ? aim : null);
    const repair = cls.repair ? this.findRepairTarget(player, hasAim ? aim : null) : null;
    if (repair && (!resource || repair.dist <= resource.dist)) {
      this.repairBuilding(client, repair.id, cls);
      return;
    }
    if (resource) this.harvest(client.sessionId, rt, resource.entry, cls, now);
  }

  /** 60단계: 별가루를 들고 있으면 던지기, 아니면 (또는 못 던지는 자리면) 가까운 별가루 캐기. 했으면 true */
  /** 60단계 별 사냥 노포: 넣은 별가루 · 다음에 쏠 수 있는 때 (건물 id 별) */
  private ballistas = new Map<string, { load: number; readyAt: number }>();

  /** 60단계: 별 사냥 노포 — 용이 있으면 머리를 자동으로 쏨 · 용이 사라지면 노포도 사라짐 */
  private updateBallistas(now: number) {
    const B = SKY.ballista;
    const gone: string[] = [];
    this.state.buildings.forEach((b, id) => {
      if (!BUILDINGS[b.kind as BuildingKind]?.skyOnly) return;
      if (!this.sky.active) {
        gone.push(id);
        return;
      }
      if (b.progress < 100) return;
      let st = this.ballistas.get(id);
      if (!st) this.ballistas.set(id, (st = { load: 0, readyAt: now + 600 }));
      if (now < st.readyAt) return;
      const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
      const n = st.load;
      const r = this.sky.ballistaHit(c.x, c.y, n);
      if (!r) return;
      st.load = 0;
      st.readyAt = now + B.cooldownMs;
      this.broadcast("skyBolt", { b: id, x: Math.round(c.x), y: Math.round(c.y), n, ...r });
    });
    for (const id of gone) {
      this.removeBuilding(id);
      this.broadcast("skyBallistaGone", { b: id });
    }
    if (this.ballistas.size > 0) for (const id of this.ballistas.keys()) if (!this.state.buildings.has(id)) this.ballistas.delete(id);
  }

  /** 60단계: 별가루를 든 채 다 지은 별 사냥 노포 가까이 → 넣기 */
  private loadBallista(by: string, player: Player): boolean {
    const B = SKY.ballista;
    let best: string | null = null;
    let bd = Infinity;
    this.state.buildings.forEach((b, id) => {
      if (!BUILDINGS[b.kind as BuildingKind]?.skyOnly || b.progress < 100) return;
      const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
      const d = Math.hypot(c.x - player.x, c.y - player.y);
      if (d <= B.loadReach && d < bd) {
        best = id;
        bd = d;
      }
    });
    if (!best) return false;
    const id: string = best;
    let st = this.ballistas.get(id);
    if (!st) this.ballistas.set(id, (st = { load: 0, readyAt: this.gameTime }));
    const put = Math.min(player.starDust, B.maxLoad - st.load);
    if (put <= 0) return false;
    st.load += put;
    player.starDust -= put;
    // 넣으면 곧 쏨 (기본 화살 쿨타임을 기다리지 않음)
    st.readyAt = Math.min(st.readyAt, this.gameTime + 300);
    const b = this.state.buildings.get(id)!;
    const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
    this.broadcast("skyLoad", { id: by, b: id, x: Math.round(c.x), y: Math.round(c.y), n: put, load: st.load });
    return true;
  }

  private skyDustAttack(by: string, player: Player): boolean {
    if (player.starDust > 0 && this.loadBallista(by, player)) return true;
    if (player.starDust > 0) {
      const n = player.starDust;
      const r = this.sky.throwDust(player.x, player.y, n);
      if (r) {
        player.starDust = 0;
        this.broadcast("skyThrow", { id: by, x: Math.round(player.x), y: Math.round(player.y), n, ...r });
        return true;
      }
    }
    if (player.starDust >= SKY.dust.carryMax) return false;
    const d = this.sky.dustNear(player.x, player.y);
    if (!d) return false;
    const got = this.sky.mineDust(d, player.cls === "gatherer");
    const x = d.x;
    const y = d.y;
    if (got > 0) {
      const before = player.starDust;
      player.starDust = Math.min(SKY.dust.carryMax, before + got);
      this.broadcast("skyDustGot", { id: by, x, y, n: player.starDust - before, total: player.starDust });
    } else {
      this.broadcast("skyDustHit", { id: by, x, y });
    }
    return true;
  }

  /**
   * 43단계 여우신사 "지목": 조준 방향(없으면 가까운 적)의 첫 적에게 약한 피해 + 👉 markMs 동안.
   * 그동안 모두가 그 적에게 주는 피해 ×markMul. 한 사람이 붙일 수 있는 👉 는 maxMarks 개 (넘으면 가장 오래된 것이 떨어짐)
   */
  private foxPoint(by: string, rt: PlayerRuntime, player: Player, aim: { x: number; y: number } | null): boolean {
    const F = FOX_POINT;
    let dir = aim;
    if (!dir) {
      const near = this.nearestMonster(player.x, player.y, F.range);
      if (near) {
        const d = near.dist || 1;
        dir = { x: (near.x - player.x) / d, y: (near.y - player.y) / d };
      }
    }
    if (!dir) return false;
    const hit = this.rayHit(player.x, player.y, dir.x, dir.y, F.range, 12);
    if (!hit) return false;
    const shot: ShotEvent = {
      x1: Math.round(player.x), y1: Math.round(player.y),
      x2: Math.round(player.x + dir.x * hit.dist), y2: Math.round(player.y + dir.y * hit.dist),
      by, kind: "point",
    };
    this.broadcast("shot", shot);
    const now = this.gameTime;
    // 표시 먼저 (이번 한 방도 +25%)
    const marks = (rt.marks ??= []).filter((id) => this.monsters.markOf(id) === by && id !== hit.id);
    const drop: string[] = [];
    if (this.monsters.mark(hit.id, by, F.markMs, F.markMul, now)) {
      marks.push(hit.id);
      while (marks.length > F.maxMarks) {
        const old = marks.shift()!;
        this.monsters.unmark(old, by);
        drop.push(old);
      }
      this.broadcast("foxMark", { by, id: hit.id, ms: F.markMs, drop });
    }
    rt.marks = marks;
    this.hitMonster(by, rt, hit.id, F.damage + damageBonusFor(rt.levels.damage) + this.bonusDamage(rt), dir.x, dir.y);
    return true;
  }

  /** 39단계: 떡 던지기. 맞힐 몬스터나 아군이 있어서 던졌으면 true (없으면 근접·채집으로 넘어감) */
  private throwTteok(by: string, rt: PlayerRuntime, player: Player, t: NonNullable<ClassDef["tteok"]>, aim: { x: number; y: number } | null): boolean {
    let dir = aim;
    if (!dir) {
      const near = this.nearestMonster(player.x, player.y, t.range);
      if (near) {
        const d = near.dist || 1;
        dir = { x: (near.x - player.x) / d, y: (near.y - player.y) / d };
      }
    }
    if (!dir) return false;
    const hit = this.rayHit(player.x, player.y, dir.x, dir.y, t.range, 12);
    const end = hit ? hit.dist : t.range;
    // 날아가는 길 위(몬스터에 닿기 전)의 아군: 가장 가까운 한 명이 받아먹음
    let ally: { p: Player; along: number } | null = null;
    this.state.players.forEach((p) => {
      if (p === player || p.dead || p.picking) return;
      const rx = p.x - player.x;
      const ry = p.y - player.y;
      const along = rx * dir!.x + ry * dir!.y;
      if (along < 0 || along > end) return;
      if (Math.abs(rx * dir!.y - ry * dir!.x) > PLAYER_RADIUS + 8) return;
      if (!ally || along < ally.along) ally = { p, along };
    });
    const a = ally as { p: Player; along: number } | null;
    if (!hit && !a) return false;
    const stop = a ? a.along : end;
    const shot: ShotEvent = {
      x1: Math.round(player.x), y1: Math.round(player.y),
      x2: Math.round(player.x + dir.x * stop), y2: Math.round(player.y + dir.y * stop),
      by, kind: "tteok",
    };
    this.broadcast("shot", shot);
    if (a) {
      const healed = Math.min(a.p.maxHp - a.p.hp, t.allyHeal);
      if (healed > 0) {
        a.p.hp += healed;
        this.floatAt(a.p.x, a.p.y - 30, `+${healed}`, "#5cff8a");
      }
      return true;
    }
    const h = hit!;
    this.hitMonster(by, rt, h.id, t.damage + damageBonusFor(rt.levels.damage) + this.bonusDamage(rt), dir.x, dir.y);
    this.monsters.slow(h.id, t.slowMul, t.slowMs, this.gameTime);
    return true;
  }

  private readAim(msg: unknown) {
    const raw = (typeof msg === "object" && msg !== null ? msg : {}) as Record<string, unknown>;
    const aim = clampInput(Number(raw.ax), Number(raw.ay));
    const len = Math.hypot(aim.x, aim.y);
    if (len <= 0.1) return { x: 0, y: 0 };
    return { x: aim.x / len, y: aim.y / len };
  }

  /** (x,y) 에서 (dx,dy) 방향으로 range 안에서 처음 맞는 몬스터. tolerance: 판정 여유(px) */
  private rayHit(x: number, y: number, dx: number, dy: number, range: number, tolerance: number) {
    return this.rayHits(x, y, dx, dy, range, tolerance)[0] ?? null;
  }

  /** 직선 위의 몬스터들 (가까운 순) */
  private rayHits(x: number, y: number, dx: number, dy: number, range: number, tolerance: number) {
    const out: { id: string; x: number; y: number; dist: number }[] = [];
    this.monsters.forEachNear(x + (dx * range) / 2, y + (dy * range) / 2, range / 2 + 30, (id, m) => {
      const rx = m.x - x;
      const ry = m.y - y;
      const along = rx * dx + ry * dy;
      if (along < 0 || along > range + m.radius) return;
      const side = Math.abs(rx * dy - ry * dx);
      if (side > m.radius + tolerance) return;
      out.push({ id, x: m.x, y: m.y, dist: along });
    });
    return out.sort((a, b) => a.dist - b.dist);
  }

  /** 무기 강화 + 능력으로 더해지는 피해 */
  private bonusDamage(rt: PlayerRuntime) {
    return weaponBonus(this.state.weaponLevel) + rt.perk.damage + rt.lvBonus.damage;
  }

  // ───────────────────────── 27단계: 장비 ─────────────────────────

  /** 장착이 바뀜 → 능력치 · 다른 사람에게 보이는 장비 */
  private onGearTotals(sid: string, totals: GearTotals, eq: Record<GearSlot, GearItem | null>) {
    const rt = this.runtime.get(sid);
    const p = this.state.players.get(sid);
    if (rt) rt.gear = totals;
    if (!p || !rt) return;
    p.gearSpd = Math.max(0, Math.min(255, totals.spd));
    p.gear = JSON.stringify(GEAR_SLOTS.map((s) => eq[s]).filter((x): x is GearItem => !!x).map((it) => (it.fx ? [it.b, it.r, it.s, it.fx] : [it.b, it.r, it.s])));
    this.refreshMaxHp(p, rt);
    const max = this.dashLimits(p, rt).max;
    if (p.dashMax !== max) {
      p.dashMax = max;
      p.dashCharges = Math.min(p.dashCharges, max);
    }
  }

  private handleGear(client: Client, op: "equip" | "unequip" | "sell" | "salvage", msg: unknown) {
    const sid = client.sessionId;
    const p = this.state.players.get(sid);
    if (!p || p.picking) return;
    const m = (msg ?? {}) as { id?: unknown; slot?: unknown };
    const id = typeof m.id === "string" ? m.id : "";
    let err: string | null = null;
    if (op === "equip") err = this.gear.equip(sid, id, p.cls);
    else if (op === "unequip") {
      if (!(GEAR_SLOTS as string[]).includes(String(m.slot))) return;
      err = this.gear.unequip(sid, m.slot as GearSlot);
    } else if (op === "sell") {
      // 상점은 모험 모드에만 (생존은 분해만)
      if (!this.adv) err = "생존 모드에는 상점이 없어요 — 분해해서 재료로 바꿀 수 있어요";
      else if (!this.shopNear(p)) err = "상점 가까이에서만 팔 수 있어요";
      else {
        const it = this.gear.take(sid, id);
        if (!it) err = "가방에 없는 장비예요";
        else {
          const coins = sellPrice(it);
          this.state.coins += coins;
          client.send("gearDone", { op, name: gearName(it), coins });
        }
      }
    } else {
      const it = this.gear.take(sid, id);
      if (!it) err = "가방에 없는 장비예요";
      else {
        const got = this.gain(GEAR.salvage[it.r] as Partial<Stock>);
        client.send("gearDone", { op, name: gearName(it), res: got });
      }
    }
    if (err) client.send("buildError", { reason: err });
  }

  /** 전설 "천둥": 맞은 적 둘레 가까운 적 몇에게 번개 */
  private thunder(by: string, from: string, base: number) {
    const src = this.state.monsters.get(from);
    if (!src) return;
    const T = LEGEND.thunder;
    const near: { id: string; d: number; x: number; y: number }[] = [];
    this.monsters.forEachNear(src.x, src.y, T.range, (id, m) => {
      if (id === from) return;
      const d = Math.hypot(m.x - src.x, m.y - src.y);
      if (d <= T.range) near.push({ id, d, x: m.x, y: m.y });
    });
    near.sort((a, b) => a.d - b.d);
    const hit = near.slice(0, T.targets);
    for (const h of hit) this.monsters.damage(h.id, Math.max(1, Math.round(base * T.mul)), by, 0, 0);
    this.broadcast("gearFx", { kind: "thunder", x: Math.round(src.x), y: Math.round(src.y), pts: hit.map((h) => [Math.round(h.x), Math.round(h.y)]) });
  }

  /** 전설 "불길": 대시 자리에 불 */
  private dropFlame(by: string, rt: PlayerRuntime, x: number, y: number) {
    const F = LEGEND.flame;
    if (rt.flameAt && Math.hypot(rt.flameAt.x - x, rt.flameAt.y - y) < F.spacing) return;
    rt.flameAt = { x, y };
    const dmg = Math.max(2, Math.round((damageFor(rt.levels.damage) + this.bonusDamage(rt)) * F.dmgMul * (1 + rt.gear.atk / 100)));
    this.flames.push({ x, y, until: this.gameTime + F.lifeMs, by, dmg, nextAt: this.gameTime + F.tickMs });
    if (this.flames.length > 80) this.flames.shift();
    this.broadcast("gearFx", { kind: "flame", x: Math.round(x), y: Math.round(y), ms: F.lifeMs });
  }

  private updateFlames(now: number) {
    const F = LEGEND.flame;
    this.flames = this.flames.filter((f) => f.until > now);
    for (const f of this.flames) {
      if (now < f.nextAt) continue;
      f.nextAt = now + F.tickMs;
      this.monsters.forEachNear(f.x, f.y, F.radius + 20, (id, m) => {
        if (Math.hypot(m.x - f.x, m.y - f.y) <= F.radius + m.radius) this.monsters.damage(id, f.dmg, f.by, 0, 0);
      });
    }
  }

  /** 플레이어가 몬스터를 때림: 능력 "급소 찌르기"(치명타) / "흡혈" 적용 */
  private hitMonster(sessionId: string, rt: PlayerRuntime, id: string, base: number, kx: number, ky: number) {
    const crit = rt.perk.crit > 0 && Math.random() < rt.perk.crit;
    // 버프 깃발 / 환생 "보스 사냥꾼" · "처형"
    let mul = rt.buffMul;
    // 18단계: 별 물약
    if ((this.state.players.get(sessionId)?.powerSec ?? 0) > 0) mul *= POTION.power.mul;
    const info = this.monsters.info(id);
    if (info?.boss) mul *= 1 + rt.levels.boss_slayer * SPECIAL.bossDamagePerLv;
    if (info && info.hpFrac <= SPECIAL.execute.threshold) mul *= 1 + rt.levels.execute * SPECIAL.execute.perLv;
    // 60단계: 30일 히든 보스 — 공격이 약한 직업(채집가 · 건설가)은 용에게 주는 피해 ×2
    if (info && (info.kind === "sky_head" || info.kind === "sky_paw")) mul *= SKY.classDamageMul[this.state.players.get(sessionId)?.cls ?? ""] ?? 1;
    // 27단계: 장비 공격력
    mul *= 1 + rt.gear.atk / 100;
    // 28단계: 생존 밤 빛 밖
    if (this.state.players.get(sessionId)?.dark) mul *= DARKNESS.attackMul;
    base *= mul;
    const { dealt } = this.monsters.damage(id, crit ? base * 2 : base, sessionId, kx, ky, crit);
    // 27단계 전설 "천둥": 가끔 가까운 적에게 번개
    if (rt.gear.fx.includes("thunder") && dealt > 0 && Math.random() < LEGEND.thunder.chance) this.thunder(sessionId, id, base);
    if (rt.perk.lifesteal <= 0 || dealt <= 0) return;
    const p = this.state.players.get(sessionId);
    if (!p || p.dead || p.hp >= p.maxHp) return;
    rt.lifeFrac += dealt * rt.perk.lifesteal;
    const heal = Math.floor(rt.lifeFrac);
    if (heal <= 0) return;
    rt.lifeFrac -= heal;
    p.hp = Math.min(p.maxHp, p.hp + heal);
  }

  private nearestMonster(x: number, y: number, range: number) {
    let best: { id: string; x: number; y: number; dist: number } | null = null;
    this.monsters.forEachNear(x, y, range, (id, m) => {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d <= range && (!best || d < best.dist)) best = { id, x: m.x, y: m.y, dist: d };
    });
    return best as { id: string; x: number; y: number; dist: number } | null;
  }

  private fireArrow(by: string, rt: PlayerRuntime, from: { x: number; y: number }, to: { id: string; x: number; y: number }, damage: number, draw = true, kind?: ShotEvent["kind"]) {
    if (draw) {
      const shot: ShotEvent = { x1: Math.round(from.x), y1: Math.round(from.y), x2: Math.round(to.x), y2: Math.round(to.y), by, ...(kind ? { kind } : {}) };
      this.broadcast("shot", shot);
    }
    const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    this.hitMonster(by, rt, to.id, damage, (to.x - from.x) / d, (to.y - from.y) / d);
  }

  /**
   * 사거리 안(조준 방향 앞쪽) 가장 가까운 자원 하나.
   * 37단계: 판정은 그림 크기(RESOURCE_HIT) 기준 + 서버 위치가 화면보다 조금 뒤처지는 만큼 넉넉히 (HARVEST_LAG_SLACK).
   *         앞쪽은 반원보다 조금 넓게 (옆으로 살짝 뒤 −0.25 까지), 딱 붙어 있으면 방향 상관없이.
   */
  private findHarvestTarget(player: Player, aim: { x: number; y: number } | null) {
    let best: { entry: ResourceEntry; dist: number } | null = null;
    const reach = HARVEST_REACH + HARVEST_LAG_SLACK;
    this.resourceGrid.query(player.x, player.y, reach + 60, (e) => {
      if (!e.node.alive) return;
      const gap = resourceGap(e.node.kind, e.x, e.y, player.x, player.y);
      if (gap > reach || (best && gap >= best.dist)) return;
      if (aim && gap > HARVEST_TOUCH_GAP) {
        const q = resourceHitPoint(e.node.kind, e.x, e.y, player.x, player.y);
        const dx = q.x - player.x;
        const dy = q.y - player.y;
        if ((dx * aim.x + dy * aim.y) / (Math.hypot(dx, dy) || 1) < -0.25) return;
      }
      best = { entry: e, dist: gap };
    });
    return best as { entry: ResourceEntry; dist: number } | null;
  }

  /** 건축가: 손상됐거나 짓는 중인 건물 (조준 방향 앞쪽) */
  private findRepairTarget(player: Player, aim: { x: number; y: number } | null) {
    let best: { id: string; dist: number } | null = null;
    const reach = PLAYER_RADIUS + ATTACK_REACH + TILE_SIZE / 2;
    this.structures.forEachNear(player.x, player.y, reach + TILE_SIZE / 2, (st) => {
      if (!this.structures.needsRepair(st.id)) return;
      const dx = st.cx - player.x;
      const dy = st.cy - player.y;
      const d = Math.hypot(dx, dy);
      if (d > reach || (best && d >= best.dist)) return;
      if (aim && d > TILE_SIZE * 0.75 && (dx * aim.x + dy * aim.y) / (d || 1) < ATTACK_ARC_COS) return;
      best = { id: st.id, dist: d };
    });
    return best as { id: string; dist: number } | null;
  }

  private repairBuilding(client: Client, id: string, cls: ClassDef) {
    const repair = cls.repair!;
    if (this.state.wood < repair.woodCost) return client.send("buildError", { reason: "수리할 목재가 없어요" });
    const amount = Math.round(repair.amount * (1 + (this.runtime.get(client.sessionId)?.perk.repairPower ?? 0)));
    if (!this.structures.repair(id, amount)) return;
    this.pay({ wood: repair.woodCost });
    const st = this.structures.get(id)!;
    this.floatAt(st.cx, st.cy - 20, `🔧 +${amount}`, "#7ee0ff", client.sessionId);
  }

  private harvest(by: string, rt: PlayerRuntime, entry: ResourceEntry, cls: ClassDef, now: number) {
    // 채집량 (환생 × 직업 × 능력 "풍족한 손")
    let mul = gatherMultiplier(rt.levels.gather) * cls.gatherMul * (1 + rt.perk.gather + rt.gear.gather / 100);
    // 61단계 채집가 풍요의 손: 채집량 ×3 · 캐는 속도 ×2 (한 번 칠 때 두 번 캠)
    const bounty = (rt.bountyUntil ?? 0) > now ? cls.ult : undefined;
    if (bounty) mul *= bounty.gatherMul ?? 3;
    let got = 0;
    for (let i = 0; i < (bounty?.hits ?? 1) && entry.node.alive; i++) got += this.hitNode(entry, by, mul, rt, now, undefined, rt.lvBonus.gatherFlat);
    // 61단계 채집 게이지: 캔 만큼 참 (풍요의 손을 쓰는 동안은 안 참)
    const gp = this.state.players.get(by);
    // 64단계: 캔 자원 수가 아니라 캘 때마다 1칸 (게이지 200 → 0.5%씩)
    if (gp && cls.ult?.gauge && !bounty && got > 0 && gp.ultGauge < cls.ult.gauge) gp.ultGauge = Math.min(cls.ult.gauge, gp.ultGauge + 1);
    // 14단계: 채집 경험치
    this.addXp(by, LEVEL.gatherXp);
    // 능력 "약초 채집": 채집할 때마다 체력 회복
    const p = this.state.players.get(by);
    if (p && !p.dead && rt.perk.gatherHeal > 0) p.hp = Math.min(p.maxHp, p.hp + rt.perk.gatherHeal);
    // 환생 "보물 발견": 확률로 희귀 광석
    if (p && rt.levels.treasure > 0 && Math.random() < rt.levels.treasure * SPECIAL.treasureChancePerLv) {
      const res = this.state.day >= 5 ? "gold_ore" : "copper_ore";
      const got = this.gain({ [res]: 1 });
      if (got[res]) this.floatAt(entry.x, entry.y - 30, `💎 ${RESOURCE_TYPES[res].label} +1`, "#7fd0ff", by);
    }
  }

  /** 텔레포트 패드: 연결된 패드 위에 올라서면 짝 패드로 (내렸다가 다시 올라서야 또 탐) */
  private checkTeleport(sessionId: string, p: Player, rt: PlayerRuntime, now: number) {
    if (p.dead) return;
    const pad = this.structures.padAt(p.x, p.y);
    if (!pad) {
      rt.onPad = undefined;
      return;
    }
    if (rt.onPad === pad.id || now < rt.padReadyAt) return;
    const e: TeleportEvent = { id: sessionId, x1: Math.round(p.x), y1: Math.round(p.y), x2: Math.round(pad.to.x), y2: Math.round(pad.to.y) };
    p.x = pad.to.x;
    p.y = pad.to.y;
    rt.onPad = pad.to.id;
    rt.padReadyAt = now + Math.round(pad.cooldownMs * Math.max(0.2, 1 - rt.levels.pad_quick * SPECIAL.padQuickPerLv));
    this.broadcast("teleport", e);
  }

  /** 환생 "시작 건물": 플레이어 주변 빈칸에 랜덤 건물을 완성된 채로 */
  private placeFreeBuildings(owner: string, p: Player, count: number) {
    const list = SPECIAL.freeBuildings;
    for (let i = 0; i < count; i++) {
      const kind = list[Math.floor(Math.random() * list.length)];
      const spot = this.findFreeTile(p.x, p.y);
      if (!spot) return;
      const def = BUILDINGS[kind];
      const b = new Building();
      b.kind = kind;
      b.tx = spot.tx;
      b.ty = spot.ty;
      b.maxHp = def.maxHp;
      b.hp = def.maxHp;
      b.owner = owner;
      const id = `b${this.nextBuildingId++}`;
      this.structures.add(id, b, 1, true);
      this.state.buildings.set(id, b);
      this.occupancy.set(`${spot.tx},${spot.ty}`, { id, kind });
      this.floatAt((spot.tx + 0.5) * TILE_SIZE, spot.ty * TILE_SIZE - 10, `🎁 ${def.icon} ${def.name}`, "#ffe066");
    }
    this.updateStorageCap();
    this.monsters.markDirty();
  }

  /** (x,y) 근처(2~6칸) 빈 칸: 건물·자원·플레이어가 없는 곳 */
  private findFreeTile(x: number, y: number): { tx: number; ty: number } | null {
    const tx0 = Math.floor(x / TILE_SIZE);
    const ty0 = Math.floor(y / TILE_SIZE);
    for (let ring = 2; ring <= 6; ring++) {
      const cands: { tx: number; ty: number }[] = [];
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          cands.push({ tx: tx0 + dx, ty: ty0 + dy });
        }
      }
      // 고리 안에서 무작위 순서
      for (let i = cands.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cands[i], cands[j]] = [cands[j], cands[i]];
      }
      for (const c of cands) {
        const cx = (c.tx + 0.5) * TILE_SIZE;
        const cy = (c.ty + 0.5) * TILE_SIZE;
        if (cx < EDGE_MARGIN || cy < EDGE_MARGIN || cx > this.mapPx - EDGE_MARGIN || cy > this.mapPx - EDGE_MARGIN) continue;
        if (this.occupancy.has(`${c.tx},${c.ty}`)) continue;
        if (this.adv?.zoneCheck(c.tx, c.ty)) continue;
        const nodes: { x: number; y: number; kind: string }[] = [];
        this.resourceGrid.query(cx, cy, TILE_SIZE * 2, (e) => nodes.push({ x: e.x, y: e.y, kind: e.node.kind }));
        if (resourcesOnTile(c.tx, c.ty, nodes).length > 0) continue;
        let blocked = false;
        this.state.players.forEach((pl) => {
          if (Math.abs(pl.x - cx) < TILE_SIZE / 2 + PLAYER_RADIUS && Math.abs(pl.y - cy) < TILE_SIZE / 2 + PLAYER_RADIUS) blocked = true;
        });
        if (!blocked) return c;
      }
    }
    return null;
  }

  /** 자동 채집기: 반경 안 가장 가까운 살아있는 자원을 한 번 캠 */
  private harvestNear(x: number, y: number, radius: number, by: string, amount: number): boolean {
    let best: ResourceEntry | null = null;
    let bestDist = Infinity;
    this.resourceGrid.query(x, y, radius + 20, (e) => {
      if (!e.node.alive) return;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= radius + e.r && d < bestDist) {
        bestDist = d;
        best = e;
      }
    });
    if (!best) return false;
    this.hitNode(best, by, 1, { gatherFrac: 0 }, this.gameTime, amount);
    return true;
  }

  /** 자원 노드를 한 번 캠. mul: 채집량 배율 (소수점은 frac 에 모아 뒀다가 1이 되면 지급) */
  private hitNode(entry: ResourceEntry, by: string, mul: number, frac: { gatherFrac: number }, now: number, exact?: number, flat = 0): number {
    const { id, node } = entry;
    const def = RESOURCES[node.kind as ResourceKind];
    node.hp = Math.max(0, node.hp - 1);
    frac.gatherFrac += def.perHit * mul;
    let amount = Math.floor(frac.gatherFrac + 1e-9);
    frac.gatherFrac -= amount;
    if (exact !== undefined) amount = exact; // 자동 채집기: 정확히 이만큼
    amount += flat; // 14단계 채집가 레벨업 보너스: 한 번 칠 때마다 +
    const got = this.gain({ [def.gives]: amount })[def.gives] ?? 0;

    // 55-8단계: 업적 — 사람이 캔 것 (내 봇이 캔 것도 주인 몫으로)
    if (amount > 0) {
      const who = this.state.players.has(by) ? by : this.state.bots.list.get(by)?.owner ?? "";
      const wrt = who ? this.runtime.get(who) : undefined;
      if (wrt) this.achAdd(wrt, def.gives, amount);
    }
    const event: HarvestEvent = { nodeId: id, by, resource: def.gives, amount: got, full: got < amount };
    this.broadcast("harvest", event);

    if (node.hp === 0) {
      node.alive = false;
      this.respawnAt.set(id, now + this.resRespawnMs(node, def.respawnMs));
      this.monsters.markDirty();
    }
    return got;
  }

  /** 24단계: AI 채집가가 자원을 한 번 캠 (우리 창고에는 안 들어감, 노드는 똑같이 줄어듦) */
  private aiHitNode(id: string, by: string): boolean {
    const entry = this.resourceById.get(id);
    if (!entry || !entry.node.alive) return false;
    const { node } = entry;
    const def = RESOURCES[node.kind as ResourceKind];
    node.hp = Math.max(0, node.hp - 1);
    const event: HarvestEvent = { nodeId: id, by, resource: def.gives, amount: 0 };
    this.broadcast("harvest", event);
    if (node.hp === 0) {
      node.alive = false;
      this.respawnAt.set(id, this.gameTime + this.resRespawnMs(node, def.respawnMs));
      this.monsters.markDirty();
    }
    return true;
  }

  private floatAt(x: number, y: number, text: string, color: string, by?: string) {
    const e: FloatEvent = { x: Math.round(x), y: Math.round(y), text, color, by };
    this.broadcast("float", e);
  }

  // ───────────────────────── 직업 / 스킬 / 요리 ─────────────────────────

  /** 직업 선택: 접속 직후(고르는 중) 또는 게임 오버 화면(다음 판)에서만 */
  private handleChooseClass(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    const cls = (msg as { cls?: unknown } | null)?.cls;
    if (!player || !rt || !isClassId(cls)) return;
    if (!this.classOpen(cls, player)) return client.send("classError", { reason: "아직 만나지 못한 친구예요" });
    // 39-4단계: 게임 중에 숨은 친구가 나타났으면 그때 한 번만 그 친구로 바꿀 수 있음
    const swap = !player.picking && !this.state.gameOver && cls === rt.hiddenSwap;
    if (!player.picking && !this.state.gameOver && !swap) {
      return client.send("classError", { reason: "직업은 판이 시작할 때만 바꿀 수 있어요" });
    }
    if (swap) rt.hiddenSwap = undefined;
    const fresh = player.picking;
    // 64단계: 처음 고를 때 보조 직업도 (없거나 같은 직업이면 보조 없음)
    if (fresh) {
      const cls2 = (msg as { cls2?: unknown } | null)?.cls2;
      // 68단계: 주 직업과 보조 직업은 같을 수 없음 (화면에서도 회색으로 막지만 서버가 다시 확인)
      if (cls2 === cls) return client.send("classError", { reason: "주 직업과 보조 직업은 달라야 해요" });
      player.cls2 = isClassId(cls2) && cls2 !== cls && this.classOpen(cls2, player) ? cls2 : "";
      // 70단계: 혼자일 때 보조 직업을 골랐으면 나중에 사람이 들어와도 계속 바꾸기
      player.subKeep = !!player.cls2 && this.soloRun();
      player.onSub = false;
      player.swapping = false;
      rt.cdStore = undefined;
      rt.swapAt = undefined;
      rt.swapReadyAt = undefined;
    } else if (swap && player.cls2 === cls) player.cls2 = "";
    player.cls = cls;
    player.picking = false;
    rt.lvBonus = levelBonus(cls, player.lv);
    // 27단계: 다른 직업 무기는 가방으로
    this.gear.checkClass(client.sessionId, cls);
    // 21단계: 직업을 고르면 대시 충전 가득
    player.dashMax = this.dashLimits(player, rt).max;
    player.dashCharges = player.dashMax;
    rt.dashRefillAt = undefined;
    // 61단계: 채집 게이지는 가득 찬 채로 시작
    player.ultGauge = classOf(cls).ult?.gauge ?? 0;
    this.updateNightReady();
    this.refreshMaxHp(player, rt);
    if (fresh) player.hp = player.maxHp;
  }

  /** 39-3단계: "너무 멀어서 닿지 않아요" — 때린 사람(봇이면 주인)에게, 사람마다 3초에 한 번 */
  private zoneNoticeAt = new Map<string, number>();
  private zoneNotice(by: string) {
    const who = this.state.players.has(by) ? by : this.state.bots.list.get(by)?.owner || this.state.buildings.get(by)?.owner || "";
    if (!who) return;
    const now = this.gameTime;
    if (now - (this.zoneNoticeAt.get(who) ?? -Infinity) < BOSS_ZONE.noticeMs) return;
    this.zoneNoticeAt.set(who, now);
    this.clients.find((c) => c.sessionId === who)?.send("zoneBlocked", { text: "💫 너무 멀어서 닿지 않아요 — 보스 구역 안으로 들어가세요" });
  }

  /** 55-8단계: 테스트(디버그)로 이 방에서 연 숨은 친구 비트 — 지금·나중에 들어오는 모두에게 */
  private debugBits = 0;

  /** 고를 수 있는 직업인가 (55-8단계: 숨은 친구는 그 사람이 업적으로 해금한 뒤에만) */
  private classOpen(cls: string | undefined, p: Player): boolean {
    const key = hiddenKeyOf(cls);
    return !key || (p.unlocked & HIDDEN_BIT[key]) !== 0;
  }

  /** 55-8단계: 업적 수 더하기 (모아 두었다가 flushAch 로 서버 기록에) — 운영자 모드를 쓴 판은 세지 않음 */
  private achAdd(rt: PlayerRuntime, stat: "skills" | "kills" | "endlessDays" | string, n: number) {
    if (this.state.adminUsed || !isPlayerId(rt.pid) || !(n > 0)) return;
    const d = (rt.achD ??= {});
    if (stat === "skills" || stat === "kills" || stat === "endlessDays") d[stat] = (d[stat] ?? 0) + n;
    else if (stat === "wood" || stat === "stone" || stat === "ore" || stat === "food") (d.gather ??= {})[stat] = (d.gather[stat] ?? 0) + n;
  }

  /** 55-8단계: 모아 둔 업적 수를 서버 기록에 · 새로 해금되면 그 사람에게 연출 */
  private async flushAch(sid: string, rt: PlayerRuntime) {
    const d = rt.achD;
    if (!d) return;
    rt.achD = undefined;
    if (this.state.adminUsed) return;
    const res = await endlessLedger.addAch(rt.pid, d).catch((err) => {
      console.error(`[room ${this.roomId}] ach save failed`, err);
      return null;
    });
    if (!res) return;
    // 같은 사람(같은 pid)의 창마다
    for (const c of this.clients) {
      const crt = this.runtime.get(c.sessionId);
      if (crt?.pid !== rt.pid) continue;
      const p = this.state.players.get(c.sessionId);
      if (p) for (const k of res.stats.unlocked) p.unlocked |= HIDDEN_BIT[k];
      for (const k of res.newly) {
        const cls = HIDDEN_OF[k];
        // 이미 게임 중이면 이번에 한 번만 그 친구로 바꿀 수 있게
        if (p && !p.picking && !this.state.gameOver) crt.hiddenSwap = cls;
        c.send("achUnlock", { key: k, cls });
      }
      c.send("achInfo", { stats: res.stats });
    }
    for (const k of res.newly) console.log(`[room ${this.roomId}] ${rt.pid} unlocked ${HIDDEN_OF[k]} by achievement`);
    void sid;
  }

  /** 55-8단계: 모두의 업적 수를 서버 기록에 (가끔 · 판 끝 · 나갈 때) */
  private flushAllAch() {
    this.runtime.forEach((rt, sid) => void this.flushAch(sid, rt));
  }

  /**
   * 61단계: 스킬 칸 하나로 합침 — 1 = Q 스킬1 · 2 = E 스킬2 (64단계) · 3 = R 궁극기.
   * 칸마다 쿨타임만 따로 (skillReadyAt · skill2ReadyAt · skill3ReadyAt). 효과는 스킬 id 로 (castAny).
   * 밤마다 1번 스킬(떡방아 잔치 · 티타임)은 밤에는 그 밤에 안 썼으면 쿨타임 무시 · 낮에는 쿨타임.
   */
  private useSkillSlot(client: Client, msg: unknown, slot: 1 | 2 | 3) {
    const sid = client.sessionId;
    const player = this.state.players.get(sid);
    const rt = this.runtime.get(sid);
    if (!player || !rt || player.dead || this.state.gameOver) return;
    const skill = skillInSlot(player.cls, slot);
    if (!skill) return;
    // 48단계 명화 낙하: 땅을 찍어서 · 한 판 5번 · 광석 (따로)
    if (skill.id === "masterpiece_drop") return this.handleSkill4(client, msg);
    const now = this.gameTime;
    // 43-2단계 깜짝 상자: 숨어 있는 동안 다시 누르면 바로 "짠!"
    if (skill.id === "surprise_box" && rt.boxUntil && now < rt.boxUntil) return void this.boxPop(sid);
    // 61단계 하늘 사냥: 첫 발 뒤 R 을 다시 누르면 다음 발 (1초 간격 · 3번까지 · 쿨타임은 첫 발부터)
    if (skill.id === "sky_hunt" && (rt.skyLeft ?? 0) > 0 && now < (rt.skyUntil ?? 0)) return this.skyHuntNext(client, player, rt, skill, msg, slot, now);
    const key = slot === 1 ? "skillReadyAt" : slot === 2 ? "skill2ReadyAt" : "skill3ReadyAt";
    const readyAt = rt[key] ?? 0;
    const night = this.state.phase === "night";
    const nightOnce = !!skill.nightOnce;
    const gauge = skill.gauge ?? 0;
    const ready = gauge
      ? player.ultGauge >= gauge || !!rt.noCd
      : nightOnce
        ? nightOnceReady({ night, day: this.state.day, usedNightDay: rt.skill3NightDay ?? -1, readyAt: readyAt - 150, now })
        : now >= readyAt - 150;
    if (!ready) {
      const reason = gauge
        ? `채집 게이지 ${Math.floor((player.ultGauge / gauge) * 1000) / 10}% — 더 캐면 다시 쓸 수 있어요`
        : nightOnce && night ? "오늘 밤에는 이미 썼어요 (밤마다 1번)" : `${Math.ceil((readyAt - now) / 1000)}초 뒤에 쓸 수 있어요`;
      return client.send("skillError", { reason, slot });
    }
    let aim = this.readAim(msg);
    if (aim.x === 0 && aim.y === 0) aim = { x: 0, y: 1 };
    const extra = this.castAny(client, player, rt, skill, aim, now, msg);
    if (extra === null) return; // 쓸 수 없었음 (이유는 castAny 가 보냄 · 쿨타임 안 듦)
    // 70단계: 쿨타임 감소(능력 "집중" · 환생 "숙련" · 장비)는 궁극기에도 — 게이지 궁극기는 그만큼 차 있는 채로 다시 시작
    if (gauge) player.ultGauge = rt.noCd ? 0 : Math.max(0, Math.round(gauge * (1 - this.skillCooldownMs(rt, 1000) / 1000)));
    // 능력 "집중" · 환생 "숙련" · 장비: 쿨타임 감소 · 61단계 회오리 베기 연속 명중
    // 운영자 "쿨타임 없음": 화면도 바로 다시 누를 수 있게 0 으로 알림
    const cooldownMs = rt.noCd ? 0 : Math.max(500, this.skillCooldownMs(rt, skill.cooldownMs) - (rt.nextCdCut ?? 0));
    rt.nextCdCut = 0;
    rt[key] = now + cooldownMs;
    this.achAdd(rt, "skills", 1);
    if (nightOnce && night) rt.skill3NightDay = this.state.day;
    const event: SkillEvent = {
      id: sid, skill: skill.id, x: Math.round(player.x), y: Math.round(player.y),
      ax: Math.round(aim.x * 100) / 100, ay: Math.round(aim.y * 100) / 100,
      cooldownMs, slot, night: nightOnce && night ? this.state.day : undefined, ...extra,
    };
    this.monsters.skillFlash(event.x, event.y);
    if (event.tx !== undefined && event.ty !== undefined) this.monsters.skillFlash(event.tx, event.ty);
    this.broadcast("skill", event);
  }

  /** 스킬 쿨타임 (능력 "집중" · 환생 "숙련" · 장비 쿨타임, 최소 30%) */
  private skillCooldownMs(rt: PlayerRuntime, base: number): number {
    return Math.round(base * Math.max(0.3, 1 - rt.perk.skillCooldown - rt.levels.skill_master * SPECIAL.skillCooldownPerLv - rt.gear.cd / 100));
  }

  /** 61단계: 스킬 효과 (어느 칸이든 id 로). null = 지금은 못 씀 (쿨타임 안 듦) */
  private castAny(client: Client, player: Player, rt: PlayerRuntime, skill: SkillDef, aim: { x: number; y: number }, now: number, msg: unknown): Partial<SkillEvent> | null {
    const sid = client.sessionId;
    switch (skill.id) {
      case "thorn_roar":
        // 36단계 가시 함성: 주변 몬스터를 끌어오고 받는 피해 감소
        rt.roarSince = now;
        rt.roarUntil = now + (skill.durationMs ?? 5000);
        // 61단계: 5초 동안 이동 속도 +30% ("질주" 비트 — 서버 · 화면 예측이 같은 배율)
        if (skill.speedMul) this.setPaint(sid, "rush", skill.durationMs ?? 5000);
        return { dur: skill.durationMs ?? 5000 };
      case "inspire": {
        // 42단계 숨은 화가 "오늘의 영감": 랜덤 결과 하나 (쿨타임 초기화가 나와도 이 스킬 자신의 쿨타임은 그대로)
        const def = this.castInspire(sid, player, rollInspire());
        return { inspire: def.id };
      }
      case "tteok_party":
        return this.castTteokParty(sid, player);
      case "surprise_box":
        rt.boxUntil = now + SURPRISE_BOX.hideMs;
        this.setPaint(sid, "box", SURPRISE_BOX.hideMs);
        return { dur: SURPRISE_BOX.hideMs };
      case "tea_time":
        return this.castTeaTime(sid, player);
      case "rainbow_rush":
      case "sparkle_shield":
        return this.castTeamBuff(sid, player, skill, now);
      case "wind_step": {
        // 64단계 채집가 "바람걸음": 누르면 바로 대시 — 대시 충전(2번)을 쓰지 않는 별도 대시 (클라이언트가 곧바로 대시 입력을 보냄)
        rt.freeDashUntil = this.gameTime + 1500; // 스킬 뒤 대시 입력을 기다리는 시간
        return { dur: DASH.ticks * TICK_MS };
      }
      case "bounty_hands": {
        // 61단계 채집가 궁극기 "풍요의 손": 10초 동안 채집량 ×3 · 캐는 속도 ×2
        const dur = skill.durationMs ?? 10000;
        rt.bountyUntil = now + dur;
        return { dur };
      }
      case "mass_repair": {
        // 61단계 건축가 "긴급 시공": 주변 건물 수리 (예전 긴급 보수) + 10초 동안 건설 시간 -20%
        const r = skill.radius ?? 160;
        this.structures.forEachNear(player.x, player.y, r, (st) => {
          if (this.structures.repair(st.id, st.schema.maxHp * (skill.repairRatio ?? 0.35) * (1 + rt.perk.repairPower))) {
            this.floatAt(st.cx, st.cy - 20, "🔧", "#7ee0ff");
          }
        });
        const dur = skill.durationMs ?? 10000;
        const n = this.structures.boostNear(player.x, player.y, r, skill.buildBoost ?? 0.2, dur, now);
        return { r, dur, left: n };
      }
      case "giant_rage": {
        // 61단계 전사 궁극기 "거인의 분노": 20초 — 몸이 커짐 · 최대 체력 +50% (늘어난 만큼 채움) · 근접 ×1.5 · 주변 피해
        const dur = skill.durationMs ?? 20000;
        const before = player.maxHp;
        rt.giantUntil = now + dur;
        rt.giantHpMul = skill.hpMul ?? 1.5;
        rt.giantMeleeMul = skill.meleeMul ?? 1.5;
        rt.giantTickAt = now + (skill.tickMs ?? 500);
        player.giant = true;
        this.refreshMaxHp(player, rt);
        player.hp = Math.min(player.maxHp, player.hp + Math.max(0, player.maxHp - before));
        return { dur, r: skill.radius ?? 90 };
      }
      case "arrow_rain": {
        // 61단계 사냥꾼 "화살비": 조준한 자리 둘레에 3초 동안 (tickMs 마다 범위 피해 + 살짝 느려짐)
        const range = skill.castRange ?? 320;
        const d0 = Number((msg as { d?: unknown } | null)?.d ?? NaN);
        const d = Number.isFinite(d0) ? Math.max(0, Math.min(range, d0)) : range * 0.6;
        const tx = Math.round(player.x + aim.x * d);
        const ty = Math.round(player.y + aim.y * d);
        const r = skill.radius ?? 110;
        const dur = skill.durationMs ?? 3000;
        this.arrowRains.push({ sid, x: tx, y: ty, r, until: now + dur, nextAt: now + 150, dmg: this.skillDamage(rt, skill.damage ?? 9), slowMul: skill.slowMul ?? 0.7, slowMs: skill.slowMs ?? 700, tickMs: skill.tickMs ?? 500 });
        return { tx, ty, r, dur };
      }
      case "sky_hunt": {
        // 61단계 사냥꾼 궁극기 "하늘 사냥": 첫 발 — 남은 발은 R 을 다시 눌러서
        const shots = skill.shots ?? 3;
        rt.skyLeft = shots - 1;
        rt.skyNextAt = now + (skill.everyMs ?? 1000) - 100;
        rt.skyUntil = now + (skill.windowMs ?? 8000);
        const hit = this.skyWave(sid, player, rt, skill, aim, now);
        return { left: rt.skyLeft, ids: hit, dur: skill.windowMs ?? 8000 };
      }
      case "shield_wall": {
        // 61단계 건축가 "보호막": 조준한 자리(마우스) 근처 건물들 — 최대 체력 30%만큼 피해를 막음 (8초)
        const range = skill.castRange ?? 200;
        const d0 = Number((msg as { d?: unknown } | null)?.d ?? NaN);
        const d = Number.isFinite(d0) ? Math.max(0, Math.min(range, d0)) : range * 0.5;
        const tx = Math.round(player.x + aim.x * d);
        const ty = Math.round(player.y + aim.y * d);
        const r = skill.radius ?? 120;
        const dur = skill.durationMs ?? 8000;
        const ids = this.structures.shieldNear(tx, ty, r, skill.shieldFrac ?? 0.3, dur, now);
        if (!ids.length) {
          client.send("skillError", { reason: "보호막을 씌울 건물이 근처에 없어요", slot: 2 });
          return null;
        }
        return { tx, ty, r, dur, ids };
      }
      case "master_touch": {
        // 61단계 건축가 궁극기 "장인의 손길": 조준한 자리(없으면 나)에서 가장 가까운 포탑 — 맞힌 일반 몹 즉사
        // 64단계: 60초가 아니라 영구 · 이미 금빛인 포탑은 다시 못 고름
        const range = skill.range ?? 260;
        const d0 = Number((msg as { d?: unknown } | null)?.d ?? NaN);
        const d = Number.isFinite(d0) ? Math.max(0, Math.min(range, d0)) : 0;
        const t = this.structures.goldTurret(player.x + aim.x * d, player.y + aim.y * d, range, now);
        if (!t) {
          client.send("skillError", { reason: "근처에 아직 금빛이 아닌 다 지은 포탑이 없어요", slot: 3 });
          return null;
        }
        return { tx: t.x, ty: t.y, ids: [t.id], dur: 1500 };
      }
    }
    return this.castSkill(client, player, rt, skill, aim, now, Number((msg as { d?: unknown } | null)?.d ?? NaN));
  }

  /**
   * 61단계 유니콘 스킬1 · 2: 나와 주변 동료(봇 포함)에게 — 무지개 질주(이동 속도) · 반짝 방패(받는 피해 감소)
   */
  private castTeamBuff(sid: string, player: Player, skill: SkillDef, now: number): Partial<SkillEvent> {
    const r = skill.radius ?? 200;
    const dur = skill.durationMs ?? 5000;
    const ids: string[] = [];
    this.state.players.forEach((p, id) => {
      if (p.dead || Math.hypot(p.x - player.x, p.y - player.y) > r) return;
      const prt = this.runtime.get(id);
      if (!prt) return;
      if (skill.id === "rainbow_rush") this.setPaint(id, "rush", dur);
      else {
        prt.guardUntil = now + dur;
        prt.guardMul = skill.takenMul ?? 0.7;
      }
      ids.push(id);
    });
    if (skill.id === "sparkle_shield")
      this.bots.list.forEach((b, id) => {
        if (b.dead || Math.hypot(b.x - player.x, b.y - player.y) > r) return;
        this.bots.grace(id, now + dur, skill.takenMul ?? 0.7, 0);
        ids.push(id);
      });
    return { ids, r, dur };
  }

  // ───────────────────────── 48단계: 숨은 화가 "명화 낙하" ─────────────────────────

  /** 떨어지는 중 · 물감 바닥 (바깥 세상 시간 — 결투 · 일시정지 중엔 멈춤) */
  private masterDrops: { id: number; sid: string; x: number; y: number; at: number; boomed: boolean; until: number; slowAt: number }[] = [];
  private masterDropId = 1;

  /** 네 번째 스킬 (F): 찍은 자리 { x, y } → 광석 확인 · 빼기 → 모두에게 컷인 + 표적 */
  private handleSkill4(client: Client, msg?: unknown) {
    const sid = client.sessionId;
    const player = this.state.players.get(sid);
    const rt = this.runtime.get(sid);
    if (!player || !rt || player.dead || player.picking || this.state.gameOver) return;
    const skill = classOf(player.cls).ult;
    if (!skill || skill.id !== "masterpiece_drop") return;
    const M = MASTER_DROP;
    const m = (msg ?? {}) as { x?: unknown; y?: unknown };
    const x = Number(m.x);
    const y = Number(m.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const now = this.gameTime;
    const err = (reason: string) => client.send("skillError", { reason, slot: 4 });
    if ((rt.skill4Used ?? 0) >= M.perRun) return err(`명화 낙하는 한 판에 ${M.perRun}번까지예요`);
    if (now < (rt.skill4ReadyAt ?? 0) - 150) return err(`${Math.ceil(((rt.skill4ReadyAt ?? 0) - now) / 1000)}초 뒤에 쓸 수 있어요`);
    if (Math.hypot(x - player.x, y - player.y) > M.castRange + 20) return err("너무 멀어요 (조금 더 가까이 찍어 주세요)");
    const short = masterDropShort(this.state as unknown as Record<string, number>);
    if (short.length) {
      const list = short.map((s) => `${RESOURCE_TYPES[s.id as keyof typeof RESOURCE_TYPES].label} ${s.need}개`).join(" · ");
      return client.send("skillError", { reason: `광석이 모자라요: ${list}`, slot: 4, short });
    }
    for (const id of M.ores) this.state[id] -= M.cost;
    rt.skill4Used = (rt.skill4Used ?? 0) + 1;
    // 70단계: 쿨타임 감소는 궁극기(명화 낙하)에도
    const cd4 = rt.noCd ? 0 : this.skillCooldownMs(rt, M.cooldownMs);
    rt.skill4ReadyAt = now + cd4;
    this.achAdd(rt, "skills", 1);
    const tx = Math.round(Math.max(0, Math.min(this.state.mapWidth, x)));
    const ty = Math.round(Math.max(0, Math.min(this.state.mapHeight || this.state.mapWidth, y)));
    const id = this.masterDropId++;
    this.masterDrops.push({ id, sid, x: tx, y: ty, at: now + M.delayMs, boomed: false, until: now + M.delayMs + M.puddleMs, slowAt: 0 });
    const event: SkillEvent = { id: sid, skill: skill.id, x: Math.round(player.x), y: Math.round(player.y), ax: 0, ay: 0, cooldownMs: cd4, slot: 4, tx, ty, dur: M.delayMs, left: M.perRun - rt.skill4Used };
    this.monsters.skillFlash(event.x, event.y);
    if (event.tx !== undefined && event.ty !== undefined) this.monsters.skillFlash(event.tx, event.ty);
    this.broadcast("skill", event);
    // 모두의 화면: 화가 눈 컷인 + 무지개 표적 (늦게 온 사람은 masterDrop 으로)
    this.broadcast("masterDrop", { id, by: sid, name: player.name, x: tx, y: ty, ms: M.delayMs });
  }

  /** 61단계 사냥꾼 화살비 (자리 · 끝 · 다음 피해) */
  private arrowRains: { sid: string; x: number; y: number; r: number; until: number; nextAt: number; dmg: number; slowMul: number; slowMs: number; tickMs: number }[] = [];

  /** 68단계: 30일 히든 보스 머리를 이 사람 화면 기준 자리(그 사람 머리 위)에 두고 판정 (나중에 터지는 스킬도) */
  private asSeenBy<T>(sid: string, fn: () => T): T {
    const p = this.state.players.get(sid);
    return p && this.sky.stage === 2 ? this.sky.withViewOf(p.x, p.y, fn) : fn();
  }

  private updateArrowRains(now: number) {
    if (!this.arrowRains.length) return;
    for (const a of this.arrowRains) {
      if (now < a.nextAt || now > a.until) continue;
      a.nextAt = now + a.tickMs;
      const rt = this.runtime.get(a.sid);
      if (!rt) continue;
      this.asSeenBy(a.sid, () => this.arrowRainTick(a, rt, now));
    }
    this.arrowRains = this.arrowRains.filter((a) => now <= a.until);
  }

  private arrowRainTick(a: GameRoom["arrowRains"][number], rt: PlayerRuntime, now: number) {
    const ids: string[] = [];
    this.monsters.forEachNear(a.x, a.y, a.r + 30, (id, m) => {
      if (Math.hypot(m.x - a.x, m.y - a.y) <= a.r + m.radius) ids.push(id);
    });
    for (const id of ids) {
      const m = this.state.monsters.get(id);
      if (!m) continue;
      const dx = m.x - a.x, dy = m.y - a.y, d = Math.hypot(dx, dy) || 1;
      this.monsters.slow(id, a.slowMul, a.slowMs, now);
      this.hitMonster(a.sid, rt, id, a.dmg, (dx / d) * 0.2, (dy / d) * 0.2);
    }
  }

  /** 61단계 거인의 분노: 주변 적에게 계속 피해 · 끝나면 몸 · 최대 체력 원래대로 */
  private updateGiants(now: number) {
    this.runtime.forEach((rt, sid) => {
      if (rt.giantUntil === undefined) return;
      const p = this.state.players.get(sid);
      if (!p) return void (rt.giantUntil = undefined);
      if (now >= rt.giantUntil || p.dead) {
        rt.giantUntil = undefined;
        p.giant = false;
        this.refreshMaxHp(p, rt);
        return;
      }
      if (now < (rt.giantTickAt ?? 0)) return;
      const sk = skillById(p.cls, "giant_rage");
      rt.giantTickAt = now + (sk?.tickMs ?? 500);
      const r = sk?.radius ?? 90;
      const dmg = this.skillDamage(rt, sk?.auraDamage ?? 10);
      const ids: { id: string; dx: number; dy: number }[] = [];
      this.monsters.forEachNear(p.x, p.y, r + 20, (id, m) => {
        const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
        if (d <= r + m.radius) ids.push({ id, dx: (dx / (d || 1)) * 0.3, dy: (dy / (d || 1)) * 0.3 });
      });
      for (const h of ids) this.hitMonster(sid, rt, h.id, dmg, h.dx, h.dy);
    });
  }

  // ───────── 64단계: 직업 2개 (주 + 보조) · 혼자일 때만 바꾸기 ─────────

  /** 사람이 혼자인 판인가 (도우미 봇·AI 는 세지 않음) */
  private soloRun(): boolean {
    return this.state.players.size === 1;
  }

  /** 70단계: 직업을 바꿀 수 있는 사람 — 혼자이거나, 혼자 시작해서 보조 직업을 고른 사람 */
  private canSwap(p: Player): boolean {
    return this.soloRun() || p.subKeep;
  }

  /** 싸우는 중인가: 최근에 맞았거나 때렸거나, 가까이에 몬스터가 있으면 */
  private inFight(p: Player, rt: PlayerRuntime): boolean {
    const now = this.gameTime;
    if (now - (rt.hurtAt ?? -Infinity) < CLASS_SWAP.fightMs) return true;
    if (rt.lastAttackAt > 0 && now - rt.lastAttackAt < CLASS_SWAP.fightMs && this.monsters.countNear(p.x, p.y, CLASS_SWAP.fightRadius * 1.5) > 0) return true;
    return this.monsters.countNear(p.x, p.y, CLASS_SWAP.fightRadius) > 0;
  }

  /** [직업 바꾸기] — 싸우는 중이 아니면 바로, 싸우는 중이면 3초 동안 바꾸는 동작 */
  private handleSwapClass(client: Client) {
    const sid = client.sessionId;
    const p = this.state.players.get(sid);
    const rt = this.runtime.get(sid);
    if (!p || !rt) return;
    const err = (reason: string) => client.send("swapError", { reason });
    if (!p.cls2) return err("보조 직업이 없어요");
    if (!this.canSwap(p)) return err("여럿이 하는 판에서는 주 직업만 쓸 수 있어요 (혼자 시작해 보조 직업을 고른 사람만 계속 바꿀 수 있어요)");
    if (p.picking || p.dead || this.state.gameOver) return err("지금은 바꿀 수 없어요");
    if (p.swapping) return;
    const now = this.gameTime;
    if (now < (rt.swapReadyAt ?? 0)) return err(`${Math.ceil(((rt.swapReadyAt ?? 0) - now) / 1000)}초 뒤에 바꿀 수 있어요`);
    if (this.inFight(p, rt)) {
      p.swapping = true;
      rt.swapAt = now + CLASS_SWAP.channelMs;
      client.send("swapStart", { ms: CLASS_SWAP.channelMs });
      return;
    }
    this.doSwap(sid, p, rt);
  }

  /** 바꾸는 동작 (3초) 끝 · 쓰러지거나 둘이 되면 취소 */
  private updateSwaps(now: number) {
    const solo = this.soloRun();
    this.runtime.forEach((rt, sid) => {
      const p = this.state.players.get(sid);
      if (!p) return;
      // 사람이 2명 이상이면 주 직업으로 돌아감 (70단계: 혼자 시작해 보조 직업을 고른 사람은 그대로)
      if (!solo && !p.subKeep && (p.onSub || p.swapping)) {
        p.swapping = false;
        rt.swapAt = undefined;
        if (p.onSub) this.doSwap(sid, p, rt, true);
        return;
      }
      if (!p.swapping) return;
      if (p.dead || this.state.gameOver) {
        p.swapping = false;
        rt.swapAt = undefined;
        this.clients.find((c) => c.sessionId === sid)?.send("swapError", { reason: "직업 바꾸기가 멈췄어요" });
        return;
      }
      if (now >= (rt.swapAt ?? 0)) {
        p.swapping = false;
        rt.swapAt = undefined;
        this.doSwap(sid, p, rt);
      }
    });
  }

  /** 지금 직업 ↔ 다른 직업 (체력 비율 유지 · 스킬 쿨타임은 직업마다 따로) · forced = 여럿이 되어 주 직업으로 */
  private doSwap(sid: string, p: Player, rt: PlayerRuntime, forced = false) {
    const now = this.gameTime;
    const from = p.cls;
    const to = p.cls2;
    if (!isClassId(to)) return;
    const store = (rt.cdStore ??= {});
    store[from] = { s1: rt.skillReadyAt, s2: rt.skill2ReadyAt ?? 0, s3: rt.skill3ReadyAt ?? 0, s4: rt.skill4ReadyAt ?? 0, g: p.ultGauge, night: rt.skill3NightDay ?? -1 };
    const ratio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
    // 지금 직업에만 있는 효과는 끝 (거인의 분노 · 풍요의 손)
    if (rt.giantUntil !== undefined) {
      rt.giantUntil = undefined;
      p.giant = false;
    }
    rt.bountyUntil = undefined;
    p.cls = to;
    p.cls2 = from;
    p.onSub = !p.onSub;
    const got = store[to];
    rt.skillReadyAt = got?.s1 ?? 0;
    rt.skill2ReadyAt = got?.s2 ?? 0;
    rt.skill3ReadyAt = got?.s3 ?? 0;
    rt.skill4ReadyAt = got?.s4 ?? 0;
    rt.skill3NightDay = got?.night ?? -1;
    p.ultGauge = got ? got.g : classOf(to).ult?.gauge ?? 0;
    rt.lvBonus = levelBonus(to, p.lv);
    this.gear.checkClass(sid, to);
    p.dashMax = this.dashLimits(p, rt).max;
    p.dashCharges = Math.min(p.dashCharges, p.dashMax);
    this.updateNightReady();
    this.refreshMaxHp(p, rt);
    if (!p.dead) p.hp = Math.max(1, Math.min(p.maxHp, Math.round(p.maxHp * ratio)));
    if (!forced) rt.swapReadyAt = now + CLASS_SWAP.cooldownMs;
    this.bots.syncTeam();
    const left = (t: number) => Math.max(0, Math.round(t - now));
    this.clients.find((c) => c.sessionId === sid)?.send("classSwapped", {
      cls: to, other: from, onSub: p.onSub, forced,
      cd: left(rt.swapReadyAt ?? 0), cdTotal: CLASS_SWAP.cooldownMs,
      ready: [left(rt.skillReadyAt), left(rt.skill2ReadyAt ?? 0), left(rt.skill3ReadyAt ?? 0), left(rt.skill4ReadyAt ?? 0)],
      night: rt.skill3NightDay ?? -1,
    });
  }

  /** 스킬 피해 (능력 "스킬 강화" · 환생 직업 숙련 · 레벨 · 보너스) */
  private skillDamage(rt: PlayerRuntime, base: number): number {
    return Math.round(base * (1 + rt.perk.skillPower + classPowerFor(rt.levels.class_power))) + damageBonusFor(rt.levels.damage) + this.bonusDamage(rt);
  }

  /** 61단계 하늘 사냥 한 발: 조준 방향으로 range 까지, 반폭 width 안의 모든 적 (보스도) — 큰 피해 + 느려짐 */
  private skyWave(sid: string, player: Player, rt: PlayerRuntime, skill: SkillDef, aim: { x: number; y: number }, now: number): string[] {
    const range = skill.range ?? 900;
    const w = skill.width ?? 70;
    const dmg = this.skillDamage(rt, skill.damage ?? 60);
    const cx = player.x + (aim.x * range) / 2;
    const cy = player.y + (aim.y * range) / 2;
    const ids: string[] = [];
    this.monsters.forEachNear(cx, cy, range / 2 + w, (id, m) => {
      const rx = m.x - player.x, ry = m.y - player.y;
      const along = rx * aim.x + ry * aim.y;
      if (along < -m.radius || along > range + m.radius) return;
      if (Math.abs(rx * aim.y - ry * aim.x) > w + m.radius) return;
      ids.push(id);
    });
    for (const id of ids) {
      this.monsters.slow(id, skill.slowMul ?? 0.5, skill.slowMs ?? 2000, now);
      this.hitMonster(sid, rt, id, dmg, aim.x, aim.y);
    }
    const shot: ShotEvent = {
      x1: Math.round(player.x), y1: Math.round(player.y),
      x2: Math.round(player.x + aim.x * range), y2: Math.round(player.y + aim.y * range),
      by: sid, kind: "sky",
    };
    this.broadcast("shot", shot);
    return ids.slice(0, 60);
  }

  /** 하늘 사냥 다음 발 (R 을 다시 누름) */
  private skyHuntNext(client: Client, player: Player, rt: PlayerRuntime, skill: SkillDef, msg: unknown, slot: 1 | 2 | 3, now: number) {
    if (now < (rt.skyNextAt ?? 0)) return client.send("skillError", { reason: "화살을 다시 메기는 중…", slot });
    let aim = this.readAim(msg);
    if (aim.x === 0 && aim.y === 0) aim = { x: 0, y: 1 };
    rt.skyLeft = Math.max(0, (rt.skyLeft ?? 1) - 1);
    rt.skyNextAt = now + (skill.everyMs ?? 1000) - 100;
    const ids = this.skyWave(client.sessionId, player, rt, skill, aim, now);
    const event: SkillEvent = {
      id: client.sessionId, skill: skill.id, x: Math.round(player.x), y: Math.round(player.y),
      ax: Math.round(aim.x * 100) / 100, ay: Math.round(aim.y * 100) / 100,
      cooldownMs: Math.max(0, Math.round((rt.skill3ReadyAt ?? now) - now)), slot, left: rt.skyLeft, ids, dur: Math.max(0, Math.round((rt.skyUntil ?? now) - now)),
    };
    this.monsters.skillFlash(event.x, event.y);
    if (event.tx !== undefined && event.ty !== undefined) this.monsters.skillFlash(event.tx, event.ty);
    this.broadcast("skill", event);
  }

  private updateMasterDrops(now: number) {
    if (!this.masterDrops.length) return;
    const M = MASTER_DROP;
    for (const d of this.masterDrops) {
      if (!d.boomed && now >= d.at) {
        d.boomed = true;
        this.asSeenBy(d.sid, () => this.masterBoom(d));
      }
      // 물감 바닥: 그 위 몬스터 느려짐 (아군 그림 · 펫은 안 느려짐 — forEachNear 가 우리 편은 빼고 줌)
      if (d.boomed && now < d.until && now >= d.slowAt) {
        d.slowAt = now + M.slowEveryMs;
        this.monsters.forEachNear(d.x, d.y, M.radius, (id, m) => {
          if (Math.hypot(m.x - d.x, m.y - d.y) <= M.radius + m.radius) this.monsters.slow(id, M.slowMul, M.slowEveryMs + 200, now);
        });
      }
    }
    this.masterDrops = this.masterDrops.filter((d) => now < d.until);
  }

  /** "펑!" — 반경 안 몬스터: 일반은 아주 큰 피해 · 보스 최대 체력 30% · 끝판왕 15%. 아군 · 봇 · 건물은 그대로 */
  private masterBoom(d: { id: number; sid: string; x: number; y: number }) {
    const M = MASTER_DROP;
    const hits: { id: string; dmg: number; killed: boolean }[] = [];
    const targets: { id: string; boss: boolean }[] = [];
    this.monsters.forEachNear(d.x, d.y, M.radius, (id, m) => {
      if (Math.hypot(m.x - d.x, m.y - d.y) <= M.radius + m.radius) targets.push({ id, boss: m.boss });
    });
    for (const t of targets) {
      const info = this.monsters.info(t.id);
      if (!info) continue;
      let amount: number = M.normalDamage;
      if (info.boss) {
        const final = M.finals.includes(info.kind);
        // 달님은 진짜 체력이 따로 (결투 결과와 같은 방식)
        const max = info.kind === "moon" ? this.state.moon.max || info.maxHp : info.maxHp;
        amount = Math.max(1, Math.ceil(max * (final ? M.finalFrac : M.bossFrac)));
      }
      const r = this.monsters.forceDamage(t.id, amount, d.sid);
      hits.push({ id: t.id, dmg: Math.round(r.dealt), killed: r.killed });
    }
    this.broadcast("masterBoom", { id: d.id, x: d.x, y: d.y, r: M.radius, ms: M.puddleMs, hits: hits.length, kills: hits.filter((h) => h.killed).length });
  }

  /** 늦게 들어온 사람에게: 지금 떨어지는 중인 명화 */
  private sendMasterDrops(client: Client) {
    const now = this.gameTime;
    for (const d of this.masterDrops) {
      if (!d.boomed) client.send("masterDrop", { id: d.id, by: d.sid, x: d.x, y: d.y, ms: d.at - now, late: true });
    }
  }

  /** 43-2단계 떡방아 잔치: 반경 안 아군(사람 · 봇) 배고픔 가득 · 체력 회복 · 잠깐 빨라짐 */
  private castTteokParty(sid: string, player: Player): Partial<SkillEvent> {
    const T = TTEOK_PARTY;
    const ids: string[] = [];
    this.state.players.forEach((p, id) => {
      if (p.dead || p.picking || Math.hypot(p.x - player.x, p.y - player.y) > T.radius) return;
      p.hunger = Math.max(p.hunger, T.hunger);
      const heal = Math.min(p.maxHp - p.hp, Math.round(p.maxHp * T.healPct));
      if (heal > 0) {
        p.hp += heal;
        this.floatAt(p.x, p.y - 30, `+${heal}`, "#5cff8a");
      }
      this.setPaint(id, "tteok", T.speedMs);
      ids.push(id);
    });
    for (const id of this.bots.healNear(player.x, player.y, T.radius, T.healPct, T.speedMs, T.speedMul)) ids.push(id);
    void sid;
    return { r: T.radius, ids, dur: T.speedMs };
  }

  /** 43-2단계 깜짝 상자 "짠!": 상자에서 튀어나오며 주변 몬스터를 크게 밀쳐 내고 피해 */
  private boxPop(sid: string) {
    const p = this.state.players.get(sid);
    const rt = this.runtime.get(sid);
    if (!p || !rt || !rt.boxUntil) return;
    rt.boxUntil = undefined;
    if (rt.paintUntil) delete rt.paintUntil.box;
    p.paint &= ~PAINT_BIT.box;
    if (p.dead || this.state.gameOver) return;
    const B = SURPRISE_BOX;
    const hit: string[] = [];
    this.monsters.forEachNear(p.x, p.y, B.radius + 40, (id, m) => {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d > B.radius + m.radius) return;
      const nx = d > 0.1 ? (m.x - p.x) / d : 1;
      const ny = d > 0.1 ? (m.y - p.y) / d : 0;
      this.hitMonster(sid, rt, id, B.damage, nx * 0.3, ny * 0.3);
      this.monsters.shove(id, nx, ny, B.knock);
      if (hit.length < 60) hit.push(id);
    });
    this.broadcast("boxPop", { id: sid, x: Math.round(p.x), y: Math.round(p.y), r: B.radius, hit });
  }

  /** 0.2초마다: 깜짝 상자 시간이 끝났으면 "짠!" */
  private updateBoxes(now: number) {
    this.runtime.forEach((rt, sid) => {
      if (rt.boxUntil && now >= rt.boxUntil) this.boxPop(sid);
    });
  }

  /** 43-2단계 티타임: 차를 따른 뒤 주변 아군 · 봇 잠깐 무적 + 최대 체력 비율 회복 */
  private castTeaTime(sid: string, player: Player): Partial<SkillEvent> {
    const T = FOX_TEA;
    const x = player.x;
    const y = player.y;
    this.clock.setTimeout(() => {
      if (this.state.gameOver) return;
      const until = this.gameTime + T.invulnMs;
      const ids: string[] = [];
      this.state.players.forEach((p, id) => {
        if (p.dead || p.picking || Math.hypot(p.x - x, p.y - y) > T.radius) return;
        const rt = this.runtime.get(id);
        if (!rt) return;
        rt.teaUntil = until;
        this.setPaint(id, "tea", T.invulnMs);
        const heal = Math.min(p.maxHp - p.hp, Math.round(p.maxHp * T.healPct));
        if (heal > 0) {
          p.hp += heal;
          this.floatAt(p.x, p.y - 30, `+${heal}`, "#5cff8a");
        }
        ids.push(id);
      });
      for (const id of this.bots.teaNear(x, y, T.radius, T.healPct, until)) ids.push(id);
      this.broadcast("teaTime", { id: sid, x: Math.round(x), y: Math.round(y), r: T.radius, ids, dur: T.invulnMs });
    }, T.pourMs);
    return { r: T.radius, dur: T.pourMs };
  }

  /** 36단계: 배고픔 — 시간이 지나면 줄고, 0이면 체력이 천천히 닳음 (체력 1 까지만) */
  private updateHunger(dtMs: number) {
    if (this.state.gameOver || this.state.paused) return;
    // 37단계: 하루(낮 + 밤) 기준 — 쉬움 3일 · 보통 2일 · 어려움 1.5일 · 악몽 1일 만에 100 → 20
    const per = hungerPerMs(this.state.difficulty, config.dayMs + config.nightMs) * dtMs;
    this.state.players.forEach((p, id) => {
      const rt = this.runtime.get(id);
      // 59-2단계: 운영자 배고픔 끄기
      if (rt?.noHunger) {
        p.hunger = HUNGER.max;
        rt.starveMs = 0;
        return;
      }
      if (!rt || p.dead || p.picking) return;
      if (p.hunger > 0) {
        rt.hungerFrac = (rt.hungerFrac ?? 0) + per;
        if (rt.hungerFrac >= 1) {
          const n = Math.floor(rt.hungerFrac);
          rt.hungerFrac -= n;
          p.hunger = Math.max(0, p.hunger - n);
        }
        rt.starveMs = 0;
        return;
      }
      rt.starveMs = (rt.starveMs ?? 0) + dtMs;
      if (rt.starveMs < HUNGER.starveEveryMs) return;
      rt.starveMs -= HUNGER.starveEveryMs;
      // 68단계: 난이도별 (쉬움 0.5 · 보통 1 · 어려움 1.5 · 악몽 2 · 헬 3) — 체력은 정수라 소수는 모아서 깎음
      rt.starveFrac = (rt.starveFrac ?? 0) + starveDamage(this.state.difficulty);
      const n = Math.floor(rt.starveFrac);
      rt.starveFrac -= n;
      if (n > 0 && p.hp > HUNGER.starveMinHp) p.hp = Math.max(HUNGER.starveMinHp, p.hp - n);
    });
  }

  // ───────────────────────── 42단계: 숨은 화가 ─────────────────────────

  /** 오늘의 영감 상태 켜기 (비트 + 끝나는 시각) */
  private setPaint(sid: string, bit: keyof typeof PAINT_BIT, ms: number) {
    const p = this.state.players.get(sid);
    const rt = this.runtime.get(sid);
    if (!p || !rt) return;
    (rt.paintUntil ??= {})[bit] = this.gameTime + ms;
    p.paint |= PAINT_BIT[bit];
  }

  /**
   * 오늘의 영감: 결과 효과를 실제로 적용하고 모두에게 알림 (이름을 화면 위에 띄움).
   * 무서운 것 · 빨간 효과 없음. 숫자는 shared/src/data/painter.ts
   */
  private castInspire(sid: string, player: Player, def: (typeof INSPIRE_BY_ID)[InspireId]) {
    const now = this.gameTime;
    const ev: InspireEvent = { id: def.id, group: def.group, name: def.name, icon: def.icon, by: sid, x: Math.round(player.x), y: Math.round(player.y), ms: def.durMs ?? 0 };
    const near = (r: number, cb: (p: Player, id: string) => void) => {
      this.state.players.forEach((p, id) => {
        if (!p.dead && !p.picking && Math.hypot(p.x - player.x, p.y - player.y) <= r) cb(p, id);
      });
    };
    switch (def.id) {
      case "rainbow_rain": {
        ev.r = def.radius;
        ev.ids = [];
        near(def.radius ?? 320, (p, id) => {
          const healed = Math.min(p.maxHp - p.hp, def.heal ?? 40);
          ev.ids!.push(id);
          if (healed <= 0) return;
          p.hp += healed;
          this.floatAt(p.x, p.y - 30, `+${healed}`, "#5cff8a");
        });
        break;
      }
      case "candy_rain": {
        this.state.coins += def.coins ?? 5;
        this.floatAt(player.x, player.y - 56, `🍬 +${def.coins}`, "#ffd0f0");
        break;
      }
      case "cool_reset": {
        ev.r = def.radius;
        ev.ids = [];
        near(def.radius ?? 360, (p, id) => {
          const rt = this.runtime.get(id);
          if (!rt) return;
          rt.skillReadyAt = 0;
          rt.skill2ReadyAt = 0;
          if (p.dashCharges < p.dashMax) {
            p.dashCharges = p.dashMax;
            rt.dashRefillAt = undefined;
          }
          ev.ids!.push(id);
        });
        break;
      }
      case "happy_feet": {
        ev.r = def.radius;
        ev.ids = [];
        near(def.radius ?? 360, (_p, id) => {
          this.setPaint(id, "happy", def.durMs ?? 10000);
          ev.ids!.push(id);
        });
        break;
      }
      case "tiny":
        this.setPaint(sid, "tiny", def.durMs ?? 10000);
        break;
      case "nap":
        this.setPaint(sid, "nap", def.durMs ?? 5000);
        break;
      case "slippery":
        this.state.players.forEach((p, id) => {
          if (!p.picking) this.setPaint(id, "slippery", def.durMs ?? 10000);
        });
        break;
      case "dance": {
        ev.r = def.radius;
        ev.mons = [];
        const r = def.radius ?? 520;
        this.monsters.forEachNear(player.x, player.y, r + 40, (id, m) => {
          if (Math.hypot(m.x - player.x, m.y - player.y) > r + m.radius) return;
          if (this.monsters.sleep(id, def.durMs ?? 10000, def.bossMs ?? 3000, now) && ev.mons!.length < 80) ev.mons!.push(id);
        });
        break;
      }
      case "hats": {
        const pool = HAT_IDS.filter((h) => h !== "hat_moon_nightcap" && h !== "hat_sunglasses");
        this.state.players.forEach((p, id) => {
          const rt = this.runtime.get(id);
          if (!rt || p.picking) return;
          const party = pool[Math.floor(Math.random() * pool.length)];
          rt.hatBack = { hat: rt.hatBack?.hat ?? p.hat, party, until: now + (def.durMs ?? 30000) };
          p.hat = party;
        });
        break;
      }
      case "duck": {
        // 커다란 고무 오리가 화가가 있는 줄을 따라 화면을 가로질러 굴러감 — 지나가는 길의 몬스터를 튕겨냄
        const dir = Math.random() < 0.5 ? 1 : -1;
        ev.dir = dir;
        const len = def.length ?? 1400;
        const half = (def.width ?? 70) / 2;
        const x0 = player.x - (dir * len) / 2;
        const y0 = player.y;
        const steps = 8;
        const hit = new Set<string>();
        for (let k = 0; k < steps; k++) {
          this.clock.setTimeout(() => {
            const rt2 = this.runtime.get(sid);
            if (!rt2 || this.state.gameOver) return;
            const ax = x0 + (dir * len * k) / steps;
            const bx = x0 + (dir * len * (k + 1)) / steps;
            const cx = (ax + bx) / 2;
            this.monsters.forEachNear(cx, y0, len / steps / 2 + half + 40, (id, m) => {
              if (hit.has(id)) return;
              if (Math.abs(m.y - y0) > half + m.radius || m.x < Math.min(ax, bx) - m.radius || m.x > Math.max(ax, bx) + m.radius) return;
              hit.add(id);
              const ky = m.y >= y0 ? 1 : -1;
              this.hitMonster(sid, rt2, id, def.damage ?? 12, dir * 0.3, ky);
              this.monsters.shove(id, 0, ky, def.knock ?? 110);
            });
          }, ((def.durMs ?? 2600) * k) / steps);
        }
        break;
      }
      // sketch · mystery: 화면만 (모두의 화면에서 10초)
    }
    this.broadcast("inspire", ev);
    return def;
  }

  /**
   * 0.5초마다: 화가의 액자 테두리 안 적에게 물감 피해 · 영감 상태가 끝났는지 · 모자 파티 끝
   */
  private paintAt = 0;
  private updatePaint(now: number) {
    if (now - this.paintAt < PAINT_FRAME.tickMs) return;
    const dtMs = Math.min(1000, now - this.paintAt);
    this.paintAt = now;
    let splash: string[] | undefined;
    this.state.players.forEach((p, sid) => {
      const rt = this.runtime.get(sid);
      if (!rt) return;
      if (rt.paintUntil) {
        for (const k of Object.keys(rt.paintUntil) as (keyof typeof PAINT_BIT)[]) {
          if (now < (rt.paintUntil[k] ?? 0)) continue;
          delete rt.paintUntil[k];
          p.paint &= ~PAINT_BIT[k];
        }
      }
      if (rt.hatBack && now >= rt.hatBack.until) {
        if (p.hat === rt.hatBack.party) p.hat = rt.hatBack.hat;
        rt.hatBack = undefined;
      }
      if (!classOf(p.cls).paintFrame || p.dead || p.picking || this.state.gameOver) return;
      const half = PAINT_FRAME.half;
      const dmg = ((PAINT_FRAME.dps + (rt.lvBonus.frameDps ?? 0)) * dtMs) / 1000;
      this.monsters.forEachNear(p.x, p.y, half * 1.5 + 40, (id, m) => {
        if (Math.abs(m.x - p.x) > half + m.radius * 0.5 || Math.abs(m.y - p.y) > half + m.radius * 0.5) return;
        this.hitMonster(sid, rt, id, m.boss ? dmg * PAINT_FRAME.bossMul : dmg, 0, 0);
        if ((splash ??= []).length < 40) splash.push(id);
      });
    });
    if (splash) this.broadcast("paintSplash", { ids: splash });
  }

  /** 그림 복권 긁기: 사람(pid)마다 하루 3장 — { 날, 긁은 수 } */
  private lottery = new Map<string, { day: number; n: number }>();
  /** 43단계 테스트: 다음 그림 소환 종류 고정 (debug paintKind) */
  private paintForce?: BossKind;
  /** 43단계: 반짝 인사에 "…흠?" 한 끝판왕 (한 번만) */
  private foxSaid = new Set<string>();
  /** 43단계 테스트: "푸~" 확률 무시 (쿨타임은 그대로) */
  private pooAlways = false;
  private handleScratch(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    if (!p || !rt || p.dead || p.picking || this.state.gameOver) return;
    const id = String((msg as { id?: unknown } | null)?.id ?? "");
    const b = this.state.buildings.get(id);
    const reply = (r: ScratchResult) => client.send("scratchResult", r);
    const key = rt.pid || client.sessionId;
    const rec = this.lottery.get(key);
    const used = rec && rec.day === this.state.day ? rec.n : 0;
    if (!b || !BUILDINGS[b.kind as BuildingKind]?.lottery || b.progress < 100) return reply({ ok: false, reason: "그림 복권 이젤이 없어요", left: LOTTERY.perDay - used });
    const bx = (b.tx + 0.5) * TILE_SIZE;
    const by = (b.ty + 0.5) * TILE_SIZE;
    if (Math.hypot(bx - p.x, by - p.y) > LOTTERY.range) return reply({ ok: false, reason: "이젤 앞에서 긁어요", left: LOTTERY.perDay - used });
    if (used >= LOTTERY.perDay) return reply({ ok: false, reason: `오늘 복권은 다 긁었어요 (하루 ${LOTTERY.perDay}장)`, left: 0 });
    this.lottery.set(key, { day: this.state.day, n: used + 1 });
    const prize = rollLottery(Math.random, p.cls === "gentfox" ? FOX_EYE.goodBonus : 0);
    if (prize.stock) this.gain(prize.stock);
    if (prize.coins) this.state.coins += prize.coins;
    if (prize.speedSec) p.speedSec = Math.max(p.speedSec, prize.speedSec);
    if (prize.gearMinR !== undefined) this.gear.drop(client.sessionId, p.x, p.y + 30, rollRarity(this.gearPowerAt(p.x, p.y), prize.gearMinR), p.cls);
    reply({ ok: true, prize: prize.id, name: prize.name, icon: prize.icon, left: LOTTERY.perDay - used - 1 });
  }

  /**
   * 41단계 상자 고양이 "이게 뭐지?": 처음 가까이 온 적은 머리 위에 "?" 가 뜨고 잠깐 멍해짐 (적마다 한 번).
   * 0.2초마다 확인
   */
  private puzzleAt = 0;
  private updatePuzzle(now: number) {
    if (now - this.puzzleAt < 200) return;
    this.puzzleAt = now;
    let ids: string[] | undefined;
    let ms = 1000;
    this.state.players.forEach((p) => {
      const pz = classOf(p.cls).puzzle;
      if (!pz || p.dead || p.picking) return;
      ms = pz.dazeMs;
      this.monsters.forEachNear(p.x, p.y, pz.radius + 40, (id, m) => {
        if (Math.hypot(m.x - p.x, m.y - p.y) > pz.radius + m.radius) return;
        if (this.monsters.puzzle(id, pz.dazeMs, now)) (ids ??= []).push(id);
      });
    });
    if (ids) this.broadcast("huh", { ids: ids.slice(0, 60), ms, first: true });
  }

  /** 36단계: 도발 목록 (호위봇 + 가시 함성 중인 전사) → 몬스터가 1순위로 노림 */
  private updateTaunts(now: number) {
    const out: Taunt[] = [];
    for (const g of this.bots.taunters()) out.push({ id: g.id, x: g.x, y: g.y, r: BOTS.taunt.radius, bossChance: BOTS.taunt.bossChance, bossMs: Infinity, rollMs: BOTS.taunt.rollMs, since: 0 });
    this.state.players.forEach((p, id) => {
      const rt = this.runtime.get(id);
      if (p.dead || !rt?.roarUntil || now >= rt.roarUntil) return;
      const sk = skillById(p.cls, "thorn_roar");
      out.push({ id, x: p.x, y: p.y, r: sk?.radius ?? 220, bossChance: 1, bossMs: sk?.bossMs ?? 1500, rollMs: 60_000, since: rt.roarSince ?? now });
    });
    this.monsters.taunts = out;
  }

  /** 스킬 효과 (Q · 39단계부터 두 번째 스킬 키에서도). 이벤트에 더 실을 값 */
  private castSkill(client: Client, player: Player, rt: PlayerRuntime, skill: SkillDef, aim: { x: number; y: number }, now: number, dist?: number): Partial<SkillEvent> {
    const power = (dmg: number) => Math.round(dmg * (1 + rt.perk.skillPower + classPowerFor(rt.levels.class_power))) + damageBonusFor(rt.levels.damage) + this.bonusDamage(rt);
    switch (skill.id) {
      case "paint_summon": {
        // 42단계 숨은 화가 "그림 소환": 랜덤 보스가 그림으로 — 43-2단계: 동시에 PAINT_SUMMON.max 마리까지 (넘으면 가장 오래된 그림이 녹음)
        const mine = this.monsters.alliesOf(client.sessionId);
        for (let i = 0; i <= mine.length - PAINT_SUMMON.max; i++) this.monsters.meltAlly(mine[i], "replace");
        // 43단계: 일반 보스(power) + 모서리 수호자(guardianPower) 중 하나
        const pool = [...PAINT_SUMMON.pool, ...PAINT_SUMMON.guardians];
        const kind = this.paintForce ?? pool[Math.floor(Math.random() * pool.length)];
        this.paintForce = undefined;
        const power = PAINT_SUMMON.guardians.includes(kind) ? PAINT_SUMMON.guardianPower : PAINT_SUMMON.power;
        const tx = Math.round(player.x + aim.x * PAINT_SUMMON.ahead);
        const ty = Math.round(player.y + aim.y * PAINT_SUMMON.ahead);
        const ally = this.monsters.spawnAlly(kind, tx, ty, client.sessionId, power, skill.durationMs ?? PAINT_SUMMON.lifeMs);
        return { ally, kind, tx, ty, dur: skill.durationMs ?? PAINT_SUMMON.lifeMs };
      }
      case "paw_stomp": {
        // 41단계 상자 고양이: 고른 자리(조준 방향 × 거리, 없으면 가까운 적)에 그림자 → delayMs 뒤 거대한 발이 "쿵"
        const range = skill.castRange ?? 230;
        let d = dist !== undefined && Number.isFinite(dist) ? Math.max(0, Math.min(range, dist)) : undefined;
        if (d === undefined) d = this.nearestMonster(player.x, player.y, range)?.dist ?? range * 0.55;
        const tx = Math.round(player.x + aim.x * d);
        const ty = Math.round(player.y + aim.y * d);
        const radius = skill.radius ?? 110;
        const sid = client.sessionId;
        this.clock.setTimeout(() => this.asSeenBy(sid, () => {
          const rt2 = this.runtime.get(sid);
          if (!rt2 || this.state.gameOver) return;
          const t = this.gameTime;
          this.monsters.forEachNear(tx, ty, radius + 40, (id, m) => {
            const dx = m.x - tx;
            const dy = m.y - ty;
            const dd = Math.hypot(dx, dy);
            if (dd > radius + m.radius) return;
            this.hitMonster(sid, rt2, id, power(skill.damage ?? 55), dx / (dd || 1), dy / (dd || 1));
            this.monsters.stomp(id, skill.stunMs ?? 1500, skill.bossStunMs ?? 750, t);
          });
        }), skill.delayMs ?? 800);
        return { tx, ty };
      }
      case "gent_grace": {
        // 43단계 여우신사 "신사의 품격": 주변 아군(나 · 동료 · 봇) 공격 속도 + · 받는 피해 -
        const radius = skill.radius ?? 220;
        const dur = skill.durationMs ?? 8000;
        const taken = skill.takenMul ?? 0.8;
        const ids: string[] = [];
        this.state.players.forEach((p, id) => {
          const prt = this.runtime.get(id);
          if (!prt || p.dead || p.picking || Math.hypot(p.x - player.x, p.y - player.y) > radius) return;
          prt.graceUntil = now + dur;
          prt.graceTaken = taken;
          ids.push(id);
        });
        this.bots.list.forEach((b, id) => {
          if (b.dead || Math.hypot(b.x - player.x, b.y - player.y) > radius) return;
          this.bots.grace(id, now + dur, taken, FOX_GRACE.aspd);
          ids.push(id);
        });
        return { ids, dur };
      }
      case "sparkle_wave": {
        // 43단계 여우신사 "반짝 인사": 주변 몬스터가 같이 손을 흔들며 멈춤 (보스 짧게) · 끝판왕은 대사만 한 번
        const radius = skill.radius ?? 200;
        const dur = skill.durationMs ?? 3000;
        const waved: string[] = [];
        this.monsters.forEachNear(player.x, player.y, radius + 60, (id, m) => {
          if (Math.hypot(m.x - player.x, m.y - player.y) > radius + m.radius) return;
          const r = this.monsters.waveHello(id, dur, skill.bossMs ?? 1000, now);
          if (r === "stop" && waved.length < 80) waved.push(id);
          if (r === "final" && !this.foxSaid.has(id)) {
            this.foxSaid.add(id);
            this.broadcast("moonSay", { x: Math.round(m.x), y: Math.round(m.y), text: FOX_WAVE.finalLine, who: this.state.monsters.get(id)?.kind === "overlord" ? "overlord" : this.state.monsters.get(id)?.kind?.startsWith("sky_") ? "sky" : "moon" });
          }
        });
        // 43-2단계: 멈춘 몬스터 중 1마리(보스 제외)가 "팬"이 되어 잠깐 우리 편으로
        let fan: string | undefined;
        const order = [...waved].sort(() => Math.random() - 0.5);
        for (const id of order) {
          if (this.monsters.makeFan(id, client.sessionId, FOX_FAN.lifeMs)) {
            fan = id;
            break;
          }
        }
        return { waved: fan ? waved.filter((w) => w !== fan) : waved, dur, fan };
      }
      case "paper_tilt": {
        // 41단계 상자 고양이: 주변 적이 종이처럼 납작 → 못 움직이고 받는 피해 증가
        const radius = skill.radius ?? 240;
        const dur = skill.durationMs ?? 3000;
        const flat: string[] = [];
        this.monsters.forEachNear(player.x, player.y, radius + 40, (id, m) => {
          if (Math.hypot(m.x - player.x, m.y - player.y) > radius + m.radius) return;
          if (this.monsters.flatten(id, dur, skill.bossMs ?? 1000, skill.takenMul ?? 1.3, now) && flat.length < 80) flat.push(id);
        });
        return { flat, dur };
      }
      case "whirlwind": {
        // 61단계 회오리 베기 강화: 빠르게 두 번 (두 번째는 0.18초 뒤) · 연속으로 맞히면 다음 쿨타임이 조금씩 줄어듦
        const sid = client.sessionId;
        const radius = skill.radius!;
        const dmg = this.skillDamage(rt, skill.damage!);
        const spin = () => {
          let n = 0;
          const p = this.state.players.get(sid);
          if (!p || p.dead) return 0;
          this.monsters.forEachNear(p.x, p.y, radius + 20, (id, m) => {
            const dx = m.x - p.x;
            const dy = m.y - p.y;
            const d = Math.hypot(dx, dy);
            if (d > radius + m.radius) return;
            this.hitMonster(sid, rt, id, dmg, dx / (d || 1), dy / (d || 1));
            n++;
          });
          return n;
        };
        const hit = spin();
        for (let i = 1; i < (skill.hits ?? 1); i++) this.clock.setTimeout(() => void spin(), 180 * i);
        if (hit > 0) {
          rt.whirlStreak = now - (rt.whirlLastAt ?? -1e9) < skill.cooldownMs + 3000 ? (rt.whirlStreak ?? 0) + 1 : 1;
          rt.whirlLastAt = now;
        } else rt.whirlStreak = 0;
        rt.nextCdCut = Math.min(skill.cdCutMax ?? 0, (skill.cdCut ?? 0) * Math.max(0, (rt.whirlStreak ?? 0) - 1));
        return { left: rt.whirlStreak ?? 0 };
      }
      case "volley": {
        const n = skill.arrows!;
        const spread = (skill.spreadDeg! * Math.PI) / 180;
        const base = Math.atan2(aim.y, aim.x);
        for (let i = 0; i < n; i++) {
          const a = base - spread / 2 + (spread * i) / Math.max(1, n - 1);
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          const hit = this.rayHit(player.x, player.y, dx, dy, skill.range!, 4);
          if (hit) this.fireArrow(client.sessionId, rt, player, hit, Math.round(skill.damage! * (1 + rt.perk.skillPower + classPowerFor(rt.levels.class_power))) + damageBonusFor(rt.levels.damage) + this.bonusDamage(rt));
          else {
            const shot: ShotEvent = {
              x1: Math.round(player.x), y1: Math.round(player.y),
              x2: Math.round(player.x + dx * skill.range!), y2: Math.round(player.y + dy * skill.range!),
              by: client.sessionId,
            };
            this.broadcast("shot", shot);
          }
        }
        break;
      }
      case "moon_jump": {
        // 39단계 아기 달토끼: 조준 방향으로 짧게 순간이동 → 내려앉은 자리 주변 몬스터 재우기
        const x0 = player.x;
        const y0 = player.y;
        const jump = skill.jump ?? 150;
        const spot = findFreeSpot(player.x + aim.x * jump, player.y + aim.y * jump, PLAYER_RADIUS, this.world, "player") ?? { x: player.x, y: player.y };
        player.x = spot.x;
        player.y = spot.y;
        rt.dashLeft = 0;
        const zz: number[] = [];
        const radius = skill.radius ?? 120;
        this.monsters.forEachNear(player.x, player.y, radius + 30, (id, m) => {
          if (Math.hypot(m.x - player.x, m.y - player.y) > radius + m.radius) return;
          if (this.monsters.sleep(id, skill.sleepMs ?? 3000, skill.bossSleepMs ?? 1000, now) && zz.length < 60) zz.push(Math.round(m.x), Math.round(m.y));
        });
        const tp: TeleportEvent = { id: client.sessionId, x1: Math.round(x0), y1: Math.round(y0), x2: Math.round(player.x), y2: Math.round(player.y) };
        this.broadcast("teleport", tp);
        this.adv?.syncChunksNow();
        return { x0: Math.round(x0), y0: Math.round(y0), zz };
      }
      case "star_rain": {
        // 주변 적에게 큰 피해 + 기절
        const radius = skill.radius!;
        this.monsters.forEachNear(player.x, player.y, radius + 30, (id, m) => {
          const dx = m.x - player.x;
          const dy = m.y - player.y;
          const d = Math.hypot(dx, dy);
          if (d > radius + m.radius) return;
          this.hitMonster(client.sessionId, rt, id, Math.round(skill.damage! * (1 + rt.perk.skillPower + classPowerFor(rt.levels.class_power))) + damageBonusFor(rt.levels.damage) + this.bonusDamage(rt), dx / (d || 1), dy / (d || 1));
          this.monsters.stun(id, skill.stunMs!, now);
        });
        // 팀 창고에 모든 자원 +30 씩 (회복식은 제외, 창고 한도를 넘는 건 버려짐)
        const grant: Partial<Stock> = {};
        for (const id of RESOURCE_TYPE_IDS) if (id !== "meal") grant[id] = skill.grantEach!;
        this.gain(grant);
        this.floatAt(player.x, player.y - 56, `🌠 모든 자원 +${skill.grantEach}`, "#ffe9a0", client.sessionId);
        break;
      }
      case "heal_aura": {
        this.state.players.forEach((p) => {
          if (p.dead || Math.hypot(p.x - player.x, p.y - player.y) > skill.radius!) return;
          const healed = Math.min(p.maxHp - p.hp, Math.round((skill.heal! + rt.perk.skillHeal) * (1 + classPowerFor(rt.levels.class_power))));
          if (healed <= 0) return;
          p.hp += healed;
          this.floatAt(p.x, p.y - 30, `+${healed}`, "#5cff8a");
        });
        break;
      }
    }

    return {};
  }

  /** 직업 스킬 (Q) */
  private handleSkill(client: Client, msg: unknown) {
    this.useSkillSlot(client, msg, 1);
  }

  private handleSkill2(client: Client, msg?: unknown) {
    this.useSkillSlot(client, msg, 2);
  }

  /** 누구나: 식량(없으면 농작물 2개)으로 회복식 만들기. 채집가는 재료 절반 · 2개씩. crop:true 면 농작물로 */
  private handleCook(client: Client, msg?: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver) return;
    const gatherer = !!classOf(player.cls).canCook;
    const recipe = gatherer ? MEAL_RECIPE_GATHERER : MEAL_RECIPE;
    const cropN = gatherer ? CROP_MEAL_COST_GATHERER : CROP_MEAL_COST;
    const forceCrop = !!(msg as { crop?: unknown } | null)?.crop;
    const crops = !forceCrop && canPay(this.stock(), recipe) ? null : this.cropMealCost(cropN);
    if (forceCrop ? !crops : !canPay(this.stock(), recipe) && !crops) {
      return client.send("buildError", { reason: forceCrop ? `농작물이 부족해요 (당근·딸기·해바라기 ${cropN}개)` : `식량이 부족해요 (${formatStock(recipe)} 또는 농작물 ${cropN}개)` });
    }
    const n = gatherer ? MEAL_YIELD_GATHERER : 1;
    if (this.state.meal >= this.state.storageCap) return client.send("buildError", { reason: "보관 공간이 없어요 (창고를 지으세요)" });
    this.pay(crops ?? recipe);
    this.gain({ meal: n });
    this.floatAt(player.x, player.y - 30, `🍲 +${n}`, "#ffe066", client.sessionId);
  }

  /** 누구나: 회복식 먹기 */
  private lastEatAt = new Map<string, number>();
  private handleEat(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver) return;
    if (this.state.meal <= 0) return client.send("buildError", { reason: "회복식이 없어요" });
    // 36단계: 체력이 가득해도 배가 고프면 먹을 수 있음
    if (player.hp >= player.maxHp && player.hunger >= HUNGER.max - 5) return client.send("buildError", { reason: "체력도 배도 가득 찼어요" });
    // 21단계: 먹기 쿨타임 3초
    const now = Date.now();
    const wait = (this.lastEatAt.get(client.sessionId) ?? 0) + EAT_COOLDOWN_MS - now;
    if (wait > 0) return client.send("buildError", { reason: `천천히 먹어요 (${Math.ceil(wait / 1000)}초 뒤)` });
    this.lastEatAt.set(client.sessionId, now);
    client.send("ate", { cooldownMs: EAT_COOLDOWN_MS });
    this.state.meal--;
    // 21단계 환생 "든든한 밥"
    const healed = Math.min(Math.round(MEAL_HEAL * (1 + (this.runtime.get(client.sessionId)?.levels.hearty ?? 0) * SPECIAL.heartyPerLv)), player.maxHp - player.hp);
    player.hp += healed;
    player.hunger = Math.min(HUNGER.max, player.hunger + hungerMealFill(this.state.difficulty));
    this.floatAt(player.x, player.y - 30, healed > 0 ? `🍲 +${healed} · 🍙 배불러요` : "🍙 배불러요", "#5cff8a", client.sessionId);
  }

  /** 13-A: 가까운 동료에게 회복식 건네주기 (창고의 회복식 1개로 그 사람 체력을 채워 줌) */
  /** 15단계: 이모티콘 (머리 위 2초, 도배 방지 간격) */
  private lastEmoteAt = new Map<string, number>();
  /** 건물별로 받은 경험치 (철거하면 회수) / 방금 철거한 자리 (재건설 경험치 없음) */
  private buildXpAwards = new Map<string, { owner: string; xp: number }>();
  /** 29-2단계: 건물이 마지막으로 맞은 시각 (건축봇 긴급 수리) */
  private buildingHitAt = new Map<string, number>();
  /** 30단계: 플레이어 → 창을 열어 쓰고 있는 건물 id */
  private usingBld = new Map<string, string>();

  /** 30단계: 건물 자리(크기만큼)를 막고 있는 자원·건물 */
  private botBlockers(kind: BuildingKind, tx: number, ty: number) {
    const nodes: { id: string; x: number; y: number; name: string }[] = [];
    const blds: { id: string; kind: string; category: string; name: string; tx: number; ty: number; x: number; y: number; locked: boolean; merged: number; inUse: boolean }[] = [];
    const seenN = new Set<string>();
    const seenB = new Set<string>();
    const using = new Set(this.usingBld.values());
    for (const t of buildingTiles(kind, tx, ty)) {
      const occ = this.occupancy.get(`${t.tx},${t.ty}`);
      if (occ && !seenB.has(occ.id)) {
        seenB.add(occ.id);
        const b = this.state.buildings.get(occ.id);
        const def = b && BUILDINGS[b.kind as BuildingKind];
        if (b && def) {
          const c = buildingCenter(b.kind as BuildingKind, b.tx, b.ty, TILE_SIZE);
          blds.push({ id: occ.id, kind: b.kind, category: def.category, name: def.name, tx: b.tx, ty: b.ty, x: c.x, y: c.y, locked: b.botLock, merged: b.merged, inUse: using.has(occ.id) });
        }
      }
      const cand: (ResourceEntry & { kind: string })[] = [];
      this.resourceGrid.query((t.tx + 0.5) * TILE_SIZE, (t.ty + 0.5) * TILE_SIZE, TILE_SIZE * 2, (e) => {
        if (e.node.alive) cand.push({ ...e, kind: e.node.kind });
      });
      for (const c of resourcesOnTile(t.tx, t.ty, cand)) {
        if (seenN.has(c.id)) continue;
        seenN.add(c.id);
        nodes.push({ id: c.id, x: c.x, y: c.y, name: RESOURCES[c.kind as ResourceKind]?.name ?? c.kind });
      }
    }
    return { nodes, blds };
  }

  /** 30단계: 봇 철거 — 재료 100% (업그레이드에 쓴 재료까지) 돌려받음 */
  private botDemolish(id: string): boolean {
    const b = this.state.buildings.get(id);
    if (!b || !isBuildingKind(b.kind)) return false;
    const back: Partial<Record<ResourceType, number>> = { ...BUILDINGS[b.kind].cost };
    for (let lv = 1; lv < b.level; lv++) {
      const c = upgradeCost(b.kind, lv);
      if (c) for (const [r, n] of Object.entries(c) as [ResourceType, number][]) back[r] = (back[r] ?? 0) + n;
    }
    this.gain(back);
    const award = this.buildXpAwards.get(id);
    if (award) this.takeBackXp(award.owner, award.xp);
    const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
    this.floatAt(c.x, c.y - 10, `철거: ${BUILDINGS[b.kind].name} (재료 돌려받음)`, "#ffd27a", "bot");
    this.removeBuilding(id);
    return true;
  }
  private recentDemolish = new Map<string, number>();
  private handleEmote(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    const emote = (msg as { emote?: unknown } | null)?.emote;
    if (!p || !isEmoteId(emote)) return;
    const now = Date.now();
    if (now - (this.lastEmoteAt.get(client.sessionId) ?? 0) < EMOTE_COOLDOWN_MS) return;
    this.lastEmoteAt.set(client.sessionId, now);
    const e: EmoteEvent = { id: client.sessionId, emote };
    this.broadcast("emote", e);
  }

  /** 밤 손님에게 회복식(없으면 🍪 펫 쿠키) → 1초 동안 멈춰 받아먹고 → 확률로 길들여 펫.
   *  20단계: 체력 조건 없음. 체력이 낮을수록 확률이 조금 더 높음 (shared/src/data/pets.ts) */
  private handleTame(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver) return;
    if (this.tamingBy.has(client.sessionId)) return;
    // 19단계: 모험 모드에서 펫 집이 있으면 여러 마리 (데리고 다니는 펫 말고는 펫 마당에서 쉼)
    // 21단계: 생존 모드도 펫 집이 있으면 여러 마리
    const yardOk = !!this.petHouseCenter();
    if (this.pets.has(client.sessionId)) {
      if (!yardOk) return client.send("buildError", { reason: "🏠 펫 집을 지으면 펫을 여러 마리 키울 수 있어요" });
      if (this.pets.count(client.sessionId) >= PET_YARD.maxPets) return client.send("buildError", { reason: `펫은 ${PET_YARD.maxPets}마리까지 키울 수 있어요` });
    }
    // 회복식이 있으면 회복식, 없으면 🍪 펫 쿠키 (가방, 성공 확률 더 높음)
    const useCookie = this.state.meal < PET.mealCost;
    if (useCookie && (player.bag.get("pet_cookie") ?? 0) < 1) return client.send("buildError", { reason: "회복식이나 🍪 펫 쿠키가 있어야 해요 (메뉴의 요리 탭 · 상점)" });
    const want = (msg as { id?: unknown } | null)?.id;
    // 대상: 정했으면 그 몬스터, 아니면 가장 가까운 밤 손님
    let best: { id: string; d: number; kind: PetKind } | null = null;
    this.monsters.forEachNear(player.x, player.y, PET.tameRange + 40, (id, m) => {
      if (typeof want === "string" && want !== id) return;
      const d = Math.hypot(m.x - player.x, m.y - player.y) - m.radius;
      if (d > PET.tameRange) return;
      const kind = this.monsters.tameable(id);
      if (kind && (!best || d < best.d)) best = { id, d, kind };
    });
    if (!best) return client.send("buildError", { reason: "가까이에 길들일 수 있는 밤 손님이 없어요 (보스·정예는 안 돼요)" });
    const target = best as { id: string; d: number; kind: PetKind };
    const m = this.state.monsters.get(target.id)!;
    if (useCookie) this.bagTake(player, "pet_cookie", 1);
    else this.state.meal -= PET.mealCost;
    // 21단계 환생 "길들이기 달인"
    const chance = Math.min(0.99, tameChance(useCookie, this.monsters.hpFrac(target.id) ?? 1) + (this.runtime.get(client.sessionId)?.levels.tamer ?? 0) * SPECIAL.tamerPerLv);
    this.monsters.startTaming(target.id, PET.tameMs, this.gameTime);
    this.tamingBy.add(client.sessionId);
    const start: TameStartEvent = { by: client.sessionId, id: target.id, x: m.x, y: m.y, cookie: useCookie, ms: PET.tameMs, chance };
    this.broadcast("tameStart", start);
    this.clock.setTimeout(() => this.finishTame(client.sessionId, target.id, target.kind, useCookie, chance), PET.tameMs);
  }

  /** 받아먹고 난 뒤 결과 */
  private finishTame(sid: string, id: string, kind: PetKind, cookie: boolean, chance: number) {
    this.tamingBy.delete(sid);
    this.monsters.endTaming(id);
    const m = this.state.monsters.get(id);
    const owner = this.state.players.get(sid);
    if (!m || !owner) {
      const c = this.clients.find((x) => x.sessionId === sid);
      c?.send("buildError", { reason: "앗, 몬스터가 사라졌어요" });
      return;
    }
    const ok = Math.random() < chance;
    const e: TameEvent = { by: sid, x: m.x, y: m.y, ok, kind };
    this.broadcast("tame", e);
    if (!ok) {
      this.floatAt(m.x, m.y - 30, cookie ? "🍪 냠… 아직 경계해요" : "🍲 냠… 아직 경계해요", "#ffd0e8", sid);
      return;
    }
    this.monsters.removeTamed(id);
    if (this.pets.has(sid)) {
      this.pets.addResting(sid, { kind });
      this.floatAt(m.x, m.y - 30, `💕 ${PETS[kind].name} 길들이기 성공! (펫 마당으로)`, "#ffb3d9");
      return;
    }
    this.pets.add(sid, kind, m.x, m.y);
    this.floatAt(m.x, m.y - 30, `💕 ${PETS[kind].name} 길들이기 성공!`, "#ffb3d9");
  }

  /** 19단계 펫 마당: 펫 집 가운데 (다 지은 것, 없으면 null) */
  private petHouseCenter(): { x: number; y: number } | null {
    for (const b of this.state.buildings.values()) {
      if (b.kind === "pet_house" && b.progress >= 100) {
        const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
        return { x: c.x, y: c.y + 80 };
      }
    }
    return null;
  }

  private bowlsNear(x: number, y: number) {
    let food = false;
    let water = false;
    if (!this.adv) return { food, water };
    this.state.buildings.forEach((b) => {
      if (b.progress < 100 || (b.kind !== "bowl_food" && b.kind !== "bowl_water")) return;
      const d = Math.hypot((b.tx + 0.5) * TILE_SIZE - x, (b.ty + 0.5) * TILE_SIZE - y);
      if (b.kind === "bowl_food" && b.fill > 0 && d <= PET_YARD.bowlRange) food = true;
      if (b.kind === "bowl_water" && d <= PET_YARD.waterRange) water = true;
    });
    return { food, water };
  }

  /** 펫 집 가까이인지 */
  private nearPetHouse(p: Player) {
    for (const b of this.state.buildings.values()) {
      if (b.kind !== "pet_house" || b.progress < 100) continue;
      const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
      if (Math.hypot(c.x - p.x, c.y - p.y) <= PET_YARD.useRange + 20) return true;
    }
    return false;
  }

  private handlePetSwap(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    const key = (msg as { key?: unknown } | null)?.key;
    if (!p || p.dead || typeof key !== "string") return;
    if (!this.nearPetHouse(p)) return client.send("buildError", { reason: "🏠 펫 집 가까이에서 바꿀 수 있어요" });
    if (!this.pets.swap(client.sessionId, key)) return client.send("buildError", { reason: "그 펫은 펫 마당에 없어요" });
    const pet = this.state.pets.get(client.sessionId);
    if (pet) this.floatAt(pet.x, pet.y - 26, `🐾 ${petDisplayName(pet.kind as PetKind, pet.lv, pet.name)}와(과) 함께!`, "#ffd0e8", client.sessionId);
  }

  /** 데리고 다니던 펫을 펫 마당에서 쉬게 하기 */
  private handlePetRest(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (!p || p.dead) return;
    const data = this.pets.data(client.sessionId);
    if (!data) return client.send("buildError", { reason: "데리고 다니는 펫이 없어요" });
    if (!this.nearPetHouse(p)) return client.send("buildError", { reason: "🏠 펫 집 가까이에서 쉬게 할 수 있어요" });
    this.state.pets.delete(client.sessionId);
    this.pets.addResting(client.sessionId, data);
  }

  /** 밥그릇에 펫 쿠키 넣기 (가방에서 1개) */
  private handleFillBowl(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    const id = (msg as { id?: unknown } | null)?.id;
    if (!p || p.dead || !this.adv || typeof id !== "string") return;
    const b = this.state.buildings.get(id);
    if (!b || b.kind !== "bowl_food" || b.progress < 100) return;
    if (Math.hypot((b.tx + 0.5) * TILE_SIZE - p.x, (b.ty + 0.5) * TILE_SIZE - p.y) > PET_YARD.useRange) return client.send("buildError", { reason: "밥그릇 가까이에서 넣을 수 있어요" });
    if (b.fill + PET_YARD.bowlSec > 65535) return client.send("buildError", { reason: "밥그릇이 가득 찼어요" });
    if (!this.bagTake(p, "pet_cookie", 1)) return client.send("buildError", { reason: "가방에 🍪 펫 쿠키가 없어요 (🏪 상점에서 사요)" });
    b.fill += PET_YARD.bowlSec;
    this.floatAt((b.tx + 0.5) * TILE_SIZE, b.ty * TILE_SIZE - 6, `🍪 밥그릇 가득! (${Math.round(b.fill / 60)}분)`, "#ffd9a0");
  }

  /** 1초마다: 밥그릇이 비어감 · 쉬는 펫이 펫 집 근처로 */
  private updateYard() {
    this.yardTick += TICK_MS;
    if (this.yardTick < 1000) return;
    this.yardTick -= 1000;
    this.state.buildings.forEach((b) => {
      if (b.kind === "bowl_food" && b.fill > 0) b.fill--;
    });
    const home = this.petHouseCenter();
    if (!home) return;
    let far = false;
    this.state.pets.forEach((pet) => {
      if (pet.resting && Math.hypot(pet.x - home.x, pet.y - home.y) > PET_YARD.roam * 1.5) far = true;
    });
    if (far) this.pets.gatherResting();
  }

  /** 1초마다: 마을 예쁨 점수 · 우체통 편지 받기 */
  private updateDecor() {
    this.decorTick += TICK_MS;
    if (this.decorTick < 1000) return;
    this.decorTick -= 1000;
    const kinds: string[] = [];
    this.state.buildings.forEach((b) => {
      if (b.progress >= 100 && BUILDINGS[b.kind as BuildingKind]?.category === "decor") kinds.push(b.kind);
    });
    const score = beautyScore(kinds);
    if (score !== this.state.beauty) {
      const before = beautyTier(this.state.beauty);
      this.state.beauty = Math.min(65535, score);
      const after = beautyTier(score);
      if (after.at > before.at) this.broadcast("beautyUp", { score, name: after.name, desc: after.desc });
    }
    // 우체통: 가까이 간 사람이 편지를 받음
    this.state.buildings.forEach((b, id) => {
      if (b.kind !== "deco_mailbox" || !b.letter) return;
      const cx = (b.tx + 0.5) * TILE_SIZE;
      const cy = (b.ty + 0.5) * TILE_SIZE;
      for (const [pid, p] of this.state.players.entries()) {
        if (p.dead || Math.hypot(p.x - cx, p.y - cy) > MAILBOX.range) continue;
        this.deliverMail(b, id, pid, p);
        break;
      }
    });
  }

  /** 우체통 편지: 작은 선물 (모험 모드: 코인·간식·물약 / 생존 모드: 식량) */
  /** 20단계: 상호작용(G)으로 우체통 편지 받기 (조금 떨어져 있어도) */
  private handleTakeMail(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (!p || p.dead) return;
    let best: { b: Building; id: string; d: number } | undefined;
    this.state.buildings.forEach((b, id) => {
      if (b.kind !== "deco_mailbox" || !b.letter || b.progress < 100) return;
      const d = Math.hypot(p.x - (b.tx + 0.5) * TILE_SIZE, p.y - (b.ty + 0.5) * TILE_SIZE);
      if (d <= MAILBOX.range * 2.5 && (!best || d < best.d)) best = { b, id, d };
    });
    if (!best) return client.send("buildError", { reason: "📮 편지가 온 우체통 가까이에서 받아요" });
    const t = best as { b: Building; id: string };
    this.deliverMail(t.b, t.id, client.sessionId, p);
  }

  private deliverMail(b: Building, id: string, pid: string, p: Player) {
    b.letter = false;
    const cx = (b.tx + 0.5) * TILE_SIZE;
    const top = b.ty * TILE_SIZE - 10;
    const rand = (r: [number, number]) => r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1));
    if (!this.adv) {
      const n = this.gain({ food: rand(MAILBOX.survivalFood) }).food ?? 0;
      this.floatAt(cx, top, `💌 편지! 🍖 식량 +${n}`, "#ffd0e8");
      this.broadcast("mail", { id, by: pid, food: n });
      return;
    }
    const total = MAILBOX.gifts.reduce((a, g) => a + g.w, 0);
    let r = Math.random() * total;
    let gift = MAILBOX.gifts[0];
    for (const g of MAILBOX.gifts) {
      r -= g.w;
      if (r < 0) {
        gift = g;
        break;
      }
    }
    // 가방이 꽉 찬 물건이면 코인으로
    if (gift.item && isItemId(gift.item) && (p.bag.get(gift.item) ?? 0) < SHOP.maxStack) {
      this.bagAdd(p, gift.item, 1);
      this.floatAt(cx, top, `💌 편지! ${ITEMS[gift.item].name} 선물`, "#ffd0e8");
      this.broadcast("mail", { id, by: pid, item: gift.item });
    } else {
      const coins = rand(gift.coins ?? [8, 20]);
      this.state.coins = Math.min(4_000_000_000, this.state.coins + coins);
      this.floatAt(cx, top, `💌 편지! 별사탕 코인 +${coins}`, "#ffd0e8");
      this.broadcast("mail", { id, by: pid, coins });
    }
  }

  /** 내 건물(또는 나간 사람 건물)인지 + 꾸미기인지 */
  /** decorOnly: 돌리기는 꾸미기만 · 28단계: 옮기기는 모든 건물 */
  private decorTarget(client: Client, tx: unknown, ty: unknown, decorOnly = true): { id: string; b: Building } | string {
    if (typeof tx !== "number" || typeof ty !== "number") return "";
    const occ = this.occupancy.get(`${tx},${ty}`);
    const b = occ && this.state.buildings.get(occ.id);
    if (!occ || !b) return decorOnly ? "꾸미기 건물을 가리키세요" : "옮길 건물을 가리키세요";
    if (decorOnly && BUILDINGS[b.kind as BuildingKind]?.category !== "decor") return "꾸미기 건물만 돌릴 수 있어요";
    if (b.progress < 100) return "다 지은 뒤에 옮길 수 있어요";
    return { id: occ.id, b };
  }

  /** 19단계: 꾸미기 돌리기 (울타리는 가로 ↔ 세로, 나머지는 좌우 뒤집기) */
  private handleRotateBuilding(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    if (!p || p.dead || this.state.gameOver) return;
    const m = (msg ?? {}) as { tx?: unknown; ty?: unknown };
    const t = this.decorTarget(client, m.tx, m.ty);
    if (typeof t === "string") return t && client.send("buildError", { reason: t });
    const turn = FENCE_TURN[t.b.kind];
    if (turn) {
      t.b.kind = turn;
      for (const c of buildingTiles(turn, t.b.tx, t.b.ty)) this.occupancy.set(`${c.tx},${c.ty}`, { id: t.id, kind: turn });
    } else t.b.rot = t.b.rot ? 0 : 1;
  }

  /** 19단계: 꾸미기 옮기기 (다시 짓지 않고, 체력·편지·밥그릇 그대로) · 28단계: 모든 건물 (재료 없이, 체력·레벨·합치기 그대로) */
  private handleMoveBuilding(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    if (!p || !rt || p.dead || this.state.gameOver) return;
    const m = (msg ?? {}) as { fromX?: unknown; fromY?: unknown; tx?: unknown; ty?: unknown };
    const t = this.decorTarget(client, m.fromX, m.fromY, false);
    if (typeof t === "string") return t && client.send("buildError", { reason: t });
    const { id, b } = t;
    if (typeof m.tx !== "number" || typeof m.ty !== "number" || !Number.isInteger(m.tx) || !Number.isInteger(m.ty)) return;
    if (m.tx === b.tx && m.ty === b.ty) return;
    const kind = b.kind as BuildingKind;
    const oldTiles = buildingTiles(kind, b.tx, b.ty);
    // 자기 자리는 비운 것처럼 검사
    const mine = new Set(oldTiles.map((c) => `${c.tx},${c.ty}`));
    const error = validatePlacement(kind, m.tx, m.ty, {
      isOccupied: (x, y) => !mine.has(`${x},${y}`) && this.occupancy.has(`${x},${y}`),
      players: [...this.state.players.values()].filter((q) => !q.dead),
      builder: p,
      stock: this.stock(),
      discountLevel: rt.levels.discount,
      classCostMul: this.costMul(p, rt),
      completed: this.structures.completed,
      mapTiles: this.mapTiles,
      zoneCheck: this.buildZoneCheck(),
      adventure: !!this.adv,
      hasKind: (k) => [...this.state.buildings.entries()].some(([bid, o]) => bid !== id && o.kind === k),
      free: true,
    });
    if (error) return client.send("buildError", { reason: error });
    const tiles = buildingTiles(kind, m.tx, m.ty);
    for (const c of tiles) this.clearResourcesAt(c.tx, c.ty, client.sessionId, rt, this.playerGatherMul(rt, classOf(p.cls)));
    for (const c of oldTiles) this.occupancy.delete(`${c.tx},${c.ty}`);
    b.tx = m.tx;
    b.ty = m.ty;
    for (const c of tiles) this.occupancy.set(`${c.tx},${c.ty}`, { id, kind });
    this.structures.moved(id, m.tx, m.ty);
    this.monsters.markDirty();
    this.state.players.forEach((q) => {
      if (q.dead || !tiles.some((c) => circleIntersectsTile(q.x, q.y, PLAYER_RADIUS, c.tx, c.ty))) return;
      if (!blocksMover(kind, "player")) return;
      const spot = findFreeSpot(q.x, q.y, PLAYER_RADIUS, this.world, "player");
      q.x = spot.x;
      q.y = spot.y;
    });
  }

  /** 19단계: 펫 이름 짓기 (데리고 다니는 펫, 또는 key 로 쉬는 내 펫) — 빈 이름이면 기본 이름 */
  private handlePetName(client: Client, msg: unknown) {
    const m = msg as { name?: unknown; key?: unknown } | null;
    const key = typeof m?.key === "string" && m.key ? m.key : client.sessionId;
    const pet = this.state.pets.get(key);
    if (!pet || pet.owner !== client.sessionId) return client.send("buildError", { reason: "내 펫만 이름을 지을 수 있어요" });
    pet.name = cleanPetName(m?.name);
  }

  private handleGiveMeal(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver) return;
    const to = (msg as { to?: unknown } | null)?.to;
    // 대상을 안 정하면 가장 가까운 동료
    let target: Player | undefined;
    let targetId = "";
    let best = GIVE_RANGE;
    this.state.players.forEach((p, id) => {
      if (id === client.sessionId || p.dead) return;
      if (typeof to === "string" && to !== id) return;
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d <= best) {
        best = d;
        target = p;
        targetId = id;
      }
    });
    if (!target) return client.send("buildError", { reason: "가까이에 동료가 없어요" });
    const t: Player = target;
    if (this.state.meal <= 0) return client.send("buildError", { reason: "회복식이 없어요" });
    if (t.hp >= t.maxHp && t.hunger >= HUNGER.max - 5) return client.send("buildError", { reason: `${t.name}님은 체력도 배도 가득 찼어요` });
    this.state.meal--;
    t.hunger = Math.min(HUNGER.max, t.hunger + hungerMealFill(this.state.difficulty));
    const healed = Math.min(Math.round(MEAL_HEAL * (1 + (this.runtime.get(targetId)?.levels.hearty ?? 0) * SPECIAL.heartyPerLv)), t.maxHp - t.hp);
    t.hp += healed;
    this.floatAt(t.x, t.y - 30, `🍲 +${healed}`, "#5cff8a", targetId);
    this.floatAt(player.x, player.y - 30, `🍲 → ${t.name}`, "#ffe066", client.sessionId);
    this.clients.find((c) => c.sessionId === targetId)?.send("notice", { text: `${player.name}님이 회복식을 건네줬어요 (+${healed})` });
  }

  /** 13-A: 채팅 — 길이·도배 제한, 글자 정리 후 모두에게 전달 */
  private chatLast = new Map<string, number[]>();
  /** 마지막 반짝이 오라 회복 시각 (게임 시간) */
  private lastAuraAt = 0;
  private handleChat(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    const raw = (msg as { text?: unknown } | null)?.text;
    if (typeof raw !== "string") return;
    // 제어문자 제거, 공백 정리, 최대 80자
    const text = [...raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim()].slice(0, CHAT_MAX).join("");
    if (!text) return;
    // 도배 방지: 5초에 5번까지
    const now = Date.now();
    const log = (this.chatLast.get(client.sessionId) ?? []).filter((t) => now - t < 5000);
    if (log.length >= 5) return client.send("buildError", { reason: "채팅이 너무 빨라요" });
    log.push(now);
    this.chatLast.set(client.sessionId, log);
    this.broadcast("chat", { id: client.sessionId, name: player.name, text, color: player.color });
  }

  /** 테스트용 (DEBUG_COMMANDS=1 일 때만) */
  private handleDebug(client: Client, msg: unknown) {
    const action = (msg as { action?: string } | null)?.action;
    if (action === "monStats") {
      client.send("monStats", { ...this.monsters.stats(), phase: this.state.phase, day: this.state.day });
      return;
    }
    if (action === "boxInfo") {
      // 41단계 테스트: 몬스터 기절·종이 상태 + 내 대시 무적 남은 시간
      const drt = this.runtime.get(client.sessionId);
      client.send("boxInfo", { mons: this.monsters.boxInfo(), dashInvuln: Math.max(0, Math.round((drt?.dashInvulnUntil ?? 0) - this.gameTime)) });
      return;
    }
    if (action === "botInfo") {
      client.send("botInfo", this.bots.debugInfo());
      return;
    }
    if (action === "duel") {
      // { action: "duel", op: "info" | "cool" | "ai" (mode) | "set" (foxHp · bossHp · gauge · time · foxX · bossX · skipIntro) } — 45단계 테스트
      client.send("duelInfo", this.duels.debug(msg as Record<string, unknown>));
      return;
    }
    if (action === "hiddenOpen") {
      // { action: "hiddenOpen", k? } — 39-4단계 테스트: 이 방(판)에서 숨은 친구 해금 (연출 없이) · 41단계 k: "box" = 상자 고양이
      const hk = (msg as { k?: unknown }).k;
      this.debugBits |= HIDDEN_BIT[hk === "box" ? "box" : hk === "admin" ? "admin" : hk === "fox" ? "fox" : "moon"];
      this.state.players.forEach((q) => (q.unlocked |= this.debugBits));
      return;
    }
    if (action === "achAdd") {
      const rt = this.runtime.get(client.sessionId);
      if (!rt) return;
      // { action: "achAdd", stat: "skills"|"kills"|"endlessDays"|"wood"|"stone"|"ore"|"food"|"gatherAll", n } — 55-8단계 테스트: 내 업적 수 더하고 바로 저장
      const m = msg as { stat?: unknown; n?: unknown };
      const n = Math.max(0, Math.min(1e6, Math.floor(Number(m.n) || 0)));
      const st = String(m.stat ?? "");
      if (st === "gatherAll") for (const r of ["wood", "stone", "ore", "food"]) this.achAdd(rt, r, n);
      else this.achAdd(rt, st, n);
      void this.flushAch(client.sessionId, rt);
      return;
    }
    if (action === "stunAll") {
      // { action: "stunAll", ms } — 43-2단계 테스트: 모든 몬스터 잠깐 멈춤 (지목 여러 마리 확인)
      const ms = Math.max(100, Math.min(60000, Number((msg as { ms?: unknown }).ms) || 5000));
      this.monsters.forEachNear(this.mapPx / 2, this.mapPx / 2, this.mapPx, (id) => this.monsters.stun(id, ms, this.gameTime));
      return;
    }
    if (action === "allyMelt") {
      // { action: "allyMelt", id } — 43-2단계 테스트: 우리 편(그림 · 팬) 하나를 바로 돌려보냄
      const aid = (msg as { id?: unknown }).id;
      if (typeof aid === "string") this.monsters.meltAlly(aid, "time");
      return;
    }
    if (action === "allyInfo") {
      // { action: "allyInfo" } — 42단계 테스트: 그림(우리 편 보스) 정보 · 내 상태 비트 · 쿨타임 · 복권
      const drt = this.runtime.get(client.sessionId);
      const dp = this.state.players.get(client.sessionId);
      client.send("allyInfo", {
        allies: this.monsters.allyInfo(),
        paint: dp?.paint ?? 0,
        hat: dp?.hat ?? "",
        skill: Math.max(0, Math.round((drt?.skillReadyAt ?? 0) - this.gameTime)),
        skill2: Math.max(0, Math.round((drt?.skill2ReadyAt ?? 0) - this.gameTime)),
        stats: this.monsters.stats(),
      });
      return;
    }
    if (action === "paintKind") {
      // { action: "paintKind", kind } — 43단계 테스트: 다음 그림 소환 종류 고정 (일반 보스 · 모서리 수호자만)
      const k = String((msg as { kind?: unknown }).kind) as BossKind;
      this.paintForce = PAINT_SUMMON.pool.includes(k) || PAINT_SUMMON.guardians.includes(k) ? k : undefined;
      return;
    }
    if (action === "pooAlways") {
      this.pooAlways = (msg as { on?: unknown }).on !== false;
      return;
    }
    if (action === "skillReset") {
      // { action: "skillReset" } — 43단계 테스트: 내 두 스킬 쿨타임 0
      const srt = this.runtime.get(client.sessionId);
      if (srt) {
        srt.skillReadyAt = 0;
        srt.skill2ReadyAt = 0;
        srt.skill3ReadyAt = 0;
        // 43-2단계: { night: true } 면 이번 밤 1번도 다시
        if ((msg as { night?: unknown }).night === true) srt.skill3NightDay = -1;
        // 48단계: 명화 낙하 쿨타임 · { uses: true } 면 한 판 횟수도
        srt.skill4ReadyAt = 0;
        if ((msg as { uses?: unknown }).uses === true) srt.skill4Used = 0;
      }
      return;
    }
    if (action === "masterInfo") {
      // { action: "masterInfo" } — 48단계 테스트: 명화 낙하 상태
      const mrt = this.runtime.get(client.sessionId);
      client.send("masterInfo", {
        ready: Math.max(0, Math.round((mrt?.skill4ReadyAt ?? 0) - this.gameTime)), used: mrt?.skill4Used ?? 0,
        drops: this.masterDrops.map((d) => ({ x: d.x, y: d.y, in: d.at - this.gameTime, boomed: d.boomed, left: d.until - this.gameTime })),
      });
      return;
    }
    if (action === "hiddenInfo") {
      // { action: "hiddenInfo" } — 43-2단계 테스트: 세 번째 스킬 · 상자 · 티타임 · 지휘 · 봇 · 그림/팬
      const hrt = this.runtime.get(client.sessionId);
      const t = this.gameTime;
      const left = (v?: number) => Math.max(0, Math.round((v ?? 0) - t));
      const players: Record<string, { hp: number; maxHp: number; hunger: number; paint: number; box: number; tea: number; cls: string }> = {};
      this.state.players.forEach((p, id) => {
        const r = this.runtime.get(id);
        players[id] = { hp: p.hp, maxHp: p.maxHp, hunger: Math.round(p.hunger), paint: p.paint, box: left(r?.boxUntil), tea: left(r?.teaUntil), cls: p.cls };
      });
      const bots: { id: string; name: string; role: string; owner: string; hp: number; maxHp: number; x: number; y: number }[] = [];
      this.bots.list.forEach((b, id) => bots.push({ id, name: b.name, role: b.role, owner: b.owner, hp: b.hp, maxHp: b.maxHp, x: b.x, y: b.y }));
      client.send("hiddenInfo", {
        skill3: left(hrt?.skill3ReadyAt), night3: hrt?.skill3NightDay ?? -1, day: this.state.day, phase: this.state.phase,
        players, bots, cmd: this.bots.commandInfo(), allies: this.monsters.allyInfo(),
      });
      return;
    }
    if (action === "foxShot") {
      // { action: "foxShot", x, y, dmg? } — 43-2단계 테스트: (x,y) 쪽으로 몬스터 투사체 하나 (3D라서 확인)
      const m = msg as { x?: unknown; y?: unknown; dmg?: unknown };
      this.monsters.debugShot(Number(m.x) || 0, Number(m.y) || 0, Number(m.dmg) || 5);
      return;
    }
    if (action === "lotteryOdds") {
      // { action: "lotteryOdds", n } — 43-2단계 테스트: 내 직업으로 복권 n장 뽑기 (결과 수만, 실제로 주지는 않음)
      const dp = this.state.players.get(client.sessionId);
      const n = Math.max(1, Math.min(20000, Math.floor(Number((msg as { n?: unknown }).n) || 1000)));
      const counts: Record<string, number> = {};
      for (let i = 0; i < n; i++) {
        const pz = rollLottery(Math.random, dp?.cls === "gentfox" ? FOX_EYE.goodBonus : 0);
        counts[pz.id] = (counts[pz.id] ?? 0) + 1;
      }
      client.send("lotteryOdds", { n, counts });
      return;
    }
    if (action === "foxInfo") {
      // { action: "foxInfo" } — 43단계 테스트: 몬스터 👉 · 멈춤 · 내 신사의 품격 · 봇 품격 · 쿨타임
      const frt = this.runtime.get(client.sessionId);
      const bots: { id: string; grace: number }[] = [];
      this.bots.list.forEach((_b, id) => bots.push({ id, grace: Math.max(0, Math.round((this.bots.graceNow(id)?.until ?? 0) - this.gameTime)) }));
      const graceOf: Record<string, number> = {};
      this.runtime.forEach((r, id) => (graceOf[id] = Math.max(0, Math.round((r.graceUntil ?? 0) - this.gameTime))));
      client.send("foxInfo", {
        mons: this.monsters.foxInfo(), marks: frt?.marks ?? [], grace: graceOf, bots,
        skill: Math.max(0, Math.round((frt?.skillReadyAt ?? 0) - this.gameTime)),
        skill2: Math.max(0, Math.round((frt?.skill2ReadyAt ?? 0) - this.gameTime)),
      });
      return;
    }
    if (action === "inspire") {
      // { action: "inspire", id } — 42단계 테스트: 오늘의 영감 결과 고정 (쿨타임 없이)
      const dp = this.state.players.get(client.sessionId);
      const def = INSPIRE_BY_ID[String((msg as { id?: unknown }).id) as InspireId];
      if (dp && def) this.castInspire(client.sessionId, dp, def);
      return;
    }
    if (action === "zoneInfo") {
      // { action: "zoneInfo", id } — 39-3단계: 보스 구역 · 봇이 때려도 되는지
      client.send("zoneInfo", this.monsters.zoneInfo(String((msg as { id?: unknown }).id ?? "")));
      return;
    }
    if (action === "altar") {
      // { action: "altar", hp?, god?, hit?, aggro? } — 55단계: 제단 체력 · 무적 · 때리기 · 몹이 노리기 끄기 (테스트용)
      const m = msg as { hp?: unknown; god?: unknown; hit?: unknown; aggro?: unknown };
      if (typeof m.god === "boolean") this.altarGod = m.god;
      if (typeof m.aggro === "boolean") this.altarNoAggro = !m.aggro;
      if (Number.isFinite(Number(m.hp))) this.state.run.altarHp = Math.max(0, Math.min(this.state.run.altarMax, Math.floor(Number(m.hp))));
      if (Number.isFinite(Number(m.hit))) this.damageAltar(Number(m.hit));
      return;
    }
    if (action === "bossCast") {
      // { action: "bossCast", id, name } — 55단계: 보스에게 기술을 지금 쓰게 함
      const m = msg as { id?: unknown; name?: unknown };
      client.send("bossCastOk", { ok: this.monsters.debugCast(String(m.id ?? ""), String(m.name ?? "")) });
      return;
    }
    if (action === "bossState") {
      // { action: "bossState", id } — 55단계: 보스 상태 (기술 · 보호막 · 기절)
      client.send("bossState", this.monsters.debugBossInfo(String((msg as { id?: unknown }).id ?? "")));
      return;
    }
    if (action === "targetOf") {
      // { action: "targetOf", ids: [...] } — 55단계: 몬스터가 노리는 대상 id
      const m = msg as { ids?: unknown };
      const ids = Array.isArray(m.ids) ? (m.ids as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 200) : [];
      client.send("targetOf", Object.fromEntries(ids.map((id) => [id, this.monsters.targetOf(id)])));
      return;
    }
    if (action === "lit") {
      // { action: "lit", x, y } — 39단계: 그 자리가 밝은지 (봇이 쓰는 판정 그대로)
      const m = msg as { x?: unknown; y?: unknown };
      client.send("lit", { lit: this.litAt(Number(m.x) || 0, Number(m.y) || 0) });
      return;
    }
    if (action === "bots") {
      // { action: "bots", on: false } — 29단계: 봇 끄기/켜기
      this.bots.enabled = (msg as { on?: unknown }).on !== false;
      return;
    }
    if (action === "botsOwned") {
      // { action: "botsOwned", n } — 29-2단계: 이 사람이 산 봇 수 (테스트용)
      const rt = this.runtime.get(client.sessionId);
      if (rt) rt.bots = this.state.noRebirth ? 0 : Math.max(0, Math.min(BOT_SHOP_MAX, Math.floor(Number((msg as { n?: unknown }).n) || 0)));
      this.bots.syncTeam();
      return;
    }
    if (action === "botUnlock") {
      // { action: "botUnlock", on? } — 29-2단계: 봇 도착 바로 / 되돌리기
      this.bots.unlock((msg as { on?: unknown }).on !== false);
      return;
    }
    if (action === "botGoto") {
      // { action: "botGoto", role, x, y, holdMs? } — 34단계: 봇 하나를 그 자리로 (길찾기 확인)
      const m = msg as { role?: unknown; x?: unknown; y?: unknown; holdMs?: unknown; tp?: unknown };
      this.bots.debugGoto(m.role, Number(m.x) || 0, Number(m.y) || 0, Number(m.holdMs) || 60000, m.tp === true);
      return;
    }
    if (action === "botKill") {
      // { action: "botKill", role?, respawnMs? } — 29단계
      const m = msg as { role?: unknown; respawnMs?: unknown };
      this.bots.debugKill(m.role, m.respawnMs === undefined ? undefined : Number(m.respawnMs) || 0);
      return;
    }
    if (action === "skipPhase") {
      // { action: "skipPhase", ms: 12000 } 이면 지금 단계를 그만큼만 남김 (밤 경고 테스트)
      const ms = Number((msg as { ms?: unknown }).ms);
      this.state.phaseLeft = Number.isFinite(ms) && ms > 0 ? Math.min(ms, this.state.phaseDuration) : TICK_MS;
    }
    else if (action === "safeOff") {
      // 테스트용: 새로 들어옴·부활 무적 바로 끄기
      const rt = this.runtime.get(client.sessionId);
      if (rt) rt.safeUntil = 0;
    } else if (action === "hunger") {
      // 36단계 테스트: { action: "hunger", value: 0 } — 내 배고픔 정하기
      const p = this.state.players.get(client.sessionId);
      if (p) p.hunger = Math.max(0, Math.min(HUNGER.max, Math.round(Number((msg as { value?: unknown }).value) || 0)));
    } else if (action === "god") {
      // 테스트용: 피해 안 받기 켜기/끄기 (suicide 는 그대로 됨) · { on: true/false } 면 그대로 정함 (63단계)
      const rt = this.runtime.get(client.sessionId);
      const on = (msg as { on?: unknown }).on;
      if (rt) rt.god = typeof on === "boolean" ? on : !rt.god;
    } else if (action === "bldGod") {
      // { action: "bldGod", on } — 46단계 측정: 건물이 부서지지 않게 (같은 장면을 오래 재기)
      this.bldGod = (msg as { on?: unknown }).on !== false;
    } else if (action === "perfParts") {
      // { action: "perfParts", reset? } — 46단계: 서버 틱 부분별 시간 (reset 이면 지금부터 다시 셈)
      if ((msg as { reset?: unknown }).reset === true) prof.reset();
      else client.send("perfParts", { ...prof.report(), crowd: this.monsters.crowdStats(), monsters: this.monsters.count, buildings: this.state.buildings.size, bots: this.state.bots.list.size, mem: Math.round(process.memoryUsage().heapUsed / 1048576) });
    } else if (action === "perf") {
      // 최근 200틱(10초) 처리 시간
      const t = this.tickTimes;
      const avg = t.reduce((a, b) => a + b, 0) / Math.max(1, t.length);
      client.send("perf", { avgMs: Math.round(avg * 100) / 100, maxMs: Math.round(Math.max(0, ...t) * 100) / 100, monsters: this.monsters.count, resources: this.state.resources.size });
    } else if (action === "heal") {
      // 테스트용: 체력 가득
      const p = this.state.players.get(client.sessionId);
      if (p && !p.dead) p.hp = p.maxHp;
    } else if (action === "suicide") this.damagePlayer(client.sessionId, 9999, { debug: true });
    else if (action === "rivalInfo") {
      // { action: "rivalInfo" } — 22단계 AI 마을 상태 (테스트)
      client.send("rivalInfo", (this.rivals?.villages ?? []).map((v) => ({
        key: v.key, team: v.team, cx: v.cx, cy: v.cy, mult: v.mult, points: Math.round(v.points), built: v.built, level: v.level,
        loaded: v.loaded, surrendered: v.surrendered, destroyed: v.destroyed.size, ids: v.ids.size,
        residents: this.monsters.countRival(v.team, "res"), raiders: this.monsters.countRival(v.team, "raid"),
        members: this.rivals!.teamInfo(v),
        hallDowns: v.hallDowns, rebuilds: v.rebuilds, quietUntilDay: v.quietUntilDay,
        safe: this.adv ? this.adv.inRivalSafeZone(v.cx, v.cy) : false,
      })));
    } else if (action === "rivalGrow") {
      // { action: "rivalGrow", key?, ms } — 숫자 성장 빨리 감기 (테스트)
      const g = msg as { ms?: unknown; key?: unknown };
      const ms = Math.max(0, Math.min(6 * 3600_000, Number(g.ms) || 0));
      for (const v of this.rivals?.villages ?? []) {
        if (g.key && v.key !== g.key) continue;
        for (let t = 0; t < ms; t += 10_000) this.rivals!.simulate(v, Math.min(10_000, ms - t));
      }
    } else if (action === "thrillInfo" && this.adv) {
      // { action: "thrillInfo" } — 25단계: 매복·사냥꾼·화산 상태 (테스트)
      client.send("thrillInfo", { ...this.adv.thrillInfo(), bags: [...this.state.bags].map(([o, b]) => ({ owner: o, x: b.x, y: b.y, v: b.v })), coins: this.state.coins });
    } else if (action === "moonInfo" && this.moon) {
      // { action: "moonInfo" } — 25단계: 달님 상태 (테스트)
      client.send("moonInfo", this.moon.info());
    } else if (action === "moonSet" && this.moon) {
      // { action: "moonSet", frac } — 달님 체력 비율 (페이즈·엔딩 테스트)
      const f = Number((msg as { frac?: unknown }).frac);
      if (Number.isFinite(f)) this.moon.setFrac(Math.max(0, Math.min(1, f)));
    } else if (action === "moonCast" && this.moon) {
      // { action: "moonCast", skill } — 이 기술을 바로
      const sk = String((msg as { skill?: unknown }).skill) as MoonSkill;
      if (sk in MOON && ["star", "zzz", "pillow", "crescent", "meteor", "beam", "summon", "lullaby", "spiral"].includes(sk)) this.moon.forceCast(sk);
    } else if (action === "moonHold" && this.moon) {
      // { action: "moonHold", on, storm? } — 저절로 기술 쓰기 멈춤 (테스트). storm: true 면 3페이즈 별비만 계속 (피할 길 확인)
      this.moon.hold = (msg as { on?: unknown }).on !== false;
      this.moon.stormOnly = (msg as { storm?: unknown }).storm === true;
    } else if (action === "moonReset" && this.moon) {
      this.moon.reset();
    } else if (action === "thrillNow" && this.adv) {
      // { action: "thrillNow" } — 25단계: 다음 매복·사냥꾼·화산 바로 (테스트)
      this.adv.thrillNow();
    } else if (action === "rivalLoadAll") {
      // { action: "rivalLoadAll", on } — 성능 측정: 6곳 모두 실제로 나타나게 (최악의 경우)
      if (this.rivals) this.rivals.alwaysLoaded = (msg as { on?: unknown }).on !== false || !this.adv;
    } else if (action === "portalInfo") {
      const out: unknown[] = [];
      this.state.portals.forEach((st, owner) => out.push({ owner, name: st.name, bx: st.bx, by: st.by, ox: st.ox, oy: st.oy }));
      client.send("portalInfo", out);
    } else if (action === "outpostInfo") {
      // { action: "outpostInfo" } — 26단계 전초기지 (테스트)
      client.send("outpostInfo", (this.rivals?.villages ?? []).map((v) => ({
        key: v.key, mult: v.mult, built: v.built, planLen: v.plan.length, inMs: Math.round(v.outpostAt - this.gameTime),
        outposts: v.outposts.map((op) => ({ n: op.n, tx: op.tx, ty: op.ty, x: op.x, y: op.y, core: this.rivals!.coreOf(op), loaded: op.loaded, war: op.war, parts: op.ids.size, flag: op.ids.get(0) ?? null })),
      })));
    } else if (action === "outpostGrow") {
      // { action: "outpostGrow", key, n } — 전초기지 n 개 바로 (자리 고르기 그대로)
      const v = this.rivals?.villages.find((q) => q.key === (msg as { key?: unknown }).key);
      const n = Math.max(1, Math.min(20, Number((msg as { n?: unknown }).n) || 1));
      if (v) for (let i = 0; i < n; i++) this.rivals!.buildOutpostNow(v);
    } else if (action === "outpostWarMul") {
      if (this.rivals) this.rivals.warMul = Math.max(1, Math.min(1000, Number((msg as { mul?: unknown }).mul) || 1));
    } else if (action === "outpostPlace") {
      // { action: "outpostPlace", key, tx, ty } — 정한 칸에 전초기지 (싸움 테스트)
      const m = msg as { key?: unknown; tx?: unknown; ty?: unknown };
      const v = this.rivals?.villages.find((q) => q.key === m.key);
      if (v && Number.isInteger(m.tx) && Number.isInteger(m.ty)) {
        const op = (this.rivals as unknown as { makeOutpost(v: RivalVillage, tx: number, ty: number): Outpost }).makeOutpost(v, m.tx as number, m.ty as number);
        this.onOutpostBuilt(v, op);
      }
    } else if (action === "advInfo") {
      // { action: "advInfo" } — 16단계 모험 모드 상태 (측정·테스트)
      const t = this.tickTimes;
      client.send("advInfo", {
        mode: this.state.mode,
        mapTiles: this.mapTiles,
        loadedChunks: this.adv?.loadedChunks ?? 0,
        resources: this.state.resources.size,
        monsters: this.monsters.count,
        explored: this.adv?.exploredCount() ?? 0,
        fogCells: this.adv ? this.adv.fogCols * this.adv.fogCols : 0,
        avgMs: Math.round((t.reduce((a, b) => a + b, 0) / Math.max(1, t.length)) * 100) / 100,
        maxMs: Math.round(Math.max(0, ...t) * 100) / 100,
        rssMb: Math.round(process.memoryUsage().rss / 1048576),
        heapMb: Math.round(process.memoryUsage().heapUsed / 1048576),
        saveBytes: this.adv ? this.packedSaveSize() : 0,
      });
    } else if (action === "saveNow") void this.saveGame("auto");
    else if (action === "hurtBld") {
      // { action: "hurtBld", tx, ty, hp } — 38단계: 건물 체력 정하기 (수리 · 알림 테스트용)
      const m = msg as { tx?: number; ty?: number; hp?: number };
      const e = this.occupancy.get(`${m.tx},${m.ty}`);
      const b = e && this.state.buildings.get(e.id);
      if (b) b.hp = Math.max(1, Math.min(b.maxHp, Math.floor(Number(m.hp) || 1)));
    }
    else if (action === "hitBld") {
      // { action: "hitBld", tx, ty, dmg } — 61단계: 건물에 피해 (보호막 테스트 — 보호막·방어력 거침)
      const m = msg as { tx?: number; ty?: number; dmg?: number };
      const e = this.occupancy.get(`${m.tx},${m.ty}`);
      if (e) this.damageBuilding(e.id, Math.max(1, Math.floor(Number(m.dmg) || 1)));
    }
    else if (action === "coins") {
      // { action: "coins", n } — 18단계: 코인 정하기
      this.state.coins = Math.max(0, Math.floor(Number((msg as { n?: unknown }).n) || 0));
    } else if (action === "dropCoins" && this.adv) {
      // { action: "dropCoins", x, y, v }
      const m = msg as { x?: unknown; y?: unknown; v?: unknown };
      this.dropCoins(Number(m.x) || 0, Number(m.y) || 0, Math.max(1, Number(m.v) || 1));
    } else if (action === "giveItem" && this.adv) {
      // { action: "giveItem", item, n } — 가방에 넣기 (item 은 물건 id 또는 "free:<꾸미기>")
      const m = msg as { item?: unknown; n?: unknown };
      const p = this.state.players.get(client.sessionId);
      if (p && typeof m.item === "string") this.bagAdd(p, m.item, Math.max(1, Number(m.n) || 1));
    } else if (action === "growAll") {
      // 심은 농작물 바로 다 자라게
      for (const id of this.cropGrowMs.keys()) {
        const b = this.state.buildings.get(id);
        if (b && b.crop in CROPS) {
          this.cropGrowMs.set(id, CROPS[b.crop as CropId].growMs);
          b.grow = 100;
        }
      }
    } else if (action === "killRate" && this.adv) {
      // { action: "killRate", x, y, n } — 이 자리에서 n 마리 잡으면 코인이 얼마나 떨어지는지 (드롭 없이 계산만)
      const m = msg as { x?: unknown; y?: unknown; n?: unknown };
      const r = regionIndex(dangerAt(this.adv.geo, Number(m.x) || 0, Number(m.y) || 0));
      let drops = 0;
      let coins = 0;
      for (let i = 0; i < Math.min(5000, Number(m.n) || 100); i++) {
        if (Math.random() >= (COIN.dropChance[r] ?? 0)) continue;
        drops++;
        coins += COIN.dropMin[r] + Math.floor(Math.random() * (COIN.dropMax[r] - COIN.dropMin[r] + 1));
      }
      client.send("killRate", { region: r, drops, coins });
    }
    else if (action === "spawnProbe" && this.adv) {
      // { action: "spawnProbe", x, y, n } — 17단계: 정복한 진지 안전 구역에 몬스터 자리가 잡히는지
      const m = msg as { x?: unknown; y?: unknown; n?: unknown };
      client.send("spawnProbe", this.adv.probeSpawns(Number(m.x) || 0, Number(m.y) || 0, Math.min(2000, Number(m.n) || 200)));
    }
    else if (action === "fogWalk" && this.adv) {
      // { action: "fogWalk", steps: 2000 } — 마을에서 아무렇게나 걸어 다닌 것처럼 안개를 걷어냄 (저장 크기 측정)
      const steps = Math.max(1, Math.min(200000, Number((msg as { steps?: unknown }).steps) || 1000));
      let x = this.adv.geo.villageX;
      let y = this.adv.geo.villageY;
      let a = Math.PI * 1.25;
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < steps; i++) {
        a += (Math.random() - 0.5) * 0.6;
        x = Math.max(200, Math.min(this.mapPx - 200, x + Math.cos(a) * 200));
        y = Math.max(200, Math.min(this.mapPx - 200, y + Math.sin(a) * 200));
        if (x <= 200 || y <= 200 || x >= this.mapPx - 200 || y >= this.mapPx - 200) a += Math.PI / 2;
        pts.push({ x, y });
        if (pts.length >= 200) this.adv.revealAround(pts.splice(0));
      }
      this.adv.revealAround(pts);
    }
    else if (action === "nodeHp") {
      // 50단계 테스트: { action: "nodeHp", id, hp } — 자원 노드 남은 체력 (캐면서 작아지고 금 가는 그림)
      const m = msg as { id?: unknown; hp?: unknown };
      const node = typeof m.id === "string" ? this.state.resources.get(m.id) : undefined;
      const hp = Number(m.hp);
      if (node && node.alive && Number.isInteger(hp) && hp >= 0) {
        const def = RESOURCES[node.kind as ResourceKind];
        node.hp = Math.min(def?.hp ?? hp, hp);
        if (hp === 0) {
          // 다 캠 → 사라지고 부스러기 (기존 방식 그대로)
          node.alive = false;
          this.respawnAt.set(m.id as string, this.gameTime + this.resRespawnMs(node, def?.respawnMs ?? 60_000));
          this.monsters.markDirty();
        }
      }
    }
    else if (action === "nodeAt") {
      // 30단계 테스트: 그 칸 가운데에 자원(나무·돌·광석) 하나 놓기
      const m = msg as Record<string, unknown>;
      const tx = Number(m.tx), ty = Number(m.ty);
      const kind = (typeof m.kind === "string" && m.kind in RESOURCES ? m.kind : "tree") as ResourceKind;
      if (Number.isFinite(tx) && Number.isFinite(ty)) {
        const node = new ResourceNode();
        node.kind = kind;
        node.x = (tx + 0.5) * TILE_SIZE;
        node.y = (ty + 0.5) * TILE_SIZE;
        node.hp = RESOURCES[kind].hp;
        const id = `r${this.nextResourceId++}`;
        this.state.resources.set(id, node);
        const entry: ResourceEntry = { id, node, x: node.x, y: node.y, r: RESOURCES[kind].radius };
        this.resourceEntries.push(entry);
        this.resourceById.set(id, entry);
        this.resourceGrid.insert(entry);
        this.monsters.markDirty();
        client.send("nodeAt", { id });
      }
    } else if (action === "tp") {
      // { action: "tp", x, y } — 순간이동 (테스트: 멀리 있는 칸에 짓기)
      const p = this.state.players.get(client.sessionId);
      const x = Number((msg as { x?: unknown }).x);
      const y = Number((msg as { y?: unknown }).y);
      if (p && Number.isFinite(x) && Number.isFinite(y)) {
        p.x = Math.max(EDGE_MARGIN, Math.min(this.mapPx - EDGE_MARGIN, x));
        p.y = Math.max(EDGE_MARGIN, Math.min(this.mapPx - EDGE_MARGIN, y));
        this.adv?.syncChunksNow();
        this.unstick(p);
      }
    } else if (action === "hurt") {
      // { action: "hurt", amount: 30 } — 보통 피해 (보호막·피해 감소·불굴 적용)
      const amount = Math.max(1, Math.min(254, Math.round(Number((msg as { amount?: unknown }).amount) || 10)));
      this.damagePlayer(client.sessionId, amount);
    }
    else if (action === "kills") {
      const p = this.state.players.get(client.sessionId);
      const n = Number((msg as { n?: unknown }).n);
      if (p && Number.isInteger(n) && n > 0) p.kills += n;
    } else if (action === "spawn") {
      // { action: "spawn", kind: "zombie", dx: 60, dy: 0 } — 내 위치 기준
      const p = this.state.players.get(client.sessionId);
      const m = msg as { kind?: unknown; dx?: unknown; dy?: unknown; elite?: unknown };
      const kind = (typeof m.kind === "string" && m.kind in MONSTERS ? m.kind : "zombie") as MonsterKind;
      const elite = m.elite === true;
      // n 마리를 주면 웨이브처럼 화면 밖 링에 (성능 테스트)
      const n = Math.min(300, Math.max(1, Number((msg as { n?: unknown }).n) || 1));
      // 51단계 측정: { cluster: 반지름 } — n 마리를 내 둘레 한곳에 몰아서
      const cl = Number((msg as { cluster?: unknown }).cluster);
      if (n > 1 && cl > 0 && p) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * cl;
          this.monsters.spawnAt(kind, p.x + (Number(m.dx) || 0) + Math.cos(a) * r, p.y + (Number(m.dy) || 0) + Math.sin(a) * r, elite);
        }
      } else if (n > 1) for (let i = 0; i < n; i++) this.monsters.spawnRandom(kind, elite);
      else if (p && (m as { wild?: unknown }).wild === true) this.monsters.spawnWild(kind, p.x + (Number(m.dx) || 0), p.y + (Number(m.dy) || 0), { hp: 1, dmg: 1 }, elite);
      else if (p) {
        const id = this.monsters.spawnAt(kind, p.x + (Number(m.dx) || 0), p.y + (Number(m.dy) || 0), elite);
        // 43단계 테스트: { zone: 반지름 } — 보스 구역(구역 밖 공격 막기)을 붙여서
        const zr = Number((msg as { zone?: unknown }).zone);
        if (id && zr > 0) this.monsters.debugZone(id, zr);
      }
    } else if (action === "raid") {
      // 대규모 습격을 지금 경고 → 몇 초 뒤 습격 (밤에만)
      if (this.state.phase === "night") this.monsters.raidNow();
    } else if (action === "hurtBuildings") {
      // 모든 건물 체력 절반 (수리 테스트)
      this.state.buildings.forEach((b) => (b.hp = Math.max(1, Math.floor(b.hp / 2))));
    } else if (action === "clearGame") {
      // { action: "clearGame" } — 53단계: 최종 보스를 이긴 것처럼 (무한 생존 테스트)
      this.onFinalKilled(ALTAR.x, ALTAR.y);
    } else if (action === "endlessDay") {
      // { action: "endlessDay", n: 10 } — 53단계: 무한 생존 n일째로 (다음 밤이 그날 밤)
      const n = Number((msg as { n?: unknown }).n);
      if (this.state.endlessFrom > 0 && Number.isInteger(n) && n >= 0 && n < 900) {
        this.state.day = this.state.endlessFrom + n;
        // 54단계: 지금 있는 사람은 n일 동안 있었던 것으로 장부도 맞춤 (테스트용 — 긴 판 흉내)
        const pids: string[] = [];
        this.runtime.forEach((rt) => isPlayerId(rt.pid) && pids.push(rt.pid));
        const diffMul = REBIRTH_SCORE.difficultyMul[this.state.difficulty as GameDifficulty] ?? 1;
        void endlessLedger.debugSetDay(this.runId, n, pids, diffMul, this.state.players.size).then((run) => run && this.sendEndlessBanks(run.people, run.diffMul, run.humans));
      }
    } else if (action === "sky") {
      // 56단계 히든 보스 테스트: { action: "sky", spawn: 1 } · { cast: "sweep" } · { hold: true } · { frac: 0.4 } · { ground: "L", x, y } · { reset: true }
      // 62단계: { dim: true } 와 함께 spawn → 진짜처럼 별빛 무대로 · { win: true } 바로 이기기
      const o = msg as { spawn?: unknown; cast?: unknown; hold?: unknown; frac?: unknown; ground?: unknown; x?: unknown; y?: unknown; reset?: unknown; quick?: unknown; dust?: unknown; carry?: unknown; dim?: unknown; win?: unknown };
      if (o.reset === true) {
        this.sky.reset();
        if (this.dim) {
          this.dimRestore(this.dim, true);
          this.broadcast("skyDim", { stage: 0, win: false });
        }
      }
      if (typeof o.spawn === "number" && o.spawn >= 1 && o.spawn < 100 && !this.adv) {
        this.skyDone = Math.max(this.skyDone, Math.floor(o.spawn));
        if (o.dim === true) this.enterDim(Math.floor(o.spawn), { quick: o.quick === true });
        else {
          // 무대 소용돌이 중이면 먼저 마을로 (옛 테스트: 마을에서 바로 부르기)
          if (this.dim) {
            this.dimRestore(this.dim, true);
            this.broadcast("skyDim", { stage: 0, win: false });
          }
          this.sky.spawn(Math.floor(o.spawn), { quick: o.quick === true });
        }
      }
      if (o.win === true) this.sky.forceWin();
      if (typeof o.hold === "boolean") this.sky.hold = o.hold;
      if (typeof o.frac === "number" && Number.isFinite(o.frac)) this.sky.setFrac(o.frac);
      if (typeof o.cast === "string" && ["paws", "breath", "x", "meteor", "roar"].includes(o.cast)) this.sky.forceCast(o.cast as SkyPattern | "x");
      if ((o.ground === "L" || o.ground === "R") && typeof o.x === "number" && typeof o.y === "number") this.sky.debugGround(o.ground, o.x, o.y);
      // 60단계 테스트: 별가루 놓기 (dust: [x, y]) · 든 별가루 (carry)
      if (Array.isArray(o.dust) && typeof o.dust[0] === "number" && typeof o.dust[1] === "number") this.sky.addDust(o.dust[0], o.dust[1]);
      if (typeof o.carry === "number") {
        const me = this.state.players.get(client.sessionId);
        if (me) me.starDust = Math.max(0, Math.min(SKY.dust.carryMax, Math.floor(o.carry)));
      }
      client.send("skyInfo", this.sky.info());
    } else if (action === "setDay") {
      // { action: "setDay", day: 5 } — 보스 테스트 (다음 밤이 그날 밤)
      const day = Number((msg as { day?: unknown }).day);
      if (Number.isInteger(day) && day > 0 && day < 1000) this.state.day = day;
    } else if (action === "pet") {
      // { action: "pet", kind: "pet_jelly" } — 펫 바로 받기 (없애려면 kind 없이)
      const kind = (msg as { kind?: unknown }).kind;
      const p = this.state.players.get(client.sessionId);
      this.pets.remove(client.sessionId);
      if (p && isPetKind(kind)) this.pets.add(client.sessionId, kind, p.x - PET.followDist, p.y, Number((msg as { xp?: unknown }).xp) || 0);
    } else if (action === "petXp") {
      // { action: "petXp", n: 50 } — 데리고 다니는 펫 경험치 (19단계)
      this.pets.gainXp(client.sessionId, Math.max(0, Number((msg as { n?: unknown }).n) || 0));
    } else if (action === "petMoodTick") {
      // { action: "petMoodTick", sec: 600 } — 펫 기분이 sec 초 흐른 것처럼 (19단계)
      this.pets.advanceMood(Math.max(0, Math.min(36000, Number((msg as { sec?: unknown }).sec) || 0)) * 1000);
    } else if (action === "petMood") {
      // { action: "petMood", n: 30, key? } — 펫 기분 정하기 (19단계)
      const m = msg as { n?: unknown; key?: unknown };
      const pet = this.state.pets.get(typeof m.key === "string" ? m.key : client.sessionId);
      if (pet) pet.mood = Math.max(0, Math.min(100, Number(m.n) || 0));
    } else if (action === "meal") {
      // { action: "meal", n: 5 } — 회복식 (15단계 길들이기 테스트)
      this.state.meal = Math.max(0, Math.min(999, Number((msg as { n?: unknown }).n) || 5));
    } else if (action === "petClear") {
      // { action: "petClear" } — 내 펫 모두 없애기 (20단계 길들이기 테스트)
      this.pets.remove(client.sessionId);
    } else if (action === "weaken") {
      // { action: "weaken" } — 모든 몬스터 체력 30% (19단계 길들이기 테스트)
      this.state.monsters.forEach((m) => (m.hp = Math.max(1, Math.floor(m.maxHp * 0.3))));
    } else if (action === "tameChance") {
      // { action: "tameChance", chance: 1 } — 길들이기 확률 (테스트)
      const c = Number((msg as { chance?: unknown }).chance);
      if (Number.isFinite(c)) {
        const v = Math.max(0, Math.min(1, c));
        Object.assign(PET, { chance: v, chanceMax: v, cookieChance: v, cookieChanceMax: v });
      }
    } else if (action === "bossInfo") {
      // 끝판왕 피해량 확인 (14단계 테스트)
      client.send("bossInfo", this.monsters.bossDamageInfo());
    } else if (action === "xp") {
      // { action: "xp", n: 100 } — 경험치 (14단계 레벨업 테스트)
      this.addXp(client.sessionId, Math.max(1, Math.min(100000, Number((msg as { n?: unknown }).n) || 10)));
    } else if (action === "setPerk") {
      // { action: "setPerk", id: "dash_more", n: 2 } — 능력 단계를 바로 정하기 (테스트용)
      const p = this.state.players.get(client.sessionId);
      const rt = this.runtime.get(client.sessionId);
      const id = (msg as { id?: unknown }).id;
      if (p && rt && isPerkId(id)) {
        const i = PERK_IDS.indexOf(id);
        while (p.perks.length <= i) p.perks.push(0);
        p.perks[i] = Math.max(0, Math.min(PERKS[id].maxStacks, Number((msg as { n?: unknown }).n) || 0));
        rt.perk = perkStats(Array.from(p.perks));
      }
    } else if (action === "perk") {
      // 능력 선택 하나 더 받기
      const p = this.state.players.get(client.sessionId);
      if (p) this.offerPerks(p, Math.max(1, Math.min(20, Number((msg as { n?: unknown }).n) || 1)));
    } else if (action === "gearGive") {
      // { action: "gearGive", r: 0~4, base?, n?, drop?: true } — 27단계: 장비 바로 가방에 (drop 이면 내 발 옆에 떨어뜨림)
      // 69단계: e = 강화 (+0~+5) · mid = 능력치 가운데 값 고정 (밸런스 측정용, 같은 장비로 비교)
      const g = msg as { r?: unknown; base?: unknown; n?: unknown; drop?: unknown; dx?: unknown; dy?: unknown; fx?: unknown; e?: unknown; mid?: unknown };
      const r = Math.max(0, Math.min(4, Number(g.r) | 0)) as Rarity;
      const n = Math.max(1, Math.min(30, Number(g.n) || 1));
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      for (let i = 0; i < n; i++) {
        if (g.drop) this.gear.drop(client.sessionId, p.x + (Number(g.dx) || 0), p.y + (Number(g.dy) || 0), r, p.cls);
        else {
          const it = makeGear(this.gear.newId(), r, { base: (GEAR_BASES as string[]).includes(String(g.base)) ? (g.base as GearBase) : undefined, favorCls: p.cls, rnd: g.mid ? () => 0.5 : undefined });
          const e = Math.max(0, Math.min(ENHANCE.max, Number(g.e) | 0));
          if (e) it.e = e;
          if (it.fx && typeof g.fx === "string" && (LEGEND_FX as string[]).includes(g.fx)) it.fx = g.fx as LegendFx;
          if (!this.gear.bagFull(client.sessionId)) this.gear.of(client.sessionId).bag.unshift(it);
        }
      }
      this.gear.changed(client.sessionId);
    } else if (action === "gearLuck") {
      // { action: "gearLuck", mul } — 장비 떨어질 확률 배율 (테스트)
      this.gearLuck = Math.max(0, Number((msg as { mul?: unknown }).mul) || 1);
    } else if (action === "gearInfo") {
      // { action: "gearInfo" } — 내 장비 · 합계 · 떨어진 것
      const o = this.gear.of(client.sessionId);
      const rt = this.runtime.get(client.sessionId);
      const p = this.state.players.get(client.sessionId);
      client.send("gearInfo", { eq: o.eq, bag: o.bag, totals: rt?.gear, drops: this.gear.dropsOf(client.sessionId).map((d) => ({ id: d.id, x: Math.round(d.x), y: Math.round(d.y), r: d.item.r })), maxHp: p?.maxHp, gear: p?.gear, coins: this.state.coins, costMul: p && rt ? this.costMul(p, rt) : 1 });
    } else if (action === "eventInfo") {
      // { action: "eventInfo" } — 26단계: 필드 이벤트 상태 (테스트)
      client.send("eventInfo", { ...this.fieldEvents.info(), combo: this.combos.get(client.sessionId) ?? null });
    } else if (action === "eventNow") {
      // { action: "eventNow", type: "swarm"|"meteor"|"mystery"|"loot", loot?, dx?, dy?, roll? } — 이 자리(+dx,dy)에서 바로
      //   55단계: mystery 의 roll = "mobs"|"res"|"jackpot" 이면 다음 상자 결과를 정함
      const p = this.state.players.get(client.sessionId);
      const m = msg as { type?: unknown; loot?: unknown; dx?: unknown; dy?: unknown };
      if (p) {
        const x = p.x + (Number(m.dx) || 0);
        const y = p.y + (Number(m.dy) || 0);
        if (m.type === "swarm") this.fieldEvents.startSwarm({ x, y });
        else if (m.type === "meteor") this.fieldEvents.startMeteor({ x: p.x, y: p.y });
        else if (m.type === "mystery") {
          const roll = (msg as { roll?: unknown }).roll;
          if (roll === "mobs" || roll === "res" || roll === "jackpot") this.fieldEvents.forceRoll = roll;
          this.fieldEvents.addMystery(x, y);
        }
        else if (m.type === "loot") this.fieldEvents.debugLoot((typeof m.loot === "string" && m.loot in LOOT.kinds ? m.loot : "swarm") as LootKind, x, y);
      }
    } else if (action === "eventHurry") {
      // { action: "eventHurry", id, ms } — 몰이·별똥별 시간을 앞당김
      const m = msg as { id?: unknown; ms?: unknown };
      if (typeof m.id === "string") this.fieldEvents.hurry(m.id, Math.max(0, Number(m.ms) || 0));
    } else if (action === "affix") {
      // { action: "affix", kind, keys: "fast,explode", dx?, dy? } — 26단계: 특성 정예 하나 (테스트)
      const p = this.state.players.get(client.sessionId);
      const m = msg as { kind?: unknown; keys?: unknown; dx?: unknown; dy?: unknown };
      const kind = (typeof m.kind === "string" && m.kind in MONSTERS ? m.kind : "zombie") as MonsterKind;
      if (p) {
        const id = this.monsters.spawnAt(kind, p.x + (Number(m.dx) || 120), p.y + (Number(m.dy) || 0), true);
        this.monsters.setAffixes(id, parseAffixes(String(m.keys ?? "")));
        client.send("affixSpawned", { id, keys: this.monsters.affixesOf(id) });
      }
    } else if (action === "nuke") {
      // { action: "nuke", amount: 500 } — 모든 몬스터에게 피해 (보스 처치 테스트). 둥지 몬스터는 nest: true 일 때만
      const amount = Math.max(1, Number((msg as { amount?: unknown }).amount) || 99999);
      const nest = (msg as { nest?: unknown }).nest;
      const ids: string[] = [];
      this.monsters.forEachNear(this.mapPx / 2, this.mapPx / 2, this.mapPx, (id) => {
        const home = this.state.monsters.get(id)?.nest ?? -1;
        if (nest === true ? home >= 0 : typeof nest === "number" ? home === nest : home < 0) ids.push(id);
      });
      // 62단계: 별빛 무대(맵 밖)에 있는 몬스터도
      const ar = this.world.arena;
      if (ar) this.monsters.forEachNear(ar.x, ar.y, ar.r + 600, (id) => void (!ids.includes(id) && ids.push(id)));
      // id 를 주면 그 몬스터만 (15단계 길들이기 테스트)
      const only = (msg as { id?: unknown }).id;
      if (typeof only === "string" && !ids.includes(only) && this.state.monsters.has(only)) ids.push(only);
      // 39-3단계: by 를 주면 그 공격자(봇 id · 건물 id · 플레이어)로 때림 → 보스 구역 검사. 안 주면 구역 검사 없이
      const by = (msg as { by?: unknown }).by;
      this.monsters.zoneBypass = typeof by !== "string";
      // 62단계: by 없이 때리면 수호자 기믹(화로 보호막 · 등껍질 등)도 무시 (옛 처치 테스트)
      this.monsters.gimBypass = typeof by !== "string";
      for (const id of ids) if (typeof only !== "string" || id === only) this.monsters.damage(id, amount, typeof by === "string" ? by : client.sessionId, 0, 0);
      this.monsters.zoneBypass = false;
      this.monsters.gimBypass = false;
    } else if (action === "cores") {
      // { action: "cores", n: 4 } — 수호자의 핵 (끝판왕 소환 테스트)
      const n = Number((msg as { n?: unknown }).n);
      if (Number.isInteger(n) && n >= 0 && n <= 4) this.state.cores = n;
    } else if (action === "finishBuilds") {
      this.structures.finishAll();
    } else if (action === "putBuilding") {
      // 33단계: { action: "putBuilding", kind: "storage", tx, ty } — 다 지어진 건물 바로 놓기 (빈칸일 때만)
      // 58단계 테스트: merged — 예전 저장처럼 합친 단계를 붙여 놓기 (합칠 수 없는 종류도)
      const m = msg as { kind?: unknown; tx?: unknown; ty?: unknown; merged?: unknown };
      const tx = Number(m.tx);
      const ty = Number(m.ty);
      if (!isBuildingKind(m.kind) || !Number.isInteger(tx) || !Number.isInteger(ty)) return;
      const tiles = buildingTiles(m.kind, tx, ty);
      if (tiles.some((t) => this.occupancy.has(`${t.tx},${t.ty}`))) return;
      const building = new Building();
      building.kind = m.kind;
      building.tx = tx;
      building.ty = ty;
      building.maxHp = BUILDINGS[m.kind].maxHp;
      building.hp = building.maxHp;
      building.owner = client.sessionId;
      if (Number.isInteger(m.merged)) building.merged = Math.max(0, Math.min(MERGE.maxTier, m.merged as number));
      const id = `b${this.nextBuildingId++}`;
      this.structures.add(id, building, 1, true);
      this.state.buildings.set(id, building);
      for (const t of tiles) this.occupancy.set(`${t.tx},${t.ty}`, { id, kind: m.kind });
      this.monsters.markDirty();
      client.send("putBuilding", { id });
    } else if (action === "give") {
      // { action: "give", res: { iron: 10 } } — 보관 한도 무시 (음수면 덜어냄, 0 아래로는 안 감)
      const res = (msg as { res?: Record<string, unknown> }).res ?? {};
      for (const id of RESOURCE_TYPE_IDS) {
        const v = Number(res[id]);
        if (Number.isInteger(v) && v !== 0) this.state[id] = Math.max(0, this.state[id] + v);
      }
    }
  }

  /** 환생 화면에서 능력치를 바꿨을 때. 게임 오버 중이면 바로, 판 도중이면 다음 판부터 적용 */
  private handleSetStats(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    if (!player || !rt) return;
    // 37단계: 산 봇 수 — 바로 반영 (0.25초 뒤 팀 봇 수를 다시 맞춤). 예전엔 접속할 때 값만 써서 게임 중에 산 봇이 안 나왔음
    const nb = Number((msg as { bots?: unknown } | null)?.bots);
    if (Number.isFinite(nb) && !this.state.noRebirth) rt.bots = Math.max(0, Math.min(BOT_SHOP_MAX, Math.floor(nb)));
    const checked = validateLevels((msg as { levels?: unknown } | null)?.levels);
    if (!checked.ok) return client.send("statsRejected", { reason: checked.reason });
    if (this.state.gameOver) {
      rt.pending = undefined;
      this.applyLevels(player, rt, checked.levels);
    } else {
      rt.pending = checked.levels;
    }
  }

  /** 21단계: 게임이 끝난 화면에서 다음 판 난이도 고르기 (생존 모드, 누구나) */
  private handleNextDifficulty(client: Client, msg: unknown) {
    const d = (msg as { d?: unknown } | null)?.d;
    if (this.adv || !this.state.gameOver || !isGameDifficulty(d) || !this.state.players.has(client.sessionId)) return;
    this.state.nextDifficulty = d;
  }

  /** 끝난 화면 [다시 시작] (예전 "바로 시작" 메시지) — 55단계: 방장만, 누르면 바로 새 판 */
  private handleReady(client: Client) {
    this.handleOverChoice(client, { go: "restart" });
  }

  /** 70단계: 게임 속도 ×1 · ×2 · ×3 — 혼자면 누구나, 여럿이면 방장만 */
  private handleGameSpeed(client: Client, msg: unknown) {
    const x = Number((msg as { x?: unknown } | null)?.x);
    const err = (reason: string) => client.send("gameSpeedError", { reason });
    if (!gameSpeedOk(x)) return err(`게임 속도는 ×1 ~ ×${GAME_SPEED.max} 까지예요`);
    if (this.state.players.size > 1 && client.sessionId !== this.hostSid()) return err("여럿이 할 때는 방장만 게임 속도를 바꿀 수 있어요");
    this.setGameSpeed(x, this.state.players.get(client.sessionId)?.name ?? "");
  }

  private setGameSpeed(x: number, by: string) {
    if (this.state.run.speed === x) return;
    this.state.run.speed = x;
    this.broadcast("gameSpeed", { x, by });
  }

  /** 55단계: 방장은 언제든 강퇴 — 그 사람은 이 판에 다시 못 들어옴 */
  private handleKick(client: Client, msg: unknown) {
    if (client.sessionId !== this.hostSid()) return;
    const id = (msg as { id?: unknown } | null)?.id;
    if (typeof id !== "string" || id === client.sessionId) return;
    this.kickPlayer(id, this.state.players.get(client.sessionId)?.name ?? "", "host");
  }

  // ───────────────────────── 68단계: 한 사람은 한 곳에서만 ─────────────────────────

  /** 이 사람 id 로 접속해 있는 곳 (모든 방) */
  static sessionsOf(pid: string): { room: GameRoom; sid: string }[] {
    const out: { room: GameRoom; sid: string }[] = [];
    for (const room of GameRoom.live) for (const [sid, rt] of room.runtime) if (rt.pid === pid) out.push({ room, sid });
    return out;
  }

  /** 먼저 접속한 쪽을 "다른 곳에서 접속" 으로 내보내고 다 나갈 때까지 기다림 (못 내보내면 false) */
  static async takeOver(pid: string): Promise<boolean> {
    const old = GameRoom.sessionsOf(pid);
    if (!old.length) return true;
    for (const { room, sid } of old) room.kickElsewhere(sid);
    for (let waited = 0; waited < ELSEWHERE_WAIT_MS; waited += 50) {
      await new Promise((r) => setTimeout(r, 50));
      if (!GameRoom.sessionsOf(pid).length) return true;
    }
    return false;
  }

  /** 다른 곳에서 같은 사람이 들어와서 끊음 (판은 이어하기로 남음: onLeave 가 진행을 기억) */
  kickElsewhere(sid: string) {
    const target = this.clients.find((c) => c.sessionId === sid);
    if (!target) {
      // 연결은 이미 없는데 남아 있으면 정리 (이어하기 기억은 onLeave 그대로)
      if (this.runtime.has(sid)) this.onLeave({ sessionId: sid } as Client);
      return;
    }
    if (this.elsewhereSids.has(sid)) return;
    this.elsewhereSids.add(sid);
    target.send("elsewhere", {});
    console.log(`[room ${this.roomId}] ${sid} replaced (same player joined elsewhere)`);
    // 알림을 받을 틈을 조금 두고 끊음
    setTimeout(() => target.leave(4409), 150);
  }
  private elsewhereSids = new Set<string>();

  /** 강퇴 (방장 · 55-12단계 운영자) — 같은 사람 id 는 이 판에 다시 못 들어옴 */
  private kickPlayer(id: string, by: string, who: "host" | "admin"): boolean {
    const target = this.clients.find((c) => c.sessionId === id);
    const p = this.state.players.get(id);
    const rt = this.runtime.get(id);
    if (!target || !p) return false;
    if (rt && isPlayerId(rt.pid)) this.kicked.add(rt.pid);
    target.send("kicked", { by, admin: who === "admin" || undefined });
    this.broadcast("playerKicked", { name: p.name, by, admin: who === "admin" || undefined }, { except: target });
    console.log(`[room ${this.roomId}] ${id} kicked by ${who}`);
    // 알림을 받을 틈을 조금 두고 끊음
    this.clock.setTimeout(() => target.leave(4403), 300);
    return true;
  }

  // ───────────────────────── 55-12단계: 운영자 모드 ─────────────────────────

  private adminTryKeys(client: Client): string[] {
    const rt = this.runtime.get(client.sessionId);
    const ip = (client.auth as { ip?: string } | undefined)?.ip ?? "";
    return [`sid:${client.sessionId}`, ...(rt && isPlayerId(rt.pid) ? [`pid:${rt.pid}`] : []), ...(ip ? [`ip:${ip}`] : [])];
  }

  /** 운영자 시험용: (x, y) 둘레 가장 가까운 빈칸에 다 지은 건물 바로 놓기 → 건물 id (빈칸 없으면 null) */
  private adminPutBuilding(kind: BuildingKind, x: number, y: number, owner: string, rt: PlayerRuntime, instant = true): string | null {
    const cx = Math.floor(x / TILE_SIZE);
    const cy = Math.floor(y / TILE_SIZE);
    let spot: { tx: number; ty: number } | null = null;
    for (let r = 0; r <= 4 && !spot; r++) {
      for (let dy = -r; dy <= r && !spot; dy++) {
        for (let dx = -r; dx <= r && !spot; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = cx + dx;
          const ty = cy + dy;
          const ar = this.world.arena;
          if (ar) {
            // 62단계: 별빛 무대 위 (맵 밖 좌표) — 무대 원 안만
            if (Math.hypot((tx + 0.5) * TILE_SIZE - ar.x, (ty + 0.5) * TILE_SIZE - ar.y) > ar.r - TILE_SIZE) continue;
          } else if (tx < 0 || ty < 0 || tx >= this.mapTiles || ty >= this.mapTiles) continue;
          if (this.occupancy.has(`${tx},${ty}`) || isAltarTile(tx, ty)) continue;
          if ([...this.state.players.values()].some((p) => !p.dead && circleIntersectsTile(p.x, p.y, PLAYER_RADIUS, tx, ty))) continue;
          spot = { tx, ty };
        }
      }
    }
    if (!spot) return null;
    this.clearResourcesAt(spot.tx, spot.ty, owner, rt, 1);
    const building = new Building();
    building.kind = kind;
    building.tx = spot.tx;
    building.ty = spot.ty;
    building.maxHp = BUILDINGS[kind].maxHp;
    building.hp = building.maxHp;
    building.owner = owner;
    const id = `b${this.nextBuildingId++}`;
    this.structures.add(id, building, 1, instant);
    this.state.buildings.set(id, building);
    this.occupancy.set(`${spot.tx},${spot.ty}`, { id, kind });
    this.monsters.markDirty();
    return id;
  }

  private handleAdminLogin(client: Client, msg: unknown) {
    if (!adminEnabled()) return client.send("adminResult", { op: "login", ok: false, reason: "운영자 모드가 꺼져 있어요" });
    const keys = this.adminTryKeys(client);
    if (!adminTryOk(keys)) {
      return client.send("adminResult", { op: "login", ok: false, reason: `잠시 뒤에 다시 해 주세요 (1분에 ${ADMIN_TRY.max}번까지 · ${adminWaitSec(keys)}초)` });
    }
    // 암호·입력한 글자는 절대 로그에 남기지 않음
    if (!adminKeyMatches((msg as { key?: unknown } | null)?.key)) {
      console.log(`[room ${this.roomId}] admin login failed (${client.sessionId})`);
      return client.send("adminResult", { op: "login", ok: false, reason: "암호가 맞지 않아요" });
    }
    this.adminSids.add(client.sessionId);
    console.log(`[room ${this.roomId}] admin login ok (${client.sessionId})`);
    // 59-1단계: 12시간 토큰 (화면이 브라우저에 저장 → 새 판·이어하기·다른 방에서 자동 확인)
    const t = makeAdminToken();
    client.send("adminResult", { op: "login", ok: true, token: t.token, exp: t.exp });
  }

  /** 59-1단계: 토큰으로 자동 확인 (서버가 서명·시간을 다시 확인 · 토큰 글자는 로그에 안 남김) */
  private handleAdminToken(client: Client, msg: unknown) {
    const exp = adminEnabled() ? adminTokenExp((msg as { token?: unknown } | null)?.token) : 0;
    if (!exp) return client.send("adminResult", { op: "token", ok: false, reason: adminEnabled() ? "운영자 확인이 끝났어요 (다시 암호를 넣어 주세요)" : "운영자 모드가 꺼져 있어요" });
    this.adminSids.add(client.sessionId);
    console.log(`[room ${this.roomId}] admin token ok (${client.sessionId})`);
    client.send("adminResult", { op: "token", ok: true, exp });
  }

  /** 운영자 기능을 쓴 판: 환생 점수·업적·기록 없음 (공지·방 목록·플레이어 목록·서버 상태는 예외) */
  private adminTouch() {
    if (this.state.adminUsed) return;
    this.state.adminUsed = true;
    this.flushAllAch();
    console.log(`[room ${this.roomId}] admin used — no rebirth points / achievements / records for this run`);
  }

  private handleAdmin(client: Client, msg: unknown) {
    // 명령마다 서버가 다시 확인
    if (!adminEnabled() || !this.adminSids.has(client.sessionId)) return client.send("adminResult", { op: "denied", ok: false, reason: "운영자 확인이 필요해요" });
    const m = (msg ?? {}) as Record<string, unknown>;
    const op = typeof m.op === "string" ? m.op : "";
    const done = (text: string, extra: Record<string, unknown> = {}) => client.send("adminResult", { op, ok: true, text, ...extra });
    const fail = (reason: string) => client.send("adminResult", { op, ok: false, reason });
    const playing = !this.state.gameOver;
    switch (op) {
      // ── 읽기만 (판에 손대지 않음) ──
      case "players":
        return done("플레이어 목록", {
          players: [...this.state.players.entries()].map(([id, p]) => ({ id, name: p.name, cls: p.cls, lv: p.lv, dead: p.dead, god: !!this.runtime.get(id)?.god, me: id === client.sessionId })),
        });
      case "rooms":
        return done("지금 열린 방", {
          rooms: [...GameRoom.live].map((r) => ({
            code: r.roomId, n: r.clients.length, max: r.maxClients, day: r.state.day, phase: r.state.phase, diff: r.state.difficulty,
            mode: r.adv ? "adventure" : "survival", endless: r.state.endlessFrom > 0 ? endlessDay(r.state.day, r.state.endlessFrom) : 0,
            admin: r.state.adminUsed, mons: r.monsters.count, tick: r.avgTickMs(),
          })),
        });
      case "stats": {
        const t = this.tickTimes;
        return done("서버 상태", {
          stats: {
            tickAvg: this.avgTickMs(), tickMax: t.length ? Math.round(Math.max(...t) * 10) / 10 : 0, mons: this.monsters.count,
            rooms: GameRoom.live.size, people: [...GameRoom.live].reduce((a, r) => a + r.clients.length, 0), mem: Math.round(process.memoryUsage().heapUsed / 1048576),
          },
        });
      }
      case "elsewhere": {
        // 68단계 [나]: 한 사람 한 곳 시험 — 내 사람 id 로 접속해 있는 곳 수를 보여 주고, 나를 "다른 곳에서 접속" 으로 끊어 봄
        //   (판에는 손대지 않음 · 진행은 이어하기로 남음 → 다시 들어오면 그대로)
        const pid = this.runtime.get(client.sessionId)?.pid ?? "";
        const n = isPlayerId(pid) ? GameRoom.sessionsOf(pid).length : 1;
        if (m.go === true) setTimeout(() => this.kickElsewhere(client.sessionId), 600);
        return done(`내 사람 id 로 접속한 곳: ${n}곳`, { n });
      }
      case "partyInfo": {
        // 63단계 [몹]: 인원별 세기 표 (읽기만) — 지금 인원 · 난이도도 같이
        const g = difficultyOf(this.state.difficulty);
        return done(`지금 ${Math.max(1, this.state.players.size)}명 · ${g.icon} ${g.name} (표는 보통 기준, 난이도 배율은 따로 곱해요)`, { party: partyTable(), n: Math.max(1, this.state.players.size) });
      }
      case "ach": {
        // 59-2단계 [기록]: 내 업적(숨은 친구) 진행도 — 읽기만
        const rt = this.runtime.get(client.sessionId);
        if (!rt || !isPlayerId(rt.pid)) return fail("기록을 찾을 수 없어요");
        void endlessLedger.getAch(rt.pid).then((st) =>
          done("업적 진행도", { ach: HIDDEN_ACH_ORDER.map((k) => ({ k, name: classOf(HIDDEN_OF[k]).name, icon: classOf(HIDDEN_OF[k]).icon, have: st.unlocked.includes(k), ...achProgress(k, st) })) }),
          () => fail("기록 저장소에 연결할 수 없어요"));
        return;
      }
      case "code": {
        // 59-2단계 [기록]: 이어받기 코드 확인 — 코드는 해시로만 있어서 글자는 볼 수 없음 (있나 · 넣은 코드가 누구 것인가)
        const rt = this.runtime.get(client.sessionId);
        const typed = typeof m.code === "string" ? m.code.trim() : "";
        if (!typed) {
          if (!rt || !isPlayerId(rt.pid)) return fail("기록을 찾을 수 없어요");
          void transferCodes.has(rt.pid).then((has) => done(has ? "내 이어받기 코드가 있어요 (글자는 처음 만들 때만 보여요)" : "아직 이어받기 코드를 만들지 않았어요", { code: { has } }), () => fail("저장소에 연결할 수 없어요"));
          return;
        }
        void transferCodes.resolve(typed).then((pid) => {
          if (!pid) return fail("맞는 코드가 없어요 (새로 만든 코드인지 확인해 주세요)");
          const who = [...this.runtime.entries()].find(([, r]) => r.pid === pid)?.[0];
          const name = who ? this.state.players.get(who)?.name : undefined;
          done(pid === rt?.pid ? "내 코드가 맞아요" : name ? `${name} 님의 코드예요` : "다른 사람의 코드예요 (이 방에 없음)", { code: { ok: true, mine: pid === rt?.pid, name } });
        }, () => fail("저장소에 연결할 수 없어요"));
        return;
      }
      case "notice": {
        const text = cleanNotice(m.text);
        if (!text) return fail("공지 글을 써 주세요");
        for (const r of GameRoom.live) r.broadcast("adminNotice", { text });
        console.log(`[room ${this.roomId}] admin notice sent to ${GameRoom.live.size} room(s)`);
        return done(`공지를 ${GameRoom.live.size}개 방에 보냈어요`);
      }
    }
    // ── 판에 손대는 명령 (운영자 사용 표시) ──
    switch (op) {
      case "winFinal":
        if (this.adv) return fail("생존 모드에서만 돼요");
        if (!playing || this.state.victory) return fail("지금은 할 수 없어요");
        this.adminTouch();
        this.onFinalKilled(ALTAR.x, ALTAR.y);
        return done("최종 보스를 이긴 것으로 했어요");
      case "endless": {
        const n = Number(m.n) === 10 ? 10 : 1;
        if (this.state.endlessFrom <= 0 || !playing) return fail("무한 생존 중에만 돼요");
        this.adminTouch();
        this.state.day = Math.min(999, this.state.day + n);
        return done(`무한 +${n}일 (무한 ${endlessDay(this.state.day, this.state.endlessFrom)}일째)`);
      }
      case "gotoDay": {
        const n = Number(m.n);
        if (!Number.isInteger(n) || n < 1 || n > 999) return fail("1~999 사이 날짜를 써 주세요");
        if (!playing) return fail("지금은 할 수 없어요");
        if (this.state.endlessFrom > 0 && n < this.state.endlessFrom) return fail(`무한 생존 중에는 ${this.state.endlessFrom}일보다 앞으로 못 가요`);
        this.adminTouch();
        this.state.day = n;
        return done(`${n}일째로 갔어요 (다음 밤이 그날 밤)`);
      }
      case "phase":
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        this.state.phaseLeft = TICK_MS;
        return done(this.state.phase === "day" ? "곧 밤이 돼요" : "곧 낮이 돼요");
      case "fillRes":
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        for (const id of RESOURCE_TYPE_IDS) this.state[id] = Math.max(this.state[id], this.state.storageCap);
        return done("자원을 가득 채웠어요");
      case "killAll": {
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        const ids: string[] = [];
        this.monsters.forEachNear(this.mapPx / 2, this.mapPx / 2, this.mapPx * 2, (id) => ids.push(id));
        this.monsters.zoneBypass = true;
        this.monsters.gimBypass = true;
        // 59-2단계: 최종 보스는 조용히 지움 (쓰러뜨리면 판이 이긴 것으로 끝나 버림)
        for (const id of ids) {
          if (this.monsters.info(id)?.kind === "overlord") this.monsters.removeOne(id);
          else if (!this.monsters.damage(id, 1e9, client.sessionId, 0, 0).killed && this.monsters.info(id)) this.monsters.adminSweep(id); // 61단계: 땅속·길들이는 중이라 안 맞은 몹도 지움
        }
        this.monsters.zoneBypass = false;
        this.monsters.gimBypass = false;
        return done(`몬스터 ${ids.length}마리를 없앴어요`);
      }
      case "boss": {
        if (!playing || this.adv) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        this.adminTouch();
        const kind = (this.state.day >= 10 ? "lich" : "golem") as MonsterKind;
        const id = this.monsters.spawnAt(kind, ALTAR.x, ALTAR.y + 360);
        if (id) this.broadcast("bossSpawn", { id, kind });
        return done(`${MONSTERS[kind].name}${objectParticle(MONSTERS[kind].name)} 불렀어요`);
      }
      case "kick": {
        const id = typeof m.id === "string" ? m.id : "";
        if (!id || id === client.sessionId) return fail("내보낼 사람을 골라 주세요");
        this.adminTouch();
        return this.kickPlayer(id, "운영자", "admin") ? done("내보냈어요") : fail("그 사람이 없어요");
      }
      case "god": {
        const id = typeof m.id === "string" ? m.id : client.sessionId;
        const rt = this.runtime.get(id);
        if (!rt) return fail("그 사람이 없어요");
        this.adminTouch();
        rt.god = m.on === undefined ? !rt.god : m.on === true;
        return done(`${this.state.players.get(id)?.name ?? ""} 무적 ${rt.god ? "켜짐" : "꺼짐"}`, { god: rt.god, id });
      }
      // ───────── 59-2단계: [보스] ─────────
      case "bossStack": {
        // 68단계: 보스 3마리를 같이 (날짜 보스 · 수호자 · 무한 보스) — 체력 줄이 가까운 순으로 쌓이는지 시험
        if (!playing || this.adv) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        const me = this.state.players.get(client.sessionId);
        if (!me) return fail("내 캐릭터가 없어요");
        this.adminTouch();
        this.monsters.adminBoss("golem", { x: me.x + 260, y: me.y }, 1, 1);
        this.monsters.adminBoss("fire_guardian", { x: me.x - 420, y: me.y }, 1, 1);
        this.monsters.adminBoss("lich", { x: me.x, y: me.y - 620 }, 1, 1);
        return done("보스 3마리를 불렀어요 (가까운 순: 바위곰 · 수호자 · 마녀 고양이)");
      }
      case "bossSpawn": {
        const which = m.which;
        if (!isAdminBoss(which)) return fail("부를 보스를 골라 주세요");
        if (!playing || this.adv) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        const mul = (ADMIN_BOSS_MULS as readonly number[]).includes(Number(m.mul)) ? Number(m.mul) : 1;
        const hp = (ADMIN_BOSS_HP as readonly number[]).includes(Number(m.hp)) ? Number(m.hp) : 1;
        const me = this.state.players.get(client.sessionId);
        if (!me) return fail("내 캐릭터가 없어요");
        const near = { x: me.x, y: me.y - 300 };
        const tag = `세기 ×${mul} · 체력 ${Math.round(hp * 100)}%`;
        if (which === "sky") {
          if (this.sky.active || this.dim) return fail("이미 와 있어요 ([보스 모두 없애기] 뒤에 다시)");
          this.adminTouch();
          const cycle = Math.max(1, this.skyDone || 1);
          // 62단계: 진짜처럼 여우신사 도발 → 소용돌이 → 별빛 무대
          this.foxTaunt("intro");
          this.enterDim(cycle, { quick: true, mul, frac: hp });
          return done(`30일 히든 보스 무대로 가요 (${tag})`);
        }
        if (which === "duel1" || which === "duel2") {
          if (me.cls !== "gentfox") return fail("여우신사만 결투해요 — [나] 탭에서 여우신사로 바꾼 뒤 눌러 주세요");
          const kind = (ADMIN_DUEL_KINDS as readonly string[]).includes(String(m.kind)) ? (m.kind as BossKind) : "fire_guardian";
          this.adminTouch();
          const id = this.monsters.adminBoss(kind, { x: me.x + 90, y: me.y }, mul, hp);
          const err = this.duels.adminStart(client.sessionId, id, which === "duel1" ? 1 : 2);
          return err ? fail(err) : done(`${MONSTERS[kind].name}와 ${which === "duel1" ? 1 : 2}번째 결투를 시작해요 (${tag})`);
        }
        this.adminTouch();
        if (which === "final") {
          this.state.finalState = Math.max(this.state.finalState, 1);
          this.monsters.adminBoss("overlord", null, mul, hp);
          return done(`최종 보스를 불렀어요 — 12시 쪽 (${tag})`);
        }
        if (which === "endless_golem" || which === "endless_lich") {
          const kind: BossKind = which === "endless_golem" ? "golem" : "lich";
          const bm = this.state.endlessFrom > 0 ? Math.max(1, endlessBossMul(endlessDay(this.state.day, this.state.endlessFrom))) : 1;
          this.monsters.adminBoss(kind, near, mul * bm, hp, { endless: true });
          return done(`무한 모드 ${MONSTERS[kind].name}${objectParticle(MONSTERS[kind].name)} 불렀어요 (${tag}${bm > 1 ? ` · 무한 배율 ×${bm.toFixed(2)}` : ""})`);
        }
        this.monsters.adminBoss(which as BossKind, near, mul, hp);
        {
          const nm = MONSTERS[which as BossKind].name;
          return done(`${nm}${objectParticle(nm)} 불렀어요 (${tag})`);
        }
      }
      case "bossHalf": {
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        let n = this.monsters.adminBossHalf();
        if (this.sky.active) {
          this.sky.setFrac(this.sky.frac / 2);
          n++;
        }
        return n ? done(`보스 ${n}마리 체력을 반으로`) : fail("살아 있는 보스가 없어요");
      }
      case "bossNext": {
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        let n = this.monsters.adminBossNextPhase();
        if (this.sky.nextPhase()) n++;
        return n ? done(`보스 ${n}마리를 다음 페이즈로`) : fail("다음 페이즈가 있는 보스가 없어요");
      }
      case "skyCast": {
        // 59-3단계: 30일 히든 보스 기술 하나를 지금 바로 (시험)
        if (!playing) return fail("지금은 할 수 없어요");
        const p = String(m.p);
        if (!(ADMIN_SKY_CASTS as readonly string[]).includes(p)) return fail("기술을 골라 주세요");
        if (this.sky.stage !== 2) return fail(this.sky.active ? "등장 연출이 끝난 뒤에 눌러 주세요" : "먼저 30일 히든 보스를 불러 주세요");
        this.adminTouch();
        return this.sky.forceCast(p as SkyPattern | "x") ? done(`히든 보스 기술: ${ADMIN_SKY_CAST_NAMES[p as (typeof ADMIN_SKY_CASTS)[number]]}`) : fail("지금은 그 기술을 못 써요 (앞발이 쓰는 중)");
      }
      case "skyDust": {
        // 60단계: 내 둘레에 별가루 3덩어리 (시험)
        if (!playing) return fail("지금은 할 수 없어요");
        if (this.sky.stage !== 2) return fail(this.sky.active ? "등장 연출이 끝난 뒤에 눌러 주세요" : "먼저 30일 히든 보스를 불러 주세요");
        const me = this.state.players.get(client.sessionId);
        if (!me || me.dead) return fail("살아 있을 때만 할 수 있어요");
        this.adminTouch();
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
          this.sky.addDust(me.x + Math.cos(a) * 50, me.y + Math.sin(a) * 50);
        }
        return done("✨ 별가루 3덩어리를 놓았어요 (공격 키로 캐기)");
      }
      case "skyPaw": {
        // 68단계: 왼쪽 앞발을 내 옆 땅에 1분 동안 (근접 · 원거리로 맞는지 · 하늘 앞발은 "지금은 안 맞아요")
        if (!playing) return fail("지금은 할 수 없어요");
        if (this.sky.stage !== 2) return fail(this.sky.active ? "등장 연출이 끝난 뒤에 눌러 주세요" : "먼저 30일 히든 보스를 불러 주세요");
        const me = this.state.players.get(client.sessionId);
        if (!me || me.dead) return fail("살아 있을 때만 할 수 있어요");
        this.adminTouch();
        this.sky.debugGround("L", me.x - 110, me.y);
        return done("🐾 왼쪽 앞발을 내 옆 땅에 내렸어요 (1분 · 때려 보세요)");
      }
      case "skyBallista": {
        // 60단계: 내 옆 빈칸에 다 지은 별 사냥 노포 (시험)
        if (!playing) return fail("지금은 할 수 없어요");
        if (this.sky.stage !== 2) return fail(this.sky.active ? "등장 연출이 끝난 뒤에 눌러 주세요" : "먼저 30일 히든 보스를 불러 주세요");
        const me = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!me || !rt || me.dead) return fail("살아 있을 때만 할 수 있어요");
        const id = this.adminPutBuilding("sky_ballista", me.x, me.y, client.sessionId, rt);
        if (!id) return fail("옆에 빈칸이 없어요");
        return done("🌠 별 사냥 노포를 바로 지었어요", { id });
      }
      case "skyDimWin": {
        // 62단계: 별빛 무대에서 바로 이기기 (돌아가는 소용돌이 · 첫 승리 보상 확인용 — 운영자 판이라 실제 보상은 없음)
        if (!playing) return fail("지금은 할 수 없어요");
        if (!this.dim || this.dim.stage !== 2 || this.sky.stage !== 2) return fail("먼저 30일 히든 보스 무대로 가 주세요 (등장 연출 뒤)");
        this.adminTouch();
        this.sky.forceWin();
        return done("🌌 히든 보스를 이겼어요 — 원래 자리로 돌아가요");
      }
      case "skyDimLose": {
        // 62단계: 별빛 무대에서 모두 쓰러짐 → 판 끝 (무한 점수는 지급 · 운영자 판이라 0)
        if (!playing) return fail("지금은 할 수 없어요");
        if (!this.dim || this.dim.stage !== 2) return fail("먼저 30일 히든 보스 무대로 가 주세요 (등장 연출 뒤)");
        this.adminTouch();
        this.state.players.forEach((p) => {
          p.hp = 0;
          p.dead = true;
        });
        this.checkGameOver();
        return done("💫 모두 쓰러졌어요 — 판이 끝나요");
      }
      case "skyGift": {
        // 62단계: 첫 승리 꾸미기(망토 · 아기 용)를 이 판에서만 켜고 끄기 (저장 안 됨)
        const me = this.state.players.get(client.sessionId);
        if (!me) return fail("내 캐릭터가 없어요");
        this.adminTouch();
        me.starGift = me.starGift ? 0 : 3;
        return done(me.starGift ? "🧣 망토 · 🐉 아기 용을 켰어요 (이 판에서만)" : "망토 · 아기 용을 껐어요");
      }
      case "bossWall": {
        // 62-2단계: 가장 가까운 수호자 보스 곁(둥지 쪽)에 돌벽 — 보스가 구역 안 건물을 부수는지 시험
        if (!playing || this.adv) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        const me = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!me || !rt) return fail("내 캐릭터가 없어요");
        const g = this.monsters.nearestGuardian(me.x, me.y);
        if (!g) return fail("살아 있는 수호자 보스가 없어요");
        const a = Math.atan2(g.ny - g.y, g.nx - g.x);
        this.adminTouch();
        const id = this.adminPutBuilding("stone_wall", g.x + Math.cos(a) * 110, g.y + Math.sin(a) * 110, client.sessionId, rt);
        return id ? done(`🧱 ${MONSTERS[g.kind].name} 곁에 돌벽을 놓았어요 (사람이 멀면 보스가 부숴요)`, { id }) : fail("보스 곁에 빈칸이 없어요");
      }
      case "guardCast": {
        // 62단계: 가장 가까운 그 수호자가 고른 기술을 지금 바로 (시험)
        if (!playing || this.adv) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        const [kind, name] = String(m.p ?? "").split("|");
        if (!ADMIN_GUARD_CASTS.some((c) => c.kind === kind && c.name === name)) return fail("기술을 골라 주세요");
        const me = this.state.players.get(client.sessionId);
        if (!me) return fail("내 캐릭터가 없어요");
        const id = this.monsters.nearestGuardianId(me.x, me.y, kind);
        if (!id) return fail(`${MONSTERS[kind as MonsterKind].name}${subjectParticle(MONSTERS[kind as MonsterKind].name)} 없어요 — 먼저 불러 주세요`);
        this.adminTouch();
        return this.monsters.debugCast(id, name) ? done(`${MONSTERS[kind as MonsterKind].name}: ${name}`) : fail("지금은 그 기술을 못 써요");
      }
      case "guardGim": {
        // 62단계: 수호자 기믹 시험 (화로 모두 끄기 · 등껍질 깨기 · 분신 부르기)
        if (!playing || this.adv) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        const g = String(m.g);
        if (!(ADMIN_GUARD_GIMS as readonly string[]).includes(g)) return fail("기믹을 골라 주세요");
        const me = this.state.players.get(client.sessionId);
        if (!me) return fail("내 캐릭터가 없어요");
        this.adminTouch();
        const id = this.monsters.adminGimmick(g as AdminGuardGim, me);
        const who = g === "brazierOff" ? "불꽃 불새" : g === "shellBreak" ? "얼음 거북 대장" : "가시덩굴 여왕";
        if (!id) return fail(`${who}${subjectParticle(who)} 없어요 — 먼저 불러 주세요`);
        return done(g === "brazierOff" ? "🔥 화로를 모두 껐어요" : g === "shellBreak" ? "❄️ 등껍질 얼음을 깼어요" : "🌿 분신 셋을 불렀어요", { id });
      }
      // 70단계: 내 건설 · 건설 봇 건설이 따로 진행되는지 — 내 옆에 내 짓기 자리 2곳 + 봇 짓기 자리 2곳 (화살 포탑, 짓는 중)
      case "buildLanes": {
        if (!playing) return fail("지금은 할 수 없어요");
        const me = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!me || !rt || me.dead) return fail("살아 있을 때만 할 수 있어요");
        this.adminTouch();
        const mine: string[] = [], bot: string[] = [];
        for (let i = 0; i < 2; i++) {
          const a = this.adminPutBuilding("arrow_turret", me.x - 120, me.y, client.sessionId, rt, false);
          if (a) mine.push(a);
          const b = this.adminPutBuilding("arrow_turret", me.x + 120, me.y, "bot", rt, false);
          if (b) bot.push(b);
        }
        if (mine.length < 2 || bot.length < 2) return fail("옆에 빈칸이 모자라요");
        return done("🔨 내 짓기 자리 2곳(왼쪽) + 건설 봇 자리 2곳(오른쪽) — 내 것은 1곳씩(건축가 5곳), 봇 것은 내 차례와 상관없이 따로 지어져요", { mine, bot });
      }
      case "playTime": {
        // 71단계: 플레이 시간 +n분 (시간 표시 · 결과 화면 시험)
        const add = Math.floor(Number(m.min));
        if (!(add >= 1 && add <= 600)) return fail("1~600분까지 돼요");
        this.adminTouch();
        this.playMs += add * 60_000;
        this.state.run.playSec = Math.floor(this.playMs / 1000);
        return done(`⏱️ 플레이 시간 +${add}분 (지금 ${formatPlayTime(this.state.run.playSec)})`, { sec: this.state.run.playSec });
      }
      case "nameRank": {
        // 71단계: 이름 색 칭호 미리 보기 (이 판에서 내 이름만 · 서버 기록은 바꾸지 않음)
        const me = this.state.players.get(client.sessionId);
        const n = Number(m.n);
        if (!me || !isNameRank(n)) return fail("0~5 중에서 골라 주세요");
        this.adminTouch();
        me.nameRank = n;
        return done(n ? `🏷️ 이름 색: ${NAME_RANKS[n].name} (${NAME_RANKS[n].how}) — 이 판에서만 · 기록은 그대로` : "🏷️ 이름 색 칭호 없음으로 (이 판에서만)", { rank: n });
      }
      case "nameRankInfo": {
        // 71단계: 서버에 저장된 내 칭호 (읽기만 — 판에 손대지 않음)
        const pid = this.runtime.get(client.sessionId)?.pid ?? "";
        void endlessLedger.getRank(pid).then((r) =>
          client.send("adminResult", { op: "nameRankInfo", ok: true, rank: r, text: `🏷️ 저장된 칭호: ${r ? `${NAME_RANKS[r as 1].name} (${NAME_RANKS[r as 1].how})` : "없음"} · 지금 이름 ${NAME_RANKS[this.state.players.get(client.sessionId)?.nameRank as 0]?.name || "칭호 없음"}` }),
        );
        return;
      }
      case "bpGhosts": {
        // 71단계: 내 발밑에 추천 배치도 1장을 바로 놓기 (잠금·코인 없이) → [배치도 취소] 시험
        if (!playing) return fail("지금은 할 수 없어요");
        const me = this.state.players.get(client.sessionId);
        if (!me || me.dead) return fail("살아 있을 때만 할 수 있어요");
        this.adminTouch();
        const id = BLUEPRINT_IDS[0];
        const err = this.bots.buy(id, { tx: Math.floor(me.x / TILE_SIZE), ty: Math.floor(me.y / TILE_SIZE) - 6, r: 0 });
        if (err) return fail(err);
        return done(`👻 "${BLUEPRINTS[id].name}" 배치도를 내 위쪽에 놓았어요 (유령 ${BLUEPRINTS[id].parts.length}칸) — 📐 창의 🧹 배치도 취소로 지워 보세요`, { parts: BLUEPRINTS[id].parts.length });
      }
      case "guardLight": {
        // 62단계: 내 옆에 다 지은 조명탑 (그림자 마법사는 빛 안에서만 맞음)
        if (!playing) return fail("지금은 할 수 없어요");
        const me = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!me || !rt || me.dead) return fail("살아 있을 때만 할 수 있어요");
        const id = this.adminPutBuilding(ADMIN_LIGHT_KIND, me.x, me.y, client.sessionId, rt);
        return id ? done("💡 내 옆에 조명탑을 놓았어요", { id }) : fail("옆에 빈칸이 없어요");
      }
      case "bossKill": {
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        const ids = this.monsters.adminBossIds();
        // 조용히 지움 (최종 보스를 "이긴" 것으로 치지 않음 · 보상 없음)
        for (const id of ids) this.monsters.removeOne(id);
        const sky = this.sky.active;
        if (sky) this.sky.reset();
        // 62단계: 우주 차원이었으면 보상 없이 소용돌이로 돌아감
        if (this.dim) this.dimLeave(false);
        return ids.length || sky ? done(`보스 ${ids.length + (sky ? 1 : 0)}마리를 없앴어요`) : fail("살아 있는 보스가 없어요");
      }
      // ───────── [몹] ─────────
      case "mobs": {
        if (!playing) return fail("지금은 할 수 없어요");
        const kind = ADMIN_MOBS.includes(m.kind as MonsterKind) ? (m.kind as MonsterKind) : null;
        const n = Math.floor(Number(m.n));
        if (!kind) return fail("몹 종류를 골라 주세요");
        if (!(n >= 1 && n <= ADMIN_MOB_MAX)) return fail(`1~${ADMIN_MOB_MAX}마리까지 돼요`);
        const me = this.state.players.get(client.sessionId);
        const at = m.at === "altar" || !me ? { x: ALTAR.x, y: ALTAR.y + 200 } : { x: me.x, y: me.y };
        this.adminTouch();
        const r = 120 + Math.sqrt(n) * 30;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = 90 + Math.sqrt(Math.random()) * r;
          const id = this.monsters.spawnAt(kind, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, m.elite === true);
          if (id && MONSTERS[kind].boss) this.broadcast("bossSpawn", { id, kind });
        }
        return done(`${MONSTERS[kind].name} ${n}마리를 ${m.at === "altar" ? "재단 쪽에" : "내 주변에"} 불렀어요`);
      }
      case "raid": {
        if (!playing || this.adv) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        this.adminTouch();
        if (this.state.phase !== "night") this.startNight();
        this.monsters.raidNow();
        return done("대규모 습격 경고 — 곧 몰려와요");
      }
      case "setDiff": {
        // 63단계: 이 판 난이도 바로 바꾸기 (헬 시험) — 배고픔·건설 시간은 바로, 밤 몹은 다음 밤부터, 수호자 체력은 비율 그대로 다시
        const d = m.d;
        if (!isGameDifficulty(d)) return fail("난이도를 골라 주세요");
        if (!playing) return fail("지금은 할 수 없어요");
        if (d === this.state.difficulty) return fail("이미 그 난이도예요");
        this.adminTouch();
        this.state.difficulty = d;
        this.monsters.rescaleBosses();
        // 12시 AI 마을: 악몽·헬이면 생김 (세기는 난이도에 맞게) · 아니면 없어짐
        if (!this.adv) this.setupSurvivalRival();
        const g = difficultyOf(d);
        return done(`난이도를 바꿨어요: ${g.icon} ${g.name} — 밤 몹은 다음 밤부터 (몹 수 ×${g.countMul} · 체력 ×${g.hpMul} · 공격 ×${g.damageMul})`);
      }
      case "freeze": {
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        this.adminFrozen = m.on === undefined ? !this.adminFrozen : m.on === true;
        this.monsters.adminFreeze(this.adminFrozen, ADMIN_FREEZE_MS * 2, this.gameTime);
        this.adminFreezeAt = this.gameTime;
        return done(this.adminFrozen ? "몹을 멈췄어요 (새로 나온 몹도)" : "몹 멈춤을 풀었어요", { frozen: this.adminFrozen });
      }
      // ───────── [시간] ─────────
      case "endlessGoto": {
        const n = Number(m.n);
        if (this.state.endlessFrom <= 0 || !playing) return fail("무한 생존 중에만 돼요 ([최종 보스 이기기] 먼저)");
        if (!Number.isInteger(n) || n < 0 || n > 900) return fail("0~900 사이 날짜를 써 주세요");
        this.adminTouch();
        this.state.day = this.state.endlessFrom + n;
        return done(`무한 ${n}일째로 갔어요 (다음 밤이 그날 밤)`);
      }
      // 70단계: 게임 속도 (방장이 아니어도) + 최근 서버 틱 시간 · 몹 수
      case "gameSpeed": {
        const x = Number(m.x);
        if (!gameSpeedOk(x)) return fail(`게임 속도는 ×1 ~ ×${GAME_SPEED.max} 까지예요`);
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        this.setGameSpeed(x, "운영자");
        const tt = this.tickTimes.slice(-100);
        const avg = tt.reduce((a, b) => a + b, 0) / Math.max(1, tt.length);
        const max = tt.reduce((a, b) => Math.max(a, b), 0);
        const mobs = this.state.monsters.size;
        return done(`게임 속도 ×${x} — 최근 서버 틱 평균 ${avg.toFixed(1)}ms · 최대 ${max.toFixed(1)}ms (한 틱 ${TICK_MS}ms) · 몹 ${mobs}마리`, { x, avg, max, mobs });
      }
      case "timeScale": {
        const x = Number(m.x);
        if (!(ADMIN_TIME_SCALES as readonly number[]).includes(x)) return fail("빠르기를 골라 주세요");
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        this.adminTime = x;
        return done(x === 0 ? "시간(낮/밤 시계)을 멈췄어요" : `시간 빠르기 ×${x}`, { time: x });
      }
      // ───────── [나] ─────────
      case "hungerZero": {
        // 68단계: 내 배고픔을 0으로 (배고픔 끄기도 풀음) — 이 판 난이도의 3초마다 피해 확인
        const p = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!p || !rt || !playing) return fail("판이 진행 중일 때만 돼요");
        this.adminTouch();
        rt.noHunger = false;
        p.hunger = 0;
        rt.starveMs = 0;
        rt.starveFrac = 0;
        const g = difficultyOf(this.state.difficulty);
        return done(`배고픔 0 — ${g.icon} ${g.name}: ${Math.round(HUNGER.starveEveryMs / 1000)}초마다 체력 ${starveDamage(this.state.difficulty)} (1까지만)`, { flag: "noHunger", on: false });
      }
      case "oneHit":
      case "noCd":
      case "noHunger":
      case "fast": {
        const rt = this.runtime.get(client.sessionId);
        const p = this.state.players.get(client.sessionId);
        if (!rt || !p) return fail("내 캐릭터가 없어요");
        this.adminTouch();
        const cur = op === "fast" ? p.fast : !!rt[op];
        const on = m.on === undefined ? !cur : m.on === true;
        if (op === "fast") p.fast = on;
        else rt[op] = on;
        if (op === "noHunger" && on) p.hunger = HUNGER.max;
        const label = { oneHit: "한 방에 쓰러뜨리기", noCd: "쿨타임 없음 (궁극기 포함)", noHunger: "배고픔 끄기", fast: "빠른 이동" }[op];
        return done(`${label} ${on ? "켜짐" : "꺼짐"}`, { flag: op, on });
      }
      // 70단계: 수호자 세기 — 지금 맵 난이도의 피해 배율 · 지속 피해, 내 발밑에 수호자 독 웅덩이 (4초)
      case "guardDot": {
        const p = this.state.players.get(client.sessionId);
        if (!p || p.dead) return fail("나를 찾을 수 없어요");
        this.adminTouch();
        const rt = this.runtime.get(client.sessionId);
        if (rt) rt.safeUntil = 0;
        const tick = this.monsters.debugGuardianPuddle(p.x, p.y);
        const d = this.state.difficulty;
        const mul = difficultyOf(d).damageMul * (GUARDIAN_DIFF[d]?.damageMul ?? 1);
        return done(`수호자 독 웅덩이 (4초) — ${difficultyOf(d).name}: 0.5초마다 ${tick} · 수호자 피해 ×${mul.toFixed(2)} (맵 ×${difficultyOf(d).damageMul} × 수호자 ×${GUARDIAN_DIFF[d]?.damageMul ?? 1})`, { tick, mul });
      }
      case "bigHit": {
        // 70단계: 큰 피해 한 번 (거인의 분노 동안은 최대 10)
        const p = this.state.players.get(client.sessionId);
        if (!p || p.dead) return fail("내 캐릭터가 없어요");
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        const rt = this.runtime.get(client.sessionId);
        const safe = rt?.safeUntil;
        if (rt) rt.safeUntil = 0;
        const before = p.hp + p.shield;
        this.damagePlayer(client.sessionId, 100);
        if (rt) rt.safeUntil = safe;
        const lost = Math.round(before - (p.hp + p.shield));
        return done(`큰 피해 100 → 실제로 ${lost} 받았어요${rt?.giantUntil !== undefined && this.gameTime < rt.giantUntil ? " (거인의 분노)" : ""}`, { lost });
      }
      // 70단계: 90레벨 능력치(공격력·직업 스킬 강화·체력·밤의 보호막·튼튼한 건물·포탑 정비)를 이 판에서만 n 레벨로 (저장된 환생 레벨은 그대로)
      case "deepLv": {
        const p = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!p || !rt) return fail("나를 찾을 수 없어요");
        const n = Math.max(0, Math.min(DEEP.maxLevel, Math.round(Number(m.n)) || 0));
        this.adminTouch();
        const levels = { ...rt.levels };
        for (const id of DEEP.ids) levels[id] = n;
        this.applyLevels(p, rt, levels);
        p.hp = p.maxHp;
        const fx = { damage: damageBonusFor(n), skill: Math.round(classPowerFor(n) * 100), hp: maxHpFor(n), shield: nightShieldFor(n), sturdy: Math.round(sturdyFor(n) * 100), turret: Math.round(turretUpFor(n) * 100) };
        return done(`90레벨 능력치 모두 Lv${n} (이 판만): 공격 +${fx.damage} · 스킬 +${fx.skill}% · 체력 ${fx.hp} · 보호막 ${fx.shield} · 건물 체력 +${fx.sturdy}% · 포탑 +${fx.turret}%`, { n, fx, maxHp: p.maxHp });
      }
      case "ultCharge": {
        // 61단계: 궁극기 바로 충전 (쿨타임 · 채집 게이지 · 밤마다 1번 · 하늘 사냥 남은 발)
        const rt = this.runtime.get(client.sessionId);
        const p = this.state.players.get(client.sessionId);
        if (!rt || !p) return fail("내 캐릭터가 없어요");
        if (!playing) return fail("지금은 할 수 없어요");
        const ult = skillInSlot(p.cls, 3);
        if (!ult) return fail("이 직업은 궁극기가 없어요");
        this.adminTouch();
        rt.skill3ReadyAt = 0;
        rt.skill3NightDay = -1;
        rt.skyLeft = 0;
        if (ult.gauge) p.ultGauge = ult.gauge;
        return done(`${ult.icon} ${ult.name} 바로 쓸 수 있어요`);
      }
      case "tp": {
        const p = this.state.players.get(client.sessionId);
        const x = Number(m.x);
        const y = Number(m.y);
        if (!p || p.dead) return fail("지금은 할 수 없어요");
        if (this.dim) return fail("별빛 무대에서는 순간이동할 수 없어요");
        if (!Number.isFinite(x) || !Number.isFinite(y)) return fail("갈 곳을 눌러 주세요");
        this.adminTouch();
        p.x = Math.max(EDGE_MARGIN, Math.min(this.mapPx - EDGE_MARGIN, x));
        p.y = Math.max(EDGE_MARGIN, Math.min(this.mapPx - EDGE_MARGIN, y));
        this.adv?.syncChunksNow();
        this.unstick(p);
        return done(`순간이동 (${Math.round(p.x)}, ${Math.round(p.y)})`);
      }
      case "setClass": {
        const cls = m.cls;
        const p = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!p || !rt || !isClassId(cls)) return fail("직업을 골라 주세요");
        if (p.dead) return fail("쓰러진 동안은 못 바꿔요");
        this.adminTouch();
        // 숨은 친구도 해금 없이 시험 (이 판에서만 · 기록에는 안 남음)
        p.cls = cls;
        if (p.cls2 === cls) p.cls2 = "";
        p.picking = false;
        rt.lvBonus = levelBonus(cls, p.lv);
        this.gear.checkClass(client.sessionId, cls);
        p.dashMax = this.dashLimits(p, rt).max;
        p.dashCharges = p.dashMax;
        rt.dashRefillAt = undefined;
        rt.skillReadyAt = rt.skill2ReadyAt = rt.skill3ReadyAt = rt.skill4ReadyAt = 0;
        p.ultGauge = classOf(cls).ult?.gauge ?? 0;
        this.updateNightReady();
        this.refreshMaxHp(p, rt);
        this.bots.syncTeam();
        return done(`${classOf(cls).icon} ${classOf(cls).name}(으)로 바꿨어요`);
      }
      // 64단계: 직업 2개 시험 (보조 직업 정하기 · 바로 바꾸기 · 바꾸기 쿨타임 0)
      case "setSub": {
        const p = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!p || !rt) return fail("나를 찾을 수 없어요");
        const cls = m.cls === "" ? "" : m.cls;
        if (cls !== "" && !isClassId(cls)) return fail("직업을 골라 주세요");
        if (cls === p.cls) return fail("지금 직업과 다른 직업을 골라 주세요");
        this.adminTouch();
        p.cls2 = cls;
        p.subKeep = !!cls && this.soloRun();
        if (!cls) p.onSub = false;
        p.swapping = false;
        rt.swapAt = undefined;
        return done(cls ? `보조 직업: ${classOf(cls).icon} ${classOf(cls).name}` : "보조 직업을 뺐어요");
      }
      // 68단계: 직업 고르기 화면 다시 (① 주 → ② 보조 → ③ 시작 순서 · 같은 직업 막기 시험)
      case "repick": {
        const p = this.state.players.get(client.sessionId);
        if (!p || !playing) return fail("판이 진행 중일 때만 돼요");
        if (p.dead) return fail("쓰러진 동안은 못 해요");
        this.adminTouch();
        p.picking = true;
        return done("직업 고르기 화면을 다시 열었어요");
      }
      case "swapNow": {
        const p = this.state.players.get(client.sessionId);
        const rt = this.runtime.get(client.sessionId);
        if (!p || !rt) return fail("나를 찾을 수 없어요");
        if (!isClassId(p.cls2)) return fail("보조 직업이 없어요 (먼저 보조 직업을 정해 주세요)");
        if (p.dead || p.picking) return fail("지금은 못 바꿔요");
        this.adminTouch();
        p.swapping = false;
        rt.swapAt = undefined;
        this.doSwap(client.sessionId, p, rt);
        return done(`${classOf(p.cls).icon} ${classOf(p.cls).name}(으)로 바꿨어요 (${p.onSub ? "보조" : "주"} 직업)`);
      }
      // 70단계: 혼자 시작해 보조 직업을 고른 것처럼 (여럿이어도 계속 바꾸기) 켜기/끄기
      case "subKeep": {
        const p = this.state.players.get(client.sessionId);
        if (!p) return fail("나를 찾을 수 없어요");
        if (!isClassId(p.cls2)) return fail("보조 직업이 없어요 (먼저 보조 직업을 정해 주세요)");
        this.adminTouch();
        p.subKeep = !p.subKeep;
        return done(p.subKeep ? "여럿이어도 계속 직업 바꾸기: 켬" : "여럿이어도 계속 직업 바꾸기: 끔 (혼자일 때만)", { on: p.subKeep });
      }
      case "swapCd": {
        const rt = this.runtime.get(client.sessionId);
        if (!rt) return fail("나를 찾을 수 없어요");
        this.adminTouch();
        rt.swapReadyAt = 0;
        client.send("classSwapCd", { cd: 0 });
        return done("직업 바꾸기 쿨타임을 0으로");
      }
      case "pet": {
        const p = this.state.players.get(client.sessionId);
        if (!p || !isPetKind(m.kind)) return fail("펫을 골라 주세요");
        this.adminTouch();
        this.pets.remove(client.sessionId);
        this.pets.add(client.sessionId, m.kind, p.x - PET.followDist, p.y, 0);
        return done("펫을 받았어요");
      }
      // ───────── [마을] ─────────
      case "resZero":
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        for (const id of RESOURCE_TYPE_IDS) this.state[id] = 0;
        return done("자원을 모두 0으로");
      case "ghostWall": {
        // 68단계: 내 발밑 + 오른쪽 칸에 짓는 중인 나무 벽 (유령 건물 통과 · 완성되면 밀려나는지 시험)
        const p = this.state.players.get(client.sessionId);
        if (!p || !playing || this.state.mode === "adventure") return fail("생존 판에서만 돼요");
        this.adminTouch();
        const tx0 = Math.floor(p.x / TILE_SIZE);
        const ty0 = Math.floor(p.y / TILE_SIZE);
        let n = 0;
        for (const tx of [tx0, tx0 + 1]) {
          if (this.occupancy.has(`${tx},${ty0}`)) continue;
          const def = BUILDINGS.wood_wall;
          const building = new Building();
          building.kind = "wood_wall";
          building.tx = tx;
          building.ty = ty0;
          building.maxHp = def.maxHp;
          building.hp = building.maxHp;
          building.owner = client.sessionId;
          const id = `b${this.nextBuildingId++}`;
          this.structures.add(id, building, 0.05);
          this.state.buildings.set(id, building);
          this.occupancy.set(`${tx},${ty0}`, { id, kind: "wood_wall" });
          n++;
        }
        this.monsters.markDirty();
        return n ? done(`짓는 중인 나무 벽 ${n}개 (지나가 보고 [🏗️ 모든 건물 바로 완성] 으로 밀려나는지 보세요)`) : fail("빈칸이 없어요");
      }
      case "finishAll":
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        this.structures.finishAll();
        return done("모든 건물을 바로 완성했어요");
      case "maxLevel": {
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        this.structures.finishAll();
        let n = 0;
        this.state.buildings.forEach((b, id) => {
          if (!canUpgrade(b.kind)) return;
          let up = false;
          while (b.level < UPGRADE_MAX_LEVEL && this.structures.upgrade(id)) up = true;
          if (up) {
            n++;
            this.broadcast("upgraded", { id, level: b.level, by: client.sessionId });
          }
        });
        return done(`건물 ${n}개를 최고 레벨(Lv${UPGRADE_MAX_LEVEL})로`);
      }
      // 65단계: 보스 구역 자원 생기기 (가장 가까운 수호자 구역 · 수호자를 잡은 것처럼 자원만)
      case "guardianGear": {
        // 69단계: 수호자 보상 받기 (나만) — b 를 주면 그 종류로 (같은 걸 또 받아 +1강 시험)
        if (!playing || this.adv) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        const me = this.state.players.get(client.sessionId);
        if (!me) return fail("내 캐릭터가 없어요");
        const b = typeof m.b === "string" && (GEAR_BASES as string[]).includes(m.b) ? (m.b as GearBase) : undefined;
        this.adminTouch();
        this.giveGuardianGear(-1, client.sessionId, b);
        return done(`수호자 보상을 받았어요 (${GAME_DIFFICULTIES[this.state.difficulty as GameDifficulty]?.name ?? this.state.difficulty} 난이도 등급)`);
      }
      case "zoneBloom": {
        if (!playing || this.adv || !config.nests) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        const me = this.state.players.get(client.sessionId);
        if (!me) return fail("내 캐릭터가 없어요");
        const want = Number(m.i);
        let idx = Number.isInteger(want) && want >= 0 && want < NESTS.length ? want : -1;
        if (idx < 0) {
          let bd = Infinity;
          NESTS.forEach((n, i) => {
            const d = Math.hypot(n.x - me.x, n.y - me.y);
            if (d < bd) {
              bd = d;
              idx = i;
            }
          });
        }
        this.adminTouch();
        const made = this.bloomZone(idx);
        return made > 0 ? done(`${NESTS[idx].icon} ${NESTS[idx].name} 구역에 자원 ${made}개가 솟아났어요`, { i: idx, n: made }) : fail("자원을 놓을 빈자리가 없어요");
      }
      // 64단계: 장인의 손길(영구 금빛) 다시 시험 — 모든 포탑 금빛 빼기
      case "goldClear": {
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        let n = 0;
        this.state.buildings.forEach((_b, id) => {
          if (this.structures.isGold(id) && this.structures.setGold(id, false)) n++;
        });
        return done(`금빛 포탑 ${n}개를 보통 포탑으로`);
      }
      case "bldHalf":
        if (!playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        this.state.buildings.forEach((b) => (b.hp = Math.max(1, Math.floor(b.hp / 2))));
        return done("모든 건물 체력을 반으로");
      case "altar": {
        if (!playing || this.adv) return fail(this.adv ? "생존 모드에서만 돼요" : "지금은 할 수 없어요");
        this.adminTouch();
        const r = this.state.run;
        // 68단계: 제단 조금 맞히기 (위쪽 제단 체력 강조 시험 · 진짜로 맞은 것처럼 알림도)
        if (m.to === "hit") {
          if (r.altarHp <= 1) return fail("제단 체력이 거의 없어요 ([재단 체력 회복] 먼저)");
          const was = this.altarGod;
          this.altarGod = false;
          this.altarAlertAt = -Infinity;
          this.damageAltar(Math.min(r.altarHp - 1, Math.max(1, Math.round(r.altarMax * 0.05))));
          this.altarGod = was;
          return done(`제단을 조금 맞혔어요 (${r.altarHp} / ${r.altarMax})`);
        }
        r.altarHp = m.to === "half" ? Math.max(1, Math.floor(r.altarMax / 2)) : r.altarMax;
        return done(m.to === "half" ? "재단 체력을 반으로" : "재단 체력을 가득");
      }
      case "mystery": {
        const p = this.state.players.get(client.sessionId);
        if (!p || !playing) return fail("지금은 할 수 없어요");
        const roll = m.roll === "mobs" || m.roll === "res" || m.roll === "jackpot" ? m.roll : null;
        if (!roll) return fail("결과를 골라 주세요");
        this.adminTouch();
        this.fieldEvents.forceRoll = roll;
        this.fieldEvents.addMystery(p.x + 70, p.y);
        return done(`미스터리 상자를 놓았어요 (${{ mobs: "몹", res: "자원", jackpot: "전체 자원" }[roll]})`);
      }
      case "bots": {
        const rt = this.runtime.get(client.sessionId);
        const n = Math.floor(Number(m.n));
        if (!rt || !playing) return fail("지금은 할 수 없어요");
        if (this.state.noRebirth) return fail("환생 능력 끄고 시작한 판이라 봇이 없어요");
        if (!(n >= 1 && n <= ADMIN_BOT_MAX)) return fail(`1~${ADMIN_BOT_MAX}대까지 돼요`);
        this.adminTouch();
        rt.bots = Math.min(BOT_SHOP_MAX, rt.bots + n);
        this.bots.unlock(true);
        this.bots.syncTeam();
        return done(`봇을 늘렸어요 (지금 팀 봇 ${this.state.bots.list.size}대 · 방 인원에 따라 최대가 정해져요)`);
      }
      case "rivalFront": {
        // 62-3단계: 나 + 싸움 봇을 12시 AI 마을 성벽 바로 앞(아래쪽)으로 — 봇이 AI 마을을 치는지 시험
        const v = this.rivals?.villages[0];
        const p = this.state.players.get(client.sessionId);
        if (this.adv || !v) return fail("생존 악몽(12시 AI 마을이 있을 때)에서만 돼요");
        if (v.surrendered) return fail("AI 마을이 항복해서 쉬는 중이에요");
        if (!p || p.dead || !playing) return fail("지금은 할 수 없어요");
        this.adminTouch();
        p.x = v.cx;
        p.y = Math.min(this.mapPx - EDGE_MARGIN, v.cy + (v.fort.wallR[v.fort.rings - 1] + 4) * TILE_SIZE);
        this.unstick(p);
        const n = this.bots.warpFighters(p.x, p.y + 50);
        return done(`🏰 AI 마을 앞으로 왔어요 (싸움 봇 ${n}대 같이) — 몹·보스가 없으면 봇이 AI 마을을 쳐요`);
      }
      // 70단계: 12시 AI 전초기지 자리 200번 골라 보기 — 수호자 보스 구역(11·1·5·7시)에 닿는 자리가 없는지 + 하나 바로 짓기
      case "rivalSpots": {
        const v = this.rivals?.villages[0];
        if (this.adv || !v || !this.rivals) return fail("생존 악몽(12시 AI 마을이 있을 때)에서만 돼요");
        if (v.surrendered) return fail("AI 마을이 항복해서 쉬는 중이에요");
        this.adminTouch();
        const T = TILE_SIZE;
        const pad = (OUTPOST.survival.territory + 1) * T;
        let picked = 0, inZone = 0;
        for (let i = 0; i < 200; i++) {
          const s = this.rivals.pickOutpostSpot(v);
          if (!s) continue;
          picked++;
          if (inBossZone((s.tx + 0.5) * T, (s.ty + 0.5) * T, pad)) inZone++;
        }
        const village = inBossZone(v.cx, v.cy, v.fort.clear * T);
        const op = this.rivals.buildOutpostNow(v);
        const built = op ? inBossZone(op.x, op.y, pad) : false;
        return done(`🏰 전초기지 자리 ${picked}번 골라 보기: 보스 구역에 닿는 자리 ${inZone}번 · 본진 ${village ? "닿음" : "안 닿음"}${op ? ` · 하나 지음 (${built ? "보스 구역!" : "보스 구역 밖"})` : " · 더 지을 수 없음"}`, { picked, inZone, village, built: !!op, builtInZone: built });
      }
      // ───────── [기록] ─────────
      case "hidden": {
        // 숨은 친구 해금/잠금 시험: 이 방의 내 캐릭터에만 (서버 기록에는 저장 안 함)
        const p = this.state.players.get(client.sessionId);
        const k = m.k as HiddenKey;
        if (!p || !HIDDEN_KEYS.includes(k)) return fail("숨은 친구를 골라 주세요");
        this.adminTouch();
        if (m.on === false) p.unlocked &= ~HIDDEN_BIT[k];
        else p.unlocked |= HIDDEN_BIT[k];
        return done(`${classOf(HIDDEN_OF[k]).name} ${m.on === false ? "잠금" : "해금"} (이 판에서만 · 기록에는 저장 안 함)`);
      }
    }
    return fail("모르는 명령이에요");
  }

  /** 59-2단계: 운영자 효과 (틱마다) — 스킬 쿨타임 없음 · 몹 멈춤 유지 */
  private adminTick() {
    if (!this.state.adminUsed) return;
    this.runtime.forEach((rt) => {
      if (!rt.noCd) return;
      rt.skillReadyAt = rt.skill2ReadyAt = rt.skill3ReadyAt = rt.skill4ReadyAt = 0;
      rt.skill3NightDay = -1;
      rt.skill4Used = 0;
    });
    // 61단계: 쿨타임 없음이면 채집 게이지(풍요의 손)도 늘 가득
    this.state.players.forEach((p, sid) => {
      if (!this.runtime.get(sid)?.noCd) return;
      const g = skillInSlot(p.cls, 3)?.gauge ?? 0;
      if (g && p.ultGauge < g) p.ultGauge = g;
    });
    if (this.adminFrozen && this.gameTime - this.adminFreezeAt >= ADMIN_FREEZE_MS) {
      this.adminFreezeAt = this.gameTime;
      this.monsters.adminFreeze(true, ADMIN_FREEZE_MS * 2, this.gameTime);
    }
  }

  /** 최근 틱 평균 (ms) */
  avgTickMs(): number {
    const t = this.tickTimes;
    return t.length ? Math.round((t.reduce((a, b) => a + b, 0) / t.length) * 10) / 10 : 0;
  }

  /** 55단계: 끝난 뒤 방장이 고름 — [다시 시작] 새 판 · [타이틀로] 모두 타이틀로 */
  private handleOverChoice(client: Client, msg: unknown) {
    if (!this.state.gameOver || this.endlessAsk || this.adv) return;
    if (client.sessionId !== this.hostSid()) return;
    const go = (msg as { go?: unknown } | null)?.go;
    if (go === "restart") {
      this.newGame();
      return;
    }
    if (go !== "title") return;
    const by = this.state.players.get(client.sessionId)?.name ?? "";
    this.broadcast("toTitle", { by });
    console.log(`[room ${this.roomId}] host chose title after game over`);
    // 화면이 타이틀로 가며 저절로 나가지만, 남은 연결도 정리
    this.clock.setTimeout(() => this.clients.forEach((c) => c.leave()), 4000);
  }

  private handleBuild(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    if (!player || !rt || player.dead || this.state.gameOver || typeof msg !== "object" || msg === null) return;
    const { kind, tx, ty } = msg as Record<string, unknown>;
    if (!isBuildingKind(kind) || typeof tx !== "number" || typeof ty !== "number") return;

    const cls = classOf(player.cls);
    // 18단계: 꾸미기 설치권이 있으면 공짜
    const free = this.hasFreeTicket(player, kind);
    // 60단계: 별 사냥 노포는 건설가 반값 · 2배 빠르게 (다른 직업은 그대로)
    const mul = skyBuildMuls(kind, player.cls, cls.buildCostMul, cls.buildSpeedMul, this.costMul(player, rt), cls.buildSpeedMul * (1 + rt.perk.buildSpeed + rt.levels.quick_build * SPECIAL.quickBuildPerLv));
    const error = validatePlacement(kind, tx, ty, {
      isOccupied: (x, y) => this.occupancy.has(`${x},${y}`),
      players: [...this.state.players.values()].filter((p) => !p.dead),
      builder: player,
      stock: this.stock(),
      discountLevel: rt.levels.discount,
      classCostMul: mul.cost,
      completed: this.structures.completed,
      mapTiles: this.mapTiles,
      zoneCheck: this.buildZoneCheck(),
      adventure: !!this.adv,
      hasKind: (k) => [...this.state.buildings.values()].some((b) => b.kind === k),
      free,
      builderCls: player.cls,
      skyActive: this.sky.stage === 2,
      arena: this.world.arena ?? null,
    });
    if (error) {
      client.send("buildError", { reason: error });
      return;
    }

    const def = BUILDINGS[kind];
    if (free) this.useFreeTicket(client, player, kind);
    else this.pay(buildCost(kind, rt.levels.discount, mul.cost));
    // 그 자리의 나무/돌/광석은 남은 만큼 캐서(재료 획득) 치운다
    const tiles = buildingTiles(kind, tx, ty);
    for (const t of tiles) this.clearResourcesAt(t.tx, t.ty, client.sessionId, rt, this.playerGatherMul(rt, cls));

    const building = new Building();
    building.kind = kind;
    building.tx = tx;
    building.ty = ty;
    // 환생 "튼튼한 건물": 내가 지은 건물 최대 체력 +
    building.maxHp = Math.min(65000, Math.round(def.maxHp * (1 + sturdyFor(rt.levels.sturdy))));
    building.hp = building.maxHp;
    building.owner = client.sessionId;
    const id = `b${this.nextBuildingId++}`;
    // 환생 "빠른 건설"
    this.structures.add(id, building, mul.speed);
    this.state.buildings.set(id, building);
    for (const t of tiles) this.occupancy.set(`${t.tx},${t.ty}`, { id, kind });
    this.monsters.markDirty();
    // 경험치: 재료 값에 비례. 방금 철거한 자리에 다시 지으면 없음 (반복 지었다 부수기로 경험치 벌기 방지)
    const tileKey = `${tx},${ty}`;
    const lastDemolish = this.recentDemolish.get(tileKey);
    if (lastDemolish === undefined || this.gameTime - lastDemolish > LEVEL.rebuildNoXpMs) {
      const xp = buildXpFor(def.cost);
      this.buildXpAwards.set(id, { owner: client.sessionId, xp });
      this.addXp(client.sessionId, xp);
    } else {
      this.floatAt((tx + 0.5) * TILE_SIZE, ty * TILE_SIZE - 6, "다시 지어서 경험치 없음", "#bbbbbb", client.sessionId);
    }
    // 13-A: 몸이 살짝 걸쳐 있던 플레이어는 새 건물 밖으로 밀어냄 (중심이 그 칸 위면 애초에 못 지음)
    // 68단계: 짓는 중인 유령 건물은 지나갈 수 있으니 밀지 않음 (다 지어질 때 밀어냄)
    if (building.progress >= 100) this.state.players.forEach((p) => {
      if (p.dead || !tiles.some((t) => circleIntersectsTile(p.x, p.y, PLAYER_RADIUS, t.tx, t.ty))) return;
      const spot = findFreeSpot(p.x, p.y, PLAYER_RADIUS, this.world, "player");
      p.x = spot.x;
      p.y = spot.y;
    });
  }

  /** 건설 자리의 자원을 한 번에 캐고 맵에서 없앤다 (다시 자라지 않음) */
  private playerGatherMul(rt: PlayerRuntime, cls: ClassDef) {
    return gatherMultiplier(rt.levels.gather) * cls.gatherMul * (1 + rt.perk.gather + rt.gear.gather / 100);
  }

  private clearResourcesAt(tx: number, ty: number, by: string, rt: { gatherFrac: number }, mul: number) {
    const candidates: (ResourceEntry & { kind: string })[] = [];
    this.resourceGrid.query((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, TILE_SIZE * 2, (e) => {
      candidates.push({ ...e, kind: e.node.kind });
    });
    for (const c of resourcesOnTile(tx, ty, candidates)) {
      const entry = this.resourceById.get(c.id);
      if (!entry) continue;
      const { node } = entry;
      if (node.alive && node.hp > 0) {
        const def = RESOURCES[node.kind as ResourceKind];
        rt.gatherFrac += node.hp * def.perHit * mul;
        const amount = Math.floor(rt.gatherFrac + 1e-9);
        rt.gatherFrac -= amount;
        const got = this.gain({ [def.gives]: amount })[def.gives] ?? 0;
        const event: HarvestEvent = { nodeId: entry.id, by, resource: def.gives, amount: got, full: got < amount, cleared: true };
        this.broadcast("harvest", event);
      }
      this.adv?.markGone(entry.id); // 16단계: 모험 모드는 저장에 "없어진 자원"으로 남김
      this.removeResource(entry);
    }
  }

  private removeResource(entry: ResourceEntry) {
    this.resourceGrid.remove(entry);
    this.resourceById.delete(entry.id);
    this.resourceEntries = this.resourceEntries.filter((e) => e !== entry);
    this.respawnAt.delete(entry.id);
    this.state.resources.delete(entry.id);
    this.monsters.markDirty();
  }

  // ───────────────────────── 능력 (14단계: 레벨업 보상) ─────────────────────────

  /** 새 판: 능력 초기화 */
  /** 14단계: 이 사람이 지을 때 건설 비용 배율 (직업 × 레벨업 보너스 × 능력) */
  private costMul(p: Player, rt: PlayerRuntime) {
    return personalCostMul(classOf(p.cls).buildCostMul, p.cls, p.lv, rt.perk.buildCost) * (1 - rt.gear.build / 100);
  }

  /** 건물 경험치 회수 (철거). 지금 경험치에서 빼고, 모자라면 빚으로 남겨 다음 경험치에서 갚음 (레벨은 내려가지 않음) */
  private takeBackXp(sessionId: string, amount: number) {
    const p = this.state.players.get(sessionId);
    const rt = this.runtime.get(sessionId);
    if (!p || !rt || amount <= 0) return;
    const take = Math.min(p.xp, amount);
    p.xp -= take;
    if (amount > take) rt.xpDebt = (rt.xpDebt ?? 0) + (amount - take);
  }

  /** 14단계: 경험치 → 레벨업 (레벨마다 능력 선택 1번 + 직업 보너스). quiet: 따라잡기(연출 없음) */
  private addXp(sessionId: string, amount: number, quiet = false) {
    const p = this.state.players.get(sessionId);
    const rt = this.runtime.get(sessionId);
    if (!p || !rt || this.state.gameOver || amount <= 0 || p.lv >= LEVEL.max) return;
    // 철거로 회수하지 못한 경험치(빚)가 있으면 먼저 갚는다
    if ((rt.xpDebt ?? 0) > 0) {
      const pay = Math.min(rt.xpDebt!, amount);
      rt.xpDebt! -= pay;
      amount -= pay;
      if (amount <= 0) return;
    }
    rt.xpFrac = (rt.xpFrac ?? 0) + amount * (1 + rt.perk.xpGain + rt.levels.fast_learner * SPECIAL.fastLearnerPerLv + rt.gear.xp / 100);
    const whole = Math.floor(rt.xpFrac);
    rt.xpFrac -= whole;
    let xp = p.xp + whole;
    let ups = 0;
    while (p.lv + ups < LEVEL.max && xp >= xpToNext(p.lv + ups)) {
      xp -= xpToNext(p.lv + ups);
      ups++;
    }
    if (ups === 0) {
      p.xp = xp;
      return;
    }
    p.lv += ups;
    p.xp = p.lv >= LEVEL.max ? 0 : xp;
    rt.lvBonus = levelBonus(p.cls, p.lv);
    this.offerPerks(p, ups);
    if (!quiet) this.broadcast("levelUp", { id: sessionId, lv: p.lv, x: Math.round(p.x), y: Math.round(p.y) });
  }

  private resetPerks(p: Player, rt: PlayerRuntime) {
    p.perks.clear();
    for (let i = 0; i < PERK_IDS.length; i++) p.perks.push(0);
    p.perkOptions.clear();
    p.perkPending = 0;
    rt.perk = perkStats(undefined);
    // 14단계: 판 안 레벨도 처음부터
    p.lv = 1;
    p.xp = 0;
    rt.lvBonus = levelBonus(p.cls, 1);
    rt.lifeFrac = 0;
    rt.nightRegen = 0;
    this.refreshMaxHp(p, rt);
  }

  /** 능력 선택 count 번 추가 (지금 고르는 중이면 그다음에 이어서) */
  private offerPerks(p: Player, count: number) {
    if (count <= 0) return;
    p.perkPending = Math.min(250, p.perkPending + count);
    if (p.perkOptions.length === 0) this.nextPerkOffer(p);
  }

  private nextPerkOffer(p: Player) {
    p.perkOptions.clear();
    if (p.perkPending <= 0) return;
    const options = rollPerks(Array.from(p.perks), p.cls);
    if (options.length === 0) {
      p.perkPending = 0; // 모든 능력이 최대
      return;
    }
    p.perkPending--;
    for (const id of options) p.perkOptions.push(id);
  }

  private handleChoosePerk(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    const rt = this.runtime.get(client.sessionId);
    const id = (msg as { id?: unknown } | null)?.id;
    if (!p || !rt || !isPerkId(id) || !p.perkOptions.includes(id)) return;
    const i = PERK_IDS.indexOf(id);
    p.perks[i] = (p.perks[i] ?? 0) + 1;
    rt.perk = perkStats(Array.from(p.perks));
    // 최대 체력이 늘면 늘어난 만큼 지금 체력도
    const before = p.maxHp;
    this.refreshMaxHp(p, rt);
    if (!p.dead && p.maxHp > before) p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - before));
    const def = PERKS[id];
    this.floatAt(p.x, p.y - 36, `${def.icon} ${def.name}`, "#ffd84a", client.sessionId);
    this.nextPerkOffer(p);
  }

  // ───────────────────────── 대장간 (무기 강화) ─────────────────────────

  private handleUpgradeWeapon(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (!p || p.dead || this.state.gameOver) return;
    let near = false;
    this.structures.forEachNear(p.x, p.y, FORGE_RANGE, (st) => {
      if (st.def.forge && st.progress >= 1) near = true;
    });
    if (!near) return client.send("buildError", { reason: "대장간 가까이에서 강화할 수 있어요" });
    const level = this.state.weaponLevel;
    const next = WEAPON_UPGRADES[level];
    if (!next) return client.send("buildError", { reason: "무기가 이미 최고 단계예요" });
    if (!canPay(this.stock(), next.cost)) return client.send("buildError", { reason: `재료가 부족해요 (${formatStock(next.cost)})` });
    this.pay(next.cost);
    this.state.weaponLevel = level + 1;
    this.broadcast("weaponUpgraded", { level: level + 1, by: client.sessionId, damage: next.damage });
  }

  // ───────────────────────── 낮 건너뛰기 (준비 완료) ─────────────────────────

  /**
   * 준비 완료 켜기/끄기. 살아있는(직업을 고른) 플레이어 전원이 누르면
   * 낮이면 바로 밤, 밤(정리 끝)이면 바로 아침.
   */
  private handleNightReady(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    if (!p || p.dead || p.picking || this.state.gameOver || this.adv) return;
    if (this.state.phase === "night" && !this.state.dawnVote) {
      client.send("buildError", { reason: `아직 아침 투표를 할 수 없어요 (${this.monsters.nightBlocker() ?? "밤이 정리되지 않았어요"})` });
      return;
    }
    const want = (msg as { ready?: unknown } | null)?.ready;
    p.nightReady = typeof want === "boolean" ? want : !p.nightReady;
    this.updateNightReady();
  }

  private updateNightReady() {
    let needed = 0;
    let count = 0;
    this.state.players.forEach((p) => {
      if (p.dead || p.picking) return;
      needed++;
      if (p.nightReady) count++;
    });
    this.state.readyNeeded = needed;
    this.state.readyCount = count;
    if (this.state.gameOver || this.state.paused || needed === 0 || count < needed) return;
    if (this.state.phase === "day") {
      console.log(`[room ${this.roomId}] everyone ready → night`);
      this.startNight();
    } else if (this.state.dawnVote) {
      console.log(`[room ${this.roomId}] night cleared, everyone ready → morning`);
      this.startDay(this.state.day + 1);
    }
  }

  /** 낮/밤이 바뀌거나 새 판: 모두 준비 해제 */
  private resetNightReady() {
    this.state.players.forEach((p) => (p.nightReady = false));
    this.updateNightReady();
  }

  // ───────────────────────── 9단계: 일시정지 / 업그레이드 / 끝판왕 소환 ─────────────────────────

  /** ESC / ⏸: 누구나 멈추고 누구나 재개. 시간 제한 없음 (13-A) */
  private handlePause(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    if (!p || this.state.gameOver) return;
    const want = (msg as { on?: unknown } | null)?.on;
    const on = typeof want === "boolean" ? want : !this.state.paused;
    if (on === this.state.paused) return;
    this.setPaused(on, p.name);
  }

  private setPaused(on: boolean, by: string, auto = false) {
    this.state.paused = on;
    this.state.pausedBy = on ? by : "";
    this.broadcast("pause", { on, by, auto });
    console.log(`[room ${this.roomId}] ${on ? "paused" : "resumed"} by ${auto ? "timer" : by}`);
  }

  /** 건설 모드에서 방어 건물 업그레이드 (최대 5레벨) · 21단계: 누가 지었든 팀 공용 */
  private handleUpgrade(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver || typeof msg !== "object" || msg === null) return;
    const { tx, ty } = msg as Record<string, unknown>;
    if (typeof tx !== "number" || typeof ty !== "number") return;
    const entry = this.occupancy.get(`${tx},${ty}`);
    const b = entry && this.state.buildings.get(entry.id);
    if (!entry || !b) return client.send("buildError", { reason: "업그레이드할 건물이 없어요" });
    if (!canUpgrade(b.kind)) return client.send("buildError", { reason: "방어 건물(벽·문·함정·포탑)만 업그레이드할 수 있어요" });
    if (b.progress < 100) return client.send("buildError", { reason: "다 지은 뒤에 업그레이드할 수 있어요" });
    if (b.level >= UPGRADE_MAX_LEVEL) return client.send("buildError", { reason: "이미 최고 레벨이에요" });
    const cx = (tx + 0.5) * TILE_SIZE;
    const cy = (ty + 0.5) * TILE_SIZE;
    if (Math.hypot(player.x - cx, player.y - cy) > BUILD_RANGE) return client.send("buildError", { reason: "너무 멀어요" });
    const err = this.upgradeBuilding(entry.id, client.sessionId);
    if (err) client.send("buildError", { reason: err });
  }

  /**
   * 50단계: 모두 업그레이드 — 고른 종류의 다 지은 건물을 낮은 레벨부터 1레벨씩, 재료가 있는 만큼 (팀 창고).
   * 건물마다 알림을 보내지 않고 한 번에 ("upgradedAll")
   */
  private handleUpgradeAll(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver || typeof msg !== "object" || msg === null) return;
    const kind = (msg as Record<string, unknown>).kind;
    if (typeof kind !== "string" || !canUpgrade(kind)) return client.send("buildError", { reason: "방어 건물(벽·문·함정·포탑)만 업그레이드할 수 있어요" });
    const list: { id: string; level: number }[] = [];
    this.state.buildings.forEach((b, id) => {
      if (b.kind === kind && b.progress >= 100 && b.level < UPGRADE_MAX_LEVEL) list.push({ id, level: b.level });
    });
    if (!list.length) return client.send("buildError", { reason: "업그레이드할 건물이 없어요 (모두 최고 레벨)" });
    list.sort((a, c) => a.level - c.level);
    const ids: string[] = [];
    let xp = 0;
    for (const o of list) {
      const b = this.state.buildings.get(o.id)!;
      const cost = upgradeCost(b.kind, b.level)!;
      if (!canPay(this.stock(), cost)) continue;
      this.pay(cost);
      xp += buildXpFor(cost);
      this.structures.upgrade(o.id);
      ids.push(o.id);
    }
    if (!ids.length) return client.send("buildError", { reason: `재료가 부족해요 (${formatStock(upgradeCost(kind as BuildingKind, list[0].level)!)})` });
    if (xp) this.addXp(client.sessionId, xp);
    this.broadcast("upgradedAll", { kind, ids, by: client.sessionId });
  }

  /** 38단계: 사람이 고른 건물 수리 — 모자란 체력만큼 목재 (25 당 1), 목재가 모자라면 있는 만큼 */
  private handleRepair(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver || typeof msg !== "object" || msg === null) return;
    const { tx, ty } = msg as Record<string, unknown>;
    if (typeof tx !== "number" || typeof ty !== "number") return;
    const entry = this.occupancy.get(`${tx},${ty}`);
    const b = entry && this.state.buildings.get(entry.id);
    if (!entry || !b) return client.send("buildError", { reason: "수리할 건물이 없어요" });
    if (b.progress < 100) return client.send("buildError", { reason: "다 지은 뒤에 수리할 수 있어요" });
    const missing = b.maxHp - b.hp;
    if (missing <= 0) return client.send("buildError", { reason: "체력이 가득해요" });
    if (Math.hypot(player.x - (tx + 0.5) * TILE_SIZE, player.y - (ty + 0.5) * TILE_SIZE) > BUILD_RANGE) return client.send("buildError", { reason: "너무 멀어요" });
    const per = BOTS.repair.amount / BOTS.repair.woodCost;
    const wood = Math.min(this.state.wood, Math.ceil(missing / per));
    if (wood <= 0) return client.send("buildError", { reason: "목재가 없어요" });
    const amount = Math.min(missing, Math.round(wood * per));
    if (!this.structures.repair(entry.id, amount)) return;
    this.pay({ wood });
    const st = this.structures.get(entry.id);
    if (st) this.floatAt(st.cx, st.cy - 20, `🔧 +${amount}`, "#7ee0ff");
  }

  /** 업그레이드 (사람 · 29-2단계 건축봇 공용). 실패하면 이유 */
  private upgradeBuilding(id: string, by: string): string | null {
    const b = this.state.buildings.get(id);
    if (!b || this.state.gameOver) return "업그레이드할 건물이 없어요";
    if (!canUpgrade(b.kind)) return "방어 건물(벽·문·함정·포탑)만 업그레이드할 수 있어요";
    if (b.progress < 100) return "다 지은 뒤에 업그레이드할 수 있어요";
    if (b.level >= UPGRADE_MAX_LEVEL) return "이미 최고 레벨이에요";
    const cost = upgradeCost(b.kind, b.level)!;
    if (!canPay(this.stock(), cost)) return `재료가 부족해요 (${formatStock(cost)})`;
    this.pay(cost);
    if (by !== "bot") {
      const upXp = buildXpFor(cost);
      this.addXp(by, upXp);
      const award = this.buildXpAwards.get(id);
      if (award) award.xp += upXp;
    }
    this.structures.upgrade(id);
    this.broadcast("upgraded", { id, level: b.level, by });
    const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
    this.floatAt(c.x, c.y - 24, `⬆ Lv${b.level}`, "#ffd84a", by === "bot" ? undefined : by);
    return null;
  }

  /** 21단계: 화로마다 녹일 광석 정하기 (팀 공용, "" = 있는 것 번갈아) */
  private handleFurnaceOre(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver || typeof msg !== "object" || msg === null) return;
    const { id, ore } = msg as Record<string, unknown>;
    if (typeof id !== "string" || typeof ore !== "string" || !(FURNACE_ORES as readonly string[]).includes(ore)) return;
    const b = this.state.buildings.get(id);
    if (!b || b.kind !== "furnace") return;
    const cx = (b.tx + 0.5) * TILE_SIZE;
    const cy = (b.ty + 0.5) * TILE_SIZE;
    if (Math.hypot(player.x - cx, player.y - cy) > BUILD_RANGE) return client.send("buildError", { reason: "너무 멀어요" });
    b.ore = ore;
  }

  /** 21단계: 같은 종류·같은 단계 건물 MERGE.count 개를 하나로 (가까운 것부터, 나머지는 사라짐) */
  private handleMerge(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver || typeof msg !== "object" || msg === null) return;
    const { id } = msg as Record<string, unknown>;
    if (typeof id !== "string") return;
    const b = this.state.buildings.get(id);
    if (!b || !canMerge(b.kind)) return client.send("buildError", { reason: "합칠 수 없는 건물이에요 (창고·화로·농장·채집기만)" });
    if (b.progress < 100) return client.send("buildError", { reason: "다 지은 뒤에 합칠 수 있어요" });
    if (b.merged >= MERGE.maxTier) return client.send("buildError", { reason: "이미 최고 단계예요" });
    const cx = (b.tx + 0.5) * TILE_SIZE;
    const cy = (b.ty + 0.5) * TILE_SIZE;
    if (Math.hypot(player.x - cx, player.y - cy) > BUILD_RANGE) return client.send("buildError", { reason: "너무 멀어요" });
    const err = this.mergeBuildings(id, client.sessionId, false);
    if (err) client.send("buildError", { reason: err });
  }

  /** 합치기 (사람 · 29-2단계 건축봇 공용). skipLocked: "봇이 건드리지 않기" 건물은 빼기. 실패하면 이유 */
  private mergeBuildings(id: string, by: string, skipLocked: boolean): string | null {
    const b = this.state.buildings.get(id);
    if (!b || this.state.gameOver || !canMerge(b.kind)) return "합칠 수 없는 건물이에요 (창고·화로·농장·채집기만)";
    if (b.progress < 100) return "다 지은 뒤에 합칠 수 있어요";
    if (b.merged >= MERGE.maxTier) return "이미 최고 단계예요";
    if (skipLocked && b.botLock) return "잠근 건물이에요";
    const same: { id: string; d: number }[] = [];
    this.state.buildings.forEach((o, oid) => {
      if (oid === id || o.kind !== b.kind || o.merged !== b.merged || o.progress < 100 || (skipLocked && o.botLock)) return;
      const d = Math.hypot(o.tx - b.tx, o.ty - b.ty);
      if (MERGE.rangeTiles > 0 && d > MERGE.rangeTiles) return;
      same.push({ id: oid, d });
    });
    const need = MERGE.count - 1;
    if (same.length < need) return `같은 단계 ${BUILDINGS[b.kind as BuildingKind].name} ${MERGE.count}개가 있어야 합쳐요 (지금 ${same.length + 1}개)`;
    same.sort((a, c) => a.d - c.d);
    this.applyMerge(id, same.slice(0, need).map((o) => o.id), by);
    return null;
  }

  /**
   * 50단계: 합치기 실제 처리 (사람 · 건축봇 · 자동 공용)
   * 나머지 건물은 사라지고, 그 자리는 건축봇이 기본 단계 건물로 다시 지음 (배치도 칸이면 배치도가)
   */
  private applyMerge(id: string, removeIds: string[], by: string) {
    const b = this.state.buildings.get(id);
    if (!b) return;
    const removed: { kind: BuildingKind; tx: number; ty: number }[] = [];
    for (const oid of removeIds) {
      const o = this.state.buildings.get(oid);
      if (!o) continue;
      removed.push({ kind: o.kind as BuildingKind, tx: o.tx, ty: o.ty });
      this.buildXpAwards.delete(oid);
      this.removeBuilding(oid);
    }
    this.structures.merge(id);
    this.builtAt.set(id, this.gameTime);
    this.updateStorageCap();
    this.broadcast("merged", { id, tier: b.merged, kind: b.kind, by });
    const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
    this.floatAt(c.x, c.y - 24, `✨ ×${mergeMul(b.merged)}`, "#ffd84a");
    this.bots.onMerged({ kind: b.kind as BuildingKind, tx: b.tx, ty: b.ty }, removed);
  }

  /**
   * 50단계: 자동 합치기 — 같은 종류·같은 단계 다 지은 건물이 10개면 하나로.
   * 가장 촘촘한 10개를 고르고, 그 가운데에 가장 가까운 건물이 남음 (나머지 9자리는 빔).
   * 🔒 잠긴 건물 · 사람이 창을 연 건물 · 막 지은 건물(2초 안)은 빼요. 최고 단계는 더 합치지 않음
   */
  private autoMergeCheck() {
    this.mergeDirty = false;
    if (!this.state.bots.autoMerge || this.state.gameOver) return;
    const now = this.gameTime;
    const using = new Set(this.usingBld.values());
    const groups = new Map<string, { id: string; tx: number; ty: number }[]>();
    let young = false;
    this.state.buildings.forEach((b, id) => {
      if (b.progress < 100 || b.botLock || b.merged >= MERGE.maxTier || !canMerge(b.kind) || using.has(id)) return;
      if (now - (this.builtAt.get(id) ?? -Infinity) < MERGE.autoGapMs) {
        young = true;
        return;
      }
      const k = `${b.kind}:${b.merged}`;
      let g = groups.get(k);
      if (!g) groups.set(k, (g = []));
      const size = BUILDINGS[b.kind as BuildingKind]?.size ?? 1;
      g.push({ id, tx: b.tx + size / 2, ty: b.ty + size / 2 });
    });
    let done = 0;
    for (const g of groups.values()) {
      while (g.length >= MERGE.count && done < MERGE.autoPerCheck) {
        const pick = compactGroup(g, MERGE.count);
        let cx = 0;
        let cy = 0;
        for (const o of pick) {
          cx += o.tx / pick.length;
          cy += o.ty / pick.length;
        }
        let keep = pick[0];
        for (const o of pick) if (Math.hypot(o.tx - cx, o.ty - cy) < Math.hypot(keep.tx - cx, keep.ty - cy)) keep = o;
        this.applyMerge(keep.id, pick.filter((o) => o !== keep).map((o) => o.id), "auto");
        const gone = new Set(pick);
        for (let i = g.length - 1; i >= 0; i--) if (gone.has(g[i])) g.splice(i, 1);
        done++;
      }
    }
    // 아직 남았거나(한 번에 2묶음까지) 막 지은 건물이 있으면 다음 검사에 다시
    if (done > 0 || young) this.mergeDirty = true;
  }

  /** 제단: 수호자의 핵 4개로 끝판왕 소환 */
  private handleSummonFinal(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (!p || p.dead || this.state.gameOver || this.adv) return;
    if (this.state.endlessFrom > 0) return client.send("buildError", { reason: "무한 생존 중에는 끝판왕을 다시 부를 수 없어요" });
    if (this.state.finalState !== 0) return client.send("buildError", { reason: "끝판왕이 이미 소환됐어요" });
    if (Math.hypot(p.x - ALTAR.x, p.y - ALTAR.y) > ALTAR.useRange) return client.send("buildError", { reason: "제단 가까이에서 소환할 수 있어요" });
    if (this.state.cores < FINAL.coresNeeded) {
      return client.send("buildError", { reason: `수호자의 핵이 부족해요 (${this.state.cores}/${FINAL.coresNeeded}) — 네 모서리 수호자를 쓰러뜨리세요` });
    }
    this.state.finalState = 1;
    this.monsters.summonFinal();
    const e: FinalSummonEvent = { by: client.sessionId, inMs: FINAL.summonDelayMs };
    this.broadcast("finalSummon", e);
    console.log(`[room ${this.roomId}] final boss summoned by ${p.name}`);
  }

  /** 철거: 누구 건물이든 (팀 공용), 재료 50% 환불 */
  private handleDemolish(client: Client, msg: unknown) {
    const player = this.state.players.get(client.sessionId);
    if (!player || player.dead || this.state.gameOver || typeof msg !== "object" || msg === null) return;
    const { tx, ty } = msg as Record<string, unknown>;
    if (typeof tx !== "number" || typeof ty !== "number") return;

    const entry = this.occupancy.get(`${tx},${ty}`);
    const b = entry && this.state.buildings.get(entry.id);
    if (!entry || !b) return client.send("buildError", { reason: "철거할 건물이 없어요" });
    const cx = (tx + 0.5) * TILE_SIZE;
    const cy = (ty + 0.5) * TILE_SIZE;
    if (Math.hypot(player.x - cx, player.y - cy) > BUILD_RANGE) return client.send("buildError", { reason: "너무 멀어요" });

    // 21단계: 건물은 팀 공용 (누가 지었는지 구별·알림 없음)
    this.gain(refundFor(b.kind as BuildingKind));
    // 철거하면 그 건물로 받은 경험치를 회수 (이미 레벨업에 썼으면 다음 경험치에서 갚음) + 같은 자리 재건설은 한동안 경험치 없음
    const award = this.buildXpAwards.get(entry.id);
    if (award) this.takeBackXp(award.owner, award.xp);
    this.recentDemolish.set(`${b.tx},${b.ty}`, this.gameTime);
    this.removeBuilding(entry.id);
  }

  // ───────────────────────── 18단계: 코인 · 상점 · 가방 ─────────────────────────

  private dropSeq = 1;
  private dropBorn = new Map<string, number>();
  /** 농장 id → 지금까지 자란 시간 (ms) */
  private cropGrowMs = new Map<string, number>();
  private potionTick = 0;
  private yardTick = 0;
  private decorTick = 0;

  private maybeDropCoins(x: number, y: number, elite: boolean) {
    const r = regionIndex(dangerAt(this.adv!.geo, x, y));
    if (!elite && Math.random() >= (COIN.dropChance[r] ?? 0)) return;
    const min = COIN.dropMin[r] ?? 1;
    const max = COIN.dropMax[r] ?? 1;
    const v = (min + Math.floor(Math.random() * (max - min + 1))) * (elite ? COIN.eliteMul : 1);
    this.dropCoins(x, y, v);
  }

  /** 땅에 코인 떨어뜨리기 (너무 많으면 오래된 것부터 치움) */
  private dropCoins(x: number, y: number, v: number) {
    if (v <= 0) return;
    while (this.state.drops.size >= COIN.maxDrops) {
      const oldest = this.dropBorn.keys().next().value;
      if (oldest === undefined) break;
      this.dropBorn.delete(oldest);
      this.state.drops.delete(oldest);
    }
    const d = new CoinDrop();
    d.x = Math.max(0, Math.min(65535, Math.round(x)));
    d.y = Math.max(0, Math.min(65535, Math.round(y)));
    d.v = Math.min(65535, v);
    const id = `c${this.dropSeq++}`;
    this.state.drops.set(id, d);
    this.dropBorn.set(id, this.gameTime);
  }

  /**
   * 25단계: 쓰러지면 팀 가방 코인 일부(난이도별, 쉬움 0)를 그 자리에 떨어뜨림.
   * 한 사람당 가방 하나 — 다시 쓰러지면 앞에 떨어뜨린 가방은 사라짐
   */
  private dropLostBag(p: Player) {
    const frac = THRILL.dropFrac[thrillDiff(this.state.difficulty)];
    const owner = p.name || "플레이어";
    const old = this.state.bags.get(owner);
    const lost = old ? old.v : 0;
    if (old) this.state.bags.delete(owner);
    const v = Math.floor(this.state.coins * frac);
    if (v > 0) {
      this.state.coins -= v;
      const b = new LostBag();
      b.x = Math.max(0, Math.min(65535, Math.round(p.x)));
      b.y = Math.max(0, Math.min(65535, Math.round(p.y)));
      b.v = v;
      b.owner = owner;
      this.state.bags.set(owner, b);
    }
    if (v > 0 || lost > 0) this.broadcast("bagDropped", { owner, v, lost, x: Math.round(p.x), y: Math.round(p.y) });
  }

  /** 25단계: 떨어뜨린 가방 줍기 (팀 누구나) */
  private updateBags() {
    if (this.state.bags.size === 0) return;
    const got: string[] = [];
    this.state.bags.forEach((b, owner) => {
      let by = "";
      this.state.players.forEach((p, pid) => {
        if (!by && !p.dead && !p.picking && Math.hypot(p.x - b.x, p.y - b.y) <= THRILL.bagPickDist) by = pid;
      });
      if (!by) return;
      this.state.coins = Math.min(4_000_000_000, this.state.coins + b.v);
      this.broadcast("bagPicked", { owner, by: this.state.players.get(by)?.name ?? "", v: b.v, x: b.x, y: b.y });
      got.push(owner);
    });
    for (const o of got) this.state.bags.delete(o);
  }

  /** 가까이 가면 자동으로 줍기 (팀 공용) · 오래된 코인은 사라짐 */
  private updateCoins(now: number) {
    if (this.adv) this.updateBags();
    if (this.state.drops.size === 0) return;
    const gone: string[] = [];
    this.state.drops.forEach((d, id) => {
      if (now - (this.dropBorn.get(id) ?? now) > COIN.lifeMs) return void gone.push(id);
      let by = "";
      this.state.players.forEach((p, pid) => {
        if (!by && !p.dead && !p.picking && Math.hypot(p.x - d.x, p.y - d.y) <= COIN.pickupDist) by = pid;
      });
      if (!by) return;
      // 21단계 환생 "반짝 코인": 주운 사람 기준
      const luck = (this.runtime.get(by)?.levels.coin_luck ?? 0) * SPECIAL.coinLuckPerLv + (this.runtime.get(by)?.gear.coin ?? 0) / 100;
      this.state.coins += Math.max(d.v, Math.round(d.v * (1 + luck)));
      this.broadcast("coinPick", { id, by, v: d.v, x: d.x, y: d.y });
      gone.push(id);
    });
    for (const id of gone) {
      this.state.drops.delete(id);
      this.dropBorn.delete(id);
    }
  }

  /** 완성된 상점 (가운데 좌표) — 가까이(SHOP.range) 있으면 */
  private shopNear(p: { x: number; y: number }): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    this.state.buildings.forEach((b) => {
      if (b.kind !== "shop" || b.progress < 100) return;
      const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
      if (Math.hypot(p.x - c.x, p.y - c.y) <= SHOP.range) best = c;
    });
    return best;
  }

  private bagAdd(p: Player, key: string, n: number) {
    p.bag.set(key, Math.min(SHOP.maxStack, (p.bag.get(key) ?? 0) + n));
  }

  private bagTake(p: Player, key: string, n = 1): boolean {
    const have = p.bag.get(key) ?? 0;
    if (have < n) return false;
    if (have === n) p.bag.delete(key);
    else p.bag.set(key, have - n);
    return true;
  }

  private hasFreeTicket(p: Player, kind: string) {
    return BUILDINGS[kind as BuildingKind]?.category === "decor" && (p.bag.get(FREE_PREFIX + kind) ?? 0) > 0;
  }

  private useFreeTicket(client: Client, p: Player, kind: string) {
    this.bagTake(p, FREE_PREFIX + kind);
    client.send("notice", { text: `🎟️ 꾸미기 설치권으로 ${BUILDINGS[kind as BuildingKind].name}을(를) 공짜로 지었어요` });
  }

  /** 상점: 사기 (코인 → 가방) */
  private handleShopBuy(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    if (!p || !this.adv || p.dead || p.picking) return;
    const { item, n } = (msg ?? {}) as { item?: unknown; n?: unknown };
    if (!isItemId(item)) return;
    const count = Math.max(1, Math.min(SHOP.maxBuy, Math.floor(Number(n) || 1)));
    if (!this.shopNear(p)) return client.send("buildError", { reason: "상점 가까이에서만 살 수 있어요" });
    if ((p.bag.get(item) ?? 0) + count > SHOP.maxStack) return client.send("buildError", { reason: `가방에 ${ITEMS[item].name}이(가) 너무 많아요 (최대 ${SHOP.maxStack}개)` });
    // 19단계: 마을 예쁨 점수가 높으면 할인
    const price = foxPrice(beautyPrice(itemPrice(item, this.state.deals.split(",")), this.state.beauty), p.cls) * count;
    if (this.state.coins < price) return client.send("buildError", { reason: `코인이 부족해요 (${price}개 필요, 지금 ${this.state.coins}개)` });
    this.state.coins -= price;
    this.bagAdd(p, item, count);
    client.send("shopDone", { kind: "buy", item, n: count, coins: price });
  }

  /** 상점: 회복식 사기 (코인 → 팀 창고) */
  private handleShopBuyMeal(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    if (!p || !this.adv || p.dead || p.picking) return;
    const count = Math.max(1, Math.min(SHOP.maxBuy, Math.floor(Number((msg as { n?: unknown } | null)?.n) || 1)));
    if (!this.shopNear(p)) return client.send("buildError", { reason: "상점 가까이에서만 살 수 있어요" });
    if (this.state.meal + count > this.state.storageCap) return client.send("buildError", { reason: "보관 공간이 없어요 (창고를 지으세요)" });
    const price = foxPrice(beautyPrice(SHOP_MEAL.price, this.state.beauty), p.cls) * count;
    if (this.state.coins < price) return client.send("buildError", { reason: `코인이 부족해요 (${price}개 필요, 지금 ${this.state.coins}개)` });
    this.state.coins -= price;
    this.gain({ meal: count });
    client.send("shopDone", { kind: "buyMeal", item: "meal", n: count, coins: price });
  }

  /** 상점: 팔기 (팀 창고 자원·농작물 → 코인) */
  private handleShopSell(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    if (!p || !this.adv || p.dead || p.picking) return;
    const { res, n } = (msg ?? {}) as { res?: unknown; n?: unknown };
    if (typeof res !== "string" || !(res in SELL_PRICES)) return;
    const id = res as ResourceType;
    if (!this.shopNear(p)) return client.send("buildError", { reason: "상점 가까이에서만 팔 수 있어요" });
    const count = Math.min(this.state[id], Math.max(1, Math.floor(Number(n) || 1)));
    if (this.state[id] <= 0) return client.send("buildError", { reason: `${RESOURCE_TYPES[id].label}이(가) 없어요` });
    const value = sellValue(id, count);
    if (value < 1) return client.send("buildError", { reason: `너무 적어서 코인이 안 돼요 (${RESOURCE_TYPES[id].label} ${Math.ceil(1 / (SELL_PRICES[id] ?? 1))}개부터)` });
    // 코인으로 바꾸지 못하는 나머지는 팔지 않음 (예: 목재 1개당 0.2 → 5개 단위)
    const used = Math.min(count, Math.ceil(value / (SELL_PRICES[id] ?? 1) - 1e-9));
    this.state[id] -= used;
    this.state.coins += value;
    client.send("shopDone", { kind: "sell", res: id, n: used, coins: value });
  }

  /** 가방 물건 쓰기 */
  private handleUseItem(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    if (!p || !this.adv || p.dead || p.picking || this.state.gameOver) return;
    const { item, owned } = (msg ?? {}) as { item?: unknown; owned?: unknown };
    if (!isItemId(item)) return;
    if ((p.bag.get(item) ?? 0) <= 0) return client.send("buildError", { reason: `가방에 ${ITEMS[item].name}이(가) 없어요` });
    const err = this.applyItem(client, p, item, owned);
    if (err) return client.send("buildError", { reason: err });
    this.bagTake(p, item);
  }

  /** 물건 효과. 못 쓰면 이유 (그때는 물건이 줄지 않음) */
  private applyItem(client: Client, p: Player, item: ItemId, owned: unknown): string | null {
    const sid = client.sessionId;
    const crop = cropOfSeed(item);
    if (crop) {
      // 가장 가까운 빈 농장
      let best: { id: string; b: Building; d: number } | null = null;
      let ripe = false;
      this.state.buildings.forEach((b, id) => {
        if (b.kind !== "farm" || b.progress < 100) return;
        const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
        const d = Math.hypot(p.x - c.x, p.y - c.y);
        if (d > FARM_PLANT_DIST) return;
        if (b.crop) return void (ripe = true);
        if (!best || d < best.d) best = { id, b, d };
      });
      if (!best) return ripe ? "이 농장에는 이미 뭔가 자라고 있어요" : "농장 가까이에서 심을 수 있어요 (농장을 먼저 지으세요)";
      const t = best as { id: string; b: Building };
      t.b.crop = crop;
      t.b.grow = 0;
      this.cropGrowMs.set(t.id, 0);
      const c = buildingCenter("farm", t.b.tx, t.b.ty, TILE_SIZE);
      this.floatAt(c.x, c.y - 20, `🌱 ${ITEMS[item].name.replace(" 씨앗", "")} 심었어요`, "#9be89b", sid);
      return null;
    }
    switch (item) {
      case "potion_heal": {
        if (p.hp >= p.maxHp) return "체력이 가득 찼어요";
        const healed = Math.min(POTION.heal, p.maxHp - p.hp);
        p.hp += healed;
        this.floatAt(p.x, p.y - 30, `❤️ +${healed}`, "#ff8fb0", sid);
        return null;
      }
      case "potion_speed":
        p.speedSec = POTION.speed.sec;
        this.floatAt(p.x, p.y - 30, `⚡ 빨라졌어요 (${POTION.speed.sec}초)`, "#ffe066", sid);
        return null;
      case "potion_power":
        p.powerSec = POTION.power.sec;
        this.floatAt(p.x, p.y - 30, `🌟 강해졌어요 (${POTION.power.sec}초)`, "#ffd0ff", sid);
        return null;
      case "pet_cookie": {
        const pet = this.state.pets.get(sid);
        if (!pet) return "펫이 없어요 (몬스터를 길들여 보세요)";
        this.pets.cheer(sid, PET_TREAT.cookie.sec * 1000);
        this.floatAt(pet.x, pet.y - 24, "🍪 냠냠! 신났어요", "#ffd9a0");
        return null;
      }
      case "pet_jelly": {
        const pet = this.state.pets.get(sid);
        if (!pet) return "펫이 없어요 (몬스터를 길들여 보세요)";
        this.pets.gainXp(sid, PET_TREAT.jellyXp);
        this.floatAt(pet.x, pet.y - 24, `🍮 펫 경험치 +${PET_TREAT.jellyXp}`, "#a8e8ff");
        return null;
      }
      case "gift_hat": {
        const have = new Set(Array.isArray(owned) ? owned.filter((h): h is string => typeof h === "string") : []);
        // 21단계: 환생 꾸미기 상점 모자는 선물로 안 나옴
        const left = HAT_IDS.filter((h) => !have.has(h) && (HATS[h] as { shop?: number }).shop === undefined && !(HATS[h] as { special?: string }).special);
        if (left.length === 0) return "모자를 이미 다 가지고 있어요!";
        const hat = left[Math.floor(Math.random() * left.length)];
        client.send("gotHat", { hat });
        return null;
      }
      case "deco_box": {
        // 펫 마당 울타리·그릇은 빼고 진짜 꾸미기만
        const kinds = buildingsIn("decor").filter((k) => k.startsWith("deco_"));
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        this.bagAdd(p, FREE_PREFIX + kind, 1);
        client.send("gotDeco", { kind });
        return null;
      }
      case "teleport_scroll":
        // 26단계: 포탈 두루마리 (귀환 두루마리 대신) — 그 자리에 파란 포탈 + 마을에 주황 포탈
        return this.openPortal(sid, p);
    }
    return "쓸 수 없는 물건이에요";
  }

  /** 요리: 농작물 2개 (당근 → 딸기 → 해바라기 순서로 있는 것부터). 모자라면 null */
  private cropMealCost(count = CROP_MEAL_COST): Partial<Stock> | null {
    const cost: Partial<Stock> = {};
    let need = count;
    for (const c of CROP_IDS) {
      const take = Math.min(need, this.state[c]);
      if (take > 0) cost[c] = take;
      need -= take;
      if (need === 0) return cost;
    }
    return null;
  }

  /** 농장: 심은 농작물 자라기 (아기 구름 근처면 빨리) → 다 자라면 지나가는 사람이 수확 (팀 창고, 보관 한도 무시) */
  private updateFarms() {
    const greenMul = 1 + this.teamBestLevel("green_thumb") * SPECIAL.greenThumbPerLv;
    for (const [id, ms] of this.cropGrowMs) {
      const b = this.state.buildings.get(id);
      if (!b || !b.crop || !(b.crop in CROPS)) {
        this.cropGrowMs.delete(id);
        continue;
      }
      const def = CROPS[b.crop as CropId];
      const c = buildingCenter(b.kind, b.tx, b.ty, TILE_SIZE);
      if (ms < def.growMs) {
        const next = Math.min(def.growMs, ms + TICK_MS * this.pets.farmBoost(c.x, c.y) * greenMul);
        this.cropGrowMs.set(id, next);
        b.grow = Math.floor((next / def.growMs) * 100);
        continue;
      }
      if (b.grow !== 100) b.grow = 100;
      let by = "";
      this.state.players.forEach((p, pid) => {
        if (!by && !p.dead && Math.hypot(p.x - c.x, p.y - c.y) <= FARM_HARVEST_DIST + PLAYER_RADIUS) by = pid;
      });
      if (!by) continue;
      const crop = b.crop as CropId;
      this.state[crop] += def.yield;
      b.crop = "";
      b.grow = 0;
      this.cropGrowMs.delete(id);
      this.broadcast("cropHarvest", { x: Math.round(c.x), y: Math.round(c.y), crop, n: def.yield, by });
      this.floatAt(c.x, c.y - 24, `${RESOURCE_TYPES[crop].icon} +${def.yield}`, "#ffe066");
    }
  }

  /** 물약 남은 시간 (1초마다) */
  private updatePotions() {
    this.potionTick += TICK_MS;
    if (this.potionTick < 1000) return;
    this.potionTick -= 1000;
    this.state.players.forEach((p) => {
      if (p.speedSec > 0) p.speedSec--;
      if (p.powerSec > 0) p.powerSec--;
    });
  }

  // ───────────────────────── 16단계: 모험 모드 ─────────────────────────

  /** AdventureWorld 가 자원 상태를 바꿀 때 쓰는 함수들 */
  private advContext() {
    return {
      state: this.state,
      monsters: this.monsters,
      world: this.world,
      now: () => this.gameTime,
      hurtPlayer: (id: string, amount: number) => this.damagePlayer(id, amount, { raw: true }),
      loadNode: (n: ChunkNode, alive: boolean, respawnAt?: number) => {
        if (this.resourceById.has(n.id)) return;
        // 건물이 있는 칸이면 (자원 위에 지었던 자리) 올리지 않음
        if (this.occupancy.has(`${Math.floor(n.x / TILE_SIZE)},${Math.floor(n.y / TILE_SIZE)}`)) return;
        const node = new ResourceNode();
        node.kind = n.kind;
        node.x = n.x;
        node.y = n.y;
        node.hp = alive ? RESOURCES[n.kind].hp : 0;
        node.alive = alive;
        this.state.resources.set(n.id, node);
        const entry: ResourceEntry = { id: n.id, node, x: n.x, y: n.y, r: nodeRadius(n.kind) };
        this.resourceEntries.push(entry);
        this.resourceById.set(n.id, entry);
        this.resourceGrid.insert(entry);
        if (!alive && respawnAt !== undefined) this.respawnAt.set(n.id, respawnAt);
        if (alive) this.monsters.markDirty();
      },
      unloadNode: (id: string) => {
        const entry = this.resourceById.get(id);
        if (!entry) return undefined;
        const out = { alive: entry.node.alive, respawnAt: this.respawnAt.get(id) };
        this.removeResource(entry);
        return out;
      },
      loadedDead: () => [...this.respawnAt.entries()],
      broadcast: (type: string, message: unknown) => this.broadcast(type, message),
      onCampConquered: (site: AdvSiteDef, by: string) => this.onCampConquered(site, by),
      onStoneLit: (site: AdvSiteDef, by: string) => {
        const e: StoneLitEvent = { id: site.id, region: site.region, by: this.state.players.get(by)?.name ?? "" };
        this.broadcast("stoneLit", e);
        void this.saveGame("auto").catch(() => undefined);
      },
      onRegionFound: (region: number, by: string) => {
        // 26단계: 지역 첫 발견 환생 포인트 (팀이 처음 찾았을 때 한 번)
        const points = ADV_REBIRTH.regionFoundPerRegion * region;
        this.grantRebirth(`region-${region}`, points, `${REGIONS[region]?.name ?? ""} 첫 발견`);
        const e: RegionFoundEvent = { region, by: this.state.players.get(by)?.name ?? "", points };
        this.broadcast("regionFound", e);
      },
    };
  }

  /** 25단계: 달님이 쓰는 것 */
  private moonContext() {
    return {
      state: this.state,
      monsters: this.monsters,
      now: () => this.gameTime,
      broadcast: (type: string, message: unknown) => this.broadcast(type, message),
      onRebirth: (tag: string, points: number, label: string) => this.grantRebirth(tag, points, label),
      damagePlayer: (id: string, amount: number) => this.damagePlayer(id, amount),
      chillPlayer: (id: string, ms: number) => {
        const p = this.state.players.get(id);
        const rt = this.runtime.get(id);
        if (!p || !rt || p.dead) return;
        rt.chillUntil = Math.max(rt.chillUntil, this.gameTime + ms);
        p.chilled = true;
      },
      pushPlayer: (id: string, dx: number, dy: number) => {
        const p = this.state.players.get(id);
        if (!p || p.dead) return;
        const q = moveCircle(p.x, p.y, dx, dy, PLAYER_RADIUS, this.world);
        p.x = Math.max(EDGE_MARGIN, Math.min(this.mapPx - EDGE_MARGIN, q.x));
        p.y = Math.max(EDGE_MARGIN, Math.min(this.mapPx - EDGE_MARGIN, q.y));
      },
      onDown: (e: MoonEndingEvent) => {
        this.state.coins += e.coins;
        // 27단계: 달님 = 확정 영웅 이상
        if (this.moon) this.dropGearAll(this.moon.pos().x, this.moon.pos().y + 60, 14, GEAR_DROP.moonMinR);
        void this.saveGame("auto").catch(() => undefined);
      },
    };
  }

  private setupAdventure(world: AdventureWorld, savedRivals?: unknown) {
    this.adv = world;
    this.setupRivalsAdventure(world, savedRivals);
    this.mapTiles = world.mapTiles;
    this.mapPx = world.geo.mapPx;
    this.world.mapPx = this.mapPx;
    this.state.mode = "adventure";
    this.state.mapWidth = this.mapPx;
    this.state.mapHeight = this.mapPx;
    this.state.villageX = Math.round(world.geo.villageX);
    this.state.villageY = Math.round(world.geo.villageY);
    // 25단계: 최종 보스 (새 세계는 가득 찬 체력, 불러오면 load 가 덮어씀)
    this.moon = new MoonBoss(this.moonContext(), world.geo);
    // 길찾기: 플레이어 둘레 약 44칸까지만 (몬스터는 그보다 가까이에서 생김)
    this.monsters.configureMap(world.mapTiles, 44);
    this.autosaveAt = this.gameTime + ADV.saveIntervalMs;
    this.fieldEvents.reset();
  }

  // ───────────────────────── 26단계: 더 몰아치게 (필드 이벤트 · 콤보) ─────────────────────────

  private fieldEventContext(): FieldEventContext {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const room = this;
    return {
      state: this.state,
      monsters: this.monsters,
      now: () => this.gameTime,
      broadcast: (type, message) => this.broadcast(type, message),
      get adventure() {
        return !!room.adv;
      },
      difficulty: () => this.state.difficulty as "easy" | "normal" | "hard" | "nightmare" | "hell",
      spotOk: (x, y) => this.eventSpotOk(x, y),
      standable: (x, y) => !isStuck(x, y, PLAYER_RADIUS + 2, this.world, "monster", 0.5),
      regionAt: (x, y) => {
        if (!this.adv) return undefined;
        const danger = dangerAt(this.adv.geo, x, y);
        const index = regionIndex(danger);
        const reg = REGIONS[index];
        return { index, danger, roll: () => rollMonster(reg, Math.random()), mul: { hp: reg.hpMul, dmg: reg.dmgMul }, eliteChance: reg.eliteChance };
      },
      survivalRoll: () => this.monsters.rollSurvival(),
      dayInfo: () => ({
        day: this.state.phase === "day",
        frac: this.state.phaseDuration > 0 ? 1 - this.state.phaseLeft / this.state.phaseDuration : 0,
        leftMs: this.state.phaseLeft,
        dayNum: this.state.day,
      }),
      hurtPlayer: (id, amount) => this.damagePlayer(id, amount, { raw: true }),
      openLoot: (by, kind, region, x, y) => this.openLoot(by, kind, region, x, y),
      mysteryJackpot: (by, x, y) => this.mysteryJackpot(by, x, y),
    };
  }

  /** 이벤트를 열어도 되는 자리: 모험은 마을·보스 굴·AI 마을·진지 안전 구역 밖, 생존은 건물에서 떨어진 곳 */
  private eventSpotOk(x: number, y: number): boolean {
    if (x < 96 || y < 96 || x > this.mapPx - 96 || y > this.mapPx - 96) return false;
    const adv = this.adv;
    if (adv) {
      const safe = (ADV.safeRadiusTiles + 6) * TILE_SIZE;
      if (Math.hypot(x - adv.geo.villageX, y - adv.geo.villageY) < safe) return false;
      if (inLair(adv.geo, x, y, 8)) return false;
      return !adv.nearRival(x, y, 4) && !adv.inCampSafeZone(x, y) && !adv.inRivalSafeZone(x, y);
    }
    let ok = true;
    this.state.buildings.forEach((b) => {
      if (ok && Math.hypot((b.tx + 0.5) * TILE_SIZE - x, (b.ty + 0.5) * TILE_SIZE - y) < TILE_SIZE * 4) ok = false;
    });
    return ok;
  }

  /** 보물상자: 모험은 코인 + 물건 (연 사람 가방), 생존은 자원 · 모두 경험치 */
  private openLoot(by: string, kind: LootKind, region: number, x: number, y: number) {
    const K = LOOT.kinds[kind];
    const p = this.state.players.get(by);
    const xp = K.xp + K.xpPerRegion * region;
    let coins = 0;
    const items: string[] = [];
    let res: Partial<Stock> = {};
    if (this.adv) {
      coins = K.coins + K.coinsPerRegion * region;
      this.state.coins += coins;
      for (let i = 0; i < K.items; i++) {
        const item = LOOT.items[Math.floor(Math.random() * LOOT.items.length)];
        if (p) this.bagAdd(p, item, 1);
        items.push(item);
      }
    } else {
      const a = Math.round(K.res * (1 + this.state.day * 0.15));
      res = this.gain({ wood: a, stone: a, ore: Math.round(a * 0.4), food: Math.round(a * 0.6) });
    }
    this.state.players.forEach((_q, id) => this.addXp(id, xp));
    let points = 0;
    if (K.rebirth > 0) {
      points = K.rebirth + (this.adv ? Math.floor(region / 2) : Math.floor(this.state.day / 5));
      this.grantRebirth(`loot-${kind}-${this.lootSeq++}`, points, K.name);
    }
    this.broadcast("lootOpened", { kind, name: K.name, by: p?.name ?? "", x: Math.round(x), y: Math.round(y), xp, coins, items, res, points });
  }

  /** 55단계 미스터리 상자 대박 (1%): 모든 자원을 창고 한도까지 + 가끔 장비 · 큰 축하 */
  private mysteryJackpot(by: string, x: number, y: number) {
    const want: Partial<Stock> = {};
    for (const id of RESOURCE_TYPE_IDS) if (id !== "meal") want[id] = Math.max(0, this.state.storageCap - this.state[id]);
    const res = this.gain(want);
    const p = this.state.players.get(by);
    this.broadcast("mysteryJackpot", { by: p?.name ?? "", x: Math.round(x), y: Math.round(y), res, cap: this.state.storageCap });
    this.dropGearAll(x, y + 24, this.gearPowerAt(x, y) + 1, 1, GEAR_DROP.mystery);
  }

  /** 연속 처치 콤보: 빠르게 이어 잡으면 경험치 보너스, 큰 콤보는 코인(모험)·자원(생존) + 화면 연출 */
  private comboKill(by: string, kind: MonsterKind, elite: boolean) {
    const now = this.gameTime;
    let c = this.combos.get(by);
    if (!c || now - c.at > COMBO.windowMs) c = { n: 0, at: now, best: c?.best ?? 0 };
    c.n++;
    c.at = now;
    c.best = Math.max(c.best, c.n);
    this.combos.set(by, c);
    const bonus = comboBonus(c.n);
    if (bonus > 0) this.addXp(by, Math.max(1, Math.round(killXp(kind, elite) * bonus)), true);
    const mi = COMBO.milestones.indexOf(c.n);
    let big: { coins: number; res: number; xp: number } | undefined;
    if (mi >= 0) {
      big = { coins: 0, res: 0, xp: COMBO.milestoneXp[mi] };
      this.addXp(by, big.xp);
      if (this.adv) {
        big.coins = COMBO.milestoneCoins[mi];
        this.state.coins += big.coins;
      } else {
        big.res = COMBO.milestoneRes[mi];
        this.gain({ wood: big.res, stone: big.res });
      }
      const name = this.state.players.get(by)?.name ?? "";
      const client = this.clients.find((x) => x.sessionId === by);
      this.broadcast("comboBig", { by: name, n: c.n }, client ? { except: client } : undefined);
    }
    if (c.n >= COMBO.showFrom) this.clients.find((x) => x.sessionId === by)?.send("combo", { n: c.n, bonus: Math.round(bonus * 100), windowMs: COMBO.windowMs, big });
  }

  // ───────────────────────── 22단계: AI 라이벌 마을 ─────────────────────────

  private rivalContext(): RivalContext {
    return {
      monsters: this.monsters,
      now: () => this.gameTime,
      playerSpots: () => {
        const out: { x: number; y: number }[] = [];
        this.state.players.forEach((p) => {
          if (!p.picking) out.push({ x: p.x, y: p.y });
        });
        return out;
      },
      onSolidChanged: () => this.monsters.markDirty(),
      onHallDown: (v, by) => this.onRivalHallDown(v, by),
      broadcast: (type, message) => this.broadcast(type, message),
      // 26단계: 전초기지 (영토 확장)
      outpostSpotOk: (x, y, rTiles) => this.outpostSpotOk(x, y, rTiles),
      outpostGoal: (v) => this.outpostGoal(v),
      onOutpostBuilt: (v, op) => this.onOutpostBuilt(v, op),
      onOutpostDown: (v, op, by) => this.onOutpostDown(v, op, by),
      onOutpostLost: (v, op, winner) => {
        this.broadcast("outpostLost", { key: v.key, winner: winner.key, x: Math.round(op.x), y: Math.round(op.y) });
        console.log(`[room ${this.roomId}] outpost ${v.key}#${op.n} lost to ${winner.key}`);
      },
      onWar: (a, b, x, y) => this.broadcast("rivalWar", { a: a.key, b: b.key, x, y }),
    };
  }

  // ── 26단계: 전초기지 (AI 영토 확장) ──

  /** 전초기지를 지을 수 있는 자리 (맵 안 · 우리 마을/기지 · 달님 둥지 · 진지/돌 · 항복한 마을에서 떨어짐) */
  private outpostSpotOk(x: number, y: number, rTiles: number): boolean {
    const T = TILE_SIZE;
    const margin = (rTiles + 4) * T;
    const mapPx = this.mapTiles * T;
    if (x < margin || y < margin || x > mapPx - margin || y > mapPx - margin) return false;
    const adv = this.adv;
    if (adv) {
      const g = adv.geo;
      // 27단계: 우리 마을 건설 구역 근처에는 짓지 않음 (영토가 건설 구역에 닿지 않게)
      if (Math.hypot(x - g.villageX, y - g.villageY) < (ADV.buildRadiusTiles + OUTPOST.territory + 8) * T) return false;
      if (inLair(g, x, y, OUTPOST.territory + 6)) return false;
      for (const st of adv.sites) if (Math.hypot(st.x - x, st.y - y) < (rTiles + 10) * T) return false;
      if (adv.inRivalSafeZone(x, y)) return false;
      return true;
    }
    // 생존: 우리 기지 (맵 가운데) 와 건물에서 떨어짐
    const c = mapPx / 2;
    // 70단계: 수호자 보스 구역(11시·1시·5시·7시) 안에는 짓지 않음 (전초기지 영토까지 구역에 닿지 않게)
    if (inBossZone(x, y, (Math.max(rTiles, OUTPOST.survival.territory) + 2) * T)) return false;
    if (Math.hypot(x - c, y - c) < OUTPOST.survival.baseClearTiles * T) return false;
    let near = false;
    this.state.buildings.forEach((b) => {
      if (!near && Math.hypot((b.tx + 0.5) * T - x, (b.ty + 0.5) * T - y) < (OUTPOST.survival.territory + 6) * T) near = true;
    });
    return !near;
  }

  /** 뻗어 나갈 방향: 모험 = 가장 가까운 (항복 안 한) 이웃 마을, 생존 = 우리 기지에서 먼 쪽 */
  private outpostGoal(v: RivalVillage): { x: number; y: number; toward: boolean } | null {
    if (!this.adv) return { x: (this.mapTiles * TILE_SIZE) / 2, y: (this.mapTiles * TILE_SIZE) / 2, toward: false };
    let best: RivalVillage | null = null;
    let bd = Infinity;
    for (const w of this.rivals?.villages ?? []) {
      if (w === v || w.surrendered) continue;
      const d = Math.hypot(w.cx - v.cx, w.cy - v.cy);
      if (d < bd) {
        bd = d;
        best = w;
      }
    }
    return best ? { x: best.cx, y: best.cy, toward: true } : null;
  }

  /** 새 전초기지: 그 자리 자원 치우기 + 알림 */
  private onOutpostBuilt(v: RivalVillage, op: Outpost) {
    const r = (OUTPOST.wallR + 2) * TILE_SIZE;
    for (const e of [...this.resourceEntries]) if (Math.abs(e.x - op.x) < r && Math.abs(e.y - op.y) < r) this.removeResource(e);
    this.broadcast("outpostBuilt", { key: v.key, x: Math.round(op.x), y: Math.round(op.y), count: v.outposts.length });
    console.log(`[room ${this.roomId}] outpost ${v.key}#${op.n} at ${op.tx},${op.ty} (${v.outposts.length})`);
  }

  /** 플레이어가 전초기지 깃발을 부숨: 땅을 되찾고 보상 (코인 · 모두 경험치 · 환생 포인트) */
  private onOutpostDown(v: RivalVillage, op: Outpost, by: string) {
    // 27단계: 전초기지 깃발 = 보통 확률로 장비
    this.dropGearAll(op.x, op.y + 30, v.mult, 0, GEAR_DROP.outpostFlag);
    const R = OUTPOST.reward;
    const m = v.mult;
    const coins = this.adv ? Math.round(R.coinsPerMult * m) : 0;
    this.state.coins += coins;
    const xp = Math.round(R.xpPerMult * m);
    this.state.players.forEach((_p, id) => this.addXp(id, xp));
    const points = Math.round(R.rebirthBase + R.rebirthPerMult * m);
    this.grantRebirth(`op-${v.key}-${op.n}`, points, `${RIVALS[v.key].name} 전초기지`);
    const name = this.state.players.get(by)?.name ?? "";
    this.broadcast("outpostDown", { key: v.key, by: name, coins, xp, points, x: Math.round(op.x), y: Math.round(op.y) });
    this.floatAt(op.x, op.y - 40, `🚩 ${RIVALS[v.key].name} 전초기지 무너짐!`, "#ffe9a0");
    console.log(`[room ${this.roomId}] outpost ${v.key}#${op.n} destroyed by ${name || "?"}`);
  }

  /** 55-12단계: 운영자 기능을 쓴 판은 환생 점수 없음 (알림만 한 번) */
  private sendRebirth(client: Client, r: RebirthReward) {
    if (this.state.adminUsed) {
      client.send("notice", { text: "🛠 운영자 기능을 쓴 판이라 환생 점수·업적·기록이 없어요" });
      return;
    }
    client.send("rebirthReward", r);
  }

  /** 26단계: 환생 포인트 주기 (게임 오버 창 없이 · 같은 보상 두 번 X) */
  private grantRebirth(tag: string, points: number, label: string) {
    if (points <= 0) return;
    for (const client of this.clients) {
      const p = this.state.players.get(client.sessionId);
      if (!p) continue;
      const r: RebirthReward = {
        rewardId: `${this.roomId}-${this.gameNumber}-${tag}-${client.sessionId}`,
        survivedDays: 0, kills: 0, base: points, catchUp: 0, total: points, myLevel: p.level, teamAverage: p.level,
        bonus: label,
      };
      this.sendRebirth(client, r);
    }
  }

  /** 모험 모드: 6곳 (저장된 숫자 상태 그대로) */
  private setupRivalsAdventure(world: AdventureWorld, saved?: unknown) {
    this.rivals = new RivalSystem(this.rivalContext());
    this.rivals.headStart = true;
    this.rivals.outpostsOn = true;
    world.extraRival = (x, y, pad) => this.rivals?.outpostNear(x, y, pad) === true;
    const prev = RivalSystem.readSaved(saved);
    this.state.rivals.clear();
    for (const key of RIVAL_KEYS) {
      const t = rivalHallTile(key, world.mapTiles);
      const v = this.rivals.add(key, t.tx, t.ty, RIVALS[key].mult, prev.get(key));
      // 항복한 마을: 안전 구역 + 순간이동 돌 (저장에서 다시)
      if (v.surrendered) world.rivalSurrendered(v.key, v.cx, v.cy);
      // 27단계: 옛 저장의 항복한 마을도 5일 뒤 재건
      if (v.surrendered && !v.quietUntilDay) v.quietUntilDay = this.state.day + REBUILD.days;
    }
    this.syncRivalSites();
  }

  /** state.rivals (지도 · 경쟁 · 무너진 촌장 집) */
  private syncRivalSites() {
    if (!this.rivals) return;
    const enemy = this.state.difficulty === "hard" || this.state.difficulty === "nightmare" || this.state.difficulty === "hell";
    for (const v of this.rivals.villages) {
      let site = this.state.rivals.get(v.key);
      if (!site) {
        site = new RivalSite();
        site.x = Math.round(v.cx);
        site.y = Math.round(v.cy);
        this.state.rivals.set(v.key, site);
      }
      const mult10 = Math.min(255, Math.round(v.mult * 10));
      if (site.mult10 !== mult10) site.mult10 = mult10;
      if (site.surrendered !== v.surrendered) site.surrendered = v.surrendered;
      if (site.built !== v.built) site.built = v.built;
      if (site.level !== v.level) site.level = v.level;
      const prog = rivalProgress(v.built, v.level, v.mult);
      if (site.progress !== prog) site.progress = prog;
      const rel = enemy ? "enemy" : "rival";
      if (site.relation !== rel) site.relation = rel;
      // 23단계 생존: 다시 살아나는 날 · 27단계 모험: 재건하는 날
      const revive = v.surrendered ? v.quietUntilDay : 0;
      if (site.reviveDay !== revive) site.reviveDay = revive;
      if (site.territory !== v.fort.territory) site.territory = v.fort.territory;
      const tier = fortressTier(v.level, v.fortMult);
      if (site.tier !== tier) site.tier = tier;
      const turrets = Math.min(255, this.rivals.turretCount(v));
      if (site.turrets !== turrets) site.turrets = turrets;
    }
    this.syncOutposts();
  }

  /** 26단계: state.outposts (지도 영토 · 싸움) */
  private syncOutposts() {
    const rivals = this.rivals;
    if (!rivals) return;
    const seen = new Set<string>();
    const r = rivals.survivalOutposts ? OUTPOST.survival.territory : OUTPOST.territory;
    for (const v of rivals.villages) {
      for (const op of v.outposts) {
        const k = `${v.key}:${op.n}`;
        seen.add(k);
        let o = this.state.outposts.get(k);
        if (!o) {
          o = new OutpostSite();
          o.key = v.key;
          o.x = Math.round(op.x);
          o.y = Math.round(op.y);
          o.r = r;
          this.state.outposts.set(k, o);
        }
        const core = Math.max(1, Math.min(100, Math.round(rivals.coreOf(op) * 100)));
        if (o.core !== core) o.core = core;
        const war = op.war ?? "";
        if (o.war !== war) o.war = war;
      }
    }
    if (this.state.outposts.size !== seen.size) for (const k of [...this.state.outposts.keys()]) if (!seen.has(k)) this.state.outposts.delete(k);
  }

  /** 건설 구역 검사: 모험 마을 구역 · 22단계 생존 모드 꼬마용 마을 땅 */
  private buildZoneCheck(): ((tx: number, ty: number) => string | null) | undefined {
    const adv = this.adv;
    const rivals = this.rivals;
    if (!adv && !rivals) return undefined;
    return (tx, ty) => {
      // 36단계: AI 마을 땅에도 지을 수 있음 — AI 건물 바로 위와 바로 옆 1칸만 막음
      if (rivals && rivals.buildingNear(tx, ty, 1)) {
        const v = rivals.territoryOf((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE);
        return `${v ? RIVALS[v.key].name : "AI 마을"} 건물 바로 옆이라 지을 수 없어요`;
      }
      if (!adv) return null;
      // 모험: 원래는 우리 마을 둘레에만 지을 수 있지만, AI 마을 땅 안이면 (옆 1칸 밖) 지을 수 있음
      const z = adv.zoneCheck(tx, ty);
      if (z && rivals?.territoryOf((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE) && z.startsWith("마을 건설 구역 밖")) return null;
      return z;
    };
  }

  // ── 22단계: 생존 모드 악몽 전용 — 꼬마용 마을 (맵 12시) ──
  private survMultDay = 0;

  /** 새 판 · 이어하기: 악몽이면 꼬마용 마을 (아니면 없음) */
  private setupSurvivalRival(saved?: SavedRival) {
    if (this.rivals) for (const v of this.rivals.villages) this.monsters.removeRival(v.team);
    this.rivals = undefined;
    this.state.rivals.clear();
    this.survMultDay = 0;
    if (this.adv || !hasSurvivalRival(this.state.difficulty)) {
      this.monsters.markDirty();
      return;
    }
    const sr = SURVIVAL_RIVAL;
    this.rivals = new RivalSystem(this.rivalContext());
    this.rivals.alwaysLoaded = true;
    this.rivals.respawnMs = sr.respawnMs;
    this.rivals.outpostsOn = true;
    this.rivals.survivalOutposts = true;
    const hx = Math.floor(this.mapTiles / 2);
    // 25단계: 요새 모양은 7일차 세기(이중 성벽)로 고정 — 세기가 날마다 올라도 계획이 바뀌지 않게
    const v = this.rivals.add(sr.key, hx, sr.tyFromTop, survivalRivalMult(this.state.day, this.state.difficulty), saved && saved.key === sr.key ? saved : undefined, sr.multEnd);
    this.survMultDay = this.state.day;
    // 마을 자리의 나무·돌은 치움
    const r = v.fort.clear * TILE_SIZE;
    for (const e of [...this.resourceEntries]) if (Math.abs(e.x - v.cx) < r && Math.abs(e.y - v.cy) < r) this.removeResource(e);
    this.syncRivalSites();
    console.log(`[room ${this.roomId}] nightmare: dragon village x${v.mult} (built ${v.built}, lv ${v.level}${v.surrendered ? `, quiet until day ${v.quietUntilDay}` : ""})`);
  }

  /**
   * 매 틱: 날짜만큼 세기, 조용한 날이 끝나면 처음부터.
   * 27단계: AI 팀은 우리 기지로 쳐들어오지 않음 — 12시 자기 땅에서만 성장하고, 우리가 들어가야 싸움
   */
  private updateSurvivalRival() {
    const v = this.rivals?.villages[0];
    if (!v || this.state.gameOver) return;
    const day = this.state.day;
    if (this.survMultDay !== day) {
      this.survMultDay = day;
      v.mult = survivalRivalMult(day, this.state.difficulty);
    }
    if (v.surrendered) {
      if (day >= v.quietUntilDay) {
        this.rivals!.resetVillage(v);
        v.quietUntilDay = 0;
        // 23단계: 다시 살아남 → 알림 (12시 자기 땅에서 다시 자람)
        this.broadcast("rivalRevive", { key: v.key, day });
        console.log(`[room ${this.roomId}] dragon village revived on day ${day}`);
      }
    }
  }

  /** 27단계 모험: 항복한 마을이 재건하는 날 아침 → 경고 + 다시 기지 (세기 한 단계 위) · 하루 전 미리 알림 */
  private rebuildWarned = new Set<string>();
  private updateRivalRebuild() {
    const adv = this.adv;
    if (!adv || !this.rivals || this.state.phase !== "day" || this.state.gameOver) return;
    const day = this.state.day;
    for (const v of this.rivals.villages) {
      if (!v.surrendered || !v.quietUntilDay) continue;
      const soonKey = `${v.key}-${v.quietUntilDay}`;
      if (day === v.quietUntilDay - 1 && !this.rebuildWarned.has(soonKey)) {
        this.rebuildWarned.add(soonKey);
        this.broadcast("rivalRebuild", { key: v.key, soon: true, mult: rebuiltMult(RIVALS[v.key].mult, v.rebuilds + 1) });
      }
      if (day < v.quietUntilDay) continue;
      this.rivals.rebuild(v, RIVALS[v.key].mult);
      adv.rivalRebuilt(v.cx, v.cy);
      this.broadcast("rivalRebuild", { key: v.key, soon: false, mult: v.mult, times: v.rebuilds });
      console.log(`[room ${this.roomId}] rival ${v.key} rebuilt x${v.mult} (${v.rebuilds})`);
      this.syncRivalSites();
    }
  }

  /** 디버그: 장비 떨어질 확률 배율 */
  private gearLuck = 1;
  /** 27단계: 모두에게 각자 한 개씩 장비 (각자 따로 보이고, 자기 것만 주움) */
  private dropGearAll(x: number, y: number, power: number, minR = 0, chance = 1) {
    this.state.players.forEach((p, sid) => {
      if (p.picking || Math.random() >= chance * this.gearLuck) return;
      const r = rollRarity(power, minR);
      this.gear.drop(sid, x, y, r, p.cls);
    });
  }

  /** 27단계: 몬스터 쪽 세기 (모험: 지역 위험도 · 생존: 날짜) */
  private gearPowerAt(x: number, y: number) {
    if (this.adv) return 1 + regionIndex(dangerAt(this.adv.geo, x, y)) * 1.6;
    return 1 + this.state.day * 0.5;
  }

  /** 생존 모드: 촌장 집을 부숨 → 큰 보상 + 이틀 조용 (그 뒤 처음부터 다시) */
  private onSurvivalHallDown(v: RivalVillage, by: string) {
    // 27단계: 본부 확정 장비 — 부활할 때마다 한 단계씩 낮아짐 (첫 번째 영웅 이상 → 희귀 → 고급)
    const mins = GEAR_DROP.survivalHallMinR;
    this.dropGearAll(v.cx, v.cy + 40, v.mult, mins[Math.min(v.hallDowns, mins.length - 1)]);
    v.hallDowns++;
    this.rivals!.surrender(v);
    v.quietUntilDay = this.state.day + SURVIVAL_RIVAL.quietDays;
    const reward = { ...SURVIVAL_RIVAL.reward } as Record<string, number>;
    for (const [id, amount] of Object.entries(reward) as [keyof Stock, number][]) this.state[id] += amount;
    this.state.players.forEach((_p, id) => this.addXp(id, SURVIVAL_RIVAL.rewardXp));
    const name = this.state.players.get(by)?.name ?? "";
    this.broadcast("rivalSurrender", { key: v.key, by: name, reward, xp: SURVIVAL_RIVAL.rewardXp, quietDays: SURVIVAL_RIVAL.quietDays });
    this.floatAt(v.cx, v.cy - 60, `🏳️ ${RIVALS[v.key].name} 촌장 집 무너짐!`, "#ffe9a0");
    console.log(`[room ${this.roomId}] dragon village hall down on day ${this.state.day} (quiet until day ${v.quietUntilDay})`);
    this.syncRivalSites();
  }

  /** 촌장 집이 무너짐 → 항복: 큰 보상 (코인 · 팀 창고 자원 · 모두 경험치 · 환생 포인트) + 안전 구역 + 순간이동 돌 */
  private onRivalHallDown(v: RivalVillage, by: string) {
    if (!this.rivals) return;
    if (!this.adv) return this.onSurvivalHallDown(v, by);
    // 27단계: 촌장 집 = 확정 장비 (센 마을일수록 높은 등급 · 꼬마용 금빛 요새 영웅 이상 · 재건한 마을은 더 높게)
    const G = GEAR_DROP.hall;
    let minR = v.key === "dragon" ? GEAR_DROP.dragonHallMinR : v.mult >= G.strongMult ? G.strongMinR : G.minR;
    minR = Math.min(4, minR + v.rebuilds * GEAR_DROP.rebuildBonusR);
    this.dropGearAll(v.cx, v.cy + 40, v.mult, minR);
    v.hallDowns++;
    this.rivals.surrender(v);
    // 27단계: 5일 뒤 아침에 재건 (그때까지 안전 구역)
    v.quietUntilDay = this.state.day + REBUILD.days;
    const name = this.state.players.get(by)?.name ?? "";
    const m = v.mult;
    const coins = Math.round(RIVAL_SURRENDER.coinsPerMult * m);
    const reward: Record<string, number> = {};
    for (const [id, amount] of Object.entries(RIVAL_SURRENDER.reward)) reward[id] = Math.round(amount * m);
    for (const [id, amount] of Object.entries(reward) as [keyof Stock, number][]) this.state[id] += amount;
    this.state.coins += coins;
    const xp = Math.round(RIVAL_SURRENDER.xpPerMult * m);
    this.state.players.forEach((_p, id) => this.addXp(id, xp));
    const points = Math.round(RIVAL_SURRENDER.rebirthPerMult * m);
    this.adv?.rivalSurrendered(v.key, v.cx, v.cy);
    this.broadcast("rivalSurrender", { key: v.key, by: name, coins, reward, xp, points });
    // 환생 포인트 (게임 오버 창 없이, 같은 보상 두 번 X)
    for (const client of this.clients) {
      const p = this.state.players.get(client.sessionId);
      if (!p) continue;
      const r: RebirthReward = {
        rewardId: `${this.roomId}-${this.gameNumber}-rival-${v.key}-${client.sessionId}`,
        survivedDays: 0, kills: 0, base: points, catchUp: 0, total: points, myLevel: p.level, teamAverage: p.level,
        bonus: `${RIVALS[v.key].name} 항복`,
      };
      this.sendRebirth(client, r);
    }
    this.floatAt(v.cx, v.cy - 60, `🏳️ ${RIVALS[v.key].name} 항복!`, "#ffe9a0");
    console.log(`[room ${this.roomId}] rival ${v.key} surrendered`);
    this.syncRivalSites();
    void this.saveGame("auto").catch(() => undefined);
  }

  /** 모험 모드 새 세계: 마을 들판에서 첫날 아침 */
  private newAdventure() {
    this.gameNumber++;
    this.gear.clearDrops();
    this.flames = [];
    for (const id of RESOURCE_TYPE_IDS) this.state[id] = id === "meal" || RESOURCE_TYPES[id].hideWhenZero ? 0 : config.startResources;
    this.updateStorageCap();
    this.state.gameOver = false;
    this.restoring = true; // 첫날 아침: 하루 경험치·자동 저장 건너뜀
    this.startDay(config.startDay);
    this.restoring = false;
    console.log(`[room ${this.roomId}] 🗺️ adventure world ${this.mapTiles}x${this.mapTiles} tiles (seed ${this.adv!.seed}) "${this.state.villageName}"`);
  }

  /** 모험 모드 밤: 몬스터 웨이브 없이 어두워지기만 (들판 몬스터가 조금 더 자주) */
  private startAdventureNight() {
    this.state.phase = "night";
    this.state.phaseDuration = config.nightMs;
    this.state.phaseLeft = config.nightMs;
    this.state.dawnVote = false;
  }

  // ── 26단계: 포탈 두루마리 ──
  /** 플레이어가 지금 들어가 있는 포탈 ("주인:b" / "주인:o") — 들어가는 순간에만 넘어감 */
  private inPortal = new Map<string, string>();

  /** 포탈 열기: 쓴 사람 앞에 파랑, 마을에 주황 (이미 열린 내 포탈은 닫고 새로) */
  private openPortal(sid: string, p: Player): string | null {
    const adv = this.adv!;
    const g = adv.geo;
    if (Math.hypot(p.x - g.villageX, p.y - g.villageY) < ADV.safeRadiusTiles * TILE_SIZE) return "마을 안에서는 포탈이 필요 없어요";
    const blue = findFreeSpot(p.x, p.y - PORTAL.openOffset, 20, this.world, "player") ?? { x: p.x, y: p.y - PORTAL.openOffset };
    this.closePortal(sid, true);
    // 마을 주황 포탈: 마을 가운데 둘레에 사람마다 다른 자리
    const used = new Set<number>();
    this.state.portals.forEach((q) => used.add(Math.round(Math.atan2(q.oy - g.villageY, q.ox - g.villageX) * 10)));
    let orange = { x: g.villageX, y: g.villageY + PORTAL.villageRing };
    for (let i = 0; i < 12; i++) {
      const a = Math.PI / 2 + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6);
      if (used.has(Math.round(a * 10))) continue;
      const x = g.villageX + Math.cos(a) * PORTAL.villageRing;
      const y = g.villageY + Math.sin(a) * PORTAL.villageRing;
      orange = findFreeSpot(x, y, 20, this.world, "player") ?? { x, y };
      break;
    }
    const st = new PortalState();
    st.name = p.name;
    st.bx = Math.round(blue.x);
    st.by = Math.round(blue.y);
    st.ox = Math.round(orange.x);
    st.oy = Math.round(orange.y);
    this.state.portals.set(sid, st);
    this.broadcast("portalOpened", { owner: sid, name: p.name, bx: st.bx, by: st.by });
    return null;
  }

  private closePortal(owner: string, quiet = false) {
    const st = this.state.portals.get(owner);
    if (!st) return;
    this.state.portals.delete(owner);
    for (const [id, k] of this.inPortal) if (k.startsWith(owner + ":")) this.inPortal.delete(id);
    if (!quiet) this.broadcast("portalClosed", { owner, name: st.name, bx: st.bx, by: st.by, ox: st.ox, oy: st.oy });
  }

  /** 매 틱: 포탈에 들어간 사람은 반대쪽으로 (주인이 마을에서 돌아가면 닫힘) */
  private updatePortals() {
    if (this.state.portals.size === 0) {
      if (this.inPortal.size > 0) this.inPortal.clear();
      return;
    }
    const r = PORTAL.enterRadius;
    this.state.players.forEach((p, id) => {
      if (p.dead || p.picking) return;
      let hit: { owner: string; side: "b" | "o"; st: PortalState } | null = null;
      this.state.portals.forEach((st, owner) => {
        if (hit) return;
        if (Math.abs(p.x - st.bx) < r && Math.abs(p.y - st.by) < r && Math.hypot(p.x - st.bx, p.y - st.by) < r) hit = { owner, side: "b", st };
        else if (Math.abs(p.x - st.ox) < r && Math.abs(p.y - st.oy) < r && Math.hypot(p.x - st.ox, p.y - st.oy) < r) hit = { owner, side: "o", st };
      });
      if (!hit) {
        this.inPortal.delete(id);
        return;
      }
      const h = hit as { owner: string; side: "b" | "o"; st: PortalState };
      const key = `${h.owner}:${h.side}`;
      if (this.inPortal.get(id) === key) return; // 이미 서 있던 포탈 (도착한 자리)
      const to = h.side === "b" ? { x: h.st.ox, y: h.st.oy } : { x: h.st.bx, y: h.st.by };
      const arrive = findFreeSpot(to.x, to.y + PORTAL.arriveOffset, 14, this.world, "player") ?? { x: to.x, y: to.y + PORTAL.arriveOffset };
      const e: TeleportEvent = { id, x1: Math.round(p.x), y1: Math.round(p.y), x2: Math.round(arrive.x), y2: Math.round(arrive.y) };
      p.x = arrive.x;
      p.y = arrive.y;
      this.unstick(p);
      this.broadcast("teleport", e);
      this.adv!.syncChunksNow();
      this.monsters.markDirty();
      this.inPortal.set(id, `${h.owner}:${h.side === "b" ? "o" : "b"}`);
      this.clients.find((c) => c.sessionId === id)?.send("portalUsed", { toVillage: h.side === "b", owner: h.st.name });
      // 연 사람이 마을에서 원래 자리로 돌아가면 닫힘
      if (h.side === "o" && h.owner === id) this.closePortal(h.owner);
    });
  }

  private updateAdventure(now: number) {
    this.adv!.update(TICK_MS);
    this.updatePortals();
    this.moon?.update(TICK_MS);
    this.updateCoins(now);
    this.updateFarms();
    this.updatePotions();
    this.updateYard();
    // 쓰러진 사람: 몇 초 뒤 침대(내 침대 우선) 또는 마을에서 부활
    this.state.players.forEach((p, id) => {
      const rt = this.runtime.get(id);
      if (!p.dead || !rt || rt.reviveAt === undefined || now < rt.reviveAt) return;
      rt.reviveAt = undefined;
      p.dead = false;
      this.grantSafe(id);
      p.hp = p.maxHp;
      p.poisoned = false;
      p.chilled = false;
      const bed = this.structures.spawnPointFor(id, p);
      const spot = bed ?? this.adv!.villageSpot();
      p.x = spot.x;
      p.y = spot.y;
      this.unstick(p);
      this.adv!.syncChunksNow();
      this.monsters.markDirty();
      this.clients.find((c) => c.sessionId === id)?.send("advRevived", { bed: !!bed });
    });
    // 몇 주 동안 이어서 할 수 있게 자주 저장 (압축해서 저장소에)
    if (now >= this.autosaveAt) {
      this.autosaveAt = now + ADV.saveIntervalMs;
      if (this.state.players.size > 0) void this.saveGame("auto").catch(() => undefined);
    }
  }

  /** 마을 표지판: 이름 바꾸기 (누구나) */
  private handleRenameVillage(client: Client, msg: unknown) {
    const p = this.state.players.get(client.sessionId);
    if (!this.adv || !p) return;
    const name = sanitizeVillageName((msg as { name?: unknown } | null)?.name);
    if (!name) return client.send("buildError", { reason: "마을 이름을 입력하세요" });
    if (name === this.state.villageName) return;
    this.state.villageName = name;
    this.broadcast("notice", { text: `🏡 ${p.name}님이 마을 이름을 "${name}"(으)로 바꿨어요` });
    void this.saveGame("auto").catch(() => undefined);
  }

  /** 측정용: 지금 저장하면 압축 크기 */
  private packedSaveSize() {
    return packSave(this.buildSave()).length;
  }

  // ───────────────────────── 맵 생성 ─────────────────────────

  /** 나무/돌을 랜덤 배치. 상태에 들어가므로 모든 클라이언트가 같은 맵을 본다. */
  /** outside: 21단계 옛 저장을 넓은 맵으로 옮겼을 때 — 이 사각형(옛 맵) 바깥에만 채움 */
  private generateResources(outside?: { x0: number; y0: number; x1: number; y1: number }) {
    const center = MAP_SIZE / 2;
    const margin = EDGE_MARGIN;
    if (!outside) {
      this.resourceGrid.clear();
      this.resourceEntries = [];
      this.resourceById.clear();
    }
    // 21단계: 맵이 넓어진 만큼 자원도 (옛 맵 바깥만 채울 때는 그 넓이만큼)
    const areaFrac = outside ? 1 - ((outside.x1 - outside.x0) * (outside.y1 - outside.y0)) / (MAP_SIZE * MAP_SIZE) : 1;

    for (const kind of Object.keys(RESOURCES) as ResourceKind[]) {
      const def = RESOURCES[kind];
      const want = Math.round(def.count * RESOURCE_COUNT_MUL * areaFrac);
      let made = 0;
      for (let attempt = 0; made < want && attempt < want * 50; attempt++) {
        const x = Math.round(margin + Math.random() * (MAP_SIZE - margin * 2));
        const y = Math.round(margin + Math.random() * (MAP_SIZE - margin * 2));
        if (outside && x > outside.x0 && x < outside.x1 && y > outside.y0 && y < outside.y1) continue;
        // 시작 지점(중앙) 주변은 드물게 (shared/src/data/world.ts)
        const dist = Math.hypot(x - center, y - center);
        if (Math.random() >= resourceDensityAt(dist)) continue;
        // 희귀 광석은 바깥쪽에만 (minDist: 중앙~가장자리 비율)
        if (def.minDist && dist / center < def.minDist) continue;
        // 제단 둘레는 비워 둠 · 65단계: 수호자 보스 구역 안은 처음에 자원 없음 (보스를 잡으면 생김)
        if (Math.hypot(x - ALTAR.x, y - ALTAR.y) < 90) continue;
        if (config.nests && NESTS.some((n) => Math.hypot(x - n.x, y - n.y) < BOSS_ZONE.nestRadius)) continue;
        // 자원끼리 겹치지 않고 사이로 지나갈 틈을 둔다
        // 21단계: 맵이 넓어져서 격자로 가까운 것만 검사 (예전: 전부 검사)
        let blocked = false;
        const tx = Math.floor(x / TILE_SIZE);
        const ty = Math.floor(y / TILE_SIZE);
        this.resourceGrid.query(x, y, def.radius + 40 + PLAYER_RADIUS * 2 + 6, (e: ResourceEntry) => {
          if (blocked) return;
          // 자원끼리 겹치지 않고 사이로 지나갈 틈 · 한 칸에 자원 하나 (길찾기 격자와 맞추기 위해)
          if (Math.hypot(e.x - x, e.y - y) < e.r + def.radius + PLAYER_RADIUS * 2 + 6) blocked = true;
          else if (Math.floor(e.x / TILE_SIZE) === tx && Math.floor(e.y / TILE_SIZE) === ty) blocked = true;
        });
        if (blocked) continue;
        // 옛 저장을 옮겼을 때: 건물 자리는 비움
        if (outside && this.occupancy.has(`${tx},${ty}`)) continue;

        const node = new ResourceNode();
        node.kind = kind;
        node.x = x;
        node.y = y;
        node.hp = def.hp;
        const id = `r${this.nextResourceId++}`;
        this.state.resources.set(id, node);
        const entry = { id, node, x, y, r: def.radius };
        this.resourceEntries.push(entry);
        this.resourceById.set(id, entry);
        this.resourceGrid.insert(entry);
        made++;
      }
    }
  }

  /**
   * 65단계: 보스 구역(index 번 둥지)에 고급 자원이 솟아남 — 수호자를 처치했을 때 · 운영자 시험
   * 금·수정·구리 많이, 나무·돌 조금 (ZONE_LOOT). 건물·사람·다른 자원과 겹치지 않는 자리에만.
   */
  private bloomZone(index: number): number {
    const n = NESTS[index];
    if (!n) return 0;
    const r0 = ZONE_LOOT.innerR;
    const r1 = BOSS_ZONE.nestRadius - ZONE_LOOT.edgePad;
    const made: ZoneBloomEvent["nodes"] = [];
    for (const [kind, count] of Object.entries(ZONE_LOOT.counts) as [ResourceKind, number][]) {
      const def = RESOURCES[kind];
      let k = 0;
      for (let attempt = 0; k < count && attempt < count * 80; attempt++) {
        const a = Math.random() * Math.PI * 2;
        // 넓이가 고르게 퍼지도록 (반지름 제곱근)
        const d = Math.sqrt(r0 * r0 + Math.random() * (r1 * r1 - r0 * r0));
        const x = Math.round(n.x + Math.cos(a) * d);
        const y = Math.round(n.y + Math.sin(a) * d);
        if (x < EDGE_MARGIN || y < EDGE_MARGIN || x > this.mapPx - EDGE_MARGIN || y > this.mapPx - EDGE_MARGIN) continue;
        const tx = Math.floor(x / TILE_SIZE);
        const ty = Math.floor(y / TILE_SIZE);
        if (this.occupancy.has(`${tx},${ty}`)) continue;
        let blocked = false;
        this.resourceGrid.query(x, y, def.radius + 40 + PLAYER_RADIUS * 2 + 6, (e: ResourceEntry) => {
          if (blocked) return;
          if (Math.hypot(e.x - x, e.y - y) < e.r + def.radius + PLAYER_RADIUS * 2 + 6) blocked = true;
          else if (Math.floor(e.x / TILE_SIZE) === tx && Math.floor(e.y / TILE_SIZE) === ty) blocked = true;
        });
        if (blocked) continue;
        this.state.players.forEach((p) => {
          if (Math.hypot(p.x - x, p.y - y) < def.radius + PLAYER_RADIUS + 8) blocked = true;
        });
        if (blocked) continue;
        const node = new ResourceNode();
        node.kind = kind;
        node.x = x;
        node.y = y;
        node.hp = def.hp;
        const id = `r${this.nextResourceId++}`;
        this.state.resources.set(id, node);
        const entry = { id, node, x, y, r: def.radius };
        this.resourceEntries.push(entry);
        this.resourceById.set(id, entry);
        this.resourceGrid.insert(entry);
        made.push({ id, kind, x, y });
        k++;
      }
    }
    if (made.length === 0) return 0;
    this.monsters.markDirty();
    const e: ZoneBloomEvent = { index, x: n.x, y: n.y, r: BOSS_ZONE.nestRadius, nodes: made };
    this.broadcast("zoneBloom", e);
    return made.length;
  }

  /** 65단계: 다 캔 자원이 다시 생기는 시간 — 처치한 보스 구역 안이면 더 느리게 */
  private resRespawnMs(node: { x: number; y: number }, base: number): number {
    if (!config.nests || this.adv) return base;
    const inZone = NESTS.some((n, i) => this.state.guardiansDown & (1 << i) && Math.hypot(node.x - n.x, node.y - n.y) < BOSS_ZONE.nestRadius);
    return inZone ? Math.round(base * ZONE_LOOT.respawnMul) : base;
  }

  private findSpawnPoint() {
    const center = MAP_SIZE / 2;
    for (let attempt = 0; attempt < 200; attempt++) {
      const spread = 80 + attempt * 4;
      const x = center + (Math.random() - 0.5) * spread;
      const y = center + (Math.random() - 0.5) * spread;
      const pushed = moveStep(x, y, { x: 0, y: 0 }, 0, this.world);
      if (Math.hypot(pushed.x - x, pushed.y - y) < 0.01) return { x, y };
    }
    return { x: center, y: center };
  }

  private nextFreeColor(): number {
    const used = new Set<number>();
    this.state.players.forEach((p) => used.add(p.color));
    for (let i = 0; i < this.maxClients; i++) {
      if (!used.has(i)) return i;
    }
    return 0;
  }


  // ───────────────────────── 10단계: 판 저장·이어하기 ─────────────────────────

  /** 불러오는 중 (startDay 의 자동 저장·능력 선택 건너뜀) */
  private restoring = false;

  private snapshotPlayer(p: Player, rt: PlayerRuntime, sessionId: string): SavedPlayer {
    return {
      pid: rt.pid,
      name: p.name,
      // 64단계: 주 직업 · 보조 직업 (보조로 바꿔 쓰던 중이어도 주 직업이 cls)
      cls: p.onSub ? p.cls2 : p.cls,
      cls2: (p.onSub ? p.cls : p.cls2) || undefined,
      subKeep: p.subKeep || undefined,
      perks: Array.from(p.perks),
      perkVer: PERK_VERSION,
      perkPending: p.perkPending + (p.perkOptions.length > 0 ? 1 : 0),
      kills: p.kills,
      direct: rt.directKills || undefined,
      hunger: p.hunger,
      x: Math.round(this.dim?.homes.get(sessionId)?.x ?? p.x),
      y: Math.round(this.dim?.homes.get(sessionId)?.y ?? p.y),
      hp: p.dead ? p.maxHp : p.hp,
      secondLife: p.secondLife,
      lv: p.lv,
      xp: p.xp,
      pet: this.pets.kindOf(sessionId),
      petXp: this.state.pets.get(sessionId)?.xp || undefined,
      petName: this.state.pets.get(sessionId)?.name || undefined,
      petMood: this.state.pets.get(sessionId)?.mood,
      petHidden: this.pets.isHidden(sessionId) || undefined,
      yard: this.pets.restingKeys(sessionId).map((k) => this.pets.data(k)!).filter(Boolean),
      bag: p.bag.size > 0 ? Object.fromEntries(p.bag.entries()) : undefined,
      gear: this.gear.save(sessionId),
    };
  }

  /** 지금 상태 → 저장 데이터 */
  private buildSave(): SaveData {
    const pidOf = new Map<string, string>();
    this.runtime.forEach((rt, sid) => pidOf.set(sid, rt.pid));
    const players: SavedPlayer[] = [...this.absent.values()];
    this.state.players.forEach((p, sid) => {
      const rt = this.runtime.get(sid);
      if (rt) players.push(this.snapshotPlayer(p, rt, sid));
    });
    const stock: Record<string, number> = {};
    for (const id of RESOURCE_TYPE_IDS) stock[id] = this.state[id];
    return {
      version: SAVE_VERSION,
      code: this.roomId,
      savedAt: Date.now(),
      day: this.state.day,
      stock,
      weaponLevel: this.state.weaponLevel,
      difficulty: this.state.difficulty,
      noRebirth: this.state.noRebirth || undefined,
      mapTiles: this.adv ? undefined : MAP_TILES,
      guardiansDown: this.state.guardiansDown,
      cores: this.state.cores,
      // 53단계: 무한 생존 상태
      endless: this.state.endlessFrom > 0 ? { from: this.state.endlessFrom, pts: Object.fromEntries(this.clearPts), sky: this.skyDone || undefined, skyNow: this.skyNowSave() } : undefined,
      adminUsed: this.state.adminUsed || undefined,
      runId: this.runId,
      playMs: Math.round(this.playMs),
      nextBuildingId: this.nextBuildingId,
      nextResourceId: this.nextResourceId,
      score: { helper: this.scoreHelper, bosses: this.scoreBosses },
      // 16단계 모험 모드: 자원은 씨앗으로 다시 만들 수 있어서 adventure 에 바뀐 것만
      resources: this.adv ? [] : [...this.state.resources.entries()].map(([id, n]) => ({ id, kind: n.kind, x: n.x, y: n.y, hp: n.hp, alive: n.alive })),
      adventure: this.adv
        ? { ...this.adv.toSave(this.state.villageName), coins: this.state.coins, rivals: this.rivals?.toSave(), bags: [...this.state.bags].map(([o, b]) => [o, b.x, b.y, b.v] as [string, number, number, number]), moon: this.moon?.toSave() }
        : undefined,
      survivalRival: !this.adv ? this.rivals?.toSave()[0] : undefined,
      coins: !this.adv ? this.state.coins : undefined,
      bots: this.bots.save(),
      buildings: [...this.state.buildings.entries()].map(([id, b]) => ({
        id, kind: b.kind, tx: b.tx, ty: b.ty, hp: b.hp, maxHp: b.maxHp, level: b.level,
        baseMaxHp: this.structures.baseMaxHpOf(id) ?? b.maxHp,
        progress: this.structures.progressOf(id) ?? b.progress / 100,
        owner: pidOf.get(b.owner) ?? b.owner,
        ...(b.crop ? { crop: b.crop, grow: this.cropGrowMs.get(id) ?? 0 } : {}),
        ...(b.rot ? { rot: b.rot } : {}),
        ...(b.letter ? { letter: true } : {}),
        ...(b.fill ? { fill: b.fill } : {}),
        ...(b.ore ? { ore: b.ore } : {}),
        ...(b.merged ? { merged: b.merged } : {}),
        ...(b.botLock ? { botLock: true } : {}),
        ...(this.structures.isGold(id) ? { gold: true } : {}),
      })),
      players,
    };
  }

  /** 저장 (차례대로). 게임 오버면 하지 않음 */
  private saveGame(reason: "dawn" | "exit" | "leave" | "auto" | "endless"): Promise<SaveData | null> {
    if (this.runClosed) return Promise.resolve(null);
    if (this.state.gameOver) return Promise.resolve(null);
    const tb = performance.now();
    const data = this.buildSave();
    prof.once("save.build", performance.now() - tb);
    if (data.players.length === 0) return Promise.resolve(null);
    const meta: SaveMeta = { code: data.code, day: data.day, savedAt: data.savedAt, players: data.players.map((p) => p.name), cores: data.cores, difficulty: data.difficulty, noRebirth: data.noRebirth };
    if (data.endless) meta.endless = endlessDay(data.day, data.endless.from); // 53단계: 이어하기 목록에 "무한 n일째"
    if (this.adv) {
      meta.mode = "adventure";
      meta.villageName = this.state.villageName;
    }
    const job = this.saving.then(async () => {
      const t0 = performance.now();
      await saves.save(data, meta);
      console.log(`[room ${this.roomId}] 💾 saved (${reason}) day ${data.day}, ${Math.round(lastPack.json / 1024)}KB (압축 ${Math.round(lastPack.packed / 1024)}KB), ${Math.round(performance.now() - t0)}ms → ${saves.kind}`);
      this.broadcast("saved", { ...meta, reason });
      return data;
    });
    this.saving = job.catch((err) => {
      console.error(`[room ${this.roomId}] save failed (${reason})`, err);
      this.broadcast("saveError", { reason: "저장하지 못했어요 (저장소 연결 실패)" });
    });
    return job;
  }

  /** 일시정지 메뉴 "저장하고 나가기": 저장이 끝나면 그 사람에게 알려줌 (나가는 건 클라이언트) */
  private async handleSaveAndExit(client: Client) {
    if (this.state.gameOver) return client.send("saveError", { reason: "끝난 판은 저장할 수 없어요" });
    try {
      const data = await this.saveGame("exit");
      client.send("savedExit", { code: this.roomId, day: data?.day ?? this.state.day });
    } catch {
      client.send("saveError", { reason: "저장하지 못했어요. 잠시 뒤 다시 해 보세요" });
    }
  }

  /** 저장 데이터 → 새 방 (아침부터 다시) */
  private restore(data: SaveData) {
    this.restoring = true;
    // 21단계: 생존 맵이 넓어짐 → 옛 저장(100칸)은 새 맵 가운데로 옮기고, 넓어진 바깥에 자원을 새로 채움
    const shiftTiles = !data.adventure && !data.mapTiles ? Math.floor((MAP_TILES - OLD_MAP_TILES) / 2) : 0;
    if (shiftTiles > 0) {
      const d = shiftTiles * TILE_SIZE;
      data = {
        ...data,
        resources: data.resources.map((r) => ({ ...r, x: r.x + d, y: r.y + d })),
        buildings: data.buildings.map((b) => ({ ...b, tx: b.tx + shiftTiles, ty: b.ty + shiftTiles })),
        players: data.players.map((p) => ({ ...p, x: p.x + d, y: p.y + d })),
      };
    }
    this.monsters.clearAll();
    this.occupancy.clear();
    this.structures.clear();
    this.respawnAt.clear();
    this.resourceGrid.clear();
    this.resourceEntries = [];
    this.resourceById.clear();
    this.gameNumber++;

    // 16단계 모험 모드: 세계 (자원은 청크를 불러올 때 씨앗 + 바뀐 것으로)
    if (data.adventure) {
      this.state.villageName = sanitizeVillageName(data.adventure.villageName) || ADV.defaultVillageName;
      this.setupAdventure(AdventureWorld.fromSave(this.advContext(), data.adventure), data.adventure.rivals);
      this.state.coins = Math.max(0, Math.floor(Number(data.adventure.coins) || 0));
      this.state.bags.clear();
      for (const t of data.adventure.bags ?? []) {
        if (!Array.isArray(t) || typeof t[0] !== "string") continue;
        const b = new LostBag();
        b.owner = t[0].slice(0, 24);
        b.x = Math.max(0, Math.min(65535, t[1] | 0));
        b.y = Math.max(0, Math.min(65535, t[2] | 0));
        b.v = Math.max(0, Math.min(4_000_000_000, Math.floor(Number(t[3]) || 0)));
        if (b.v > 0) this.state.bags.set(b.owner, b);
      }
      this.moon?.load(data.adventure.moon);
    }
    // 자원 (맵)
    for (const r of data.adventure ? [] : data.resources) {
      const def = RESOURCES[r.kind as ResourceKind];
      if (!def) continue;
      const node = new ResourceNode();
      node.kind = r.kind;
      node.x = r.x;
      node.y = r.y;
      node.hp = Math.max(0, Math.min(def.hp, r.hp));
      node.alive = r.alive;
      this.state.resources.set(r.id, node);
      const entry = { id: r.id, node, x: r.x, y: r.y, r: def.radius };
      this.resourceEntries.push(entry);
      this.resourceById.set(r.id, entry);
      this.resourceGrid.insert(entry);
      if (!r.alive) this.respawnAt.set(r.id, this.gameTime + def.respawnMs * (0.3 + Math.random() * 0.7));
    }
    this.nextResourceId = Math.max(data.nextResourceId, data.resources.length + 1);
    const fillOutside = shiftTiles > 0 ? { x0: shiftTiles * TILE_SIZE, y0: shiftTiles * TILE_SIZE, x1: (shiftTiles + OLD_MAP_TILES) * TILE_SIZE, y1: (shiftTiles + OLD_MAP_TILES) * TILE_SIZE } : undefined;

    // 건물 (레벨·건설 진행 포함)
    for (const sb of data.buildings) {
      if (!isBuildingKind(sb.kind) || buildingTiles(sb.kind, sb.tx, sb.ty).some((t) => this.occupancy.has(`${t.tx},${t.ty}`))) continue;
      const b = new Building();
      b.kind = sb.kind;
      b.tx = sb.tx;
      b.ty = sb.ty;
      b.level = Math.max(1, Math.min(UPGRADE_MAX_LEVEL, sb.level || 1));
      b.maxHp = Math.max(1, Math.min(65000, sb.maxHp));
      b.hp = Math.max(1, Math.min(b.maxHp, sb.hp));
      b.owner = sb.owner;
      this.structures.restore(sb.id, b, sb.baseMaxHp || b.maxHp, sb.progress);
      if (sb.gold === true) this.structures.setGold(sb.id); // 64단계: 장인의 손길은 영구
      // 18단계: 농장에 심어 둔 농작물
      if (sb.kind === "farm" && typeof sb.crop === "string" && sb.crop in CROPS) {
        b.crop = sb.crop;
        const ms = Math.max(0, Math.min(CROPS[sb.crop as CropId].growMs, Number(sb.grow) || 0));
        this.cropGrowMs.set(sb.id, ms);
        b.grow = Math.floor((ms / CROPS[sb.crop as CropId].growMs) * 100);
      }
      // 19단계: 꾸미기 돌림 · 우체통 편지 · 밥그릇
      b.rot = sb.rot === 1 ? 1 : 0;
      b.letter = sb.kind === "deco_mailbox" && sb.letter === true;
      b.fill = sb.kind === "bowl_food" ? Math.max(0, Math.min(65535, Math.floor(Number(sb.fill) || 0))) : 0;
      // 21단계: 화로 광석 · 합친 단계
      b.ore = sb.kind === "furnace" && typeof sb.ore === "string" && (FURNACE_ORES as readonly string[]).includes(sb.ore) ? sb.ore : "";
      b.merged = keepsMerged(sb.kind) ? Math.max(0, Math.min(MERGE.maxTier, Number(sb.merged) | 0)) : 0;
      b.botLock = sb.botLock === true;
      this.state.buildings.set(sb.id, b);
      for (const t of buildingTiles(sb.kind, sb.tx, sb.ty)) this.occupancy.set(`${t.tx},${t.ty}`, { id: sb.id, kind: sb.kind });
    }
    this.nextBuildingId = Math.max(data.nextBuildingId, data.buildings.length + 1);
    if (fillOutside) this.generateResources(fillOutside);

    for (const id of RESOURCE_TYPE_IDS) this.state[id] = Math.max(0, Math.round(data.stock[id] ?? 0));
    this.state.weaponLevel = Math.max(0, Math.min(WEAPON_UPGRADES.length, data.weaponLevel | 0));
    this.state.difficulty = isGameDifficulty(data.difficulty) ? data.difficulty : "normal";
    this.state.noRebirth = data.noRebirth === true;
    this.state.guardiansDown = data.guardiansDown & 0x0f;
    this.scoreHelper = Math.max(0, Number(data.score?.helper) || 0);
    this.scoreBosses = Math.max(0, Number(data.score?.bosses) || 0);
    this.state.cores = Math.max(0, Math.min(FINAL.coresNeeded, data.cores | 0));
    // 끝판왕은 저장하지 않음: 핵이 남아 있으니 제단에서 다시 소환
    this.state.finalState = 0;
    this.state.victory = false;
    this.state.gameOver = false;
    this.state.paused = false;
    this.state.run.restartIn = 0;
    // 53단계: 무한 생존 이어하기 (모험 모드 저장에는 없음)
    this.runId = typeof data.runId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(data.runId) ? data.runId : GameRoom.newRunId();
    const ef = Math.floor(Number(data.endless?.from) || 0);
    this.state.endlessFrom = !this.adv && ef > 0 && ef <= data.day ? ef : 0;
    this.state.adminUsed = data.adminUsed === true;
    // 71단계: 플레이 시간 이어서
    this.playMs = Number.isFinite(data.playMs) && (data.playMs ?? 0) > 0 ? Math.min(data.playMs!, 4e9) : 0;
    this.state.run.playSec = Math.floor(this.playMs / 1000);
    this.endlessAsk = false;
    this.endlessHost = "";
    this.clearPts.clear();
    if (this.state.endlessFrom > 0 && data.endless?.pts && typeof data.endless.pts === "object") {
      for (const [pid, v] of Object.entries(data.endless.pts)) if (isPlayerId(pid) && Number.isFinite(v)) this.clearPts.set(pid, Math.max(0, Math.floor(v)));
    }
    // 56단계: 히든 보스 — 나온 등장 번호 · 싸우던 중이면 남은 체력으로 다시 (62단계: 우주 차원으로 다시 들어감)
    this.sky.reset();
    if (this.dim) this.dimRestore(this.dim, false);
    this.skyDone = this.state.endlessFrom > 0 ? Math.max(0, Math.floor(Number(data.endless?.sky) || 0)) : 0;
    this.skyFox = this.skyDone;
    const skyNow = this.state.endlessFrom > 0 && Array.isArray(data.endless?.skyNow) ? data.endless.skyNow : null;
    this.updateStorageCap();
    this.startDay(Math.max(1, data.day | 0));
    if (skyNow && Number(skyNow[0]) > 0) this.skyResume = { cycle: Math.floor(Number(skyNow[0])), frac: Math.max(0.01, Math.min(1, Number(skyNow[1]) || 1)) };
    if (!this.adv) this.setupSurvivalRival(data.survivalRival);
    // 29단계: 생존 별사탕 코인 · 봇 · 배치도
    if (!this.adv) this.state.coins = Math.max(0, Math.floor(Number(data.coins) || 0));
    this.bots.load(data.bots as Partial<BotSave> | undefined);
    if (config.nests && !this.adv) this.monsters.spawnNests(this.state.guardiansDown);
    for (const p of data.players) if (typeof p.pid === "string" && p.pid) this.absent.set(p.pid, p);
    this.resetNightReady();
    this.monsters.markDirty();
    this.restoring = false;
    console.log(`[room ${this.roomId}] 💾 resumed day ${this.state.day}: ${data.buildings.length} buildings, ${data.players.length} players`);
  }

  /** 21단계: 생존 모드에 들고 온 펫 (첫째 = 데리고 다니는 펫, 나머지는 펫 집에서 쉼) */
  private carryPets(sessionId: string, p: Player, raw: unknown) {
    if (!Array.isArray(raw)) return;
    const list = raw
      .filter((x): x is { kind: string; xp?: number; name?: string; mood?: number; active?: boolean } => !!x && typeof x === "object" && isPetKind((x as { kind?: unknown }).kind))
      .slice(0, PET_YARD.maxPets);
    if (list.length === 0) return;
    const ai = Math.max(0, list.findIndex((x) => x.active === true));
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
    list.forEach((x, i) => {
      const data = { name: cleanPetName(x.name), mood: num(x.mood) };
      if (i === ai) this.pets.add(sessionId, x.kind as PetKind, p.x - PET.followDist, p.y, num(x.xp) ?? 0, data);
      else this.pets.addResting(sessionId, { kind: x.kind as PetKind, xp: num(x.xp), ...data });
    });
  }

  /** 다시 들어온 팀원 되살리기 */
  private restorePlayer(sessionId: string, p: Player, rt: PlayerRuntime, saved: SavedPlayer) {
    if (isClassId(saved.cls) && this.classOpen(saved.cls, p)) p.cls = saved.cls;
    // 64단계: 보조 직업도 기억 (주 직업으로 시작)
    p.cls2 = isClassId(saved.cls2) && saved.cls2 !== p.cls && this.classOpen(saved.cls2, p) ? saved.cls2 : "";
    p.subKeep = !!p.cls2 && saved.subKeep === true;
    p.onSub = false;
    p.swapping = false;
    p.picking = false;
    p.perks.clear();
    // 17단계: 능력을 정리해서 순서가 바뀜 → 옛 저장(perkVer 없음)은 옛 순서에서 옮김
    for (const n of migratePerkStacks(saved.perks, saved.perkVer)) p.perks.push(n);
    rt.perk = perkStats(p.perks);
    p.lv = Math.max(1, Math.min(LEVEL.max, saved.lv ?? 1));
    p.xp = Math.max(0, Math.min(xpToNext(p.lv) - 1, saved.xp ?? 0));
    rt.lvBonus = levelBonus(p.cls, p.lv);
    this.refreshMaxHp(p, rt);
    p.hp = Math.max(1, Math.min(p.maxHp, saved.hp || p.maxHp));
    p.kills = Math.max(0, saved.kills | 0);
    rt.directKills = Math.max(0, Number(saved.direct) || 0);
    p.hunger = Number.isFinite(Number(saved.hunger)) && saved.hunger !== undefined ? Math.max(0, Math.min(HUNGER.max, Math.round(Number(saved.hunger)))) : HUNGER.max;
    p.secondLife = saved.secondLife && rt.levels.second_life > 0;
    p.x = saved.x;
    p.y = saved.y;
    this.unstick(p);
    this.offerPerks(p, Math.max(0, saved.perkPending | 0));
    // 44단계: 펫 숨기기 (펫보다 먼저 → 되살린 펫도 숨김)
    this.pets.setHidden(sessionId, !!saved.petHidden);
    // 15단계: 펫 되살리기
    if (isPetKind(saved.pet) && !this.state.gameOver) {
      this.pets.add(sessionId, saved.pet, p.x - PET.followDist, p.y, saved.petXp ?? 0, { name: cleanPetName(saved.petName), mood: saved.petMood });
    }
    // 19단계: 펫 마당에서 쉬는 펫들
    if (Array.isArray(saved.yard) && !this.state.gameOver) {
      for (const y of saved.yard.slice(0, PET_YARD.maxPets)) {
        if (y && isPetKind(y.kind)) this.pets.addResting(sessionId, { kind: y.kind, xp: y.xp, name: cleanPetName(y.name), mood: y.mood });
      }
    }
    // 18단계: 가방
    p.bag.clear();
    if (saved.bag && typeof saved.bag === "object") {
      for (const [k, n] of Object.entries(saved.bag)) {
        const valid = isItemId(k) || (k.startsWith(FREE_PREFIX) && buildingsIn("decor").includes(k.slice(FREE_PREFIX.length) as BuildingKind));
        const count = Math.max(0, Math.min(SHOP.maxStack, Math.floor(Number(n) || 0)));
        if (valid && count > 0) p.bag.set(k, count);
      }
    }
    // 그 사람이 지은 건물의 주인 되찾기
    this.state.buildings.forEach((b) => {
      if (b.owner === rt.pid) b.owner = sessionId;
    });
    console.log(`[room ${this.roomId}] ${sessionId} rejoined as ${saved.name} (${saved.cls})`);
  }

  private async generateRoomCode(): Promise<string> {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = "";
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      }
      const existing = await matchMaker.query({ roomId: code });
      // 저장된 판의 코드도 피함 (이어하기로 다시 열 수 있게)
      if (existing.length === 0 && !GameRoom.opening.has(code) && !(await saves.exists(code).catch(() => false))) return code;
    }
    throw new Error("방 코드를 만들 수 없습니다");
  }
}

/** 50단계: n개 중 가장 촘촘한 k개 (한 건물과 그에 가장 가까운 k-1개, 거리 합이 가장 작은 묶음) */
function compactGroup<T extends { tx: number; ty: number }>(list: T[], k: number): T[] {
  let best: T[] = list.slice(0, k);
  let bestSum = Infinity;
  for (const a of list) {
    const near = list.map((o) => ({ o, d: Math.hypot(o.tx - a.tx, o.ty - a.ty) })).sort((x, y) => x.d - y.d).slice(0, k);
    const sum = near.reduce((t, x) => t + x.d, 0);
    if (sum < bestSum) {
      bestSum = sum;
      best = near.map((x) => x.o);
    }
  }
  return best;
}
