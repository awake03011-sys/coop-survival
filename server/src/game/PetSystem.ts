import {
  isPetKind,
  PET,
  PET_GROW,
  PET_MOOD,
  PET_TREAT,
  PET_YARD,
  PET_HIDE,
  petLevel,
  petStage,
  PETS,
  PetKind,
  petDisplayName,
  RESOURCE_TYPES,
  Stock,
} from "../../../shared/src/constants";
import { MonsterSystem } from "./MonsterSystem";
import { GameState, Pet } from "../rooms/schema";

/** GameRoom 이 펫 시스템에 주는 기능 */
export interface PetContext {
  state: GameState;
  monsters: MonsterSystem;
  now(): number;
  gain(amount: Partial<Stock>): Partial<Stock>;
  floatAt(x: number, y: number, text: string, color: string, by?: string): void;
  broadcast(type: string, message: unknown): void;
  /** 19단계: 펫 기분이 내려가는 속도 배율 (마을 예쁨 점수) */
  moodDecayMul?(): number;
  /** 19단계 펫 마당: 쉬는 펫이 머무는 곳 (펫 집, 없으면 마을 가운데) */
  yardHome?(): { x: number; y: number } | null;
  /** 이 자리 근처에 채워진 밥그릇 / 물그릇이 있는지 */
  bowlsNear?(x: number, y: number): { food: boolean; water: boolean };
  /** 21단계 환생 "펫 키우기": 이 주인의 펫 경험치 배율 */
  petXpMul?(owner: string): number;
}

/** 저장 · 옮기기용 펫 정보 */
export interface PetData {
  kind: PetKind;
  xp?: number;
  name?: string;
  mood?: number;
}

interface PetRuntime {
  x: number;
  y: number;
  /** 44단계: 숨긴 펫은 위치를 이 시각에만 보냄 (렉 줄이기) */
  syncAt?: number;
  /** 능력 타이머 (ms) */
  timer: number;
  regenFrac: number;
  /** 18단계 펫 쿠키: 이 게임 시각까지 기분 좋음 (능력 세짐) */
  happyUntil?: number;
  /** 19단계: 기분 · 밥그릇 경험치 소수점 */
  moodFrac: number;
  xpFrac: number;
  /** 다시 쓰다듬을 수 있는 시각 */
  patAt: number;
}

/**
 * 15단계: 펫 — 주인을 따라다니며 능력을 쓴다.
 * state.pets 의 키: 데리고 다니는 펫 = 주인 sessionId, 19단계 쉬는 펫(펫 마당) = "<주인>#<번호>" (resting = true)
 * - 젤리: 근처 적 몸통박치기 / 다람쥐: 가끔 자원 / 박쥐: (화면) 밤에 몬스터 방향
 * - 버섯: 주인 회복 / 구름: 근처 농장 생산 증가 / 털실: 주변 적 느리게
 * 19단계: 경험치 → 레벨 → 아기·어린이·어른 (능력 세기 PET_STAGES.power), 기분(하트), 이름
 */
export class PetSystem {
  private runtime = new Map<string, PetRuntime>();
  private yardSeq = 0;
  private moodTick = 0;

  constructor(private ctx: PetContext) {}

  has(owner: string) {
    return this.ctx.state.pets.has(owner);
  }

  kindOf(owner: string): PetKind | undefined {
    const k = this.ctx.state.pets.get(owner)?.kind;
    return isPetKind(k) ? k : undefined;
  }

  /** 이 사람의 펫 수 (데리고 다니는 펫 + 쉬는 펫) */
  count(owner: string): number {
    let n = 0;
    this.ctx.state.pets.forEach((p) => {
      if (p.owner === owner) n++;
    });
    return n;
  }

  /** 이 사람의 쉬는 펫 키들 */
  restingKeys(owner: string): string[] {
    const out: string[] = [];
    this.ctx.state.pets.forEach((p, key) => {
      if (p.owner === owner && p.resting) out.push(key);
    });
    return out;
  }

  private fill(pet: Pet, data: PetData) {
    pet.kind = data.kind;
    pet.xp = Math.max(0, Math.min(65535, Math.floor(data.xp ?? 0) || 0));
    pet.lv = petLevel(pet.xp);
    pet.name = typeof data.name === "string" ? data.name : "";
    pet.mood = Math.max(PET_MOOD.floor, Math.min(PET_MOOD.max, Math.round(data.mood ?? PET_MOOD.start)));
  }

  /** 44단계: 펫을 숨긴 주인들 (새로 생긴 펫도 숨김) */
  private hiddenOwners = new Set<string>();

  /** 44단계: 이 사람의 펫 모두 숨기기 / 보이기 (능력은 그대로) */
  setHidden(owner: string, on: boolean) {
    if (on) this.hiddenOwners.add(owner);
    else this.hiddenOwners.delete(owner);
    this.ctx.state.pets.forEach((p, key) => {
      if (key !== owner && p.owner !== owner) return;
      p.hidden = on;
      // 다시 보일 때는 바로 지금 자리로
      const rt = this.runtime.get(key);
      if (!on && rt && !p.resting) {
        p.x = Math.max(0, Math.round(rt.x));
        p.y = Math.max(0, Math.round(rt.y));
      }
    });
  }

  isHidden(owner: string) {
    return this.hiddenOwners.has(owner);
  }

  private newRuntime(x: number, y: number): PetRuntime {
    return { x, y, timer: 0, regenFrac: 0, moodFrac: 0, xpFrac: 0, patAt: 0 };
  }

  /** 데리고 다니는 펫 (주인 키) */
  add(owner: string, kind: PetKind, x: number, y: number, xp = 0, extra: { name?: string; mood?: number } = {}) {
    const pet = new Pet();
    this.fill(pet, { kind, xp, ...extra });
    pet.owner = owner;
    pet.hidden = this.hiddenOwners.has(owner);
    // 16단계: 좌표는 부호 없는 16비트 → 0 아래로 내려가지 않게
    pet.x = Math.max(0, Math.round(x));
    pet.y = Math.max(0, Math.round(y));
    this.ctx.state.pets.set(owner, pet);
    this.runtime.set(owner, this.newRuntime(x, y));
  }

  /** 19단계 펫 마당: 쉬는 펫 하나 더 */
  addResting(owner: string, data: PetData): string {
    const key = `${owner}#${++this.yardSeq}`;
    const pet = new Pet();
    this.fill(pet, data);
    pet.owner = owner;
    pet.resting = true;
    pet.hidden = this.hiddenOwners.has(owner);
    const home = this.ctx.yardHome?.();
    const a = Math.random() * Math.PI * 2;
    const r = 20 + Math.random() * (PET_YARD.roam - 30);
    pet.x = Math.max(0, Math.round((home?.x ?? this.ctx.state.villageX) + Math.cos(a) * r));
    pet.y = Math.max(0, Math.round((home?.y ?? this.ctx.state.villageY) + Math.sin(a) * r * 0.35));
    this.ctx.state.pets.set(key, pet);
    this.runtime.set(key, this.newRuntime(pet.x, pet.y));
    return key;
  }

  /** 이 사람의 펫 모두 없애기 (나갈 때 · 판 끝) */
  remove(owner: string) {
    for (const [key, p] of [...this.ctx.state.pets.entries()]) {
      if (key === owner || p.owner === owner) {
        this.ctx.state.pets.delete(key);
        this.runtime.delete(key);
      }
    }
  }

  clear() {
    for (const id of [...this.ctx.state.pets.keys()]) {
      this.ctx.state.pets.delete(id);
      this.runtime.delete(id);
    }
  }

  /** 펫 정보 (저장 · 바꾸기) */
  data(key: string): PetData | undefined {
    const p = this.ctx.state.pets.get(key);
    if (!p || !isPetKind(p.kind)) return;
    return { kind: p.kind, xp: p.xp || undefined, name: p.name || undefined, mood: p.mood };
  }

  /** 19단계 펫 마당: 데리고 다니는 펫과 쉬는 펫 바꾸기 (펫이 없으면 쉬는 펫이 나옴) */
  swap(owner: string, restKey: string): boolean {
    const { pets } = this.ctx.state;
    const rest = pets.get(restKey);
    if (!rest || !rest.resting || rest.owner !== owner) return false;
    const p = this.ctx.state.players.get(owner);
    const restData = this.data(restKey)!;
    const active = pets.get(owner);
    if (active) {
      const activeData = this.data(owner)!;
      this.fill(rest, activeData);
      rest.happy = false;
      this.fill(active, restData);
      active.happy = false;
      const rt = this.runtime.get(owner);
      if (rt) rt.happyUntil = undefined;
    } else {
      pets.delete(restKey);
      this.runtime.delete(restKey);
      this.add(owner, restData.kind, (p?.x ?? rest.x) - PET.followDist, p?.y ?? rest.y, restData.xp, restData);
    }
    return true;
  }

  /** 18단계 펫 쿠키: 잠깐 기분 좋음 → 능력 세짐 (19단계: 기분도 오름) */
  cheer(owner: string, ms: number) {
    const rt = this.runtime.get(owner);
    const pet = this.ctx.state.pets.get(owner);
    if (!rt || !pet) return;
    rt.happyUntil = this.ctx.now() + ms;
    pet.happy = true;
    this.addMood(owner, PET_MOOD.cookie);
  }

  addMood(key: string, n: number) {
    const pet = this.ctx.state.pets.get(key);
    if (pet) pet.mood = Math.max(PET_MOOD.floor, Math.min(PET_MOOD.max, pet.mood + n));
  }

  /** 19단계: 경험치 → 레벨이 오르면 알림 (단계가 바뀌면 자람 축하) */
  gainXp(key: string, n: number) {
    const pet = this.ctx.state.pets.get(key);
    if (!pet || n <= 0) return;
    const before = pet.lv || 1;
    n *= this.ctx.petXpMul?.(pet.owner) ?? 1;
    pet.xp = Math.min(65535, pet.xp + Math.floor(n));
    const lv = petLevel(pet.xp);
    if (lv === before) return;
    pet.lv = lv;
    const prev = petStage(before);
    const stage = petStage(lv);
    const grew = prev.id !== stage.id;
    this.ctx.broadcast("petGrow", { key, owner: pet.owner, lv, stage: stage.id, grew, x: pet.x, y: pet.y });
    if (!grew) this.ctx.floatAt(pet.x, pet.y - 26, `🐾 Lv${lv}`, "#ffe08a");
  }

  /** 19단계: 쓰다듬기 (가까이, 잠깐 쉬었다가 다시) */
  pat(owner: string): string | null {
    const pet = this.ctx.state.pets.get(owner);
    const p = this.ctx.state.players.get(owner);
    const rt = this.runtime.get(owner);
    if (!pet || !p || !rt) return "펫이 없어요";
    if (Math.hypot(pet.x - p.x, pet.y - p.y) > PET_GROW.patRange) return "펫 가까이에서 쓰다듬을 수 있어요";
    const now = this.ctx.now();
    if (now < rt.patAt) return `조금 있다가 또 쓰다듬어 주세요 (${Math.ceil((rt.patAt - now) / 1000)}초)`;
    rt.patAt = now + PET_GROW.patCooldownMs;
    this.addMood(owner, PET_MOOD.pat);
    this.gainXp(owner, PET_GROW.xp.pat);
    this.ctx.broadcast("petPat", { owner, x: pet.x, y: pet.y });
    return null;
  }

  /** 주인이 몬스터를 잡음: 펫이 근처에 있으면 같이 싸운 경험치 */
  onOwnerKill(owner: string, x: number, y: number, kind: "normal" | "elite" | "boss") {
    const pet = this.ctx.state.pets.get(owner);
    if (!pet || Math.hypot(pet.x - x, pet.y - y) > PET_GROW.fightRange) return;
    this.gainXp(owner, kind === "boss" ? PET_GROW.xp.bossKill : kind === "elite" ? PET_GROW.xp.eliteKill : PET_GROW.xp.kill);
  }

  /** 능력 세기: 단계 × 쿠키(신남) × 기분 보너스 */
  power(key: string) {
    const pet = this.ctx.state.pets.get(key);
    if (!pet) return 1;
    return petStage(pet.lv || 1).power * (pet.happy ? PET_TREAT.cookie.mul : 1) * (pet.mood >= PET_MOOD.bonusAt ? PET_MOOD.bonusMul : 1);
  }

  /** 아기 구름: 이 농장 근처에 구름이 있으면 생산 배율 (자랄수록 · 기분 좋으면 더) */
  farmBoost(x: number, y: number): number {
    let mul = 1;
    this.ctx.state.pets.forEach((pet, key) => {
      if (pet.resting || pet.kind !== "pet_cloud") return;
      if (Math.hypot(pet.x - x, pet.y - y) <= PET.cloud.radius) mul = Math.max(mul, 1 + (PET.cloud.farmMul - 1) * this.power(key));
    });
    return mul;
  }

  update(dtMs: number, night: boolean) {
    const { state } = this.ctx;
    const now = this.ctx.now();
    const dt = dtMs / 1000;
    this.updateMood(dtMs);
    state.pets.forEach((pet, key) => {
      if (pet.resting) return;
      const owner = key;
      const p = state.players.get(owner);
      let rt = this.runtime.get(owner);
      if (!rt) {
        rt = this.newRuntime(pet.x, pet.y);
        this.runtime.set(owner, rt);
      }
      if (!p) return; // 주인이 잠깐 나감: 그 자리에서 기다림
      // ── 따라다니기 (주인 뒤쪽, 너무 멀면 순간이동) ──
      const dx = p.x - rt.x;
      const dy = p.y - rt.y;
      const d = Math.hypot(dx, dy);
      if (d > PET.teleportDist) {
        rt.x = p.x - PET.followDist;
        rt.y = p.y;
      } else if (d > PET.followDist) {
        const step = Math.min(d - PET.followDist, PET.speed * dt * (d > PET.followDist * 3 ? 1.6 : 1));
        rt.x += (dx / d) * step;
        rt.y += (dy / d) * step;
      }
      // 44단계: 숨긴 펫은 아무도 그리지 않으니 위치는 1초에 한 번만 (능력 · 쓰다듬기 거리용)
      if (!pet.hidden || now >= (rt.syncAt ?? 0)) {
        pet.x = Math.max(0, Math.round(rt.x));
        pet.y = Math.max(0, Math.round(rt.y));
        if (pet.hidden) rt.syncAt = now + PET_HIDE.syncMs;
      }
      if (rt.happyUntil !== undefined && now >= rt.happyUntil) {
        rt.happyUntil = undefined;
        pet.happy = false;
      }
      if (p.dead) return; // 주인이 쓰러지면 능력 쉼

      const power = this.power(owner);
      rt.timer += dtMs * (pet.happy ? PET_TREAT.cookie.mul : 1); // 신나면 능력을 더 자주
      switch (pet.kind as PetKind) {
        case "pet_jelly": {
          if (rt.timer < PET.jelly.intervalMs) break;
          let best: { id: string; d: number; x: number; y: number } | null = null;
          this.ctx.monsters.forEachNear(rt.x, rt.y, PET.jelly.range + 40, (id, m) => {
            const md = Math.hypot(m.x - rt!.x, m.y - rt!.y) - m.radius;
            if (md <= PET.jelly.range && (!best || md < best.d)) best = { id, d: md, x: m.x, y: m.y };
          });
          if (!best) break;
          rt.timer = 0;
          const b = best as { id: string; d: number; x: number; y: number };
          const len = Math.hypot(b.x - rt.x, b.y - rt.y) || 1;
          const dmg = (PET.jelly.damage + PET.jelly.damagePerDay * Math.max(0, state.day - 1)) * power;
          this.ctx.monsters.damage(b.id, dmg, owner, (b.x - rt.x) / len, (b.y - rt.y) / len);
          this.ctx.broadcast("petAct", { owner, x: Math.round(b.x), y: Math.round(b.y) });
          this.gainXp(owner, PET_GROW.xp.hit);
          break;
        }
        case "pet_squirrel": {
          // 자랄수록 더 자주 주워 옴
          if (rt.timer < PET.squirrel.intervalMs / power) break;
          rt.timer = 0;
          const res = (["wood", "stone", "ore", "food"] as const)[Math.floor(Math.random() * 4)];
          const n = PET.squirrel.min + Math.floor(Math.random() * (PET.squirrel.max - PET.squirrel.min + 1));
          const got = this.ctx.gain({ [res]: n })[res] ?? 0;
          if (got > 0) this.ctx.floatAt(rt.x, rt.y - 24, `🌰 ${RESOURCE_TYPES[res].label} +${got}`, "#ffd9a0", owner);
          this.ctx.broadcast("petAct", { owner, x: pet.x, y: pet.y });
          break;
        }
        case "pet_shroom": {
          if (p.hp >= p.maxHp) break;
          rt.regenFrac += PET.shroom.healPerSec * dt * power;
          const whole = Math.floor(rt.regenFrac);
          if (whole > 0) {
            rt.regenFrac -= whole;
            p.hp = Math.min(p.maxHp, p.hp + whole);
          }
          break;
        }
        case "pet_yarn": {
          if (rt.timer < 400) break;
          rt.timer = 0;
          const yr = PET.yarn.radius * (1 + (power - 1) * 0.6);
          this.ctx.monsters.forEachNear(rt.x, rt.y, yr + 30, (id, m) => {
            if (Math.hypot(m.x - rt!.x, m.y - rt!.y) <= yr + m.radius) this.ctx.monsters.slow(id, PET.yarn.slowMul, PET.yarn.slowMs, now);
          });
          break;
        }
        // 아기 박쥐(밤 몬스터 방향)는 화면에서, 아기 구름(농장)은 Structures 가 farmBoost 로 물어봄
        default:
          break;
      }
    });
    void night;
  }

  /** 19단계: 1초마다 — 기분이 조금씩 내려가고, 밥그릇이 채워져 있으면 쉬는 펫 기분·경험치가 오름 */
  private updateMood(dtMs: number) {
    this.moodTick += dtMs;
    if (this.moodTick < 1000) return;
    const sec = this.moodTick / 1000;
    this.moodTick = 0;
    const decayMul = this.ctx.moodDecayMul?.() ?? 1;
    this.ctx.state.pets.forEach((pet, key) => {
      const rt = this.runtime.get(key) ?? this.newRuntime(pet.x, pet.y);
      this.runtime.set(key, rt);
      // 주인이 없는 동안(나감)은 그대로
      if (!this.ctx.state.players.has(pet.owner)) return;
      const bowls = this.ctx.bowlsNear?.(pet.x, pet.y) ?? { food: false, water: false };
      let dm = -(PET_MOOD.decayPerMin / 60) * sec * decayMul * (bowls.water ? PET_MOOD.waterDecayMul : 1);
      if (pet.resting && bowls.food) {
        dm += (PET_MOOD.bowlPerMin / 60) * sec;
        rt.xpFrac += (PET_YARD.bowlXpPerMin / 60) * sec;
        const whole = Math.floor(rt.xpFrac);
        if (whole > 0) {
          rt.xpFrac -= whole;
          this.gainXp(key, whole);
        }
      }
      rt.moodFrac += dm;
      const step = rt.moodFrac > 0 ? Math.floor(rt.moodFrac) : Math.ceil(rt.moodFrac);
      if (step !== 0) {
        rt.moodFrac -= step;
        const next = Math.max(PET_MOOD.floor, Math.min(PET_MOOD.max, pet.mood + step));
        if (next !== pet.mood) pet.mood = next;
      }
    });
  }

  /** 테스트: 시간이 흐른 것처럼 기분 · 밥그릇 계산 */
  advanceMood(ms: number) {
    this.moodTick = 0;
    this.updateMood(ms);
  }

  /** 쉬는 펫들을 펫 집 근처로 (펫 집을 새로 지었을 때) */
  gatherResting() {
    const home = this.ctx.yardHome?.();
    if (!home) return;
    this.ctx.state.pets.forEach((pet, key) => {
      if (!pet.resting) return;
      const a = Math.random() * Math.PI * 2;
      const r = 20 + Math.random() * (PET_YARD.roam - 30);
      pet.x = Math.max(0, Math.round(home.x + Math.cos(a) * r));
      pet.y = Math.max(0, Math.round(home.y + Math.sin(a) * r * 0.35));
      const rt = this.runtime.get(key);
      if (rt) {
        rt.x = pet.x;
        rt.y = pet.y;
      }
    });
  }

  /** 21단계: 데리고 다니는 펫을 (x, y) 로 (새 판 시작) · 쉬는 펫은 펫 집(없으면 시작 지점) 근처로 */
  moveTo(owner: string, x: number, y: number) {
    const pet = this.ctx.state.pets.get(owner);
    const rt = this.runtime.get(owner);
    if (pet && rt) {
      pet.x = rt.x = Math.max(0, Math.round(x));
      pet.y = rt.y = Math.max(0, Math.round(y));
    }
    this.gatherResting();
  }

  /** 저장용: 주인 sessionId → 펫 종류 */
  snapshot(): { owner: string; kind: string }[] {
    return [...this.ctx.state.pets.values()].filter((p) => !p.resting).map((p) => ({ owner: p.owner, kind: p.kind }));
  }

  /** 이름 (화면 표시) */
  static nameOf(kind: PetKind, lv = 1, name?: string) {
    return name ? name : petDisplayName(kind, lv) || PETS[kind].name;
  }
}
