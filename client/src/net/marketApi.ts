/**
 * 31단계: 배치도 장터 서버 API
 * - 플레이어 구분: 기존 플레이어 ID(pid) + 닉네임
 * - pid 는 같은 방 친구에게도 보이므로, 이 브라우저만 아는 장터 열쇠(marketKey)를 함께 보낸다
 *   (서버가 처음 쓴 열쇠를 pid 에 묶어 두고 다음부터 확인)
 */
import { getServerUrl } from "../config";
import { getPlayerId } from "../settings";
import type { CustomBlueprint } from "../../../shared/src/data/customBlueprints";
import type { MarketItem, MarketMineItem, MarketReason, MarketSort } from "../../../shared/src/data/market";

const KEY = "coop-survival.marketKey";

function marketKey(): string {
  try {
    let k = localStorage.getItem(KEY);
    if (k && /^[A-Za-z0-9_-]{16,64}$/.test(k)) return k;
    const a = new Uint8Array(24);
    crypto.getRandomValues(a);
    k = Array.from(a, (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b & 63]).join("");
    localStorage.setItem(KEY, k);
    return k;
  } catch {
    return "nostorage-nostorage";
  }
}

function base() {
  return `${getServerUrl().replace(/^ws/, "http")}/api/market`;
}

export class MarketApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base() + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pid: getPlayerId(), key: marketKey(), ...body }) } : undefined);
  } catch {
    throw new MarketApiError(0, "장터 서버에 연결할 수 없어요");
  }
  let data: { error?: string } & Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    /* 아래에서 처리 */
  }
  if (!res.ok) throw new MarketApiError(res.status, data.error || (res.status === 503 ? "장터를 쓸 수 없어요" : "장터에서 문제가 생겼어요"));
  return data as T;
}

let statusP: Promise<boolean> | null = null;
/** 장터를 쓸 수 있나 (서버에 Redis 설정이 있나). 한 번만 물어본다 */
export function marketEnabled(): Promise<boolean> {
  statusP ??= call<{ enabled: boolean }>("/status").then(
    (r) => !!r.enabled,
    () => {
      statusP = null; // 연결 실패는 다음에 다시
      return false;
    },
  );
  return statusP;
}

export const marketApi = {
  list: (sort: MarketSort, mode: "" | "survival" | "adventure", offset: number) =>
    call<{ items: MarketItem[]; more: boolean; total: number }>(`/list?sort=${sort}&mode=${mode}&offset=${offset}&pid=${encodeURIComponent(getPlayerId())}`),
  upload: (bp: CustomBlueprint, price: number, nick: string) => call<{ id: string }>("/upload", { bp, price, nick }),
  buy: (id: string, have: number) => call<{ charged: number; already: boolean; item: MarketItem }>("/buy", { id, have }),
  like: (id: string) => call<{ likes: number }>("/like", { id }),
  report: (id: string, reason: MarketReason, note?: string) => call<{ hidden: boolean }>("/report", { id, reason, ...(note !== undefined ? { note } : {}) }),
  mine: () => call<{ items: MarketMineItem[]; pending: number }>("/mine", {}),
  unlist: (id: string) => call<{ ok: true }>("/unlist", { id }),
  claim: () => call<{ points: number }>("/claim", {}),
};
