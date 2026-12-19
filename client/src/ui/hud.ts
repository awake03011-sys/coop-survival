import { formatPlayTime } from "../../../shared/src/data/playTime";
import { isSoftScreen } from "../settings";
import { getStateCallbacks, Room } from "colyseus.js";
import { GAME_DIFFICULTIES, GAME_DIFFICULTY_IDS, isGameDifficulty, difficultyOf, daysUntilFinal, LEVEL, xpToNext, FINAL, MAX_PLAYERS, MONSTERS, MonsterKind, RESOURCE_TYPE_IDS, RESOURCE_TYPES, weaponBonus } from "../../../shared/src/constants";
import type { GameClearEvent } from "../../../shared/src/messages";
import { classOf, HUNGER } from "../../../shared/src/constants";
import { resIcon, setRich } from "./resIcons";
import { endlessBossMul, endlessDay, endlessScale } from "../../../shared/src/data/endless";
import { SKY_DIM } from "../../../shared/src/data/skyDragon";
import { goTitle } from "./saveGame";

const $id = (id: string) => document.getElementById(id)!;

export function setupHud(room: Room) {
  const hud = $id("hud");
  const countEl = $id("player-count");
  const copyBtn = $id("copy-link") as HTMLButtonElement;

  hud.hidden = false;
  // 폰 화면에서 HUD 아래 요소들의 기준 (창고 줄이 줄바꿈되면 HUD 가 길어짐)
  // 40단계: 폰 · 아이패드는 정보창을 접어 두므로 layout.ts 가 위쪽 묶음 아래 끝으로 갱신
  const syncHudBottom = () => {
    if (document.body.classList.contains("touch")) return;
    document.documentElement.style.setProperty("--hud-bottom", `${Math.round(hud.getBoundingClientRect().bottom)}px`);
  };
  new ResizeObserver(syncHudBottom).observe(hud);
  syncHudBottom();
  $id("hp").hidden = false;
  $id("room-code").textContent = room.roomId;

  const $ = getStateCallbacks(room);
  const state = room.state;

  // ── 인원 ──
  const updateCount = () => (countEl.textContent = `${state.players.size}/${MAX_PLAYERS}`);
  $(state).players.onAdd(updateCount);
  $(state).players.onRemove(updateCount);
  updateCount();

  // ── 창고 (자원 데이터로 자동 생성) ──
  const row = $id("stock-row");
  const cells = new Map<string, HTMLElement>();
  for (const id of RESOURCE_TYPE_IDS) {
    const def = RESOURCE_TYPES[id];
    const span = document.createElement("span");
    span.title = def.label;
    span.dataset.res = id;
    span.append(resIcon(id));
    const b = document.createElement("b");
    b.id = `stock-${id}`;
    b.textContent = "0";
    span.append(b);
    row.append(span);
    cells.set(id, span);
    // 상위 자원(구리·금·수정)은 0개면 숨김
    if (def.hideWhenZero) span.hidden = true;
    $(state).listen(id, (v: number, prev: number) => {
      setStock(b, v, prev);
      span.classList.toggle("full", v >= state.storageCap);
      if (def.hideWhenZero) span.hidden = v <= 0;
    });
  }
  const cap = document.createElement("span");
  cap.className = "cap";
  cap.title = "자원 종류별 최대 보관량 (창고를 지으면 늘어나요)";
  row.append(cap);
  $(state).listen("storageCap", (v: number) => {
    cap.textContent = `📦${v}`;
    cells.forEach((span, id) => span.classList.toggle("full", state[id] >= v));
  });

  // ── 낮/밤 ──
  const updatePhase = () => {
    const night = state.phase === "night";
    $id("phase-label").textContent = `${night ? "🌙" : "☀️"} ${state.day}일차 ${night ? "밤" : "낮"}`;
    const sec = Math.ceil(state.phaseLeft / 1000);
    $id("phase-time").textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    hud.classList.toggle("night", night);
  };
  $(state).listen("phaseLeft", updatePhase);
  $(state).listen("day", updatePhase);
  // 새 판이 시작될 때도 phase 가 바뀌므로, 같은 패치에서 gameOver 가 풀렸으면 아침 안내는 생략
  let restartedAt = -Infinity;
  $(state).listen("phase", (phase: string, prev: string | undefined) => {
    updatePhase();
    if (prev === undefined || state.gameOver) return;
    setTimeout(() => {
      if (performance.now() - restartedAt < 1000) return;
      if (phase === "night") {
        // 14단계: 15일차 밤 끝판왕 안내(finalSummon)를 덮지 않게
        if (daysUntilFinal(state.day) === 0 && state.finalState > 0) return;
        // 날짜별 몹 조합: 오늘 밤 많이 나오는 몹
        const featured = String(state.featured ?? "").split(",").filter((k) => k in MONSTERS);
        const names = featured.map((k) => MONSTERS[k as MonsterKind].name).join(" · ");
        // 53단계: 무한 생존 — 오늘 밤 몬스터 세기
        const en = endlessDay(state.day, state.endlessFrom);
        if (en > 0) {
          const sc = endlessScale(en);
          const boss = endlessBossMul(en) > 0 ? " · 예전 보스가 다시 와요!" : "";
          announce(`🌙 무한 ${en}일째 밤`, `몬스터 체력·공격 +${Math.round((sc.hp - 1) * 100)}%${boss}`);
          return;
        }
        announce(`🌙 ${state.day}일차 밤`, names ? `오늘 밤엔 ${names} 무리가 많아요!` : "몬스터가 몰려옵니다! 모닥불 근처로 모이세요");
      }
      else if (state.endlessFrom > 0) announce(`☀️ 무한 ${endlessDay(state.day, state.endlessFrom)}일째 아침`, "살아남았어요! 오늘 밤은 조금 더 세져요");
      else announce(`☀️ ${state.day}일차 아침`, "살아남았어요! 몬스터가 사라졌어요");
    }, 0);
  });

  const monsterEl = $id("monster-count");
  // 둥지(수호자·졸개)는 빼고 셈 — 서버가 계산한 hostiles
  const updateMonsters = () => {
    const n = state.hostiles ?? 0;
    monsterEl.hidden = n === 0;
    monsterEl.textContent = `👹 ${n}`;
  };
  $(state).listen("hostiles", updateMonsters);

  // ── 수호자의 핵 ──
  const coresEl = $id("cores");
  $(state).listen("cores", (n: number) => {
    coresEl.hidden = !n;
    coresEl.textContent = `💠 ${n}/${FINAL.coresNeeded}`;
  });

  // ── 15단계: 난이도 표시 ──
  const renderDiffBadge = () => {
    const d = difficultyOf(state.difficulty);
    $id("diff-badge").textContent = `${d.icon} ${d.name}${state.noRebirth ? " · 환생 끔" : ""}`;
    renderNextDiff();
  };
  // ── 21단계: 게임이 끝난 화면에서 다음 판 난이도 고르기 (생존 모드) ──
  const renderNextDiff = () => {
    const box = $id("gameover-diff");
    box.hidden = !state.gameOver || document.body.classList.contains("adventure");
    if (box.hidden) return;
    const cur = isGameDifficulty(state.nextDifficulty) ? state.nextDifficulty : state.difficulty;
    const btns = $id("gameover-diff-btns");
    btns.innerHTML = "";
    for (const id of GAME_DIFFICULTY_IDS) {
      const d = GAME_DIFFICULTIES[id];
      const b = document.createElement("button");
      b.type = "button";
      b.className = `diff-btn d-${id}`;
      b.dataset.diff = id;
      b.classList.toggle("on", id === cur);
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(id === cur));
      b.textContent = `${d.icon} ${d.name}`;
      b.title = d.description;
      b.addEventListener("click", () => {
        room.send("nextDifficulty", { d: id });
        try {
          localStorage.setItem("coop-survival.difficulty", id);
        } catch {
          /* 무시 */
        }
      });
      btns.append(b);
    }
  };
  $(state).listen("difficulty", renderDiffBadge);
  $(state).listen("noRebirth", renderDiffBadge);
  $(state).listen("nextDifficulty", renderNextDiff);

  // ── 14단계: 끝판왕까지 N일 (15일차 밤에 저절로) ──
  const finalEl = $id("final-days");
  endlessBankRender = () => updateFinal();
  const updateFinal = () => {
    const left = daysUntilFinal(state.day);
    finalEl.hidden = state.gameOver || state.victory;
    // 53단계: 무한 생존 — "무한 n일째" (보라 · 깜빡이지 않음)
    finalEl.classList.toggle("endless", state.endlessFrom > 0);
    if (state.endlessFrom > 0) {
      const n = endlessDay(state.day, state.endlessFrom);
      finalEl.classList.remove("today");
      finalEl.textContent = n > 0 ? `♾️ 무한 ${n}일째` : "♾️ 무한 생존 시작";
      // 54단계: 옆에 지금 쌓인 무한 점수 (서버 장부 — 하루가 지날 때마다 쌓임)
      if (endlessBank.points >= 0) {
        const pts = document.createElement("small");
        pts.className = "endless-pts";
        pts.textContent = endlessBank.closed ? " · 🏁 받음" : ` · 🦋 +${endlessBank.points}`;
        finalEl.append(pts);
      }
      finalEl.title = "최종 보스를 이긴 뒤 계속 살아남는 중 · 하루마다 몬스터가 조금씩 세져요 · 🦋 = 지금까지 쌓인 무한 점수 (언제든 메뉴의 '여기서 마치기'로 받아요)";
      return;
    }
    finalEl.classList.toggle("today", left === 0 || state.finalState > 0);
    if (state.finalState > 0) finalEl.textContent = "👑 끝판왕 등장!";
    else if (left === 0) finalEl.textContent = state.phase === "night" ? "👑 끝판왕 등장!" : "👑 오늘 밤 끝판왕!";
    else finalEl.textContent = `👑 끝판왕까지 ${left}일`;
  };
  $(state).listen("day", updateFinal);
  $(state).listen("phase", updateFinal);
  $(state).listen("finalState", updateFinal);
  $(state).listen("gameOver", updateFinal);
  $(state).listen("victory", updateFinal);
  $(state).listen("endlessFrom", updateFinal);

  // ── 23단계: 생존 악몽 — 본부가 부서진 동안 AI 팀 부활까지 N일 (24단계: AI 플레이어 팀) ──
  const reviveEl = $id("rival-revive");
  const updateRevive = () => {
    let reviveDay = 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    state.rivals?.forEach((r: any) => {
      if (r.reviveDay > 0) reviveDay = r.reviveDay;
    });
    const left = reviveDay - state.day;
    reviveEl.hidden = state.mode === "adventure" || state.gameOver || reviveDay <= 0 || left < 1;
    if (reviveEl.hidden) return;
    reviveEl.classList.toggle("soon", left <= 1);
    reviveEl.textContent = `🤖 AI 팀 부활까지 ${left}일`;
  };
  $(state).listen("day", updateRevive);
  $(state).listen("gameOver", updateRevive);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $(state).rivals?.onAdd((r: any) => {
    $(r).listen("reviveDay", updateRevive);
    updateRevive();
  });
  $(state).rivals?.onRemove(() => updateRevive());

  // ── 무기 강화 단계 (대장간) ──
  const weaponEl = $id("weapon-level");
  $(state).listen("weaponLevel", (lv: number) => {
    weaponEl.hidden = lv <= 0;
    weaponEl.textContent = `⚒️${lv}강 +${weaponBonus(lv)}`;
  });

  // ── 낮 건너뛰기: 준비 완료 (전원이 누르면 바로 밤) ──
  const readyBtn = $id("btn-ready-night") as HTMLButtonElement;
  const readyCount = $id("ready-count");
  const updateReady = () => {
    const me = state.players.get(room.sessionId);
    const day = state.phase === "day";
    // 밤: 몬스터를 다 정리하면 아침 투표 버튼
    const show = (day || !!state.dawnVote) && !state.gameOver && !!me && !me.dead && !me.picking;
    readyBtn.hidden = !show;
    readyCount.textContent = `${state.readyCount}/${Math.max(1, state.readyNeeded)}`;
    readyBtn.classList.toggle("on", !!me?.nightReady);
    readyBtn.classList.toggle("dawn", !day);
    readyBtn.title = day ? "준비 완료: 살아있는 전원이 누르면 바로 밤" : "아침 투표: 살아있는 전원이 누르면 바로 아침";
    readyBtn.firstChild!.textContent = me?.nightReady ? "✅ 준비됨 " : day ? "🌙 준비 " : "☀️ 아침 ";
  };
  $(state).listen("readyCount", updateReady);
  $(state).listen("readyNeeded", updateReady);
  $(state).listen("phase", updateReady);
  $(state).listen("gameOver", updateReady);
  $(state).listen("dawnVote", (on: boolean, prev: boolean | undefined) => {
    updateReady();
    if (on && prev === false && state.phase === "night" && !state.gameOver) {
      showToast("☀️ 밤 몬스터를 모두 정리했어요! R(☀️ 버튼)로 아침 투표", 3500);
    }
  });
  $(state).players.onAdd((player: any, sessionId: string) => {
    $(player).listen("picking", updateReady);
    $(player).listen("dead", updateReady);
    $(player).listen("nightReady", (ready: boolean, prev: boolean | undefined) => {
      updateReady();
      // 다른 사람이 준비하면 알림
      if (ready && prev === false && sessionId !== room.sessionId) {
        if (state.phase === "day") showToast(`🌙 ${player.name} 준비 완료 (${state.readyCount}/${state.readyNeeded}) · R 로 함께 준비`);
        else showToast(`☀️ ${player.name} 아침 투표 (${state.readyCount}/${state.readyNeeded}) · R 로 함께 투표`);
      }
    });
  });

  // ── 내 체력 / 유령 ──
  $(state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId !== room.sessionId) return;
    $(player).listen("maxHp", () => setHp(player.hp, player.maxHp));
    // 14단계: 판 안 레벨 · 경험치 바
    const updateLv = () => {
      $id("lv-badge").textContent = `Lv ${player.lv}`;
      const full = player.lv >= LEVEL.max;
      $id("xp-fill").style.width = `${full ? 100 : Math.min(100, (player.xp / xpToNext(player.lv)) * 100)}%`;
      $id("xp-fill").parentElement!.title = full ? "최고 레벨!" : `경험치 ${player.xp}/${xpToNext(player.lv)} · 하루 생존 · 몬스터 처치 · 채집 · 건설`;
    };
    $(player).listen("lv", (lv: number, prev: number | undefined) => {
      updateLv();
      if (prev !== undefined && lv > prev) {
        const badge = $id("lv-badge");
        badge.classList.remove("bump");
        void badge.offsetWidth;
        badge.classList.add("bump");
      }
    });
    $(player).listen("xp", updateLv);
    $(player).listen("hp", (hp: number, prev: number | undefined) => {
      setHp(hp, player.maxHp);
      if (prev !== undefined && hp < prev) hurtFlash();
    });
    // 36단계: 배고픔 — 20 이하면 체력바 옆 🍙 + 위쪽에 노란 알림 (빨강·깜박임 없음)
    // 37단계: 🍙 배고픔 바 — 서버 값은 정수라 몇 초마다 1씩 줄어듦 → 지난 간격만큼 천천히(선형) 줄어들게 해서 실시간처럼
    let hungerAt = 0;
    $(player).listen("hunger", (h: number, prev: number | undefined) => {
      const fill = $id("hunger-fill");
      const now = performance.now();
      const gap = prev !== undefined && h === prev - 1 && hungerAt ? Math.max(300, Math.min(6000, now - hungerAt)) : 300;
      hungerAt = now;
      fill.style.transitionDuration = `${gap}ms, 0.3s`;
      fill.style.width = `${Math.max(0, Math.min(100, (h / HUNGER.max) * 100))}%`;
      fill.classList.toggle("low", h <= HUNGER.alertAt);
      $id("hunger-row").title = `🍙 배고픔 ${h}/${HUNGER.max} — 회복식을 먹으면 차요`;
      const icon = $id("hunger-icon");
      const low = h <= HUNGER.alertAt;
      icon.hidden = !low;
      icon.title = `배고픔 ${h}/${HUNGER.max} — 회복식을 먹어요`;
      icon.classList.toggle("empty", h === 0);
      if (prev === undefined) return;
      if (low && prev > HUNGER.alertAt) showSoftNotice("🍙 배가 고파요! 뭔가 먹어요", "회복식을 먹으면 배가 불러요");
      else if (h === 0 && prev > 0) showSoftNotice("🍙 배가 고파요! 뭔가 먹어요", "배가 너무 고파서 체력이 조금씩 줄어요");
    });
    $(player).listen("dead", (dead: boolean) => {
      $id("ghost-banner").hidden = !dead || state.gameOver;
    });
  });

  // ── 게임 오버 ──
  const updateGameOver = () => {
    const over = state.gameOver;
    $id("gameover").hidden = !over;
    if (!over) return;
    $id("ghost-banner").hidden = true;
    $id("announce").hidden = true;
    const win = !!state.victory;
    // 53단계: 무한 생존이 끝남 → "무한 n일 버팀"
    const endlessOver = !win && state.endlessFrom > 0;
    const n = endlessDay(state.day, state.endlessFrom);
    $id("gameover").classList.toggle("victory", win);
    $id("gameover").classList.toggle("endless-over", endlessOver);
    // 55단계: 제단이 부서져서 짐
    const altarLost = !win && state.run?.lost === "altar";
    // 62단계: 별빛 무대에서 모두 쓰러짐
    const skyLost = !win && state.run?.lost === "sky";
    $id("gameover-title").textContent = win ? "🏆 게임 클리어!" : skyLost ? `🌌 ${SKY_DIM.lostText} · 무한 ${n}일` : endlessOver ? `♾️ 무한 ${n}일 버팀` : altarLost ? "제단이 부서졌어요" : "전멸했어요";
    $id("gameover-day").textContent = win
      ? "천둥 먹구름 왕을 쓰러뜨렸어요!"
      : skyLost
        ? `별빛 무대에서 모두 쓰러졌어요 · 그때까지 쌓인 무한 점수는 받아요 (${state.day}일차)`
        : endlessOver
        ? `최종 보스를 이긴 뒤 무한 ${n}일째 ${state.phase === "night" ? "밤" : "낮"}에 ${altarLost ? "제단이 부서졌어요" : "모두 쓰러졌어요"} (${state.day}일차)`
        : `${state.day}일차 ${state.phase === "night" ? "밤" : "낮"}에 ${altarLost ? "제단이 부서졌어요" : "모두 쓰러졌어요"}`;
    $id("gameover-big").firstChild!.textContent = win ? "걸린 날 " : endlessOver ? "버틴 무한 날 " : "생존한 날 ";
    $id("gameover-survived").textContent = String(endlessOver ? n : state.survivedDays);
    // 71단계: 플레이 시간
    $id("gameover-playtime").textContent = `⏱️ 플레이 시간 ${formatPlayTime(state.run?.playSec ?? 0)}`;
    if (!win) $id("clear-stats").hidden = true;
    // 53단계: "계속 살아남아 볼까요?" — 방장만 버튼, 다른 사람은 "방장이 고르는 중"
    let picking = false;
    state.players.forEach((p: { endlessPick?: boolean }) => (picking ||= !!p.endlessPick));
    const ask = win && picking;
    const host = !!state.players.get(room.sessionId)?.endlessPick;
    $id("endless-ask").hidden = !ask;
    // 55-13단계: 묻는 동안엔 그 창과 환생 포인트만 (다음 난이도·직업·환생 상점은 [마을로 돌아가기] 뒤에)
    $id("gameover").classList.toggle("asking", ask);
    $id("endless-wait").hidden = !ask || host;
    ($id("endless-ask").querySelector(".endless-btns") as HTMLElement).hidden = !ask || !host;
    // 55단계: 자동 새 판 없음 — 방장만 [다시 시작] [타이틀로], 다른 사람은 "방장이 고르는 중"
    const iHost = state.run?.host === room.sessionId;
    $id("over-btns").hidden = ask || !iHost;
    $id("over-wait").hidden = ask || iHost;
  };
  $id("btn-ready").addEventListener("click", () => room.send("overChoice", { go: "restart" }));
  $id("btn-over-title").addEventListener("click", () => room.send("overChoice", { go: "title" }));
  // 55단계: 강퇴
  room.onMessage("kicked", (e: { by: string; admin?: boolean }) => {
    showToast(`👋 ${e.admin ? "운영자가" : e.by ? `${e.by} 님(방장)이` : "방장이"} 이 판에서 내보냈어요`, 3000);
    window.setTimeout(() => goTitle(room), 1200);
  });
  room.onMessage("playerKicked", (e: { name: string; admin?: boolean }) => showToast(`👋 ${e.name} 님이 나갔어요 (${e.admin ? "운영자가" : "방장이"} 내보냄)`, 2500));
  room.onMessage("toTitle", (e: { by: string }) => {
    const me = state.players.get(room.sessionId);
    if (e.by && me?.name !== e.by) showToast(`👑 ${e.by} 님이 타이틀로 돌아가기를 골랐어요`, 2000);
    window.setTimeout(() => goTitle(room), 600);
  });
  $id("btn-endless-go").addEventListener("click", () => room.send("endlessChoice", { go: true }));
  $id("btn-endless-home").addEventListener("click", () => room.send("endlessChoice", { go: false }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $(state).players.onAdd((p: any) => $(p).listen("endlessPick", updateGameOver));
  $(state).players.onRemove(updateGameOver);
  $(state).listen("gameOver", (over: boolean, prev: boolean | undefined) => {
    updateGameOver();
    renderNextDiff();
    if (!over && prev) {
      restartedAt = performance.now();
      // 53단계: 최종 보스 뒤 "계속하기" 는 새 판이 아님
      if (state.endlessFrom > 0) announce("♾️ 무한 생존 시작!", "날짜가 이어져요 · 하루마다 몬스터가 조금씩 세져요");
      else announce("새 판 시작!", `${state.day}일차 낮`);
    }
  });
  $(state.run).listen("host", updateGameOver);
  $(state.run).listen("lost", updateGameOver);
  $(state).listen("victory", updateGameOver);

  // ── 게임 클리어: 팀원 이름과 처치 수 ──
  room.onMessage("gameClear", (e: GameClearEvent) => {
    const el = $id("clear-stats");
    el.innerHTML = "";
    const head = document.createElement("div");
    head.className = "clear-head";
    head.textContent = `⚔️ 팀 처치 ${e.totalKills} · ${e.days}일 만에 클리어`;
    el.append(head);
    for (const t of e.team) {
      const row = document.createElement("div");
      row.className = "clear-row";
      const name = document.createElement("span");
      name.textContent = `${classOf(t.cls).icon} ${t.name}`;
      const kills = document.createElement("b");
      kills.textContent = `처치 ${t.kills}`;
      row.append(name, kills);
      el.append(row);
    }
    el.hidden = false;
    updateGameOver();
  });

  // ── 일시정지 ──
  const pauseEl = $id("pause-overlay");
  const updatePause = () => {
    const on = !!state.paused && !state.gameOver;
    pauseEl.hidden = !on;
    document.body.classList.toggle("paused", on);
    if (!on) return;
    $id("pause-by").textContent = `${state.pausedBy || "누군가"} 님이 일시정지함`;
    $id("pause-left").textContent = "누군가 '계속하기'를 누를 때까지 멈춰 있어요";
  };
  $(state).listen("paused", updatePause);
  $(state).listen("pausedBy", updatePause);
  $(state).players.onAdd(updatePause);
  $(state).players.onRemove(updatePause);
  $id("pause-rebirth").addEventListener("click", () => ($id("btn-rebirth") as HTMLButtonElement).click());

  copyBtn.addEventListener("click", async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${room.roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      flash(copyBtn, "복사됨!");
    } catch {
      window.prompt("이 링크를 친구에게 보내세요", url);
    }
  });
}

/** 34단계: 부드러운 화면에서 체력이 낮을 때 색 (빨강 대신 연한 주황) */
export const LOW_HP_SOFT = "#ff9f40";

function setHp(hp: number, maxHp: number) {
  const ratio = Math.min(1, hp / Math.max(1, maxHp));
  const fill = $id("hp-fill");
  fill.style.width = `${ratio * 100}%`;
  fill.style.backgroundColor = ratio > 0.5 ? "#4cd964" : ratio > 0.25 ? "#ffcc00" : isSoftScreen() ? LOW_HP_SOFT : "#ff3b30";
  $id("hp-text").textContent = String(hp);
}

/** 54단계: 내 무한 점수 장부 (서버 "endlessBank") — points < 0 이면 아직 모름 */
export const endlessBank = { days: 0, points: -1, closed: false };
let endlessBankRender: (() => void) | undefined;
export function setEndlessBank(e: { days: number; points: number; closed?: boolean }) {
  endlessBank.days = e.days;
  endlessBank.points = e.points;
  endlessBank.closed = !!e.closed;
  endlessBankRender?.();
}

let hurtTimer: number | undefined;
function hurtFlash() {
  const el = $id("hurt-vignette");
  el.classList.add("on");
  window.clearTimeout(hurtTimer);
  // 33단계 부드러운 화면: 연노랑으로 천천히 켜졌다 꺼짐. 연달아 맞아도 켜진 채라 깜박이지 않음
  hurtTimer = window.setTimeout(() => el.classList.remove("on"), isSoftScreen() ? 500 : 120);
}

/** 33단계: 화면 위쪽에 연한 노랑·주황 알림 (천천히 나타났다 사라짐, 깜박이지 않음) */
let softTimer: number | undefined;
export function showSoftNotice(title: string, sub = "", ms = 3200) {
  const el = $id("soft-notice");
  el.innerHTML = "";
  const b = document.createElement("b");
  b.textContent = title;
  el.append(b);
  if (sub) {
    const small = document.createElement("small");
    setRich(small, sub);
    el.append(small);
  }
  el.hidden = false;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
  window.clearTimeout(softTimer);
  softTimer = window.setTimeout(() => {
    el.classList.remove("show");
    softTimer = window.setTimeout(() => (el.hidden = true), 700);
  }, ms);
}

/** 14단계: 레벨업 귀여운 안내 (잠깐 떴다 사라짐) */
let levelUpTimer: number | undefined;
export function showLevelUp(lv: number, bonus: string) {
  const el = $id("levelup-pop");
  $id("levelup-text").textContent = `레벨 업! Lv ${lv}`;
  $id("levelup-sub").textContent = bonus ? `${bonus} · 능력 하나 고르기` : "능력 하나 고르기";
  el.hidden = true;
  void el.offsetWidth; // 연달아 올라도 애니메이션 처음부터
  el.hidden = false;
  window.clearTimeout(levelUpTimer);
  levelUpTimer = window.setTimeout(() => (el.hidden = true), 2300);
}

/** 화면 가운데 큰 안내 (보스 등장 등) */
export function showAnnounce(title: string, sub: string) {
  announce(title, sub);
}

/** 34단계: 경고 안내 — 부드러운 화면이면 연노랑 알림(페이드), 아니면 원래 큰 안내 */
export function showWarnAnnounce(title: string, sub: string, softTitle?: string) {
  if (isSoftScreen()) showSoftNotice(softTitle ?? title.replace(/⚠️\s*/g, ""), sub, 4200);
  else announce(title, sub);
}

function announce(title: string, sub: string) {
  const el = $id("announce");
  el.innerHTML = "";
  el.append(title);
  const small = document.createElement("small");
  setRich(small, sub);
  el.append(small);
  el.hidden = true;
  void el.offsetWidth; // 애니메이션 재시작
  el.hidden = false;
}

function setStock(el: HTMLElement, value: number, prev: number | undefined) {
  el.textContent = String(value);
  if (prev !== undefined && value > prev) {
    el.classList.remove("bump");
    void el.offsetWidth; // 애니메이션 재시작
    el.classList.add("bump");
  }
}

function flash(btn: HTMLButtonElement, text: string) {
  const original = btn.textContent;
  btn.textContent = text;
  setTimeout(() => (btn.textContent = original), 1200);
}

let toastTimer: number | undefined;
/** 30단계: 알림은 3초 뒤 저절로 사라지고 (짧은 건 원래대로), 누르면 바로 닫힘 */
export const TOAST_MAX_MS = 3000;
let toastTapReady = false;
export function showToast(message: string, ms = 1500) {
  const el = $id("toast");
  if (!toastTapReady) {
    toastTapReady = true;
    const close = (e: Event) => {
      e.stopPropagation();
      el.hidden = true;
      window.clearTimeout(toastTimer);
    };
    el.addEventListener("pointerdown", close);
    $id("tame-pop").addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      $id("tame-pop").hidden = true;
    });
  }
  setRich(el, message);
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), Math.min(ms, TOAST_MAX_MS));
}

let tameTimer = 0;
/** 분홍·하트 축하 알림 (펫 길들이기 성공 등). 빨간 토스트와 따로 뜸 */
export function showCelebrate(title: string, sub = "", ms = 3500) {
  const el = $id("tame-pop");
  el.replaceChildren();
  const hearts = document.createElement("span");
  hearts.className = "hearts";
  hearts.textContent = "💕 💗 💕";
  const b = document.createElement("b");
  b.textContent = title;
  el.append(hearts, b);
  if (sub) {
    const small = document.createElement("small");
    small.textContent = sub;
    el.append(small);
  }
  el.hidden = false;
  el.style.animation = "none";
  void el.offsetWidth;
  el.style.animation = "";
  window.clearTimeout(tameTimer);
  tameTimer = window.setTimeout(() => (el.hidden = true), Math.min(ms, TOAST_MAX_MS));
}
