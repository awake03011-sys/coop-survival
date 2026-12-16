import { audio } from "./engine";

/**
 * 44단계: 배경음악 (원작곡 8비트 5곡, 모두 끝과 처음이 이어지는 루프).
 * - 장면(분위기)이 바뀌면 2초 동안 부드럽게 바꿔 틂 (크로스페이드)
 * - 곡 파일은 그 곡이 필요할 때 처음 불러옴 (지연 로딩 → 처음 접속이 느려지지 않음)
 * - 크기는 설정의 "배경음" 슬라이더 (engine 의 musicBus)
 * - 브라우저는 첫 입력 전에는 소리를 막으니, 첫 입력(audio.unlock) 때 시작
 * - 화면을 끄거나 다른 앱으로 가면 멈추고 돌아오면 다시 (engine 의 visibilitychange)
 *
 * (예전 생성음 · 팩 음악 day.ogg / night.ogg 는 지움)
 */
export type Mood = "title" | "day" | "night" | "boss" | "adventure" | "off";

/** 분위기별 곡 (client/public/assets/audio/bgm) */
export const BGM_TRACKS: Record<Exclude<Mood, "off">, { url: string; name: string }> = {
  title: { url: "assets/audio/bgm/1_lullaby.mp3", name: "달님 자장가" },
  day: { url: "assets/audio/bgm/2_day_village.mp3", name: "마을 짓는 날" },
  night: { url: "assets/audio/bgm/3_night_wave.mp3", name: "밤이 왔어요" },
  boss: { url: "assets/audio/bgm/4_boss_moon.mp3", name: "잠꾸러기 달님 깨어나다" },
  adventure: { url: "assets/audio/bgm/5_adventure_field.mp3", name: "들판 모험" },
};

export const BGM = {
  /** 곡이 바뀔 때 교차 시간 (초) */
  fadeSec: 2,
  /** 곡 볼륨 (모두 -16 LUFS 로 맞춰져 있음 · 효과음과 어울리게 조금 줄임) */
  gain: 0.55,
  /** 디코딩해 둔 곡은 최근 이만큼만 (폰 메모리 · 보스 → 원래 곡으로 돌아갈 때 다시 안 불러오게 2곡) */
  keepDecoded: 2,
};

interface Playing {
  mood: Exclude<Mood, "off">;
  src: AudioBufferSourceNode;
  gain: GainNode;
  startedAt: number;
}

class Music {
  private mood: Mood = "off";
  private playing?: Playing;
  /** 가장 최근에 바꾸라고 한 차례 (불러오는 동안 또 바뀌면 옛 요청은 버림) */
  private seq = 0;
  /** 최근에 쓴 곡 주소 (오래된 것부터) — 디코딩 캐시 정리용 */
  private recent: string[] = [];
  /** 테스트 · 확인용: 몇 곡을 불러왔는지 */
  loads: string[] = [];

  constructor() {
    audio.onUnlock(() => void this.apply());
  }

  /** 분위기 바꾸기 (같으면 아무것도 안 함) */
  setMood(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    if (!audio.ctx) return; // 오디오가 켜지면 onUnlock 에서 시작
    void this.apply();
  }

  get currentMood() {
    return this.mood;
  }

  /** 지금 곡이 나오는지 (테스트 · 확인용) */
  get playingFile() {
    return !!this.playing && this.playing.mood === this.mood;
  }

  /** 지금 나오는 곡 주소 (테스트 · 확인용) */
  get playingUrl() {
    return this.playing ? BGM_TRACKS[this.playing.mood].url : "";
  }

  private async apply() {
    const ctx = audio.ctx;
    if (!ctx) return;
    const mood = this.mood;
    const my = ++this.seq;
    if (this.playing?.mood === mood) return;
    if (mood === "off") {
      this.fadeOut();
      return;
    }
    const url = BGM_TRACKS[mood].url;
    // 새 곡을 다 불러올 때까지는 지금 곡을 그대로 (조용한 틈 없이 교차)
    if (!audio.buffer(url)) this.loads.push(url);
    const buf = await audio.load(url);
    if (my !== this.seq || !buf || !audio.ctx) return;
    this.fadeOut();
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(BGM.gain, t + BGM.fadeSec);
    src.connect(gain).connect(audio.musicBus!);
    src.start(t);
    this.playing = { mood, src, gain, startedAt: t };
    this.remember(url);
  }

  /** 지금 곡을 2초 동안 줄이고 멈춤 */
  private fadeOut() {
    const p = this.playing;
    if (!p || !audio.ctx) return;
    this.playing = undefined;
    const t = audio.ctx.currentTime;
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(0.0001, t + BGM.fadeSec);
    p.src.stop(t + BGM.fadeSec + 0.05);
    p.src.onended = () => {
      p.src.disconnect();
      p.gain.disconnect();
    };
  }

  private remember(url: string) {
    this.recent = this.recent.filter((u) => u !== url);
    this.recent.push(url);
    while (this.recent.length > BGM.keepDecoded) audio.forget(this.recent.shift()!);
  }
}

export const music = new Music();
