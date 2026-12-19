import { CLASSES, hasUnicornPowers, isClassId } from "./classes";
// 27단계: 장비 시스템 — 6칸 (무기 · 투구 · 갑옷 · 신발 · 반지 · 목걸이), 등급 5단계, 능력치 줄, 전설 특별 효과.
// 서버(생성·검증·적용)와 클라이언트(장비 창·비교·이름)가 함께 쓴다. 숫자만 바꾸면 밸런스 조정.

export type GearSlot = "weapon" | "helm" | "body" | "boots" | "ring" | "amulet";
export const GEAR_SLOTS: GearSlot[] = ["weapon", "helm", "body", "boots", "ring", "amulet"];
export const SLOT_NAMES: Record<GearSlot, string> = { weapon: "무기", helm: "투구", body: "갑옷", boots: "신발", ring: "반지", amulet: "목걸이" };

export type GearBase = "sword" | "bow" | "hammer" | "pickaxe" | "wand" | "helm" | "body" | "boots" | "ring" | "amulet";
export const GEAR_BASES: GearBase[] = ["sword", "bow", "hammer", "pickaxe", "wand", "helm", "body", "boots", "ring", "amulet"];

export interface GearBaseDef {
  name: string;
  slot: GearSlot;
  /** 그림 (client/public/assets/equip/<icon>.png) */
  icon: string;
  /** 무기: 이 직업만 장착 */
  cls?: string;
}

export const GEAR_BASE_DEFS: Record<GearBase, GearBaseDef> = {
  sword: { name: "검", slot: "weapon", icon: "weapon_sword", cls: "warrior" },
  bow: { name: "활", slot: "weapon", icon: "weapon_bow", cls: "hunter" },
  hammer: { name: "망치", slot: "weapon", icon: "weapon_hammer", cls: "builder" },
  pickaxe: { name: "곡괭이", slot: "weapon", icon: "weapon_pickaxe", cls: "gatherer" },
  wand: { name: "별 지팡이", slot: "weapon", icon: "weapon_wand", cls: "unicorn" },
  helm: { name: "투구", slot: "helm", icon: "armor_helm" },
  body: { name: "갑옷", slot: "body", icon: "armor_body" },
  boots: { name: "신발", slot: "boots", icon: "armor_boots" },
  ring: { name: "반지", slot: "ring", icon: "acc_ring" },
  amulet: { name: "목걸이", slot: "amulet", icon: "acc_amulet" },
};

/** 직업 → 무기 */
export const CLASS_WEAPON: Record<string, GearBase> = { warrior: "sword", hunter: "bow", builder: "hammer", gatherer: "pickaxe", unicorn: "wand", moonbunny: "wand", boxcat: "sword", painter: "wand", gentfox: "bow" };

// ───────────────────────── 등급 ─────────────────────────

/** 0 일반 · 1 고급 · 2 희귀 · 3 영웅 · 4 전설 */
export type Rarity = 0 | 1 | 2 | 3 | 4;
export const RARITY_KEYS = ["common", "uncommon", "rare", "epic", "legendary"] as const;
export const RARITY_NAMES = ["일반", "고급", "희귀", "영웅", "전설"];
export const RARITY_COLORS = ["#aaaab4", "#6ec86e", "#5a96ff", "#b464f0", "#ff9628"];
export const RARITY_TINTS = [0xaaaab4, 0x6ec86e, 0x5a96ff, 0xb464f0, 0xff9628];
/** 능력치 줄 수 (전설은 여기에 특별 효과 1개) */
export const RARITY_LINES = [1, 2, 3, 4, 5];
/** 수치 배율 */
export const RARITY_MUL = [1, 1.5, 2.1, 2.8, 3.6];

// ───────────────────────── 능력치 ─────────────────────────

export type GearStat = "atk" | "aspd" | "hp" | "def" | "spd" | "dash" | "cd" | "gather" | "build" | "coin" | "xp";
export const GEAR_STATS: GearStat[] = ["atk", "aspd", "hp", "def", "spd", "dash", "cd", "gather", "build", "coin", "xp"];

export interface GearStatDef {
  name: string;
  icon: string;
  /** 일반 등급 최대값 (× RARITY_MUL) */
  base: number;
  /** % 인가 (hp 만 고정값) */
  pct: boolean;
  /** 줄어드는 게 좋은 것 (쿨타임·비용·받는 피해): 화면에 "-" */
  minus?: boolean;
  /** 이름 앞말 (가장 두드러진 줄) */
  prefix: string;
  /** 모두 합쳐 이만큼까지만 (%) */
  cap?: number;
}

export const GEAR_STAT_DEFS: Record<GearStat, GearStatDef> = {
  atk: { name: "공격력", icon: "⚔️", base: 5, pct: true, prefix: "용맹의" },
  aspd: { name: "공격 속도", icon: "⚡", base: 4, pct: true, prefix: "번개의", cap: 60 },
  hp: { name: "체력", icon: "❤️", base: 10, pct: false, prefix: "곰의" },
  def: { name: "방어력", icon: "🛡️", base: 3, pct: true, prefix: "거북의", cap: 50 },
  spd: { name: "이동 속도", icon: "👟", base: 3, pct: true, prefix: "바람의", cap: 40 },
  dash: { name: "대시 충전", icon: "💨", base: 6, pct: true, minus: true, prefix: "질주의", cap: 50 },
  cd: { name: "스킬 쿨타임", icon: "⏳", base: 5, pct: true, minus: true, prefix: "지혜의", cap: 50 },
  gather: { name: "채집량", icon: "⛏️", base: 8, pct: true, prefix: "풍요의" },
  build: { name: "건설 비용", icon: "🔨", base: 4, pct: true, minus: true, prefix: "장인의", cap: 50 },
  coin: { name: "코인 획득", icon: "💰", base: 8, pct: true, prefix: "황금의" },
  xp: { name: "경험치", icon: "📘", base: 6, pct: true, prefix: "배움의" },
};

/** 칸마다: 첫 줄(주 능력치) 후보 · 나머지 줄 후보 */
export const SLOT_STATS: Record<GearSlot, { main: GearStat[]; pool: GearStat[] }> = {
  weapon: { main: ["atk"], pool: ["aspd", "cd", "hp", "spd", "xp", "coin", "gather", "build"] },
  helm: { main: ["hp"], pool: ["def", "cd", "xp", "gather", "coin", "aspd"] },
  body: { main: ["def"], pool: ["hp", "atk", "spd", "build", "gather", "xp"] },
  boots: { main: ["spd"], pool: ["dash", "hp", "def", "gather", "coin", "xp"] },
  ring: { main: ["aspd", "atk", "coin", "cd"], pool: GEAR_STATS },
  amulet: { main: ["xp", "cd", "hp", "atk"], pool: GEAR_STATS },
};

/** 굴린 값의 범위: 최소 = 최대 × ROLL_MIN */
export const ROLL_MIN = 0.6;

export function statRange(stat: GearStat, r: number): { min: number; max: number } {
  const d = GEAR_STAT_DEFS[stat];
  const max = Math.ceil(d.base * RARITY_MUL[r]);
  return { min: Math.max(1, Math.floor(d.base * RARITY_MUL[r] * ROLL_MIN)), max };
}

// ───────────────────────── 전설 특별 효과 ─────────────────────────

export type LegendFx = "thunder" | "flame" | "life";
export const LEGEND_FX: LegendFx[] = ["thunder", "flame", "life"];
export const LEGEND_DEFS: Record<LegendFx, { name: string; icon: string; desc: string; prefix: string }> = {
  thunder: { name: "천둥", icon: "🌩️", desc: "공격 시 25% 확률로 번개 (가까운 적 3마리에게 피해의 60%)", prefix: "천둥의" },
  flame: { name: "불길", icon: "🔥", desc: "대시한 자리에 3초 동안 불길 (닿은 적에게 0.5초마다 피해)", prefix: "불꽃의" },
  life: { name: "생명", icon: "💖", desc: "몬스터를 처치하면 최대 체력의 5% 회복", prefix: "생명의" },
};
export const LEGEND = {
  thunder: { chance: 0.25, targets: 3, range: 150, mul: 0.6 },
  flame: { lifeMs: 3000, tickMs: 500, radius: 34, dmgMul: 0.45, spacing: 26 },
  life: { healFrac: 0.05 },
};

// ───────────────────────── 장비 하나 ─────────────────────────

export interface GearItem {
  /** 서버가 정한 고유 id */
  id: string;
  b: GearBase;
  r: Rarity;
  /** 능력치 줄 (첫 줄 = 칸의 주 능력치) */
  s: [GearStat, number][];
  fx?: LegendFx;
  /** 69단계: 강화 단계 (+1 ~ +5강, 없으면 +0) — 능력치 줄마다 ENHANCE.perLevel 씩 더 셈 */
  e?: number;
}

/** 69단계: 강화 (수호자 보상 장비가 또 나오면 +1강) */
export const ENHANCE = {
  max: 5,
  /** 1강마다 능력치 줄 값이 이만큼 (비율) 늘어남 — 너무 세면 이 값을 줄인다 */
  perLevel: 0.08,
};

/** 강화를 더한 줄 값 */
export function enhancedValue(v: number, e: number | undefined): number {
  const lv = Math.max(0, Math.min(ENHANCE.max, Math.floor(e ?? 0)));
  return lv ? Math.round(v * (1 + ENHANCE.perLevel * lv)) : v;
}

/** 강화를 더한 능력치 줄들 (화면 · 합계는 이걸로) */
export function gearLines(item: Pick<GearItem, "s" | "e">): [GearStat, number][] {
  return item.s.map(([st, v]) => [st, enhancedValue(v, item.e)]);
}

export const GEAR = {
  /** 가방에 넣을 수 있는 장비 수 (장착한 것 빼고) */
  bagMax: 24,
  /** 상점에 팔기: 등급별 코인 (+ 능력치 합 × perPoint) */
  sellCoins: [15, 40, 110, 280, 700],
  sellPerPoint: 1,
  /** 분해: 등급별 재료 (팀 창고) */
  salvage: [
    { iron: 2, wood: 4 },
    { iron: 4, copper: 2 },
    { iron: 6, gold: 2 },
    { iron: 8, gold: 4, crystal: 2 },
    { iron: 12, gold: 6, crystal: 5 },
  ] as Record<string, number>[],
  /** 떨어진 장비: 줍는 거리 · 사라지기까지 (게임 시각) */
  pickDist: 44,
  lifeMs: 10 * 60_000,
  /** 한 사람이 동시에 가질 수 있는 떨어진 장비 */
  dropMax: 30,
};

export function slotOf(b: GearBase): GearSlot {
  return GEAR_BASE_DEFS[b].slot;
}

/** 이 직업이 장착할 수 있나 (무기는 직업 전용) */
export function canEquip(item: GearItem, cls: string): boolean {
  const c = GEAR_BASE_DEFS[item.b].cls;
  return !c || c === cls || (c === "unicorn" && hasUnicornPowers(cls)) || (isClassId(cls) && CLASSES[cls].gearLike === c);
}

/** 이름 자동 생성: "<앞말> <등급> <종류>" — 전설은 특별 효과, 아니면 두 번째 줄(없으면 첫 줄) 능력치 */
export function gearName(item: Pick<GearItem, "b" | "r" | "s" | "fx" | "e">): string {
  const base = GEAR_BASE_DEFS[item.b]?.name ?? "장비";
  let prefix = "";
  if (item.fx) prefix = LEGEND_DEFS[item.fx].prefix;
  else {
    const line = item.s[1] ?? item.s[0];
    if (line) prefix = GEAR_STAT_DEFS[line[0]].prefix;
  }
  return `${item.e ? `+${item.e} ` : ""}${prefix ? prefix + " " : ""}${RARITY_NAMES[item.r]} ${base}`;
}

/** 줄 하나 글자: "⚔️ 공격력 +12%" */
export function statText(stat: GearStat, v: number): string {
  const d = GEAR_STAT_DEFS[stat];
  return `${d.icon} ${d.name} ${d.minus ? "-" : "+"}${v}${d.pct ? "%" : ""}`;
}

/** 팔 때 받는 코인 */
export function sellPrice(item: GearItem): number {
  return GEAR.sellCoins[item.r] + Math.round(gearLines(item).reduce((a, [, v]) => a + v, 0) * GEAR.sellPerPoint);
}

/** 장비 점수 (머리 위 · 비교용): 등급과 수치 */
export function gearScore(item: GearItem): number {
  let s = 0;
  for (const [st, v] of gearLines(item)) s += v / statRange(st, 0).max;
  return Math.round(s * 10 + (item.fx ? 25 : 0));
}

// ───────────────────────── 합계 (서버 적용 · 화면) ─────────────────────────

export type GearTotals = Record<GearStat, number> & { fx: LegendFx[] };

export function emptyTotals(): GearTotals {
  const t = { fx: [] as LegendFx[] } as GearTotals;
  for (const s of GEAR_STATS) t[s] = 0;
  return t;
}

/** 장착한 장비 합계 (% 는 그대로 정수 %, cap 적용) */
export function gearTotals(items: (GearItem | null | undefined)[]): GearTotals {
  const t = emptyTotals();
  for (const it of items) {
    if (!it) continue;
    for (const [s, v] of gearLines(it)) t[s] += v;
    if (it.fx && !t.fx.includes(it.fx)) t.fx.push(it.fx);
  }
  for (const s of GEAR_STATS) {
    const cap = GEAR_STAT_DEFS[s].cap;
    if (cap !== undefined) t[s] = Math.min(cap, t[s]);
  }
  return t;
}

/** 두 장비 비교: 능력치마다 (새 - 지금). 화면에서 초록(좋아짐)·빨강(나빠짐) */
export function compareGear(next: GearItem, cur: GearItem | null | undefined): { stat: GearStat; diff: number }[] {
  const sum = (it: GearItem | null | undefined) => {
    const m = new Map<GearStat, number>();
    for (const [s, v] of it ? gearLines(it) : []) m.set(s, (m.get(s) ?? 0) + v);
    return m;
  };
  const a = sum(next);
  const b = sum(cur);
  const out: { stat: GearStat; diff: number }[] = [];
  for (const s of GEAR_STATS) {
    const d = (a.get(s) ?? 0) - (b.get(s) ?? 0);
    if (d !== 0) out.push({ stat: s, diff: d });
  }
  return out;
}

// ───────────────────────── 만들기 (서버) ─────────────────────────

/** 등급 굴리기: power = 그곳의 세기 (×2~×12, 몬스터는 지역 위험도로) · minR = 이 등급 이상 확정 */
export const RARITY_WEIGHTS = [60, 27, 9.5, 3, 0.5];
/** 세기 1 오를 때마다 등급별 가중치 변화 (높은 등급일수록 많이 오름) */
export const RARITY_SHIFT = [-0.07, 0.03, 0.22, 0.45, 0.75];

export function rollRarity(power: number, minR = 0, rnd: () => number = Math.random): Rarity {
  const p = Math.max(1, Math.min(14, power));
  const w = RARITY_WEIGHTS.map((b, i) => (i < minR ? 0 : Math.max(0.2, b * (1 + (p - 1) * RARITY_SHIFT[i]))));
  const total = w.reduce((a, b) => a + b, 0);
  let x = rnd() * total;
  for (let i = 0; i < w.length; i++) {
    x -= w[i];
    if (x <= 0) return i as Rarity;
  }
  return Math.max(minR, 0) as Rarity;
}

function pick<T>(list: readonly T[], rnd: () => number): T {
  return list[Math.floor(rnd() * list.length) % list.length];
}

/** 장비 하나 만들기. base 를 주지 않으면 칸·종류는 무작위 (무기는 favorCls 직업 것이 조금 더 잘 나옴) */
export function makeGear(id: string, r: Rarity, opts: { base?: GearBase; favorCls?: string; rnd?: () => number } = {}): GearItem {
  const rnd = opts.rnd ?? Math.random;
  let b = opts.base;
  if (!b) {
    // 무기 35% · 나머지 칸 13%씩
    if (rnd() < 0.35) {
      const own = opts.favorCls ? CLASS_WEAPON[opts.favorCls] : undefined;
      b = own && rnd() < 0.5 ? own : pick(["sword", "bow", "hammer", "pickaxe", "wand"] as GearBase[], rnd);
    } else b = pick(["helm", "body", "boots", "ring", "amulet"] as GearBase[], rnd);
  }
  const slot = slotOf(b);
  const ss = SLOT_STATS[slot];
  const main = pick(ss.main, rnd);
  const chosen: GearStat[] = [main];
  const pool = ss.pool.filter((s) => s !== main);
  while (chosen.length < RARITY_LINES[r] && pool.length > 0) {
    const i = Math.floor(rnd() * pool.length) % pool.length;
    chosen.push(pool[i]);
    pool.splice(i, 1);
  }
  const s = chosen.map((st) => {
    const { min, max } = statRange(st, r);
    return [st, Math.round(min + (max - min) * rnd())] as [GearStat, number];
  });
  const item: GearItem = { id, b, r, s };
  if (r === 4) item.fx = pick(LEGEND_FX, rnd);
  return item;
}

/** 브라우저에서 가져온 장비 검사 (잘못되면 null) — 서버가 만든 범위 안의 값만 */
export function sanitizeGear(raw: unknown): Omit<GearItem, "id"> | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as { b?: unknown; r?: unknown; s?: unknown; fx?: unknown; e?: unknown };
  if (typeof o.b !== "string" || !(GEAR_BASES as string[]).includes(o.b)) return null;
  const b = o.b as GearBase;
  const r = Number(o.r);
  if (!Number.isInteger(r) || r < 0 || r > 4) return null;
  if (!Array.isArray(o.s) || o.s.length !== RARITY_LINES[r]) return null;
  const ss = SLOT_STATS[slotOf(b)];
  const seen = new Set<string>();
  const s: [GearStat, number][] = [];
  for (let i = 0; i < o.s.length; i++) {
    const line = o.s[i];
    if (!Array.isArray(line) || line.length !== 2) return null;
    const st = line[0] as GearStat;
    const v = Number(line[1]);
    if (!(GEAR_STATS as string[]).includes(st) || seen.has(st)) return null;
    if (i === 0 ? !ss.main.includes(st) : !ss.pool.includes(st)) return null;
    const { min, max } = statRange(st, r);
    if (!Number.isInteger(v) || v < min || v > max) return null;
    seen.add(st);
    s.push([st, v]);
  }
  let fx: LegendFx | undefined;
  if (r === 4) {
    if (typeof o.fx !== "string" || !(LEGEND_FX as string[]).includes(o.fx)) return null;
    fx = o.fx as LegendFx;
  } else if (o.fx !== undefined) return null;
  let e: number | undefined;
  if (o.e !== undefined) {
    e = Number(o.e);
    if (!Number.isInteger(e) || e < 1 || e > ENHANCE.max) return null;
  }
  const out: Omit<GearItem, "id"> = fx ? { b, r: r as Rarity, s, fx } : { b, r: r as Rarity, s };
  if (e) out.e = e;
  return out;
}

// ───────────────────────── 떨어지는 곳 (3부) ─────────────────────────

export const GEAR_DROP = {
  /** AI 기지 건물 (벽·탑·포탑·함정·문·집): 낮은 확률 */
  rivalPart: 0.03,
  /** 전초기지 깃발: 보통 */
  outpostFlag: 0.35,
  /** 촌장 집(본진): 확정 · 세기 8 이상이면 희귀 이상, 아니면 고급 이상 */
  hall: { chance: 1, minR: 1, strongMult: 8, strongMinR: 2 },
  /** 꼬마용 금빛 요새 (모험 꼬마용 마을) 촌장 집: 영웅 이상 확정 */
  dragonHallMinR: 3,
  /** 정예 몬스터 (특성이 있으면 특성 하나마다 +) */
  elite: 0.04,
  elitePerAffix: 0.02,
  /** 사냥꾼 · 보스 · 미스터리 상자 대박 */
  hunter: 0.3,
  boss: 0.35,
  mystery: 0.4,
  /** 달님 (최종 보스): 확정 영웅 이상 */
  moonMinR: 3,
  /** 생존 악몽 본부: 부활할 때마다 확정 등급이 한 단계씩 낮아짐 (첫 번째 영웅 → 희귀 → 고급) */
  survivalHallMinR: [3, 2, 1],
  /** 모험: 다시 일어난(재건한) 마을을 다시 정복하면 확정 등급 + (재건 횟수) */
  rebuildBonusR: 1,
};

// ───────────────────────── 69단계: 수호자 보상 ─────────────────────────

/** 수호자(11시·1시·5시·7시)를 잡으면 그 판에 있는 모두가 받는 장비 — 맵 난이도별 등급 */
export const GUARDIAN_GEAR = {
  /** 난이도 → 등급 (쉬움·보통 = 희귀, 어려움 = 영웅, 악몽·헬 = 전설) */
  rarity: { easy: 2, normal: 2, hard: 3, nightmare: 4, hell: 4 } as Record<string, Rarity>,
  /** 받을 칸 (무기는 그 사람 직업 무기) — 6칸 중 하나, 같은 장비(같은 종류·등급)가 또 나오면 +1강 */
  slots: ["weapon", "helm", "body", "boots", "ring", "amulet"] as GearSlot[],
};

/** 69단계: 장비를 다음 판에도 가져가나 — 기본은 판이 끝나면 사라짐 (false) */
export const GEAR_CARRY_BETWEEN_RUNS = false;
