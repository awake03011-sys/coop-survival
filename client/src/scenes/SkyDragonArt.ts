// 56·57단계: 히든 보스 "별빛 용" 그림.
// 57단계부터 그림 파일 (assets/boss30/ — 원본은 assets-src/boss30/, 반으로 줄여 넣음 · 부드럽게 LINEAR).
// 보스는 드물게 나와서 그림은 처음 필요할 때(여우 도발 · 등장)만 불러온다. 못 불러오면 예전 코드 실루엣으로 대신.
// 좌표는 모두 "원본 px" (dragon_full.png 기준) — 가로선(몸 아래 난간) y=768 이 기준.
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
  /** 눈꺼풀 (머리 남색) */
  lid: 0x2b2d74,
  /** 난간 띠 (밤하늘) */
  ledge: 0x11143a,
  /** 별불꽃 (파랑 · 보라 · 금색 · 흰색) */
  fire: [0x8ec5ff, 0xb894ff, 0xffe27a, 0xffffff] as number[],
};

/** 그림 배치 (원본 px). 파일은 TEX 배로 줄여 넣었으니 그림 하나의 배율은 1 / TEX */
export const SKY_ART = {
  /** 게임에 넣은 파일 크기 / 원본 크기 */
  tex: 0.5,
  /** 전체 그림 폭 · 가운데 · 난간(몸 아래 가로선) */
  fullW: 2824,
  cx: 1412,
  railY: 768,
  /** 67단계: 게임 확대 배율과 상관없이 화면 크기에 맞춤 — 머리+앞발 전체 폭이 화면 폭의 screenW,
   *  단 난간(몸 아래 가로선)이 화면 높이의 screenH 를 넘지 않게 (16:9 · 16:10 은 폭 80% · 난간 약 36~39%) */
  screenW: 0.8,
  screenH: 0.4,
  /** 그림 위쪽을 화면 위에서 얼마나 내릴지 (화면 높이 비율) — 위쪽 정보창은 용 전투 동안 반투명 */
  topPad: 0,
  /** 부위 (왼쪽 위 기준 · 크기) */
  head: { x: 801, y: 0, w: 1220, h: 772 },
  pawL: { x: 0, y: 0, w: 801, h: 863 },
  pawR: { x: 2021, y: 0, w: 803, h: 862 },
  breath: { x: 1134, y: 772, w: 537, h: 353 },
  /** 눈 (머리 그림 안, 머리 위 가운데 기준) · 눈꺼풀 크기 · 기울기 */
  eyes: [
    { x: -298, y: 375, rot: 0.1 },
    { x: 297, y: 375, rot: -0.1 },
  ],
  lidW: 236,
  lidH: 222,
  /** 숨 쉬기 (원본 px · ms) · 앞발 내려치기 내려오는 거리 · 땅에 놓인 앞발 크기 (원본 → 세상 px) */
  breatheY: 14,
  breatheMs: 1500,
  slamDrop: 620,
  windUp: 70,
  groundScale: 0.26,
};

export const SKY_KEYS = { head: "boss30_head", pawL: "boss30_paw_left", pawR: "boss30_paw_right", breath: "boss30_breath" } as const;
const FILES: Record<string, string> = {
  [SKY_KEYS.head]: "assets/boss30/head.png",
  [SKY_KEYS.pawL]: "assets/boss30/paw_left.png",
  [SKY_KEYS.pawR]: "assets/boss30/paw_right.png",
  [SKY_KEYS.breath]: "assets/boss30/breath.png",
};

let loadState: "none" | "loading" | "ready" | "failed" = "none";
const waiting: (() => void)[] = [];

/** 그림 불러오기 (한 번만) · 다 되면 (또는 실패하면) cb */
export function loadSkyArt(scene: Phaser.Scene, cb?: () => void) {
  const allThere = () => Object.keys(FILES).every((k) => scene.textures.exists(k));
  if (allThere()) loadState = "ready";
  if (loadState === "ready" || loadState === "failed") {
    cb?.();
    return;
  }
  if (cb) waiting.push(cb);
  if (loadState === "loading") return;
  loadState = "loading";
  let failed = false;
  const onError = (file: Phaser.Loader.File) => {
    if (file.key in FILES) failed = true;
  };
  scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
  for (const [k, url] of Object.entries(FILES)) if (!scene.textures.exists(k)) scene.load.image(k, url);
  scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
    scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    loadState = !failed && allThere() ? "ready" : "failed";
    if (loadState === "ready") for (const k of Object.keys(FILES)) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
    for (const f of waiting.splice(0)) f();
  });
  scene.load.start();
}

export function skyArtReady() {
  return loadState === "ready";
}

/** 화면에 놓는 한 벌. 좌표 단위는 원본 px (root 를 화면 배율로 키움) */
export interface SkyRig {
  /** 그림 파일이면 true · 못 불러와서 코드 실루엣이면 false */
  art: boolean;
  /** 머리 (원점 = 머리 위 가운데) — 약해지면 이것만 땅으로 */
  head: Phaser.GameObjects.Container;
  /** 머리 안쪽 (숨 쉬기로 위아래) */
  headInner: Phaser.GameObjects.Container;
  /** 머리 원래 그림 왼쪽 반 · 오른쪽 반 (그쪽 앞발이 땅에 내려가면 흐려짐 → 밑에 깔린 가장자리 흐린 그림이 보임) */
  headSides: Partial<Record<"L" | "R", Phaser.GameObjects.Image>>;
  /** 눈꺼풀 (scaleY 0 = 뜸 · 1 = 감음) */
  lids: Phaser.GameObjects.Graphics[];
  /** 입에서 나오는 숨결 (불꽃 공격 때만) */
  mouthBreath?: Phaser.GameObjects.Image;
  /** 약해져 땅으로 내려올 때 얼굴 둘레만 부드럽게 보이게 하는 가림 (가장자리 흐림) */
  weakMask?: Phaser.GameObjects.Image;
  /** 맞으면 살짝 하얗게 (더하기 섞기) */
  headFlash?: Phaser.GameObjects.Image;
  /** 하늘의 앞발 (원점 = 앞발 위 가운데) */
  paws: Record<"L" | "R", Phaser.GameObjects.Container>;
  pawFlash: Partial<Record<"L" | "R", Phaser.GameObjects.Image>>;
  /** 몸 아래 가로선을 덮는 밤하늘 난간 띠 (화면 폭 전체) */
  ledge: Phaser.GameObjects.Graphics;
  destroy(): void;
}

function flashOf(scene: Phaser.Scene, key: string, ox: number, oy: number): Phaser.GameObjects.Image {
  return scene.add.image(0, 0, key).setOrigin(ox, oy).setScale(1 / SKY_ART.tex).setTintFill(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
}

/** 머리 그림의 양옆 가장자리를 부드럽게 흐린 판 (한 번만 만들어 둠) */
function softHeadKey(scene: Phaser.Scene): string {
  const key = `${SKY_KEYS.head}_soft`;
  if (scene.textures.exists(key)) return key;
  const im = scene.textures.get(SKY_KEYS.head).getSourceImage() as HTMLImageElement;
  const w = im.width;
  const h = im.height;
  const c = scene.textures.createCanvas(key, w, h)!;
  const ctx = c.getContext();
  ctx.drawImage(im, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.13, "rgba(255,255,255,1)");
  g.addColorStop(0.87, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  c.refresh();
  c.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

/** 그림 한 벌 만들기 (그림이 있으면 파일 · 없으면 코드 실루엣) */
export function makeSkyRig(scene: Phaser.Scene): SkyRig {
  const A = SKY_ART;
  const art = skyArtReady();
  const headInner = scene.add.container(0, 0);
  const head = scene.add.container(0, 0, [headInner]);
  const lids: Phaser.GameObjects.Graphics[] = [];
  let mouthBreath: Phaser.GameObjects.Image | undefined;
  let headFlash: Phaser.GameObjects.Image | undefined;
  const paws = { L: scene.add.container(0, 0), R: scene.add.container(0, 0) };
  const pawFlash: SkyRig["pawFlash"] = {};
  const headSides: SkyRig["headSides"] = {};
  if (art) {
    // 숨결은 머리 뒤 (입 아래로 나옴)
    mouthBreath = scene.add.image(A.breath.x + A.breath.w / 2 - (A.head.x + A.head.w / 2), A.head.h - 40, SKY_KEYS.breath).setOrigin(0.5, 0).setScale(1 / A.tex).setVisible(false);
    headInner.add(mouthBreath);
    // 머리: 양옆을 부드럽게 흐린 그림을 늘 깔고, 그 위에 원래 그림 왼쪽 반 · 오른쪽 반.
    //   앞발이 땅에 내려가면 그쪽 반을 흐려서 잘린 네모 가장자리가 안 보이게 (앞발이 하늘에 있으면 앞발이 덮음)
    headInner.add(scene.add.image(0, 0, softHeadKey(scene)).setOrigin(0.5, 0).setScale(1 / A.tex));
    const tw = scene.textures.get(SKY_KEYS.head).getSourceImage().width;
    const th = scene.textures.get(SKY_KEYS.head).getSourceImage().height;
    for (const s of ["L", "R"] as const) {
      const half = scene.add.image(0, 0, SKY_KEYS.head).setOrigin(0.5, 0).setScale(1 / A.tex);
      half.setCrop(s === "L" ? 0 : tw / 2, 0, tw / 2, th);
      headSides[s] = half;
      headInner.add(half);
    }
    headFlash = flashOf(scene, SKY_KEYS.head, 0.5, 0);
    headInner.add(headFlash);
    for (const e of A.eyes) {
      // 반투명 눈꺼풀: 눈 위쪽에서 아래로 내려옴 (scaleY)
      const g = scene.add.graphics();
      g.fillStyle(SKY_COLORS.lid, 0.88);
      g.fillEllipse(0, A.lidH / 2, A.lidW, A.lidH);
      g.lineStyle(10, 0x15123a, 0.75);
      g.beginPath();
      g.arc(0, A.lidH / 2, A.lidW / 2 - 4, Math.PI * 0.15, Math.PI * 0.85, false);
      g.strokePath();
      g.setPosition(e.x, e.y - A.lidH / 2).setRotation(e.rot).setScale(1, 0);
      lids.push(g);
      headInner.add(g);
    }
    for (const s of ["L", "R"] as const) {
      const key = s === "L" ? SKY_KEYS.pawL : SKY_KEYS.pawR;
      paws[s].add(scene.add.image(0, 0, key).setOrigin(0.5, 0).setScale(1 / A.tex));
      pawFlash[s] = flashOf(scene, key, 0.5, 0);
      paws[s].add(pawFlash[s]!);
    }
  } else {
    // 그림을 못 불러옴: 예전 코드 실루엣 (원본 px 에 맞게 키움)
    const old = makeSkyHead(scene);
    old.root.setPosition(0, 470).setScale(2.4);
    headInner.add(old.root);
    for (const s of ["L", "R"] as const) {
      const p = makeSkyPaw(scene, s === "L" ? -1 : 1, false).setPosition(0, 560).setScale(3.4);
      paws[s].add(p);
    }
  }
  const ledge = scene.add.graphics();
  // 약해짐 가림: 둥근 그라데이션 (가운데 불투명 → 가장자리 투명) — 잘린 머리 그림의 네모 가장자리를 숨김
  let weakMask: Phaser.GameObjects.Image | undefined;
  if (art) {
    const key = "boss30_weakmask";
    if (!scene.textures.exists(key)) {
      const c = scene.textures.createCanvas(key, 256, 256);
      const ctx = c!.getContext();
      const g = ctx.createRadialGradient(128, 128, 60, 128, 128, 128);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.75, "rgba(255,255,255,0.9)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      c!.refresh();
    }
    weakMask = scene.make.image({ key, add: false });
  }
  const rig: SkyRig = {
    art, head, headInner, headSides, lids, mouthBreath, headFlash, paws, pawFlash, ledge, weakMask,
    destroy() {
      weakMask?.destroy();
      head.destroy();
      paws.L.destroy();
      paws.R.destroy();
      ledge.destroy();
    },
  };
  return rig;
}

/** 땅에 놓인 앞발 (원점 = 발 가운데 아래쪽) */
export function makeGroundPaw(scene: Phaser.Scene, side: "L" | "R"): { root: Phaser.GameObjects.Container; flash?: Phaser.GameObjects.Image } {
  if (!skyArtReady()) return { root: makeSkyPaw(scene, side === "L" ? -1 : 1, false).setScale(0.78) };
  const src = side === "L" ? SKY_KEYS.pawL : SKY_KEYS.pawR;
  // 땅의 앞발: 잘린 팔·날개 가장자리가 네모로 보이지 않게 발 둘레만 부드럽게 (한 번만 만들어 둠)
  const ox = side === "L" ? 0.43 : 0.57;
  const oy = 0.62;
  const key = `${src}_ground`;
  if (!scene.textures.exists(key)) {
    const im = scene.textures.get(src).getSourceImage() as HTMLImageElement;
    const w = im.width;
    const h = im.height;
    const c = scene.textures.createCanvas(key, w, h)!;
    const ctx = c.getContext();
    ctx.drawImage(im, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    ctx.save();
    ctx.translate(w * ox, h * oy);
    ctx.scale(1, 0.92);
    const r = w * 0.5;
    const g = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.6, "rgba(255,255,255,0.95)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-w, -h, w * 2, h * 2);
    ctx.restore();
    c.refresh();
    c.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  const img = scene.add.image(0, 0, key).setOrigin(ox, oy).setScale(1 / SKY_ART.tex);
  const flash = flashOf(scene, key, ox, oy);
  const root = scene.add.container(0, 0, [img, flash]).setScale(SKY_ART.groundScale);
  return { root, flash };
}

// ───────────────────────── 예전 코드 실루엣 (그림을 못 불러왔을 때) ─────────────────────────

const OLD = { headW: 400, headH: 250, pawW: 170, pawH: 130 };

/** 별 무늬 하나 (네 갈래 반짝이) */
function star(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillTriangle(x - r * 0.28, y, x + r * 0.28, y, x, y - r);
  g.fillTriangle(x - r * 0.28, y, x + r * 0.28, y, x, y + r);
  g.fillTriangle(x, y - r * 0.28, x, y + r * 0.28, x - r, y);
  g.fillTriangle(x, y - r * 0.28, x, y + r * 0.28, x + r, y);
}

/** 머리 (가운데 0,0 · 위로 목이 화면 밖까지) */
function makeSkyHead(scene: Phaser.Scene): { root: Phaser.GameObjects.Container } {
  const { headW: W, headH: H } = OLD;
  const g = scene.add.graphics();
  g.fillStyle(SKY_COLORS.body2, 1);
  g.fillRect(-W * 0.22, -H * 2.2, W * 0.44, H * 1.9);
  g.fillStyle(SKY_COLORS.mane, 1);
  for (let i = -3; i <= 3; i++) {
    const x = i * W * 0.085;
    g.fillTriangle(x - W * 0.05, -H * 0.32, x + W * 0.05, -H * 0.32, x + i * 6, -H * 0.62 - Math.abs(i) * -4);
  }
  g.fillStyle(SKY_COLORS.horn, 1);
  g.fillTriangle(-W * 0.3, -H * 0.2, -W * 0.18, -H * 0.28, -W * 0.46, -H * 0.72);
  g.fillTriangle(W * 0.3, -H * 0.2, W * 0.18, -H * 0.28, W * 0.46, -H * 0.72);
  g.fillStyle(SKY_COLORS.outline, 1);
  g.fillEllipse(0, 0, W * 0.84 + 10, H * 0.78 + 10);
  g.fillEllipse(0, H * 0.28, W * 0.56 + 10, H * 0.56 + 10);
  g.fillStyle(SKY_COLORS.body, 1);
  g.fillEllipse(0, 0, W * 0.84, H * 0.78);
  g.fillStyle(SKY_COLORS.body2, 1);
  g.fillEllipse(0, H * 0.28, W * 0.56, H * 0.56);
  const spots: [number, number, number, boolean][] = [
    [-0.26, -0.18, 9, false], [0.22, -0.22, 7, true], [-0.08, -0.3, 6, true], [0.3, 0.02, 8, false],
    [-0.33, 0.06, 6, true], [0.1, 0.12, 5, false], [-0.15, 0.2, 5, true], [0.02, -0.1, 4, false],
  ];
  for (const [x, y, r, gold] of spots) star(g, x * W, y * H, r, gold ? SKY_COLORS.starGold : SKY_COLORS.star, 0.9);
  for (const sx of [-1, 1]) {
    g.fillStyle(SKY_COLORS.eye, 1);
    g.fillEllipse(sx * W * 0.19, -H * 0.04, 58, 34);
    g.fillStyle(SKY_COLORS.pupil, 1);
    g.fillEllipse(sx * W * 0.19, -H * 0.04, 12, 30);
  }
  return { root: scene.add.container(0, 0, [g]) };
}

/** 앞발 하나 (가운데 0,0). side: -1 왼발, 1 오른발 */
function makeSkyPaw(scene: Phaser.Scene, side: number, withArm = true): Phaser.GameObjects.Container {
  const { pawW: W, pawH: H } = OLD;
  const g = scene.add.graphics();
  if (withArm) {
    g.fillStyle(SKY_COLORS.body2, 1);
    g.fillRect(-W * 0.28 + side * 8, -H * 3.2, W * 0.56, H * 2.9);
  }
  g.fillStyle(SKY_COLORS.outline, 1);
  g.fillEllipse(0, 0, W + 8, H + 8);
  g.fillStyle(SKY_COLORS.body, 1);
  g.fillEllipse(0, 0, W, H);
  g.fillStyle(SKY_COLORS.belly, 1);
  g.fillEllipse(0, H * 0.12, W * 0.55, H * 0.45);
  g.fillStyle(SKY_COLORS.claw, 1);
  for (let i = -1.5; i <= 1.5; i += 1) {
    const x = i * W * 0.22;
    g.fillTriangle(x - 10, H * 0.36, x + 10, H * 0.36, x + side * 3, H * 0.62);
  }
  star(g, -W * 0.22, -H * 0.12, 6, SKY_COLORS.starGold, 0.9);
  star(g, W * 0.2, -H * 0.2, 5, SKY_COLORS.star, 0.9);
  return scene.add.container(0, 0, [g]);
}

/** 67단계: 화면(게임 캔버스) 크기 W×H 에서 원본 1px 이 화면 몇 px 인지 — 폭 screenW · 난간 높이 screenH 중 작은 쪽 */
export function skyScreenScale(W: number, H: number): number {
  return Math.min((SKY_ART.screenW * W) / SKY_ART.fullW, (SKY_ART.screenH * H) / SKY_ART.railY);
}
