import Phaser from "phaser";
import { ATTACK_REACH, PLAYER_RADIUS, classOf } from "../../../shared/src/constants";
import { getSettings, isSoftScreen } from "../settings";

/**
 * 70단계: 내 캐릭터의 공격 사거리 — 연한 하늘색 반투명 원 (설정에서 켜기/끄기, 기본 켜짐).
 * 빔·활은 그 사거리 (활은 능력 "매의 눈" 포함), 근접은 몸 반지름 + 손 닿는 거리 + 보통 몬스터 반지름.
 * 숨은 화가처럼 공격이 없는 직업은 원 없음. 빨강·깜빡임 없음 (부드러운 화면이면 더 연하게).
 */
export const RANGE_RING = { meleeMonsterR: 14, color: 0xbfe6ff, fill: 0.06, line: 0.32, softFill: 0.04, softLine: 0.22 };

export function attackRangeOf(cls: string, bowRange = 0): number {
  const c = classOf(cls);
  if (c.noAttack) return 0;
  if (c.beam) return c.beam.range;
  if (c.bow) return Math.round(c.bow.range * (1 + bowRange));
  return PLAYER_RADIUS + ATTACK_REACH + RANGE_RING.meleeMonsterR;
}

export class RangeRing {
  private g: Phaser.GameObjects.Graphics;
  private drawn = { r: -1, soft: false };
  /** 테스트용: 지금 반지름 (안 보이면 0) */
  radius = 0;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(2);
  }

  update(x: number, y: number, cls: string, bowRange: number, hidden: boolean) {
    const r = getSettings().showRange && !hidden ? attackRangeOf(cls, bowRange) : 0;
    this.radius = r;
    this.g.setVisible(r > 0);
    if (r <= 0) return;
    const soft = isSoftScreen();
    if (r !== this.drawn.r || soft !== this.drawn.soft) {
      this.drawn = { r, soft };
      this.g.clear();
      this.g.fillStyle(RANGE_RING.color, soft ? RANGE_RING.softFill : RANGE_RING.fill);
      this.g.fillCircle(0, 0, r);
      this.g.lineStyle(1.5, RANGE_RING.color, soft ? RANGE_RING.softLine : RANGE_RING.line);
      this.g.strokeCircle(0, 0, r);
    }
    this.g.setPosition(x, y);
  }

  destroy() {
    this.g.destroy();
  }
}
