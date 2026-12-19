import { sanitizeName } from "../../shared/src/names";

/** 이 기기에 저장되는 설정 (localStorage) */
export interface Settings {
  /** 효과음 볼륨 0~1 */
  sfxVolume: number;
  /** 배경음 볼륨 0~1 */
  musicVolume: number;
  /** 화면 흔들림 */
  shake: boolean;
  /** 20단계: 고급 단축키 (예전 C·R·F·G·H·T·Y·V·I·Z·P·U 키). 기본은 꺼짐 */
  advancedKeys: boolean;
  /** 21단계: 고급 단축키를 켰을 때 Space 를 예전처럼 공격으로 (대시는 Shift) */
  spaceAttack: boolean;
  /** 30단계: UI 크기 (0.5~1.2, 0 = 자동: 폰처럼 좁은 화면은 0.7, 나머지 1) */
  uiScale: number;
  /** 33단계: 부드러운 화면 — 빨간 깜박임 대신 연한 색, 깜박이지 않게 (기본 켜짐) */
  softScreen: boolean;
  /** 50단계: 게임 커서 크기 (32 / 48 / 64) */
  cursorSize: number;
  /** 33단계: F9 사진 모드에서 이름표(머리 위 글자) · 체력바도 숨기기 (기본 켜짐) */
  photoHideNames: boolean;
  photoHideBars: boolean;
  /** 38단계: 성능 표시 (F3 · 폰은 설정에서) — FPS · 가장 긴 프레임 · 그리기 호출 · 몬스터 · 핑 · 서버 틱 */
  perfHud: boolean;
  /** 40단계: 떠다니는 조이스틱 (폰 · 아이패드) — 켜면 화면 아무 데나 누른 자리에 생김, 끄면 왼쪽 아래 고정 */
  floatStick: boolean;
  /** 44단계: 다른 사람 펫도 숨기기 (내 화면에서만 · 렉 줄이기) */
  hideOtherPets: boolean;
  /** 70단계: 내 공격 사거리 원 (연한 반투명 · 기본 켜짐) */
  showRange: boolean;
  /** 71단계: 화면 구석 플레이 시간 (기본 켜짐) */
  showPlayTime: boolean;
}

const SETTINGS_KEY = "coop-survival.settings";
const NAME_KEY = "coop-survival.name";
const TUTORIAL_KEY = "coop-survival.tutorialDone";

const DEFAULTS: Settings = { sfxVolume: 0.7, musicVolume: 0.4, shake: true, advancedKeys: false, spaceAttack: false, uiScale: 0, softScreen: true, cursorSize: 32, photoHideNames: true, photoHideBars: true, perfHud: false, floatStick: false, hideOtherPets: false, showRange: true, showPlayTime: true };

type Listener = (s: Settings) => void;
const listeners = new Set<Listener>();
/** 30단계: UI 크기 범위 (0 = 자동) */
export const UI_SCALE_MIN = 0.5;
export const UI_SCALE_MAX = 1.2;
export const UI_SCALE_NARROW = 0.7;
// (위 상수는 load() 보다 먼저 있어야 함 — 아니면 저장된 설정을 못 읽고 기본값으로 돌아감)
let current: Settings = load();

function load(): Settings {
  try {
    const raw = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "{}");
    return {
      sfxVolume: clamp01(raw.sfxVolume, DEFAULTS.sfxVolume),
      musicVolume: clamp01(raw.musicVolume, DEFAULTS.musicVolume),
      shake: typeof raw.shake === "boolean" ? raw.shake : DEFAULTS.shake,
      advancedKeys: typeof raw.advancedKeys === "boolean" ? raw.advancedKeys : DEFAULTS.advancedKeys,
      spaceAttack: typeof raw.spaceAttack === "boolean" ? raw.spaceAttack : DEFAULTS.spaceAttack,
      uiScale: clampScale(raw.uiScale),
      softScreen: typeof raw.softScreen === "boolean" ? raw.softScreen : DEFAULTS.softScreen,
      cursorSize: [32, 48, 64].includes(raw.cursorSize) ? raw.cursorSize : DEFAULTS.cursorSize,
      photoHideNames: typeof raw.photoHideNames === "boolean" ? raw.photoHideNames : DEFAULTS.photoHideNames,
      photoHideBars: typeof raw.photoHideBars === "boolean" ? raw.photoHideBars : DEFAULTS.photoHideBars,
      perfHud: typeof raw.perfHud === "boolean" ? raw.perfHud : DEFAULTS.perfHud,
      floatStick: typeof raw.floatStick === "boolean" ? raw.floatStick : DEFAULTS.floatStick,
      hideOtherPets: typeof raw.hideOtherPets === "boolean" ? raw.hideOtherPets : DEFAULTS.hideOtherPets,
      showRange: typeof raw.showRange === "boolean" ? raw.showRange : DEFAULTS.showRange,
      showPlayTime: typeof raw.showPlayTime === "boolean" ? raw.showPlayTime : DEFAULTS.showPlayTime,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function clampScale(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return 0;
  return Math.round(Math.min(UI_SCALE_MAX, Math.max(UI_SCALE_MIN, v)) * 100) / 100;
}

function clamp01(v: unknown, fallback: number) {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
}

export function getSettings(): Readonly<Settings> {
  return current;
}

/** 33단계: 부드러운 화면이 켜져 있나 */
export function isSoftScreen(): boolean {
  return current.softScreen;
}

/** 33단계: 화면 전체 번쩍임 — 부드러운 화면이면 하지 않음 */
export function screenFlash(cam: { flash: (ms: number, r: number, g: number, b: number, force?: boolean) => unknown }, ms: number, r: number, g: number, b: number) {
  if (current.softScreen) return;
  cam.flash(ms, r, g, b, false);
}

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(current));
  } catch {
    // 저장 못 해도 이번 접속 동안은 적용
  }
  listeners.forEach((l) => l(current));
}

/** 설정이 바뀔 때마다 호출 (처음 한 번 바로 호출) */
export function onSettingsChange(listener: Listener) {
  listeners.add(listener);
  listener(current);
  return () => listeners.delete(listener);
}

// ── 닉네임 ──

export function getNickname(): string {
  try {
    return sanitizeName(window.localStorage.getItem(NAME_KEY) ?? "");
  } catch {
    return "";
  }
}

export function setNickname(name: string) {
  try {
    window.localStorage.setItem(NAME_KEY, sanitizeName(name));
  } catch {
    // 무시
  }
}

// ── 튜토리얼 ──

export function isTutorialDone(): boolean {
  try {
    return window.localStorage.getItem(TUTORIAL_KEY) === "1";
  } catch {
    return false;
  }
}

export function setTutorialDone(done: boolean) {
  try {
    if (done) window.localStorage.setItem(TUTORIAL_KEY, "1");
    else window.localStorage.removeItem(TUTORIAL_KEY);
  } catch {
    // 무시
  }
}

// ── 10단계: 플레이어 id (저장된 판에 다시 들어올 때 나를 알아보는 용도) ──

const PID_KEY = "coop-survival.pid";
let memoryPid = "";

export function getPlayerId(): string {
  try {
    let id = window.localStorage.getItem(PID_KEY) ?? "";
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) {
      id = randomId();
      window.localStorage.setItem(PID_KEY, id);
    }
    return id;
  } catch {
    return (memoryPid ||= randomId());
  }
}

/** 55-15단계: 이어받기 — 이 기기의 사람 id 를 바꿈 (ID 연결 층에서만 부름) */
export function setPlayerId(id: string): boolean {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return false;
  try {
    window.localStorage.setItem(PID_KEY, id);
  } catch {
    memoryPid = id;
  }
  return true;
}

function randomId() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

// ── 20단계: 빠른 사용 칸 (1~4) ──

const QUICK_KEY = "coop-survival.quick";
/** 칸에 넣을 수 있는 것: "meal"(회복식 먹기) 또는 가방 물건 id, 빈 칸은 "" */
export const QUICK_DEFAULT = ["meal", "potion_heal", "", ""];

export function getQuickSlots(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(QUICK_KEY) ?? "null");
    if (Array.isArray(raw) && raw.length === 4 && raw.every((v) => typeof v === "string" && v.length <= 40)) return raw;
  } catch {
    // 기본값
  }
  return [...QUICK_DEFAULT];
}

export function setQuickSlots(slots: string[]) {
  try {
    window.localStorage.setItem(QUICK_KEY, JSON.stringify(slots.slice(0, 4)));
  } catch {
    // 무시
  }
}

/** 21단계: Space 가 공격인지 (고급 단축키 + 설정) — 아니면 Space = 대시 (39단계) */
export function spaceIsAttack(): boolean {
  return current.advancedKeys && current.spaceAttack;
}
