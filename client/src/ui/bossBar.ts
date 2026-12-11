import { getStateCallbacks, Room } from "colyseus.js";
import { BOSS_EVERY, bossFor, MONSTERS, MonsterKind } from "../../../shared/src/constants";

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

  const update = () => {
    let boss: any = null;
    bosses.forEach((m) => (boss ??= m));
    bar.hidden = !boss;
    if (boss) {
      const def = MONSTERS[boss.kind as MonsterKind];
      name.textContent = `👑 ${def?.name ?? "보스"}`;
      const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
      fill.style.width = `${ratio * 100}%`;
      hpText.textContent = `${boss.hp} / ${boss.maxHp}`;
    }
    // 보스 날 낮: 경고
    const upcoming = !state.gameOver && state.phase === "day" ? bossFor(state.day) : null;
    warn.hidden = !upcoming || !!boss;
    if (upcoming) warn.textContent = `⚠️ 오늘 밤 보스 등장: ${MONSTERS[upcoming].name} (${BOSS_EVERY}일마다)`;
  };

  $(state).monsters.onAdd((m: any, id: string) => {
    if (!MONSTERS[m.kind as MonsterKind]?.boss) return;
    bosses.set(id, m);
    $(m).listen("hp", update);
    update();
  });
  $(state).monsters.onRemove((_m: any, id: string) => {
    if (bosses.delete(id)) update();
  });
  $(state).listen("day", update);
  $(state).listen("phase", update);
  $(state).listen("gameOver", update);
  update();
}
