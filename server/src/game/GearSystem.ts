// 27단계: 장비 — 사람마다 장착 6칸 + 가방, 개인 드롭(내 것은 나만 보고 나만 주움), 팔기·분해, 저장.
import {
  canEquip,
  CLASS_WEAPON,
  emptyTotals,
  ENHANCE,
  GearBase,
  GUARDIAN_GEAR,
  GEAR,
  GEAR_SLOTS,
  gearName,
  gearTotals,
  GearItem,
  GearSlot,
  GearTotals,
  makeGear,
  Rarity,
  sanitizeGear,
  sellPrice,
  slotOf,
} from "../../../shared/src/constants";

export interface GearDrop {
  id: string;
  item: GearItem;
  x: number;
  y: number;
  born: number;
}

export interface GearOwner {
  eq: Record<GearSlot, GearItem | null>;
  bag: GearItem[];
  drops: Map<string, GearDrop>;
}

/** 저장 형식 (방 저장 · 브라우저 저장 모두) */
export interface SavedGear {
  eq: Omit<GearItem, "id">[];
  bag: Omit<GearItem, "id">[];
}

export interface GearContext {
  now(): number;
  send(sid: string, type: string, msg: unknown): void;
  /** 장착이 바뀜 → 능력치 다시 계산 */
  onTotals(sid: string, totals: GearTotals, eq: Record<GearSlot, GearItem | null>): void;
  /** 그 사람 위치 · 직업 (없거나 쓰러졌으면 null) */
  player(sid: string): { x: number; y: number; cls: string; dead: boolean; name: string } | null;
}

/** 69단계: 수호자 보상 결과 */
export interface GuardianGearResult {
  /** 받은 (또는 강화된) 장비 */
  item: Omit<GearItem, "id">;
  /** 같은 장비가 있어서 +1강 */
  enhanced: boolean;
  /** 같은 장비가 이미 +5강 (또는 가방이 가득) → 재료로 바꿈 */
  salvaged: boolean;
  /** 새 장비를 빈 칸에 바로 장착 */
  equipped: boolean;
}

type GearLike = Omit<GearItem, "id"> & { id?: string };

/** 수호자 보상 종류 고르기: 6칸 중 하나 (무기는 그 사람 직업 무기) */
export function guardianGearBase(cls: string, rnd: () => number = Math.random): GearBase {
  const slots = GUARDIAN_GEAR.slots;
  const slot = slots[Math.floor(rnd() * slots.length) % slots.length];
  return slot === "weapon" ? (CLASS_WEAPON[cls] ?? "sword") : (slot as GearBase);
}

/** 같은 장비(같은 종류 · 같은 등급) 중 강화할 것 — 강화가 가장 높은 것 (+5강은 빼고). 없으면 undefined, 모두 +5강이면 "max" */
function enhanceTarget(items: GearLike[], b: GearBase, r: Rarity): GearLike | "max" | undefined {
  const same = items.filter((it) => it.b === b && it.r === r);
  if (same.length === 0) return undefined;
  const open = same.filter((it) => (it.e ?? 0) < ENHANCE.max).sort((a, c) => (c.e ?? 0) - (a.e ?? 0));
  return open[0] ?? "max";
}

function emptyEq(): Record<GearSlot, GearItem | null> {
  return { weapon: null, helm: null, body: null, boots: null, ring: null, amulet: null };
}

export class GearSystem {
  private owners = new Map<string, GearOwner>();
  private seq = 0;
  private fullWarnAt = new Map<string, number>();

  constructor(private ctx: GearContext) {}

  newId() {
    this.seq++;
    return `g${this.seq.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  }

  of(sid: string): GearOwner {
    let o = this.owners.get(sid);
    if (!o) {
      o = { eq: emptyEq(), bag: [], drops: new Map() };
      this.owners.set(sid, o);
    }
    return o;
  }

  remove(sid: string) {
    this.owners.delete(sid);
  }

  clearAll() {
    for (const [sid, o] of this.owners) {
      o.eq = emptyEq();
      o.bag = [];
      o.drops.clear();
      this.changed(sid);
    }
  }

  /** 떨어진 장비만 모두 치움 (새 판 · 새 세계) */
  clearDrops() {
    for (const [sid, o] of this.owners) {
      for (const id of o.drops.keys()) this.ctx.send(sid, "gearGone", { id });
      o.drops.clear();
    }
  }

  totals(sid: string): GearTotals {
    const o = this.owners.get(sid);
    return o ? gearTotals(GEAR_SLOTS.map((s) => o.eq[s])) : emptyTotals();
  }

  /** 장착 · 가방이 바뀜 → 능력치 · 주인에게 알림 */
  changed(sid: string) {
    const o = this.of(sid);
    this.ctx.onTotals(sid, this.totals(sid), o.eq);
    this.ctx.send(sid, "gearState", { eq: o.eq, bag: o.bag, bagMax: GEAR.bagMax });
  }

  /** 지금 상태 + 떨어진 내 장비를 다시 보냄 (들어왔을 때) */
  resend(sid: string) {
    this.changed(sid);
    const o = this.of(sid);
    for (const d of o.drops.values()) this.ctx.send(sid, "gearDrop", { id: d.id, x: Math.round(d.x), y: Math.round(d.y), r: d.item.r, b: d.item.b, quiet: true });
  }

  // ───────────────────────── 저장 ─────────────────────────

  save(sid: string): SavedGear | undefined {
    const o = this.owners.get(sid);
    if (!o) return undefined;
    const strip = (it: GearItem) => {
      const { id: _id, ...rest } = it;
      return rest;
    };
    const eq = GEAR_SLOTS.map((s) => o.eq[s]).filter((x): x is GearItem => !!x).map(strip);
    if (eq.length === 0 && o.bag.length === 0) return undefined;
    return { eq, bag: o.bag.map(strip) };
  }

  /** 저장한 것 (또는 브라우저에서 가져온 것) 불러오기 — 잘못된 장비는 버림. 가져온 수 */
  load(sid: string, raw: unknown, cls: string): number {
    const o = this.of(sid);
    o.eq = emptyEq();
    o.bag = [];
    if (!raw || typeof raw !== "object") return 0;
    const r = raw as { eq?: unknown; bag?: unknown };
    let n = 0;
    for (const x of Array.isArray(r.eq) ? r.eq.slice(0, 6) : []) {
      const g = sanitizeGear(x);
      if (!g) continue;
      const item = { ...g, id: this.newId() } as GearItem;
      const slot = slotOf(item.b);
      if (!o.eq[slot] && canEquip(item, cls)) o.eq[slot] = item;
      else if (o.bag.length < GEAR.bagMax) o.bag.push(item);
      n++;
    }
    for (const x of Array.isArray(r.bag) ? r.bag.slice(0, GEAR.bagMax) : []) {
      const g = sanitizeGear(x);
      if (!g || o.bag.length >= GEAR.bagMax) continue;
      o.bag.push({ ...g, id: this.newId() } as GearItem);
      n++;
    }
    return n;
  }

  // ───────────────────────── 69단계: 수호자 보상 ─────────────────────────

  /** 수호자 보상 한 개: 같은 장비가 있으면 +1강, 없으면 새 장비 (그 칸이 비었으면 바로 장착, 아니면 가방) */
  reward(sid: string, r: Rarity, cls: string, rnd: () => number = Math.random, base?: GearBase): GuardianGearResult {
    const o = this.of(sid);
    const b = base ?? guardianGearBase(cls, rnd);
    const all: GearItem[] = [...GEAR_SLOTS.map((s) => o.eq[s]).filter((x): x is GearItem => !!x), ...o.bag];
    const t = enhanceTarget(all, b, r);
    const strip = (it: GearItem): Omit<GearItem, "id"> => {
      const { id: _id, ...rest } = it;
      return rest;
    };
    let res: GuardianGearResult;
    if (t && t !== "max") {
      t.e = (t.e ?? 0) + 1;
      res = { item: strip(t as GearItem), enhanced: true, salvaged: false, equipped: false };
    } else {
      const item = makeGear(this.newId(), r, { base: b, rnd });
      const slot = slotOf(b);
      if (t === "max") res = { item: strip(item), enhanced: false, salvaged: true, equipped: false };
      else if (!o.eq[slot] && canEquip(item, cls)) {
        o.eq[slot] = item;
        res = { item: strip(item), enhanced: false, salvaged: false, equipped: true };
      } else if (o.bag.length < GEAR.bagMax) {
        o.bag.unshift(item);
        res = { item: strip(item), enhanced: false, salvaged: false, equipped: false };
      } else res = { item: strip(item), enhanced: false, salvaged: true, equipped: false };
    }
    this.changed(sid);
    return res;
  }

  /** 잠깐 나간 사람(저장된 장비)에게도 같은 보상 — 돌아오면 받아 있음 */
  rewardSaved(saved: SavedGear, r: Rarity, cls: string, rnd: () => number = Math.random): GuardianGearResult {
    const b = guardianGearBase(cls, rnd);
    const t = enhanceTarget([...saved.eq, ...saved.bag], b, r);
    if (t && t !== "max") {
      t.e = (t.e ?? 0) + 1;
      return { item: { ...t }, enhanced: true, salvaged: false, equipped: false };
    }
    const { id: _id, ...item } = makeGear("x", r, { base: b, rnd });
    if (t === "max" || saved.bag.length >= GEAR.bagMax) return { item, enhanced: false, salvaged: true, equipped: false };
    const slot = slotOf(b);
    if (!saved.eq.some((it) => slotOf(it.b) === slot)) {
      saved.eq.push(item);
      return { item, enhanced: false, salvaged: false, equipped: true };
    }
    saved.bag.unshift(item);
    return { item, enhanced: false, salvaged: false, equipped: false };
  }

  // ───────────────────────── 장착 · 팔기 · 분해 ─────────────────────────

  /** 가방의 장비를 장착 (그 칸에 있던 것은 가방으로). 못 하면 이유 */
  equip(sid: string, id: string, cls: string): string | null {
    const o = this.of(sid);
    const i = o.bag.findIndex((it) => it.id === id);
    if (i < 0) return "가방에 없는 장비예요";
    const item = o.bag[i];
    if (!canEquip(item, cls)) return "다른 직업의 무기예요 (팔거나 분해할 수 있어요)";
    const slot = slotOf(item.b);
    const old = o.eq[slot];
    o.bag.splice(i, 1);
    o.eq[slot] = item;
    if (old) o.bag.splice(i, 0, old);
    this.changed(sid);
    return null;
  }

  unequip(sid: string, slot: GearSlot): string | null {
    const o = this.of(sid);
    const it = o.eq[slot];
    if (!it) return null;
    if (o.bag.length >= GEAR.bagMax) return `가방이 가득 찼어요 (${GEAR.bagMax}칸)`;
    o.eq[slot] = null;
    o.bag.unshift(it);
    this.changed(sid);
    return null;
  }

  /** 직업이 바뀜: 맞지 않는 무기는 가방으로 */
  checkClass(sid: string, cls: string) {
    const o = this.owners.get(sid);
    const w = o?.eq.weapon;
    if (!o || !w || canEquip(w, cls)) return;
    o.eq.weapon = null;
    if (o.bag.length < GEAR.bagMax) o.bag.unshift(w);
    this.changed(sid);
  }

  /** 가방에서 꺼내 없앰 (팔기·분해) */
  take(sid: string, id: string): GearItem | null {
    const o = this.of(sid);
    const i = o.bag.findIndex((it) => it.id === id);
    if (i < 0) return null;
    const [it] = o.bag.splice(i, 1);
    this.changed(sid);
    return it;
  }

  peek(sid: string, id: string): GearItem | null {
    return this.of(sid).bag.find((it) => it.id === id) ?? null;
  }

  static price(item: GearItem) {
    return sellPrice(item);
  }

  // ───────────────────────── 떨어진 장비 ─────────────────────────

  /** 그 사람 몫으로 하나 떨어뜨림 (그 사람만 봄) */
  drop(sid: string, x: number, y: number, r: Rarity, favorCls?: string): GearDrop | null {
    const o = this.of(sid);
    if (o.drops.size >= GEAR.dropMax) {
      // 가장 오래된 것부터 치움
      const first = o.drops.keys().next().value as string;
      o.drops.delete(first);
      this.ctx.send(sid, "gearGone", { id: first });
    }
    const item = makeGear(this.newId(), r, { favorCls });
    const a = Math.random() * Math.PI * 2;
    const d = 14 + Math.random() * 22;
    const drop: GearDrop = { id: item.id, item, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, born: this.ctx.now() };
    o.drops.set(drop.id, drop);
    this.ctx.send(sid, "gearDrop", { id: drop.id, x: Math.round(drop.x), y: Math.round(drop.y), r, b: item.b });
    return drop;
  }

  /** 매 틱(조금씩): 가까이 가면 줍기 · 오래되면 사라짐 */
  update() {
    const now = this.ctx.now();
    for (const [sid, o] of this.owners) {
      if (o.drops.size === 0) continue;
      const p = this.ctx.player(sid);
      for (const [id, d] of o.drops) {
        if (now - d.born > GEAR.lifeMs) {
          o.drops.delete(id);
          this.ctx.send(sid, "gearGone", { id });
          continue;
        }
        if (!p || p.dead || Math.hypot(p.x - d.x, p.y - d.y) > GEAR.pickDist) continue;
        if (o.bag.length >= GEAR.bagMax) {
          // 가방이 가득 차면 그대로 둠 (5초마다 한 번 알림)
          if (now - (this.fullWarnAt.get(sid) ?? -1e9) < 5000) continue;
          this.fullWarnAt.set(sid, now);
          this.ctx.send(sid, "buildError", { reason: `장비 가방이 가득 찼어요 (${GEAR.bagMax}칸) — 팔거나 분해해 주세요` });
          continue;
        }
        o.drops.delete(id);
        o.bag.unshift(d.item);
        this.ctx.send(sid, "gearGone", { id, picked: true });
        this.ctx.send(sid, "gearGot", { item: d.item, name: gearName(d.item) });
        this.changed(sid);
      }
    }
  }

  dropsOf(sid: string) {
    return [...(this.owners.get(sid)?.drops.values() ?? [])];
  }

  bagFull(sid: string) {
    return this.of(sid).bag.length >= GEAR.bagMax;
  }
}
