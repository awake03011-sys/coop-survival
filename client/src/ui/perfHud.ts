/**
 * 38단계: 렉 측정 도구 (성능 표시)
 *   PC: F3 으로 켜고 끄기 · 폰: 설정 → 📊 성능 표시
 *   화면 구석에 작게: FPS · 가장 긴 프레임(최근 5초) · 그리기 호출 수 · 화면 안 몬스터 · 전체 몬스터 · 핑 · 서버 틱
 *   📋 성능 기록 복사: 최근 10초의 숫자를 글자로 복사 (그대로 붙여 넣어 보낼 수 있게)
 */
import Phaser from "phaser";
import { getSettings, onSettingsChange, updateSettings } from "../settings";
import { isCapturing, isKey } from "../keymap";

export interface PerfSource {
  /** 화면 안 몬스터 · 전체 몬스터 (화면에 그린 것) */
  monsterCounts(): { inView: number; all: number };
  /** 핑 · 서버 틱 · 서버 몬스터 수 */
  net(): { ping: number; tickAvg: number; tickMax: number; serverMonsters: number; bots: number };
  /** 이번 판 정보 (기록 맨 위에 한 줄) */
  info(): string;
}

interface Sample {
  t: number;
  fps: number;
  maxFrame: number;
  draws: number;
  inView: number;
  all: number;
  ping: number;
  tickAvg: number;
  tickMax: number;
}

const FRAME_KEEP_MS = 10_000;

export class PerfHud {
  private el: HTMLDivElement;
  private text: HTMLDivElement;
  private on = false;
  /** 최근 10초 프레임 (끝난 시각, 걸린 ms) */
  private frames: { at: number; ms: number }[] = [];
  private samples: Sample[] = [];
  private lastFrameAt = 0;
  private lastDraw = 0;
  private drawsThisFrame = 0;
  private drawsLast = 0;
  private hooked = false;

  constructor(private scene: Phaser.Scene, private src: PerfSource) {
    this.el = document.createElement("div");
    this.el.id = "perf-hud";
    this.el.hidden = true;
    this.text = document.createElement("div");
    this.text.className = "perf-text";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "perf-copy";
    btn.textContent = "📋 성능 기록 복사";
    btn.addEventListener("pointerdown", (e) => e.stopPropagation());
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      void this.copy(btn);
    });
    this.el.append(this.text, btn);
    document.body.append(this.el);

    // 프레임 시간은 그리기 직후마다 (화면이 꺼져도 숫자는 계속 모아 둠 → 켰을 때 바로 최근 10초)
    scene.game.events.on(Phaser.Core.Events.POST_RENDER, this.onFrame, this);
    const keydown = (e: KeyboardEvent) => {
      if (isCapturing() || !isKey(e, "perf")) return;
      e.preventDefault(); // 브라우저 "찾기" 막기
      updateSettings({ perfHud: !getSettings().perfHud });
    };
    window.addEventListener("keydown", keydown);
    const off = onSettingsChange((s) => this.setOn(s.perfHud));
    this.setOn(getSettings().perfHud);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.game.events.off(Phaser.Core.Events.POST_RENDER, this.onFrame, this);
      window.removeEventListener("keydown", keydown);
      if (typeof off === "function") off();
      this.el.remove();
    });
  }

  private setOn(on: boolean) {
    this.on = on;
    this.el.hidden = !on;
    if (on) this.hookDraws();
  }

  /** WebGL 그리기 호출 수 세기 (drawElements · drawArrays 를 감쌈) */
  private hookDraws() {
    if (this.hooked) return;
    const r = this.scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const gl = (r as { gl?: WebGLRenderingContext }).gl;
    if (!gl) return;
    this.hooked = true;
    const de = gl.drawElements.bind(gl);
    const da = gl.drawArrays.bind(gl);
    gl.drawElements = (...a: Parameters<WebGLRenderingContext["drawElements"]>) => {
      this.drawsThisFrame++;
      return de(...a);
    };
    gl.drawArrays = (...a: Parameters<WebGLRenderingContext["drawArrays"]>) => {
      this.drawsThisFrame++;
      return da(...a);
    };
  }

  private onFrame() {
    const now = performance.now();
    if (this.lastFrameAt) this.frames.push({ at: now, ms: now - this.lastFrameAt });
    this.lastFrameAt = now;
    this.drawsLast = this.drawsThisFrame;
    this.drawsThisFrame = 0;
    while (this.frames.length && now - this.frames[0].at > FRAME_KEEP_MS) this.frames.shift();
    // 0.25초마다 숫자 하나 (기록용) + 켜져 있으면 화면에
    if (now - this.lastDraw < 250) return;
    this.lastDraw = now;
    const s = this.sample(now);
    this.samples.push(s);
    while (this.samples.length && now - this.samples[0].t > FRAME_KEEP_MS) this.samples.shift();
    if (this.on) this.render(s);
  }

  private sample(now: number): Sample {
    const last1 = this.frames.filter((f) => now - f.at <= 1000);
    const last5 = this.frames.filter((f) => now - f.at <= 5000);
    const m = this.src.monsterCounts();
    const n = this.src.net();
    return {
      t: now,
      fps: last1.length,
      maxFrame: Math.round(Math.max(0, ...last5.map((f) => f.ms))),
      draws: this.drawsLast,
      inView: m.inView,
      all: m.all,
      ping: n.ping,
      tickAvg: n.tickAvg,
      tickMax: n.tickMax,
    };
  }

  private render(s: Sample) {
    const warn = (v: number, bad: number) => (v >= bad ? ` class="bad"` : "");
    this.text.innerHTML =
      `<b${warn(60 - s.fps, 20)}>FPS ${s.fps}</b> · <span${warn(s.maxFrame, 50)}>가장 긴 프레임 ${s.maxFrame}ms</span> (5초)<br>` +
      `그리기 ${s.draws}회 · 몬스터 화면 ${s.inView} / 전체 ${s.all}<br>` +
      `<span${warn(s.ping, 200)}>핑 ${s.ping}ms</span> · 서버 틱 ${s.tickAvg}ms (최대 ${s.tickMax}ms)`;
  }

  /** 최근 10초를 글자로 (붙여 넣기 좋게) */
  report(): string {
    const now = performance.now();
    const n = this.src.net();
    const lines: string[] = [];
    lines.push(`[굿나잇 크리터즈 성능 기록] ${new Date().toLocaleString("ko-KR")}`);
    lines.push(this.src.info());
    lines.push(`화면 ${window.innerWidth}x${window.innerHeight} · 픽셀 배율 ${window.devicePixelRatio} · ${navigator.userAgent}`);
    lines.push(`지금: 핑 ${n.ping}ms · 서버 틱 평균 ${n.tickAvg}ms 최대 ${n.tickMax}ms · 서버 몬스터 ${n.serverMonsters} · 봇 ${n.bots}`);
    const slow = this.frames.filter((f) => f.ms >= 50);
    // 가장 긴 프레임 15개만 (언제 · 몇 ms)
    const worst = [...slow].sort((x, y) => y.ms - x.ms).slice(0, 15).sort((x, y) => x.at - y.at);
    lines.push(`최근 10초: 프레임 ${this.frames.length}개 · 50ms 넘은 프레임 ${slow.length}개${worst.length ? ` · 가장 긴 것: ${worst.map((f) => `${((f.at - now) / 1000).toFixed(1)}초 ${Math.round(f.ms)}ms`).join(", ")}` : ""}`);
    lines.push("초(지금부터) | FPS | 가장긴프레임ms | 그리기 | 몬스터(화면/전체) | 핑ms | 서버틱ms(평균/최대)");
    for (const s of this.samples) {
      lines.push(`${((s.t - now) / 1000).toFixed(2)} | ${s.fps} | ${s.maxFrame} | ${s.draws} | ${s.inView}/${s.all} | ${s.ping} | ${s.tickAvg}/${s.tickMax}`);
    }
    return lines.join("\n");
  }

  private async copy(btn: HTMLButtonElement) {
    const text = this.report();
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // 클립보드 권한이 없으면 예전 방식
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      ta.remove();
    }
    (window as unknown as { __perfReport?: string }).__perfReport = text;
    const old = "📋 성능 기록 복사";
    btn.textContent = ok ? "✅ 복사했어요! 붙여 넣어 보내 주세요" : "⚠️ 복사 실패";
    setTimeout(() => (btn.textContent = old), 2000);
  }
}
