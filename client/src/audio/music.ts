import { audio } from "./engine";

/**
 * 47단계: 배경음악 최종 6곡 (원작곡 8비트, 모두 끝과 처음이 이어지는 루프).
 * - 분위기마다 곡 목록: 낮 · 밤 · 모험은 두 곡을 번갈아 (한 곡이 한 바퀴 다 돌면 다음 곡으로)
 * - 장면(분위기)이 바뀌거나 다음 곡으로 넘어갈 때 2초 동안 부드럽게 바꿔 틂 (크로스페이드)
 * - 곡 파일은 그 곡이 필요할 때 처음 불러옴 (지연 로딩 → 처음 접속이 느려지지 않음)
 * - 파일 주소에 ?v= 버전을 붙여서, 곡을 바꾸면 브라우저가 예전 파일을 쓰지 않음
 * - 크기는 설정의 "배경음" 슬라이더 (engine 의 musicBus)
 * - 브라우저는 첫 입력 전에는 소리를 막으니, 첫 입력(audio.unlock) 때 시작
 * - 화면을 끄거나 다른 앱으로 가면 멈추고 돌아오면 다시 (engine 의 visibilitychange)
 */
export type Mood = "title" | "day" | "night" | "boss" | "adventure" | "off";

/** 곡 파일 버전 (곡을 바꾸면 올림 → 주소가 바뀌어 예전 파일을 다시 쓰지 않음) */
export const BGM_VERSION = 47;

/** 곡 (client/public/assets/audio/bgm) */
export const BGM_SONGS = {
  title_lullaby: "달님 자장가",
  day_a_village: "마을 짓는 날",
  day_b_jig: "들판 춤곡",
  night_a_mystic: "신비로운 밤",
  night_b_lantern: "등불 지키기",
  boss_rush: "잠꾸러기 달님 깨어나다",
} as const;
export type SongKey = keyof typeof BGM_SONGS;

/** 분위기별 곡 목록 (두 곡 이상이면 한 바퀴마다 번갈아) — 타이틀 · 직업 선택 · 엔딩 · 끝남 = 자장가, 보스 · 끝판왕 · 결투 = boss_rush */
export const BGM_PLAYLISTS: Record<Exclude<Mood, "off">, SongKey[]> = {
  title: ["title_lullaby"],
  day: ["day_a_village", "day_b_jig"],
  night: ["night_a_mystic", "night_b_lantern"],
  boss: ["boss_rush"],
  adventure: ["day_a_village", "day_b_jig"],
};

export const songUrl = (k: SongKey) => `assets/audio/bgm/${k}.mp3?v=${BGM_VERSION}`;

export const BGM = {
  /** 곡이 바뀔 때 교차 시간 (초) */
  fadeSec: 2,
  /** 곡 볼륨 (모두 -16 LUFS 로 맞춰져 있음 · 효과음과 어울리게 조금 줄임) */
  gain: 0.55,
  /** 디코딩해 둔 곡은 최근 이만큼만 (폰 메모리 · 낮 두 곡을 번갈아도, 보스 → 원래 곡으로 돌아가도 다시 안 불러오게 3곡) */
  keepDecoded: 3,
  /** 한 바퀴 끝났는지 보는 간격 (ms) */
  checkMs: 500,
};

interface Playing {
  mood: Exclude<Mood, "off">;
  song: SongKey;
  /** 한 바퀴 길이 (초) */
  dur: number;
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
  /** 분위기마다 지금 몇 번째 곡인지 (다른 분위기에 갔다 와도 이어서) */
  private turn: Partial<Record<Mood, number>> = {};
  /** 테스트 · 확인용: 한 바퀴를 이 초로 줄임 (번갈아 틀기 확인) */
  testLoopSec = 0;

  constructor() {
    audio.onUnlock(() => void this.apply());
    // 한 바퀴 다 돌면 같은 분위기의 다음 곡으로 (오디오 시계 기준 → 화면을 꺼 둔 동안은 안 셈)
    setInterval(() => this.checkLoop(), BGM.checkMs);
  }

  private songFor(mood: Exclude<Mood, "off">): SongKey {
    const list = BGM_PLAYLISTS[mood];
    return list[(this.turn[mood] ?? 0) % list.length];
  }

  private checkLoop() {
    const p = this.playing;
    const ctx = audio.ctx;
    if (!p || !ctx || p.mood !== this.mood || BGM_PLAYLISTS[p.mood].length < 2) return;
    const len = this.testLoopSec > 0 ? this.testLoopSec : p.dur;
    if (ctx.currentTime - p.startedAt < len - BGM.fadeSec) return;
    this.turn[p.mood] = (this.turn[p.mood] ?? 0) + 1;
    p.startedAt = Infinity; // 다음 곡을 불러오는 동안 또 넘기지 않게
    void this.apply(true);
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
    return this.playing ? songUrl(this.playing.song) : "";
  }

  /** 지금 나오는 곡 (테스트 · 확인용) */
  get playingSong(): SongKey | "" {
    return this.playing?.song ?? "";
  }

  /** next: 같은 분위기에서 다음 곡으로 넘어감 */
  private async apply(next = false) {
    const ctx = audio.ctx;
    if (!ctx) return;
    const mood = this.mood;
    const my = ++this.seq;
    if (this.playing?.mood === mood && !next) return;
    if (mood === "off") {
      this.fadeOut();
      return;
    }
    const song = this.songFor(mood);
    if (next && this.playing?.song === song) return;
    const url = songUrl(song);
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
    this.playing = { mood, song, dur: buf.duration, src, gain, startedAt: t };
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
