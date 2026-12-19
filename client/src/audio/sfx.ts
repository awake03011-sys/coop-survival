import { audio } from "./engine";

/**
 * 효과음 (모두 코드로 합성).
 * 소리 하나 = 짧은 음(tone) 과 노이즈(noise) 몇 개를 겹친 것. 숫자만 바꿔서 느낌을 조절할 수 있다.
 */

type Wave = OscillatorType;

interface ToneOpts {
  type?: Wave;
  freq: number;
  /** 끝 주파수 (지정하면 미끄러지듯 변함) */
  to?: number;
  dur: number;
  vol?: number;
  attack?: number;
  delay?: number;
  /** 저역 통과 필터 주파수 */
  lowpass?: number;
}

interface NoiseOpts {
  dur: number;
  vol?: number;
  filter?: BiquadFilterType;
  freq?: number;
  to?: number;
  q?: number;
  attack?: number;
  delay?: number;
}

function envelope(gain: GainNode, start: number, attack: number, dur: number, vol: number) {
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
}

function tone(o: ToneOpts, volMul: number) {
  const ctx = audio.ctx!;
  const start = ctx.currentTime + (o.delay ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, start);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, start + o.dur);
  const gain = ctx.createGain();
  envelope(gain, start, o.attack ?? 0.005, o.dur, Math.max(0.0002, (o.vol ?? 0.3) * volMul));
  let node: AudioNode = osc;
  if (o.lowpass) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = o.lowpass;
    osc.connect(f);
    node = f;
  }
  node.connect(gain).connect(audio.sfxBus!);
  osc.start(start);
  osc.stop(start + o.dur + 0.05);
}

function noise(o: NoiseOpts, volMul: number) {
  const ctx = audio.ctx!;
  const buf = audio.noise!;
  const start = ctx.currentTime + (o.delay ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const offset = Math.random() * (buf.duration - o.dur - 0.05);
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter ?? "bandpass";
  filter.frequency.setValueAtTime(o.freq ?? 1000, start);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, start + o.dur);
  filter.Q.value = o.q ?? 1;
  const gain = ctx.createGain();
  envelope(gain, start, o.attack ?? 0.003, o.dur, Math.max(0.0002, (o.vol ?? 0.3) * volMul));
  src.connect(filter).connect(gain).connect(audio.sfxBus!);
  src.start(start, Math.max(0, offset), o.dur + 0.05);
}

/**
 * 11단계: Ninja Adventure 효과음 파일로 바꾼 소리 (이름 → 파일, 볼륨).
 * 파일을 아직 못 불러왔거나 실패하면 아래 생성음으로 대신한다. 볼륨은 설정의 효과음 볼륨(sfxBus)을 그대로 따른다.
 */
const SAMPLES: Record<string, { url: string; vol: number }> = {
  swing: { url: "assets/audio/sfx/swing.wav", vol: 0.45 },
  monsterHit: { url: "assets/audio/sfx/monster_hit.wav", vol: 0.55 },
  playerHurt: { url: "assets/audio/sfx/player_hurt.wav", vol: 0.7 },
  explosion: { url: "assets/audio/sfx/explosion.wav", vol: 0.8 },
  heal: { url: "assets/audio/sfx/heal.wav", vol: 0.55 },
  powerUp: { url: "assets/audio/sfx/power_up.wav", vol: 0.6 },
  skill: { url: "assets/audio/sfx/skill.wav", vol: 0.6 },
  shoot: { url: "assets/audio/sfx/shoot.wav", vol: 0.35 },
};
audio.onUnlock(() => Object.values(SAMPLES).forEach((s) => void audio.load(s.url)));

function playSample(buf: AudioBuffer, vol: number) {
  const ctx = audio.ctx!;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  // 같은 소리가 반복돼도 덜 지루하게 음높이를 살짝 흔듦
  src.playbackRate.value = 0.94 + Math.random() * 0.12;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(gain).connect(audio.sfxBus!);
  src.start();
}

/** 같은 소리가 너무 빨리 겹치지 않게 (포탑 여러 개 등) */
const lastPlayed = new Map<string, number>();
function play(name: string, minGapMs: number, volMul: number, fn: (v: number) => void) {
  if (!audio.ready || volMul <= 0.01) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -Infinity) < minGapMs) return;
  lastPlayed.set(name, now);
  const sample = SAMPLES[name];
  const buf = sample && audio.buffer(sample.url);
  if (buf) playSample(buf, sample.vol * volMul);
  else fn(volMul);
}

/** 효과음 목록. vol: 거리 등에 따른 추가 배율 (0~1) */
export const sfx = {
  /** 나무 베기: 둔탁한 "턱" */
  chopWood(vol = 1) {
    play("chopWood", 40, vol, (v) => {
      tone({ type: "sine", freq: 190, to: 80, dur: 0.12, vol: 0.5 }, v);
      noise({ dur: 0.07, freq: 900, q: 2, vol: 0.35 }, v);
    });
  },
  /** 돌/광석 캐기: 단단한 "깡" */
  mineStone(vol = 1, metallic = false) {
    play("mineStone", 40, vol, (v) => {
      tone({ type: "square", freq: metallic ? 1500 : 1100, to: metallic ? 1300 : 700, dur: metallic ? 0.18 : 0.06, vol: 0.12, lowpass: 3000 }, v);
      if (metallic) tone({ type: "sine", freq: 2400, dur: 0.25, vol: 0.08 }, v);
      noise({ dur: 0.06, filter: "highpass", freq: 2200, vol: 0.3 }, v);
    });
  },
  /** 휘두르기 (내 공격) */
  swing(vol = 1) {
    play("swing", 60, vol, (v) => noise({ dur: 0.12, freq: 500, to: 2200, q: 1.5, vol: 0.12, attack: 0.03 }, v));
  },
  /** 몬스터 피격: "퍽" */
  monsterHit(vol = 1) {
    play("monsterHit", 35, vol, (v) => {
      noise({ dur: 0.09, filter: "lowpass", freq: 1400, vol: 0.45 }, v);
      tone({ type: "square", freq: 200, to: 90, dur: 0.09, vol: 0.15, lowpass: 1200 }, v);
    });
  },
  /** 몬스터 사망: 낮게 꺼지는 소리 + 먼지 */
  monsterDie(vol = 1) {
    play("monsterDie", 60, vol, (v) => {
      tone({ type: "sawtooth", freq: 320, to: 55, dur: 0.45, vol: 0.2, lowpass: 900 }, v);
      noise({ dur: 0.35, filter: "lowpass", freq: 1200, to: 200, vol: 0.3, delay: 0.03 }, v);
    });
  },
  /** 내가 맞음 */
  playerHurt(vol = 1) {
    play("playerHurt", 80, vol, (v) => {
      tone({ type: "square", freq: 170, to: 70, dur: 0.18, vol: 0.2, lowpass: 900 }, v);
      noise({ dur: 0.12, filter: "lowpass", freq: 700, vol: 0.35 }, v);
    });
  },
  /** 건물 설치 시작: 망치 "탁" */
  buildPlace(vol = 1) {
    play("buildPlace", 50, vol, (v) => {
      tone({ type: "triangle", freq: 420, to: 300, dur: 0.06, vol: 0.25 }, v);
      noise({ dur: 0.04, freq: 1800, q: 3, vol: 0.2 }, v);
    });
  },
  /** 건설 완료: 밝은 3음 */
  buildDone(vol = 1) {
    play("buildDone", 120, vol, (v) => {
      [523.25, 659.25, 783.99].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.22, vol: 0.22, delay: i * 0.07 }, v));
      tone({ type: "sine", freq: 1567.98, dur: 0.4, vol: 0.06, delay: 0.21 }, v);
    });
  },
  /** 화살 발사 */
  shoot(vol = 1) {
    play("shoot", 50, vol, (v) => noise({ dur: 0.08, filter: "highpass", freq: 2500, to: 5000, vol: 0.15 }, v));
  },
  /** 스킬 사용: 위로 올라가는 반짝임 */
  skill(vol = 1) {
    play("skill", 100, vol, (v) => {
      tone({ type: "triangle", freq: 330, to: 990, dur: 0.28, vol: 0.2 }, v);
      tone({ type: "sine", freq: 1320, dur: 0.35, vol: 0.07, delay: 0.12 }, v);
      noise({ dur: 0.25, freq: 3000, to: 6000, vol: 0.06 }, v);
    });
  },
  /** 회복 / 먹기 */
  heal(vol = 1) {
    play("heal", 120, vol, (v) => {
      tone({ type: "sine", freq: 660, dur: 0.12, vol: 0.18 }, v);
      tone({ type: "sine", freq: 880, dur: 0.18, vol: 0.18, delay: 0.08 }, v);
    });
  },
  /** 곧 밤 (낮 10초 남음): 종 두 번 */
  nightSoon() {
    play("nightSoon", 2000, 1, (v) => {
      for (const d of [0, 0.45]) {
        tone({ type: "sine", freq: 880, dur: 0.9, vol: 0.18, delay: d }, v);
        tone({ type: "sine", freq: 1760 * 1.003, dur: 0.6, vol: 0.05, delay: d }, v);
      }
    });
  },
  /** 밤 시작 경고: 낮고 불안한 뿔나팔 */
  nightStart() {
    play("nightStart", 2000, 1, (v) => {
      tone({ type: "sawtooth", freq: 110, dur: 1.6, vol: 0.22, attack: 0.25, lowpass: 600 }, v);
      tone({ type: "sawtooth", freq: 116.5, dur: 1.6, vol: 0.16, attack: 0.3, lowpass: 500 }, v);
      tone({ type: "sawtooth", freq: 82.4, dur: 1.2, vol: 0.18, attack: 0.2, lowpass: 400, delay: 0.9 }, v);
      noise({ dur: 1.4, filter: "lowpass", freq: 300, vol: 0.12, attack: 0.4 }, v);
    });
  },
  /** 아침: 올라가는 밝은 화음 */
  dawn() {
    play("dawn", 2000, 1, (v) => {
      [392, 493.88, 587.33, 783.99].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.6, vol: 0.15, delay: i * 0.12 }, v));
    });
  },
  /** 버튼 누름 */
  click() {
    play("click", 30, 1, (v) => tone({ type: "sine", freq: 700, to: 900, dur: 0.05, vol: 0.12 }, v));
  },
  /** 폭발 (폭발 함정, 대포, 보스 내려찍기) */
  explosion(vol = 1) {
    play("explosion", 60, vol, (v) => {
      noise({ dur: 0.6, filter: "lowpass", freq: 1800, to: 120, vol: 0.6 }, v);
      tone({ type: "sine", freq: 90, to: 35, dur: 0.5, vol: 0.45 }, v);
    });
  },
  /** 대포 발사 */
  cannon(vol = 1) {
    play("cannon", 80, vol, (v) => {
      tone({ type: "sine", freq: 140, to: 50, dur: 0.25, vol: 0.4 }, v);
      noise({ dur: 0.2, filter: "lowpass", freq: 900, vol: 0.35 }, v);
    });
  },
  /** 마법 번개 */
  zap(vol = 1) {
    play("zap", 60, vol, (v) => {
      tone({ type: "sawtooth", freq: 1800, to: 400, dur: 0.15, vol: 0.12, lowpass: 5000 }, v);
      noise({ dur: 0.12, filter: "highpass", freq: 4000, vol: 0.15 }, v);
    });
  },
  /** 적이 화살을 쏨 (해골 궁수): 메마른 "틱" */
  enemyShoot(vol = 1) {
    play("enemyShoot", 70, vol, (v) => {
      tone({ type: "triangle", freq: 900, to: 500, dur: 0.06, vol: 0.12 }, v);
      noise({ dur: 0.06, filter: "highpass", freq: 3000, vol: 0.1 }, v);
    });
  },
  /** 39단계 히든 해금: 낮은 "쿠구구궁" 땅울림 (1.5초, 합성음) */
  rumble(vol = 1) {
    play("rumble", 800, vol, (v) => {
      tone({ type: "sine", freq: 48, to: 36, dur: 1.6, vol: 0.5, attack: 0.15 }, v);
      tone({ type: "triangle", freq: 62, to: 44, dur: 1.4, vol: 0.22, attack: 0.2, lowpass: 300 }, v);
      // 쿠-구-구-궁: 낮은 노이즈 덩어리 네 번
      [0, 0.32, 0.62, 0.95].forEach((d, i) => noise({ dur: i === 3 ? 0.7 : 0.35, filter: "lowpass", freq: 260, to: 90, vol: i === 3 ? 0.5 : 0.35, attack: 0.03, delay: d }, v));
    });
  },
  /** 39단계 히든 해금: 큰 그림이 "드득" 착지 */
  thud(vol = 1) {
    play("thud", 200, vol, (v) => {
      tone({ type: "sine", freq: 120, to: 40, dur: 0.35, vol: 0.5 }, v);
      noise({ dur: 0.12, filter: "lowpass", freq: 1400, to: 300, vol: 0.4 }, v);
      noise({ dur: 0.1, filter: "bandpass", freq: 700, vol: 0.25, delay: 0.07 }, v);
    });
  },
  /** 39단계 히든 해금: 반짝반짝 올라가는 종소리 */
  twinkle(vol = 1) {
    play("twinkle", 300, vol, (v) => {
      [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.5, vol: 0.12, delay: i * 0.09 }, v));
    });
  },
  /** 보스 등장 / 패턴: 낮은 포효 */
  bossRoar(vol = 1) {
    play("bossRoar", 400, vol, (v) => {
      tone({ type: "sawtooth", freq: 70, to: 45, dur: 1.2, vol: 0.35, attack: 0.08, lowpass: 500 }, v);
      tone({ type: "sawtooth", freq: 105, to: 60, dur: 1.0, vol: 0.2, attack: 0.1, lowpass: 700 }, v);
      noise({ dur: 1.0, filter: "lowpass", freq: 600, to: 150, vol: 0.25, attack: 0.1 }, v);
    });
  },
  /** 보스 공격 경고: 짧은 경보 */
  warning(vol = 1) {
    play("warning", 200, vol, (v) => {
      tone({ type: "square", freq: 520, dur: 0.12, vol: 0.08, lowpass: 2000 }, v);
      tone({ type: "square", freq: 390, dur: 0.12, vol: 0.08, lowpass: 2000, delay: 0.14 }, v);
    });
  },
  /** 25단계: 요새 경고 북소리 (둥 둥 둥-둥) */
  drum(vol = 1) {
    play("drum", 1500, vol, (v) => {
      [0, 0.42, 0.84, 1.04].forEach((d, i) => {
        tone({ type: "sine", freq: i === 3 ? 70 : 58, to: 38, dur: 0.38, vol: 0.5, attack: 0.005, delay: d }, v);
        noise({ dur: 0.12, filter: "lowpass", freq: 260, to: 90, vol: 0.3, attack: 0.003, delay: d }, v);
      });
    });
  },
  /** 보스 처치: 승리 팡파레 */
  victory() {
    play("victory", 1000, 1, (v) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.5, vol: 0.2, delay: i * 0.11 }, v));
      tone({ type: "triangle", freq: 1046.5, dur: 1.0, vol: 0.16, delay: 0.5 }, v);
      tone({ type: "triangle", freq: 1318.5, dur: 1.0, vol: 0.12, delay: 0.5 }, v);
    });
  },
  /** 70단계: 궁극기 — 크게 "휘잉~ 짠!" (낮은 울림 + 올라가는 화음) */
  ultBurst(vol = 1) {
    play("ultBurst", 600, vol, (v) => {
      noise({ dur: 0.45, freq: 700, q: 0.8, vol: 0.4 }, v);
      tone({ type: "sine", freq: 70, to: 45, dur: 0.6, vol: 0.55 }, v);
      [392, 523.25, 659.25, 783.99].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.55, vol: 0.22, delay: 0.08 + i * 0.07 }, v));
      tone({ type: "triangle", freq: 1046.5, dur: 0.9, vol: 0.16, delay: 0.38 }, v);
    });
  },
  /** 능력 고름 / 무기 강화 */
  powerUp() {
    play("powerUp", 150, 1, (v) => {
      tone({ type: "triangle", freq: 440, to: 1320, dur: 0.35, vol: 0.2 }, v);
      tone({ type: "sine", freq: 1760, dur: 0.4, vol: 0.08, delay: 0.2 }, v);
    });
  },
  /** 대장간 강화: 망치 두 번 + 반짝 */
  anvil() {
    play("anvil", 300, 1, (v) => {
      for (const d of [0, 0.18]) {
        tone({ type: "square", freq: 1800, to: 1500, dur: 0.2, vol: 0.1, lowpass: 4000, delay: d }, v);
        tone({ type: "sine", freq: 2700, dur: 0.35, vol: 0.06, delay: d }, v);
      }
      tone({ type: "triangle", freq: 880, to: 1760, dur: 0.3, vol: 0.15, delay: 0.4 }, v);
    });
  },
  /** 18단계: 코인 줍기 (짤랑) */
  coin(vol = 1) {
    play("coin", 40, vol, (v) => {
      tone({ type: "square", freq: 1319, dur: 0.07, vol: 0.06, lowpass: 5000 }, v);
      tone({ type: "square", freq: 1976, dur: 0.16, vol: 0.06, lowpass: 5000, delay: 0.06 }, v);
    });
  },
  /** 18단계: 상점에서 사고팔기 (찰랑) */
  cash() {
    play("cash", 80, 1, (v) => {
      for (const [f, d] of [[1568, 0], [1976, 0.05], [2349, 0.1]] as const) tone({ type: "triangle", freq: f, dur: 0.18, vol: 0.1, delay: d }, v);
    });
  },
  /** 41단계 상자 고양이: 3D 냥냥펀치 "뽁" (말랑한 젤리 발바닥) */
  punch3d(vol = 1) {
    play("punch3d", 60, vol, (v) => {
      tone({ type: "sine", freq: 340, to: 170, dur: 0.12, vol: 0.28 }, v);
      tone({ type: "triangle", freq: 900, to: 520, dur: 0.06, vol: 0.08 }, v);
      noise({ dur: 0.05, filter: "lowpass", freq: 1800, vol: 0.12 }, v);
    });
  },
  /** 41단계: "?" 멍해짐 (물음표 뿅) */
  huh(vol = 1) {
    play("huh", 140, vol, (v) => {
      tone({ type: "sine", freq: 520, to: 880, dur: 0.16, vol: 0.1 }, v);
      tone({ type: "sine", freq: 880, to: 700, dur: 0.12, vol: 0.06, delay: 0.14 }, v);
    });
  },
  /** 41단계 차원 발: 그림자가 커지는 동안 위에서 내려오는 "휘이잉" */
  pawFall(vol = 1) {
    play("pawFall", 300, vol, (v) => {
      noise({ dur: 0.8, filter: "bandpass", freq: 500, to: 1600, vol: 0.16, attack: 0.5 }, v);
      tone({ type: "sine", freq: 220, to: 520, dur: 0.8, vol: 0.06, attack: 0.6 }, v);
    });
  },
  /** 41단계 차원 발: 거대한 발이 "쿵" (낮고 둥근 소리 + 땅 울림) */
  pawStomp(vol = 1) {
    play("pawStomp", 200, vol, (v) => {
      tone({ type: "sine", freq: 95, to: 32, dur: 0.6, vol: 0.6 }, v);
      tone({ type: "triangle", freq: 180, to: 60, dur: 0.25, vol: 0.25 }, v);
      noise({ dur: 0.35, filter: "lowpass", freq: 900, to: 120, vol: 0.45 }, v);
    });
  },
  /** 41단계 시점 비틀기: 종이가 "사락" 넘어가며 세상이 기울어짐 */
  paperTilt(vol = 1) {
    play("paperTilt", 500, vol, (v) => {
      for (let i = 0; i < 5; i++) noise({ dur: 0.09, filter: "highpass", freq: 2200 + i * 300, vol: 0.12, delay: i * 0.05 }, v);
      tone({ type: "sine", freq: 300, to: 140, dur: 0.7, vol: 0.12, attack: 0.1 }, v);
      tone({ type: "triangle", freq: 600, to: 1200, dur: 0.5, vol: 0.05, delay: 0.25 }, v);
    });
  },
  /** 41단계 해금: 차원이 열리는 소리 (종이 말림 + 낮게 우우웅 + 맑은 울림) */
  dimension(vol = 1) {
    play("dimension", 800, vol, (v) => {
      for (let i = 0; i < 8; i++) noise({ dur: 0.08, filter: "highpass", freq: 1800 + i * 250, vol: 0.1, delay: i * 0.07 }, v);
      tone({ type: "sine", freq: 110, to: 220, dur: 1.4, vol: 0.25, attack: 0.4 }, v);
      tone({ type: "sine", freq: 165, to: 330, dur: 1.4, vol: 0.12, attack: 0.5 }, v);
      [660, 990, 1320].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.7, vol: 0.06, delay: 0.9 + i * 0.12 }, v));
    });
  },
  /** 41단계 해금: 상자가 "툭" 착지 (종이 상자 소리) */
  boxLand(vol = 1) {
    play("boxLand", 200, vol, (v) => {
      tone({ type: "sine", freq: 160, to: 80, dur: 0.18, vol: 0.4 }, v);
      noise({ dur: 0.08, filter: "bandpass", freq: 900, vol: 0.3 }, v);
      noise({ dur: 0.06, filter: "bandpass", freq: 1400, vol: 0.15, delay: 0.09 }, v);
    });
  },
  /** 42단계 숨은 화가: 붓이 "쓱" (부드러운 바람 + 맑은 울림 세 개) */
  brush(vol = 1) {
    play("brush", 200, vol, (v) => {
      noise({ dur: 0.35, filter: "bandpass", freq: 1200, to: 3200, vol: 0.16, attack: 0.08 }, v);
      [784, 988, 1175].forEach((f, i) => tone({ type: "sine", freq: f, dur: 0.25, vol: 0.06, delay: 0.18 + i * 0.07 }, v));
    });
  },
  /** 42단계: 그림이 물감처럼 녹음 (뽀글 내려가는 소리) */
  melt(vol = 1) {
    play("melt", 300, vol, (v) => {
      for (let i = 0; i < 4; i++) tone({ type: "sine", freq: 700 - i * 110, to: 420 - i * 80, dur: 0.12, vol: 0.07, delay: i * 0.09 }, v);
    });
  },
  /** 42단계 오늘의 영감: 좋은 것 = 반짝 올라감 · 나쁜 것 = 뿅 내려감 (무섭지 않게) · 이상한 것 = 통통 */
  inspire(group: string, vol = 1) {
    play("inspire", 300, vol, (v) => {
      if (group === "good") [660, 880, 1100, 1320].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.18, vol: 0.07, delay: i * 0.07 }, v));
      else if (group === "bad") [700, 560, 440].forEach((f, i) => tone({ type: "sine", freq: f, to: f * 0.85, dur: 0.18, vol: 0.08, delay: i * 0.1 }, v));
      else [520, 780, 520, 990].forEach((f, i) => tone({ type: "square", freq: f, dur: 0.07, vol: 0.03, lowpass: 2400, delay: i * 0.08 }, v));
    });
  },
  /** 42단계 그림 복권: 긁는 소리 (짧은 사각) */
  scratch(vol = 1) {
    play("scratch", 70, vol, (v) => noise({ dur: 0.06, filter: "highpass", freq: 3500, vol: 0.08 }, v));
  },
  /** 42단계 그림 복권: 결과 (당첨 = 딩동, 꽝 = 톡) */
  lotto(win: boolean) {
    play("lotto", 200, 1, (v) => {
      if (win) [784, 988, 1319].forEach((f, i) => tone({ type: "sine", freq: f, dur: 0.3, vol: 0.12, delay: i * 0.1 }, v));
      else tone({ type: "triangle", freq: 520, to: 420, dur: 0.2, vol: 0.1 }, v);
    });
  },
  /** 42단계 해금 "관리자 모드": 타자기 한 글자 (딸깍) */
  typeKey(vol = 1) {
    play("typeKey", 40, vol, (v) => {
      noise({ dur: 0.025, filter: "bandpass", freq: 2600, vol: 0.12 }, v);
      tone({ type: "square", freq: 1800, dur: 0.02, vol: 0.015, lowpass: 3000 }, v);
    });
  },
  /** 42단계 해금: 큰 무지개 붓이 화면을 "쓰으윽" + 맑은 화음 */
  rainbowSweep(vol = 1) {
    play("rainbowSweep", 800, vol, (v) => {
      noise({ dur: 0.9, filter: "bandpass", freq: 600, to: 4200, vol: 0.2, attack: 0.25 }, v);
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.6, vol: 0.06, delay: 0.5 + i * 0.09 }, v));
    });
  },
  /** 43단계 여우신사: 또각또각 발걸음 (구두 소리, 작게) */
  foxStep(vol = 1) {
    play("foxStep", 120, vol, (v) => {
      tone({ type: "triangle", freq: 1250, to: 900, dur: 0.05, vol: 0.06 }, v);
      noise({ dur: 0.03, filter: "bandpass", freq: 2200, vol: 0.06 }, v);
    });
  },
  /** 43단계: "흠~" (낮게 올라갔다 내려오는 콧소리) */
  foxHum(vol = 1) {
    play("foxHum", 400, vol, (v) => {
      tone({ type: "sine", freq: 220, to: 262, dur: 0.22, vol: 0.12, attack: 0.05 }, v);
      tone({ type: "sine", freq: 262, to: 196, dur: 0.32, vol: 0.1, delay: 0.2 }, v);
    });
  },
  /** 43단계: 나비넥타이 고치기 "샥" + 반짝 (신사의 품격 · 해금) */
  tieSparkle(vol = 1) {
    play("tieSparkle", 300, vol, (v) => {
      noise({ dur: 0.12, filter: "bandpass", freq: 2600, to: 1800, vol: 0.1 }, v);
      [1175, 1568, 2093].forEach((f, i) => tone({ type: "sine", freq: f, dur: 0.22, vol: 0.06, delay: 0.1 + i * 0.07 }, v));
    });
  },
  /** 43단계 지목: 손가락 "띵" */
  foxPoint(vol = 1) {
    play("foxPoint", 90, vol, (v) => tone({ type: "triangle", freq: 1480, to: 1760, dur: 0.08, vol: 0.06 }, v));
  },
  /** 43단계 반짝 인사: 반짝 + 통통 (손 흔들기) */
  foxWave(vol = 1) {
    play("foxWave", 300, vol, (v) => {
      [880, 1047, 880, 1047].forEach((f, i) => tone({ type: "sine", freq: f, dur: 0.1, vol: 0.07, delay: i * 0.11 }, v));
      tone({ type: "triangle", freq: 1760, dur: 0.3, vol: 0.04, delay: 0.45 }, v);
    });
  },
  /** 43단계: 맞았을 때 "푸~" (짧은 바람 빠지는 소리) */
  foxPoo(vol = 1) {
    play("foxPoo", 600, vol, (v) => noise({ dur: 0.28, filter: "lowpass", freq: 900, to: 400, vol: 0.12, attack: 0.03 }, v));
  },
  // ── 43-2단계: 숨은 친구 강화 (새로 만든 소리 · 부드럽고 귀엽게) ──
  /** 떡방아 잔치: 절구 "쿵 · 쿵" + 떡이 통통 떨어지는 소리 */
  tteokParty(vol = 1) {
    play("tteokParty", 600, vol, (v) => {
      [0, 0.22].forEach((d) => {
        tone({ type: "sine", freq: 150, to: 90, dur: 0.18, vol: 0.2, delay: d }, v);
        noise({ dur: 0.06, filter: "lowpass", freq: 700, vol: 0.08, delay: d }, v);
      });
      [784, 659, 880, 698, 988, 784, 1047].forEach((f, i) => tone({ type: "triangle", freq: f, to: f * 0.8, dur: 0.07, vol: 0.06, delay: 0.5 + i * 0.09 }, v));
    });
  },
  /** 깜짝 상자: 상자 속으로 쏙 (종이 바스락 + 내려가는 뿅) */
  boxHide(vol = 1) {
    play("boxHide", 300, vol, (v) => {
      noise({ dur: 0.12, filter: "bandpass", freq: 2400, vol: 0.06 }, v);
      tone({ type: "sine", freq: 900, to: 300, dur: 0.18, vol: 0.1, delay: 0.05 }, v);
    });
  },
  /** 깜짝 상자 "짠!": 올라가는 뿅 + 반짝 화음 */
  boxPop(vol = 1) {
    play("boxPop", 200, vol, (v) => {
      tone({ type: "square", freq: 300, to: 1100, dur: 0.14, vol: 0.06 }, v);
      [1047, 1319, 1568].forEach((f, i) => tone({ type: "sine", freq: f, dur: 0.22, vol: 0.07, delay: 0.12 + i * 0.04 }, v));
    });
  },
  /** 3D라서: 투사체가 옆으로 "슉~" */
  boxDodge(vol = 1) {
    play("boxDodge", 250, vol, (v) => noise({ dur: 0.22, filter: "bandpass", freq: 1800, to: 600, vol: 0.09, attack: 0.02 }, v));
  },
  /** 반짝 인사로 팬이 생김: 두근두근 */
  foxFan(vol = 1) {
    play("foxFan", 400, vol, (v) => {
      [0, 0.2].forEach((d) => {
        tone({ type: "sine", freq: 220, dur: 0.08, vol: 0.12, delay: d }, v);
        tone({ type: "sine", freq: 196, dur: 0.1, vol: 0.1, delay: d + 0.09 }, v);
      });
      tone({ type: "triangle", freq: 1319, dur: 0.25, vol: 0.05, delay: 0.42 }, v);
    });
  },
  /** 팬이 하트를 날리며 사라짐: 작은 하프 내림 */
  fanBye(vol = 1) {
    play("fanBye", 300, vol, (v) => [1568, 1319, 1047, 784].forEach((f, i) => tone({ type: "sine", freq: f, dur: 0.16, vol: 0.06, delay: i * 0.07 }, v)));
  },
  /** 티타임: 차 따르는 쪼르르 */
  /** 48단계 명화 낙하 컷인: 휘릭 + 반짝 세 음 */
  masterCutin(vol = 1) {
    play("masterCutin", 600, vol, (v) => {
      noise({ dur: 0.35, filter: "bandpass", freq: 900, to: 3200, vol: 0.07, attack: 0.03 }, v);
      [784, 988, 1319].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.12, vol: 0.06, delay: 0.25 + i * 0.09 }, v));
    });
  },
  /** 48단계 명화 낙하 "펑!": 낮은 쿵 + 물감 철퍽 */
  masterBoom(vol = 1) {
    play("masterBoom", 400, vol, (v) => {
      tone({ type: "sine", freq: 140, to: 40, dur: 0.5, vol: 0.22 }, v);
      noise({ dur: 0.45, filter: "lowpass", freq: 1400, to: 300, vol: 0.14 }, v);
      [523, 659, 784, 1047].forEach((f, i) => tone({ type: "sine", freq: f, dur: 0.1, vol: 0.04, delay: 0.18 + i * 0.06 }, v));
    });
  },
  teaPour(vol = 1) {
    play("teaPour", 500, vol, (v) => {
      noise({ dur: 0.7, filter: "bandpass", freq: 1200, to: 2200, vol: 0.05, attack: 0.08 }, v);
      [660, 740, 830].forEach((f, i) => tone({ type: "sine", freq: f, dur: 0.06, vol: 0.04, delay: 0.15 + i * 0.18 }, v));
    });
  },
  /** 티타임 효과: 찻잔 "땡~" + 포근한 화음 */
  teaSip(vol = 1) {
    play("teaSip", 400, vol, (v) => {
      tone({ type: "sine", freq: 2093, dur: 0.35, vol: 0.06 }, v);
      [523, 659, 784].forEach((f) => tone({ type: "triangle", freq: f, dur: 0.6, vol: 0.05, delay: 0.05 }, v));
    });
  },
  // ── 45단계: 신사의 결투 (모두 새로 합성) ──
  /** 장갑 던지기: 휙~ */
  duelGlove(vol = 1) {
    play("duelGlove", 200, vol, (v) => {
      noise({ dur: 0.35, vol: 0.18, filter: "bandpass", freq: 600, to: 2400, q: 2 }, v);
      tone({ type: "triangle", freq: 440, to: 880, dur: 0.3, vol: 0.06 }, v);
    });
  },
  /** "FIGHT!": 반짝 올라가는 세 음 + 북 */
  duelFight(vol = 1) {
    play("duelFight", 400, vol, (v) => {
      [523.25, 783.99, 1046.5].forEach((f, i) => tone({ type: "square", freq: f, dur: 0.22, vol: 0.07, delay: i * 0.09, lowpass: 3200 }, v));
      tone({ type: "sine", freq: 140, to: 70, dur: 0.35, vol: 0.3, delay: 0.27 }, v);
      noise({ dur: 0.2, vol: 0.12, filter: "lowpass", freq: 900, delay: 0.27 }, v);
    });
  },
  /** "K.O.!": 내려가는 반짝임 + 통통한 종 */
  duelKO(vol = 1) {
    play("duelKO", 400, vol, (v) => {
      [1318.5, 1046.5, 783.99, 523.25].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.25, vol: 0.08, delay: i * 0.08 }, v));
      tone({ type: "sine", freq: 392, dur: 1.1, vol: 0.14, delay: 0.34 }, v);
      tone({ type: "sine", freq: 588, dur: 0.9, vol: 0.06, delay: 0.34 }, v);
    });
  },
  /** 타격음 (센 기술은 big) */
  duelHit(big = false, vol = 1) {
    play(big ? "duelHitBig" : "duelHit", 40, vol, (v) => {
      noise({ dur: big ? 0.16 : 0.08, vol: big ? 0.3 : 0.2, filter: "bandpass", freq: big ? 900 : 1600, q: 1.2 }, v);
      tone({ type: "sine", freq: big ? 220 : 330, to: big ? 90 : 160, dur: big ? 0.18 : 0.1, vol: big ? 0.3 : 0.2 }, v);
    });
  },
  /** 막기: 통 튕기는 소리 */
  duelBlock(vol = 1) {
    play("duelBlock", 50, vol, (v) => {
      tone({ type: "triangle", freq: 1200, to: 900, dur: 0.12, vol: 0.12 }, v);
      noise({ dur: 0.05, vol: 0.08, filter: "highpass", freq: 3000 }, v);
    });
  },
  /** 장풍 쏘기: 슈욱 */
  duelProj(vol = 1) {
    play("duelProj", 80, vol, (v) => {
      noise({ dur: 0.28, vol: 0.14, filter: "bandpass", freq: 1800, to: 500, q: 3 }, v);
      tone({ type: "sine", freq: 700, to: 1400, dur: 0.2, vol: 0.06 }, v);
    });
  },
  /** 장풍끼리 부딪힘: 퐁! */
  duelClash(vol = 1) {
    play("duelClash", 80, vol, (v) => {
      tone({ type: "sine", freq: 880, to: 1760, dur: 0.14, vol: 0.14 }, v);
      noise({ dur: 0.18, vol: 0.12, filter: "bandpass", freq: 2500, q: 1 }, v);
    });
  },
  /** 필살기 컷인: 반짝 휘이잉 + 화음 */
  duelCutin(vol = 1) {
    play("duelCutin", 500, vol, (v) => {
      noise({ dur: 0.5, vol: 0.12, filter: "bandpass", freq: 400, to: 4000, q: 2 }, v);
      [659.25, 830.61, 987.77, 1318.5].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.6, vol: 0.06, delay: 0.12 + i * 0.05 }, v));
    });
  },
  /** 넥타이 고치며 "흠~" 펑! */
  duelFinish(vol = 1) {
    play("duelFinish", 300, vol, (v) => {
      tone({ type: "sine", freq: 300, to: 260, dur: 0.35, vol: 0.08 }, v);
      tone({ type: "sine", freq: 160, to: 50, dur: 0.45, vol: 0.35, delay: 0.32 }, v);
      noise({ dur: 0.4, vol: 0.2, filter: "lowpass", freq: 1400, delay: 0.32 }, v);
    });
  },
  /** 응원 함성: 와~ (여러 목소리처럼 흔들리는 소리) */
  duelCheer(vol = 1) {
    play("duelCheer", 120, vol, (v) => {
      noise({ dur: 0.45, vol: 0.1, filter: "bandpass", freq: 900, to: 1300, q: 0.8 }, v);
      [330, 392, 494].forEach((f, i) => tone({ type: "sawtooth", freq: f, to: f * 1.12, dur: 0.35, vol: 0.02, delay: i * 0.03, lowpass: 1500 }, v));
    });
  },
  /** 관중의 함성! (응원 게이지 가득) */
  duelRoar(vol = 1) {
    play("duelRoar", 500, vol, (v) => {
      noise({ dur: 1.1, vol: 0.16, filter: "bandpass", freq: 700, to: 1600, q: 0.7 }, v);
      [392, 523.25, 659.25, 783.99].forEach((f, i) => tone({ type: "triangle", freq: f, dur: 0.5, vol: 0.06, delay: 0.1 + i * 0.08 }, v));
    });
  },
  /** 튜토리얼 단계 완료 */
  ding() {
    play("ding", 100, 1, (v) => {
      tone({ type: "sine", freq: 987.77, dur: 0.3, vol: 0.16 }, v);
      tone({ type: "sine", freq: 1318.51, dur: 0.4, vol: 0.12, delay: 0.09 }, v);
    });
  },
};

export type SfxName = keyof typeof sfx;
