import { NAME_MAX_LENGTH, sanitizeName } from "../../../shared/src/names";
import { endlessBestText, fetchEndlessBest, nameRankText, skyRecordText } from "../progress/endlessBest";
import { getServerUrl } from "../config";
import { getPlayerId } from "../settings";
import { ADV, GAME_DIFFICULTIES, GAME_DIFFICULTY_IDS, GAME_MODES, GameDifficulty, GameMode, isGameDifficulty, isGameMode, sanitizeVillageName } from "../../../shared/src/constants";
import { audio } from "../audio/engine";
import { music } from "../audio/music";
import { sfx } from "../audio/sfx";
import { getNickname, setNickname } from "../settings";
import { deleteSaves, fetchSaves, oldSaveCodes, savedAgo, SAVE_KEEP_RECENT } from "../progress/savedGames";

const $id = (id: string) => document.getElementById(id)!;

export type TitleChoice = { mode: "create"; difficulty?: GameDifficulty; gameMode?: GameMode; villageName?: string; rebirth?: boolean } | { mode: "join"; code: string };

const MODE_KEY = "coop-survival.mode";
/** 16단계: 지난번 고른 게임 모드 */
export function lastGameMode(): GameMode {
  const v = localStorage.getItem(MODE_KEY);
  return isGameMode(v) ? v : "survival";
}

const DIFF_KEY = "coop-survival.difficulty";
const REBIRTH_KEY = "coop-survival.rebirthOn";
/** 15단계: 지난번 고른 난이도 (브라우저에 저장) */
export function lastDifficulty(): GameDifficulty {
  const v = localStorage.getItem(DIFF_KEY);
  return isGameDifficulty(v) ? v : "normal";
}

/** 방 코드: 영문/숫자만, 대문자 */
export function normalizeRoomCode(raw: string) {
  return raw.replace(/[^0-9a-z]/gi, "").toUpperCase();
}

/**
 * 타이틀 화면: 닉네임, 방 만들기 / 방 코드로 참가 / 설정.
 * 버튼을 누르면 고른 내용을 돌려준다 (접속은 main.ts 가 함).
 * 초대 링크(?room=CODE)로 들어오면 코드가 미리 채워지고 "참가" 버튼이 강조된다.
 */
export function showTitle(opts: { inviteCode?: string; error?: string }): Promise<TitleChoice> {
  const screen = $id("title");
  const nameInput = $id("title-name") as HTMLInputElement;
  const codeInput = $id("title-code") as HTMLInputElement;
  const createBtn = $id("title-create") as HTMLButtonElement;
  const joinBtn = $id("title-join") as HTMLButtonElement;
  const errorEl = $id("title-error");
  const invite = $id("title-invite");

  screen.hidden = false;
  nameInput.maxLength = NAME_MAX_LENGTH * 2; // 조합 중인 한글 여유. 실제 길이는 sanitizeName 이 자름
  nameInput.placeholder = `닉네임 (최대 ${NAME_MAX_LENGTH}자)`;
  nameInput.value = getNickname();
  if (opts.inviteCode) codeInput.value = opts.inviteCode;
  invite.hidden = !opts.inviteCode;
  if (opts.inviteCode) invite.textContent = `🎉 초대받은 방: ${opts.inviteCode}`;
  joinBtn.classList.toggle("primary", !!opts.inviteCode);
  createBtn.classList.toggle("primary", !opts.inviteCode);
  errorEl.textContent = opts.error ?? "";
  errorEl.hidden = !opts.error;

  music.setMood("title");

  return new Promise((resolve) => {
    const cleanup = () => {
      createBtn.removeEventListener("click", onCreate);
      joinBtn.removeEventListener("click", onJoin);
      codeInput.removeEventListener("keydown", onCodeKey);
      nameInput.removeEventListener("keydown", onNameKey);
    };
    const saveName = () => {
      const name = sanitizeName(nameInput.value);
      nameInput.value = name;
      setNickname(name);
    };
    const done = (choice: TitleChoice) => {
      audio.unlock();
      sfx.click();
      saveName();
      cleanup();
      screen.hidden = true;
      resolve(choice);
    };
    const onCreate = () =>
      done({ mode: "create", difficulty: diff, gameMode, villageName: sanitizeVillageName(villageInput.value) || ADV.defaultVillageName, rebirth: rebirthBox.checked });
    const onJoin = () => {
      const code = normalizeRoomCode(codeInput.value);
      if (!code) {
        errorEl.hidden = false;
        errorEl.textContent = "방 코드를 입력하세요";
        codeInput.focus();
        return;
      }
      done({ mode: "join", code });
    };
    const onCodeKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") onJoin();
    };
    const onNameKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.isComposing) (opts.inviteCode ? onJoin : onCreate)();
    };
    // 16단계: 게임 모드 (생존 / 모험). 모험 모드는 난이도 대신 마을 이름
    let gameMode = lastGameMode();
    const modeBox = $id("title-mode");
    const villageRow = $id("title-village-row");
    const villageInput = $id("title-village") as HTMLInputElement;
    if (!villageInput.value) villageInput.value = ADV.defaultVillageName;
    const renderMode = () => {
      modeBox.innerHTML = "";
      for (const id of ["survival", "adventure"] as GameMode[]) {
        const m = GAME_MODES[id];
        const b = document.createElement("button");
        b.type = "button";
        b.className = "mode-btn";
        b.dataset.mode = id;
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(id === gameMode));
        b.classList.toggle("on", id === gameMode);
        b.textContent = `${m.icon} ${m.name}`;
        b.addEventListener("click", () => {
          gameMode = id;
          localStorage.setItem(MODE_KEY, id);
          sfx.click();
          renderMode();
          renderSaves();
        });
        modeBox.append(b);
      }
      const adv = gameMode === "adventure";
      $id("title-mode-note").textContent = GAME_MODES[gameMode].description;
      villageRow.hidden = !adv;
      createBtn.textContent = adv ? "🗺️ 새 세계 만들기" : "🏕️ 방 만들기";
      $id("title-saves-label").textContent = adv ? "🗺️ 내 세계 이어하기" : "💾 이어하기";
    };
    // 21단계: 환생 능력 적용 / 끄고 시작 (새 방만, 이어하기는 원래 설정)
    const rebirthBox = $id("title-rebirth") as HTMLInputElement;
    rebirthBox.checked = localStorage.getItem(REBIRTH_KEY) !== "off";
    rebirthBox.onchange = () => {
      localStorage.setItem(REBIRTH_KEY, rebirthBox.checked ? "on" : "off");
      sfx.click();
    };
    // 15단계: 난이도 (쉬움 / 보통 / 어려움 / 21단계: 악몽) — 방 만들 때만 (21단계: 모험 모드 새 세계도)
    let diff = lastDifficulty();
    const diffBox = $id("title-diff");
    const diffNote = $id("title-diff-note");
    const renderDiff = () => {
      diffBox.innerHTML = "";
      for (const id of GAME_DIFFICULTY_IDS) {
        const d = GAME_DIFFICULTIES[id];
        const b = document.createElement("button");
        b.type = "button";
        b.className = `diff-btn d-${id}`;
        b.dataset.diff = id;
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(id === diff));
        b.classList.toggle("on", id === diff);
        b.textContent = `${d.icon} ${d.name}`;
        b.addEventListener("click", () => {
          diff = id;
          localStorage.setItem(DIFF_KEY, id);
          sfx.click();
          renderDiff();
        });
        diffBox.append(b);
      }
      diffNote.textContent = GAME_DIFFICULTIES[diff].description;
    };
    renderDiff();
    // 53단계: 무한 생존 최고 기록 (혼자 / 함께)
    const bestEl = $id("title-endless-best");
    const bestText = () => [endlessBestText(), skyRecordText(), nameRankText()].filter(Boolean).join("\n");
    bestEl.textContent = bestText();
    bestEl.hidden = !bestEl.textContent;
    // 54단계: 서버(사람 id)에 저장된 최고 기록도 받아 와서 합침
    void fetchEndlessBest(getServerUrl().replace(/^ws/, "http"), getPlayerId()).then(() => {
      bestEl.textContent = bestText();
      bestEl.hidden = !bestEl.textContent;
    });
    // 이어하기 목록 (브라우저가 기억하는 방 중 서버에 저장이 남아 있는 것) — 16단계: 고른 모드의 것만
    const savesBox = $id("title-saves");
    const list = $id("title-save-list");
    const note = $id("title-saves-note");
    let allSaves: Awaited<ReturnType<typeof fetchSaves>>["saves"] = [];
    const renderSaves = () => {
      const saves = allSaves.filter((m) => (m.mode === "adventure") === (gameMode === "adventure"));
      list.innerHTML = "";
      savesBox.hidden = saves.length === 0;
      for (const m of saves) {
        const adv = m.mode === "adventure";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `title-btn save-item${adv ? " adv" : ""}`;
        btn.dataset.code = m.code;
        const head = document.createElement("span");
        head.className = "save-head";
        const dm = m.difficulty && isGameDifficulty(m.difficulty) && m.difficulty !== "normal" ? ` · ${GAME_DIFFICULTIES[m.difficulty].icon}${GAME_DIFFICULTIES[m.difficulty].name}` : "";
        const nr = m.noRebirth ? " · 환생 끔" : "";
        // 53단계: 무한 생존 중인 판은 "♾️ 무한 n일째"
        const en = m.endless !== undefined ? ` · ♾️ 무한 ${m.endless}일째` : "";
        head.textContent = adv ? `${m.villageName || ADV.defaultVillageName} · ${m.day}일째 · ${m.code}${dm}${nr}` : `${m.code} · ${m.day}일차${en || (m.cores ? ` · 💠${m.cores}` : "")}${dm}${nr}`;
        const sub = document.createElement("small");
        sub.textContent = `${savedAgo(m.savedAt)} 저장 · ${m.players.join(", ")}`;
        btn.append(head, sub);
        btn.addEventListener("click", () => {
          codeInput.value = m.code;
          done({ mode: "join", code: m.code });
        });
        // 36단계: 🗑️ 지우기 (확인 창)
        const row = document.createElement("div");
        row.className = "save-row";
        const del = document.createElement("button");
        del.type = "button";
        del.className = "save-del";
        del.title = "이 판 지우기";
        del.setAttribute("aria-label", `${m.code} 지우기`);
        del.textContent = "🗑️";
        del.addEventListener("click", async (e) => {
          e.stopPropagation();
          if (!window.confirm(`${head.textContent}\n이 판을 지울까요? 지우면 다시 이어할 수 없어요.`)) return;
          const r = await deleteSaves([m.code]);
          if (r.busy.length) note.textContent = "(지금 누가 하고 있는 판은 서버에서 지우지 않았어요)";
          allSaves = allSaves.filter((x) => x.code !== m.code);
          renderSaves();
        });
        row.append(btn, del);
        list.append(row);
      }
      // 36단계: 오래된 것 모두 삭제 (최근 3개는 남김)
      const old = oldSaveCodes(saves);
      if (old.length > 0) {
        const clean = document.createElement("button");
        clean.type = "button";
        clean.className = "save-clean";
        clean.textContent = `🧹 오래된 것 모두 삭제 (${old.length}개 · 최근 ${SAVE_KEEP_RECENT}개는 남겨요)`;
        clean.addEventListener("click", async () => {
          if (!window.confirm(`오래된 판 ${old.length}개를 지울까요?\n최근 ${SAVE_KEEP_RECENT}개는 남겨요. 지우면 다시 이어할 수 없어요.`)) return;
          const r = await deleteSaves(old);
          if (r.busy.length) note.textContent = "(지금 누가 하고 있는 판은 서버에서 지우지 않았어요)";
          const gone = new Set(old.filter((c) => !r.busy.includes(c)));
          allSaves = allSaves.filter((x) => !gone.has(x.code));
          renderSaves();
        });
        list.append(clean);
      }
    };
    renderMode();
    void fetchSaves().then(({ saves, offline }) => {
      allSaves = saves;
      note.textContent = offline ? "(서버 확인 못 함)" : "";
      renderSaves();
    });
    createBtn.addEventListener("click", onCreate);
    joinBtn.addEventListener("click", onJoin);
    codeInput.addEventListener("keydown", onCodeKey);
    nameInput.addEventListener("keydown", onNameKey);
    villageInput.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) onCreate();
    };
  });
}
