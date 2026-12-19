import { prof } from "./Prof";
import { MapSchema } from "@colyseus/schema";
import {
  BLUEPRINTS,
  placedPartTile,
  BOT_ROLES,
  BOTS,
  BOT_PASS_ROLES,
  BUILDINGS,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  RESOURCE_TYPES,
  TICK_DT,
  TILE_SIZE,
  botDamage,
  botLevel,
  botMaxHp,
  botRolesFor,
  botUpgradeLabel,
  BOT_NO_CLEAR,
  botUpgradeRank,
  guardBotDamageTaken,
  canMerge,
  canUpgrade,
  isBlueprintId,
  isBotDefense,
  isBotRole,
  MERGE,
  pickBotRoles,
  botPlan,
  personalBotName,
  UPGRADE_MAX_LEVEL,
  upgradeCost,
  BLUEPRINT_QUEUE_MAX,
  type BlueprintId,
  type BotRole,
  type BuildingKind,
  type ResourceType,
} from "../../../shared/src/constants";
import { CollisionWorld, findFreeSpot, isStuck, moveStep } from "../../../shared/src/movement";
import { Bot, GameState } from "../rooms/schema";
import { FlowField } from "./FlowField";
import { encodeCustom, validateCustom, type CustomBlueprint, type CustomMode } from "../../../shared/src/data/customBlueprints";
import { FOX_BUTLER, FOX_COMMAND } from "../../../shared/src/data/gentfox";

/** 배치도 한 장 (대기열) */
export interface BlueprintJob {
  /** 대기열 안 번호 (순서 바꾸기·취소용) */
  u: number;
  /** 추천 배치도 id · 30단계: 내 배치도는 "custom" (+ c) */
  id: BlueprintId | "custom";
  /** 30단계: 내 배치도 (검사한 것) */
  c?: CustomBlueprint;
  /** 멈춤 */
  p: boolean;
  /** 여러 번 막혀서 건너뛴 부분 (번호) */
  sk: number[];
  /** 36단계: 놓은 자리 (기준 칸, 없으면 본진 칸) · 돌림 (0~3, 시계 방향 90°씩) */
  ax?: number;
  ay?: number;
  r?: number;
  /** 50단계: 계속 키우기 (false 면 한 번 다 지은 뒤 멈춤, 없으면 켜짐) · 한 번 다 지었나 · 이 배치도 칸에서 합친 횟수 */
  g?: boolean;
  f?: boolean;
  mc?: number;
}

/** 50단계: 합쳐서 빈 자리 (배치도 밖) — 건축봇이 기본 단계로 다시 지음 */
export interface RebuildSlot {
  kind: BuildingKind;
  tx: number;
  ty: number;
  /** 이 시각부터 지음 (짓기↔합치기 간격) · 막힌 횟수 */
  at: number;
  n?: number;
}

/** 36단계: 배치도를 놓을 자리 */
export interface BlueprintAt {
  tx: number;
  ty: number;
  r: number;
}

/** 화면에서 온 자리 값 검사 (맵 크기는 mapTiles) */
export function parseBlueprintAt(raw: unknown, mapTiles: number): BlueprintAt | undefined {
  const a = raw as { tx?: unknown; ty?: unknown; r?: unknown } | null;
  if (!a || typeof a !== "object") return undefined;
  const tx = Number(a.tx);
  const ty = Number(a.ty);
  if (!Number.isInteger(tx) || !Number.isInteger(ty) || tx < -8 || ty < -8 || tx > mapTiles + 8 || ty > mapTiles + 8) return undefined;
  const r = Number(a.r);
  return { tx, ty, r: Number.isInteger(r) ? ((r % 4) + 4) % 4 : 0 };
}

/** 저장 형식 */
export interface BotSave {
  queue: BlueprintJob[];
  pref: string;
  nextU: number;
  /** 29-2단계: 도착했는가 · 고른 역할 · 설정 */
  unlocked?: boolean;
  roles?: string;
  allowUp?: boolean;
  allowMerge?: boolean;
  reserve?: number;
  allowClear?: boolean;
  /** 50단계: 자동 합치기 · 빈자리 다시 짓기 */
  autoMerge?: boolean;
  rebuild?: RebuildSlot[];
  bots: { role: BotRole; x: number; y: number; hp: number; dead: boolean; respawnAt: number; carry?: Partial<Record<ResourceType, number>> }[];
}

/** 29-2단계: 건축봇이 살피는 건물 하나 */
export interface CareInfo {
  id: string;
  kind: string;
  category: string;
  name: string;
  x: number;
  y: number;
  /** 건물 한 변 (칸) */
  size: number;
  hp: number;
  maxHp: number;
  level: number;
  merged: number;
  locked: boolean;
  /** 마지막으로 맞은 시각 (0 = 없음) */
  hitAt: number;
}

export type BuildResult = { ok: true } | { wait: Partial<Record<ResourceType, number>> } | { blocked: string };

/** GameRoom 이 봇에게 주는 기능 */
export interface BotContext {
  state: GameState;
  world: CollisionWorld;
  now(): number;
  mapPx(): number;
  /** 본진 (px) */
  base(): { x: number; y: number };
  /** 밤인가 */
  night(): boolean;
  /** 생존 밤 규칙: 빛 안인가 (모험·낮이면 항상 true) */
  isLit(x: number, y: number): boolean;
  /** 가장 가까운 움직이는 적 (AI 마을 건물 제외) */
  /** attack: 공격할 대상 찾기 (39-3단계: 구역 보스는 사람이 구역 안에서 싸울 때만) */
  nearestEnemy(x: number, y: number, range: number, attack?: boolean): { id: string; x: number; y: number; r: number; dist: number } | null;
  /** 36단계 화살봇: 범위 안 적 (pri: 2 = 건물 부수기·원거리, 1 = 보통) */
  enemiesNear(x: number, y: number, range: number): { id: string; x: number; y: number; r: number; dist: number; pri: number }[];
  /** 36단계: 본진에서 몬스터가 주로 오는 쪽 (단위 벡터, 모르면 null) */
  threatDir(): { x: number; y: number } | null;
  hitMonster(id: string, damage: number, by: string, kx: number, ky: number): void;
  /** 채집할 자원: (cx, cy) 에서 range 안, (x, y) 에서 가까운 것. prefer 가 있으면 그 자원 먼저 */
  findNode(x: number, y: number, cx: number, cy: number, range: number, prefer: ResourceType | "", ok: (x: number, y: number) => boolean, skip: Set<string>, full?: ReadonlySet<ResourceType>): { id: string; x: number; y: number; r: number; gives: ResourceType } | null;
  /** 53단계: 이 자원 노드가 아직 있나 (고른 것을 다시 쓰려고) */
  nodeAlive(id: string): boolean;
  /** 봇이 자원을 한 번 캠 → 들고 다닐 양 (창고에는 아직) */
  hitNode(id: string, by: string): { gives: ResourceType; amount: number } | null;
  /** 창고에 넣기 → 실제로 들어간 양 */
  deposit(res: ResourceType, amount: number): number;
  /** 창고 위치 (가장 가까운 창고, 없으면 본진) */
  dropSpot(x: number, y: number): { x: number; y: number };
  stock(): Record<ResourceType, number>;
  /** 그 칸에 있는 건물 종류 */
  buildingAt(tx: number, ty: number): string | undefined;
  /** 50단계: 그 칸 건물의 합친 단계 (없으면 -1) */
  mergedAt(tx: number, ty: number): number;
  /** 봇이 짓기 (재료는 팀 창고에서) */
  tryBuild(kind: BuildingKind, tx: number, ty: number, bot: { x: number; y: number }): BuildResult;
  /** 고칠 건물 (본진 근처, 다 지은 것 중 체력이 낮은 것) */
  repair(id: string, amount: number, woodCost: number): boolean;
  /** 29-2단계: 본진 근처 다 지은 건물들 */
  care(range: number): CareInfo[];
  /** 업그레이드 (재료는 팀 창고에서, 성공하면 true) */
  upgrade(id: string): boolean;
  /** 합치기 (잠근 건물은 빼고, 성공하면 true) */
  merge(id: string): boolean;
  /** 사람들이 산 봇 수의 합 */
  ownedTotal(): number;
  /** 38단계: 방에 있는 유니콘과 각자 산 봇 수 (개인 봇) */
  unicorns(): { id: string; name: string; n: number }[];
  /** 43-2단계: 방에 있는 여우신사 (집사 봇 주인 · 지휘 반경 중심, dead 면 지휘 없음) */
  foxes?(): { id: string; name: string; x: number; y: number; dead: boolean }[];
  /** 봇이 도착할 때가 됐나 */
  /** 생존 모드 낮: 밤까지 남은 시간 (ms), 아니면 Infinity */
  nightIn(): number;
  /** 30단계: 그 자리(건물 크기만큼)를 막고 있는 자원·건물 */
  blockers(kind: BuildingKind, tx: number, ty: number): {
    nodes: { id: string; x: number; y: number; name: string }[];
    blds: { id: string; kind: string; category: string; name: string; tx: number; ty: number; x: number; y: number; locked: boolean; merged: number; inUse: boolean }[];
  };
  /** 30단계: 봇이 철거 (재료 100% 돌려받음) */
  demolish(id: string): boolean;
  /** 36단계: 이 자리는 치워도 못 짓는 곳인가 (맵 밖·막힌 땅·제단·AI 건물 옆) */
  placeBlocked(kind: BuildingKind, tx: number, ty: number): boolean;
  /** 살아 있는 사람들 */
  humans(): { id: string; x: number; y: number; cls: string; lv: number }[];
  float(x: number, y: number, text: string, color: string): void;
  broadcast(type: string, msg: unknown): void;
}

interface Runtime {
  role: BotRole;
  /** 내부 좌표 (실수) */
  x: number;
  y: number;
  thinkAt: number;
  actAt: number;
  respawnAt: number;
  regenFrac: number;
  /** 가는 곳 (없으면 멈춤) */
  goal?: { x: number; y: number; near: number };
  /** 호위봇이 따라다니는 사람 */
  follow?: string;
  /** 길찾기 경유 칸 */
  step?: { x: number; y: number };
  pathKey?: string;
  pathAt: number;
  /** 46단계: 봇마다 자기 길찾기 창 (예전엔 하나를 같이 써서 봇이 여럿이면 매번 다시 계산) */
  pf?: FlowField;
  pfKey?: string;
  pfOx?: number;
  pfOy?: number;
  pfGoal?: string;
  stuckPathAt?: number;
  /** 도망 끝나는 시각 */
  fleeUntil: number;
  fleeFrom?: { x: number; y: number };
  /** 채집봇: 들고 있는 것 · 지금 캐는 자원 · 못 가는 자원 */
  carry: Partial<Record<ResourceType, number>>;
  node?: string;
  /** 53단계: 고른 자원 (창고 수가 바뀌거나 없어질 때만 다시 고름) · 꽉 찬 자원 목록 열쇠 · 모든 자원이 꽉 참 · 짐 먼저 넣으러 가기 */
  pick?: { id: string; x: number; y: number; r: number; gives: ResourceType };
  fullKey?: string;
  allFull?: boolean;
  dropFirst?: boolean;
  prevFull?: ReadonlySet<ResourceType>;
  skipNodes: Set<string>;
  skipAt: number;
  /** 막힘 감지 */
  lastX: number;
  lastY: number;
  stuckMs: number;
  /** 37단계: 채집봇이 1.5초 넘게 건물에 막혀 건물 통과 중 · 통과하면서 건물 안에 들어간 적 있음 · 켠 시각 */
  ghost?: boolean;
  ghostIn?: boolean;
  ghostAt?: number;
  /** 건축봇: 지금 하는 일 (업그레이드·합치기·수리 대상) */
  job?: { kind: "up" | "merge" | "fix"; id: string };
  /** 30단계: 철거할 건물 · 철거해도 되는 시각 (말풍선을 먼저 보여 줌) */
  clearId?: string;
  clearAt?: number;
  /** 43-2단계 떡방아 잔치: 빨라짐 끝 시각 · 배율 */
  fastUntil?: number;
  fastMul?: number;
}

/** 봇 길찾기: 맵 일부(창)만 계산하는 플로우 필드 (기존 FlowField 재사용) */
const WIN = 80;
/** 53단계: 채집봇이 캐는 자원 (꽉 참 검사) · 모두 꽉 찼을 때 머리 위 표시 (빨간색 아님 — 말풍선 기본 색) */
const GATHER_RES: ResourceType[] = ["wood", "stone", "ore", "copper_ore", "gold_ore", "crystal_ore"];
const BOTS_FULL_SAY = "📦 창고 꽉 참";

export class BotSystem {
  private rt = new Map<string, Runtime>();
  private queue: BlueprintJob[] = [];
  private nextU = 1;
  /** 부분마다 다시 시도할 시각 · 막힌 횟수 (키: u:부분) */
  private retryAt = new Map<string, number>();
  private blockedCount = new Map<string, number>();
  /** 50단계: 합쳐서 빈 자리 (배치도 밖) */
  private rebuild: RebuildSlot[] = [];
  /** 건축봇이 기다리는 자원 (채집봇이 먼저 캠) */
  private waitRes: ResourceType | "" = "";
  /** 58단계: 건축봇 일 예약 (열쇠 → 맡은 봇 · 자리 · 마지막 진척 시각 · 그때 거리) · 봇 → 열쇠 · 풀린 예약 다시 안 고르기 */
  private claims = new Map<string, { bot: string; x: number; y: number; prog: number; dist: number; label: string }>();
  private claimOf = new Map<string, string>();
  private claimSkip = new Map<string, number>();
  private nextBotId = 1;
  private queueKey = "";
  private lastRolesKey = "";
  /** 디버그: 봇 끄기 (옛 테스트가 자원 수를 정확히 셀 때) */
  enabled = true;
  /** 43단계 여우신사 "신사의 품격": 봇마다 끝나는 시각 · 받는 피해 배율 · 공격 속도 + */
  private graceOf = new Map<string, { until: number; takenMul: number; aspd: number }>();
  /** 43-2단계 여우신사 "지휘": 지금 지휘 반경 안에 있는 봇 */
  private commanded = new Set<string>();
  /** 43-2단계 티타임: 봇마다 무적 끝 시각 · 떡방아 잔치: 빨라짐 끝 시각 */
  private teaOf = new Map<string, number>();

  /** 43-2단계: 지휘받는 봇이면 공격력 배율 */
  private cmdDmg(id: string) {
    return this.commanded.has(id) ? FOX_COMMAND.dmgMul : 1;
  }

  /** 43-2단계: 지휘 반영한 최대 체력 */
  private maxHpOf(id: string, lv: number, role: BotRole) {
    const base = botMaxHp(lv, role);
    return this.commanded.has(id) ? Math.round(base * FOX_COMMAND.hpMul) : base;
  }

  /** 43-2단계 떡방아 잔치: 반경 안 봇 체력 회복 + 잠깐 빨라짐 → 받은 봇 id */
  healNear(x: number, y: number, r: number, pct: number, ms: number, mul: number): string[] {
    const out: string[] = [];
    const until = this.ctx.now() + ms;
    this.list.forEach((b, id) => {
      if (b.dead || Math.hypot(b.x - x, b.y - y) > r) return;
      b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * pct));
      const r0 = this.rt.get(id);
      if (r0) {
        r0.fastUntil = until;
        r0.fastMul = mul;
      }
      out.push(id);
    });
    return out;
  }

  /** 43-2단계 티타임: 반경 안 봇 무적(until 까지) + 체력 회복 → 받은 봇 id */
  teaNear(x: number, y: number, r: number, pct: number, until: number): string[] {
    const out: string[] = [];
    this.list.forEach((b, id) => {
      if (b.dead || Math.hypot(b.x - x, b.y - y) > r) return;
      b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * pct));
      this.teaOf.set(id, until);
      out.push(id);
    });
    return out;
  }

  /** 43-2단계: 지휘받는 봇 · 무적인 봇 (테스트 · 화면) */
  commandInfo() {
    const now = this.ctx.now();
    return { commanded: [...this.commanded], tea: [...this.teaOf].filter(([, u]) => now < u).map(([id]) => id) };
  }

  /** 43단계: 신사의 품격 (봇도 받음) */
  grace(id: string, until: number, takenMul: number, aspd: number) {
    this.graceOf.set(id, { until, takenMul, aspd });
  }

  /** 43단계: 지금 받는 신사의 품격 (없으면 undefined) */
  graceNow(id: string) {
    const g = this.graceOf.get(id);
    if (!g) return undefined;
    if (this.ctx.now() >= g.until) {
      this.graceOf.delete(id);
      return undefined;
    }
    return g;
  }

  /** 34단계: 건축봇은 건물(우리 건물·AI 마을 건물 모두)을 통과 — 나무·돌·맵 가장자리는 그대로 막힘 */
  private passWorld: CollisionWorld;

  constructor(private ctx: BotContext) {
    const w = ctx.world;
    this.passWorld = {
      isSolidTile: () => false,
      forEachObstacleNear: (x, y, range, cb) => w.forEachObstacleNear(x, y, range, cb),
      get mapPx() {
        return w.mapPx;
      },
    };
  }

  get list(): MapSchema<Bot> {
    return this.ctx.state.bots.list;
  }

  /** 몬스터가 노리는 대상으로 (id 는 "bot:" 으로 시작) */
  targets(): { id: string; p: { x: number; y: number } }[] {
    const out: { id: string; p: { x: number; y: number } }[] = [];
    this.list.forEach((b, id) => {
      if (!b.dead) out.push({ id, p: b });
    });
    return out;
  }

  isBot(id: string) {
    return id.startsWith("bot:");
  }

  // ───────────────────────── 팀 (수 · 역할) ─────────────────────────

  /** 사람 수·직업이 바뀌면 봇 수·역할 맞추기 (매 판단마다 불러도 됨) */
  syncTeam() {
    if (!this.enabled) {
      if (this.list.size) {
        this.list.clear();
        this.rt.clear();
      }
      return;
    }
    const t = this.ctx.state.bots;
    const humans: string[] = [];
    this.ctx.state.players.forEach((p) => humans.push(p.cls || ""));
    // 아무도 없으면 그대로 (이어하기: 첫 사람이 들어오기 전에 저장된 봇을 지우지 않게)
    if (humans.length === 0) return;
    // 29-2단계: 팀 봇 수 = min(산 봇 수의 합, 4 - 사람 수) · 도착 전이거나 환생 끄고 시작한 방이면 0
    const owned = this.ctx.state.noRebirth ? 0 : Math.min(255, this.ctx.ownedTotal());
    if (t.owned !== owned) t.owned = owned;
    const on = t.unlocked && !this.ctx.state.noRebirth;
    // 38단계: 🦄 유니콘은 개인 봇(자기가 산 봇)도 받음 — 팀 봇 계산에는 유니콘이 산 봇도 셈 (방 전체 BOTS.roomMax 까지)
    const uni = on ? this.ctx.unicorns() : [];
    // 43-2단계: 여우신사는 봇을 사지 않았어도 🤵 집사 봇 (방 전체 상한에 포함 · 가장 먼저)
    const foxes = t.unlocked ? (this.ctx.foxes?.() ?? []) : [];
    const plan = botPlan(owned, humans.length, uni.map((u) => u.n), foxes.length * FOX_BUTLER.count);
    const n = on ? plan.team : 0;
    const want: { role: BotRole; owner: string; ownerName: string; butler?: boolean }[] = pickBotRoles(this.chosenRoles(), botRolesFor(humans, n, true), n).map((role) => ({ role, owner: "", ownerName: "" }));
    uni.forEach((u, i) => {
      for (let k = 0; k < plan.personal[i]; k++) want.push({ role: BOTS.personalRoles[k % BOTS.personalRoles.length], owner: u.id, ownerName: u.name });
    });
    let bt = plan.butlers;
    for (const f of foxes) {
      for (let k = 0; k < FOX_BUTLER.count && bt > 0; k++, bt--) want.push({ role: FOX_BUTLER.role as BotRole, owner: f.id, ownerName: f.name, butler: true });
    }
    const key = want.map((w) => `${w.owner}:${w.ownerName}:${w.role}:${w.butler ? 1 : 0}`).join(",");
    if (key === this.lastRolesKey && this.list.size === want.length) return;
    this.lastRolesKey = key;
    // 이미 있는 봇 중 (주인·역할이 같은 봇)은 그대로, 남는 봇은 주인·역할만 바꾸거나 없앰, 모자라면 새로
    const need = [...want];
    const keep = new Set<string>();
    this.list.forEach((b, id) => {
      const i = need.findIndex((w) => w.role === b.role && w.owner === b.owner);
      if (i >= 0) {
        const w = need.splice(i, 1)[0];
        keep.add(id);
        this.setOwner(b, w.owner, w.ownerName, w.butler);
      }
    });
    for (const id of [...this.list.keys()]) {
      if (keep.has(id)) continue;
      const w = need.shift();
      if (w) {
        const b = this.list.get(id)!;
        if (b.role !== w.role) this.changeRole(id, w.role);
        this.setOwner(b, w.owner, w.ownerName, w.butler);
        continue;
      }
      this.list.delete(id);
      this.rt.delete(id);
    }
    for (const w of need) {
      const id = this.addBot(w.role);
      const b = this.list.get(id);
      if (b) this.setOwner(b, w.owner, w.ownerName, w.butler);
    }
  }

  /** 38단계: 유니콘 개인 봇 주인 (이름표 "🦄 주인의 봇") · 팀 봇은 owner "" */
  private setOwner(b: Bot, owner: string, ownerName: string, butler = false) {
    if (b.owner !== owner) b.owner = owner;
    const name = butler ? FOX_BUTLER.name : owner ? personalBotName(ownerName) : BOT_ROLES[b.role as BotRole].name;
    if (b.name !== name) b.name = name;
  }

  /** 38단계: 개인 봇이면 살아 있는 주인 (없으면 undefined) */
  private ownerOf(b: Bot): { id: string; x: number; y: number } | undefined {
    if (!b.owner) return undefined;
    return this.ctx.humans().find((h) => h.id === b.owner);
  }

  /** 고른 역할 (앞에서부터) */
  private chosenRoles(): BotRole[] {
    const raw = this.ctx.state.bots.roles;
    return raw ? raw.split(",").filter(isBotRole) : [];
  }

  /** 29-2단계: 역할 고르기 (도착 알림 창 · 봇 설정 창) */
  setRoles(roles: unknown) {
    if (!Array.isArray(roles)) return;
    const ok = roles.filter(isBotRole).slice(0, BOTS.roomMax);
    this.ctx.state.bots.roles = ok.join(",");
    this.syncTeam();
  }

  /** 29-2단계: 봇 설정 (업그레이드 허용 · 합치기 허용 · 자원 보존 %) */
  setSettings(msg: unknown) {
    const m = (msg ?? {}) as { allowUp?: unknown; allowMerge?: unknown; reserve?: unknown; allowClear?: unknown; autoMerge?: unknown };
    const t = this.ctx.state.bots;
    if (typeof m.autoMerge === "boolean") t.autoMerge = m.autoMerge;
    if (typeof m.allowClear === "boolean") t.allowClear = m.allowClear;
    if (typeof m.allowUp === "boolean") t.allowUp = m.allowUp;
    if (typeof m.allowMerge === "boolean") t.allowMerge = m.allowMerge;
    if (typeof m.reserve === "number" && Number.isFinite(m.reserve)) t.reserve = Math.max(0, Math.min(BOTS.reserveMax, Math.round(m.reserve)));
  }

  /** 봇·배치도 열기 (33단계부터 판 시작부터 열려 있음 · 디버그로 잠가 볼 수 있음) */
  unlock(on = true) {
    const t = this.ctx.state.bots;
    if (t.unlocked === on) return;
    t.unlocked = on;
    this.syncTeam();
    if (on) this.ctx.broadcast("botsArrived", { n: this.list.size, owned: t.owned, roles: [...this.list.values()].filter((b) => !b.owner).map((b) => b.role) });
  }

  private changeRole(id: string, role: BotRole) {
    const b = this.list.get(id);
    const r = this.rt.get(id);
    if (!b || !r) return;
    const def = BOT_ROLES[role];
    b.role = role;
    if (!b.owner) b.name = def.name;
    b.cls = def.cls;
    b.say = "";
    b.task = "";
    b.carry = 0;
    // 36단계: 역할마다 최대 체력이 다름 (호위봇 ×3) — 체력 비율은 그대로
    const frac = b.hp / Math.max(1, b.maxHp);
    b.maxHp = botMaxHp(b.lv, role);
    if (!b.dead) b.hp = Math.max(1, Math.round(b.maxHp * frac));
    r.role = role;
    r.goal = undefined;
    r.node = undefined;
    r.pick = undefined;
    // 34단계: 건물 안을 지나던 건축봇이 다른 역할이 되면 건물 밖 빈자리로
    if (!passesBuildings(role) && isStuck(r.x, r.y, PLAYER_RADIUS, this.ctx.world, "player")) {
      const free = findFreeSpot(r.x, r.y, PLAYER_RADIUS, this.ctx.world, "player");
      r.x = free.x;
      r.y = free.y;
      b.x = Math.round(free.x);
      b.y = Math.round(free.y);
    }
    r.job = undefined;
    r.carry = {};
  }

  private addBot(role: BotRole, at?: { x: number; y: number }) {
    const id = `bot:${this.nextBotId++}`;
    const b = new Bot();
    const def = BOT_ROLES[role];
    b.role = role;
    b.name = def.name;
    b.cls = def.cls;
    b.lv = this.teamLevel();
    b.maxHp = botMaxHp(b.lv, role);
    b.hp = b.maxHp;
    const spot = at ?? this.spawnSpot();
    b.x = Math.round(spot.x);
    b.y = Math.round(spot.y);
    this.list.set(id, b);
    this.rt.set(id, this.newRuntime(role, spot.x, spot.y));
    return id;
  }

  private newRuntime(role: BotRole, x: number, y: number): Runtime {
    return { role, x, y, thinkAt: 0, actAt: 0, respawnAt: 0, regenFrac: 0, pathAt: 0, fleeUntil: 0, carry: {}, skipNodes: new Set(), skipAt: 0, lastX: x, lastY: y, stuckMs: 0 };
  }

  private spawnSpot() {
    const base = this.ctx.base();
    const a = Math.random() * Math.PI * 2;
    return findFreeSpot(base.x + Math.cos(a) * 60, base.y + Math.sin(a) * 60, PLAYER_RADIUS, this.ctx.world, "player");
  }

  private teamLevel() {
    const lv: number[] = [];
    this.ctx.state.players.forEach((p) => lv.push(p.lv));
    return botLevel(lv);
  }

  /** 새 판: 봇을 모두 본진에서 다시 (배치도 대기열은 지움) */
  reset() {
    // 33단계: 봇·배치도는 판 시작부터 열림
    this.ctx.state.bots.unlocked = true;
    this.queue = [];
    this.retryAt.clear();
    this.blockedCount.clear();
    this.list.clear();
    this.rt.clear();
    this.lastRolesKey = "";
    this.waitRes = "";
    this.ctx.state.bots.pref = "";
    this.publishQueue(true);
    this.syncTeam();
  }

  // ───────────────────────── 피해 · 부활 ─────────────────────────

  damage(id: string, amount: number) {
    const b = this.list.get(id);
    const r = this.rt.get(id);
    if (!b || !r || b.dead) return;
    // 43-2단계 티타임: 잠깐 무적
    const tea = this.teaOf.get(id);
    if (tea !== undefined) {
      if (this.ctx.now() < tea) return;
      this.teaOf.delete(id);
    }
    // 36단계: 호위봇은 방어력 + 받는 피해 40% 감소
    if (r.role === "guard") amount = guardBotDamageTaken(amount);
    const g = this.graceNow(id);
    if (g) amount *= g.takenMul;
    b.hp = Math.max(0, b.hp - Math.max(1, Math.round(amount)));
    if (b.hp > 0) {
      // 맞으면 (건축·채집봇) 도망 · 화살봇은 스스로 물러남
      if (r.role === "builder" || r.role === "gatherer") this.startFlee(r, this.ctx.nearestEnemy(r.x, r.y, 200));
      return;
    }
    b.dead = true;
    b.say = "";
    b.carry = 0;
    this.releaseClaim(id);
    if (r.ghost) this.setGhost(b, r, false);
    r.carry = {};
    r.goal = undefined;
    r.respawnAt = this.ctx.now() + BOTS.respawnMs;
    b.respawn = Math.ceil(BOTS.respawnMs / 1000);
    b.task = `쓰러짐 — ${b.respawn}초 뒤 부활`;
    this.ctx.broadcast("botDown", { id, name: b.name, x: b.x, y: b.y });
  }

  /** 디버그: 역할로 봇 쓰러뜨리기 (respawnMs 로 부활 시간 줄이기) */
  debugKill(role: unknown, respawnMs?: number) {
    for (const [id, b] of this.list) {
      if (b.dead || (role && b.role !== role)) continue;
      // 36단계: 호위봇은 방어력·피해 감소가 있어서 넉넉히
      this.damage(id, b.hp * 3 + 50);
      const r = this.rt.get(id);
      if (r && respawnMs !== undefined) r.respawnAt = this.ctx.now() + Math.max(0, respawnMs);
      return id;
    }
    return "";
  }

  /** 디버그(34단계): 역할로 봇 하나를 (x, y) 로 보냄 — holdMs 동안 스스로 판단하지 않음 */
  debugGoto(role: unknown, x: number, y: number, holdMs = 60000, tp = false) {
    for (const [id, b] of this.list) {
      if (b.dead || (role && b.role !== role)) continue;
      const r = this.rt.get(id);
      if (!r) continue;
      if (tp) {
        // 36단계 테스트: 그 자리로 바로 옮기기
        r.x = x;
        r.y = y;
        b.x = Math.round(x);
        b.y = Math.round(y);
      }
      r.goal = { x, y, near: 6 };
      r.step = undefined;
      r.pathKey = "";
      r.thinkAt = this.ctx.now() + holdMs;
      return id;
    }
    return "";
  }

  /** 62-3단계 운영자: 싸움 봇(호위·화살)을 (x, y) 둘레로 바로 옮김 — 옮긴 수 */
  warpFighters(x: number, y: number): number {
    let n = 0;
    for (const [id, b] of this.list) {
      if (b.dead || (b.role !== "guard" && b.role !== "archer")) continue;
      const r = this.rt.get(id);
      if (!r) continue;
      const a = (n * 2.4) % (Math.PI * 2);
      r.x = x + Math.cos(a) * 40;
      r.y = y + Math.sin(a) * 40;
      b.x = Math.round(r.x);
      b.y = Math.round(r.y);
      r.goal = undefined;
      r.step = undefined;
      r.pathKey = "";
      r.thinkAt = 0;
      n++;
    }
    return n;
  }

  /** 디버그: 봇 상태 한눈에 */
  debugInfo() {
    const bots: Record<string, unknown>[] = [];
    this.list.forEach((b, id) => {
      const r = this.rt.get(id);
      bots.push({ id, claim: this.claimOf.get(id) ?? '', role: b.role, owner: b.owner, name: b.name, x: b.x, y: b.y, hp: b.hp, maxHp: b.maxHp, lv: b.lv, dead: b.dead, task: b.task, say: b.say, carry: b.carry, goal: r?.goal, follow: r?.follow });
    });
    const t = this.ctx.state.bots;
    return { bots, queue: this.queue, waitRes: this.waitRes, base: this.ctx.base(), owned: t.owned, unlocked: t.unlocked, roles: t.roles, allowUp: t.allowUp, allowMerge: t.allowMerge, reserve: t.reserve, allowClear: t.allowClear, claims: this.claimsInfo() };
  }

  private startFlee(r: Runtime, from: { x: number; y: number } | null) {
    if (!from) return;
    r.fleeUntil = this.ctx.now() + BOTS.fleeMs;
    r.fleeFrom = { x: from.x, y: from.y };
  }

  // ───────────────────────── 배치도 ─────────────────────────

  /** 30단계: 내 배치도 (무료) — 검사는 validateCustom, 모드가 맞아야 함 */
  buyCustom(raw: unknown, mode: CustomMode, at?: BlueprintAt): string | null {
    const c = validateCustom(raw);
    if (!c) return "배치도가 올바르지 않아요";
    if (c.mode !== mode) return c.mode === "adventure" ? "모험용 배치도는 모험 모드에서만 쓸 수 있어요" : "생존용 배치도는 생존 모드에서만 쓸 수 있어요";
    this.dropStopped();
    if (this.queue.length >= BLUEPRINT_QUEUE_MAX) return `배치도는 ${BLUEPRINT_QUEUE_MAX}장까지 쌓을 수 있어요`;
    this.queue.push(this.placed({ u: this.nextU++, id: "custom", c, p: false, sk: [] }, at));
    this.publishQueue();
    return null;
  }

  /** 배치도 한 장의 건물 목록 · 이름 */
  private jobParts(j: BlueprintJob): readonly { kind: BuildingKind; dx: number; dy: number }[] {
    return j.id === "custom" ? (j.c?.parts ?? []) : BLUEPRINTS[j.id].parts;
  }
  private jobName(j: BlueprintJob): string {
    return j.id === "custom" ? (j.c?.name ?? "내 배치도") : BLUEPRINTS[j.id].name;
  }

  buy(id: unknown, at?: BlueprintAt): string | null {
    if (!isBlueprintId(id)) return "없는 배치도예요";
    this.dropStopped();
    if (this.queue.length >= BLUEPRINT_QUEUE_MAX) return `배치도는 ${BLUEPRINT_QUEUE_MAX}장까지 쌓을 수 있어요`;
    this.queue.push(this.placed({ u: this.nextU++, id, p: false, sk: [] }, at));
    this.publishQueue();
    return null;
  }

  /**
   * 36단계: 자리를 정하고, 놓을 수 없는 칸(맵 밖·막힌 땅·제단 등 옮길 수 없는 것)에 걸린 건물만 미리 건너뜀.
   * 우리 건물·자원이 있는 칸은 건축봇이 치우거나(설정) 여러 번 막히면 건너뜀 (전과 같음)
   */
  private placed(j: BlueprintJob, at?: BlueprintAt): BlueprintJob {
    if (at) {
      j.ax = at.tx;
      j.ay = at.ty;
      j.r = at.r;
    }
    j.sk = [];
    for (const k of [...this.retryAt.keys()]) if (k.startsWith(`${j.u}:`)) this.retryAt.delete(k);
    this.jobParts(j).forEach((p, i) => {
      const t = this.partTile(j, p);
      if (this.ctx.placeBlocked(p.kind, t.tx, t.ty)) j.sk.push(i);
    });
    return j;
  }

  /**
   * 71단계: [배치도 취소] — 아직 안 지은 칸(유령)이 있는 배치도를 대기열에서 모두 뺌.
   * 이미 지은 건물은 그대로 (배치도 표시만 없어짐). 다 지은 배치도(유령 없음)는 남김.
   * 화면 유령과 같은 기준: 안 지은 칸이 있고, "다 짓고 계속 키우기 끔"이 아닌 것.
   */
  cancelGhosts(): { removed: number; ghosts: number; kept: number } {
    let removed = 0;
    let ghosts = 0;
    const keep: BlueprintJob[] = [];
    for (const j of this.queue) {
      const pr = this.jobProgress(j);
      const left = [...pr.bits].filter((b) => b !== "1").length;
      if (left > 0 && !(j.f && j.g === false)) {
        removed++;
        ghosts += left;
        for (const k of [...this.retryAt.keys()]) if (k.startsWith(`${j.u}:`)) this.retryAt.delete(k);
      } else keep.push(j);
    }
    this.queue = keep;
    this.publishQueue();
    return { removed, ghosts, kept: keep.length };
  }

  control(op: unknown, u: unknown, dir?: unknown, at?: BlueprintAt): void {
    const i = this.queue.findIndex((j) => j.u === u);
    if (i < 0) return;
    const j = this.queue[i];
    if (op === "pause") j.p = !j.p;
    else if (op === "relocate") {
      if (!at) return;
      this.placed(j, at);
    }
    else if (op === "cancel") this.queue.splice(i, 1);
    else if (op === "grow") j.g = j.g === false; // 50단계: 계속 키우기 켜기/끄기
    else if (op === "move") {
      const to = i + (dir === -1 ? -1 : 1);
      if (to < 0 || to >= this.queue.length) return;
      [this.queue[i], this.queue[to]] = [this.queue[to], this.queue[i]];
    }
    this.publishQueue();
  }

  setPref(res: unknown) {
    const ok = res === "" || res === "wood" || res === "stone" || res === "ore";
    if (ok) this.ctx.state.bots.pref = res as string;
  }

  /** 배치도 한 부분의 절대 칸 (36단계: 놓은 자리·돌림, 없으면 본진 칸 기준) */
  private partTile(j: BlueprintJob, p: { kind: string; dx: number; dy: number }) {
    const size = BUILDINGS[p.kind as BuildingKind]?.size ?? 1;
    return placedPartTile(p, size, j.ax ?? this.ctx.state.bots.bx, j.ay ?? this.ctx.state.bots.by, j.r ?? 0);
  }

  /** 부분이 지어졌는지 (그 칸에 그 건물이 있으면) */
  private partDone(j: BlueprintJob, p: { kind: string; dx: number; dy: number }) {
    const t = this.partTile(j, p);
    return this.ctx.buildingAt(t.tx, t.ty) === p.kind;
  }

  private jobProgress(j: BlueprintJob) {
    const parts = this.jobParts(j);
    let done = 0;
    let top = 0;
    const bits = parts.map((p, i) => {
      if (this.partDone(j, p)) {
        done++;
        if (canMerge(p.kind)) {
          const t = this.partTile(j, p);
          top = Math.max(top, this.ctx.mergedAt(t.tx, t.ty));
        }
        return "1";
      }
      return j.sk.includes(i) ? "2" : "0";
    });
    return { done, total: parts.length, bits: bits.join(""), top };
  }

  /** 대기열을 화면용 JSON 으로 (바뀌었을 때만) + 다 지은 배치도는 빼기 */
  private publishQueue(force = false) {
    const out: { u: number; id: BlueprintId | "custom"; d: string; p: boolean; c?: string; ax?: number; ay?: number; r?: number; g?: 0; f?: 1; mc?: number; top?: number }[] = [];
    for (const j of [...this.queue]) {
      const pr = this.jobProgress(j);
      if (!pr.bits.includes("0") && !j.f) {
        // 다 지음 (건너뛴 것 빼고) — 50단계: 빼지 않고 남겨 둠 (계속 키우기 · 합친 자리 다시 짓기 · 끄면 그대로 멈춤)
        j.f = true;
        this.ctx.broadcast("blueprintDone", { id: j.id, name: this.jobName(j), skipped: j.sk.length });
      }
      // 30단계: 내 배치도는 공유 코드로 (화면에서 유령 건물·이름을 그리게)
      const e: (typeof out)[number] = j.c ? { u: j.u, id: j.id, d: pr.bits, p: j.p, c: encodeCustom(j.c) } : { u: j.u, id: j.id, d: pr.bits, p: j.p };
      // 36단계: 놓은 자리 · 돌림 (화면 유령 건물용)
      if (j.ax !== undefined && j.ay !== undefined) {
        e.ax = j.ax;
        e.ay = j.ay;
      }
      if (j.r) e.r = j.r;
      // 50단계: 계속 키우기 · 다 지음 · 합친 횟수 · 지금 가장 높은 단계
      if (j.g === false) e.g = 0;
      if (j.f) e.f = 1;
      if (j.mc) e.mc = j.mc;
      if (pr.top > 0) e.top = pr.top;
      out.push(e);
    }
    const key = JSON.stringify(out);
    if (!force && key === this.queueKey) return;
    this.queueKey = key;
    this.ctx.state.bots.queue = key;
  }

  /** 건축봇이 지금 지을 것 */
  private nextPart(now: number, bot?: string, r?: Runtime): { job: BlueprintJob; index: number; kind: BuildingKind; tx: number; ty: number; done: number; total: number } | null {
    // 58단계: 순서대로 앞의 몇 칸(창) 중에서, 다른 건축봇이 맡지 않은 가까운 칸을 고름 (봇마다 다른 자리)
    const builders = [...this.rt.values()].filter((x) => x.role === "builder").length;
    const win = Math.max(BOTS.claim.window, builders * 3);
    const cands: { key: string; x: number; y: number; job: BlueprintJob; index: number; kind: BuildingKind; tx: number; ty: number; done: number; total: number }[] = [];
    for (const j of this.queue) {
      if (j.p) continue;
      // 50단계: 한 번 다 지은 배치도 — 계속 키우기가 꺼져 있으면 멈춤, 켜져 있으면 자원 보존을 지키며 빈 칸 다시 짓기
      if (j.f && j.g === false) continue;
      const parts = this.jobParts(j);
      let done = 0;
      for (const p of parts) if (this.partDone(j, p)) done++;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (j.sk.includes(i) || this.partDone(j, p)) continue;
        if ((this.retryAt.get(`${j.u}:${i}`) ?? 0) > now) continue;
        if (j.f && !this.affordable(BUILDINGS[p.kind].cost)) continue;
        const t = this.partTile(j, p);
        const size = BUILDINGS[p.kind].size ?? 1;
        cands.push({ key: `bp:${j.u}:${i}`, x: (t.tx + size / 2) * TILE_SIZE, y: (t.ty + size / 2) * TILE_SIZE, job: j, index: i, kind: p.kind, tx: t.tx, ty: t.ty, done, total: parts.length });
        if (!bot || cands.length >= win) break;
      }
      if (!bot ? cands.length > 0 : cands.length >= win) break;
    }
    if (!cands.length) return null;
    if (!bot || !r) return cands[0];
    // 다른 건축봇이 아무 자리도 맡지 않았으면 (혼자 · 모두 자원 기다림) 배치도 순서대로 맨 앞 칸
    const others = [...this.claims.values()].some((c) => c.bot !== bot);
    const first = others ? undefined : cands.find((c) => (this.claimSkip.get(`${bot}|${c.key}`) ?? 0) <= now);
    let pick = this.claimOf.get(bot) && cands.some((c) => c.key === this.claimOf.get(bot)) ? this.pickSpread(bot, r, cands, false)! : (first ?? this.pickSpread(bot, r, cands, false)!);
    // 창 안이 모두 맡겨졌거나 다른 봇 바로 옆뿐이면 창 밖(뒤쪽) 칸도 찾아봄 — 그래도 없을 때만 같이 · 가까이 짓기
    const mine = this.claimOf.get(bot) === pick.key;
    if (!mine && cands.length >= win && (this.claimedByOther(pick.key, bot) || this.crowded(bot, pick.x, pick.y))) {
      const more = this.nextPartsAfter(now, new Set(cands.map((c) => c.key)));
      const ok = (c: { key: string }) => !this.claimedByOther(c.key, bot) && (this.claimSkip.get(`${bot}|${c.key}`) ?? 0) <= now;
      const extra = more.find((c) => ok(c) && !this.crowded(bot, c.x, c.y)) ?? (this.claimedByOther(pick.key, bot) ? more.find(ok) : undefined);
      if (extra) pick = extra;
    }
    return pick;
  }

  /** 58단계: 창 밖의 남은 배치도 칸 (예약 안 된 칸 찾기용) */
  private nextPartsAfter(now: number, skip: Set<string>) {
    const out: { key: string; x: number; y: number; job: BlueprintJob; index: number; kind: BuildingKind; tx: number; ty: number; done: number; total: number }[] = [];
    for (const j of this.queue) {
      if (j.p || (j.f && j.g === false)) continue;
      const parts = this.jobParts(j);
      let done = 0;
      for (const p of parts) if (this.partDone(j, p)) done++;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (skip.has(`bp:${j.u}:${i}`) || j.sk.includes(i) || this.partDone(j, p)) continue;
        if ((this.retryAt.get(`${j.u}:${i}`) ?? 0) > now) continue;
        if (j.f && !this.affordable(BUILDINGS[p.kind].cost)) continue;
        const t = this.partTile(j, p);
        const size = BUILDINGS[p.kind].size ?? 1;
        out.push({ key: `bp:${j.u}:${i}`, x: (t.tx + size / 2) * TILE_SIZE, y: (t.ty + size / 2) * TILE_SIZE, job: j, index: i, kind: p.kind, tx: t.tx, ty: t.ty, done, total: parts.length });
        if (out.length >= 40) return out;
      }
    }
    return out;
  }

  // ───────────────────────── 매 틱 ─────────────────────────

  update(dtMs: number) {
    const now = this.ctx.now();
    this.thinkLeft = 1;
    this.pathLeft = 1;
    prof.start("bot.sync");
    this.syncAll(now);
    prof.stop("bot.sync");
    this.list.forEach((b, id) => {
      const r = this.rt.get(id);
      if (!r) return;
      if (b.dead) {
        const left = Math.max(0, Math.ceil((r.respawnAt - now) / 1000));
        if (left !== b.respawn) {
          b.respawn = left;
          b.task = `쓰러짐 — ${left}초 뒤 부활`;
        }
        if (now >= r.respawnAt) this.revive(id, b, r);
        return;
      }
      // 46단계: 한 틱에 한 봇만 생각 (여럿이 같은 틱에 몰려 튀지 않게 — 나머지는 다음 틱으로)
      if (now >= r.thinkAt && this.thinkLeft > 0) {
        this.thinkLeft--;
        r.thinkAt = now + BOTS.thinkMs;
        prof.start("bot.think");
        this.think(id, b, r, now);
        prof.stop("bot.think");
      }
      prof.start("bot.move");
      this.move(b, r, dtMs);
      prof.stop("bot.move");
      // 체력 회복
      r.regenFrac += b.maxHp * BOTS.regenFrac * (dtMs / 1000);
      if (r.regenFrac >= 1) {
        const n = Math.floor(r.regenFrac);
        r.regenFrac -= n;
        if (b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + n);
      }
    });
  }

  /** 0.25초마다: 팀 수·역할 · 레벨 · 본진 칸 · 대기열 */
  private syncAt = 0;
  private syncAll(now: number) {
    if (now < this.syncAt) return;
    this.syncAt = now + BOTS.thinkMs;
    const base = this.ctx.base();
    const bx = Math.floor(base.x / TILE_SIZE);
    const by = Math.floor(base.y / TILE_SIZE);
    const t = this.ctx.state.bots;
    if (t.bx !== bx) t.bx = bx;
    if (t.by !== by) t.by = by;
    this.syncTeam();
    this.publishQueue();
    const lv = this.teamLevel();
    // 43-2단계 여우신사 "지휘": 반경 안 봇은 공격력 · 체력 배율
    const foxes = (this.ctx.foxes?.() ?? []).filter((f) => !f.dead);
    this.list.forEach((o, id) => {
      const cmd = !o.dead && foxes.some((f) => Math.hypot(f.x - o.x, f.y - o.y) <= FOX_COMMAND.radius);
      const was = this.commanded.has(id);
      if (cmd) this.commanded.add(id);
      else this.commanded.delete(id);
      if (o.lv === lv && cmd === was) return;
      const frac = o.hp / Math.max(1, o.maxHp);
      o.lv = lv;
      o.maxHp = this.maxHpOf(id, lv, o.role as BotRole);
      o.hp = o.dead ? 0 : Math.max(1, Math.round(o.maxHp * frac));
    });
    const now2 = this.ctx.now();
    for (const [id, u] of this.teaOf) if (now2 >= u || !this.list.has(id)) this.teaOf.delete(id);
    this.expireClaims(now2);

  }

  /** 역할별 판단 (0.25초마다) */
  private think(id: string, b: Bot, r: Runtime, now: number) {
    // 도망 (건축·채집봇): 가까운 적이 있으면 본진 쪽 / 적 반대쪽으로
    if (r.role === "builder" || r.role === "gatherer") {
      const enemy = this.ctx.nearestEnemy(r.x, r.y, BOTS.fleeRadius);
      if (enemy) this.startFlee(r, enemy);
      if (now < r.fleeUntil && r.fleeFrom) {
        const base = this.ctx.base();
        let ax = r.x - r.fleeFrom.x;
        let ay = r.y - r.fleeFrom.y;
        const al = Math.hypot(ax, ay) || 1;
        let bx = base.x - r.x;
        let by = base.y - r.y;
        const bl = Math.hypot(bx, by) || 1;
        ax = ax / al + (bx / bl) * 0.7;
        ay = ay / al + (by / bl) * 0.7;
        const l = Math.hypot(ax, ay) || 1;
        r.goal = { x: r.x + (ax / l) * 160, y: r.y + (ay / l) * 160, near: 10 };
        b.task = "도망치는 중!";
        b.say = "";
        return;
      }
    }
    if (r.role === "builder") this.thinkBuilder(id, b, r, now);
    else if (r.role === "gatherer") this.thinkGatherer(id, b, r, now);
    else if (r.role === "archer") this.thinkArcher(id, b, r, now);
    else this.thinkGuard(id, b, r, now);
  }

  private revive(id: string, b: Bot, r: Runtime) {
    const spot = this.spawnSpot();
    r.x = spot.x;
    r.y = spot.y;
    r.goal = undefined;
    r.step = undefined;
    r.fleeUntil = 0;
    b.x = Math.round(spot.x);
    b.y = Math.round(spot.y);
    b.dead = false;
    b.respawn = 0;
    b.hp = b.maxHp;
    b.task = "부활!";
    this.ctx.float(spot.x, spot.y - 30, `⚙️ ${b.name} 부활`, "#d0e0ff");
  }

  // ── 건축봇 ──
  /**
   * 29-2단계 우선순위
   * 1. 공격받거나 체력 30% 이하인 방어 건물 긴급 수리
   * 2. 생존 밤 1분 전부터: 방어 건물 수리·업그레이드
   * 3. 배치도 짓기
   * 4. 업그레이드 (포탑·성벽 → 본진 → 생산 → 나머지, 같은 종류는 낮은 레벨부터)
   * 5. 합치기 (같은 단계 10개)
   * 6. 일반 수리
   * 업그레이드·합치기·일반 수리는 자원을 보존 비율만큼 남김 (긴급 수리·배치도는 그대로)
   */
  private thinkBuilder(id: string, b: Bot, r: Runtime, now: number) {
    const t = this.ctx.state.bots;
    const list = this.ctx.care(BOTS.careRange).filter((c) => !c.locked);
    const near = (c: CareInfo) => Math.hypot(c.x - r.x, c.y - r.y);
    // 1. 긴급 수리
    const urgent = this.pickRepair(
      id,
      r,
      list
        .filter((c) => isBotDefense(c.category) && c.hp < c.maxHp && (c.hp <= c.maxHp * BOTS.urgentBelow || (c.hitAt > 0 && now - c.hitAt < BOTS.urgentHitMs)))
        .sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp || near(a) - near(c)),
      true,
    );
    if (urgent) return this.doRepair(id, b, r, now, urgent, "긴급 수리", false);
    // 2. 밤 대비 (생존 모드, 밤 1분 전부터)
    if (this.ctx.nightIn() <= BOTS.nightPrepMs) {
      const prep = this.pickRepair(id, r, list.filter((c) => isBotDefense(c.category) && c.hp < c.maxHp * BOTS.prepBelow).sort((a, c) => near(a) - near(c)), false);
      if (prep) return this.doRepair(id, b, r, now, prep, "밤 대비 수리", false);
      if (t.allowUp) {
        const up = this.pickUpgrade(list.filter((c) => isBotDefense(c.category)), r, id);
        if (up) return this.doUpgrade(id, b, r, now, up, "밤 대비 ");
      }
    }
    // 3. 배치도
    if (this.thinkBlueprint(id, b, r, now)) return;
    this.waitRes = "";
    // 3b. 50단계: 합쳐서 빈 자리 다시 짓기 (자원 보존을 지킴)
    if (this.thinkRebuild(id, b, r, now)) return;
    // 4. 업그레이드
    if (t.allowUp) {
      const up = this.pickUpgrade(list, r, id);
      if (up) return this.doUpgrade(id, b, r, now, up, "");
    }
    // 5. 합치기
    if (t.allowMerge) {
      const m = this.pickMerge(list);
      if (m) {
        this.releaseClaim(id);
        return this.doMerge(b, r, now, m);
      }
    }
    // 6. 일반 수리 (58단계: 다른 봇이 맡은 건물은 빼고, 가까운 것부터 · 흩어지게)
    const fix = this.pickRepair(id, r, list.filter((c) => c.hp < c.maxHp * BOTS.repair.below).sort((a, c) => near(a) - near(c)), false);
    // 목재가 모자라도 수리할 게 있으면 그 자리에서 "자원 부족" 말풍선으로 기다림 (채집봇이 목재 먼저)
    if (fix) return this.doRepair(id, b, r, now, fix, "수리", true);
    this.releaseClaim(id);
    r.job = undefined;
    b.say = "";
    b.task = this.queue.some((j) => !j.f) ? "배치도 기다리는 중 (멈춤·막힘)" : this.queue.length ? "할 일 없음 (자원이 모이면 계속 키우기)" : "할 일 없음 (배치도를 사 주세요)";
    this.idleNearBase(r, now);
  }

  /** 자원 보존: 쓰고 나서도 각 자원이 (지금 양 × 보존 비율) 이상 남으면 true */
  private affordable(cost: Partial<Record<ResourceType, number>>): boolean {
    const stock = this.ctx.stock();
    const keep = this.ctx.state.bots.reserve / 100;
    for (const [res, n] of Object.entries(cost) as [ResourceType, number][]) {
      const have = stock[res] ?? 0;
      if (have - n < Math.ceil(have * keep) || have < n) return false;
    }
    return true;
  }

  /** 업그레이드할 건물: 순서(포탑·성벽 → 본진 → 생산 → 나머지) · 낮은 레벨 · 가까운 것, 자원 보존을 지키며 살 수 있는 것 */
  private pickUpgrade(list: CareInfo[], r: Runtime, botId?: string): CareInfo | null {
    const cands = list
      .filter((c) => canUpgrade(c.kind) && c.level < UPGRADE_MAX_LEVEL && c.hp >= c.maxHp * BOTS.urgentBelow)
      .sort((a, c) => botUpgradeRank(a.kind, a.category) - botUpgradeRank(c.kind, c.category) || a.level - c.level || Math.hypot(a.x - r.x, a.y - r.y) - Math.hypot(c.x - r.x, c.y - r.y));
    // 지금 하던 업그레이드가 아직 후보면 그대로 (왔다갔다 하지 않게)
    const cur = r.job?.kind === "up" ? cands.find((c) => c.id === r.job!.id) : undefined;
    if (cur && cur.level === cands[0]?.level && this.affordable(upgradeCost(cur.kind, cur.level) ?? {})) return cur;
    for (const c of cands) {
      // 58단계: 다른 건축봇이 맡은 업그레이드는 건너뜀
      if (botId && this.claimedByOther(`up:${c.id}`, botId)) continue;
      const cost = upgradeCost(c.kind, c.level);
      if (cost && this.affordable(cost)) return c;
    }
    return null;
  }

  /** 합칠 수 있는 건물이 같은 종류·같은 단계로 10개 모였으면 (본진에 가장 가까운 것으로) */
  private pickMerge(list: CareInfo[]): CareInfo | null {
    const groups = new Map<string, CareInfo[]>();
    for (const c of list) {
      if (!canMerge(c.kind) || c.merged >= MERGE.maxTier) continue;
      const k = `${c.kind}:${c.merged}`;
      const g = groups.get(k) ?? [];
      g.push(c);
      groups.set(k, g);
    }
    const base = this.ctx.base();
    for (const g of groups.values()) {
      if (g.length < MERGE.count) continue;
      return g.sort((a, c) => Math.hypot(a.x - base.x, a.y - base.y) - Math.hypot(c.x - base.x, c.y - base.y))[0];
    }
    return null;
  }

  // ───────────────────────── 58단계: 나눠 짓기 (예약) ─────────────────────────

  /** 다른 (살아 있는) 건축봇이 맡은 일인가 */
  private claimedByOther(key: string, bot: string): boolean {
    const c = this.claims.get(key);
    if (!c || c.bot === bot) return false;
    const o = this.list.get(c.bot);
    return !!o && !o.dead;
  }

  /** 이 봇이 이 일을 맡음 (전에 맡은 일은 풀림) */
  private claim(bot: string, key: string, x: number, y: number, r: Runtime, now: number, label: string) {
    const old = this.claimOf.get(bot);
    const dist = Math.hypot(x - r.x, y - r.y);
    if (old === key) {
      const c = this.claims.get(key)!;
      // 진척: 한 칸 넘게 가까워졌으면
      if (dist < c.dist - TILE_SIZE) {
        c.dist = dist;
        c.prog = now;
      }
      return;
    }
    if (old) this.releaseClaim(bot);
    // 남은 자리가 봇 수보다 적어 같이 짓는 중이면 (다른 봇이 맡음) 예약은 그 봇 것 그대로
    if (this.claimedByOther(key, bot)) return;
    this.claims.set(key, { bot, x, y, prog: now, dist, label });
    this.claimOf.set(bot, key);
  }

  /** 짓기·수리를 해냄 → 진척 */
  private touchClaim(bot: string, now: number) {
    const k = this.claimOf.get(bot);
    const c = k ? this.claims.get(k) : undefined;
    if (c) c.prog = now;
  }

  releaseClaim(bot: string) {
    const k = this.claimOf.get(bot);
    if (!k) return;
    this.claimOf.delete(bot);
    if (this.claims.get(k)?.bot === bot) this.claims.delete(k);
  }

  /** 쓰러진 · 없어진 봇 · 오래(20초) 진척이 없는 예약 풀기 (그 봇은 잠깐 그 일을 안 고름) */
  private expireClaims(now: number) {
    for (const [k, c] of this.claims) {
      const b = this.list.get(c.bot);
      const r = this.rt.get(c.bot);
      if (!b || b.dead || !r || r.role !== "builder") {
        this.claims.delete(k);
        this.claimOf.delete(c.bot);
        continue;
      }
      if (now - c.prog > BOTS.claim.staleMs) {
        this.claims.delete(k);
        this.claimOf.delete(c.bot);
        this.claimSkip.set(`${c.bot}|${k}`, now + BOTS.claim.skipMs);
      }
    }
    for (const [k, u] of this.claimSkip) if (now >= u) this.claimSkip.delete(k);
  }

  /**
   * 후보 중 고르기: 내가 맡은 일이 아직 후보면 그대로 → 아무도 안 맡은 일 (가까운 것 · 다른 봇이 맡은 자리 근처는 덜) →
   * 다 맡겨져 있으면 (남은 자리가 봇 수보다 적음) 같이 하기.
   * ordered: 후보 순서가 중요(긴급 수리 · 체력 낮은 것부터)하면 앞에서부터 고름
   */
  private pickSpread<T extends { key: string; x: number; y: number }>(bot: string, r: Runtime, cands: T[], ordered: boolean): T | undefined {
    if (!cands.length) return undefined;
    const mine = this.claimOf.get(bot);
    const own = mine ? cands.find((c) => c.key === mine) : undefined;
    if (own) return own;
    const now = this.ctx.now();
    const free = cands.filter((c) => !this.claimedByOther(c.key, bot) && (this.claimSkip.get(`${bot}|${c.key}`) ?? 0) <= now);
    if (free.length) {
      const crowd = (c: T) => (this.crowded(bot, c.x, c.y) ? BOTS.claim.spreadCost : 0);
      if (ordered) return free.find((c) => !crowd(c)) ?? free[0];
      let best = free[0];
      let bd = Infinity;
      for (const c of free) {
        // 배치도 순서(앞 칸일수록 먼저)도 조금 따짐
        const d = Math.hypot(c.x - r.x, c.y - r.y) + crowd(c) + cands.indexOf(c) * BOTS.claim.orderPx;
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      return best;
    }
    // 모두 다른 봇이 맡음 → 같이 (가장 가까운 것)
    let best = cands[0];
    let bd = Infinity;
    for (const c of cands) {
      const d = Math.hypot(c.x - r.x, c.y - r.y);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  /** 다른 건축봇이 맡은 자리 가까이인가 (흩어지게) */
  private crowded(bot: string, x: number, y: number): boolean {
    for (const o of this.claims.values()) if (o.bot !== bot && Math.hypot(o.x - x, o.y - y) < BOTS.claim.spreadPx) return true;
    return false;
  }

  /** 수리할 건물 고르기 (다른 봇이 맡은 건물은 빼고) */
  private pickRepair(bot: string, r: Runtime, list: CareInfo[], ordered: boolean): CareInfo | null {
    const p = this.pickSpread(bot, r, list.map((c) => ({ key: `fix:${c.id}`, x: c.x, y: c.y, c })), ordered);
    return p?.c ?? null;
  }

  /** 디버그·테스트: 지금 예약 목록 */
  claimsInfo() {
    return [...this.claims.entries()].map(([k, c]) => ({ key: k, bot: c.bot, x: Math.round(c.x), y: Math.round(c.y), label: c.label, age: Math.round(this.ctx.now() - c.prog) }));
  }

  /** 건물 옆까지 가기 (도착했으면 true) */
  private walkTo(r: Runtime, c: CareInfo): boolean {
    const reach = TILE_SIZE * (c.size / 2 + 1.1);
    if (Math.hypot(c.x - r.x, c.y - r.y) > reach) {
      r.goal = { x: c.x, y: c.y, near: reach - 10 };
      return false;
    }
    r.goal = undefined;
    return true;
  }

  private doRepair(id: string, b: Bot, r: Runtime, now: number, c: CareInfo, what: string, keepReserve: boolean) {
    r.job = { kind: "fix", id: c.id };
    const label = `${what}: ${c.name}`;
    b.task = label;
    b.say = label;
    this.claim(id, `fix:${c.id}`, c.x, c.y, r, now, `🔧 ${c.name}`);
    if (!this.walkTo(r, c)) return;
    const stock = this.ctx.stock();
    if (stock.wood < BOTS.repair.woodCost || (keepReserve && !this.affordable({ wood: BOTS.repair.woodCost }))) {
      b.task = `${what} · 재료 기다리는 중`;
      b.say = this.missingText([["wood", BOTS.repair.woodCost]]);
      this.waitRes = "wood";
      // 58단계: 자원이 모자라면 예약을 풀어 다른 봇이 맡을 수 있게
      this.releaseClaim(id);
      return;
    }
    if (now < r.actAt) return;
    r.actAt = now + BOTS.attackMs;
    if (this.ctx.repair(c.id, BOTS.repair.amount, BOTS.repair.woodCost)) {
      b.act = (b.act + 1) % 256;
      this.touchClaim(id, now);
    }
  }

  private doUpgrade(id: string, b: Bot, r: Runtime, now: number, c: CareInfo, prefix: string) {
    r.job = { kind: "up", id: c.id };
    const label = `${prefix}${botUpgradeLabel(c.kind, c.category, c.name)} 업그레이드 ${c.level}→${c.level + 1}`;
    b.task = label;
    b.say = label;
    this.claim(id, `up:${c.id}`, c.x, c.y, r, now, `⏫ ${c.name}`);
    if (!this.walkTo(r, c)) return;
    if (now < r.actAt) return;
    r.actAt = now + BOTS.attackMs;
    if (this.ctx.upgrade(c.id)) {
      b.act = (b.act + 1) % 256;
      r.job = undefined;
      this.releaseClaim(id);
    }
  }

  private doMerge(b: Bot, r: Runtime, now: number, c: CareInfo) {
    r.job = { kind: "merge", id: c.id };
    const label = `${c.name} 합치기 (${MERGE.count}개)`;
    b.task = label;
    b.say = label;
    if (!this.walkTo(r, c)) return;
    if (now < r.actAt) return;
    r.actAt = now + BOTS.attackMs;
    if (this.ctx.merge(c.id)) {
      b.act = (b.act + 1) % 256;
      r.job = undefined;
    }
  }

  /** 이 칸·종류가 대기열 배치도의 한 부분인가 (그런 건물은 철거하지 않음) */
  private inPlan(kind: string, tx: number, ty: number): boolean {
    for (const j of this.queue) {
      for (const p of this.jobParts(j)) {
        const t = this.partTile(j, p);
        if (p.kind === kind && t.tx === tx && t.ty === ty) return true;
      }
    }
    return false;
  }

  /**
   * 30단계: 지을 자리 정리. 할 일이 있었으면 true (이번 판단은 여기까지)
   * - 나무·돌·광석: 캐서 치움 (자원은 창고로)
   * - 배치도에 없는 우리 건물: "자리 정리 중: 성벽 철거" 말풍선 → 철거 (재료 100% 돌려받음)
   * - 🔒 잠긴 건물 · 본진 핵심(작업대·화로·대장간) · 합친 건물 · 사람이 창을 연 건물 · 배치도에 있는 건물: 건너뜀
   */
  private clearSpot(b: Bot, r: Runtime, now: number, part: { job: BlueprintJob; index: number; kind: BuildingKind; tx: number; ty: number }, label: string): boolean {
    const blk = this.ctx.blockers(part.kind, part.tx, part.ty);
    if (blk.nodes.length) {
      const n = blk.nodes[0];
      const say = `자리 정리 중: ${n.name} 캐기`;
      b.task = `${label} · ${say}`;
      b.say = say;
      if (Math.hypot(n.x - r.x, n.y - r.y) > BOTS.buildReach) {
        r.goal = { x: n.x, y: n.y, near: BOTS.buildReach - 24 };
        return true;
      }
      if (now < r.actAt) return true;
      r.actAt = now + BOTS.attackMs;
      const got = this.ctx.hitNode(n.id, "bot");
      if (got) {
        b.act = (b.act + 1) % 256;
        if (got.amount > 0) this.ctx.deposit(got.gives, got.amount);
      }
      return true;
    }
    if (!blk.blds.length || !this.ctx.state.bots.allowClear) {
      r.clearId = undefined;
      return false;
    }
    const o = blk.blds[0];
    const why = o.locked ? "잠긴 건물" : BOT_NO_CLEAR.includes(o.kind) ? "본진 핵심 건물" : o.merged > 0 ? "합친 건물" : o.inUse ? "사람이 쓰는 중" : this.inPlan(o.kind, o.tx, o.ty) ? "배치도 건물" : "";
    if (why) {
      // 건너뛰기 (막힌 자리와 같게: 나중에 다시, 3번이면 이번 배치도에서 빼기)
      r.clearId = undefined;
      this.markBlocked(part, now);
      b.say = `${o.name} 자리라 건너뜀 (${why})`;
      return true;
    }
    const what = botUpgradeLabel(o.kind, o.category, o.name);
    const say = `자리 정리 중: ${what} 철거`;
    b.task = `${label} · ${say}`;
    b.say = say;
    if (r.clearId !== o.id) {
      r.clearId = o.id;
      r.clearAt = now + BOTS.clearWarnMs;
      return true;
    }
    if (now < (r.clearAt ?? 0)) return true;
    if (this.ctx.demolish(o.id)) b.act = (b.act + 1) % 256;
    r.clearId = undefined;
    return true;
  }

  private markBlocked(part: { job: BlueprintJob; index: number }, now: number) {
    const key = `${part.job.u}:${part.index}`;
    const n = (this.blockedCount.get(key) ?? 0) + 1;
    this.blockedCount.set(key, n);
    this.retryAt.set(key, now + BOTS.retryMs);
    if (n >= 3) part.job.sk.push(part.index);
    this.publishQueue();
  }

  /**
   * 50단계: 합치기가 끝남 → 빈 자리 기억.
   * 배치도 칸이면 그 배치도가 (짓기↔합치기 간격 뒤에) 다시 짓고, 아니면 빈자리 다시 짓기 목록에.
   * 이 배치도 칸이 합치기에 쓰였으면 합친 횟수 +1
   */
  onMerged(at: { kind: BuildingKind; tx: number; ty: number }, removed: { kind: BuildingKind; tx: number; ty: number }[]) {
    const now = this.ctx.now();
    const touched = new Set<BlueprintJob>();
    const findParts = (o: { kind: string; tx: number; ty: number }, fn: (j: BlueprintJob, i: number) => void) => {
      for (const j of this.queue) {
        this.jobParts(j).forEach((p, i) => {
          if (p.kind !== o.kind) return;
          const t = this.partTile(j, p);
          if (t.tx === o.tx && t.ty === o.ty) fn(j, i);
        });
      }
    };
    findParts(at, (j) => touched.add(j));
    for (const o of removed) {
      let planned = false;
      findParts(o, (j, i) => {
        planned = true;
        touched.add(j);
        this.retryAt.set(`${j.u}:${i}`, now + MERGE.autoGapMs);
      });
      if (planned) continue;
      if (this.rebuild.length >= MERGE.rebuildMax) this.rebuild.shift();
      this.rebuild.push({ kind: o.kind, tx: o.tx, ty: o.ty, at: now + MERGE.autoGapMs });
    }
    for (const j of touched) j.mc = (j.mc ?? 0) + 1;
    this.ctx.state.bots.rebuildN = this.rebuild.length;
    this.publishQueue();
  }

  /** 50단계: 한 번 다 짓고 멈춘 배치도 (계속 키우기 꺼짐) — 대기열이 꽉 차면 오래된 것부터 빼기 */
  private dropStopped() {
    while (this.queue.length >= BLUEPRINT_QUEUE_MAX) {
      const i = this.queue.findIndex((j) => j.f && j.g === false);
      if (i < 0) return;
      this.queue.splice(i, 1);
    }
  }

  /** 50단계: 합쳐서 빈 자리 다시 짓기 (자원 보존 비율을 지킴 — 모자라면 다른 일을 하며 기다림) */
  private thinkRebuild(id: string, b: Bot, r: Runtime, now: number): boolean {
    if (!this.rebuild.length) return false;
    // 이미 뭔가 지어진 자리는 빼기
    const before = this.rebuild.length;
    this.rebuild = this.rebuild.filter((x) => this.ctx.buildingAt(x.tx, x.ty) === undefined);
    if (this.rebuild.length !== before) this.ctx.state.bots.rebuildN = this.rebuild.length;
    // 58단계: 다른 건축봇이 맡지 않은 가까운 자리 (흩어지게)
    const cands = this.rebuild
      .filter((x) => x.at <= now && this.affordable(BUILDINGS[x.kind].cost))
      .map((x) => ({ key: `rb:${x.tx},${x.ty}`, x: (x.tx + (BUILDINGS[x.kind].size ?? 1) / 2) * TILE_SIZE, y: (x.ty + (BUILDINGS[x.kind].size ?? 1) / 2) * TILE_SIZE, slot: x }));
    const slot = this.pickSpread(id, r, cands, false)?.slot;
    if (!slot) return false;
    r.job = undefined;
    const def = BUILDINGS[slot.kind];
    const size = def.size ?? 1;
    const cx = (slot.tx + size / 2) * TILE_SIZE;
    const cy = (slot.ty + size / 2) * TILE_SIZE;
    this.claim(id, `rb:${slot.tx},${slot.ty}`, cx, cy, r, now, `🔨 ${def.name}`);
    const label = `빈자리 다시 짓기 (${this.rebuild.length}곳)`;
    if (Math.hypot(cx - r.x, cy - r.y) > BOTS.buildReach - 8) {
      r.goal = { x: cx, y: cy, near: BOTS.buildReach - 16 };
      b.task = `${label} · ${def.name}${euro(def.name)} 가는 중`;
      b.say = `🔨 ${def.name} 다시 지으러`;
      return true;
    }
    r.goal = undefined;
    b.task = label;
    b.say = `🔨 ${def.name} 다시 짓는 중`;
    if (now < r.actAt) return true;
    r.actAt = now + BOTS.attackMs;
    const res = this.ctx.tryBuild(slot.kind, slot.tx, slot.ty, { x: r.x, y: r.y });
    if ("ok" in res) {
      b.act = (b.act + 1) % 256;
      this.rebuild = this.rebuild.filter((x) => x !== slot);
      this.releaseClaim(id);
    } else if ("blocked" in res) {
      // 막힌 자리: 나중에 다시, 3번이면 포기
      slot.n = (slot.n ?? 0) + 1;
      slot.at = now + BOTS.retryMs;
      if (slot.n >= 3) this.rebuild = this.rebuild.filter((x) => x !== slot);
    }
    this.ctx.state.bots.rebuildN = this.rebuild.length;
    return true;
  }

  /** 3. 배치도 짓기 (할 게 있으면 true) */
  private thinkBlueprint(id: string, b: Bot, r: Runtime, now: number): boolean {
    const part = this.nextPart(now, id, r);
    if (!part) return false;
    r.job = undefined;
    const cx = (part.tx + 0.5) * TILE_SIZE;
    const cy = (part.ty + 0.5) * TILE_SIZE;
    const def = BUILDINGS[part.kind];

    const label = `건축 중 ${part.done}/${part.total}`;
    const d = Math.hypot(cx - r.x, cy - r.y);
    // 재료 확인 (모자라면 그 자리에서 기다림 + 말풍선)
    const stock = this.ctx.stock();
    const missing: Partial<Record<ResourceType, number>> = {};
    for (const [res, n] of Object.entries(def.cost) as [ResourceType, number][]) if ((stock[res] ?? 0) < n) missing[res] = n - (stock[res] ?? 0);
    const miss = Object.entries(missing) as [ResourceType, number][];
    // 58단계: 이 자리를 맡음 (다른 건축봇은 다른 자리로) — 자원이 모자라면 맡지 않음 (아래에서 풀어 둠)
    if (!miss.length) this.claim(id, `bp:${part.job.u}:${part.index}`, cx, cy, r, now, `🔨 ${def.name}`);
    if (d > BOTS.buildReach - 8) {
      r.goal = { x: cx, y: cy, near: BOTS.buildReach - 16 };
      b.task = `${label} · ${def.name}${euro(def.name)} 가는 중`;
      b.say = miss.length ? this.missingText(miss) : `🔨 ${def.name} 지으러 (${part.done}/${part.total})`;
      this.waitRes = miss.length ? miss[0][0] : "";
      // 자원이 모자라면 예약을 풀어 둠 (다른 봇이 맡을 수 있게)
      if (miss.length) this.releaseClaim(id);
      return true;
    }
    r.goal = undefined;
    // 30단계: 자리를 막은 나무·돌·광석은 캐서 치우고, 배치도에 없는 우리 건물은 철거 (설정에서 허용하면)
    if (this.clearSpot(b, r, now, part, label)) {
      this.touchClaim(id, now);
      return true;
    }
    if (miss.length) {
      b.task = `${label} · 재료 기다리는 중`;
      b.say = this.missingText(miss);
      this.waitRes = miss[0][0];
      this.releaseClaim(id);
      return true;
    }
    b.say = `🔨 ${def.name} 짓는 중 (${part.done}/${part.total})`;
    if (now < r.actAt) return true;
    r.actAt = now + BOTS.attackMs;
    const res = this.ctx.tryBuild(part.kind, part.tx, part.ty, { x: r.x, y: r.y });
    if ("ok" in res) {
      b.act = (b.act + 1) % 256;
      b.task = `${label} · ${def.name} 지음`;
      this.waitRes = "";
      this.releaseClaim(id);
      this.publishQueue();
    } else if ("wait" in res) {
      const m = Object.entries(res.wait) as [ResourceType, number][];
      b.say = this.missingText(m);
      this.waitRes = m[0]?.[0] ?? "";
    } else {
      // 자리가 막힘 → 건너뛰고 나중에 다시 (3번 막히면 이번 배치도에서는 빼기)
      this.markBlocked(part, now);
      b.say = `${def.name} 자리가 막혀서 나중에 (${res.blocked})`;
    }
    return true;
  }

  private missingText(miss: [ResourceType, number][]) {
    return `자원 부족: ${miss.map(([res, n]) => `${RESOURCE_TYPES[res]?.label ?? res} ${n}`).join(" · ")}`;
  }

  private idleNearBase(r: Runtime, now: number) {
    const base = this.ctx.base();
    if (Math.hypot(base.x - r.x, base.y - r.y) > 140) {
      r.goal = { x: base.x, y: base.y, near: 90 };
      return;
    }
    if (!r.goal && Math.random() < 0.05) {
      const a = Math.random() * Math.PI * 2;
      r.goal = { x: base.x + Math.cos(a) * 80, y: base.y + Math.sin(a) * 80, near: 12 };
    }
    void now;
  }

  // ── 채집봇 ──
  private thinkGatherer(id: string, b: Bot, r: Runtime, now: number) {
    const carried = Object.values(r.carry).reduce((a, n) => a + (n ?? 0), 0);
    b.carry = Math.min(255, carried);
    const night = this.ctx.night();
    // 53단계: 창고가 꽉 찬(storageCap) 자원 — 열쇠가 바뀔 때(창고 수가 꽉 참↔자리 남 으로 바뀔 때)만 다시 고름
    const full = this.fullResources();
    const fullKey = [...full].join(",");
    const changed = fullKey !== r.fullKey;
    if (changed) {
      r.fullKey = fullKey;
      r.allFull = undefined;
      // 고른 자원이 꽉 찼으면 바로 다른 자원으로 · 들고 있는 짐은 먼저 넣으러 감
      if (r.pick && full.has(r.pick.gives)) {
        r.pick = undefined;
        if (carried > 0) r.dropFirst = true;
      }
      // 들고 있던 짐 중 꽉 찼던 자원에 자리가 났으면 넣으러 감
      if ((Object.keys(r.carry) as ResourceType[]).some((res) => (r.carry[res] ?? 0) > 0 && !full.has(res) && r.prevFull?.has(res))) r.dropFirst = true;
      r.prevFull = full;
    }
    // 넣을 수 있는 짐 (꽉 차지 않은 자원)
    const droppable = (Object.keys(r.carry) as ResourceType[]).reduce((a, res) => a + (full.has(res) ? 0 : (r.carry[res] ?? 0)), 0);
    // 가득 찼으면 (또는 밤에 빛 밖이면 · 자원을 바꾸기 전에) 창고로
    const lit = this.ctx.isLit(r.x, r.y);
    // 58단계: 창고에 자리가 없는 짐은 손 한도에 세지 않음 — 그런 짐으로 손이 꽉 차도, 자리가 난 다른 자원은 계속 캠 (짐은 버리지 않음)
    if (droppable >= BOTS.carryMax || carried >= BOTS.carryMax * 2 || (carried > 0 && night && !lit) || (r.dropFirst && droppable > 0)) {
      // 36단계: 본진(창고)이 멀면 가까운 저장 건물에 (dropSpot = 가까운 창고, 없으면 본진)
      const drop = this.ctx.dropSpot(r.x, r.y);
      const d = Math.hypot(drop.x - r.x, drop.y - r.y);
      if (droppable <= 0 && !(carried > 0 && night && !lit)) {
        // 53단계: 손이 꽉 찼는데 들고 있는 것이 모두 창고에 자리가 없음 → 버리지 않고 창고 옆에서 기다림
        r.dropFirst = false;
        this.restFull(b, r, drop);
        return;
      }
      b.say = "";
      if (d > 70) {
        r.goal = { x: drop.x, y: drop.y, near: 50 };
        b.task = `창고로 옮기는 중 (${carried})`;
        return;
      }
      r.goal = undefined;
      r.dropFirst = false;
      const parts: string[] = [];
      const left: Partial<Record<ResourceType, number>> = {};
      for (const [res, n] of Object.entries(r.carry) as [ResourceType, number][]) {
        if (!n) continue;
        // 53단계: 넣을 자리가 없는 만큼은 버리지 않고 계속 들고 있음 (자리가 나면 넣음)
        const got = full.has(res) ? 0 : this.ctx.deposit(res, n);
        if (got > 0) parts.push(`${RESOURCE_TYPES[res].icon}+${got}`);
        if (n - got > 0) left[res] = n - got;
      }
      r.carry = left;
      b.carry = Math.min(255, Object.values(left).reduce((a, n) => a + (n ?? 0), 0));
      if (parts.length) this.ctx.float(r.x, r.y - 34, parts.join(" "), "#c8ffb0");
      b.task = "창고에 넣음";
      return;
    }
    if (now > r.skipAt) {
      r.skipNodes.clear();
      r.skipAt = now + 30_000;
      r.pick = undefined;
    }
    // 고를 자원: 팀이 정한 것 → 건축봇이 기다리는 것 → 가까운 것 (꽉 찬 자원은 건너뜀)
    const prefRaw = (this.ctx.state.bots.pref || this.gatherable(this.waitRes)) as ResourceType | "";
    const pref = prefRaw && full.has(prefRaw) ? "" : prefRaw;
    const base = this.ctx.base();
    const okSpot = (x: number, y: number) => !night || this.ctx.isLit(x, y);
    // 53단계: 고른 자원이 그대로 있으면 다시 찾지 않음 (밤·낮이 바뀌거나 꽉 참이 바뀌면 다시)
    let node = r.pick && !changed && !r.skipNodes.has(r.pick.id) && this.ctx.nodeAlive(r.pick.id) && (!night || okSpot(r.pick.x, r.pick.y)) && (!pref || r.pick.gives === pref) ? r.pick : null;
    if (!node && !r.allFull) node = this.ctx.findNode(r.x, r.y, base.x, base.y, BOTS.gatherRange, pref, okSpot, r.skipNodes, full);
    r.pick = node ?? undefined;
    if (!node) {
      // 53단계: 꽉 찬 자원을 빼서 없는 것 → 모든 자원이 꽉 참 (다음 창고 수 변화까지 다시 찾지 않음)
      if (r.allFull === undefined) r.allFull = full.size > 0 && !!this.ctx.findNode(r.x, r.y, base.x, base.y, BOTS.gatherRange, "", () => true, r.skipNodes);
      if (r.allFull) {
        this.restFull(b, r, this.ctx.dropSpot(r.x, r.y));
        return;
      }
      b.say = "";
      b.task = night ? "어두워서 빛 안에서 쉬는 중" : "캘 자원이 없어요";
      this.idleNearBase(r, now);
      return;
    }
    if (b.say === BOTS_FULL_SAY) b.say = "";
    r.node = node.id;
    const d = Math.hypot(node.x - r.x, node.y - r.y);
    const label = `${RESOURCE_TYPES[node.gives]?.label ?? node.gives} 캐는 중${pref && pref === node.gives ? " (우선)" : ""}`;
    if (d > PLAYER_RADIUS + node.r + BOTS.reach) {
      r.goal = { x: node.x, y: node.y, near: PLAYER_RADIUS + node.r + BOTS.reach - 6 };
      b.task = label;
      if (r.stuckMs > 3000) {
        // 못 가는 자원은 잠깐 빼기
        r.skipNodes.add(node.id);
        r.stuckMs = 0;
      }
      return;
    }
    r.goal = undefined;
    b.task = label;
    b.say = "";
    if (now < r.actAt) return;
    // 36단계: 채집은 3배 빠르게
    r.actAt = now + BOTS.gatherMs;
    this.face(b, node.x - r.x, node.y - r.y);
    const got = this.ctx.hitNode(node.id, id);
    if (got) {
      b.act = (b.act + 1) % 256;
      r.carry[got.gives] = (r.carry[got.gives] ?? 0) + got.amount;
    }
  }

  /** 53단계: 창고가 꽉 찬 자원 (팀 창고 = storageCap) */
  private fullResources(): Set<ResourceType> {
    const st = this.ctx.state as unknown as Record<string, number> & { storageCap: number };
    const out = new Set<ResourceType>();
    for (const res of GATHER_RES) if ((st[res] ?? 0) >= st.storageCap) out.add(res);
    return out;
  }

  /** 53단계: 모든 자원(또는 들고 있는 것)이 창고에 자리가 없음 → 창고 옆에서 쉬며 머리 위에 작게 표시 (자리가 나면 다시 일함) */
  private restFull(b: Bot, r: Runtime, drop: { x: number; y: number }) {
    b.task = "창고 꽉 참 · 쉬는 중";
    b.say = BOTS_FULL_SAY;
    if (Math.hypot(drop.x - r.x, drop.y - r.y) > 110) r.goal = { x: drop.x, y: drop.y, near: 80 };
    else r.goal = undefined;
  }

  /** 노드에서 캘 수 있는 자원만 (철은 철광석으로) */
  private gatherable(res: ResourceType | ""): ResourceType | "" {
    if (res === "wood" || res === "stone" || res === "ore" || res === "copper_ore" || res === "gold_ore" || res === "crystal_ore") return res;
    if (res === "iron") return "ore";
    if (res === "copper") return "copper_ore";
    if (res === "gold") return "gold_ore";
    if (res === "crystal") return "crystal_ore";
    return "";
  }

  // ── 호위봇 ──
  private thinkGuard(id: string, b: Bot, r: Runtime, now: number) {
    const base = this.ctx.base();
    const night = this.ctx.night();
    const humans = this.ctx.humans();
    // 지킬 곳: 밤에는 본진, 낮에는 가장 가까운 사람
    // 36단계: 밤에는 본진 앞쪽 (몬스터가 오는 쪽으로 guardFront 만큼)
    let anchor: { x: number; y: number } = base;
    if (night) {
      const dir = this.ctx.threatDir();
      if (dir) anchor = { x: base.x + dir.x * BOTS.guardFront, y: base.y + dir.y * BOTS.guardFront };
    }
    let anchorName = "본진";
    // 38단계: 유니콘 개인 호위봇은 밤낮 없이 주인을 따라다님
    const owner = this.ownerOf(b);
    if (owner) {
      anchor = owner;
      anchorName = "";
      r.follow = owner.id;
    } else if (!night && humans.length > 0) {
      // 혼자 다니는 사람 먼저 (둘레 BOTS.loneRadius 안 다른 사람이 가장 적은 사람 → 그중 가까운 사람)
      const others = (h: { x: number; y: number }) => humans.filter((o) => o !== h && Math.hypot(o.x - h.x, o.y - h.y) < BOTS.loneRadius).length;
      let best = humans[0];
      let bestN = others(best);
      for (const h of humans) {
        const n = others(h);
        if (n < bestN || (n === bestN && Math.hypot(h.x - r.x, h.y - r.y) < Math.hypot(best.x - r.x, best.y - r.y))) {
          best = h;
          bestN = n;
        }
      }
      anchor = best;
      anchorName = "";
      r.follow = best.id;
    }
    const range = night && !owner ? BOTS.defendRadius : BOTS.engage;
    const enemy = this.ctx.nearestEnemy(anchor.x, anchor.y, range + 40, true);
    b.say = "";
    if (enemy) {
      const d = Math.hypot(enemy.x - r.x, enemy.y - r.y);
      b.task = night && !owner ? "본진을 지키며 싸우는 중" : "싸우는 중";
      if (d > PLAYER_RADIUS + enemy.r + BOTS.reach) {
        r.goal = { x: enemy.x, y: enemy.y, near: PLAYER_RADIUS + enemy.r + BOTS.reach - 8 };
        return;
      }
      r.goal = undefined;
      if (now < r.actAt) return;
      r.actAt = now + BOTS.attackMs / (1 + (this.graceNow(id)?.aspd ?? 0));
      const kx = (enemy.x - r.x) / (d || 1);
      const ky = (enemy.y - r.y) / (d || 1);
      this.face(b, kx, ky);
      b.act = (b.act + 1) % 256;
      this.ctx.hitMonster(enemy.id, botDamage(b.lv, "guard") * this.cmdDmg(id), id, kx, ky);
      return;
    }
    b.task = owner ? "주인 곁을 지키는 중" : night ? "밤: 본진 지키는 중" : anchorName ? "본진 지키는 중" : "따라다니는 중";
    const d = Math.hypot(anchor.x - r.x, anchor.y - r.y);
    const keep = night && !owner ? 60 : BOTS.followDist;
    if (d > keep) r.goal = { x: anchor.x, y: anchor.y, near: keep * 0.6 };
    else r.goal = undefined;
  }

  // ── 36단계: 화살봇 ──
  /** 거리를 두고 쏨 · 가까이 오면 뒤로 · 호위봇 뒤 · 건물 부수기·원거리 몬스터 먼저 · 낮엔 사람 곁, 밤엔 성벽 안쪽 */
  private thinkArcher(id: string, b: Bot, r: Runtime, now: number) {
    const A = BOTS.archer;
    const base = this.ctx.base();
    const night = this.ctx.night();
    const humans = this.ctx.humans();
    let anchor: { x: number; y: number } = base;
    // 38단계: 유니콘 개인 화살봇은 밤낮 없이 주인을 따라다님
    const owner = this.ownerOf(b);
    if (owner) {
      anchor = owner;
      r.follow = owner.id;
    } else if (!night && humans.length > 0) {
      let best = humans[0];
      for (const h of humans) if (Math.hypot(h.x - r.x, h.y - r.y) < Math.hypot(best.x - r.x, best.y - r.y)) best = h;
      anchor = best;
      r.follow = best.id;
    } else if (night) {
      // 성벽 안쪽: 본진에서 몬스터 오는 쪽으로 조금만
      const dir = this.ctx.threatDir();
      if (dir) anchor = { x: base.x + dir.x * A.nightRadius * 0.5, y: base.y + dir.y * A.nightRadius * 0.5 };
    }
    b.say = "";
    // 대상: 사거리 안, 우선순위(건물 부수기·원거리) → 가까운 것
    const list = this.ctx.enemiesNear(r.x, r.y, A.range);
    let target: (typeof list)[number] | null = null;
    for (const e of list) if (!target || e.pri > target.pri || (e.pri === target.pri && e.dist < target.dist)) target = e;
    const closest = list.reduce<(typeof list)[number] | null>((a, e) => (!a || e.dist < a.dist ? e : a), null);
    // 너무 가까우면 뒤로 (본진·사람 쪽으로 섞어서)
    if (closest && closest.dist < A.retreat + closest.r) {
      let ax = r.x - closest.x;
      let ay = r.y - closest.y;
      const al = Math.hypot(ax, ay) || 1;
      const bx = anchor.x - r.x;
      const by = anchor.y - r.y;
      const bl = Math.hypot(bx, by) || 1;
      ax = ax / al + (bx / bl) * 0.4;
      ay = ay / al + (by / bl) * 0.4;
      const l = Math.hypot(ax, ay) || 1;
      r.goal = { x: r.x + (ax / l) * 90, y: r.y + (ay / l) * 90, near: 8 };
      b.task = "거리 두는 중";
    } else if (target) {
      // 호위봇이 싸우고 있으면 그 뒤 (호위봇 → 나, 적 반대쪽)
      const guard = this.nearestGuard(r.x, r.y, 400);
      if (guard) {
        const gx = guard.x - target.x;
        const gy = guard.y - target.y;
        const gl = Math.hypot(gx, gy) || 1;
        const sx = guard.x + (gx / gl) * A.behindGuard;
        const sy = guard.y + (gy / gl) * A.behindGuard;
        if (Math.hypot(sx - r.x, sy - r.y) > 40 && Math.hypot(sx - target.x, sy - target.y) <= A.range - 20) r.goal = { x: sx, y: sy, near: 20 };
        else r.goal = undefined;
      } else r.goal = undefined;
      b.task = night ? "성벽 안에서 쏘는 중" : "쏘는 중";
    }
    if (target && now >= r.actAt) {
      r.actAt = now + A.attackMs / (1 + (this.graceNow(id)?.aspd ?? 0));
      const d = target.dist || 1;
      const kx = (target.x - r.x) / d;
      const ky = (target.y - r.y) / d;
      this.face(b, kx, ky);
      b.act = (b.act + 1) % 256;
      this.ctx.broadcast("shot", { x1: Math.round(r.x), y1: Math.round(r.y), x2: Math.round(target.x), y2: Math.round(target.y), by: id });
      this.ctx.hitMonster(target.id, botDamage(b.lv, "archer") * this.cmdDmg(id), id, kx, ky);
    }
    if (target || (closest && closest.dist < A.retreat + closest.r)) return;
    // 싸울 게 없으면 자리로
    b.task = owner ? "주인 곁을 지키는 중" : night ? "밤: 성벽 안쪽 지키는 중" : "따라다니는 중";
    const d = Math.hypot(anchor.x - r.x, anchor.y - r.y);
    const keep = night && !owner ? 50 : BOTS.followDist + 30;
    if (d > keep) r.goal = { x: anchor.x, y: anchor.y, near: keep * 0.6 };
    else r.goal = undefined;
  }

  private nearestGuard(x: number, y: number, range: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bd = range;
    this.list.forEach((o) => {
      if (o.dead || o.role !== "guard") return;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < bd) {
        bd = d;
        best = { x: o.x, y: o.y };
      }
    });
    return best;
  }

  /** 36단계: 도발하는 호위봇 (몬스터가 먼저 노림) */
  taunters(): { id: string; x: number; y: number }[] {
    const out: { id: string; x: number; y: number }[] = [];
    this.list.forEach((o, id) => {
      if (!o.dead && o.role === "guard") out.push({ id, x: o.x, y: o.y });
    });
    return out;
  }

  private face(b: Bot, dx: number, dy: number) {
    const a = Math.atan2(dy, dx);
    b.face = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 255);
  }

  // ───────────────────────── 이동 · 길찾기 ─────────────────────────

  private move(b: Bot, r: Runtime, dtMs: number) {
    const g = r.goal;
    // 37단계: 건물 통과 끝 — 목적지에 닿았거나(건물 밖일 때) 건물을 지나 밖으로 나옴 · 4초 동안 건물에 못 들어갔으면
    if (r.ghost) {
      const inside = this.overlapsBuilding(r.x, r.y);
      if (inside) r.ghostIn = true;
      const done = !g || Math.hypot(g.x - r.x, g.y - r.y) <= g.near || r.ghostIn || this.ctx.now() - (r.ghostAt ?? 0) > 4000;
      if (done && !inside) this.setGhost(b, r, false);
    }
    if (!g) {
      r.stuckMs = 0;
      return;
    }
    const d = Math.hypot(g.x - r.x, g.y - r.y);
    if (d <= g.near) {
      r.goal = undefined;
      r.step = undefined;
      return;
    }
    const now = this.ctx.now();
    const pass = passesBuildings(b.role) || !!r.ghost;
    // 길찾기: 목표 칸이 바뀌었거나 1.5초마다 / 막혔을 때
    const gtx = Math.floor(g.x / TILE_SIZE);
    const gty = Math.floor(g.y / TILE_SIZE);
    const key = `${gtx},${gty}`;
    // 46단계: 막혔을 때 다시 찾기는 0.5초에 한 번 (예전엔 막혀 있는 동안 틱마다 길찾기 창을 새로 계산)
    const stuckRetry = r.stuckMs > 600 && now >= (r.stuckPathAt ?? 0);
    if (key !== r.pathKey || now >= r.pathAt || stuckRetry) {
      if (stuckRetry) r.stuckPathAt = now + 500;
      r.pathKey = key;
      r.pathAt = now + 1500;
      r.step = this.pathStep(r, r.x, r.y, g.x, g.y, false, pass);
    } else if (r.step && Math.hypot(r.step.x - r.x, r.step.y - r.y) < 10) {
      r.step = this.pathStep(r, r.x, r.y, g.x, g.y, true, pass);
    }
    const tgt = r.step && d > TILE_SIZE * 1.4 ? r.step : g;
    let ix = tgt.x - r.x;
    let iy = tgt.y - r.y;
    const l = Math.hypot(ix, iy) || 1;
    ix /= l;
    iy /= l;
    const spd = BOTS.speed * (r.fastUntil && now < r.fastUntil ? (r.fastMul ?? 1) : 1);
    const next = moveStep(r.x, r.y, { x: ix, y: iy }, (dtMs / 1000) || TICK_DT, pass ? this.passWorld : this.ctx.world, false, spd);
    const moved = Math.hypot(next.x - r.x, next.y - r.y);
    r.stuckMs = moved < spd * (dtMs / 1000) * 0.2 ? r.stuckMs + dtMs : Math.max(0, r.stuckMs - dtMs);
    // 37단계: 채집봇이 1.5초 넘게 제자리 — 건물 때문이면 건물 통과 (건축봇처럼 60% 투명), 나무·돌·맵 끝 때문이면 다른 자원으로
    if (b.role === "gatherer" && !pass && r.stuckMs > BOTS.ghostAfterMs) {
      const tryPass = moveStep(r.x, r.y, { x: ix, y: iy }, (dtMs / 1000) || TICK_DT, this.passWorld, false, BOTS.speed);
      if (Math.hypot(tryPass.x - r.x, tryPass.y - r.y) > moved + 0.5) {
        this.setGhost(b, r, true);
        r.pathKey = "";
      } else if (r.node) {
        r.skipNodes.add(r.node);
        r.goal = undefined;
        r.step = undefined;
        r.thinkAt = 0;
      }
      r.stuckMs = 0;
    }
    r.x = next.x;
    r.y = next.y;
    b.x = Math.round(next.x);
    b.y = Math.round(next.y);
    if (moved > 0.5) this.face(b, ix, iy);
    void PLAYER_SPEED;
  }

  /** 37단계: 건물 통과 켜기/끄기 */
  private setGhost(b: Bot, r: Runtime, on: boolean) {
    r.ghost = on;
    r.ghostIn = false;
    r.ghostAt = this.ctx.now();
    if (b.ghost !== on) b.ghost = on;
  }

  /** (x, y) 의 봇 몸이 건물 칸에 걸쳐 있나 */
  private overlapsBuilding(x: number, y: number): boolean {
    const rad = PLAYER_RADIUS - 2;
    const w = this.ctx.world;
    for (const [ox, oy] of [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]]) {
      if (w.isSolidTile(Math.floor((x + ox) / TILE_SIZE), Math.floor((y + oy) / TILE_SIZE), "player")) return true;
    }
    return false;
  }

  /** 길찾기 창 (WIN × WIN 칸) 안에서 플로우 필드로 다음 칸. 창 밖 목표면 창 가장자리 쪽으로 */
  /** 46단계: 이번 틱에 남은 생각 · 길 새로 계산 횟수 */
  private thinkLeft = 1;
  private pathLeft = 1;
  private pathStep(r: Runtime, x: number, y: number, gx: number, gy: number, reuse = false, pass = false): { x: number; y: number } | undefined {
    const tx = Math.floor(x / TILE_SIZE);
    const ty = Math.floor(y / TILE_SIZE);
    let gtx = Math.floor(gx / TILE_SIZE);
    let gty = Math.floor(gy / TILE_SIZE);
    // 46단계: 경유 칸만 다시 고를 때(reuse)는 목표가 같고 아직 지난 창 안이면 그 창을 그대로 씀 (봇이 두 칸 갈 때마다 다시 계산하던 것)
    const goalKey = `${gtx},${gty},${pass ? 1 : 0}`;
    if ((reuse || this.pathLeft <= 0) && r.pf && r.pfGoal === goalKey && r.pfOx !== undefined && r.pfOy !== undefined) {
      const lx = tx - r.pfOx;
      const ly = ty - r.pfOy;
      if (lx >= 1 && ly >= 1 && lx < WIN - 1 && ly < WIN - 1) {
        const st = r.pf.nextStep(lx, ly);
        if (st) return { x: (st.tx + r.pfOx + 0.5) * TILE_SIZE, y: (st.ty + r.pfOy + 0.5) * TILE_SIZE };
      }
    }
    // 목표가 멀면 창 안쪽 가장자리로 잘라서
    const half = WIN / 2 - 2;
    const ddx = gtx - tx;
    const ddy = gty - ty;
    const far = Math.max(Math.abs(ddx), Math.abs(ddy));
    if (far > half) {
      gtx = tx + Math.round((ddx / far) * half);
      gty = ty + Math.round((ddy / far) * half);
    }
    const ox = Math.floor((tx + gtx) / 2) - WIN / 2;
    const oy = Math.floor((ty + gty) / 2) - WIN / 2;
    const key = `${ox},${oy},${gtx},${gty},${pass ? 1 : 0}`;
    // 같은 창·목표면 다시 계산하지 않음. 주기적 새로 고침(reuse=false)은 한 틱에 한 봇만 (남은 봇은 지난 길로)
    const same = r.pfKey === key && !!r.pf;
    const refresh = !reuse && this.pathLeft > 0;
    if (!same || refresh) {
      // 한 틱에 새로 계산은 2번까지 — 넘으면 이번 틱은 목표로 곧장 (다음 틱에 계산)
      if (this.pathLeft <= -1) return undefined;
      this.pathLeft--;
      r.pf ??= new FlowField(WIN, WIN * 1.6);
      const blocked: number[] = [];
      const W = WIN;
      const tiles = Math.floor(this.ctx.mapPx() / TILE_SIZE);
      for (let j = 0; j < W; j++) {
        for (let i = 0; i < W; i++) {
          const ax = ox + i;
          const ay = oy + j;
          if (ax < 0 || ay < 0 || ax >= tiles || ay >= tiles || (!pass && this.ctx.world.isSolidTile(ax, ay, "player"))) blocked.push(j * W + i);
        }
      }
      // 나무·돌 (원형 장애물): 가운데 칸을 막힘으로
      const cxp = (ox + W / 2) * TILE_SIZE;
      const cyp = (oy + W / 2) * TILE_SIZE;
      this.ctx.world.forEachObstacleNear(cxp, cyp, (W / 2) * TILE_SIZE * 1.42, (oxp, oyp) => {
        const i = Math.floor(oxp / TILE_SIZE) - ox;
        const j = Math.floor(oyp / TILE_SIZE) - oy;
        if (i >= 0 && j >= 0 && i < W && j < W) blocked.push(j * W + i);
      });
      r.pf.setCells(blocked, []);
      r.pf.compute([{ x: (gtx - ox + 0.5) * TILE_SIZE, y: (gty - oy + 0.5) * TILE_SIZE }]);
      r.pfKey = key;
      r.pfOx = ox;
      r.pfOy = oy;
      r.pfGoal = goalKey;
    }
    const s = r.pf!.nextStep(tx - ox, ty - oy);
    if (!s) return undefined;
    return { x: (s.tx + ox + 0.5) * TILE_SIZE, y: (s.ty + oy + 0.5) * TILE_SIZE };
  }

  // ───────────────────────── 저장 ─────────────────────────

  save(): BotSave {
    const now = this.ctx.now();
    const bots: BotSave["bots"] = [];
    this.list.forEach((b, id) => {
      const r = this.rt.get(id);
      bots.push({ role: b.role as BotRole, x: Math.round(r?.x ?? b.x), y: Math.round(r?.y ?? b.y), hp: b.hp, dead: b.dead, respawnAt: b.dead && r ? Math.max(0, r.respawnAt - now) : 0, carry: r?.carry });
    });
    const t = this.ctx.state.bots;
    return { queue: this.queue.map((j) => ({ ...j, sk: [...j.sk] })), pref: t.pref, nextU: this.nextU, bots, unlocked: t.unlocked, roles: t.roles, allowUp: t.allowUp, allowMerge: t.allowMerge, reserve: t.reserve, allowClear: t.allowClear, autoMerge: t.autoMerge, rebuild: this.rebuild.map((x) => ({ ...x, at: Math.max(0, x.at - now) })) };
  }

  load(s: Partial<BotSave> | undefined) {
    this.queue = [];
    this.rebuild = [];
    this.list.clear();
    this.rt.clear();
    if (!s) return;
    const t = this.ctx.state.bots;
    t.unlocked = true; // 33단계: 예전 저장(잠긴 채 저장됨)도 열린 채로
    t.roles = typeof s.roles === "string" ? s.roles.split(",").filter(isBotRole).join(",") : "";
    this.setSettings({ allowUp: s.allowUp, allowMerge: s.allowMerge, reserve: s.reserve, allowClear: s.allowClear ?? true, autoMerge: s.autoMerge ?? true });
    for (const j of s.queue ?? []) {
      const sk = Array.isArray(j.sk) ? j.sk.filter((n) => Number.isInteger(n)) : [];
      // 36단계: 놓은 자리·돌림 (옛 저장은 없음 → 본진 기준)
      const pos: Pick<BlueprintJob, "ax" | "ay" | "r"> = {};
      if (Number.isInteger(j.ax) && Number.isInteger(j.ay)) {
        pos.ax = j.ax;
        pos.ay = j.ay;
      }
      if (Number.isInteger(j.r)) pos.r = (((j.r as number) % 4) + 4) % 4;
      // 50단계: 계속 키우기 · 다 지음 · 합친 횟수
      const grow: Pick<BlueprintJob, "g" | "f" | "mc"> = {};
      if (j.g === false) grow.g = false;
      if (j.f) grow.f = true;
      if (Number.isInteger(j.mc) && (j.mc as number) > 0) grow.mc = j.mc;
      Object.assign(pos, grow);
      if (isBlueprintId(j.id)) this.queue.push({ u: Number(j.u) || this.nextU++, id: j.id, p: !!j.p, sk, ...pos });
      else if (j.id === "custom") {
        const c = validateCustom(j.c);
        if (c) this.queue.push({ u: Number(j.u) || this.nextU++, id: "custom", c, p: !!j.p, sk, ...pos });
      }
    }
    this.nextU = Math.max(this.nextU, Number(s.nextU) || 1, ...this.queue.map((j) => j.u + 1));
    this.setPref(s.pref ?? "");
    // 50단계: 빈자리 다시 짓기 목록
    const now0 = this.ctx.now();
    for (const x of s.rebuild ?? []) {
      if (!x || !BUILDINGS[x.kind as BuildingKind] || !Number.isInteger(x.tx) || !Number.isInteger(x.ty)) continue;
      if (this.rebuild.length >= MERGE.rebuildMax) break;
      this.rebuild.push({ kind: x.kind, tx: x.tx, ty: x.ty, at: now0 + Math.max(0, Number(x.at) || 0) });
    }
    t.rebuildN = this.rebuild.length;
    const now = this.ctx.now();
    for (const sb of s.bots ?? []) {
      if (!BOT_ROLES[sb.role]) continue;
      const id = this.addBot(sb.role, { x: Number(sb.x) || this.ctx.base().x, y: Number(sb.y) || this.ctx.base().y });
      const b = this.list.get(id)!;
      const r = this.rt.get(id)!;
      b.hp = Math.max(1, Math.min(b.maxHp, Number(sb.hp) || b.maxHp));
      if (sb.carry) r.carry = { ...sb.carry };
      if (sb.dead) {
        b.dead = true;
        b.hp = 0;
        r.respawnAt = now + Math.max(1000, Number(sb.respawnAt) || BOTS.respawnMs);
      }
    }
    this.publishQueue(true);
  }
}

/** 34단계: 건물을 통과하는 봇 역할 (건축봇만 — 채집봇·호위봇은 건물에 막힘) */
export function passesBuildings(role: string): boolean {
  return BOT_PASS_ROLES.includes(role);
}

/** 받침에 맞는 "로/으로" (ㄹ 받침은 "로") */
function euro(word: string): string {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  if (c < 0 || c > 11171) return "로";
  const jong = c % 28;
  return jong === 0 || jong === 8 ? "로" : "으로";
}
