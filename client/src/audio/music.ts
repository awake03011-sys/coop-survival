import { audio } from "./engine";

/**
 * 간단한 생성 배경음.
 * - 낮: 밝은 장조 (C–Am–F–G), 부드러운 패드 + 베이스 + 5음계 멜로디가 무작위로 흘러감
 * - 밤: 느린 단조, 낮게 깔리는 드론 + 심장 박동 + 드문드문 불안한 종소리
 * 분위기가 바뀌면 몇 초에 걸쳐 서로 교차한다.
 *
 * 숫자(템포, 화음, 확률)만 바꿔서 분위기를 조절할 수 있다.
 */
export type Mood = "day" | "night" | "off";

interface MoodDef {
  bpm: number;
  /** 한 마디 = 8분음표 8개. 마디마다 화음 하나 (MIDI 번호) */
  chords: number[][];
  /** 멜로디에 쓰는 음 (MIDI) */
  scale: number[];
  /** 8분음표마다 멜로디가 나올 확률 */
  melodyChance: number;
  /** 음 하나의 길이 (초) */
  melodyDecay: number;
  melodyWave: OscillatorType;
  padVol: number;
  bassVol: number;
  melodyVol: number;
}

const MOODS: Record<Exclude<Mood, "off">, MoodDef> = {
  day: {
    bpm: 84,
    chords: [
      [48, 55, 60, 64], // C
      [45, 52, 57, 60], // Am
      [41, 48, 53, 57], // F
      [43, 50, 55, 59], // G
    ],
    scale: [67, 69, 72, 74, 76, 79, 81, 84], // C 장조 5음계
    melodyChance: 0.42,
    melodyDecay: 0.6,
    melodyWave: "triangle",
    padVol: 0.05,
    bassVol: 0.12,
    melodyVol: 0.09,
  },
  night: {
    bpm: 60,
    chords: [
      [45, 52, 57, 60], // Am
      [41, 48, 57, 60], // F(add9 느낌)
      [38, 50, 53, 57], // Dm
      [40, 52, 56, 59], // E (긴장)
    ],
    scale: [69, 70, 72, 76, 77, 81], // A 단조 + b2 (불안)
    melodyChance: 0.14,
    melodyDecay: 2.2,
    melodyWave: "sine",
    padVol: 0.045,
    bassVol: 0.0,
    melodyVol: 0.07,
  },
};

/**
 * 11단계: Ninja Adventure 배경음 (낮: Peaceful, 밤: Tension).
 * 파일을 불러오면 그 분위기는 생성음 대신 파일을 반복 재생하고, 못 불러오면 생성음 그대로.
 * 볼륨은 설정의 배경음 볼륨(musicBus)을 그대로 따른다.
 */
const TRACKS: Record<Exclude<Mood, "off">, string> = {
  day: "assets/audio/music/day.ogg",
  night: "assets/audio/music/night.ogg",
};
/** 파일 음악은 생성음보다 훨씬 크게 녹음돼 있어 줄여서 맞춤 */
const TRACK_GAIN = 0.32;

const midiToFreq = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** 미리 예약해 두는 시간 (초) */
const LOOKAHEAD = 0.25;
const CROSSFADE = 3;

class Music {
  private mood: Mood = "off";
  private timer?: number;
  private nextStepTime = 0;
  private step = 0;
  private melodyIndex = 3;
  /** 분위기별 볼륨 (교차용) */
  private buses = new Map<Mood, GainNode>();
  private drone?: { oscs: OscillatorNode[]; gain: GainNode };
  /** 재생 중인 파일 음악 */
  private tracks = new Map<Mood, AudioBufferSourceNode>();

  constructor() {
    audio.onUnlock(() => {
      if (this.mood !== "off") this.start();
      // 음악 파일을 불러오면 지금 분위기부터 파일로 바꿈
      for (const url of Object.values(TRACKS)) void audio.load(url).then(() => this.mood !== "off" && this.start());
    });
  }

  private trackBuffer(mood: Mood) {
    return mood === "off" ? undefined : audio.buffer(TRACKS[mood]) ?? undefined;
  }

  /** 지금 파일 음악이 나오는지 (테스트·확인용) */
  get playingFile() {
    return this.tracks.has(this.mood);
  }

  /** 분위기에 맞춰 파일 음악 켜고 끄기 (교차) */
  private updateTracks() {
    const ctx = audio.ctx!;
    const t = ctx.currentTime;
    for (const m of ["day", "night"] as const) {
      const playing = this.tracks.get(m);
      const buf = this.trackBuffer(m);
      if (m === this.mood && buf && !playing) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = ctx.createGain();
        g.gain.value = TRACK_GAIN;
        src.connect(g).connect(this.bus(m));
        src.start(t);
        this.tracks.set(m, src);
      } else if (m !== this.mood && playing) {
        playing.stop(t + CROSSFADE + 0.1);
        this.tracks.delete(m);
      }
    }
  }

  /** 분위기 바꾸기 (같으면 아무것도 안 함) */
  setMood(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    if (!audio.ctx) return; // 오디오가 켜지면 onUnlock 에서 시작
    this.start();
  }

  get currentMood() {
    return this.mood;
  }

  private start() {
    const ctx = audio.ctx!;
    const t = ctx.currentTime;
    // 모든 분위기 버스를 목표 볼륨으로 천천히
    for (const m of ["day", "night"] as const) {
      const bus = this.bus(m);
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.linearRampToValueAtTime(m === this.mood ? 1 : 0, t + CROSSFADE);
    }
    this.updateTracks();
    this.updateDrone();
    if (this.mood === "off") {
      window.clearInterval(this.timer);
      this.timer = undefined;
      return;
    }
    if (this.timer === undefined) {
      this.nextStepTime = t + 0.1;
      this.step = 0;
      this.timer = window.setInterval(() => this.schedule(), 50);
    } else {
      // 새 분위기는 다음 마디 처음부터
      this.step = Math.ceil(this.step / 8) * 8;
    }
  }

  private bus(mood: Mood): GainNode {
    let bus = this.buses.get(mood);
    if (!bus) {
      bus = audio.ctx!.createGain();
      bus.gain.value = 0;
      bus.connect(audio.musicBus!);
      this.buses.set(mood, bus);
    }
    return bus;
  }

  /** 밤에만 깔리는 낮은 드론 */
  private updateDrone() {
    const ctx = audio.ctx!;
    const t = ctx.currentTime;
    if (this.mood === "night" && !this.drone && !this.trackBuffer("night")) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.06, t + CROSSFADE);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 260;
      // 필터가 천천히 열렸다 닫히는 LFO
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 120;
      lfo.connect(lfoGain).connect(filter.frequency);
      const oscs = [55, 55.4, 82.4].map((f) => {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = f;
        o.connect(filter);
        o.start(t);
        return o;
      });
      lfo.start(t);
      oscs.push(lfo);
      filter.connect(gain).connect(this.bus("night"));
      this.drone = { oscs, gain };
    } else if ((this.mood !== "night" || this.trackBuffer("night")) && this.drone) {
      const d = this.drone;
      d.gain.gain.cancelScheduledValues(t);
      d.gain.gain.setValueAtTime(d.gain.gain.value, t);
      d.gain.gain.linearRampToValueAtTime(0, t + CROSSFADE);
      d.oscs.forEach((o) => o.stop(t + CROSSFADE + 0.1));
      this.drone = undefined;
    }
  }

  private schedule() {
    const ctx = audio.ctx;
    if (!ctx || this.mood === "off") return;
    // 탭이 오래 멈췄다 돌아오면 밀린 음을 한꺼번에 치지 않게
    if (this.nextStepTime < ctx.currentTime - 0.5) this.nextStepTime = ctx.currentTime + 0.05;
    const def = MOODS[this.mood];
    const stepDur = 60 / def.bpm / 2; // 8분음표
    // 파일 음악이 나오는 분위기면 생성음은 쉼
    const silent = !!this.trackBuffer(this.mood);
    while (this.nextStepTime < ctx.currentTime + LOOKAHEAD) {
      if (!silent) this.playStep(def, this.step, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.step++;
    }
  }

  private playStep(def: MoodDef, step: number, t: number, stepDur: number) {
    const bus = this.bus(this.mood);
    const bar = Math.floor(step / 8) % def.chords.length;
    const pos = step % 8;
    const chord = def.chords[bar];

    if (pos === 0) {
      // 패드: 마디 전체를 덮는 부드러운 화음
      for (const n of chord.slice(1)) this.note(bus, "sine", midiToFreq(n), t, stepDur * 8.5, def.padVol, 0.6);
    }
    if (def.bassVol > 0 && (pos === 0 || pos === 4)) {
      this.note(bus, "triangle", midiToFreq(chord[0]), t, stepDur * 3, def.bassVol, 0.01);
    }
    if (this.mood === "night" && (pos === 0 || pos === 4)) {
      // 심장 박동: 쿵-쿵
      this.thump(bus, t, 0.16);
      this.thump(bus, t + stepDur * 0.5, 0.1);
    }
    if (Math.random() < def.melodyChance) {
      // 이전 음 근처로 한두 칸 움직이는 멜로디
      this.melodyIndex = Math.min(def.scale.length - 1, Math.max(0, this.melodyIndex + Math.floor(Math.random() * 5) - 2));
      const f = midiToFreq(def.scale[this.melodyIndex]);
      this.note(bus, def.melodyWave, f, t, def.melodyDecay, def.melodyVol, 0.01);
      if (this.mood === "night") this.note(bus, "sine", f * 2.01, t, def.melodyDecay * 0.6, def.melodyVol * 0.25, 0.01);
    }
  }

  private note(bus: GainNode, type: OscillatorType, freq: number, t: number, dur: number, vol: number, attack: number) {
    const ctx = audio.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private thump(bus: GainNode, t: number, vol: number) {
    const ctx = audio.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(70, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(g).connect(bus);
    osc.start(t);
    osc.stop(t + 0.25);
  }
}

export const music = new Music();
