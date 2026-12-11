import Phaser from "phaser";
import { PLAYER_RADIUS, TILE_SIZE } from "../../../shared/src/constants";

/**
 * 게임의 모든 그래픽(텍스처)을 그리는 곳.
 *
 * - 지금은 외부 이미지 없이 전부 코드로 그린다.
 * - 나중에 그림 파일로 바꿀 때는 이 파일을 고칠 필요 없이 assets/index.ts 의 ASSET_FILES 에
 *   같은 키로 파일 경로를 적으면 된다 (그 키는 코드로 그리지 않고 파일을 쓴다).
 * - 텍스처 크기와 원점(밑동 위치)은 아래 width/height 를 기준으로 맞춰져 있으니 그림도 같은 크기로.
 */

export const GRASS_VARIANTS = 4;
/** 플레이어 몸통 지름 (+ 테두리 여유) */
const PLAYER_TEX = PLAYER_RADIUS * 2 + 6;

type Draw = (g: Phaser.GameObjects.Graphics) => void;
export interface ShapeTexture {
  width: number;
  height: number;
  draw: Draw;
}

/** 도형으로 그리는 텍스처: 키 → 크기 + 그리기 */
export const SHAPE_TEXTURES: Record<string, ShapeTexture> = {
  // ── 나무 (64x80, 원점은 줄기 밑동) ──
  tree: { width: 64, height: 80, draw: (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(32, 74, 40, 12);
    g.fillStyle(0x6b4423).fillRect(26, 44, 12, 30);
    g.fillStyle(0x553519).fillRect(26, 44, 4, 30);
    g.fillStyle(0x2e6b2a).fillCircle(32, 30, 26);
    g.fillStyle(0x3b8a35).fillCircle(24, 24, 17).fillCircle(41, 27, 16).fillCircle(32, 16, 15);
    g.fillStyle(0x4fa547).fillCircle(26, 18, 8).fillCircle(38, 22, 6);
  } },
  // ── 그루터기 ──
  stump: { width: 32, height: 24, draw: (g) => {
    g.fillStyle(0x000000, 0.2).fillEllipse(16, 20, 26, 8);
    g.fillStyle(0x6b4423).fillRect(9, 10, 14, 10);
    g.fillStyle(0xa47148).fillEllipse(16, 10, 14, 6);
    g.fillStyle(0x3b8a35).fillCircle(22, 6, 3);
  } },
  // ── 바위 (48x40) ──
  rock: { width: 48, height: 40, draw: (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(24, 34, 40, 10);
    g.fillStyle(0x7d7d85).fillPoints(
      [
        { x: 6, y: 32 }, { x: 4, y: 20 }, { x: 12, y: 8 }, { x: 26, y: 4 },
        { x: 40, y: 10 }, { x: 45, y: 24 }, { x: 40, y: 34 }, { x: 12, y: 35 },
      ].map((p) => new Phaser.Math.Vector2(p.x, p.y)),
      true,
    );
    g.fillStyle(0x9a9aa3).fillTriangle(12, 10, 26, 6, 20, 20);
    g.fillStyle(0x5e5e66).fillTriangle(40, 12, 44, 26, 32, 30);
    g.lineStyle(2, 0x55555c).lineBetween(22, 18, 30, 28);
  } },
  // ── 돌 부스러기 ──
  rubble: { width: 32, height: 24, draw: (g) => {
    g.fillStyle(0x7d7d85).fillCircle(8, 14, 4).fillCircle(18, 12, 5).fillCircle(24, 17, 3);
  } },
  // ── 나무 벽 (32x40: 위로 8px 솟아 입체감) ──
  wood_wall: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x8b5a2b).fillRect(0, 0, 32, 40);
    g.fillStyle(0xa0693a).fillRect(0, 0, 32, 8);
    g.lineStyle(2, 0x5c3a1a);
    for (const x of [8, 16, 24]) g.lineBetween(x, 8, x, 40);
    g.lineBetween(0, 8, 32, 8);
    g.strokeRect(1, 1, 30, 38);
    g.fillStyle(0x3f2812).fillCircle(4, 24, 1.5).fillCircle(28, 24, 1.5);
  } },
  // ── 돌 벽 ──
  stone_wall: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x8e8e96).fillRect(0, 0, 32, 40);
    g.fillStyle(0xa9a9b1).fillRect(0, 0, 32, 8);
    g.lineStyle(2, 0x5a5a62);
    g.strokeRect(1, 1, 30, 38);
    g.lineBetween(0, 8, 32, 8).lineBetween(0, 19, 32, 19).lineBetween(0, 30, 32, 30);
    g.lineBetween(16, 8, 16, 19).lineBetween(8, 19, 8, 30).lineBetween(24, 19, 24, 30).lineBetween(16, 30, 16, 40);
  } },
  // ── 문 (32x40): 진한 틀 + 가로 판자 + 손잡이 ──
  door: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x4a2f17).fillRect(0, 0, 32, 40); // 틀
    g.fillStyle(0xb07a45).fillRect(4, 6, 24, 34); // 문짝
    g.fillStyle(0xc68d55).fillRect(4, 6, 24, 4);
    g.lineStyle(2, 0x7a4f27);
    for (const y of [14, 22, 30]) g.lineBetween(4, y, 28, y);
    g.lineBetween(6, 12, 26, 36); // 대각 보강
    g.fillStyle(0xf2d16b).fillCircle(23, 25, 2.2); // 손잡이
    g.lineStyle(2, 0x2e1d0e).strokeRect(1, 1, 30, 38);
  } },
  // ── 모닥불 받침 (돌 + 장작) ──
  campfire: { width: 32, height: 32, draw: (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(16, 24, 30, 10);
    g.lineStyle(4, 0x6b4423).lineBetween(6, 24, 26, 14).lineBetween(6, 14, 26, 24);
    g.fillStyle(0x777780);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.fillCircle(16 + Math.cos(a) * 12, 19 + Math.sin(a) * 6, 3);
    }
  } },
  // ── 불꽃 ──
  flame: { width: 20, height: 20, draw: (g) => {
    g.fillStyle(0xff6a00).fillTriangle(2, 20, 18, 20, 10, 0);
    g.fillStyle(0xffc21a).fillTriangle(5, 20, 15, 20, 10, 7);
  } },
  // ── 공격 이펙트 (호) ──
  swing: { width: 48, height: 48, draw: (g) => {
    g.lineStyle(4, 0xffffff, 0.9);
    g.beginPath();
    g.arc(24, 24, 18, -0.9, 0.9);
    g.strokePath();
  } },
  // ── 좀비 (36x36): 초록 몸 + 앞으로 뻗은 팔. 오른쪽을 보는 모양 ──
  zombie: { width: 36, height: 36, draw: (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(18, 30, 26, 8);
    g.fillStyle(0x4a7a3a).fillRect(20, 9, 14, 6).fillRect(20, 21, 14, 6); // 팔
    g.fillStyle(0x6b9b4e).fillCircle(17, 18, 13);
    g.lineStyle(2, 0x2f4f24).strokeCircle(17, 18, 13);
    g.fillStyle(0x3d5f30).fillCircle(12, 12, 3).fillCircle(10, 22, 2);
  } },
  // ── 늑대 (40x28): 회색 길쭉한 몸 + 귀 + 꼬리. 오른쪽을 보는 모양 ──
  wolf: { width: 40, height: 28, draw: (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(20, 24, 32, 7);
    g.fillStyle(0x6e6e78).fillTriangle(2, 10, 10, 12, 8, 18); // 꼬리
    g.fillStyle(0x8a8a96).fillEllipse(19, 15, 28, 16);
    g.fillStyle(0x9d9daa).fillCircle(31, 12, 7);
    g.fillStyle(0x6e6e78).fillTriangle(27, 7, 31, 1, 33, 7).fillTriangle(32, 7, 36, 2, 37, 9);
    g.fillStyle(0x3a3a40).fillCircle(38, 13, 2); // 코
  } },
  // ── 어둠 속에서도 보이는 빨간 눈 ──
  eyes: { width: 13, height: 6, draw: (g) => {
    g.fillStyle(0xff3030).fillCircle(3, 3, 2).fillCircle(10, 3, 2);
  } },
  // ───────── 5단계: 철광석 / 새 건물 / 화살 ─────────
  // ── 철광석 (48x40): 어두운 바위 + 녹슨 주황 광맥 ──
  ore_vein: { width: 48, height: 40, draw: (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(24, 34, 40, 10);
    g.fillStyle(0x4a4650).fillPoints(
      [
        { x: 6, y: 32 }, { x: 5, y: 18 }, { x: 14, y: 7 }, { x: 28, y: 5 },
        { x: 41, y: 12 }, { x: 44, y: 26 }, { x: 38, y: 34 }, { x: 12, y: 35 },
      ].map((p) => new Phaser.Math.Vector2(p.x, p.y)),
      true,
    );
    g.fillStyle(0x625d6b).fillTriangle(14, 9, 28, 7, 20, 20);
    g.fillStyle(0xc8743a).fillCircle(16, 24, 3).fillCircle(30, 16, 3.5).fillCircle(34, 27, 2.5).fillCircle(22, 14, 2);
    g.fillStyle(0xe8a060).fillCircle(29, 15, 1.3).fillCircle(15, 23, 1.2);
  } },
  ore_vein_remains: { width: 32, height: 24, draw: (g) => {
    g.fillStyle(0x4a4650).fillCircle(8, 14, 4).fillCircle(18, 12, 5).fillCircle(24, 17, 3);
    g.fillStyle(0xc8743a).fillCircle(18, 12, 1.5);
  } },
  // ── 철 벽 (32x40) ──
  iron_wall: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x5f6b78).fillRect(0, 0, 32, 40);
    g.fillStyle(0x8492a1).fillRect(0, 0, 32, 8);
    g.lineStyle(2, 0x3a424c).strokeRect(1, 1, 30, 38).lineBetween(0, 8, 32, 8).lineBetween(16, 8, 16, 40).lineBetween(0, 24, 32, 24);
    g.fillStyle(0xc0cad6);
    for (const [x, y] of [[4, 12], [28, 12], [4, 28], [28, 28], [12, 12], [20, 28]]) g.fillCircle(x, y, 1.6);
  } },
  // ── 가시 함정 (32x32, 바닥) ──
  spike_trap: { width: 32, height: 32, draw: (g) => {
    g.fillStyle(0x6b4a2b, 0.9).fillRoundedRect(2, 2, 28, 28, 4);
    g.lineStyle(1, 0x3f2812).strokeRoundedRect(2, 2, 28, 28, 4);
    g.fillStyle(0xcfd6de);
    for (const [x, y] of [[8, 9], [16, 9], [24, 9], [12, 17], [20, 17], [8, 25], [16, 25], [24, 25]]) {
      g.fillTriangle(x - 3, y + 3, x + 3, y + 3, x, y - 4);
    }
  } },
  // ── 화살 포탑 (32x40): 나무 탑 + 위의 석궁 ──
  arrow_turret: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x6b4423).fillRect(6, 14, 20, 26);
    g.lineStyle(2, 0x3f2812).lineBetween(6, 14, 26, 40).lineBetween(26, 14, 6, 40).strokeRect(6, 14, 20, 26);
    g.fillStyle(0x8b5a2b).fillRect(2, 8, 28, 8);
    g.fillStyle(0x5f6b78).fillRect(9, 2, 14, 7);
    g.lineStyle(2, 0xd9c08a).lineBetween(4, 4, 28, 4);
  } },
  // ── 작업대 (32x40): 나무 책상 + 망치/톱 ──
  workbench: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x000000, 0.2).fillEllipse(16, 37, 30, 6);
    g.fillStyle(0x6b4423).fillRect(4, 24, 4, 14).fillRect(24, 24, 4, 14);
    g.fillStyle(0xa0693a).fillRect(1, 16, 30, 9);
    g.fillStyle(0x8b5a2b).fillRect(1, 22, 30, 3);
    g.fillStyle(0x777777).fillRect(6, 12, 10, 3);
    g.fillStyle(0x6b4423).fillRect(14, 10, 2, 8);
    g.fillStyle(0xbbbbbb).fillTriangle(19, 16, 29, 16, 29, 11);
  } },
  // ── 화로 (32x40): 돌 화덕 + 주황 입구 ──
  furnace: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x6e6e76).fillRoundedRect(2, 6, 28, 34, 10);
    g.fillStyle(0x8a8a93).fillRoundedRect(4, 6, 24, 8, 6);
    g.fillStyle(0x2a1a10).fillRoundedRect(9, 22, 14, 12, 5);
    g.fillStyle(0xff8a2a).fillRoundedRect(11, 26, 10, 8, 4);
    g.fillStyle(0xffd24a).fillCircle(16, 31, 2.5);
    g.fillStyle(0x55555c).fillRect(12, 0, 8, 7);
  } },
  // ── 농장 (32x32, 바닥): 흙 이랑 + 새싹 ──
  farm: { width: 32, height: 32, draw: (g) => {
    g.fillStyle(0x7a5232).fillRect(1, 1, 30, 30);
    g.fillStyle(0x5e3e25);
    for (const y of [6, 14, 22]) g.fillRect(1, y, 30, 3);
    g.fillStyle(0x6fcf4a);
    for (const y of [4, 12, 20, 28]) for (const x of [6, 14, 22]) g.fillTriangle(x, y, x + 4, y, x + 2, y - 4);
    g.lineStyle(1, 0x4a3018).strokeRect(1, 1, 30, 30);
  } },
  // ── 창고 (32x40): 큰 나무 상자 ──
  storage: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x9a6a36).fillRect(1, 8, 30, 32);
    g.fillStyle(0xb88447).fillRect(1, 4, 30, 8);
    g.lineStyle(2, 0x5c3a1a).strokeRect(1, 4, 30, 36).lineBetween(1, 12, 31, 12).lineBetween(1, 12, 31, 40).lineBetween(31, 12, 1, 40);
    g.fillStyle(0xd9c08a).fillRect(13, 9, 6, 5);
  } },
  // ── 침대 (32x32, 바닥): 나무 틀 + 이불 + 베개 ──
  bed: { width: 32, height: 32, draw: (g) => {
    g.fillStyle(0x6b4423).fillRoundedRect(3, 1, 26, 30, 4);
    g.fillStyle(0xf2f2f2).fillRoundedRect(6, 3, 20, 7, 3);
    g.fillStyle(0x4f7fd8).fillRoundedRect(5, 11, 22, 18, 3);
    g.fillStyle(0x6f9bea).fillRect(5, 11, 22, 3);
  } },
  // ── 치료소 (32x40): 흰 천막 + 초록 십자 ──
  healer: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x000000, 0.2).fillEllipse(16, 37, 30, 6);
    g.fillStyle(0xeeeeee).fillTriangle(16, 2, 1, 38, 31, 38);
    g.fillStyle(0xcccccc).fillTriangle(16, 2, 16, 38, 31, 38);
    g.fillStyle(0x3fcf6a).fillRect(13, 18, 6, 16).fillRect(8, 23, 16, 6);
  } },
  // ── 화살 (24x6) ──
  arrow: { width: 24, height: 6, draw: (g) => {
    g.lineStyle(2, 0xd9c08a).lineBetween(0, 3, 18, 3);
    g.fillStyle(0xcfd6de).fillTriangle(17, 0, 24, 3, 17, 6);
    g.fillStyle(0xffffff).fillTriangle(0, 0, 4, 3, 0, 6);
  } },
  // ───────── 7-B: 희귀 광석 ─────────
  copper_vein: { width: 48, height: 40, draw: (g) => oreRock(g, 0x5a4a44, 0x76625a, [0xd9824a, 0xf0a36e]) },
  copper_vein_remains: { width: 32, height: 24, draw: (g) => oreRemains(g, 0x5a4a44, 0xd9824a) },
  gold_vein: { width: 48, height: 40, draw: (g) => oreRock(g, 0x55504a, 0x6e6860, [0xf2c230, 0xfff0a0]) },
  gold_vein_remains: { width: 32, height: 24, draw: (g) => oreRemains(g, 0x55504a, 0xf2c230) },
  // ── 수정 (48x40): 바위에서 솟은 하늘색 결정 ──
  crystal_node: { width: 48, height: 40, draw: (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(24, 34, 40, 10);
    g.fillStyle(0x4a4a58).fillEllipse(24, 30, 36, 14);
    const shard = (x: number, w: number, h: number, c: number, hi: number) => {
      g.fillStyle(c).fillTriangle(x - w, 31, x + w, 31, x, 31 - h);
      g.fillStyle(hi).fillTriangle(x - w * 0.4, 31, x, 31, x, 31 - h);
    };
    shard(14, 6, 18, 0x5fb8e8, 0xa8e4ff);
    shard(34, 6, 20, 0x5fb8e8, 0xa8e4ff);
    shard(24, 8, 30, 0x7fd0ff, 0xd8f4ff);
  } },
  crystal_node_remains: { width: 32, height: 24, draw: (g) => oreRemains(g, 0x4a4a58, 0x7fd0ff) },

  // ───────── 7-B: 새 적 ─────────
  // ── 해골 궁수 (36x36): 하얀 해골 + 활. 오른쪽을 보는 모양 ──
  skeleton: { width: 36, height: 36, draw: (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(18, 31, 24, 7);
    g.fillStyle(0xd8d4c4).fillRect(14, 18, 8, 11); // 몸
    g.lineStyle(2, 0x9a9686).lineBetween(14, 21, 22, 21).lineBetween(14, 25, 22, 25); // 갈비
    g.fillStyle(0xeeeadc).fillCircle(18, 12, 8); // 머리
    g.fillStyle(0x2a2a30).fillCircle(15, 11, 2).fillCircle(21, 11, 2).fillRect(16, 16, 4, 1.5);
    g.lineStyle(2, 0x8b5a2b); // 활
    g.beginPath();
    g.arc(26, 20, 9, -1.2, 1.2);
    g.strokePath();
    g.lineStyle(1, 0xdddddd).lineBetween(29.3, 11.6, 29.3, 28.4);
  } },
  // ── 바위 골렘 (보스, 84x84) ──
  golem: { width: 84, height: 84, draw: (g) => {
    g.fillStyle(0x000000, 0.3).fillEllipse(42, 76, 70, 16);
    g.fillStyle(0x5e5e66).fillRoundedRect(4, 30, 18, 34, 8).fillRoundedRect(62, 30, 18, 34, 8); // 팔
    g.fillStyle(0x76767f).fillRoundedRect(16, 18, 52, 56, 14); // 몸
    g.fillStyle(0x8e8e98).fillRoundedRect(22, 6, 40, 26, 10); // 머리
    g.fillStyle(0x5a5a62).fillTriangle(28, 44, 40, 40, 34, 58).fillTriangle(50, 50, 60, 46, 56, 62);
    g.fillStyle(0x4cff9a).fillCircle(34, 19, 3.5).fillCircle(50, 19, 3.5); // 빛나는 눈
    g.lineStyle(2, 0x4a4a52).strokeRoundedRect(16, 18, 52, 56, 14).strokeRoundedRect(22, 6, 40, 26, 10);
    g.fillStyle(0x6fcf4a).fillCircle(20, 22, 3).fillCircle(64, 28, 2.5); // 이끼
  } },
  // ── 해골 군주 (보스, 64x72): 보라 망토 + 왕관 + 지팡이 ──
  lich: { width: 64, height: 72, draw: (g) => {
    g.fillStyle(0x000000, 0.3).fillEllipse(32, 66, 50, 12);
    g.fillStyle(0x4a2a6a).fillTriangle(32, 18, 8, 66, 56, 66); // 망토
    g.fillStyle(0x6a3a9a).fillTriangle(32, 22, 20, 66, 44, 66);
    g.fillStyle(0xeeeadc).fillCircle(32, 18, 11); // 머리
    g.fillStyle(0x1a0a2a).fillCircle(28, 17, 3).fillCircle(36, 17, 3);
    g.fillStyle(0xc070ff).fillCircle(28, 17, 1.4).fillCircle(36, 17, 1.4);
    g.fillStyle(0xf2c230).fillTriangle(22, 9, 26, 9, 24, 2).fillTriangle(30, 7, 34, 7, 32, 0).fillTriangle(38, 9, 42, 9, 40, 2).fillRect(22, 7, 20, 4); // 왕관
    g.lineStyle(3, 0x6b4423).lineBetween(54, 20, 54, 64); // 지팡이
    g.fillStyle(0xb06aff).fillCircle(54, 16, 6);
    g.fillStyle(0xe8c8ff).fillCircle(52, 14, 2);
  } },
  // ── 뼈 화살 (적, 20x6) ──
  bone_arrow: { width: 20, height: 6, draw: (g) => {
    g.lineStyle(2, 0xe8e4d4).lineBetween(0, 3, 15, 3);
    g.fillStyle(0xbbbbbb).fillTriangle(14, 0, 20, 3, 14, 6);
  } },
  // ── 보스 탄막 구슬 (16x16) ──
  orb: { width: 16, height: 16, draw: (g) => {
    g.fillStyle(0x8a3aff, 0.5).fillCircle(8, 8, 8);
    g.fillStyle(0xc89aff).fillCircle(8, 8, 5);
    g.fillStyle(0xffffff).fillCircle(7, 7, 2);
  } },
  // ── 대포알 (12x12) ──
  cannonball: { width: 12, height: 12, draw: (g) => {
    g.fillStyle(0x2a2a30).fillCircle(6, 6, 6);
    g.fillStyle(0x6a6a74).fillCircle(4, 4, 2);
  } },
  // ── 바위 (보스가 던지는, 28x28) ──
  boulder: { width: 28, height: 28, draw: (g) => {
    g.fillStyle(0x76767f).fillCircle(14, 14, 13);
    g.fillStyle(0x9a9aa3).fillCircle(10, 10, 5);
    g.lineStyle(2, 0x55555c).strokeCircle(14, 14, 13);
  } },

  // ───────── 7-B: 새 건물 ─────────
  // ── 금 벽 ──
  gold_wall: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0xc9a227).fillRect(0, 0, 32, 40);
    g.fillStyle(0xf2d060).fillRect(0, 0, 32, 8);
    g.lineStyle(2, 0x8a6a10).strokeRect(1, 1, 30, 38).lineBetween(0, 8, 32, 8).lineBetween(0, 24, 32, 24).lineBetween(10, 8, 10, 24).lineBetween(22, 24, 22, 40);
    g.fillStyle(0xfff3b0).fillRect(3, 11, 5, 2).fillRect(25, 27, 4, 2);
  } },
  // ── 감속 함정 (바닥): 거미줄 ──
  slow_trap: { width: 32, height: 32, draw: (g) => {
    g.fillStyle(0x3a5a8a, 0.55).fillRoundedRect(2, 2, 28, 28, 5);
    g.lineStyle(1.5, 0xcfe8ff, 0.95);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      g.lineBetween(16 - Math.cos(a) * 13, 16 - Math.sin(a) * 13, 16 + Math.cos(a) * 13, 16 + Math.sin(a) * 13);
    }
    g.strokeCircle(16, 16, 5).strokeCircle(16, 16, 10);
  } },
  // ── 폭발 함정 (바닥): 묻힌 화약통 ──
  explosive_trap: { width: 32, height: 32, draw: (g) => {
    g.fillStyle(0x6b4a2b, 0.9).fillRoundedRect(3, 3, 26, 26, 5);
    g.fillStyle(0x2a2a30).fillCircle(16, 17, 9);
    g.fillStyle(0x55555c).fillCircle(13, 14, 3);
    g.lineStyle(2, 0xd9c08a).lineBetween(16, 8, 20, 3);
    g.fillStyle(0xff4d1a).fillCircle(20, 3, 2.5);
  } },
  // ── 대포 포탑 ──
  cannon_turret: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x6e6e76).fillRect(3, 16, 26, 24);
    g.lineStyle(2, 0x4a4a52).strokeRect(3, 16, 26, 24).lineBetween(3, 26, 29, 26);
    g.fillStyle(0x2f2f36).fillRoundedRect(8, 4, 16, 14, 5);
    g.fillStyle(0x1a1a20).fillRect(13, 0, 6, 8);
    g.fillStyle(0xc8743a).fillRect(6, 30, 4, 4).fillRect(22, 30, 4, 4);
  } },
  // ── 마법 포탑: 돌 기둥 + 떠 있는 수정 ──
  magic_turret: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x5a5a6a).fillRect(8, 18, 16, 22);
    g.fillStyle(0x6e6e80).fillRect(5, 16, 22, 5).fillRect(5, 36, 22, 4);
    g.fillStyle(0x7fd0ff).fillTriangle(16, 0, 9, 9, 23, 9).fillTriangle(9, 9, 23, 9, 16, 15);
    g.fillStyle(0xd8f4ff).fillTriangle(16, 0, 12, 9, 16, 9);
  } },
  // ── 대장간: 지붕 + 모루 ──
  blacksmith: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x6e6e76).fillRect(2, 14, 28, 26);
    g.fillStyle(0x8b3a2b).fillTriangle(0, 16, 32, 16, 16, 2);
    g.fillStyle(0x2a1a10).fillRect(10, 24, 12, 16);
    g.fillStyle(0xff8a2a).fillRect(12, 30, 8, 10);
    g.fillStyle(0x3a3a40).fillRect(22, 32, 9, 4).fillRect(25, 36, 3, 4); // 모루
  } },
  // ── 자동 채집기: 톱니 + 팔 ──
  auto_harvester: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x6b4423).fillRect(6, 22, 20, 18);
    g.lineStyle(2, 0x3f2812).strokeRect(6, 22, 20, 18);
    g.fillStyle(0x8492a1).fillCircle(16, 14, 10);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.fillRect(16 + Math.cos(a) * 10 - 2, 14 + Math.sin(a) * 10 - 2, 4, 4);
    }
    g.fillStyle(0x3a424c).fillCircle(16, 14, 4);
    g.fillStyle(0xd9824a).fillRect(10, 28, 12, 4);
  } },
  // ── 감시탑: 높은 나무 탑 ──
  watchtower: { width: 32, height: 40, draw: (g) => {
    g.lineStyle(3, 0x6b4423).lineBetween(6, 40, 10, 12).lineBetween(26, 40, 22, 12);
    g.lineStyle(2, 0x553519).lineBetween(8, 32, 24, 22).lineBetween(24, 32, 8, 22);
    g.fillStyle(0x8b5a2b).fillRect(3, 6, 26, 8);
    g.fillStyle(0xa0693a).fillTriangle(1, 7, 31, 7, 16, 0);
    g.fillStyle(0x2a1a10).fillRect(9, 8, 14, 4);
  } },
  // ── 조명탑: 쇠 기둥 + 큰 등 ──
  lamp_tower: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x3a424c).fillRect(14, 12, 4, 28).fillRect(8, 36, 16, 4);
    g.fillStyle(0x5f6b78).fillRoundedRect(7, 0, 18, 13, 4);
    g.fillStyle(0xffe58a).fillRoundedRect(10, 3, 12, 8, 3);
    g.fillStyle(0xffffff).fillRect(13, 5, 3, 3);
  } },
  // ── 기본 상자 (텍스처가 없는 새 건물용) ──
  building_default: { width: 32, height: 40, draw: (g) => {
    g.fillStyle(0x777777).fillRect(0, 8, 32, 32);
    g.fillStyle(0x999999).fillRect(0, 0, 32, 10);
    g.lineStyle(2, 0x444444).strokeRect(1, 1, 30, 38);
  } },
  // ── 연기/먼지 ──
  puff: { width: 16, height: 16, draw: (g) => {
    g.fillStyle(0xdddddd, 0.8).fillCircle(8, 8, 8);
  } },
  // ───────── 6단계: 플레이어 / 파티클 ─────────

  // ── 플레이어 몸통: 흰색으로 그리고 플레이어 색으로 tint (테두리는 tint 해도 어두운 색) ──
  player: { width: PLAYER_TEX, height: PLAYER_TEX, draw: (g) => {
    const c = PLAYER_TEX / 2;
    g.fillStyle(0xffffff).fillCircle(c, c, PLAYER_RADIUS);
    g.lineStyle(3, 0x222222).strokeCircle(c, c, PLAYER_RADIUS);
  } },
  // ── 내 캐릭터 표시용 흰 테두리 ──
  player_ring: { width: PLAYER_TEX, height: PLAYER_TEX, draw: (g) => {
    g.lineStyle(3, 0xffffff).strokeCircle(PLAYER_TEX / 2, PLAYER_TEX / 2, PLAYER_RADIUS);
  } },
  // ── 눈 ──
  player_eye: { width: 12, height: 12, draw: (g) => {
    g.fillStyle(0xffffff).fillCircle(6, 6, 4);
    g.lineStyle(1.5, 0x222222).strokeCircle(6, 6, 4);
  } },
  // ── 발밑 그림자 ──
  shadow: { width: 32, height: 12, draw: (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(16, 6, 32, 12);
  } },
  // ── 파티클: 흰 점 (tint 로 색을 입힘) ──
  particle: { width: 8, height: 8, draw: (g) => {
    g.fillStyle(0xffffff).fillCircle(4, 4, 4);
  } },
  // ── 파티클: 반짝이 (타격) ──
  spark: { width: 12, height: 12, draw: (g) => {
    g.fillStyle(0xffffff).fillTriangle(6, 0, 8, 6, 4, 6).fillTriangle(6, 12, 8, 6, 4, 6);
    g.fillTriangle(0, 6, 6, 4, 6, 8).fillTriangle(12, 6, 6, 4, 6, 8);
  } },
  // ── 파티클: 나무/돌 조각 ──
  chip: { width: 6, height: 6, draw: (g) => {
    g.fillStyle(0xffffff).fillRect(0, 0, 6, 6);
  } },
};

/** 광석 바위 공용 모양 (철/구리/금) */
function oreRock(g: Phaser.GameObjects.Graphics, base: number, light: number, ore: [number, number]) {
  g.fillStyle(0x000000, 0.25).fillEllipse(24, 34, 40, 10);
  g.fillStyle(base).fillPoints(
    [
      { x: 6, y: 32 }, { x: 5, y: 18 }, { x: 14, y: 7 }, { x: 28, y: 5 },
      { x: 41, y: 12 }, { x: 44, y: 26 }, { x: 38, y: 34 }, { x: 12, y: 35 },
    ].map((p) => new Phaser.Math.Vector2(p.x, p.y)),
    true,
  );
  g.fillStyle(light).fillTriangle(14, 9, 28, 7, 20, 20);
  g.fillStyle(ore[0]).fillCircle(16, 24, 3.5).fillCircle(30, 16, 4).fillCircle(34, 27, 3).fillCircle(22, 14, 2.5);
  g.fillStyle(ore[1]).fillCircle(29, 15, 1.6).fillCircle(15, 23, 1.4).fillCircle(33, 26, 1.2);
}

function oreRemains(g: Phaser.GameObjects.Graphics, base: number, ore: number) {
  g.fillStyle(base).fillCircle(8, 14, 4).fillCircle(18, 12, 5).fillCircle(24, 17, 3);
  g.fillStyle(ore).fillCircle(18, 12, 1.8);
}

type CanvasDraw = (ctx: CanvasRenderingContext2D) => void;
export interface CanvasTexture {
  width: number;
  height: number;
  draw: CanvasDraw;
}

/** 캔버스로 그리는 텍스처 (그라데이션, 잔디 타일 묶음) */
export const CANVAS_TEXTURES: Record<string, CanvasTexture> = {
  /** 잔디 타일 4종을 가로로 붙인 한 장 (타일맵이 TILE_SIZE 간격으로 잘라 씀) */
  grass: { width: TILE_SIZE * GRASS_VARIANTS, height: TILE_SIZE, draw: drawGrass },
  /** 모닥불 빛: 가운데가 밝은 따뜻한 방사형 그라데이션 */
  glow: { width: 256, height: 256, draw: (ctx) => radial(ctx, 256, ["rgba(255, 210, 120, 0.85)", "rgba(255, 170, 70, 0.4)", "rgba(255, 140, 40, 0)"], [0, 0.35, 1]) },
  /** 밤 어둠을 지우는 붓: 가운데는 완전히, 가장자리로 갈수록 부드럽게 */
  light: { width: 256, height: 256, draw: (ctx) => radial(ctx, 256, ["rgba(255,255,255,1)", "rgba(255,255,255,0.85)", "rgba(255,255,255,0)"], [0, 0.45, 1]) },
  /**
   * 건물 불빛 붓 (모닥불·조명탑 등): 반경의 72% 까지는 어둠을 완전히 지우고(낮처럼 밝음), 가장자리만 부드럽게.
   * 가장자리는 smoothstep 모양으로 여러 단계를 넣어 띠가 보이지 않게 한다.
   */
  light_solid: {
    width: 256,
    height: 256,
    draw: (ctx) => {
      const stops: number[] = [0, 0.72];
      const colors = ["rgba(255,255,255,1)", "rgba(255,255,255,1)"];
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        const a = 1 - t * t * (3 - 2 * t);
        stops.push(0.72 + 0.28 * t);
        colors.push(`rgba(255,255,255,${a.toFixed(3)})`);
      }
      radial(ctx, 256, colors, stops);
    },
  },
};

function radial(ctx: CanvasRenderingContext2D, size: number, colors: string[], stops: number[]) {
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  colors.forEach((c, i) => grad.addColorStop(stops[i], c));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
}

function drawGrass(ctx: CanvasRenderingContext2D) {
  const rnd = new Phaser.Math.RandomDataGenerator(["grass"]);
  const bases = ["#4c9a3f", "#4a963d", "#4f9e42", "#4b983e"];

  for (let v = 0; v < GRASS_VARIANTS; v++) {
    const ox = v * TILE_SIZE;
    ctx.fillStyle = bases[v];
    ctx.fillRect(ox, 0, TILE_SIZE, TILE_SIZE);
    for (let i = 0; i < 14; i++) {
      const x = ox + rnd.between(1, TILE_SIZE - 2);
      const y = rnd.between(3, TILE_SIZE - 1);
      ctx.fillStyle = rnd.pick(["#3f8534", "#5bb04b", "#448d38", "#62b852"]);
      ctx.fillRect(x, y - 3, 1, 3);
    }
    if (v === 3) {
      ctx.fillStyle = "#f4e04d";
      ctx.fillRect(ox + 10, 12, 2, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(ox + 22, 22, 2, 2);
    }
  }
}
