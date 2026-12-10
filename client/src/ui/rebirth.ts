import { getStateCallbacks, Room } from "colyseus.js";
import { nextCost, RebirthReward, STAT_IDS, STATS, StatId } from "../../../shared/src/rebirth";
import { Progression } from "../progress/Progression";
import { showToast } from "./hud";

const $id = (id: string) => document.getElementById(id)!;

/**
 * 환생 화면.
 * - 게임 오버 화면: 이번 판 보상 + 능력치 상점 + "바로 시작"
 * - ⭐ 버튼(체력바 옆): 언제든 상점 열기 (판 도중 변경은 다음 판부터 적용)
 */
export function setupRebirth(room: Room, progression: Progression) {
  const state = room.state;
  const $ = getStateCallbacks(room);

  const panels = [
    new RebirthPanel($id("gameover-rebirth"), progression, () => "새 판에 바로 적용돼요"),
    new RebirthPanel($id("modal-rebirth"), progression, () =>
      state.gameOver ? "새 판에 바로 적용돼요" : "판 도중에 바꾼 능력치는 다음 판부터 적용돼요",
    ),
  ];

  const pointsBtn = $id("btn-rebirth") as HTMLButtonElement;
  const modal = $id("rebirth-modal");
  const refresh = () => {
    $id("rebirth-points").textContent = String(progression.points);
    // 살 수 있는 능력치가 있으면 반짝
    const canBuy = STAT_IDS.some((id) => {
      const cost = nextCost(id, progression.levels[id]);
      return cost !== null && cost <= progression.points;
    });
    pointsBtn.classList.toggle("has-points", canBuy);
    panels.forEach((p) => p.render());
  };
  progression.onChange(refresh);
  refresh();

  pointsBtn.addEventListener("click", () => {
    modal.hidden = false;
    refresh();
  });
  $id("rebirth-close").addEventListener("click", () => (modal.hidden = true));
  modal.addEventListener("pointerdown", (e) => {
    if (e.target === modal) modal.hidden = true;
  });

  // 능력치를 바꾸면 서버에 알림 (서버가 최대치 검사 후 적용)
  progression.onChange(() => room.send("setStats", { levels: progression.levels }));

  room.onMessage("statsRejected", (e: { reason: string }) => showToast(`능력치가 거부됐어요: ${e.reason}`));

  // ── 게임 오버 보상 ──
  const rewardEl = $id("reward");
  room.onMessage("rebirthReward", (r: RebirthReward) => {
    const added = progression.addReward(r);
    if (!added) return;
    rewardEl.hidden = false;
    rewardEl.innerHTML = "";
    const line = (html: string) => {
      const div = document.createElement("div");
      div.innerHTML = html;
      rewardEl.append(div);
    };
    line(`⭐ 환생 포인트 <b>+${r.total}</b>`);
    line(`<small>참가 1 + 생존 ${r.survivedDays}일 × 3 + 처치 ${r.kills} ÷ 3 = ${r.base}</small>`);
    if (r.catchUp > 0) {
      line(`<small>🤝 따라잡기 보너스 +${r.catchUp} (내 레벨 ${r.myLevel} &lt; 팀 평균 ${r.teamAverage})</small>`);
    }
  });

  // ── 바로 시작 ──
  const readyBtn = $id("btn-ready") as HTMLButtonElement;
  readyBtn.addEventListener("click", () => room.send("ready"));
  const updateReady = () => {
    let ready = 0;
    state.players.forEach((p: any) => p.ready && ready++);
    const me = state.players.get(room.sessionId);
    readyBtn.disabled = !!me?.ready;
    readyBtn.textContent = me?.ready ? `다른 사람 기다리는 중 (${ready}/${state.players.size})` : `바로 시작 (${ready}/${state.players.size})`;
  };
  $(state).players.onAdd((player: any) => {
    $(player).listen("ready", updateReady);
  });
  $(state).players.onRemove(updateReady);

  $(state).listen("gameOver", (over: boolean) => {
    if (!over) rewardEl.hidden = true;
    updateReady();
    refresh();
  });
}

class RebirthPanel {
  constructor(
    private el: HTMLElement,
    private progression: Progression,
    private note: () => string,
  ) {}

  render() {
    const { points, levels } = this.progression;
    this.el.innerHTML = "";

    const head = document.createElement("div");
    head.className = "rebirth-head";
    head.innerHTML = `<span>🌟 환생 능력치</span><span>포인트 <b>${points}</b></span>`;
    const note = document.createElement("p");
    note.className = "rebirth-note";
    note.textContent = this.note();
    this.el.append(head, note);

    for (const id of STAT_IDS) this.el.append(this.row(id, levels[id], points));
  }

  private row(id: StatId, level: number, points: number) {
    const def = STATS[id];
    const cost = nextCost(id, level);

    const row = document.createElement("div");
    row.className = "stat-row";
    row.dataset.stat = id;

    const info = document.createElement("div");
    const name = document.createElement("div");
    name.className = "stat-name";
    name.textContent = `${def.icon} ${def.name}`;
    const lv = document.createElement("small");
    lv.textContent = `Lv.${level}/${def.maxLevel}`;
    const pips = document.createElement("span");
    pips.className = "stat-pips";
    for (let i = 0; i < def.maxLevel; i++) {
      const pip = document.createElement("i");
      if (i < level) pip.className = "on";
      pips.append(pip);
    }
    name.append(lv, pips);

    const effect = document.createElement("div");
    effect.className = "stat-effect";
    effect.textContent = cost === null ? `${def.effect} ${def.value(level)} (최대)` : `${def.effect} ${def.value(level)} → ${def.value(level + 1)}`;
    info.append(name, effect);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "stat-buy";
    btn.textContent = cost === null ? "MAX" : `+ ⭐${cost}`;
    btn.disabled = cost === null || cost > points;
    btn.addEventListener("click", () => {
      if (this.progression.buy(id)) showToast(`${def.icon} ${def.name} Lv.${level + 1}!`);
    });

    row.append(info, btn);
    return row;
  }
}
