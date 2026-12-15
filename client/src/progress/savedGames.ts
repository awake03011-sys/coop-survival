import type { SaveMeta } from "../../../shared/src/save";
import { getServerUrl } from "../config";

/**
 * 10단계: 이어하기 목록.
 * 실제 저장은 서버(파일 / Redis)에 있고, 브라우저는 "내가 들어갔던 방 코드 + 마지막 요약" 만 기억한다.
 * (다른 사람 방 목록은 서버가 보여주지 않음)
 */
const KEY = "coop-survival.saves";
/** 36단계: 이어하기는 최대 10개 (넘으면 가장 오래된 것부터 자동으로 지움 — 서버 저장도 같이) */
export const SAVE_MAX = 10;
/** "오래된 것 모두 삭제" 를 눌러도 남기는 최근 판 수 */
export const SAVE_KEEP_RECENT = 3;

export function localSaves(): SaveMeta[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((m) => m && typeof m.code === "string") : [];
  } catch {
    return [];
  }
}

function write(list: SaveMeta[]) {
  const sorted = list.sort((a, b) => b.savedAt - a.savedAt);
  const dropped = sorted.slice(SAVE_MAX).map((m) => m.code);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(sorted.slice(0, SAVE_MAX)));
  } catch {
    // 저장 못 해도 게임에는 지장 없음
  }
  // 36단계: 10개를 넘어서 밀려난 판은 서버 저장도 지움
  if (dropped.length) void deleteOnServer(dropped);
}

/** 36단계: 서버(Upstash/파일)에서 저장 지우기 → 지운 코드 (지금 누가 하고 있는 방은 안 지워짐) */
async function deleteOnServer(codes: string[]): Promise<{ removed: string[]; busy: string[] } | null> {
  try {
    const base = getServerUrl().replace(/^ws/, "http");
    const res = await fetch(`${base}/api/saves/delete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codes }) });
    if (!res.ok) return null;
    return (await res.json()) as { removed: string[]; busy: string[] };
  } catch {
    return null;
  }
}

/** 36단계: 이어하기 지우기 (브라우저 목록 + 서버 저장). 지금 누가 하고 있는 방은 목록에서만 남김 */
export async function deleteSaves(codes: string[]): Promise<{ removed: string[]; busy: string[]; offline: boolean }> {
  const r = await deleteOnServer(codes);
  const busy = r?.busy ?? [];
  const gone = new Set(codes.filter((c) => !busy.includes(c)));
  try {
    window.localStorage.setItem(KEY, JSON.stringify(localSaves().filter((m) => !gone.has(m.code))));
  } catch {
    /* 무시 */
  }
  return { removed: r?.removed ?? [], busy, offline: !r };
}

/** 36단계: 오래된 것 (최근 SAVE_KEEP_RECENT 개를 뺀 나머지) */
export function oldSaveCodes(list: SaveMeta[]): string[] {
  return [...list].sort((a, b) => b.savedAt - a.savedAt).slice(SAVE_KEEP_RECENT).map((m) => m.code);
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
