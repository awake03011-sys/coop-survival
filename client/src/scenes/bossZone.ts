import Phaser from "phaser";
import { BOSS_ZONE } from "../../../shared/src/constants";

/**
 * 39-3단계: 보스 구역 경계 — 땅에 연한 보라 점선 + 금색 점 (빨간색 아님).
 * 한 번 그려 두고 움직이지 않음 (매 프레임 다시 그리지 않음).
 */
export function drawBossZone(scene: Phaser.Scene, x: number, y: number, r: number, depth = 1.6): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(depth);
  const dashes = Math.max(24, Math.round((Math.PI * 2 * r) / 46));
  const step = (Math.PI * 2) / dashes;
  g.lineStyle(4, BOSS_ZONE.color, 0.42);
  for (let i = 0; i < dashes; i++) {
    const a0 = i * step;
    g.beginPath();
    g.arc(x, y, r, a0, a0 + step * 0.55);
    g.strokePath();
  }
  g.fillStyle(BOSS_ZONE.accent, 0.55);
  for (let i = 0; i < dashes; i += 2) {
    const a = i * step + step * 0.775;
    g.fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, 3);
  }
  g.fillStyle(BOSS_ZONE.color, 0.035);
  g.fillCircle(x, y, r);
  return g;
}
