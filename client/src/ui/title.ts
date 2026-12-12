import { NAME_MAX_LENGTH, sanitizeName } from "../../../shared/src/names";
import { GAME_DIFFICULTIES, GAME_DIFFICULTY_IDS, GameDifficulty, isGameDifficulty } from "../../../shared/src/constants";
import { audio } from "../audio/engine";
import { music } from "../audio/music";
import { sfx } from "../audio/sfx";
import { getNickname, setNickname } from "../settings";
import { fetchSaves, savedAgo } from "../progress/savedGames";

const $id = (id: string) => document.getElementById(id)!;

export type TitleChoice = { mode: "create"; difficulty?: GameDifficulty } | { mode: "join"; code: string };

const DIFF_KEY = "coop-survival.difficulty";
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

  music.setMood("day");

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
    const onCreate = () => done({ mode: "create", difficulty: diff });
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
    // 15단계: 난이도 (쉬움 / 보통 / 어려움) — 방 만들 때만
    let diff = lastDifficulty();
    const diffBox = $id("title-diff");
    const diffNote = $id("title-diff-note");
    const renderDiff = () => {
      diffBox.innerHTML = "";
      for (const id of GAME_DIFFICULTY_IDS) {
        const d = GAME_DIFFICULTIES[id];
        const b = document.createElement("button");
        b.type = "button";
        b.className = "diff-btn";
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
    // 이어하기 목록 (브라우저가 기억하는 방 중 서버에 저장이 남아 있는 것)
    const savesBox = $id("title-saves");
    const list = $id("title-save-list");
    const note = $id("title-saves-note");
    void fetchSaves().then(({ saves, offline }) => {
      list.innerHTML = "";
      savesBox.hidden = saves.length === 0;
      note.textContent = offline ? "(서버 확인 못 함)" : "";
      for (const m of saves) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "title-btn save-item";
        btn.dataset.code = m.code;
        const head = document.createElement("span");
        head.className = "save-head";
        const dm = m.difficulty && isGameDifficulty(m.difficulty) && m.difficulty !== "normal" ? ` · ${GAME_DIFFICULTIES[m.difficulty].icon}${GAME_DIFFICULTIES[m.difficulty].name}` : "";
        head.textContent = `${m.code} · ${m.day}일차${m.cores ? ` · 💠${m.cores}` : ""}${dm}`;
        const sub = document.createElement("small");
        sub.textContent = `${savedAgo(m.savedAt)} 저장 · ${m.players.join(", ")}`;
        btn.append(head, sub);
        btn.addEventListener("click", () => {
          codeInput.value = m.code;
          done({ mode: "join", code: m.code });
        });
        list.append(btn);
      }
    });
    createBtn.addEventListener("click", onCreate);
    joinBtn.addEventListener("click", onJoin);
    codeInput.addEventListener("keydown", onCodeKey);
    nameInput.addEventListener("keydown", onNameKey);
  });
}
