import type { SaveMeta } from "../../../shared/src/save";
import { getServerUrl } from "../config";

/**
 * 10단계: 이어하기 목록.
 * 실제 저장은 서버(파일 / Redis)에 있고, 브라우저는 "내가 들어갔던 방 코드 + 마지막 요약" 만 기억한다.
 * (다른 사람 방 목록은 서버가 보여주지 않음)
 */
const KEY = "coop-survival.saves";
const MAX = 8;

export function localSaves(): SaveMeta[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((m) => m && typeof m.code === "string") : [];
  } catch {
    return [];
  }
}

function write(list: SaveMeta[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.sort((a, b) => b.savedAt - a.savedAt).slice(0, MAX)));
  } catch {
    // 저장 못 해도 게임에는 지장 없음
  }
}

export function rememberSave(meta: SaveMeta) {
  write([meta, ...localSaves().filter((m) => m.code !== meta.code)]);
}

export function forgetSave(code: string) {
  write(localSaves().filter((m) => m.code !== code));
}

/** 서버에 아직 남아 있는 것만 (최신 요약으로). 서버에 못 물어보면 브라우저 기억 그대로 */
export async function fetchSaves(): Promise<{ saves: SaveMeta[]; offline: boolean }> {
  const local = localSaves();
  if (local.length === 0) return { saves: [], offline: false };
  try {
    const base = getServerUrl().replace(/^ws/, "http");
    const res = await fetch(`${base}/api/saves?codes=${local.map((m) => m.code).join(",")}`);
    if (!res.ok) throw new Error(String(res.status));
    const { saves } = (await res.json()) as { saves: SaveMeta[] };
    const alive = new Set(saves.map((m) => m.code));
    // 서버에서 지워진 판(전멸·클리어·오래됨)은 목록에서도 뺀다
    write(local.filter((m) => alive.has(m.code)).map((m) => saves.find((s) => s.code === m.code) ?? m));
    return { saves: localSaves(), offline: false };
  } catch {
    return { saves: local, offline: true };
  }
}

/** "3분 전", "어제 14:05" 같은 저장 시각 */
export function savedAgo(at: number, now = Date.now()): string {
  const min = Math.floor((now - at) / 60000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  const d = new Date(at);
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const today = new Date(now);
  if (d.toDateString() === today.toDateString()) return `오늘 ${hm}`;
  const yest = new Date(now - 86_400_000);
  if (d.toDateString() === yest.toDateString()) return `어제 ${hm}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}
