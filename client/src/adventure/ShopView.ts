import Phaser from "phaser";
import { getStateCallbacks, Room } from "colyseus.js";
import { SHOP } from "../../../shared/src/constants";
import type { CoinPickEvent } from "../../../shared/src/messages";
import { sfx } from "../audio/sfx";
import type { BuildingView } from "../scenes/BuildingView";

const $id = (id: string) => document.getElementById(id)!;
/** 알파카 상인 크기 (그림 56px → 사람과 비슷하게) / 이름표 높이 */
const MERCHANT_SCALE = 0.72;
const LABEL_DY = 40;

interface Merchant {
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  shadow: Phaser.GameObjects.Ellipse;
  /** 상점 앞 어슬렁거리는 기준점 */
  homeX: number;
  homeY: number;
  targetX: number;
  targetY: number;
  /** 이 시각까지 멈춰 있음 */
  restUntil: number;
  /** 인사 중 / 지금 가까이 있는 사람에게 이미 인사함 */
  waving: boolean;
  greeted: boolean;
  ready: boolean;
}

/**
 * 18단계 모험 모드: 상점 · 별사탕 코인 화면
 * - 상점이 완성되면 알파카 상인이 상점 앞을 어슬렁거리고, 가까이 가면 손 흔들어 인사 (화면에서만, 서버 동기화 없음)
 * - 땅에 떨어진 코인 (회전), 주우면 내 쪽으로 날아오며 짤랑
 * - HUD 코인 수 (팀 공용)
 */
export class ShopView {
  private merchants = new Map<string, Merchant>();
  private shops = new Map<string, BuildingView>();
  private drops = new Map<string, Phaser.GameObjects.Sprite>();
  private coinCount = $id("coin-count");
  private shown = 0;

  constructor(
    private scene: Phaser.Scene,
    private room: Room,
    /** 내 캐릭터 위치 (화면 표시 위치) */
    private me: () => { x: number; y: number } | undefined,
    private float: (x: number, y: number, text: string, mine: boolean, color?: string) => void,
  ) {
    const $ = getStateCallbacks(room);
    $id("coin-badge").hidden = false;
    $(room.state).listen("coins", (v: number) => this.setCoins(v));
    $(room.state).drops.onAdd((d: any, id: string) => {
      const s = scene.add.sprite(d.x, d.y, "coin16").setDepth(4 + d.y / 100000).setScale(1.25);
      if (scene.anims.exists("coin_spin")) s.play({ key: "coin_spin", startFrame: Math.floor(Math.random() * 4) });
      // 톡 튀어나와서 살짝 둥실
      s.setScale(0.3);
      scene.tweens.add({ targets: s, scale: 1.25, y: d.y - 6, duration: 220, ease: "Back.Out", yoyo: false, onComplete: () => {
        if (s.active) scene.tweens.add({ targets: s, y: d.y - 2, duration: 600, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      } });
      if (d.v >= 3) s.setTint(0xffe9a0);
      this.drops.set(id, s);
    });
    $(room.state).drops.onRemove((_d: any, id: string) => {
      const s = this.drops.get(id);
      this.drops.delete(id);
      if (s && !s.getData("flying")) s.destroy();
    });
    room.onMessage("coinPick", (e: CoinPickEvent) => this.onPick(e));
    // 농작물 수확 (떠오르는 글자는 서버가 보냄)
    room.onMessage("cropHarvest", (e: { by: string }) => {
      if (e.by === room.sessionId) sfx.buildDone();
    });
  }

  private setCoins(v: number) {
    const before = this.shown;
    this.shown = v;
    this.coinCount.textContent = String(v);
    if (v > before && before >= 0) {
      const badge = $id("coin-badge");
      badge.classList.remove("bump");
      void badge.offsetWidth;
      badge.classList.add("bump");
    }
  }

  private onPick(e: CoinPickEvent) {
    const s = this.drops.get(e.id);
    const mine = e.by === this.room.sessionId;
    const target = this.room.state.players.get(e.by);
    if (s) {
      s.setData("flying", true);
      this.scene.tweens.killTweensOf(s);
      const to = mine ? this.me() : target ? { x: target.x, y: target.y } : undefined;
      this.scene.tweens.add({
        targets: s,
        x: to?.x ?? s.x,
        y: (to?.y ?? s.y) - 16,
        scale: 0.6,
        alpha: 0.2,
        duration: 220,
        ease: "Cubic.In",
        onComplete: () => s.destroy(),
      });
    }
    this.float(e.x, e.y - 18, `+${e.v} 코인`, mine, "#ffe066");
    if (mine) sfx.coin();
  }

  // ── 상점 · 알파카 상인 ──

  addShop(id: string, view: BuildingView) {
    this.shops.set(id, view);
    const homeX = view.cx;
    const homeY = view.cy + 52;
    const shadow = this.scene.add.ellipse(homeX, homeY + 9, 24, 7, 0x000000, 0.25).setDepth(9);
    const sprite = this.scene.add.sprite(homeX, homeY, "merchant_walk", 0).setOrigin(0.5, 0.82).setScale(MERCHANT_SCALE).setDepth(10 + homeY / 10000);
    const label = this.scene.add
      .text(homeX, homeY - LABEL_DY, "알파카 상인", { fontSize: "11px", color: "#fff6d8", stroke: "#3a2a10", strokeThickness: 3, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(10 + (homeY + 11) / 10000);
    sprite.on("animationcomplete", (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "merchant_wave") return;
      const m = this.merchants.get(id);
      if (m) m.waving = false;
    });
    this.merchants.set(id, { sprite, label, shadow, homeX, homeY, targetX: homeX, targetY: homeY, restUntil: 0, waving: false, greeted: false, ready: false });
    this.setShopReady(id, false);
  }

  /** 다 지어져야 상인이 와요 */
  setShopReady(id: string, ready: boolean) {
    const m = this.merchants.get(id);
    if (!m) return;
    if (ready && !m.ready) {
      // 반짝 등장
      m.sprite.setAlpha(0);
      this.scene.tweens.add({ targets: [m.sprite, m.label, m.shadow], alpha: { from: 0, to: 1 }, duration: 400 });
    }
    m.ready = ready;
    m.sprite.setVisible(ready);
    m.label.setVisible(ready);
    m.shadow.setVisible(ready);
  }

  removeShop(id: string) {
    this.shops.delete(id);
    const m = this.merchants.get(id);
    if (!m) return;
    m.sprite.destroy();
    m.label.destroy();
    m.shadow.destroy();
    this.merchants.delete(id);
  }

  /** 상점 창을 열 수 있는 완성된 상점 (내 위치 기준) */
  /** 30단계: 가까운 상점 건물 id (없으면 "") */
  shopIdNear(pos: { x: number; y: number }): string {
    for (const [id, v] of this.shops) {
      if (Math.hypot(pos.x - v.cx, pos.y - v.cy) <= SHOP.range) return id;
    }
    return "";
  }

  shopNear(pos: { x: number; y: number }): boolean {
    for (const [id, v] of this.shops) {
      if (!this.merchants.get(id)?.ready) continue;
      if (Math.hypot(pos.x - v.cx, pos.y - v.cy) <= SHOP.range) return true;
    }
    return false;
  }

  /** 상인 위치 (테스트·연출) */
  merchantInfo() {
    return [...this.merchants.values()].map((m) => ({ x: m.sprite.x, y: m.sprite.y, ready: m.ready, waving: m.waving, anim: m.sprite.anims.currentAnim?.key ?? "" }));
  }

  update(time: number, delta: number) {
    const me = this.me();
    const dt = delta / 1000;
    for (const m of this.merchants.values()) {
      if (!m.ready) continue;
      const near = !!me && Math.hypot(me.x - m.sprite.x, me.y - m.sprite.y) <= SHOP.greetDist;
      if (near && !m.greeted) {
        // 가까이 오면 그 사람 쪽을 보고 손 흔들기 (그림은 왼쪽을 봄)
        m.greeted = true;
        m.waving = true;
        m.sprite.setFlipX(me!.x > m.sprite.x);
        m.sprite.play("merchant_wave");
        m.restUntil = time + 1800;
        m.targetX = m.sprite.x;
        m.targetY = m.sprite.y;
        this.scene.tweens.add({ targets: m.label, y: m.label.y - 4, duration: 120, yoyo: true });
      } else if (!near && me && Math.hypot(me.x - m.sprite.x, me.y - m.sprite.y) > SHOP.greetDist + 60) {
        m.greeted = false;
      }
      if (m.waving) continue;
      if (near) {
        // 손님 앞에서는 가만히 손님을 봄
        if (m.sprite.anims.currentAnim?.key !== "merchant_idle") m.sprite.play("merchant_idle");
        m.sprite.setFlipX(me!.x > m.sprite.x);
        continue;
      }
      const dx = m.targetX - m.sprite.x;
      const dy = m.targetY - m.sprite.y;
      const d = Math.hypot(dx, dy);
      if (d < 2) {
        if (m.sprite.anims.currentAnim?.key !== "merchant_idle") m.sprite.play("merchant_idle");
        if (time >= m.restUntil) {
          // 상점 앞을 이리저리 (좌우 ±60, 앞뒤 ±14)
          m.targetX = m.homeX + (Math.random() * 2 - 1) * 60;
          m.targetY = m.homeY + (Math.random() * 2 - 1) * 14;
          m.restUntil = time + 1200 + Math.random() * 2200;
        }
      } else {
        const step = Math.min(d, 34 * dt);
        m.sprite.x += (dx / d) * step;
        m.sprite.y += (dy / d) * step;
        m.sprite.setFlipX(dx > 0);
        if (m.sprite.anims.currentAnim?.key !== "merchant_walk") m.sprite.play("merchant_walk");
      }
      m.sprite.setDepth(10 + (m.sprite.y + 10) / 10000);
      m.label.setDepth(m.sprite.depth + 0.0005);
      m.label.setPosition(m.sprite.x, m.sprite.y - LABEL_DY);
      m.shadow.setPosition(m.sprite.x, m.sprite.y + 9);
    }
  }
}
