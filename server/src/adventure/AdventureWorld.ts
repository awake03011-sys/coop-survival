import {
  inLair,
  ADV,
  advGeometry,
  AdvGeometry,
  base64ToBits,
  bitsToBase64,
  chunkCount,
  ChunkNode,
  dangerAt,
  fogGet,
  fogSet,
  fogSize,
  generateChunk,
  generateSites,
  AdvSiteDef,
  campHp,
  inBuildZone,
  REGIONS,
  regionIndex,
  SITE,
  MonsterKind,
  PLAYER_RADIUS,
  regionFor,
  RESOURCES,
  rollMonster,
  signTile,
  TILE_SIZE,
  RIVAL,
  RIVAL_KEYS,
  RIVAL_SURRENDER,
  rivalHallTile,
  fortSpec,
  RIVALS,
  THRILL,
  isBog,
  isVolcano,
  thrillDiff,
} from "../../../shared/src/constants";
import type { SavedAdventure } from "../../../shared/src/save";
import type { FogEvent, FogInitEvent } from "../../../shared/src/messages";
import { CollisionWorld, isStuck } from "../../../shared/src/movement";
import { AdvSite, type GameState } from "../rooms/schema";
import type { MonsterSystem } from "../game/MonsterSystem";

/** GameRoom 이 해 주는 일 (자원 상태는 GameRoom 이 가짐) */
export interface AdventureContext {
  state: GameState;
  monsters: MonsterSystem;
  world: CollisionWorld;
  now(): number;
  /** 자원 하나를 상태에 올림 (respawnAt: 죽어 있으면 다시 자랄 게임 시각) */
  loadNode(n: ChunkNode, alive: boolean, respawnAt?: number): void;
  /** 자원 하나를 상태에서 내림 → 죽어 있었으면 다시 자랄 게임 시각 */
  unloadNode(id: string): { alive: boolean; respawnAt?: number } | undefined;
  /** 지금 올라와 있는 죽은 자원: [id, 다시 자랄 게임 시각] */
  loadedDead(): [string, number][];
  broadcast(type: string, message: unknown): void;
  /** 17단계: 진지를 부숨 (보상은 GameRoom) · 돌을 켬 · 새 지역 발견 */
  onCampConquered(site: AdvSiteDef, by: string): void;
  onStoneLit(site: AdvSiteDef, by: string): void;
  onRegionFound(region: number, by: string): void;
  /** 25단계: 위험 지형 피해 (늪 · 화산) — 거리 배율 없이 그대로 */
  hurtPlayer(id: string, amount: number): void;
}

/**
 * 16단계 모험 모드 세계.
 * - 청크: 플레이어 근처(ADV.loadRadius)만 자원을 상태에 올리고, 멀어지면(unloadRadius) 내린다
 * - 탐험 안개: 팀 공용 비트 배열. 새로 드러난 칸만 모두에게 보냄
 * - 들판 몬스터: 플레이어마다 지역(위험도)에 맞춰 조금씩
 * - 저장: 씨앗 + 안개 + 바뀐 자원만
 */
export class AdventureWorld {
  readonly geo: AdvGeometry;
  readonly chunks: number;
  readonly fog: Uint8Array;
  readonly fogCols: number;
  private loaded = new Map<number, string[]>();
  /** 내려 둔 청크의 죽은 자원: id → 다시 자랄 게임 시각 */
  private deadUntil = new Map<string, number>();
  /** 건물을 지어서 영영 없어진 자원 */
  private gone = new Set<string>();
  private chunkTimer = 0;
  private fogTimer = 0;
  private spawnAt = new Map<string, number>();
  /** 저장 전까지 흐른 게임 시간 (이어하기마다 더해짐) */
  private playMsBase = 0;

  /** 22단계: AI 마을 촌장 집 자리 */
  readonly rivalSpots: { x: number; y: number; clear: number }[];

  /** 22단계: AI 마을 둘레 (25단계: 요새 크기 + pad 칸) 안인가 */
  /** 26단계: AI 전초기지 둘레 (방이 넣어 줌) */
  extraRival?: (x: number, y: number, pad: number) => boolean;
  nearRival(x: number, y: number, pad = 0) {
    if (this.extraRival?.(x, y, pad)) return true;
    for (const v of this.rivalSpots) {
      const r = (v.clear + pad) * TILE_SIZE;
      if (Math.abs(v.x - x) < r && Math.abs(v.y - y) < r) return true;
    }
    return false;
  }

  /** 22단계: 항복한 AI 마을 자리 (넓은 안전 구역) */
  private rivalSafe: { x: number; y: number }[] = [];

  /**
   * 22단계: 항복한 AI 마을 → 넓은 안전 구역 + 촌장 집 아래 순간이동 돌 (켜진 채로).
   * 이어하기에서도 다시 부름 (같은 id 면 아무것도 안 함)
   */
  rivalSurrendered(key: string, x: number, y: number) {
    if (!this.rivalSafe.some((q) => q.x === x && q.y === y)) this.rivalSafe.push({ x, y });
    const id = `stone_rv_${key}`;
    if (this.siteById.has(id)) return;
    const site: AdvSiteDef = { id, type: "stone", x, y: y + RIVAL_SURRENDER.stoneDy * TILE_SIZE, region: regionIndex(dangerAt(this.geo, x, y)) };
    this.sites.push(site);
    this.siteById.set(id, site);
    const sc = new AdvSite();
    sc.type = "stone";
    sc.x = Math.round(site.x);
    sc.y = Math.round(site.y);
    sc.region = site.region;
    sc.on = true;
    this.ctx.state.sites.set(id, sc);
    this.lit.add(id);
  }

  /** 항복한 AI 마을 둘레인가 */
  /** 27단계: 항복한 마을이 재건 → 안전 구역이 사라짐 (순간이동 돌은 그대로) */
  rivalRebuilt(x: number, y: number) {
    this.rivalSafe = this.rivalSafe.filter((q) => q.x !== x || q.y !== y);
  }

  inRivalSafeZone(x: number, y: number) {
    const r = RIVAL_SURRENDER.safeTiles * TILE_SIZE;
    for (const q of this.rivalSafe) if (Math.abs(q.x - x) < r && Math.abs(q.y - y) < r && Math.hypot(q.x - x, q.y - y) < r) return true;
    return false;
  }

  /** 17단계: 진지 · 순간이동 돌 (씨앗으로 정해짐) */
  readonly sites: AdvSiteDef[];
  private siteById = new Map<string, AdvSiteDef>();
  /** 정복한 진지 · 켜진 돌 · 가 본 지역 */
  readonly conquered = new Set<string>();
  readonly lit = new Set<string>(["stone_village"]);
  readonly regionsFound = new Set<number>([0]);
  /** 지금 나와 있는 진지 몬스터 id · 지키는 몬스터 다시 채울 시각 */
  private campMonster = new Map<string, string>();
  private guardRefillAt = new Map<string, number>();

  constructor(
    private ctx: AdventureContext,
    readonly seed: number,
    readonly mapTiles: number,
  ) {
    this.geo = advGeometry(mapTiles);
    this.chunks = chunkCount(mapTiles);
    const f = fogSize(mapTiles);
    this.fogCols = f.cols;
    this.fog = new Uint8Array(Math.ceil((f.cols * f.rows) / 8));
    // 22단계: AI 마을 자리 (자원·진지·돌이 생기지 않음 · 몬스터도 안 생김)
    this.rivalSpots = RIVAL_KEYS.map((k) => {
      const t = rivalHallTile(k, mapTiles);
      return { x: t.tx * TILE_SIZE, y: t.ty * TILE_SIZE, clear: fortSpec(RIVALS[k].mult).clear };
    });
    this.sites = generateSites(seed, this.geo, (x, y) => this.nearRival(x, y, 10)).filter((st) => st.id === "stone_village" || !this.nearRival(st.x, st.y, 8));
    ctx.state.sites.clear();
    for (const site of this.sites) {
      this.siteById.set(site.id, site);
      const sc = new AdvSite();
      sc.type = site.type;
      sc.x = Math.round(site.x);
      sc.y = Math.round(site.y);
      sc.region = site.region;
      sc.on = this.lit.has(site.id);
      ctx.state.sites.set(site.id, sc);
    }
    this.syncRegions();
  }

  private syncRegions() {
    this.ctx.state.regionsFound = [...this.regionsFound].sort((a, b) => a - b).map((i) => REGIONS[i].id).join(",");
  }

  private setSiteOn(id: string) {
    const sc = this.ctx.state.sites.get(id);
    if (sc) sc.on = true;
  }

  static fromSave(ctx: AdventureContext, s: SavedAdventure): AdventureWorld {
    const w = new AdventureWorld(ctx, s.seed >>> 0, clampTiles(s.mapTiles));
    w.fog.set(base64ToBits(s.fog ?? "", w.fog.length));
    const now = ctx.now();
    for (const [id, left] of s.dead ?? []) if (typeof id === "string") w.deadUntil.set(id, now + Math.max(0, Number(left) || 0));
    for (const id of s.gone ?? []) if (typeof id === "string") w.gone.add(id);
    w.playMsBase = Math.max(0, Number(s.playMs) || 0);
    // 17단계 (옛 저장에는 없음)
    for (const id of s.camps ?? []) if (w.siteById.get(id)?.type === "camp") {
      w.conquered.add(id);
      w.setSiteOn(id);
    }
    for (const id of s.stones ?? []) if (w.siteById.get(id)?.type === "stone") {
      w.lit.add(id);
      w.setSiteOn(id);
    }
    for (const id of s.regions ?? []) {
      const i = REGIONS.findIndex((r) => r.id === id);
      if (i >= 0) w.regionsFound.add(i);
    }
    w.syncRegions();
    return w;
  }

  toSave(villageName: string): SavedAdventure {
    const now = this.ctx.now();
    const dead: [string, number][] = [];
    this.deadUntil.forEach((at, id) => {
      if (at > now) dead.push([id, Math.round(at - now)]);
    });
    for (const [id, at] of this.ctx.loadedDead()) if (at > now) dead.push([id, Math.round(at - now)]);
    return {
      seed: this.seed,
      mapTiles: this.mapTiles,
      villageName,
      fog: bitsToBase64(this.fog),
      dead,
      gone: [...this.gone],
      playMs: this.playMsBase + now,
      camps: [...this.conquered],
      stones: [...this.lit],
      regions: [...this.regionsFound].map((i) => REGIONS[i].id),
    };
  }

  /** 건물을 지어서 자원이 영영 없어짐 */
  markGone(id: string) {
    this.gone.add(id);
    this.deadUntil.delete(id);
  }

  get loadedChunks() {
    return this.loaded.size;
  }

  /** 플레이어 위치들 (유령 포함: 관전하는 곳도 보이게) */
  private playerSpots() {
    const out: { id: string; x: number; y: number; dead: boolean }[] = [];
    this.ctx.state.players.forEach((p, id) => {
      if (!p.picking) out.push({ id, x: p.x, y: p.y, dead: p.dead });
    });
    return out;
  }

  update(dtMs: number) {
    const players = this.playerSpots();
    this.chunkTimer -= dtMs;
    if (this.chunkTimer <= 0) {
      this.chunkTimer = ADV.chunkCheckMs;
      this.updateChunks(players);
      this.ctx.monsters.despawnFar(players, ADV.despawnDist);
      this.updateCamps(players);
    }
    this.fogTimer -= dtMs;
    if (this.fogTimer <= 0) {
      this.fogTimer = ADV.fogCheckMs;
      this.revealAround(players);
      this.touchStones(players);
      this.findRegions(players);
    }
    this.spawnWild(players);
    this.updateThrill(dtMs, players);
  }

  // ───────────────────────── 25단계: 스릴 (매복 · 사냥꾼 · 늪 · 화산) ─────────────────────────

  private thrillTimer = 0;
  private bogTimer = 0;
  /** 플레이어마다: 다음 매복 · 다음 화산 균열 · 지난 자리 (가는 방향) */
  private ambushAt = new Map<string, number>();
  private volcanoAt = new Map<string, number>();
  private lastPos = new Map<string, { x: number; y: number; dx: number; dy: number }>();
  /** 숨은 매복 무리 → 사라지는 시각 */
  private ambushes = new Map<number, number>();
  /** 지역 번호 → 사냥꾼 (살아 있으면 id) · 다시 나올 수 있는 시각 · 지역에 들어온 시각 */
  private hunters = new Map<number, { id?: string; respawnAt: number; enterAt?: number }>();
  /** 터질 화산 균열 */
  private fissures: { x: number; y: number; at: number }[] = [];

  private get diff() {
    return thrillDiff(this.ctx.state.difficulty);
  }

  private updateThrill(dtMs: number, players: { id: string; x: number; y: number; dead: boolean }[]) {
    const now = this.ctx.now();
    const d = this.diff;
    // 화산 균열 터짐 (예고가 끝나면)
    if (this.fissures.length > 0) {
      const due = this.fissures.filter((f) => now >= f.at);
      if (due.length > 0) {
        this.fissures = this.fissures.filter((f) => now < f.at);
        const r = THRILL.volcano.radius;
        this.ctx.state.players.forEach((p, id) => {
          if (p.dead) return;
          if (due.some((f) => Math.hypot(p.x - f.x, p.y - f.y) <= r + PLAYER_RADIUS * 0.5)) this.ctx.hurtPlayer(id, Math.max(1, Math.round(p.maxHp * THRILL.volcano.hitFrac[d])));
        });
      }
    }
    // 늪: 진흙 칸에 서 있으면
    this.bogTimer -= dtMs;
    if (this.bogTimer <= 0) {
      this.bogTimer = THRILL.swamp.tickMs;
      this.ctx.state.players.forEach((p, id) => {
        if (p.dead || p.picking) return;
        if (isBog(this.geo, Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE))) {
          this.ctx.hurtPlayer(id, Math.max(1, Math.round((p.maxHp * THRILL.swamp.dpsFrac[d] * THRILL.swamp.tickMs) / 1000)));
        }
      });
    }
    this.thrillTimer -= dtMs;
    if (this.thrillTimer > 0) return;
    this.thrillTimer = 250;
    const safe = ADV.safeRadiusTiles * TILE_SIZE;
    const inVillage = (x: number, y: number) => Math.hypot(x - this.geo.villageX, y - this.geo.villageY) < safe;
    const alive = players.filter((p) => !p.dead);
    // 가는 방향
    for (const p of alive) {
      const lp = this.lastPos.get(p.id);
      if (!lp) this.lastPos.set(p.id, { x: p.x, y: p.y, dx: 0, dy: 0 });
      else {
        const mx = p.x - lp.x;
        const my = p.y - lp.y;
        const m = Math.hypot(mx, my);
        if (m > 8 && m < 400) {
          lp.dx = mx / m;
          lp.dy = my / m;
        } else {
          // 멈춰 있음 (또는 순간이동) → 발밑
          lp.dx = 0;
          lp.dy = 0;
        }
        lp.x = p.x;
        lp.y = p.y;
      }
    }
    // 화산: 바닥이 갈라짐 (빨간 예고 뒤 불기둥)
    const V = THRILL.volcano;
    for (const p of alive) {
      if (!isVolcano(this.geo, p.x, p.y) || this.nearRival(p.x, p.y)) {
        this.volcanoAt.delete(p.id);
        continue;
      }
      const at = this.volcanoAt.get(p.id);
      if (at === undefined) {
        this.volcanoAt.set(p.id, now + V.everyMs[d] * 0.6);
        continue;
      }
      if (now < at) continue;
      this.volcanoAt.set(p.id, now + V.everyMs[d] * (0.8 + Math.random() * 0.4));
      const spots: { x: number; y: number }[] = [];
      // 하나는 지금 가는 길 앞 (멈춰 있으면 발밑), 나머지는 둘레
      const lp = this.lastPos.get(p.id);
      spots.push({ x: Math.round(p.x + (lp?.dx ?? 0) * 70), y: Math.round(p.y + (lp?.dy ?? 0) * 70) });
      for (let i = 1; i < V.count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 60 + Math.random() * (V.near - 60);
        spots.push({ x: Math.round(p.x + Math.cos(a) * r), y: Math.round(p.y + Math.sin(a) * r) });
      }
      for (const sp of spots) this.fissures.push({ ...sp, at: now + V.warnMs });
      this.ctx.broadcast("fissure", { spots, radius: V.radius, warnMs: V.warnMs });
    }
    // 매복: 위험한 곳에서 가는 길 앞 풀숲에
    const A = THRILL.ambush;
    for (const [g, until] of this.ambushes) {
      const left = this.ctx.monsters.lurkingGroups();
      if (!left.has(g)) this.ambushes.delete(g);
      else if (now >= until) {
        this.ctx.monsters.removeAmbush(g);
        this.ambushes.delete(g);
      }
    }
    for (const p of alive) {
      const danger = dangerAt(this.geo, p.x, p.y);
      if (danger < A.from || inVillage(p.x, p.y)) continue;
      const every = A.everyMs / A.countMul[d];
      const at = this.ambushAt.get(p.id);
      if (at === undefined) {
        this.ambushAt.set(p.id, now + every * (0.4 + Math.random() * 0.4));
        continue;
      }
      if (now < at) continue;
      this.ambushAt.set(p.id, now + every * (0.75 + Math.random() * 0.5));
      if (this.ambushes.size >= 6) continue;
      const lp = this.lastPos.get(p.id);
      let dx = lp?.dx ?? 0;
      let dy = lp?.dy ?? 0;
      if (dx === 0 && dy === 0) {
        const a = Math.random() * Math.PI * 2;
        dx = Math.cos(a);
        dy = Math.sin(a);
      }
      const side = (Math.random() - 0.5) * 160;
      const cx = p.x + dx * A.ahead - dy * side;
      const cy = p.y + dy * A.ahead + dx * side;
      if (inLair(this.geo, cx, cy, 6) || this.nearRival(cx, cy, 2) || this.inCampSafeZone(cx, cy) || this.inRivalSafeZone(cx, cy) || inVillage(cx, cy)) continue;
      const reg = regionFor(dangerAt(this.geo, cx, cy));
      const n = Math.max(2, Math.round((A.size + danger * A.perDanger) * A.countMul[d]));
      const spots: { kind: MonsterKind; x: number; y: number; elite: boolean }[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
        const r = 18 + Math.random() * 40;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (x < 64 || y < 64 || x > this.geo.mapPx - 64 || y > this.geo.mapPx - 64) continue;
        if (isStuck(x, y, PLAYER_RADIUS, this.ctx.world, "monster", 0.5)) continue;
        spots.push({ kind: rollMonster(reg, Math.random()), x, y, elite: Math.random() < reg.eliteChance });
      }
      if (spots.length < 2) continue;
      const g = this.ctx.monsters.spawnAmbush(spots, { hp: reg.hpMul, dmg: reg.dmgMul });
      this.ambushes.set(g, now + A.lifeMs);
    }
    // 사냥꾼: 지역마다 1마리, 끝까지 쫓아옴
    const H = THRILL.hunter;
    for (let ri = 1; ri < REGIONS.length; ri++) {
      let h = this.hunters.get(ri);
      if (!h) this.hunters.set(ri, (h = { respawnAt: 0 }));
      if (h.id) {
        const pos = this.ctx.monsters.hunterPos(h.id);
        if (!pos) {
          // 쓰러짐 (보상은 hunterKilled) 또는 사라짐
          h.id = undefined;
          if (h.respawnAt < now) h.respawnAt = now + H.respawnMs;
          continue;
        }
        // 모두 마을 안전 구역에 들어가거나 아주 멀어지면 포기
        const chase = alive.some((p) => !inVillage(p.x, p.y) && Math.hypot(p.x - pos.x, p.y - pos.y) < 2600);
        if (!chase) {
          this.ctx.monsters.removeOne(h.id);
          h.id = undefined;
          h.enterAt = undefined;
          h.respawnAt = now + H.appearMs;
          this.ctx.broadcast("hunterGone", { region: ri });
        }
        continue;
      }
      const here = alive.filter((p) => !inVillage(p.x, p.y) && regionIndex(dangerAt(this.geo, p.x, p.y)) === ri && !this.nearRival(p.x, p.y, 4) && !inLair(this.geo, p.x, p.y, 8));
      if (here.length === 0) {
        h.enterAt = undefined;
        continue;
      }
      if (now < h.respawnAt) continue;
      if (h.enterAt === undefined) {
        h.enterAt = now;
        continue;
      }
      if (now - h.enterAt < H.appearMs / (d === "hell" ? 2.4 : d === "nightmare" ? 2 : d === "easy" ? 0.6 : 1)) continue;
      const tgt = here[Math.floor(Math.random() * here.length)];
      let spot: { x: number; y: number } | null = null;
      for (let i = 0; i < 10 && !spot; i++) {
        const a = Math.random() * Math.PI * 2;
        const x = tgt.x + Math.cos(a) * H.spawnDist;
        const y = tgt.y + Math.sin(a) * H.spawnDist;
        if (x < 64 || y < 64 || x > this.geo.mapPx - 64 || y > this.geo.mapPx - 64 || inVillage(x, y) || this.nearRival(x, y, 2)) continue;
        if (isStuck(x, y, PLAYER_RADIUS + 4, this.ctx.world, "monster", 0.5)) continue;
        spot = { x, y };
      }
      if (!spot) continue;
      const reg = REGIONS[ri];
      const kind = (H.kinds[ri] ?? "wolf") as MonsterKind;
      h.id = this.ctx.monsters.spawnHunter(kind, spot.x, spot.y, { hp: reg.hpMul * H.hpMul, dmg: reg.dmgMul * H.dmgMul }, ri, H.speedMul);
      h.respawnAt = 0;
      this.ctx.broadcast("hunterSpawn", { region: ri, kind, id: h.id, x: Math.round(spot.x), y: Math.round(spot.y) });
    }
  }

  /** 25단계: 쓰러진 몬스터가 사냥꾼이었으면 그 지역 번호 (다시 나오기까지 기다림) */
  hunterKilled(id: string): number | null {
    for (const [ri, h] of this.hunters) {
      if (h.id !== id) continue;
      h.id = undefined;
      h.enterAt = undefined;
      h.respawnAt = this.ctx.now() + THRILL.hunter.respawnMs;
      return ri;
    }
    return null;
  }

  /** 디버그 · 테스트: 스릴 상태 */
  thrillInfo() {
    return {
      ambushes: [...this.ctx.monsters.lurkingGroups()].map(([g, v]) => ({ g, ...v })),
      hunters: [...this.hunters].map(([ri, h]) => ({ ri, id: h.id ?? null, respawnIn: Math.max(0, h.respawnAt - this.ctx.now()) })),
      fissures: this.fissures.length,
    };
  }

  /** 디버그: 다음 매복·사냥꾼·화산을 바로 */
  thrillNow() {
    const now = this.ctx.now();
    for (const k of this.ambushAt.keys()) this.ambushAt.set(k, now);
    for (const k of this.volcanoAt.keys()) this.volcanoAt.set(k, now);
    for (const h of this.hunters.values()) {
      h.respawnAt = 0;
      if (h.enterAt !== undefined) h.enterAt = -1e9;
    }
  }

  // ───────────────────────── 청크 ─────────────────────────

  private chunkOf(x: number, y: number) {
    const c = ADV.chunkTiles * TILE_SIZE;
    return { cx: Math.floor(x / c), cy: Math.floor(y / c) };
  }

  /** 모든 청크를 지금 바로 맞춤 (접속 직후 · 순간이동) */
  syncChunksNow() {
    this.updateChunks(this.playerSpots());
  }

  private updateChunks(players: { x: number; y: number }[]) {
    const want = new Set<number>();
    const keep = new Set<number>();
    for (const p of players) {
      const { cx, cy } = this.chunkOf(p.x, p.y);
      for (let dy = -ADV.unloadRadius; dy <= ADV.unloadRadius; dy++) {
        for (let dx = -ADV.unloadRadius; dx <= ADV.unloadRadius; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= this.chunks || y >= this.chunks) continue;
          const key = y * this.chunks + x;
          keep.add(key);
          if (Math.abs(dx) <= ADV.loadRadius && Math.abs(dy) <= ADV.loadRadius) want.add(key);
        }
      }
    }
    for (const key of want) if (!this.loaded.has(key)) this.loadChunk(key);
    for (const key of [...this.loaded.keys()]) if (!keep.has(key)) this.unloadChunk(key);
  }

  private loadChunk(key: number) {
    const cx = key % this.chunks;
    const cy = Math.floor(key / this.chunks);
    const now = this.ctx.now();
    const ids: string[] = [];
    for (const n of generateChunk(this.seed, this.geo, cx, cy)) {
      if (this.gone.has(n.id)) continue;
      if (this.nearSite(n.x, n.y)) continue; // 17단계: 진지·돌 자리는 비움
      const until = this.deadUntil.get(n.id);
      if (until !== undefined) this.deadUntil.delete(n.id);
      const dead = until !== undefined && until > now;
      this.ctx.loadNode(n, !dead, dead ? until : undefined);
      ids.push(n.id);
    }
    this.loaded.set(key, ids);
  }

  private unloadChunk(key: number) {
    for (const id of this.loaded.get(key) ?? []) {
      const s = this.ctx.unloadNode(id);
      if (s && !s.alive && s.respawnAt !== undefined) this.deadUntil.set(id, s.respawnAt);
    }
    this.loaded.delete(key);
  }

  // ───────────────────────── 탐험 안개 ─────────────────────────

  /** 처음 들어온 사람에게 보낼 전체 안개 */
  fogInit(): FogInitEvent {
    return { cols: this.fogCols, rows: this.fogCols, cellPx: ADV.fogCellTiles * TILE_SIZE, data: bitsToBase64(this.fog) };
  }

  exploredCount(): number {
    let n = 0;
    for (const b of this.fog) for (let v = b; v; v &= v - 1) n++;
    return n;
  }

  /** 플레이어 둘레를 드러냄 → 새로 드러난 칸만 모두에게 */
  revealAround(players: { x: number; y: number }[]) {
    const cellPx = ADV.fogCellTiles * TILE_SIZE;
    const r = ADV.revealRadiusTiles * TILE_SIZE;
    const fresh: number[] = [];
    for (const p of players) {
      const c0 = Math.max(0, Math.floor((p.x - r) / cellPx));
      const c1 = Math.min(this.fogCols - 1, Math.floor((p.x + r) / cellPx));
      const r0 = Math.max(0, Math.floor((p.y - r) / cellPx));
      const r1 = Math.min(this.fogCols - 1, Math.floor((p.y + r) / cellPx));
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const idx = row * this.fogCols + col;
          if (fogGet(this.fog, idx)) continue;
          // 칸에서 플레이어에게 가장 가까운 점
          const nx = Math.max(col * cellPx, Math.min(p.x, (col + 1) * cellPx));
          const ny = Math.max(row * cellPx, Math.min(p.y, (row + 1) * cellPx));
          if (Math.hypot(nx - p.x, ny - p.y) > r) continue;
          fogSet(this.fog, idx);
          fresh.push(idx);
        }
      }
    }
    if (fresh.length > 0) {
      const e: FogEvent = { c: fresh };
      this.ctx.broadcast("fog", e);
    }
  }

  // ───────────────────────── 들판 몬스터 ─────────────────────────

  private spawnWild(players: { id: string; x: number; y: number; dead: boolean }[]) {
    const now = this.ctx.now();
    const night = this.ctx.state.phase === "night";
    for (const p of players) {
      if (p.dead) continue;
      const danger = dangerAt(this.geo, p.x, p.y);
      const region = regionFor(danger);
      const every = region.spawnEveryMs * (night ? 0.7 : 1);
      let next = this.spawnAt.get(p.id);
      // 마을(느린 지역)에서 위험한 곳으로 옮겨 가면 기다리던 시간을 그 지역 기준으로 줄임
      if (next !== undefined && next - now > every) {
        next = now + every * (0.5 + Math.random() * 0.5);
        this.spawnAt.set(p.id, next);
      }
      if (next === undefined) {
        this.spawnAt.set(p.id, now + every * (0.5 + Math.random() * 0.5));
        continue;
      }
      if (now < next) continue;
      this.spawnAt.set(p.id, now + every * (0.7 + Math.random() * 0.6));
      const cap = Math.max(1, Math.round(region.maxNear * this.ctx.monsters.difficultyDef.countMul)) + (night ? 1 : 0);
      if (this.ctx.monsters.countWildNear(p.x, p.y, ADV.despawnDist * 0.7) >= cap) continue;
      const spot = this.pickSpawnSpot(p.x, p.y);
      if (!spot) continue;
      // 몬스터는 "생기는 자리"의 지역을 따름 (마을 쪽은 약하게)
      const reg = regionFor(dangerAt(this.geo, spot.x, spot.y));
      const kind: MonsterKind = rollMonster(reg, Math.random());
      const elite = Math.random() < reg.eliteChance;
      this.ctx.monsters.spawnWild(kind, spot.x, spot.y, { hp: reg.hpMul, dmg: reg.dmgMul }, elite);
    }
  }

  forgetPlayer(id: string) {
    this.spawnAt.delete(id);
  }

  /** 플레이어 둘레 고리에서 빈 자리 (마을 안전 구역 · 맵 밖 · 막힌 곳 제외) */
  private pickSpawnSpot(px: number, py: number) {
    const safe = ADV.safeRadiusTiles * TILE_SIZE;
    const margin = TILE_SIZE * 2;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = ADV.spawnMinDist + Math.random() * (ADV.spawnMaxDist - ADV.spawnMinDist);
      const x = px + Math.cos(a) * d;
      const y = py + Math.sin(a) * d;
      if (x < margin || y < margin || x > this.geo.mapPx - margin || y > this.geo.mapPx - margin) continue;
      if (Math.hypot(x - this.geo.villageX, y - this.geo.villageY) < safe) continue;
      if (this.inCampSafeZone(x, y)) continue; // 17단계: 정복한 진지 둘레
      if (inLair(this.geo, x, y, 6)) continue; // 25단계: 달님 둥지 둘레엔 들판 몬스터 없음
      if (this.nearRival(x, y, 3) || this.inRivalSafeZone(x, y)) continue; // 22단계: AI 마을 둘레 · 항복한 마을 안전 구역
      // 다른 플레이어 바로 옆에도 안 생기게
      let tooClose = false;
      this.ctx.state.players.forEach((q) => {
        if (Math.hypot(q.x - x, q.y - y) < ADV.spawnMinDist * 0.8) tooClose = true;
      });
      if (tooClose) continue;
      if (isStuck(x, y, PLAYER_RADIUS, this.ctx.world, "monster", 0.5)) continue;
      return { x, y };
    }
    return null;
  }

  // ───────────────────────── 마을 ─────────────────────────

  /** 건설 가능 구역 검사 (안 되면 이유) */
  zoneCheck(tx: number, ty: number): string | null {
    const s = signTile(this.geo);
    if (tx === s.tx && ty === s.ty) return "마을 표지판 자리예요";
    const vs = this.siteById.get("stone_village");
    if (vs && tx === Math.floor(vs.x / TILE_SIZE) && ty === Math.floor(vs.y / TILE_SIZE)) return "순간이동 돌 자리예요";
    if (!inBuildZone(this.geo, tx, ty)) return "마을 건설 구역 밖이에요 (마을 둘레에만 지을 수 있어요)";
    return null;
  }

  // ───────────────────────── 17단계: 진지 · 순간이동 돌 · 지역 발견 ─────────────────────────

  site(id: string) {
    return this.siteById.get(id);
  }

  /** 자원이 생기면 안 되는 진지·돌 자리 */
  private nearSite(x: number, y: number) {
    if (this.nearRival(x, y)) return true;
    if (inLair(this.geo, x, y)) return true; // 25단계: 달님 둥지 빈 터
    for (const s of this.sites) {
      const r = (s.type === "camp" ? SITE.campClearTiles : SITE.stoneClearTiles) * TILE_SIZE;
      if (Math.abs(s.x - x) < r && Math.abs(s.y - y) < r && Math.hypot(s.x - x, s.y - y) < r) return true;
    }
    return false;
  }

  /** 정복한 진지 둘레 안전 구역 */
  inCampSafeZone(x: number, y: number) {
    const r = SITE.safeRadiusTiles * TILE_SIZE;
    for (const id of this.conquered) {
      const s = this.siteById.get(id)!;
      if (Math.hypot(s.x - x, s.y - y) < r) return true;
    }
    return false;
  }

  /** 진지: 가까이 오면 진지 + 지키는 무리 등장, 모두 멀어지면 사라짐 (체력 원래대로). 무리는 천천히 다시 채움 */
  private updateCamps(players: { x: number; y: number; dead: boolean }[]) {
    const now = this.ctx.now();
    const count = Math.max(1, this.ctx.state.players.size);
    for (const s of this.sites) {
      if (s.type !== "camp" || this.conquered.has(s.id)) continue;
      let near = Infinity;
      for (const p of players) near = Math.min(near, Math.hypot(p.x - s.x, p.y - s.y));
      const mid = this.campMonster.get(s.id);
      const alive = mid !== undefined && this.ctx.monsters.has(mid);
      const reg = REGIONS[s.region];
      if (!alive && near <= SITE.campLoadDist) {
        this.campMonster.set(s.id, this.ctx.monsters.spawnCamp(s.id, s.x, s.y, campHp(reg, count)));
        for (let i = 0; i < Math.max(1, Math.round(reg.camp.guards * this.ctx.monsters.difficultyDef.countMul)); i++) this.spawnGuard(s);
        this.guardRefillAt.set(s.id, now + SITE.guardRefillMs);
      } else if (alive && near > SITE.campUnloadDist) {
        this.ctx.monsters.removeCamp(s.id);
        this.campMonster.delete(s.id);
      } else if (alive && now >= (this.guardRefillAt.get(s.id) ?? 0)) {
        this.guardRefillAt.set(s.id, now + SITE.guardRefillMs);
        if (this.ctx.monsters.countCampGuards(s.id) < Math.max(1, Math.round(reg.camp.guards * this.ctx.monsters.difficultyDef.countMul))) this.spawnGuard(s);
      }
    }
  }

  private spawnGuard(s: AdvSiteDef) {
    const reg = REGIONS[s.region];
    const kind = rollMonster(reg, Math.random());
    const elite = Math.random() < reg.eliteChance;
    this.ctx.monsters.spawnCampGuard(s.id, { x: s.x, y: s.y, aggro: SITE.guardAggro, leash: SITE.guardLeash }, kind, { hp: reg.hpMul, dmg: reg.dmgMul }, elite);
  }

  /** 테스트용: (x, y) 둘레에 n 번 몬스터 자리를 골라 봄 → 고른 수 / 정복한 진지 안전 구역에 들어간 수 */
  probeSpawns(x: number, y: number, n: number) {
    let picked = 0;
    let inSafe = 0;
    let inRival = 0;
    const r = SITE.safeRadiusTiles * TILE_SIZE;
    for (let i = 0; i < n; i++) {
      const s = this.pickSpawnSpot(x, y);
      if (!s) continue;
      picked++;
      if (this.inRivalSafeZone(s.x, s.y)) inRival++;
      for (const id of this.conquered) {
        const c = this.siteById.get(id)!;
        if (Math.hypot(c.x - s.x, c.y - s.y) < r) inSafe++;
      }
    }
    return { picked, inSafe, inRival };
  }

  /** 진지 몬스터가 쓰러짐 → (x, y) 의 진지를 정복 */
  conquerAt(x: number, y: number, by: string): AdvSiteDef | null {
    let best: AdvSiteDef | null = null;
    let bestD = 120;
    for (const s of this.sites) {
      if (s.type !== "camp" || this.conquered.has(s.id)) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    if (!best) return null;
    this.conquered.add(best.id);
    this.setSiteOn(best.id);
    this.campMonster.delete(best.id);
    // 무리는 흩어짐 (정복한 진지 둘레는 안전 구역)
    this.ctx.monsters.removeCamp(best.id, true);
    this.ctx.onCampConquered(best, by);
    return best;
  }

  /** 돌을 만지면 켜짐 */
  private touchStones(players: { id: string; x: number; y: number; dead: boolean }[]) {
    for (const s of this.sites) {
      if (s.type !== "stone" || this.lit.has(s.id)) continue;
      const p = players.find((q) => !q.dead && Math.hypot(q.x - s.x, q.y - s.y) <= SITE.touchDist);
      if (!p) continue;
      this.lit.add(s.id);
      this.setSiteOn(s.id);
      this.ctx.onStoneLit(s, p.id);
    }
  }

  /** (x, y) 에서 쓸 수 있는 켜진 돌 */
  stoneNear(x: number, y: number): AdvSiteDef | null {
    for (const s of this.sites) {
      if (s.type === "stone" && this.lit.has(s.id) && Math.hypot(s.x - x, s.y - y) <= SITE.useDist) return s;
    }
    return null;
  }

  /** 새 지역 발견 (팀 공용, 처음 한 번만 알림) */
  private findRegions(players: { id: string; x: number; y: number; dead: boolean }[]) {
    for (const p of players) {
      if (p.dead) continue;
      const i = regionIndex(dangerAt(this.geo, p.x, p.y));
      if (this.regionsFound.has(i)) continue;
      this.regionsFound.add(i);
      this.syncRegions();
      this.ctx.onRegionFound(i, p.id);
    }
  }

  /** 마을 가운데 근처 빈 자리 (처음 들어올 때 · 침대 없이 부활) */
  villageSpot(): { x: number; y: number } {
    const { villageX, villageY } = this.geo;
    for (let i = 0; i < 120; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 50 + i * 3;
      const x = villageX + Math.cos(a) * d;
      const y = villageY + Math.sin(a) * d;
      if (!isStuck(x, y, PLAYER_RADIUS, this.ctx.world, "player", 0.5)) return { x, y };
    }
    return { x: villageX, y: villageY + 60 };
  }
}

export function clampTiles(n: unknown): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return ADV.mapTiles;
  // 청크 크기의 배수로 (자원 칸·청크 경계 맞추기)
  const c = ADV.chunkTiles;
  return Math.max(ADV.minMapTiles, Math.min(ADV.maxMapTiles, Math.round(v / c) * c));
}

/** 자원 반경 (상태에 올릴 때) */
export function nodeRadius(kind: string) {
  return RESOURCES[kind as keyof typeof RESOURCES]?.radius ?? 12;
}
