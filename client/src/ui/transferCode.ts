/**
 * 55-15단계: 이어받기 코드 화면 + 진행 상황 맡기기.
 *
 * - 설정 "🔑 내 이어받기 코드": [코드 보기] → 12글자 코드 + [복사] · [코드 새로 만들기] (예전 코드는 못 씀)
 * - 다른 기기에서 [코드 넣기] → "이 기기의 지금 기록은 바뀝니다" 확인 → 같은 사람 id 로 바뀜
 *   이 기기 기록이 더 크면 [합치기 (큰 값)] 도 고를 수 있음
 * - 다른 기기가 같은 점수를 보도록, 이 기기의 환생 진행·도감·업적을 사람 id 로 서버에 맡겨 둠 (바뀌면 올림)
 * - 처음 한 번 타이틀에 "기록을 잃지 않으려면 이어받기 코드를 적어 두세요"
 *
 * 사람 id 를 바꾸는 곳은 여기(코드)뿐 — 나중에 스팀 같은 다른 연결도 setPlayerId 를 쓰는 같은 층에 붙인다.
 */
import { getServerUrl } from "../config";
import { getPlayerId, setPlayerId } from "../settings";
import { formatXferCode, mergeBigger, normalizeXferCode } from "../../../shared/src/data/transfer";
import { emptyProgress, sanitizeProgress } from "../progress/ProgressStore";

const $id = (id: string) => document.getElementById(id)!;
const PROGRESS_KEY = "coop-survival.progress.v1";
const COLLECTION_KEY = "coop-survival.collection";
/** 이 기기에서 본 내 코드 (다시 [코드 보기] 할 때) — 기기에 이미 사람 id 가 있어서 같은 무게의 비밀 */
const CODE_KEY = "coop-survival.xferCode";
const TIP_KEY = "coop-survival.xferTip";

const base = () => getServerUrl().replace(/^ws/, "http");
const readJson = (k: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null");
  } catch {
    return null;
  }
};
const store = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* 무시 */
  }
};

async function post<T>(path: string, body: unknown): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  try {
    const res = await fetch(`${base()}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });
    return { ok: res.ok, status: res.status, data: (await res.json().catch(() => ({}))) as T & { error?: string } };
  } catch {
    return { ok: false, status: 0, data: { error: "서버에 연결할 수 없어요" } as T & { error?: string } };
  }
}

// ── 진행 상황 맡기기 ──
let lastSent = "";
export async function uploadProgress(force = false) {
  const pid = getPlayerId();
  const blob = { progress: readJson(PROGRESS_KEY), collection: readJson(COLLECTION_KEY) };
  const text = JSON.stringify(blob);
  if (!force && text === lastSent) return;
  const r = await post("/api/progress", { pid, ...blob });
  if (r.ok) lastSent = text;
}

/** 시작할 때 · 바뀌면 (15초마다 확인) · 창을 닫거나 숨길 때 */
export function startProgressCloud() {
  void uploadProgress();
  window.setInterval(() => void uploadProgress(), 15_000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void uploadProgress();
  });
}

type Summary = { points: number; totalEarned: number; unlocked: number };

function localSummary(unlocked: number): Summary {
  const p = sanitizeProgress(readJson(PROGRESS_KEY));
  return { points: p.points, totalEarned: p.totalEarned, unlocked };
}

const sumText = (s: Summary) => `🦋 환생 포인트 ${s.points} (모은 합계 ${s.totalEarned}) · 숨은 친구 ${s.unlocked}명`;

export function setupTransferCode() {
  const msg = $id("xfer-msg");
  const codeEl = $id("xfer-code");
  const copyBtn = $id("xfer-copy") as HTMLButtonElement;
  const input = $id("xfer-input") as HTMLInputElement;
  const confirmBox = $id("xfer-confirm");
  const say = (t: string) => (msg.textContent = t);
  const show = (code: string) => {
    codeEl.textContent = code;
    codeEl.hidden = false;
    copyBtn.hidden = false;
  };

  $id("xfer-show").addEventListener("click", async () => {
    store(TIP_KEY, "1");
    $id("title-xfer-tip").hidden = true;
    const cached = normalizeXferCode(localStorage.getItem(CODE_KEY) ?? "");
    await uploadProgress(true); // 다른 기기에서 바로 같은 점수가 보이게
    if (cached) return show(formatXferCode(cached));
    say("만드는 중…");
    const r = await post<{ code?: string; exists?: boolean }>("/api/xfer/code", { pid: getPlayerId(), renew: false });
    if (r.data.code) {
      store(CODE_KEY, r.data.code);
      show(r.data.code);
      say("코드를 적어 두세요 (다른 사람에게 보여 주지 마세요)");
    } else if (r.data.exists) say("이미 만든 코드가 있어요 — 적어 둔 코드를 쓰거나 [코드 새로 만들기]를 눌러요");
    else say(r.data.error ?? "만들지 못했어요");
  });

  $id("xfer-renew").addEventListener("click", async () => {
    if (!window.confirm("새 코드를 만들면 예전 코드는 더 이상 쓸 수 없어요. 만들까요?")) return;
    await uploadProgress(true);
    const r = await post<{ code?: string }>("/api/xfer/code", { pid: getPlayerId(), renew: true });
    if (!r.data.code) return say(r.data.error ?? "만들지 못했어요");
    store(CODE_KEY, r.data.code);
    show(r.data.code);
    say("새 코드를 만들었어요 — 예전 코드는 이제 못 써요");
  });

  copyBtn.addEventListener("click", async () => {
    const t = codeEl.textContent ?? "";
    try {
      await navigator.clipboard.writeText(t);
      say("복사했어요");
    } catch {
      window.prompt("이 코드를 적어 두세요", t);
    }
  });

  let pending = "";
  $id("xfer-go").addEventListener("click", async () => {
    const code = normalizeXferCode(input.value);
    confirmBox.hidden = true;
    if (!code) return say("코드는 12글자예요 (예: ABCD-EFGH-JKLM)");
    say("확인 중…");
    const r = await post<{ ok?: boolean; same?: boolean; summary?: Summary; mine?: Summary }>("/api/xfer/check", { code, from: getPlayerId() });
    if (!r.ok || !r.data.summary) return say(r.data.error ?? "확인하지 못했어요");
    if (r.data.same) return say("이미 이 기기의 코드예요");
    pending = code;
    const them = r.data.summary;
    const mine = localSummary(r.data.mine?.unlocked ?? 0);
    const bigger = mine.points > them.points || mine.totalEarned > them.totalEarned || mine.unlocked > them.unlocked;
    $id("xfer-compare").innerHTML = "";
    for (const [label, s] of [["이어받을 기록", them], ["이 기기 기록", mine]] as const) {
      const line = document.createElement("span");
      line.textContent = `${label}: ${sumText(s)}`;
      $id("xfer-compare").append(line, document.createElement("br"));
    }
    if (bigger) {
      const hint = document.createElement("small");
      hint.textContent = "이 기기 기록이 더 많은 곳이 있어요 — [합치기]를 누르면 큰 값을 남겨요";
      $id("xfer-compare").append(hint);
    }
    ($id("xfer-merge") as HTMLButtonElement).hidden = !bigger;
    confirmBox.hidden = false;
    say("");
  });
  $id("xfer-no").addEventListener("click", () => {
    confirmBox.hidden = true;
    pending = "";
    say("그대로 두었어요");
  });
  const redeem = async (merge: boolean) => {
    if (!pending) return;
    const from = getPlayerId();
    const r = await post<{ pid?: string; blob?: { progress?: unknown; collection?: unknown } | null }>("/api/xfer/redeem", { code: pending, from, merge });
    if (!r.ok || !r.data.pid) return say(r.data.error ?? "이어받지 못했어요");
    const blob = r.data.blob ?? {};
    const theirP = sanitizeProgress(blob.progress ?? emptyProgress());
    const theirC = blob.collection ?? null;
    if (merge) {
      store(PROGRESS_KEY, JSON.stringify(sanitizeProgress(mergeBigger(readJson(PROGRESS_KEY) ?? emptyProgress(), theirP))));
      const c = mergeBigger(readJson(COLLECTION_KEY), theirC);
      store(COLLECTION_KEY, c ? JSON.stringify(c) : null);
    } else {
      store(PROGRESS_KEY, JSON.stringify(theirP));
      store(COLLECTION_KEY, theirC ? JSON.stringify(theirC) : null);
    }
    setPlayerId(r.data.pid);
    store(CODE_KEY, pending);
    store(TIP_KEY, "1");
    pending = "";
    confirmBox.hidden = true;
    // 합친 기록은 새 사람 id 로 바로 맡겨 둠
    if (merge) await uploadProgress(true);
    say(merge ? "합쳤어요! 다시 불러올게요…" : "이어받았어요! 다시 불러올게요…");
    window.setTimeout(() => {
      const u = new URL(window.location.href);
      u.searchParams.delete("room");
      u.searchParams.delete("quick");
      window.location.href = u.toString();
    }, 900);
  };
  $id("xfer-yes").addEventListener("click", () => void redeem(false));
  $id("xfer-merge").addEventListener("click", () => void redeem(true));
  input.addEventListener("keydown", (e) => e.stopPropagation());

  // 처음 한 번: 타이틀 안내
  const tip = $id("title-xfer-tip");
  if (!localStorage.getItem(TIP_KEY)) {
    tip.hidden = false;
    store(TIP_KEY, "1"); // 한 번 보여 주면 끝
  }
  tip.querySelector("[data-xfer-open]")?.addEventListener("click", () => {
    tip.hidden = true;
    $id("settings-modal").hidden = false;
    $id("set-xfer").scrollIntoView({ block: "center" });
  });
}
