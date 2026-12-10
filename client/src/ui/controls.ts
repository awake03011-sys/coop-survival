import { BuildingKind, Stock } from "../../../shared/src/constants";
import { canAfford } from "../../../shared/src/placement";
import { buildCost } from "../../../shared/src/rebirth";

/**
 * 화면 버튼 (HTML): 건설 모드 토글, 건물 선택 바, 모바일 채집/설치 버튼.
 * 게임 로직은 GameScene 이 콜백으로 처리한다.
 */
export class Controls {
  /** 모바일 액션 버튼을 누르고 있는지 */
  actionHeld = false;

  private buildBtn = document.getElementById("btn-build") as HTMLButtonElement;
  private actionBtn = document.getElementById("btn-action") as HTMLButtonElement;
  private bar = document.getElementById("build-bar")!;
  private kindButtons = Array.from(this.bar.querySelectorAll<HTMLButtonElement>("button[data-kind]"));

  constructor(handlers: {
    onToggleBuild: () => void;
    onSelectKind: (kind: BuildingKind) => void;
    onActionPress: () => void;
  }) {
    document.getElementById("controls")!.hidden = false;
    document.getElementById("help")!.hidden = false;

    this.buildBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      handlers.onToggleBuild();
    });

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

    for (const btn of this.kindButtons) {
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        handlers.onSelectKind(btn.dataset.kind as BuildingKind);
      });
    }
  }

  setBuildMode(on: boolean, selected: BuildingKind) {
    this.bar.hidden = !on;
    this.buildBtn.classList.toggle("active", on);
    this.actionBtn.innerHTML = on ? "🧱<span class=\"label\">설치</span>" : "⚔️";
    this.setSelected(selected);
  }

  setSelected(kind: BuildingKind) {
    for (const btn of this.kindButtons) btn.classList.toggle("selected", btn.dataset.kind === kind);
  }

  private shownDiscount = -1;

  /** 매 프레임: 살 수 있는지 표시 + (건설 할인 레벨이 바뀌었으면) 비용 표시 갱신 */
  updateAffordable(stock: Stock, discountLevel: number) {
    for (const btn of this.kindButtons) {
      const kind = btn.dataset.kind as BuildingKind;
      btn.classList.toggle("unaffordable", !canAfford(kind, stock, discountLevel));
    }
    if (discountLevel === this.shownDiscount) return;
    this.shownDiscount = discountLevel;
    for (const btn of this.kindButtons) {
      const cost = buildCost(btn.dataset.kind as BuildingKind, discountLevel);
      const parts: string[] = [];
      if (cost.wood) parts.push(`🪵 ${cost.wood}`);
      if (cost.stone) parts.push(`🪨 ${cost.stone}`);
      const small = btn.querySelector("small");
      if (small) small.textContent = parts.join(" ") + (discountLevel > 0 ? " 🔨" : "");
    }
  }
}
