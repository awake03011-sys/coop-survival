import { isPetKind, PET, PET_TREAT, PETS, PetKind, RESOURCE_TYPES, Stock } from "../../../shared/src/constants";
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
}

interface PetRuntime {
  x: number;
  y: number;
  /** 능력 타이머 (ms) */
  timer: number;
  regenFrac: number;
  /** 18단계 펫 쿠키: 이 게임 시각까지 기분 좋음 (능력 세짐) */
  happyUntil?: number;
}

/**
 * 15단계: 펫 — 주인을 따라다니며 능력을 쓴다. state.pets 의 키는 주인 sessionId.
 * - 아기 젤리: 근처 적 몸통박치기 / 아기 다람쥐: 가끔 자원 / 아기 박쥐: (화면) 밤에 몬스터 방향
 * - 아기 버섯: 주인 회복 / 아기 구름: 근처 농장 생산 증가 / 아기 털실: 주변 적 느리게
 */
export class PetSystem {
  private runtime = new Map<string, PetRuntime>();

  constructor(private ctx: PetContext) {}

  has(owner: string) {
    return this.ctx.state.pets.has(owner);
  }

  kindOf(owner: string): PetKind | undefined {
    const k = this.ctx.state.pets.get(owner)?.kind;
    return isPetKind(k) ? k : undefined;
  }

  add(owner: string, kind: PetKind, x: number, y: number, xp = 0) {
    const pet = new Pet();
    pet.kind = kind;
    pet.owner = owner;
    // 16단계: 좌표는 부호 없는 16비트 → 0 아래로 내려가지 않게
    pet.x = Math.max(0, Math.round(x));
    pet.y = Math.max(0, Math.round(y));
    pet.xp = Math.max(0, Math.min(65535, Math.floor(xp) || 0));
    this.ctx.state.pets.set(owner, pet);
    this.runtime.set(owner, { x, y, timer: 0, regenFrac: 0 });
  }

  remove(owner: string) {
    this.ctx.state.pets.delete(owner);
    this.runtime.delete(owner);
  }

  clear() {
    for (const id of [...this.ctx.state.pets.keys()]) this.remove(id);
  }

  /** 18단계 펫 쿠키: 잠깐 기분 좋음 → 능력 세짐 */
  cheer(owner: string, ms: number) {
    const rt = this.runtime.get(owner);
    const pet = this.ctx.state.pets.get(owner);
    if (!rt || !pet) return;
    rt.happyUntil = this.ctx.now() + ms;
    pet.happy = true;
  }

  /** 기분 좋으면 능력 배율 */
  private mood(owner: string) {
    return this.ctx.state.pets.get(owner)?.happy ? PET_TREAT.cookie.mul : 1;
  }

  /** 아기 구름: 이 농장 근처에 구름이 있으면 생산 배율 (기분 좋으면 더) */
  farmBoost(x: number, y: number): number {
    let mul = 1;
    this.ctx.state.pets.forEach((pet, owner) => {
      if (pet.kind === "pet_cloud" && Math.hypot(pet.x - x, pet.y - y) <= PET.cloud.radius) mul = Math.max(mul, 1 + (PET.cloud.farmMul - 1) * this.mood(owner));
    });
    return mul;
  }

  update(dtMs: number, night: boolean) {
    const { state } = this.ctx;
    const now = this.ctx.now();
    const dt = dtMs / 1000;
    state.pets.forEach((pet, owner) => {
      const p = state.players.get(owner);
      let rt = this.runtime.get(owner);
      if (!rt) {
        rt = { x: pet.x, y: pet.y, timer: 0, regenFrac: 0 };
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
      pet.x = Math.max(0, Math.round(rt.x));
      pet.y = Math.max(0, Math.round(rt.y));
      if (rt.happyUntil !== undefined && now >= rt.happyUntil) {
        rt.happyUntil = undefined;
        pet.happy = false;
      }
      if (p.dead) return; // 주인이 쓰러지면 능력 쉼

      const mood = this.mood(owner);
      rt.timer += dtMs * mood; // 기분 좋으면 능력을 더 자주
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
          const dmg = (PET.jelly.damage + PET.jelly.damagePerDay * Math.max(0, state.day - 1)) * mood;
          this.ctx.monsters.damage(b.id, dmg, owner, (b.x - rt.x) / len, (b.y - rt.y) / len);
          this.ctx.broadcast("petAct", { owner, x: Math.round(b.x), y: Math.round(b.y) });
          break;
        }
        case "pet_squirrel": {
          if (rt.timer < PET.squirrel.intervalMs) break;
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
          rt.regenFrac += PET.shroom.healPerSec * dt * mood;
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
          const yr = PET.yarn.radius * (mood > 1 ? 1.3 : 1);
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

  /** 저장용: 주인 sessionId → 펫 종류 */
  snapshot(): { owner: string; kind: string }[] {
    return [...this.ctx.state.pets.values()].map((p) => ({ owner: p.owner, kind: p.kind }));
  }

  /** 이름 (화면 표시) */
  static nameOf(kind: PetKind) {
    return PETS[kind].name;
  }
}
