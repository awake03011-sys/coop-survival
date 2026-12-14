import Phaser from "phaser";
import { getStateCallbacks, Room } from "colyseus.js";
import { showToast } from "../ui/hud";
import { sfx } from "../audio/sfx";
import type { Effects } from "../scenes/Effects";

interface PortalPair {
  objs: Phaser.GameObjects.GameObject[];
}

/**
 * 26단계: 포탈 두루마리 — 연 자리에 파란 포탈, 마을에 주황 포탈 (빙글빙글 + 빛 + 이름표).
 * 들어가면 서버가 반대쪽으로 옮겨 줌 (동료도 같이). 연 사람이 마을에서 돌아가면 닫힘.
 */
export class PortalView {
  private pairs = new Map<string, PortalPair>();

  constructor(private scene: Phaser.Scene, room: Room, private effects: Effects) {
    const $ = getStateCallbacks(room);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    $(room.state).portals?.onAdd((p: any, owner: string) => this.add(owner, p));
    $(room.state).portals?.onRemove((_p: unknown, owner: string) => this.remove(owner));
    room.onMessage("portalOpened", (e: { owner: string; name: string; bx: number; by: number }) => {
      sfx.skill(0.8);
      this.effects.ring(e.bx, e.by - 24, 60, 0x6ab8ff, 4);
      const mine = e.owner === room.sessionId;
      showToast(mine ? "🌀 포탈이 열렸어요! 파란 포탈로 들어가면 마을의 주황 포탈로 · 마을에서 다시 들어가면 이 자리로 돌아와요" : `🌀 ${e.name}님이 포탈을 열었어요 — 마을의 주황 포탈로 같이 갈 수 있어요`, 4200);
    });
    room.onMessage("portalClosed", (e: { name: string; bx: number; by: number; ox: number; oy: number }) => {
      this.effects.ring(e.bx, e.by - 24, 50, 0x6ab8ff, 3);
      this.effects.ring(e.ox, e.oy - 24, 50, 0xffa040, 3);
      showToast(`🌀 ${e.name}님의 포탈이 닫혔어요`, 2200);
    });
    room.onMessage("portalUsed", (e: { toVillage: boolean; owner: string }) => {
      showToast(e.toVillage ? `🏡 포탈로 마을에 왔어요 — 주황 포탈로 다시 돌아갈 수 있어요` : `🌀 포탈로 ${e.owner}님이 연 자리로 돌아왔어요`, 2400);
    });
  }

  private add(owner: string, p: { name: string; bx: number; by: number; ox: number; oy: number }) {
    this.remove(owner);
    const objs: Phaser.GameObjects.GameObject[] = [];
    const one = (x: number, y: number, tex: string, color: number, label: string) => {
      const glow = this.scene.add.image(x, y - 26, "glow").setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(110, 110).setAlpha(0.45).setDepth(10 + y / 10000);
      const spr = this.scene.add.sprite(x, y + 6, tex, 0).setOrigin(0.5, 1).setScale(1.25).setDepth(10 + y / 10000 + 0.00001);
      if (this.scene.anims.exists(`${tex}_spin`)) spr.anims.play(`${tex}_spin`);
      const t = this.scene.add
        .text(x, y - 80, label, { fontSize: "11px", fontStyle: "bold", color: "#ffffff", stroke: "#000000", strokeThickness: 3 })
        .setOrigin(0.5, 1)
        .setDepth(958);
      this.scene.tweens.add({ targets: glow, alpha: { from: 0.25, to: 0.6 }, duration: 700, yoyo: true, repeat: -1 });
      spr.setScale(0.2);
      this.scene.tweens.add({ targets: spr, scale: 1.25, duration: 380, ease: "Back.Out" });
      objs.push(glow, spr, t);
    };
    one(p.bx, p.by, "portal_blue", 0x6ab8ff, `🌀 ${p.name}의 포탈 → 마을`);
    one(p.ox, p.oy, "portal_orange", 0xffa040, `🌀 ${p.name}의 포탈 → 돌아가기`);
    this.pairs.set(owner, { objs });
  }

  private remove(owner: string) {
    const pr = this.pairs.get(owner);
    if (!pr) return;
    for (const o of pr.objs) o.destroy();
    this.pairs.delete(owner);
  }

  /** 테스트·확인용 */
  get count() {
    return this.pairs.size;
  }
}
