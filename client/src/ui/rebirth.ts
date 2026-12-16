import { getStateCallbacks, Room } from "colyseus.js";
import { maxLevelAt, nextCost, RebirthReward, STAR, STAT_CATEGORIES, STAT_IDS, StatCategory, STATS, StatId, statsIn, starTier } from "../../../shared/src/rebirth";
import { BOT_SHOP_MAX, BOT_SHOP_PRICES, cosmeticItems, HATS, isHatId, nextBotPrice, type CosmeticItem } from "../../../shared/src/constants";
import { collection } from "../progress/collection";
import { notifyHatChange } from "./collectionPanel";
import { Progression } from "../progress/Progression";
import { showToast } from "./hud";
import { butterflyHtml } from "./resIcons";
import { REBIRTH_SCORE } from "../../../shared/src/data/rebirthScore";
import { GAME_DIFFICULTIES } from "../../../shared/src/data/difficulty";
import { HIDDEN_BONUS } from "../../../shared/src/data/hiddenPlus";
import { ENDLESS } from "../../../shared/src/data/endless";
import { endlessBestText, loadEndlessBest, mergeEndlessBest, recordEndless } from "../progress/endlessBest";

const $id = (id: string) => document.getElementById(id)!;

/**
 * 환생 화면.
 * - 게임 오버 화면: 이번 판 보상 + 능력치 상점 + "바로 시작"
 * - 🦋 환생 나비 버튼(체력바 옆): 언제든 상점 열기 (판 도중 변경은 다음 판부터 적용)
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
    const tier = starTier(progression.levels);
    const canBuy = STAT_IDS.some((id) => {
      const cost = nextCost(id, progression.levels[id], tier);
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
  // 37단계: 산 봇 수도 함께 (예전엔 능력치만 보내서, 게임 중·게임 오버 화면에서 산 봇이 같은 방 다음 판에 안 나왔음)
  progression.onChange(() => room.send("setStats", { levels: progression.levels, bots: progression.bots }));
  // 21단계: 이름표 색 · 펫 장식
  progression.onChange(() => room.send("setLook", { nameColor: progression.nameColor, petDeco: progression.petDeco }));

  room.onMessage("statsRejected", (e: { reason: string }) => showToast(`능력치가 거부됐어요: ${e.reason}`));

  // ── 게임 오버 보상 ──
  const rewardEl = $id("reward");
  room.onMessage("rebirthReward", (r: RebirthReward) => {
    const added = progression.addReward(r);
    if (!added) return;
    // 22단계: 게임 중 보너스 (AI 마을 항복) — 알림만
    if (r.bonus) return showToast(`🦋 환생 포인트 +${r.total} (${r.bonus})`, 3200);
    rewardEl.hidden = false;
    rewardEl.innerHTML = "";
    const line = (html: string) => {
      const div = document.createElement("div");
      div.innerHTML = html;
      rewardEl.append(div);
    };
    // 53단계: 무한 생존 결과 — 최종 보스 점수(클리어 때 받음) + 무한 하루마다 추가 점수
    const en = r.endless;
    // 54단계: 손님이 "여기서 마치기" / 지난 판에서 못 받은 점수를 이번 접속에 받음 → 알림만 (결과 화면이 없음)
    if (en && (en.how === "early" || en.how === "late")) {
      if (en.best) mergeEndlessBest(en.best);
      recordEndless(en.days, en.humans);
      const range = en.paidDays && en.paidDays > 0 ? `무한 ${en.paidDays + 1}~${en.days}일` : `무한 ${en.days}일`;
      const why = en.how === "late" ? "지난 무한 생존에서 못 받은 점수" : "여기서 마치기";
      if (r.total > 0) showToast(`🦋 환생 포인트 +${r.total} (${why} · ${range})`, 4200);
      panels.forEach((p) => p.render());
      return;
    }
    if (en) {
      if (en.best) mergeEndlessBest(en.best);
      recordEndless(en.days, en.humans);
      const b = loadEndlessBest();
      const best = en.days > 0 && en.days >= (en.humans > 1 ? b.team : b.solo);
      line(`${butterflyHtml(true)} 환생 포인트 <b>+${r.total}</b>`);
      // 54단계: 이미 받은 날(손님으로 나갔다 들어옴 · 지난 접속)은 빼고 그 뒤만
      const paidDays = Math.min(en.paidDays ?? 0, en.days);
      const dayText = paidDays > 0 ? `♾️ 무한 ${paidDays + 1}~${en.days}일 (${en.days - paidDays}일, ${paidDays}일치는 이미 받음)` : `♾️ 무한 ${en.days}일`;
      line(`<small>🏆 최종 보스 점수 ${en.clearPoints} (클리어 때 받음) + ${dayText} × ${ENDLESS.pointsPerDay}${en.diffMul !== 1 ? ` × 난이도 ${en.diffMul}` : ""} = ${en.bonus}</small>`);
      if (en.how === "finish") line(`<small>🏁 여기서 마치기 — 쌓인 점수를 모두 받았어요</small>`);
      line(`<small>이번 판 합계 <b>${en.clearPoints + r.total}</b> · ${en.humans > 1 ? `함께 ${en.humans}명` : "혼자"}</small>`);
      if (r.hiddenBonus) line(`<small class="hidden-bonus">${HIDDEN_BONUS.label} +${HIDDEN_BONUS.pct}% (+${r.hiddenBonus})</small>`);
      line(`<small class="endless-best">${best ? "🎉 최고 기록! " : ""}${endlessBestText()}</small>`);
      panels.forEach((p) => p.render());
      return;
    }
    line(`${butterflyHtml(true)} 환생 포인트 <b>+${r.total}</b>`);
    const d = r.detail;
    if (d) {
      // 36단계: 점수 내역
      const diffName = GAME_DIFFICULTIES[d.difficulty]?.name ?? d.difficulty;
      const killsAll = d.myKills + d.mateKills + d.helperKills;
      line(`<small>📅 생존 ${r.survivedDays}일 × ${REBIRTH_SCORE.perDay} = ${d.dayPoints}</small>`);
      line(`<small>⚔️ 직접 처치 ${d.myKills}${d.humans > 1 ? ` · 🤝 동료 ${d.mateKills}` : ""} · 🏹 포탑·봇·함정 ${d.helperKills}</small>`);
      line(`<small>👥 인원 보정 ${d.humans}명 (÷${d.crowd}) → 처치 ${killsAll} ÷ ${d.crowd} ÷ ${REBIRTH_SCORE.killsPerPoint} = ${d.killPoints}</small>`);
      if (d.bosses > 0) line(`<small>👑 보스 ${d.bosses} × ${REBIRTH_SCORE.perBoss} = ${d.bossPoints}</small>`);
      line(`<small>🎚️ 난이도 ${diffName} ×${d.diffMul} → (참가 ${REBIRTH_SCORE.join} + ${d.dayPoints} + ${d.killPoints} + ${d.bossPoints}) × ${d.diffMul} = ${r.base}</small>`);
    } else line(`<small>참가 1 + 생존 ${r.survivedDays}일 × 3 + 처치 ${r.kills} ÷ 3 = ${r.base}</small>`);
    if (r.clearBonus) line(`<small>🏆 게임 클리어 보너스 +${r.clearBonus}</small>`);
    if (r.catchUp > 0) {
      line(`<small>🤝 따라잡기 보너스 +${r.catchUp} (내 레벨 ${r.myLevel} &lt; 팀 평균 ${r.teamAverage})</small>`);
    }
    // 43-2단계: 숨은 친구로 플레이한 판
    if (r.hiddenBonus) line(`<small class="hidden-bonus">${HIDDEN_BONUS.label} +${HIDDEN_BONUS.pct}% (+${r.hiddenBonus})</small>`);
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
  /** 지금 보고 있는 카테고리 탭 (21단계: "shop" = 꾸미기 상점) */
  private category: StatCategory | "shop" | "bots" = "combat";

  constructor(
    private el: HTMLElement,
    private progression: Progression,
    private note: () => string,
  ) {}

  render() {
    const { points, levels } = this.progression;
    const tier = starTier(levels);
    this.el.innerHTML = "";

    const head = document.createElement("div");
    head.className = "rebirth-head";
    const starText = tier > 0 ? ` <span class="star-tier" data-tier="${tier}">✨ 별빛 ${tier}${tier >= STAR.maxTier ? " (최고)" : ""}</span>` : "";
    head.innerHTML = `<span>🌟 환생 능력치${starText}</span><span>${butterflyHtml(true)} 포인트 <b>${points}</b></span>`;
    const note = document.createElement("p");
    note.className = "rebirth-note";
    note.textContent = this.note();
    this.el.append(head, note);
    // 53단계: 무한 생존 최고 기록 (혼자 / 함께)
    const bestText = endlessBestText();
    if (bestText) {
      const best = document.createElement("p");
      best.className = "rebirth-note endless-best";
      best.textContent = bestText;
      this.el.append(best);
    }

    // 21단계: 모두 다 찍었으면 안내 (남은 포인트 쓰는 곳)
    if (this.progression.allMaxed) {
      const done = document.createElement("div");
      done.className = "rebirth-maxed";
      const nextTier = tier < STAR.maxTier;
      done.innerHTML = nextTier
        ? `🏅 <b>모두 다 찍었어요!</b> 다음 별빛 등급은 다 찍으면 열려요.`
        : `🏅 <b>별빛 ${tier} 까지 모두 다 찍었어요!</b> 남은 포인트는 <b>🎁 꾸미기</b>에서 모자·이름표 색·펫 장식으로 쓸 수 있어요.`;
      this.el.append(done);
    } else if (tier > 0) {
      const info = document.createElement("div");
      info.className = "rebirth-maxed star";
      info.innerHTML = `✨ <b>별빛 등급 ${tier}</b>: 능력치 최대치가 올라갔어요 (기본 최대치 위는 비용 ×${STAR.costMul}). 남은 포인트는 🎁 꾸미기에도 쓸 수 있어요.`;
      this.el.append(info);
    }

    // 카테고리 탭 (전투/생존/건설/경제). 살 수 있는 게 있으면 점 표시
    const tabs = document.createElement("div");
    tabs.className = "stat-tabs";
    for (const c of STAT_CATEGORIES) {
      const ids = statsIn(c.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.cat = c.id;
      btn.className = c.id === this.category ? "on" : "";
      const total = ids.reduce((n, id) => n + levels[id], 0);
      const canBuy = ids.some((id) => {
        const cost = nextCost(id, levels[id], tier);
        return cost !== null && cost <= points;
      });
      const full = ids.every((id) => levels[id] >= maxLevelAt(id, tier));
      btn.innerHTML = `${c.icon} ${c.name}<small>${full ? "✔" : total}</small>${canBuy ? "<i></i>" : ""}`;
      if (full) btn.classList.add("full");
      btn.addEventListener("click", () => {
        this.category = c.id;
        this.render();
      });
      tabs.append(btn);
    }
    // 21단계: 꾸미기 상점 탭
    const shopTab = document.createElement("button");
    shopTab.type = "button";
    shopTab.dataset.cat = "shop";
    shopTab.className = this.category === "shop" ? "on" : "";
    const shopCan = cosmeticItems().some((c) => !this.progression.owns(c.id) && c.cost <= points);
    shopTab.innerHTML = `🎁 꾸미기<small>${this.progression.cosmetics.length}</small>${shopCan && this.progression.allMaxed ? "<i></i>" : ""}`;
    shopTab.addEventListener("click", () => {
      this.category = "shop";
      this.render();
    });
    tabs.append(shopTab);
    // 29-2단계: 도우미 봇 탭
    const botTab = document.createElement("button");
    botTab.type = "button";
    botTab.dataset.cat = "bots";
    botTab.className = this.category === "bots" ? "on" : "";
    const nextBot = nextBotPrice(this.progression.bots);
    botTab.innerHTML = `🤖 도우미 봇<small>${this.progression.bots}/${BOT_SHOP_MAX}</small>${nextBot !== null && nextBot <= points ? "<i></i>" : ""}`;
    botTab.addEventListener("click", () => {
      this.category = "bots";
      this.render();
    });
    tabs.append(botTab);
    this.el.append(tabs);

    if (this.category === "bots") {
      const tip = document.createElement("p");
      tip.className = "rebirth-note";
      tip.textContent = `한 번 사면 영원히 내 봇이에요. 판을 시작할 때부터 함께 일해요 (생존·모험 모두). 팀 봇 수 = 모두가 산 봇 수의 합 (최대 4 - 사람 수). 🦄 유니콘은 특권: 팀 봇과 따로 개인 봇(자기가 산 봇)도 데려와요. 혼자 유니콘이면 6대! (방 전체 봇은 최대 8대) 새로 산 봇은 지금 판에도 바로 와요 (환생 능력 끄고 시작한 판 제외).`;
      this.el.append(tip);
      for (let i = 0; i < BOT_SHOP_MAX; i++) this.el.append(this.botRow(i, points));
      return;
    }

    if (this.category === "shop") {
      const tip = document.createElement("p");
      tip.className = "rebirth-note";
      tip.textContent = "능력은 없고 예뻐지기만 해요. 모자는 메뉴의 👒 모자에서 바꿔 써요";
      this.el.append(tip);
      for (const item of cosmeticItems()) this.el.append(this.shopRow(item, points));
      return;
    }
    for (const id of statsIn(this.category)) this.el.append(this.row(id, levels[id], points, tier));
  }

  /** 29-2단계: 도우미 봇 i+1 번째 */
  private botRow(i: number, points: number) {
    const owned = this.progression.bots > i;
    const price = BOT_SHOP_PRICES[i];
    const row = document.createElement("div");
    row.className = "stat-row shop-row bot-row";
    row.dataset.bot = String(i + 1);
    const info = document.createElement("div");
    const name = document.createElement("div");
    name.className = "stat-name";
    name.textContent = `🤖 도우미 봇 ${i + 1}호`;
    const kind = document.createElement("div");
    kind.className = "stat-effect";
    kind.textContent = i === 0 ? "건축·채집·호위·화살 중 역할을 골라 함께 일해요" : `봇이 ${i + 1}대가 돼요`;
    info.append(name, kind);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "stat-buy";
    if (owned) {
      btn.textContent = "보유";
      btn.disabled = true;
      row.classList.add("owned");
    } else if (this.progression.bots < i) {
      btn.innerHTML = `🔒 ${butterflyHtml()}${price}`;
      btn.disabled = true;
      btn.title = "앞 번호 봇을 먼저 사세요";
    } else {
      btn.innerHTML = `${butterflyHtml()}${price}`;
      btn.disabled = price > points;
      btn.addEventListener("click", () => {
        if (this.progression.buyBot()) showToast(`🤖 도우미 봇 ${i + 1}호를 샀어요! 지금 바로 함께해요`);
      });
    }
    row.append(info, btn);
    return row;
  }

  /** 21단계: 꾸미기 상점 한 줄 */
  private shopRow(item: CosmeticItem, points: number) {
    const owned = this.progression.owns(item.id);
    const row = document.createElement("div");
    row.className = "stat-row shop-row";
    row.dataset.item = item.id;
    const info = document.createElement("div");
    const name = document.createElement("div");
    name.className = "stat-name";
    name.textContent = `${item.icon} ${item.name}`;
    const kind = document.createElement("div");
    kind.className = "stat-effect";
    kind.textContent = item.kind === "hat" ? "특별 모자" : item.kind === "name" ? "이름표 색" : "펫 장식 (내 펫 머리 위)";
    info.append(name, kind);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "stat-buy";
    if (!owned) {
      btn.innerHTML = `${butterflyHtml()}${item.cost}`;
      btn.disabled = item.cost > points;
      btn.addEventListener("click", () => {
        if (this.progression.buyCosmetic(item.id)) showToast(`${item.icon} ${item.name} 을(를) 얻었어요!`);
      });
    } else if (item.kind === "hat") {
      const wearing = collection.hat === item.id;
      btn.textContent = wearing ? "쓰는 중" : "쓰기";
      btn.addEventListener("click", () => {
        if (!isHatId(item.id)) return;
        collection.setHat(wearing ? "" : item.id);
        notifyHatChange(collection.hat);
        showToast(wearing ? "모자를 벗었어요" : `👒 ${HATS[item.id].name}`);
        this.render();
      });
    } else {
      const wearing = (item.kind === "name" ? this.progression.nameColor : this.progression.petDeco) === item.id;
      btn.textContent = wearing ? "쓰는 중" : "쓰기";
      btn.addEventListener("click", () => this.progression.wear(item.kind as "name" | "pet", wearing ? "" : item.id));
    }
    if (owned) row.classList.add("owned");
    row.append(info, btn);
    return row;
  }

  private row(id: StatId, level: number, points: number, tier: number) {
    const def = STATS[id];
    const cost = nextCost(id, level, tier);
    const max = maxLevelAt(id, tier);

    const row = document.createElement("div");
    row.className = "stat-row";
    row.dataset.stat = id;

    const info = document.createElement("div");
    const name = document.createElement("div");
    name.className = "stat-name";
    name.textContent = `${def.icon} ${def.name}`;
    const lv = document.createElement("small");
    lv.textContent = `Lv.${level}/${max}`;
    const pips = document.createElement("span");
    pips.className = "stat-pips";
    for (let i = 0; i < max; i++) {
      const pip = document.createElement("i");
      // 21단계: 별빛 등급으로 늘어난 칸은 별빛 색
      if (i < level) pip.className = i >= def.maxLevel ? "on star" : "on";
      else if (i >= def.maxLevel) pip.className = "star-slot";
      pips.append(pip);
    }
    name.append(lv, pips);

    if (def.special) {
      const desc = document.createElement("div");
      desc.className = "stat-desc";
      desc.textContent = `✦ ${def.special}`;
      info.append(desc);
    }
    const effect = document.createElement("div");
    effect.className = "stat-effect";
    effect.textContent = cost === null ? `${def.effect} ${def.value(level)}` : `${def.effect} ${def.value(level)} → ${def.value(level + 1)}${level >= def.maxLevel ? " ✨" : ""}`;
    info.prepend(name);
    info.append(effect);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "stat-buy";
    if (cost === null) btn.textContent = "다 찍음";
    else btn.innerHTML = `+ ${butterflyHtml()}${cost}`;
    if (cost === null) {
      btn.classList.add("maxed");
      row.classList.add("maxed");
    }
    btn.disabled = cost === null || cost > points;
    btn.addEventListener("click", () => {
      if (this.progression.buy(id)) showToast(`${def.icon} ${def.name} Lv.${level + 1}!`);
    });

    row.append(info, btn);
    return row;
  }
}
