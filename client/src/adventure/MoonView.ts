import Phaser from "phaser";
import { Room } from "colyseus.js";
import { BOSS_WARN, HATS, isHatId, MOON } from "../../../shared/src/constants";
import { showToast, showWarnAnnounce } from "../ui/hud";
import { isSoftScreen } from "../settings";
import { sfx } from "../audio/sfx";
import { collection } from "../progress/collection";
import type { Effects } from "../scenes/Effects";

const SHOT_TEX = ["proj_star", "proj_zzz", "proj_crescent"];
const SHOT_SCALE = [1.25, 1.5, 1.6];
const DEPTH = 956;

interface ShotView {
  img: Phaser.GameObjects.Image;
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  t0: number;
  life: number;
  outMs: number;
  kind: number;
}

interface BeamView {
  x: number;
  y: number;
  a0: number;
  turn: number;
  startAt: number;
  until: number;
  arms: Phaser.GameObjects.TileSprite[];
  glow: Phaser.GameObjects.Image;
}

export interface MoonEnding {
  team: string[];
  firstAt: number;
  downAt: number;
  days: number;
  gameDay: number;
  hat: string;
  coins: number;
}

/**
 * 25단계: 최종 보스 잠꾸러기 달님 화면.
 * - 탄: 서버가 시작 자리·속도만 보내면 여기서 똑같이 계산 (그림은 모아 두고 다시 씀, 화면 밖은 숨김)
 * - 예고: 별 탄막(달 둘레 빨간 고리 + 방향 가시) · 졸음 방울·초승달(빨간 띠) · 베개·별똥별(빨간 원이 차오름) · 광선(얇은 선 + 회전 방향)
 * - 엔딩: 세상에 아침이 오는 연출 + 팀원 이름 · 걸린 날짜 · 특별 모자
 */
export class MoonView {
  private shots = new Map<number, ShotView>();
  private pool: Phaser.GameObjects.Image[] = [];
  private beams: BeamView[] = [];
  /** 테스트·확인용 */
  stats = { shots: 0, peakShots: 0, casts: {} as Record<string, number>, warns: 0 };
  ending?: MoonEnding;

  constructor(
    private scene: Phaser.Scene,
    private room: Room,
    private effects: Effects,
    private bodyView: () => { attack(x: number, y: number): void } | undefined,
    private shake: (ms: number, k: number) => void,
  ) {
    room.onMessage("moonShots", (e: { s: number[][] }) => {
      const now = this.scene.time.now;
      for (const [id, k, x, y, vx, vy, life, out] of e.s) this.addShot(id, k, x, y, vx, vy, life, out, now);
    });
    room.onMessage("moonShotEnd", (e: { ids: number[] }) => {
      for (const id of e.ids) {
        const s = this.shots.get(id);
        if (!s) continue;
        if (s.img.visible) this.effects.burst(s.img.x, s.img.y, { texture: "spark", tint: [0xfff2b0, 0xffd84a], count: 6, speed: [30, 90], lifespan: 300, scale: [0.9, 0] });
        this.freeShot(id, s);
      }
    });
    room.onMessage("moonCast", (e: CastEvent) => this.onCast(e));
    room.onMessage("moonBlast", (e: { fx: string; radius: number; spots: [number, number][] }) => {
      for (const [x, y] of e.spots) {
        if (e.fx === "pillow") {
          this.effects.ring(x, y, e.radius, 0xffffff, 4);
          this.effects.burst(x, y, { texture: "puff", tint: [0xffffff, 0xf2e8ff], count: 10, speed: [40, 160], lifespan: 600, scale: [1.2, 2] });
          this.effects.burst(x, y, { texture: "spark", tint: [0xc8b8ff, 0xffffff], count: 12, speed: [80, 220], lifespan: 450, scale: [1, 0] });
        } else {
          this.effects.ring(x, y, e.radius, 0xffd84a, 4);
          this.effects.burst(x, y, { texture: "spark", tint: [0xffd84a, 0xff8a2a, 0xfff2b0], count: 18, speed: [80, e.radius * 3], lifespan: 550, scale: [1.5, 0] });
        }
      }
      this.nearShake(e.spots, e.radius, e.fx === "pillow" ? 160 : 220, e.fx === "pillow" ? 0.005 : 0.008);
      sfx.explosion(0.45);
    });
    room.onMessage("moonWake", () => {
      const soft = isSoftScreen();
      sfx.bossRoar(soft ? 0.55 : 1);
      showWarnAnnounce("🌙 잠꾸러기 달님이 깨어났다!", soft ? "체력은 저장돼요 — 몇 주에 걸쳐 조금씩 깎아도 돼요. 바닥의 예고 표시를 보고 피하세요 (근접은 위험!)" : "체력은 저장돼요 — 몇 주에 걸쳐 조금씩 깎아도 돼요. 노랑·보라 예고를 보고 피하세요 (근접은 위험!)");
    });
    room.onMessage("moonSleep", () => {
      this.clearAll();
      showToast("🌙 달님이 다시 잠들었어요 — 깎은 체력은 그대로예요 (아무도 없을 때 아주 천천히만 회복)", 3600);
    });
    room.onMessage("moonPhase", (e: { phase: number; name: string; x: number; y: number; invulnMs: number }) => {
      const soft = isSoftScreen();
      sfx.bossRoar(soft ? 0.6 : 1.2);
      if (!soft) this.shake(600, 0.01);
      const pc = e.phase >= 2 ? BOSS_WARN.volley : 0xffd070;
      this.effects.ring(e.x, e.y, 220, pc, 6);
      this.effects.ring(e.x, e.y, 340, pc, 3, 150);
      const sub = e.phase >= 2 ? "쉬지 않는 별비 (밝은 틈으로 피하세요) · 회전 광선 · 몬스터 소환 · 더 빨라져요!" : "초승달 부메랑 · 별똥별 비 · 별빛 소용돌이가 더해져요!";
      showWarnAnnounce(`🌙 ${e.name}`, sub);
    });
    room.onMessage("moonEnding", (e: MoonEnding) => this.showEnding(e));
  }

  // ───────────────────────── 예고 ─────────────────────────

  private onCast(e: CastEvent) {
    this.stats.casts[e.skill] = (this.stats.casts[e.skill] ?? 0) + 1;
    this.stats.warns++;
    const body = this.bodyView();
    const aim = e.dirs?.[0];
    body?.attack(aim !== undefined ? e.x + Math.cos(aim) * 100 : e.x, aim !== undefined ? e.y + Math.sin(aim) * 100 : e.y + 1);
    const ms = e.warnMs;
    switch (e.skill) {
      case "star": {
        // 달 둘레 보라 고리 + 별이 나갈 방향 노란 가시 (45-2단계: 빨간색 안 씀)
        this.effects.warnRing(e.x, e.y, 70, 120, ms, BOSS_WARN.volley);
        const g = this.scene.add.graphics().setDepth(954);
        g.lineStyle(3, BOSS_WARN.ground, 0.75);
        const n = e.count ?? 16;
        for (let i = 0; i < n; i++) {
          const a = (e.a0 ?? 0) + (i / n) * Math.PI * 2;
          g.lineBetween(e.x + Math.cos(a) * 95, e.y + Math.sin(a) * 95, e.x + Math.cos(a) * 165, e.y + Math.sin(a) * 165);
        }
        this.scene.tweens.add({ targets: g, alpha: { from: 0.4, to: 1 }, duration: 120, yoyo: true, repeat: Math.floor(ms / 240) });
        this.scene.time.delayedCall(ms + 380, () => g.destroy());
        sfx.zap(0.35);
        break;
      }
      case "zzz":
      case "crescent": {
        for (const a of e.dirs ?? []) this.effects.warnLine(e.x, e.y, Math.cos(a), Math.sin(a), e.length ?? 400, e.skill === "zzz" ? 30 : 26, ms);
        sfx.enemyShoot(0.5);
        break;
      }
      case "pillow": {
        for (const [x, y] of e.spots ?? []) {
          this.effects.warnCircle(x, y, e.radius ?? 80, ms);
          this.lob("proj_pillow", e.x, e.y - 60, x, y, ms, 1.8);
        }
        break;
      }
      case "meteor": {
        for (const [x, y] of e.spots ?? []) {
          this.effects.warnCircle(x, y, e.radius ?? 60, ms);
          const m = this.scene.add.image(x + 120, y - 320, "proj_meteor").setDepth(DEPTH).setScale(2).setAlpha(0);
          this.scene.tweens.add({ targets: m, x, y, alpha: 1, delay: ms * 0.45, duration: ms * 0.55, ease: "Quad.In", onComplete: () => m.destroy() });
        }
        sfx.warning(0.6);
        break;
      }
      case "beam":
        this.beamWarn(e);
        break;
      case "summon": {
        for (const [x, y] of e.spots ?? []) this.effects.warnCircle(x, y, e.radius ?? 34, ms, BOSS_WARN.volley);
        break;
      }
      case "lullaby": {
        // 45-2단계 자장가 음표: 날아갈 부채꼴 노란 선 (여러 번 같은 방향으로 → 옆으로 비키기)
        for (const a of e.dirs ?? []) this.effects.warnLine(e.x, e.y, Math.cos(a), Math.sin(a), e.length ?? 500, 22, ms + 240 * ((e.volleys ?? 1) - 1));
        sfx.enemyShoot(0.5);
        break;
      }
      case "spiral": {
        // 45-2단계 별빛 소용돌이: 보라 고리 + 첫 갈래 방향 + 도는 쪽 화살표
        this.effects.warnRing(e.x, e.y, 70, 120, ms, BOSS_WARN.volley);
        const g = this.scene.add.graphics().setDepth(954);
        const arms = e.arms ?? 4;
        const dir = Math.sign(e.turn ?? 1);
        for (let k = 0; k < arms; k++) {
          const a = (e.a0 ?? 0) + (k / arms) * Math.PI * 2;
          g.lineStyle(3, BOSS_WARN.volley, 0.8);
          g.lineBetween(e.x + Math.cos(a) * 90, e.y + Math.sin(a) * 90, e.x + Math.cos(a) * 260, e.y + Math.sin(a) * 260);
          const ax = e.x + Math.cos(a) * 230;
          const ay = e.y + Math.sin(a) * 230;
          const px = -Math.sin(a) * dir;
          const py = Math.cos(a) * dir;
          g.fillStyle(BOSS_WARN.ground, 0.85);
          g.fillTriangle(ax + px * 34, ay + py * 34, ax + px * 10 + Math.cos(a) * 14, ay + py * 10 + Math.sin(a) * 14, ax + px * 10 - Math.cos(a) * 14, ay + py * 10 - Math.sin(a) * 14);
        }
        this.scene.tweens.add({ targets: g, alpha: { from: 0.35, to: 1 }, duration: 120, yoyo: true, repeat: Math.floor(ms / 240) });
        this.scene.time.delayedCall(ms + 200, () => g.destroy());
        sfx.zap(0.35);
        break;
      }
      case "storm": {
        // 45-2단계 쉬지 않는 별비: 보라 고리 (곧 쏨) + 피할 길은 밝은 부채꼴로
        const g = this.scene.add.graphics().setDepth(953);
        const half = e.half ?? 0.6;
        const a0 = e.a0 ?? 0;
        const len = Math.min(420, e.length ?? 420);
        g.lineStyle(4, BOSS_WARN.volley, 0.55);
        g.beginPath();
        g.arc(e.x, e.y, 96, a0 + half, a0 - half + Math.PI * 2, false);
        g.strokePath();
        g.fillStyle(0xf4fff0, 0.16);
        g.slice(e.x, e.y, len, a0 - half, a0 + half, false);
        g.fillPath();
        g.lineStyle(2, 0xf4fff0, 0.6);
        g.lineBetween(e.x + Math.cos(a0 - half) * 96, e.y + Math.sin(a0 - half) * 96, e.x + Math.cos(a0 - half) * len, e.y + Math.sin(a0 - half) * len);
        g.lineBetween(e.x + Math.cos(a0 + half) * 96, e.y + Math.sin(a0 + half) * 96, e.x + Math.cos(a0 + half) * len, e.y + Math.sin(a0 + half) * len);
        this.scene.tweens.add({ targets: g, alpha: { from: 1, to: 0.25 }, duration: ms + 260, onComplete: () => g.destroy() });
        break;
      }
    }
  }

  /** 베개가 포물선으로 날아감 (예고 시간 동안) */
  private lob(tex: string, x1: number, y1: number, x2: number, y2: number, ms: number, scale: number) {
    const img = this.scene.add.image(x1, y1, tex).setDepth(DEPTH).setScale(scale);
    const h = 160 + Math.hypot(x2 - x1, y2 - y1) * 0.25;
    this.scene.tweens.addCounter({
      from: 0, to: 1, duration: ms, ease: "Linear",
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        img.setPosition(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * h).setRotation(t * 6);
      },
      onComplete: () => img.destroy(),
    });
  }

  /** 광선: 얇은 선으로 시작 방향 + 회전 방향 화살표 → 시간이 되면 굵은 달빛 */
  private beamWarn(e: CastEvent) {
    const arms = e.arms ?? 2;
    const len = e.length ?? 600;
    const g = this.scene.add.graphics().setDepth(954);
    for (let k = 0; k < arms; k++) {
      const a = (e.a0 ?? 0) + (k / arms) * Math.PI * 2;
      g.lineStyle(3, BOSS_WARN.ground, 0.85);
      g.lineBetween(e.x, e.y, e.x + Math.cos(a) * len, e.y + Math.sin(a) * len);
      // 도는 쪽을 가리키는 화살표 (끝부분)
      const dir = Math.sign(e.turn ?? 1);
      const ax = e.x + Math.cos(a) * len * 0.8;
      const ay = e.y + Math.sin(a) * len * 0.8;
      const px = -Math.sin(a) * dir;
      const py = Math.cos(a) * dir;
      g.fillStyle(BOSS_WARN.ground, 0.8);
      g.fillTriangle(ax + px * 46, ay + py * 46, ax + px * 14 + Math.cos(a) * 18, ay + py * 14 + Math.sin(a) * 18, ax + px * 14 - Math.cos(a) * 18, ay + py * 14 - Math.sin(a) * 18);
    }
    this.scene.tweens.add({ targets: g, alpha: { from: 0.3, to: 1 }, duration: 110, yoyo: true, repeat: Math.floor(e.warnMs / 220) });
    this.scene.time.delayedCall(e.warnMs, () => g.destroy());
    sfx.warning(0.8);
    const now = this.scene.time.now;
    const beamArms: Phaser.GameObjects.TileSprite[] = [];
    for (let k = 0; k < arms; k++) {
      const t = this.scene.add.tileSprite(e.x, e.y, len, 16, "proj_moonbeam").setOrigin(0, 0.5).setDepth(DEPTH).setVisible(false);
      t.setScale(1, ((e.width ?? 26) + 8) / 16).setBlendMode(Phaser.BlendModes.ADD);
      beamArms.push(t);
    }
    const glow = this.scene.add.image(e.x, e.y, "glow").setTint(0xfff2b0).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(260, 260).setDepth(DEPTH).setVisible(false);
    this.beams.push({ x: e.x, y: e.y, a0: e.a0 ?? 0, turn: e.turn ?? 1, startAt: now + e.warnMs, until: now + e.warnMs + (e.durationMs ?? 4000), arms: beamArms, glow });
  }

  // ───────────────────────── 탄 ─────────────────────────

  private addShot(id: number, kind: number, x: number, y: number, vx: number, vy: number, life: number, outMs: number, now: number) {
    const img = this.pool.pop() ?? this.scene.add.image(0, 0, SHOT_TEX[0]).setDepth(DEPTH);
    img.setTexture(SHOT_TEX[kind] ?? SHOT_TEX[0]).setScale(SHOT_SCALE[kind] ?? 1.2).setPosition(x, y).setVisible(true).setAlpha(1);
    this.shots.set(id, { img, x0: x, y0: y, vx, vy, t0: now, life, outMs, kind });
    this.stats.shots++;
    if (this.shots.size > this.stats.peakShots) this.stats.peakShots = this.shots.size;
  }

  private freeShot(id: number, s: ShotView) {
    s.img.setVisible(false);
    this.pool.push(s.img);
    this.shots.delete(id);
  }

  private clearAll() {
    for (const [id, s] of this.shots) this.freeShot(id, s);
    for (const b of this.beams) this.killBeam(b);
    this.beams = [];
  }

  private killBeam(b: BeamView) {
    for (const a of b.arms) a.destroy();
    b.glow.destroy();
  }

  private nearShake(spots: [number, number][], radius: number, ms: number, k: number) {
    const me = this.room.state.players.get(this.room.sessionId);
    if (me && spots.some(([x, y]) => Math.hypot(me.x - x, me.y - y) < radius + 160)) this.shake(ms, k);
  }

  get activeShots() {
    return this.shots.size;
  }
  get activeBeams() {
    return this.beams.length;
  }

  update(time: number, cam: Phaser.Cameras.Scene2D.Camera) {
    if (this.shots.size > 0) {
      const v = cam.worldView;
      const l = v.x - 40;
      const r = v.right + 40;
      const t = v.y - 40;
      const b = v.bottom + 40;
      for (const [id, s] of this.shots) {
        const el = time - s.t0;
        if (el >= s.life) {
          this.freeShot(id, s);
          continue;
        }
        const tt = (s.outMs && el > s.outMs ? 2 * s.outMs - el : el) / 1000;
        const x = s.x0 + s.vx * tt;
        const y = s.y0 + s.vy * tt;
        const vis = x > l && x < r && y > t && y < b;
        if (s.img.visible !== vis) s.img.setVisible(vis);
        if (!vis) continue; // 화면 밖: 자리 계산만
        s.img.setPosition(x, y);
        if (s.kind === 0) s.img.setRotation(el / 160);
        else if (s.kind === 2) s.img.setRotation(el / 60);
        else s.img.setScale(SHOT_SCALE[1] * (1 + Math.sin(el / 120) * 0.08));
      }
    }
    if (this.beams.length > 0) {
      this.beams = this.beams.filter((bm) => {
        if (time >= bm.until) {
          this.killBeam(bm);
          return false;
        }
        if (time < bm.startAt) return true;
        const a = bm.a0 + bm.turn * ((time - bm.startAt) / 1000);
        bm.arms.forEach((arm, k) => {
          arm.setVisible(true).setRotation(a + (k / bm.arms.length) * Math.PI * 2);
          arm.tilePositionX -= 6;
          arm.setAlpha(0.85 + Math.sin(time / 50) * 0.15);
        });
        bm.glow.setVisible(true).setAlpha(0.6 + Math.sin(time / 80) * 0.2);
        return true;
      });
    }
  }

  // ───────────────────────── 엔딩 ─────────────────────────

  private showEnding(e: MoonEnding) {
    this.ending = e;
    this.clearAll();
    if (isHatId(e.hat)) collection.giftHat(e.hat);
    sfx.victory();
    this.scene.cameras.main.flash(1600, 255, 236, 190);
    document.getElementById("moon-ending")?.remove();
    const el = document.createElement("div");
    el.id = "moon-ending";
    const date = (t: number) => {
      const d = new Date(t);
      return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
    };
    const hat = isHatId(e.hat) ? HATS[e.hat] : undefined;
    const names = e.team.length > 0 ? e.team : ["(이름 없음)"];
    el.innerHTML = `
      <div class="me-sky"></div>
      <div class="me-sun"></div>
      <div class="me-hills"></div>
      <div class="me-card">
        <div class="me-title">🌅 세상에 아침이 왔어요!</div>
        <div class="me-sub">${MOON.name}이 드디어 푹 잠들었어요. 긴 밤이 끝났어요</div>
        <div class="me-team"><b>함께한 모험가</b><div class="me-names"></div></div>
        <div class="me-days">📅 걸린 날짜: <b>${e.days}일</b> (${date(e.firstAt)} → ${date(e.downAt)}) · 세계 ${e.gameDay}일째</div>
        <div class="me-reward">🎁 특별 모자 <b>${hat ? hat.name : ""}</b> <img alt="" src="assets/sprites/hats/${hat?.image ?? "hat_nightcap"}.png"> · 💰 코인 ${e.coins}</div>
        <button type="button" class="me-close">계속 모험하기</button>
      </div>`;
    const list = el.querySelector(".me-names")!;
    for (const n of names) {
      const s = document.createElement("span");
      s.textContent = n; // 이름은 글자로만 (HTML 아님)
      list.append(s);
    }
    el.querySelector(".me-close")!.addEventListener("click", () => el.remove());
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add("on"));
  }
}

interface CastEvent {
  skill: string;
  x: number;
  y: number;
  warnMs: number;
  count?: number;
  a0?: number;
  dirs?: number[];
  length?: number;
  radius?: number;
  spots?: [number, number][];
  turn?: number;
  arms?: number;
  width?: number;
  durationMs?: number;
  /** 45-2단계: 자장가 음표 횟수 · 별비 피할 길 반 너비 (라디안) */
  volleys?: number;
  half?: number;
}
