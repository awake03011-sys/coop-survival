import { getStateCallbacks, Room } from "colyseus.js";
import { isPerkId, PERK_IDS, PERKS } from "../../../shared/src/constants";
import { sfx } from "../audio/sfx";

const $id = (id: string) => document.getElementById(id)!;

let openNow = false;
let currentOptions: string[] = [];
let chooseFn: ((id: string) => void) | null = null;

/** 능력 선택 창이 열려 있는지 (숫자키 1~3 을 건설 대신 능력 고르기에 씀) */
export function isPerkPickerOpen() {
  return openNow;
}

/** 숫자키로 고르기 (0부터) */
export function pickPerkByIndex(i: number) {
  const id = currentOptions[i];
  if (openNow && id && chooseFn) chooseFn(id);
}

/**
 * 하루 생존 보상: 아침마다 능력 3개 중 1개 고르기.
 * - 서버가 Player.perkOptions 에 선택지를 넣어 주면 창이 뜬다
 * - "나중에" 로 접어 두고 싸우다가 버튼으로 다시 열 수 있다 (폰에서 조이스틱을 가리지 않게)
 * - 고른 능력은 HP 줄 아래 아이콘으로 (같은 능력은 ×2 처럼 중첩 표시)
 */
export function setupPerkPicker(room: Room) {
  const $ = getStateCallbacks(room);
  const modal = $id("perk-modal");
  const cards = $id("perk-cards");
  const title = $id("perk-title");
  const later = $id("perk-later") as HTMLButtonElement;
  const reopen = $id("perk-reopen") as HTMLButtonElement;
  const row = $id("perk-row");
  let collapsed = false;

  chooseFn = (id: string) => {
    if (!isPerkId(id)) return;
    sfx.powerUp();
    room.send("choosePerk", { id });
    // 다음 선택지가 올 때까지 잠깐 잠금 (두 번 누름 방지)
    cards.classList.add("busy");
  };

  const render = (player: any) => {
    const options: string[] = Array.from(player.perkOptions ?? []);
    currentOptions = options;
    const has = options.length > 0;
    cards.classList.remove("busy");
    if (!has) collapsed = false;
    openNow = has && !collapsed;
    modal.hidden = !openNow;
    reopen.hidden = !(has && collapsed);
    reopen.textContent = `🎁 능력 선택${player.perkPending > 0 ? ` (${player.perkPending + 1})` : ""}`;
    if (!has) return;
    // 아침이면 생존 보상, 밤에 생겼으면 보스 처치 보상
    const s = room.state;
    const head = s.phase === "night" ? "👑 보스 처치 보상" : `☀️ ${s.day}일차 아침 · 생존 보상`;
    title.textContent = `${head}${player.perkPending > 0 ? ` (남은 선택 ${player.perkPending + 1})` : ""}`;

    const stacks: number[] = Array.from(player.perks ?? []);
    cards.innerHTML = "";
    options.forEach((id, i) => {
      if (!isPerkId(id)) return;
      const def = PERKS[id];
      const have = stacks[PERK_IDS.indexOf(id)] ?? 0;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "perk-card";
      card.dataset.perk = id;
      const add = (cls: string, text: string) => {
        const el = document.createElement("span");
        el.className = cls;
        el.textContent = text;
        card.append(el);
      };
      add("key", String(i + 1));
      add("p-icon", def.icon);
      add("p-name", def.name);
      add("p-desc", def.description);
      add("p-stack", have > 0 ? `보유 ${have}/${def.maxStacks}` : `최대 ${def.maxStacks}번`);
      card.addEventListener("click", () => chooseFn?.(id));
      cards.append(card);
    });
  };

  const renderRow = (player: any) => {
    const stacks: number[] = Array.from(player.perks ?? []);
    row.innerHTML = "";
    stacks.forEach((n, i) => {
      const id = PERK_IDS[i];
      if (!n || !id) return;
      const def = PERKS[id];
      const el = document.createElement("span");
      el.className = "perk-chip";
      el.title = `${def.name}: ${def.description}${n > 1 ? ` ×${n}` : ""}`;
      el.textContent = n > 1 ? `${def.icon}${n}` : def.icon;
      row.append(el);
    });
    row.hidden = row.childElementCount === 0;
  };

  later.addEventListener("click", () => {
    collapsed = true;
    const me = room.state.players.get(room.sessionId);
    if (me) render(me);
  });
  reopen.addEventListener("click", () => {
    collapsed = false;
    const me = room.state.players.get(room.sessionId);
    if (me) render(me);
  });

  $(room.state).players.onAdd((player: any, sessionId: string) => {
    if (sessionId !== room.sessionId) return;
    // 배열은 clear/push 가 onAdd/onRemove 로, 값 변경이 onChange 로 온다
    const r = () => render(player);
    $(player).perkOptions.onAdd(r);
    $(player).perkOptions.onRemove(r);
    $(player).perkOptions.onChange(r);
    $(player).listen("perkPending", r);
    const rr = () => renderRow(player);
    $(player).perks.onAdd(rr);
    $(player).perks.onChange(rr);
    render(player);
    renderRow(player);
  });
}
