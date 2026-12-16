import { onSettingsChange } from "../settings";

/**
 * Web Audio 공용 엔진: AudioContext 와 효과음/배경음 볼륨 버스.
 * 효과음은 오실레이터 · 노이즈 · 소리 파일 (sfx.ts), 배경음은 mp3 곡 (music.ts, 44단계).
 *
 * 브라우저는 사용자가 화면을 누르기 전에는 소리를 막으므로, 첫 클릭/키 입력 때 unlock() 한다.
 */
class AudioEngine {
  ctx?: AudioContext;
  sfxBus?: GainNode;
  musicBus?: GainNode;
  private noiseBuffer?: AudioBuffer;
  private sfxVolume = 0.7;
  private musicVolume = 0.4;
  private unlockListeners: (() => void)[] = [];
  /** 11단계: 소리 파일 (Ninja Adventure) 디코딩 결과. 실패하면 null → 생성음으로 대신 */
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private loaded = new Map<string, AudioBuffer | null>();

  constructor() {
    onSettingsChange((s) => {
      this.sfxVolume = s.sfxVolume;
      this.musicVolume = s.musicVolume;
      this.applyVolumes();
    });
    // 첫 입력에서 자동으로 소리 켜기
    const unlock = () => this.unlock();
    window.addEventListener("pointerdown", unlock, { capture: true });
    window.addEventListener("keydown", unlock, { capture: true });
    // 44단계: 폰에서 화면을 끄거나 다른 앱으로 가면 소리(배경음 · 효과음) 멈춤, 돌아오면 다시
    const onVisible = () => {
      if (!this.ctx) return;
      if (document.hidden) {
        this.pausedByHide = true;
        if (this.ctx.state === "running") void this.ctx.suspend();
      } else if (this.pausedByHide) {
        this.pausedByHide = false;
        void this.ctx.resume();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pagehide", () => {
      if (this.ctx?.state === "running") {
        this.pausedByHide = true;
        void this.ctx.suspend();
      }
    });
    window.addEventListener("pageshow", onVisible);
  }

  /** 44단계: 화면이 숨겨져서 멈춘 상태인지 */
  pausedByHide = false;

  /** 사용자 입력 안에서 호출: 오디오 시작 (이미 켜져 있으면 아무것도 안 함) */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor() as AudioContext;
      const master = this.ctx.createDynamicsCompressor(); // 여러 소리가 겹쳐도 찢어지지 않게
      master.threshold.value = -12;
      master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus.connect(master);
      this.musicBus.connect(master);
      this.applyVolumes();
      this.unlockListeners.forEach((fn) => fn());
    }
    if (this.ctx.state === "suspended" && !document.hidden) void this.ctx.resume();
  }

  /** 오디오가 켜지면 호출 (이미 켜져 있으면 바로) */
  onUnlock(fn: () => void) {
    if (this.ctx) fn();
    else this.unlockListeners.push(fn);
  }

  get ready() {
    return !!this.ctx && this.ctx.state === "running";
  }

  get now() {
    return this.ctx?.currentTime ?? 0;
  }

  /** 소리 파일 불러오기 (한 번만). 오디오가 켜진 뒤에만 */
  load(url: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(url);
    if (!p) {
      const ctx = this.ctx;
      if (!ctx) return Promise.resolve(null);
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((data) => new Promise<AudioBuffer>((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
        .catch(() => null)
        .then((buf) => {
          this.loaded.set(url, buf);
          return buf;
        });
      this.buffers.set(url, p);
    }
    return p;
  }

  /** 44단계: 불러온 소리를 잊기 (배경음 곡은 디코딩하면 커서 최근 것만 남김) */
  forget(url: string) {
    this.buffers.delete(url);
    this.loaded.delete(url);
  }

  /** 이미 불러온 소리 (없으면 undefined, 실패했으면 null) */
  buffer(url: string): AudioBuffer | null | undefined {
    return this.loaded.get(url);
  }

  /** 2초짜리 흰 노이즈 (재사용) */
  get noise(): AudioBuffer | undefined {
    if (!this.ctx) return;
    if (!this.noiseBuffer) {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  private applyVolumes() {
    if (!this.ctx) return;
    // 사람 귀는 로그 스케일이라 제곱해서 슬라이더가 자연스럽게
    const t = this.ctx.currentTime;
    this.sfxBus!.gain.setTargetAtTime(this.sfxVolume ** 2, t, 0.05);
    this.musicBus!.gain.setTargetAtTime(this.musicVolume ** 2 * 0.6, t, 0.05);
  }
}

export const audio = new AudioEngine();
