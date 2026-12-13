import Phaser from "phaser";

/**
 * 13-A: 데미지 숫자 (풀링).
 *
 * 예전에는 때릴 때마다 Text 오브젝트를 만들었는데, Text 는 만들 때마다 캔버스를 그려 GPU 에 올리고
 * 트윈까지 만들어서, 포탑이 몬스터 수십 마리를 때리는 8일차 밤에는 초당 수백 번 반복되어 렉의 주범이었다.
 *
 * 지금은
 * - 숫자 글꼴(0~9, !)을 캔버스에 한 번만 그려 비트맵 글꼴로 등록하고
 * - 미리 만들어 둔 BitmapText 를 돌려 쓰며 (최대 POOL 개, 모자라면 새 숫자는 건너뜀)
 * - 트윈 없이 update() 에서 직접 움직인다.
 */
const CHARS = "0123456789!+-";
// 20단계: 칸을 넉넉히 (테두리까지 들어가게). 예전에는 칸(14px)보다 글자+테두리가 넓고
//         spacing.x 를 음수로 줘서 그림을 잘못 잘라 숫자가 잘려 보였다.
const CW = 20;
const CH = 28;
/** 화면에 그릴 때 글자 사이 (칸이 넓어진 만큼 당김) */
const LETTER_SPACING = -6;
const FONT = "dmg_font2";
const POOL = 40;
/** 이 개수 넘게 떠 있으면 남이 낸 작은 숫자는 건너뜀 */
const SOFT_CAP = 26;
const LIFE_MS = 850;

interface Live {
  t: Phaser.GameObjects.BitmapText;
  t0: number;
  x: number;
  y: number;
  dx: number;
  start: number;
  base: number;
}

export class DamageNumbers {
  private free: Phaser.GameObjects.BitmapText[] = [];
  private live: Live[] = [];
  private ready = false;

  constructor(private scene: Phaser.Scene) {
    this.build();
  }

  private build() {
    const scene = this.scene;
    if (!scene.textures.exists(FONT)) {
      const canvas = scene.textures.createCanvas(FONT, CW * CHARS.length, CH);
      if (!canvas) return;
      const ctx = canvas.getContext();
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      for (let i = 0; i < CHARS.length; i++) {
        const cx = i * CW + CW / 2;
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#000000";
        ctx.strokeText(CHARS[i], cx, CH / 2 + 1);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(CHARS[i], cx, CH / 2 + 1);
      }
      canvas.refresh();
    }
    if (!scene.cache.bitmapFont.exists(FONT)) {
      const entry = Phaser.GameObjects.RetroFont.Parse(scene, { image: FONT, width: CW, height: CH, chars: CHARS, charsPerRow: CHARS.length, "offset.x": 0, "offset.y": 0, "spacing.x": 0, "spacing.y": 0, lineSpacing: 0 });
      if (!entry) return;
      scene.cache.bitmapFont.add(FONT, entry as unknown as Phaser.Types.GameObjects.BitmapText.BitmapFontData & { data: never });
    }
    this.ready = true;
  }

  /** 지금 떠 있는 숫자 수 (테스트·확인용) */
  get active() {
    return this.live.length;
  }

  /** 숫자 하나 띄우기. 그릴 수 없으면 false (호출한 쪽이 건너뜀) */
  show(x: number, y: number, text: string, color: string, big: boolean, important: boolean, now: number): boolean {
    if (!this.ready || !/^[0-9!+-]+$/.test(text)) return false;
    if (this.live.length >= POOL || (!important && this.live.length >= SOFT_CAP)) return false;
    let t = this.free.pop();
    if (!t) {
      t = this.scene.add.bitmapText(0, 0, FONT, "").setOrigin(0.5).setDepth(961).setLetterSpacing(LETTER_SPACING);
    }
    const start = big ? 1.6 : 1.2;
    const px = x + Phaser.Math.Between(-8, 8);
    const base = big ? 1 : 0.72; // 글꼴은 18px 로 그려 둠 → 보통 13px / 큰 숫자 18px
    t.setText(text).setTint(Phaser.Display.Color.HexStringToColor(color).color).setPosition(px, y).setScale(start * base).setAlpha(1).setVisible(true);
    this.live.push({ t, t0: now, x: px, y, dx: Phaser.Math.Between(-10, 10), start, base });
    return true;
  }

  /** 매 프레임: 튀어오르며 줄어들고 → 떠오르며 사라짐 */
  update(now: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i];
      const age = now - l.t0;
      if (age >= LIFE_MS) {
        l.t.setVisible(false);
        this.free.push(l.t);
        this.live[i] = this.live[this.live.length - 1];
        this.live.pop();
        continue;
      }
      // 0~140ms: 1.2(1.6) → 1 (Back.Out 비슷하게 살짝 넘쳤다 돌아옴)
      const a = Math.min(1, age / 140);
      const back = 1 + 1.7 * Math.pow(a - 1, 3) + 0.7 * Math.pow(a - 1, 2);
      const scale = l.base * (l.start + (1 - l.start) * Math.min(1.15, back));
      // 200ms 뒤 650ms 동안 위로 34px, 옆으로, 투명해짐 (Cubic.In)
      const f = Math.max(0, Math.min(1, (age - 200) / 650));
      const e = f * f * f;
      l.t.setScale(scale).setPosition(l.x + l.dx * e, l.y - 34 * e).setAlpha(1 - e);
    }
  }
}
