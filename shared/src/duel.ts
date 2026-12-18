// 45단계: 신사의 결투 — 옆에서 보는 1대1 격투 계산 (서버가 돌림 · 테스트도 바로 씀)
//   숫자는 모두 data/duel.ts. 좌표: x = 무대 왼쪽에서 (0 ~ stageW), y = 땅에서 위로 (0 = 땅).
import {
  BOSS_DUEL, BOSS_SUPER_COST, DUEL, DUEL_STAGE, FOX_COMMANDS, FOX_DUEL, STAGE_HAZARDS,
  type DuelBossKind, type DuelButton, type DuelMoveDef, type DuelProjDef, type FoxTech, type StageDropKind, type StageHazardDef,
} from "./data/duel";

/** 누르고 있는 방향 (비트) */
export const DIR_BIT = { up: 1, down: 2, left: 4, right: 8 } as const;

/** 방향 비트 → 숫자판 방향 (화면 기준: 오른쪽 = 6) */
export function numpad(bits: number): number {
  const h = (bits & DIR_BIT.right ? 1 : 0) - (bits & DIR_BIT.left ? 1 : 0);
  const v = (bits & DIR_BIT.up ? 1 : 0) - (bits & DIR_BIT.down ? 1 : 0);
  return 5 + h + v * 3;
}
/** 바라보는 쪽 기준 숫자판 (왼쪽을 보면 좌우 반대) */
export function relDir(d: number, face: number): number {
  if (face >= 0) return d;
  const col = (d - 1) % 3;
  return d - col + (2 - col);
}

export interface DirEntry { d: number; t: number }

/**
 * 커맨드 확인 (넉넉한 판정)
 *   - 마지막에 넣은 방향이 커맨드 마지막 칸이어야 함
 *   - 나머지 꼭 필요한 칸은 그 앞에 순서대로 있으면 됨 (사이에 다른 방향이 끼어도 괜찮음)
 *   - "?" 칸(대각선)은 빠져도 됨 · 모두 cmdWindowMs 안
 */
export function matchCommand(hist: DirEntry[], face: number, button: DuelButton, t: number): FoxTech | null {
  const recent = hist.filter((e) => e.t >= t - DUEL.cmdWindowMs && e.d !== 5).map((e) => relDir(e.d, face));
  if (!recent.length) return null;
  for (const cmd of FOX_COMMANDS) {
    if (!cmd.buttons.includes(button)) continue;
    const req = cmd.steps.filter((s) => !s.endsWith("?")).map(Number);
    if (recent[recent.length - 1] !== req[req.length - 1]) continue;
    let i = req.length - 2;
    for (let j = recent.length - 2; i >= 0 && j >= 0; j--) if (recent[j] === req[i]) i--;
    if (i < 0) return cmd.tech;
  }
  return null;
}

export type DuelSide = "fox" | "boss";
export type FighterAct = "idle" | "walk" | "crouch" | "jump" | "block" | "move" | "hit" | "down" | "dash" | "ko" | "win";

interface Press { b: DuelButton | "tech"; tech?: FoxTech | null; t: number }

export interface Fighter {
  who: DuelSide;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  hp: number;
  maxHp: number;
  w: number;
  h: number;
  act: FighterAct;
  /** 지금 기술 · 기술 안 시간 (ms) */
  move: string;
  mt: number;
  hitDone: boolean;
  castDone: boolean;
  /** 경직 · 무적 남은 시간 (ms) */
  stun: number;
  inv: number;
  gauge: number;
  held: number;
  presses: Press[];
  hist: DirEntry[];
  /** 3연타: 다음 타 번호 · 이어 넣을 수 있는 때 · 이번 타가 닿았는지 */
  ribbonN: number;
  ribbonUntil: number;
  contact: boolean;
  /** 이 쪽이 때린 연속 콤보 수 */
  combo: number;
  dashMs: number;
  dashDir: number;
  /** 장풍 · 기술 쿨타임 (보스) */
  projAt: number;
  skillAt: number;
  /** 48단계 얼음 비: 미끄러지는 중 (ms) */
  slip: number;
}

/** 48단계 무대 기술: 위에서 떨어지는 것 (t = 예고 시작부터 흐른 시간, warnMs 에 땅에 닿음) */
export interface DuelDrop {
  id: number;
  kind: StageDropKind;
  x: number;
  w: number;
  damage: number;
  /** 시작 전 기다림 (차례로 떨어지게) */
  delay: number;
  t: number;
  hit: boolean;
}
/** 48단계 독 웅덩이 */
export interface DuelPuddle { x: number; w: number; left: number; tick: number }

export interface DuelProj {
  id: number;
  owner: DuelSide;
  kind: string;
  color: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  def: DuelProjDef;
  /** 남은 예고 시간 (솟는 버섯 · 번개 · 떨어지는 별) */
  wait: number;
  life: number;
}

export type DuelFx =
  | { e: "fight" }
  | { e: "hit"; by: DuelSide; x: number; y: number; dmg: number; blocked: boolean; combo: number; move: string }
  | { e: "clash"; x: number; y: number }
  | { e: "cast"; who: DuelSide; move: string }
  | { e: "tech"; who: DuelSide; tech: string }
  | { e: "whiff"; who: DuelSide; move: string }
  | { e: "superStart" }
  | { e: "superLock"; x: number; y: number }
  | { e: "superHit"; n: number; x: number; y: number }
  | { e: "superFinish"; x: number; y: number }
  | { e: "superMiss" }
  | { e: "throw"; x: number; y: number }
  | { e: "jump"; who: DuelSide }
  | { e: "roar" }
  | { e: "hazard"; kind: string; n: number }
  | { e: "land"; kind: string; x: number }
  | { e: "slip" }
  | { e: "dark"; ms: number }
  | { e: "ko"; win: boolean }
  | { e: "time"; win: boolean };

export type DuelAiMode = "on" | "off" | "guard" | "shoot";

export interface DuelResult { win: boolean; reason: "ko" | "time" | "quit" }

const FREE: FighterAct[] = ["idle", "walk", "crouch", "jump"];

function fighter(who: DuelSide, x: number, face: number, hp: number, w: number, h: number): Fighter {
  return {
    who, x, y: 0, vx: 0, vy: 0, face, hp, maxHp: hp, w, h, act: "idle", move: "", mt: 0, hitDone: false, castDone: false,
    stun: 0, inv: 0, gauge: 0, held: 0, presses: [], hist: [], ribbonN: 0, ribbonUntil: 0, contact: false, combo: 0, dashMs: 0, dashDir: 0, projAt: 0, skillAt: 0, slip: 0,
  };
}

export class DuelSim {
  /** 시작부터 흐른 시간 (ms, 소개 포함) */
  t = 0;
  phase: "intro" | "fight" | "outro" | "done" = "intro";
  timeLeft: number = DUEL.fightMs;
  outroLeft = 0;
  fox: Fighter;
  boss: Fighter;
  projs: DuelProj[] = [];
  fx: DuelFx[] = [];
  result: DuelResult | null = null;
  /** 응원 게이지 (0~100) · 관중의 함성 남은 시간 */
  cheer = 0;
  roarLeft = 0;
  ai: DuelAiMode = "on";
  private aiThinkAt = 0;
  private aiHoldUntil = 0;
  private projId = 1;
  /** 필살기 난무 중 (화면 멈춤) */
  lock: { n: number; next: number; finishAt: number; done: boolean } | null = null;
  readonly def;
  /** 48단계: 무대 기술 · 방 난이도 */
  readonly hz: StageHazardDef;
  readonly diff: (typeof DUEL_STAGE.diff)[string];
  readonly diffId: string;
  drops: DuelDrop[] = [];
  puddles: DuelPuddle[] = [];
  /** 다음 무대 기술 (fight 시간 기준 ms) · 지금까지 몇 번 */
  hazardAt: number = DUEL_STAGE.firstMs;
  hazardCount = 0;
  /** 싸움이 시작되고 흐른 시간 (ms) */
  fightT = 0;
  /** 테스트: 무대 기술 끄기 */
  hazardsOn = true;

  constructor(readonly bossKind: DuelBossKind, private rng: () => number = Math.random, opts: { diff?: string } = {}) {
    this.def = BOSS_DUEL[bossKind];
    this.hz = STAGE_HAZARDS[bossKind];
    this.diffId = opts.diff && DUEL_STAGE.diff[opts.diff] ? opts.diff : "normal";
    this.diff = DUEL_STAGE.diff[this.diffId];
    this.fox = fighter("fox", DUEL.startFox, 1, FOX_DUEL.hp, FOX_DUEL.w, FOX_DUEL.h);
    this.boss = fighter("boss", DUEL.startBoss, -1, this.def.hp, this.def.w, this.def.h);
  }

  private other(f: Fighter) {
    return f === this.fox ? this.boss : this.fox;
  }

  // ───────────────────────── 입력 ─────────────────────────

  /** 누르고 있는 방향 · 새로 누른 버튼 (받은 그때 커맨드를 확인해 둠) */
  input(who: DuelSide, held: number, presses: DuelButton[] = []) {
    const f = who === "fox" ? this.fox : this.boss;
    held &= 15;
    if (numpad(held) !== numpad(f.held) && numpad(held) !== 5) {
      f.hist.push({ d: numpad(held), t: this.t });
      if (f.hist.length > 24) f.hist.shift();
    }
    f.held = held;
    for (const b of presses) {
      const tech = b === "dash" ? null : matchCommand(f.hist, f.face, b, this.t);
      f.presses.push({ b, tech, t: this.t });
    }
    if (f.presses.length > 6) f.presses.splice(0, f.presses.length - 6);
  }

  /** 폰 기술 버튼: 커맨드 없이 바로 */
  tech(who: DuelSide, tech: FoxTech) {
    const f = who === "fox" ? this.fox : this.boss;
    f.presses.push({ b: "tech", tech, t: this.t });
  }

  /** 응원 (가득 차면 관중의 함성 — true) */
  addCheer(n: number): boolean {
    if (this.phase !== "fight") return false;
    this.cheer = Math.min(100, this.cheer + n);
    if (this.cheer < 100) return false;
    this.cheer = 0;
    this.roarLeft = DUEL.roarMs;
    this.fx.push({ e: "roar" });
    return true;
  }

  // ───────────────────────── 한 틱 ─────────────────────────

  step(dt: number) {
    this.t += dt;
    if (this.phase === "done") return;
    if (this.phase === "intro") {
      if (this.t >= DUEL.introMs) {
        this.phase = "fight";
        this.fx.push({ e: "fight" });
      }
      return;
    }
    if (this.phase === "outro") {
      this.outroLeft -= dt;
      for (const f of [this.fox, this.boss]) this.physics(f, dt);
      if (this.outroLeft <= 0) this.phase = "done";
      return;
    }
    // 필살 난무 중엔 화면이 멈춤 (시계도)
    if (this.lock) return this.stepLock();
    this.timeLeft -= dt;
    this.fightT += dt;
    this.roarLeft = Math.max(0, this.roarLeft - dt);
    this.think();
    for (const f of [this.fox, this.boss]) this.stepFighter(f, dt);
    this.stepProjs(dt);
    this.stepHazards(dt);
    this.separate();
    this.checkEnd();
  }

  private checkEnd() {
    if (this.phase !== "fight") return;
    const f = this.fox;
    const b = this.boss;
    if (f.hp <= 0 || b.hp <= 0) {
      const win = b.hp <= 0 && f.hp > 0;
      this.finish(win, "ko");
      this.fx.push({ e: "ko", win });
    } else if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      const win = f.hp / f.maxHp > b.hp / b.maxHp;
      this.finish(win, "time");
      this.fx.push({ e: "time", win });
    }
  }

  private finish(win: boolean, reason: DuelResult["reason"]) {
    this.result = { win, reason };
    this.phase = "outro";
    this.outroLeft = DUEL.outroMs;
    this.lock = null;
    const [w, l] = win ? [this.fox, this.boss] : [this.boss, this.fox];
    if (reason === "ko") {
      l.act = "ko";
      l.vx = 0;
    }
    w.act = "win";
    w.vx = 0;
    w.move = "";
  }

  /** 그만두기 (나감 · 연결 끊김) = 짐 */
  quit() {
    if (this.phase === "done") return;
    this.result = { win: false, reason: "quit" };
    this.phase = "done";
  }

  // ───────────────────────── 싸움꾼 ─────────────────────────

  private grounded(f: Fighter) {
    return f.y <= 0 && f.vy <= 0;
  }

  private faceOpp(f: Fighter) {
    const o = this.other(f);
    if (Math.abs(o.x - f.x) > 4) f.face = o.x > f.x ? 1 : -1;
  }

  private stepFighter(f: Fighter, dt: number) {
    f.inv = Math.max(0, f.inv - dt);
    f.slip = Math.max(0, f.slip - dt);
    if (f.act === "hit" || f.act === "down" || f.act === "block") {
      f.stun -= dt;
      // 48단계 얼음: 미끄러지는 동안은 잘 안 멈춤
      f.vx *= Math.pow(f.slip > 0 ? 0.5 : 0.02, dt / 1000);
      if (f.stun <= 0 && this.grounded(f)) {
        if (f.act === "down") f.inv = DUEL.wakeInvulnMs;
        f.act = "idle";
        f.vx = 0;
      }
      this.physics(f, dt);
      return;
    }
    if (f.act === "move") {
      this.stepMove(f, dt);
      this.physics(f, dt);
      return;
    }
    if (f.act === "dash") {
      f.dashMs -= dt;
      f.vx = f.dashMs > FOX_DUEL.dash.recovery ? f.dashDir : 0;
      if (f.dashMs <= 0) f.act = "idle";
      this.physics(f, dt);
      return;
    }
    // 자유: 버튼 → 기술 · 방향 → 걷기 · 앉기 · 점프
    const air = !this.grounded(f);
    if (!air) this.faceOpp(f);
    if (this.usePress(f, air)) {
      this.physics(f, dt);
      return;
    }
    if (!air) {
      const d = numpad(f.held);
      const h = (d - 1) % 3; // 0 왼쪽 · 1 가운데 · 2 오른쪽
      const dirX = h === 0 ? -1 : h === 2 ? 1 : 0;
      const stats = f.who === "fox" ? FOX_DUEL : this.def;
      if (d >= 7) {
        f.vy = stats.jumpVy;
        f.vx = dirX * stats.jumpVx;
        f.y = 0.01;
        f.act = "jump";
        this.fx.push({ e: "jump", who: f.who });
      } else if (d <= 3) {
        f.act = "crouch";
        f.vx = 0;
      } else if (dirX !== 0) {
        f.act = "walk";
        const forward = dirX === f.face;
        f.vx = dirX * (f.who === "fox" ? (forward ? FOX_DUEL.walk : FOX_DUEL.back) : this.def.walk);
      } else {
        f.act = "idle";
        f.vx = 0;
      }
    }
    this.physics(f, dt);
  }

  private physics(f: Fighter, dt: number) {
    const s = dt / 1000;
    if (f.y > 0 || f.vy > 0) {
      f.vy -= DUEL.gravity * s;
      f.y += f.vy * s;
      if (f.y <= 0) {
        f.y = 0;
        f.vy = 0;
        if (f.act === "jump") f.act = "idle";
        if (f.act === "idle" || f.act === "move") f.vx = 0;
      }
    }
    f.x += f.vx * s;
    f.x = Math.max(DUEL.wall + f.w, Math.min(DUEL.stageW - DUEL.wall - f.w, f.x));
  }

  /** 둘이 겹치지 않게 밀어냄 */
  private separate() {
    const a = this.fox;
    const b = this.boss;
    const need = a.w + b.w;
    const dx = b.x - a.x;
    if (Math.abs(dx) >= need) return;
    if (a.y > b.h * 0.7 || b.y > a.h * 0.7) return; // 뛰어넘는 중
    const push = (need - Math.abs(dx)) / 2;
    const s = dx >= 0 ? 1 : -1;
    a.x -= s * push;
    b.x += s * push;
    for (const f of [a, b]) f.x = Math.max(DUEL.wall + f.w, Math.min(DUEL.stageW - DUEL.wall - f.w, f.x));
  }

  /** 기억해 둔 버튼 쓰기 */
  private usePress(f: Fighter, air: boolean): boolean {
    while (f.presses.length && this.t - f.presses[0].t > DUEL.bufferMs) f.presses.shift();
    const p = f.presses.shift();
    if (!p) return false;
    if (p.tech) return air ? false : this.startTech(f, p.tech, p.b === "hp");
    if (p.b === "dash") {
      if (air) return false;
      const back = numpad(f.held) % 3 === (f.face > 0 ? 1 : 0) && numpad(f.held) !== 5;
      f.act = "dash";
      f.dashMs = FOX_DUEL.dash.ms + FOX_DUEL.dash.recovery;
      f.dashDir = (back ? -FOX_DUEL.dash.back : FOX_DUEL.dash.speed) * f.face;
      return true;
    }
    if (p.b === "lp" || p.b === "hp") {
      this.startMove(f, p.b);
      return true;
    }
    return false; // I 만 누름 (커맨드 없이) → 아무 일 없음
  }

  private startTech(f: Fighter, tech: FoxTech, heavy: boolean): boolean {
    if (f.who !== "fox") return false;
    if (tech === "super") {
      if (f.gauge < DUEL.gaugeBar) return false;
      f.gauge -= DUEL.gaugeBar;
      this.fx.push({ e: "superStart" });
    }
    let id: string = tech;
    if (tech === "uppercut" && heavy) id = "uppercutK";
    if (tech === "ribbon") {
      const n = f.ribbonN > 0 && this.t <= f.ribbonUntil ? Math.min(3, f.ribbonN + 1) : 1;
      id = `ribbon${n}`;
      f.ribbonN = n === 3 ? 0 : n;
    } else f.ribbonN = 0;
    this.fx.push({ e: "tech", who: f.who, tech: id });
    this.startMove(f, id);
    return true;
  }

  moveDef(f: Fighter, id = f.move): DuelMoveDef | undefined {
    if (f.who === "fox") return (FOX_DUEL.moves as Record<string, DuelMoveDef>)[id];
    return (this.def.moves as Record<string, DuelMoveDef | undefined>)[id];
  }

  private startMove(f: Fighter, id: string) {
    const def = this.moveDef(f, id);
    if (!def) return;
    f.act = "move";
    f.move = id;
    f.mt = 0;
    f.hitDone = false;
    f.castDone = false;
    f.contact = false;
    if (this.grounded(f)) f.vx = 0;
    if (def.inv) f.inv = Math.max(f.inv, def.inv);
    this.fx.push({ e: "cast", who: f.who, move: id });
  }

  private stepMove(f: Fighter, dt: number) {
    const def = this.moveDef(f);
    if (!def) {
      f.act = "idle";
      return;
    }
    const before = f.mt;
    f.mt += dt;
    const o = this.other(f);
    const actStart = def.startup;
    const actEnd = def.startup + def.active;
    // 움직임 시작
    if (before < actStart && f.mt >= actStart) {
      if (def.vy) {
        f.vy = def.vy;
        f.y = Math.max(f.y, 0.01);
        f.vx = (def.vx ?? 0) * f.face;
        // 그림자 마법사 덮치기: 상대 쪽으로
        if (def.fx === "dive") f.vx = Math.sign(o.x - f.x || f.face) * (def.vx ?? 0);
      }
      if (def.proj && !f.castDone) {
        f.castDone = true;
        this.spawnProj(f, def.proj);
      }
      if (def.grab) this.tryGrab(f, def);
    }
    const active = f.mt >= actStart && f.mt < actEnd;
    if (active && def.vx && !def.vy) f.vx = def.vx * f.face;
    if (!active && f.mt >= actEnd && !def.vy && this.grounded(f)) f.vx = 0;
    if (active && !f.hitDone && !def.grab && !def.proj) this.checkHit(f, def);
    const total = def.startup + def.active + def.recovery;
    if (f.move === "super" && f.mt >= actEnd && !f.hitDone && !f.castDone) {
      f.castDone = true;
      this.fx.push({ e: "superMiss" });
    }
    if (f.mt >= total && this.grounded(f)) {
      if (f.move.startsWith("ribbon") && f.contact && f.ribbonN > 0) f.ribbonUntil = this.t + DUEL.ribbonChainMs;
      else if (f.move.startsWith("ribbon")) f.ribbonN = 0;
      f.act = "idle";
      f.move = "";
      f.vx = 0;
    } else if (f.move.startsWith("ribbon") && f.contact && f.ribbonN > 0 && f.mt >= actEnd) {
      // 리본 다음 타는 앞 타가 닿았으면 끝나기 전에도 이어 넣을 수 있음
      f.ribbonUntil = this.t + DUEL.ribbonChainMs;
      const next = f.presses.find((p) => p.tech === "ribbon");
      if (next) {
        f.presses = f.presses.filter((p) => p !== next);
        this.startTech(f, "ribbon", false);
      }
    }
  }

  private hitbox(f: Fighter, box: [number, number, number, number]) {
    const a = f.x + f.face * box[0];
    const b = f.x + f.face * box[1];
    return { x0: Math.min(a, b), x1: Math.max(a, b), y0: f.y + box[2], y1: f.y + box[3] };
  }

  private hurtbox(f: Fighter) {
    const h = f.act === "crouch" || (f.act === "block" && numpad(f.held) <= 3) ? (f.who === "fox" ? FOX_DUEL.crouchH : f.h * 0.7) : f.h;
    return { x0: f.x - f.w, x1: f.x + f.w, y0: f.y, y1: f.y + h };
  }

  private checkHit(f: Fighter, def: DuelMoveDef) {
    const o = this.other(f);
    const hb = this.hitbox(f, def.box);
    const hu = this.hurtbox(o);
    if (hb.x1 < hu.x0 || hb.x0 > hu.x1 || hb.y1 < hu.y0 || hb.y0 > hu.y1) return;
    if (o.inv > 0 || o.act === "ko") return;
    f.hitDone = true;
    if (f.move === "super") return this.superContact(f, o);
    this.applyHit(f, o, def.damage, def.stun, def.push, def.down, f.move, (hb.x0 + hb.x1) / 2, (hb.y0 + hb.y1) / 2);
  }

  /** o 가 막을 수 있는지 (땅에서 · 자유롭거나 막는 중 · 뒤로 또는 아래로) */
  canBlock(o: Fighter, fromX: number): boolean {
    if (!this.grounded(o)) return false;
    if (!(o.act === "idle" || o.act === "walk" || o.act === "crouch" || o.act === "block")) return false;
    if (o.act === "block") return true;
    const d = numpad(o.held);
    const backBit = fromX > o.x ? DIR_BIT.left : DIR_BIT.right;
    return (o.held & backBit) !== 0 || d <= 3;
  }

  private applyHit(att: Fighter, o: Fighter, damage: number, stun: number, push: number, down: number | undefined, move: string, x: number, y: number, unblockable = false) {
    const blocked = !unblockable && this.canBlock(o, att.x);
    const mul = att.who === "fox" ? (this.roarLeft > 0 ? DUEL.roarAtkMul : 1) : this.diff.dmg;
    const dmg = Math.max(1, Math.round(damage * mul * (blocked ? DUEL.chipMul : 1)));
    o.hp = Math.max(0, o.hp - dmg);
    const dir = o.x >= att.x ? 1 : -1;
    if (blocked) {
      o.act = "block";
      o.stun = DUEL.blockStunMs;
      o.vx = dir * DUEL.blockPush;
      att.gauge = Math.min(DUEL.gaugeBar * DUEL.gaugeBars, att.gauge + DUEL.gaugeBlocked);
      o.gauge = Math.min(DUEL.gaugeBar * DUEL.gaugeBars, o.gauge + DUEL.gaugeBlock);
      att.combo = 0;
    } else {
      const chained = o.act === "hit" || o.act === "down";
      att.combo = chained ? att.combo + 1 : 1;
      o.act = down ? "down" : "hit";
      o.stun = down ?? stun;
      o.move = "";
      o.vx = dir * push;
      if (down && o.vy < 260) {
        o.vy = 300;
        o.y = Math.max(o.y, 0.01);
      }
      att.gauge = Math.min(DUEL.gaugeBar * DUEL.gaugeBars, att.gauge + DUEL.gaugeHit);
      o.gauge = Math.min(DUEL.gaugeBar * DUEL.gaugeBars, o.gauge + DUEL.gaugeHurt);
    }
    att.contact = true;
    this.fx.push({ e: "hit", by: att.who, x: Math.round(x), y: Math.round(y), dmg, blocked, combo: blocked ? 0 : att.combo, move });
  }

  /** 🤝 신사의 악수: 가까이서만 · 막기로 못 막음 */
  private tryGrab(f: Fighter, def: DuelMoveDef) {
    const o = this.other(f);
    const gap = Math.abs(o.x - f.x) - o.w - f.w;
    f.hitDone = true;
    if (gap > (def.grab ?? 0) || !this.grounded(o) || o.inv > 0 || o.act === "hit" || o.act === "down" || o.act === "ko") {
      this.fx.push({ e: "whiff", who: f.who, move: f.move });
      return;
    }
    this.fx.push({ e: "throw", x: Math.round((o.x + f.x) / 2), y: 60 });
    this.applyHit(f, o, def.damage, def.stun, def.push, def.down, f.move, o.x, 60, true);
  }

  // ───────────────────────── 필살기 난무 ─────────────────────────

  private superContact(f: Fighter, o: Fighter) {
    if (this.canBlock(o, f.x)) {
      // 막으면 한 대 깎이고 틈 (난무 없음)
      this.applyHit(f, o, FOX_DUEL.superRush.damage * 2, 0, 200, undefined, "super", o.x, 60);
      f.vx = 0;
      return;
    }
    f.vx = 0;
    o.vx = 0;
    o.act = "hit";
    o.stun = 99999;
    o.move = "";
    f.castDone = true;
    this.lock = { n: 0, next: this.t + FOX_DUEL.superRush.everyMs, finishAt: 0, done: false };
    this.fx.push({ e: "superLock", x: Math.round(o.x), y: 60 });
  }

  private stepLock() {
    const L = this.lock!;
    const S = FOX_DUEL.superRush;
    const o = this.boss;
    const f = this.fox;
    if (L.n < S.hits) {
      if (this.t >= L.next) {
        L.n++;
        L.next = this.t + S.everyMs;
        const mul = this.roarLeft > 0 ? DUEL.roarAtkMul : 1;
        const dmg = Math.round(S.damage * mul);
        o.hp = Math.max(0, o.hp - dmg);
        f.combo = L.n;
        this.fx.push({ e: "superHit", n: L.n, x: Math.round(o.x + (this.rng() - 0.5) * 60), y: Math.round(40 + this.rng() * 80) });
        this.fx.push({ e: "hit", by: "fox", x: Math.round(o.x), y: 70, dmg, blocked: false, combo: L.n, move: "superHit" });
        if (L.n === S.hits) L.finishAt = this.t + S.finishDelayMs;
      }
      return;
    }
    if (this.t < L.finishAt) return;
    // 넥타이를 고치며 "흠~" 펑!
    this.lock = null;
    f.combo = S.hits + 1;
    o.stun = 0;
    o.act = "idle";
    this.applyHit(f, o, S.finish, 0, 360, S.down, "superFinish", o.x, 80, true);
    this.fx.push({ e: "superFinish", x: Math.round(o.x), y: 80 });
    f.mt = Math.max(f.mt, (FOX_DUEL.moves.super.startup + FOX_DUEL.moves.super.active));
    this.checkEnd();
  }

  // ───────────────────────── 장풍 ─────────────────────────

  private spawnProj(f: Fighter, def: DuelProjDef) {
    const o = this.other(f);
    const mk = (x: number, y: number, vx: number, vy: number, wait: number): DuelProj => ({
      id: this.projId++, owner: f.who, kind: def.kind, color: def.color, x, y, vx, vy, w: def.w, h: def.h, def, wait, life: def.life,
    });
    if (def.rise) {
      this.projs.push(mk(o.x, 0, 0, 0, def.rise));
    } else if (def.fall) {
      // 별 3개가 상대 둘레에 차례로
      [-110, 0, 110].forEach((dx, i) => this.projs.push(mk(Math.max(DUEL.wall, Math.min(DUEL.stageW - DUEL.wall, o.x + dx)), def.y, 0, -def.fall!, i * 180)));
    } else {
      this.projs.push(mk(f.x + f.face * (f.w + def.w), def.low ? 0 : def.y, def.speed * f.face, 0, 0));
    }
    this.fx.push({ e: "cast", who: f.who, move: def.kind });
  }

  private stepProjs(dt: number) {
    const s = dt / 1000;
    for (const p of this.projs) {
      if (p.wait > 0) {
        p.wait -= dt;
        continue;
      }
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.life -= dt;
      if (p.def.fall && p.y <= 0) p.life = 0;
    }
    // 장풍끼리 부딪힘 → 둘 다 사라짐 (높이는 보지 않음: 땅장풍도 상쇄)
    for (const a of this.projs)
      for (const b of this.projs) {
        if (a.owner !== "fox" || b.owner !== "boss" || a.life <= 0 || b.life <= 0) continue;
        if (!a.vx || !b.vx || a.def.wave || b.def.wave || a.wait > 0 || b.wait > 0) continue;
        if (Math.abs(a.x - b.x) > a.w + b.w) continue;
        a.life = 0;
        b.life = 0;
        this.fx.push({ e: "clash", x: Math.round((a.x + b.x) / 2), y: Math.round(Math.max(a.y, b.y) + 16) });
      }
    // 맞음
    for (const p of this.projs) {
      if (p.life <= 0 || p.wait > 0) continue;
      const att = p.owner === "fox" ? this.fox : this.boss;
      const o = this.other(att);
      const hu = this.hurtbox(o);
      const x0 = p.x - p.w;
      const x1 = p.x + p.w;
      const y0 = p.y;
      const y1 = p.y + p.h;
      if (x1 < hu.x0 || x0 > hu.x1 || y1 < hu.y0 || y0 > hu.y1) continue;
      if (o.inv > 0 || o.act === "ko") continue; // 무적이면 지나감
      p.life = 0;
      this.applyHit(att, o, p.def.damage, p.def.stun, p.def.push, p.def.down, p.kind, p.x, p.y + p.h / 2);
    }
    this.projs = this.projs.filter((p) => p.life > 0 && p.x > -60 && p.x < DUEL.stageW + 60);
  }

  // ───────────────────────── 48단계: 무대 기술 ─────────────────────────

  /** 달님 단계 (체력 3등분: 1 · 2 · 3) */
  stageLevel() {
    const fr = this.boss.hp / this.boss.maxHp;
    return fr > 2 / 3 ? 1 : fr > 1 / 3 ? 2 : 3;
  }

  /** 다음 무대 기술까지 (체력이 줄수록 짧게 · 난이도 배율) */
  hazardGap() {
    const fr = Math.max(0, Math.min(1, this.boss.hp / this.boss.maxHp));
    return (this.hz.everyLow + (this.hz.everyFull - this.hz.everyLow) * fr) * this.diff.every;
  }

  /** 한 번에 떨어지는 수 (난이도 · 달님 단계) */
  dropCount() {
    let n = this.hz.drop.count;
    if (this.hz.stage) n += (this.stageLevel() - 1) * this.hz.stage.perStage;
    return Math.max(1, Math.round(n * this.diff.count));
  }

  bladeCount() {
    const b = this.hz.blades;
    if (!b) return 0;
    let n = b.count;
    if (this.hz.stage) n += (this.stageLevel() - 1) * this.hz.stage.bladePerStage;
    return Math.max(1, Math.round(n * Math.min(1, this.diff.count + 0.25)));
  }

  /** 무대 기술 한 번 (테스트에서 바로 부를 수 있음) */
  castHazard() {
    const H = this.hz;
    const S = DUEL_STAGE;
    const n = this.dropCount();
    const lo = DUEL.wall + H.drop.w;
    const hi = DUEL.stageW - DUEL.wall - H.drop.w;
    // 첫 개는 여우신사 자리 (가만히 있으면 맞음), 나머지는 서로 minGap 떨어진 아무 자리
    const xs: number[] = [Math.max(lo, Math.min(hi, this.fox.x))];
    for (let tries = 0; xs.length < n && tries < 200; tries++) {
      const x = lo + this.rng() * (hi - lo);
      if (xs.every((o) => Math.abs(o - x) >= S.minGap)) xs.push(x);
    }
    xs.forEach((x, i) => this.drops.push({ id: this.projId++, kind: H.drop.kind, x: Math.round(x), w: H.drop.w, damage: H.drop.damage, delay: i * S.staggerMs, t: 0, hit: false }));
    // 달님: 옆에서 초승달 칼날 (낮게 / 높게 번갈아 · 양쪽에서)
    const nb = this.bladeCount();
    if (H.blades) {
      const speed = H.blades.speed + (H.stage ? (this.stageLevel() - 1) * H.stage.bladeSpeedPerStage : 0);
      for (let i = 0; i < nb; i++) {
        const fromLeft = this.rng() < 0.5;
        const high = (this.hazardCount + i) % 2 === 1;
        const def: DuelProjDef = { kind: "blade", color: 0xcfe4ff, damage: H.blades.damage, speed, w: H.blades.w, h: H.blades.h, y: high ? 66 : 0, life: 4000, stun: 420, push: 260, low: !high };
        this.projs.push({
          id: this.projId++, owner: "boss", kind: "blade", color: def.color, x: fromLeft ? DUEL.wall - 20 : DUEL.stageW - DUEL.wall + 20, y: def.y,
          vx: (fromLeft ? 1 : -1) * speed, vy: 0, w: def.w, h: def.h, def, wait: S.bladeWarnMs + i * 600, life: def.life,
        });
      }
    }
    if (H.darkMs) this.fx.push({ e: "dark", ms: H.darkMs });
    this.fx.push({ e: "hazard", kind: H.drop.kind, n: xs.length + nb });
    this.hazardCount++;
  }

  private stepHazards(dt: number) {
    if (this.hazardsOn && this.fightT >= this.hazardAt) {
      this.castHazard();
      this.hazardAt = this.fightT + this.hazardGap();
    }
    const S = DUEL_STAGE;
    const f = this.fox;
    const hu = this.hurtbox(f);
    for (const d of this.drops) {
      if (d.delay > 0) {
        d.delay -= dt;
        continue;
      }
      d.t += dt;
      const y = this.dropY(d);
      // 떨어지는 동안 여우신사 몸에 닿으면 (막기 불가 · 무적이면 지나감)
      if (!d.hit && d.t > S.warnMs - S.fallMs && y <= hu.y1 && d.x + d.w >= hu.x0 && d.x - d.w <= hu.x1 && f.inv <= 0 && f.act !== "ko") {
        d.hit = true;
        this.hazardHit(d);
      }
      if (d.t >= S.warnMs) {
        this.fx.push({ e: "land", kind: d.kind, x: d.x });
        const P = this.hz.puddle;
        if (P) this.puddles.push({ x: d.x, w: P.w, left: P.ms, tick: 0 });
      }
    }
    this.drops = this.drops.filter((d) => d.t < S.warnMs);
    // 독 웅덩이: 땅에 서 있으면 tickMs 마다 조금씩 (막기 불가)
    const P = this.hz.puddle;
    for (const p of this.puddles) {
      p.left -= dt;
      p.tick -= dt;
      if (!P || p.tick > 0) continue;
      if (this.grounded(f) && Math.abs(f.x - p.x) < p.w + f.w * 0.6 && f.act !== "ko" && f.inv <= 0) {
        p.tick = P.tickMs;
        f.hp = Math.max(0, f.hp - P.damage);
        this.fx.push({ e: "hit", by: "boss", x: Math.round(f.x), y: 10, dmg: P.damage, blocked: false, combo: 0, move: "poison" });
      }
    }
    this.puddles = this.puddles.filter((p) => p.left > 0);
  }

  /** 떨어지는 높이 (예고 중에는 하늘 위) */
  dropY(d: DuelDrop) {
    const S = DUEL_STAGE;
    const left = S.warnMs - d.t;
    if (left >= S.fallMs) return S.fallFrom + 200;
    return Math.max(0, (left / S.fallMs) * S.fallFrom);
  }

  private hazardHit(d: DuelDrop) {
    const f = this.fox;
    const H = this.hz;
    const dir = f.x >= d.x ? 1 : -1;
    if (H.slip) {
      // 얼음: 1초 미끄러짐 (조작 안 됨)
      f.hp = Math.max(0, f.hp - d.damage);
      f.act = "hit";
      f.move = "";
      f.stun = H.slip.ms;
      f.slip = H.slip.ms;
      f.vx = dir * H.slip.speed;
      this.fx.push({ e: "slip" });
      this.fx.push({ e: "hit", by: "boss", x: Math.round(d.x), y: Math.round(f.y + 80), dmg: d.damage, blocked: false, combo: 0, move: d.kind });
      this.boss.combo = 0;
      return;
    }
    this.applyHit(this.boss, f, d.damage, 380, 120, undefined, d.kind, d.x, f.y + 80, true);
  }

  // ───────────────────────── 보스 AI ─────────────────────────

  private think() {
    const b = this.boss;
    const f = this.fox;
    const toward = f.x >= b.x ? DIR_BIT.right : DIR_BIT.left;
    const away = toward === DIR_BIT.right ? DIR_BIT.left : DIR_BIT.right;
    if (this.ai === "off") return void (b.held = 0);
    if (this.ai === "guard") return void (b.held = DIR_BIT.down | away);
    const free = FREE.includes(b.act) && this.grounded(b);
    if (this.ai === "shoot") {
      b.held = 0;
      if (free && this.t >= b.projAt) {
        b.projAt = this.t + 900;
        this.startMove(b, "proj");
      }
      return;
    }
    if (this.t < this.aiThinkAt) return;
    const A0 = this.def.ai;
    // 48단계: 방 난이도에 따라 생각이 빠르고 공격적 (확률은 0.95 까지)
    const g = this.diff.aggr;
    const cap = (v: number) => Math.min(0.95, v * g);
    const A = { ...A0, block: cap(A0.block), shoot: cap(A0.shoot), skill: cap(A0.skill), attack: cap(A0.attack), projCd: A0.projCd / g, skillCd: A0.skillCd / g };
    this.aiThinkAt = this.t + A0.thinkMs * this.diff.think * (0.7 + this.rng() * 0.6);
    if (this.t < this.aiHoldUntil && b.held === away && this.rng() < 0.6) return;
    if (!free) return;
    const r = this.rng;
    const gap = Math.abs(f.x - b.x) - f.w - b.w;
    const incoming = this.projs.some((p) => p.owner === "fox" && p.wait <= 0 && Math.abs(p.x - b.x) < 260 && Math.sign(b.x - p.x) === Math.sign(p.vx));
    const threat = (f.act === "move" && gap < 160) || incoming;
    if (threat && r() < A.block) {
      const low = this.projs.some((p) => p.owner === "fox" && p.def.low && Math.abs(p.x - b.x) < 220);
      if (low && r() < A.jump * 4) {
        b.held = DIR_BIT.up;
        return;
      }
      b.held = away;
      this.aiHoldUntil = this.t + 500;
      return;
    }
    if (this.def.moves.superMove && b.gauge >= BOSS_SUPER_COST && r() < 0.5) {
      b.gauge -= BOSS_SUPER_COST;
      b.held = 0;
      this.startMove(b, "superMove");
      return;
    }
    if (gap > 240) {
      if (this.t >= b.projAt && r() < A.shoot) {
        b.projAt = this.t + A.projCd;
        b.held = 0;
        return this.startMove(b, "proj");
      }
      if (this.t >= b.skillAt && r() < A.skill) {
        b.skillAt = this.t + A.skillCd;
        b.held = 0;
        return this.startMove(b, "skill1");
      }
      b.held = toward;
      return;
    }
    if (gap > 60) {
      if (this.t >= b.skillAt && r() < A.skill) {
        b.skillAt = this.t + A.skillCd;
        b.held = 0;
        return this.startMove(b, "skill1");
      }
      if (r() < A.jump) {
        b.held = DIR_BIT.up | toward;
        return;
      }
      b.held = toward;
      return;
    }
    if (r() < A.attack) {
      b.held = 0;
      return this.startMove(b, r() < 0.5 ? "lp" : "hp");
    }
    if (r() < A.block) {
      b.held = away;
      this.aiHoldUntil = this.t + 400;
      return;
    }
    b.held = r() < 0.5 ? away : 0;
  }

  // ───────────────────────── 화면으로 보내기 ─────────────────────────

  /** 모든 사람 화면이 그리는 상태 (작게) */
  snapshot() {
    const fs = (f: Fighter) => [
      Math.round(f.x), Math.round(f.y), f.face, f.act, f.move, Math.round(f.mt), Math.round(f.hp), Math.round(f.gauge), f.inv > 0 ? 1 : 0, f.combo,
    ];
    return {
      ph: this.phase,
      tl: Math.max(0, Math.ceil(this.timeLeft / 100)),
      f: fs(this.fox),
      b: fs(this.boss),
      p: this.projs.map((p) => [p.id, p.kind, Math.round(p.x), Math.round(p.y), Math.sign(p.vx || 1), p.wait > 0 ? 1 : 0, p.owner === "fox" ? 1 : 0]),
      ch: Math.round(this.cheer),
      ro: Math.ceil(this.roarLeft / 100),
      lk: this.lock ? 1 : 0,
      // 48단계: 떨어지는 것 [id, 종류, x, y, 그림자 0~1 (1 = 곧 닿음), 반쪽 너비] · 독 웅덩이 [x, 반쪽 너비, 남은 0.1초]
      hd: this.drops.filter((d) => d.delay <= 0).map((d) => [d.id, d.kind, d.x, Math.round(this.dropY(d)), Math.round((d.t / DUEL_STAGE.warnMs) * 100) / 100, d.w]),
      pd: this.puddles.map((p) => [Math.round(p.x), p.w, Math.ceil(p.left / 100)]),
    };
  }

  /** 테스트 · 디버그 */
  info() {
    const f = (x: Fighter) => ({ x: Math.round(x.x), y: Math.round(x.y), hp: x.hp, max: x.maxHp, act: x.act, move: x.move, gauge: x.gauge, face: x.face, combo: x.combo, ribbonN: x.ribbonN });
    return { phase: this.phase, t: this.t, timeLeft: this.timeLeft, fox: f(this.fox), boss: f(this.boss), projs: this.projs.map((p) => ({ owner: p.owner, kind: p.kind, x: Math.round(p.x) })), cheer: this.cheer, roarLeft: this.roarLeft, ai: this.ai, result: this.result, lock: !!this.lock,
      drops: this.drops.map((d) => ({ kind: d.kind, x: d.x, t: d.t, delay: d.delay })), puddles: this.puddles.map((p) => ({ x: p.x, left: p.left })), hazardCount: this.hazardCount, hazardAt: this.hazardAt, fightT: this.fightT, stage: this.stageLevel(), diff: this.diffId, slip: this.fox.slip };
  }
}
