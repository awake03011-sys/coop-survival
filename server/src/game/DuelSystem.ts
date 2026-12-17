// 45단계: 여우신사 "신사의 결투" — 방(GameRoom)과 격투 계산(shared/src/duel.ts)을 잇는다.
//   - 신청 조건: 여우신사 · 결투 보스 300px 안 · 보스마다 한 판 2번 · 두 번째는 첫 결투가 끝나고 30초 뒤
//   - 결투 중엔 바깥 세상이 멈춤 (GameRoom.update 가 이 틱만 돌리고 돌아감)
//   - 결투 상태는 메시지로 (GameState 칸이 꽉 차서 schema 에 못 넣음): duelStart · duelTick(20Hz) · duelFx · duelEnd
//   - 결과: 이기면 보스 최대 체력의 50% (끝판왕 25%) · 두 번 다 이기면 수호자는 쓰러짐 / 끝판왕은 50% 까지 · 지면 5초 기절
import type { Client } from "@colyseus/core";
import { DuelSim, type DuelAiMode } from "../../../shared/src/duel";
import { BOSS_DUEL, DUEL, DUEL_FINAL, FOX_TECHS, duelWinFrac, isDuelBoss, type DuelBossKind, type DuelButton, type FoxTech } from "../../../shared/src/data/duel";
import type { GameState } from "../rooms/schema";
import type { MonsterSystem } from "./MonsterSystem";

export interface DuelUse { used: number; wins: number; lastEnd: number }

export interface DuelContext {
  state: GameState;
  /** 바깥 세상 시간 (결투 중엔 멈춤) */
  now(): number;
  broadcast(type: string, msg: unknown): void;
  monsters: MonsterSystem;
  /** 모험 끝판왕 달님의 결투 기록 (이어하기에 저장) */
  moonUse?: () => DuelUse | undefined;
  /** 결투가 끝나 바깥 세상으로 돌아갈 때 (입력 대기열 비우기 등) */
  onEnd?: (foxId: string, win: boolean) => void;
}

interface Running {
  sim: DuelSim;
  foxId: string;
  bossId: string;
  bossKind: DuelBossKind;
  bossName: string;
  useKey: string;
  round: number;
  cheerAt: Map<string, number>;
  botCheerAt: Map<string, number>;
  /** 테스트용: 결과를 바깥 세상에 적용하지 않음 */
  dry?: boolean;
}

export class DuelSystem {
  private run: Running | null = null;
  private uses = new Map<string, DuelUse>();
  private daze = new Map<string, number>();
  private glovesAt = 0;

  constructor(private ctx: DuelContext) {}

  get active() {
    return !!this.run;
  }

  /** 보스마다 기록 (달님은 이어하기에 저장되는 것) */
  private useOf(key: string): DuelUse {
    if (key === "moon") {
      const m = this.ctx.moonUse?.();
      if (m) return m;
    }
    let u = this.uses.get(key);
    if (!u) this.uses.set(key, (u = { used: 0, wins: 0, lastEnd: -Infinity }));
    return u;
  }

  private keyOf(id: string, kind: string) {
    return kind === "moon" ? "moon" : id;
  }

  /** 지금 결투를 걸 수 있는지 (안 되면 이유) */
  canStart(foxId: string, bossId: string): string | null {
    const s = this.ctx.state;
    const p = s.players.get(foxId);
    const m = s.monsters.get(bossId);
    if (this.run) return "다른 결투가 열리고 있어요";
    if (!p || p.cls !== "gentfox") return "여우신사만 결투를 신청할 수 있어요";
    if (p.dead || p.picking || s.gameOver || s.paused) return "지금은 결투를 신청할 수 없어요";
    if (this.isDazed(foxId)) return "아직 어질어질해요";
    if (!m || !isDuelBoss(m.kind) || m.ally || m.hp <= 0) return "결투할 보스가 없어요";
    if (Math.hypot(m.x - p.x, m.y - p.y) > DUEL.range) return "보스에게 더 가까이 가야 해요";
    const u = this.useOf(this.keyOf(bossId, m.kind));
    if (u.used >= DUEL.perBoss) return "이 보스와는 이미 두 번 결투했어요";
    const wait = u.lastEnd + DUEL.againMs - this.ctx.now();
    if (wait > 0) return `${Math.ceil(wait / 1000)}초 뒤에 다시 결투할 수 있어요`;
    return null;
  }

  /** 59-2단계 운영자: 이 보스와 round(1·2)번째 결투를 바로 (기다림·횟수를 맞춤) */
  adminStart(foxId: string, bossId: string, round: 1 | 2): string | null {
    const m = this.ctx.state.monsters.get(bossId);
    if (!m) return "결투할 보스가 없어요";
    const u = this.useOf(this.keyOf(bossId, m.kind));
    u.used = round - 1;
    u.lastEnd = -Infinity;
    this.daze.delete(foxId);
    return this.start(foxId, bossId);
  }

  /** 🧤 결투 신청 */
  start(foxId: string, bossId: string, opts: { dry?: boolean } = {}): string | null {
    const err = this.canStart(foxId, bossId);
    if (err) return err;
    const s = this.ctx.state;
    const m = s.monsters.get(bossId)!;
    const kind = m.kind as DuelBossKind;
    const key = this.keyOf(bossId, kind);
    const u = this.useOf(key);
    u.used++;
    this.run = {
      sim: new DuelSim(kind, Math.random, { diff: s.difficulty }), foxId, bossId, bossKind: kind, bossName: BOSS_DUEL[kind].name, useKey: key, round: u.used,
      cheerAt: new Map(), botCheerAt: new Map(), dry: opts.dry,
    };
    this.syncGloves(true);
    this.ctx.broadcast("duelStart", this.startMsg());
    return null;
  }

  private startMsg() {
    const r = this.run!;
    const fox = this.ctx.state.players.get(r.foxId);
    return { fox: r.foxId, foxName: fox?.name ?? "여우신사", hat: fox?.hat ?? "", boss: r.bossId, kind: r.bossKind, bossName: r.bossName, round: r.round, ...r.sim.snapshot() };
  }

  /** 늦게 들어온 사람에게 지금 결투 */
  sendSnapshot(client: Client) {
    if (this.run) client.send("duelStart", this.startMsg());
  }

  // ───────────────────────── 입력 ─────────────────────────

  input(sessionId: string, msg: unknown) {
    const r = this.run;
    if (!r || sessionId !== r.foxId) return;
    const m = (msg ?? {}) as { h?: unknown; p?: unknown };
    const held = Number(m.h) | 0;
    const presses = (Array.isArray(m.p) ? m.p : []).filter((b): b is DuelButton => b === "lp" || b === "hp" || b === "dash" || b === "super").slice(0, 4);
    r.sim.input("fox", held, presses);
  }

  tech(sessionId: string, msg: unknown) {
    const r = this.run;
    const t = (msg as { tech?: unknown } | null)?.tech;
    if (!r || sessionId !== r.foxId || !FOX_TECHS.includes(t as FoxTech)) return;
    r.sim.tech("fox", t as FoxTech);
  }

  /** 📣 응원 (관중 · 0.5초에 1번) */
  cheer(sessionId: string) {
    const r = this.run;
    if (!r || sessionId === r.foxId || !this.ctx.state.players.has(sessionId)) return;
    const t = Date.now();
    if (t - (r.cheerAt.get(sessionId) ?? 0) < DUEL.cheerEveryMs) return;
    r.cheerAt.set(sessionId, t);
    this.doCheer(sessionId, DUEL.cheerGain);
  }

  private doCheer(id: string, gain: number) {
    const r = this.run!;
    if (r.sim.phase !== "fight") return;
    r.sim.addCheer(gain);
    this.ctx.broadcast("duelCheer", { id, ch: Math.round(r.sim.cheer) });
  }

  // ───────────────────────── 매 틱 (바깥 세상 대신) ─────────────────────────

  tick(dt: number) {
    const r = this.run;
    if (!r) return;
    // 여우신사가 나가면 짐
    if (!this.ctx.state.players.has(r.foxId)) r.sim.quit();
    r.sim.step(dt);
    // 봇 관중도 가끔 응원
    if (r.sim.phase === "fight") {
      const t = Date.now();
      this.ctx.state.bots.list.forEach((b, key) => {
        if (b.dead) return;
        const at = r.botCheerAt.get(key);
        if (at === undefined) return void r.botCheerAt.set(key, t + this.botGap());
        if (t < at) return;
        r.botCheerAt.set(key, t + this.botGap());
        this.doCheer("bot:" + key, DUEL.botCheerGain);
      });
    }
    if (r.sim.fx.length) {
      this.ctx.broadcast("duelFx", r.sim.fx);
      r.sim.fx = [];
    }
    this.ctx.broadcast("duelTick", r.sim.snapshot());
    if (r.sim.phase === "done") this.end();
  }

  private botGap() {
    const [a, b] = DUEL.botCheerMs;
    return a + Math.random() * (b - a);
  }

  private end() {
    const r = this.run!;
    this.run = null;
    const res = r.sim.result ?? { win: false, reason: "quit" as const };
    const u = this.useOf(r.useKey);
    u.lastEnd = this.ctx.now();
    if (res.win) u.wins++;
    let effect = "";
    if (!r.dry) effect = res.win ? this.applyWin(r, u) : this.applyLose(r, res.reason);
    this.ctx.broadcast("duelEnd", { win: res.win, reason: res.reason, fox: r.foxId, boss: r.bossId, kind: r.bossKind, bossName: r.bossName, wins: u.wins, used: u.used, effect });
    this.ctx.onEnd?.(r.foxId, res.win);
    this.syncGloves(true);
  }

  /** 이김: 보스 최대 체력의 50% (끝판왕 25%) · 두 번 다 이기면 수호자는 쓰러짐 / 끝판왕은 50% 까지 */
  private applyWin(r: Running, u: DuelUse): string {
    const mon = this.ctx.monsters;
    const info = mon.info(r.bossId);
    if (!info) return "";
    const final = DUEL_FINAL.has(r.bossKind);
    const double = u.wins >= DUEL.perBoss;
    let frac = duelWinFrac(r.bossKind);
    if (double && !final) frac = 1;
    if (double && final) frac = Math.max(frac, info.hpFrac - DUEL.doubleWinFinalCap);
    frac = Math.min(frac, info.hpFrac);
    // 달님은 진짜 체력이 따로 (sink 가 받는 피해 = 진짜 체력 기준)
    const max = r.bossKind === "moon" ? this.moonMax() : info.maxHp;
    const amount = Math.max(1, Math.ceil(frac * max));
    const { killed } = mon.forceDamage(r.bossId, amount, r.foxId);
    if (killed) return "down";
    return double && final ? "half" : `hp${Math.round(duelWinFrac(r.bossKind) * 100)}`;
  }

  private moonMax() {
    return this.ctx.state.moon.max || 1;
  }

  private applyLose(r: Running, reason: string): string {
    if (reason === "quit") return "";
    this.daze.set(r.foxId, this.ctx.now() + DUEL.loseStunMs);
    const p = this.ctx.state.players.get(r.foxId);
    if (p) p.dazed = true;
    return "stun";
  }

  // ───────────────────────── 기절 · 장갑 표시 ─────────────────────────

  isDazed(id: string) {
    const until = this.daze.get(id);
    if (until === undefined) return false;
    if (this.ctx.now() < until) return true;
    this.daze.delete(id);
    const p = this.ctx.state.players.get(id);
    if (p) p.dazed = false;
    return false;
  }

  /** 보스 이름표 옆 🧤×2 · 기다리는 초 (1초마다) */
  syncGloves(force = false) {
    const now = this.ctx.now();
    if (!force && now < this.glovesAt) return;
    this.glovesAt = now + 1000;
    this.ctx.state.monsters.forEach((m, id) => {
      if (!isDuelBoss(m.kind) || m.ally) return;
      const u = this.useOf(this.keyOf(id, m.kind));
      const left = Math.max(0, DUEL.perBoss - u.used);
      if (m.gloves !== left) m.gloves = left;
      const wait = left > 0 ? Math.max(0, Math.ceil((u.lastEnd + DUEL.againMs - now) / 1000)) : 0;
      if (m.gloveWait !== wait) m.gloveWait = wait;
    });
    this.ctx.state.players.forEach((_, id) => this.isDazed(id));
  }

  // ───────────────────────── 디버그 (테스트) ─────────────────────────

  debug(msg: Record<string, unknown>) {
    const r = this.run;
    const op = msg.op;
    if (op === "info") return { active: !!r, sim: r?.sim.info(), foxId: r?.foxId, bossId: r?.bossId, kind: r?.bossKind, round: r?.round, uses: Object.fromEntries([...this.uses].map(([k, v]) => [k, { ...v, lastEnd: Number.isFinite(v.lastEnd) ? v.lastEnd : null }])), moon: this.ctx.moonUse?.(), now: this.ctx.now() };
    if (op === "cool") {
      for (const u of this.uses.values()) u.lastEnd = -Infinity;
      const m = this.ctx.moonUse?.();
      if (m) m.lastEnd = -Infinity;
      this.syncGloves(true);
      return { ok: true };
    }
    if (!r) return { ok: false };
    const s = r.sim;
    if (op === "ai" && ["on", "off", "guard", "shoot"].includes(msg.mode as string)) s.ai = msg.mode as DuelAiMode;
    // 48단계: 무대 기술 켜기/끄기 · 지금 바로 한 번
    if (op === "hazards") s.hazardsOn = msg.on !== false;
    if (op === "hazard") s.castHazard();
    if (op === "set") {
      const n = (k: string) => (typeof msg[k] === "number" ? (msg[k] as number) : undefined);
      if (n("foxHp") !== undefined) s.fox.hp = n("foxHp")!;
      if (n("bossHp") !== undefined) s.boss.hp = n("bossHp")!;
      if (n("gauge") !== undefined) s.fox.gauge = n("gauge")!;
      if (n("time") !== undefined) s.timeLeft = n("time")!;
      if (n("foxX") !== undefined) s.fox.x = n("foxX")!;
      if (n("bossX") !== undefined) s.boss.x = n("bossX")!;
      if (msg.skipIntro && s.phase === "intro") s.t = DUEL.introMs;
      // reset: 둘 다 가만히 (하던 기술 · 경직 · 장풍 지움)
      if (msg.reset) {
        for (const f of [s.fox, s.boss]) Object.assign(f, { act: "idle", move: "", mt: 0, stun: 0, vx: 0, vy: 0, y: 0, presses: [], hist: [] });
        s.projs = [];
        s.drops = [];
        s.puddles = [];
      }
    }
    return { ok: true, sim: s.info() };
  }
}
