// 56단계: 히든 보스 "별빛 용" 임시 그림 — 코드로 그린 실루엣.
// 나중에 그림 파일로 바꿀 때는 이 파일만 고치면 된다 (makeSkyHead · makeSkyPaw 가 돌려주는 모양만 맞추면 됨).
// 색: 남색 · 보라 몸, 금색 눈, 별 무늬 (빨강 · 주황은 쓰지 않음)
import Phaser from "phaser";

export const SKY_COLORS = {
  body: 0x1d2456,
  body2: 0x2a3172,
  belly: 0x34408a,
  outline: 0x5a46a8,
  mane: 0x6a4cc0,
  horn: 0xe9d38a,
  eye: 0xffd84a,
  pupil: 0x1a1030,
  star: 0xe8eeff,
  starGold: 0xffe9a0,
  claw: 0xf3e6b0,
  /** 별불꽃 (파랑 · 보라 · 금색 · 흰색) */
  fire: [0x8ec5ff, 0xb894ff, 0xffe27a, 0xffffff] as number[],
};

/** 기준 크기 (화면 1280×720 일 때 px) — 머리 폭 · 앞발 폭 */
export const SKY_ART = { headW: 400, headH: 250, pawW: 170, pawH: 130 };

export interface SkyHeadArt {
  root: Phaser.GameObjects.Container;
  /** 눈 (공격할 때 밝게 · 약해지면 어둡게) */
  eyes: Phaser.GameObjects.Graphics;
  /** 입 (부채 불꽃 때 벌림) */
  jaw: Phaser.GameObjects.Graphics;
}

/** 별 무늬 하나 (네 갈래 반짝이) */
function star(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillTriangle(x - r * 0.28, y, x + r * 0.28, y, x, y - r);
  g.fillTriangle(x - r * 0.28, y, x + r * 0.28, y, x, y + r);
  g.fillTriangle(x, y - r * 0.28, x, y + r * 0.28, x - r, y);
  g.fillTriangle(x, y - r * 0.28, x, y + r * 0.28, x + r, y);
}

/** 머리 (가운데 0,0 · 위로 목이 화면 밖까지) */
export function makeSkyHead(scene: Phaser.Scene): SkyHeadArt {
  const { headW: W, headH: H } = SKY_ART;
  const g = scene.add.graphics();
  // 목 (화면 위로 이어짐)
  g.fillStyle(SKY_COLORS.body2, 1);
  g.fillRect(-W * 0.22, -H * 2.2, W * 0.44, H * 1.9);
  // 갈기 (뾰족뾰족 보라)
  g.fillStyle(SKY_COLORS.mane, 1);
  for (let i = -3; i <= 3; i++) {
    const x = i * W * 0.085;
    g.fillTriangle(x - W * 0.05, -H * 0.32, x + W * 0.05, -H * 0.32, x + i * 6, -H * 0.62 - Math.abs(i) * -4);
  }
  // 뿔 (금색 곡선 삼각형)
  g.fillStyle(SKY_COLORS.horn, 1);
  g.fillTriangle(-W * 0.3, -H * 0.2, -W * 0.18, -H * 0.28, -W * 0.46, -H * 0.72);
  g.fillTriangle(W * 0.3, -H * 0.2, W * 0.18, -H * 0.28, W * 0.46, -H * 0.72);
  // 머리 (둥근 큰 얼굴 + 아래로 길쭉한 주둥이)
  g.fillStyle(SKY_COLORS.outline, 1);
  g.fillEllipse(0, 0, W * 0.84 + 10, H * 0.78 + 10);
  g.fillEllipse(0, H * 0.28, W * 0.56 + 10, H * 0.56 + 10);
  g.fillStyle(SKY_COLORS.body, 1);
  g.fillEllipse(0, 0, W * 0.84, H * 0.78);
  g.fillStyle(SKY_COLORS.body2, 1);
  g.fillEllipse(0, H * 0.28, W * 0.56, H * 0.56);
  // 볼 지느러미
  g.fillStyle(SKY_COLORS.mane, 0.9);
  g.fillTriangle(-W * 0.4, -H * 0.02, -W * 0.56, H * 0.12, -W * 0.36, H * 0.2);
  g.fillTriangle(W * 0.4, -H * 0.02, W * 0.56, H * 0.12, W * 0.36, H * 0.2);
  // 콧구멍
  g.fillStyle(SKY_COLORS.pupil, 0.8);
  g.fillEllipse(-W * 0.07, H * 0.4, 16, 9);
  g.fillEllipse(W * 0.07, H * 0.4, 16, 9);
  // 별 무늬
  const spots: [number, number, number, boolean][] = [
    [-0.26, -0.18, 9, false], [0.22, -0.22, 7, true], [-0.08, -0.3, 6, true], [0.3, 0.02, 8, false],
    [-0.33, 0.06, 6, true], [0.1, 0.12, 5, false], [-0.15, 0.2, 5, true], [0.02, -0.1, 4, false],
  ];
  for (const [x, y, r, gold] of spots) star(g, x * W, y * H, r, gold ? SKY_COLORS.starGold : SKY_COLORS.star, 0.9);
  // 목의 별
  for (let i = 0; i < 6; i++) star(g, (i % 2 ? 1 : -1) * W * 0.1, -H * (0.6 + i * 0.25), 5, i % 3 ? SKY_COLORS.star : SKY_COLORS.starGold, 0.8);
  const jaw = scene.add.graphics();
  jaw.fillStyle(SKY_COLORS.outline, 1);
  jaw.fillEllipse(0, H * 0.5, W * 0.4, H * 0.16);
  jaw.fillStyle(SKY_COLORS.pupil, 0.9);
  jaw.fillEllipse(0, H * 0.5, W * 0.3, H * 0.07);
  const eyes = scene.add.graphics();
  for (const sx of [-1, 1]) {
    eyes.fillStyle(SKY_COLORS.eye, 1);
    eyes.fillEllipse(sx * W * 0.19, -H * 0.04, 58, 34);
    eyes.fillStyle(SKY_COLORS.pupil, 1);
    eyes.fillEllipse(sx * W * 0.19, -H * 0.04, 12, 30);
    eyes.fillStyle(0xffffff, 0.9);
    eyes.fillCircle(sx * W * 0.19 + 8, -H * 0.04 - 8, 4);
  }
  const root = scene.add.container(0, 0, [g, jaw, eyes]);
  return { root, eyes, jaw };
}

/** 앞발 하나 (가운데 0,0 · 위로 팔이 화면 밖까지). side: -1 왼발, 1 오른발 */
export function makeSkyPaw(scene: Phaser.Scene, side: number, withArm = true): Phaser.GameObjects.Container {
  const { pawW: W, pawH: H } = SKY_ART;
  const g = scene.add.graphics();
  if (withArm) {
    g.fillStyle(SKY_COLORS.body2, 1);
    g.fillRect(-W * 0.28 + side * 8, -H * 3.2, W * 0.56, H * 2.9);
    for (let i = 0; i < 4; i++) star(g, side * 6, -H * (0.7 + i * 0.6), 5, i % 2 ? SKY_COLORS.starGold : SKY_COLORS.star, 0.75);
  }
  g.fillStyle(SKY_COLORS.outline, 1);
  g.fillEllipse(0, 0, W + 8, H + 8);
  g.fillStyle(SKY_COLORS.body, 1);
  g.fillEllipse(0, 0, W, H);
  g.fillStyle(SKY_COLORS.belly, 1);
  g.fillEllipse(0, H * 0.12, W * 0.55, H * 0.45);
  // 발톱 (금색)
  g.fillStyle(SKY_COLORS.claw, 1);
  for (let i = -1.5; i <= 1.5; i += 1) {
    const x = i * W * 0.22;
    g.fillTriangle(x - 10, H * 0.36, x + 10, H * 0.36, x + side * 3, H * 0.62);
  }
  star(g, -W * 0.22, -H * 0.12, 6, SKY_COLORS.starGold, 0.9);
  star(g, W * 0.2, -H * 0.2, 5, SKY_COLORS.star, 0.9);
  return scene.add.container(0, 0, [g]);
}
