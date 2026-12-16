import type Phaser from "phaser";
import type { Room } from "colyseus.js";
import { BOSS_DUEL, DUEL, FOX_COMMANDS, FOX_DUEL, FOX_TECH_INFO, FOX_TECHS, isDuelBoss, type DuelButton, type FoxTech } from "../../../shared/src/data/duel";
import { DIR_BIT, type DuelFx } from "../../../shared/src/duel";
import { EMOTE_IDS, EMOTES, isEmoteId } from "../../../shared/src/data/cosmetics";
import { held, isCapturing, isKey, label as keyLabel, onKeysChange } from "../keymap";
import { sfx } from "../audio/sfx";
import { showToast } from "../ui/hud";
import { duelStore, type DuelEndMsg, type DuelSnap, type DuelStartMsg } from "./store";

/**
 * 45단계: 신사의 결투 — 메시지 받기 · HTML 글자판(체력바 · 시계 · 게이지 · 응원) · 입력(키보드 · 폰 버튼)
 *   그림은 DuelScene, 계산은 서버(DuelSystem). 여기는 둘을 잇는 곳.
 */
const $ = (id: string) => document.getElementById(id);
const BUTTON_KEYS: [string, DuelButton][] = [
  ["duelLight", "lp"],
  ["duelHeavy", "hp"],
  ["duelDash", "dash"],
  ["duelSuper", "super"],
];
/** 폰 기술 버튼 글씨 (짧게) */
const TECH_SHORT: Record<FoxTech, string> = { butterfly: "땅장풍", uppercut: "올려치기", ribbon: "3연타", handshake: "악수", super: "필살기" };
const PASS_CODES = new Set(["Escape", "Enter", "F9", "F10", "F11", "F12", "F3", "F5"]);

export class DuelController {
  private ui!: HTMLElement;
  private sentHeld = -1;
  private padBits = 0;
  private cheerAt = 0;
  private endTimer = 0;
  private helpTimer = 0;
  private bigTimer = 0;
  private lastCombo = [0, 0];

  constructor(
    private room: Room,
    private game: () => Phaser.Game,
    private hooks: { onStart?: () => void; onEnd?: (m: DuelEndMsg) => void } = {},
  ) {
    this.build();
    // 테스트 (?debug)
    if (/[?&]debug\b/.test(location.search)) (window as unknown as { __duel: unknown }).__duel = { store: duelStore, ctl: this };
    this.fillPauseTable();
    onKeysChange(() => {
      this.fillPauseTable();
      this.refreshLabels();
    });
    // 결투 키 · 바깥 세상 키 막기 — GameScene 의 키 처리보다 먼저 (window capture 에 먼저 등록)
    window.addEventListener("keydown", (e) => this.onKeyDown(e), { capture: true });
    window.addEventListener("keyup", (e) => this.onKeyUp(e), { capture: true });
    window.addEventListener("blur", () => this.sendHeld(0));

    room.onMessage("duelStart", (m: DuelStartMsg & DuelSnap) => this.onStart(m));
    room.onMessage("duelTick", (s: DuelSnap) => {
      if (!duelStore.active) return;
      duelStore.snap = s;
      this.updateHud();
    });
    room.onMessage("duelFx", (list: DuelFx[]) => {
      if (!duelStore.active || !Array.isArray(list)) return;
      for (const fx of list) {
        duelStore.fx.push(fx);
        this.onFx(fx);
      }
    });
    room.onMessage("duelCheer", (m: { id: string; ch: number }) => {
      if (!duelStore.active) return;
      duelStore.cheers.push(m.id);
      if (duelStore.snap) duelStore.snap.ch = m.ch;
      sfx.duelCheer(0.35);
      this.updateHud();
    });
    room.onMessage("duelEnd", (m: DuelEndMsg) => this.onEnd(m));
  }

  get active() {
    return duelStore.active;
  }
  get isFox() {
    return duelStore.active && duelStore.start?.fox === this.room.sessionId;
  }

  /** GameScene 의 이모티콘 메시지 → 관중석에도 */
  emote(id: string, emote: string) {
    if (duelStore.active && isEmoteId(emote)) duelStore.emotes.push({ id, emote });
  }

  // ───────────────────────── 시작 · 끝 ─────────────────────────

  private onStart(m: DuelStartMsg & DuelSnap) {
    window.clearTimeout(this.endTimer);
    const fresh = !duelStore.active || duelStore.start?.boss !== m.boss;
    duelStore.start = { fox: m.fox, foxName: m.foxName, hat: m.hat, boss: m.boss, kind: m.kind, bossName: m.bossName, round: m.round };
    duelStore.snap = { ph: m.ph, tl: m.tl, f: m.f, b: m.b, p: m.p, ch: m.ch, ro: m.ro, lk: m.lk };
    duelStore.fx = [];
    duelStore.cheers = [];
    duelStore.emotes = [];
    duelStore.end = null;
    if (fresh) duelStore.startedAt = performance.now() - (m.ph === "intro" ? 0 : DUEL.introMs);
    duelStore.active = true;
    this.sentHeld = -1;
    this.padBits = 0;
    this.lastCombo = [0, 0];
    document.body.classList.add("duel-on");
    this.ui.hidden = false;
    this.ui.classList.toggle("is-fox", this.isFox);
    this.ui.classList.remove("roar", "ended");
    const kind = isDuelBoss(m.kind) ? m.kind : "fire_guardian";
    ($("duel-fox-name") as HTMLElement).textContent = `🎩 ${m.foxName}`;
    ($("duel-boss-name") as HTMLElement).textContent = `${BOSS_DUEL[kind].name} 👑`;
    ($("duel-round") as HTMLElement).textContent = `🧤 ${m.round}번째 결투`;
    ($("duel-result") as HTMLElement).hidden = true;
    ($("duel-help") as HTMLElement).hidden = true;
    this.updateHud();
    const mgr = this.game().scene;
    if (mgr.isActive("duel")) mgr.stop("duel");
    mgr.start("duel");
    this.hooks.onStart?.();
    if (fresh && m.ph === "intro") {
      sfx.duelGlove();
      window.setTimeout(() => duelStore.active && this.big("신사의 결투!", "title", 1300), 900);
    }
  }

  private onEnd(m: DuelEndMsg) {
    if (!duelStore.active) return;
    duelStore.end = m;
    this.sendHeld(0);
    this.ui.classList.add("ended");
    const r = $("duel-result") as HTMLElement;
    const lines: Record<string, string> = {
      down: `${m.bossName} 이(가) 쓰러졌어요!`,
      half: `${m.bossName} 의 체력이 절반까지 깎였어요!`,
      hp50: `${m.bossName} 에게 최대 체력 50% 피해!`,
      hp25: `${m.bossName} 에게 최대 체력 25% 피해!`,
      stun: `여우신사가 5초 동안 어질어질…`,
    };
    r.textContent = (m.win ? "🎉 여우신사 승리! " : m.reason === "quit" ? "결투가 끝났어요 " : "💫 아쉬운 패배… ") + (lines[m.effect] ?? "");
    r.hidden = false;
    this.endTimer = window.setTimeout(() => {
      duelStore.active = false;
      duelStore.snap = null;
      document.body.classList.remove("duel-on");
      this.ui.hidden = true;
      const mgr = this.game().scene;
      if (mgr.isActive("duel") || mgr.isPaused("duel")) mgr.stop("duel");
      this.hooks.onEnd?.(m);
      const left = DUEL.perBoss - m.used;
      if (m.effect && lines[m.effect]) showToast(`🧤 ${lines[m.effect]}${left > 0 && m.effect !== "down" ? ` · 남은 결투 ${left}번 (${DUEL.againMs / 1000}초 뒤)` : ""}`, 3500);
    }, 1700);
  }

  // ───────────────────────── 효과 · 소리 ─────────────────────────

  private onFx(fx: DuelFx) {
    switch (fx.e) {
      case "fight":
        sfx.duelFight();
        this.big("FIGHT!", "fight", 900);
        this.showHelp();
        break;
      case "hit":
        if (fx.blocked) sfx.duelBlock(0.8);
        else sfx.duelHit(fx.dmg >= 80, 0.85);
        if (!fx.blocked && fx.combo >= 2) this.combo(fx.by, fx.combo);
        break;
      case "clash":
        sfx.duelClash();
        break;
      case "cast":
        if (/proj|butterfly|lullaby/.test(fx.move)) sfx.duelProj(0.7);
        break;
      case "superStart":
        sfx.duelCutin();
        break;
      case "superHit":
        sfx.duelHit(false, 0.55);
        break;
      case "superFinish":
        sfx.duelFinish();
        break;
      case "throw":
        sfx.duelHit(true, 0.9);
        break;
      case "roar":
        sfx.duelRoar();
        this.big("관중의 함성!", "roar", 1100);
        break;
      case "ko":
        sfx.duelKO();
        this.big("K.O.!", "ko", 1600);
        break;
      case "time":
        sfx.duelKO(0.7);
        this.big("TIME!", "ko", 1600);
        break;
    }
  }

  private big(text: string, cls: string, ms: number) {
    const el = $("duel-big") as HTMLElement;
    el.textContent = text;
    el.className = `show ${cls}`;
    window.clearTimeout(this.bigTimer);
    this.bigTimer = window.setTimeout(() => (el.className = ""), ms);
  }

  private combo(by: string, n: number) {
    const el = $(by === "fox" ? "duel-combo-fox" : "duel-combo-boss") as HTMLElement;
    el.textContent = `${n} COMBO!`;
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
  }

  /** 결투 시작 3초: 커맨드 표 (작게) */
  private showHelp() {
    const el = $("duel-help") as HTMLElement;
    el.hidden = false;
    window.clearTimeout(this.helpTimer);
    this.helpTimer = window.setTimeout(() => (el.hidden = true), DUEL.helpMs);
  }

  // ───────────────────────── 글자판 ─────────────────────────

  private updateHud() {
    const s = duelStore.snap;
    const st = duelStore.start;
    if (!s || !st) return;
    const kind = isDuelBoss(st.kind) ? st.kind : "fire_guardian";
    const fHp = Math.max(0, s.f[6] / FOX_DUEL.hp);
    const bHp = Math.max(0, s.b[6] / BOSS_DUEL[kind].hp);
    ($("duel-hp-fox") as HTMLElement).style.width = `${fHp * 100}%`;
    ($("duel-hp-boss") as HTMLElement).style.width = `${bHp * 100}%`;
    ($("duel-hp-fox") as HTMLElement).classList.toggle("low", fHp < 0.3);
    ($("duel-hp-boss") as HTMLElement).classList.toggle("low", bHp < 0.3);
    ($("duel-time") as HTMLElement).textContent = String(Math.ceil(s.tl / 10));
    ($("duel-time") as HTMLElement).classList.toggle("hurry", s.ph === "fight" && s.tl <= 100);
    // 필살 게이지 3칸
    const g = s.f[7];
    const pips = this.ui.querySelectorAll<HTMLElement>("#duel-gauge .pip i");
    pips.forEach((p, i) => (p.style.width = `${Math.max(0, Math.min(1, (g - i * DUEL.gaugeBar) / DUEL.gaugeBar)) * 100}%`));
    ($("duel-gauge-n") as HTMLElement).textContent = String(Math.floor(g / DUEL.gaugeBar));
    ($("duel-btn-super") as HTMLElement | null)?.classList.toggle("ready", g >= DUEL.gaugeBar);
    ($("duel-tech-super") as HTMLElement | null)?.classList.toggle("ready", g >= DUEL.gaugeBar);
    // 응원 게이지 · 함성
    ($("duel-cheer-fill") as HTMLElement).style.width = `${s.ro > 0 ? 100 : s.ch}%`;
    this.ui.classList.toggle("roar", s.ro > 0);
    ($("duel-cheer-label") as HTMLElement).textContent = s.ro > 0 ? `📣 관중의 함성! 공격력 +${Math.round((DUEL.roarAtkMul - 1) * 100)}% · ${Math.ceil(s.ro / 10)}초` : "📣 응원 게이지";
  }

  // ───────────────────────── 키보드 ─────────────────────────

  private onKeyDown(e: KeyboardEvent) {
    if (!duelStore.active) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (isCapturing() || PASS_CODES.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!($("pause-overlay") as HTMLElement | null)?.hidden) return;
    // 여기부터는 바깥 세상 키를 막음 (결투 중엔 평소 키 대신 결투 키)
    if (this.isFox) {
      const btn = BUTTON_KEYS.find(([id]) => isKey(e, id));
      if (btn && !e.repeat) this.send(this.heldBits(), [btn[1]]);
      else this.sendHeld(this.heldBits());
    } else if (isKey(e, "duelCheer") && !e.repeat) {
      this.cheer();
    } else if (isKey(e, "advEmote")) {
      return; // 이모티콘 고르기는 그대로
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  private onKeyUp(e: KeyboardEvent) {
    if (!duelStore.active || !this.isFox) return;
    // keymap 의 '누른 키' 목록은 이 뒤에 지워지므로 뗀 키는 직접 뺀다
    this.sendHeld(this.heldBits(e.code));
  }

  private heldBits(released?: string): number {
    const on = (id: string, bit: number) => (held(id) && !this.isReleased(id, released) ? bit : 0);
    let b = on("duelUp", DIR_BIT.up) | on("duelDown", DIR_BIT.down) | on("duelLeft", DIR_BIT.left) | on("duelRight", DIR_BIT.right);
    b |= this.padBits;
    if ((b & 3) === 3) b &= ~3;
    if ((b & 12) === 12) b &= ~12;
    return b;
  }

  private isReleased(id: string, code?: string) {
    if (!code) return false;
    const ev = { code, ctrlKey: false, altKey: false, metaKey: false } as KeyboardEvent;
    return isKey(ev, id);
  }

  private sendHeld(h: number) {
    if (!duelStore.active || !this.isFox || h === this.sentHeld) return;
    this.send(h, []);
  }

  private send(h: number, p: DuelButton[]) {
    this.sentHeld = h;
    this.room.send("duelInput", { h, p });
  }

  private cheer() {
    const now = performance.now();
    if (now - this.cheerAt < DUEL.cheerEveryMs) return;
    this.cheerAt = now;
    this.room.send("duelCheer");
    const b = $("duel-cheer-btn");
    b?.classList.remove("pop");
    void b?.offsetWidth;
    b?.classList.add("pop");
  }

  // ───────────────────────── 화면 만들기 ─────────────────────────

  private build() {
    const ui = document.createElement("div");
    ui.id = "duel-ui";
    ui.hidden = true;
    ui.innerHTML = `
      <div class="duel-top">
        <div class="duel-side fox">
          <div class="duel-name" id="duel-fox-name">🎩 여우신사</div>
          <div class="duel-bar"><i id="duel-hp-fox"></i></div>
          <div class="duel-combo" id="duel-combo-fox"></div>
        </div>
        <div class="duel-clock"><span id="duel-time">60</span><small id="duel-round"></small></div>
        <div class="duel-side boss">
          <div class="duel-name" id="duel-boss-name">보스</div>
          <div class="duel-bar"><i id="duel-hp-boss"></i></div>
          <div class="duel-combo" id="duel-combo-boss"></div>
        </div>
      </div>
      <div class="duel-cheer"><span id="duel-cheer-label">📣 응원 게이지</span><div class="duel-cheer-bar"><i id="duel-cheer-fill"></i></div></div>
      <div id="duel-big"></div>
      <div id="duel-result" hidden></div>
      <div id="duel-help" hidden></div>
      <div class="duel-bottom">
        <div id="duel-gauge" title="필살기 게이지">
          <b>💥</b><span class="pip"><i></i></span><span class="pip"><i></i></span><span class="pip"><i></i></span><em id="duel-gauge-n">0</em>
        </div>
      </div>
      <div class="duel-pad" id="duel-pad">
        <div class="duel-stick" id="duel-stick"><span class="knob"></span><i class="u">▲</i><i class="d">▼</i><i class="l">◀</i><i class="r">▶</i></div>
        <div class="duel-btns">
          <button type="button" data-b="lp">찌르기<small>J</small></button>
          <button type="button" data-b="hp">손등치기<small>K</small></button>
          <button type="button" data-b="dash">대시<small>U</small></button>
          <button type="button" data-b="super" id="duel-btn-super">필살<small>I</small></button>
        </div>
        <div class="duel-techs">${FOX_TECHS.map((t) => `<button type="button" data-tech="${t}" ${t === "super" ? 'id="duel-tech-super"' : ""}>${FOX_TECH_INFO[t].icon}<small>${TECH_SHORT[t]}</small></button>`).join("")}</div>
      </div>
      <div class="duel-fan" id="duel-fan">
        <button type="button" id="duel-cheer-btn">📣 응원 <small class="dk" id="duel-cheer-key"></small></button>
        <div class="duel-emotes">${EMOTE_IDS.map((id) => `<button type="button" data-emote="${id}" title="${EMOTES[id].name}"><img src="assets/sprites/emotes/${id}.png" alt="${EMOTES[id].name}" draggable="false"></button>`).join("")}</div>
      </div>`;
    document.body.appendChild(ui);
    this.ui = ui;
    // 폰 버튼
    ui.querySelectorAll<HTMLButtonElement>(".duel-btns button").forEach((b) =>
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (this.isFox) this.send(this.heldBits(), [b.dataset.b as DuelButton]);
      }),
    );
    ui.querySelectorAll<HTMLButtonElement>(".duel-techs button").forEach((b) =>
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (this.isFox) this.room.send("duelTech", { tech: b.dataset.tech as FoxTech });
      }),
    );
    $("duel-cheer-btn")!.addEventListener("click", () => this.cheer());
    ui.querySelectorAll<HTMLButtonElement>(".duel-emotes button").forEach((b) =>
      b.addEventListener("click", () => this.room.send("emote", { emote: b.dataset.emote })),
    );
    this.setupStick($("duel-stick") as HTMLElement);
    this.refreshLabels();
  }

  /** 왼쪽 방향 버튼 (8방향) */
  private setupStick(el: HTMLElement) {
    const knob = el.querySelector(".knob") as HTMLElement;
    let pid = -1;
    const read = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy);
      const max = r.width / 2;
      const k = len > max ? max / len : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      let bits = 0;
      if (len > r.width * 0.16) {
        const a = Math.atan2(dy, dx);
        const oct = Math.round(a / (Math.PI / 4));
        // 0 = 오른쪽, 2 = 아래, ±4 = 왼쪽, -2 = 위
        const map: Record<string, number> = {
          "0": DIR_BIT.right, "1": DIR_BIT.right | DIR_BIT.down, "2": DIR_BIT.down, "3": DIR_BIT.down | DIR_BIT.left,
          "4": DIR_BIT.left, "-4": DIR_BIT.left, "-3": DIR_BIT.up | DIR_BIT.left, "-2": DIR_BIT.up, "-1": DIR_BIT.up | DIR_BIT.right,
        };
        bits = map[String(oct)] ?? 0;
      }
      this.padBits = bits;
      this.sendHeld(this.heldBits());
    };
    const stop = () => {
      pid = -1;
      knob.style.transform = "";
      this.padBits = 0;
      this.sendHeld(this.heldBits());
    };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      pid = e.pointerId;
      el.setPointerCapture(e.pointerId);
      read(e);
    });
    el.addEventListener("pointermove", (e) => e.pointerId === pid && read(e));
    el.addEventListener("pointerup", (e) => e.pointerId === pid && stop());
    el.addEventListener("pointercancel", (e) => e.pointerId === pid && stop());
  }

  private refreshLabels() {
    const k = $("duel-cheer-key");
    if (k) k.textContent = keyLabel("duelCheer");
    const help = $("duel-help");
    if (help) help.innerHTML = `<b>🧤 커맨드 표</b> <small>(오른쪽을 볼 때 · 왼쪽을 보면 ←→ 반대)</small>${this.tableHtml()}`;
  }

  private tableHtml() {
    const dir = `${keyLabel("duelUp")}=↑ ${keyLabel("duelDown")}=↓ ${keyLabel("duelLeft")}=← ${keyLabel("duelRight")}=→`;
    const btn: Record<string, string> = { lp: keyLabel("duelLight"), hp: keyLabel("duelHeavy"), dash: keyLabel("duelDash"), super: keyLabel("duelSuper") };
    const rows = FOX_COMMANDS.slice()
      .sort((a, b) => FOX_TECHS.indexOf(a.tech) - FOX_TECHS.indexOf(b.tech))
      .map((c) => {
        const i = FOX_TECH_INFO[c.tech];
        return `<tr><td>${i.icon} ${i.name}</td><td class="cmd">${c.arrows} + ${c.buttons.map((b) => btn[b]).join(" 또는 ")}</td></tr>`;
      })
      .join("");
    return `<table class="duel-cmds">${rows}</table><p class="duel-keys">${dir} · ${btn.lp} 찌르기 · ${btn.hp} 반짝 손등치기 · ${btn.dash} 대시 · ${btn.super} 필살 · 뒤로 = 서서 막기 · ${keyLabel("duelDown")} = 앉아 막기</p>`;
  }

  /** 일시정지 메뉴에도 커맨드 표 */
  private fillPauseTable() {
    const card = document.querySelector("#pause-overlay .pause-card");
    if (!card) return;
    let d = card.querySelector<HTMLDetailsElement>("#pause-duel-cmds");
    if (!d) {
      d = document.createElement("details");
      d.id = "pause-duel-cmds";
      const note = card.querySelector(".rebirth-note");
      card.insertBefore(d, note);
    }
    const open = d.open;
    d.innerHTML = `<summary>🧤 신사의 결투 커맨드 표</summary>${this.tableHtml()}`;
    d.open = open;
  }
}
