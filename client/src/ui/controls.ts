import { label as keyLabel } from "../keymap";
import {
  BUILDING_CATEGORIES,
  BuildingCategory,
  BuildingKind,
  BUILDING_HELP,
  BUILDINGS,
  buildTimeOf,
  buildingsIn,
  formatStock,
  Stock,
  BUILD_HOTKEYS,
  BUILD_MENUS,
  BuildMenuId,
  hotkeyOf,
  skyBuildMuls,
  classOf,
} from "../../../shared/src/constants";
import { canAfford, lockReason } from "../../../shared/src/placement";
import { resIcon, setRich } from "./resIcons";
import { RESOURCE_TYPE_IDS } from "../../../shared/src/constants";
import { buildCost } from "../../../shared/src/rebirth";
import { buildingStats } from "../../../shared/src/data/buildingStats";

/** 13-A: 재료 아이콘 + 숫자를 크게, 모자란 재료는 빨간색 */
function renderCost(el: Element, cost: Partial<Stock>, stock: Stock) {
  el.textContent = "";
  for (const id of RESOURCE_TYPE_IDS) {
    const n = cost[id] ?? 0;
    if (n <= 0) continue;
    const span = document.createElement("span");
    span.className = "cost-amt" + ((stock[id] ?? 0) < n ? " short" : "");
    span.append(resIcon(id), String(n));
    el.append(span);
  }
}

const $id = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export interface BuildCostInfo {
  stock: Stock;
  discountLevel: number;
  classCostMul: number;
  completed: ReadonlySet<string>;
  /** 18단계: 꾸미기 설치권 (건물 종류 → 개수) */
  tickets?: Record<string, number>;
  /** 61단계: 맵 난이도 (건설 시간 배율) · 직업 건설 속도 */
  difficulty?: string;
  buildSpeedMul?: number;
}

/**
 * 화면 버튼 (HTML): 건설 모드 / 카테고리별 건물 바 / 스킬·먹기·요리 / 모바일 공격 버튼.
 * 건물 바는 shared/src/data/buildings.ts 데이터로 자동 생성된다.
 * 게임 로직은 GameScene 이 콜백으로 처리한다.
 */
export class Controls {
  /** 모바일 액션 버튼을 누르고 있는지 */
  actionHeld = false;
  category: BuildingCategory = "defense";

  private buildBtn = $id<HTMLButtonElement>("btn-build");
  private actionBtn = $id<HTMLButtonElement>("btn-action");
  /** 21단계: 대시 버튼 (폰·아이패드) */
  private dashBtn = $id<HTMLButtonElement>("btn-dash");
  private lastDashKey = "";
  private skillBtn = $id<HTMLButtonElement>("btn-skill");
  /** 36단계: 두 번째 스킬 (전사 가시 함성, 64단계부터 E) */
  private skill2Btn = $id<HTMLButtonElement>("btn-skill2");
  /** 61단계: 궁극기 (R · 폰은 큰 버튼 + 쿨타임 동그라미) */
  private ultBtn = $id<HTMLButtonElement>("btn-ult");
  private eatBtn = $id<HTMLButtonElement>("btn-eat");
  private cookBtn = $id<HTMLButtonElement>("btn-cook");
  private giveBtn = $id<HTMLButtonElement>("btn-give");
  private tameBtn = $id<HTMLButtonElement>("btn-tame");
  private forgeBtn = $id<HTMLButtonElement>("btn-forge");
  private altarBtn = $id<HTMLButtonElement>("btn-altar");
  private warpBtn = $id<HTMLButtonElement>("btn-warp");
  private shopBtn = $id<HTMLButtonElement>("btn-shop");
  private bagBtn = $id<HTMLButtonElement>("btn-bag");
  /** 20단계: 상호작용(64단계부터 G) · 메뉴(Tab) 버튼 */
  private interactBtn = $id<HTMLButtonElement>("btn-interact");
  private menuBtn = $id<HTMLButtonElement>("btn-menu");
  /** 18단계: 모험 모드 (상점처럼 모험 전용 건물이 건설 바에 보임) */
  private adventure = false;
  private lastAltarKey = "";
  private lastForgeKey = "";
  private bar = $id("build-bar");
  private tabs = $id("build-tabs");
  private items = $id("build-items");
  private info = $id("build-info");
  private itemButtons = new Map<BuildingKind, HTMLButtonElement>();
  private selected: BuildingKind = "wood_wall";
  private lastCostKey = "";
  private lastInfo?: BuildCostInfo;
  private tipEl?: HTMLDivElement;
  private tipTimer = 0;
  private tipHide = 0;

  constructor(
    private handlers: {
      onToggleBuild: () => void;
      onSelectKind: (kind: BuildingKind, fromHotkey?: boolean) => void;
      onActionPress: () => void;
      onSkill: () => void;
      onSkill2: () => void;
      onUlt: () => void;
      onEat: () => void;
      onCook: () => void;
      onGive: () => void;
      onTame: () => void;
      onForge: () => void;
      onAltar: () => void;
      onWarp: () => void;
      onShop: () => void;
      onBag: () => void;
      onInteract: () => void;
      onMenu: () => void;
      onDash: () => void;
    },
  ) {
    $id("controls").hidden = false;
    $id("help").hidden = false;

    press(this.buildBtn, handlers.onToggleBuild);
    press(this.skillBtn, handlers.onSkill);
    press(this.skill2Btn, handlers.onSkill2);
    press(this.ultBtn, handlers.onUlt);
    press(this.eatBtn, handlers.onEat);
    press(this.cookBtn, handlers.onCook);
    press(this.giveBtn, handlers.onGive);
    press(this.tameBtn, handlers.onTame);
    press(this.forgeBtn, handlers.onForge);
    press(this.altarBtn, handlers.onAltar);
    press(this.warpBtn, handlers.onWarp);
    press(this.shopBtn, handlers.onShop);
    press(this.bagBtn, handlers.onBag);
    press(this.interactBtn, handlers.onInteract);
    press(this.menuBtn, handlers.onMenu);
    press(this.dashBtn, handlers.onDash);

    this.actionBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.actionHeld = true;
      this.actionBtn.classList.add("pressed");
      handlers.onActionPress();
    });
    const release = () => {
      this.actionHeld = false;
      this.actionBtn.classList.remove("pressed");
    };
    this.actionBtn.addEventListener("pointerup", release);
    this.actionBtn.addEventListener("pointercancel", release);
    this.actionBtn.addEventListener("pointerleave", release);

    for (const cat of BUILDING_CATEGORIES) {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.dataset.cat = cat.id;
      tab.textContent = `${cat.icon} ${cat.name}`;
      press(tab, () => this.setCategory(cat.id, true));
      this.tabs.append(tab);
    }
    this.renderItems();
  }

  /** 지금 카테고리의 건물들 (숫자키 1~N 순서) */
  get kindsInCategory(): BuildingKind[] {
    return buildingsIn(this.category, this.adventure, this.cls, this.sky);
  }

  setCategory(cat: BuildingCategory, selectFirst = false) {
    if (this.category !== cat) {
      this.category = cat;
      this.renderItems();
    }
    if (selectFirst) this.handlers.onSelectKind(this.kindsInCategory[0]);
  }

  /** Tab 키: 다음 카테고리 */
  nextCategory() {
    const i = BUILDING_CATEGORIES.findIndex((c) => c.id === this.category);
    this.setCategory(BUILDING_CATEGORIES[(i + 1) % BUILDING_CATEGORIES.length].id, true);
  }

  setBuildMode(on: boolean, selected: BuildingKind) {
    this.bar.hidden = !on;
    // 40단계: 낮은 폰 화면에서 건설 바 자리를 만들 때 씀 (style.css)
    document.body.classList.toggle("build-open", on);
    if (!on) this.closeHotkeyMenu();
    if (!on) this.hideTip();
    this.buildBtn.classList.toggle("active", on);
    this.buildOn = on;
    this.actionBtn.innerHTML = on ? "🧱<span class=\"label\">설치</span>" : this.noAttack ? "🖌️" : "⚔️";
    this.setSelected(selected);
  }

  setSelected(kind: BuildingKind) {
    this.selected = kind;
    if (BUILDINGS[kind].category !== this.category) this.setCategory(BUILDINGS[kind].category);
    for (const [k, btn] of this.itemButtons) btn.classList.toggle("selected", k === kind);
    this.lastCostKey = ""; // 설명 갱신
  }

  /** 매 프레임: 비용/잠금 표시 (바뀐 게 있을 때만 DOM 수정) */
  updateBuildInfo(info: BuildCostInfo) {
    this.lastInfo = info;
    const { stock, discountLevel, classCostMul, completed } = info;
    const tickets = info.tickets ?? {};
    const key = [this.category, this.selected, discountLevel, classCostMul, [...completed].sort().join(","), Object.values(stock).join(","), JSON.stringify(tickets)].join("|");
    if (key === this.lastCostKey) return;
    this.lastCostKey = key;

    for (const [kind, btn] of this.itemButtons) {
      const locked = !!lockReason(kind, completed);
      const free = tickets[kind] ?? 0;
      btn.classList.toggle("locked", locked);
      btn.classList.toggle("unaffordable", !locked && free <= 0 && !canAfford(kind, stock, discountLevel, this.kindMul(kind, classCostMul)));
      btn.classList.toggle("free", free > 0);
      const small = btn.querySelector("small")!;
      if (locked) small.textContent = "🔒";
      else if (free > 0) small.textContent = `🎟️ 공짜 ×${free}`;
      else renderCost(small, buildCost(kind, discountLevel, this.kindMul(kind, classCostMul)), stock);
    }
    tabsMarkSelected(this.tabs, this.category);

    const def = BUILDINGS[this.selected];
    const lock = lockReason(this.selected, completed);
    this.info.textContent = "";
    const head = document.createElement("span");
    head.className = "info-text";
    const secs = buildTimeOf(this.selected, info.difficulty) / Math.max(0.1, info.buildSpeedMul ?? 1);
    head.textContent = `${def.icon} ${def.name} · ${def.description} · ⏱ ${secs < 10 ? secs.toFixed(1).replace(/\.0$/, "") : Math.round(secs)}초 · `;
    this.info.append(head);
    if (lock) this.info.append(`🔒 ${lock}`);
    else if ((tickets[this.selected] ?? 0) > 0) this.info.append(`🎟️ 꾸미기 설치권으로 공짜 (${tickets[this.selected]}장)`);
    else {
      const costEl = document.createElement("span");
      costEl.className = "info-cost";
      renderCost(costEl, buildCost(this.selected, discountLevel, this.kindMul(this.selected, classCostMul)), stock);
      this.info.append(costEl);
    }
    this.info.classList.toggle("locked", !!lock);
  }

  /** 20단계: 상호작용 버튼 — 할 수 있는 게 있으면 그 아이콘과 이름, 없으면 흐린 ✋ */
  setInteract(icon: string | null, label: string) {
    this.interactBtn.classList.toggle("idle", !icon);
    // 64단계: 상호작용 키 글자도 키 설정을 따라감 (기본 G)
    const ik = this.interactBtn.querySelector(".key");
    if (ik && ik.textContent !== keyLabel("interact")) ik.textContent = keyLabel("interact");
    this.interactBtn.querySelector(".icon")!.textContent = icon ?? "✋";
    this.interactBtn.querySelector("small")!.textContent = icon ? label.replace(/ \(.*\)$/, "") : "살펴보기";
    this.interactBtn.title = icon ? `${label} (${keyLabel("interact")})` : `가까이 가면 할 수 있는 게 나와요 (${keyLabel("interact")})`;
  }

  /**
   * 61단계: 스킬 칸 버튼 (1 = Q · 2 = E · 3 = R 궁극기 — 64단계) — 아이콘 · 키 · 남은 쿨타임 동그라미 (없는 칸이면 숨김).
   * text 가 있으면 숫자 대신 그 글 (밤에 이미 썼으면 "🌙" · 다 썼으면 "✖") · on: 지금 켜져 있음 · gauge: 쿨타임 대신 게이지 (0~1)
   */
  setSkillSlot(slot: 1 | 2 | 3, s: SkillSlotView | null) {
    const b = slot === 1 ? this.skillBtn : slot === 2 ? this.skill2Btn : this.ultBtn;
    if (!s) {
      if (!b.hidden) b.hidden = true;
      return;
    }
    if (b.hidden) b.hidden = false;
    if (b.dataset.icon !== s.icon || b.dataset.key !== s.key || b.dataset.name !== s.name || (b.dataset.tip ?? "") !== (s.tip ?? "")) {
      b.dataset.tip = s.tip ?? "";
      b.dataset.icon = s.icon;
      b.dataset.key = s.key;
      b.dataset.name = s.name;
      b.querySelector(".icon")!.textContent = s.icon;
      b.querySelector(".key")!.textContent = s.key;
      b.title = `${s.name} (${s.key})${s.tip ? `\n${s.tip}` : ""}`;
    }
    const ratio = s.gauge !== undefined ? 1 - Math.max(0, Math.min(1, s.gauge)) : s.text ? 1 : s.total > 0 ? Math.max(0, Math.min(1, s.left / s.total)) : 0;
    b.style.setProperty("--cd", String(ratio));
    b.classList.toggle("cooling", ratio > 0);
    b.classList.toggle("on", !!s.on);
    const sec = b.querySelector(".cd-text")!;
    const sLeft = Math.ceil(s.left / 1000);
    const t = s.text ?? (s.gauge !== undefined ? (ratio > 0 ? `${Math.floor(s.gauge * 100)}%` : "") : ratio > 0 ? (sLeft >= 60 ? `${Math.floor(sLeft / 60)}:${String(sLeft % 60).padStart(2, "0")}` : String(sLeft)) : "");
    if (sec.textContent !== t) sec.textContent = t;
  }

  /** 13-A: 가까이에 동료가 있고 회복식이 있으면 "건네주기" 버튼 */
  /** 15단계: 약해진 밤 손님이 가까이 있으면 🐾 길들이기 버튼 */
  setTame(show: boolean) {
    this.tameBtn.hidden = !show;
  }

  setGive(show: boolean, name = "") {
    this.giveBtn.hidden = !show;
    this.giveBtn.title = name ? `${name}님에게 회복식 건네주기 (H)` : "회복식 건네주기 (H)";
  }

  setMeals(count: number, canCook: boolean) {
    const b = this.eatBtn.querySelector("b")!;
    if (b.textContent !== String(count)) b.textContent = String(count);
    this.eatBtn.classList.toggle("empty", count <= 0);
    this.cookBtn.hidden = !canCook;
  }

  /** 대장간 근처: 강화 버튼 (label: 다음 단계 비용, null 이면 숨김) */
  setForge(label: string | null, title: string, affordable: boolean) {
    const key = `${label}|${title}|${affordable}`;
    if (key === this.lastForgeKey) return;
    this.lastForgeKey = key;
    this.forgeBtn.hidden = label === null;
    setRich(this.forgeBtn.querySelector("small")!, label ?? "");
    this.forgeBtn.title = title;
    this.forgeBtn.classList.toggle("unaffordable", !affordable);
  }

  /** 42단계: 내 직업 — 직업 전용 건물(그림 복권 이젤) · 숨은 화가는 공격 버튼 대신 붓 (휘두르는 시늉 · 채집) */
  private cls = "";
  private noAttack = false;
  private buildOn = false;
  setClass(cls: string, noAttack: boolean) {
    if (cls === this.cls && noAttack === this.noAttack) return;
    this.cls = cls;
    this.noAttack = noAttack;
    if (!this.buildOn) this.actionBtn.innerHTML = noAttack ? "🖌️" : "⚔️";
    this.actionBtn.title = noAttack ? "붓 휘두르기 (공격은 못 해요 · 나무·돌은 캐요)" : "";
    this.renderItems();
  }

  /** 60단계: 하늘에 용이 나와 있음 — 별 사냥 노포가 짓기 목록에 생김 */
  private sky = false;
  setSky(on: boolean) {
    if (on === this.sky) return;
    this.sky = on;
    this.lastCostKey = "";
    if (!on && BUILDINGS[this.selected]?.skyOnly) this.selected = this.kindsInCategoryAll()[0] ?? this.selected;
    this.renderItems();
    if (this.hotkeyMenu) this.openHotkeyMenu(this.hotkeyMenu);
  }
  private kindsInCategoryAll(): BuildingKind[] {
    return buildingsIn(this.category, this.adventure, this.cls, this.sky);
  }
  /** 60단계: 건물마다 값 배율 (별 사냥 노포 = 건설가 반값 · 다른 직업 할인 없음) */
  private kindMul(kind: BuildingKind, classCostMul: number): number {
    return skyBuildMuls(kind, this.cls || "warrior", classOf(this.cls).buildCostMul, 1, classCostMul, 1).cost;
  }

  /** 18단계: 모험 모드 — 상점 건물 · 가방 버튼 */
  setAdventure(on: boolean) {
    this.adventure = on;
    this.bagBtn.hidden = !on;
    this.renderItems();
  }

  /** 18단계: 완성된 상점 근처에서만 🏪 버튼 */
  setShop(show: boolean) {
    if (this.shopBtn.hidden === !show) return;
    this.shopBtn.hidden = !show;
  }

  /** 18단계: 가방 버튼에 물건 개수 */
  setBagCount(n: number) {
    const b = this.bagBtn.querySelector("b")!;
    const t = n > 0 ? String(n) : "";
    if (b.textContent !== t) b.textContent = t;
  }

  /** 제단 근처: 끝판왕 소환 버튼 (label: "핵 n/4", null 이면 숨김) */
  /** 17단계: 켜진 순간이동 돌 근처에서만 */
  setWarp(show: boolean) {
    if (this.warpBtn.hidden === !show) return;
    this.warpBtn.hidden = !show;
  }

  setAltar(label: string | null, ready: boolean) {
    const key = `${label}|${ready}`;
    if (key === this.lastAltarKey) return;
    this.lastAltarKey = key;
    this.altarBtn.hidden = label === null;
    this.altarBtn.querySelector("small")!.textContent = label ? `핵 ${label}` : "";
    this.altarBtn.title = ready ? "끝판왕 소환 (G)" : `수호자의 핵 ${label} — 4개를 모으면 끝판왕 소환 (G)`;
    this.altarBtn.classList.toggle("unaffordable", !ready);
    this.altarBtn.classList.toggle("ready", ready);
  }

  /** 17단계: 건물 설명 툴팁. PC = 마우스 올리면, 터치 = 길게 누르면 */
  private attachTip(btn: HTMLElement, kind: BuildingKind) {
    btn.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      this.tipAt = null;
      this.showTip(kind, btn);
    });
    btn.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") this.hideTip();
      window.clearTimeout(this.tipTimer);
    });
    btn.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      window.clearTimeout(this.tipTimer);
      this.tipTimer = window.setTimeout(() => {
        this.showTip(kind, btn);
        window.clearTimeout(this.tipHide);
        this.tipHide = window.setTimeout(() => this.hideTip(), 4000);
      }, TIP_LONG_PRESS_MS);
    });
    const cancel = () => window.clearTimeout(this.tipTimer);
    btn.addEventListener("pointerup", cancel);
    btn.addEventListener("pointercancel", cancel);
  }

  /** 68단계: 짓기 미리보기 — 커서 옆에 같은 설명 (멈춰 있을 때) */
  showTipAt(kind: BuildingKind, x: number, y: number) {
    if (this.tipAt === kind && this.tipEl && !this.tipEl.hidden) return; // 매 프레임 불러도 한 번만 그림
    this.tipAt = kind;
    this.showTip(kind, { getBoundingClientRect: () => new DOMRect(x - 1, y - 24, 2, 2) } as unknown as HTMLElement);
  }
  /** 68단계: 운영자 시험 — 화면 가운데에 ms 동안 */
  showTipFor(kind: BuildingKind, ms: number) {
    if (!BUILDINGS[kind]) return;
    this.tipAt = null;
    this.showTip(kind, { getBoundingClientRect: () => new DOMRect(window.innerWidth / 2, window.innerHeight * 0.6, 0, 0) } as unknown as HTMLElement);
    window.clearTimeout(this.tipHide);
    this.tipHide = window.setTimeout(() => this.hideTip(), ms);
  }
  hideTipAt() {
    if (!this.tipAt) return;
    this.tipAt = null;
    this.hideTip();
  }
  private tipAt: BuildingKind | null = null;

  private showTip(kind: BuildingKind, anchor: HTMLElement) {
    let tip = this.tipEl;
    if (!tip) {
      tip = this.tipEl = document.createElement("div");
      tip.id = "build-tip";
      document.body.append(tip);
    }
    const def = BUILDINGS[kind];
    tip.textContent = "";
    const title = document.createElement("b");
    title.textContent = `${def.icon} ${def.name}`;
    const help = document.createElement("div");
    help.className = "tip-help";
    help.textContent = BUILDING_HELP[kind];
    tip.append(title, help);
    const info = this.lastInfo;
    // 68단계: 체력 · 공격력 · 공격 속도 · 사거리 · 효과 · 건설 시간 (shared 데이터에서 자동)
    const stats = document.createElement("dl");
    stats.className = "tip-stats";
    for (const r of buildingStats(kind, info?.difficulty)) {
      const dt = document.createElement("dt");
      dt.textContent = r.label;
      const dd = document.createElement("dd");
      dd.dataset.stat = r.key;
      // 건설 시간은 직업 건설 속도까지 (실제로 걸리는 시간)
      dd.textContent = r.key === "time" ? `${(Math.round((buildTimeOf(kind, info?.difficulty) / Math.max(0.1, info?.buildSpeedMul ?? 1)) * 10) / 10).toLocaleString()}초` : r.value;
      stats.append(dt, dd);
    }
    tip.append(stats);
    const costRow = document.createElement("div");
    costRow.className = "tip-row";
    costRow.append("비용: ");
    const costEl = document.createElement("span");
    renderCost(costEl, buildCost(kind, info?.discountLevel ?? 0, this.kindMul(kind, info?.classCostMul ?? 1)), info?.stock ?? ({} as Stock));
    costRow.append(costEl);
    tip.append(costRow);
    const lock = info ? lockReason(kind, info.completed) : null;
    const unlock = document.createElement("div");
    unlock.className = "tip-row" + (lock ? " tip-lock" : "");
    unlock.textContent = lock ? `해금 조건: ${lock}` : def.requires?.length ? "해금 조건: 충족했어요" : "해금 조건: 없음 (처음부터 지을 수 있어요)";
    tip.append(unlock);
    tip.hidden = false;
    const r = anchor.getBoundingClientRect();
    const w = Math.min(260, window.innerWidth - 12);
    tip.style.width = `${w}px`;
    const left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2));
    tip.style.left = `${left}px`;
    tip.style.top = "";
    tip.style.bottom = `${window.innerHeight - r.top + 8}px`;
    // 68단계: 수치가 늘어 위쪽 버튼(B·V·N 메뉴)에선 화면 위로 넘칠 수 있음 → 버튼 아래로
    const h = tip.getBoundingClientRect().height;
    if (r.top - 8 - h < 6) {
      tip.style.bottom = "";
      tip.style.top = `${Math.max(6, Math.min(window.innerHeight - h - 6, r.bottom + 8))}px`;
    }
  }

  private hideTip() {
    window.clearTimeout(this.tipHide);
    if (this.tipEl) this.tipEl.hidden = true;
  }

  /** 21단계: 대시 충전 점 */
  setDash(charges: number, max: number) {
    const key = `${charges}/${max}`;
    if (key === this.lastDashKey) return;
    this.lastDashKey = key;
    const dots = this.dashBtn.querySelector(".dash-dots")!;
    dots.innerHTML = Array.from({ length: max }, (_, i) => `<i class="${i < charges ? "on" : ""}"></i>`).join("");
    this.dashBtn.classList.toggle("empty", charges <= 0);
  }

  // ───────── 33단계: B / V (37단계: + N) 건설 단축키 메뉴 (PC) ─────────
  private hkMenu = $id("hk-menu");
  hotkeyMenu: BuildMenuId | null = null;

  openHotkeyMenu(menu: BuildMenuId) {
    this.hotkeyMenu = menu;
    const m = BUILD_MENUS.find((x) => x.id === menu)!;
    const el = this.hkMenu;
    el.textContent = "";
    const head = document.createElement("div");
    head.className = "hk-head";
    head.textContent = `${m.icon} ${m.name} (${keyLabel(m.action)})`;
    // 37단계: 다른 메뉴 둘 (B · V · N) · WASD 로 계속 움직일 수 있음
    const others = BUILD_MENUS.filter((x) => x.id !== menu).map((x) => `${keyLabel(x.action)} ${x.name}`).join(" · ");
    const sub = document.createElement("small");
    sub.textContent = ` 글자 키로 고르기 · ${others} · WASD 이동 · Shift 누른 채 놓으면 계속 짓기 · Esc 닫기`;
    head.append(sub);
    el.append(head);
    const grid = document.createElement("div");
    grid.className = "hk-grid";
    const completed = this.lastInfo?.completed ?? new Set<string>();
    for (const [key, kind] of BUILD_HOTKEYS[menu]) {
      const def = BUILDINGS[kind];
      if (def.adventureOnly && !this.adventure) continue;
      if (def.classOnly && def.classOnly !== this.cls) continue; // 54단계: 직업 전용 건물은 그 직업에게만
      if (def.skyOnly && !this.sky) continue; // 60단계: 용이 나와 있을 때만
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.kind = kind;
      b.dataset.key = key;
      b.className = lockReason(kind, completed) ? "locked" : "";
      b.innerHTML = `<kbd></kbd><span class="b-icon"></span><span class="b-name"></span>`;
      b.querySelector("kbd")!.textContent = key;
      b.querySelector(".b-icon")!.textContent = def.icon;
      b.querySelector(".b-name")!.textContent = def.name;
      press(b, () => this.handlers.onSelectKind(kind, true));
      this.attachTip(b, kind); // 68단계: B·V·N 메뉴에서도 커서를 올리면 수치 설명
      grid.append(b);
    }
    el.append(grid);
    el.hidden = false;
  }

  closeHotkeyMenu() {
    if (this.hotkeyMenu) this.hideTip();
    this.hotkeyMenu = null;
    this.hkMenu.hidden = true;
  }

  private renderItems() {
    this.items.innerHTML = "";
    this.itemButtons.clear();
    this.kindsInCategory.forEach((kind, i) => {
      const def = BUILDINGS[kind];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.kind = kind;
      btn.innerHTML = `<span class="key">${i + 1}</span><span class="b-icon">${def.icon}</span><span class="b-name"></span><small></small>`;
      btn.querySelector(".b-name")!.textContent = def.name;
      // 33단계: 건설 단축키 글자 (B·L = B 메뉴에서 L)
      const hk = hotkeyOf(kind);
      if (hk) {
        const tag = document.createElement("span");
        tag.className = "hk";
        tag.innerHTML = `${keyLabel(BUILD_MENUS.find((x) => x.id === hk.menu)!.action)}·<b class="hk-l">${hk.key}</b>`;
        btn.append(tag);
      }
      press(btn, () => this.handlers.onSelectKind(kind));
      this.attachTip(btn, kind);
      this.items.append(btn);
      this.itemButtons.set(kind, btn);
    });
    for (const [k, btn] of this.itemButtons) btn.classList.toggle("selected", k === this.selected);
    this.lastCostKey = "";
  }
}

const TIP_LONG_PRESS_MS = 450;

function tabsMarkSelected(tabs: HTMLElement, cat: string) {
  for (const t of Array.from(tabs.children) as HTMLElement[]) t.classList.toggle("selected", t.dataset.cat === cat);
}

function press(el: HTMLElement, cb: () => void) {
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    cb();
  });
}

/** 61단계: 스킬 칸 하나의 지금 모습 */
export interface SkillSlotView {
  icon: string;
  name: string;
  key: string;
  /** 남은 쿨타임 · 전체 (ms) */
  left: number;
  total: number;
  text?: string;
  on?: boolean;
  /** 쿨타임 대신 게이지 (0~1, 1 = 가득 · 채집가 풍요의 손) */
  gauge?: number;
  /** 64단계: 설명 + 숫자 (버튼에 마우스를 올리면) */
  tip?: string;
}
