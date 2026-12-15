import { screenFlash } from "../settings";
import Phaser from "phaser";
import { Room } from "colyseus.js";
import { GEAR_BASE_DEFS, GearBase, GearItem, RARITY_KEYS, RESOURCE_TYPES, RARITY_NAMES, RARITY_TINTS, REBUILD, RIVALS, LEGEND } from "../../../shared/src/constants";
import { showAnnounce, showToast } from "../ui/hud";
import { sfx } from "../audio/sfx";

/**
 * 27단계: 떨어진 장비 (내 것만 보임 — 서버가 나에게만 알려 줌)
 * - 등급 색 가방 drop_<등급> 이 통통 튐 · 영웅은 빛 반짝, 전설은 빛기둥 + 효과음
 * - 주우면 가방이 나에게 날아옴 + "🎁 <이름>" 알림 (등급 색)
 * - 전설 효과 (천둥 · 불길) 그림, AI 마을 재건 알림
 */
export class GearDropView {
  private drops = new Map<string, { c: Phaser.GameObjects.Container; r: number; pillar?: Phaser.GameObjects.Image }>();

  constructor(private scene: Phaser.Scene, private room: Room) {
    room.onMessage("gearDrop", (e: { id: string; x: number; y: number; r: number; b: GearBase; quiet?: boolean }) => this.add(e));
    room.onMessage("gearGone", (e: { id: string; picked?: boolean }) => this.remove(e.id, !!e.picked));
    room.onMessage("gearGot", (e: { item: GearItem; name: string }) => {
      const r = e.item.r;
      if (r >= 4) sfx.victory();
      else if (r >= 2) sfx.powerUp();
      else sfx.coin();
      showToast(`${["⚪", "🟢", "🔵", "🟣", "🟠"][r]} ${e.name} 을(를) 주웠어요 · Tab → 장비`, r >= 3 ? 3200 : 2200);
    });
    room.onMessage("gearDone", (e: { op: string; name: string; coins?: number; res?: Record<string, number> }) => {
      if (e.op === "sell") {
        sfx.cash();
        showToast(`🪙 ${e.name} 을(를) ${e.coins} 코인에 팔았어요`, 2200);
      } else {
        sfx.anvil();
        const got = Object.entries(e.res ?? {}).map(([k, n]) => `${RESOURCE_TYPES[k as keyof typeof RESOURCE_TYPES]?.icon ?? ""}${n}`).join(" · ");
        showToast(`🔧 ${e.name} 분해 → 재료 ${got || "(창고가 가득)"}`, 2400);
      }
    });
    room.onMessage("gearFx", (e: { kind: string; x: number; y: number; pts?: [number, number][]; ms?: number }) => {
      if (e.kind === "thunder") this.thunder(e.x, e.y, e.pts ?? []);
      else if (e.kind === "flame") this.flame(e.x, e.y, e.ms ?? LEGEND.flame.lifeMs);
    });
    room.onMessage("rivalRebuild", (e: { key: string; soon: boolean; mult: number }) => {
      const def = RIVALS[e.key as keyof typeof RIVALS];
      if (!def) return;
      if (e.soon) {
        showToast(`🏗️ ${def.icon} ${def.name}이(가) 내일 아침 재건해요 (×${e.mult})`, 4200);
        return;
      }
      sfx.warning();
      showAnnounce(`🏗️ ${def.icon} ${def.name} 재건!`, `항복했던 마을이 ×${e.mult} 로 더 강해져 다시 기지를 세웠어요 — 안전 구역이 사라졌어요. 다시 정복하면 더 좋은 장비! (${REBUILD.days}일마다)`);
    });
  }

  private add(e: { id: string; x: number; y: number; r: number; b: GearBase; quiet?: boolean }) {
    if (this.drops.has(e.id)) return;
    const s = this.scene;
    const key = `drop_${RARITY_KEYS[e.r] ?? "common"}`;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const glow = s.add.image(0, 2, "glow").setTint(RARITY_TINTS[e.r]).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(44, 26).setAlpha(e.r >= 2 ? 0.75 : 0.4);
    parts.push(glow);
    const bag = s.add.image(0, 0, key).setScale(1.6);
    parts.push(bag);
    const c = s.add.container(e.x, e.y, parts).setDepth(9 + e.y / 10000);
    let pillar: Phaser.GameObjects.Image | undefined;
    if (e.r >= 4) {
      // 전설: 하늘로 솟는 주황 빛기둥
      pillar = s.add.image(e.x, e.y, "glow").setOrigin(0.5, 1).setTint(RARITY_TINTS[4]).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(26, 260).setAlpha(0.85).setDepth(950);
      s.tweens.add({ targets: pillar, alpha: { from: 0.45, to: 0.9 }, scaleX: { from: pillar.scaleX * 0.8, to: pillar.scaleX * 1.2 }, duration: 700, yoyo: true, repeat: -1 });
      if (!e.quiet) {
        sfx.victory();
        screenFlash(s.cameras.main, 200, 255, 160, 60);
        showAnnounce("🌟 전설 장비가 떨어졌어요!", `${RARITY_NAMES[4]} ${GEAR_BASE_DEFS[e.b]?.name ?? "장비"} — 주황 빛기둥을 찾아 주우세요 (나만 보여요)`);
      }
    } else if (e.r === 3 && !e.quiet) sfx.powerUp();
    // 떨어지는 모습 + 통통
    if (!e.quiet) {
      c.y -= 30;
      s.tweens.add({ targets: c, y: e.y, duration: 380, ease: "Bounce.easeOut" });
    }
    s.tweens.add({ targets: bag, y: -4, duration: 650, yoyo: true, repeat: -1, ease: "Sine.easeInOut", delay: 400 });
    if (e.r >= 2) s.tweens.add({ targets: glow, alpha: { from: 0.35, to: 0.85 }, duration: 800, yoyo: true, repeat: -1 });
    this.drops.set(e.id, { c, r: e.r, pillar });
  }

  private remove(id: string, picked: boolean) {
    const d = this.drops.get(id);
    if (!d) return;
    this.drops.delete(id);
    d.pillar?.destroy();
    const me = this.room.state.players.get(this.room.sessionId);
    if (picked && me) {
      this.scene.tweens.add({ targets: d.c, x: me.x, y: me.y - 10, scale: 0.3, alpha: 0.2, duration: 220, onComplete: () => d.c.destroy() });
    } else d.c.destroy();
  }

  /** 테스트·확인용: 지금 보이는 떨어진 장비 */
  count() {
    return this.drops.size;
  }

  private thunder(x: number, y: number, pts: [number, number][]) {
    const g = this.scene.add.graphics().setDepth(957).setBlendMode(Phaser.BlendModes.ADD);
    for (const [tx, ty] of pts) {
      g.lineStyle(3, 0xbfe6ff, 1);
      g.beginPath();
      g.moveTo(x, y - 10);
      const n = 5;
      for (let i = 1; i <= n; i++) {
        const f = i / n;
        const jx = i === n ? 0 : (Math.random() - 0.5) * 18;
        const jy = i === n ? 0 : (Math.random() - 0.5) * 18;
        g.lineTo(x + (tx - x) * f + jx, y - 10 + (ty - y) * f + jy);
      }
      g.strokePath();
    }
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
    if (pts.length > 0) sfx.zap(0.5);
  }

  private flame(x: number, y: number, ms: number) {
    const f = this.scene.add.image(x, y, "glow").setTint(0xff7a28).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(LEGEND.flame.radius * 2, LEGEND.flame.radius * 1.4).setDepth(8 + y / 10000).setAlpha(0.9);
    this.scene.tweens.add({ targets: f, scaleY: f.scaleY * 1.25, duration: 180, yoyo: true, repeat: Math.max(1, Math.floor(ms / 360)) });
    this.scene.tweens.add({ targets: f, alpha: 0, delay: ms - 400, duration: 400, onComplete: () => f.destroy() });
  }
}
