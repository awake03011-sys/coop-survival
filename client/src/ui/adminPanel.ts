/**
 * 55-12단계: 운영자 모드 화면.
 * - 설정 맨 아래 "🛠 운영자" 칸에 암호 → 서버가 확인 (1분에 5번까지). 암호는 어디에도 저장하지 않는다.
 * - 맞으면 화면 구석에 🛠 버튼 → 손가락으로 누르기 쉬운 큰 버튼판.
 * - 명령은 모두 서버가 다시 확인한다. 판에 손대는 명령을 쓰면 그 판은 "운영자 사용" (환생 점수·업적·기록 없음).
 *   공지·방 목록·플레이어 목록·서버 상태는 판에 손대지 않음.
 */
import { showRotateHintNow } from "./rotateHint";
import { openReportNote } from "./bpMarket";
import { marketApi } from "../net/marketApi";
import { MARKET_PRICE_MAX, parseMarketPrice } from "../../../shared/src/data/market";
import { NAME_RANKS } from "../../../shared/src/data/nameRank";
import { lastServerOrder, pullBpOrder, pushBpOrderNow } from "../net/bpOrderApi";
import { loadMyBlueprints } from "./myBlueprints";
import { cancelAllGhosts } from "./blueprintPanel";
import { getSettings, updateSettings } from "../settings";
import { showOverlaps } from "./overlapCheck";
import { setPhotoMode } from "./photoMode";
import { getStateCallbacks, type Room } from "colyseus.js";
import { collection } from "../progress/collection";
import { showSoftNotice, showToast } from "./hud";
import {
  ADMIN_BOSSES, ADMIN_BOSS_HP, ADMIN_BOSS_MULS, ADMIN_BOT_MAX, ADMIN_DUEL_KINDS, ADMIN_MOBS, ADMIN_MOB_MAX, ADMIN_SKY_CASTS, ADMIN_SKY_CAST_NAMES,
  ADMIN_GUARD_CASTS, type PartyRow,
  CLASS_IDS, classOf, GAME_DIFFICULTIES, GAME_DIFFICULTY_IDS, HIDDEN_OF, hiddenKeyOf, MONSTERS, PET_KINDS, PETS, BUILDINGS, type BuildingKind,
} from "../../../shared/src/constants";
import { HIDDEN_ACH_ORDER } from "../../../shared/src/data/achievements";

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
type AdminAch = { k: string; name: string; icon: string; have: boolean; line: string; detail?: string };
type AdminResult = {
  op: string; ok: boolean; text?: string; reason?: string; token?: string; exp?: number; players?: AdminPlayer[]; rooms?: AdminRoom[]; stats?: Record<string, number>;
  ach?: AdminAch[]; flag?: string; on?: boolean; god?: boolean; id?: string; frozen?: boolean;
  party?: PartyRow[]; n?: number;
};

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

const opt = (v: string, t: string) => `<option value="${v}">${t}</option>`;
/** 7개 탭 (59-2단계) — 판에 손대지 않는 명령: 목록·상태·공지·업적 보기·코드 확인 */
const TABS = [
  ["boss", "👑 보스"],
  ["mob", "👾 몹"],
  ["time", "🌗 시간"],
  ["me", "🙋 나"],
  ["town", "🏠 마을"],
  ["rec", "🏅 기록"],
  ["server", "🖥️ 서버"],
] as const;
const READ_ONLY = ["players", "rooms", "stats", "notice", "ach", "code", "partyInfo", "elsewhere"];
/** [나] 탭 켜기/끄기 버튼 (서버 결과로 표시) */
const flags: Record<string, boolean> = {};

function paneHtml(): string {
  const bosses = ADMIN_BOSSES.map((b) => opt(b.id, b.name)).join("");
  const duelKinds = ADMIN_DUEL_KINDS.map((k) => opt(k, MONSTERS[k].name)).join("");
  const muls = ADMIN_BOSS_MULS.map((m) => opt(String(m), `세기 ×${m}`)).join("");
  const hps = [...ADMIN_BOSS_HP].reverse().map((h) => opt(String(h), `체력 ${Math.round(h * 100)}%`)).join("");
  const mobs = ADMIN_MOBS.map((k) => opt(k, MONSTERS[k].name)).join("");
  const diffs = GAME_DIFFICULTY_IDS.map((d) => opt(d, `${GAME_DIFFICULTIES[d].icon} ${GAME_DIFFICULTIES[d].name}`)).join("");
  const classes = CLASS_IDS.map((c) => opt(c, `${classOf(c).icon} ${classOf(c).name}${hiddenKeyOf(c) ? " (숨은 친구)" : ""}`)).join("");
  // 68단계: 짓기 설명 수치 시험용 건물 목록 (꾸미기 빼고)
  const tipKinds = (Object.keys(BUILDINGS) as BuildingKind[]).filter((k) => !k.startsWith("deco_")).map((k) => opt(k, `${BUILDINGS[k].icon} ${BUILDINGS[k].name}`)).join("");
  const pets = PET_KINDS.map((k) => opt(k, `${PETS[k].icon ?? "🐾"} ${PETS[k].name}`)).join("");
  const hidden = HIDDEN_ACH_ORDER.map((k) => opt(k, `${classOf(HIDDEN_OF[k]).icon} ${classOf(HIDDEN_OF[k]).name}`)).join("");
  return `
    <section data-pane="boss">
      <div class="admin-form">
        <label>보스<select id="admin-boss">${bosses}</select></label>
        <label>결투 상대<select id="admin-duel-kind">${duelKinds}</select></label>
        <label>세기<select id="admin-boss-mul">${muls}</select></label>
        <label>체력<select id="admin-boss-hp">${hps}</select></label>
      </div>
      <div class="admin-grid">
        <button type="button" data-op="bossSpawn">👑 고른 보스 바로 부르기</button>
        <button type="button" data-op="bossHalf">💔 보스 체력 반으로</button>
        <button type="button" data-op="bossNext">⏭️ 보스 다음 페이즈로</button>
        <button type="button" data-op="bossStack">📊 보스 3마리 같이 (체력 줄 쌓기 시험)</button>
        <button type="button" data-op="bossKill">💨 보스 모두 없애기</button>
        <button type="button" data-op="boss">👑 보스 부르기 (오늘 밤 보스)</button>
        <button type="button" data-op="winFinal">🏆 최종 보스 이기기</button>
        <button type="button" data-op="bossWall">🧱 수호자 곁에 돌벽 놓기</button>
      </div>
      <p class="admin-hint">결투는 여우신사일 때만 — [나] 탭에서 직업을 바꿀 수 있어요</p>
      <p class="admin-hint">🐉 수호자 4마리 기술 · 기믹 바로 시험 (위에서 수호자를 불러 놓은 뒤 — 가장 가까운 그 수호자가 써요)</p>
      <div class="admin-form">
        <label>수호자 기술<select id="admin-guard-cast">${ADMIN_GUARD_CASTS.map((c) => opt(`${c.kind}|${c.name}`, `${MONSTERS[c.kind].name} · ${c.name}`)).join("")}</select></label>
      </div>
      <div class="admin-grid">
        <button type="button" data-op="guardCast">✨ 고른 기술 바로 쓰기</button>
        <button type="button" data-op="guardGim" data-g="brazierOff">🔥 불새 화로 모두 끄기</button>
        <button type="button" data-op="guardGim" data-g="shellBreak">❄️ 거북 등껍질 깨기</button>
        <button type="button" data-op="guardGim" data-g="clones">🌿 덩굴 여왕 분신 부르기</button>
        <button type="button" data-op="guardLight">💡 내 옆에 조명탑 놓기</button>
        <button type="button" data-op="zoneBloom">✨ 보스 구역 자원 생기기 (가장 가까운 구역)</button>
        <button type="button" data-op="guardianGear">🎁 수호자 보상 받기 (나만 · 난이도 등급)</button>
        <button type="button" data-op="guardianGear" data-b="helm">🎁 수호자 보상: 투구 (또 누르면 +1강)</button>
      </div>
      <p class="admin-hint">🌌 30일 히든 보스 기술 바로 쓰기 (불러 놓은 뒤)</p>
      <div class="admin-grid">
        ${ADMIN_SKY_CASTS.map((p) => `<button type="button" data-op="skyCast" data-p="${p}">${ADMIN_SKY_CAST_NAMES[p]}</button>`).join("")}
      </div>
      <p class="admin-hint">✨ 30일 히든 보스 직업 균형 시험 (불러 놓은 뒤)</p>
      <div class="admin-grid">
        <button type="button" data-op="skyDust">✨ 별가루 놓기</button>
        <button type="button" data-op="skyBallista">🌠 노포 바로 짓기</button>
        <button type="button" data-op="skyPaw">🐾 앞발 하나 내 옆 땅으로 (맞히기 시험)</button>
      </div>
      <p class="admin-hint">🌌 30일 히든 보스 무대 (위에서 [30일 히든 보스]를 불러 무대로 간 뒤)</p>
      <div class="admin-grid">
        <button type="button" data-op="skyDimWin">🏆 무대에서 바로 이기기</button>
        <button type="button" data-op="skyDimLose">💫 무대에서 모두 쓰러지기</button>
        <button type="button" data-op="skyGift">🧣 첫 승리 꾸미기 켜기/끄기</button>
      </div>
    </section>
    <section data-pane="mob" hidden>
      <div class="admin-form">
        <label>몹<select id="admin-mob">${mobs}</select></label>
        <label>마리<input id="admin-mob-n" type="number" min="1" max="${ADMIN_MOB_MAX}" value="10" inputmode="numeric" /></label>
        <label>어디<select id="admin-mob-at">${opt("me", "내 주변")}${opt("altar", "재단 쪽")}</select></label>
      </div>
      <div class="admin-grid">
        <button type="button" data-op="mobs">👾 몹 부르기</button>
        <button type="button" data-op="raid">📣 대규모 습격 지금 시작</button>
        <button type="button" data-op="killAll">💨 몬스터 모두 없애기</button>
        <button type="button" data-op="freeze" data-flag="frozen">❄️ 몹 멈추기/풀기</button>
      </div>
      <div class="admin-form">
        <label>난이도<select id="admin-diff">${diffs}</select></label>
        <button type="button" data-op="setDiff">⚙️ 이 판 난이도 바꾸기</button>
        <button type="button" data-op="partyInfo">👥 인원별 세기 보기</button>
      </div>
      <div id="admin-party"></div>
      <p class="admin-hint">배고픔·건설 시간은 바로, 밤 몹은 다음 밤부터 바뀌어요 · 악몽·헬이면 12시 AI 마을이 생겨요</p>
    </section>
    <section data-pane="time" hidden>
      <div class="admin-grid">
        <button type="button" data-op="phase">🌗 밤/낮 바꾸기</button>
        <span class="admin-day"><input id="admin-day" type="number" min="1" max="999" inputmode="numeric" placeholder="n" /><button type="button" data-op="gotoDay">📅 n일째로 가기</button></span>
        <span class="admin-day"><input id="admin-eday" type="number" min="0" max="900" inputmode="numeric" placeholder="n" /><button type="button" data-op="endlessGoto">♾️ 무한 n일째로 가기</button></span>
        <button type="button" data-op="endless" data-n="1">♾️ 무한 +1일</button>
        <button type="button" data-op="endless" data-n="10">♾️ 무한 +10일</button>
      </div>
      <h3>시간 빠르기 (낮/밤 시계)</h3>
      <div class="admin-grid admin-seg">
        <button type="button" data-op="timeScale" data-x="1">▶️ ×1</button>
        <button type="button" data-op="timeScale" data-x="2">⏩ ×2</button>
        <button type="button" data-op="timeScale" data-x="5">⏩ ×5</button>
        <button type="button" data-op="timeScale" data-x="0">⏸️ 시간 멈추기</button>
        <button type="button" data-op="playTime" data-min="60">⏱️ 플레이 시간 +60분 (시간 표시 · 결과 화면 시험)</button>
        <button type="button" data-local="playTimeToggle">⏱️ 플레이 시간 보이기 켜기/끄기 (내 화면 설정)</button>
        <button type="button" data-op="gameSpeed" data-x="1">🎮 게임 속도 ×1</button>
        <button type="button" data-op="gameSpeed" data-x="2">🎮 게임 속도 ×2</button>
        <button type="button" data-op="gameSpeed" data-x="3">🎮 게임 속도 ×3 (서버 틱 재기)</button>
      </div>
    </section>
    <section data-pane="me" hidden>
      <div class="admin-grid">
        <button type="button" data-op="god" data-flag="god">🛡️ 무적</button>
        <button type="button" data-op="oneHit" data-flag="oneHit">💥 한 방에 쓰러뜨리기</button>
        <button type="button" data-op="fast" data-flag="fast">👟 빠른 이동</button>
        <button type="button" data-op="noCd" data-flag="noCd">⚡ 쿨타임 없음 (궁극기 포함)</button>
        <button type="button" data-op="ultCharge">🌟 궁극기 바로 충전</button>
        <button type="button" data-op="deepLv" data-n="30">📈 환생 90레벨 능력치 Lv30 (이 판만)</button>
        <button type="button" data-op="deepLv" data-n="90">📈 환생 90레벨 능력치 Lv90 (이 판만)</button>
        ${NAME_RANKS.map((r) => `<button type="button" data-op="nameRank" data-n="${r.id}">🏷️ 이름 색 ${r.id ? `${r.name} (${r.how})` : "칭호 없음"} · 이 판만</button>`).join("")}
        <button type="button" data-op="nameRankInfo">🏷️ 서버에 저장된 내 이름 색 보기</button>
        <button type="button" data-op="guardDot">☠️ 수호자 독 웅덩이 밟기 (난이도별 지속 피해 · 피해 배율 보기)</button>
        <button type="button" data-op="bigHit">💢 큰 피해 1번 맞기 (100 · 거인의 분노 최대 10 시험)</button>
        <button type="button" data-local="ultFx">✨ 궁극기 연출 보기 (내 화면만 · 6초)</button>
        <button type="button" data-local="rangeRing">🎯 공격 사거리 원 켜기/끄기 (내 화면 설정)</button>
        <button type="button" data-op="noHunger" data-flag="noHunger">🍙 배고픔 끄기</button>
        <button type="button" data-op="hungerZero">🍙 배고픔 0으로 (난이도별 피해 시험)</button>
        <button type="button" data-op="tpArm">📍 순간이동 (지도에서 누르기)</button>
      </div>
      <p class="admin-hint">📐 67단계 화면 기준 (내 화면에서만 · 판에는 손대지 않음)</p>
      <div class="admin-grid">
        <button type="button" data-local="rotateHint">📱 세로 화면 안내 보기</button>
        <button type="button" data-local="overlap">📐 화면 겹침 검사</button>
        <button type="button" data-local="photo">📷 UI 숨기기 시험 (3초 뒤 다시 보임)</button>
        <button type="button" data-local="tutorial">🎩 안내 처음부터 (초보자 안내 5단계)</button>
      </div>
      <div class="admin-form">
        <label>직업<select id="admin-cls">${classes}</select></label>
        <button type="button" data-op="setClass">🔄 직업 바꾸기</button>
        <label>보조 직업<select id="admin-cls2"><option value="">없음</option>${classes}</select></label>
        <button type="button" data-op="setSub">🎒 보조 직업 정하기</button>
        <button type="button" data-op="repick">🎓 직업 고르기 다시 열기 (순서 시험)</button>
        <button type="button" data-op="elsewhere">📵 내 사람 id 로 접속한 곳 수</button>
        <button type="button" data-op="elsewhere" data-go="1">📵 "다른 곳에서 접속" 시험 (나를 끊음 · 판은 이어하기로 남음)</button>
        <button type="button" data-op="swapNow">🔁 주↔보조 바로 바꾸기</button>
        <button type="button" data-op="swapCd">⏱️ 직업 바꾸기 쿨타임 0</button>
        <button type="button" data-op="subKeep">👥 여럿이어도 계속 직업 바꾸기 (켜기/끄기)</button>
        <label>펫<select id="admin-pet">${pets}</select></label>
        <button type="button" data-op="pet">🐾 펫 받기</button>
      </div>
      <p class="admin-hint">숨은 친구도 해금 없이 시험할 수 있어요 (이 판에서만) · 직업 2개 바꾸기는 혼자인 판에서만 (운영자 바로 바꾸기는 여럿이어도 됨)</p>
    </section>
    <section data-pane="town" hidden>
      <div class="admin-grid">
        <button type="button" data-op="fillRes">📦 자원 가득</button>
        <button type="button" data-op="resZero">📭 자원 0</button>
        <button type="button" data-op="ghostWall">👻 발밑에 짓는 중인 벽 (지나가기 시험)</button>
        <button type="button" data-op="finishAll">🏗️ 모든 건물 바로 완성</button>
        <button type="button" data-op="buildLanes">🔨 내 건설 · 봇 건설 따로 시험 (짓는 중 2곳씩)</button>
        <button type="button" data-op="maxLevel">⬆️ 모든 건물 최고 레벨</button>
        <button type="button" data-op="bldHalf">🏚️ 건물 체력 반으로</button>
        <button type="button" data-local="bpReportNote">🚩 배치도 신고 "기타" 사유 창 (서버 검사 결과 보기)</button>
        <button type="button" data-local="bpOrder">↕️ 내 배치도 순서: 서버에 보내고 다시 받아 보기</button>
        <button type="button" data-op="bpGhosts">👻 내 위쪽에 배치도 1장 놓기 (🧹 배치도 취소 시험)</button>
        <button type="button" data-local="bpCancelAll">🧹 배치도 취소 (안 지은 유령 모두 · 지은 건물은 그대로)</button>
        <button type="button" data-local="bpPrice">💲 배치도 가격 직접 적기 검사 (0~50 · 서버에 51 보내 거절 확인 · 올리지 않음)</button>
        <button type="button" data-op="goldClear">🔨 금빛 포탑 모두 빼기 (장인의 손길 다시 시험)</button>
        <button type="button" data-op="altar" data-to="full">🕯️ 재단 체력 회복</button>
        <button type="button" data-op="altar" data-to="half">🕯️ 재단 체력 반으로</button>
        <button type="button" data-op="altar" data-to="hit">🔮 제단 조금 맞히기 (위쪽 제단 체력 강조 시험)</button>
      </div>
      <div class="admin-form">
        <label>상자 결과<select id="admin-mystery">${opt("mobs", "몹")}${opt("res", "자원")}${opt("jackpot", "전체 자원")}</select></label>
        <button type="button" data-op="mystery">🎁 미스터리 상자 놓기</button>
        <label>봇<input id="admin-bots" type="number" min="1" max="${ADMIN_BOT_MAX}" value="1" inputmode="numeric" /></label>
        <button type="button" data-op="bots">🤖 봇 n대 추가</button>
        <button type="button" data-op="rivalFront">🏰 나와 싸움 봇을 AI 마을 앞으로</button>
        <button type="button" data-op="rivalSpots">🚩 AI 전초기지 자리 시험 (보스 구역에 안 짓는지 · 하나 짓기)</button>
        <label>건물<select id="admin-tip-kind">${tipKinds}</select></label>
        <button type="button" data-local="buildTip">📋 건물 수치 설명 보기 (짓기 목록과 같은 설명 · 5초)</button>
      </div>
    </section>
    <section data-pane="rec" hidden>
      <div class="admin-grid">
        <button type="button" data-op="ach">🏅 업적 진행도 보기</button>
      </div>
      <div id="admin-rec-out"></div>
      <div class="admin-form">
        <label>숨은 친구<select id="admin-hidden">${hidden}</select></label>
        <button type="button" data-op="hidden" data-on="1">🔓 해금 시험</button>
        <button type="button" data-op="hidden" data-on="0">🔒 잠금 시험</button>
      </div>
      <p class="admin-hint">해금·잠금 시험은 이 판에서만 — 진짜 기록에는 저장하지 않아요</p>
      <div class="admin-notice">
        <input id="admin-code" type="text" maxlength="20" autocomplete="off" placeholder="코드 (비우면 내 코드가 있는지만)" />
        <button type="button" data-op="code">🔑 이어받기 코드 확인</button>
      </div>
    </section>
    <section data-pane="server" hidden>
      <div class="admin-grid">
        <button type="button" data-op="players">👥 플레이어 목록</button>
        <button type="button" data-op="rooms">🏠 지금 열린 방 목록</button>
        <button type="button" data-op="stats">⏱️ 서버 틱·몹 수</button>
      </div>
      <div id="admin-players"></div>
      <div id="admin-out"></div>
      <div class="admin-notice">
        <input id="admin-notice-text" type="text" maxlength="120" placeholder="모두에게 보낼 한 줄" />
        <button type="button" data-op="notice">📢 모두에게 공지 보내기</button>
      </div>
    </section>`;
}

function showTab(panel: HTMLElement, tab: string) {
  panel.querySelectorAll<HTMLElement>("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== tab));
  panel.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
}

/** 켜기/끄기 버튼 표시 */
function paintFlags() {
  document.querySelectorAll<HTMLButtonElement>("#admin-panel [data-flag]").forEach((b) => {
    const on = !!flags[b.dataset.flag!];
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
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
      <div class="admin-head">
        <h2>🛠 운영자</h2>
        <p class="admin-warn">판에 손대는 버튼을 쓰면 이 판은 <b>운영자 사용</b> — 환생 점수·업적·기록이 없어요 (목록·공지·기록 보기는 괜찮아요)</p>
        <div class="admin-tabs" role="tablist">${TABS.map(([k, t]) => `<button type="button" role="tab" data-tab="${k}">${t}</button>`).join("")}</div>
      </div>
      ${paneHtml()}
      <div class="admin-foot">
        <p id="admin-msg"></p>
        <button type="button" class="title-btn primary" data-admin-close>닫기</button>
      </div>
    </div>`;
  document.body.append(panel);
  showTab(panel, "boss");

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
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-tab]");
    if (t) showTab(panel!, t.dataset.tab!);
  });
  const val = (id: string) => ($id(id) as HTMLInputElement | HTMLSelectElement).value;
  // 67단계: 내 화면에서만 보는 시험 버튼 (서버로 안 보냄 · 판에 손대지 않아서 "운영자 사용" 아님)
  panel.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-local]");
    if (!b) return;
    if (b.dataset.local === "rotateHint") {
      panel!.hidden = true;
      showRotateHintNow();
    }
    if (b.dataset.local === "buildTip") {
      panel!.hidden = true;
      window.dispatchEvent(new CustomEvent("admin-build-tip", { detail: val("admin-tip-kind") }));
    }
    if (b.dataset.local === "ultFx") {
      // 70단계: 궁극기 연출 (금빛 테두리 · 소리 · 몸 빛 · 발밑 고리 · 끝 글자) — 내 화면만
      panel!.hidden = true;
      window.dispatchEvent(new CustomEvent("admin-ult-fx", { detail: 6000 }));
    }
    if (b.dataset.local === "rangeRing") {
      // 70단계: 공격 사거리 원 (설정과 같은 값)
      const on = !getSettings().showRange;
      updateSettings({ showRange: on });
      showToast(on ? "🎯 공격 사거리 원 켬" : "🎯 공격 사거리 원 끔", 1500);
    }
    if (b.dataset.local === "bpReportNote") {
      // 71단계: "기타" 신고 사유 창 → 없는 배치도로 보내서 서버 검사(100자 · 나쁜 말)만 확인 (아무것도 바뀌지 않음)
      panel!.hidden = true;
      openReportNote("운영자 시험", async (note) => {
        try {
          await marketApi.report("admintest00", "etc", note);
          showToast("🚩 서버: 신고됨", 2500);
        } catch (err) {
          const m = err instanceof Error ? err.message : String(err);
          showToast(m === "없는 배치도예요" ? `🚩 서버 검사 통과 (${[...note].length}자) — 시험용이라 실제 신고는 안 돼요` : `🚩 서버: ${m}`, 3500);
        }
      });
    }
    if (b.dataset.local === "bpOrder") {
      // 71단계: 지금 순서를 서버에 보내고 다시 받아서 같은지 확인 (내 배치도만 · 판에 손대지 않음)
      void (async () => {
        const ok = await pushBpOrderNow();
        await pullBpOrder();
        const names = loadMyBlueprints().map((e, i) => `${i + 1}번 ${e.bp.name}`);
        showToast(ok ? `↕️ 서버 순서 ${lastServerOrder?.length ?? 0}개 · ${names.slice(0, 5).join(" · ") || "내 배치도 없음"}` : "↕️ 서버에 저장하지 못했어요", 4000);
      })();
    }
    if (b.dataset.local === "bpCancelAll" && room) {
      // 71단계: 📐 창의 [🧹 배치도 취소]와 같은 것 (서버가 다시 셈)
      cancelAllGhosts(room);
    }
    if (b.dataset.local === "bpPrice") {
      // 71단계: 화면 검사(여러 값) + 서버 검사(한도 밖 51 → 거절) — 실제로 올리지 않음
      const local = ["0", "7", "37", "50", "51", "-1", "2.5", "abc"].map((t) => `${t}→${parseMarketPrice(t) ?? "✕"}`).join(" ");
      const parts = Array.from({ length: 5 }, (_, i) => ({ kind: "stone_wall" as const, dx: i - 2, dy: -9 }));
      void marketApi.upload({ v: 1, name: "운영자 가격 시험", mode: "survival", parts }, MARKET_PRICE_MAX + 1, "운영자").then(
        () => showToast(`💲 화면: ${local} · 서버: 받아들임 (확인 필요)`, 5000),
        (err) => showToast(`💲 화면: ${local} · 서버(${MARKET_PRICE_MAX + 1}): ${err instanceof Error ? err.message : err}`, 5000),
      );
    }
    if (b.dataset.local === "playTimeToggle") {
      // 71단계: 플레이 시간 (설정과 같은 값)
      const on = !getSettings().showPlayTime;
      updateSettings({ showPlayTime: on });
      showToast(on ? "⏱️ 플레이 시간 켬" : "⏱️ 플레이 시간 끔", 1500);
    }
    if (b.dataset.local === "tutorial") {
      // 69단계: 초보자 안내를 처음부터 (내 화면만)
      panel!.hidden = true;
      window.dispatchEvent(new Event("tutorial:restart"));
    }
    if (b.dataset.local === "photo") {
      // 68단계: F9 와 같은 UI 숨기기 → 3초 뒤 저절로 다시 보임
      panel!.hidden = true;
      setPhotoMode(true);
      window.setTimeout(() => setPhotoMode(false), 3000);
    }
    if (b.dataset.local === "overlap") {
      panel!.hidden = true;
      // 창이 닫힌 다음 화면으로 재기
      window.setTimeout(() => {
        const list = showOverlaps();
        showToast(list.length ? `📐 겹침 ${list.length}곳: ${list.slice(0, 4).map((o) => `${o.a} ↔ ${o.b}`).join(" · ")}` : `📐 겹침 없음 (${window.innerWidth}×${window.innerHeight})`);
      }, 120);
    }
  });
  panel.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-op]");
    if (!b || !room) return;
    const op = b.dataset.op!;
    const msg: Record<string, unknown> = { op };
    if (op === "endless") msg.n = Number(b.dataset.n);
    if (op === "gotoDay") msg.n = Number(val("admin-day"));
    if (op === "endlessGoto") msg.n = Number(val("admin-eday"));
    if (op === "notice") {
      const t = $id("admin-notice-text") as HTMLInputElement;
      msg.text = t.value;
      t.value = "";
    }
    if (op === "kick" || op === "god") msg.id = b.dataset.id;
    if (op === "god" && b.dataset.on !== undefined) msg.on = b.dataset.on === "1";
    if (op === "bossSpawn") Object.assign(msg, { which: val("admin-boss"), kind: val("admin-duel-kind"), mul: Number(val("admin-boss-mul")), hp: Number(val("admin-boss-hp")) });
    if (op === "mobs") Object.assign(msg, { kind: val("admin-mob"), n: Number(val("admin-mob-n")), at: val("admin-mob-at") });
    if (op === "timeScale") msg.x = Number(b.dataset.x);
    if (op === "gameSpeed") msg.x = Number(b.dataset.x);
    if (op === "skyCast") msg.p = b.dataset.p;
    if (op === "guardCast") msg.p = val("admin-guard-cast");
    if (op === "guardGim") msg.g = b.dataset.g;
    if (op === "deepLv" || op === "nameRank") msg.n = Number(b.dataset.n);
    if (op === "playTime") msg.min = Number(b.dataset.min);
    if (op === "setClass") msg.cls = val("admin-cls");
    if (op === "setSub") msg.cls = val("admin-cls2");
    if (op === "pet") msg.kind = val("admin-pet");
    if (op === "altar") msg.to = b.dataset.to;
    if (op === "elsewhere" && b.dataset.go) msg.go = true;
    if (op === "mystery") msg.roll = val("admin-mystery");
    if (op === "bots") msg.n = Number(val("admin-bots"));
    if (op === "setDiff") msg.d = val("admin-diff");
    if (op === "guardianGear" && b.dataset.b) msg.b = b.dataset.b;
    if (op === "hidden") Object.assign(msg, { k: val("admin-hidden"), on: b.dataset.on === "1" });
    if (op === "code") {
      const t = $id("admin-code") as HTMLInputElement;
      if (t.value.trim()) msg.code = t.value;
      t.value = ""; // 코드는 화면에 남기지 않음
    }
    const touches = !READ_ONLY.includes(op);
    if (touches && !room.state.adminUsed && !window.confirm("이 판은 운영자 사용으로 표시돼요 (환생 점수·업적·기록 없음). 할까요?")) return;
    if (op === "kick" && !window.confirm(`${b.dataset.name ?? ""} 님을 내보낼까요?`)) return;
    if (op === "tpArm") {
      // 큰 지도를 열고 누른 곳으로 (화면이 서버에 tp 를 보냄 → 서버가 다시 확인)
      panel!.hidden = true;
      showToast("📍 큰 지도에서 갈 곳을 눌러 주세요", 2500);
      window.dispatchEvent(new CustomEvent("admin-tp-arm"));
      return;
    }
    room.send("admin", msg);
  });
  return panel;
}

function renderAch(list: AdminAch[]) {
  const box = $id("admin-rec-out");
  box.textContent = "";
  for (const a of list) {
    const row = el("div", "admin-row-p");
    row.append(el("span", "", `${a.icon} ${a.name} ${a.have ? "✅ 해금" : "🔒"} · ${a.line}${a.detail ? ` (${a.detail})` : ""}`));
    box.append(row);
  }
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

/** 63단계: 인원별 세기 표 (지금 인원 줄 강조) */
function renderParty(rows: PartyRow[], now: number) {
  const box = $id("admin-party");
  box.textContent = "";
  const t = el("table", "admin-table");
  const head = t.insertRow();
  for (const h of ["인원", "밤 몹 수", "몹 체력", "몹 공격", "수호자 체력", "수호자 공격", "히든 보스 체력", "히든 보스 공격"]) head.append(el("th", "", h));
  for (const r of rows) {
    const tr = t.insertRow();
    if (r.n === Math.min(4, now)) tr.className = "on";
    for (const c of [`${r.n}명`, r.count, r.mobHp, r.mobDmg, r.guardHp, r.guardDmg, r.skyHp, r.skyDmg]) tr.insertCell().textContent = typeof c === "number" ? `×${c}` : c;
  }
  box.append(t);
}

/** 게임에 들어간 뒤 (방마다) */
export function setupAdmin(r: Room) {
  room = r;
  ok = false;
  for (const k of Object.keys(flags)) delete flags[k];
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
    if (e.ok && e.flag) flags[e.flag] = !!e.on;
    if (e.ok && e.op === "god" && (!e.id || e.id === r.sessionId)) flags.god = !!e.god;
    if (e.ok && e.op === "freeze") flags.frozen = !!e.frozen;
    paintFlags();
    if (e.ach) renderAch(e.ach);
    if (e.players) renderPlayers(e.players);
    if (e.rooms || e.stats) renderOut(e);
    if (e.party) renderParty(e.party, e.n ?? 1);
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
