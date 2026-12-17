import Phaser from "phaser";
import { getStateCallbacks, Room } from "colyseus.js";
import { ITEMS, LOOT, RESOURCE_TYPES, isItemId } from "../../../shared/src/constants";
import { showAnnounce, showSoftNotice, showToast } from "../ui/hud";
import { isSoftScreen, screenFlash } from "../settings";
import { sfx } from "../audio/sfx";
import type { Effects } from "../scenes/Effects";

/**
 * 26단계: 더 몰아치게 — 화면 (모험·생존 모두).
 * - 필드 이벤트: 몰이 배너(남은 초 · 몬스터) · 별똥별 예고/낙하 · 저주받은 상자 · 보물상자
 * - 연속 처치 콤보 숫자 (오른쪽) · 큰 콤보 연출 (화면 번쩍 + 흔들림)
 * - 정예 특성: 폭발 예고 원 · 분신 연기
 * 상자 그림은 코드로 그림 (텍스처 셋). 이벤트 수는 적어서 (보통 0~3개) 그림 수 걱정 없음.
 */
export class FrenzyView {
  private views = new Map<string, Phaser.GameObjects.Container>();
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private banner: HTMLElement;
  private comboEl: HTMLElement;
  private comboTimer = 0;
  /** 테스트·확인용 */
  combo = 0;
  bestCombo = 0;

  constructor(private scene: Phaser.Scene, private room: Room, private effects: Effects) {
    makeTextures(scene);
    this.banner = mkDiv("frenzy-banner");
    this.comboEl = mkDiv("combo");
    const $ = getStateCallbacks(room);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const st = room.state as any;
    if (st.events) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      $(st).events.onAdd((e: any, id: string) => {
        this.add(id, e);
        $(e).onChange(() => this.refresh(id, e));
      });
      $(st).events.onRemove((_e: unknown, id: string) => this.remove(id));
    }
    // ── 몰이 ──
    room.onMessage("swarmWarn", (e: { x: number; y: number; warnMs: number; durationMs: number }) => {
      if (!this.near(e.x, e.y, 2600)) return;
      const sub = `${Math.round(e.warnMs / 1000)}초 뒤 사방에서 ${Math.round(e.durationMs / 1000)}초 동안 · 끝까지 버티면 보물상자!`;
      if (isSoftScreen()) {
        // 33단계 부드러운 화면: 빨간 번쩍임 없이 위쪽에 연한 알림
        sfx.nightSoon();
        showSoftNotice("🐾 친구들이 몰려와요!", sub, 4000);
        return;
      }
      sfx.warning();
      showAnnounce("⚠️ 무리가 몰려와요!", sub);
      this.scene.cameras.main.flash(250, 255, 60, 40, false);
    });
    room.onMessage("swarmStart", (e: { x: number; y: number }) => {
      if (!this.near(e.x, e.y, 2600)) return;
      sfx.drum();
      this.scene.cameras.main.shake(300, 0.006);
    });
    room.onMessage("swarmEnd", (e: { ok: boolean; x: number; y: number }) => {
      if (!this.near(e.x, e.y, 2600)) return;
      if (e.ok) {
        sfx.victory();
        showAnnounce("🎁 몰이를 버텼어요!", "가운데 생긴 보물상자를 열어요");
      } else showToast("💨 몰이가 지나갔어요… (모두 쓰러지거나 멀리 떠나서 보물상자 없음)", 3000);
    });
    // ── 별똥별 ──
    room.onMessage("meteorWarn", (e: { x: number; y: number; r: number; fallMs: number }) => {
      if (this.near(e.x, e.y, 3200)) showToast("🌠 별똥별이 떨어져요! 떨어진 곳엔 보물이… 몬스터도 몰려와요 (지도 🌠)", 3600);
      if (this.effects.inView(e.x, e.y, 400)) {
        this.effects.warnCircle(e.x, e.y, e.r, e.fallMs, 0xffb030);
        // 하늘에서 비스듬히 떨어지는 별똥별
        const tex = this.scene.textures.exists("proj_meteor") ? "proj_meteor" : "star_shard";
        const m = this.scene.add.image(e.x + 420, e.y - 520, tex).setDepth(956).setScale(2.4).setRotation(Math.atan2(520, -420));
        const tail = this.scene.add.image(m.x, m.y, "glow").setTint(0xffd27a).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(90, 90).setDepth(955);
        this.scene.tweens.add({ targets: [m, tail], x: e.x, y: e.y, duration: e.fallMs, ease: "Quad.In", onComplete: () => (m.destroy(), tail.destroy()) });
      }
    });
    room.onMessage("meteorFall", (e: { x: number; y: number; r: number; guards: number }) => {
      if (!this.effects.inView(e.x, e.y, 300)) return;
      sfx.explosion();
      this.effects.blast(e.x, e.y, e.r, "explosion");
      this.effects.burst(e.x, e.y, { texture: "spark", tint: [0xfff2b0, 0xffd84a, 0x9ad0ff], count: 30, speed: [80, 320], lifespan: 900, scale: [1.6, 0] });
      this.scene.cameras.main.shake(350, 0.01);
    });
    // ── 55단계: 미스터리 상자 ──
    room.onMessage("mysteryPlaced", (e: { x: number; y: number }) => {
      if (this.near(e.x, e.y, 1800)) showToast("❓ 근처에 미스터리 상자가 생겼어요 (지도 ❓) · 무엇이 나올까요?", 3200);
    });
    room.onMessage("mysteryMobs", (e: { x: number; y: number; by: string; n: number }) => {
      if (!this.near(e.x, e.y, 2200)) return;
      sfx.bossRoar(0.4);
      showAnnounce("❓ 앗, 몬스터가 숨어 있었어요!", `${e.by ? `${e.by}님이 열었어요 · ` : ""}몬스터 ${e.n}마리`);
      if (this.effects.inView(e.x, e.y, 200)) this.effects.burst(e.x, e.y, { texture: "puff", tint: [0x9a8ad0, 0x5a5080], count: 14, speed: [40, 160], lifespan: 900, scale: [1.2, 2.4] });
    });
    room.onMessage("mysteryJackpot", (e: { by: string; x: number; y: number; res: Record<string, number>; cap: number }) => {
      // 모두가 받는 보상 → 모두에게 큰 축하 (빨강 없이 · 부드러운 화면이면 흔들림 없이)
      sfx.victory();
      const n = Object.keys(e.res ?? {}).length;
      showAnnounce("🎉 대박! 미스터리 상자", `${e.by ? `${e.by}님이 열었어요 · ` : ""}모든 자원이 창고 한도(${e.cap})까지 가득!${n ? "" : " (이미 가득했어요)"}`);
      const cam = this.scene.cameras.main;
      const tints = [0xffd84a, 0xfff2b0, 0x8dffb0, 0x9ad0ff, 0xffb8e0];
      for (let i = 0; i < 6; i++) {
        this.scene.time.delayedCall(i * 260, () => {
          const v = cam.worldView;
          const x = v.x + v.width * (0.2 + Math.random() * 0.6);
          const y = v.y + v.height * (0.25 + Math.random() * 0.4);
          this.effects.burst(x, y, { texture: "spark", tint: tints, count: 36, speed: [80, 340], lifespan: 1300, scale: [1.8, 0] });
        });
      }
      if (this.effects.inView(e.x, e.y, 300)) this.effects.burst(e.x, e.y, { texture: "spark", tint: tints, count: 40, speed: [60, 300], lifespan: 1400, scale: [2, 0] });
      if (!isSoftScreen()) cam.flash(300, 255, 240, 170);
      (window as unknown as { __jackpots?: number }).__jackpots = ((window as unknown as { __jackpots?: number }).__jackpots ?? 0) + 1;
    });
    // ── 보물상자 ──
    room.onMessage("lootOpened", (e: { kind: string; name: string; by: string; x: number; y: number; xp: number; coins: number; items: string[]; res: Record<string, number>; points: number }) => {
      sfx.cash();
      const parts: string[] = [];
      if (e.coins) parts.push(`별사탕 코인 +${e.coins}`);
      for (const it of e.items) if (isItemId(it)) parts.push(`${ITEMS[it].icon} ${ITEMS[it].name}`);
      const resText = Object.entries(e.res ?? {}).map(([k, v]) => `${resIcon(k)} +${v}`);
      parts.push(...resText);
      parts.push(`모두 경험치 +${e.xp}`);
      if (e.points) parts.push(`🦋 환생 포인트 +${e.points}`);
      showAnnounce(`🎁 ${e.name}!`, `${e.by ? `${e.by}님이 열었어요 · ` : ""}${parts.join(" · ")}`);
      if (this.effects.inView(e.x, e.y, 200)) {
        this.effects.burst(e.x, e.y, { texture: "spark", tint: [0xffd84a, 0xfff2b0, 0xff9fd0], count: 28, speed: [60, 260], lifespan: 900, scale: [1.5, 0] });
      }
    });
    // ── 정예 특성 ──
    room.onMessage("eliteBlast", (e: { x: number; y: number; r: number; ms: number }) => {
      if (!this.effects.inView(e.x, e.y, 200)) return;
      this.effects.warnCircle(e.x, e.y, e.r, e.ms, 0xff6a2a);
      this.scene.time.delayedCall(e.ms, () => {
        sfx.explosion();
        this.effects.blast(e.x, e.y, e.r, "explosion");
      });
    });
    room.onMessage("eliteSplit", (e: { x: number; y: number }) => {
      if (!this.effects.inView(e.x, e.y, 200)) return;
      this.effects.burst(e.x, e.y, { texture: "puff", tint: [0xd9a6ff, 0xffffff], count: 12, speed: [40, 150], lifespan: 600, scale: [1, 2] });
      const t = this.scene.add.text(e.x, e.y - 40, "👥 분신!", { fontSize: "14px", fontStyle: "bold", color: "#e8ccff", stroke: "#000", strokeThickness: 4 }).setOrigin(0.5).setDepth(958);
      this.scene.tweens.add({ targets: t, y: e.y - 70, alpha: 0, duration: 900, onComplete: () => t.destroy() });
    });
    // ── 콤보 ──
    room.onMessage("combo", (e: { n: number; bonus: number; windowMs: number; big?: { coins: number; res: number; xp: number } }) => this.showCombo(e));
    room.onMessage("comboBig", (e: { by: string; n: number }) => showToast(`🔥 ${e.by}님 ${e.n} 콤보!`, 1800));
  }

  private near(x: number, y: number, d: number) {
    const me = this.room.state.players.get(this.room.sessionId);
    return !me || Math.hypot(me.x - x, me.y - y) <= d;
  }

  private showCombo(e: { n: number; bonus: number; windowMs: number; big?: { coins: number; res: number; xp: number } }) {
    this.combo = e.n;
    this.bestCombo = Math.max(this.bestCombo, e.n);
    const el = this.comboEl;
    const tier = e.n >= 50 ? "t3" : e.n >= 25 ? "t2" : e.n >= 10 ? "t1" : "t0";
    el.className = tier;
    el.innerHTML = `<b>${e.n}</b><span>콤보</span>${e.bonus > 0 ? `<small>경험치 +${e.bonus}%</small>` : ""}<i style="animation-duration:${e.windowMs}ms"></i>`;
    el.hidden = true;
    void el.offsetWidth; // 숫자 튀기 · 시간 막대 처음부터
    el.hidden = false;
    window.clearTimeout(this.comboTimer);
    this.comboTimer = window.setTimeout(() => {
      el.hidden = true;
      this.combo = 0;
    }, e.windowMs);
    if (e.big) {
      sfx.powerUp();
      const cam = this.scene.cameras.main;
      screenFlash(cam, 280, 255, 210, 80);
      cam.shake(260, e.n >= 50 ? 0.012 : 0.007);
      const reward = e.big.coins ? `별사탕 코인 +${e.big.coins}` : e.big.res ? `목재·돌 +${e.big.res}` : "";
      showAnnounce(`🔥 ${e.n} 콤보!`, `${reward}${reward ? " · " : ""}경험치 +${e.big.xp}`);
    }
  }

  private add(id: string, e: { type: string; x: number; y: number; loot: string; phase: string; left: number; n: number }) {
    if (e.type === "swarm") {
      this.refresh(id, e);
      return;
    }
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (e.type === "meteor") {
      // 별똥별 예고: 빨간 과녁 (떨어지는 모습은 meteorWarn 효과)
      const ring = this.scene.add.circle(0, 0, 40).setStrokeStyle(3, 0xffb030, 0.9).setFillStyle(0xff7a2a, 0.12);
      parts.push(ring);
      this.scene.tweens.add({ targets: ring, scale: { from: 0.8, to: 1.2 }, alpha: { from: 1, to: 0.5 }, duration: 450, yoyo: true, repeat: -1 });
    } else {
      const loot = e.type === "loot";
      const tex = e.type === "mystery" ? "chest_mystery" : e.loot === "meteor" ? "star_shard" : "chest_gold";
      const glowTint = e.type === "mystery" ? 0x7ac8ff : e.loot === "meteor" ? 0x9ad0ff : 0xffd84a;
      if (e.loot === "meteor") parts.push(this.scene.add.ellipse(0, 6, 90, 34, 0x2a2018, 0.55));
      const glow = this.scene.add.image(0, -10, "glow").setTint(glowTint).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(110, 110).setAlpha(0.6);
      const img = this.scene.add.image(0, 0, tex).setOrigin(0.5, 1).setScale(1.6);
      parts.push(glow, img);
      this.scene.tweens.add({ targets: glow, alpha: { from: 0.35, to: 0.85 }, duration: 600, yoyo: true, repeat: -1 });
      if (loot || e.type === "mystery") this.scene.tweens.add({ targets: img, y: -5, duration: 650, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }
    const label = this.scene.add.text(0, -62, "", { fontSize: "12px", fontStyle: "bold", color: "#ffffff", stroke: "#000000", strokeThickness: 4, align: "center" }).setOrigin(0.5, 1);
    parts.push(label);
    const c = this.scene.add.container(e.x, e.y, parts).setDepth(10 + e.y / 10000);
    this.views.set(id, c);
    this.labels.set(id, label);
    this.refresh(id, e);
  }

  private refresh(id: string, e: { type: string; phase: string; x: number; y: number; left: number; n: number; loot: string }) {
    if (e.type === "swarm") {
      const me = this.room.state.players.get(this.room.sessionId);
      const mine = !me || Math.hypot(me.x - e.x, me.y - e.y) < 2000;
      this.banner.hidden = !mine;
      this.banner.dataset.id = id;
      const warnText = isSoftScreen() ? `🐾 친구들이 몰려와요! ${e.left}초` : `⚠️ 무리가 몰려와요! ${e.left}초`;
      this.banner.textContent = e.phase === "warn" ? warnText : `🌊 몰이 · ${e.left}초 버티기 · 몬스터 ${e.n}`;
      this.banner.className = e.phase === "warn" ? "warn" : "on";
      return;
    }
    const c = this.views.get(id);
    const label = this.labels.get(id);
    if (!c || !label) return;
    c.setPosition(e.x, e.y);
    if (e.type === "meteor") label.setText(`🌠 ${e.left}초`).setColor("#ffcf6a");
    else if (e.type === "mystery") label.setText("❓ 미스터리 상자\n(무엇이 나올까요?)").setColor("#bfe4ff");
    else {
      const k = LOOT.kinds[e.loot as keyof typeof LOOT.kinds];
      label.setText(`🎁 ${k?.name ?? "보물상자"}`).setColor("#ffe066");
    }
  }

  private remove(id: string) {
    if (this.banner.dataset.id === id) this.banner.hidden = true;
    const c = this.views.get(id);
    if (c) {
      this.scene.tweens.killTweensOf(c.list);
      c.destroy();
    }
    this.views.delete(id);
    this.labels.delete(id);
  }

  /** 테스트·확인용: 화면에 그려진 이벤트 수 */
  get count() {
    return this.views.size;
  }

  destroy() {
    for (const id of [...this.views.keys()]) this.remove(id);
    this.banner.remove();
    this.comboEl.remove();
  }
}

function mkDiv(id: string) {
  document.getElementById(id)?.remove();
  const el = document.createElement("div");
  el.id = id;
  el.hidden = true;
  document.body.append(el);
  return el;
}

function resIcon(k: string) {
  return (RESOURCE_TYPES as Record<string, { icon: string }>)[k]?.icon ?? k; // 35단계: 최신 나무·돌 이모지(윈도우 10 에서 □) 대신 공용 자원 아이콘
}

/** 보물상자 · 저주받은 상자 · 별똥별 조각 그림 (코드로) */
function makeTextures(scene: Phaser.Scene) {
  const chest = (key: string, body: number, dark: number, band: number, gem: number) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x000000, 0.25).fillEllipse(16, 25, 30, 7);
    g.fillStyle(dark, 1).fillRoundedRect(3, 9, 26, 16, 3);
    g.fillStyle(body, 1).fillRoundedRect(4, 10, 24, 14, 3);
    g.fillStyle(dark, 1).fillRoundedRect(3, 3, 26, 9, { tl: 7, tr: 7, bl: 1, br: 1 });
    g.fillStyle(body, 1).fillRoundedRect(4, 4, 24, 7, { tl: 6, tr: 6, bl: 1, br: 1 });
    g.fillStyle(band, 1).fillRect(3, 11, 26, 2).fillRect(8, 4, 3, 20).fillRect(21, 4, 3, 20);
    g.fillStyle(gem, 1).fillCircle(16, 13, 3);
    g.fillStyle(0xffffff, 0.8).fillCircle(15, 12, 1);
    g.generateTexture(key, 32, 28);
    g.destroy();
  };
  chest("chest_gold", 0xc0702a, 0x6a3a14, 0xffd84a, 0xff4a6a);
  chest("chest_mystery", 0x3a7ad0, 0x1a3a6a, 0xffd84a, 0x8dffb0);
  if (!scene.textures.exists("star_shard")) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x000000, 0.25).fillEllipse(16, 27, 24, 6);
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 13 : 5.5;
      pts.push(new Phaser.Math.Vector2(16 + Math.cos(a) * r, 14 + Math.sin(a) * r));
    }
    g.fillStyle(0xffe066, 1).fillPoints(pts, true);
    g.fillStyle(0xfff6c8, 1).fillCircle(14, 12, 3);
    g.lineStyle(1.5, 0xb07a10, 1).strokePoints(pts, true);
    g.generateTexture("star_shard", 32, 30);
    g.destroy();
  }
}

