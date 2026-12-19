import { getStateCallbacks, Room } from "colyseus.js";
import { BOSS_EVERY, bossFor, MONSTERS, MonsterKind, MOON, moonPercent, NEST, NESTS, SKY } from "../../../shared/src/constants";

const $id = (id: string) => document.getElementById(id)!;
/** 68단계: 동시에 보이는 보스 체력 줄 수 (가까운 순) */
export const BOSS_BAR_MAX = 3;

/**
 * 보스 체력바 (화면 위 가운데). 보스가 맵에 있으면 표시.
 * 보스가 나오는 날 낮에는 "오늘 밤 보스" 경고를 같은 자리에.
 */
export function setupBossBar(room: Room) {
  const $ = getStateCallbacks(room);
  const state = room.state;
  const bar = $id("boss-bar");
  const name = $id("boss-name");
  const fill = $id("boss-fill");
  const hpText = $id("boss-hp");
  const warn = $id("boss-warning");
  const bosses = new Map<string, any>();

  /**
   * 68단계: 지금 같이 싸우는 보스들 (최대 3개, 가까운 순 · 하늘의 30일 히든 보스와 최종 보스는 늘 화면에 있으니 맨 앞).
   * 수호자는 둥지 근처에 있거나 나와 가까울 때만 (멀리 있는 수호자 체력바가 늘 떠 있지 않게)
   */
  const pickAll = (): any[] => {
    const me = state.players.get(room.sessionId);
    const list: { m: any; d: number }[] = [];
    bosses.forEach((m) => {
      if (m.ally || m.kind === "sky_paw") return; // 42단계: 숨은 화가의 그림(우리 편)은 보스 체력바에 안 나옴 · 56단계: 앞발은 따로 안 보임
      const d = me ? Math.hypot(me.x - m.x, me.y - m.y) : 0;
      if (m.kind === "sky_head" || m.kind === "moon") return void list.push({ m, d: -1 });
      if ((m.nest ?? -1) < 0) return void list.push({ m, d });
      const nest = NESTS[m.nest];
      const near = me && ((nest && Math.hypot(me.x - nest.x, me.y - nest.y) <= NEST.warnRadius) || d <= NEST.warnRadius);
      if (near) list.push({ m, d });
    });
    return list.sort((a, b) => a.d - b.d).slice(0, BOSS_BAR_MAX).map((x) => x.m);
  };

  /** 보스 한 마리의 이름 · 체력 비율 · 체력 글자 */
  const describe = (boss: any): { name: string; ratio: number; hp: string; phase?: number } => {
    if (boss.kind === "sky_head") {
      // 56단계 히든 보스: 진짜 체력은 state.run.sky · 앞발 체력은 이름 옆에
      const sk = state.run?.sky;
      const paw = (f: number, down: boolean) => (f <= 0 ? "💫" : down ? `${Math.round(f * 100)}%` : "☁️");
      const ph = SKY.phases[Math.min(SKY.phases.length - 1, sk?.phase ?? 0)];
      return {
        name: `🌌 ${SKY.name}${ph.name ? ` · ${ph.name}` : ""}${sk?.weak ? " · 약해짐!" : boss.invuln ? " (내려오는 중)" : ""} — 앞발 ${paw(sk?.pawLHp ?? 1, !!sk?.pawLDown)} / ${paw(sk?.pawRHp ?? 1, !!sk?.pawRDown)}`,
        ratio: Math.max(0, Math.min(1, (sk?.hp ?? 0) / Math.max(1, sk?.max ?? 1))),
        hp: `${Math.round(sk?.hp ?? 0).toLocaleString()} / ${Math.round(sk?.max ?? 0).toLocaleString()}`,
        phase: sk?.phase ?? 0,
      };
    }
    if (boss.kind === "moon") {
      // 25단계 최종 보스: 진짜 체력(1억)은 state.moon — 남은 % (소수 넷째 자리) · 페이즈 이름 · 66%/33% 눈금
      const mo = state.moon;
      const ph = MOON.phases[Math.min(MOON.phases.length - 1, mo?.phase ?? 0)];
      return {
        name: `🌙 ${MOON.name} · ${ph.name}${boss.invuln ? " (무적)" : ""}${gloves(boss)}`,
        ratio: Math.max(0, Math.min(1, (mo?.hp ?? 0) / Math.max(1, mo?.max ?? 1))),
        hp: `${moonPercent(mo?.hp ?? 0)} 남음`,
        phase: mo?.phase ?? 0,
      };
    }
    const def = MONSTERS[boss.kind as MonsterKind];
    // 45-2단계: 모서리 수호자는 체력 50% 아래에서 화남 (phase 1)
    const phase = boss.kind === "overlord" ? ` · ${(boss.phase ?? 0) + 1}페이즈` : (boss.phase ?? 0) >= 1 ? " 💢 화남" : "";
    return {
      name: `👑 ${def?.name ?? "보스"}${phase}${boss.invuln ? " (무적)" : ""}${gloves(boss)}`,
      ratio: Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp))),
      hp: `${boss.hp} / ${boss.maxHp}`,
    };
  };

  // 68단계: 두 번째 · 세 번째 보스 줄 (작게, 첫 줄 아래에 쌓음 — 같은 상자 안이라 화면 배치가 함께 움직임)
  const more = document.createElement("div");
  more.id = "boss-more";
  bar.append(more);
  const rows: HTMLDivElement[] = [];
  const kindClass = (b: any) => (b.kind === "sky_head" ? "sky" : b.kind === "moon" ? "moon" : b.kind === "overlord" ? "overlord" : (b.nest ?? -1) >= 0 ? "guardian" : "night");

  let shown: any = null;
  let shownAll: any[] = [];
  // 45단계 신사의 결투: 여우신사가 있는 방이면 보스 이름 옆에 남은 결투 횟수 🧤×2 · 🧤×1
  const gloves = (boss: any) => {
    if (!boss || (boss.gloves ?? -1) < 0) return "";
    let fox = false;
    state.players.forEach((p: any) => (fox ||= p.cls === "gentfox"));
    return fox ? ` 🧤×${boss.gloves}${boss.gloveWait > 0 ? ` (${boss.gloveWait}초)` : ""}` : "";
  };
  const update = () => {
    const all = pickAll();
    const boss = all[0] ?? null;
    shown = boss;
    shownAll = all;
    bar.hidden = !boss;
    bar.dataset.count = String(all.length);
    bar.classList.toggle("guardian", !!boss && (boss.nest ?? -1) >= 0);
    bar.classList.toggle("overlord", boss?.kind === "overlord");
    bar.classList.toggle("moon", boss?.kind === "moon");
    bar.classList.toggle("sky", boss?.kind === "sky_head");
    if (boss) {
      const d = describe(boss);
      name.textContent = d.name;
      fill.style.width = `${d.ratio * 100}%`;
      hpText.textContent = d.hp;
      if (d.phase !== undefined) bar.dataset.phase = String(d.phase);
    }
    for (let i = 1; i < BOSS_BAR_MAX; i++) {
      const b = all[i];
      let row = rows[i - 1];
      if (!b) {
        if (row) row.hidden = true;
        continue;
      }
      if (!row) {
        row = document.createElement("div");
        row.className = "boss-row";
        row.innerHTML = `<div class="br-head"><b class="br-name"></b><span class="br-hp"></span></div><div class="br-track"><div class="br-fill"></div></div>`;
        more.append(row);
        rows[i - 1] = row;
      }
      const d = describe(b);
      row.hidden = false;
      row.dataset.kind = kindClass(b);
      row.querySelector<HTMLElement>(".br-name")!.textContent = d.name;
      row.querySelector<HTMLElement>(".br-hp")!.textContent = d.hp;
      row.querySelector<HTMLElement>(".br-fill")!.style.width = `${d.ratio * 100}%`;
    }
    // 보스 날 낮: 경고
    // (보스 날 낮 경고는 밤 보스 기준 — 둥지 수호자는 상관없음)
    const upcoming = !state.gameOver && state.phase === "day" ? bossFor(state.day) : null;
    warn.hidden = !upcoming || !!boss;
    if (upcoming) warn.textContent = `⚠️ 오늘 밤 보스 등장: ${MONSTERS[upcoming].name} (${BOSS_EVERY}일마다)`;
  };
  const isShown = (m: any) => shownAll.includes(m);

  $(state).monsters.onAdd((m: any, id: string) => {
    if (!MONSTERS[m.kind as MonsterKind]?.boss) return;
    bosses.set(id, m);
    $(m).listen("hp", () => {
      if (isShown(m)) update();
    });
    $(m).listen("phase", update);
    $(m).listen("invuln", update);
    $(m).listen("gloves", () => isShown(m) && update());
    $(m).listen("gloveWait", () => isShown(m) && update());
    update();
  });
  $(state).monsters.onRemove((_m: any, id: string) => {
    if (bosses.delete(id)) update();
  });
  // 25단계: 달님 체력은 state.moon (맞을 때마다)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $(state).listen("moon" as never, (mo: any) => {
    if (!mo) return;
    $(mo).listen("hp", () => {
      if (shownAll.some((b) => b.kind === "moon")) update();
    });
    $(mo).listen("phase", update);
  });
  $(state).listen("day", update);
  // 56단계: 히든 보스 체력 · 앞발 (state.run.sky)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $(state).listen("run" as never, (run: any) => {
    if (!run?.sky) return;
    const refresh = () => {
      if (shownAll.some((b) => b.kind === "sky_head")) update();
    };
    $(run.sky).onChange(refresh);
  });
  $(state).listen("phase", update);
  $(state).listen("gameOver", update);
  // 둥지 근처에 들어가고 나가는 것 · 가까운 순서 바뀜 반영
  window.setInterval(() => {
    if (bosses.size === 0 && !shown) return;
    const now = pickAll();
    if (now.length !== shownAll.length || now.some((b, i) => b !== shownAll[i])) update();
  }, 300);
  update();
}

/**
 * 68단계: 제단 체력을 위쪽 정보 줄에 작게 (늘 보임 · 생존 모드만).
 * 제단이 맞으면 잠깐 노랗게 강조 — 깜빡임 없이 천천히 돌아옴 (빨강 없음)
 */
export function setupAltarBadge(room: Room) {
  const $ = getStateCallbacks(room);
  const state = room.state as any;
  const el = $id("altar-badge");
  let hitTimer = 0;
  const render = () => {
    const run = state.run;
    const on = state.mode !== "adventure" && !!run && run.altarMax > 0;
    el.hidden = !on;
    if (!on) return;
    const hp = Math.max(0, Math.ceil(run.altarHp));
    el.innerHTML = `🔮 제단 <b>${hp.toLocaleString()}</b><small>/${Number(run.altarMax).toLocaleString()}</small>`;
    el.classList.toggle("low", hp / Math.max(1, run.altarMax) <= 0.3);
  };
  const flash = () => {
    el.classList.add("hit");
    window.clearTimeout(hitTimer);
    hitTimer = window.setTimeout(() => el.classList.remove("hit"), 1200);
  };
  $(state).listen("run" as never, (run: any) => {
    if (!run) return;
    $(run).listen("altarHp", (v: number, prev: number | undefined) => {
      render();
      if (prev !== undefined && v < prev) flash();
    });
    $(run).listen("altarMax", render);
    render();
  });
  $(state).listen("mode" as never, render);
  room.onMessage("altarHit", flash);
  render();
}
