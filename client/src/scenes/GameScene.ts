import { extrudedTileset, EXTRUDE_MARGIN, EXTRUDE_SPACING } from "../assets/extrude";
import { RangeRing } from "./rangeRing";
import Phaser from "phaser";
import { getStateCallbacks, Room } from "colyseus.js";
import { drawBossZone } from "./bossZone";
import { GUARDIAN_GIMMICK } from "../../../shared/src/data/difficulty";
import {
  ALTAR,
  ALTAR_HP,
  BOSS_ZONE,
  BOSS_WARN,
  canUpgrade,
  buildingArmor,
  CHILL_MUL,
  FINAL,
  levelStats,
  NEST,
  NESTS,
  ZONE_LOOT,
  UPGRADE_MAX_LEVEL,
  upgradeCost,
  ATTACK_COOLDOWN_MS,
  ATTACK_REACH,
  HARVEST_REACH,
  SWING_IMPACT_MS,
  HARVEST_CONFIRM_MS,
  HARVEST_TOUCH_GAP,
  resourceGap,
  resourceHitPoint,
  BUILD_RANGE,
  GIVE_RANGE,
  BuildingKind,
  BUILDING_HELP,
  BUILDINGS,
  skyBuildMuls,
  blocksMover,
  canPay,
  classOf,
  CLASS_SWAP,
  FORGE_RANGE,
  SITE,
  formatStock,
  perkSpeedMul,
  perkStats,
  WEAPON_UPGRADES,
  weaponBonus,
  MONSTERS,
  MonsterKind,
  PLAYER_LIGHT_RADIUS,
  PLAYER_RADIUS,
  RESOURCE_TYPE_IDS,
  RESOURCE_TYPES,
  RESOURCES,
  ResourceKind,
  refundFor,
  Stock,
  TICK_MS,
  TILE_SIZE,
  CLASS_LEVEL_BONUS,
  personalCostMul,
  type ClassId,
  HATS,
  isHatId,
  isPetKind,
  PET,
  MAILBOX,
  PETS,
  TAME_INTO,
  isEmoteId,
  ACHIEVEMENTS,
  type AchievementId,
  buildingTiles,
  FREE_PREFIX,
  POTION,
  moodHearts,
  PET_SPECIES,
  PET_STAGES,
  PET_YARD,
  petDisplayName,
  petStage,
  type PetKind,
  beautyTier,
  nextBeautyTier,
  SWING_SIT,
  isItemId,
  ITEMS,
  dashClass,
  dashStepDistance,
  isNameColorId,
  isPetDecoId,
  NAME_COLORS,
  PET_DECOS,
  MERGE,
  mergeMul,
  canMerge,
  RIVALS,
  RIVAL_KEYS,
  SURVIVAL_RIVAL,
  RIVAL,
  FORT_TIER_NAMES,
  FORT_WARN,
  type RivalKey,
  SPAWN_SAFE,
  DARKNESS,
  altarFlameRadius,
  UNICORN_LIGHT,
  hasUnicornPowers,
  BUILD_MENUS,
  hotkeyKind,
  type CommandContext,
  COMMAND_CARD,
  GROUP_DOUBLE_MS,
  skillById,
  ULT_FX,
  ultFxMs,
  skillInSlot,
  skillStatsText,
  type SkillDef,
  type SkillId,
} from "../../../shared/src/constants";
import type {
  HuhEvent,
  InspireEvent,
  BlastEvent,
  BossCastEvent,
  BossGimmickEvent,
  BossDefeatedEvent,
  BossSpawnEvent,
  BuildErrorEvent,
  FlameEvent,
  FloatEvent,
  MonsterHealEvent,
  MoleSurfaceEvent,
  PoisonEvent,
  RepairBeamEvent,
  TeleportEvent,
  ProjectileEndEvent,
  ProjectileEvent,
  RaidEvent,
  EliteKilledEvent,
  BossPhaseEvent,
  FinalSummonEvent,
  LevelUpEvent,
  TameEvent, TameStartEvent,
  EmoteEvent,
  GameClearEvent,
  GuardianDefeatedEvent, ZoneBloomEvent,
  HarvestEvent,
  MonsterAttackEvent,
  MonsterHitEvent,
  AuraEvent,
  ShotEvent,
  SkillEvent,
  SwingEvent,
  DashEvent,
} from "../../../shared/src/messages";
import { CollisionWorld, Vec2, circleIntersectsTile } from "../../../shared/src/movement";
import { blueprintSpotBlocked, resourcesOnTile, validatePlacement } from "../../../shared/src/placement";
import { cursorCss, cursorUrl, type CursorKind } from "../ui/gameCursor";
import { SpatialGrid } from "../../../shared/src/spatial";
import { levelsFromArray, speedFor } from "../../../shared/src/rebirth";
import { myGear } from "../progress/gearStore";
import { GearDropView } from "./GearDropView";
import { INSPIRE_BY_ID, MASTER_DROP, PAINT_BIT, SLIPPERY_FOLLOW, masterDropShort, paintSpeedMul } from "../../../shared/src/data/painter";
import { FOX_BUTLER, FOX_FAN, FOX_GRACE, FOX_POINT, FOX_TEA } from "../../../shared/src/data/gentfox";
import { SURPRISE_BOX, TTEOK_PARTY, nightOnceReady } from "../../../shared/src/data/hiddenPlus";
import { PainterFx, PASTEL } from "./PainterFx";
import { openScratch } from "../ui/scratchCard";
import { LOTTERY } from "../../../shared/src/data/painter";
import { GEAR_BASE_DEFS, RARITY_KEYS, BOTS, BLUEPRINTS, BOT_PASS_ROLES, BOT_PASS_ALPHA, placedPartTile, ADMIN_FAST_MUL, GAME_SPEED } from "../../../shared/src/constants";
import type { GearBase } from "../../../shared/src/constants";
import { music, type Mood } from "../audio/music";
import { sfx } from "../audio/sfx";
import { PerfHud } from "../ui/perfHud";
import { CommandCard } from "../ui/commandCard";
import { isPhotoMode, savePng, setPhotoMode } from "../ui/photoMode";
import { clearHeld, held as heldKey, heldCode, isCapturing, isKey, label as keyLabel, onKeysChange } from "../keymap";
import { ThrillView } from "../adventure/ThrillView";
import { FrenzyView } from "../adventure/FrenzyView";
import { PortalView } from "../adventure/PortalView";
import { MoonView } from "../adventure/MoonView";
import { gameEvents } from "../gameEvents";
import { Prediction } from "../net/Prediction";
import { NAME_RANKS } from "../../../shared/src/data/nameRank";
import { formatPlayTime } from "../../../shared/src/data/playTime";
import { getSettings, isSoftScreen, onSettingsChange, spaceIsAttack, updateSettings } from "../settings";
import { savedMyPetHidden, sendSavedPetHidden } from "../petHide";
import { createTextures, GRASS_VARIANTS, HD_FIELD_SCALE, preloadAssets } from "../assets";
import { rivalFlagKey, rivalHallKey } from "../assets/sprites";
import { AdventureView } from "../adventure/AdventureView";
import { ShopView } from "../adventure/ShopView";
import { closeShop, isShopOpen, openShop } from "../ui/shopPanel";
import { closeBag, isBagOpen, listenBag, openBag, useItemNow } from "../ui/bagPanel";
import { closePetPanel, isPetPanelOpen, openPetPanel } from "../ui/petPanel";
import { closeFurnace, openFurnace, openFurnaceId } from "../ui/furnacePanel";
import { closeMenu, isMenuOpen, openMenu, setupMainMenu, toggleMenu, updateMainMenu } from "../ui/mainMenu";
import { setQuickbarVisible, setupQuickbar, updateQuickbar, useQuick } from "../ui/quickbar";
import { startLayout, topHudRects } from "../ui/layout";
import { setupPhoneHud } from "../ui/phoneHud";
import { fogStore } from "../adventure/fogStore";
import { PLAYER_COLORS } from "../config";
import { Controls, type SkillSlotView } from "../ui/controls";
import { PORTRAIT_CLASSES, portraitUrl } from "../assets/sprites";
import { showAnnounce, showWarnAnnounce, showLevelUp, showToast, showCelebrate, showSoftNotice } from "../ui/hud";
import { isPerkPickerOpen, pickPerkByIndex } from "../ui/perkPicker";
import { VirtualJoystick } from "../ui/VirtualJoystick";
import { BuildingView, FLAT_BUILDINGS } from "./BuildingView";
import { Effects, ELEMENT_COLORS } from "./Effects";
import { DamageNumbers } from "./DamageNumbers";
import { setupChat } from "../ui/chat";
import { DuelController } from "../duel/DuelController";
import { duelStore } from "../duel/store";
import { DUEL } from "../../../shared/src/data/duel";
import { MonsterView } from "./MonsterView";
import { Light, NightOverlay, NightSky } from "./NightOverlay";
import { PlayerView } from "./PlayerView";
import { Minimap } from "../ui/minimap";
import { stockHtml, stockText } from "../ui/resIcons";
import { ResourceView } from "./ResourceView";
import { PetView } from "./PetView";
import { collection } from "../progress/collection";
import { setHatChangeHandler } from "../ui/collectionPanel";
import { closeBlueprints, isBlueprintsOpen, myOwnedBots, openRolePicker, parseQueue, setBlueprintPlacer, setupPartyList, updatePartyList, type BlueprintPlaceRequest } from "../ui/blueprintPanel";
import { placeHint } from "../ui/placeHint";
import { SkyDimView } from "./SkyDimView";
import { SkyDragonView } from "./SkyDragonView";
import { showFoxTaunt } from "../ui/foxTaunt";
import { saveNameRank, saveSkyRecord } from "../progress/endlessBest";
import type { FoxTauntKind } from "../../../shared/src/data/skyDragon";
import { closeEmotePicker, isEmotePickerOpen, setupEmotePicker, toggleEmotePicker } from "../ui/emotePicker";

type Tile = { tx: number; ty: number };
/** 68단계: 짓기 미리보기에서 커서를 이만큼 멈추면 수치 설명 */
const PREVIEW_TIP_MS = 600;
/** 20단계: 확대·축소 범위 */
const ZOOM_MIN = 0.7;
const ZOOM_MAX = 1.5;
/** 20단계: 상호작용 대상 */
type Interact = { key: string; icon: string; label: string; x: number; y: number; run: () => void; d: number };

/** 밤이 오기 몇 ms 전에 경고할지 */
const NIGHT_WARNING_MS = 10_000;
/** 효과음이 들리는 거리: 이 안은 최대 크기, FADE 만큼 더 가면 0 */
const HEAR_FULL = 220;
const HEAR_FADE = 600;

/** 파티클 색 */
/** 맞거나 쓰러질 때 터지는 반짝이 색 (13-B: 피 대신 파스텔 별빛, 몬스터 몸 색을 살짝 섞음) */
const MONSTER_COLORS: Record<string, number[]> = {
  zombie: [0xffffff, 0xd8c8ff, 0xfff2a8],
  wolf: [0xffd9a0, 0xfff2a8, 0xffffff],
  skeleton: [0xffe9c8, 0xfff2a8, 0xc8f0ff],
  golem: [0xe0e0ea, 0xfff2a8, 0xffffff],
  lich: [0xd8b0ff, 0xfff2a8, 0xffffff],
  troll: [0xe0e0ea, 0xffd9a0, 0xfff2a8],
  bomb_bat: [0xffb0d0, 0xfff2a8, 0xffffff],
  mole: [0xffd0b0, 0xffb0c8, 0xfff2a8],
  spider: [0xffb0d8, 0xc8ffb0, 0xfff2a8],
  shield: [0xffe0a0, 0xe0e0ea, 0xffffff],
  shaman: [0xd8c8ff, 0xc8ffd0, 0xfff2a8],
  slime: [0xc8ffb0, 0xfff2a8, 0xb0f0ff],
  slime_small: [0xc8ffb0, 0xfff2a8],
  giant_bat: [0xd8c8ff, 0xffc8e8, 0xffffff],
};

/** 처음 본 몬스터 종류 (설명 알림은 한 번만, 브라우저에 저장) */
const SEEN_KEY = "coop-survival.seenMonsters";
function loadSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}
const HARVEST_COLORS: Record<string, number[]> = {
  tree: [0x8b5a2b, 0xa47148, 0x3b8a35, 0x4fa547],
  rock: [0x7d7d85, 0x9a9aa3, 0x5e5e66],
  ore_vein: [0x4a4650, 0x625d6b, 0xc8743a, 0xe8a060],
  copper_vein: [0x5a4a44, 0x76625a, 0xd9824a, 0xf0a36e],
  gold_vein: [0x55504a, 0x6e6860, 0xf2c230, 0xfff0a0],
  crystal_node: [0x5fb8e8, 0xa8e4ff, 0xd8f4ff, 0x4a4a58],
};

/** 35단계: 두 손가락이 이 시간(ms) 안에 같이 닿아야 줌 (조이스틱 이동 중 오른손 탭은 줌이 아님) */
const PINCH_TOGETHER_MS = 250;

/** 38단계: 서버 확인을 기다리는 채집 예측 */
interface HarvestFxLog { nodeId: string; swingAt: number; fxAt: number; serverAt?: number; predicted: boolean; undone?: boolean }
interface HarvestPred { nodeId: string; view: ResourceView; fired: boolean; firedAt: number; confirmed?: HarvestEvent; text?: Phaser.GameObjects.Text; label: string; log: HarvestFxLog }

/** 62단계: 수호자 기믹으로 막혔을 때 보이는 글 (빨강 없이) */
const GIM_HIT_TEXT: Record<NonNullable<MonsterHitEvent["gim"]>, string> = {
  shell: "❄️ 등껍질!", dark: "🌑 어둠 속 — 빛을 비춰요", fake: "🌿 가짜!", air: "☁️ 하늘 위", fire: "🔥 화로 보호막",
};
const GIM_HIT_COLOR: Record<NonNullable<MonsterHitEvent["gim"]>, string> = {
  shell: "#bfe8ff", dark: "#d8c8ff", fake: "#d8ffb0", air: "#fff2c0", fire: "#ffd27a",
};

export class GameScene extends Phaser.Scene {
  private players = new Map<string, PlayerView>();
  private botViews = new Map<string, PlayerView>();
  private resources = new Map<string, ResourceView>();
  private buildings = new Map<string, BuildingView>();
  private monsters = new Map<string, MonsterView>();
  /** 15단계: 펫 (주인 sessionId → 그림) */
  private pets = new Map<string, PetView>();
  private batArrow?: Phaser.GameObjects.Container;
  private dexCheckAt = 0;
  private lastGatherCount = 0;
  private achvToastAt = 0;
  private achvHideTimer = 0;
  /** "tx,ty" → 그 칸의 건물 (충돌/설치/철거 판정용) */
  private tileBuildings = new Map<string, { id: string; kind: string; owner: string }>();
  /** 22단계: AI 마을 건물이 막은 칸 "tx,ty" → 문인가 (몬스터 schema 에서) */
  private rivalTiles = new Map<string, boolean>();
  private rivalTilesOf = new Map<string, string[]>();
  /** 22단계: AI 마을 영역 깃발 · 무너진 촌장 집 */
  private rivalDecor = new Map<string, Phaser.GameObjects.Image[]>();
  /** 자원 위치 색인 (넓은 맵에서 충돌 검사/건설 미리보기를 빠르게) */
  private resourceGrid = new SpatialGrid<{ x: number; y: number; r: number; kind: string; node: any }>(TILE_SIZE * 4);
  private minimap!: Minimap;
  /** 16단계 모험 모드 화면 (생존 모드면 없음) */
  private adv?: AdventureView;
  /** 25단계: 모험 스릴 (안개 · 위험도 · 떨어뜨린 가방 · 화산 · 매복 · 사냥꾼) */
  private thrill?: ThrillView;
  private frenzy?: FrenzyView;
  private portals?: PortalView;
  /** 25단계: 최종 보스 잠꾸러기 달님 (기술 예고 · 탄 · 광선 · 엔딩) */
  private moon?: MoonView;
  /** 18단계 모험 모드: 상점 · 코인 */
  private shop?: ShopView;
  private resourceEntries = new Map<string, { x: number; y: number; r: number; kind: string; node: any }>();
  private effects!: Effects;
  /** 56단계: 히든 보스 화면 */
  private skyView?: SkyDragonView;
  /** 68단계: 마지막 조준이 하늘의 용 머리 · 하늘 앞발 위였나 */
  private skyAimPart?: "head" | "air";
  /** 62단계: 30일 히든 보스 무대 (소용돌이 · 별과 성운 무대) */
  private dimView?: SkyDimView;
  private painterFx!: PainterFx;
  /** 42단계 그림 복권: 오늘 남은 장수 (긁은 뒤 서버가 알려 줌) */
  private lottoLeft?: number;
  /** 42단계 오늘의 영감 "이름표가 ???" 끝나는 시각 */
  private mysteryUntil = 0;
  private chat?: ReturnType<typeof setupChat>;
  private dmgNumbers!: DamageNumbers;
  /** 내 스킬 쿨타임 (서버 skill 이벤트 기준) */
  private skillReadyAt = 0;
  /** 36단계: 두 번째 스킬 (전사 가시 함성) 쿨타임 · 사람마다 도발 끝나는 시각 */
  private skill2ReadyAt = 0;
  private skill2TotalMs = 0;
  /** 43-2단계: 세 번째 스킬 (숨은 친구) · 밤에 쓴 날 (밤마다 1번) · 깜짝 상자 속인 끝 시각 */
  private skill3ReadyAt = 0;
  private skill3TotalMs = 0;
  private skill3NightDay = -1;
  /** 64단계 직업 2개: [직업 바꾸기] 다시 쓸 수 있는 시각 · 바꾸는 동작이 끝나는 시각 */
  private swapReadyAt = 0;
  private swapTotalMs: number = CLASS_SWAP.cooldownMs;
  private swapEndAt = 0;
  private swapChannelMs = 0;
  private lastSwapKey = "";
  /** 48단계: 네 번째 스킬 (숨은 화가 명화 낙하) · 남은 횟수 · 자리 고르는 중 · 떨어지는 중인 물감 통 */
  private skill4ReadyAt = 0;
  private skill4TotalMs = 0;
  private skill4Left: number = MASTER_DROP.perRun;
  private mdAim?: { g: Phaser.GameObjects.Graphics; bar: HTMLDivElement; x: number; y: number; t: number };
  private mdViews = new Map<string, { x: number; y: number; at: number; ms: number; g: Phaser.GameObjects.Graphics; num: Phaser.GameObjects.Text; can?: Phaser.GameObjects.Text }>();
  private mdFloors: { x: number; y: number; r: number; until: number; ms: number; g: Phaser.GameObjects.Graphics; blobs: { a: number; d: number; s: number; c: number }[] }[] = [];
  private boxUntilLocal = 0;
  private roarUntil = new Map<string, number>();
  private skillTotalMs = 0;
  /** 이번 낮에 "곧 밤" 경고를 했는지 */
  private nightWarned = false;

  private joystick!: VirtualJoystick;
  private controls!: Controls;
  private night!: NightOverlay;
  private nightSky!: NightSky;

  // 내 캐릭터 예측
  private prediction?: Prediction;
  private localView?: PlayerView;
  private auraGfx?: Phaser.GameObjects.Graphics;
  private lastAuraGlitter = 0;
  private localPlayer?: any;
  private accumulator = 0;
  private lastInput: Vec2 = { x: 0, y: 0 };

  // 공격/채집
  private lastAttackAt = 0;
  private highlighted?: ResourceView;

  // 건설
  private buildMode = false;
  private selectedKind: BuildingKind = "wood_wall";
  private mouseTile?: Tile;
  private mouseActive = false;
  private touchTarget?: Tile;
  /** 모바일 철거: 같은 건물을 3초 안에 한 번 더 탭하면 철거 */
  private pendingDemolish?: { tile: Tile; until: number };
  private preview!: Phaser.GameObjects.Rectangle;
  private previewGhost!: Phaser.GameObjects.Image;
  /** 58단계: 놓을 수 없는 자리일 때 미리보기 위 회색 X (55-9단계 포탑 간격 표시에서 넓힘) */
  private previewX!: Phaser.GameObjects.Graphics;
  private previewText!: Phaser.GameObjects.Text;
  private rangeCircle!: Phaser.GameObjects.Arc;

  private world: CollisionWorld = {
    isSolidTile: (tx, ty, mover) => {
      const b = this.tileBuildings.get(`${tx},${ty}`);
      if (b) {
        // 68단계: 짓기 전·짓는 중인 유령 건물은 지나감 (서버와 같은 규칙)
        if (mover === "player" && ((this.room.state.buildings as Map<string, { progress: number }> | undefined)?.get(b.id)?.progress ?? 100) < 100) return false;
        return blocksMover(b.kind, mover);
      }
      // 22단계: AI 마을 벽·건물 (문은 플레이어만 막음)
      const door = this.rivalTiles.get(`${tx},${ty}`);
      return door !== undefined && (mover === "player" || !door);
    },
    forEachObstacleNear: (x, y, range, cb) => {
      this.resourceGrid.query(x, y, range + 20, (e) => {
        if (!e.node.alive) return;
        if (Math.abs(e.x - x) <= range + e.r && Math.abs(e.y - y) <= range + e.r) cb(e.x, e.y, e.r);
      });
    },
  };

  constructor(private readonly room: Room) {
    super("game");
  }

  /** 내가 지금 행동(공격/건설)할 수 있는가 */
  private get canAct() {
    return !!this.localPlayer && !this.localPlayer.dead && !this.room.state.gameOver && !duelStore.active && !this.localPlayer.dazed;
  }

  // ───────────────────────── 45단계: 신사의 결투 ─────────────────────────
  private duel?: DuelController;
  private duelMarksAt = 0;
  private duelBtnKey = "";

  /** 결투를 걸 수 있는 가장 가까운 보스 (내가 여우신사일 때) */
  private duelTarget(): { id: string; m: any; d: number } | undefined {
    const me = this.localPlayer;
    if (!me || me.cls !== "gentfox" || me.dead || !this.prediction || duelStore.active) return;
    const pos = this.prediction.position;
    let best: { id: string; m: any; d: number } | undefined;
    this.room.state.monsters.forEach((m: any, id: string) => {
      if ((m.gloves ?? -1) < 0 || m.hp <= 0) return;
      const d = Math.hypot(m.x - pos.x, m.y - pos.y);
      if (d <= DUEL.range && (!best || d < best.d)) best = { id, m, d };
    });
    return best;
  }

  private tryDuel() {
    const t = this.duelTarget();
    if (!t || !this.canAct) return showToast("🧤 결투는 여우신사가 끝판왕 · 모서리 수호자 가까이에서만 신청할 수 있어요");
    if (t.m.gloves <= 0) return showToast("🧤 이 보스와는 결투를 다 했어요 (보스마다 2번)");
    if (t.m.gloveWait > 0) return showToast(`🧤 다음 결투까지 ${t.m.gloveWait}초`);
    sfx.click();
    this.room.send("duelStart", { id: t.id });
  }

  /** 보스 머리 위 🧤×N · 기절한 사람 💫 · 결투 버튼 (0.3초마다) */
  private updateDuelMarks(time: number) {
    if (time < this.duelMarksAt) return;
    this.duelMarksAt = time + 300;
    const s = this.room.state;
    let fox = false;
    s.players.forEach((p: any) => (fox ||= p.cls === "gentfox"));
    s.monsters.forEach((m: any, id: string) => {
      if ((m.gloves ?? -1) < 0) return;
      this.monsters.get(id)?.setGloveTag(fox ? `🧤×${m.gloves}${m.gloves > 0 && m.gloveWait > 0 ? ` ${m.gloveWait}초` : ""}` : "");
    });
    s.players.forEach((p: any, id: string) => this.players.get(id)?.setDazed(!!p.dazed));
    // PC: 화면 아래 "🧤 결투 (J)" 버튼
    const btn = document.getElementById("btn-duel") as HTMLButtonElement | null;
    if (!btn) return;
    const t = this.duelTarget();
    const key = !t ? "" : t.m.gloves <= 0 ? "done" : t.m.gloveWait > 0 ? `w${t.m.gloveWait}` : "ok";
    if (key === this.duelBtnKey) return;
    this.duelBtnKey = key;
    btn.hidden = !t;
    if (!t) return;
    btn.disabled = key !== "ok";
    btn.innerHTML = key === "ok" ? `🧤 결투 <small class="dk">${keyLabel("duelChallenge")}</small>` : key === "done" ? "🧤 결투 끝" : `🧤 ${t.m.gloveWait}초 뒤`;
  }

  private onDuelStart() {
    this.input.enabled = false;
    this.cameras.main.setVisible(false);
    this.lastInput = { x: 0, y: 0 };
  }

  private onDuelEnd() {
    this.input.enabled = true;
    this.cameras.main.setVisible(true);
    this.updateMusic();
  }

  preload() {
    preloadAssets(this);
  }

  create() {
    const { mapWidth, mapHeight } = this.room.state;

    createTextures(this);
    this.world.mapPx = mapWidth;
    // 16단계 모험 모드: 땅은 카메라 근처 청크만 (AdventureView), 제단·둥지 없음
    if (this.room.state.mode === "adventure") {
      this.add.rectangle(0, 0, mapWidth, mapHeight).setOrigin(0).setStrokeStyle(4, 0x2d5a27).setDepth(1);
      this.adv = new AdventureView(this, this.room);
      this.shop = new ShopView(
        this,
        this.room,
        () => (this.localView ? { x: this.localView.container.x, y: this.localView.container.y } : undefined),
        (x, y, text, mine, color) => this.floatText(x, y, text, mine, color),
      );
    } else this.createMap(mapWidth, mapHeight);
    this.createBuildPreview();
    this.night = new NightOverlay(this);
    this.nightSky = new NightSky(this);
    this.minimap = new Minimap(this.room, document.getElementById("minimap") as HTMLCanvasElement, this.adv ? { geo: this.adv.geo, fog: fogStore } : undefined);
    // 59-2단계: 운영자 [나] 순간이동 — 큰 지도에서 누른 곳으로
    const onTp = () => this.minimap.pickPoint((x, y) => this.room.send("admin", { op: "tp", x: Math.round(x), y: Math.round(y) }));
    window.addEventListener("admin-tp-arm", onTp);
    this.events.once("shutdown", () => window.removeEventListener("admin-tp-arm", onTp));
    // 68단계: 운영자 [마을] 건물 수치 설명 보기 — 짓기 목록과 같은 설명을 화면 가운데에 5초
    const onTip = (e: Event) => this.controls.showTipFor((e as CustomEvent<BuildingKind>).detail, 5000);
    window.addEventListener("admin-build-tip", onTip);
    this.events.once("shutdown", () => window.removeEventListener("admin-build-tip", onTip));
    // 70단계 운영자: 궁극기 연출 보기 (내 화면만)
    const onUltFx = (ev: Event) => this.startUltFx(this.room.sessionId, Number((ev as CustomEvent).detail) || 6000, true);
    window.addEventListener("admin-ult-fx", onUltFx);
    this.events.once("shutdown", () => window.removeEventListener("admin-ult-fx", onUltFx));
    this.effects = new Effects(this);
    // 42단계: 숨은 화가 효과 (액자 테두리 · 물감 · 붓 자국 · 오늘의 영감)
    this.painterFx = new PainterFx(this, this.effects);
    this.events.once("shutdown", () => this.painterFx.destroy());
    this.events.once("shutdown", () => (this.floatPool.length = 0)); // 51단계: 돌려 쓰는 글자 (장면이 끝나면 함께 지워짐)
    if (this.adv) this.thrill = new ThrillView(this, this.room, this.adv.geo, this.effects);
    // 26단계: 더 몰아치게 (몰이 · 필드 이벤트 · 콤보 · 정예 특성) — 모험·생존 모두
    this.frenzy = new FrenzyView(this, this.room, this.effects);
    // 27단계: 떨어진 장비 (내 것만) · 전설 효과 · AI 마을 재건 알림
    this.gearDrops = new GearDropView(this, this.room);
    if (this.adv) this.portals = new PortalView(this, this.room, this.effects);
    if (this.adv) {
      this.moon = new MoonView(this, this.room, this.effects, () => this.monsters.get(this.room.state.moon?.body ?? ""), (ms, k) => this.shake(ms, k));
    }
    this.dmgNumbers = new DamageNumbers(this);

    this.cameras.main.setBounds(0, 0, mapWidth, mapHeight);
    this.cameras.main.setRoundPixels(true);

    if (!this.adv) this.createLandmarks();
    // 37단계: 몬스터 그림 묶음·정예 고리 그림을 미리 만들어 둠 (밤 웨이브가 몰려올 때 새로 만들지 않게)
    MonsterView.prewarm(this);
    // 38단계: 성능 표시 (F3 · 설정)
    this.perfHud = new PerfHud(this, {
      monsterCounts: () => {
        const v = this.cameras.main.worldView;
        let inView = 0;
        this.monsters.forEach((m) => {
          if (v.contains(m.x, m.y)) inView++;
        });
        return { inView, all: this.monsters.size };
      },
      net: () => ({ ping: this.pingMs, tickAvg: this.serverStats.tickAvg, tickMax: this.serverStats.tickMax, serverMonsters: this.serverStats.monsters, bots: this.serverStats.bots }),
      info: () => {
        const st = this.room.state;
        return `${this.adv ? "모험" : "생존"} · ${st.difficulty} · ${st.day}일차 ${st.phase === "night" ? "밤" : "낮"} · 사람 ${st.players.size} · 건물 ${st.buildings.size} · 방 ${this.room.roomId}`;
      },
    });
    this.night.warm();
    // 38단계: 스타크래프트식 명령 버튼판 (PC 오른쪽 아래)
    this.cmdCard = new CommandCard((id) => this.runCommand(id));
    this.selGfx = this.add.graphics().setDepth(3);
    this.events.once("shutdown", () => this.cmdCard?.destroy());
    this.setupInput();
    this.listenToState();
    this.listenToMessages();
  }

  /** 33단계: 봇이 처음 보이면 한 번 알림 (판 시작부터 함께함) */
  private botsHello = false;
  private checkBotsHello() {
    if (this.botsHello) return;
    const n = this.room.state.bots?.list?.size ?? 0;
    if (n <= 0) return;
    this.botsHello = true;
    showToast(`🤖 도우미 봇 ${n}명이 함께해요! 역할·배치도는 K 창에서`, 3500);
  }

  /** 58단계: 건물을 놓으려고 미리보기를 들고 있음 (짓기 모드 · 배치도 놓기 · 옮기기) — 이때는 건물·봇·자원 정보 창을 띄우지 않음 */
  isPlacing(): boolean {
    return this.buildMode || !!this.bpPlace || !!this.moving;
  }

  /** 33단계: 광석 이름 (마우스를 올리거나 가까이 가면 작게) */
  private oreLabel?: Phaser.GameObjects.Text;
  private oreLabelAt = 0;
  private oreLabelFor?: ResourceView;
  private updateOreLabel(time: number) {
    if (time < this.oreLabelAt) return;
    this.oreLabelAt = time + 100;
    let pick: ResourceView | undefined;
    const p = this.input.activePointer;
    // 58단계: 짓기 모드·배치도 놓기·옮기기 중에는 자원 이름도 띄우지 않음
    const placing = this.isPlacing();
    if (!placing && p && !p.wasTouch && (p.x || p.y)) {
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      let best = 26 * 26;
      this.resources.forEach((r) => {
        if (!r.oreName || !r.alive) return;
        const dx = r.x - w.x;
        const dy = r.y - 8 - w.y;
        const d = dx * dx + dy * dy;
        if (d < best) {
          best = d;
          pick = r;
        }
      });
    }
    const me = this.prediction?.position;
    if (!placing && !pick && me && this.localPlayer && !this.localPlayer.dead) {
      let best = 72 * 72;
      this.resources.forEach((r) => {
        if (!r.oreName || !r.alive) return;
        const dx = r.x - me.x;
        const dy = r.y - me.y;
        const d = dx * dx + dy * dy;
        if (d < best) {
          best = d;
          pick = r;
        }
      });
    }
    if (pick === this.oreLabelFor) return;
    this.oreLabelFor = pick;
    if (!pick) {
      this.oreLabel?.setVisible(false);
      return;
    }
    if (!this.oreLabel) {
      this.oreLabel = this.add
        .text(0, 0, "", { fontSize: "11px", fontStyle: "bold", color: "#ffffff", stroke: "#1a1c24", strokeThickness: 3 })
        .setOrigin(0.5, 1)
        .setDepth(900)
        .setResolution(2);
    }
    this.oreLabel.setText(pick.oreName!).setColor(pick.oreColor!).setPosition(pick.x, pick.y - 30).setVisible(true);
  }

  // ───────── 38단계: 몬스터 그림 나눠 만들기 ─────────
  static readonly MONSTER_ADD_PER_FRAME = 3;
  private monsterAddQueue: { m: any; id: string }[] = [];
  private monsterAddedThisFrame = 0;
  /** 테스트·성능 기록: 한 프레임에 새로 만든 몬스터 그림 수 (최근 최대) */
  monsterAddPeak = 0;
  private addMonsterViewFn?: (m: any, id: string) => void;
  private addMonsterView(m: any, id: string) {
    // 39-3단계 버그 수정: 들어올 때 이미 있던 몬스터는 onAdd 가 함수 준비 전에 바로 불려서 처음 3마리(둥지 수호자 등)가 안 그려졌음 → 대기열로
    if (!this.addMonsterViewFn) {
      this.monsterAddQueue.push({ m, id });
      return;
    }
    this.addMonsterViewFn(m, id);
  }
  private flushMonsterAdds() {
    if (this.monsterAddedThisFrame > this.monsterAddPeak) this.monsterAddPeak = this.monsterAddedThisFrame;
    this.monsterAddedThisFrame = 0;
    while (this.monsterAddQueue.length > 0 && this.monsterAddedThisFrame < GameScene.MONSTER_ADD_PER_FRAME) {
      const q = this.monsterAddQueue.shift()!;
      if (this.room.state.monsters.get(q.id) !== q.m || this.monsters.has(q.id)) continue;
      this.monsterAddedThisFrame++;
      this.addMonsterView(q.m, q.id);
    }
  }

  update(time: number, delta: number) {
    // 44단계: 배경음 (보스 체력바 · 직업 선택 등은 0.5초마다 살펴봄)
    if (time >= this.musicCheckAt) {
      this.musicCheckAt = time + 500;
      this.updateMusic();
    }
    this.flushMonsterAdds();
    this.updateSelection();
    this.updateUnicornAura(time);
    this.updateUltFx();
    this.updateRangeRing();
    this.checkBotsHello();
    this.updateOreLabel(time);
    this.sendUsingBld(time);
    this.shop?.update(time, delta);
    this.updateSwings();
    this.updateUpgradeHold(time);
    this.updateCursor(time);
    this.updateAltarAlert(time);
    this.placeAltarBar();
    // 48단계: 명화 낙하 (자리 고르기 · 표적 원 · 물감 바닥)
    this.drawMasterAim(delta);
    if (this.mdViews.size || this.mdFloors.length) this.updateMasterDrops();
    // ── 고정 틱(20Hz)마다 입력 전송 + 예측 이동 ──
    this.accumulator = Math.min(this.accumulator + delta, 250);
    while (this.accumulator >= TICK_MS) {
      this.accumulator -= TICK_MS;
      this.fixedTick();
    }

    if (this.prediction && this.localView) {
      const pos = this.prediction.displayPosition(this.accumulator / TICK_MS, delta);
      this.localView.setDisplayPosition(pos.x, pos.y);
      if (this.lastInput.x !== 0 || this.lastInput.y !== 0) {
        this.localView.setFacing(this.lastInput.x, this.lastInput.y);
      }
    }

    const nowMs = performance.now();
    const softName = isSoftScreen();
    this.players.forEach((view, sid) => {
      if (!view.isLocal) view.updateRemote();
      // 71단계: 반짝이·무지개 이름 (느리게 · 부드러운 화면이면 멈춤)
      view.tickName(nowMs, softName);
      // 36단계: 가시 함성 중인 전사 머리 위 💢
      const until = this.roarUntil.get(sid);
      view.setTaunt(until !== undefined && nowMs < until);
    });
    this.botViews.forEach((view, key) => {
      view.updateRemote();
      // 34단계: 건물을 통과하는 봇(건축봇)은 건물과 겹친 동안 60% 투명
      const bot = this.room.state.bots?.list?.get(key);
      view.setPassAlpha(bot && (BOT_PASS_ROLES.includes(bot.role) || bot.ghost) && this.overlapsBuilding(view.container.x, view.container.y) ? BOT_PASS_ALPHA : 1);
      // 36단계: 호위봇은 늘 도발 중 (💢)
      view.setTaunt(!!bot && bot.role === "guard" && !bot.dead);
    });
    const now = performance.now();
    this.updatePainter(time, now);
    this.effects.update(this.time.now);
    this.skyView?.update(this.time.now);
    this.dimView?.update(this.time.now);
    this.dmgNumbers.update(this.time.now);
    const s = this.room.state;
    // 62단계: 별빛 무대에는 밤이 없음
    const darkness = this.world.arena ? 0 : NightOverlay.darkness(s.phase, s.phaseLeft, s.phaseDuration);
    // 28단계: 화면 안 몬스터가 많으면(몰이·밤 웨이브) 그림자를 빼서 가볍게 (CROWD.liteOn ↑ 켜짐, liteOff ↓ 꺼짐)
    let onScreen = 0;
    this.monsters.forEach((m) => {
      m.update(now, darkness);
      if (m.onScreen) onScreen++;
    });
    const lite = this.crowdLite ? onScreen > CROWD.liteOff : onScreen > CROWD.liteOn;
    if (lite !== this.crowdLite) {
      this.crowdLite = lite;
      this.monsters.forEach((m) => m.setLite(lite));
    }
    this.updateMonsterLod(time, onScreen);
    this.pets.forEach((p) => p.update());
    this.updateBatArrow();
    this.updateFortWarn(time);
    this.updateDex(now);
    this.updateDoors();
    this.updateAuras(this.time.now);

    // ── 행동: Space / 모바일 버튼 / 마우스 왼쪽 버튼 누르고 있기 ──
    if (!this.buildMode && this.canAct) {
      const pointer = this.input.activePointer;
      if (!pointer.wasTouch && pointer.leftButtonDown() && this.mouseActive) {
        this.tryAttack(this.aimAtPointer(pointer));
      } else if ((spaceIsAttack() && heldKey("dash") && this.input.keyboard?.enabled) || this.controls.actionHeld) {
        this.tryAttack();
      }
    }

    this.updateHighlight();
    this.updateDashDots();
    this.updateCulling(time);
    this.updatePinch();
    this.updateVision(delta);
    this.updateBuildPreview();
    this.updateNight(time, darkness);
    this.nightSky.update(this.time.now, darkness);
    this.updateControls();
    this.updateNestWarning();
    this.updateUpgradePanel();
    this.updateInteract(time);
    this.updateDuelMarks(time);
    updateQuickbar();
    updateMainMenu();
    updatePartyList();
    this.updateBlueprintGhosts();
    this.updateBlueprintPlace();
    setQuickbarVisible(!this.buildMode && !!this.localPlayer);
    const me = this.localView?.container;
    this.adv?.update(time, this.cameras.main, me ? { x: me.x, y: me.y } : undefined, this.buildMode);
    this.thrill?.update(time, this.cameras.main, me ? { x: me.x, y: me.y } : undefined);
    this.moon?.update(time, this.cameras.main);
    this.minimap.update(now, me ? { x: me.x, y: me.y } : undefined, this.cameras.main.worldView);
  }

  /** 60단계: 하늘에 30일 히든 보스가 나와 싸우는 중 (별 사냥 노포를 지을 수 있음) */
  private skyFighting(): boolean {
    return (this.room.state as any).run?.sky?.stage === 2;
  }

  /** 14단계: 내가 지을 때 건설 비용 배율 (직업 × 레벨업 보너스 × 능력) — 서버와 같은 계산 */
  private myCostMul() {
    const p = this.localPlayer;
    return personalCostMul(classOf(p?.cls).buildCostMul, p?.cls ?? "warrior", p?.lv ?? 1, perkStats(p?.perks).buildCost) * (1 - myGear.totals.build / 100);
  }

  /** 건설 바 비용/잠금, 스킬 쿨타임, 회복식 버튼 */
  private updateControls() {
    const cls = classOf(this.localPlayer?.cls);
    this.controls.setClass(this.localPlayer?.cls ?? "", !!cls.noAttack);
    this.controls.setSky(this.skyFighting());
    this.controls.updateBuildInfo({
      stock: this.stock(),
      discountLevel: this.myLevels().discount,
      classCostMul: this.myCostMul(),
      completed: this.completedKinds(),
      tickets: this.freeTickets(),
      difficulty: this.room.state.difficulty,
      buildSpeedMul: cls.buildSpeedMul,
    });
    // 61단계: Q 스킬1 · 스킬2 · R 궁극기 (64단계: 스킬2 X → E) (폰은 궁극기 버튼이 큼)
    for (const slot of [1, 2, 3] as const) {
      const v = this.slotView(slot);
      // 64단계: 버튼 설명에 숫자 (shared 데이터에서 바로)
      if (v) {
        const def = skillInSlot(this.localPlayer?.cls, slot);
        if (def) v.tip = `${def.description}\n📊 ${skillStatsText(def)}`;
      }
      this.controls.setSkillSlot(slot, v);
    }
    this.updateSwapButton();
    this.controls.setMeals(this.room.state.meal ?? 0, true);
    const mate = this.nearestMate();
    this.controls.setGive(!!mate && (this.room.state.meal ?? 0) > 0, mate?.name);
    this.controls.setTame(!!this.tameTarget());
    this.updateForgeButton();
    this.updateAltarButton();
    this.controls.setWarp(!!this.adv && this.canAct && !!this.warpStone());
    if (this.shop) {
      const near = this.canAct && !!this.prediction && this.shop.shopNear(this.prediction.position);
      this.controls.setShop(near);
      if (!near && isShopOpen()) closeShop();
      let n = 0;
      this.localPlayer?.bag?.forEach((v: number, k: string) => {
        if (!k.startsWith(FREE_PREFIX)) n += v;
      });
      this.controls.setBagCount(n);
    }
  }

  /** 18단계: 내 꾸미기 설치권 (건물 종류 → 개수) */
  private freeTickets(): Record<string, number> {
    const out: Record<string, number> = {};
    this.localPlayer?.bag?.forEach((v: number, k: string) => {
      if (k.startsWith(FREE_PREFIX)) out[k.slice(FREE_PREFIX.length)] = v;
    });
    return out;
  }

  // ───────────────────────── 20단계: 상호작용 하나로 (E · ✋ 버튼) ─────────────────────────

  // 20단계: 확대·축소
  private userZoom = 1;
  private pinch?: { d0: number; z0: number; ids: [number, number] };

  private setUserZoom(z: number) {
    this.userZoom = Phaser.Math.Clamp(z, ZOOM_MIN, ZOOM_MAX);
  }

  /** 화면에 닿아 있는 손가락(캔버스 위) */
  private touchesDown(): Phaser.Input.Pointer[] {
    return this.input.manager.pointers.filter((p) => p.isDown && p.wasTouch);
  }

  private updatePinch() {
    const t = this.touchesDown();
    if (t.length < 2) {
      this.pinch = undefined;
      return;
    }
    const [a, b] = t;
    // 35단계: 왼손이 조이스틱을 쥐고 이동하던 중에 닿은 두 번째 손가락(오른손 탭·버튼)은 줌이 아님 → 이동이 끊기지 않게.
    // 두 손가락이 거의 같이(0.25초 안) 닿았을 때만 줌으로 본다.
    if (!this.pinch && this.joystick.active && Math.abs(a.downTime - b.downTime) > PINCH_TOGETHER_MS) return;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    // 손가락 구분은 터치 고유 번호(identifier)로: 포인터 칸 번호는 다음 손짓에서 다시 쓰일 수 있음
    if (!this.pinch || this.pinch.ids[0] !== a.identifier || this.pinch.ids[1] !== b.identifier) {
      this.pinch = { d0: Math.max(20, d), z0: this.userZoom, ids: [a.identifier, b.identifier] };
      this.joystick.release();
      this.touchTarget = undefined;
      return;
    }
    this.setUserZoom(this.pinch.z0 * (d / this.pinch.d0));
  }

  private interact?: Interact;
  private interactAt = 0;
  private interactLabel?: Phaser.GameObjects.Text;
  private interactKey = "";

  /** 근처에서 할 수 있는 것 중 가장 가까운 것 (건물 정보·펫은 다른 게 없을 때만) */
  private findInteract(): Interact | undefined {
    if (!this.prediction || !this.canAct || this.buildMode || !this.localPlayer) return;
    const me = this.prediction.position;
    const s = this.room.state;
    let best: Interact | undefined;
    const add = (key: string, icon: string, label: string, x: number, y: number, run: () => void, penalty = 0) => {
      const d = Math.hypot(x - me.x, y - me.y) + penalty;
      if (!best || d < best.d) best = { key, icon, label, x, y, run, d };
    };
    // 상점
    if (this.shop?.shopNear(me)) {
      this.buildings.forEach((b) => {
        if (b.kind === "shop" && b.complete && Math.hypot(b.cx - me.x, b.cy - me.y) < 260) add("shop", "🏪", "상점 열기", b.cx, b.cy, () => this.tryOpenShop());
      });
    }
    // 45단계: 🧤 결투 (여우신사 · 끝판왕/모서리 수호자 가까이)
    const dt = this.duelTarget();
    if (dt && dt.m.gloves > 0) add("duel", "🧤", dt.m.gloveWait > 0 ? `결투 (${dt.m.gloveWait}초 뒤)` : "결투", dt.m.x, dt.m.y, () => this.tryDuel(), -400);
    // 순간이동 돌 (모험) · 제단 (생존)
    const ws = this.warpStone();
    if (ws) add("warp", "⭐", "순간이동", ws.x, ws.y, () => this.openWarp());
    if (!this.adv && s.finalState === 0 && Math.hypot(me.x - ALTAR.x, me.y - ALTAR.y) <= ALTAR.useRange) {
      const c = s.cores ?? 0;
      add("altar", "💠", c >= FINAL.coresNeeded ? "끝판왕 소환" : `수호자의 핵 ${c}/${FINAL.coresNeeded}`, ALTAR.x, ALTAR.y, () => this.trySummonFinal());
    }
    // 대장간
    const forge = this.nearBuilding(FORGE_RANGE, (k) => !!BUILDINGS[k].forge);
    if (forge) {
      const lv = s.weaponLevel ?? 0;
      const next = WEAPON_UPGRADES[lv];
      add("forge", "⚒️", next ? `무기 강화 ${lv + 1}강 (${formatStock(next.cost)})` : "무기 최고 단계", forge.cx, forge.cy, () => this.tryForge());
    }
    // 펫 집
    if (this.adv && this.nearPetHouse()) {
      this.buildings.forEach((b) => {
        if (b.kind === "pet_house" && b.complete) add("house", "🏠", "펫 집 (데리고 다닐 펫 바꾸기)", b.cx, b.cy, () => this.togglePetPanel());
      });
    }
    // 길들이기
    const tame = this.tameTarget();
    const tm = tame ? s.monsters.get(tame) : undefined;
    if (tame && tm) {
      const cookie = (s.meal ?? 0) < PET.mealCost;
      add("tame", "🐾", cookie ? "🍪 쿠키 주고 길들이기" : "🍲 회복식 주고 길들이기", tm.x, tm.y, () => this.room.send("tame", { id: tame }), -20);
    }
    // 다친 동료에게 회복식 건네주기
    if ((s.meal ?? 0) > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      s.players.forEach((p: any, id: string) => {
        if (id === this.room.sessionId || p.dead || p.hp >= p.maxHp) return;
        if (Math.hypot(p.x - me.x, p.y - me.y) <= GIVE_RANGE) add("give", "🤝", `${p.name}에게 회복식 건네주기`, p.x, p.y, () => this.room.send("giveMeal", { to: id }));
      });
    }
    // 우체통 · 밥그릇 · 표지판
    this.buildings.forEach((b, id) => {
      if (!b.complete) return;
      const d = Math.hypot(b.cx - me.x, b.cy - me.y);
      // 42단계: 그림 복권 이젤 — 누구나 긁기 (하루 3장)
      if (b.kind === "easel" && d < LOTTERY.range) add("scratch", "🎨", `그림 복권 긁기${this.lottoLeft !== undefined ? ` (오늘 ${this.lottoLeft}장 남음)` : ""}`, b.cx, b.cy, () => openScratch(this.room, id, (left) => (this.lottoLeft = left)), -10);
      if (b.kind === "deco_mailbox" && b.hasLetter && d < MAILBOX.range * 2.5) add("mail", "💌", "편지 받기", b.cx, b.cy, () => this.room.send("takeMail"));
      if (b.kind === "bowl_food" && d < PET_YARD.useRange) add("bowl", "🥣", "밥그릇에 쿠키 넣기", b.cx, b.cy, () => this.tryFillBowl({ tx: b.tx, ty: b.ty }));
    });
    if (this.adv) {
      const sp = this.adv.signPos();
      if (Math.hypot(sp.x - me.x, sp.y - me.y) < 110) add("sign", "📝", "마을 이름 바꾸기", sp.x, sp.y - 20, () => this.adv?.openRename());
    }
    // 21단계: 화로마다 녹일 광석 고르기
    this.buildings.forEach((b, id) => {
      if (b.kind !== "furnace" || !b.complete || Math.hypot(b.cx - me.x, b.cy - me.y) > TILE_SIZE * 1.4) return;
      add("ore:" + id, "♨️", "화로 광석 고르기", b.cx, b.cy, () => openFurnace(this.room, id, () => this.inspectBuilding(b.tx, b.ty)), 100);
    });
    // 건물 정보·업그레이드 (다른 게 없을 때) · 21단계: 누가 지었든 팀 공용
    this.buildings.forEach((b, id) => {
      if (!b.complete || Math.hypot(b.cx - me.x, b.cy - me.y) > TILE_SIZE * 1.4) return;
      const sb = s.buildings.get(id);
      if (!sb) return;
      if (b.kind === "bowl_food" || b.kind === "deco_mailbox" || b.kind === "shop" || b.kind === "furnace") return;
      add("info:" + id, "🔍", `${BUILDINGS[b.kind].name} 정보·업그레이드`, b.cx, b.cy, () => this.inspectBuilding(b.tx, b.ty), 120);
    });
    // 내 펫 돌보기 (제일 나중)
    const pet = s.pets?.get(this.room.sessionId);
    if (pet && !pet.resting && Math.hypot(pet.x - me.x, pet.y - me.y) < 120) add("pet", "🐾", "펫 돌보기 (이름·쓰다듬기)", pet.x, pet.y, () => this.togglePetPanel(), 300);
    return best;
  }

  /** 상호작용 안내 (대상 위 "G 상점 열기") + 폰 ✋ 버튼 아이콘 */
  private updateInteract(time: number) {
    if (time >= this.interactAt) {
      this.interactAt = time + 120;
      const fid = openFurnaceId();
      const fv = fid ? this.buildings.get(fid) : undefined;
      if (fid && (!fv || !this.prediction || Math.hypot(fv.cx - this.prediction.position.x, fv.cy - this.prediction.position.y) > TILE_SIZE * 3)) closeFurnace();
      this.interact = this.findInteract();
    }
    const it = this.interact;
    if (!this.interactLabel) {
      this.interactLabel = this.add
        .text(0, 0, "", { fontSize: "13px", fontStyle: "bold", color: "#ffffff", backgroundColor: "rgba(40,24,60,0.82)", padding: { x: 7, y: 4 } })
        .setOrigin(0.5, 1)
        .setDepth(20000);
    }
    const touch = document.body.classList.contains("touch");
    const key = it ? `${it.key}|${it.label}` : "";
    if (key !== this.interactKey) {
      this.interactKey = key;
      if (it) this.interactLabel.setText(touch ? `${it.icon} ${it.label}` : `${keyLabel("interact")}  ${it.icon} ${it.label}`);
      this.controls.setInteract(it ? it.icon : null, it?.label ?? "");
    }
    this.interactLabel.setVisible(!!it);
    if (it) this.interactLabel.setPosition(it.x, it.y - 40);
  }

  /** G · ✋ (64단계): 지금 안내된 것 하기 */
  private doInteract() {
    if (!this.canAct) return;
    if (isMenuOpen()) closeMenu();
    const it = this.findInteract();
    if (!it) return showToast("가까이에 할 수 있는 게 없어요");
    sfx.click();
    it.run();
    gameEvents.emit("interact", { kind: it.key });
  }

  /** 내 건물 정보: 건설 모드로 들어가 그 건물을 가리킴 (업그레이드·돌리기·옮기기·철거 창) */
  private inspectBuilding(tx: number, ty: number) {
    this.setBuildMode(true);
    this.mouseActive = false;
    this.touchTarget = { tx, ty };
    // 28단계: 창을 연 건물에 고정 — 버튼을 누르려고 마우스를 옮겨도 창이 다른 건물로 바뀌거나 닫히지 않게
    this.pinnedTile = { tx, ty };
  }

  /** 30단계: 지금 창을 열어 쓰는 건물을 서버에 알림 (건축봇이 그 건물은 철거하지 않음) */
  private usingAt = 0;
  private usingId = "";
  private sendUsingBld(time: number) {
    if (time < this.usingAt || !this.room) return;
    this.usingAt = time + 300;
    let id = openFurnaceId();
    if (!id && this.pinnedTile) id = this.tileBuildings.get(`${this.pinnedTile.tx},${this.pinnedTile.ty}`)?.id ?? "";
    if (!id && isShopOpen() && this.shop && this.prediction) id = this.shop.shopIdNear(this.prediction.position);
    if (id === this.usingId) return;
    this.usingId = id;
    this.room.send("usingBld", { id });
  }

  /** 18단계: 상점 창 (상점 근처에서 V / 🏪) */
  private tryOpenShop() {
    if (!this.shop || !this.canAct || !this.prediction) return;
    if (isShopOpen()) return closeShop();
    if (!this.shop.shopNear(this.prediction.position)) return showToast("🏪 상점 가까이에서 열 수 있어요 (마을에 상점을 지으세요)");
    openShop(this.room);
  }

  /** 건물 그림 만들기 (19단계: 옮기거나 돌릴 때 다시 만듦) */
  private mountBuilding(b: any, id: string): BuildingView {
    const view = new BuildingView(this, b.kind, b.tx, b.ty);
    view.tx = b.tx;
    view.ty = b.ty;
    view.setProgress(b.progress);
    this.buildings.set(id, view);
    for (const t of buildingTiles(b.kind, b.tx, b.ty)) this.tileBuildings.set(`${t.tx},${t.ty}`, { id, kind: b.kind, owner: b.owner });
    return view;
  }

  private unmountBuilding(id: string, quiet = false) {
    const view = this.buildings.get(id);
    if (!view) return;
    view.destroy(quiet);
    this.buildings.delete(id);
    for (const t of buildingTiles(view.kind, view.tx, view.ty)) {
      if (this.tileBuildings.get(`${t.tx},${t.ty}`)?.id === id) this.tileBuildings.delete(`${t.tx},${t.ty}`);
    }
  }

  /** 19단계: 펫 창 (P · 내 펫 누르기 · 펫 배지) */
  private togglePetPanel() {
    if (isPetPanelOpen()) return closePetPanel();
    openPetPanel(this.room, { nearHouse: () => this.nearPetHouse() });
  }

  /** 19단계 펫 마당: 쉬는 펫이 노는 곳 (펫 집 가운데, 없으면 마을 가운데) */
  yardHome(): { x: number; y: number } | undefined {
    const s = this.room.state;
    let home: { x: number; y: number } | undefined;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    s.buildings?.forEach((b: any) => {
      if (!home && b.kind === "pet_house" && b.progress >= 100) home = { x: (b.tx + 1) * TILE_SIZE, y: (b.ty + 1) * TILE_SIZE + 80 };
    });
    if (!home && s.villageX) home = { x: s.villageX + 80, y: s.villageY + 60 };
    // 21단계: 생존 모드는 시작 지점(맵 가운데) 근처
    if (!home && !this.adv && s.mapWidth) home = { x: s.mapWidth / 2, y: s.mapWidth / 2 + 70 };
    return home;
  }

  /** 펫 집 가까이인지 (데리고 다닐 펫 바꾸기) */
  nearPetHouse(): boolean {
    if (!this.prediction) return false;
    const me = this.prediction.position;
    let near = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.buildings?.forEach((b: any) => {
      if (b.kind === "pet_house" && b.progress >= 100 && Math.hypot((b.tx + 1) * TILE_SIZE - me.x, (b.ty + 1) * TILE_SIZE - me.y) <= PET_YARD.useRange) near = true;
    });
    return near;
  }

  /** 쉬는 펫들이 놀 곳을 다시 (펫 집이 생기거나 없어짐) */
  private refreshYard() {
    const home = this.yardHome();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.pets?.forEach((p: any, key: string) => {
      if (p.resting) this.pets.get(key)?.setResting(home);
    });
  }

  /** 18단계: 가방 (I / 🎒) */
  private toggleBag() {
    if (!this.adv) return;
    if (isBagOpen()) return closeBag();
    openBag(this.room);
  }

  /** 13-A: 건네줄 수 있는 가장 가까운 동료 */
  private nearestMate(): { id: string; name: string } | undefined {
    if (!this.prediction || !this.canAct) return;
    const me = this.prediction.position;
    let best: { id: string; name: string } | undefined;
    let bd = GIVE_RANGE;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.players.forEach((p: any, id: string) => {
      if (id === this.room.sessionId || p.dead) return;
      const d = Math.hypot(p.x - me.x, p.y - me.y);
      if (d <= bd) {
        bd = d;
        best = { id, name: p.name };
      }
    });
    return best;
  }

  private tryGiveMeal() {
    if (!this.canAct) return;
    const mate = this.nearestMate();
    if (!mate) return showToast("가까이에 동료가 없어요");
    this.room.send("giveMeal", { to: mate.id });
  }

  /** 근처에 완성된 건물 중 조건에 맞는 것 */
  private nearBuilding(range: number, test: (kind: BuildingKind) => boolean): BuildingView | undefined {
    if (!this.prediction || !this.canAct) return;
    const me = this.prediction.position;
    let found: BuildingView | undefined;
    this.buildings.forEach((b) => {
      if (!found && b.complete && test(b.kind) && Math.hypot(b.cx - me.x, b.cy - me.y) <= range) found = b;
    });
    return found;
  }

  /** 대장간 근처면 강화 버튼 (다음 단계 비용) */
  private updateForgeButton() {
    const forge = this.nearBuilding(FORGE_RANGE, (k) => !!BUILDINGS[k].forge);
    const level = this.room.state.weaponLevel ?? 0;
    if (!forge) return this.controls.setForge(null, "", false);
    const next = WEAPON_UPGRADES[level];
    if (!next) return this.controls.setForge("최고 단계", `무기 ${level}강 (최고)`, false);
    const cost = formatStock(next.cost);
    this.controls.setForge(
      `${level + 1}강 ${cost}`,
      `무기 강화 ${level}강 → ${level + 1}강: 팀 전체 피해 +${weaponBonus(level)} → +${next.damage} (${keyLabel("interact")})`,
      canPay(this.stock(), next.cost),
    );
  }

  private tryForge() {
    if (!this.canAct) return;
    if (!this.nearBuilding(FORGE_RANGE, (k) => !!BUILDINGS[k].forge)) {
      showToast("대장간 가까이에서 강화할 수 있어요");
      return;
    }
    const next = WEAPON_UPGRADES[this.room.state.weaponLevel ?? 0];
    if (!next) return showToast("무기가 이미 최고 단계예요");
    if (!canPay(this.stock(), next.cost)) return showToast(`재료가 부족해요 (${formatStock(next.cost)})`);
    this.room.send("upgradeWeapon");
  }

  /** 감시탑 근처에 서 있으면 시야 확장 (카메라 줌 아웃) */
  private updateVision(delta: number) {
    let zoom = 1;
    if (this.prediction && this.localPlayer && !this.localPlayer.dead) {
      const me = this.prediction.position;
      this.buildings.forEach((b) => {
        const v = BUILDINGS[b.kind]?.vision;
        if (v && b.complete && Math.hypot(b.cx - me.x, b.cy - me.y) <= v.radius) zoom = Math.min(zoom, v.zoom);
      });
    }
    // 20단계: 내가 정한 확대·축소 (두 손가락 · 마우스 휠)
    zoom *= this.userZoom;
    const cam = this.cameras.main;
    if (Math.abs(cam.zoom - zoom) < 0.002) return;
    // 손가락으로 줌하는 동안은 바로 따라오게
    const t = this.pinch ? 1 : 1 - Math.exp((-6 * delta) / 1000);
    cam.setZoom(cam.zoom + (zoom - cam.zoom) * t);
  }

  /** 보스 패턴 경고 */
  private onBossCast(e: BossCastEvent) {
    const view = this.monsters.get(e.id);
    const vol = this.hearVolume(e.x, e.y);
    if (view) this.floatText(view.x, view.y - 60, `${e.name}!`, true, "#ffd84a"); // 55단계: 빨강 대신 노랑
    sfx.warning(vol);
    // 45-2단계: 예고는 노랑(땅) · 보라(탄막·소환) — 빨간색 안 씀. 속성 색은 터질 때 효과에만
    const fxc = BOSS_WARN.ground;
    const vol2 = BOSS_WARN.volley;
    switch (e.pattern) {
      case "slam":
        this.effects.warnCircle(e.x, e.y, e.radius ?? 100, e.delayMs ?? 1000, fxc);
        view?.windup(e.delayMs ?? 1000);
        break;
      case "boulders":
        for (const s of e.spots ?? []) {
          this.effects.warnCircle(s.x, s.y, e.radius ?? 50, e.delayMs ?? 1000, fxc);
          if (e.fx) this.effects.fallingOrb(s.x, s.y, e.delayMs ?? 1000, e.fx);
          else this.effects.fallingBoulder(s.x, s.y, e.delayMs ?? 1000);
        }
        view?.windup(400);
        break;
      case "charge":
        this.effects.warnLine(e.x, e.y, e.dx ?? 1, e.dy ?? 0, (e.length ?? 300) + (e.radius ?? 30), (e.radius ?? 30) * 2, e.delayMs ?? 700);
        view?.windup(e.delayMs ?? 700);
        break;
      case "barrage":
      case "spiral":
        view?.windup(e.delayMs ?? 500);
        // 탄막 예고: 보스 둘레 노란 고리 (쏘기 전까지)
        this.effects.warnRing(e.x, e.y, 40, 110, e.delayMs ?? 500, vol2);
        // 55단계: 틈이 있는 원형 탄막 — 빠져나갈 쪽을 연두로
        if (e.gap && e.count && e.angle !== undefined) this.effects.warnGap(e.x, e.y, e.angle, e.gap / e.count / 2, e.delayMs ?? 500);
        break;
      case "fan":
        view?.windup(e.delayMs ?? 500);
        this.effects.warnFan(e.x, e.y, e.dx ?? 1, e.dy ?? 0, e.spread ?? 60, e.length ?? 400, e.count ?? 5, e.delayMs ?? 500, vol2);
        break;
      case "zones":
        view?.windup(e.delayMs ?? 1500);
        this.effects.warnZones(e.x, e.y, e.radius ?? 300, e.spots ?? [], e.safeRadius ?? 60, e.delayMs ?? 1500);
        break;
      case "puddles":
        view?.windup(400);
        for (const sp of e.spots ?? []) this.effects.warnCircle(sp.x, sp.y, e.radius ?? 60, e.delayMs ?? 800, fxc);
        break;
      case "nova": {
        // 안쪽부터 차례로 퍼지는 고리: 고리마다 그 순간까지 경고
        const w = e.width ?? 50;
        (e.rings ?? []).forEach((r, i) => {
          const ms = (e.delayMs ?? 1000) + i * (e.stepMs ?? 400);
          this.effects.warnRing(e.x, e.y, Math.max(0, r - w / 2), r + w / 2, ms, fxc);
        });
        view?.windup(e.delayMs ?? 1000);
        break;
      }
      case "summon":
        this.effects.ring(e.x, e.y, 90, vol2, 3);
        sfx.bossRoar(vol * 0.6);
        break;
      // ── 62단계 수호자 전용 ──
      case "dive": {
        // 불새 급강하: 내려앉을 자리 노란 원 + 불 고리 자리 (얇은 고리)
        const at = e.spots?.[0] ?? { x: e.x, y: e.y };
        this.effects.warnCircle(at.x, at.y, e.radius ?? 100, e.delayMs ?? 1200, fxc);
        if (e.ring) this.effects.warnRing(at.x, at.y, e.ring - 24, e.ring + 24, e.delayMs ?? 1200, vol2);
        this.effects.burst(e.x, e.y, { texture: "spark", tint: [0xffd24a, 0xfff1a8], count: 14, speed: [40, 160], lifespan: 600, scale: [1.4, 0], angle: [240, 300] });
        break;
      }
      case "icefloor":
        view?.windup(400);
        for (const sp of e.spots ?? []) this.effects.warnCircle(sp.x, sp.y, e.radius ?? 70, e.delayMs ?? 800, fxc);
        break;
      case "vines":
        view?.windup(e.delayMs ?? 1000);
        for (const l of e.lines ?? []) {
          const dx = l.x2 - l.x1;
          const dy = l.y2 - l.y1;
          const len = Math.hypot(dx, dy) || 1;
          this.effects.warnLine(l.x1, l.y1, dx / len, dy / len, len, e.width ?? 40, e.delayMs ?? 1000, fxc);
        }
        break;
      case "clones":
        for (const sp of e.spots ?? []) this.effects.burst(sp.x, sp.y, { texture: "puff", tint: [0xb98aff, 0x9fe07a], count: 12, speed: [30, 110], lifespan: 600, scale: [1.6, 0] });
        this.floatText(e.x, e.y - 90, "🌿 진짜는 하나! 그림자를 찾아요", true, "#d8ffb0");
        break;
      case "blink": {
        const to = e.spots?.[0];
        this.effects.burst(e.x, e.y, { texture: "puff", tint: 0x8a3aff, count: 12, speed: [30, 100], lifespan: 500, scale: [1, 2] });
        if (to) this.effects.burst(to.x, to.y, { texture: "spark", tint: [0xc070ff, 0xffffff], count: 16, speed: [60, 180], lifespan: 500, scale: [1.2, 0] });
        break;
      }
    }
  }

  private stock(): Stock {
    const s = {} as Stock;
    for (const id of RESOURCE_TYPE_IDS) s[id] = this.room.state[id] ?? 0;
    return s;
  }

  /** 완성된 건물 종류 (기술 단계) */
  private completedKinds(): Set<string> {
    const set = new Set<string>();
    this.room.state.buildings.forEach((b: any) => {
      if (b.progress >= 100) set.add(b.kind);
    });
    return set;
  }

  /** 이번 판에 고른 내 능력 (합산 효과) */
  private myPerks() {
    return perkStats(this.localPlayer?.perks);
  }

  /** 서버가 적용한 내 환생 능력치 */
  private myLevels() {
    return levelsFromArray(this.localPlayer?.levels);
  }

  // ───────────────────────── 입력 ─────────────────────────

  private setupInput() {
    const K = Phaser.Input.Keyboard.KeyCodes;
    // 39단계: 키 설정 — 모든 동작 키를 keymap 에서 (Phaser 고정 키 대신 한 곳에서 받음)
    // 45단계: 결투 키를 가장 먼저 받음 (결투 중엔 바깥 세상 키를 막음)
    this.duel = new DuelController(this.room, () => this.game, { onStart: () => this.onDuelStart(), onEnd: () => this.onDuelEnd() });
    document.getElementById("btn-duel")?.addEventListener("click", () => this.tryDuel());
    window.addEventListener("keydown", (e) => this.onCommandKey(e), { capture: true });
    window.addEventListener("keydown", (e) => this.onActionKey(e));
    // 건물 창 버튼의 노란 단축키 글자도 지금 키로
    const panelKeys = () => {
      for (const [btn, id] of [["btn-upgrade", "upgrade"], ["btn-rotate", "rotate"], ["btn-move", "move"], ["btn-demolish", "demolish"]]) {
        const l = document.querySelector(`#${btn} .hk-l`);
        if (l) l.textContent = keyLabel(id);
      }
      this.upgradeKey = "";
    };
    panelKeys();
    const offKeys = onKeysChange(panelKeys);
    this.events.once("shutdown", () => {
      clearHeld();
      offKeys();
    });
    // Esc: 창 닫기 → 건설 취소 → 일시정지 (일시정지 중엔 Phaser 키가 멈추므로 DOM 으로 받음)
    window.addEventListener("keydown", (e) => this.onEscape(e), { capture: true });
    // 33단계: 건설 단축키 (B · V 메뉴 → 글자). Phaser 보다 먼저 받아서, 메뉴가 쓴 글자는 이동·고급 단축키로 새지 않게 막음
    window.addEventListener("keydown", (e) => this.onBuildHotkey(e), { capture: true });
    document.getElementById("btn-pause")?.addEventListener("click", () => this.togglePause());
    // 19단계: 펫 배지를 누르면 펫 창 (폰에서도)
    document.getElementById("pet-badge")?.addEventListener("click", () => this.togglePetPanel());
    document.getElementById("pause-resume")?.addEventListener("click", () => this.room.send("pause", { on: false }));
    document.getElementById("btn-upgrade")?.addEventListener("click", () => this.tryUpgrade());
    document.getElementById("btn-upgrade-all")?.addEventListener("click", () => this.tryUpgradeAll());
    document.getElementById("btn-rotate")?.addEventListener("click", () => this.rotateDecor());
    document.getElementById("btn-move")?.addEventListener("click", () => this.startMove());
    document.getElementById("btn-merge")?.addEventListener("click", () => this.tryMerge());
    document.getElementById("btn-demolish")?.addEventListener("click", () => {
      const t = this.upgradeTile;
      if (t) this.tryDemolish(t);
    });

    this.joystick = new VirtualJoystick(this);
    this.joystick.onTap = (p) => this.touchWorldTap(p);
    // ── 15단계: 이모티콘 (T / 😊) · 모자 · 업적 알림 ──
    setupEmotePicker((emote) => {
      this.room.send("emote", { emote });
      collection.add("emotes");
    });
    setHatChangeHandler((hat) => this.room.send("setHat", { hat }));
    collection.onUnlock((id) => {
      const a = ACHIEVEMENTS[id as AchievementId];
      if (!a) return;
      // 토스트와 따로 뜨는 업적 알림 (여러 개면 차례로 3초씩)
      const at = Math.max(this.time.now, this.achvToastAt);
      this.achvToastAt = at + 3000;
      this.time.delayedCall(at - this.time.now, () => {
        sfx.powerUp();
        const el = document.getElementById("achv-pop")!;
        el.textContent = `🏆 업적 달성: ${a.icon} ${a.name} — ${HATS[a.hat].name}을(를) 받았어요! (👒에서 쓰기)`;
        el.hidden = false;
        el.style.animation = "none";
        void el.offsetWidth;
        el.style.animation = "";
        window.clearTimeout(this.achvHideTimer);
        this.achvHideTimer = window.setTimeout(() => (el.hidden = true), 2900);
      });
    });
    collection.check();

    this.controls = new Controls({
      onToggleBuild: () => this.setBuildMode(!this.buildMode),
      onSelectKind: (kind, fromHotkey) => this.selectKind(kind, fromHotkey),
      onActionPress: () => {
        if (this.buildMode) this.tryPlace();
        else this.tryAttack();
      },
      onSkill: () => this.trySlot(1),
      onSkill2: () => this.trySlot(2),
      onUlt: () => this.trySlot(3),
      onEat: () => this.room.send("eat"),
      onCook: () => this.room.send("cook"),
      onGive: () => this.tryGiveMeal(),
      onTame: () => this.tryTame(),
      onForge: () => this.tryForge(),
      onAltar: () => this.trySummonFinal(),
      onWarp: () => this.openWarp(),
      onShop: () => this.tryOpenShop(),
      onBag: () => this.toggleBag(),
      onInteract: () => this.doInteract(),
      onMenu: () => toggleMenu(),
      onDash: () => this.tryDash(),
    });
    // 20단계: 큰 메뉴 · 빠른 사용 칸
    setupPartyList(this.room);
    // 36단계: 배치도를 누르면 유령 건물을 원하는 곳에 놓기
    setBlueprintPlacer((req) => this.startBlueprintPlace(req));
    this.events.once("shutdown", () => {
      setBlueprintPlacer(undefined);
      this.endBlueprintPlace();
    });
    window.addEventListener("keydown", (e) => this.onBlueprintPlaceKey(e), { capture: true });
    setupMainMenu(this.room, !!this.adv, {
      nearPetHouse: () => this.nearPetHouse(),
      setMapBig: (on) => this.minimap.setBig(on),
      isMapBig: () => this.minimap.isBig,
    });
    setupQuickbar(this.room, !!this.adv);
    startLayout();
    // 40단계: 폰 · 아이패드 화면 정리 (한 줄 정보 · 오른쪽 위 아이콘 · 방 코드는 대기 화면·메뉴 안)
    setupPhoneHud(this.room);
    if (this.adv) this.controls.setAdventure(true);
    document.getElementById("btn-ready-night")?.addEventListener("click", () => this.toggleNightReady());

    // 우클릭은 철거에 쓰므로 브라우저 메뉴를 끈다
    this.input.mouse?.disableContextMenu();

    // 마우스: 건설 모드면 가리킨 칸에 미리보기/클릭 설치/우클릭 철거, 아니면 클릭한 방향으로 공격
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) return;
      this.mouseActive = true;
      this.mouseTile = this.worldToTile(p.worldX, p.worldY);
    });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      // 48단계: 명화 낙하 자리 고르는 중 — 클릭·탭 = 그 자리에 떨어뜨리기, 우클릭 = 취소
      if (this.mdAim) {
        if (p.wasTouch) {
          if (this.touchesDown().length >= 2 || this.joystick.inStickZone(p.x, p.y)) return;
          this.mouseActive = false;
        } else {
          this.mouseActive = true;
          if (p.rightButtonDown()) return this.endMasterAim();
          if (!p.leftButtonDown()) return;
        }
        p.updateWorldPoint(this.cameras.main);
        return this.confirmMasterAim(p.worldX, p.worldY);
      }
      // 36단계: 배치도 자리 고르는 중 — 마우스 클릭 = 놓기(우클릭 = 취소), 손가락 = 그 자리로 옮기기 (✓ 로 놓기)
      if (this.bpPlace) {
        if (p.wasTouch) {
          if (this.touchesDown().length >= 2 || this.joystick.inStickZone(p.x, p.y)) return;
          this.mouseActive = false;
          this.bpPlace.tile = this.worldToTile(p.worldX, p.worldY);
          return;
        }
        this.mouseActive = true;
        if (p.rightButtonDown()) return this.endBlueprintPlace(true);
        if (p.leftButtonDown()) {
          this.bpPlace.tile = this.worldToTile(p.worldX, p.worldY);
          this.confirmBlueprintPlace();
        }
        return;
      }
      if (p.wasTouch) {
        // 터치: 건설 모드에서 화면 오른쪽을 탭하면 그 칸을 설치 위치로 지정 (왼쪽은 조이스틱)
        //       내 건물을 탭하면 철거 준비, 한 번 더 탭하면 철거
        this.mouseActive = false;
        // 20단계: 두 손가락(줌) 중이면 짓지 않음 · 건설 모드에서는 왼쪽 아래 조이스틱 자리만 빼고 어디든 지을 수 있음
        if (this.touchesDown().length >= 2) return;
        const stick = this.joystick.inStickZone(p.x, p.y);
        if (this.buildMode) {
          if (!stick) this.onBuildTap(this.worldToTile(p.worldX, p.worldY));
          return;
        }
        // 40단계: 조이스틱 자리면 조이스틱 (떠다니는 조이스틱은 화면 전체 → 짧게 톡 누르면 joystick.onTap 으로 아래 탭)
        if (stick) return;
        // 29-2단계: 건물을 길게 누르면 봇이 건드리지 않기
        this.startLockPress(p);
        this.touchWorldTap(p);
        return;
      }
      this.mouseActive = true;
      if (p.rightButtonDown()) {
        if (this.buildMode) this.tryDemolish(this.worldToTile(p.worldX, p.worldY));
        else {
          // 29-2단계: 우클릭 = 봇이 건드리지 않기
          p.updateWorldPoint(this.cameras.main);
          this.toggleBotLock(this.worldToTile(p.worldX, p.worldY));
        }
        return;
      }
      if (!p.leftButtonDown()) return;
      if (this.buildMode) {
        this.mouseTile = this.worldToTile(p.worldX, p.worldY);
        // 28단계: 건물을 누르면 그 건물 창에 고정 · 빈칸을 누르면 고정 풀기
        this.pinnedTile = !this.moving && this.tileBuildings.has(`${this.mouseTile.tx},${this.mouseTile.ty}`) ? this.mouseTile : undefined;
        // 58단계: 가리키기만 해서는 창이 안 뜨므로, 누른 건물 창은 조금 멀어도 그대로 (빈칸을 누르면 풀림)
        this.pinSelected = this.pinnedTile;
        this.tryPlace();
      } else if (this.bowlInReach(this.worldToTile(p.worldX, p.worldY)) && this.tryFillBowl(this.worldToTile(p.worldX, p.worldY))) {
        // 54단계: 가까이 있는 밥그릇은 고르기보다 쿠키 넣기 먼저 (38단계 건물 고르기에 막혀 있던 19단계 기능)
      } else if (this.trySelectAt(p.worldX, p.worldY)) {
        // 38단계: 봇·건물을 누르면 고르기 (가까이에 몬스터가 없을 때만 — 싸울 땐 클릭 = 공격)
      } else if (this.myPetAt(p.worldX, p.worldY)) {
        // 19단계: 내 펫을 누르면 펫 창 (이름 짓기 · 쓰다듬기)
        this.togglePetPanel();
      } else if (this.tryFillBowl(this.worldToTile(p.worldX, p.worldY))) {
        // 19단계: 밥그릇을 누르면 펫 쿠키 넣기
      } else {
        // 37단계: 자원 그림을 직접 누르면 그 자원 쪽으로 (닿을 때) — 아니면 누른 방향
        const id = this.resourceAtPoint(p.worldX, p.worldY, 8);
        const rv = id ? this.resources.get(id) : undefined;
        const me = this.localView?.container;
        if (rv && me && resourceGap(rv.kind, rv.x, rv.y, me.x, me.y) <= HARVEST_REACH) {
          const q = rv.hitPoint(me.x, me.y);
          const d = Math.hypot(q.x - me.x, q.y - me.y) || 1;
          this.tryAttack({ x: (q.x - me.x) / d, y: (q.y - me.y) / d });
        } else this.tryAttack(this.aimAtPointer(p));
      }
    });
    this.input.on("gameout", () => (this.mouseActive = false));
    // 20단계: 마우스 휠로 확대·축소
    this.input.on("wheel", (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      this.setUserZoom(this.userZoom * (dy > 0 ? 0.9 : 1 / 0.9));
    });
  }

  /** 29-2단계: 건물 길게 누르기 (0.6초) → 봇이 건드리지 않기 */
  private lockPress?: Phaser.Time.TimerEvent;
  private startLockPress(p: Phaser.Input.Pointer) {
    this.lockPress?.remove();
    const tile = this.worldToTile(p.worldX, p.worldY);
    if (!this.tileBuildings.has(`${tile.tx},${tile.ty}`)) return;
    const sx = p.x;
    const sy = p.y;
    const cancel = () => {
      this.lockPress?.remove();
      this.lockPress = undefined;
      this.input.off("pointerup", cancel);
      this.input.off("pointermove", moved);
    };
    const moved = (q: Phaser.Input.Pointer) => {
      if (q.id === p.id && Math.hypot(q.x - sx, q.y - sy) > 14) cancel();
    };
    this.input.on("pointerup", cancel);
    this.input.on("pointermove", moved);
    this.lockPress = this.time.delayedCall(600, () => {
      cancel();
      this.toggleBotLock(tile);
    });
  }

  private toggleBotLock(tile: Tile) {
    const t = this.tileBuildings.get(`${tile.tx},${tile.ty}`);
    if (!t) return;
    sfx.click();
    this.room.send("botLock", { id: t.id });
  }

  /** 19단계 그네: 누가 올라서 있으면 흔들흔들 */
  private updateSwings() {
    this.buildings.forEach((v) => {
      if (v.kind !== "deco_swing") return;
      let on = false;
      if (v.complete) {
        this.players.forEach((p) => {
          if (!on && p.container.visible && Math.hypot(p.container.x - v.cx, p.container.y - v.cy) <= SWING_SIT) on = true;
        });
      }
      v.setSwinging(on);
    });
  }

  /** 54단계: 그 칸이 손 닿는 밥그릇인지 */
  private bowlInReach(tile: Tile): boolean {
    const t = this.tileBuildings.get(`${tile.tx},${tile.ty}`);
    if (!t || t.kind !== "bowl_food" || !this.prediction) return false;
    const me = this.prediction.position;
    return Math.hypot((tile.tx + 0.5) * TILE_SIZE - me.x, (tile.ty + 0.5) * TILE_SIZE - me.y) <= PET_YARD.useRange;
  }

  /** 19단계: 누른 칸이 밥그릇이면 펫 쿠키 넣기 (넣었으면 true) */
  private tryFillBowl(tile: Tile): boolean {
    const t = this.tileBuildings.get(`${tile.tx},${tile.ty}`);
    if (!t || t.kind !== "bowl_food" || !this.prediction) return false;
    const me = this.prediction.position;
    if (Math.hypot((tile.tx + 0.5) * TILE_SIZE - me.x, (tile.ty + 0.5) * TILE_SIZE - me.y) > PET_YARD.useRange) {
      showToast("🥣 밥그릇 가까이에서 눌러 펫 쿠키를 넣어요");
      return true;
    }
    const me2 = this.room.state.players.get(this.room.sessionId);
    if (!((me2?.bag?.get("pet_cookie") ?? 0) > 0)) {
      showToast("가방에 🍪 펫 쿠키가 없어요 (🏪 상점에서 사요)");
      return true;
    }
    this.room.send("fillBowl", { id: t.id });
    return true;
  }

  /** 이 자리에 내 펫(데리고 다니는 펫)이 있는지 */
  private myPetAt(x: number, y: number) {
    return !!this.pets.get(this.room.sessionId)?.hitTest(x, y);
  }

  private aimAtPointer(p: Phaser.Input.Pointer): Vec2 | undefined {
    if (!this.localView) return;
    p.updateWorldPoint(this.cameras.main);
    // 68단계: 30일 히든 보스 — 머리는 화면 위쪽(카메라 기준)에 그려지고 서버 판정 자리는 모두의 가운데 위.
    // 그려진 머리를 누르면 판정 자리 쪽으로 조준 (여럿이 떨어져 있거나 브레스로 머리가 옆으로 가도 맞게)
    const sky = this.skyView?.aimAt(p.worldX, p.worldY);
    this.skyAimPart = sky?.part;
    const head = sky?.part === "head" ? this.skyView?.headFor(this.localView.container) : undefined;
    const tx = head ? head.x : p.worldX;
    const ty = head ? head.y : p.worldY;
    const dx = tx - this.localView.container.x;
    const dy = ty - this.localView.container.y;
    const d = Math.hypot(dx, dy);
    return d > 1 ? { x: dx / d, y: dy / d } : undefined;
  }

  private readMoveInput(): Vec2 {
    if (duelStore.active || this.localPlayer?.dazed) return { x: 0, y: 0 };
    if (this.joystick.active) {
      return { x: round2(this.joystick.vector.x), y: round2(this.joystick.vector.y) };
    }
    // 39단계: 키 설정의 이동 키 (채팅 중·일시정지 중엔 안 움직임)
    if (!this.input.keyboard?.enabled || isCapturing()) return { x: 0, y: 0 };
    let x = (heldKey("right") ? 1 : 0) - (heldKey("left") ? 1 : 0);
    let y = (heldKey("down") ? 1 : 0) - (heldKey("up") ? 1 : 0);
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  /** 42단계 "미끌미끌 물감 비": 입력이 천천히 따라옴 (보내기 전에 부드럽게 → 서버·예측이 같은 입력) */
  private slip = { x: 0, y: 0 };
  /** 65단계: 얼음 바닥 알림 마지막 시각 */
  private iceToastAt = 0;
  private fixedTick() {
    if (!this.prediction) return;
    let input = this.readMoveInput();
    if ((this.localPlayer?.paint ?? 0) & PAINT_BIT.slippery) {
      this.slip.x += (input.x - this.slip.x) * SLIPPERY_FOLLOW;
      this.slip.y += (input.y - this.slip.y) * SLIPPERY_FOLLOW;
      const sx = round2(this.slip.x);
      const sy = round2(this.slip.y);
      input = { x: Math.abs(sx) < 0.02 ? 0 : sx, y: Math.abs(sy) < 0.02 ? 0 : sy };
    } else this.slip = { x: input.x, y: input.y };
    this.lastInput = input;
    const before = this.prediction.position;
    const bx = before.x;
    const by = before.y;
    const msg = this.prediction.step(input);
    if (msg) {
      this.room.send("input", msg);
      const after = this.prediction.position;
      const distance = Math.hypot(after.x - bx, after.y - by);
      if (distance > 0) gameEvents.emit("moved", { distance });
    }
  }

  // ───────────────────────── 상태 동기화 ─────────────────────────

  private listenToState() {
    const $ = getStateCallbacks(this.room);
    // 16단계: 마을 이름이 바뀌면 표지판·배지도
    if (this.adv) $(this.room.state).listen("villageName", (v: string) => this.adv?.setVillageName(v));
    // 19단계: 마을 예쁨 점수 (꾸미기 건물)
    $(this.room.state).listen("beauty", (v: number, prev: number | undefined) => {
      const el = document.getElementById("beauty-badge")!;
      el.hidden = !(v > 0);
      const tier = beautyTier(v || 0);
      const next = nextBeautyTier(v || 0);
      document.getElementById("beauty-count")!.textContent = `🌸 ${v}`;
      el.title = `마을 예쁨 점수 ${v} · ${tier.name}: ${tier.desc}${next ? ` (다음: ${next.at}점 ${next.name})` : ""}`;
      if (prev !== undefined && v > prev) {
        el.classList.remove("bump");
        void el.offsetWidth;
        el.classList.add("bump");
      }
    });
    const state = this.room.state;

    $(state).players.onAdd((player: any, sessionId: string) => {
      const isLocal = sessionId === this.room.sessionId;
      const view = new PlayerView(this, player.x, player.y, player.color, player.name, isLocal);
      this.players.set(sessionId, view);

      if (isLocal) {
        this.localView = view;
        this.localPlayer = player;
        this.prediction = new Prediction(
          player.x,
          player.y,
          this.world,
          () => !!player.dead,
          () => speedFor(this.myLevels().speed) * perkSpeedMul(player.perks) * (player.chilled ? CHILL_MUL : 1) * (player.onIce && !player.dead ? GUARDIAN_GIMMICK.frost.iceSpeedMul : 1) * (player.speedSec > 0 && !player.dead ? POTION.speed.mul : 1) * (player.dark && !player.dead ? DARKNESS.speedMul : 1) * (classOf(player.cls).speedMul ?? 1) * (1 + (player.gearSpd ?? 0) / 100) * paintSpeedMul(player.paint) * (player.fast ? ADMIN_FAST_MUL : 1) * this.gameSpeed(),
        );
        this.cameras.main.startFollow(view.container, true, 0.2, 0.2);
        $(player).onChange(() => this.prediction!.reconcile(player.x, player.y, player.lastSeq));
        $(player).listen("dashCharges", () => (this.dashSpent = 0));
      } else {
        $(player).onChange(() => view.pushSnapshot(player.x, player.y));
      }
      $(player).listen("maxHp", (maxHp: number) => view.setMaxHp(maxHp));
      $(player).listen("hp", (hp: number, prev: number | undefined) => {
        view.setHp(hp, prev);
        if (prev === undefined || player.dead) return;
        const c = view.container;
        if (hp < prev) {
          // 맞음: 데미지 숫자 + 빨간 파티클, 나라면 화면 흔들림 + 소리
          this.damageNumber(c.x, c.y - 26, prev - hp, isLocal ? "#ff86b4" : "#ffb8d0", isLocal);
          this.effects.burst(c.x, c.y, { texture: "spark", tint: [0xffd1e8, 0xfff2a8, 0xffffff, PLAYER_COLORS[player.color % 4]], count: isLocal ? 10 : 6, speed: [60, 170], lifespan: 420, scale: [1.1, 0] });
          if (isLocal) {
            sfx.playerHurt();
            this.shake(140, 0.006);
          }
        } else if (isLocal && hp - prev >= 5) {
          sfx.heal();
        }
      });
      $(player).listen("level", (level: number) => view.setLevel(level));
      // 56단계: 칭호 (이름 위)
      $(player).listen("title" as never, (t: string) => view.setTitle(t ?? ""));
      // 15단계: 꾸미기 모자 (모두에게 보임)
      // 21단계: 이름표 색 · 펫 장식
      $(player).listen("nameColor", (c: string) => view.setNameColor(isNameColorId(c) ? NAME_COLORS[c].color : ""));
      // 71단계: 기록 이름 색 칭호 (상점 이름표 색보다 위)
      $(player).listen("nameRank", (r: number) => view.setNameRank(r ?? 0));
      // 27단계: 장비 (이름 옆 아이콘)
      $(player).listen("gear", (g: string) => view.setGear(g, (r) => `frame_${RARITY_KEYS[r] ?? "common"}`, (b) => GEAR_BASE_DEFS[b as GearBase]?.icon ?? "weapon_sword"));
      $(player).listen("petDeco", (d: string) => {
        this.room.state.pets.forEach((pet: any, key: string) => {
          if (pet.owner === sessionId) this.pets.get(key)?.setDeco(isPetDecoId(d) ? PET_DECOS[d].icon : "");
        });
      });
      // 62단계: 30일 히든 보스 첫 승리 꾸미기 (망토 · 아기 용 — 아기 용은 펫 숨기기 설정을 따름)
      $(player).listen("starGift", (g: number) => view.setStarGift(g ?? 0, this.whelpHidden(sessionId)));
      $(player).listen("hat", (hat: string) => {
        const def = isHatId(hat) ? (HATS[hat] as { image: string; tint?: number }) : undefined;
        view.setHat(def?.image ?? "", def?.tint);
      });
      if (isLocal) $(player).listen("lv", (lv: number) => collection.max("bestLevel", lv));
      $(player).listen("shield", (shield: number) => view.setShield(shield));
      $(player).listen("buffed", (buffed: boolean) => view.setBuffed(buffed));
      // 42단계: 오늘의 영감 상태 (꼬마 · 낮잠 · 신나는 발걸음 · 미끌미끌)
      $(player).listen("paint", (bits: number) => view.setPaint(bits ?? 0));
      // 61단계 거인의 분노: 몸이 커짐
      $(player).listen("giant", (on: boolean) => view.setGiant(!!on, skillById("warrior", "giant_rage")?.scale ?? 1.35, skillById("warrior", "giant_rage")?.radius ?? 90));
      // 28단계: 새로 들어옴·부활 무적
      let safeToastPending = false;
      $(player).listen("safe", (safe: boolean, prev: boolean | undefined) => {
        view.setSafe(safe);
        // 39-2단계: 직업을 고르는 동안엔 알림이 직업 칸·로고를 가리지 않게, 고른 뒤에 보여 줌
        if (isLocal && safe && !prev) {
          if (player.picking) safeToastPending = true;
          else showToast(`✨ ${Math.round(SPAWN_SAFE.ms / 1000)}초 동안 무적이에요`);
        }
      });
      if (isLocal)
        $(player).listen("picking", (picking: boolean) => {
          if (picking || !safeToastPending) return;
          safeToastPending = false;
          if (player.safe) showToast(`✨ ${Math.round(SPAWN_SAFE.ms / 1000)}초 동안 무적이에요`);
        });
      $(player).listen("poisoned", (poisoned: boolean, prev: boolean | undefined) => {
        view.setPoisoned(poisoned);
        if (isLocal && poisoned && !prev) showToast("☠️ 독 장판! 빨리 벗어나세요 (회복 토템 근처는 독 면역)");
      });
      // 18단계: 물약 남은 시간 (내 것만 화면 위에)
      if (isLocal) {
        const potions = () => {
          const row = document.getElementById("potion-row")!;
          const parts: string[] = [];
          if (player.speedSec > 0) parts.push(`⚡ 빨라짐 ${player.speedSec}초`);
          if (player.powerSec > 0) parts.push(`🌟 강해짐 ${player.powerSec}초`);
          row.hidden = parts.length === 0;
          row.textContent = parts.join("  ");
        };
        $(player).listen("speedSec", potions);
        $(player).listen("powerSec", potions);
        // 28단계: 생존 밤 — 빛 밖이면 화면에 표시
        $(player).listen("dark", (dark: boolean, prev: boolean | undefined) => {
          const row = document.getElementById("dark-row")!;
          row.hidden = !dark;
          row.textContent = `🌑 어둠 속: 능력치 -${Math.round((1 - DARKNESS.attackMul) * 100)}%`;
          if (dark && !prev) showToast("🌑 어둠 속이에요! 모닥불·조명탑 빛 안으로 들어가면 원래대로");
        });
        listenBag(this.room);
      }
      $(player).listen("chilled", (chilled: boolean, prev: boolean | undefined) => {
        view.setChilled(chilled);
        // 59단계: 히든 보스의 갈라진 땅도 같은 "느려짐"
        if (isLocal && chilled && !prev) showToast((this.room.state as { run?: { sky?: { stage: number } } }).run?.sky?.stage ? "💫 갈라진 땅! 잠시 느려져요" : "❄️ 얼어붙었어요! 잠시 느려져요");
      });
      // 65단계: 얼음 거북의 얼음 바닥 위에서는 느려짐 (처음 밟을 때 한 번 알림 · 10초에 한 번까지)
      $(player).listen("onIce", (on: boolean, prev: boolean | undefined) => {
        if (!isLocal || !on || prev) return;
        const t = Date.now();
        if (t - this.iceToastAt < 10000) return;
        this.iceToastAt = t;
        showToast(`❄️ 얼음 바닥! 이동 속도 -${Math.round((1 - GUARDIAN_GIMMICK.frost.iceSpeedMul) * 100)}%`);
      });
      $(player).listen("cls", (cls: string) => {
        view.setClass(classOf(cls).icon);
        view.setSprite(cls);
      });
      $(player).listen("dead", (dead: boolean, prev: boolean | undefined) => {
        view.setGhost(dead);
        if (dead && prev === false) {
          sfx.monsterDie(this.hearVolume(view.container.x, view.container.y));
          this.effects.burst(view.container.x, view.container.y, { texture: "puff", tint: 0xdddddd, count: 10, speed: [30, 90], lifespan: 700, scale: [0.8, 1.6] });
          if (isLocal) this.shake(300, 0.01);
        }
        if (isLocal && dead) this.setBuildMode(false);
      });
    });

    $(state).players.onRemove((_player: any, sessionId: string) => {
      this.players.get(sessionId)?.destroy();
      this.players.delete(sessionId);
    });

    // 29단계: 도우미 봇 (직업 그림 0.8배 + ⚙️ + "봇" 이름표 + 말풍선)
    // 50단계: 자동 합치기 (팀 설정) — ⚙️ 설정 창과 주고받기
    $(state.bots).listen("autoMerge", (on: boolean) => window.dispatchEvent(new CustomEvent("automerge:state", { detail: on !== false })));
    const onAutoMerge = (e: Event) => this.room.send("botSet", { autoMerge: !!(e as CustomEvent<boolean>).detail });
    window.addEventListener("automerge:set", onAutoMerge);
    this.events.once("shutdown", () => window.removeEventListener("automerge:set", onAutoMerge));
    // 70단계: 게임 속도 (팀 설정 · 여럿이면 방장만)
    const speedState = () => window.dispatchEvent(new CustomEvent("gamespeed:state", { detail: { x: this.gameSpeed(), can: this.canSetSpeed(), max: GAME_SPEED.max } }));
    $(state.run).listen("speed", () => { speedState(); this.updateSpeedBadge(); });
    // 71단계: 플레이 시간 (화면 왼쪽 위 구석 · 설정에서 끄기)
    $(state.run).listen("playSec", () => this.updatePlayTime());
    const offPlay = onSettingsChange(() => this.updatePlayTime());
    this.events.once("shutdown", () => {
      offPlay?.();
      const pt = document.getElementById("play-time");
      if (pt) pt.hidden = true;
    });
    this.updatePlayTime();
    $(state.run).listen("host", speedState);
    $(state).players.onAdd(() => this.time.delayedCall(0, speedState));
    $(state).players.onRemove(() => this.time.delayedCall(0, speedState));
    const onSpeedSet = (e: Event) => this.setGameSpeed(Number((e as CustomEvent<number>).detail));
    window.addEventListener("gamespeed:set", onSpeedSet);
    this.events.once("shutdown", () => window.removeEventListener("gamespeed:set", onSpeedSet));
    this.room.onMessage("gameSpeedError", (e: { reason: string }) => { showToast(`⏩ ${e.reason}`, 2200); speedState(); });
    this.room.onMessage("gameSpeed", (e: { x: number; by: string }) => showToast(`⏩ 게임 속도 ×${e.x}${e.by && this.room.state.players.size > 1 ? ` (${e.by})` : ""}`, 1800));
    $(state.bots).list.onAdd((bot: any, key: string) => {
      const view = new PlayerView(this, bot.x, bot.y, 0, bot.name, false);
      view.markBot(BOTS.scale);
      this.botViews.set(key, view);
      $(bot).onChange(() => view.pushSnapshot(bot.x, bot.y));
      $(bot).listen("cls", (cls: string) => {
        view.setSprite(cls);
        view.setClass("⚙️");
      });
      $(bot).listen("maxHp", (m: number) => view.setMaxHp(m));
      $(bot).listen("hp", (hp: number, prev: number | undefined) => view.setHp(hp, prev));
      $(bot).listen("lv", (lv: number) => view.setLevel(lv));
      $(bot).listen("dead", (dead: boolean) => view.setGhost(dead));
      // 29-2단계: 말풍선 = 지금 하는 일 (자원 부족 등 특별한 말이 있으면 그것)
      const bubble = () => view.setBubble(bot.dead ? "" : bot.say || bot.task || "");
      $(bot).listen("say", bubble);
      $(bot).listen("task", bubble);
      $(bot).listen("name", (name: string) => {
        view.setName(name);
        // 43-2단계: 🤵 집사 봇은 나비넥타이
        view.setBowtie(name === FOX_BUTLER.name);
      });
      $(bot).listen("act", (_a: number, prev: number | undefined) => {
        if (prev === undefined) return;
        const f = bot.face ?? 0;
        const ang = (f / 256) * Math.PI * 2;
        view.swing(Math.cos(ang), Math.sin(ang));
      });
    });
    $(state.bots).list.onRemove((_b: any, key: string) => {
      this.botViews.get(key)?.destroy();
      this.botViews.delete(key);
    });

    $(state).resources.onAdd((node: any, id: string) => {
      const view = new ResourceView(this, node.kind, node.x, node.y, node.alive, this.adv?.treeSkin(node.x, node.y));
      this.resources.set(id, view);
      const entry = { x: node.x, y: node.y, r: RESOURCES[node.kind as ResourceKind]?.radius ?? 12, kind: node.kind, node };
      this.resourceEntries.set(id, entry);
      this.resourceGrid.insert(entry);
      this.minimap.markTerrainDirty();
      // 50단계: 돌·광석 노드는 캐면서 조금씩 작아지고 금이 감
      if (view.art) {
        const maxHp = RESOURCES[node.kind as ResourceKind]?.hp ?? 1;
        $(node).listen("hp", (hp: number) => view.setHp(hp / maxHp));
      }
      $(node).listen("alive", (alive: boolean, prev: boolean | undefined) => {
        if (prev !== undefined) view.setAlive(alive);
        this.minimap.markTerrainDirty();
      });
    });

    $(state).resources.onRemove((_node: any, id: string) => {
      if (this.highlighted === this.resources.get(id)) this.highlighted = undefined;
      const entry = this.resourceEntries.get(id);
      if (entry) this.resourceGrid.remove(entry);
      this.resourceEntries.delete(id);
      this.minimap.markTerrainDirty();
      this.resources.get(id)?.destroy();
      this.resources.delete(id);
    });

    $(state).buildings.onAdd((b: any, id: string) => {
      const view = this.mountBuilding(b, id);
      const v = () => this.buildings.get(id) ?? view;
      // 새로 지은 것만 셈 (들어올 때 이미 있던 건물은 제외)
      if (b.progress < 100 && b.owner === this.room.sessionId) {
        collection.add("builds");
        if (BUILDINGS[b.kind as BuildingKind]?.category === "decor") collection.add("decors");
      }
      // 18단계: 농장 농작물 · 상점 (알파카 상인)
      if (b.kind === "farm") {
        $(b).listen("crop", () => v().setCrop(b.crop, b.grow));
        $(b).listen("grow", () => v().setCrop(b.crop, b.grow));
      }
      if (b.kind === "shop") {
        this.shop?.addShop(id, view);
        $(b).listen("progress", (progress: number) => this.shop?.setShopReady(id, progress >= 100));
      }
      // 19단계: 꾸미기 돌리기 · 우체통 편지 · 밥그릇 · 펫 집 (쉬는 펫이 놀 곳)
      $(b).listen("rot", (rot: number) => v().setRot(rot || 0));
      if (b.kind === "deco_mailbox") $(b).listen("letter", (on: boolean) => v().setLetter(on));
      if (b.kind === "bowl_food") $(b).listen("fill", (sec: number) => v().setFill(sec));
      if (b.kind === "pet_house") $(b).listen("progress", () => this.refreshYard());
      // 21단계: 합친 단계 · 화로 광석
      $(b).listen("merged", (t: number, prev: number | undefined) => {
        v().setMerged(t || 0, prev !== undefined && t > prev);
        this.upgradeKey = "";
      });
      if (b.kind === "furnace") $(b).listen("ore", (ore: string) => v().setOre(ore || ""));
      // 29-2단계: 봇이 건드리지 않기 (자물쇠)
      $(b).listen("botLock", (on: boolean) => v().setBotLock(!!on));
      $(b).listen("fx", (fx: number) => v().setFx(fx ?? 0));
      // 옮기기 · 울타리 돌리기(가로↔세로): 그림을 새로
      const remount = () => {
        const old = this.buildings.get(id);
        if (old && old.kind === b.kind && old.tx === b.tx && old.ty === b.ty) return;
        this.unmountBuilding(id, true);
        const nv = this.mountBuilding(b, id);
        nv.setRot(b.rot || 0);
        nv.setLetter(!!b.letter);
        if (b.kind === "bowl_food") nv.setFill(b.fill);
        if (b.merged) nv.setMerged(b.merged);
        if (b.kind === "furnace") nv.setOre(b.ore || "");
        if (b.botLock) nv.setBotLock(true);
        if (b.fx) nv.setFx(b.fx);
        if (b.kind === "pet_house") this.refreshYard();
      };
      $(b).listen("tx", remount, false);
      $(b).listen("ty", remount, false);
      $(b).listen("kind", remount, false);
      $(b).listen("hp", (hp: number, prev: number | undefined) => v().setHp(hp, b.maxHp || hp, prev));
      $(b).listen("link", (link: string) => v().setLinked(!!link));
      // 50단계: 먼저 보여 준 레벨과 같으면 다시 그리지 않음 (멈칫하지 않게) · 기다리는 업그레이드가 있으면 그 레벨 유지
      $(b).listen("level", (level: number, prev: number | undefined) => {
        const pend = this.upPending.get(id)?.level ?? 0;
        const want = Math.max(level || 1, pend);
        if (want !== v().level) v().setLevel(want, prev !== undefined);
      });
      $(b).listen("progress", (progress: number, prev: number | undefined) => {
        v().setProgress(progress);
        if (prev !== undefined && prev < 100 && progress >= 100) {
          // 건설 완료: 반짝 + 소리
          sfx.buildDone(this.hearVolume(v().cx, v().cy));
          this.effects.burst(v().cx, v().cy, { texture: "spark", tint: [0xffe066, 0xffffff], count: 12, speed: [50, 130], lifespan: 550, scale: [1, 0] });
        }
      });
      if (b.progress < 100 && b.owner === this.room.sessionId) {
        sfx.buildPlace();
        gameEvents.emit("built", { kind: b.kind });
      }
      if (b.progress < 100) {
        this.effects.burst(view.cx, view.cy + 10, { texture: "puff", tint: 0xc8b89a, count: 6, speed: [20, 60], lifespan: 500, scale: [0.5, 1.1], angle: [180, 360] });
      }
    });

    $(state).buildings.onRemove((b: any, id: string) => {
      this.unmountBuilding(id);
      this.shop?.removeShop(id);
      if (b.kind === "pet_house") this.refreshYard();
    });

    // 38단계: 몬스터 그림은 한 프레임에 최대 MONSTER_ADD_PER_FRAME 마리만 새로 만듦 (나머지는 다음 프레임 · 웨이브 시작 순간 끊김 방지)
    $(state).monsters.onAdd((m: any, id: string) => {
      if (this.monsterAddQueue.length > 0 || this.monsterAddedThisFrame >= GameScene.MONSTER_ADD_PER_FRAME) {
        this.monsterAddQueue.push({ m, id });
        return;
      }
      this.monsterAddedThisFrame++;
      this.addMonsterView(m, id);
    });
    this.addMonsterViewFn = (m: any, id: string) => {
      const mdef = MONSTERS[m.kind as MonsterKind];
      const view = new MonsterView(this, m.kind as MonsterKind, m.x, m.y, mdef?.rival ? { team: m.team ?? 0, look: m.look ?? "", lv: m.lv ?? 1, color: this.rivalTeamColor(m.team ?? 0) } : undefined);
      this.monsters.set(id, view);
      // 56단계: 히든 보스 몸은 SkyDragonView 가 그림 (여기선 자리만)
      if (mdef?.secret) view.setSecret();
      if (this.crowdLite) view.setLite(true);
      if (m.kind === "rv_ai") $(m).listen("lv", (lv: number) => view.setAiLevel(lv));
      if (mdef?.rival && mdef.structure) {
        this.addRivalTiles(id, m.kind, m.x, m.y);
        $(m).listen("look", (look: string) => view.setRivalLook(look, m.lv ?? 1));
        $(m).listen("lv", (lv: number) => view.setRivalLv(lv));
      }
      // 25단계: 매복(풀숲) · 사냥꾼
      if (!mdef?.rival) $(m).listen("look", (look: string) => view.setWildLook(look ?? ""));
      $(m).listen("slowed", (slowed: boolean) => view.setSlowed(slowed));
      $(m).listen("elite", (elite: boolean) => view.setElite(elite));
      // 26단계: 정예 특성 이름표 · 보호막
      $(m).listen("affix", (a: string) => view.setAffix(a ?? ""));
      $(m).listen("shield", (on: boolean) => view.setShield(!!on));
      $(m).listen("burrowed", (burrowed: boolean) => view.setBurrowed(burrowed));
      // 42단계: 숨은 화가의 그림 (우리 편 보스)
      $(m).listen("ally", (on: boolean) => {
        if (on) (m.fan ? view.setFan() : view.setAlly());
      });
      // 43-2단계: 여우신사의 팬 (잠깐 우리 편)
      $(m).listen("fan", (f: number) => {
        if (f) view.setFan();
      });
      if (m.kind === "shield" || m.kind === "frost_guardian") $(m).listen("face", (face: number) => view.setFace(face));
      if (MONSTERS[m.kind as MonsterKind]?.boss) {
        $(m).listen("phase", (phase: number) => view.setPhase(phase));
        $(m).listen("invuln", (on: boolean) => view.setInvuln(on));
      }
      // 62단계: 수호자 기믹 (화로 · 등껍질 · 어둠) · 불새 급강하 · 가짜 분신도 진짜처럼 화남 그림
      if (m.kind === "fire_guardian" || m.kind === "frost_guardian" || m.kind === "shadow_guardian") $(m).listen("gim", (v: number) => view.setGim(v ?? 0));
      if (m.kind === "fire_guardian") $(m).listen("air", (on: boolean) => view.setAir(!!on));
      if (m.kind === "venom_clone") $(m).listen("phase", (phase: number) => view.setPhase(phase));
      // 둥지 몹은 "처음 본 몬스터" 알림 생략 (경고 배너가 대신)
      if ((m.nest ?? -1) < 0 && !mdef?.structure && !mdef?.rival && !mdef?.secret && m.look !== "lurk" && !m.ally) this.introduceMonster(m.kind as MonsterKind);
      $(m).onChange(() => {
        view.pushSnapshot(m.x, m.y);
        view.setHp(m.hp, m.maxHp);
      });
      view.pushSnapshot(m.x, m.y);
      view.setHp(m.hp, m.maxHp);
    };

    // 15단계: 펫
    // 19단계: 키 = 데리고 다니는 펫은 주인 id, 펫 마당에서 쉬는 펫은 "<주인>#<번호>" (resting)
    $(state).pets.onAdd((pet: any, key: string) => {
      const view = new PetView(this, pet.kind, pet.x, pet.y, pet.lv || 1);
      this.pets.set(key, view);
      const mine = key === this.room.sessionId;
      const refresh = () => {
        view.setLook(pet.kind, pet.lv || 1);
        view.setName(isPetKind(pet.kind) ? petDisplayName(pet.kind, pet.lv || 1, pet.name) : "");
        view.setResting(pet.resting ? this.yardHome() : undefined);
        // 21단계: 주인의 펫 장식 (환생 꾸미기)
        const deco = this.room.state.players.get(pet.owner)?.petDeco;
        view.setDeco(deco && isPetDecoId(deco) ? PET_DECOS[deco].icon : "");
        // 44단계: 숨긴 펫 (주인이 숨김 · 설정 "다른 사람 펫도 숨기기")
        view.setHidden(this.petHiddenFor(pet));
        // 62단계: 아기 별빛 용도 같이 숨김/보임
        const gift = this.room.state.players.get(pet.owner)?.starGift;
        if (gift) this.players.get(pet.owner)?.setStarGift(gift, this.whelpHidden(pet.owner));
        if (mine) this.updatePetBadge(pet.kind);
      };
      refresh();
      $(pet).onChange(() => {
        view.pushSnapshot(pet.x, pet.y);
        refresh();
      });
      // 18단계: 펫 쿠키(신남) · 말랑 젤리(경험치)
      $(pet).listen("happy", (on: boolean) => {
        view.setHappy(on);
        if (mine) this.updatePetBadge(pet.kind);
      });
    });
    // 44단계: 저장해 둔 "내 펫 숨기기" 를 서버에 알림 · 설정이 바뀌면 다시 적용
    sendSavedPetHidden(this.room);
    const offPetSetting = onSettingsChange(() => this.applyPetHidden());
    this.events.once("shutdown", () => offPetSetting?.());
    $(state).pets.onRemove((_pet: any, key: string) => {
      this.pets.get(key)?.destroy();
      this.pets.delete(key);
      if (key === this.room.sessionId) this.updatePetBadge("");
    });

    $(state).monsters.onRemove((_m: any, id: string) => {
      const qi = this.monsterAddQueue.findIndex((q) => q.id === id);
      if (qi >= 0) this.monsterAddQueue.splice(qi, 1);
      this.monsters.get(id)?.destroy();
      this.monsters.delete(id);
      for (const k of this.rivalTilesOf.get(id) ?? []) this.rivalTiles.delete(k);
      this.rivalTilesOf.delete(id);
    });

    // 22단계: AI 마을 (영역 깃발 · 항복하면 무너진 촌장 집)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    $(state).rivals?.onAdd((r: any, key: string) => {
      this.drawRivalDecor(key, r);
      $(r).listen("surrendered", () => this.drawRivalDecor(key, r));
      $(r).listen("territory", () => this.drawRivalDecor(key, r));
    });
    $(state).rivals?.onRemove((_r: unknown, key: string) => {
      this.rivalDecor.get(key)?.forEach((o) => o.destroy());
      this.rivalDecor.delete(key);
    });

    $(state).listen("gameOver", (over: boolean) => {
      if (over) this.setBuildMode(false);
      this.updateMusic();
    });

    // ── 일시정지: 게임 화면 전체를 멈춤 (서버도 멈춤) ──
    $(state).listen("paused", (paused: boolean) => {
      if (paused) {
        this.setBuildMode(false);
        this.scene.pause();
      } else if (this.scene.isPaused()) {
        this.accumulator = 0;
        this.scene.resume();
      }
      this.updateMusic();
    });
    $(state).listen("cores", () => this.refreshAltar());
    // 55단계: 제단 체력 막대 · 맞을 때 화면 가장자리 노란 알림
    $(state.run).listen("altarHp", () => this.drawAltarBar());
    $(state.run).listen("altarMax", () => this.drawAltarBar());
    this.room.onMessage("altarHit", () => {
      this.altarAlertUntil = this.time.now + 2600;
    });
    $(state).listen("weaponLevel", (lv: number) => collection.max("bestWeapon", lv ?? 0));
    $(state).listen("guardiansDown", () => this.refreshNests());

    // ── 낮/밤 소리: 밤 10초 전 경고, 밤 시작, 아침 ──
    $(state).listen("phase", (phase: string, prev: string | undefined) => {
      this.updateMusic();
      if (phase === "day") {
        this.nightWarned = false;
        document.getElementById("raid-arrow")!.hidden = true;
      }
      if (prev === undefined || state.gameOver) return;
      if (phase === "night") {
        sfx.nightStart();
        this.shake(400, 0.004);
      } else if (state.day > 1 || prev === "night") {
        sfx.dawn();
        // 15단계 업적: 밤을 버티고 아침을 맞음
        if (prev === "night" && !this.localPlayer?.dead) {
          collection.add("nights");
          collection.max("bestDay", state.day);
        }
      }
    });
    $(state).listen("phaseLeft", (left: number) => {
      if (state.phase !== "day" || state.gameOver || this.nightWarned) return;
      if (left > 0 && left <= NIGHT_WARNING_MS) {
        this.nightWarned = true;
        sfx.nightSoon();
        showToast(`🌙 ${Math.ceil(left / 1000)}초 뒤 밤이 와요! 불 근처로 모이세요`);
      }
    });
  }

  private listenToMessages() {
    // ── 15단계: 펫 · 길들이기 · 이모티콘 ──
    this.room.onMessage("petAct", (e: { owner: string; x?: number; y?: number }) => this.pets.get(e.owner)?.act(e.x, e.y));
    // 19단계: 펫이 자람 (단계가 바뀌면 반짝이 축하) · 쓰다듬기
    this.room.onMessage("petGrow", (e: { key: string; owner: string; lv: number; stage: string; grew: boolean }) => {
      const view = this.pets.get(e.key);
      const pet = this.room.state.pets.get(e.key);
      if (view && pet) view.setLook(pet.kind, e.lv);
      if (!e.grew) return;
      view?.celebrate();
      if (e.owner !== this.room.sessionId || !pet || !isPetKind(pet.kind)) return;
      sfx.powerUp();
      const st = PET_STAGES.find((d) => d.id === e.stage);
      showCelebrate(`🎉 ${pet.name || PET_SPECIES[pet.kind as PetKind]}이(가) ${st?.name ?? ""}(으)로 자랐어요!`, `Lv${e.lv} · 능력 세기 ×${st?.power ?? 1}`);
    });
    // 19단계: 우체통 편지 · 예쁨 단계가 오름
    this.room.onMessage("mail", (e: { id: string; by: string; coins?: number; item?: string; food?: number }) => {
      const v = this.buildings.get(e.id);
      if (v) this.effects.burst(v.cx, v.cy - 20, { texture: "spark", tint: [0xffb6d9, 0xffffff], count: 10, speed: [40, 110], lifespan: 600, scale: [1, 0] });
      if (e.by !== this.room.sessionId) return;
      sfx.cash();
      const what = e.coins ? `별사탕 코인 ${e.coins}개` : e.item && isItemId(e.item) ? ITEMS[e.item].name : e.food ? `식량 ${e.food}` : "선물";
      showToast(`💌 우체통에 편지가 왔어요! ${what}을(를) 받았어요`);
    });
    this.room.onMessage("beautyUp", (e: { score: number; name: string; desc: string }) => {
      sfx.powerUp();
      showAnnounce(`🌸 ${e.name}!`, `예쁨 점수 ${e.score} · ${e.desc}`);
    });
    this.room.onMessage("petPat", (e: { owner: string }) => {
      this.pets.get(e.owner)?.patted();
      if (e.owner === this.room.sessionId) sfx.ding();
    });
    // 20단계: 길들이기 시작 → 몬스터가 1초 동안 멈춰 냠냠
    this.room.onMessage("tameStart", (e: TameStartEvent) => {
      const icon = e.cookie ? "🍪" : "🍲";
      const t = this.add.text(e.x, e.y - 34, icon, { fontSize: "20px" }).setOrigin(0.5).setDepth(9000);
      this.tweens.add({ targets: t, y: e.y - 18, scale: 0.5, alpha: 0.2, duration: e.ms, ease: "Sine.easeIn", onComplete: () => t.destroy() });
      for (let i = 0; i < 3; i++) this.time.delayedCall(150 + i * 280, () => this.floatText(e.x + (i - 1) * 12, e.y - 24, "냠", false, "#ffe8a0"));
      if (e.by === this.room.sessionId) showToast(`${icon} 받아먹는 중… (성공 확률 ${Math.round(e.chance * 100)}%)`);
    });
    this.room.onMessage("tame", (e: TameEvent) => {
      const mine = e.by === this.room.sessionId;
      if (e.ok) {
        this.effects.ring(e.x, e.y, 40, 0xff8fc8, 3);
        for (let i = 0; i < 6; i++) this.floatText(e.x + (i - 2.5) * 10, e.y - 20 - (i % 2) * 10, "💕", false, "#ff8fc8");
        if (mine) {
          sfx.powerUp();
          collection.add("pets");
          const def = isPetKind(e.kind) ? PETS[e.kind] : undefined;
          showCelebrate(`🐾 ${def?.name ?? "펫"}이(가) 가족이 됐어요!`, def?.ability ?? "");
        }
      } else if (mine) showToast("냠냠 먹었지만 아직 경계해요… 다시 해 봐요");
    });
    this.room.onMessage("dash", (e: DashEvent) => this.onDash(e));
    this.room.onMessage("emote", (e: EmoteEvent) => {
      if (!isEmoteId(e.emote)) return;
      this.players.get(e.id)?.showEmote(e.emote);
      this.duel?.emote(e.id, e.emote);
    });

    this.room.onMessage("swing", (e: SwingEvent) => {
      const p = this.players.get(e.id);
      if (!p) return;
      p.swing(e.ax, e.ay);
      if (classOf(this.room.state.players.get(e.id)?.cls).noAttack) this.brushSparkle(p.container.x, p.container.y, { x: e.ax, y: e.ay });
      const v = this.hearVolume(p.container.x, p.container.y) * 0.6;
      if (classOf(this.room.state.players.get(e.id)?.cls).punch) sfx.punch3d(v);
      else sfx.swing(v);
    });

    // 38단계: 2초마다 핑 (왕복 시간 · 서버 틱 시간 · 몬스터 수) → 채집 확인 대기 · 성능 표시(F3)
    this.room.onMessage("pong", (e: { t: number; tickAvg: number; tickMax: number; monsters: number; bots: number }) => {
      const rtt = performance.now() - e.t;
      if (rtt < 0 || rtt > 10000) return;
      this.pingMs = this.pingMs ? Math.round(this.pingMs * 0.6 + rtt * 0.4) : Math.round(rtt);
      this.serverStats = { tickAvg: e.tickAvg, tickMax: e.tickMax, monsters: e.monsters, bots: e.bots, rtt: Math.round(rtt) };
    });
    const ping = () => this.room.send("ping", { t: performance.now() });
    ping();
    this.time.addEvent({ delay: 2000, loop: true, callback: ping });

    this.room.onMessage("harvest", (e: HarvestEvent) => {
      const view = this.resources.get(e.nodeId);
      if (!view) return;
      const mine = e.by === this.room.sessionId;
      // 38단계: 내가 휘두른 채집은 화면이 타격 순간에 이미 보여 줬음 → 서버 답은 확인만 (숫자가 다르면 고침)
      if (mine && this.confirmPredictedHarvest(e, view)) return;
      view.hit();
      // 한 번 휘두를 때 한 번만 셈
      if (mine && this.time.now - this.lastGatherCount > 150) {
        this.lastGatherCount = this.time.now;
        collection.add("gathers");
      }
      const label = RESOURCE_TYPES[e.resource].label;
      // 소리 + 조각 파티클
      const vol = this.hearVolume(view.x, view.y);
      if (view.kind === "tree") sfx.chopWood(vol);
      else sfx.mineStone(vol, view.kind !== "rock");
      this.effects.burst(view.x, view.y - (view.kind === "tree" ? 24 : 8), {
        texture: "chip",
        tint: HARVEST_COLORS[view.kind] ?? HARVEST_COLORS.rock,
        count: e.cleared ? 16 : mine ? 7 : 4,
        speed: [60, 160],
        lifespan: 550,
        scale: [0.8, 0.3],
        gravityY: 380,
        angle: [200, 340],
      });
      if (mine && e.amount > 0) gameEvents.emit("harvest", { resource: e.resource, amount: e.amount });
      // 24단계: AI 채집가가 캔 것 (우리 창고에 안 들어옴) → 숫자 없이 조각만
      if (e.amount <= 0 && !e.full && !mine) return;
      const text = e.full ? `창고 가득! (${label})` : `${e.cleared ? "⛏️ " : ""}+${e.amount} ${label}`;
      this.floatText(view.x, view.y - 30, text, mine, e.full ? "#ffb347" : undefined);
    });

    // 17단계: 유니콘 오라가 터질 때 회복받은 동료 머리 위에 하트
    this.room.onMessage("aura", (e: AuraEvent) => {
      for (const pid of e.healed) {
        const v = this.players.get(pid);
        if (v) this.effects.auraHeart(v.container.x, v.container.y - 52);
      }
    });

    // 61단계 운영자: 궁극기 바로 충전 · 쿨타임 없음 → 화면의 쿨타임 표시도 0
    this.room.onMessage("adminResult", (e: { op?: string; ok?: boolean; on?: boolean }) => {
      if (!e.ok) return;
      if (e.op === "ultCharge" || (e.op === "noCd" && e.on)) {
        this.skill3ReadyAt = 0;
        this.skill3NightDay = -1;
        this.skyLeftLocal = 0;
      }
      if (e.op === "noCd" && e.on) this.skillReadyAt = this.skill2ReadyAt = this.skill4ReadyAt = 0;
    });
    // 61단계 장인의 손길: 금빛 포탑이 일반 몹을 한 방에 — 금빛 반짝
    this.room.onMessage("goldKill", (e: { by: string; id: string }) => {
      const m = this.monsters.get(e.id);
      if (m && this.hearVolume(m.x, m.y) > 0.2) this.effects.burst(m.x, m.y - 10, { texture: "spark", tint: [0xffe08a, 0xffffff], count: 8, speed: [40, 110], lifespan: 450, scale: [1, 0] });
    });
    this.room.onMessage("shot", (e: ShotEvent) => {
      const vol = this.hearVolume(e.x1, e.y1);
      if (e.kind === "tteok") {
        this.effects.tteok(e.x1, e.y1, e.x2, e.y2);
        sfx.shoot(vol * 0.5);
      } else if (e.kind === "sky") {
        this.effects.skyWave(e.x1, e.y1, e.x2, e.y2, skillById("hunter", "sky_hunt")?.width ?? 70);
        sfx.zap(vol * 0.9);
      } else if (e.kind === "pebble") {
        this.effects.pebble(e.x1, e.y1, e.x2, e.y2);
        sfx.shoot(vol * 0.6);
      } else if (e.kind === "point") {
        this.effects.point(e.x1, e.y1, e.x2, e.y2);
        sfx.foxPoint(vol * 0.8);
      } else if (e.kind === "rainbow") {
        this.effects.rainbow(e.x1, e.y1, e.x2, e.y2);
        sfx.zap(vol * 0.7);
      } else if (e.kind === "frost") {
        this.effects.frost(e.x1, e.y1, e.x2, e.y2);
        sfx.shoot(vol * 0.8);
      } else if (e.kind === "cannon") {
        this.effects.cannonball(e.x1, e.y1, e.x2, e.y2);
        sfx.cannon(vol);
      } else if (e.kind === "magic") {
        this.effects.lightning(e.x1, e.y1, e.x2, e.y2);
        sfx.zap(vol);
      } else {
        this.effects.arrow(e.x1, e.y1, e.x2, e.y2);
        sfx.shoot(vol);
      }
      this.buildings.get(e.by)?.recoil();
    });

    // ── 적 투사체 (해골 화살, 보스 탄막) ──
    this.room.onMessage("projectile", (e: ProjectileEvent) => {
      this.effects.projectile(e.id, e.kind, e.x1, e.y1, e.x2, e.y2, e.speed);
      sfx.enemyShoot(this.hearVolume(e.x1, e.y1) * (e.kind === "orb" ? 0.4 : 1));
    });
    // 25단계: 한 틱에 쏜 투사체 묶음 (AI 요새 포탑 등)
    this.room.onMessage("projectiles", (list: ProjectileEvent[]) => {
      for (const e of list) this.effects.projectile(e.id, e.kind, e.x1, e.y1, e.x2, e.y2, e.speed);
    });
    this.room.onMessage("projectileEnd", (e: ProjectileEndEvent) => this.effects.endProjectile(e.id, e.x, e.y));

    // ── 보스 ──
    this.room.onMessage("bossSpawn", (e: BossSpawnEvent) => {
      const def = MONSTERS[e.kind as MonsterKind];
      // 34단계: 부드러운 화면이면 흔들림 없이 연노랑 알림
      const soft = isSoftScreen();
      sfx.bossRoar(soft ? 0.55 : 1);
      if (!soft) this.shake(700, 0.008);
      // 53단계: 무한 생존에서 다시 온 예전 보스
      if (e.endless) showWarnAnnounce(`👑 예전 보스가 돌아왔어요: ${def?.name ?? "보스"}`, "조금 더 세졌어요 · 바닥의 예고 표시를 피하세요");
      else showWarnAnnounce(`👑 보스 등장: ${def?.name ?? "보스"}`, soft ? "바닥의 예고 표시를 피하세요 · 처치하면 큰 보상" : "노랑·보라 예고 표시를 피하세요! 처치하면 큰 보상");
    });
    this.room.onMessage("bossCast", (e: BossCastEvent) => this.onBossCast(e));
    // 56단계: 무한 생존 히든 보스 · 여우신사의 도발
    this.skyView = new SkyDragonView({
      scene: this,
      room: this.room,
      effects: this.effects,
      monsterPos: (id) => {
        const v = this.monsters.get(id);
        return v ? { x: v.x, y: v.y } : null;
      },
      shake: (ms, k) => this.shake(ms, k),
      announce: (t, sub) => showAnnounce(t, sub),
      floatText: (x, y, text, color) => void this.floatText(x, y, text, true, color),
      playerPos: (id) => {
        const v = this.players.get(id);
        return v ? { x: v.container.x, y: v.container.y } : null;
      },
      myPos: () => (this.localView ? { x: this.localView.container.x, y: this.localView.container.y } : null),
      myId: () => this.room.sessionId,
    });
    this.dimView = new SkyDimView(this, this.room, {
      setArena: (a) => {
        this.world.arena = a;
        if (!a) this.cameras.main.setBounds(0, 0, this.room.state.mapWidth, this.room.state.mapHeight);
        // 무대에 있는 동안 작은 지도는 의미가 없어 숨김
        const mm = document.getElementById("minimap");
        if (mm) mm.style.visibility = a ? "hidden" : "";
      },
      announce: (t, sub) => showAnnounce(t, sub ?? ""),
    });
    this.room.onMessage("skyGift", (e: { text: string }) => {
      sfx.victory();
      showToast(e.text, 5000);
    });
    this.room.onMessage("skyFox", (e: { kind: FoxTauntKind; line: number; cheer?: number }) => showFoxTaunt(e.kind, e.line, e.cheer));
    this.room.onMessage("skyWin", (e: { cycle: number; day: number }) => {
      sfx.victory();
      showAnnounce("🌟 별빛 용을 물리쳤어요!", `무한 ${e.day}일째 · ${e.cycle}번째 별빛 용`);
    });
    this.room.onMessage("skyRecord", (e: { wins: number; firstAt: number; firstDay: number; first: boolean; title: string; points?: number }) => {
      saveSkyRecord(e);
      if (e.points !== undefined) showToast(`${e.first ? "🎉 칭호를 얻었어요: " : ""}${e.title}${e.first ? "" : ` · ${e.wins}번째 승리`}`);
    });
    // 71단계: 새 이름 색 칭호
    this.room.onMessage("nameRankUp", (e: { rank: number; why: string }) => {
      const def = NAME_RANKS[e?.rank as 1];
      if (!def) return;
      saveNameRank(e.rank);
      showSoftNotice(`🏷️ 새 이름 색: ${def.name}!`, `${e.why || def.how} — 다음 판에도 그대로`, 4500);
      sfx.ding();
    });
    // 55단계: 돌진형 보스가 벽에 부딪혀 기절 · 소환형 보스 보호막
    this.room.onMessage("bossStun", (e: { id: string; ms: number; x: number; y: number }) => {
      this.floatText(e.x, e.y - 70, "💫 기절! 지금 공격하세요", true, "#ffe27a");
      this.effects.burst(e.x, e.y - 40, { texture: "spark", tint: [0xffe27a, 0xffffff], count: 10, speed: [30, 90], lifespan: 700, scale: [1, 0] });
    });
    // 62단계: 수호자 기믹 알림 (화로 · 등껍질 · 분신 · 어둠)
    this.room.onMessage("bossGimmick", (e: BossGimmickEvent) => {
      const good = e.kind === "brazierAll" || e.kind === "shellBreak" || e.kind === "caught";
      this.floatText(e.x, e.y - 80, e.text, true, good ? "#ffe27a" : e.kind === "dark" ? "#d8c8ff" : "#fff2c0");
      const me = this.localView?.container;
      if (good && me && Math.hypot(me.x - e.x, me.y - e.y) < 900) showToast(e.text);
      if (e.kind === "shellBreak") this.effects.burst(e.x, e.y - 20, { texture: "spark", tint: [0xbfe8ff, 0xffffff], count: 24, speed: [80, 240], lifespan: 800, scale: [1.6, 0] });
      if (e.kind === "brazierOut" || e.kind === "brazierAll") this.effects.burst(e.x, e.y - 20, { texture: "puff", tint: [0xd8d0c8, 0xffffff], count: 10, speed: [20, 80], lifespan: 900, scale: [1.6, 0] });
    });
    // 62단계 덩굴 채찍: 선을 따라 초록 덩굴이 휙
    this.room.onMessage("vineLash", (e: { id: string; lines: { x1: number; y1: number; x2: number; y2: number }[]; width: number }) => {
      for (const l of e.lines) this.effects.vineLash(l.x1, l.y1, l.x2, l.y2, e.width);
      sfx.explosion(this.hearVolume(e.lines[0]?.x1 ?? 0, e.lines[0]?.y1 ?? 0) * 0.5);
    });
    this.room.onMessage("bossShield", (e: { id: string; on: boolean; x: number; y: number; n?: number }) => {
      this.floatText(e.x, e.y - 70, e.on ? `🛡️ 보호막! 부하 ${e.n ?? ""}마리를 먼저 잡아요` : "🛡️ 보호막이 벗겨졌어요!", true, e.on ? "#9ad0ff" : "#ffe27a");
    });
    this.room.onMessage("blast", (e: BlastEvent) => {
      this.effects.blast(e.x, e.y, e.radius, e.kind, e.inner ?? 0);
      const vol = this.hearVolume(e.x, e.y);
      sfx.explosion(vol * (e.kind === "cannon" ? 0.6 : 1));
      const me = this.localView?.container;
      if (me && Math.hypot(me.x - e.x, me.y - e.y) < e.radius + 200) this.shake(e.kind === "cannon" ? 90 : 220, e.kind === "cannon" ? 0.003 : 0.008);
    });
    this.room.onMessage("bossDefeated", (e: BossDefeatedEvent) => {
      collection.add("bosses");
      const def = MONSTERS[e.kind as MonsterKind];
      sfx.victory();
      this.shake(500, 0.006);
      showAnnounce(`🏆 ${def?.name ?? "보스"} 처치!`, `보상: ${formatStock(e.reward, "+")} · 모두 처치 +${e.bonusKills}${e.bonusPerk ? " · 능력 선택 +1" : ""}`);
    });

    // ── 대규모 습격 / 엘리트 ──
    this.room.onMessage("raid", (e: RaidEvent) => this.onRaid(e));
    this.room.onMessage("eliteKilled", (e: EliteKilledEvent) => {
      const mine = e.by === this.room.sessionId;
      const name = MONSTERS[e.kind as MonsterKind]?.name ?? "몬스터";
      this.effects.burst(e.x, e.y, { texture: "spark", tint: [0xffd040, 0xffffff, 0xffa020], count: 22, speed: [70, 200], lifespan: 700, scale: [1.4, 0] });
      // 게임 화면 글자는 캔버스라 자원 이름으로, 알림(HTML)은 자원 그림으로
      const reward = stockText(e.reward, "+");
      this.floatText(e.x, e.y - 30, `✨ 엘리트 ${name} 처치!`, mine, "#ffd84a");
      if (reward) this.time.delayedCall(350, () => this.floatText(e.x, e.y - 14, reward, mine, "#ffe9a0"));
      if (mine) {
        sfx.powerUp();
        showToast(`✨ 엘리트 처치! ${formatStock(e.reward, "+")}${e.bonusKills ? ` · 처치 +${e.bonusKills}` : ""}`);
      }
    });

    // ── 대장간 ──
    this.room.onMessage("weaponUpgraded", (e: { level: number; by: string; damage: number }) => {
      sfx.anvil();
      const who = this.room.state.players.get(e.by)?.name ?? "누군가";
      showToast(`⚒️ ${who} 님이 무기를 ${e.level}강으로! (팀 전체 피해 +${e.damage})`);
      const p = this.players.get(e.by);
      if (p) this.effects.burst(p.container.x, p.container.y, { texture: "spark", tint: [0xffd84a, 0xffffff], count: 14, speed: [60, 160], lifespan: 600, scale: [1.2, 0] });
    });

    this.room.onMessage("skill", (e: SkillEvent) => this.onSkillEvent(e));

    this.room.onMessage("skillError", (e: BuildErrorEvent) => showToast(e.reason));
    // 64단계: 직업 2개 — [직업 바꾸기]
    const swapBtn = document.getElementById("btn-swap-class");
    swapBtn?.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.room.send("swapClass", {});
    });
    // 68단계: 버튼에 단축키 글자 (키 설정을 바꾸면 따라감)
    if (swapBtn && !swapBtn.querySelector(".key")) {
      const k = document.createElement("span");
      k.className = "key";
      swapBtn.append(k);
    }
    const swapKey = () => {
      const k = swapBtn?.querySelector(".key");
      if (k) k.textContent = keyLabel("swapClass");
    };
    swapKey();
    onKeysChange(swapKey);
    this.room.onMessage("swapError", (e: { reason: string }) => {
      this.swapEndAt = 0;
      showToast(e.reason);
    });
    this.room.onMessage("swapStart", (e: { ms: number }) => {
      this.swapChannelMs = e.ms;
      this.swapEndAt = performance.now() + e.ms;
      showToast(`🔁 싸우는 중이라 ${Math.round(e.ms / 1000)}초 동안 직업을 바꿔요…`, 1800);
    });
    this.room.onMessage("classSwapCd", (e: { cd: number }) => (this.swapReadyAt = performance.now() + this.realMs(e.cd)));
    this.room.onMessage("classSwapped", (e: { cls: string; onSub: boolean; forced: boolean; cd: number; cdTotal: number; ready: number[]; night: number }) => {
      const now = performance.now();
      this.swapEndAt = 0;
      this.swapReadyAt = now + this.realMs(e.cd);
      this.swapTotalMs = this.realMs(e.cdTotal || CLASS_SWAP.cooldownMs);
      // 스킬 쿨타임은 직업마다 따로 — 서버가 준 이 직업의 남은 시간으로
      const [r1, r2, r3, r4] = e.ready;
      this.skillReadyAt = now + this.realMs(r1 ?? 0);
      this.skill2ReadyAt = now + this.realMs(r2 ?? 0);
      this.skill3ReadyAt = now + this.realMs(r3 ?? 0);
      this.skill4ReadyAt = now + this.realMs(r4 ?? 0);
      this.skillTotalMs = this.skill2TotalMs = this.skill3TotalMs = 0;
      this.skill3NightDay = e.night;
      this.bountyUntilLocal = 0;
      const c = classOf(e.cls);
      showToast(e.forced ? `👥 함께하는 사람이 와서 주 직업 ${c.icon} ${c.name}(으)로 돌아왔어요` : `🔁 ${c.icon} ${c.name}(으)로 바꿨어요 (${e.onSub ? "보조" : "주"} 직업)`, 2200);
      const v = this.players.get(this.room.sessionId);
      if (v) this.effects.burst(v.container.x, v.container.y - 20, { texture: "spark", tint: [0xb9d8ff, 0xffffff], count: isSoftScreen() ? 6 : 12, speed: [40, 120], lifespan: 600, scale: [1, 0] });
      (window as unknown as { __swaps?: number }).__swaps = ((window as unknown as { __swaps?: number }).__swaps ?? 0) + 1;
    });
    // 48단계: 숨은 화가 명화 낙하 (모두의 화면)
    this.room.onMessage("masterDrop", (e: { id: string; by: string; name: string; x: number; y: number; ms: number; late?: boolean }) => this.onMasterDrop(e));
    this.room.onMessage("masterBoom", (e: { id: string; x: number; y: number; r: number; ms: number; hits: number; kills: number }) => this.onMasterBoom(e));
    this.room.onMessage("masterInfo", (e: unknown) => ((window as unknown as { __masterInfo?: unknown }).__masterInfo = e));
    this.events.once("shutdown", () => {
      this.endMasterAim();
      document.querySelectorAll(".md-cutin").forEach((n) => n.remove());
    });
    // 43단계 여우신사: 지목 👉 · 맞으면 가끔 "푸~"
    this.room.onMessage("foxMark", (e: { by: string; id: string; ms: number; drop?: string[] }) => {
      for (const d of e.drop ?? []) this.monsters.get(d)?.unmark();
      this.monsters.get(e.id)?.mark(e.ms);
    });
    this.room.onMessage("foxPoo", (e: { id: string; text: string }) => {
      const v = this.players.get(e.id);
      if (!v) return;
      v.say(e.text);
      sfx.foxPoo(this.hearVolume(v.container.x, v.container.y) * 0.8);
    });
    // 41단계 상자 고양이: 멍해진 적 머리 위에 "?"
    this.room.onMessage("huh", (e: HuhEvent) => {
      let near = false;
      for (const id of e.ids) {
        const m = this.monsters.get(id);
        if (!m) continue;
        m.huh(e.ms);
        if (!near && this.hearVolume(m.x, m.y) > 0.3) near = true;
      }
      if (near) sfx.huh(e.first ? 0.5 : 0.7);
    });
    // 42단계 숨은 화가: 액자 안 적 물감 범벅 · 그림이 녹아 사라짐 · 오늘의 영감
    this.room.onMessage("paintSplash", (e: { ids: string[] }) => {
      for (const id of e.ids) {
        const m = this.monsters.get(id);
        if (m) this.painterFx.splash(m.x, m.y);
      }
    });
    // ── 43-2단계: 숨은 친구 강화 ──
    this.room.onMessage("boxPop", (e: { id: string; x: number; y: number; r: number; hit: string[] }) => {
      if (e.id === this.room.sessionId) this.boxUntilLocal = 0;
      this.floatText(e.x, e.y - 50, `📦 ${SURPRISE_BOX.text}`, e.id === this.room.sessionId, "#ffe9a8");
      const ring = this.add.circle(e.x, e.y, 16).setStrokeStyle(5, 0xe8c89a, 0.95).setFillStyle(0xfff4dc, 0.15).setDepth(5);
      this.tweens.add({ targets: ring, radius: e.r, alpha: 0, duration: 420, ease: "Back.Out", onComplete: () => ring.destroy() });
      this.effects.burst(e.x, e.y - 10, { texture: "spark", tint: [0xe8c89a, 0xffffff, 0xc9b4ff], count: 18, speed: [80, 220], lifespan: 520, scale: [1.2, 0] });
      sfx.boxPop(this.hearVolume(e.x, e.y));
    });
    this.room.onMessage("boxDodge", (e: { id: string }) => {
      const v = this.players.get(e.id);
      if (v) sfx.boxDodge(this.hearVolume(v.container.x, v.container.y));
    });
    this.room.onMessage("teaTime", (e: { id: string; x: number; y: number; r: number; ids: string[]; dur: number }) => {
      const ring = this.add.circle(e.x, e.y, 20).setStrokeStyle(4, 0xffe08a, 0.9).setFillStyle(0xfff6dc, 0.14).setDepth(5);
      this.tweens.add({ targets: ring, radius: e.r, alpha: 0, duration: 800, ease: "Quad.Out", onComplete: () => ring.destroy() });
      sfx.teaSip(this.hearVolume(e.x, e.y));
      for (const id of e.ids) {
        const bv = this.botViews.get(id);
        if (bv) {
          bv.setTea(true);
          this.time.delayedCall(e.dur, () => bv.setTea(false));
        }
        const v = this.players.get(id) ?? bv;
        if (v) this.floatText(v.container.x, v.container.y - 46, "☕ 무적!", id === this.room.sessionId, "#ffe08a");
      }
    });
    this.room.onMessage("fanBye", (e: { id: string; x: number; y: number }) => {
      for (let i = 0; i < 6; i++) {
        const h = this.add.text(e.x + (Math.random() - 0.5) * 30, e.y - 20, FOX_FAN.heart, { fontSize: "16px", fontFamily: "sans-serif" }).setOrigin(0.5).setDepth(950);
        this.tweens.add({ targets: h, y: e.y - 90 - Math.random() * 40, x: h.x + (Math.random() - 0.5) * 50, alpha: 0, duration: 1100, delay: i * 70, onComplete: () => h.destroy() });
      }
      sfx.fanBye(this.hearVolume(e.x, e.y));
    });
    this.room.onMessage("paintMelt", (e: { id: string; x: number; y: number; why?: string }) => {
      this.painterFx.melt(e.x, e.y);
      sfx.melt(this.hearVolume(e.x, e.y));
    });
    this.room.onMessage("inspire", (e: InspireEvent) => this.onInspire(e));
    // 41단계: 끝판왕 달님이 상자 고양이를 처음 보고 놀람 (한 번)
    // 43단계: 여우신사 반짝 인사에는 끝판왕(달님 · 천둥 먹구름 왕)이 대사만 한 번
    this.room.onMessage("moonSay", (e: { x: number; y: number; text: string; who?: string }) => {
      const icon = e.who === "overlord" ? "⛈️" : "🌙";
      const name = e.who === "overlord" ? MONSTERS.overlord.name : "잠꾸러기 달님";
      this.floatText(e.x, e.y - 120, `${icon} ${e.text}`, true, "#fff2b0");
      showToast(`${icon} ${name}: "${e.text}"`, 4200);
    });

    this.room.onMessage("float", (e: FloatEvent) => this.floatText(e.x, e.y, e.text, e.by === this.room.sessionId, e.color));

    this.room.onMessage("monsterHit", (e: MonsterHitEvent) => {
      if (e.killed && e.by === this.room.sessionId) collection.add("kills");
      const view = this.monsters.get(e.id);
      if (!view) return;
      view.hit();
      const mine = e.by === this.room.sessionId;
      const big = view.boss ? 18 : 0;
      if (e.zone) {
        // 39-3단계: 보스 구역 밖에서 때림 → 💫 방어막만 반짝 (피해 숫자 없음)
        const now = this.time.now;
        if (now - (this.zoneFxAt.get(e.id) ?? -Infinity) > 280) {
          this.zoneFxAt.set(e.id, now);
          this.zoneFxCount++;
          const ring = this.add.circle(view.x, view.y - 10, 40 + big).setStrokeStyle(4, BOSS_ZONE.color, 0.9).setFillStyle(BOSS_ZONE.color, 0.18).setDepth(view.y / 10000 + 12);
          this.tweens.add({ targets: ring, scale: { from: 0.8, to: 1.35 }, alpha: { from: 1, to: 0 }, duration: 420, onComplete: () => ring.destroy() });
          this.floatText(view.x, view.y - 44 - big, "💫", false, "#e6d4ff");
        }
        return;
      }
      // 62단계 수호자 기믹으로 막힘: 까닭을 짧게 (같은 보스는 0.35초에 한 번)
      if (e.gim) {
        const now = this.time.now;
        if (now - (this.gimFxAt.get(e.id) ?? -Infinity) > 350) {
          this.gimFxAt.set(e.id, now);
          this.floatText(view.x, view.y - 50 - big, GIM_HIT_TEXT[e.gim], mine, GIM_HIT_COLOR[e.gim]);
        }
        if (e.gim === "shell" && e.damage > 0) this.damageNumber(view.x + 14, view.y - 22 - big, e.damage, "#bfe8ff", mine);
        if (e.gim !== "fire") {
          this.effects.burst(view.x, view.y, { texture: "spark", tint: [0xffffff, 0xfff2a8], count: 2, speed: [60, 140], lifespan: 200, scale: [0.8, 0.2] });
          if (e.gim === "fake") this.effects.burst(view.x, view.y, { texture: "puff", tint: [0xb98aff, 0x9fe07a], count: 14, speed: [40, 140], lifespan: 600, scale: [1.6, 0] });
          return;
        }
      } else if (e.blocked) {
        this.effects.blocked(view.x, view.y);
        if (mine) this.floatText(view.x, view.y - 38, "🛡️ 막음!", true, "#c8d0e0");
      }
      // 57단계: 히든 보스는 그려진 자리에 · 빨강 없이 (흰색 · 금색)
      const skyAt = this.skyView?.hitPoint(e.id);
      if (skyAt) this.damageNumber(skyAt.x, skyAt.y, e.crit ? `${e.damage}!` : e.damage, e.crit ? "#ffe27a" : mine ? "#fff2b0" : "#e8eeff", mine || !!e.crit);
      else this.damageNumber(view.x, view.y - 22 - big, e.crit ? `${e.damage}!` : e.damage, e.crit ? "#ff7b2a" : mine ? "#ffe066" : "#ff9a9a", mine || !!e.crit);
      const vol = this.hearVolume(view.x, view.y);
      const colors = MONSTER_COLORS[view.kind] ?? [0xffffff];
      this.effects.burst(view.x, view.y, { texture: "spark", tint: [0xffffff, 0xfff2a8], count: 3, speed: [80, 180], lifespan: 220, scale: [1, 0.2] });
      if (e.killed) {
        sfx.monsterDie(vol);
        this.effects.burst(view.x, view.y, { texture: "spark", tint: colors, count: 16, speed: [60, 220], lifespan: 700, scale: [1.5, 0], gravityY: 80 });
        if (mine) this.shake(90, 0.003);
      } else {
        sfx.monsterHit(vol);
        this.effects.burst(view.x, view.y, { texture: "spark", tint: colors, count: 4, speed: [40, 120], lifespan: 380, scale: [1, 0] });
      }
    });

    this.room.onMessage("monsterAttack", (e: MonsterAttackEvent) => this.monsters.get(e.id)?.attack(e.x, e.y));
    // 46단계: 한 틱에 여러 마리 공격은 한 메시지로 옴
    this.room.onMessage("monsterAttacks", (list: MonsterAttackEvent[]) => {
      for (const e of list) this.monsters.get(e.id)?.attack(e.x, e.y);
    });

    // ── 8-B: 특수 몹 / 지원 건물 ──
    this.room.onMessage("poison", (e: PoisonEvent) => {
      this.effects.poison(e.x1, e.y1, e.x, e.y, e.radius, e.delayMs, e.durationMs, e.kind);
      sfx.enemyShoot(this.hearVolume(e.x1, e.y1) * 0.6);
    });
    this.room.onMessage("monsterHeal", (e: MonsterHealEvent) => {
      const healed = e.ids.map((id) => this.monsters.get(id)).filter((v): v is MonsterView => !!v).map((v) => ({ x: v.x, y: v.y }));
      this.effects.monsterHeal(e.x, e.y, e.radius, healed);
      sfx.heal(this.hearVolume(e.x, e.y) * 0.5);
    });
    this.room.onMessage("moleSurface", (e: MoleSurfaceEvent) => {
      this.effects.dirt(e.x, e.y);
      sfx.mineStone(this.hearVolume(e.x, e.y), false);
      const me = this.localView?.container;
      if (me && Math.hypot(me.x - e.x, me.y - e.y) < 400) this.floatText(e.x, e.y - 28, "🕳️ 고글 두더지 출현!", true, "#e0b080");
    });
    this.room.onMessage("repairBeam", (e: RepairBeamEvent) => this.effects.repairBeam(e.x1, e.y1, e.x2, e.y2));
    this.room.onMessage("flame", (e: FlameEvent) => {
      this.effects.flame(e.x, e.y, e.range);
      this.buildings.get(e.by)?.recoil();
    });
    this.room.onMessage("teleport", (e: TeleportEvent) => {
      this.effects.teleport(e.x1, e.y1, e.x2, e.y2);
      sfx.skill(this.hearVolume(e.x2, e.y2) * 0.7);
    });
    this.room.onMessage("secondLife", (e: { id: string; x: number; y: number }) => {
      this.effects.ring(e.x, e.y, 70, 0xffe066, 4);
      this.effects.burst(e.x, e.y, { texture: "spark", tint: [0xffe066, 0xffffff], count: 20, speed: [60, 180], lifespan: 700, scale: [1.4, 0] });
      if (e.id === this.room.sessionId) {
        sfx.powerUp();
        showToast("💫 불굴! 체력 50%로 다시 일어났어요 (이번 판 1회)");
      }
    });

    this.room.onMessage("buildError", (e: BuildErrorEvent) => {
      // 50단계: 먼저 보여 준 업그레이드가 거절되면 알림 없이 조용히 되돌림
      if (this.upPending.size && this.time.now - this.upLastAt < 1500 && /업그레이드|레벨|재료|멀어요|다 지은/.test(e.reason)) return this.upRevert();
      showToast(e.reason);
    });
    // 29단계: 배치도 · 봇 · 생존 새벽 코인
    this.room.onMessage("blueprintBought", (e: { name: string; by: string }) => {
      sfx.cash();
      showToast(`📐 ${e.by} 님이 "${e.name}" 배치도를 샀어요 · 건축봇이 본진 둘레에 지어요 (K 키로 진행 보기)`);
    });
    this.room.onMessage("blueprintDone", (e: { name: string; skipped: number }) => {
      sfx.ding();
      showToast(`🎉 "${e.name}" 완성!${e.skipped ? ` (자리가 막힌 ${e.skipped}개는 건너뜀)` : ""}`);
    });
    this.room.onMessage("botDown", (e: { name: string }) => showToast(`⚙️ ${e.name}이 쓰러졌어요 · ${Math.round(BOTS.respawnMs / 1000)}초 뒤 본진에서 부활`));
    // 29-2단계: 봇 도착 · 건물 잠금
    this.room.onMessage("botsArrived", (e: { n: number; roles?: string[] }) => {
      if (e.n > 0) {
        showToast("🤖 도우미 봇이 도착했어요! 역할을 골라 주세요 · 📐 배치도도 열렸어요");
        sfx.powerUp();
        openRolePicker(this.room, true, e.roles);
      } else {
        showToast(myOwnedBots() > 0 ? "📐 배치도가 열렸어요 (사람이 4명이라 봇 자리는 없어요)" : "📐 배치도가 열렸어요 · 🤖 도우미 봇은 환생 상점(🦋)에서 살 수 있어요");
      }
    });
    this.room.onMessage("botLocked", (e: { on: boolean; name: string }) =>
      showToast(e.on ? `🔒 ${e.name}: 봇이 건드리지 않아요 (수리·업그레이드·합치기 안 함)` : `🔓 ${e.name}: 다시 봇이 돌봐요`),
    );
    this.room.onMessage("dawnCoins", (e: { coins: number }) => showToast(`🌅 새 아침! 별사탕 코인 +${e.coins} (배치도를 살 수 있어요 · K 키)`));
    this.room.onMessage("notice", (e: { text: string }) => showToast(e.text, 2600));
    this.room.onMessage("zoneBlocked", (e: { text: string }) => showToast(e.text, 2200));
    this.room.onMessage("rivalRevive", (e: { key: string }) => {
      const def = RIVALS[e.key as keyof typeof RIVALS];
      if (!def) return;
      // 아침 알림("N일차 아침")이 같은 때 와서 덮어쓰므로 조금 뒤에 띄움
      this.time.delayedCall(2200, () => {
        if (isSoftScreen()) sfx.ding();
        else {
          sfx.warning();
          this.time.delayedCall(450, () => sfx.warning(0.8));
          this.shake(500, 0.006);
        }
        showWarnAnnounce(`⚠️ 🤖 AI 팀 다시 시작!`, `${def.name} 본부가 다시 섰어요 — AI 플레이어 4명이 12시 자기 땅에서 레벨 1부터 다시 자라요 (우리 기지로는 오지 않아요)`);
        showToast(`⚠️ 🤖 ${def.name} AI 팀이 다시 시작했어요!`, 5000);
      });
    });
    // 27단계: AI 는 우리 마을로 오지 않음 — 우리가 전초기지를 공격하면 AI 가 지키러 옴
    this.room.onMessage("outpostGuard", (e: { key: string; cls: string }) => {
      const def = RIVALS[e.key as keyof typeof RIVALS];
      if (!def) return;
      const now = this.time.now;
      if (now - this.guardToastAt < 6000) return;
      this.guardToastAt = now;
      sfx.warning(0.7);
      showToast(`🛡️ ${this.adv ? `${def.icon} ${def.name}` : "AI 팀"} 🤖 AI 가 전초기지를 지키러 와요!`, 3200);
    });
    this.room.onMessage("rivalSurrender", (e: { key: string; by: string; coins?: number; points?: number; xp?: number; quietDays?: number; reward?: Partial<Record<string, number>> }) => {
      const def = RIVALS[e.key as keyof typeof RIVALS];
      if (!def) return;
      sfx.victory();
      this.shake(600, 0.01);
      const site = this.room.state.rivals?.get(e.key);
      if (site) {
        this.effects.ring(site.x, site.y, 260, def.tint, 6);
        this.effects.burst(site.x, site.y, { texture: "spark", tint: [def.tint, 0xffffff], count: 40, speed: [80, 280], lifespan: 1000, scale: [1.8, 0] });
      }
      const parts: string[] = [];
      if (e.coins) parts.push(`💲 ${e.coins}`);
      if (e.reward) parts.push(formatStock(e.reward as never, "+"));
      if (e.xp) parts.push(`경험치 +${e.xp}`);
      if (e.points) parts.push(`🦋 환생 포인트 +${e.points}`);
      if (e.quietDays) parts.push(`🤖 AI 팀은 ${e.quietDays}일 동안 조용하다가 레벨 1부터 다시 시작해요`);
      else parts.push("⭐ 순간이동 돌이 켜졌어요");
      showAnnounce(e.quietDays ? `${def.icon} ${def.name} 촌장 집을 무너뜨렸어요!` : `${def.icon} ${def.name} 항복!`, `${e.by ? `${e.by} 님이 촌장 집을 무너뜨렸어요` : "촌장 집이 무너졌어요"}${parts.length ? ` · ${parts.join(" · ")}` : ""}`);
    });
    // ── 26단계: AI 전초기지 (영토 확장) ──
    this.room.onMessage("outpostBuilt", (e: { key: string; x: number; y: number; count: number }) => {
      const def = RIVALS[e.key as keyof typeof RIVALS];
      if (!def || !this.prediction) return;
      // 가까울 때만 알림 (먼 곳은 지도에만)
      const me = this.prediction.position;
      if (Math.hypot(me.x - e.x, me.y - e.y) > 3200) return;
      showToast(`🚩 ${def.icon} ${def.name}이(가) ${compassName(e.x - me.x, e.y - me.y)}쪽에 전초기지를 세웠어요 (영토 확장)`, 3600);
    });
    this.room.onMessage("outpostDown", (e: { key: string; by: string; coins: number; xp: number; points: number; x: number; y: number }) => {
      const def = RIVALS[e.key as keyof typeof RIVALS];
      if (!def) return;
      sfx.victory();
      this.shake(400, 0.008);
      this.effects.ring(e.x, e.y, 200, def.tint, 5);
      this.effects.burst(e.x, e.y, { texture: "spark", tint: [def.tint, 0xffffff], count: 28, speed: [80, 240], lifespan: 900, scale: [1.6, 0] });
      const parts: string[] = [];
      if (e.coins) parts.push(`💲 ${e.coins}`);
      if (e.xp) parts.push(`경험치 +${e.xp}`);
      if (e.points) parts.push(`🦋 환생 포인트 +${e.points}`);
      showAnnounce(`🚩 ${def.name} 전초기지를 무너뜨렸어요!`, `${e.by ? `${e.by} 님이 깃발을 부숴 ` : ""}땅을 되찾았어요${parts.length ? ` · ${parts.join(" · ")}` : ""}`);
    });
    this.room.onMessage("outpostLost", (e: { key: string; winner: string; x: number; y: number }) => {
      const a = RIVALS[e.key as keyof typeof RIVALS];
      const b = RIVALS[e.winner as keyof typeof RIVALS];
      if (!a || !b) return;
      showToast(`⚔️ ${b.icon} ${b.name}이(가) ${a.icon} ${a.name} 전초기지를 무너뜨렸어요!`, 3600);
    });
    this.room.onMessage("rivalWar", (e: { a: string; b: string; x: number; y: number }) => {
      const a = RIVALS[e.a as keyof typeof RIVALS];
      const b = RIVALS[e.b as keyof typeof RIVALS];
      if (!a || !b) return;
      sfx.warning();
      showToast(`⚔️ ${a.icon} ${a.name}과(와) ${b.icon} ${b.name}의 영토가 맞닿아 싸우고 있어요!`, 4200);
    });
    this.chat = setupChat(
      this.room,
      (m) => this.players.get(m.id)?.say(m.text),
      (typing) => {
        // 글을 쓰는 동안은 게임 키(WASD 등)가 먹히지 않게 Phaser 키보드를 끔
        if (this.input.keyboard) this.input.keyboard.enabled = !typing;
        if (typing) this.input.keyboard?.resetKeys();
      },
    );

    // ── 9단계: 수호자 / 끝판왕 / 업그레이드 / 일시정지 ──
    // 65단계: 보스 구역에 고급 자원이 솟아남
    this.room.onMessage("zoneBloom", (e: ZoneBloomEvent) => {
      const nest = NESTS[e.index];
      this.effects.zoneBloom(e.nodes, ZONE_LOOT.staggerMs, ZONE_LOOT.bloomMs, isSoftScreen());
      sfx.twinkle();
      showToast(`✨ ${nest?.icon ?? ""} ${nest?.name ?? "보스 구역"}에 귀한 자원 ${e.nodes.length}개가 솟아났어요! (금·수정·구리)`, 4000);
    });
    this.room.onMessage("guardianDefeated", (e: GuardianDefeatedEvent) => {
      collection.add("guardians");
      const nest = NESTS[e.index];
      const name = MONSTERS[e.kind as MonsterKind]?.name ?? "수호자";
      sfx.victory();
      this.shake(700, 0.01);
      if (nest) {
        const color = Phaser.Display.Color.HexStringToColor(nest.color).color;
        this.effects.ring(nest.x, nest.y, 220, color, 6);
        this.effects.burst(nest.x, nest.y, { texture: "spark", tint: [color, 0xffffff], count: 40, speed: [80, 280], lifespan: 1000, scale: [1.8, 0] });
      }
      showAnnounce(
        `${nest?.icon ?? "💠"} ${name} 처치!`,
        `💠 수호자의 핵 ${e.cores}/${FINAL.coresNeeded} · 보상 ${formatStock(e.reward, "+")} · 모두 처치 +${e.bonusKills}${e.perks ? ` · 능력 선택 +${e.perks}` : ""}`,
      );
      if (e.cores >= FINAL.coresNeeded) this.time.delayedCall(4000, () => showToast(`💠 핵 4개를 모두 모았어요! 맵 가운데 제단에서 ${keyLabel("interact")} 로 끝판왕을 소환하세요`, 4000));
    });
    this.room.onMessage("bossPhase", (e: BossPhaseEvent) => {
      const soft = isSoftScreen();
      if (e.rage) {
        // 45-2단계: 모서리 수호자 화남 — 더 빨라지고 기술을 섞어 씀
        sfx.bossRoar(this.hearVolume(e.x, e.y) * (soft ? 0.5 : 0.9));
        this.effects.ring(e.x, e.y, 150, BOSS_WARN.volley, 5);
        this.effects.ring(e.x, e.y, 100, BOSS_WARN.ground, 4, 120);
        const v = this.monsters.get(e.id);
        if (v) this.floatText(v.x, v.y - 70, "💢 화남!", true, "#ffd84a");
        if (this.hearVolume(e.x, e.y) > 0.2) showToast(`💢 ${e.name} 더 빨라지고 기술을 섞어 써요 — 노랑·보라 예고를 잘 보세요`, 3500);
        return;
      }
      sfx.bossRoar(soft ? 0.55 : 1);
      if (!soft) this.shake(900, 0.012);
      this.effects.ring(e.x, e.y, 260, soft ? 0xffc8f0 : 0xff2fd0, 6);
      this.effects.ring(e.x, e.y, 180, 0xffd24a, 4, 150);
      this.effects.burst(e.x, e.y, { texture: "spark", tint: ELEMENT_COLORS.chaos, count: 50, speed: [100, 320], lifespan: 1100, scale: [2, 0] });
      showWarnAnnounce(`🔥 ${e.name}`, "끝판왕이 더 강해졌어요! 잠시 무적 — 패턴을 피하세요", `✨ ${e.name}`);
    });
    // 14단계: 레벨업 — 모두에게 반짝이 고리, 내 레벨업이면 큰 귀여운 안내 + 소리
    this.room.onMessage("levelUp", (e: LevelUpEvent) => {
      const p = this.room.state.players.get(e.id);
      const x = p?.x ?? e.x;
      const y = p?.y ?? e.y;
      this.effects.ring(x, y, 46, 0xffb3d9, 4);
      this.effects.ring(x, y, 72, 0xc7a6ff, 3, 120);
      this.effects.burst(x, y - 10, { texture: "spark", tint: [0xffd6f2, 0xc7a6ff, 0x8fd3ff, 0xfff2a8], count: 26, speed: [60, 190], lifespan: 900, scale: [1.5, 0] });
      this.floatText(x, y - 46, `⭐ Lv ${e.lv}!`, e.id === this.room.sessionId, "#ffd6f2");
      if (e.id === this.room.sessionId) {
        sfx.powerUp();
        showLevelUp(e.lv, CLASS_LEVEL_BONUS[(p?.cls ?? "warrior") as ClassId]?.text ?? "");
      }
    });
    this.room.onMessage("finalSummon", (e: FinalSummonEvent) => {
      const who = this.room.state.players.get(e.by)?.name ?? "누군가";
      sfx.warning();
      this.time.delayedCall(500, () => sfx.warning(0.9));
      this.time.delayedCall(Math.max(0, e.inMs - 600), () => sfx.bossRoar());
      if (e.auto) showAnnounce("⛈️ 15일째 밤: 천둥 먹구름 왕이 와요!", `${Math.ceil(e.inMs / 1000)}초 뒤 맵 위쪽(12시)에서 등장 · 피해량 3배! 잡으면 클리어`);
      else showAnnounce("💠 제단이 깨어납니다!", `${who} 님이 끝판왕을 소환했어요 · ${Math.ceil(e.inMs / 1000)}초 뒤 등장!`);
      this.effects.warnCircle(ALTAR.x, ALTAR.y + 40, 140, e.inMs, BOSS_WARN.volley);
      for (let i = 0; i < 5; i++) {
        this.time.delayedCall(i * (e.inMs / 5), () => {
          this.effects.ring(ALTAR.x, ALTAR.y, 160 - i * 20, 0xff2fd0, 4);
          this.shake(200, 0.003 + i * 0.001);
        });
      }
    });
    this.room.onMessage("gameClear", (e: GameClearEvent) => {
      collection.add("clears");
      sfx.victory();
      this.time.delayedCall(700, () => sfx.victory());
      this.shake(1000, 0.012);
      const me = this.localView?.container;
      if (me) {
        for (let i = 0; i < 6; i++) {
          this.time.delayedCall(i * 250, () =>
            this.effects.burst(me.x + Phaser.Math.Between(-200, 200), me.y + Phaser.Math.Between(-150, 100), { texture: "spark", tint: ELEMENT_COLORS.chaos, count: 30, speed: [80, 260], lifespan: 1200, scale: [1.8, 0], gravityY: 120 }),
          );
        }
      }
    });
    this.room.onMessage("merged", (e: { id: string; tier: number; kind: string; by: string }) => {
      const view = this.buildings.get(e.id);
      if (view) {
        // 50단계: 부드러운 반짝임 1번 (금빛·하늘빛·보랏빛 — 빨강 없음, 깜빡이지 않고 한 번 밝아졌다 사라짐)
        const c = MERGE.colors[Math.min(e.tier, MERGE.colors.length) - 1];
        if (e.by === this.room.sessionId || this.hearVolume(view.cx, view.cy) > 0.3) sfx.anvil();
        const glow = this.add.image(view.cx, view.cy, "glow").setTint(c).setDisplaySize(96, 96).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(20).setName("mergeGlow");
        this.tweens.add({ targets: glow, alpha: isSoftScreen() ? 0.35 : 0.6, duration: 350, yoyo: true, ease: "Sine.InOut", onComplete: () => glow.destroy() });
        this.effects.burst(view.cx, view.cy, { texture: "spark", tint: [c, 0xffffff], count: isSoftScreen() ? 8 : 16, speed: [40, 120], lifespan: 700, scale: [1.2, 0] });
      }
      const name = BUILDINGS[e.kind as BuildingKind]?.name ?? "건물";
      // 자동 합치기가 이어져도 알림은 3초에 한 번
      if (e.by !== "auto" || this.time.now >= this.mergeToastAt) {
        this.mergeToastAt = this.time.now + 3000;
        showToast(`✨ ${e.by === "auto" ? "자동 합치기: " : ""}${name} ${MERGE.count}개 → ${MERGE.names[e.tier - 1] ?? ""} ${name} (×${mergeMul(e.tier)})`, 2500);
      }
      this.upgradeKey = "";
    });
    this.room.onMessage("upgraded", (e: { id: string; level: number; by: string }) => {
      const mine = e.by === this.room.sessionId && this.upPending.has(e.id);
      if (mine) this.upConfirmed(e.id, e.level);
      const view = this.buildings.get(e.id);
      if (!view || mine) return; // 내 것은 이미 먼저 보여 줌
      if (e.by === this.room.sessionId || this.hearVolume(view.cx, view.cy) > 0.3) sfx.anvil();
      this.effects.burst(view.cx, view.cy, { texture: "spark", tint: [0xffd84a, 0xffffff], count: 16, speed: [50, 150], lifespan: 600, scale: [1.2, 0] });
      this.upgradeKey = "";
    });
    // 50단계: 모두 업그레이드 — 화면에 보이는 것만 작게 반짝 · 알림 한 번
    this.room.onMessage("upgradedAll", (e: { kind: string; ids: string[]; by: string }) => {
      for (const id of e.ids.slice(0, 60)) {
        const view = this.buildings.get(id);
        if (view && this.cameras.main.worldView.contains(view.cx, view.cy)) this.effects.burst(view.cx, view.cy, { texture: "spark", tint: [0xffd84a, 0xffffff], count: 6, speed: [30, 90], lifespan: 450, scale: [1, 0] });
      }
      if (e.by === this.room.sessionId) {
        sfx.anvil();
        showToast(`⏫ ${BUILDINGS[e.kind as BuildingKind]?.name ?? "건물"} ${e.ids.length}개를 업그레이드했어요`, 2200);
      }
      this.upgradeKey = "";
    });
    this.room.onMessage("pause", (e: { on: boolean; by: string; auto?: boolean }) => {
      if (e.on) showToast(`⏸️ ${e.by} 님이 일시정지함`, 2500);
      else showToast(e.auto ? "▶️ 일시정지 시간이 다 되어 자동으로 계속해요" : `▶️ ${e.by || "누군가"} 님이 게임을 재개함`, 2500);
    });
  }

  // ───────────────────────── 23단계: 화면 밖 자원 빼기 ─────────────────────────

  private cullAt = 0;
  /** 50단계: 자동 합치기 알림 간격 */
  private mergeToastAt = 0;
  private cullKey = "";
  private cullX = 0;
  private cullY = 0;
  /** 화면(+여유 한 칸 반 화면) 밖 나무·돌은 그리기 목록에서 뺀다. 0.2초마다 · 카메라가 그대로면 건너뜀 */
  private updateCulling(time: number) {
    const v = this.cameras.main.worldView;
    // 카메라는 내 캐릭터를 천천히 따라가므로 (순간이동 직후 등) "지금 화면"과 "캐릭터 둘레 화면"을 함께 덮는다
    const me = this.localView?.container;
    const px = me ? me.x : v.centerX;
    const py = me ? me.y : v.centerY;
    const moved = Math.abs(px - this.cullX) > v.width * 0.25 || Math.abs(py - this.cullY) > v.height * 0.25;
    if (time - this.cullAt < 200 && !moved) return;
    this.cullAt = time;
    this.cullX = px;
    this.cullY = py;
    const mx = Math.max(160, v.width * 0.5);
    const my = Math.max(160, v.height * 0.5);
    const x0 = Math.min(v.x, px - v.width / 2) - mx;
    const x1 = Math.max(v.right, px + v.width / 2) + mx;
    const y0 = Math.min(v.y, py - v.height / 2) - my;
    const y1 = Math.max(v.bottom, py + v.height / 2) + my;
    const key = `${Math.round(x0 / 32)},${Math.round(y0 / 32)},${Math.round(x1 / 32)},${Math.round(y1 / 32)},${this.resources.size}`;
    if (key === this.cullKey) return;
    this.cullKey = key;
    this.resources.forEach((r) => r.setOnScreen(r.x >= x0 && r.x <= x1 && r.y >= y0 && r.y <= y1));
    // AI 마을 깃발·무너진 촌장 집 (모험 모드는 6곳 × 깃발 8개가 늘 그려지던 것)
    this.rivalDecor.forEach((list) => list.forEach((o) => o.setVisible(o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1 + 64)));
  }

  // ───────────────────────── 21단계: 대시 ─────────────────────────

  /** 서버가 아직 못 본 내 대시 사용 수 (서버 충전 수가 바뀌면 0) */
  private dashSpent = 0;
  private dashDots?: Phaser.GameObjects.Graphics;
  private dashDotsKey = "";

  /** Space · Shift · 폰 대시 버튼: 움직이는 방향 (멈춰 있으면 바라보는 방향) */
  private tryDash(free = false) {
    if (!this.canAct || !this.localView || !this.prediction || !this.localPlayer) return;
    if (this.localPlayer.picking) return;
    // 42단계 오늘의 영감 "낮잠": 대시도 못 함 (서버와 같음)
    if ((this.localPlayer.paint ?? 0) & PAINT_BIT.nap) {
      this.floatText(this.localView.container.x, this.localView.container.y - 40, "💤 쿨쿨…", false, "#c8d8ff");
      return;
    }
    // 64단계: 채집가 바람걸음 = 충전을 안 쓰는 별도 대시
    if (!free && (this.localPlayer.dashCharges ?? 0) - this.dashSpent <= 0) {
      this.floatText(this.localView.container.x, this.localView.container.y - 40, "💨 숨 고르는 중", false, "#b6f0ff");
      return;
    }
    const mv = this.readMoveInput();
    const len = Math.hypot(mv.x, mv.y);
    const dir = len > 0.1 ? { x: mv.x / len, y: mv.y / len } : { x: this.localView.facing.x, y: this.localView.facing.y };
    const dl = Math.hypot(dir.x, dir.y) || 1;
    if (!this.prediction.startDash({ x: round2(dir.x / dl), y: round2(dir.y / dl) }, dashStepDistance(this.localPlayer.cls), free)) return;
    if (!free) this.dashSpent++;
    sfx.click();
    gameEvents.emit("dash", {});
  }

  /** 대시 효과 (모두에게): 바람 + 유니콘은 무지개 반짝이 */
  private onDash(e: DashEvent) {
    const def = dashClass(e.cls);
    const dist = dashStepDistance(e.cls) * 3;
    const x1 = e.x + e.dx * dist;
    const y1 = e.y + e.dy * dist;
    this.effects.burst(e.x, e.y, { texture: "spark", tint: [0xffffff, 0xd8f6ff], count: 6, speed: [20, 70], lifespan: 300, scale: [1, 0] });
    if (def.rainbow) {
      const colors = [0xff6b8b, 0xffa94d, 0xffe066, 0x7be07b, 0x6bc8ff, 0x9b8bff];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        this.time.delayedCall(i * 22, () =>
          this.effects.burst(e.x + (x1 - e.x) * t, e.y + (y1 - e.y) * t, { texture: "spark", tint: colors, count: 4, speed: [10, 45], lifespan: 650, scale: [1.3, 0] }),
        );
      }
    }
    if (def.shove) this.effects.ring(x1, y1, 26, 0xffd27a, 2);
    // 41단계 상자 고양이 "옆으로 비켜서기": 깊이 방향으로 비켜섬 (몸이 90도 돌아 얇아 보임)
    if (def.sidestep) this.players.get(e.id)?.sidestep(def.invulnMs ?? 600);
  }

  /**
   * 41단계 시점 비틀기: 3초 동안 화면이 3D 로 기울어지며 "2D 세상이 사실 종이 판" 이었다는 게 드러남.
   * 게임 캔버스를 감싼 #game 에 CSS 3D 변환(perspective + rotateX)을 잠깐 줌 (폰에서도 가벼움).
   * 가까이 있는 사람 화면만 · 부드러운 화면이면 약하게. 납작해진 몬스터는 종이처럼 쓰러짐
   */
  private tiltTimer?: number;
  // ───────────────────────── 42단계: 숨은 화가 ─────────────────────────

  /** 붓 휘두르기: 붓끝 물감 반짝 */
  private brushSparkle(x: number, y: number, aim: { x: number; y: number }) {
    this.effects.burst(x + aim.x * 22, y + aim.y * 22 - 12, { texture: "spark", tint: PASTEL, count: 7, speed: [30, 90], lifespan: 380, scale: [0.9, 0] });
  }

  /** 프레임마다: 화가 액자 테두리 · "???" 이름표 끝 */
  private updatePainter(time: number, now: number) {
    const painters: { x: number; y: number }[] = [];
    this.room.state.players.forEach((p: any, sid: string) => {
      if (!classOf(p.cls).paintFrame || p.dead || p.picking) return;
      const v = this.players.get(sid);
      if (v) painters.push({ x: v.container.x, y: v.container.y });
    });
    this.painterFx.update(time, painters);
    if (this.mysteryUntil > 0 && now >= this.mysteryUntil) {
      this.mysteryUntil = 0;
      this.players.forEach((v) => v.setMystery(false));
      this.botViews.forEach((v) => v.setMystery(false));
    }
  }

  /** 오늘의 영감 결과 (모두의 화면) */
  private onInspire(e: InspireEvent) {
    const mine = e.by === this.room.sessionId;
    const painter = this.room.state.players.get(e.by)?.name ?? "";
    this.painterFx.banner(e, painter);
    sfx.inspire(e.group, mine ? 0.8 : this.hearVolume(e.x, e.y) * 0.8 + 0.2);
    switch (e.id) {
      case "rainbow_rain":
        this.painterFx.rain(e.x, e.y, e.r ?? 320, false);
        break;
      case "candy_rain":
        this.painterFx.rain(e.x, e.y, 160, true);
        break;
      case "cool_reset":
        // 내 쿨타임이 풀렸으면 화면의 쿨타임 표시도 0 으로 (이 스킬 자신의 쿨타임은 곧 오는 skill 이벤트가 다시 정함)
        if (e.ids?.includes(this.room.sessionId)) {
          this.skillReadyAt = 0;
          this.skill2ReadyAt = 0;
          this.skill3ReadyAt = 0;
          this.skill4ReadyAt = 0;
          this.dashSpent = 0;
          const me = this.localView?.container;
          if (me) this.floatText(me.x, me.y - 44, "⏰ 쿨타임 싹!", true, "#c8f0ff");
        }
        break;
      case "happy_feet":
        for (const id of e.ids ?? []) {
          const v = this.players.get(id);
          if (v) this.effects.burst(v.container.x, v.container.y, { texture: "spark", tint: [0xb6f09a, 0xfff2b0], count: 10, speed: [40, 120], lifespan: 500, scale: [1, 0] });
        }
        break;
      case "slippery":
        this.painterFx.slipRain(e.ms);
        break;
      case "dance":
        for (const id of e.mons ?? []) this.monsters.get(id)?.dance(e.ms);
        break;
      case "sketch":
        this.painterFx.sketch(e.ms);
        break;
      case "duck": {
        const d = INSPIRE_BY_ID.duck;
        this.painterFx.duck(e.x, e.y, d.length ?? 1400, e.ms, e.dir ?? 1);
        break;
      }
      case "mystery":
        this.mysteryUntil = performance.now() + e.ms;
        this.players.forEach((v) => v.setMystery(true));
        this.botViews.forEach((v) => v.setMystery(true));
        break;
    }
  }

  /** 43단계 신사의 품격: 받은 아군(동료 · 봇) 몸에 반짝 + 🎀 · 내가 받으면 공격이 빨라짐 */
  private graceUntil = 0;
  private gentGrace(e: SkillEvent) {
    const dur = e.dur ?? 8000;
    sfx.tieSparkle(this.hearVolume(e.x, e.y));
    for (const id of e.ids ?? []) {
      const v = this.players.get(id) ?? this.botViews.get(id);
      if (!v) continue;
      const c = v.container;
      this.effects.burst(c.x, c.y - 20, { texture: "spark", tint: [0xffe7a8, 0xffffff, 0xffd6f0], count: 8, speed: [30, 90], lifespan: 520, scale: [1.1, 0] });
      this.floatText(c.x, c.y - 56, "🎀", id === this.room.sessionId, "#ffe7a8");
      if (id === this.room.sessionId) this.graceUntil = performance.now() + dur;
    }
  }

  /** 43단계 반짝 인사: 주변 몬스터가 같이 손을 흔들며 멈춤 (👋) */
  private sparkleWave(e: SkillEvent) {
    const dur = e.dur ?? 3000;
    for (const id of e.waved ?? []) {
      const m = this.monsters.get(id);
      if (!m) continue;
      // 보스는 짧게 (서버와 같은 값)
      m.waveHello(m.boss ? Math.min(dur, classOf("gentfox").skill2?.bossMs ?? 1000) : dur);
    }
    sfx.foxWave(this.hearVolume(e.x, e.y));
  }

  private paperTilt(e: SkillEvent, mine: boolean) {
    const dur = e.dur ?? 3000;
    for (const id of e.flat ?? []) this.monsters.get(id)?.flatten(dur);
    sfx.paperTilt(this.hearVolume(e.x, e.y));
    const me = this.localView?.container;
    if (!mine && (!me || Math.hypot(me.x - e.x, me.y - e.y) > 700)) return;
    const host = document.getElementById("game");
    if (!host) return;
    const soft = isSoftScreen();
    document.body.classList.add("paper-tilt");
    host.style.setProperty("--tilt", soft ? "10deg" : "24deg");
    window.clearTimeout(this.tiltTimer);
    this.tiltTimer = window.setTimeout(() => document.body.classList.remove("paper-tilt"), dur);
  }

  /** 내 캐릭터 아래 대시 충전 점 + 폰 버튼 점 */
  private updateDashDots() {
    const p = this.localPlayer;
    if (!p || !this.localView) return;
    const max = p.dashMax ?? 1;
    const charges = Math.max(0, (p.dashCharges ?? 0) - this.dashSpent);
    this.controls.setDash(charges, max);
    if (!this.dashDots) this.dashDots = this.add.graphics().setDepth(940);
    const c = this.localView.container;
    const g = this.dashDots;
    // 23단계: 모양이 바뀔 때만 다시 그리고, 평소엔 자리만 옮김 (매 프레임 다시 그리던 것이 렉 원인 중 하나)
    const hide = p.dead || p.picking;
    const fill = charges < max ? Math.round((p.dashFill ?? 0) / 10) : 0;
    const key = hide ? "x" : `${charges}/${max}/${fill}`;
    g.setPosition(c.x, c.y + 22);
    if (key === this.dashDotsKey) return;
    this.dashDotsKey = key;
    g.clear();
    if (hide) return;
    const gap = 8;
    const x0 = -((max - 1) * gap) / 2;
    for (let i = 0; i < max; i++) {
      const on = i < charges;
      g.fillStyle(0x000000, 0.35).fillCircle(x0 + i * gap, 0, 3.2);
      if (on) g.fillStyle(0x8ff0ff, 0.95).fillCircle(x0 + i * gap, 0, 2.4);
      else if (i === charges) {
        // 다음 충전이 차오르는 중
        g.fillStyle(0x8ff0ff, 0.35).fillCircle(x0 + i * gap, 0, 2.4 * (fill / 10));
      }
    }
  }

  // ───────────────────────── 공격 / 채집 ─────────────────────────

  /**
   * 공격. aim 이 없으면 (키보드/모바일) 사거리 안 몬스터 → 자원 → 바라보는 방향 순으로 자동 조준.
   * 실제 판정은 서버가 한다.
   */
  private tryAttack(aim?: Vec2) {
    if (!this.canAct || !this.localView) return;
    const now = performance.now();
    // 능력 "빠른 손놀림" 만큼 빨리
    // 43단계: 신사의 품격을 받는 동안 공격 속도 +
    const grace = performance.now() < this.graceUntil ? FOX_GRACE.aspd : 0;
    if (now - this.lastAttackAt < this.realMs(ATTACK_COOLDOWN_MS / (1 + this.myPerks().attackSpeed + grace))) return;
    this.lastAttackAt = now;

    const me = this.localView.container;
    const toward = (t: { x: number; y: number }) => {
      const dx = t.x - me.x;
      const dy = t.y - me.y;
      const d = Math.hypot(dx, dy) || 1;
      return { x: dx / d, y: dy / d };
    };
    let harvestRes: ResourceView | undefined;
    if (!aim) {
      // 37단계: 폰에서 탭으로 고른 자원이 아직 닿으면 그것부터
      const picked = this.pickedResource();
      const mon = this.findMonsterTarget();
      const res = mon ? undefined : picked ?? this.findHarvestTarget();
      harvestRes = res;
      const target = mon ?? (res ? res.hitPoint(me.x, me.y) : undefined);
      if (target) aim = toward(target);
      else aim = { x: this.localView.facing.x, y: this.localView.facing.y };
    } else if (!this.findMonsterTarget()) {
      // 37단계: 채집 — 조준 방향 앞쪽 가장 가까운 자원 하나를 자동으로 노림 (클릭이 살짝 빗나가도 캐짐)
      const res = this.findHarvestTarget(aim);
      if (res) aim = toward(res.hitPoint(me.x, me.y));
      harvestRes = res;
    }

    // 68단계: 근접만 있는 직업이 하늘 머리를 겨눔 → 안 닿는다고 알려 줌 (별가루 · 노포로)
    if (this.skyAimPart === "head" && !this.rangedClass()) this.skyView?.headHint("근접은 안 닿아요 · ✨ 별가루를 던져요");
    this.skyAimPart = undefined;
    this.localView.swing(aim.x, aim.y);
    // 42단계 숨은 화가: 붓 휘두르기 — 붓끝에서 물감 반짝 (피해 없음)
    if (classOf(this.localPlayer?.cls).noAttack) this.brushSparkle(me.x, me.y, aim);
    // 38단계: 채집이면 타격 순간에 바로 "깡" (서버 확인은 뒤에서)
    if (harvestRes) this.predictHarvest(harvestRes);
    if (classOf(this.localPlayer?.cls).punch && !harvestRes) sfx.punch3d();
    else sfx.swing();
    this.room.send("attack", { ax: round2(aim.x), ay: round2(aim.y) });
  }

  // ───────── 38단계: 채집 손맛 — 타격 순간에 바로 "깡" (클라이언트 예측) ─────────
  /** 아직 서버가 확인하지 않은 내 채집 (휘두른 순서대로) */
  private harvestPreds: HarvestPred[] = [];
  /** 자원 종류마다 마지막으로 서버가 준 양 (+숫자 예측) */
  private lastHarvestAmt = new Map<string, number>();
  /** 테스트·성능 기록용: 채집 효과가 보인 순간 (최근 20개) */
  harvestFxLog: HarvestFxLog[] = [];
  /** 핑 (왕복 ms, 최근 값) — 성능 표시 · 채집 확인 대기 시간 */
  pingMs = 0;
  perfHud?: PerfHud;
  /** 38단계: 서버가 알려 준 틱 시간 · 몬스터 수 (성능 표시) */
  serverStats = { tickAvg: 0, tickMax: 0, monsters: 0, bots: 0, rtt: 0 };

  /** 휘두르면 타격 순간(SWING_IMPACT_MS)에 소리 · 조각 · 흔들림 · +숫자 를 바로 보여 줌 */
  private predictHarvest(view: ResourceView) {
    let nodeId = "";
    this.resources.forEach((v, id) => {
      if (v === view) nodeId = id;
    });
    const node = nodeId ? this.room.state.resources.get(nodeId) : undefined;
    if (!node?.alive) return;
    const def = RESOURCES[view.kind as ResourceKind];
    if (!def) return;
    const label = RESOURCE_TYPES[def.gives].label;
    const log: HarvestFxLog = { nodeId, swingAt: performance.now(), fxAt: 0, predicted: true };
    const pred: HarvestPred = { nodeId, view, fired: false, firedAt: 0, label, log };
    this.harvestPreds.push(pred);
    if (this.harvestPreds.length > 8) this.harvestPreds.shift();
    this.harvestFxLog.push(log);
    if (this.harvestFxLog.length > 20) this.harvestFxLog.shift();
    this.time.delayedCall(SWING_IMPACT_MS, () => {
      if (!this.harvestPreds.includes(pred)) return;
      pred.fired = true;
      pred.firedAt = performance.now();
      log.fxAt = pred.firedAt;
      const e = pred.confirmed;
      this.harvestFx(view, e?.cleared ?? false);
      const amt = e ? e.amount : (this.lastHarvestAmt.get(view.kind) ?? Math.max(1, Math.floor(def.perHit)));
      const text = e?.full ? `창고 가득! (${label})` : `${e?.cleared ? "⛏️ " : ""}+${amt} ${label}`;
      if (!e || e.amount > 0 || e.full) pred.text = this.floatText(view.x, view.y - 30, text, true, e?.full ? "#ffb347" : undefined);
      const predTextName = pred.text?.name; // 51단계: 글자는 돌려 쓰므로 그사이 다른 글자가 됐는지 이름(번호)으로 확인
      if (e) this.harvestPreds.splice(this.harvestPreds.indexOf(pred), 1);
      else
        // 서버가 끝내 확인하지 않으면 (사거리 밖 · 이미 캔 자원 등) +숫자를 조용히 지움
        this.time.delayedCall(HARVEST_CONFIRM_MS + this.pingMs * 2, () => {
          const i = this.harvestPreds.indexOf(pred);
          if (i < 0) return;
          this.harvestPreds.splice(i, 1);
          log.undone = true;
          const t = pred.text;
          if (t?.active && t.name === predTextName) {
            this.tweens.killTweensOf(t);
            this.tweens.add({ targets: t, alpha: 0, duration: 120, onComplete: () => this.releaseFloat(t) });
          }
        });
    });
  }

  /** 서버의 채집 답을 화면 예측과 맞춤. 예측이 있었으면 true (효과를 두 번 보여 주지 않음) */
  private confirmPredictedHarvest(e: HarvestEvent, view: ResourceView): boolean {
    const pred = this.harvestPreds.find((p) => p.nodeId === e.nodeId && !p.confirmed);
    if (!pred) return false;
    pred.confirmed = e;
    if (e.amount > 0) this.lastHarvestAmt.set(view.kind, e.amount);
    pred.log.serverAt = performance.now();
    // 한 번 휘두를 때 한 번만 셈 · 퀘스트/도감
    if (this.time.now - this.lastGatherCount > 150) {
      this.lastGatherCount = this.time.now;
      collection.add("gathers");
    }
    if (e.amount > 0) gameEvents.emit("harvest", { resource: e.resource, amount: e.amount });
    if (!pred.fired) return true; // 타격 순간이 아직 → 그때 서버 숫자로 보여 줌
    this.harvestPreds.splice(this.harvestPreds.indexOf(pred), 1);
    // 이미 보여 줬음: 숫자가 다르면 글자만 고침, 다 캤으면 조각 더
    const text = e.full ? `창고 가득! (${pred.label})` : `${e.cleared ? "⛏️ " : ""}+${e.amount} ${pred.label}`;
    if (pred.text?.active && pred.text.text !== text) {
      if (e.amount <= 0 && !e.full) pred.text.setAlpha(0);
      else pred.text.setText(text).setColor(e.full ? "#ffb347" : "#ffe066");
    }
    if (e.cleared) this.harvestFx(view, true, true);
    return true;
  }

  /** 채집 소리 · 조각 · 흔들림 (서버 답 · 예측 공용) */
  private harvestFx(view: ResourceView, cleared: boolean, extraOnly = false) {
    if (!extraOnly) {
      view.hit();
      const vol = this.hearVolume(view.x, view.y);
      if (view.kind === "tree") sfx.chopWood(vol);
      else sfx.mineStone(vol, view.kind !== "rock");
    }
    this.effects.burst(view.x, view.y - (view.kind === "tree" ? 24 : 8), {
      texture: "chip",
      tint: HARVEST_COLORS[view.kind] ?? HARVEST_COLORS.rock,
      count: cleared ? 16 : 7,
      speed: [60, 160],
      lifespan: 550,
      scale: [0.8, 0.3],
      gravityY: 380,
      angle: [200, 340],
    });
  }

  // ───────── 48단계: 숨은 화가 "명화 낙하" ─────────

  /** R(궁극기) / 폰 버튼: 자리 고르기 시작 (이미 고르는 중이면 취소) */
  private trySkill4() {
    if (!this.canAct || !this.localView) return;
    const s4 = classOf(this.localPlayer?.cls).ult;
    if (s4?.id !== "masterpiece_drop") return;
    if (this.mdAim) return this.endMasterAim();
    const now = performance.now();
    if (this.skill4Left <= 0) return void showToast(`명화 낙하는 한 판에 ${MASTER_DROP.perRun}번까지예요`);
    if (now < this.skill4ReadyAt) return void showToast(`${Math.ceil((this.skill4ReadyAt - now) / 1000)}초 뒤에 쓸 수 있어요`);
    const short = masterDropShort(this.room.state as unknown as Record<string, number>);
    if (short.length) {
      const list = short.map((s) => `${RESOURCE_TYPES[s.id as keyof typeof RESOURCE_TYPES]?.label ?? s.id} ${s.need}개`).join(" · ");
      return void showToast(`광석이 모자라요: ${list}`);
    }
    if (this.buildMode) this.setBuildMode(false);
    const bar = document.createElement("div");
    bar.id = "md-aim-bar";
    bar.innerHTML = `<div class="mda-tip">🖼️ <b>명화 낙하</b>: 떨어뜨릴 곳을 누르세요 <kbd>클릭</kbd></div><button type="button" data-mda="cancel">취소 <kbd>Esc</kbd></button>`;
    bar.querySelector("button")!.addEventListener("click", (ev) => { ev.stopPropagation(); this.endMasterAim(); });
    document.body.appendChild(bar);
    const me = this.localView.container;
    const g = this.add.graphics().setDepth(880);
    this.mdAim = { g, bar, x: me.x, y: me.y, t: 0 };
  }

  private endMasterAim() {
    if (!this.mdAim) return;
    this.mdAim.g.destroy();
    this.mdAim.bar.remove();
    this.mdAim = undefined;
  }

  private confirmMasterAim(x: number, y: number) {
    const me = this.localView?.container;
    if (me && Math.hypot(x - me.x, y - me.y) > MASTER_DROP.castRange) {
      showToast(`너무 멀어요 (${MASTER_DROP.castRange}칸 거리 안)`);
      return;
    }
    this.room.send("ult", { x: Math.round(x), y: Math.round(y) });
    this.endMasterAim();
  }

  /** 자리 고르는 중: 마우스(폰은 화면 가운데)를 따라다니는 무지개 미리보기 원 · 닿는 거리 원 */
  private drawMasterAim(delta: number) {
    const a = this.mdAim;
    if (!a) return;
    const me = this.localView?.container;
    if (!me) return this.endMasterAim();
    a.t += delta;
    const p = this.input.activePointer;
    if (this.mouseActive || p.isDown) {
      p.updateWorldPoint(this.cameras.main);
      a.x = p.worldX;
      a.y = p.worldY;
    } else {
      const c = this.cameras.main.midPoint;
      a.x = c.x;
      a.y = c.y;
    }
    const far = Math.hypot(a.x - me.x, a.y - me.y) > MASTER_DROP.castRange;
    const g = a.g.clear();
    g.lineStyle(2, 0xffffff, 0.25).strokeCircle(me.x, me.y, MASTER_DROP.castRange);
    this.rainbowRing(g, a.x, a.y, MASTER_DROP.radius, a.t / 900, far ? 0.3 : 0.85, 5);
    g.fillStyle(far ? 0x777777 : 0xfff3c8, far ? 0.08 : 0.12).fillCircle(a.x, a.y, MASTER_DROP.radius);
    g.lineStyle(3, 0xffffff, 0.9).strokeCircle(a.x, a.y, 10);
  }

  /** 무지개 원 (빨강 없이 주황·노랑·초록·하늘·파랑·보라) */
  private rainbowRing(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, spin: number, alpha: number, width: number) {
    const cols = [0xffa23a, 0xffe066, 0x8fe07a, 0x7fd8ff, 0x7f9cff, 0xc79bff];
    const seg = 36;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2 + spin;
      const a1 = ((i + 1) / seg) * Math.PI * 2 + spin;
      g.lineStyle(width, cols[i % cols.length], alpha);
      g.beginPath();
      g.arc(x, y, r, a0, a1 + 0.02);
      g.strokePath();
    }
  }

  /** 모든 사람 화면: 컷인 + 표적 원 + 남은 초 */
  private onMasterDrop(e: { id: string; by: string; name: string; x: number; y: number; ms: number; late?: boolean }) {
    if (this.mdViews.has(e.id)) return;
    if (!e.late) {
      this.masterCutin(e.name);
      sfx.masterCutin();
    }
    const g = this.add.graphics().setDepth(870);
    const num = this.add.text(e.x, e.y, "", { fontFamily: "sans-serif", fontSize: "72px", fontStyle: "bold", color: "#fff6c8", stroke: "#4a2a6a", strokeThickness: 10 }).setOrigin(0.5).setDepth(905);
    this.mdViews.set(e.id, { x: e.x, y: e.y, at: performance.now() + e.ms, ms: MASTER_DROP.delayMs, g, num });
  }

  /** 화가 얼굴의 눈 부분만 보이는 가로 띠가 화면을 휘릭 (0.8초) */
  private masterCutin(name: string) {
    document.querySelectorAll(".md-cutin").forEach((n) => n.remove());
    const band = document.createElement("div");
    band.className = "md-cutin";
    band.style.setProperty("--md-ms", `${MASTER_DROP.cutinMs}ms`);
    band.innerHTML = `<div class="md-eyes"></div><div class="md-name">🖼️ ${name.replace(/[<>&"]/g, "")} · 명화 낙하!</div>`;
    document.body.appendChild(band);
    window.setTimeout(() => band.remove(), MASTER_DROP.cutinMs + 120);
  }

  /** 펑! — 물감 튀김 + 알록달록 물감 바닥 */
  private onMasterBoom(e: { id: string; x: number; y: number; r: number; ms: number; hits: number; kills: number }) {
    const v = this.mdViews.get(e.id);
    if (v) {
      v.g.destroy();
      v.num.destroy();
      v.can?.destroy();
      this.mdViews.delete(e.id);
    }
    sfx.masterBoom(this.hearVolume(e.x, e.y));
    const cols = [0xffa23a, 0xffe066, 0x8fe07a, 0x7fd8ff, 0x7f9cff, 0xc79bff, 0xffb3e0];
    this.effects.burst(e.x, e.y, { texture: "spark", tint: cols, count: 60, speed: [120, 420], lifespan: 900, scale: [2.2, 0] });
    if (this.hearVolume(e.x, e.y) > 0.2) this.cameras.main.shake(260, 0.006);
    const word = this.add.text(e.x, e.y - 40, "펑!", { fontFamily: "sans-serif", fontSize: "96px", fontStyle: "bold", color: "#fff3a0", stroke: "#5a3a8a", strokeThickness: 12 }).setOrigin(0.5).setDepth(906).setScale(0.3);
    this.tweens.add({ targets: word, scale: 1.2, duration: 220, ease: "Back.Out", yoyo: false, onComplete: () => this.tweens.add({ targets: word, alpha: 0, y: word.y - 50, duration: 700, delay: 300, onComplete: () => word.destroy() }) });
    if (e.hits > 0) this.floatText(e.x, e.y + 40, `🎨 ${e.hits}마리 맞음${e.kills ? ` · ${e.kills}마리 쓰러짐` : ""}`, true, "#fff6c8");
    const blobs = Array.from({ length: 26 }, (_, i) => ({ a: Math.random() * Math.PI * 2, d: Math.sqrt(Math.random()) * e.r * 0.92, s: 28 + Math.random() * 60, c: cols[i % cols.length] }));
    const g = this.add.graphics().setDepth(4);
    this.mdFloors.push({ x: e.x, y: e.y, r: e.r, until: performance.now() + e.ms, ms: e.ms, g, blobs });
  }

  /** 표적 원 줄어들기 · 남은 초 · 마지막 0.6초엔 물감 통 떨어짐 · 물감 바닥 */
  private updateMasterDrops() {
    const now = performance.now();
    for (const [id, v] of this.mdViews) {
      const left = v.at - now;
      if (left < -3000) {
        v.g.destroy(); v.num.destroy(); v.can?.destroy();
        this.mdViews.delete(id);
        continue;
      }
      const k = Math.max(0, Math.min(1, 1 - left / v.ms));
      const r = MASTER_DROP.radius + (MASTER_DROP.endRadius - MASTER_DROP.radius) * k;
      const g = v.g.clear();
      g.fillStyle(0xfff3c8, 0.07 + 0.08 * k).fillCircle(v.x, v.y, MASTER_DROP.radius);
      g.lineStyle(2, 0xffffff, 0.35).strokeCircle(v.x, v.y, MASTER_DROP.radius);
      this.rainbowRing(g, v.x, v.y, r, now / 500, 0.95, 6 + 4 * k);
      const sec = Math.max(0, Math.ceil(left / 1000));
      const t = String(sec);
      if (v.num.text !== t) {
        v.num.setText(t);
        v.num.setScale(1.35);
        this.tweens.add({ targets: v.num, scale: 1, duration: 260, ease: "Quad.Out" });
      }
      const fallMs = 700;
      if (left < fallMs && left > -200) {
        if (!v.can) v.can = this.add.text(v.x, v.y - 600, "🎨", { fontSize: "120px" }).setOrigin(0.5, 1).setDepth(907);
        const f = Math.max(0, Math.min(1, 1 - left / fallMs));
        v.can.setY(v.y - 600 * (1 - f * f) + 30).setAngle(f * 25);
        g.fillStyle(0x1a1530, 0.25 + 0.25 * f).fillEllipse(v.x, v.y, 80 + 120 * f, 30 + 50 * f);
      }
    }
    for (let i = this.mdFloors.length - 1; i >= 0; i--) {
      const f = this.mdFloors[i];
      const left = f.until - now;
      if (left <= 0) {
        f.g.destroy();
        this.mdFloors.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, left / 1500) * 0.5;
      const g = f.g.clear();
      g.fillStyle(0xfff3e0, alpha * 0.4).fillCircle(f.x, f.y, f.r);
      for (const b of f.blobs) {
        const wob = Math.sin(now / 600 + b.a * 3) * 4;
        g.fillStyle(b.c, alpha).fillCircle(f.x + Math.cos(b.a) * b.d, f.y + Math.sin(b.a) * b.d, b.s + wob);
      }
    }
  }

  /** 43-2단계: 세 번째 스킬 결과 (모두의 화면) */
  /** 43-2단계 떡방아 잔치: 하늘에서 떡이 우수수 (알록달록 경단 · 무섭지 않게) */
  private tteokRain(x: number, y: number, r: number) {
    const cols = [0xfff4f8, 0xffd6e6, 0xd8f5c8, 0xfff0b0];
    const n = TTEOK_PARTY.pieces;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r * 0.85;
      const tx = x + Math.cos(a) * d;
      const ty = y + Math.sin(a) * d;
      const delay = Math.random() * TTEOK_PARTY.fallMs * 0.6;
      const g = this.add.graphics().setDepth(900);
      const c = cols[i % cols.length];
      g.fillStyle(c, 1).fillEllipse(0, 0, 16, 11);
      g.lineStyle(1.5, 0xc9a27a, 0.9).strokeEllipse(0, 0, 16, 11);
      g.fillStyle(0xffffff, 0.8).fillEllipse(-3, -2, 5, 3);
      g.setPosition(tx, ty - 260).setAlpha(0).setAngle(Math.random() * 40 - 20);
      this.tweens.add({
        targets: g, y: ty, alpha: 1, delay, duration: 520, ease: "Quad.In",
        onComplete: () => {
          this.effects.burst(tx, ty, { texture: "spark", tint: [c, 0xffffff], count: 4, speed: [20, 60], lifespan: 380, scale: [0.7, 0] });
          this.tweens.add({ targets: g, alpha: 0, scaleX: 1.3, scaleY: 0.6, duration: 360, delay: 120, onComplete: () => g.destroy() });
        },
      });
    }
    // 떡메(절구) 한 번 쿵 — 둥근 물결
    const ring = this.add.circle(x, y, 20).setStrokeStyle(4, 0xffe6a0, 0.9).setFillStyle(0xfff4dc, 0.12).setDepth(5);
    this.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 900, ease: "Quad.Out", onComplete: () => ring.destroy() });
  }

  /** 43-2단계 티타임: 찻주전자가 기울어 김이 모락모락 + 잔이 반짝 */
  private teaPour(x: number, y: number, ms: number) {
    const pot = this.add.text(x + 18, y - 70, "☕", { fontSize: "30px", fontFamily: "sans-serif" }).setOrigin(0.5).setDepth(950).setAlpha(0);
    this.tweens.add({ targets: pot, alpha: 1, angle: -25, duration: ms * 0.5, yoyo: true, hold: ms * 0.2, onComplete: () => pot.destroy() });
    for (let i = 0; i < 6; i++) {
      const st = this.add.text(x + 8 + Math.random() * 18, y - 80, "~", { fontSize: "18px", fontFamily: "sans-serif", color: "#fff6e0" }).setOrigin(0.5).setDepth(951).setAlpha(0);
      this.tweens.add({ targets: st, y: y - 120 - Math.random() * 20, alpha: { from: 0.9, to: 0 }, delay: i * (ms / 8), duration: 700, onComplete: () => st.destroy() });
    }
  }

  /** 36단계: 두 번째 스킬 (E / 폰 버튼 · 64단계) */
  /**
   * 61단계: 스킬 칸 누르기 (1 = Q 스킬1 · 2 = E 스킬2 · 3 = R 궁극기). 조준: 마우스 → 가까운 몬스터 → 바라보는 방향.
   * 밤마다 1번 스킬은 밤에는 그 밤에 안 썼으면 바로 · 깜짝 상자 속이면 다시 눌러 "짠!" · 명화 낙하는 자리 고르기
   */
  private trySlot(slot: 1 | 2 | 3) {
    if (!this.canAct || !this.localView) return;
    const def = skillInSlot(this.localPlayer?.cls, slot);
    if (!def) return;
    if (def.id === "masterpiece_drop") return this.trySkill4();
    const now = performance.now();
    if (def.id === "surprise_box" && now < this.boxUntilLocal) return void this.room.send(SLOT_MSG[slot], {});
    if (def.gauge) {
      const g = this.localPlayer?.ultGauge ?? 0;
      if (g < def.gauge) return showToast(`🌾 채집 게이지 ${Math.floor((g / def.gauge) * 1000) / 10}% — 더 캐면 쓸 수 있어요`);
      return void this.room.send(SLOT_MSG[slot], {});
    }
    // 61단계 하늘 사냥: 남은 발이 있으면 쿨타임과 상관없이 다음 발
    const skyMore = def.id === "sky_hunt" && this.skyLeftLocal > 0 && now < this.skyUntilLocal;
    if (skyMore && now < this.skyNextLocal) return;
    const readyAt = skyMore ? 0 : this.slotReadyAt(slot);
    const night = this.room.state.phase === "night";
    const ok = def.nightOnce
      ? nightOnceReady({ night, day: this.room.state.day, usedNightDay: this.skill3NightDay, readyAt, now })
      : now >= readyAt;
    if (!ok) {
      showToast(def.nightOnce && night ? "오늘 밤에는 이미 썼어요 (밤마다 1번)" : `${Math.ceil((readyAt - now) / 1000)}초 뒤에 쓸 수 있어요`);
      return;
    }
    const aim = this.skillAim();
    // 41단계 차원 발 내려찍기: 고른 자리까지의 거리 (마우스 자리 → 가까운 적)
    const d = def.castRange ? this.skillDist() : undefined;
    this.room.send(SLOT_MSG[slot], { ax: round2(aim.x), ay: round2(aim.y), ...(d !== undefined ? { d: Math.round(d) } : {}) });
    // 64단계 채집가 바람걸음: 누르면 바로 대시 (서버가 스킬을 받은 뒤 이 대시 입력이 감 · 충전을 안 씀)
    if (def.id === "wind_step") this.tryDash(true);
  }

  private slotReadyAt(slot: 1 | 2 | 3): number {
    return slot === 1 ? this.skillReadyAt : slot === 2 ? this.skill2ReadyAt : this.skill3ReadyAt;
  }

  /** 70단계: 게임 시간(ms) → 실제 시간(ms) (게임 속도 ×N 이면 1/N) */
  private realMs(ms: number): number {
    return ms / this.gameSpeed();
  }

  /** 70단계: 게임 속도 (서버 값 · 1~3) */
  gameSpeed(): number {
    const x = Number(this.room.state.run?.speed);
    return x >= 1 ? x : 1;
  }

  /** 70단계: 혼자면 누구나, 여럿이면 방장만 */
  private canSetSpeed(): boolean {
    const st = this.room.state;
    if (st.players.size <= 1) return true;
    const host = st.run?.host || [...st.players.keys()][0];
    return host === this.room.sessionId;
  }

  private setGameSpeed(x: number) {
    if (!(x >= 1 && x <= GAME_SPEED.max)) return;
    if (!this.canSetSpeed()) return showToast("⏩ 여럿이 할 때는 방장만 게임 속도를 바꿀 수 있어요", 2200);
    this.room.send("gameSpeed", { x });
  }

  /** 71단계: 화면 구석 플레이 시간 (이 판을 한 시간 · 1:23:45) */
  private updatePlayTime() {
    // 왼쪽 위 체력 칸 안 (구석 · 다른 칸과 겹치지 않게 그 칸과 함께 움직임)
    const el = document.getElementById("play-time");
    if (!el) return;
    if (!getSettings().showPlayTime) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.textContent = `⏱️ ${formatPlayTime(this.room.state.run?.playSec ?? 0)}`;
  }

  /** 70단계: 게임 속도가 ×1 이 아니면 화면 위에 작은 표시 */
  private updateSpeedBadge() {
    let el = document.getElementById("speed-badge");
    const x = this.gameSpeed();
    if (x <= 1) {
      el?.remove();
      return;
    }
    if (!el) {
      // 낮/밤 시계 옆에 (따로 자리를 차지하지 않게)
      el = document.createElement("span");
      el.id = "speed-badge";
      const at = document.getElementById("phase-time");
      if (at?.parentElement) at.after(el);
      else document.body.append(el);
      this.events.once("shutdown", () => document.getElementById("speed-badge")?.remove());
    }
    el.textContent = `⏩ ×${x}`;
    el.title = `게임 속도 ×${x} (${keyLabel("gameSpeed")} 키로 바꾸기)`;
  }

  /** 68단계: [직업 바꾸기] 단축키 (기본 T) — 버튼이 보일 때만 */
  private trySwapClass() {
    const me = this.localPlayer;
    if (!me || me.picking) return;
    if (!me.cls2) return showToast("보조 직업이 없어요 (다음 판에 직업 고르기에서 정할 수 있어요)");
    if (this.room.state.players.size !== 1 && !me.subKeep) return showToast("직업 바꾸기는 혼자 할 때만 돼요 (혼자 시작해 보조 직업을 고른 사람은 계속)");
    this.room.send("swapClass", {});
  }

  /** 64단계: [직업 바꾸기] 버튼 — 보조 직업이 있고 사람이 혼자인 판에서만 보임 */
  private updateSwapButton() {
    const btn = document.getElementById("btn-swap-class");
    if (!btn) return;
    const me = this.localPlayer;
    const show = !!me && !!me.cls2 && !me.picking && (this.room.state.players.size === 1 || !!me.subKeep) && !this.room.state.gameOver;
    const now = performance.now();
    const channel = !!me?.swapping;
    const left = channel ? Math.max(0, this.swapEndAt - now) : Math.max(0, this.swapReadyAt - now);
    const text = !show ? "" : channel ? (left > 0 ? `${Math.ceil(left / 1000)}` : "…") : left > 0 ? `${Math.ceil(left / 1000)}` : "";
    const other = me?.cls2 ? classOf(me.cls2) : undefined;
    const key = `${show}|${text}|${channel}|${me?.cls}|${me?.cls2}`;
    if (key === this.lastSwapKey) return;
    this.lastSwapKey = key;
    btn.hidden = !show;
    if (!show || !me || !other) return;
    btn.classList.toggle("cooling", !channel && left > 0);
    btn.classList.toggle("swapping", channel);
    const icon = btn.querySelector(".icon");
    if (icon) icon.textContent = other.icon;
    const cd = btn.querySelector(".cd-text");
    if (cd) cd.textContent = text;
    const mine = classOf(me.cls);
    btn.title = `🔁 직업 바꾸기: ${mine.icon} ${mine.name} → ${other.icon} ${other.name} (${me.onSub ? "주" : "보조"} 직업)\n체력 비율은 그대로 · 스킬 쿨타임은 직업마다 따로 · 쿨타임 ${Math.round(CLASS_SWAP.cooldownMs / 1000)}초 · 싸우는 중에는 ${Math.round(CLASS_SWAP.channelMs / 1000)}초 동안 바꿈`;
    btn.dataset.cls2 = me.cls2;
  }

  /** 61단계: 스킬 칸 버튼에 보일 모습 (없는 칸이면 null) */
  private slotView(slot: 1 | 2 | 3): SkillSlotView | null {
    const def = skillInSlot(this.localPlayer?.cls, slot);
    if (!def) return null;
    const now = performance.now();
    const key = keyLabel(SLOT_KEY[slot]);
    if (def.id === "masterpiece_drop") {
      // 48단계 명화 낙하: 다 쓰면 ✖ · 자리 고르는 중이면 켜짐
      return { icon: def.icon, name: def.name, key, left: this.skill4ReadyAt - now, total: this.skill4TotalMs || def.cooldownMs, text: this.skill4Left <= 0 ? "✖" : undefined, on: !!this.mdAim };
    }
    if (def.gauge) {
      // 61단계 채집가 풍요의 손: 쿨타임 대신 채집 게이지 · 쓰는 동안 켜짐
      const on = now < this.bountyUntilLocal;
      const g = Math.min(1, (this.localPlayer?.ultGauge ?? 0) / def.gauge);
      return { icon: def.icon, name: def.name, key, left: 0, total: 1, gauge: on ? 1 : g, on };
    }
    const total = (slot === 1 ? this.skillTotalMs : slot === 2 ? this.skill2TotalMs : this.skill3TotalMs) || def.cooldownMs || 1;
    let left = this.slotReadyAt(slot) - now;
    let text: string | undefined;
    if (def.nightOnce && this.room.state.phase === "night") {
      // 밤마다 1번: 밤에는 그 밤에 썼는지만 봄
      const used = this.skill3NightDay === this.room.state.day;
      left = used ? 1 : 0;
      if (used) text = "🌙";
    }
    if (def.id === "sky_hunt" && this.skyLeftLocal > 0 && now < this.skyUntilLocal) return { icon: def.icon, name: def.name, key, left: 0, total, text: `×${this.skyLeftLocal}`, on: true };
    const on = def.id === "surprise_box" && now < this.boxUntilLocal;
    return { icon: def.icon, name: def.name, key, left: on ? 0 : left, total, text, on };
  }

  /** 61단계: 스킬 이벤트 (사람 · AI 플레이어) — 칸마다 쿨타임 · 효과는 스킬 id 로 · 궁극기는 컷인 */
  private onSkillEvent(e: SkillEvent) {
    const mine = e.id === this.room.sessionId;
    // 48단계: 숨은 화가 명화 낙하 (컷인 · 표적은 masterDrop 이벤트로)
    if (e.slot === 4) {
      // 70단계: 명화 낙하도 궁극기 연출 (떨어질 때까지)
      const d4 = skillById(e.cls ?? this.room.state.players.get(e.id)?.cls, e.skill as SkillId);
      this.startUltFx(e.id, this.realMs(e.dur ?? ultFxMs(d4)), mine);
      if (mine) {
        this.skill4ReadyAt = performance.now() + this.realMs(e.cooldownMs);
        this.skill4TotalMs = this.realMs(e.cooldownMs);
        if (e.left !== undefined) this.skill4Left = e.left;
        gameEvents.emit("skill", { skill: e.skill });
      }
      return;
    }
    const slot = e.slot ?? 1;
    const clsId = e.cls ?? this.room.state.players.get(e.id)?.cls;
    const def = skillById(clsId, e.skill as SkillId) ?? skillInSlot(clsId, slot);
    if (mine) {
      // 70단계: 게임 속도 ×N 이면 실제 시간으로는 1/N
      const cdMs = this.realMs(e.cooldownMs);
      const at = performance.now() + cdMs;
      if (slot === 1) (this.skillReadyAt = at), (this.skillTotalMs = cdMs);
      else if (slot === 2) (this.skill2ReadyAt = at), (this.skill2TotalMs = cdMs);
      else {
        this.skill3ReadyAt = at;
        this.skill3TotalMs = cdMs;
        if (e.night !== undefined) this.skill3NightDay = e.night;
      }
      gameEvents.emit("skill", { skill: e.skill });
    }
    this.skillFx(e, def, mine);
    // 궁극기: 짧은 컷인 (초상화 + 이름) — 내 것 · 가까운 동료 것
    const followUp = e.skill === "sky_hunt" && (e.left ?? 0) < ((def?.shots ?? 3) - 1);
    if (slot === 3 && def && !e.cls && !followUp && (mine || this.hearVolume(e.x, e.y) > 0.25)) this.ultCutIn(e.id, clsId, def, mine);
    // 70단계: 궁극기 큰 연출 (금빛 테두리 · 큰 소리 · 몸 빛 맥박 · 발밑 남은 시간 고리 · "궁극기 끝")
    if (slot === 3 && def && !e.cls && !followUp) this.startUltFx(e.id, this.realMs(e.dur && e.dur > 0 ? e.dur : ultFxMs(def)), mine);
    const color = slot === 3 ? "#ffe9a8" : slot === 2 ? "#ffd08a" : "#9ad0ff";
    const p = this.players.get(e.id);
    if (p && def) this.floatText(p.container.x, p.container.y - 40, `${def.icon} ${def.name}!`, mine, color);
    else if (def) {
      const ai = this.monsters.get(e.id);
      if (ai) this.floatText(ai.x, ai.y - 52, `${def.icon} ${def.name}!`, false, "#c8b8ff");
    }
  }

  /** 스킬마다 화면 효과 (어느 칸이든) */
  private skillFx(e: SkillEvent, def: SkillDef | undefined, mine: boolean) {
    const vol = this.hearVolume(e.x, e.y);
    const pv = this.players.get(e.id);
    switch (e.skill) {
      case "tteok_party":
        this.tteokRain(e.x, e.y, e.r ?? TTEOK_PARTY.radius);
        sfx.tteokParty(vol);
        for (const id of e.ids ?? []) {
          const v = this.players.get(id) ?? this.botViews.get(id);
          if (v) this.effects.burst(v.container.x, v.container.y - 10, { texture: "spark", tint: [0xfff0f6, 0xd8f5c8, 0xffe6a0], count: 8, speed: [30, 90], lifespan: 700, scale: [1, 0] });
        }
        return;
      case "surprise_box":
        if (mine) this.boxUntilLocal = performance.now() + (e.dur ?? SURPRISE_BOX.hideMs);
        sfx.boxHide(vol);
        if (pv) this.effects.burst(pv.container.x, pv.container.y - 6, { texture: "spark", tint: [0xe8c89a, 0xffffff], count: 10, speed: [40, 110], lifespan: 450, scale: [0.9, 0] });
        return;
      case "tea_time":
        this.teaPour(e.x, e.y, e.dur ?? FOX_TEA.pourMs);
        sfx.teaPour(vol);
        return;
    }
    if (e.skill === "thorn_roar") this.roarUntil.set(e.id, performance.now() + (def?.durationMs ?? 5000));
    if (e.skill === "paper_tilt") this.paperTilt(e, mine);
    if (e.skill === "sparkle_wave") {
      this.sparkleWave(e);
      // 43-2단계: 팬이 된 몬스터 하나
      if (e.fan) {
        const fv = this.monsters.get(e.fan);
        if (fv) this.floatText(fv.x, fv.y - 50, `${FOX_FAN.heart} 팬이 됐어요!`, mine, "#ffd6f0");
        sfx.foxFan(this.hearVolume(e.x, e.y));
      }
    }
    this.effects.skill(e.skill, e.x, e.y, e.r ?? def?.radius ?? 0);
    sfx.skill(vol);
    // 61단계 무지개 질주 · 반짝 방패: 받은 동료(봇 포함) 위에 반짝
    if (e.skill === "rainbow_rush" || e.skill === "sparkle_shield") {
      const tint = e.skill === "rainbow_rush" ? [0xffd6f0, 0xfff2b0, 0xc8f0ff, 0xd8f5c8] : [0xc8f0ff, 0xffffff, 0xd8e8ff];
      for (const id of e.ids ?? []) {
        const v = this.players.get(id) ?? this.botViews.get(id);
        if (v) this.effects.burst(v.container.x, v.container.y - 10, { texture: "spark", tint, count: 8, speed: [30, 90], lifespan: 650, scale: [1, 0] });
      }
    }
    // 39단계 보름달 점프: 잠든 몬스터 머리 위에 💤
    if (e.zz) for (let i = 0; i + 1 < e.zz.length; i += 2) this.floatText(e.zz[i], e.zz[i + 1] - 30, "💤", mine, "#c8d8ff");
    // 41단계 차원 발 내려찍기: 고른 자리에 그림자 → 위에서 거대한 발
    if (e.skill === "paw_stomp" && e.tx !== undefined && e.ty !== undefined) {
      this.effects.pawStomp(e.tx, e.ty, def?.radius ?? 110, def?.delayMs ?? 800, mine || this.hearVolume(e.tx, e.ty) > 0.3, (v: boolean) => {
        sfx.pawStomp(this.hearVolume(e.tx!, e.ty!));
        const me = this.localView?.container;
        if (v && me && Math.hypot(me.x - e.tx!, me.y - e.ty!) < 420) this.shake(isSoftScreen() ? 120 : 260, isSoftScreen() ? 0.003 : 0.009);
      });
      sfx.pawFall(this.hearVolume(e.tx ?? e.x, e.ty ?? e.y) * 0.8);
    }
    // 43단계 신사의 품격: 나비넥타이를 고치며 반짝 → 주변 아군(봇 포함) 반짝
    if (e.skill === "gent_grace") this.gentGrace(e);
    // 42단계 그림 소환: 무지개 붓 자국 → 그림 보스
    if (e.skill === "paint_summon") {
      this.painterFx.brush(e.tx ?? e.x, e.ty ?? e.y);
      sfx.brush(this.hearVolume(e.tx ?? e.x, e.ty ?? e.y));
      const name = MONSTERS[e.kind as MonsterKind]?.name;
      if (mine && name) showToast(`🎨 그림 ${name}이(가) ${Math.round((e.dur ?? 30000) / 1000)}초 동안 함께 싸워요`);
    }
    if (mine && e.skill === "whirlwind") this.shake(160, 0.005); // 화면 흔들림 설정을 따름 (61단계 전과 같게)
    // 61단계 회오리 베기 2타 · 연속 명중
    if (e.skill === "whirlwind") {
      const r = def?.radius ?? 95;
      for (let i = 1; i < (def?.hits ?? 1); i++) this.time.delayedCall(180 * i, () => { const v = this.players.get(e.id); if (v) this.effects.skill("whirlwind", v.container.x, v.container.y, r); });
      if (mine && (e.left ?? 0) >= 2 && pv) this.floatText(pv.container.x, pv.container.y - 58, `🌀 연속 ${e.left}`, true, "#c8e8ff");
    }
    // 61단계 거인의 분노 · 가시 함성 질주
    if (e.skill === "giant_rage" && mine) showToast(`💪 거인의 분노: ${Math.round((e.dur ?? 20000) / 1000)}초 동안 최대 체력 +50% · 근접 피해 ×1.5 · 주변 피해`);
    if (e.skill === "thorn_roar" && mine && def?.speedMul) showToast(`🦔 가시 함성: ${Math.round((e.dur ?? 5000) / 1000)}초 동안 받는 피해 -50% · 이동 속도 +30%`);
    // 61단계 채집가: 바람걸음 · 풍요의 손
    if (e.skill === "wind_step") {
      if (pv) this.effects.burst(pv.container.x, pv.container.y + 6, { texture: "spark", tint: [0xd8f5c8, 0xffffff, 0xb8f0d8], count: 10, speed: [30, 100], lifespan: 600, scale: [1, 0] });
      if (mine) showToast(`🍃 바람걸음: ${Math.round((e.dur ?? 5000) / 1000)}초 동안 대시 한 번 더`);
    }
    if (e.skill === "bounty_hands") {
      if (mine) {
        this.bountyUntilLocal = performance.now() + (e.dur ?? 10000);
        showToast(`🌾 풍요의 손: ${Math.round((e.dur ?? 10000) / 1000)}초 동안 채집량 ×3 · 캐는 속도 ×2`);
      }
      if (pv) this.effects.burst(pv.container.x, pv.container.y - 10, { texture: "spark", tint: [0xfff2b0, 0xd8f5c8, 0xffe08a], count: 16, speed: [40, 120], lifespan: 800, scale: [1.2, 0] });
    }
    // 61단계 사냥꾼: 화살비 (조준한 자리에 3초) · 하늘 사냥 (남은 발)
    if (e.skill === "arrow_rain" && e.tx !== undefined && e.ty !== undefined) {
      const tx = e.tx, ty = e.ty, r = e.r ?? def?.radius ?? 110;
      this.effects.skill("sparkle_shield", tx, ty, r);
      const n = Math.max(1, Math.round((e.dur ?? 3000) / 150));
      this.time.addEvent({ delay: 150, repeat: n - 1, callback: () => this.effects.arrowRainDrop(tx, ty, r, isSoftScreen() ? 2 : 3) });
    }
    if (e.skill === "sky_hunt" && mine) {
      this.skyLeftLocal = e.left ?? 0;
      this.skyUntilLocal = performance.now() + (e.dur ?? 0);
      this.skyNextLocal = performance.now() + (def?.everyMs ?? 1000) - 100;
      if ((e.left ?? 0) > 0) showToast(`🦅 R 을 다시 누르면 한 발 더 (${e.left}발 남음)`);
    }
    // 61단계 건축가: 긴급 시공 · 보호막 · 장인의 손길
    if (e.skill === "mass_repair" && mine && (e.left ?? 0) > 0) showToast(`🧰 건물 ${e.left}곳 건설 시간 -20% (${Math.round((e.dur ?? 10000) / 1000)}초)`);
    if (e.skill === "shield_wall" && e.tx !== undefined && e.ty !== undefined) {
      this.effects.skill("sparkle_shield", e.tx, e.ty, e.r ?? def?.radius ?? 120);
      if (mine) showToast(`🔰 건물 ${(e.ids ?? []).length}곳에 보호막 (${Math.round((e.dur ?? 8000) / 1000)}초)`);
    }
    if (e.skill === "master_touch" && e.tx !== undefined && e.ty !== undefined) {
      this.effects.burst(e.tx, e.ty - 20, { texture: "spark", tint: [0xffe08a, 0xfff6d0, 0xffd56a], count: 18, speed: [40, 140], lifespan: 800, scale: [1.2, 0] });
      if (mine) showToast(`🏅 장인의 손길: 이 포탑이 ${Math.round((e.dur ?? 60000) / 1000)}초 동안 일반 몹을 한 방에!`);
    }
  }

  /**
   * 61단계: 궁극기 컷인 — 화면 옆에서 초상화 + 이름이 0.9초 동안 미끄러져 들어왔다 나감.
   * 빨강 없음 · 깜빡임 없음 · "부드러운 화면"이면 움직임 없이 살짝 나타났다 사라짐
   */
  /** 61단계 채집가 풍요의 손: 내가 쓰는 동안 (버튼 켜짐) */
  private bountyUntilLocal = 0;
  /** 61단계 하늘 사냥: 남은 발 · 끝 시각 · 다음 발 시각 */
  private skyLeftLocal = 0;
  private skyUntilLocal = 0;
  private skyNextLocal = 0;

  /** 70단계: 궁극기 쓰는 동안의 몸 빛 · 발밑 고리 (사람마다 하나) */
  /** 70단계: 내 공격 사거리 원 */
  rangeRing?: RangeRing;
  private updateRangeRing() {
    const me = this.localPlayer;
    const v = this.localView?.container;
    if (!me || !v) return;
    if (!this.rangeRing) {
      this.rangeRing = new RangeRing(this);
      this.events.once("shutdown", () => (this.rangeRing = undefined));
    }
    this.rangeRing.update(v.x, v.y, me.cls, this.myPerks().bowRange, me.dead || me.picking);
  }

  private ultFx = new Map<string, { until: number; total: number; glow: Phaser.GameObjects.Image; ring: Phaser.GameObjects.Graphics; tween: Phaser.Tweens.Tween; mine: boolean }>();

  private startUltFx(id: string, ms: number, mine: boolean) {
    const view = this.players.get(id);
    if (!view) return;
    const soft = isSoftScreen();
    if (mine) {
      sfx.ultBurst();
      // 화면 가장자리 금빛 테두리 (잠깐 · 천천히 사라짐)
      document.getElementById("ult-edge")?.remove();
      const edge = document.createElement("div");
      edge.id = "ult-edge";
      if (soft) edge.className = "soft";
      edge.style.setProperty("--ue-ms", `${ULT_FX.edgeMs}ms`);
      document.body.appendChild(edge);
      window.setTimeout(() => edge.remove(), ULT_FX.edgeMs + 100);
    } else sfx.ultBurst(this.hearVolume(view.container.x, view.container.y) * 0.5);
    this.endUltFx(id, false);
    const now = performance.now();
    const glow = this.add.image(view.container.x, view.container.y - 6, "glow").setTint(ULT_FX.color).setBlendMode(Phaser.BlendModes.ADD).setScale(1.3).setAlpha(0.2);
    glow.setDepth(view.container.depth + 1);
    // 맥박: 밝아졌다 어두워짐 한 번 = pulseMs (1초에 2번 이하) · 부드러운 화면이면 더 은은하고 느리게
    const tween = this.tweens.add({ targets: glow, alpha: soft ? 0.32 : 0.5, duration: (soft ? ULT_FX.pulseMs * 1.5 : ULT_FX.pulseMs) / 2, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    const ring = this.add.graphics().setDepth(view.container.depth - 1);
    this.ultFx.set(id, { until: now + ms, total: ms, glow, ring, tween, mine });
  }

  private endUltFx(id: string, done: boolean) {
    const f = this.ultFx.get(id);
    if (!f) return;
    f.tween.stop();
    f.glow.destroy();
    f.ring.destroy();
    this.ultFx.delete(id);
    const view = this.players.get(id);
    if (done && f.mine && view) this.floatText(view.container.x, view.container.y - 30, "궁극기 끝", true, "#fff3c4");
  }

  private updateUltFx() {
    if (!this.ultFx.size) return;
    const now = performance.now();
    for (const [id, f] of this.ultFx) {
      const view = this.players.get(id);
      if (!view || now >= f.until) {
        this.endUltFx(id, !!view);
        continue;
      }
      const c = view.container;
      f.glow.setPosition(c.x, c.y - 6).setDepth(c.depth + 1);
      const left = Math.max(0, (f.until - now) / f.total);
      f.ring.clear().setDepth(c.depth - 1);
      f.ring.lineStyle(5, 0x000000, 0.22).strokeEllipse(c.x, c.y + 14, 46, 18);
      f.ring.lineStyle(3, ULT_FX.color, 0.9);
      f.ring.beginPath();
      // 발밑 납작한 고리: 위에서부터 남은 만큼 (시계 방향으로 줄어듦)
      const steps = Math.max(2, Math.ceil(40 * left));
      for (let i = 0; i <= steps; i++) {
        const a = -Math.PI / 2 + (i / steps) * Math.PI * 2 * left;
        const x = c.x + Math.cos(a) * 23;
        const y = c.y + 14 + Math.sin(a) * 9;
        if (i === 0) f.ring.moveTo(x, y);
        else f.ring.lineTo(x, y);
      }
      f.ring.strokePath();
    }
  }

  /** 70단계 테스트 · 운영자: 지금 궁극기 연출 상태 */
  ultFxInfo() {
    const now = performance.now();
    return [...this.ultFx].map(([id, f]) => ({ id, left: Math.max(0, Math.round(f.until - now)), total: f.total, alpha: f.glow.alpha, tint: f.glow.tintTopLeft, pulseMs: (f.tween as unknown as { data?: { duration: number }[] }).data?.[0]?.duration ?? 0 }));
  }

  private ultCutIn(id: string, cls: string | undefined, def: SkillDef, mine: boolean) {
    const who = this.room.state.players.get(id)?.name ?? "";
    const c = classOf(cls);
    const el = document.createElement("div");
    el.className = `ult-cutin${isSoftScreen() ? " soft" : ""}${mine ? " mine" : ""}`;
    const face = (PORTRAIT_CLASSES as readonly string[]).includes(cls ?? "") ? `<img src="${portraitUrl(cls ?? "")}" alt="">` : `<span class="uc-icon">${c.icon}</span>`;
    el.innerHTML = `<div class="uc-face">${face}</div><div class="uc-text"><small></small><b></b></div>`;
    el.querySelector("small")!.textContent = `${who} · 궁극기`;
    el.querySelector("b")!.textContent = `${def.icon} ${def.name}`;
    document.querySelectorAll(".ult-cutin").forEach((n) => n.remove());
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 1400);
  }



  /** 41단계: 스킬을 쓸 자리까지 거리 (PC 마우스 자리 → 가까운 적 → 없으면 서버가 정함) */
  private skillDist(): number | undefined {
    if (!this.localView) return;
    const me = this.localView.container;
    const pointer = this.input.activePointer;
    if (this.mouseActive && !pointer.wasTouch) {
      pointer.updateWorldPoint(this.cameras.main);
      // 68단계: 하늘 용 머리를 누르면 판정 자리(내 머리 위)까지의 거리
      if (this.skyView?.aimAt(pointer.worldX, pointer.worldY)?.part === "head") {
        const h = this.skyView.headFor(me);
        if (h) return Math.hypot(h.x - me.x, h.y - me.y);
      }
      return Math.hypot(pointer.worldX - me.x, pointer.worldY - me.y);
    }
    const t = this.findMonsterTarget(400);
    return t ? Math.hypot(t.x - me.x, t.y - me.y) : undefined;
  }

  /** 스킬 조준: 마우스 → 가까운 몬스터 → 바라보는 방향 */
  private skillAim(): { x: number; y: number } {
    const pointer = this.input.activePointer;
    let aim = this.mouseActive && !pointer.wasTouch ? this.aimAtPointer(pointer) : undefined;
    if (!aim && this.localView) {
      const me = this.localView.container;
      const target = this.findMonsterTarget(400);
      if (target) {
        const d = Math.hypot(target.x - me.x, target.y - me.y) || 1;
        aim = { x: (target.x - me.x) / d, y: (target.y - me.y) / d };
      } else aim = { x: this.localView.facing.x, y: this.localView.facing.y };
    }
    return aim ?? { x: 0, y: 1 };
  }

  /** 68단계: 기본 공격이 멀리 닿는 직업 (활 · 빔 · 떡 · 지목) */
  private rangedClass(): boolean {
    const lc = classOf(this.localPlayer?.cls);
    return !!(lc.bow || lc.beam || lc.tteok || lc.foxPoint);
  }

  /** 가까운 몬스터 자리 (68단계: 하늘 용 머리는 "내 머리 위" — 서버도 공격한 사람 기준으로 판정) */
  private findMonsterTarget(maxRange?: number): { x: number; y: number } | undefined {
    if (!this.prediction) return;
    // 42단계 숨은 화가: 공격을 못 하니 몬스터를 노리지 않음 (붓은 나무·돌 쪽으로)
    if (classOf(this.localPlayer?.cls).noAttack) return;
    const me = this.prediction.position;
    let best: { x: number; y: number } | undefined;
    let bestDist = Infinity;
    this.monsters.forEach((m, mid) => {
      if (m.isAlly) return; // 우리 편 그림
      const at = this.skyView?.headFor(me, mid) ?? m;
      const d = Math.hypot(at.x - me.x, at.y - me.y);
      const lc = classOf(this.localPlayer?.cls);
      const far = lc.bow?.range ?? lc.tteok?.range ?? (lc.foxPoint ? FOX_POINT.range : undefined); // 39단계: 떡 던지기도 원거리 · 43단계 지목
      const range = maxRange ?? (far ? far : PLAYER_RADIUS + MONSTERS[m.kind].radius + ATTACK_REACH);
      if (d <= range && d < bestDist) {
        bestDist = d;
        best = { x: at.x, y: at.y };
      }
    });
    return best;
  }

  /**
   * 서버와 같은 규칙으로 사거리 안 가장 가까운 자원 (37단계: 그림 크기 판정 · aim 이 있으면 그 방향 앞쪽만).
   * 서버는 여기에 HARVEST_LAG_SLACK 만큼 더 넉넉히 본다.
   */
  private findHarvestTarget(aim?: Vec2): ResourceView | undefined {
    if (!this.prediction) return;
    const me = this.prediction.position;
    let best: ResourceView | undefined;
    let bestGap = Infinity;
    this.room.state.resources.forEach((n: any, id: string) => {
      if (!n.alive) return;
      if (Math.abs(n.x - me.x) > 160 || Math.abs(n.y - me.y) > 160) return;
      const gap = resourceGap(n.kind, n.x, n.y, me.x, me.y);
      if (gap > HARVEST_REACH || gap >= bestGap) return;
      if (aim && gap > HARVEST_TOUCH_GAP) {
        const q = resourceHitPoint(n.kind, n.x, n.y, me.x, me.y);
        const dx = q.x - me.x;
        const dy = q.y - me.y;
        if ((dx * aim.x + dy * aim.y) / (Math.hypot(dx, dy) || 1) < -0.25) return;
      }
      const view = this.resources.get(id);
      if (!view) return;
      bestGap = gap;
      best = view;
    });
    return best;
  }

  /** 37단계: 폰 탭으로 고른 자원 (3초 동안, 아직 살아 있고 닿을 때만) */
  private tapResource?: { id: string; until: number };
  private pickedResource(): ResourceView | undefined {
    const t = this.tapResource;
    if (!t || !this.prediction) return;
    const n = this.room.state.resources.get(t.id);
    if (performance.now() > t.until || !n?.alive) {
      this.tapResource = undefined;
      return;
    }
    const me = this.prediction.position;
    if (resourceGap(n.kind, n.x, n.y, me.x, me.y) > HARVEST_REACH) return;
    return this.resources.get(t.id);
  }

  /** 37단계: 화면 좌표(월드)를 누른 곳에 있는 자원 — 그림보다 넉넉히 (손가락은 마우스보다 굵음) */
  private resourceAtPoint(wx: number, wy: number, extra: number): string | undefined {
    let best: string | undefined;
    let bestGap = Infinity;
    this.room.state.resources.forEach((n: any, id: string) => {
      if (!n.alive || Math.abs(n.x - wx) > 120 || Math.abs(n.y - wy) > 120) return;
      const gap = resourceGap(n.kind, n.x, n.y, wx, wy);
      if (gap <= extra && gap < bestGap) {
        bestGap = gap;
        best = id;
      }
    });
    return best;
  }

  private updateHighlight() {
    const target = this.buildMode || !this.canAct ? undefined : (this.pickedResource() ?? this.findHarvestTarget());
    if (target === this.highlighted) return;
    this.highlighted?.setHighlight(false);
    target?.setHighlight(true);
    this.highlighted = target;
  }

  // ───────────────────────── 밤 ─────────────────────────

  private safeLightGfx?: Phaser.GameObjects.Graphics;
  /** 39단계: 유니콘 능력 보유 직업의 무지개빛 (사람마다 은은한 빛 이미지 하나) */
  private rainbowGlows = new Map<string, Phaser.GameObjects.Image[]>();
  private updateNight(time: number, darkness: number) {
    this.updateRainbowGlows(time, darkness);
    if (darkness <= 0.01) {
      this.safeLightGfx?.clear();
      this.night.update(0, [], time);
      return;
    }
    const lights: Light[] = [];
    // 28단계: 생존 밤 — 능력치가 그대로인 빛(모닥불·조명탑) 범위를 은은한 원으로
    const rings = !this.adv && this.room.state.phase === "night";
    const g = (this.safeLightGfx ??= this.add.graphics().setDepth(3));
    g.clear();
    this.buildings.forEach((b) => {
      const light = BUILDINGS[b.kind]?.light;
      if (light && b.complete) lights.push({ x: b.cx, y: b.cy, radius: light, flicker: true, solid: true });
      if (rings && light && b.complete && DARKNESS.sources.includes(b.kind)) {
        g.lineStyle(2, 0xffd070, 0.35 * Math.min(1, darkness * 1.5));
        g.strokeCircle(b.cx, b.cy, light * DARKNESS.lightMul);
      }
    });
    // 50단계: 제단 영원의 불꽃 (생존 모드만 · 날이 갈수록 넓어짐 · 최종 보스가 나와도 그대로)
    if (!this.adv) {
      const r = altarFlameRadius(this.room.state.day);
      lights.push({ x: ALTAR.x, y: ALTAR.y, radius: r, flicker: true, solid: true });
      if (rings) {
        g.lineStyle(2, 0xffc890, 0.3 * Math.min(1, darkness * 1.5));
        g.strokeCircle(ALTAR.x, ALTAR.y, r * DARKNESS.lightMul);
      }
    }
    // 39단계: 유니콘·아기 달토끼의 무지개빛 — 건물 빛처럼 어둠을 지우고(같은 빛 붓), 생존 밤엔 범위를 무지개색 원으로
    const hue = (time % UNICORN_LIGHT.cycleMs) / UNICORN_LIGHT.cycleMs;
    this.room.state.players.forEach((p: { cls: string; dead: boolean; picking: boolean }, id: string) => {
      const v = this.players.get(id);
      if (!v || p.dead || p.picking || !hasUnicornPowers(p.cls)) return;
      const c = v.container;
      lights.push({ x: c.x, y: c.y, radius: UNICORN_LIGHT.radius, solid: true });
      if (rings) {
        g.lineStyle(2, Phaser.Display.Color.HSVToRGB(hue, 0.5, 1).color, 0.45 * Math.min(1, darkness * 1.5));
        g.strokeCircle(c.x, c.y, UNICORN_LIGHT.radius);
      }
    });
    this.players.forEach((p) => {
      const c = p.container;
      if (!p.isGhost) lights.push({ x: c.x, y: c.y, radius: PLAYER_LIGHT_RADIUS });
      else if (p.isLocal) lights.push({ x: c.x, y: c.y, radius: PLAYER_LIGHT_RADIUS * 0.6 });
    });
    this.night.update(darkness, lights, time);
  }

  /** 39단계: 무지개빛 — 몸 주변을 세 가지 색 빛이 천천히 돌며 섞임 (밤에만, 사람마다 하얀 빛 이미지 3개 재사용) */
  private updateRainbowGlows(time: number, darkness: number) {
    const seen = new Set<string>();
    if (darkness > 0.01) {
      const R = UNICORN_LIGHT.radius;
      const turn = (time % UNICORN_LIGHT.cycleMs) / UNICORN_LIGHT.cycleMs;
      this.room.state.players.forEach((p: { cls: string; dead: boolean; picking: boolean }, id: string) => {
        const v = this.players.get(id);
        if (!v || p.dead || p.picking || !hasUnicornPowers(p.cls)) return;
        seen.add(id);
        let imgs = this.rainbowGlows.get(id);
        if (!imgs) {
          imgs = [0, 1, 2].map(() => this.add.image(0, 0, "light").setDepth(901).setBlendMode(Phaser.BlendModes.SCREEN));
          this.rainbowGlows.set(id, imgs);
        }
        imgs.forEach((img, i) => {
          const a = (turn + i / 3) * Math.PI * 2;
          img.setPosition(v.container.x + Math.cos(a) * R * 0.3, v.container.y - 8 + Math.sin(a) * R * 0.22);
          img.setScale((R * 1.5) / img.width);
          img.setTint(Phaser.Display.Color.HSVToRGB((turn + i / 3) % 1, 0.8, 1).color);
          img.setAlpha(0.13 * Math.min(1, darkness * 1.6)).setVisible(true);
        });
      });
    }
    this.rainbowGlows.forEach((imgs, id) => {
      if (seen.has(id)) return;
      if (!this.players.has(id)) {
        imgs.forEach((i) => i.destroy());
        this.rainbowGlows.delete(id);
      } else imgs.forEach((i) => i.setVisible(false));
    });
  }

  /** 13-B: 유니콘의 반짝이 오라 — 주변에 별가루가 살랑살랑 */
  private nextAuraFx = 0;
  private updateAuras(now: number) {
    if (now < this.nextAuraFx) return;
    this.nextAuraFx = now + 350;
    this.room.state.players.forEach((p: { cls: string; dead: boolean }, id: string) => {
      const aura = classOf(p.cls).aura;
      const v = this.players.get(id);
      if (!aura || p.dead || !v) return;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * aura.radius;
      this.effects.burst(v.container.x + Math.cos(a) * r, v.container.y + Math.sin(a) * r * 0.8, {
        texture: "spark", tint: [0xfff2a8, 0xffc8e8, 0xc8f0ff], count: 1, speed: [4, 14], lifespan: 900, scale: [0.9, 0], gravityY: -18,
      });
    });
  }

  /** 문 위에 플레이어가 있으면 열린 모습 */
  private updateDoors() {
    this.buildings.forEach((b) => {
      if (b.kind !== "door") return;
      let open = false;
      this.players.forEach((p) => {
        const c = p.container;
        if (Math.abs(c.x - b.cx) < TILE_SIZE / 2 + PLAYER_RADIUS && Math.abs(c.y - b.cy) < TILE_SIZE / 2 + PLAYER_RADIUS) open = true;
      });
      b.setOpen(open);
    });
  }

  // ───────────────────────── 건설 ─────────────────────────

  /** 철거 가능하면 null, 아니면 이유 */
  private demolishError(tile: Tile): string | null {
    const b = this.tileBuildings.get(`${tile.tx},${tile.ty}`);
    if (!b) return "철거할 건물이 없어요";
    const me = this.prediction!.position;
    const d = Math.hypot(me.x - (tile.tx + 0.5) * TILE_SIZE, me.y - (tile.ty + 0.5) * TILE_SIZE);
    if (d > BUILD_RANGE) return "너무 멀어요";
    return null;
  }

  /** plain: 게임 화면 글자(캔버스)용 — 자원 이모지 대신 이름 (윈도우에서 최신 이모지가 □ 로 나오지 않게) */
  private raidArrowTimer = 0;
  gearDrops?: GearDropView;
  /** 27단계: 전초기지 지키기 알림 (자주 띄우지 않게) */
  private guardToastAt = -99999;

  private refundText(tile: Tile, plain = false) {
    const b = this.tileBuildings.get(`${tile.tx},${tile.ty}`);
    if (!b) return "";
    const refund = refundFor(b.kind as BuildingKind);
    return (plain ? stockText(refund, "+") : formatStock(refund, "+")) || "환불 없음";
  }

  private tryDemolish(tile: Tile) {
    if (!this.canAct || !this.prediction) return;
    const error = this.demolishError(tile);
    if (error) {
      showToast(error);
      return;
    }
    this.room.send("demolish", { tx: tile.tx, ty: tile.ty });
    this.pendingDemolish = undefined;
  }

  /** 모바일 건설 모드 탭: 빈칸이면 설치 위치 지정, 내 건물이면 두 번 탭해서 철거 */
  private onBuildTap(tile: Tile) {
    const key = `${tile.tx},${tile.ty}`;
    if (!this.tileBuildings.has(key)) {
      this.touchTarget = tile;
      this.pinnedTile = undefined;
      this.pendingDemolish = undefined;
      return;
    }
    this.touchTarget = tile; // 업그레이드 창이 이 건물을 가리키게
    this.pinnedTile = tile;
    const p = this.pendingDemolish;
    if (p && p.tile.tx === tile.tx && p.tile.ty === tile.ty && performance.now() < p.until) {
      this.tryDemolish(tile);
      return;
    }
    const error = this.demolishError(tile);
    if (error) {
      showToast(error);
      return;
    }
    this.pendingDemolish = { tile, until: performance.now() + 3000 };
    showToast(`한 번 더 탭하면 철거 (${this.refundText(tile)})`);
  }

  private setBuildMode(on: boolean) {
    if (on && !this.canAct) return;
    this.buildMode = on;
    this.joystick?.setBuildMode(on);
    this.touchTarget = undefined;
    this.pinnedTile = undefined;
    if (!on) this.moving = undefined;
    this.pendingDemolish = undefined;
    this.controls.setBuildMode(on, this.selectedKind);
    gameEvents.emit("buildMode", { on });
  }

  private selectKind(kind: BuildingKind, fromHotkey = false) {
    this.selectedKind = kind;
    // 58단계: 지을 건물을 집으면 (미리보기를 들면) 고정해 둔 건물 창은 닫음
    this.pinnedTile = undefined;
    this.pinSelected = undefined;
    // 33단계: 단축키로 잡은 건물은 한 번 짓고 손에서 놓음 (Shift 를 누른 채 놓으면 계속)
    this.hotkeyHand = fromHotkey;
    this.controls.closeHotkeyMenu();
    if (!this.buildMode) this.setBuildMode(true);
    this.controls.setSelected(kind);
  }

  /** 미리보기 위치: 마우스 → 터치로 지정한 타일 → 캐릭터 앞 타일 순 */
  private getTargetTile(): Tile | undefined {
    if (!this.prediction || !this.localView) return;
    if (this.mouseActive && this.mouseTile) return this.mouseTile;
    if (this.touchTarget) return this.touchTarget;

    const me = this.prediction.position;
    const f = this.localView.facing;
    return this.worldToTile(me.x + f.x * TILE_SIZE, me.y + f.y * TILE_SIZE);
  }

  private validate(tile: Tile): string | null {
    const state = this.room.state;
    // 19단계 옮기기: 옮기는 건물 자리는 빈 것처럼, 비용 없음
    const mv = this.moving;
    const moveId = mv ? this.tileBuildings.get(`${mv.fromX},${mv.fromY}`)?.id : undefined;
    const kind = mv ? mv.kind : this.selectedKind;
    return validatePlacement(kind, tile.tx, tile.ty, {
      isOccupied: (x, y) => {
        const t = this.tileBuildings.get(`${x},${y}`);
        return !!t && t.id !== moveId;
      },
      players: [...state.players.values()].filter((p: any) => !p.dead),
      builder: this.prediction!.position,
      stock: this.stock(),
      discountLevel: this.myLevels().discount,
      classCostMul: skyBuildMuls(kind, this.localPlayer?.cls ?? "warrior", classOf(this.localPlayer?.cls).buildCostMul, 1, this.myCostMul(), 1).cost,
      completed: this.completedKinds(),
      mapTiles: Math.round(state.mapWidth / TILE_SIZE),
      zoneCheck: this.adv ? (x, y) => this.advZone(x, y) : undefined,
      adventure: !!this.adv,
      hasKind: (k) => [...state.buildings.entries()].some(([id, b]: [string, any]) => b.kind === k && id !== moveId),
      free: mv ? true : this.hasFreeTicket(this.selectedKind),
      builderCls: this.localPlayer?.cls,
      skyActive: this.skyFighting(),
      arena: this.world.arena ?? null,
    });
  }

  /** 19단계 꾸미기 옮기기: 옮길 건물 (건설 모드에서 새 자리를 누르면 옮김) */
  private moving?: { fromX: number; fromY: number; kind: BuildingKind };

  private startMove() {
    const t = this.upgradeTile;
    const target = this.upgradeTarget(t);
    if (!t || !target) return;
    if (target.b.progress < 100) return showToast("다 지은 뒤에 옮길 수 있어요");
    this.moving = { fromX: target.b.tx, fromY: target.b.ty, kind: target.kind };
    showToast(`✥ ${BUILDINGS[target.kind].name}: 옮길 자리를 누르세요 (Esc 취소)`);
  }

  private rotateDecor() {
    const t = this.upgradeTile;
    const target = this.upgradeTarget(t);
    if (!t || !target || BUILDINGS[target.kind].category !== "decor") return;
    this.room.send("rotateBuilding", { tx: target.b.tx, ty: target.b.ty });
  }

  /** 18단계: 꾸미기 설치권이 있는 건물 */
  hasFreeTicket(kind: string): boolean {
    return BUILDINGS[kind as BuildingKind]?.category === "decor" && (this.localPlayer?.bag?.get(FREE_PREFIX + kind) ?? 0) > 0;
  }

  private tryPlace() {
    if (!this.canAct) return;
    const tile = this.getTargetTile();
    if (!tile) return;
    const error = this.validate(tile);
    if (error) {
      showToast(error);
      return;
    }
    if (this.moving) {
      this.room.send("moveBuilding", { fromX: this.moving.fromX, fromY: this.moving.fromY, tx: tile.tx, ty: tile.ty });
      this.moving = undefined;
    } else {
      this.room.send("build", { kind: this.selectedKind, tx: tile.tx, ty: tile.ty });
      if (this.hotkeyHand && !this.shiftHeld()) this.setBuildMode(false);
    }
    this.touchTarget = undefined;
  }

  // ───────── 33단계: 스타크래프트식 건설 단축키 (PC) ─────────
  /** 단축키 메뉴에서 잡은 건물인지 (놓으면 손에서 내려놓음) */
  private hotkeyHand = false;
  private shiftHeld(): boolean {
    return heldCode("ShiftLeft") || heldCode("ShiftRight");
  }

  /** 39단계: 늘 켜진 동작 키 (키 설정) — 대시 · 스킬 · 상호작용 · 메뉴 · 빠른 칸 · 고급 단축키 */
  private onActionKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || isCapturing()) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (document.body.classList.contains("at-title") || !document.getElementById("title")?.hidden) return;
    if (!this.input.keyboard?.enabled || !this.room || !this.scene.isActive()) return;
    // 숫자 1~9: 능력 고르기 · 건설 중엔 지금 분류의 건물 (늘 숫자 그대로)
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit && !e.repeat) {
      const i = Number(digit[1]) - 1;
      if (isPerkPickerOpen()) return pickPerkByIndex(i);
      if (this.buildMode || (i >= 4 && getSettings().advancedKeys)) {
        const kind = this.controls.kindsInCategory[i];
        if (kind) this.selectKind(kind);
        return;
      }
    }
    const id = ACTION_ORDER.find((a) => isKey(e, a));
    if (!id) return;
    // 게임 키는 브라우저 기본 동작(스크롤 · 포커스 이동)을 막음
    if (MOVE_ACTIONS.includes(id) || PREVENT_DEFAULT.has(id)) e.preventDefault();
    if (e.repeat) return;
    const advKeys = getSettings().advancedKeys;
    const quick = QUICK_ACTIONS.indexOf(id);
    if (quick >= 0) {
      if (isPerkPickerOpen() || this.buildMode) return;
      return useQuick(quick);
    }
    switch (id) {
      case "dash":
        // 39단계: Space = 대시 (고급 단축키의 "Space 로 공격"을 켜면 그 키는 공격)
        if (!spaceIsAttack() && !this.buildMode) this.tryDash();
        return;
      case "dash2":
        if (!this.buildMode) this.tryDash();
        return;
      case "menu":
        if (this.buildMode) return this.controls.nextCategory();
        return toggleMenu();
      case "skill": return this.trySlot(1);
      case "skill2": return this.trySlot(2);
      case "ult": return this.trySlot(3);
      case "interact": return this.doInteract();
      case "duelChallenge": return this.tryDuel();
      case "swapClass": return this.trySwapClass();
      case "gameSpeed": return this.setGameSpeed(this.gameSpeed() >= GAME_SPEED.max ? 1 : this.gameSpeed() + 1);
      case "bots":
        if (isBlueprintsOpen()) {
          if (isMenuOpen()) closeMenu();
          else closeBlueprints();
        } else openMenu("bp");
        return;
    }
    if (!advKeys) return;
    switch (id) {
      case "advCook": return this.room.send("cook", { crop: e.shiftKey });
      case "advReady": return this.toggleNightReady();
      case "advForge": return this.tryForge();
      case "advUpgrade": return this.tryUpgrade();
      case "advWarp": return this.adv ? this.openWarp() : this.trySummonFinal();
      case "advGive": return this.tryGiveMeal();
      case "advEmote": return toggleEmotePicker();
      case "advTame": return this.tryTame();
      case "advShop": return this.tryOpenShop();
      case "advBag": return this.toggleBag();
      case "advPotion": return void (this.adv && useItemNow(this.room, "potion_heal"));
      case "advPet": return this.togglePetPanel();
    }
  }

  private onBuildHotkey(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!this.input.keyboard?.enabled) return; // 채팅 입력 중
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (document.body.classList.contains("at-title") || !document.getElementById("title")?.hidden) return;
    if (!this.localPlayer || !this.room) return;
    if (isCapturing()) return;
    // 39단계: 메뉴 여는 키는 키 설정에서 (기본 B · V · N)
    const menuKey = BUILD_MENUS.find((m) => isKey(e, m.action));
    const open = this.controls.hotkeyMenu;
    // 움직이는 키는 메뉴 글자보다 먼저 (키를 바꿔 메뉴 글자와 겹쳐도 움직일 수 있게)
    if (!menuKey && MOVE_ACTIONS.some((id) => isKey(e, id))) return;
    const code = e.code.startsWith("Key") ? e.code.slice(3) : "";
    if (!menuKey && !code) return;
    if (menuKey) {
      e.preventDefault();
      e.stopPropagation();
      if (open === menuKey.id || (!open && this.buildMode && menuKey.id === "basic")) {
        // 같은 키를 한 번 더 = 건설 모드 끄기 (예전 B 동작 그대로)
        this.setBuildMode(false);
        return;
      }
      if (!this.buildMode) this.setBuildMode(true);
      if (!this.buildMode) return; // 죽었거나 못 짓는 때
      this.controls.openHotkeyMenu(menuKey.id);
      return;
    }
    if (!open) return;
    const kind = hotkeyKind(open, code);
    if (!kind || (BUILDINGS[kind].adventureOnly && !this.adv)) return;
    // 54단계: 직업 전용 건물(화가 이젤)은 그 직업만
    const cl = BUILDINGS[kind].classOnly;
    if (cl && this.room.state.players.get(this.room.sessionId)?.cls !== cl) return;
    if (BUILDINGS[kind].skyOnly && !this.skyFighting()) return; // 60단계: 용이 나와 있을 때만
    e.preventDefault();
    e.stopPropagation();
    sfx.click();
    this.selectKind(kind, true);
  }

  // ───────── 29단계: 산 배치도 = 본진 둘레 반투명 유령 건물 ─────────
  private bpGhosts: Phaser.GameObjects.Image[] = [];
  private bpGhostKey = "";
  /** 지금 쓰는 유령 건물 수 (나머지는 풀에서 쉬는 중) */
  private bpGhostActive = 0;
  private bpGhostView = "";

  /** 32단계: 배치도가 200개까지 커져서, 화면 밖 유령 건물은 그리지 않는다 (카메라가 움직일 때만 다시 계산) */
  private cullBlueprintGhosts(force: boolean) {
    const cam = this.cameras.main;
    const v = cam.worldView;
    const key = `${Math.round(v.x)}|${Math.round(v.y)}|${Math.round(v.width)}|${Math.round(v.height)}`;
    if (!force && key === this.bpGhostView) return;
    this.bpGhostView = key;
    const m = TILE_SIZE * 2;
    const x0 = v.x - m, y0 = v.y - m, x1 = v.right + m, y1 = v.bottom + m;
    for (let i = 0; i < this.bpGhostActive; i++) {
      const g = this.bpGhosts[i];
      g.setVisible(g.x >= x0 && g.x <= x1 && g.y >= y0 && g.y <= y1);
    }
  }

  private updateBlueprintGhosts() {
    const t = this.room.state.bots;
    if (!t) return;
    const moving = this.bpPlace?.u;
    const key = `${t.queue}|${t.bx}|${t.by}|${moving ?? ""}`;
    if (key === this.bpGhostKey) return this.cullBlueprintGhosts(false);
    this.bpGhostKey = key;
    let n = 0;
    for (const e of parseQueue(t.queue)) {
      if (e.u === moving) continue; // 36단계: 옮기는 중인 배치도는 따라다니는 유령으로만
      if (e.f && e.g === 0) continue; // 50단계: 다 짓고 멈춘 배치도 (계속 키우기 꺼짐) 는 합쳐서 빈 칸도 유령 없이
      const parts = e.parts;
      parts.forEach((p, i) => {
        const bit = e.d[i];
        if (bit === "1") return;
        const size = BUILDINGS[p.kind].size ?? 1;
        const span = size * TILE_SIZE;
        // 36단계: 놓은 자리 · 돌림
        const pt = placedPartTile(p, size, e.ax ?? t.bx, e.ay ?? t.by, e.r ?? 0);
        const x = pt.tx * TILE_SIZE + span / 2;
        const y = pt.ty * TILE_SIZE + span / 2;
        let img = this.bpGhosts[n];
        if (!img) {
          img = this.add.image(0, 0, "building_default").setDepth(8);
          this.bpGhosts.push(img);
        }
        n++;
        const tex = this.textures.exists(p.kind) ? p.kind : "building_default";
        img.setTexture(tex, 0).setOrigin(0.5).setPosition(x, y).setDisplaySize(span, span).setVisible(true);
        img.setAlpha(e.p ? 0.18 : bit === "2" ? 0.22 : 0.38);
        img.setTint(bit === "2" ? 0xff9a9a : 0xbfe4ff);
      });
    }
    for (let i = n; i < this.bpGhosts.length; i++) this.bpGhosts[i].setVisible(false);
    this.bpGhostActive = n;
    this.cullBlueprintGhosts(true);
  }

  /** 36단계: 몬스터가 많으면 가까운 것만 체력바·정예 꾸밈 (이름표·체력바가 그리기 호출을 크게 늘림) */
  private lodAt = 0;
  private lodOn = false;
  /** 확인용: 지금 체력바·자세히 그리는 수 */
  lodStats = { on: false, bars: 0, detail: 0, hidden: 0 };
  private updateMonsterLod(time: number, onScreen: number) {
    if (time - this.lodAt < MONSTER_LOD.everyMs) return;
    this.lodAt = time;
    const me = this.localView?.container;
    const on = !!me && onScreen > MONSTER_LOD.lodOn;
    if (!on) {
      if (this.lodOn) this.monsters.forEach((m) => m.setDetail(true, true));
      this.lodOn = false;
      this.lodStats = { on: false, bars: 0, detail: 0, hidden: 0 };
      return;
    }
    this.lodOn = true;
    const list: { m: MonsterView; d: number }[] = [];
    this.monsters.forEach((m) => {
      if (!m.onScreen || m.boss) return m.setDetail(true, true);
      list.push({ m, d: (m.x - me!.x) ** 2 + (m.y - me!.y) ** 2 });
    });
    list.sort((a, b) => a.d - b.d);
    let bars = 0;
    let elites = 0;
    let hidden = 0;
    for (const { m } of list) {
      const bar = bars++ < MONSTER_LOD.bars;
      const detail = !m.elite || elites++ < MONSTER_LOD.elites;
      if (!bar || !detail) hidden++;
      m.setDetail(detail, bar);
    }
    this.lodStats = { on: true, bars: Math.min(bars, MONSTER_LOD.bars), detail: Math.min(elites, MONSTER_LOD.elites), hidden };
  }

  // ───────── 36단계: 배치도 자유 배치 (유령 건물 전체가 마우스·손가락을 따라다님) ─────────
  private bpPlace?: BlueprintPlaceRequest & { r: number; tile?: Tile };
  private bpPlaceImgs: Phaser.GameObjects.Image[] = [];
  private bpPlaceKey = "";
  private bpPlaceBar?: HTMLDivElement;

  /** 돌린 모양의 가운데 칸 (기준 칸에서 얼마나 떨어졌나) */
  private bpPlaceCenter(parts: readonly { kind: BuildingKind; dx: number; dy: number }[], r: number) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of parts) {
      const size = BUILDINGS[p.kind].size ?? 1;
      const t = placedPartTile(p, size, 0, 0, r);
      x0 = Math.min(x0, t.tx);
      y0 = Math.min(y0, t.ty);
      x1 = Math.max(x1, t.tx + size - 1);
      y1 = Math.max(y1, t.ty + size - 1);
    }
    if (!Number.isFinite(x0)) return { cx: 0, cy: 0 };
    return { cx: Math.floor((x0 + x1) / 2), cy: Math.floor((y0 + y1) / 2) };
  }

  /** 지금 가리킨 칸 → 기준 칸 (가리킨 칸이 모양 가운데) */
  private bpPlaceAnchor(): { tx: number; ty: number; r: number } | undefined {
    const pl = this.bpPlace;
    if (!pl?.tile) return;
    const c = this.bpPlaceCenter(pl.parts, pl.r);
    return { tx: pl.tile.tx - c.cx, ty: pl.tile.ty - c.cy, r: pl.r };
  }

  /** 놓을 수 없는 칸 (맵 밖 · 제단 · 모험 막힌 땅 · AI 건물 바로 위·옆) — 서버 blueprintSpotBlocked 와 같은 규칙 */
  private bpSpotBlocked(kind: BuildingKind, tx: number, ty: number): boolean {
    const mapTiles = Math.round(this.room.state.mapWidth / TILE_SIZE);
    return blueprintSpotBlocked(kind, tx, ty, mapTiles, (x, y) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.rivalTiles.has(`${x + dx},${y + dy}`)) return "AI";
      return this.adv ? this.advZone(x, y) : null;
    });
  }

  /** 36단계: 모험 건설 구역 (서버와 같은 규칙) — 우리 마을 둘레 밖이라도 AI 마을 땅 안이면 지을 수 있음 */
  private advZone(tx: number, ty: number): string | null {
    const z = this.adv ? this.adv.zoneCheck(tx, ty) : null;
    if (!z || !z.startsWith("마을 건설 구역 밖")) return z;
    const x = (tx + 0.5) * TILE_SIZE, y = (ty + 0.5) * TILE_SIZE;
    let inRival = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.rivals?.forEach((r: any) => {
      const R = (r.territory || RIVAL.territoryTiles) * TILE_SIZE;
      if (!inRival && Math.hypot(r.x - x, r.y - y) < R) inRival = true;
    });
    return inRival ? null : z;
  }

  private startBlueprintPlace(req: BlueprintPlaceRequest) {
    if (this.buildMode) this.setBuildMode(false);
    this.endBlueprintPlace();
    const r = req.at?.r ?? 0;
    let tile: Tile | undefined;
    if (req.at) {
      // 위치 옮기기: 지금 자리에서 시작
      const c = this.bpPlaceCenter(req.parts, r);
      tile = { tx: req.at.tx + c.cx, ty: req.at.ty + c.cy };
    } else if (this.mouseActive && this.mouseTile) tile = this.mouseTile;
    else if (this.prediction) tile = this.worldToTile(this.prediction.position.x, this.prediction.position.y - TILE_SIZE * 4);
    this.bpPlace = { ...req, r, tile };
    this.bpPlaceKey = "";
    this.bpGhostKey = "";
    this.showBlueprintPlaceBar();
  }

  /** 끝내기 (cancel = 취소 알림) */
  private endBlueprintPlace(cancel = false) {
    if (!this.bpPlace) return;
    this.bpPlace = undefined;
    this.bpGhostKey = "";
    for (const img of this.bpPlaceImgs) img.setVisible(false);
    if (this.bpPlaceBar) this.bpPlaceBar.hidden = true;
    if (cancel) showToast("배치도 놓기를 취소했어요");
  }

  private rotateBlueprintPlace() {
    if (!this.bpPlace) return;
    sfx.click();
    this.bpPlace.r = (this.bpPlace.r + 1) % 4;
  }

  private confirmBlueprintPlace() {
    const pl = this.bpPlace;
    const at = this.bpPlaceAnchor();
    if (!pl || !at) return showToast("놓을 곳을 먼저 눌러 주세요");
    let blocked = 0;
    for (const p of pl.parts) {
      const t = placedPartTile(p, BUILDINGS[p.kind].size ?? 1, at.tx, at.ty, at.r);
      if (this.bpSpotBlocked(p.kind, t.tx, t.ty)) blocked++;
    }
    if (blocked >= pl.parts.length) return showToast("여기에는 하나도 지을 수 없어요. 다른 곳을 골라 주세요");
    sfx.click();
    pl.send(at);
    this.endBlueprintPlace();
    showToast(`📐 ${pl.u !== undefined ? "배치도 위치를 옮겼어요" : "배치도를 놓았어요"}${blocked ? ` · 못 짓는 곳 ${blocked}개는 건너뛰어요` : ""}`);
  }

  private onBlueprintPlaceKey(e: KeyboardEvent) {
    if (!this.bpPlace || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (e.code === "KeyR") this.rotateBlueprintPlace();
    else if (e.code === "Enter" || e.code === "NumpadEnter") this.confirmBlueprintPlace();
    else return;
    // 놓는 동안 R · Enter 는 다른 일(밤 준비 · 채팅)을 하지 않음
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  /** 폰·PC 공용 아래쪽 막대: ↻ 돌리기 · ✓ 여기에 놓기 · ✕ 취소 */
  private showBlueprintPlaceBar() {
    let bar = this.bpPlaceBar;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "bp-place-bar";
      bar.innerHTML = `<div class="bpp-head"><b class="bpp-name"></b><small class="bpp-tip"></small></div>
        <div class="bpp-btns"><button type="button" data-bpp="rot">↻ 돌리기 <kbd>R</kbd></button><button type="button" data-bpp="ok">✓ 여기에 놓기</button><button type="button" data-bpp="no">✕ 취소 <kbd>Esc</kbd></button></div>`;
      bar.addEventListener("pointerdown", (e) => e.stopPropagation());
      bar.querySelector('[data-bpp="rot"]')!.addEventListener("click", () => this.rotateBlueprintPlace());
      bar.querySelector('[data-bpp="ok"]')!.addEventListener("click", () => this.confirmBlueprintPlace());
      bar.querySelector('[data-bpp="no"]')!.addEventListener("click", () => this.endBlueprintPlace(true));
      document.body.append(bar);
      this.bpPlaceBar = bar;
    }
    const pl = this.bpPlace!;
    bar.querySelector(".bpp-name")!.textContent = `📐 ${pl.name}${pl.u !== undefined ? " · 위치 옮기기" : ""}`;
    bar.hidden = false;
    // 폰: 위쪽 정보 창 바로 아래 (조이스틱·버튼과 겹치지 않게)
    if (document.body.classList.contains("touch")) {
      // 40단계: 접힌 정보 줄 · 상태 줄 아래 (--hud-bottom 은 layout.ts 가 갱신)
      const hb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hud-bottom")) || 120;
      bar.style.top = `${Math.round(hb + 8)}px`;
    } else bar.style.top = "";
  }

  /** 손가락 탭 (건설 모드 아님): 내 펫 · 밥그릇 · 자원 고르기. 40단계: 떠다니는 조이스틱의 짧은 탭도 여기로 */
  private touchWorldTap(p: Phaser.Input.Pointer) {
    if (this.buildMode) return;
    if (this.myPetAt(p.worldX, p.worldY)) return this.togglePetPanel();
    // 19단계: 밥그릇
    if (this.tryFillBowl(this.worldToTile(p.worldX, p.worldY))) return;
    // 37단계: 자원을 탭하면 (그림보다 넉넉히) 그 자원을 고름 → 닿으면 바로 한 번 캐고, 3초 동안 행동 버튼도 그 자원부터
    const id = this.resourceAtPoint(p.worldX, p.worldY, 22);
    if (!id) return;
    this.tapResource = { id, until: performance.now() + 3000 };
    const picked = this.pickedResource();
    if (picked && this.localView) {
      const me = this.localView.container;
      const q = picked.hitPoint(me.x, me.y);
      const d = Math.hypot(q.x - me.x, q.y - me.y) || 1;
      this.tryAttack({ x: (q.x - me.x) / d, y: (q.y - me.y) / d });
    }
  }

  /** 매 프레임: 따라다니는 유령 건물 (칸이나 돌림이 바뀔 때만 다시 그림) */
  private updateBlueprintPlace() {
    const pl = this.bpPlace;
    if (!pl) return;
    if (this.mouseActive && this.mouseTile) pl.tile = this.mouseTile;
    const at = this.bpPlaceAnchor();
    const key = at ? `${at.tx},${at.ty},${at.r}|${this.rivalTiles.size}` : "";
    if (key === this.bpPlaceKey) return;
    this.bpPlaceKey = key;
    let n = 0;
    let blocked = 0;
    if (at) {
      for (const p of pl.parts) {
        const size = BUILDINGS[p.kind].size ?? 1;
        const span = size * TILE_SIZE;
        const t = placedPartTile(p, size, at.tx, at.ty, at.r);
        const bad = this.bpSpotBlocked(p.kind, t.tx, t.ty);
        if (bad) blocked++;
        let img = this.bpPlaceImgs[n];
        if (!img) {
          img = this.add.image(0, 0, "building_default").setDepth(21);
          this.bpPlaceImgs.push(img);
        }
        n++;
        const tex = this.textures.exists(p.kind) ? p.kind : "building_default";
        img.setTexture(tex, 0).setOrigin(0.5).setPosition(t.tx * TILE_SIZE + span / 2, t.ty * TILE_SIZE + span / 2).setDisplaySize(span, span).setVisible(true);
        // 놓을 수 없는 칸은 회색 (그 건물만 건너뜀)
        img.setAlpha(bad ? 0.45 : 0.62);
        img.setTint(bad ? 0x6e6e6e : 0xc8ffd2);
      }
    }
    for (let i = n; i < this.bpPlaceImgs.length; i++) this.bpPlaceImgs[i].setVisible(false);
    const tip = this.bpPlaceBar?.querySelector(".bpp-tip");
    if (tip) {
      const how = this.mouseActive ? "마우스로 자리를 고르고 클릭해서 놓아요 · 우클릭 취소" : "놓을 곳을 누른 뒤 ✓ 를 눌러요";
      tip.textContent = `${how}${blocked ? ` · 회색 ${blocked}개는 못 지어서 건너뛰어요` : ""}`;
    }
  }

  private createBuildPreview() {
    this.rangeCircle = this.add
      .circle(0, 0, BUILD_RANGE)
      .setStrokeStyle(2, 0xffffff, 0.25)
      .setDepth(4)
      .setVisible(false);
    this.preview = this.add.rectangle(0, 0, TILE_SIZE, TILE_SIZE).setOrigin(0).setDepth(9).setVisible(false);
    this.previewGhost = this.add.image(0, 0, "wood_wall").setAlpha(0.55).setDepth(20).setVisible(false);
    this.previewX = this.add.graphics().setDepth(21).setVisible(false);
    this.previewText = this.add
      .text(0, 0, "", { fontSize: "11px", color: "#ffffff", stroke: "#000000", strokeThickness: 3 })
      .setOrigin(0.5, 0)
      .setDepth(21)
      .setVisible(false);
  }

  private updateBuildPreview() {
    this.updateBuildPreviewInner();
    placeHint(this.preview.visible ? this.previewText.text : "");
    this.updatePreviewTip();
  }

  /** 68단계: 짓기 미리보기 위에 커서를 잠깐 멈추면 그 건물 수치 설명 (움직이면 숨김 · 마우스만) */
  private previewStill = { x: -1, y: -1, at: 0 };
  private updatePreviewTip() {
    const p = this.input.activePointer;
    const on = this.buildMode && this.mouseActive && !this.moving && this.previewGhost.visible && !!this.selectedKind && !this.controls.hotkeyMenu;
    if (!on) return this.controls.hideTipAt();
    const now = performance.now();
    if (Math.hypot(p.x - this.previewStill.x, p.y - this.previewStill.y) > 4) {
      this.previewStill = { x: p.x, y: p.y, at: now };
      return this.controls.hideTipAt();
    }
    if (now - this.previewStill.at < PREVIEW_TIP_MS) return;
    const r = this.game.canvas.getBoundingClientRect();
    const sx = r.left + (p.x / this.scale.width) * r.width;
    const sy = r.top + (p.y / this.scale.height) * r.height;
    this.controls.showTipAt(this.selectedKind, sx, sy - 30);
  }

  private updateBuildPreviewInner() {
    const tile = this.buildMode ? this.getTargetTile() : undefined;
    const visible = !!tile;
    this.preview.setVisible(visible);
    this.previewGhost.setVisible(visible);
    // 55-10단계: 안내 글자는 커서·짓는 자리를 가리지 않게 화면 위쪽 가장자리 한 줄로 (previewText 는 글만 보관)
    this.previewText.setVisible(false);
    this.rangeCircle.setVisible(visible);
    this.previewX.setVisible(false);
    if (!tile || !this.localView) return;

    const x = tile.tx * TILE_SIZE;
    const y = tile.ty * TILE_SIZE;
    this.rangeCircle.setPosition(this.localView.container.x, this.localView.container.y);

    // 건물 위를 가리키면 철거 안내
    const pending = this.pendingDemolish && performance.now() < this.pendingDemolish.until ? this.pendingDemolish.tile : undefined;
    const demolishTile = this.moving ? undefined : pending ?? (this.mouseActive && this.tileBuildings.has(`${tile.tx},${tile.ty}`) ? tile : undefined);
    if (demolishTile) {
      const dx = demolishTile.tx * TILE_SIZE;
      const dy = demolishTile.ty * TILE_SIZE;
      const err = this.demolishError(demolishTile);
      this.previewGhost.setVisible(false);
      // 58단계: 건물 위를 가리키기만 하면 놓을 수 없는 자리(회색 X) — 폰에서 철거를 기다릴 때만 주황
      const col = pending ? 0xff8800 : 0x9a9a9a;
      this.preview.setPosition(dx, dy).setSize(TILE_SIZE, TILE_SIZE).setFillStyle(col, 0.25).setStrokeStyle(2, col, 0.9);
      if (!pending) this.drawPreviewX(dx, dy, TILE_SIZE);
      (window as unknown as { __previewX?: boolean }).__previewX = !pending;
      const up = this.upgradeTarget(demolishTile);
      const canUp = !!up && canUpgrade(up.kind) && (up.b.level || 1) < UPGRADE_MAX_LEVEL;
      const hint = pending ? "한 번 더 탭: 철거" : canUp ? "U: 업그레이드 · 우클릭: 철거" : "우클릭: 철거";
      this.previewText
        .setPosition(dx + TILE_SIZE / 2, dy + TILE_SIZE + 2)
        .setText(err ?? `${hint} (${this.refundText(demolishTile, true)})`);
      return;
    }

    const error = this.validate(tile);
    // 58단계: 짓기 모드에서는 놓을 자리의 가능(초록)/불가(회색 X)만 보여 줌 (빨간색 없음)
    const blockedX = !!error;
    const color = blockedX ? 0x9a9a9a : this.moving ? 0x6cc8ff : 0x5cff5c;
    // 19단계: 옮기는 중이면 그 건물 모양
    const kind = this.moving?.kind ?? this.selectedKind;
    // 18단계: 2x2 건물 (상점)
    const span = (BUILDINGS[kind].size ?? 1) * TILE_SIZE;

    this.preview.setPosition(x, y).setSize(span, span).setFillStyle(color, 0.3).setStrokeStyle(2, color, 0.9);

    const texture = this.textures.exists(kind) ? kind : "building_default";
    this.previewGhost.setScale(1);
    if (kind.startsWith("deco_") && this.textures.exists(kind)) {
      this.previewGhost.setTexture(kind, 0).setOrigin(0.5, 1).setPosition(x + TILE_SIZE / 2, y + TILE_SIZE + 4);
    } else if (kind === "pet_house") {
      this.previewGhost.setTexture(kind).setOrigin(0.5, 1).setPosition(x + span / 2, y + span);
    } else if (kind === "easel" && this.textures.exists("easel_lottery")) {
      this.previewGhost.setTexture("easel_lottery").setOrigin(0.5, 1).setPosition(x + span / 2, y + span + 6).setScale(0.5);
    } else if (this.selectedKind === "shop" && this.textures.exists("shop_building")) {
      this.previewGhost.setTexture("shop_building", 0).setOrigin(0.5, 1).setPosition(x + span / 2, y + span);
    } else if (FLAT_BUILDINGS.has(this.selectedKind)) {
      this.previewGhost.setTexture(texture).setOrigin(0.5).setPosition(x + TILE_SIZE / 2, y + TILE_SIZE / 2);
    } else {
      this.previewGhost.setTexture(texture).setOrigin(0, 1).setPosition(x, y + TILE_SIZE);
    }
    this.previewGhost.setTint(blockedX ? 0x9a9a9a : 0xffffff);
    if (blockedX) this.drawPreviewX(x, y, span);
    (window as unknown as { __previewX?: boolean }).__previewX = blockedX;
    const freeNote = this.moving ? "✥ 여기로 옮기기 (Esc 취소)" : !error && this.hasFreeTicket(this.selectedKind) ? "🎟️ 설치권으로 공짜" : "";
    this.previewText.setPosition(x + span / 2, y + span + 2).setText(error ?? (freeNote || this.clearHint(tile)));
  }

  /** 58단계: 놓을 수 없는 자리 표시 (회색 X) */
  private drawPreviewX(x: number, y: number, span: number) {
    const pad = 5;
    this.previewX.clear().lineStyle(4, 0x8a8a8a, 0.95)
      .lineBetween(x + pad, y + pad, x + span - pad, y + span - pad)
      .lineBetween(x + span - pad, y + pad, x + pad, y + span - pad)
      .setVisible(true);
  }

  /** 그 칸에 지으면 치워지는 자원 안내 (예: "⛏️ 나무 치우고 짓기") */
  private clearHint(tile: Tile): string {
    const near: { x: number; y: number; kind: string; node: any }[] = [];
    this.resourceGrid.query((tile.tx + 0.5) * TILE_SIZE, (tile.ty + 0.5) * TILE_SIZE, TILE_SIZE * 2, (e) => near.push(e));
    const hits = resourcesOnTile(tile.tx, tile.ty, near);
    if (hits.length === 0) return "";
    const names = [...new Set(hits.map((h) => RESOURCES[h.kind as ResourceKind].name))].join("·");
    return hits.some((h) => h.node.alive) ? `⛏️ ${names} 캐고 짓기` : `${names} 자리 치우고 짓기`;
  }

  /** 낮 건너뛰기: 준비 완료 켜기/끄기 (R / 버튼) */
  private toggleNightReady() {
    const s = this.room.state;
    if (!this.canAct || this.localPlayer?.picking) return;
    // 밤: 몬스터를 다 정리했으면 아침 투표 (안 되는 이유는 서버가 알려줌)
    sfx.click();
    this.room.send("nightReady", { ready: !this.localPlayer.nightReady });
  }


  // ───────────────────────── 9단계: 수호자 둥지 / 제단 / 업그레이드 / 일시정지 ─────────────────────────

  private nestMarks: { ground: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; zone: Phaser.GameObjects.Graphics }[] = [];
  private altarCores: Phaser.GameObjects.Image[] = [];
  private altarGlow?: Phaser.GameObjects.Arc;
  /** 업그레이드 창이 가리키는 칸 */
  private upgradeTile?: Tile;
  /** 28단계: G·🔍·클릭으로 연 건물 창은 이 칸에 고정 (마우스를 옮겨도 그대로) */
  private pinnedTile?: Tile;
  /** 28단계: 몬스터가 몰려 그림자를 뺀 상태 */
  private crowdLite = false;

  /** 건물 창이 보여 줄 칸: 고정된 건물(있고 가까우면) → 가리킨 칸 */
  private panelTile(): Tile | undefined {
    const pin = this.pinnedTile;
    if (pin) {
      const t = this.tileBuildings.get(`${pin.tx},${pin.ty}`);
      const v = t ? this.buildings.get(t.id) : undefined;
      const me = this.prediction?.position;
      if (v && me && Math.hypot(v.cx - me.x, v.cy - me.y) <= PIN_KEEP_DIST) return pin;
      // 38단계: 단축키(Tab·부대 번호)나 클릭으로 고른 건물은 멀어도 고른 채로
      if (v && this.pinSelected && this.pinSelected.tx === pin.tx && this.pinSelected.ty === pin.ty) return pin;
      this.pinnedTile = undefined;
    }
    // 58단계: 짓기 모드에서는 커서·앞 칸을 가리키기만 해서는 건물 창을 띄우지 않음 (누르거나 E·탭으로 고른 건물만)
    return undefined;
  }
  private upgradeKey = "";
  /** 50단계: 제단 영원의 불꽃 그림 (생존 모드만, 테스트용) */
  altarFlame?: Phaser.GameObjects.Ellipse;
  private nestWarnKey = "";
  /** 39-3단계: 💫 방어막 효과 (몬스터마다 너무 자주 안 그리게) · 그린 수 (테스트) */
  private zoneFxAt = new Map<string, number>();
  /** 62단계: 수호자 기믹으로 막힌 글 (보스마다 잠깐 한 번) */
  private gimFxAt = new Map<string, number>();
  zoneFxCount = 0;

  /** 둥지 바닥 무늬 + 이름, 가운데 제단 */
  private createLandmarks() {
    NESTS.forEach((n) => {
      const color = Phaser.Display.Color.HexStringToColor(n.color).color;
      const ground = this.add
        .image(n.x, n.y, "nest_ground")
        .setTint(color)
        .setAlpha(0.55)
        .setDepth(1.5)
        .setScale((NEST.aggroRadius * 2) / 256);
      const label = this.add
        .text(n.x, n.y - NEST.aggroRadius - 10, n.name, { fontSize: "20px", fontStyle: "bold", color: n.color, stroke: "#000000", strokeThickness: 5 })
        .setOrigin(0.5)
        .setDepth(2);
      // 39-3단계: 보스 구역 경계 (구역 밖에서는 수호자에게 피해가 들어가지 않음)
      const zone = drawBossZone(this, n.x, n.y, BOSS_ZONE.nestRadius);
      this.nestMarks.push({ ground, label, zone });
    });
    // 제단 (2×2 칸) + 핵 4개 자리
    this.altarGlow = this.add.circle(ALTAR.x, ALTAR.y, 60).setFillStyle(0xb070ff, 0.18).setDepth(2);
    // 50단계: 제단 영원의 불꽃 (생존 모드만) — 천천히 일렁이는 따뜻한 불 (깜빡이지 않음)
    if (this.room.state.mode !== "adventure") {
      const fy = ALTAR.y - 30;
      const halo = this.add.image(ALTAR.x, fy, "glow").setTint(0xffb050).setDisplaySize(90, 90).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45).setDepth(11.5);
      const outer = this.add.ellipse(ALTAR.x, fy, 16, 26, 0xff9a3c, 0.9).setDepth(11.6);
      const inner = this.add.ellipse(ALTAR.x, fy + 3, 8, 15, 0xffe7a0, 1).setDepth(11.7);
      this.tweens.add({ targets: [outer, inner], scaleY: 1.12, scaleX: 0.94, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.tweens.add({ targets: halo, alpha: 0.32, duration: 1600, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.altarFlame = outer;
    }
    this.add.image(ALTAR.x, ALTAR.y + TILE_SIZE, "altar").setOrigin(0.5, 1).setDepth(10 + (ALTAR.y + TILE_SIZE) / 10000);
    const slots = [-21, -7, 7, 21];
    for (let i = 0; i < FINAL.coresNeeded; i++) {
      const c = this.add.image(ALTAR.x + slots[i % slots.length], ALTAR.y - 22, "core").setDepth(11).setTint(0x444444).setAlpha(0.6);
      this.altarCores.push(c);
    }
    this.add
      .text(ALTAR.x, ALTAR.y + TILE_SIZE + 4, "제단", { fontSize: "12px", fontStyle: "bold", color: "#e0c0ff", stroke: "#000000", strokeThickness: 3 })
      .setOrigin(0.5, 0)
      .setDepth(11);
    this.tweens.add({ targets: this.altarGlow, alpha: { from: 0.5, to: 1 }, scale: { from: 0.9, to: 1.1 }, duration: 1200, yoyo: true, repeat: -1 });
  }

  /** 55단계: 제단 체력 막대 (제단 위, 초록 → 노랑 · 빨강은 쓰지 않음) */
  altarBar?: Phaser.GameObjects.Graphics;
  private altarBarText?: Phaser.GameObjects.Text;
  private drawAltarBar() {
    const run = this.room.state.run;
    if (this.room.state.mode === "adventure" || !run || !(run.altarMax > 0)) {
      this.altarBar?.setVisible(false);
      this.altarBarText?.setVisible(false);
      return;
    }
    const W = 84;
    const H = 8;
    const x = ALTAR.x - W / 2;
    const y = ALTAR.y - 66;
    const g = (this.altarBar ??= this.add.graphics().setDepth(12));
    const r = Phaser.Math.Clamp(run.altarHp / run.altarMax, 0, 1);
    const full = Phaser.Display.Color.ValueToColor(ALTAR_HP.barFull);
    const low = Phaser.Display.Color.ValueToColor(ALTAR_HP.barLow);
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(low, full, 100, Math.round(r * 100));
    g.clear().setVisible(true);
    g.fillStyle(0x000000, 0.6).fillRoundedRect(x - 2, y - 2, W + 4, H + 4, 4);
    g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1).fillRoundedRect(x, y, Math.max(2, W * r), H, 3);
    this.altarBarText ??= this.add
      .text(ALTAR.x, y - 3, "", { fontSize: "11px", fontStyle: "bold", color: "#fff6d0", stroke: "#000000", strokeThickness: 3 })
      .setOrigin(0.5, 1)
      .setDepth(12);
    this.altarBarText.setVisible(true).setText(`제단 ${Math.ceil(run.altarHp)} / ${run.altarMax}`);
    this.altarBarText.setY(y - 3 + (this.altarBar?.y ?? 0));
    this.altarBarRatio = r;
  }
  /** 테스트용: 막대 비율 */
  altarBarRatio = 1;
  /** 67단계: 제단 체력 막대가 위 정보창 밑에 숨으면 제단 아래쪽으로 내림 (테스트용: true = 아래) */
  altarBarBelow = false;
  private placeAltarBar() {
    const g = this.altarBar;
    const t = this.altarBarText;
    if (!g || !t || !g.visible) return;
    const tops = topHudRects();
    let dy = 0;
    if (tops.length) {
      const cam = this.cameras.main;
      const v = cam.worldView;
      const cr = this.game.canvas.getBoundingClientRect();
      const sx = cr.width / this.scale.width;
      const sy = cr.height / this.scale.height;
      const toX = (wx: number) => cr.left + (cam.x + (wx - v.x) * cam.zoom) * sx;
      const toY = (wy: number) => cr.top + (cam.y + (wy - v.y) * cam.zoom) * sy;
      const left = toX(ALTAR.x - 50);
      const right = toX(ALTAR.x + 50);
      // 글자(위로 약 16) ~ 막대 아래 끝이 위쪽 상자들과 겹치는지
      const blocked = (d: number) => {
        const top = toY(ALTAR.y - 66 - 16 + d);
        const bot = toY(ALTAR.y - 66 + 10 + d);
        return tops.some((hud) => top < hud.bottom + 2 && bot > hud.top && right > hud.left && left < hud.right);
      };
      // 위: 제단 머리 위 → 제단 발밑 → 그보다 조금 더 아래 (위쪽 알림이 길게 내려와 있을 때)
      dy = [0, 136, 176, 216, 256].find((d) => !blocked(d)) ?? 136;
    }
    this.altarBarBelow = dy > 0;
    if (g.y === dy) return;
    g.setY(dy);
    t.setY(ALTAR.y - 66 - 3 + dy);
  }

  /** 55단계: 제단이 맞는 동안 화면 위쪽 노란 알림 + 제단 쪽 화살표 (깜빡이지 않고 천천히 흐려짐) */
  private altarAlertUntil = 0;
  private updateAltarAlert(time: number) {
    const box = document.getElementById("altar-alert");
    const arrow = document.getElementById("altar-arrow");
    if (!box || !arrow) return;
    const on = time < this.altarAlertUntil && !this.room.state.gameOver;
    box.classList.toggle("show", on);
    if (!on) {
      arrow.classList.remove("show");
      return;
    }
    // 제단이 화면 밖이면 가장자리에 방향 화살표
    const cam = this.cameras.main;
    const v = cam.worldView;
    const inView = ALTAR.x >= v.x && ALTAR.x <= v.right && ALTAR.y >= v.y && ALTAR.y <= v.bottom;
    arrow.classList.toggle("show", !inView);
    if (inView) return;
    const canvas = this.game.canvas.getBoundingClientRect();
    const cx = v.centerX;
    const cy = v.centerY;
    const ang = Math.atan2(ALTAR.y - cy, ALTAR.x - cx);
    const m = 46;
    const hw = canvas.width / 2 - m;
    const hh = canvas.height / 2 - m;
    const k = Math.min(hw / Math.max(0.001, Math.abs(Math.cos(ang))), hh / Math.max(0.001, Math.abs(Math.sin(ang))));
    arrow.style.left = `${canvas.left + canvas.width / 2 + Math.cos(ang) * k}px`;
    arrow.style.top = `${canvas.top + canvas.height / 2 + Math.sin(ang) * k}px`;
    arrow.style.transform = `translate(-50%, -50%) rotate(${ang}rad)`;
  }

  /** 모은 핵만큼 제단 구슬에 불이 켜짐 (둥지 색) */
  private refreshAltar() {
    const n = this.room.state.cores ?? 0;
    this.altarCores.forEach((c, i) => {
      const lit = i < n;
      c.setTint(lit ? Phaser.Display.Color.HexStringToColor(NESTS[i]?.color ?? "#ffffff").color : 0x444444).setAlpha(lit ? 1 : 0.6);
    });
    this.altarGlow?.setFillStyle(n >= FINAL.coresNeeded ? 0xff2fd0 : 0xb070ff, n >= FINAL.coresNeeded ? 0.3 : 0.18);
  }

  /** 쓰러뜨린 둥지는 색이 빠짐 */
  private refreshNests() {
    const down = this.room.state.guardiansDown ?? 0;
    this.nestMarks.forEach((m, i) => {
      const dead = (down & (1 << i)) !== 0;
      m.ground.setAlpha(dead ? 0.18 : 0.55);
      m.zone.setVisible(!dead);
      m.label.setText(dead ? `${NESTS[i].name} (처치)` : NESTS[i].name).setAlpha(dead ? 0.6 : 1);
    });
  }

  /** 살아있는 수호자 둥지 가까이 가면 경고 */
  private updateNestWarning() {
    const el = document.getElementById("nest-warning")!;
    let key = "";
    let text = "";
    if (!this.adv && this.prediction && this.localPlayer && !this.localPlayer.dead && !this.room.state.gameOver) {
      const me = this.prediction.position;
      const down = this.room.state.guardiansDown ?? 0;
      NESTS.forEach((n, i) => {
        if (key || (down & (1 << i)) !== 0) return;
        const d = Math.hypot(me.x - n.x, me.y - n.y);
        if (d > NEST.warnRadius) return;
        const inside = d <= NEST.aggroRadius;
        key = `${i}:${inside}`;
        const name = MONSTERS[n.guardian].name;
        text = inside ? `${n.icon} ${name}의 영역! 극도로 위험해요 — 빠져나가면 쫓아오지 않아요` : `⚠️ ${n.icon} ${n.name} 근처: ${name}가 지키고 있어요 (아주 강함)`;
        el.classList.toggle("inside", inside);
        el.style.setProperty("--nest-color", n.color);
      });
    }
    if (key === this.nestWarnKey) return;
    if (key && !this.nestWarnKey.startsWith(key.split(":")[0] + ":")) {
      if (isSoftScreen()) sfx.ding();
      else sfx.warning(0.6);
    }
    this.nestWarnKey = key;
    el.hidden = !key;
    if (key) el.textContent = text;
  }

  /** 제단 근처면 소환 버튼 */
  private updateAltarButton() {
    const s = this.room.state;
    let near = false;
    if (!this.adv && this.prediction && this.canAct && s.finalState === 0) {
      const me = this.prediction.position;
      near = Math.hypot(me.x - ALTAR.x, me.y - ALTAR.y) <= ALTAR.useRange;
    }
    const cores = s.cores ?? 0;
    this.controls.setAltar(near ? `${cores}/${FINAL.coresNeeded}` : null, cores >= FINAL.coresNeeded);
  }

  /** 17단계: 내 근처의 켜진 순간이동 돌 */
  private warpStone(): { id: string; x: number; y: number } | null {
    if (!this.adv || !this.prediction) return null;
    const me = this.prediction.position;
    let out: { id: string; x: number; y: number } | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.sites?.forEach((s: any, id: string) => {
      if (!out && s.type === "stone" && s.on && Math.hypot(s.x - me.x, s.y - me.y) <= SITE.useDist) out = { id, x: s.x, y: s.y };
    });
    return out;
  }

  /** 17단계: 큰 지도를 열어 켜진 돌 중 목적지 고르기 */
  private openWarp() {
    if (!this.adv || !this.canAct) return;
    const from = this.warpStone();
    if (!from) return showToast("⭐ 켜진 순간이동 돌 가까이에서 쓸 수 있어요");
    const targets: { id: string; x: number; y: number; region: number }[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.sites.forEach((s: any, id: string) => {
      if (s.type === "stone" && s.on && id !== from.id) targets.push({ id, x: s.x, y: s.y, region: s.region });
    });
    if (targets.length === 0) return showToast("⭐ 아직 다른 켜진 돌이 없어요 — 세상 곳곳의 돌을 찾아 만져 보세요");
    this.minimap.pickWarp(targets, (id) => this.room.send("warp", { to: id }));
  }

  private trySummonFinal() {
    if (!this.canAct || !this.prediction) return;
    const s = this.room.state;
    const me = this.prediction.position;
    if (Math.hypot(me.x - ALTAR.x, me.y - ALTAR.y) > ALTAR.useRange) return;
    if (s.finalState !== 0) return showToast("끝판왕이 이미 소환됐어요");
    if ((s.cores ?? 0) < FINAL.coresNeeded) {
      return showToast(`💠 수호자의 핵이 부족해요 (${s.cores ?? 0}/${FINAL.coresNeeded}) — 네 모서리 수호자를 쓰러뜨리세요`);
    }
    this.room.send("summonFinal");
  }

  /** 가리킨 건물 정보 (21단계: 팀 공용) */
  private upgradeTarget(tile: Tile | undefined) {
    if (!tile) return;
    const t = this.tileBuildings.get(`${tile.tx},${tile.ty}`);
    if (!t) return;
    const b = this.room.state.buildings.get(t.id);
    if (!b) return;
    return { b, id: t.id, kind: t.kind as BuildingKind };
  }

  /** 건설 모드에서 건물을 가리키면: 레벨·비용·체력 변화 + 업그레이드/철거 버튼 */
  private updateUpgradePanel() {
    const panel = document.getElementById("upgrade-panel")!;
    const tile = this.buildMode && this.canAct && !this.moving ? this.panelTile() : undefined;
    const target = this.upgradeTarget(tile);
    this.upgradeTile = target ? tile : undefined;
    if (!target) {
      if (!panel.hidden) panel.hidden = true;
      this.upgradeKey = "";
      return;
    }
    const { b, kind } = target;
    const def = BUILDINGS[kind];
    const level = Math.max(b.level || 1, this.upPending.get(target.id)?.level ?? 0);
    const upgradable = canUpgrade(kind);
    const cost = upgradable ? upgradeCost(kind, level) : null;
    const affordable = !!cost && canPay(this.stockAfterPending(), cost);
    // 21단계: 합치기 (창고·화로) — 같은 종류·같은 단계 완성 건물 수
    const mergeable = canMerge(kind);
    let sameCount = 0;
    if (mergeable) {
      this.room.state.buildings.forEach((o: any) => {
        if (o.kind === b.kind && (o.merged || 0) === (b.merged || 0) && o.progress >= 100) sameCount++;
      });
    }
    const key = `${b.kind}:${level}:${b.progress >= 100}:${affordable}:${b.maxHp}:${b.hp}:${tile!.tx},${tile!.ty}:${b.merged}:${sameCount}`;
    panel.hidden = false;
    if (key === this.upgradeKey) return;
    this.upgradeKey = key;
    const info = document.getElementById("upgrade-info")!;
    const btn = document.getElementById("btn-upgrade") as HTMLButtonElement;
    const lines: string[] = [`<b>${def.icon ?? ""} ${def.name}</b> <span class="lv">Lv${level}${level >= UPGRADE_MAX_LEVEL ? " (최고)" : ""}</span>`];
    lines.push(`<small class="help">${BUILDING_HELP[kind]}</small>`);
    // 36단계: 체력 (숫자 + 막대) · 방어력 · 레벨
    const hpFrac = Math.max(0, Math.min(1, (b.hp || 0) / Math.max(1, b.maxHp || 1)));
    const hpCol = hpFrac > 0.6 ? "#6fd36a" : hpFrac > 0.3 ? "#f2c94c" : "#f08a5d";
    lines.push(`<span class="bhp" data-hp="${b.hp}" data-max="${b.maxHp}">❤️ 체력 ${b.hp}/${b.maxHp}<span class="bhp-bar"><span style="width:${Math.round(hpFrac * 100)}%;background:${hpCol}"></span></span></span>`);
    lines.push(`<small class="bstat">🛡️ 방어력 ${buildingArmor(level)} · ⭐ 레벨 ${level}/${upgradable ? UPGRADE_MAX_LEVEL : 1}${b.progress < 100 ? ` · 🔨 짓는 중 ${b.progress}%${(b.fx ?? 0) & 1 ? " (⏳ 차례 기다림 — 내가 짓는 곳은 동시에 1곳, 건축가는 5곳 · 건설 봇이 짓는 곳은 따로)" : ""}` : ""}${(b.fx ?? 0) & 2 ? " · 🔰 보호막" : ""}${(b.fx ?? 0) & 4 ? " · 🏅 장인의 손길" : ""}</small>`);
    if (!upgradable) {
      lines.push(`<small>방어 건물(벽·문·함정·포탑)만 업그레이드할 수 있어요</small>`);
    } else if (cost) {
      const now = levelStats(level);
      const next = levelStats(level + 1);
      const baseHp = Math.round((b.maxHp || 1) / now.hp);
      const parts = [`체력 ${b.maxHp} → ${Math.min(65000, Math.round(baseHp * next.hp))}`];
      if (def.turret || def.trap || def.aura) parts.push(`공격 ×${now.damage} → ×${next.damage}`);
      if (def.turret || def.aura) parts.push(`사거리 ×${now.range} → ×${next.range}`);
      lines.push(`<small>${parts.join(" · ")}</small>`);
      lines.push(`비용: ${stockHtml(cost)}`);
      if (b.progress < 100) lines.push(`<small>다 지은 뒤에 업그레이드할 수 있어요</small>`);
    }
    // 19단계: 꾸미기는 돌리기 · 옮기기
    const decor = def.category === "decor";
    // 28단계: 다 지은 건물은 모두 옮기기 (재료 없이, 체력·레벨 그대로)
    const movable = b.progress >= 100;
    if (decor) lines.push(`<small>↻ 돌리기 · ✥ 옮기기 (다시 짓지 않아요)</small>`);
    else if (movable) lines.push(`<small>✥ 옮기기 (재료 없이, 체력·레벨 그대로)</small>`);
    (document.getElementById("btn-rotate") as HTMLButtonElement).hidden = !decor;
    (document.getElementById("btn-move") as HTMLButtonElement).hidden = !movable;
    const mergeBtn = document.getElementById("btn-merge") as HTMLButtonElement;
    const tier = b.merged || 0;
    if (mergeable) {
      if (tier) lines[0] += ` <span class="merge-tag t${tier}">${MERGE.names[tier - 1]} ×${mergeMul(tier)}</span>`;
      if (tier >= MERGE.maxTier) lines.push(`<small>✨ 최고 단계까지 합쳤어요</small>`);
      else lines.push(`<small>✨ 합치기: 같은 단계 ${def.name} ${sameCount}/${MERGE.count}개 — ${MERGE.count}개를 1칸으로 (효과 ×${mergeMul(tier + 1)})</small>`);
    }
    mergeBtn.hidden = !mergeable || tier >= MERGE.maxTier;
    mergeBtn.disabled = sameCount < MERGE.count || b.progress < 100;
    mergeBtn.innerHTML = `✨ 합치기 (${Math.min(sameCount, MERGE.count)}/${MERGE.count}) <span class="hk-tag">[<b class="hk-l">${keyLabel("merge")}</b>]</span>`;
    info.innerHTML = lines.join("<br>");
    btn.hidden = !upgradable || !cost;
    btn.disabled = !affordable || b.progress < 100;
    // 50단계: 모두 업그레이드 (같은 종류 · 최고 레벨이 아닌 것)
    const allBtn = document.getElementById("btn-upgrade-all") as HTMLButtonElement | null;
    if (allBtn) {
      let n = 0;
      if (upgradable) this.room.state.buildings.forEach((o: any) => o.kind === b.kind && o.progress >= 100 && (o.level || 1) < UPGRADE_MAX_LEVEL && n++);
      allBtn.hidden = !upgradable || n < 2;
      allBtn.textContent = `⏫ 모두 업그레이드 (${def.name} ${n}개)`;
    }
  }

  /** 17단계: 유니콘 주변 은은한 무지개빛 원 + 반짝이 (실제 회복 범위와 같은 크기) */
  private updateUnicornAura(time: number) {
    if (!this.auraGfx) this.auraGfx = this.add.graphics().setDepth(2);
    const g = this.auraGfx;
    g.clear();
    this.room.state.players.forEach((p: any, id: string) => {
      const aura = classOf(p.cls).aura;
      const v = this.players.get(id);
      if (!aura || p.dead || !v) return;
      const r = aura.radius * (1 + perkStats(p.perks).auraRadius);
      const x = v.container.x;
      const y = v.container.y;
      const pulse = 0.85 + Math.sin(time / 400) * 0.15;
      g.fillStyle(0xffd0f0, 0.08 * pulse);
      g.fillCircle(x, y, r);
      const colors = [0xff8ab8, 0xffd28a, 0xfff08a, 0x9aff9a, 0x8ad8ff, 0xc09aff];
      colors.forEach((c, i) => {
        g.lineStyle(2, c, 0.35 * pulse);
        g.strokeCircle(x, y, r - i * 2.2);
      });
      if (time - this.lastAuraGlitter > 160) this.effects.auraGlitter(x, y, r);
    });
    if (time - this.lastAuraGlitter > 160) this.lastAuraGlitter = time;
  }

  /** 21단계: 가리킨 창고·화로 합치기 */
  private tryMerge() {
    if (!this.canAct) return;
    const target = this.upgradeTarget(this.upgradeTile ?? this.getTargetTile());
    if (!target) return showToast("합칠 창고·화로를 가리키세요");
    sfx.click();
    this.room.send("merge", { id: target.id });
  }

  /**
   * 50단계: 부드러운 업그레이드 — 누르면 화면에 바로 레벨을 올려 보여 주고(먼저 보여 주기),
   * 서버가 거절하거나 1.5초 안에 답이 없으면 조용히 되돌림. silent: U 를 누르고 있을 때 (알림 없이 멈춤)
   */
  private upPending = new Map<string, { level: number; at: number; costs: Partial<Stock>[] }>();
  private upHoldFrom = 0;
  private upLastAt = 0;

  /** 50단계: 게임 커서 (지금 모양 — 테스트용) */
  cursorKind: CursorKind | "" = "";
  /** 50단계 테스트용: 커서 그림 주소 */
  cursorImage(kind: CursorKind, size: number) {
    return cursorUrl(kind, size);
  }
  private cursorAt = 0;
  private cursorCssKey = "";
  private updateCursor(time: number) {
    if (time < this.cursorAt) return;
    this.cursorAt = time + 100;
    const kind = this.pickCursor();
    const size = getSettings().cursorSize;
    const key = `${kind}:${size}`;
    this.cursorKind = kind;
    if (key === this.cursorCssKey) return;
    this.cursorCssKey = key;
    this.input.setDefaultCursor(cursorCss(kind, size));
  }

  /** 마우스 아래에 무엇이 있나: 적 → 칼 · 자원 → 곡괭이 · 아군·건물 → 손 · 짓기 모드 → 망치 (못 짓는 곳 X) */
  private pickCursor(): CursorKind {
    const p = this.input.activePointer;
    const x = p.worldX;
    const y = p.worldY;
    const tile = this.worldToTile(x, y);
    const onBuilding = !!tile && this.tileBuildings.has(`${tile.tx},${tile.ty}`);
    if (this.buildMode || this.moving || this.bpPlace) {
      // 58단계: 짓기 모드에서는 놓을 수 있나(망치)/없나(X)만
      if (this.bpPlace) return "hammer";
      return !tile || onBuilding || this.validate(tile) ? "no" : "hammer";
    }
    for (const m of this.monsters.values()) if (Math.hypot(m.x - x, m.y - y) < 26) return "sword";
    for (const r of this.resources.values()) if (r.alive && Math.abs(r.x - x) < 20 && Math.abs(r.y - y) < 20) return "pick";
    if (onBuilding) return "hand";
    for (const v of this.players.values()) if (Math.hypot(v.container.x - x, v.container.y - y) < 20) return "hand";
    for (const v of this.botViews.values()) if (Math.hypot(v.container.x - x, v.container.y - y) < 20) return "hand";
    return "arrow";
  }

  /** 아직 서버 답이 없는 업그레이드 재료를 뺀 창고 */
  private stockAfterPending(): Stock {
    const s = this.stock();
    this.upPending.forEach((p) => {
      for (const c of p.costs) for (const [k, n] of Object.entries(c)) s[k as keyof Stock] -= n ?? 0;
    });
    return s;
  }

  private tryUpgrade(silent = false): boolean {
    const say = (m: string) => {
      if (!silent) showToast(m);
      return false;
    };
    if (!this.canAct || !this.prediction) return false;
    if (!this.buildMode) return say(`건물 가까이에서 ${keyLabel("interact")} 를 누르면 업그레이드 창이 열려요`);
    const tile = this.upgradeTile ?? this.getTargetTile();
    const target = this.upgradeTarget(tile);
    if (!tile || !target) return say("업그레이드할 건물을 가리키세요");
    if (!canUpgrade(target.kind)) return say("방어 건물(벽·문·함정·포탑)만 업그레이드할 수 있어요");
    const pend = this.upPending.get(target.id);
    const level = Math.max(target.b.level || 1, pend?.level ?? 0);
    if (level >= UPGRADE_MAX_LEVEL) return say("이미 최고 레벨이에요");
    if (target.b.progress < 100) return say("다 지은 뒤에 업그레이드할 수 있어요");
    const cost = upgradeCost(target.kind, level)!;
    if (!canPay(this.stockAfterPending(), cost)) return say(`재료가 부족해요 (${formatStock(cost)})`);
    const me = this.prediction.position;
    if (Math.hypot(me.x - (tile.tx + 0.5) * TILE_SIZE, me.y - (tile.ty + 0.5) * TILE_SIZE) > BUILD_RANGE) return say("너무 멀어요");
    this.room.send("upgrade", { tx: tile.tx, ty: tile.ty });
    this.upLastAt = this.time.now;
    // 먼저 보여 주기: 레벨 테두리 · 반짝 · 소리
    const p = pend ?? { level, at: 0, costs: [] };
    p.level = level + 1;
    p.at = this.time.now;
    p.costs.push(cost);
    this.upPending.set(target.id, p);
    const view = this.buildings.get(target.id);
    if (view) {
      view.setLevel(p.level, true);
      this.effects.burst(view.cx, view.cy, { texture: "spark", tint: [0xffd84a, 0xffffff], count: 10, speed: [40, 120], lifespan: 500, scale: [1, 0] });
    }
    sfx.anvil();
    this.upgradeKey = "";
    return true;
  }

  /** 서버가 업그레이드를 받아 줌 → 기다리던 것 하나 빼기 */
  private upConfirmed(id: string, level: number) {
    const p = this.upPending.get(id);
    if (!p) return;
    p.costs.shift();
    if (!p.costs.length || level >= p.level) this.upPending.delete(id);
  }

  /** 거절 · 답 없음 → 조용히 서버 레벨로 되돌림 */
  private upRevert(id?: string) {
    for (const [bid] of [...this.upPending]) {
      if (id && bid !== id) continue;
      this.upPending.delete(bid);
      const b = this.room.state.buildings.get(bid);
      this.buildings.get(bid)?.setLevel(b?.level || 1);
    }
    this.upgradeKey = "";
  }

  /** 매 프레임: U 를 누르고 있으면 계속 · 오래된 먼저 보여 주기는 되돌림 */
  private updateUpgradeHold(time: number) {
    if (this.upPending.size) for (const [id, p] of this.upPending) if (time - p.at > 1500) this.upRevert(id);
    if (!this.upHoldFrom) return;
    if (!heldKey("upgrade") || !this.buildMode) {
      this.upHoldFrom = 0;
      return;
    }
    if (time - this.upHoldFrom > 350 && time - this.upLastAt > 180 && !this.tryUpgrade(true)) this.upHoldFrom = 0;
  }

  /** 50단계: 고른 종류의 건물을 한 번에 1레벨씩 (낮은 레벨부터, 자원이 있는 만큼) */
  private tryUpgradeAll() {
    if (!this.canAct) return;
    const target = this.upgradeTarget(this.upgradeTile ?? this.getTargetTile());
    if (!target || !canUpgrade(target.kind)) return showToast("업그레이드할 건물을 가리키세요");
    sfx.click();
    this.room.send("upgradeAll", { kind: target.kind });
  }

  /** Esc: 열린 창 닫기 → 건설 모드 끄기 → 일시정지 켜기/끄기 */
  private onEscape(e: KeyboardEvent) {
    if (e.key !== "Escape" || e.repeat) return;
    if (document.body.classList.contains("at-title")) return; // 23단계: 타이틀로 나간 뒤
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    // 17단계: 순간이동 목적지 고르기 취소
    if (this.minimap?.isPicking) return this.minimap.cancelPick();
    // 20단계: 큰 메뉴가 열려 있으면 통째로 닫기
    if (isMenuOpen()) return closeMenu();
    if (this.minimap?.isBig) return this.minimap.setBig(false);
    // 18단계: 상점 · 가방 창
    if (isShopOpen()) return closeShop();
    if (isBlueprintsOpen()) return closeBlueprints();
    if (this.bpPlace) return this.endBlueprintPlace(true);
    if (this.mdAim) return this.endMasterAim();
    if (isBagOpen()) return closeBag();
    if (isPetPanelOpen()) return closePetPanel();
    if (this.moving) {
      this.moving = undefined;
      return showToast("옮기기를 취소했어요");
    }
    // 38단계: 고른 봇 풀기 → 내 캐릭터
    if (this.selBot) {
      this.selBot = "";
      return;
    }
    // 15단계: 이모티콘 창 / 도감 창 먼저 닫기
    if (isEmotePickerOpen()) return closeEmotePicker();
    const col = document.getElementById("collection-modal")!;
    if (!col.hidden) {
      col.hidden = true;
      return;
    }
    if (!document.getElementById("settings-modal")!.hidden) return; // 설정 창이 스스로 닫음
    const rebirth = document.getElementById("rebirth-modal")!;
    if (!rebirth.hidden) {
      rebirth.hidden = true;
      return;
    }
    if (!document.getElementById("title")?.hidden) return;
    if (this.buildMode) {
      this.setBuildMode(false);
      return;
    }
    this.togglePause();
  }

  // ───────────────────────── 15단계: 펫 · 이모티콘 · 도감 · 업적 ─────────────────────────

  /** 길들일 수 있는 가까운 밤 손님 (서버와 같은 조건, 버튼 표시용) */
  private tameTarget(): string | undefined {
    if (!this.prediction || !this.canAct) return;
    const s = this.room.state;
    // 회복식이 없어도 가방에 🍪 펫 쿠키가 있으면 길들일 수 있음
    const cookies = this.room.state.players.get(this.room.sessionId)?.bag?.get("pet_cookie") ?? 0;
    if (((s.meal ?? 0) < PET.mealCost && cookies < 1) || (s.pets.has(this.room.sessionId) && !this.adv)) return;
    const me = this.prediction.position;
    let best: string | undefined;
    let bd = Infinity;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    s.monsters.forEach((m: any, id: string) => {
      if (m.elite || m.burrowed || (m.nest ?? -1) >= 0 || !TAME_INTO[m.kind as MonsterKind]) return;
      const r = MONSTERS[m.kind as MonsterKind]?.radius ?? 12;
      const d = Math.hypot(m.x - me.x, m.y - me.y) - r;
      if (d <= PET.tameRange && d < bd) {
        bd = d;
        best = id;
      }
    });
    return best;
  }

  private tryTame() {
    if (!this.canAct) return;
    const id = this.tameTarget();
    if (!id) {
      if (this.room.state.pets.has(this.room.sessionId) && !this.adv) return showToast("펫은 한 사람당 한 마리만 키울 수 있어요");
      const ck = this.room.state.players.get(this.room.sessionId)?.bag?.get("pet_cookie") ?? 0;
      if ((this.room.state.meal ?? 0) < PET.mealCost && ck < 1) return showToast("회복식(메뉴 → 🍳 요리) 또는 🍪 펫 쿠키가 있어야 길들일 수 있어요");
      return showToast("가까이에 길들일 수 있는 밤 손님이 없어요 (보스·정예는 안 돼요)");
    }
    this.room.send("tame", { id });
  }

  /** 내 펫 표시 (왼쪽 아래 작은 배지) */
  private updatePetBadge(kind: string) {
    const el = document.getElementById("pet-badge")!;
    el.hidden = !isPetKind(kind);
    const pet = this.room.state.pets?.get(this.room.sessionId);
    const extra = pet?.happy ? " · 🍪 신났어요! (능력 UP)" : "";
    if (isPetKind(kind) && pet) {
      const lv = pet.lv || 1;
      const hearts = moodHearts(pet.mood);
      el.textContent = `${PETS[kind].icon} ${petDisplayName(kind, lv, pet.name)} Lv${lv} ${"❤️".repeat(hearts)}${"♡".repeat(5 - hearts)} · ${PETS[kind].ability}${extra}`;
    }
  }

  /** 아기 박쥐: 밤에 가장 가까운 몬스터 방향 화살표 (내 펫일 때만) */
  private updateBatArrow() {
    const s = this.room.state;
    const mine = s.pets.get(this.room.sessionId);
    const me = this.localView?.container;
    let target: { x: number; y: number } | undefined;
    if (mine?.kind === "pet_bat" && s.phase === "night" && me && !this.localPlayer?.dead) {
      let bd = PET.bat.range * petStage(mine.lv || 1).power; // 19단계: 자랄수록 멀리
      this.monsters.forEach((m) => {
        const c = { x: m.x, y: m.y };
        const d = Math.hypot(c.x - me.x, c.y - me.y);
        if (d < bd && d > 60) {
          bd = d;
          target = { x: c.x, y: c.y };
        }
      });
    }
    if (!target || !me) {
      this.batArrow?.setVisible(false);
      return;
    }
    if (!this.batArrow) {
      const g = this.add.graphics();
      g.fillStyle(0xc7a6ff, 0.95).fillTriangle(14, 0, -6, -8, -6, 8);
      g.lineStyle(2, 0x3a2050, 0.9).strokeTriangle(14, 0, -6, -8, -6, 8);
      const icon = this.add.text(-18, 0, "🦇", { fontSize: "12px" }).setOrigin(0.5);
      this.batArrow = this.add.container(0, 0, [g, icon]).setDepth(9000);
    }
    const a = Math.atan2(target.y - me.y, target.x - me.x);
    this.batArrow.setVisible(true).setPosition(me.x + Math.cos(a) * 44, me.y - 8 + Math.sin(a) * 44).setRotation(a);
    (this.batArrow.list[1] as Phaser.GameObjects.Text).setRotation(-a);
  }

  /** 도감: 가까이(화면 안) 온 몬스터를 처음 보면 등록 */
  private updateDex(now: number) {
    if (now < this.dexCheckAt || !this.localView) return;
    this.dexCheckAt = now + 400;
    const me = this.localView.container;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.monsters.forEach((m: any) => {
      if (collection.dex.includes(m.kind) || MONSTERS[m.kind as MonsterKind]?.structure) return;
      if (Math.hypot(m.x - me.x, m.y - me.y) > 560) return;
      if (collection.see(m.kind)) showToast(`📖 도감 등록: ${MONSTERS[m.kind as MonsterKind]?.name ?? m.kind}`);
    });
  }

  private togglePause() {
    const s = this.room.state;
    if (s.gameOver) return;
    sfx.click();
    this.room.send("pause", { on: !s.paused });
  }

  /** 수호자/끝판왕 원소 색 (경고 표시용) */
  // ───────────────────────── 기타 ─────────────────────────

  private worldToTile(x: number, y: number): Tile {
    return { tx: Math.floor(x / TILE_SIZE), ty: Math.floor(y / TILE_SIZE) };
  }

  /** 화면 흔들림 (설정에서 끌 수 있음) */
  /** 대규모 습격: 경고(방향 화살표 + 알림) → 시작(흔들림) */
  private seenMonsters = loadSeen();
  /** 처음 보는 몬스터: 이름과 특징 알림 (종류마다 한 번) */
  /** 22단계: AI 마을 건물이 막는 칸 (서버 RivalSystem.solidAt 과 같게) */
  private addRivalTiles(id: string, kind: string, x: number, y: number) {
    if (kind === "rv_trap") return;
    const keys: string[] = [];
    if (kind === "rv_hall") {
      const hx = Math.round(x / TILE_SIZE);
      const hy = Math.round(y / TILE_SIZE);
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) keys.push(`${hx + dx},${hy + dy}`);
    } else keys.push(`${Math.floor(x / TILE_SIZE)},${Math.floor(y / TILE_SIZE)}`);
    for (const k of keys) this.rivalTiles.set(k, kind === "rv_door");
    this.rivalTilesOf.set(id, keys);
  }

  /** 34단계: (x, y) 의 몸(원)이 건물 칸(우리 건물·AI 마을 건물)과 겹치는가 */
  private overlapsBuilding(x: number, y: number): boolean {
    const r = PLAYER_RADIUS * 0.8;
    const tx0 = Math.floor((x - r) / TILE_SIZE);
    const tx1 = Math.floor((x + r) / TILE_SIZE);
    const ty0 = Math.floor((y - r) / TILE_SIZE);
    const ty1 = Math.floor((y + r) / TILE_SIZE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const k = `${tx},${ty}`;
        if (!this.tileBuildings.has(k) && !this.rivalTiles.has(k)) continue;
        if (circleIntersectsTile(x, y, r, tx, ty)) return true;
      }
    }
    return false;
  }

  /** 25단계: AI 요새에 가까이 가면 경고 북소리 + "⚠️ 철벽 요새" (한 번, 멀어지면 다시) */
  private fortWarned = new Set<string>();
  private fortWarnAt = 0;
  private updateFortWarn(time: number) {
    if (time < this.fortWarnAt || !this.prediction) return;
    this.fortWarnAt = time + 500;
    const me = this.prediction.position;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.rivals?.forEach((r: any, key: string) => {
      const d = Math.hypot(me.x - r.x, me.y - r.y) / TILE_SIZE;
      const near = (r.territory || RIVAL.territoryTiles) + FORT_WARN.nearTiles;
      if (this.fortWarned.has(key)) {
        if (d > (r.territory || RIVAL.territoryTiles) + FORT_WARN.resetTiles) this.fortWarned.delete(key);
        return;
      }
      if (r.surrendered || d > near || r.built < 2) return;
      this.fortWarned.add(key);
      const def = RIVALS[key as RivalKey];
      const name = this.adv ? def.name : "AI 팀 마을";
      // 34단계: 부드러운 화면이면 북소리 대신 작은 딩 + 연노랑 알림
      if (isSoftScreen()) sfx.ding();
      else sfx.drum();
      showWarnAnnounce("⚠️ 철벽 요새", `${name} · ${FORT_TIER_NAMES[r.tier] ?? ""} · 포탑 ${r.turrets}개 — 가까이 가면 사방에서 화살이 날아와요!`, "🏰 철벽 요새 근처예요");
    });
    // 26단계: 전초기지 영역에 들어가면 한 번 알림
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.outposts?.forEach((o: any, key: string) => {
      const d = Math.hypot(me.x - o.x, me.y - o.y) / TILE_SIZE;
      const k = `op:${key}`;
      if (this.fortWarned.has(k)) {
        if (d > o.r + FORT_WARN.resetTiles) this.fortWarned.delete(k);
        return;
      }
      if (d > o.r) return;
      this.fortWarned.add(k);
      const def = RIVALS[o.key as RivalKey];
      if (!def) return;
      sfx.drum();
      showToast(`🚩 ${def.icon} ${this.adv ? def.name : "AI 팀 마을"} 전초기지 땅이에요 — 가운데 깃발을 부수면 땅을 되찾아요!`, 4000);
    });
  }

  /** 22단계: 영역 경계 깃발 8개 + 항복했으면 무너진 촌장 집 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private drawRivalDecor(key: string, r: any) {
    this.rivalDecor.get(key)?.forEach((o) => o.destroy());
    const out: Phaser.GameObjects.Image[] = [];
    const rad = (r.territory || RIVAL.territoryTiles) * TILE_SIZE;
    // 25단계: 요새가 크면 깃발도 더 많이
    const nf = r.territory > 13 ? 12 : 8;
    for (let i = 0; i < nf; i++) {
      const a = (i / nf) * Math.PI * 2 + Math.PI / nf;
      const fx = r.x + Math.cos(a) * rad;
      const fy = r.y + Math.sin(a) * rad;
      const f = this.add.image(fx, fy, rivalFlagKey(key)).setOrigin(0.5, 1).setDepth(10 + fy / 10000);
      if (r.surrendered) f.setAlpha(0.45);
      out.push(f);
    }
    if (r.surrendered) out.push(this.add.image(r.x, r.y + TILE_SIZE, rivalHallKey(key, true)).setOrigin(0.5, 1).setDepth(10 + (r.y + TILE_SIZE) / 10000));
    this.rivalDecor.set(key, out);
    this.cullKey = "";
  }

  private introduceMonster(kind: MonsterKind) {
    const def = MONSTERS[kind];
    if (!def?.description || this.seenMonsters.has(kind)) return;
    this.seenMonsters.add(kind);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...this.seenMonsters]));
    } catch {
      /* 저장 안 돼도 괜찮음 */
    }
    // 같은 순간 여러 종류가 나오면 차례로
    const delay = this.introQueue++ * 3000;
    this.time.delayedCall(delay, () => {
      this.introQueue = Math.max(0, this.introQueue - 1);
      showToast(`🆕 ${def.name}: ${def.description}`, 2900);
    });
  }
  private introQueue = 0;

  /** 24단계: AI 팀 색 — 모험은 마을 색, 생존 악몽은 빨강 */
  private rivalTeamColor(team: number): number {
    if (this.room.state.mode !== "adventure") return SURVIVAL_RIVAL.tint;
    const key = RIVAL_KEYS[team - 1];
    return key ? RIVALS[key].tint : 0xffffff;
  }

  private onRaid(e: RaidEvent) {
    const arrow = document.getElementById("raid-arrow")!;
    const dir = compassName(e.dirX, e.dirY);
    // 화면 가장자리에서 습격 방향을 가리키는 빨간 화살표
    arrow.style.setProperty("--raid-angle", `${Math.atan2(e.dirY, e.dirX)}rad`);
    arrow.style.setProperty("--raid-x", `${e.dirX}`);
    arrow.style.setProperty("--raid-y", `${e.dirY}`);
    arrow.hidden = false;
    window.clearTimeout(this.raidArrowTimer);
    if (e.stage === "warning") {
      sfx.warning();
      this.time.delayedCall(450, () => sfx.warning(0.8));
      showAnnounce(`⚠️ 대규모 습격 경고!`, `${Math.ceil(e.inMs / 1000)}초 뒤 ${dir}쪽에서 ${e.count}마리가 한꺼번에 몰려와요!`);
      arrow.classList.remove("started");
      this.raidArrowTimer = window.setTimeout(() => (arrow.hidden = true), e.inMs + 8000);
    } else {
      sfx.bossRoar();
      this.shake(600, 0.007);
      showToast(`💥 대규모 습격! ${dir}쪽에서 몰려와요`);
      arrow.classList.add("started");
      this.raidArrowTimer = window.setTimeout(() => (arrow.hidden = true), 8000);
    }
  }

  // ───────────────────────── 38단계: 스타크래프트식 고르기 · 명령 버튼판 · 카메라 · 부대 ─────────────────────────
  private cmdCard?: CommandCard;
  private selGfx?: Phaser.GameObjects.Graphics;
  /** 고른 봇 id ("" = 없음) */
  private selBot = "";
  /** 단축키·클릭으로 고른 건물 (멀어도 창 유지) */
  private pinSelected?: Tile;
  /** 카메라가 캐릭터를 떠나 다른 곳을 보는 중 (움직이면 돌아옴) */
  private camFree = false;
  private groups = new Map<string, { type: "building"; tx: number; ty: number } | { type: "bot"; id: string }>();
  private groupPress = { key: "", at: 0 };

  /** 지금 고른 것: 봇 → 건물(창이 고정된 건물) → 내 캐릭터 */
  private selection(): CommandContext {
    if (this.selBot && this.botViews.has(this.selBot)) return "bot";
    if (this.buildMode && this.pinnedTile && this.upgradeTile) return "building";
    return "self";
  }

  /** 매 프레임: 고른 것 표시 · 명령 버튼판(39-2단계: 메뉴 화면에선 숨김) · 움직이면 카메라 돌아오기 */
  private updateSelection() {
    if (this.selBot && !this.botViews.has(this.selBot)) this.selBot = "";
    if (this.camFree && (this.lastInput.x !== 0 || this.lastInput.y !== 0)) this.camSelf(true);
    const ctx = this.selection();
    const g = this.selGfx;
    g?.clear();
    let title = "";
    const off: string[] = [];
    if (ctx === "bot") {
      const v = this.botViews.get(this.selBot)!;
      const c = v.container;
      g?.lineStyle(2, 0x8dff8d, 0.9).strokeEllipse(c.x, c.y + 12, 34, 14);
      title = this.room.state.bots?.list?.get(this.selBot)?.name ?? "";
    } else if (ctx === "building") {
      const t = this.upgradeTarget(this.upgradeTile);
      if (t) {
        const def = BUILDINGS[t.kind];
        title = `${def.icon ?? ""} ${def.name}`;
        const bv = this.buildings.get(t.id);
        if (bv && g) {
          const w = (def.size ?? 1) * TILE_SIZE;
          const h = w;
          g.lineStyle(2, 0x8dff8d, 0.9).strokeRect(bv.cx - w / 2 - 2, bv.cy - h / 2 - 2, w + 4, h + 4);
        }
        if (!canUpgrade(t.kind)) off.push("upgrade");
        if (t.b.progress < 100 || (t.b.hp ?? 0) >= (t.b.maxHp ?? 0)) off.push("repair");
        if (t.b.progress < 100) off.push("move");
        if (!canMerge(t.kind)) off.push("merge");
        if (def.category !== "decor") off.push("rotate");
      }
    } else {
      const me = this.room.state.players.get(this.room.sessionId);
      title = me?.name ?? "";
      if (!classOf(me?.cls).skill2) off.push("skill2");
      if (!classOf(me?.cls).ult) off.push("ult");
    }
    const me = this.room.state.players.get(this.room.sessionId);
    this.cmdCard?.set(ctx, title, off, (!this.canAct && ctx === "self" && !this.localPlayer) || !!me?.picking || this.room.state.gameOver || menuScreenOpen());
  }

  /** 명령 버튼판 버튼 · 단축키가 하는 일 */
  private runCommand(id: string) {
    switch (id) {
      case "skill": return this.trySlot(1);
      case "skill2": return this.trySlot(2);
      case "ult": return this.trySlot(3);
      case "interact": return this.doInteract();
      case "dash": return this.tryDash();
      case "bots": return isBlueprintsOpen() ? closeBlueprints() : openMenu("bp");
      case "buildBasic":
      case "buildDefense":
      case "buildSpecial": {
        const m = BUILD_MENUS.find((x) => x.id === { buildBasic: "basic", buildDefense: "advanced", buildSpecial: "special" }[id]);
        if (!m) return;
        if (!this.buildMode) this.setBuildMode(true);
        if (this.buildMode) this.controls.openHotkeyMenu(m.id);
        return;
      }
      case "menu": return toggleMenu();
      case "gameMenu": return toggleMenu();
      case "chat": return void document.getElementById("btn-chat")?.click();
      case "camSelf": return this.camSelf();
      case "perf": return updateSettings({ perfHud: !getSettings().perfHud });
      case "photo": return setPhotoMode(!isPhotoMode());
      case "screenshot": return savePng(this.game);
      case "upgrade":
        this.upHoldFrom = this.time.now; // 50단계: 누르고 있으면 계속
        return void this.tryUpgrade();
      case "repair": return this.tryRepair();
      case "move": return this.startMove();
      case "merge": return this.tryMerge();
      case "demolish": {
        const t = this.upgradeTile;
        if (t) this.tryDemolish(t);
        return;
      }
      case "rotate": return this.rotateDecor();
      case "nextSame": return this.selectNextSame();
      case "cancel": return this.clearSelection();
      case "camBot": {
        const v = this.botViews.get(this.selBot);
        if (v) this.lookAt(v.container.x, v.container.y);
        return;
      }
    }
  }

  private clearSelection() {
    this.selBot = "";
    this.pinSelected = undefined;
    this.pinnedTile = undefined;
    if (this.buildMode) this.setBuildMode(false);
  }

  /** 건물 고르기 (멀어도 창 유지) */
  private selectBuilding(tx: number, ty: number) {
    this.selBot = "";
    this.inspectBuilding(tx, ty);
    this.pinSelected = { tx, ty };
  }

  private selectBot(id: string) {
    if (this.buildMode) this.setBuildMode(false);
    this.pinnedTile = undefined;
    this.pinSelected = undefined;
    this.selBot = id;
  }

  /** PC 클릭: 봇 · 건물을 누르면 고르기 (근처에 몬스터가 있으면 공격이 먼저) */
  private trySelectAt(x: number, y: number): boolean {
    if (document.body.classList.contains("touch")) return false;
    let monsterNear = false;
    this.monsters.forEach((m) => {
      if (!monsterNear && Math.hypot(m.x - x, m.y - y) < 120) monsterNear = true;
    });
    if (monsterNear) return false;
    let best = "";
    let bd = 20;
    this.botViews.forEach((v, id) => {
      const d = Math.hypot(v.container.x - x, v.container.y - (y + 4));
      if (d < bd) {
        bd = d;
        best = id;
      }
    });
    if (best) {
      sfx.click();
      this.selectBot(best);
      return true;
    }
    const tile = this.worldToTile(x, y);
    const t = this.tileBuildings.get(`${tile.tx},${tile.ty}`);
    if (!t || !this.room.state.buildings.get(t.id)) return false;
    sfx.click();
    this.selectBuilding(tile.tx, tile.ty);
    return true;
  }

  /** Tab (건물을 골랐을 때): 같은 종류 건물 사이를 차례로 */
  private selectNextSame() {
    const cur = this.upgradeTarget(this.upgradeTile);
    if (!cur) return;
    const list: { id: string; tx: number; ty: number }[] = [];
    this.room.state.buildings.forEach((b: { kind: string; tx: number; ty: number }, id: string) => {
      if (b.kind === cur.kind) list.push({ id, tx: b.tx, ty: b.ty });
    });
    list.sort((a, b) => a.ty - b.ty || a.tx - b.tx);
    const i = list.findIndex((b) => b.id === cur.id);
    const next = list[(i + 1) % list.length];
    if (!next) return;
    this.selectBuilding(next.tx, next.ty);
    const bv = this.buildings.get(next.id);
    if (bv) this.lookAt(bv.cx, bv.cy);
    showToast(`🔁 ${BUILDINGS[cur.kind].name} ${list.indexOf(next) + 1}/${list.length}`, 1200);
  }

  /** 카메라를 그 자리로 (캐릭터를 움직이면 돌아옴) */
  private lookAt(x: number, y: number) {
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(x, y, 220, "Sine.easeOut", true);
    this.camFree = true;
  }

  /** F2: 내 캐릭터로 카메라 */
  private camSelf(quiet = false) {
    const v = this.localView;
    if (!v) return;
    const cam = this.cameras.main;
    this.camFree = false;
    cam.startFollow(v.container, true, quiet ? 0.2 : 1, quiet ? 0.2 : 1);
    if (!quiet) this.time.delayedCall(60, () => !this.camFree && cam.startFollow(v.container, true, 0.2, 0.2));
  }

  /** R: 고른 건물 수리 (목재로) */
  private tryRepair() {
    const t = this.upgradeTile;
    if (!t || !this.canAct) return;
    sfx.click();
    this.room.send("repairBld", { tx: t.tx, ty: t.ty });
  }

  /** 스타크래프트식 키: F2 · F10 · Ctrl+숫자 · 숫자 · 고른 것의 명령 글자 */
  private onCommandKey(e: KeyboardEvent) {
    if (e.repeat || e.metaKey || e.altKey) return;
    if (document.body.classList.contains("at-title") || !document.getElementById("title")?.hidden) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (!this.input.keyboard?.enabled || !this.localPlayer || !this.room) return;
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (isCapturing()) return;
    if (isKey(e, "camSelf")) {
      stop();
      return this.camSelf();
    }
    if (isKey(e, "gameMenu")) {
      stop();
      return toggleMenu();
    }
    const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
    if (digit) {
      if (e.ctrlKey) {
        stop();
        const ctx = this.selection();
        if (ctx === "bot") this.groups.set(digit, { type: "bot", id: this.selBot });
        else if (ctx === "building" && this.upgradeTile) this.groups.set(digit, { type: "building", tx: this.upgradeTile.tx, ty: this.upgradeTile.ty });
        else return showToast("부대로 정할 건물이나 봇을 먼저 고르세요 (클릭)", 1600);
        sfx.click();
        return showToast(`🎖️ 부대 ${digit} 지정`, 1200);
      }
      if (isPerkPickerOpen()) return;
      const gr = this.groups.get(digit);
      if (!gr) return;
      if (gr.type === "bot" && !this.botViews.has(gr.id)) {
        this.groups.delete(digit);
        return;
      }
      if (gr.type === "building" && !this.tileBuildings.has(`${gr.tx},${gr.ty}`)) {
        this.groups.delete(digit);
        return;
      }
      stop();
      const now = performance.now();
      const twice = this.groupPress.key === digit && now - this.groupPress.at < GROUP_DOUBLE_MS;
      this.groupPress = { key: digit, at: twice ? 0 : now };
      if (gr.type === "bot") {
        this.selectBot(gr.id);
        const v = this.botViews.get(gr.id)!;
        if (twice) this.lookAt(v.container.x, v.container.y);
      } else {
        this.selectBuilding(gr.tx, gr.ty);
        if (twice) this.lookAt((gr.tx + 0.5) * TILE_SIZE, (gr.ty + 0.5) * TILE_SIZE);
      }
      return;
    }
    if (e.ctrlKey) return;
    const ctx = this.selection();
    if (ctx === "self" || this.controls.hotkeyMenu) return;
    // 39단계: 고른 것의 명령 (키 설정의 건물·봇 동작) — 봇 창·취소는 늘 켜진 키 그대로
    const cmd = COMMAND_CARD[ctx].find((c) => c && c.id !== "bots" && c.id !== "cancel" && c.id !== "camSelf" && isKey(e, c.id));
    if (!cmd) return;
    stop();
    this.runCommand(cmd.id);
  }

  private shake(durationMs: number, intensity: number) {
    if (!getSettings().shake) return;
    this.cameras.main.shake(durationMs, intensity);
  }

  /** 내 캐릭터에서 먼 소리는 작게 (0~1) */
  private hearVolume(x: number, y: number) {
    const me = this.localView?.container;
    if (!me) return 1;
    const d = Math.hypot(x - me.x, y - me.y);
    return Math.max(0, Math.min(1, 1 - (d - HEAR_FULL) / HEAR_FADE));
  }

  /** 44단계: 이 펫을 내 화면에서 숨길지 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private whelpHidden(owner: string): boolean {
    let hid = owner === this.room.sessionId && !!savedMyPetHidden();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.pets.forEach((pet: any) => pet.owner === owner && pet.hidden && (hid = true));
    return hid || (owner !== this.room.sessionId && getSettings().hideOtherPets);
  }

  private petHiddenFor(pet: any): boolean {
    return !!pet.hidden || (pet.owner !== this.room.sessionId && getSettings().hideOtherPets);
  }

  private applyPetHidden() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.pets.forEach((pet: any, key: string) => this.pets.get(key)?.setHidden(this.petHiddenFor(pet)));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.room.state.players.forEach((p: any, id: string) => p.starGift && this.players.get(id)?.setStarGift(p.starGift, this.whelpHidden(id)));
  }

  /**
   * 44단계 배경음: 직업 선택 · 끝남(엔딩) = 자장가 · 보스 체력바가 보이면 보스전 · 모험 모드 = 들판 · 생존 = 낮/밤.
   * 일시정지면 조용히. 보스가 쓰러지면 체력바가 사라지니 원래 곡으로 돌아감.
   */
  private musicCheckAt = 0;
  private updateMusic() {
    const s = this.room.state;
    const me = s.players.get(this.room.sessionId);
    const boss = !(document.getElementById("boss-bar")?.hidden ?? true);
    const mood: Mood = s.paused
      ? "off"
      : duelStore.active
        ? "boss"
        : s.gameOver || !me || me.picking
        ? "title"
        : boss
          ? "boss"
          : s.mode === "adventure"
            ? "adventure"
            : s.phase === "night"
              ? "night"
              : "day";
    music.setMood(mood);
  }

  /** 데미지 숫자: 튀어오르며 커졌다 작아짐 (13-A: 풀링된 비트맵 글자, 화면 밖이면 건너뜀) */
  private damageNumber(x: number, y: number, amount: number | string, color: string, big: boolean) {
    if (!this.effects.inView(x, y, 40)) return;
    this.dmgNumbers.show(x, y, String(amount), color, big, big, this.time.now);
  }

  /** 떠 있는 글자 수 (너무 많으면 남의 글자는 건너뜀) */
  private floatCount = 0;

  private floatText(x: number, y: number, text: string, mine: boolean, color?: string): Phaser.GameObjects.Text | undefined {
    if (!this.effects.inView(x, y, 60)) return;
    if (!mine && this.floatCount >= 12) return;
    if (this.floatCount >= 30) return;
    this.floatCount++;
    // 51단계: 글자 오브젝트는 돌려 씀 (만들고 지울 때마다 캔버스·GPU 그림을 새로 만들던 것 줄이기)
    const t =
      this.floatPool.pop()?.setActive(true).setVisible(true).setAlpha(1).setPosition(x, y) ??
      this.add.text(x, y, "", { fontStyle: "bold", stroke: "#000000", strokeThickness: 3 }).setOrigin(0.5).setDepth(960); // 밤에도 보이게 어둠 위
    t.name = String(++this.floatGen);
    t.setFontSize(mine ? 15 : 12).setColor(color ?? (mine ? "#ffe066" : "#ffffff")).setText(text);
    this.tweens.add({
      targets: t,
      y: y - 28,
      alpha: 0,
      duration: 800,
      ease: "Cubic.Out",
      onComplete: () => this.releaseFloat(t),
    });
    return t;
  }

  /** 51단계: 떠오르는 글자 돌려놓기 (풀이 차면 지움) */
  private floatPool: Phaser.GameObjects.Text[] = [];
  private floatGen = 0;
  private releaseFloat(t: Phaser.GameObjects.Text) {
    if (!t.active) return;
    this.floatCount--;
    this.tweens.killTweensOf(t);
    t.setActive(false).setVisible(false);
    if (this.floatPool.length < 30) this.floatPool.push(t);
    else t.destroy();
  }

  private createMap(mapWidth: number, mapHeight: number) {
    const cols = Math.ceil(mapWidth / TILE_SIZE);
    const rows = Math.ceil(mapHeight / TILE_SIZE);
    const rnd = new Phaser.Math.RandomDataGenerator(["map"]);

    const data: number[][] = [];
    for (let r = 0; r < rows; r++) {
      const row: number[] = [];
      for (let c = 0; c < cols; c++) {
        const roll = rnd.frac();
        // 49단계: 풀 8종 (0·4·5 수수한 풀 · 1·6 풀포기 · 2·7 꽃 · 3 토끼풀)
        const alt = Math.floor(roll * 1000) % 3;
        row.push(Math.min(GRASS_VARIANTS - 1, roll < 0.7 ? [0, 4, 5][alt] : roll < 0.88 ? [1, 6, 1][alt] : roll < 0.97 ? [2, 7, 2][alt] : 3));
      }
      data.push(row);
    }

    // 49단계: 풀 그림은 2배(64px)로 그려 0.5배로 깖
    const hd = TILE_SIZE / HD_FIELD_SCALE;
    const map = this.make.tilemap({ data, tileWidth: hd, tileHeight: hd });
    const tileset = map.addTilesetImage("grass", extrudedTileset(this, "grass", hd, hd, true), hd, hd, EXTRUDE_MARGIN, EXTRUDE_SPACING)!;
    map.createLayer(0, tileset, 0, 0)!.setScale(HD_FIELD_SCALE).setDepth(0);
    // 28단계: 확대·축소나 카메라 소수점 위치에서 타일 사이가 벌어져도 어두운 배경(검은 선) 대신 풀색이 보이게
    // (맵 크기 사각형 밑판은 그리기가 무거워서, 카메라 바탕색으로 — 거의 공짜)
    this.cameras.main.setBackgroundColor(0xa5d977);

    this.add.rectangle(0, 0, mapWidth, mapHeight).setOrigin(0).setStrokeStyle(4, 0x2d5a27).setDepth(1);
  }
}

/** 28단계: 화면 안 몬스터가 이만큼 넘으면 몬스터 그림자를 뺌 (이만큼 아래로 내려오면 다시) */
const CROWD = { liteOn: 60, liteOff: 45 };
/**
 * 36단계: 화면 안 몬스터가 많을 때(lodOn 넘게) 가까운 것만 자세히 그림 (0.25초마다 고름)
 * - 체력바: 내 캐릭터에서 가까운 bars 마리만 · 정예 후광·특성 이름표: 가까운 elites 마리만
 */
const MONSTER_LOD = { lodOn: 24, bars: 20, elites: 4, everyMs: 250 };

/** 28단계: 고정한 건물 창은 이만큼 멀어지면 풀림 (px) */
const PIN_KEEP_DIST = TILE_SIZE * 6;
/** 39단계: 키 설정 동작 묶음 */
const MOVE_ACTIONS = ["up", "down", "left", "right"];
const QUICK_ACTIONS = ["quick1", "quick2", "quick3", "quick4"];
const ACTION_ORDER = [...MOVE_ACTIONS, "dash", "dash2", "skill", "skill2", "ult", "interact", "duelChallenge", "bots", "swapClass", "gameSpeed", "menu", ...QUICK_ACTIONS,
  "advCook", "advReady", "advForge", "advUpgrade", "advWarp", "advGive", "advEmote", "advTame", "advShop", "advBag", "advPotion", "advPet"];
const PREVENT_DEFAULT = new Set(["dash", "dash2", "menu", "skill", "skill2", "ult"]);
/** 61단계: 칸 번호 → 서버에 보내는 이름 */
const SLOT_MSG = { 1: "skill", 2: "skill2", 3: "ult" } as const;
const SLOT_KEY = { 1: "skill", 2: "skill2", 3: "ult" } as const;

function round2(v: number) {
  return Math.round(v * 100) / 100;
}

/** 방향 벡터 → "북동" 같은 8방위 이름 (화면 위쪽이 북) */
function compassName(dx: number, dy: number): string {
  const names = ["동", "남동", "남", "남서", "서", "북서", "북", "북동"];
  const a = Math.atan2(dy, dx);
  const i = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return names[i];
}

/** 39-2단계: 직업 선택 · 타이틀 같은 메뉴 화면이 떠 있는가 (명령 버튼판은 게임 화면에서만) */
const MENU_SCREENS = ["class-modal", "title", "pause-overlay", "settings-modal", "rebirth-modal", "perk-modal", "collection-modal", "village-modal", "key-settings", "hidden-reveal"];
function menuScreenOpen(): boolean {
  for (const id of MENU_SCREENS) {
    const el = document.getElementById(id);
    if (el && !el.hidden && el.getClientRects().length > 0) return true;
  }
  return false;
}
