import Phaser from "phaser";
import { getSettings } from "../settings";
import { currentTapK } from "./layout";

// 40단계: 조금 작게 (예전 60 · 28 · 40) · 40-2단계: UI 크기(화면 배치 배율)를 따라 커지고 작아짐
const BASE_RADIUS = 50;
const BASE_THUMB = 23;
const BASE_MARGIN = 22;
const DEAD_ZONE = 0.15;
const hudK = () => (document.body.classList.contains("touch") ? currentTapK() : 1);
const radius = () => BASE_RADIUS * hudK();
const margin = () => BASE_MARGIN * hudK();
/** 40단계: 고정 조이스틱 — 가운데에서 이 거리 안을 누르면 조이스틱 (손가락 판정은 너무 작아지지 않게) */
const fixedGrab = () => radius() + 46 * hudK();
/** 40단계: 떠다니는 조이스틱 — 이보다 짧고 덜 움직인 터치는 탭 (자원 고르기 · 펫 · 밥그릇) */
const TAP_MS = 260;
const TAP_PX = 14;

/**
 * 모바일용 가상 조이스틱.
 * 40단계: 두 가지 (설정 "떠다니는 조이스틱")
 *  - 고정(기본): 왼쪽 아래 자리를 누르면 그 자리 가운데를 기준으로 움직임 (나머지 화면은 탭 그대로)
 *  - 떠다니는: 화면 아무 데나 누른 자리에 조이스틱이 생김. 짧게 톡 누르면 탭으로 넘겨줌 (onTap)
 * 드래그 방향/거리로 이동 벡터(-1~1)를 만든다. 터치 기기에서는 손을 떼고 있을 때도 왼쪽 아래에 반투명하게 표시된다.
 */
export class VirtualJoystick {
  /** 현재 입력 벡터 (길이 0~1) */
  readonly vector = new Phaser.Math.Vector2(0, 0);

  private base: Phaser.GameObjects.Arc;
  private thumb: Phaser.GameObjects.Arc;
  private pointerId: number | null = null;
  private origin = new Phaser.Math.Vector2();
  private readonly showWhenIdle: boolean;
  private readonly cleanups: (() => void)[] = [];

  constructor(private scene: Phaser.Scene) {
    this.showWhenIdle = window.matchMedia("(pointer: coarse)").matches;

    this.base = scene.add
      .circle(0, 0, BASE_RADIUS, 0xffffff, 0.15)
      .setStrokeStyle(3, 0xffffff, 0.5)
      .setScrollFactor(0)
      .setDepth(1000);
    this.thumb = scene.add
      .circle(0, 0, BASE_THUMB, 0xffffff, 0.45)
      .setScrollFactor(0)
      .setDepth(1001);

    this.resetToIdle();

    scene.input.on("pointerdown", this.onDown, this);
    scene.input.on("pointermove", this.onMove, this);
    scene.input.on("pointerup", this.onUp, this);
    scene.input.on("pointerupoutside", this.onUp, this);
    scene.scale.on("resize", this.onResize, this);
    // 40-2단계: UI 크기가 바뀌면 조이스틱 크기 · 자리도
    const onHudK = () => {
      if (this.pointerId === null) this.resetToIdle();
    };
    window.addEventListener("hud-k", onHudK);
    this.cleanups.push(() => window.removeEventListener("hud-k", onHudK));

    // ── 멈춤 방지 ──
    // 브라우저가 터치를 취소(touchcancel: 알림·제스처·앱 전환 등)하면 Phaser 는 pointerup 을 알려 주지 않아서
    // 조이스틱이 "아직 누르는 중"으로 남아 새 터치를 계속 무시했다. 아래 안전장치로 항상 풀어 준다.
    scene.input.on("gameout", this.release, this);
    scene.events.on("update", this.watchdog, this);
    const onWindowTouchEnd = (e: TouchEvent) => {
      // 화면에 남은 손가락이 없으면 (취소 포함) 무조건 초기화
      if (e.touches.length === 0) this.release();
    };
    const add = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(type, fn as EventListener, true);
      this.cleanups.push(() => window.removeEventListener(type, fn as EventListener, true));
    };
    add("touchend", onWindowTouchEnd);
    add("touchcancel", onWindowTouchEnd);
    add("blur", () => this.release());
    add("pagehide", () => this.release());
    add("orientationchange", () => this.release());
    const onVisibility = () => document.hidden && this.release();
    document.addEventListener("visibilitychange", onVisibility);
    this.cleanups.push(() => document.removeEventListener("visibilitychange", onVisibility));

    // 화면을 덮는 창(설정·능력 선택·일시정지 등)이 열리고 닫힐 때도 초기화.
    // (업그레이드 창·이모티콘 창은 오른손으로 여는 거라 왼손 조이스틱은 그대로 둠)
    const modalIds = ["rebirth-modal", "class-modal", "perk-modal", "pause-overlay", "collection-modal", "settings-modal", "overlay"];
    const observer = new MutationObserver(() => this.release());
    for (const id of modalIds) {
      const el = document.getElementById(id);
      if (el) observer.observe(el, { attributes: true, attributeFilter: ["hidden"] });
    }
    this.cleanups.push(() => observer.disconnect());

    scene.events.once("shutdown", () => {
      scene.input.off("gameout", this.release, this);
      scene.events.off("update", this.watchdog, this);
      for (const c of this.cleanups) c();
      scene.input.off("pointerdown", this.onDown, this);
      scene.input.off("pointermove", this.onMove, this);
      scene.input.off("pointerup", this.onUp, this);
      scene.input.off("pointerupoutside", this.onUp, this);
      scene.scale.off("resize", this.onResize, this);
    });
  }

  /** 20단계: 건설 모드에서는 왼쪽 아래 구석에서만 조이스틱 (나머지는 탭해서 짓기) */
  private buildMode = false;

  setBuildMode(on: boolean) {
    this.buildMode = on;
  }

  /** 40단계: 떠다니는 조이스틱에서 짧게 톡 누른 탭 (GameScene 이 자원 고르기 등으로 씀) */
  onTap?: (pointer: Phaser.Input.Pointer) => void;
  private downAt = 0;

  floating() {
    return getSettings().floatStick;
  }

  /** 이 자리를 누르면 조이스틱이 되는지 */
  inStickZone(x: number, y: number) {
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;
    if (this.buildMode) return x <= Math.min(w * 0.45, 260) && y >= h - 250;
    if (this.floating()) return true;
    const c = this.idlePosition();
    return Math.hypot(x - c.x, y - c.y) <= fixedGrab();
  }

  get active() {
    return this.pointerId !== null;
  }

  private idlePosition() {
    return { x: margin() + radius(), y: this.scene.scale.height - margin() - radius() };
  }

  private resetToIdle() {
    const { x, y } = this.idlePosition();
    this.base.setRadius(radius());
    this.thumb.setRadius(BASE_THUMB * hudK());
    this.base.setPosition(x, y);
    this.thumb.setPosition(x, y);
    this.base.setVisible(this.showWhenIdle);
    this.thumb.setVisible(this.showWhenIdle);
    this.vector.set(0, 0);
  }

  private onResize() {
    // 화면 크기가 바뀌면 (회전·주소창) 쥔 손가락 위치가 틀어지니 초기화
    this.release();
    this.resetToIdle();
  }

  /** 조이스틱을 쥐고 있던 손가락이 이미 떨어졌는지 (pointerup 을 못 받은 경우) */
  private heldPointerLost() {
    if (this.pointerId === null) return false;
    const p = this.scene.input.manager.pointers.find((q) => q.id === this.pointerId);
    return !p || !p.isDown || p.wasCanceled;
  }

  /** 상태 초기화 (손가락 id 를 잊고 가운데로 되돌림). 언제 불러도 안전 */
  release() {
    if (this.pointerId === null && this.vector.lengthSq() === 0) return;
    this.pointerId = null;
    this.resetToIdle();
  }

  private watchdog() {
    if (this.heldPointerLost()) this.release();
  }

  private onDown(pointer: Phaser.Input.Pointer) {
    // 이미 쥔 손가락이 있어도 그게 사실은 떨어진 상태면 새 터치로 바로 되살림
    if (this.pointerId !== null && this.heldPointerLost()) this.release();
    if (this.pointerId !== null) return;
    if (!pointer.wasTouch) return; // 마우스 클릭은 건설 등에 사용
    if (!this.inStickZone(pointer.x, pointer.y)) return; // 왼쪽 절반만 (건설 모드는 왼쪽 아래 구석만)
    // 두 번째 손가락이면 (두 손가락 줌) 조이스틱으로 쓰지 않음
    if (this.scene.input.manager.pointers.filter((p) => p.isDown && p.wasTouch).length >= 2) return;

    this.pointerId = pointer.id;
    this.downAt = performance.now();
    // 고정 조이스틱은 늘 왼쪽 아래 가운데가 기준 (건설 모드 구석도 같음) · 떠다니는 조이스틱은 누른 자리
    const c = this.floating() && !this.buildMode ? { x: pointer.x, y: pointer.y } : this.idlePosition();
    this.origin.set(c.x, c.y);
    this.base.setPosition(c.x, c.y).setVisible(true);
    this.thumb.setPosition(c.x, c.y).setVisible(true);
    this.vector.set(0, 0);
    if (!this.floating() || this.buildMode) this.onMove(pointer);
  }

  private onMove(pointer: Phaser.Input.Pointer) {
    if (pointer.id !== this.pointerId) return;

    const dx = pointer.x - this.origin.x;
    const dy = pointer.y - this.origin.y;
    const dist = Math.hypot(dx, dy);
    const R = radius();
    const clamped = Math.min(dist, R);
    const angle = Math.atan2(dy, dx);

    this.thumb.setPosition(
      this.origin.x + Math.cos(angle) * clamped,
      this.origin.y + Math.sin(angle) * clamped,
    );

    const strength = clamped / R;
    if (strength < DEAD_ZONE) {
      this.vector.set(0, 0);
    } else {
      this.vector.set(Math.cos(angle) * strength, Math.sin(angle) * strength);
    }
  }

  private onUp(pointer: Phaser.Input.Pointer) {
    if (pointer.id !== this.pointerId) return;
    const tap = this.floating() && !this.buildMode && performance.now() - this.downAt < TAP_MS && Math.hypot(pointer.x - this.origin.x, pointer.y - this.origin.y) < TAP_PX;
    this.pointerId = null;
    this.resetToIdle();
    if (tap) this.onTap?.(pointer);
  }
}
