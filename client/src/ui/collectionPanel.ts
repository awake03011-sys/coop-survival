import { ACHIEVEMENTS, ACHIEVEMENT_IDS, BOSSES, HAT_IDS, HATS, HatId, MONSTERS } from "../../../shared/src/constants";
import { sfx } from "../audio/sfx";
import { collection } from "../progress/collection";

const $id = (id: string) => document.getElementById(id)!;

/** 도감 그림: 걷기 시트 첫 칸 (CSS 배경 잘라 쓰기) */
function monsterThumb(kind: string, seen: boolean) {
  const el = document.createElement("div");
  el.className = "dex-thumb";
  const boss = kind in BOSSES;
  const base = kind === "slime_small" ? "slime" : kind;
  el.style.backgroundImage = `url(assets/sprites/${boss ? "bosses" : "monsters"}/${base}_walk.png)`;
  if (kind === "slime_small") el.classList.add("small");
  if (!seen) el.classList.add("unseen");
  return el;
}

/** 모자 그림 (색 바꾼 모자는 캔버스로 곱하기) */
const hatCache = new Map<string, string>();
export function hatImage(hat: HatId): HTMLImageElement {
  const def = HATS[hat] as { name: string; image: string; tint?: number };
  const img = document.createElement("img");
  img.className = "hat-img";
  img.alt = def.name;
  const src = `assets/sprites/hats/${def.image}.png`;
  if (def.tint === undefined) {
    img.src = src;
    return img;
  }
  const cached = hatCache.get(hat);
  if (cached) {
    img.src = cached;
    return img;
  }
  const base = new Image();
  base.onload = () => {
    const c = document.createElement("canvas");
    c.width = base.width;
    c.height = base.height;
    const g = c.getContext("2d")!;
    g.drawImage(base, 0, 0);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = `#${def.tint!.toString(16).padStart(6, "0")}`;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(base, 0, 0);
    const url = c.toDataURL();
    hatCache.set(hat, url);
    img.src = url;
  };
  base.src = src;
  return img;
}

let onHatChange: ((hat: HatId | "") => void) | undefined;
/** 게임 중이면: 모자를 바꾸면 서버에 알림 */
export function setHatChangeHandler(fn: (hat: HatId | "") => void) {
  onHatChange = fn;
}

/** 21단계: 다른 곳(환생 꾸미기 상점)에서 모자를 바꿨을 때 */
export function notifyHatChange(hat: HatId | "") {
  onHatChange?.(hat);
}

/** 15단계: 도감 / 업적·꾸미기 창 (타이틀·게임 중 모두) */
export function openCollection(tab: "dex" | "achv" = "dex") {
  const modal = $id("collection-modal");
  modal.hidden = false;
  render(tab);
}

function render(tab: "dex" | "achv") {
  const body = $id("collection-body");
  body.innerHTML = "";
  document.querySelectorAll<HTMLButtonElement>("#collection-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  if (tab === "dex") {
    const kinds = Object.keys(MONSTERS).filter((k) => !MONSTERS[k as keyof typeof MONSTERS].structure && !MONSTERS[k as keyof typeof MONSTERS].rival && !MONSTERS[k as keyof typeof MONSTERS].secret);
    $id("collection-sub").textContent = `처음 만난 몬스터·보스가 등록돼요 · ${collection.dex.length}/${kinds.length}`;
    const grid = document.createElement("div");
    grid.className = "dex-grid";
    for (const kind of kinds) {
      const seen = collection.dex.includes(kind);
      const card = document.createElement("div");
      card.className = "dex-card" + (kind in BOSSES ? " boss" : "");
      card.dataset.kind = kind;
      card.append(monsterThumb(kind, seen));
      const name = document.createElement("span");
      name.textContent = seen ? MONSTERS[kind as keyof typeof MONSTERS].name : "???";
      card.append(name);
      grid.append(card);
    }
    body.append(grid);
    return;
  }
  // 업적 + 모자
  $id("collection-sub").textContent = `업적 ${collection.unlockedCount}/${ACHIEVEMENT_IDS.length} · 받은 모자를 눌러 써 보세요`;
  const wear = document.createElement("div");
  wear.className = "hat-row";
  const none = document.createElement("button");
  none.type = "button";
  none.className = "hat-btn" + (collection.hat === "" ? " on" : "");
  none.dataset.hat = "";
  none.textContent = "모자 없음";
  none.addEventListener("click", () => pickHat(""));
  wear.append(none);
  for (const hat of HAT_IDS) {
    const ok = collection.hatUnlocked(hat);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "hat-btn" + (collection.hat === hat ? " on" : "") + (ok ? "" : " locked");
    b.dataset.hat = hat;
    const special = (HATS[hat] as { special?: string }).special;
    b.title = ok ? HATS[hat].name : `🔒 ${HATS[hat].name}${special ? ` (${special})` : ""}`;
    b.disabled = !ok;
    b.append(hatImage(hat));
    b.addEventListener("click", () => pickHat(hat));
    wear.append(b);
  }
  body.append(wear);
  const list = document.createElement("div");
  list.className = "achv-list";
  for (const id of ACHIEVEMENT_IDS) {
    const a = ACHIEVEMENTS[id];
    const done = collection.isUnlocked(id);
    const row = document.createElement("div");
    row.className = "achv" + (done ? " done" : "");
    row.dataset.achv = id;
    const icon = document.createElement("span");
    icon.className = "achv-icon";
    icon.textContent = done ? a.icon : "🔒";
    const text = document.createElement("div");
    text.className = "achv-text";
    const name = document.createElement("b");
    name.textContent = a.name;
    const desc = document.createElement("small");
    const have = Math.min(a.target, collection.stat(a.stat));
    desc.textContent = `${a.description}${done || a.target <= 1 ? "" : ` (${have}/${a.target})`}`;
    text.append(name, desc);
    const reward = document.createElement("span");
    reward.className = "achv-reward";
    reward.title = `보상: ${HATS[a.hat].name}`;
    reward.append(hatImage(a.hat));
    row.append(icon, text, reward);
    list.append(row);
  }
  body.append(list);
}

function pickHat(hat: HatId | "") {
  collection.setHat(hat);
  sfx.click();
  onHatChange?.(hat);
  render("achv");
}

export function setupCollectionPanel() {
  const modal = $id("collection-modal");
  $id("collection-close").addEventListener("click", () => {
    modal.hidden = true;
    sfx.click();
  });
  document.querySelectorAll<HTMLButtonElement>("#collection-tabs button").forEach((b) =>
    b.addEventListener("click", () => {
      sfx.click();
      render(b.dataset.tab === "achv" ? "achv" : "dex");
    }),
  );
  document.querySelectorAll<HTMLElement>("[data-open-collection]").forEach((b) =>
    b.addEventListener("click", () => {
      sfx.click();
      openCollection(b.dataset.openCollection === "achv" ? "achv" : "dex");
    }),
  );
}
