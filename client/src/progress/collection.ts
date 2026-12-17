import { ACHIEVEMENTS, ACHIEVEMENT_IDS, HAT_IDS, HATS, HatId, isHatId, MONSTERS } from "../../../shared/src/constants";

/**
 * 15단계: 도감 · 업적 · 꾸미기 모자 — 이 브라우저에 저장 (localStorage).
 * - 도감: 처음 만난 몬스터·보스 종류
 * - 기록(stats): 업적 판정용 숫자 (모든 판 합계 / 최고 기록)
 * - 업적을 달성하면 모자를 받고, 꾸미기 메뉴에서 골라 쓴다
 */
const KEY = "coop-survival.collection";

interface CollectionData {
  dex: string[];
  stats: Record<string, number>;
  unlocked: string[];
  hat: string;
  /** 18단계: 상점 깜짝 선물로 받은 모자 */
  gifts?: string[];
}

type UnlockListener = (id: string) => void;

class Collection {
  private data: CollectionData;
  private listeners: UnlockListener[] = [];
  private changeListeners: (() => void)[] = [];

  constructor() {
    this.data = { dex: [], stats: {}, unlocked: [], hat: "" };
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (raw && typeof raw === "object") {
        this.data.dex = Array.isArray(raw.dex) ? raw.dex.filter((k: unknown) => typeof k === "string" && k in MONSTERS) : [];
        this.data.stats = raw.stats && typeof raw.stats === "object" ? raw.stats : {};
        this.data.unlocked = Array.isArray(raw.unlocked) ? raw.unlocked.filter((a: unknown) => typeof a === "string" && a in ACHIEVEMENTS) : [];
        this.data.hat = isHatId(raw.hat) ? raw.hat : "";
        this.data.gifts = Array.isArray(raw.gifts) ? raw.gifts.filter(isHatId) : [];
      }
    } catch {
      /* 깨진 저장은 무시 */
    }
    this.data.stats.dex = this.data.dex.length;
  }

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* 저장 공간 없음 */
    }
    for (const l of this.changeListeners) l();
  }

  onUnlock(l: UnlockListener) {
    this.listeners.push(l);
  }

  onChange(l: () => void) {
    this.changeListeners.push(l);
  }

  // ── 도감 ──
  get dex(): readonly string[] {
    return this.data.dex;
  }

  /** 55-12단계: 운영자 기능을 쓴 판에서는 도감·기록·업적을 쌓지 않음 */
  private blocked: () => boolean = () => false;
  setBlocked(fn: () => boolean) {
    this.blocked = fn;
  }

  /** 처음 만난 몬스터면 true */
  see(kind: string): boolean {
    if (this.blocked()) return false;
    if (!(kind in MONSTERS) || this.data.dex.includes(kind)) return false;
    this.data.dex.push(kind);
    this.data.stats.dex = this.data.dex.length;
    this.check();
    this.save();
    return true;
  }

  // ── 기록 ──
  stat(name: string) {
    return this.data.stats[name] ?? 0;
  }

  add(name: string, n = 1) {
    if (this.blocked()) return;
    this.data.stats[name] = this.stat(name) + n;
    this.check();
    this.save();
  }

  /** 최고 기록 (더 클 때만) */
  max(name: string, v: number) {
    if (this.blocked() || v <= this.stat(name)) return;
    this.data.stats[name] = v;
    this.check();
    this.save();
  }

  // ── 업적 ──
  isUnlocked(id: string) {
    return this.data.unlocked.includes(id);
  }

  get unlockedCount() {
    return this.data.unlocked.length;
  }

  /** 기록을 보고 새 업적 달성 (불러온 기록에도 쓸 수 있게 공개) */
  check() {
    for (const id of ACHIEVEMENT_IDS) {
      if (this.data.unlocked.includes(id)) continue;
      const a = ACHIEVEMENTS[id];
      if (this.stat(a.stat) >= a.target) {
        this.data.unlocked.push(id);
        this.save();
        for (const l of this.listeners) l(id);
      }
    }
  }

  // ── 모자 ──
  hatUnlocked(hat: string): boolean {
    if (this.data.gifts?.includes(hat)) return true;
    // 21단계: 환생 포인트 꾸미기 상점에서 산 모자
    if (shopHatOwned(hat)) return true;
    return ACHIEVEMENT_IDS.some((id) => ACHIEVEMENTS[id].hat === hat && this.data.unlocked.includes(id));
  }

  /** 18단계: 가진 모자 전부 (깜짝 선물은 이것 말고 나옴) */
  ownedHats(): HatId[] {
    return HAT_IDS.filter((h) => this.hatUnlocked(h));
  }

  /** 18단계: 깜짝 선물 모자 받기 */
  giftHat(hat: string) {
    if (!isHatId(hat) || this.hatUnlocked(hat)) return;
    (this.data.gifts ??= []).push(hat);
    this.save();
  }

  get hat(): HatId | "" {
    return isHatId(this.data.hat) && this.hatUnlocked(this.data.hat) ? this.data.hat : "";
  }

  setHat(hat: HatId | "") {
    if (hat && !this.hatUnlocked(hat)) return;
    this.data.hat = hat;
    this.save();
  }

  /** 테스트·디버그: 모두 지우기 */
  reset() {
    this.data = { dex: [], stats: {}, unlocked: [], hat: "" };
    this.save();
  }
}

export const collection = new Collection();
export { HATS };

// 21단계: 환생 꾸미기 상점 모자 (Progression 이 알려 줌)
let shopHatOwned: (hat: string) => boolean = () => false;
export function setShopHatCheck(fn: (hat: string) => boolean) {
  shopHatOwned = fn;
}
