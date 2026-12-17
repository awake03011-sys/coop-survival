import { getStateCallbacks, Room } from "colyseus.js";
import { BOSS_EVERY, bossFor, MONSTERS, MonsterKind, MOON, moonPercent, NEST, NESTS, SKY } from "../../../shared/src/constants";

const $id = (id: string) => document.getElementById(id)!;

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
   * 어느 보스를 보여줄지: 끝판왕 → 밤 보스 → 내가 가까이 있는 둥지의 수호자.
   * 수호자는 둥지 근처에 있을 때만 (멀리 있는 수호자 체력바가 늘 떠 있지 않게)
   */
  const pick = () => {
    let best: any = null;
    let bestRank = 0;
    const me = state.players.get(room.sessionId);
    bosses.forEach((m) => {
      if (m.ally || m.kind === "sky_paw") return; // 42단계: 숨은 화가의 그림(우리 편)은 보스 체력바에 안 나옴 · 56단계: 앞발은 따로 안 보임
      let rank = 0;
      if (m.kind === "sky_head") rank = 5;
      else if (m.kind === "moon") rank = 4;
      else if (m.kind === "overlord") rank = 3;
      else if ((m.nest ?? -1) < 0) rank = 2;
      else {
        const nest = NESTS[m.nest];
        if (me && nest && Math.hypot(me.x - nest.x, me.y - nest.y) <= NEST.warnRadius) rank = 1;
      }
      if (rank > bestRank) {
        bestRank = rank;
        best = m;
      }
    });
    return best;
  };

  let shown: any = null;
  // 45단계 신사의 결투: 여우신사가 있는 방이면 보스 이름 옆에 남은 결투 횟수 🧤×2 · 🧤×1
  const gloves = (boss: any) => {
    if (!boss || (boss.gloves ?? -1) < 0) return "";
    let fox = false;
    state.players.forEach((p: any) => (fox ||= p.cls === "gentfox"));
    return fox ? ` 🧤×${boss.gloves}${boss.gloveWait > 0 ? ` (${boss.gloveWait}초)` : ""}` : "";
  };
  const update = () => {
    const boss = pick();
    shown = boss;
    bar.hidden = !boss;
    bar.classList.toggle("guardian", !!boss && (boss.nest ?? -1) >= 0);
    bar.classList.toggle("overlord", boss?.kind === "overlord");
    bar.classList.toggle("moon", boss?.kind === "moon");
    bar.classList.toggle("sky", boss?.kind === "sky_head");
    if (boss?.kind === "sky_head") {
      // 56단계 히든 보스: 진짜 체력은 state.run.sky · 앞발 체력은 이름 옆에
      const sk = state.run?.sky;
      const paw = (f: number, down: boolean) => (f <= 0 ? "💫" : down ? `${Math.round(f * 100)}%` : "☁️");
      const ph = SKY.phases[Math.min(SKY.phases.length - 1, sk?.phase ?? 0)];
      name.textContent = `🌌 ${SKY.name}${ph.name ? ` · ${ph.name}` : ""}${sk?.weak ? " · 약해짐!" : boss.invuln ? " (내려오는 중)" : ""} — 앞발 ${paw(sk?.pawLHp ?? 1, !!sk?.pawLDown)} / ${paw(sk?.pawRHp ?? 1, !!sk?.pawRDown)}`;
      const ratio = Math.max(0, Math.min(1, (sk?.hp ?? 0) / Math.max(1, sk?.max ?? 1)));
      fill.style.width = `${ratio * 100}%`;
      hpText.textContent = `${Math.round(sk?.hp ?? 0).toLocaleString()} / ${Math.round(sk?.max ?? 0).toLocaleString()}`;
      bar.dataset.phase = String(sk?.phase ?? 0);
    } else if (boss?.kind === "moon") {
      // 25단계 최종 보스: 진짜 체력(1억)은 state.moon — 남은 % (소수 넷째 자리) · 페이즈 이름 · 66%/33% 눈금
      const mo = state.moon;
      const ph = MOON.phases[Math.min(MOON.phases.length - 1, mo?.phase ?? 0)];
      name.textContent = `🌙 ${MOON.name} · ${ph.name}${boss.invuln ? " (무적)" : ""}${gloves(boss)}`;
      const ratio = Math.max(0, Math.min(1, (mo?.hp ?? 0) / Math.max(1, mo?.max ?? 1)));
      fill.style.width = `${ratio * 100}%`;
      hpText.textContent = `${moonPercent(mo?.hp ?? 0)} 남음`;
      bar.dataset.phase = String(mo?.phase ?? 0);
    } else if (boss) {
      const def = MONSTERS[boss.kind as MonsterKind];
      // 45-2단계: 모서리 수호자는 체력 50% 아래에서 화남 (phase 1)
      const phase = boss.kind === "overlord" ? ` · ${(boss.phase ?? 0) + 1}페이즈` : (boss.phase ?? 0) >= 1 ? " 💢 화남" : "";
      name.textContent = `👑 ${def?.name ?? "보스"}${phase}${boss.invuln ? " (무적)" : ""}${gloves(boss)}`;
      const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
      fill.style.width = `${ratio * 100}%`;
      hpText.textContent = `${boss.hp} / ${boss.maxHp}`;
    }
    // 보스 날 낮: 경고
    // (보스 날 낮 경고는 밤 보스 기준 — 둥지 수호자는 상관없음)
    const upcoming = !state.gameOver && state.phase === "day" ? bossFor(state.day) : null;
    warn.hidden = !upcoming || !!boss;
    if (upcoming) warn.textContent = `⚠️ 오늘 밤 보스 등장: ${MONSTERS[upcoming].name} (${BOSS_EVERY}일마다)`;
  };

  $(state).monsters.onAdd((m: any, id: string) => {
    if (!MONSTERS[m.kind as MonsterKind]?.boss) return;
    bosses.set(id, m);
    $(m).listen("hp", () => {
      if (m === shown) update();
    });
    $(m).listen("phase", update);
    $(m).listen("invuln", update);
    $(m).listen("gloves", () => m === shown && update());
    $(m).listen("gloveWait", () => m === shown && update());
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
      if (shown?.kind === "moon") update();
    });
    $(mo).listen("phase", update);
  });
  $(state).listen("day", update);
  // 56단계: 히든 보스 체력 · 앞발 (state.run.sky)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $(state).listen("run" as never, (run: any) => {
    if (!run?.sky) return;
    const refresh = () => {
      if (shown?.kind === "sky_head") update();
    };
    $(run.sky).onChange(refresh);
  });
  $(state).listen("phase", update);
  $(state).listen("gameOver", update);
  // 둥지 근처에 들어가고 나가는 것 반영
  window.setInterval(() => {
    if (bosses.size > 0 && pick() !== shown) update();
  }, 300);
  update();
}
