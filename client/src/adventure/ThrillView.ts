import Phaser from "phaser";
import { getStateCallbacks, Room } from "colyseus.js";
import { AdvGeometry, dangerAt, dangerStars, inLair, mistAt, REGIONS, TILE_SIZE } from "../../../shared/src/constants";
import { showAnnounce, showToast, showWarnAnnounce } from "../ui/hud";
import { isSoftScreen } from "../settings";
import { sfx } from "../audio/sfx";
import type { Effects } from "../scenes/Effects";

const $id = (id: string) => document.getElementById(id);

/**
 * 25단계 모험 모드 스릴 화면:
 * - 안개: 마을에서 멀수록 시야 둘레가 좁고 짙어짐 (화면에 붙은 작은 캔버스 한 장, 값이 바뀔 때만 다시 그림)
 * - 화면 위 위험도 ★~★★★★★
 * - 떨어뜨린 코인 가방 (반짝이는 자루 + 코인 수 · 주인)
 * - 화산 균열 (빨간 예고 → 불기둥) · 매복 · 사냥꾼 알림
 */
export class ThrillView {
  private mistTex?: Phaser.Textures.CanvasTexture;
  private mistImg?: Phaser.GameObjects.Image;
  private mistKey = "";
  private bags = new Map<string, Phaser.GameObjects.Container>();
  private checkAt = 0;
  private stars = 0;
  /** 테스트·확인용: 지금 시야 (칸) · 안개 짙기 */
  mist = { tiles: 0, alpha: 0 };

  constructor(private scene: Phaser.Scene, private room: Room, private geo: AdvGeometry, private effects: Effects) {
    makeBagTexture(scene);
    const $ = getStateCallbacks(room);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    $(room.state).bags?.onAdd((b: any, owner: string) => this.addBag(owner, b));
    $(room.state).bags?.onRemove((_b: unknown, owner: string) => {
      this.bags.get(owner)?.destroy();
      this.bags.delete(owner);
    });
    room.onMessage("bagDropped", (e: { owner: string; v: number; lost: number }) => {
      const mine = e.owner === room.state.players.get(room.sessionId)?.name;
      const lost = e.lost > 0 ? ` (앞에 떨어뜨린 💰${e.lost}개는 사라졌어요)` : "";
      if (e.v > 0) showToast(`💰 ${mine ? "" : `${e.owner}님이 `}쓰러진 자리에 코인 ${e.v}개를 떨어뜨렸어요! 지도에서 💰 를 찾아 다시 주우세요${lost}`, 4200);
      else if (lost) showToast(`💸 다시 쓰러져서 앞에 떨어뜨린 코인 ${e.lost}개가 사라졌어요`, 3600);
    });
    room.onMessage("bagPicked", (e: { owner: string; by: string; v: number; x: number; y: number }) => {
      sfx.cash();
      showToast(`💰 ${e.by}님이 떨어뜨린 코인 ${e.v}개를 되찾았어요!`, 2600);
      this.effects.burst(e.x, e.y, { texture: "spark", tint: [0xffd84a, 0xfff2b0], count: 16, speed: [60, 200], lifespan: 600, scale: [1.2, 0] });
    });
    room.onMessage("fissure", (e: { spots: { x: number; y: number }[]; radius: number; warnMs: number }) => {
      for (const s of e.spots) this.fissure(s.x, s.y, e.radius, e.warnMs);
    });
    room.onMessage("ambush", (e: { x: number; y: number; n: number }) => {
      if (isSoftScreen()) sfx.ding();
      else sfx.warning();
      const t = this.scene.add.text(e.x, e.y - 50, isSoftScreen() ? "❕" : "❗", { fontSize: "34px" }).setOrigin(0.5).setDepth(958);
      this.scene.tweens.add({ targets: t, y: e.y - 80, alpha: 0, duration: 900, onComplete: () => t.destroy() });
      showToast(`🌿 풀숲 매복이다! 몬스터 ${e.n}마리가 튀어나왔어요`, 2200);
    });
    room.onMessage("hunterSpawn", (e: { region: number }) => {
      sfx.bossRoar(isSoftScreen() ? 0.4 : 0.7);
      const reg = REGIONS[e.region];
      showWarnAnnounce("🎯 사냥꾼이 쫓아온다!", `${reg ? reg.name : ""}의 사냥꾼이 냄새를 맡았어요 · 마을까지 끝까지 쫓아와요 (안전 구역에 들어가면 포기)`);
    });
    room.onMessage("hunterGone", () => showToast("🎯 사냥꾼이 쫓기를 포기하고 돌아갔어요", 2400));
    room.onMessage("hunterDown", (e: { region: number; by: string; coins: number; xp: number; points?: number }) => {
      sfx.victory();
      showAnnounce("🎯 사냥꾼 처치!", `${e.by ? `${e.by}님이 ` : ""}${REGIONS[e.region]?.name ?? ""}의 사냥꾼을 쓰러뜨렸어요 · 코인 +${e.coins} · 모두 경험치 +${e.xp}${e.points ? ` · 🦋 환생 포인트 +${e.points}` : ""}`);
    });
  }

  private addBag(owner: string, b: { x: number; y: number; v: number }) {
    this.bags.get(owner)?.destroy();
    const glow = this.scene.add.image(0, -6, "glow").setTint(0xffd84a).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(64, 64).setAlpha(0.5);
    const bag = this.scene.add.image(0, 0, "lost_bag").setOrigin(0.5, 1);
    const label = this.scene.add
      .text(0, -34, `💰 ${b.v} · ${owner}`, { fontSize: "11px", fontStyle: "bold", color: "#ffe066", stroke: "#000000", strokeThickness: 3 })
      .setOrigin(0.5, 1);
    const c = this.scene.add.container(b.x, b.y, [glow, bag, label]).setDepth(10 + b.y / 10000);
    this.scene.tweens.add({ targets: glow, alpha: { from: 0.25, to: 0.7 }, duration: 600, yoyo: true, repeat: -1 });
    this.scene.tweens.add({ targets: bag, y: -4, duration: 700, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    this.bags.set(owner, c);
  }

  /** 화산 균열: 갈라지는 빨간 금 + 차오르는 원 → 불기둥 */
  private fissure(x: number, y: number, r: number, ms: number) {
    if (!this.effects.inView(x, y, 200)) return;
    this.effects.warnCircle(x, y, r, ms, 0xff4a1a);
    const g = this.scene.add.graphics().setDepth(954);
    const cracks: number[][] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.random() * 0.6;
      const pts = [0, 0];
      let px = 0;
      let py = 0;
      for (let k = 1; k <= 3; k++) {
        const d = (r * k) / 3;
        px = Math.cos(a + (Math.random() - 0.5) * 0.5) * d;
        py = Math.sin(a + (Math.random() - 0.5) * 0.5) * d;
        pts.push(px, py);
      }
      cracks.push(pts);
    }
    const draw = (t: number) => {
      g.clear();
      g.lineStyle(3, 0x3a1006, 0.9);
      for (const c of cracks) {
        g.beginPath();
        g.moveTo(x, y);
        const n = Math.max(1, Math.ceil((c.length / 2 - 1) * t));
        for (let k = 1; k <= n; k++) g.lineTo(x + c[k * 2], y + c[k * 2 + 1]);
        g.strokePath();
      }
      g.lineStyle(1.5, 0xff8a2a, 0.5 + 0.5 * t);
      for (const c of cracks) {
        g.beginPath();
        g.moveTo(x, y);
        const n = Math.max(1, Math.ceil((c.length / 2 - 1) * t));
        for (let k = 1; k <= n; k++) g.lineTo(x + c[k * 2], y + c[k * 2 + 1]);
        g.strokePath();
      }
    };
    const tw = this.scene.tweens.addCounter({ from: 0, to: 1, duration: ms, onUpdate: (c) => draw(c.getValue() ?? 1) });
    this.scene.time.delayedCall(ms, () => {
      tw.stop();
      g.destroy();
      sfx.explosion(0.5);
      this.effects.burst(x, y, { texture: "spark", tint: [0xff6a2a, 0xffc21a, 0xff3b30], count: 22, speed: [80, 260], lifespan: 520, scale: [1.6, 0], angle: [230, 310] });
      this.effects.burst(x, y, { texture: "puff", tint: [0x5a4040, 0x8a6a5a], count: 6, speed: [20, 70], lifespan: 800, scale: [1.2, 0.2] });
      const pillar = this.scene.add.ellipse(x, y, r * 2, r * 0.9, 0xff6a2a, 0.55).setDepth(955).setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({ targets: pillar, scaleX: 1.3, scaleY: 1.3, alpha: 0, duration: 420, onComplete: () => pillar.destroy() });
    });
  }

  update(time: number, cam: Phaser.Cameras.Scene2D.Camera, me: { x: number; y: number } | undefined) {
    if (!me || time < this.checkAt) return;
    this.checkAt = time + 200;
    const danger = dangerAt(this.geo, me.x, me.y);
    // 위험도 ★
    const st = dangerStars(danger);
    const badge = $id("danger-badge");
    if (badge && st !== this.stars) {
      this.stars = st;
      badge.hidden = false;
      badge.className = `danger-${st}`;
      badge.innerHTML = `위험도 <b>${"★".repeat(st)}</b><span class="off">${"★".repeat(5 - st)}</span>`;
    }
    // 안개 (시야 반지름 · 짙기가 조금 이상 바뀔 때만 다시 그림)
    let m = mistAt(danger, String(this.room.state.difficulty ?? "normal"));
    // 25단계: 달님 둥지 빈 터는 달빛이 밝혀 줌 (보스·예고가 안개에 가리지 않게)
    if (inLair(this.geo, me.x, me.y, 4)) m = { tiles: Math.max(m.tiles, 15), alpha: Math.min(m.alpha, 0.45) };
    this.mist = m;
    const radius = m.tiles * TILE_SIZE * cam.zoom;
    const key = `${cam.width}x${cam.height}:${Math.round(radius / 8)}:${Math.round(m.alpha * 20)}`;
    if (key === this.mistKey) return;
    this.mistKey = key;
    this.drawMist(cam.width, cam.height, radius, m.alpha);
  }

  private drawMist(w: number, h: number, radius: number, alpha: number) {
    if (alpha < 0.02) {
      this.mistImg?.setVisible(false);
      return;
    }
    // 화면의 1/4 크기로 그려서 늘림 (가장자리가 부드럽고 가벼움)
    const q = 4;
    const cw = Math.ceil(w / q);
    const ch = Math.ceil(h / q);
    if (!this.mistTex || this.mistTex.width !== cw || this.mistTex.height !== ch) {
      this.mistImg?.destroy();
      if (this.scene.textures.exists("adv_mist")) this.scene.textures.remove("adv_mist");
      this.mistTex = this.scene.textures.createCanvas("adv_mist", cw, ch)!;
      this.mistTex.setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.mistImg = this.scene.add.image(0, 0, "adv_mist").setOrigin(0).setScrollFactor(0).setDepth(906);
    }
    const ctx = this.mistTex.getContext();
    ctx.clearRect(0, 0, cw, ch);
    const r = radius / q;
    const grad = ctx.createRadialGradient(cw / 2, ch / 2, r * 0.55, cw / 2, ch / 2, r * 1.08);
    grad.addColorStop(0, "rgba(28,32,44,0)");
    grad.addColorStop(0.55, `rgba(28,32,44,${(alpha * 0.55).toFixed(3)})`);
    grad.addColorStop(1, `rgba(22,26,36,${alpha.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);
    this.mistTex.refresh();
    this.mistImg!.setVisible(true).setDisplaySize(cw * q, ch * q);
  }

  /** 테스트·확인용 */
  get bagCount() {
    return this.bags.size;
  }

  destroy() {
    this.bags.forEach((b) => b.destroy());
    this.mistImg?.destroy();
  }
}

/** 코인 자루 그림 (코드로) */
function makeBagTexture(scene: Phaser.Scene) {
  if (scene.textures.exists("lost_bag")) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x5a3a1a, 1);
  g.fillEllipse(14, 21, 24, 18);
  g.fillStyle(0xb07a3a, 1);
  g.fillEllipse(14, 20, 21, 15);
  g.fillStyle(0x8a5a2a, 1);
  g.fillRect(9, 7, 10, 6);
  g.fillStyle(0xd8a050, 1);
  g.fillTriangle(6, 6, 14, 10, 22, 6);
  g.fillStyle(0xffd84a, 1);
  g.fillCircle(14, 21, 5);
  g.fillStyle(0xfff2b0, 1);
  g.fillCircle(13, 20, 2);
  g.generateTexture("lost_bag", 28, 30);
  g.destroy();
}

/** 늪 진흙 칸 그림 (코드로) */
export function makeBogTexture(scene: Phaser.Scene) {
  if (scene.textures.exists("adv_bog")) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x3d4a2a, 0.85);
  g.fillRoundedRect(1, 1, 30, 30, 9);
  g.fillStyle(0x56603a, 0.9);
  g.fillEllipse(12, 13, 16, 10);
  g.fillStyle(0x6f7a48, 0.8);
  g.fillCircle(22, 21, 3);
  g.fillCircle(8, 23, 2);
  g.lineStyle(1, 0x9aa870, 0.7);
  g.strokeCircle(22, 21, 3);
  g.generateTexture("adv_bog", 32, 32);
  g.destroy();
}

