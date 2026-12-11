import { getStateCallbacks, Room } from "colyseus.js";
import { BOSS_EVERY, bossFor, MONSTERS, MonsterKind, NEST, NESTS } from "../../../shared/src/constants";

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
      let rank = 0;
      if (m.kind === "overlord") rank = 3;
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
  const update = () => {
    const boss = pick();
    shown = boss;
    bar.hidden = !boss;
    bar.classList.toggle("guardian", !!boss && (boss.nest ?? -1) >= 0);
    bar.classList.toggle("overlord", boss?.kind === "overlord");
    if (boss) {
      const def = MONSTERS[boss.kind as MonsterKind];
      const phase = boss.kind === "overlord" ? ` · ${(boss.phase ?? 0) + 1}페이즈` : "";
      name.textContent = `👑 ${def?.name ?? "보스"}${phase}${boss.invuln ? " (무적)" : ""}`;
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
    update();
  });
  $(state).monsters.onRemove((_m: any, id: string) => {
    if (bosses.delete(id)) update();
  });
  $(state).listen("day", update);
  $(state).listen("phase", update);
  $(state).listen("gameOver", update);
  // 둥지 근처에 들어가고 나가는 것 반영
  window.setInterval(() => {
    if (bosses.size > 0 && pick() !== shown) update();
  }, 300);
  update();
}
