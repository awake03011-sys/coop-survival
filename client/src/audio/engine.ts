import { onSettingsChange } from "../settings";

/**
 * Web Audio 공용 엔진: AudioContext 와 효과음/배경음 볼륨 버스.
 * 소리 파일 없이 오실레이터와 노이즈로 직접 만든다 (sfx.ts, music.ts).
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
  }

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
    if (this.ctx.state === "suspended") void this.ctx.resume();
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
