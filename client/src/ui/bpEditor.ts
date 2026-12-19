/**
 * 30단계: 📐 배치도 만들기 (타이틀 화면, 게임 시작 전)
 * - 본진을 가운데 둔 격자에 건물 놓기 · 지우기 · 옮기기 · 돌리기 · 되돌리기
 * - 생존용 / 모험용 · 필요한 총 자원 실시간 · 짓는 순서 = 놓은 순서 ("방어 먼저" 정렬)
 * - 폰: 두 손가락 확대, 한 손가락 끌어 이동, 길게 눌러 지우기 · PC: 휠 확대, 오른쪽 클릭 지우기
 * - 내 배치도 10개 저장 · 추천 6종 복사 · 공유 코드 복사/붙여넣기
 * - 31단계: ✏️ 만들기 / 🛒 장터 / 📈 내 장터 탭 · ⬆️ 장터에 올리기 · 🛒 구입함 표시
 * - 32단계: 짓는 순서 바꾸기 (번호 켜고 끄기 · 순서 목록 끌기/▲▼/맨 앞으로 · 순서 다시 찍기) · 건물 200개
 */
import { BUILDINGS, type BuildingKind } from "../../../shared/src/data/buildings";
import { BLUEPRINTS, BLUEPRINT_IDS } from "../../../shared/src/data/blueprints";
import {
  CUSTOM_BP_MAX,
  CUSTOM_BP_VERSION,
  CUSTOM_NAME_MAX,
  CUSTOM_PARTS_MAX,
  CUSTOM_RANGE,
  CUSTOM_BASE_CLEAR,
  cellOk,
  cleanCustomName,
  customCost,
  customKindAllowed,
  customKinds,
  decodeCustom,
  defenseFirst,
  encodeCustom,
  partCells,
  rotateAll,
  turnKind,
  validateCustom,
  type CustomBlueprint,
  type CustomMode,
  type CustomPart,
} from "../../../shared/src/data/customBlueprints";
import { stockHtml } from "./resIcons";
import { blueprintPreview, partsPreview } from "./blueprintPanel";
import { deleteMyBlueprint, entryKey, loadMyBlueprints, ownCount, saveMyBlueprint, type BoughtFrom, type MyBlueprint } from "./myBlueprints";
import { makeDragSortable } from "./dragSort";
import { pullBpOrder, saveBpOrder } from "../net/bpOrderApi";
import { claimMarketEarnings, openUploadDialog, renderMarket, renderMarketMine, setMarketProgression, type MarketCtx } from "./bpMarket";
import type { Progression } from "../progress/Progression";

type Tool = "place" | "erase" | "move" | "rotate";
type Tab = "make" | "market" | "mine";

const N = CUSTOM_RANGE * 2 + 1;
const LONG_PRESS_MS = 500;

let root: HTMLElement | null = null;
let canvas: HTMLCanvasElement;
let g: CanvasRenderingContext2D;

let parts: CustomPart[] = [];
let mode: CustomMode = "survival";
let editId: string | undefined;
/** 31단계: 지금 고치는 것이 장터에서 산 배치도면 (올리기·공유 코드 막기) */
let editSrc: BoughtFrom | undefined;
let tab: Tab = "make";
let tool: Tool = "place";
let kind: BuildingKind = "stone_wall";
let moving: number | null = null;
let hover: { dx: number; dy: number } | null = null;
const history: string[] = [];
let dirty = false;
/** 32단계: 격자의 짓는 순서 번호 보이기 */
let showNums = true;
/** 32단계: 목록에서 누른 건물을 격자에서 잠깐 반짝임 */
let flash: { i: number; until: number } | null = null;
/** 32단계: "순서 다시 찍기" 모드 — 탭한 순서(건물 번호) */
let reorder: number[] | null = null;

/** 화면: 칸 크기 · 격자 왼쪽 위의 화면 위치 */
let cs = 24;
let ox = 0;
let oy = 0;

const $ = <T extends HTMLElement>(sel: string) => root!.querySelector<T>(sel)!;

export function setupBpEditor(progression?: Progression) {
  if (progression) setMarketProgression(progression);
  document.querySelectorAll<HTMLElement>("[data-open-bp-editor]").forEach((b) => b.addEventListener("click", () => openBpEditor()));
}

export function isBpEditorOpen() {
  return !!root && !root.hidden;
}

export function openBpEditor() {
  build();
  // 51단계: 열 때마다 새로 시작 — 지난번에 남은 끌기·순서 찍기·커서 상태를 비움 (그리던 배치도는 그대로)
  reorder = null;
  moving = null;
  hover = null;
  flash = null;
  if (!root!.isConnected) document.body.appendChild(root!);
  root!.hidden = false;
  if (!root!.dataset.tab) setTab("make");
  if (!parts.length && !editId) newBlueprint(false);
  renderAll();
  // 71단계: 서버에 맡긴 순서로 맞춤
  void pullBpOrder().then((changed) => {
    if (changed && isBpEditorOpen()) renderList();
  });
  requestAnimationFrame(() => {
    fit();
    draw();
  });
}

export function closeBpEditor() {
  reorder = null;
  if (root) root.hidden = true;
}

// ───────── 상태 바꾸기 ─────────

function snapshot() {
  history.push(JSON.stringify({ parts, mode }));
  if (history.length > 100) history.shift();
  dirty = true;
}

function undo() {
  if (reorder) return cancelReorder();
  const s = history.pop();
  if (!s) return say("되돌릴 게 없어요");
  const o = JSON.parse(s) as { parts: CustomPart[]; mode: CustomMode };
  reorder = null;
  parts = o.parts;
  mode = o.mode;
  moving = null;
  renderAll();
  say("↩️ 되돌렸어요");
}

function newBlueprint(msg = true) {
  reorder = null;
  parts = [];
  mode = "survival";
  editId = undefined;
  editSrc = undefined;
  history.length = 0;
  moving = null;
  dirty = false;
  if (root) $<HTMLInputElement>(".bpe-name").value = "";
  renderAll();
  if (msg) say("새 배치도");
}

function load(bp: CustomBlueprint, id: string | undefined, msg: string, src?: BoughtFrom) {
  reorder = null;
  parts = bp.parts.map((p) => ({ ...p }));
  mode = bp.mode;
  editId = id;
  editSrc = src;
  history.length = 0;
  moving = null;
  dirty = false;
  $<HTMLInputElement>(".bpe-name").value = bp.name;
  renderAll();
  fit();
  draw();
  say(msg);
}

function partAt(dx: number, dy: number): number {
  return parts.findIndex((p) => partCells(p).some((c) => c.dx === dx && c.dy === dy));
}

/** 그 자리에 놓을 수 있나 (skip: 옮기는 중인 건물은 빼고) */
function fits(p: CustomPart, skip = -1): string {
  for (const c of partCells(p)) {
    if (Math.abs(c.dx) > CUSTOM_RANGE || Math.abs(c.dy) > CUSTOM_RANGE) return "격자 밖이에요";
    if (!cellOk(c.dx, c.dy)) return "본진 자리는 비워 둬요";
    const i = partAt(c.dx, c.dy);
    if (i >= 0 && i !== skip) return "이미 건물이 있어요";
  }
  return "";
}

function tap(dx: number, dy: number) {
  const at = partAt(dx, dy);
  if (reorder) return tapReorder(at);
  if (tool === "place") {
    if (at >= 0) return say(`${BUILDINGS[parts[at].kind].name} 자리예요 (지우기: 오른쪽 클릭·길게 누르기)`);
    if (parts.length >= CUSTOM_PARTS_MAX) return say(`건물은 최대 ${CUSTOM_PARTS_MAX}개까지예요`);
    const p = { kind, dx, dy };
    const why = fits(p);
    if (why) return say(why);
    snapshot();
    parts.push(p);
  } else if (tool === "erase") {
    if (at < 0) return;
    erase(at);
    return;
  } else if (tool === "rotate") {
    if (at < 0) return;
    const k = turnKind(parts[at].kind);
    if (k === parts[at].kind) return say("이 건물은 돌려도 같아요 (울타리만 방향이 있어요 · 전체 돌리기는 🔃)");
    snapshot();
    parts[at] = { ...parts[at], kind: k };
  } else if (tool === "move") {
    if (moving === null) {
      if (at < 0) return;
      moving = at;
      say(`${BUILDINGS[parts[at].kind].name} — 옮길 자리를 누르세요`);
    } else {
      if (at === moving) {
        moving = null;
        say("옮기기 취소");
      } else {
        const p = { ...parts[moving], dx, dy };
        const why = fits(p, moving);
        if (why) return say(why);
        snapshot();
        parts[moving] = p;
        moving = null;
      }
    }
  }
  renderAll();
}

function erase(i: number) {
  if (reorder) return say("🔢 순서 다시 찍기 중에는 지울 수 없어요 (완료나 취소를 먼저)");
  snapshot();
  const name = BUILDINGS[parts[i].kind].name;
  parts.splice(i, 1);
  moving = null;
  renderAll();
  say(`🧽 ${name} 지움`);
}

function setMode(m: CustomMode) {
  if (m === mode) return;
  if (reorder) return say("🔢 순서 다시 찍기를 먼저 끝내 주세요");
  const keep = parts.filter((p) => customKindAllowed(p.kind, m));
  snapshot();
  const lost = parts.length - keep.length;
  parts = keep;
  mode = m;
  if (!customKindAllowed(kind, m)) kind = "stone_wall";
  renderAll();
  say(lost ? `${m === "adventure" ? "모험용" : "생존용"}으로 바꿈 · 이 모드에 없는 건물 ${lost}개를 뺐어요` : `${m === "adventure" ? "모험용" : "생존용"}으로 바꿈`);
}

function current(): CustomBlueprint | null {
  return validateCustom({ v: CUSTOM_BP_VERSION, name: cleanCustomName($<HTMLInputElement>(".bpe-name").value), mode, parts });
}

function save() {
  const name = cleanCustomName($<HTMLInputElement>(".bpe-name").value);
  if (!name) {
    $<HTMLInputElement>(".bpe-name").focus();
    return say("이름을 적어 주세요 (최대 12자)");
  }
  if (!parts.length) return say("건물을 하나 이상 놓아 주세요");
  const bp = current();
  if (!bp) return say("저장할 수 없는 배치예요");
  const e = saveMyBlueprint(bp, editId, editSrc);
  if (!e) return say(`내 배치도는 최대 ${CUSTOM_BP_MAX}개까지예요. 하나를 지우고 저장하세요`);
  editId = e.id;
  editSrc = e.src;
  dirty = false;
  renderList();
  say(`💾 "${bp.name}" 저장했어요`);
}

// ───────── 32단계: 짓는 순서 (parts 배열의 차례 = 짓는 차례) ─────────

/** 번호 = 보여 줄 짓는 순서. "다시 찍기" 중에는 찍은 것이 앞, 나머지는 기존 순서로 뒤 */
function orderPos(): number[] {
  const pos: number[] = new Array(parts.length);
  const picked = reorder ?? [];
  const seen = new Set(picked);
  const rest: number[] = [];
  for (let i = 0; i < parts.length; i++) if (!seen.has(i)) rest.push(i);
  [...picked, ...rest].forEach((idx, n) => (pos[idx] = n + 1));
  return pos;
}

function kickFlash() {
  const step = () => {
    if (!flash || !root || root.hidden) return;
    draw();
    if (performance.now() < flash.until) requestAnimationFrame(step);
    else {
      flash = null;
      draw();
    }
  };
  requestAnimationFrame(step);
}

/** 폰처럼 격자가 화면 밖이면 격자가 보이게 */
function showStage() {
  const r = $(".bpe-stage").getBoundingClientRect();
  if (r.bottom < 40 || r.top > innerHeight - 40) $(".bpe-stage").scrollIntoView({ block: "start", behavior: "smooth" });
}

function flashPart(i: number) {
  if (i < 0 || i >= parts.length) return;
  showStage();
  flash = { i, until: performance.now() + 1400 };
  kickFlash();
}

/** from 번째 건물을 to 번째로 (0부터) */
function moveTo(from: number, to: number) {
  if (reorder) return say("🔢 순서 다시 찍기를 먼저 끝내 주세요");
  to = Math.max(0, Math.min(parts.length - 1, to));
  if (from === to || from < 0 || from >= parts.length) return;
  snapshot();
  const [p] = parts.splice(from, 1);
  parts.splice(to, 0, p);
  moving = null;
  renderAll();
  flashPart(to);
  say(`🔢 ${BUILDINGS[p.kind].name}: ${from + 1}번 → ${to + 1}번`);
}

function startReorder() {
  if (parts.length < 2) return say("건물이 둘 이상 있어야 순서를 다시 찍을 수 있어요");
  reorder = [];
  moving = null;
  hover = null;
  renderAll();
  showStage();
  say("🔢 건물을 지을 순서대로 탭하세요");
}

function tapReorder(at: number) {
  if (!reorder || at < 0) return;
  if (reorder.includes(at)) return say(`이미 ${reorder.indexOf(at) + 1}번으로 찍었어요`);
  reorder.push(at);
  renderAll();
  if (reorder.length === parts.length) say(`🔢 모두 찍었어요 (${reorder.length}개) — ✅ 완료를 누르세요`);
}

function finishReorder() {
  if (!reorder) return;
  if (!reorder.length) {
    reorder = null;
    renderAll();
    return say("아직 찍은 건물이 없어서 순서는 그대로예요");
  }
  const picked = reorder;
  const seen = new Set(picked);
  const next = [...picked.map((i) => parts[i]), ...parts.filter((_, i) => !seen.has(i))];
  const n = picked.length;
  snapshot();
  parts = next;
  reorder = null;
  moving = null;
  renderAll();
  say(`🔢 ${n}개를 앞 번호로, 나머지 ${parts.length - n}개는 기존 순서로 뒤에 두었어요`);
}

function cancelReorder(msg = true) {
  if (!reorder) return;
  reorder = null;
  renderAll();
  if (msg) say("순서 다시 찍기를 취소했어요 (순서는 그대로)");
}

function copyCode() {
  if (editSrc) return say("🛒 장터에서 구입한 배치도는 공유 코드를 만들 수 없어요");
  const name = cleanCustomName($<HTMLInputElement>(".bpe-name").value) || "내 배치도";
  const bp = validateCustom({ v: CUSTOM_BP_VERSION, name, mode, parts });
  if (!bp) return say("건물을 하나 이상 놓아 주세요");
  const code = encodeCustom(bp);
  const box = $<HTMLInputElement>(".bpe-code");
  box.value = code;
  box.select();
  navigator.clipboard?.writeText(code).then(
    () => say(`📋 코드를 복사했어요 (${code.length}자)`),
    () => say("📋 코드를 만들었어요 — 칸의 글자를 길게 눌러 복사하세요"),
  );
  if (!navigator.clipboard) say("📋 코드를 만들었어요 — 칸의 글자를 복사하세요");
}

function pasteCode() {
  const box = $<HTMLInputElement>(".bpe-code");
  const bp = decodeCustom(box.value);
  if (!bp) return say("❌ 올바르지 않은 코드예요 (무시했어요)");
  load(bp, undefined, `📥 "${bp.name}" 가져왔어요 — 저장하면 내 배치도에 들어가요`);
  dirty = true;
}

function copyPreset(id: (typeof BLUEPRINT_IDS)[number]) {
  const def = BLUEPRINTS[id];
  const ps = def.parts.filter((p) => customKindAllowed(p.kind, "survival")).map((p) => ({ kind: p.kind, dx: p.dx, dy: p.dy }));
  const name = [...`${def.name} 복사`].slice(0, CUSTOM_NAME_MAX).join("");
  const bp = validateCustom({ v: CUSTOM_BP_VERSION, name, mode: "survival", parts: ps });
  if (!bp) return say("복사할 수 없어요");
  load(bp, undefined, `⭐ 추천 "${def.name}"을(를) 복사했어요 — 고친 뒤 저장하세요`);
  dirty = true;
}

// ───────── 화면 ─────────

let msgTimer = 0;
function say(text: string) {
  if (!root) return;
  const el = $(".bpe-msg");
  el.textContent = text;
  el.classList.add("on");
  clearTimeout(msgTimer);
  msgTimer = window.setTimeout(() => el.classList.remove("on"), 3000);
}

function build() {
  if (root) return;
  root = document.createElement("div");
  root.id = "bp-editor";
  root.hidden = true;
  root.innerHTML = `
    <div class="bpe-top">
      <b class="bpe-title">📐 배치도 만들기</b>
      <input class="bpe-name" type="text" maxlength="${CUSTOM_NAME_MAX}" placeholder="이름 (최대 ${CUSTOM_NAME_MAX}자)" autocomplete="off" spellcheck="false" />
      <div class="bpe-mode" role="radiogroup" aria-label="모드">
        <button type="button" data-mode="survival">🔥 생존용</button>
        <button type="button" data-mode="adventure">🗺️ 모험용</button>
      </div>
      <button type="button" class="bpe-close" title="닫기 (Esc)">✕</button>
    </div>
    <div class="bpe-tabs" role="tablist">
      <button type="button" data-tab="make">✏️ 만들기</button>
      <button type="button" data-tab="market">🛒 장터</button>
      <button type="button" data-tab="mine">📈 내 장터</button>
    </div>
    <div class="bpe-rbar" hidden><span class="bpe-rtext"></span><button type="button" data-act="rdone" class="primary">✅ 완료</button><button type="button" data-act="rcancel">✖ 취소</button></div>
    <div class="bpe-market" hidden></div>
    <div class="bpe-body">
      <div class="bpe-left">
        <div class="bpe-tools">
          <button type="button" data-tool="place" title="놓기">🏗️<span>놓기</span></button>
          <button type="button" data-tool="erase" title="지우기 (오른쪽 클릭 · 길게 누르기)">🧽<span>지우기</span></button>
          <button type="button" data-tool="move" title="옮기기: 건물 → 새 자리">✋<span>옮기기</span></button>
          <button type="button" data-tool="rotate" title="돌리기 (울타리 가로↔세로)">🔄<span>돌리기</span></button>
        </div>
        <div class="bpe-palette"></div>
      </div>
      <div class="bpe-stage"><canvas></canvas>
        <p class="bpe-msg"></p></div>
      <div class="bpe-side">
        <div class="bpe-cost"></div>
        <div class="bpe-acts">
          <button type="button" data-act="undo">↩️ 되돌리기</button>
          <button type="button" data-act="defense">🛡️ 방어 먼저</button>
          <button type="button" data-act="turnAll">🔃 전체 돌리기</button>
          <button type="button" data-act="clear">🗑️ 모두 지우기</button>
          <button type="button" data-act="new">📄 새로 만들기</button>
          <button type="button" data-act="save" class="primary">💾 저장</button>
          <button type="button" data-act="upload" class="bpe-up">⬆️ 장터에 올리기</button>
        </div>
        <div class="bpe-share">
          <input class="bpe-code" type="text" placeholder="공유 코드" autocomplete="off" spellcheck="false" />
          <button type="button" data-act="copy">📋 코드 복사</button>
          <button type="button" data-act="paste">📥 코드 붙여넣기</button>
        </div>
        <h4>🔢 순서 목록 <small class="bpe-ocount"></small></h4>
        <div class="bpe-otools">
          <button type="button" data-act="nums" class="bpe-nums">🔢 번호 보이기</button>
          <button type="button" data-act="reorder" class="bpe-reorder">✍️ 순서 다시 찍기</button>
        </div>
        <div class="bpe-order" role="list"></div>
        <h4>📁 내 배치도 <small class="bpe-count"></small></h4>
        <div class="bpe-mine"></div>
        <h4>⭐ 추천 배치도 <small>복사해서 고쳐 쓰기</small></h4>
        <div class="bpe-presets"></div>
      </div>
    </div>`;
  document.body.appendChild(root);
  canvas = $<HTMLCanvasElement>("canvas");
  g = canvas.getContext("2d")!;

  root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode as CustomMode)));
  root.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((b) =>
    b.addEventListener("click", () => {
      tool = b.dataset.tool as Tool;
      moving = null;
      renderAll();
    }),
  );
  $(".bpe-close").addEventListener("click", () => {
    if (dirty && parts.length && !confirm("저장하지 않은 배치도가 있어요. 닫을까요?")) return;
    closeBpEditor();
  });
  const acts: Record<string, () => void> = {
    undo,
    defense: () => {
      if (parts.length < 2) return say("정렬할 건물이 없어요");
      snapshot();
      parts = defenseFirst(parts);
      renderAll();
      say("🛡️ 방어 먼저: 필요한 작업대·화로 → 벽·문 → 포탑·함정 → 나머지");
    },
    turnAll: () => {
      if (!parts.length) return;
      const next = rotateAll(parts);
      if (!validateCustom({ v: CUSTOM_BP_VERSION, name: "x", mode, parts: next })) return say("돌리면 격자 밖으로 나가서 못 돌려요");
      snapshot();
      parts = next;
      renderAll();
      say("🔃 전체를 시계 방향으로 돌렸어요");
    },
    clear: () => {
      if (!parts.length) return;
      snapshot();
      parts = [];
      renderAll();
      say("🗑️ 모두 지웠어요 (되돌리기 가능)");
    },
    new: () => newBlueprint(),
    save,
    copy: copyCode,
    paste: pasteCode,
    upload: () => void openUploadDialog(current(), !!editSrc, marketCtx),
    nums: () => {
      showNums = !showNums;
      renderAll();
      say(showNums ? "🔢 순서 번호를 보여 줘요" : "🔢 순서 번호를 숨겼어요");
    },
    reorder: startReorder,
    rdone: finishReorder,
    rcancel: () => cancelReorder(),
  };
  // 순서 다시 찍기 중에는 배치를 바꾸거나 내보내는 버튼을 막는다 (되돌리기·번호·완료·취소는 됨)
  const free = new Set(["undo", "nums", "rdone", "rcancel", "reorder"]);
  for (const k of Object.keys(acts)) {
    if (free.has(k)) continue;
    const f = acts[k];
    acts[k] = () => (reorder ? say("🔢 순서 다시 찍기를 먼저 끝내 주세요") : f());
  }
  root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab as Tab)));
  root.querySelectorAll<HTMLButtonElement>("[data-act]").forEach((b) => b.addEventListener("click", () => acts[b.dataset.act!]?.()));
  $<HTMLInputElement>(".bpe-name").addEventListener("input", () => (dirty = true));
  setupOrderList();
  root.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") escKey(e);
    else if ((e.ctrlKey || e.metaKey) && e.key === "z" && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      undo();
    }
  });
  let escAt: KeyboardEvent | null = null; // 같은 키 입력을 두 번 처리하지 않게
  function escKey(e: KeyboardEvent): void {
    if (escAt === e || !root || root.hidden || document.querySelector(".mk-dialog")) return;
    escAt = e;
    if (reorder) cancelReorder();
    else closeBpEditor();
  }
  // 칸을 누른 뒤처럼 편집기 안에 글자 입력 칸이 없을 때도 Esc 가 먹게
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") escKey(e);
  });
  setupPointer();
  new ResizeObserver(() => {
    if (!root!.hidden) {
      fit();
      draw();
    }
  }).observe($(".bpe-stage"));
  // 테스트·연출: 칸 → 화면 좌표
  (window as unknown as { __bpe: unknown }).__bpe = {
    cellPos: (dx: number, dy: number) => {
      const r = canvas.getBoundingClientRect();
      return { x: r.left + ox + (dx + CUSTOM_RANGE + 0.5) * cs, y: r.top + oy + (dy + CUSTOM_RANGE + 0.5) * cs };
    },
    parts: () => parts.map((p) => ({ ...p })),
    fits: (p: CustomPart) => fits(p),
    mode: () => mode,
    cs: () => cs,
    flash: () => (flash && performance.now() < flash.until ? flash.i : -1),
    reorder: () => (reorder ? [...reorder] : null),
    nums: () => showNums,
    /** 성능 확인용: 격자를 n 번 다시 그린 평균(ms) */
    bench: (n = 30) => {
      const t = performance.now();
      for (let i = 0; i < n; i++) draw();
      return (performance.now() - t) / n;
    },
    /** 성능 확인용: 지금 배치로 미리보기 그림 한 장 만드는 시간(ms) */
    previewMs: () => {
      const t = performance.now();
      partsPreview(`bench:${Math.random()}`, parts, 120, "bench");
      return performance.now() - t;
    },
  };
}

function renderAll() {
  if (!root) return;
  root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === mode));
  root.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((b) => b.classList.toggle("on", b.dataset.tool === tool));
  renderPalette();
  renderCost();
  renderOrder();
  renderList();
  renderReorderBar();
  draw();
}

let paletteKey = "";
function renderPalette() {
  const el = $(".bpe-palette");
  const key = `${mode}|${kind}|${tool}`;
  if (key === paletteKey) return;
  paletteKey = key;
  el.textContent = "";
  for (const k of customKinds(mode)) {
    const def = BUILDINGS[k];
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.kind = k;
    b.className = k === kind && tool === "place" ? "on" : "";
    b.title = `${def.name} — ${Object.entries(def.cost).map(([r, n]) => `${r} ${n}`).join(", ")}`;
    b.innerHTML = `<i>${def.icon}</i><span>${def.name}</span>`;
    b.addEventListener("click", () => {
      kind = k;
      tool = "place";
      moving = null;
      renderAll();
    });
    el.appendChild(b);
  }
}

function renderCost() {
  const cost = customCost(parts);
  const req = new Set<string>();
  const have = new Set(parts.map((p) => p.kind));
  for (const p of parts) for (const r of BUILDINGS[p.kind].requires ?? []) if (!have.has(r)) req.add(BUILDINGS[r].name);
  $(".bpe-cost").innerHTML = `
    <p><b>필요한 총 자원</b> <small class="bpe-ncount">건물 ${parts.length} / ${CUSTOM_PARTS_MAX}</small></p>
    <p class="bpe-res">${parts.length ? stockHtml(cost) : "<small>아직 없음</small>"}</p>
    ${req.size ? `<p class="bpe-warn">⚠️ 먼저 있어야 하는 건물: ${[...req].join(", ")} (본진에 이미 있으면 괜찮아요)</p>` : ""}`;
}

function renderReorderBar() {
  const bar = $(".bpe-rbar");
  bar.hidden = !reorder;
  root!.classList.toggle("reordering", !!reorder);
  if (reorder) $(".bpe-rtext").innerHTML = `🔢 <b>순서 다시 찍기</b> · 지을 순서대로 탭 (<b>${reorder.length}/${parts.length}</b>)<small class="bpe-rhint"> · 안 찍은 건물은 기존 순서로 뒤에 붙어요</small>`;
  const nb = $(".bpe-nums");
  nb.classList.toggle("on", showNums);
  nb.textContent = showNums ? "🔢 번호 보이는 중" : "🔢 번호 숨김";
  $(".bpe-reorder").classList.toggle("on", !!reorder);
}

const escHtml = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** 순서 목록: 아이콘 · 이름 · 번호 + (끌기 ⠿ · ▲ ▼ · 맨 앞으로) */
function renderOrder() {
  const el = $(".bpe-order");
  $(".bpe-ocount").textContent = parts.length ? `${parts.length}개 · 위에서부터 지어요` : "";
  if (!parts.length) {
    el.innerHTML = `<p class="bpe-empty">건물을 놓으면 여기에 짓는 순서가 나와요</p>`;
    return;
  }
  const last = parts.length - 1;
  let html = "";
  for (let i = 0; i <= last; i++) {
    const def = BUILDINGS[parts[i].kind];
    html += `<div class="bpe-orow" role="listitem" data-i="${i}"><span class="bpe-ohandle" title="끌어서 순서 바꾸기">⠿</span><b class="bpe-onum">${i + 1}</b><i>${def.icon}</i><span class="bpe-oname">${escHtml(def.name)}</span><span class="bpe-obtns"><button type="button" data-o="up" title="한 칸 앞으로"${i === 0 ? " disabled" : ""}>▲</button><button type="button" data-o="down" title="한 칸 뒤로"${i === last ? " disabled" : ""}>▼</button><button type="button" data-o="top" title="맨 앞으로"${i === 0 ? " disabled" : ""}>⏫</button></span></div>`;
  }
  el.innerHTML = html;
}

function setupOrderList() {
  const el = $(".bpe-order");
  // 누르기: 버튼(▲▼⏫) 또는 줄(격자에서 반짝)
  el.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>(".bpe-orow");
    if (!row) return;
    const i = Number(row.dataset.i);
    const b = t.closest<HTMLButtonElement>("button[data-o]");
    if (b) {
      if (b.dataset.o === "up") moveTo(i, i - 1);
      else if (b.dataset.o === "down") moveTo(i, i + 1);
      else moveTo(i, 0);
      return;
    }
    if (t.closest(".bpe-ohandle")) return;
    flashPart(i);
  });
  // 끌기 (PC 마우스 · 터치 모두 ⠿ 손잡이로)
  el.addEventListener("pointerdown", (e) => {
    const h = (e.target as HTMLElement).closest<HTMLElement>(".bpe-ohandle");
    if (!h) return;
    if (reorder) return say("🔢 순서 다시 찍기를 먼저 끝내 주세요");
    const row = h.closest<HTMLElement>(".bpe-orow")!;
    const from = Number(row.dataset.i);
    e.preventDefault();
    row.classList.add("dragging");
    let at = from;
    const mark = (x: number, y: number) => {
      el.querySelectorAll(".drop-before,.drop-after").forEach((r) => r.classList.remove("drop-before", "drop-after"));
      const box = el.getBoundingClientRect();
      // 가장자리에 가면 목록을 저절로 굴림
      if (y < box.top + 26) el.scrollTop -= 14;
      else if (y > box.bottom - 26) el.scrollTop += 14;
      const over = document.elementFromPoint(x, y)?.closest<HTMLElement>(".bpe-orow");
      if (!over) return;
      const j = Number(over.dataset.i);
      const r = over.getBoundingClientRect();
      const after = y > r.top + r.height / 2;
      over.classList.add(after ? "drop-after" : "drop-before");
      const ins = after ? j + 1 : j;
      at = from < ins ? ins - 1 : ins;
    };
    const move = (ev: PointerEvent) => mark(ev.clientX, ev.clientY);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      row.classList.remove("dragging");
      el.querySelectorAll(".drop-before,.drop-after").forEach((r) => r.classList.remove("drop-before", "drop-after"));
      moveTo(from, at);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });
}

function renderList() {
  const mine = loadMyBlueprints();
  const bought = mine.length - ownCount(mine);
  $(".bpe-count").textContent = `${ownCount(mine)}/${CUSTOM_BP_MAX}${bought ? ` · 🛒 구입 ${bought}` : ""}`;
  const el = $(".bpe-mine");
  el.textContent = "";
  if (!mine.length) el.innerHTML = `<p class="bpe-empty">아직 없어요. 만들고 💾 저장하세요</p>`;
  mine.forEach((e, n) => {
    const row = document.createElement("div");
    row.className = "bpe-item" + (e.id === editId ? " on" : "") + (e.src ? " bought" : "");
    row.dataset.id = e.id;
    row.dataset.key = entryKey(e);
    // 71단계: 1번·2번… + 끌어서 순서 바꾸기
    row.innerHTML = `<button type="button" class="drag-h" title="끌어서 순서 바꾸기 (↑↓ 키도 돼요)" aria-label="순서 바꾸기"><span class="drag-n">${n + 1}</span><i class="drag-dots">⠿</i></button><b>${e.bp.mode === "adventure" ? "🗺️" : "🔥"} </b><span class="bpe-iname"><span class="bpe-nm"></span>${e.src ? `<small class="bpe-bought">🛒 구입함</small>` : ""}</span><small>${e.bp.parts.length}개</small>`;
    row.querySelector(".bpe-nm")!.textContent = e.bp.name;
    if (e.src) row.title = `🛒 장터에서 구입함 · 만든 사람 ${e.src.author}`;
    const open = document.createElement("button");
    open.type = "button";
    open.textContent = "열기";
    open.addEventListener("click", () => {
      if (dirty && parts.length && !confirm("저장하지 않은 배치도가 있어요. 다른 것을 열까요?")) return;
      openEntry(e);
    });
    // 31단계: ⬆️ 장터에 올리기 (산 것은 못 올림)
    const up = document.createElement("button");
    up.type = "button";
    up.textContent = "⬆️";
    up.title = e.src ? "🛒 구입한 배치도는 장터에 올릴 수 없어요" : "장터에 올리기";
    up.className = "bpe-upl";
    up.disabled = !!e.src;
    up.addEventListener("click", () => void openUploadDialog(e.bp, !!e.src, marketCtx));
    const del = document.createElement("button");
    del.type = "button";
    del.textContent = "🗑️";
    del.title = "지우기";
    del.className = "bpe-del";
    del.addEventListener("click", () => {
      if (!confirm(`"${e.bp.name}"을(를) 지울까요?`)) return;
      deleteMyBlueprint(e.id);
      if (editId === e.id) editId = undefined;
      renderList();
      say("🗑️ 지웠어요");
    });
    row.append(open, up, del);
    el.appendChild(row);
  });
  makeDragSortable(el, {
    row: ".bpe-item",
    done: (keys) => {
      saveBpOrder(keys);
      say("↕️ 순서를 바꿨어요");
    },
  });
  const pr = $(".bpe-presets");
  if (!pr.childElementCount) {
    for (const id of BLUEPRINT_IDS) {
      const def = BLUEPRINTS[id];
      const row = document.createElement("div");
      row.className = "bpe-item preset";
      row.dataset.preset = id;
      row.appendChild(blueprintPreview(id, 44));
      const t = document.createElement("span");
      t.className = "bpe-iname";
      t.innerHTML = `<b>${def.icon} ${def.name}</b><small>추천</small>`;
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "복사";
      b.addEventListener("click", () => {
        if (dirty && parts.length && !confirm("저장하지 않은 배치도가 있어요. 추천을 복사할까요?")) return;
        copyPreset(id);
      });
      row.append(t, b);
      pr.appendChild(row);
    }
  }
}

function openEntry(e: MyBlueprint) {
  if (tab !== "make") setTab("make");
  load(e.bp, e.id, e.src ? `📂 "${e.bp.name}" 열었어요 (🛒 구입함 · 만든 사람 ${e.src.author})` : `📂 "${e.bp.name}" 열었어요`, e.src);
}

const marketCtx: MarketCtx = {
  say: (t) => say(t),
  open: (e) => {
    if (dirty && parts.length && !confirm("저장하지 않은 배치도가 있어요. 다른 것을 열까요?")) return;
    openEntry(e);
  },
  refresh: () => renderList(),
};

/** 31단계: ✏️ 만들기 / 🛒 장터 / 📈 내 장터 */
function setTab(t: Tab) {
  reorder = null;
  $(".bpe-rbar").hidden = true;
  tab = t;
  root!.dataset.tab = t;
  root!.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  $(".bpe-body").hidden = t !== "make";
  const mk = $(".bpe-market");
  mk.hidden = t === "make";
  // 장터 화면에서는 말풍선을 장터 위로
  const msg = $(".bpe-msg");
  (t === "make" ? $(".bpe-stage") : root!).appendChild(msg);
  if (t === "market") void renderMarket(mk, marketCtx);
  else if (t === "mine") {
    void claimMarketEarnings();
    void renderMarketMine(mk, marketCtx);
  } else {
    mk.textContent = "";
    requestAnimationFrame(() => {
      fit();
      draw();
    });
  }
}

/** 격자 전체가 보이게 칸 크기·위치 맞추기 */
function fit() {
  const st = $(".bpe-stage");
  const w = st.clientWidth;
  const h = st.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  cs = Math.max(10, Math.floor(Math.min(w, h) / (N + 0.5)));
  ox = (w - cs * N) / 2;
  oy = (h - cs * N) / 2;
}

function draw() {
  if (!root || root.hidden || !g) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  g.clearRect(0, 0, w, h);
  g.fillStyle = "#2b3a24";
  g.fillRect(0, 0, w, h);
  const X = (dx: number) => ox + (dx + CUSTOM_RANGE) * cs;
  const Y = (dy: number) => oy + (dy + CUSTOM_RANGE) * cs;
  g.fillStyle = "#6c9a4e";
  g.fillRect(ox, oy, cs * N, cs * N);
  // 본진 자리
  g.fillStyle = "rgba(255,134,180,0.35)";
  g.fillRect(X(-CUSTOM_BASE_CLEAR), Y(-CUSTOM_BASE_CLEAR), cs * (CUSTOM_BASE_CLEAR * 2 + 1), cs * (CUSTOM_BASE_CLEAR * 2 + 1));
  g.strokeStyle = "rgba(255,255,255,0.14)";
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i <= N; i++) {
    g.moveTo(ox + i * cs + 0.5, oy);
    g.lineTo(ox + i * cs + 0.5, oy + cs * N);
    g.moveTo(ox, oy + i * cs + 0.5);
    g.lineTo(ox + cs * N, oy + i * cs + 0.5);
  }
  g.stroke();
  // 5칸마다 진한 선
  g.strokeStyle = "rgba(255,255,255,0.28)";
  g.beginPath();
  for (let i = -CUSTOM_RANGE; i <= CUSTOM_RANGE + 1; i++) {
    if ((i - 0) % 5 !== 0) continue;
    g.moveTo(X(i) + 0.5, oy);
    g.lineTo(X(i) + 0.5, oy + cs * N);
    g.moveTo(ox, Y(i) + 0.5);
    g.lineTo(ox + cs * N, Y(i) + 0.5);
  }
  g.stroke();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#ff86b4";
  g.beginPath();
  g.arc(X(0) + cs / 2, Y(0) + cs / 2, cs * 0.35, 0, Math.PI * 2);
  g.fill();
  if (cs >= 14) {
    g.fillStyle = "#fff";
    g.font = `bold ${Math.max(9, cs * 0.42)}px sans-serif`;
    g.fillText("본진", X(0) + cs / 2, Y(0) + cs * 1.6);
  }
  // 건물 (번호 = 짓는 순서)
  const pos = orderPos();
  const picked = reorder ? new Set(reorder) : null;
  parts.forEach((p, i) => {
    const s = BUILDINGS[p.kind].size ?? 1;
    const x = X(p.dx);
    const y = Y(p.dy);
    g.fillStyle = i === moving ? "rgba(255,210,80,0.7)" : picked?.has(i) ? "rgba(60,200,110,0.5)" : "rgba(40,28,20,0.42)";
    g.fillRect(x + 1, y + 1, cs * s - 2, cs * s - 2);
    g.font = `${cs * s * 0.72}px sans-serif`;
    g.fillStyle = "#000";
    g.fillText(BUILDINGS[p.kind].icon, x + (cs * s) / 2, y + (cs * s) / 2 + 1);
    if ((showNums || picked) && cs >= 11) {
      g.font = `bold ${Math.max(8, cs * 0.3)}px sans-serif`;
      g.fillStyle = picked?.has(i) ? "#9dffb4" : picked ? "rgba(255,255,255,0.55)" : "#fff";
      g.strokeStyle = "rgba(0,0,0,0.75)";
      g.lineWidth = 2.5;
      g.strokeText(String(pos[i]), x + cs * s - cs * 0.22, y + cs * 0.22);
      g.fillText(String(pos[i]), x + cs * s - cs * 0.22, y + cs * 0.22);
    }
  });
  // 순서 목록에서 누른 건물: 반짝
  if (flash && parts[flash.i]) {
    const p = parts[flash.i];
    const s = BUILDINGS[p.kind].size ?? 1;
    const k = 0.5 + 0.5 * Math.sin(performance.now() / 90);
    g.fillStyle = `rgba(255,230,90,${0.25 + 0.4 * k})`;
    g.fillRect(X(p.dx) - 2, Y(p.dy) - 2, cs * s + 4, cs * s + 4);
    g.strokeStyle = `rgba(255,255,255,${0.6 + 0.4 * k})`;
    g.lineWidth = 3;
    g.strokeRect(X(p.dx) - 2, Y(p.dy) - 2, cs * s + 4, cs * s + 4);
  }
  // 가리킨 칸 미리보기
  if (hover && !reorder) {
    let ghost: CustomPart | null = null;
    let skip = -1;
    if (tool === "place") ghost = { kind, dx: hover.dx, dy: hover.dy };
    else if (tool === "move" && moving !== null) {
      ghost = { ...parts[moving], dx: hover.dx, dy: hover.dy };
      skip = moving;
    }
    if (ghost) {
      const s = BUILDINGS[ghost.kind].size ?? 1;
      const ok = !fits(ghost, skip);
      g.fillStyle = ok ? "rgba(120,255,140,0.35)" : "rgba(255,80,80,0.38)";
      g.fillRect(X(ghost.dx), Y(ghost.dy), cs * s, cs * s);
      g.globalAlpha = 0.6;
      g.font = `${cs * s * 0.72}px sans-serif`;
      g.fillText(BUILDINGS[ghost.kind].icon, X(ghost.dx) + (cs * s) / 2, Y(ghost.dy) + (cs * s) / 2 + 1);
      g.globalAlpha = 1;
    } else {
      g.strokeStyle = tool === "erase" ? "#ff6b6b" : "#ffd24a";
      g.lineWidth = 2;
      g.strokeRect(X(hover.dx) + 1, Y(hover.dy) + 1, cs - 2, cs - 2);
    }
  }
}

// ───────── 마우스 · 터치 ─────────

function cellAt(clientX: number, clientY: number): { dx: number; dy: number } | null {
  const r = canvas.getBoundingClientRect();
  const dx = Math.floor((clientX - r.left - ox) / cs) - CUSTOM_RANGE;
  const dy = Math.floor((clientY - r.top - oy) / cs) - CUSTOM_RANGE;
  if (Math.abs(dx) > CUSTOM_RANGE || Math.abs(dy) > CUSTOM_RANGE) return null;
  return { dx, dy };
}

function zoomAt(clientX: number, clientY: number, next: number) {
  const r = canvas.getBoundingClientRect();
  const px = clientX - r.left;
  const py = clientY - r.top;
  const ncs = Math.max(8, Math.min(72, next));
  ox = px - ((px - ox) * ncs) / cs;
  oy = py - ((py - oy) * ncs) / cs;
  cs = ncs;
  draw();
}

function setupPointer() {
  const pts = new Map<number, { x: number; y: number }>();
  let down: { x: number; y: number; ox: number; oy: number; id: number; dragged: boolean; long: boolean; timer: number } | null = null;
  let pinch: { d: number; cs: number } | null = null;
  const dist = () => {
    const [a, b] = [...pts.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const mid = () => {
    const [a, b] = [...pts.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* 이미 끝난 포인터 */
    }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      if (down) clearTimeout(down.timer);
      down = null;
      pinch = { d: dist(), cs };
      return;
    }
    if (e.pointerType === "mouse" && e.button === 2) {
      const c = cellAt(e.clientX, e.clientY);
      const i = c ? partAt(c.dx, c.dy) : -1;
      if (i >= 0) erase(i);
      return;
    }
    const d = { x: e.clientX, y: e.clientY, ox, oy, id: e.pointerId, dragged: false, long: false, timer: 0 };
    if (e.pointerType !== "mouse") {
      // 길게 누르면 지우기
      d.timer = window.setTimeout(() => {
        if (!down || down.dragged) return;
        down.long = true;
        const c = cellAt(down.x, down.y);
        const i = c ? partAt(c.dx, c.dy) : -1;
        if (i >= 0) {
          erase(i);
          navigator.vibrate?.(30);
        }
      }, LONG_PRESS_MS);
    }
    down = d;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) {
      const m = mid();
      zoomAt(m.x, m.y, (pinch.cs * dist()) / pinch.d);
      return;
    }
    if (down && down.id === e.pointerId) {
      const mx = e.clientX - down.x;
      const my = e.clientY - down.y;
      if (!down.dragged && Math.hypot(mx, my) > 8) {
        down.dragged = true;
        clearTimeout(down.timer);
      }
      if (down.dragged) {
        ox = down.ox + mx;
        oy = down.oy + my;
        draw();
        return;
      }
    }
    if (e.pointerType === "mouse") {
      const c = cellAt(e.clientX, e.clientY);
      if (c?.dx !== hover?.dx || c?.dy !== hover?.dy) {
        hover = c;
        draw();
      }
    }
  });
  const up = (e: PointerEvent) => {
    pts.delete(e.pointerId);
    if (pinch) {
      if (pts.size === 0) pinch = null;
      return;
    }
    if (!down || down.id !== e.pointerId) return;
    clearTimeout(down.timer);
    const d = down;
    down = null;
    if (e.type === "pointercancel" || d.dragged || d.long) return;
    const c = cellAt(e.clientX, e.clientY);
    if (!c) return;
    if (e.pointerType !== "mouse") hover = c;
    tap(c.dx, c.dy);
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse" && hover) {
      hover = null;
      draw();
    }
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, cs * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    },
    { passive: false },
  );
}
