/**
 * 55-12단계: 운영자 모드 화면.
 * - 설정 맨 아래 "🛠 운영자" 칸에 암호 → 서버가 확인 (1분에 5번까지). 암호는 어디에도 저장하지 않는다.
 * - 맞으면 화면 구석에 🛠 버튼 → 손가락으로 누르기 쉬운 큰 버튼판.
 * - 명령은 모두 서버가 다시 확인한다. 판에 손대는 명령을 쓰면 그 판은 "운영자 사용" (환생 점수·업적·기록 없음).
 *   공지·방 목록·플레이어 목록·서버 상태는 판에 손대지 않음.
 */
import { getStateCallbacks, type Room } from "colyseus.js";
import { collection } from "../progress/collection";
import { showSoftNotice, showToast } from "./hud";
import { classOf, GAME_DIFFICULTIES } from "../../../shared/src/constants";

const $id = (id: string) => document.getElementById(id)!;
let room: Room | null = null;
let ok = false;

/** 59-1단계: 운영자 토큰 (12시간) — 암호가 아니라 서버가 서명한 토큰만 이 기기에 둠 */
const TOKEN_KEY = "coop-survival.adminToken";
type Saved = { token: string; exp: number };
function loadToken(): Saved | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(TOKEN_KEY) ?? "null") as Saved | null;
    if (v && typeof v.token === "string" && typeof v.exp === "number" && v.exp > Date.now()) return v;
  } catch {
    /* 깨진 값 */
  }
  clearToken();
  return null;
}
function saveToken(v: Saved) {
  try {
    window.localStorage.setItem(TOKEN_KEY, JSON.stringify(v));
  } catch {
    /* 저장 못 함 */
  }
}
function clearToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* 없음 */
  }
}
let expTimer = 0;
/** 12시간이 지나면 토큰을 지우고 운영자 끄기 */
function armExpiry(exp: number) {
  window.clearTimeout(expTimer);
  expTimer = window.setTimeout(() => turnOff("운영자 확인 12시간이 지나서 꺼졌어요"), Math.max(0, Math.min(exp - Date.now(), 2 ** 31 - 1)));
}
function hoursLeft(exp: number) {
  const m = Math.max(0, Math.round((exp - Date.now()) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`;
}
function refreshOffBtn() {
  const b = document.getElementById("set-admin-off");
  if (b) b.hidden = !ok && !loadToken();
}
/** 운영자 끄기: 토큰 지우고 🛠 숨김 · 서버에도 알림 */
function turnOff(note: string) {
  window.clearTimeout(expTimer);
  clearToken();
  ok = false;
  room?.send("adminLogout", {});
  const btn = document.getElementById("admin-btn");
  if (btn) btn.hidden = true;
  const panel = document.getElementById("admin-panel");
  if (panel) panel.hidden = true;
  (window as unknown as { __admin?: boolean }).__admin = false;
  const msg = document.getElementById("set-admin-msg");
  if (msg) msg.textContent = note;
  refreshOffBtn();
}
function becomeAdmin(exp: number, auto: boolean) {
  ok = true;
  ensurePanel();
  $id("admin-btn").hidden = false;
  (window as unknown as { __admin?: boolean }).__admin = true;
  $id("set-admin-msg").textContent = `✅ 운영자${auto ? " (자동 확인)" : " 확인됨"} — 화면 구석 🛠 · ${hoursLeft(exp)} 남음`;
  armExpiry(exp);
  refreshOffBtn();
}

type AdminPlayer = { id: string; name: string; cls: string; lv: number; dead: boolean; god: boolean; me: boolean };
type AdminRoom = { code: string; n: number; max: number; day: number; phase: string; diff: string; mode: string; endless: number; admin: boolean; mons: number; tick: number };
type AdminResult = { op: string; ok: boolean; text?: string; reason?: string; token?: string; exp?: number; players?: AdminPlayer[]; rooms?: AdminRoom[]; stats?: Record<string, number> };

/** 설정 창의 운영자 칸 (타이틀에서도 보이지만, 확인은 게임에 들어간 뒤) */
export function setupAdminField() {
  const input = $id("set-admin-key") as HTMLInputElement;
  const msg = $id("set-admin-msg");
  const go = () => {
    const key = input.value;
    input.value = ""; // 화면에도 남기지 않음
    if (!key) return;
    if (!room) {
      msg.textContent = "게임에 들어간 뒤 쓸 수 있어요";
      return;
    }
    msg.textContent = "확인 중…";
    room.send("adminLogin", { key });
  };
  $id("set-admin-go").addEventListener("click", go);
  // 59-1단계: 운영자 끄기 (토큰 지움)
  $id("set-admin-off").addEventListener("click", () => turnOff("운영자 모드를 껐어요"));
  refreshOffBtn();
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") go();
  });
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function ensurePanel(): HTMLElement {
  let panel = document.getElementById("admin-panel");
  if (panel) return panel;
  const btn = el("button", "", "🛠");
  btn.id = "admin-btn";
  btn.type = "button";
  btn.title = "운영자";
  btn.setAttribute("aria-label", "운영자 버튼판");
  btn.hidden = true;
  document.body.append(btn);

  panel = el("div");
  panel.id = "admin-panel";
  panel.hidden = true;
  panel.innerHTML = `
    <div class="modal-card admin-card">
      <h2>🛠 운영자</h2>
      <p class="admin-warn">판에 손대는 버튼을 쓰면 이 판은 <b>운영자 사용</b> — 환생 점수·업적·기록이 없어요 (공지·목록은 괜찮아요)</p>
      <h3>판</h3>
      <div class="admin-grid">
        <button type="button" data-op="winFinal">🏆 최종 보스 이기기</button>
        <button type="button" data-op="endless" data-n="1">♾️ 무한 +1일</button>
        <button type="button" data-op="endless" data-n="10">♾️ 무한 +10일</button>
        <span class="admin-day"><input id="admin-day" type="number" min="1" max="999" inputmode="numeric" placeholder="n" /><button type="button" data-op="gotoDay">📅 n일째로 가기</button></span>
        <button type="button" data-op="phase">🌗 밤/낮 바꾸기</button>
        <button type="button" data-op="fillRes">📦 자원 가득</button>
        <button type="button" data-op="killAll">💨 몬스터 모두 없애기</button>
        <button type="button" data-op="boss">👑 보스 부르기</button>
      </div>
      <h3>사람</h3>
      <div class="admin-grid">
        <button type="button" data-op="players">👥 플레이어 목록</button>
      </div>
      <div id="admin-players"></div>
      <h3>서버</h3>
      <div class="admin-grid">
        <button type="button" data-op="rooms">🏠 지금 열린 방 목록</button>
        <button type="button" data-op="stats">⏱️ 서버 틱·몹 수</button>
      </div>
      <div id="admin-out"></div>
      <h3>공지</h3>
      <div class="admin-notice">
        <input id="admin-notice-text" type="text" maxlength="120" placeholder="모두에게 보낼 한 줄" />
        <button type="button" data-op="notice">📢 모두에게 공지 보내기</button>
      </div>
      <p id="admin-msg"></p>
      <button type="button" class="title-btn primary" data-admin-close>닫기</button>
    </div>`;
  document.body.append(panel);

  btn.addEventListener("click", () => {
    panel!.hidden = !panel!.hidden;
  });
  panel.addEventListener("click", (e) => {
    if (e.target === panel) panel!.hidden = true;
  });
  panel.querySelector("[data-admin-close]")!.addEventListener("click", () => (panel!.hidden = true));
  // 키를 눌러도 게임 조작으로 새지 않게
  panel.addEventListener("keydown", (e) => e.stopPropagation());
  panel.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-op]");
    if (!b || !room) return;
    const op = b.dataset.op!;
    const msg: Record<string, unknown> = { op };
    if (op === "endless") msg.n = Number(b.dataset.n);
    if (op === "gotoDay") msg.n = Number(($id("admin-day") as HTMLInputElement).value);
    if (op === "notice") {
      const t = $id("admin-notice-text") as HTMLInputElement;
      msg.text = t.value;
      t.value = "";
    }
    if (op === "kick" || op === "god") msg.id = b.dataset.id;
    if (op === "god") msg.on = b.dataset.on === "1";
    const touches = !["players", "rooms", "stats", "notice"].includes(op);
    if (touches && !room.state.adminUsed && !window.confirm("이 판은 운영자 사용으로 표시돼요 (환생 점수·업적·기록 없음). 할까요?")) return;
    if (op === "kick" && !window.confirm(`${b.dataset.name ?? ""} 님을 내보낼까요?`)) return;
    room.send("admin", msg);
  });
  return panel;
}

function renderPlayers(list: AdminPlayer[]) {
  const box = $id("admin-players");
  box.textContent = "";
  for (const p of list) {
    const row = el("div", "admin-row-p");
    row.append(el("span", "", `${classOf(p.cls).icon} ${p.name} · Lv ${p.lv}${p.dead ? " · 쓰러짐" : ""}${p.me ? " (나)" : ""}`));
    const god = el("button", "", p.god ? "🛡️ 무적 끄기" : "🛡️ 무적 켜기");
    god.type = "button";
    Object.assign(god.dataset, { op: "god", id: p.id, on: p.god ? "0" : "1" });
    row.append(god);
    if (!p.me) {
      const kick = el("button", "", "👋 강퇴");
      kick.type = "button";
      Object.assign(kick.dataset, { op: "kick", id: p.id, name: p.name });
      row.append(kick);
    }
    box.append(row);
  }
}

function renderOut(r: AdminResult) {
  const out = $id("admin-out");
  out.textContent = "";
  if (r.rooms) {
    const t = el("table", "admin-table");
    const head = t.insertRow();
    for (const h of ["방 코드", "인원", "날짜", "난이도", "몹", "틱"]) head.append(el("th", "", h));
    for (const x of r.rooms) {
      const tr = t.insertRow();
      const diff = (GAME_DIFFICULTIES as Record<string, { name: string }>)[x.diff]?.name ?? x.diff;
      const day = `${x.day}일${x.phase === "night" ? " 밤" : ""}${x.endless ? ` (무한 ${x.endless})` : ""}${x.mode === "adventure" ? " · 모험" : ""}${x.admin ? " · 🛠" : ""}`;
      for (const c of [x.code, `${x.n}/${x.max}`, day, diff, String(x.mons), `${x.tick}ms`]) tr.insertCell().textContent = c;
    }
    out.append(t);
  }
  if (r.stats) {
    const s = r.stats;
    out.append(el("p", "", `서버 틱 평균 ${s.tickAvg}ms · 최대 ${s.tickMax}ms · 이 방 몬스터 ${s.mons} · 열린 방 ${s.rooms} · 접속 ${s.people}명 · 메모리 ${s.mem}MB`));
  }
}

/** 게임에 들어간 뒤 (방마다) */
export function setupAdmin(r: Room) {
  room = r;
  ok = false;
  const badge = () => {
    const used = !!r.state.adminUsed;
    $id("admin-used-badge").hidden = !used;
    $id("admin-used-note").hidden = !used;
  };
  collection.setBlocked(() => !!room?.state?.adminUsed);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (getStateCallbacks(r)(r.state) as any).listen("adminUsed", badge);
  r.onMessage("adminNotice", (e: { text: string }) => showSoftNotice("📢 운영자 공지", e.text, 6000));
  r.onMessage("adminResult", (e: AdminResult) => {
    if (e.op === "login") {
      if (!e.ok) {
        $id("set-admin-msg").textContent = e.reason ?? "안 돼요";
        return;
      }
      // 59-1단계: 12시간 토큰 저장 → 새 판·이어하기·다른 방에서 자동 확인
      if (e.token && e.exp) saveToken({ token: e.token, exp: e.exp });
      becomeAdmin(e.exp ?? Date.now() + 12 * 3600_000, false);
      return;
    }
    if (e.op === "token") {
      if (e.ok) becomeAdmin(e.exp ?? loadToken()?.exp ?? Date.now(), true);
      else {
        // 시간이 지났거나 ADMIN_KEY 가 바뀜 → 토큰을 지움
        clearToken();
        $id("set-admin-msg").textContent = e.reason ?? "";
        refreshOffBtn();
      }
      return;
    }
    if (e.op === "logout") return;
    if (!ok) return;
    $id("admin-msg").textContent = e.ok ? `✅ ${e.text ?? ""}` : `🙅 ${e.reason ?? ""}`;
    if (e.players) renderPlayers(e.players);
    if (e.rooms || e.stats) renderOut(e);
    if (e.ok && (e.op === "god" || e.op === "kick")) r.send("admin", { op: "players" });
    if (!e.ok && e.op === "denied") showToast(e.reason ?? "운영자 확인이 필요해요", 2000);
  });
  // 59-1단계: 저장해 둔 토큰이 있으면 서버에 다시 확인 (서버가 서명·12시간을 확인)
  const saved = loadToken();
  if (saved) r.send("adminToken", { token: saved.token });
  else {
    $id("admin-btn")?.toggleAttribute("hidden", true);
    refreshOffBtn();
  }
}
