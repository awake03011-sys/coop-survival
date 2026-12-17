/**
 * 55-12단계: 운영자 모드 암호 확인.
 * - 서버 환경변수 ADMIN_KEY 에만 암호를 둔다. 없거나 비어 있으면 운영자 모드는 완전히 꺼진다.
 * - 암호는 해시로만 들고 있고, 비교는 같은 시간이 걸리게 (timingSafeEqual) 한다.
 * - 틀리든 맞든 시도는 1분에 5번까지 (사람 id · 접속 주소 각각).
 * - 암호나 입력한 글자는 로그에 남기지 않는다.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

export const ADMIN_TRY = { max: 5, windowMs: 60_000 } as const;

const hash = (s: string) => createHash("sha256").update(s, "utf8").digest();

let keyHash: Buffer | null = null;
/** 서버가 켜질 때 한 번 (테스트에서 다시 읽게 함수로) */
export function loadAdminKey(env: NodeJS.ProcessEnv = process.env) {
  const k = typeof env.ADMIN_KEY === "string" ? env.ADMIN_KEY : "";
  keyHash = k.length > 0 ? hash(k) : null;
}
loadAdminKey();

export function adminEnabled(): boolean {
  return keyHash !== null;
}

const tries = new Map<string, number[]>();

/** 시도 한 번 쓰기 — 1분 안에 이미 5번이면 false (이번 시도는 세지 않음) */
export function adminTryOk(keys: string[], now = Date.now()): boolean {
  const lists = keys.map((k) => {
    const l = (tries.get(k) ?? []).filter((t) => now - t < ADMIN_TRY.windowMs);
    tries.set(k, l);
    return l;
  });
  if (lists.some((l) => l.length >= ADMIN_TRY.max)) return false;
  for (const l of lists) l.push(now);
  // 오래된 기록 정리 (메모리 안 늘게)
  if (tries.size > 5000) for (const [k, l] of tries) if (!l.some((t) => now - t < ADMIN_TRY.windowMs)) tries.delete(k);
  return true;
}

/** 다음 시도까지 남은 초 (막혔을 때 안내) */
export function adminWaitSec(keys: string[], now = Date.now()): number {
  let wait = 0;
  for (const k of keys) {
    const l = (tries.get(k) ?? []).filter((t) => now - t < ADMIN_TRY.windowMs);
    if (l.length >= ADMIN_TRY.max) wait = Math.max(wait, Math.ceil((l[0] + ADMIN_TRY.windowMs - now) / 1000));
  }
  return wait;
}

export function adminKeyMatches(input: unknown): boolean {
  if (!keyHash || typeof input !== "string" || input.length === 0 || input.length > 200) return false;
  return timingSafeEqual(hash(input), keyHash);
}

/** 공지 글: 한 줄 · 120자 · 제어 문자 빼기 */
export function cleanNotice(s: unknown): string {
  if (typeof s !== "string") return "";
  return s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

/**
 * 59-1단계: 운영자 토큰 (12시간). 암호가 맞으면 서버가 서명한 토큰을 주고, 화면은 이것만 브라우저에 둔다 (암호는 저장 안 함).
 * 서명 열쇠는 ADMIN_KEY 의 해시라서, ADMIN_KEY 를 바꾸면 옛 토큰은 모두 무효가 된다.
 */
export const ADMIN_TOKEN_MS = 12 * 60 * 60 * 1000;
const sign = (payload: string) => createHmac("sha256", keyHash!).update("admin-token:" + payload).digest("base64url");

export function makeAdminToken(now = Date.now()): { token: string; exp: number } {
  if (!keyHash) throw new Error("admin off");
  const exp = now + ADMIN_TOKEN_MS;
  const payload = `${exp}.${randomBytes(9).toString("base64url")}`;
  return { token: `${payload}.${sign(payload)}`, exp };
}

/** 토큰이 맞고 아직 12시간이 안 지났나 — 맞으면 끝나는 시각, 아니면 0 */
export function adminTokenExp(token: unknown, now = Date.now()): number {
  if (!keyHash || typeof token !== "string" || token.length > 200) return 0;
  const parts = token.split(".");
  if (parts.length !== 3) return 0;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp <= now || exp > now + ADMIN_TOKEN_MS + 60_000) return 0;
  const want = Buffer.from(sign(`${parts[0]}.${parts[1]}`));
  const got = Buffer.from(parts[2]);
  return want.length === got.length && timingSafeEqual(want, got) ? exp : 0;
}
