import {
  AI_CLASSES,
  AI_TEAM,
  aiName,
  aiPickPerk,
  aiStats,
  aiXpToNext,
  emptyAiPerks,
  isAiClass,
  PERK_IDS,
  perkLabel,
  type AiMemberData,
  BUILDINGS,
  BuildingKind,
  levelStats,
  MonsterKind,
  RIVAL,
  RIVAL_KEYS,
  RIVAL_PLAN,
  fortSpec,
  rivalBaseKind,
  rivalPlan,
  type FortSpec,
  RIVALS,
  RivalKey,
  RivalPlanItem,
  isRivalKey,
  OUTPOST,
  GUARD,
  REBUILD,
  rebuiltMult,
  outpostLayout,
  outpostMax,
  planItemCost,
  rivalLook,
  rivalMaxLevel,
  rivalUpgradeCost,
  TILE_SIZE,
} from "../../../shared/src/constants";
import type { SavedRival } from "../../../shared/src/save";
import type { MonsterSystem, RivalInfo } from "./MonsterSystem";

const T = TILE_SIZE;
/** 26단계: 전초기지 모양 (모두 같음) */
const OUTPOST_PARTS = outpostLayout();
const OUTPOST_KIND: Record<string, MonsterKind> = { wall: "rv_wall", turret: "rv_turret", flag: "rv_hut" };

/** 26단계: 전초기지 하나 (숫자 + 실제로 나타났으면 몬스터 id) */
export interface Outpost {
  n: number;
  /** 가운데 칸 · px */
  tx: number;
  ty: number;
  x: number;
  y: number;
  /** 깃발 체력 비율 (숫자일 때) */
  core: number;
  loaded: boolean;
  ids: Map<number, string>;
  byId: Map<string, number>;
  /** 부서진 벽·포탑 (다시 짓지 않음) */
  broken: Set<number>;
  /** 맞닿아 싸우는 마을 */
  war: RivalKey | null;
}

/** 계획 칸 역할 → 몬스터 종류 */
const ROLE_KIND: Record<RivalPlanItem["role"], MonsterKind> = {
  hall: "rv_hall",
  hut: "rv_hut",
  wall: "rv_wall",
  door: "rv_door",
  turret: "rv_turret",
  trap: "rv_trap",
};

/** 24단계: AI 플레이어 한 명 (숫자 + 실제로 나타났으면 몬스터 id) */
export interface AiMember extends AiMemberData {
  id?: string;
  /** 쓰러짐: 이 시각에 본부에서 다시 나옴 */
  deadUntil: number;
  /** 27단계: 전초기지를 지키러 나가 있음 (우리가 그 영토에 들어와 공격할 때만) */
  away: boolean;
  /** 지키는 전초기지 번호 · 돌아가는 시각 */
  guardOp?: number;
  guardUntil?: number;
}

export interface RivalContext {
  monsters: MonsterSystem;
  /** 게임 시각 (ms) */
  now(): number;
  /** 살아 있는 플레이어 위치 */
  playerSpots(): { x: number; y: number }[];
  /** 벽이 생기거나 없어짐 → 몬스터 길찾기 다시 */
  onSolidChanged(): void;
  /** 촌장 집이 무너짐 (by: 플레이어 sessionId) */
  onHallDown(v: RivalVillage, by: string): void;
  /** 화면 알림 */
  broadcast(type: string, message: unknown): void;
  /** 26단계 전초기지: 지을 수 있는 자리인가 (px) · 뻗어 나갈 방향 (toward=false 면 그곳에서 멀어지게) */
  outpostSpotOk?(x: number, y: number, rTiles: number): boolean;
  outpostGoal?(v: RivalVillage): { x: number; y: number; toward: boolean } | null;
  onOutpostBuilt?(v: RivalVillage, op: Outpost): void;
  /** 플레이어가 깃발을 부숨 */
  onOutpostDown?(v: RivalVillage, op: Outpost, by: string): void;
  /** AI 끼리 싸움에서 짐 */
  onOutpostLost?(v: RivalVillage, op: Outpost, winner: RivalVillage): void;
  onWar?(a: RivalVillage, b: RivalVillage, x: number, y: number): void;
}

/** AI 마을 하나 */
export interface RivalVillage {
  key: RivalKey;
  /** 몬스터 schema.team (1~6) */
  team: number;
  /** 촌장 집 가운데 = 칸 모서리 (hx, hy) */
  hx: number;
  hy: number;
  cx: number;
  cy: number;
  /** 지금 세기 (모험: 고정 · 생존: 날마다 오름) */
  mult: number;
  /** 25단계: 요새 모양을 정한 세기 (생존은 최고 세기로 고정) · 기지 계획 · 요새 크기 */
  fortMult: number;
  plan: RivalPlanItem[];
  fort: FortSpec;
  points: number;
  built: number;
  level: number;
  /** 계획 칸 번호 → 다시 짓는 시각 (게임 ms) */
  destroyed: Map<number, number>;
  hallFrac: number;
  surrendered: boolean;
  /** 실제로 나타나 있음 */
  loaded: boolean;
  /** 계획 칸 번호 → 몬스터 id */
  ids: Map<number, string>;
  byId: Map<string, number>;
  /** 24단계: AI 플레이어 4명 (전사·사냥꾼·건축가·채집가) */
  members: AiMember[];
  /** 생존 모드: 조용한 날 (이 날짜 전까지 아무것도 안 함) */
  quietUntilDay: number;
  /** 지난 숫자 성장 시각 */
  simAt: number;
  /** 지금 세기로 적용한 레벨 (바뀌면 실제 건물 능력치 다시) */
  appliedLevel: number;
  appliedMult: number;
  /** 26단계: 전초기지 · 다음 전초기지 시각 · 다음 번호 · 처음에 바로 지을 수 (센 마을) */
  outposts: Outpost[];
  /** 27단계: 촌장 집이 무너진 횟수 (생존 악몽: 확정 장비 등급이 한 단계씩 낮아짐) · 재건한 횟수 (모험: 세기 +1씩) */
  hallDowns: number;
  rebuilds: number;
  outpostAt: number;
  outpostSeq: number;
  outpostHead: number;
}

/**
 * 22단계: AI 라이벌 마을들.
 * - 숫자 성장: simEveryMs 마다 자원 포인트를 벌고 → 부서진 건물 다시 짓기 → 계획 다음 칸 짓기 → 업그레이드 (우리보다 싸게)
 * - 가까이 오면(loadDist) 그 숫자만큼 실제 기지(구조물 몬스터) + AI 플레이어 4명이 나타나고, 모두 멀어지면(unloadDist) 사라져 다시 숫자로
 * - 24단계: AI 플레이어는 멀리 있으면 분당 경험치로 레벨업 (레벨업마다 능력), 가까이 있으면 채집·사냥·건설 경험치도
 * - 벽·집·포탑은 칸을 막음 (플레이어는 문도 못 지나감, 주민·몬스터는 문을 지나감)
 */
export class RivalSystem {
  readonly villages: RivalVillage[] = [];
  /** 막힌 칸 "tx,ty" → 문인가 */
  private solid = new Map<string, boolean>();
  private loadTimer = 0;
  /** 생존 모드: 늘 실제로 (맵이 작음) */
  alwaysLoaded = false;
  /** 25단계: 새 마을은 세기만큼 지어진 요새로 시작 (모험 모드) */
  headStart = false;
  /** 쓰러진 AI 플레이어가 본부에서 다시 나오는 시간 */
  respawnMs = RIVAL.residentRespawnMs;
  /** 26단계: 전초기지로 영토 확장 (모험 · 생존 악몽) · 생존 맵 크기 수치 */
  outpostsOn = false;
  survivalOutposts = false;
  /** 테스트: AI 끼리 싸움 빠르게 */
  warMul = 1;
  /** 몬스터 id → AI 플레이어 */
  private memberById = new Map<string, { v: RivalVillage; mb: AiMember }>();

  constructor(private ctx: RivalContext) {
    ctx.monsters.aiHooks = { xp: (id, amount) => this.aiXp(id, amount) };
  }

  /** 마을 추가 (위치는 촌장 집 가운데 칸 모서리) */
  add(key: RivalKey, hx: number, hy: number, mult: number, saved?: SavedRival, fortMult = mult): RivalVillage {
    const now = this.ctx.now();
    const plan = rivalPlan(fortMult);
    const v: RivalVillage = {
      key, team: RIVAL_KEYS.indexOf(key) + 1, hx, hy, cx: hx * T, cy: hy * T, mult, fortMult, plan, fort: fortSpec(fortMult),
      points: RIVAL.startPoints, built: 1, level: 1, destroyed: new Map(), hallFrac: 1, surrendered: false,
      loaded: false, ids: new Map(), byId: new Map(), members: AI_CLASSES.map((cls) => ({ cls, level: 1, xp: 0, perks: emptyAiPerks(), deadUntil: 0, away: false })),
      quietUntilDay: 0, simAt: now, appliedLevel: 1, appliedMult: mult, hallDowns: 0, rebuilds: 0,
      outposts: [], outpostAt: now + this.outpostEvery(), outpostSeq: 0, outpostHead: 0,
    };
    if (saved) {
      v.points = Math.max(0, Number(saved.points) || 0);
      v.built = Math.max(1, Math.min(plan.length, saved.built | 0));
      v.level = Math.max(1, Math.min(rivalMaxLevel(mult), saved.level | 0));
      for (const [i, left] of saved.destroyed ?? []) {
        if (Number.isInteger(i) && i > 0 && i < v.built) v.destroyed.set(i, now + Math.max(0, Number(left) || 0));
      }
      v.hallFrac = Math.max(0.05, Math.min(1, Number(saved.hall) || 1));
      v.surrendered = saved.surrendered === true;
      v.quietUntilDay = saved.quietUntilDay ?? 0;
      v.hallDowns = Math.max(0, saved.hallDowns ?? 0);
      v.rebuilds = Math.max(0, Math.min(REBUILD.maxTimes, saved.rebuilds ?? 0));
      if (v.rebuilds > 0) v.mult = rebuiltMult(mult, v.rebuilds);
      for (const t of saved.team ?? []) {
        if (!Array.isArray(t) || !isAiClass(t[0])) continue;
        const mb = v.members.find((q) => q.cls === t[0]);
        if (!mb) continue;
        mb.level = Math.max(1, Math.min(AI_TEAM.maxLevel, t[1] | 0));
        mb.xp = Math.max(0, Number(t[2]) || 0);
        const perks = Array.isArray(t[3]) ? t[3] : [];
        mb.perks = PERK_IDS.map((_id, i) => Math.max(0, Math.min(9, perks[i] | 0)));
      }
      // 26단계: 전초기지
      for (const o of v.surrendered ? [] : saved.outposts ?? []) {
        if (Array.isArray(o) && Number.isInteger(o[1]) && Number.isInteger(o[2])) this.makeOutpost(v, o[1], o[2], Math.max(0.05, Math.min(1, Number(o[3]) || 1)), o[0] | 0);
      }
      if (typeof saved.outpostIn === "number") v.outpostAt = now + Math.max(0, saved.outpostIn);
      v.outpostSeq = Math.max(v.outpostSeq, saved.outpostSeq ?? 0);
    }
    else if (this.headStart) {
      // 25단계: 세기가 높은 마을은 이미 어느 정도 쌓은 요새로 시작 (×2 0% → ×12 50%)
      v.built = Math.max(1, Math.floor(plan.length * Math.max(0, (fortMult - 2) / 20)));
      // 26단계: 센 마을은 전초기지도 몇 개 (자리는 첫 성장 계산 때 고름)
      v.outpostHead = Math.floor(Math.max(0, mult - 2) / OUTPOST.headStartPer);
    }
    v.appliedLevel = v.level;
    this.villages.push(v);
    return v;
  }

  toSave(): SavedRival[] {
    const now = this.ctx.now();
    return this.villages.map((v) => {
      if (v.loaded) this.captureHall(v);
      return {
        key: v.key, points: Math.round(v.points), built: v.built, level: v.level,
        destroyed: [...v.destroyed].map(([i, at]) => [i, Math.max(0, Math.round(at - now))] as [number, number]),
        hall: Math.round(v.hallFrac * 1000) / 1000, surrendered: v.surrendered,
        quietUntilDay: v.quietUntilDay || undefined,
        hallDowns: v.hallDowns || undefined,
        rebuilds: v.rebuilds || undefined,
        team: v.members.map((mb) => [mb.cls, mb.level, Math.round(mb.xp), [...mb.perks]] as [string, number, number, number[]]),
        outposts: v.outposts.map((op) => [op.n, op.tx, op.ty, Math.round(this.coreOf(op) * 1000) / 1000] as [number, number, number, number]),
        outpostIn: Math.max(0, Math.round(v.outpostAt - now)),
        outpostSeq: v.outpostSeq,
      };
    });
  }

  static readSaved(list: unknown): Map<RivalKey, SavedRival> {
    const out = new Map<RivalKey, SavedRival>();
    if (!Array.isArray(list)) return out;
    for (const s of list) if (s && typeof s === "object" && isRivalKey((s as SavedRival).key)) out.set((s as SavedRival).key as RivalKey, s as SavedRival);
    return out;
  }

  get(team: number) {
    return this.villages.find((v) => v.team === team);
  }

  // ───────────────────────── 충돌 ─────────────────────────

  /** 이 칸이 AI 마을 건물로 막혔나 (플레이어는 문도 막힘) */
  solidAt(tx: number, ty: number, mover: "player" | "monster"): boolean {
    const door = this.solid.get(`${tx},${ty}`);
    if (door === undefined) return false;
    return mover === "player" || !door;
  }

  /** 36단계: 이 칸이나 바로 옆(pad 칸)에 AI 마을 건물이 있나 (그 땅에 지을 때 막는 곳) */
  buildingNear(tx: number, ty: number, pad = 1): boolean {
    for (let dy = -pad; dy <= pad; dy++) for (let dx = -pad; dx <= pad; dx++) if (this.solid.has(`${tx + dx},${ty + dy}`)) return true;
    return false;
  }

  /** 길찾기용 막힌 칸 */
  *blockedCells(mapTiles: number): Iterable<number> {
    for (const [k, door] of this.solid) {
      if (door) continue;
      const [tx, ty] = k.split(",").map(Number);
      yield ty * mapTiles + tx;
    }
  }

  /** (x, y) 가 이 마을 영역 안인가 */
  territoryOf(x: number, y: number): RivalVillage | null {
    const ro = this.opTerritory() * T;
    for (const v of this.villages) {
      const r = v.fort.territory * T;
      if (Math.abs(v.cx - x) < r && Math.abs(v.cy - y) < r && Math.hypot(v.cx - x, v.cy - y) < r) return v;
      for (const op of v.outposts) if (Math.abs(op.x - x) < ro && Math.abs(op.y - y) < ro && Math.hypot(op.x - x, op.y - y) < ro) return v;
    }
    return null;
  }

  /** 26단계: 전초기지 성벽 둘레 (자원·진지 몬스터가 안 생김) */
  outpostNear(x: number, y: number, pad = 0): boolean {
    const ro = (OUTPOST.wallR + 3 + pad) * T;
    for (const v of this.villages) for (const op of v.outposts) if (Math.abs(op.x - x) < ro && Math.abs(op.y - y) < ro) return true;
    return false;
  }

  /** 26단계: 이 자리의 전초기지 (영역 안) */
  outpostAt(x: number, y: number): { v: RivalVillage; op: Outpost } | null {
    const ro = this.opTerritory() * T;
    for (const v of this.villages) for (const op of v.outposts) if (Math.hypot(op.x - x, op.y - y) < ro) return { v, op };
    return null;
  }

  /** 자원·진지가 생기면 안 되는 자리 (요새 크기 + pad 칸) */
  nearAny(x: number, y: number, pad = 0): boolean {
    for (const v of this.villages) {
      const r = (v.fort.clear + pad) * T;
      if (Math.abs(v.cx - x) < r && Math.abs(v.cy - y) < r) return true;
      const ro = (OUTPOST.wallR + 3 + pad) * T;
      for (const op of v.outposts) if (Math.abs(op.x - x) < ro && Math.abs(op.y - y) < ro) return true;
    }
    return false;
  }

  private tilesOf(v: RivalVillage, it: RivalPlanItem): { tx: number; ty: number }[] {
    if (it.role === "hall") return [{ tx: v.hx - 1, ty: v.hy - 1 }, { tx: v.hx, ty: v.hy - 1 }, { tx: v.hx - 1, ty: v.hy }, { tx: v.hx, ty: v.hy }];
    return [{ tx: v.hx + it.dx, ty: v.hy + it.dy }];
  }

  private setSolid(v: RivalVillage, it: RivalPlanItem, on: boolean) {
    if (it.role === "trap") return;
    for (const t of this.tilesOf(v, it)) {
      const k = `${t.tx},${t.ty}`;
      if (on) this.solid.set(k, it.role === "door");
      else this.solid.delete(k);
    }
    this.ctx.onSolidChanged();
  }

  // ───────────────────────── 능력치 (세기 · 레벨) ─────────────────────────

  armor(v: RivalVillage) {
    return 1 + (v.mult - 1) * RIVAL.armorPerMult;
  }

  /** 계획 칸 하나의 체력 · 그림 · 포탑/함정 */
  statsOf(v: RivalVillage, it: RivalPlanItem) {
    const lvl = it.role === "hut" ? 1 : v.level;
    const ls = levelStats(lvl);
    const look = rivalLook(it, v.level, v.fortMult);
    const base = rivalBaseKind(it, lvl);
    let maxHp: number;
    if (it.role === "hall") maxHp = RIVAL.hallHp * levelStats(v.level).hp * v.mult;
    else maxHp = (BUILDINGS[base as BuildingKind]?.maxHp ?? 150) * ls.hp * v.mult * RIVAL.buildingHpMul;
    const info: Omit<RivalInfo, "hitAt"> = { team: v.team, role: "bld", armor: this.armor(v) };
    if (it.role === "turret") info.turret = { range: RIVAL.turretRange * ls.range, cooldownMs: RIVAL.turretCooldownMs, damage: Math.round(RIVAL.turretDamage * ls.damage * v.mult) };
    if (it.role === "trap") info.trap = { radius: RIVAL.trapRadius, cooldownMs: RIVAL.trapCooldownMs, damage: Math.round(RIVAL.trapDamage * ls.damage * v.mult) };
    return { maxHp: Math.min(RIVAL.hpCap, Math.round(maxHp)), look: it.role === "hall" && v.surrendered ? "ruined" : look, lv: lvl, info };
  }

  /** AI 플레이어 능력치 (레벨 · 능력 · 세기) */
  memberStats(v: RivalVillage, mb: AiMember) {
    return aiStats(mb.cls, mb.level, mb.perks, v.mult);
  }

  // ───────────────────────── 24단계: AI 플레이어 경험치 · 레벨업 ─────────────────────────

  /** 실제로 나타난 AI 가 채집·사냥·건설로 번 경험치 */
  giveXpTo(id: string, amount: number) {
    this.aiXp(id, amount);
  }

  private aiXp(id: string, amount: number) {
    const e = this.memberById.get(id);
    if (e) this.giveXp(e.v, e.mb, amount);
  }

  /** 경험치 → 레벨업 (레벨업마다 능력 하나: 직업에 맞는 것 먼저) */
  giveXp(v: RivalVillage, mb: AiMember, amount: number) {
    if (mb.level >= AI_TEAM.maxLevel) return;
    mb.xp += amount;
    let up = 0;
    let last = "";
    while (mb.level < AI_TEAM.maxLevel && mb.xp >= aiXpToNext(mb.level)) {
      mb.xp -= aiXpToNext(mb.level);
      mb.level++;
      up++;
      const perk = aiPickPerk(mb.cls, mb.perks);
      if (perk) {
        mb.perks[PERK_IDS.indexOf(perk)]++;
        last = perkLabel(perk);
      }
    }
    if (mb.level >= AI_TEAM.maxLevel) mb.xp = 0;
    if (up === 0 || !mb.id) return;
    // 실제로 나타나 있으면 능력치 다시 + 머리 위 알림
    this.ctx.monsters.updateAi(mb.id, this.memberStats(v, mb), mb.level);
    const pos = this.ctx.monsters.posOf(mb.id);
    if (pos) this.ctx.broadcast("float", { x: Math.round(pos.x), y: Math.round(pos.y - 46), text: `⬆️ ${aiName(mb.cls, mb.level)}${last ? ` · ${last}` : ""}`, color: "#ffe066" });
  }

  /** 쓰러진 AI 플레이어 정보 (처치 경험치) */
  memberOf(id: string): { v: RivalVillage; mb: AiMember } | undefined {
    return this.memberById.get(id);
  }

  /** 디버그 · 테스트: 팀 상태 */
  teamInfo(v: RivalVillage) {
    return v.members.map((mb) => ({ cls: mb.cls, level: mb.level, xp: Math.round(mb.xp), perks: mb.perks.reduce((a, b) => a + b, 0), id: mb.id ?? null, dead: !mb.id && mb.deadUntil > this.ctx.now(), away: mb.away, ai: mb.id ? this.ctx.monsters.aiDebug(mb.id) : null }));
  }

  // ───────────────────────── 매 틱 ─────────────────────────

  update(dtMs: number, incomeMul = 1) {
    const now = this.ctx.now();
    // 불러오기/내리기 (0.5초마다)
    this.loadTimer -= dtMs;
    const checkLoad = this.loadTimer <= 0;
    if (checkLoad) this.loadTimer = 500;
    const players = checkLoad ? this.ctx.playerSpots() : [];
    for (const v of this.villages) {
      if (checkLoad) {
        let near = Infinity;
        for (const p of players) near = Math.min(near, Math.hypot(p.x - v.cx, p.y - v.cy));
        if (!v.loaded && (this.alwaysLoaded || near <= RIVAL.loadDist)) this.load(v);
        else if (v.loaded && !this.alwaysLoaded && near > RIVAL.unloadDist) this.unload(v);
        // 25단계: 포탑·함정은 누군가 요새 둘레(함정 띠 + 포탑 사거리)에 있을 때만 계산
        let awake = v.loaded && near <= v.fort.trapR * T + RIVAL.turretRange * 1.6 + 120;
        // 26단계: 전초기지도 가까이 가면 나타남 (멀면 숫자로만)
        for (const op of v.outposts) {
          let d = Infinity;
          for (const p of players) d = Math.min(d, Math.hypot(p.x - op.x, p.y - op.y));
          if (!op.loaded && (this.alwaysLoaded || d <= RIVAL.loadDist)) this.loadOutpost(v, op);
          else if (op.loaded && !this.alwaysLoaded && d > RIVAL.unloadDist) this.unloadOutpost(op);
          if (op.loaded && d <= (OUTPOST.wallR + 2) * T + RIVAL.turretRange * 1.6) awake = true;
        }
        this.ctx.monsters.setRivalAwake(v.team, awake);
      }
      if (v.surrendered) continue;
      if (now - v.simAt >= RIVAL.simEveryMs) {
        const dt = now - v.simAt;
        v.simAt = now;
        this.simulate(v, dt, incomeMul);
      }
      if (v.loaded) this.updateLoaded(v, now, dtMs);
    }
  }

  /** 숫자 성장: 포인트 벌기 → 다시 짓기 → 새로 짓기 → 업그레이드 */
  simulate(v: RivalVillage, dtMs: number, incomeMul = 1) {
    const now = this.ctx.now();
    // 24단계: AI 플레이어 숫자 경험치 (분당)
    const xp = ((AI_TEAM.xpPerMin + v.mult * AI_TEAM.xpPerMult) * incomeMul * dtMs) / 60_000;
    for (const mb of v.members) this.giveXp(v, mb, xp);
    // 25단계: 요새가 클수록 (계획 칸 수) 벌이도 그만큼 — 비슷한 속도로 완성
    const sizeMul = v.plan.length / RIVAL_PLAN.length;
    v.points += (RIVAL.incomePerMin * (1 + Math.min(v.built, RIVAL_PLAN.length) * RIVAL.incomePerBuilding) * sizeMul * incomeMul * dtMs) / 60_000;
    for (let step = 0; step < 6; step++) {
      // 1) 부서진 것 다시 짓기 (가장 오래된 것부터)
      let rebuilt = false;
      for (const [i, at] of v.destroyed) {
        if (now < at) continue;
        const cost = planItemCost(v.plan[i]) * RIVAL.rebuildCostMul;
        if (v.points < cost) break;
        v.points -= cost;
        v.destroyed.delete(i);
        if (v.loaded) this.spawnItem(v, i);
        rebuilt = true;
        break;
      }
      if (rebuilt) continue;
      // 2) 계획 다음 칸
      if (v.built < v.plan.length) {
        const cost = planItemCost(v.plan[v.built]);
        if (v.points >= cost) {
          v.points -= cost;
          v.built++;
          // 24단계: 새로 지은 건물은 조금만 지어진 채로 → 건축가가 두드려 완성
          if (v.loaded) this.spawnItem(v, v.built - 1, AI_TEAM.newBuildingFrac);
          continue;
        }
        // 벽을 어느 정도 두르기 전에는 업그레이드보다 짓기 먼저
        if (v.built < 30) break;
      }
      // 3) 업그레이드
      if (v.level < rivalMaxLevel(v.mult)) {
        const cost = rivalUpgradeCost(v.built, v.level, v.plan);
        if (v.points >= cost) {
          v.points -= cost;
          v.level++;
          continue;
        }
      }
      break;
    }
    if (v.loaded && (v.level !== v.appliedLevel || v.mult !== v.appliedMult)) this.applyStats(v);
    this.growOutposts(v, now);
    this.outpostWar(v, dtMs);
  }

  // ───────────────────────── 26단계: 전초기지 (영토 확장) ─────────────────────────

  private opTerritory() {
    return this.survivalOutposts ? OUTPOST.survival.territory : OUTPOST.territory;
  }
  private opStep() {
    return this.survivalOutposts ? OUTPOST.survival.step : OUTPOST.step;
  }
  private outpostEvery() {
    if (this.survivalOutposts) return OUTPOST.survival.everyMs;
    return OUTPOST.everyMinMs + Math.random() * (OUTPOST.everyMaxMs - OUTPOST.everyMinMs);
  }

  /** 숫자 깃발 체력 (나타나 있으면 실제 깃발) */
  coreOf(op: Outpost): number {
    const id = op.ids.get(0);
    const st = id ? this.ctx.monsters.rivalState(id) : null;
    if (st) op.core = Math.max(0.01, st.hp / Math.max(1, st.maxHp));
    return op.core;
  }

  private makeOutpost(v: RivalVillage, tx: number, ty: number, core = 1, n = -1): Outpost {
    const op: Outpost = {
      n: n >= 0 ? n : v.outpostSeq, tx, ty, x: (tx + 0.5) * T, y: (ty + 0.5) * T, core, loaded: false,
      ids: new Map(), byId: new Map(), broken: new Set(), war: null,
    };
    v.outpostSeq = Math.max(v.outpostSeq, op.n + 1);
    v.outposts.push(op);
    return op;
  }

  /** 다음 전초기지 짓기 (시간이 되면, 계획을 어느 정도 지었으면) */
  private growOutposts(v: RivalVillage, now: number) {
    if (!this.outpostsOn || v.surrendered) return;
    const max = outpostMax(v.mult, this.survivalOutposts);
    while (v.outpostHead > 0 && v.outposts.length < max) {
      v.outpostHead--;
      const spot = this.pickOutpostSpot(v);
      if (spot) this.makeOutpost(v, spot.tx, spot.ty);
    }
    v.outpostHead = 0;
    if (now < v.outpostAt) return;
    if (v.outposts.length >= max || v.built < v.plan.length * OUTPOST.startBuiltFrac) {
      v.outpostAt = now + 30_000;
      return;
    }
    v.outpostAt = now + this.outpostEvery();
    this.buildOutpostNow(v);
  }

  /** 전초기지 하나 바로 (자리가 없으면 null) */
  buildOutpostNow(v: RivalVillage): Outpost | null {
    if (v.surrendered || v.outposts.length >= outpostMax(v.mult, this.survivalOutposts)) return null;
    const spot = this.pickOutpostSpot(v);
    if (!spot) return null;
    const op = this.makeOutpost(v, spot.tx, spot.ty);
    this.ctx.onOutpostBuilt?.(v, op);
    return op;
  }

  /**
   * 자리 고르기: 본진 · 지은 전초기지 둘레 16방향 후보 중 목표 쪽 (모험: 가장 가까운 이웃 마을, 생존: 우리 기지에서 먼 쪽).
   * 내 영역과 너무 겹치지 않게, 다른 마을 요새 · 전초기지 성벽과는 떨어지게
   */
  pickOutpostSpot(v: RivalVillage): { tx: number; ty: number } | null {
    const terr = this.opTerritory();
    const step = this.opStep();
    const goal = this.ctx.outpostGoal?.(v) ?? null;
    const anchors: { tx: number; ty: number; d: number }[] = [{ tx: v.hx, ty: v.hy, d: Math.max(step, v.fort.territory + terr - 2) }];
    for (const op of v.outposts) anchors.push({ tx: op.tx, ty: op.ty, d: step });
    let best: { tx: number; ty: number } | null = null;
    let bestScore = -Infinity;
    const dirs = 16;
    const turn = Math.random() * ((Math.PI * 2) / dirs);
    for (const a of anchors) {
      for (let k = 0; k < dirs; k++) {
        const ang = turn + (k / dirs) * Math.PI * 2;
        const tx = Math.round(a.tx + Math.cos(ang) * a.d);
        const ty = Math.round(a.ty + Math.sin(ang) * a.d);
        if (Math.hypot(tx - v.hx, ty - v.hy) < v.fort.territory + terr - 4) continue;
        if (v.outposts.some((op) => Math.hypot(op.tx - tx, op.ty - ty) < step - 4)) continue;
        let clash = false;
        for (const w of this.villages) {
          if (w === v) continue;
          if (Math.hypot(w.hx - tx, w.hy - ty) < w.fort.clear + OUTPOST.wallR + 4) clash = true;
          for (const op of w.outposts) if (Math.hypot(op.tx - tx, op.ty - ty) < OUTPOST.wallR * 2 + 8) clash = true;
          if (clash) break;
        }
        if (clash) continue;
        const x = (tx + 0.5) * T;
        const y = (ty + 0.5) * T;
        if (this.ctx.outpostSpotOk && !this.ctx.outpostSpotOk(x, y, OUTPOST.wallR + 3)) continue;
        let score = Math.random() * 2;
        if (goal) {
          const d = Math.hypot(goal.x - x, goal.y - y) / T;
          score += goal.toward ? -d : d;
        }
        if (score > bestScore) {
          bestScore = score;
          best = { tx, ty };
        }
      }
    }
    return best;
  }

  private outpostPartPos(op: Outpost, i: number) {
    const p = OUTPOST_PARTS[i];
    return { tx: op.tx + p.dx, ty: op.ty + p.dy };
  }

  private setSolidTile(tx: number, ty: number, on: boolean) {
    const k = `${tx},${ty}`;
    if (on) this.solid.set(k, false);
    else this.solid.delete(k);
  }

  /** 전초기지 부분 하나의 능력치 (벽·포탑은 본진 계획의 같은 역할 · 깃발은 촌장 집 × coreHpMul) */
  private outpostStats(v: RivalVillage, i: number) {
    const part = OUTPOST_PARTS[i];
    if (part.role === "flag") {
      const maxHp = Math.min(RIVAL.hpCap, Math.round(RIVAL.hallHp * levelStats(v.level).hp * v.mult * OUTPOST.coreHpMul));
      return { maxHp, look: `rv_${v.key}_flag`, lv: v.level, info: { team: v.team, role: "bld" as const, armor: this.armor(v) } };
    }
    const tmpl = v.plan.find((it) => it.role === part.role && it.part) ?? ({ role: part.role, dx: 0, dy: 0, look: part.role === "turret" ? "arrow_turret" : "wood_wall", part: part.role === "turret" ? "tower" : "wall" } as RivalPlanItem);
    return this.statsOf(v, tmpl);
  }

  private loadOutpost(v: RivalVillage, op: Outpost) {
    if (v.surrendered) return;
    op.loaded = true;
    for (let i = 0; i < OUTPOST_PARTS.length; i++) {
      if (op.broken.has(i)) continue;
      const st = this.outpostStats(v, i);
      const t = this.outpostPartPos(op, i);
      const hp = i === 0 ? Math.max(1, Math.round(st.maxHp * op.core)) : st.maxHp;
      const id = this.ctx.monsters.spawnRival({ kind: OUTPOST_KIND[OUTPOST_PARTS[i].role], x: (t.tx + 0.5) * T, y: (t.ty + 0.5) * T, hp, maxHp: st.maxHp, info: st.info, look: st.look, lv: st.lv });
      op.ids.set(i, id);
      op.byId.set(id, i);
      this.setSolidTile(t.tx, t.ty, true);
    }
    this.ctx.onSolidChanged();
  }

  private unloadOutpost(op: Outpost) {
    this.coreOf(op);
    op.loaded = false;
    for (const [i, id] of op.ids) {
      const t = this.outpostPartPos(op, i);
      this.setSolidTile(t.tx, t.ty, false);
      this.ctx.monsters.removeOne(id);
    }
    op.ids.clear();
    op.byId.clear();
    this.ctx.onSolidChanged();
  }

  /** 전초기지가 무너짐 (플레이어가 깃발을 부숨 · AI 끼리 싸움에서 짐 · 디버그) */
  destroyOutpost(v: RivalVillage, op: Outpost, cause: { by?: string; winner?: RivalVillage; silent?: boolean }) {
    const idx = v.outposts.indexOf(op);
    if (idx < 0) return;
    if (op.loaded) this.unloadOutpost(op);
    v.outposts.splice(idx, 1);
    if (cause.silent) return;
    if (cause.winner) this.ctx.onOutpostLost?.(v, op, cause.winner);
    else this.ctx.onOutpostDown?.(v, op, cause.by ?? "");
  }

  /** AI 끼리: 다른 마을 영역과 맞닿은 전초기지는 깃발 체력이 줄어 무너짐 (상대가 셀수록 빨리) */
  private outpostWar(v: RivalVillage, dtMs: number) {
    if (v.surrendered || v.outposts.length === 0) return;
    const terr = this.opTerritory();
    for (const op of [...v.outposts]) {
      let foe: RivalVillage | null = null;
      let fx = 0;
      let fy = 0;
      for (const w of this.villages) {
        if (w === v || w.surrendered) continue;
        if (Math.hypot(w.hx - op.tx, w.hy - op.ty) < w.fort.territory + terr) {
          foe = w;
          fx = w.cx;
          fy = w.cy;
        }
        for (const o2 of w.outposts) {
          if (!foe && Math.hypot(o2.tx - op.tx, o2.ty - op.ty) < terr * 2) {
            foe = w;
            fx = o2.x;
            fy = o2.y;
          }
        }
        if (foe) break;
      }
      const key = foe?.key ?? null;
      if (key !== op.war) {
        op.war = key;
        if (foe) this.ctx.onWar?.(v, foe, Math.round((op.x + fx) / 2), Math.round((op.y + fy) / 2));
      }
      if (!foe) continue;
      const loss = (OUTPOST.warPerSec * this.warMul * dtMs * foe.mult) / 1000 / Math.max(1, v.mult);
      const id = op.ids.get(0);
      const st = id ? this.ctx.monsters.rivalState(id) : null;
      if (id && st) {
        const hp = st.hp - loss * st.maxHp;
        if (hp <= 1) this.destroyOutpost(v, op, { winner: foe });
        else this.ctx.monsters.updateRival(id, { hp });
        continue;
      }
      op.core -= loss;
      if (op.core <= 0) this.destroyOutpost(v, op, { winner: foe });
    }
  }

  /** 모든 전초기지 없애기 (항복 · 다시 시작) */
  private clearOutposts(v: RivalVillage) {
    for (const op of [...v.outposts]) this.destroyOutpost(v, op, { silent: true });
  }

  /** 레벨·세기가 바뀜 → 실제 건물·주민 능력치 다시 */
  applyStats(v: RivalVillage) {
    v.appliedLevel = v.level;
    v.appliedMult = v.mult;
    for (const [i, id] of v.ids) {
      const st = this.statsOf(v, v.plan[i]);
      this.ctx.monsters.updateRival(id, { maxHp: st.maxHp, lv: st.lv, look: st.look, info: { armor: st.info.armor, turret: st.info.turret, trap: st.info.trap } });
    }
    for (const mb of v.members) if (mb.id) this.ctx.monsters.updateAi(mb.id, this.memberStats(v, mb), mb.level);
  }

  // ───────────────────────── 실제로 나타남 ─────────────────────────

  load(v: RivalVillage) {
    v.loaded = true;
    v.appliedLevel = v.level;
    v.appliedMult = v.mult;
    for (let i = 0; i < v.built; i++) if (!v.destroyed.has(i)) this.spawnItem(v, i);
    // 촌장 집은 남은 체력 그대로
    const hall = v.ids.get(0);
    if (hall) {
      const st = this.ctx.monsters.rivalState(hall);
      if (st) this.ctx.monsters.updateRival(hall, { hp: Math.max(1, st.maxHp * v.hallFrac) });
    }
    if (!v.surrendered) {
      const now = this.ctx.now();
      for (const mb of v.members) if (!mb.id && !mb.away && now >= mb.deadUntil) this.spawnMember(v, mb);
    }
  }

  unload(v: RivalVillage) {
    this.captureHall(v);
    v.loaded = false;
    for (const i of v.ids.keys()) this.setSolid(v, v.plan[i], false);
    // 26단계: 본진 건물만 (전초기지는 따로 나타나고 사라짐)
    for (const id of v.ids.values()) this.ctx.monsters.removeOne(id);
    v.ids.clear();
    v.byId.clear();
    this.ctx.monsters.removeRival(v.team, "res");
    for (const mb of v.members) {
      if (mb.id && !this.ctx.monsters.has(mb.id)) this.dropMember(mb);
      mb.away = false;
    }
  }

  private dropMember(mb: AiMember) {
    if (mb.id) this.memberById.delete(mb.id);
    mb.id = undefined;
  }

  /** 촌장 집 남은 체력 비율 기억 */
  private captureHall(v: RivalVillage) {
    const hall = v.ids.get(0);
    const st = hall ? this.ctx.monsters.rivalState(hall) : null;
    if (st) v.hallFrac = Math.max(0.05, st.hp / Math.max(1, st.maxHp));
  }

  private spawnItem(v: RivalVillage, i: number, hpFrac = 1) {
    if (v.ids.has(i)) return;
    const it = v.plan[i];
    // 항복한 마을은 아무것도 없음 (무너진 촌장 집은 state.rivals 로 화면에 그림)
    if (v.surrendered) return;
    const st = this.statsOf(v, it);
    const x = it.role === "hall" ? v.cx : (v.hx + it.dx + 0.5) * T;
    const y = it.role === "hall" ? v.cy : (v.hy + it.dy + 0.5) * T;
    const hp = Math.max(1, Math.round(st.maxHp * hpFrac));
    const id = this.ctx.monsters.spawnRival({ kind: ROLE_KIND[it.role], x, y, hp, maxHp: st.maxHp, info: st.info, look: st.look, lv: st.lv });
    v.ids.set(i, id);
    v.byId.set(id, i);
    this.setSolid(v, it, true);
  }

  /** AI 플레이어 하나 나타남 (본부 = 촌장 집 앞에서, 또는 at) — 27단계: 습격 없음, 늘 자기 땅에서 */
  spawnMember(v: RivalVillage, mb: AiMember, at?: { x: number; y: number }, hpFrac = 1) {
    const role = "res" as const;
    const st = this.memberStats(v, mb);
    const i = v.members.indexOf(mb);
    const x = at?.x ?? v.cx + (i - 1.5) * 26;
    const y = at?.y ?? v.cy + 44;
    const id = this.ctx.monsters.spawnRival({
      kind: "rv_ai", x, y, hp: Math.max(1, Math.round(st.hp * hpFrac)), maxHp: st.hp, damage: st.damage,
      info: { team: v.team, role, armor: st.armor }, look: mb.cls, lv: mb.level,
      home: this.homeOf(v),
      siege: false,
      ai: { cls: mb.cls, stats: st, work: (v.fort.clear + 7) * T, wallR: v.fort.wallR[v.fort.rings - 1] * T },
    });
    mb.id = id;
    mb.away = false;
    mb.guardOp = undefined;
    this.memberById.set(id, { v, mb });
    this.giveWork(v, id);
    return id;
  }

  /** 집 지키는 범위: 25단계 요새가 크면 바깥 함정 띠까지 */
  private homeOf(v: RivalVillage) {
    const aggro = Math.max(RIVAL.aggro, (v.fort.trapR + 2) * T);
    return { x: v.cx, y: v.cy, aggro, leash: aggro + RIVAL.leash - RIVAL.aggro };
  }

  /** 25단계: 지어진(부서지지 않은) 포탑 수 */
  turretCount(v: RivalVillage) {
    let n = 0;
    for (let i = 0; i < v.built; i++) if (v.plan[i].role === "turret" && !v.destroyed.has(i)) n++;
    return n;
  }

  /** 살아 있는 AI 플레이어 수 */
  aliveCount(v: RivalVillage) {
    const now = this.ctx.now();
    return v.members.filter((mb) => mb.id || now >= mb.deadUntil).length;
  }

  /** 일할 자리: 지어진 농장·창고·작업대 옆, 없으면 촌장 집 둘레 */
  private giveWork(v: RivalVillage, id: string) {
    const spots: { x: number; y: number }[] = [];
    for (const i of v.ids.keys()) {
      const it = v.plan[i];
      if (it.role === "hut") spots.push({ x: (v.hx + it.dx + 0.5) * T + (Math.random() - 0.5) * 20, y: (v.hy + it.dy + 1.3) * T });
    }
    const a = Math.random() * Math.PI * 2;
    const s = spots.length > 0 ? spots[Math.floor(Math.random() * spots.length)] : { x: v.cx + Math.cos(a) * 80, y: v.cy + Math.sin(a) * 80 };
    this.ctx.monsters.setRivalWork(id, s.x, s.y);
  }

  private updateLoaded(v: RivalVillage, now: number, dtMs: number) {
    if (v.surrendered) return;
    // 쓰러진 AI 는 본부에서 부활
    for (const mb of v.members) if (!mb.id && !mb.away && now >= mb.deadUntil) this.spawnMember(v, mb);
    // 가끔 일할 자리 바꾸기 (전초기지를 지키는 AI 는 빼고)
    if (Math.random() < dtMs / 8000) {
      const ids = this.ctx.monsters.rivalIds(v.team, "res").filter((id) => !this.memberById.get(id)?.mb.away);
      if (ids.length > 0) this.giveWork(v, ids[Math.floor(Math.random() * ids.length)]);
    }
    // 27단계: 우리가 전초기지(영토)를 공격하면 AI 가 지키러 감
    this.guardTimer -= dtMs;
    if (this.guardTimer <= 0) {
      this.guardTimer = 500;
      this.updateGuards(v, now);
    }
    // 다친 건물 수리 (한동안 안 맞았으면)
    if (Math.random() < dtMs / 1000) {
      for (const id of v.ids.values()) {
        const st = this.ctx.monsters.rivalState(id);
        if (!st || st.hp >= st.maxHp || now - st.hitAt < RIVAL.repairDelayMs) continue;
        this.ctx.monsters.updateRival(id, { hp: st.hp + Math.max(1, st.maxHp * RIVAL.repairPerSec) });
      }
    }
  }

  private guardTimer = 0;

  /**
   * 27단계: AI 는 우리 마을로 오지 않음. 대신 누가 전초기지를 때리면 (최근 guardHitMs 안)
   * 살아 있는 AI 중 가까운 GUARD.count 명이 그 전초기지를 지키러 가고, 조용해지면 본진으로 돌아감
   */
  private updateGuards(v: RivalVillage, now: number) {
    for (const op of v.outposts) {
      if (!op.loaded) continue;
      let hit = false;
      for (const id of op.ids.values()) {
        const st = this.ctx.monsters.rivalState(id);
        if (st && now - st.hitAt < GUARD.hitMs) {
          hit = true;
          break;
        }
      }
      if (!hit) continue;
      const guards = v.members.filter((mb) => mb.away && mb.guardOp === op.n && mb.id);
      for (const mb of guards) mb.guardUntil = now + GUARD.stayMs;
      if (guards.length >= GUARD.count) continue;
      const free = v.members
        .filter((mb) => mb.id && !mb.away && this.ctx.monsters.has(mb.id))
        .sort((a, b) => this.distTo(a, op) - this.distTo(b, op));
      for (const mb of free.slice(0, GUARD.count - guards.length)) {
        mb.away = true;
        mb.guardOp = op.n;
        mb.guardUntil = now + GUARD.stayMs;
        const aggro = (OUTPOST.wallR + GUARD.aggroPad) * T;
        this.ctx.monsters.setAiMode(mb.id!, "home", { x: op.x, y: op.y, aggro, leash: aggro + 200 });
        this.ctx.broadcast("outpostGuard", { key: v.key, x: Math.round(op.x), y: Math.round(op.y), cls: mb.cls });
      }
    }
    // 조용해졌거나 전초기지가 없어지면 본진으로
    for (const mb of v.members) {
      if (!mb.away) continue;
      const op = v.outposts.find((o) => o.n === mb.guardOp);
      if (op && op.loaded && now < (mb.guardUntil ?? 0)) continue;
      mb.away = false;
      mb.guardOp = undefined;
      if (mb.id) {
        this.ctx.monsters.setAiMode(mb.id, "home", this.homeOf(v));
        this.giveWork(v, mb.id);
      }
    }
  }

  private distTo(mb: AiMember, op: Outpost) {
    const st = mb.id ? this.ctx.monsters.rivalState(mb.id) : null;
    return st ? Math.hypot(st.x - op.x, st.y - op.y) : Infinity;
  }

  /** 디버그 · 테스트: 지키러 나간 AI 수 */
  guardCount(v: RivalVillage) {
    return v.members.filter((mb) => mb.away).length;
  }

  /** 27단계: AI 기지 건물이면 어느 마을 · 무엇인지 (hall 촌장 집 · flag 전초기지 깃발 · part 그 밖) */
  partOf(id: string): { v: RivalVillage; role: "hall" | "flag" | "part" } | undefined {
    for (const v of this.villages) {
      const i = v.byId.get(id);
      if (i !== undefined) return { v, role: v.plan[i].role === "hall" ? "hall" : "part" };
      for (const op of v.outposts) {
        const j = op.byId.get(id);
        if (j !== undefined) return { v, role: OUTPOST_PARTS[j].role === "flag" ? "flag" : "part" };
      }
    }
    return undefined;
  }

  /** 몬스터가 쓰러짐 → AI 마을 것이면 처리하고 true */
  onKilled(id: string, by: string): boolean {
    const e = this.memberById.get(id);
    if (e) {
      this.dropMember(e.mb);
      e.mb.away = false;
      e.mb.deadUntil = this.ctx.now() + this.respawnMs;
      return true;
    }
    for (const v of this.villages) {
      for (const op of v.outposts) {
        const j = op.byId.get(id);
        if (j === undefined) continue;
        op.byId.delete(id);
        op.ids.delete(j);
        const t = this.outpostPartPos(op, j);
        this.setSolidTile(t.tx, t.ty, false);
        this.ctx.onSolidChanged();
        if (OUTPOST_PARTS[j].role === "flag") {
          op.core = 0;
          this.destroyOutpost(v, op, { by });
        } else op.broken.add(j);
        return true;
      }
      const i = v.byId.get(id);
      if (i === undefined) continue;
      v.byId.delete(id);
      v.ids.delete(i);
      const it = v.plan[i];
      this.setSolid(v, it, false);
      if (it.role === "hall") {
        v.hallFrac = 1;
        this.ctx.onHallDown(v, by);
      } else {
        v.destroyed.set(i, this.ctx.now() + RIVAL.rebuildMs);
      }
      return true;
    }
    return false;
  }

  /** 항복: 기지·주민이 사라지고 무너진 촌장 집만 (숫자 성장도 멈춤) */
  surrender(v: RivalVillage) {
    this.clearOutposts(v);
    v.surrendered = true;
    v.destroyed.clear();
    if (v.loaded) {
      for (const i of v.ids.keys()) this.setSolid(v, v.plan[i], false);
      v.ids.clear();
      v.byId.clear();
    }
    this.ctx.monsters.removeRival(v.team);
    for (const mb of v.members) {
      this.dropMember(mb);
      mb.away = false;
    }
  }

  /** 생존 모드: 처음부터 다시 (촌장 집만, 포인트 처음) */
  resetVillage(v: RivalVillage) {
    if (v.loaded) this.unload(v);
    this.clearOutposts(v);
    v.outpostAt = this.ctx.now() + this.outpostEvery();
    v.surrendered = false;
    v.points = RIVAL.startPoints;
    v.built = 1;
    v.level = 1;
    v.destroyed.clear();
    v.hallFrac = 1;
    // 24단계: AI 팀도 레벨 1부터
    for (const mb of v.members) {
      this.dropMember(mb);
      Object.assign(mb, { level: 1, xp: 0, perks: emptyAiPerks(), deadUntil: 0, away: false });
    }
  }

  /** 27단계 모험: 항복한 마을이 다시 일어남 — 세기 한 단계 위 (×2 → ×3), 레벨 1부터 */
  rebuild(v: RivalVillage, baseMult: number) {
    v.rebuilds = Math.min(REBUILD.maxTimes, v.rebuilds + 1);
    v.mult = rebuiltMult(baseMult, v.rebuilds);
    this.resetVillage(v);
    v.quietUntilDay = 0;
    if (v.loaded) this.applyStats(v);
  }

  /** 다른 곳에서 쓰는 이름 */
  static nameOf(key: RivalKey) {
    return RIVALS[key].name;
  }
}
