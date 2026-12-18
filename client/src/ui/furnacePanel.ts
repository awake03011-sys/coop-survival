import type { Room } from "colyseus.js";
import { FURNACE_ORES, MERGE, mergeMul, RESOURCE_TYPES, ResourceType, SMELT_RECIPES } from "../../../shared/src/constants";
import { sfx } from "../audio/sfx";

/**
 * 21단계: 화로 창 (화로 가까이에서 G) — 이 화로가 녹일 광석 고르기
 * "" = 있는 광석을 번갈아. 화로를 여러 개 지어서 돌용·구리용처럼 나눌 수 있다 (팀 공용)
 */

let panel: HTMLDivElement | undefined;
let room: Room | undefined;
let furnaceId = "";
let onInfo: (() => void) | undefined;

export function isFurnaceOpen() {
  return !!panel && !panel.hidden;
}

export function openFurnaceId() {
  return isFurnaceOpen() ? furnaceId : "";
}

export function closeFurnace() {
  if (panel) panel.hidden = true;
  furnaceId = "";
}

function oreLabel(ore: string): string {
  if (!ore) return "🔁 번갈아 (있는 것 모두)";
  const r = RESOURCE_TYPES[ore as ResourceType];
  const recipe = SMELT_RECIPES.find((x) => ore in x.consumes);
  const out = recipe ? (Object.keys(recipe.gives)[0] as ResourceType) : undefined;
  return `${r.icon} ${r.label}${out ? ` → ${RESOURCE_TYPES[out].icon} ${RESOURCE_TYPES[out].label}` : ""}`;
}

function render() {
  if (!panel || !room) return;
  const b = room.state.buildings.get(furnaceId);
  if (!b) return closeFurnace();
  const cur = b.ore || "";
  const tier = b.merged || 0;
  panel.innerHTML = "";
  const title = document.createElement("div");
  title.className = "furnace-title";
  title.innerHTML = `<b>♨️ 화로${tier ? ` <span class="merge-tag t${tier}">×${mergeMul(tier)}</span>` : ""}</b> — 녹일 광석 고르기`;
  panel.appendChild(title);
  const help = document.createElement("small");
  help.className = "help";
  help.textContent = tier
    ? `합친 화로라 한 번에 ${mergeMul(tier)}개씩 녹여요. 화로마다 다르게 정할 수 있어요.`
    : `화로마다 다르게 정할 수 있어요 (돌용·구리용처럼). 같은 화로 ${MERGE.count}개는 합칠 수 있어요.`;
  panel.appendChild(help);
  const list = document.createElement("div");
  list.className = "furnace-ores";
  for (const ore of FURNACE_ORES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.ore = ore;
    btn.className = ore === cur ? "on" : "";
    btn.textContent = oreLabel(ore);
    btn.addEventListener("click", () => {
      sfx.click();
      room?.send("furnaceOre", { id: furnaceId, ore });
      list.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === btn));
    });
    list.appendChild(btn);
  }
  panel.appendChild(list);
  const info = document.createElement("button");
  info.type = "button";
  info.className = "furnace-close";
  info.textContent = "🔍 건물 창 (합치기·철거)";
  info.addEventListener("click", () => {
    closeFurnace();
    onInfo?.();
  });
  panel.appendChild(info);
  const close = document.createElement("button");
  close.type = "button";
  close.className = "furnace-close";
  close.textContent = "닫기";
  close.addEventListener("click", () => closeFurnace());
  panel.appendChild(close);
}

export function openFurnace(r: Room, id: string, info?: () => void) {
  room = r;
  onInfo = info;
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "furnace-panel";
    document.body.appendChild(panel);
  }
  furnaceId = id;
  panel.hidden = false;
  render();
}
