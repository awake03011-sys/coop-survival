import { DASH_CHARGE_REFUND, emptyLevels, maxLevelAt, STAR, StatLevels, STAT_IDS } from "../../../shared/src/rebirth";
import { BOT_SHOP_MAX, cosmeticCost, isNameColorId, isPetDecoId } from "../../../shared/src/constants";

/** 영구 성장 진행 상황 (저장되는 내용 전부) */
export interface Progress {
  version: 1;
  /** 쓰지 않은 환생 포인트 */
  points: number;
  levels: StatLevels;
  /** 지금까지 받은 포인트 합계 (통계용) */
  totalEarned: number;
  /** 이미 받은 보상 id (재접속 등으로 같은 보상을 두 번 받지 않게, 최근 것만) */
  claimed: string[];
  /** 21단계: 환생 포인트로 산 꾸미기 (모자·이름표 색·펫 장식 id) */
  cosmetics: string[];
  /** 21단계: 쓰고 있는 이름표 색 / 펫 장식 ("" = 없음) */
  nameColor: string;
  petDeco: string;
  /** 29-2단계: 환생 상점에서 산 도우미 봇 수 (0~3, 영구) */
  bots: number;
}

/**
 * 저장소 인터페이스.
 * 지금은 브라우저 localStorage 지만, 나중에 계정 서버/스팀 클라우드 저장으로 바꿀 때는
 * 이 인터페이스를 구현한 클래스만 새로 만들어 main.ts 에서 갈아 끼우면 된다. (그래서 비동기)
 */
export interface ProgressStore {
  load(): Promise<Progress>;
  save(progress: Progress): Promise<void>;
}

export function emptyProgress(): Progress {
  return { version: 1, points: 0, levels: emptyLevels(), totalEarned: 0, claimed: [], cosmetics: [], nameColor: "", petDeco: "", bots: 0 };
}

/** 저장된 값이 깨졌거나 예전 형식이어도 안전하게 읽기 */
export function sanitizeProgress(raw: unknown): Progress {
  const p = emptyProgress();
  if (typeof raw !== "object" || raw === null) return p;
  const r = raw as Record<string, any>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  p.points = num(r.points);
  // 61단계: 없어진 "대시 한 번 더"(대시 충전 +1)를 샀으면 그 포인트를 돌려줌 (레벨은 아래에서 0 으로 정리됨)
  const oldDash = num(r.levels?.dash_charge_r);
  if (oldDash > 0) p.points += oldDash * DASH_CHARGE_REFUND;
  p.totalEarned = num(r.totalEarned);
  for (const id of STAT_IDS) p.levels[id] = Math.min(maxLevelAt(id, STAR.maxTier), num(r.levels?.[id]));
  if (Array.isArray(r.cosmetics)) p.cosmetics = [...new Set(r.cosmetics.filter((c: unknown): c is string => typeof c === "string" && cosmeticCost(c) !== null))];
  p.nameColor = isNameColorId(r.nameColor) && p.cosmetics.includes(r.nameColor) ? r.nameColor : "";
  p.petDeco = isPetDecoId(r.petDeco) && p.cosmetics.includes(r.petDeco) ? r.petDeco : "";
  p.bots = Math.min(BOT_SHOP_MAX, num(r.bots));
  if (Array.isArray(r.claimed)) p.claimed = r.claimed.filter((c: unknown) => typeof c === "string").slice(-50);
  return p;
}

const KEY = "coop-survival.progress.v1";

export class LocalStorageProgressStore implements ProgressStore {
  async load(): Promise<Progress> {
    try {
      const text = window.localStorage.getItem(KEY);
      return sanitizeProgress(text ? JSON.parse(text) : null);
    } catch {
      return emptyProgress();
    }
  }

  async save(progress: Progress): Promise<void> {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(progress));
    } catch (err) {
      console.warn("진행 상황을 저장하지 못했어요", err);
    }
  }
}
