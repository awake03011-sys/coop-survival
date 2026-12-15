import { COMMAND_CARD, type CommandContext, type CommandDef } from "../../../shared/src/data/hotkeys";
import { label, onKeysChange } from "../keymap";

/**
 * 38단계: 스타크래프트식 명령 버튼판 (PC 오른쪽 아래 3×5)
 *   지금 고른 것(내 캐릭터 · 건물 · 봇)에 따라 버튼이 바뀜. 버튼마다 단축키 글자를 노란색으로.
 */

/** 이름 속 단축키 글자를 노란색으로 (영어 이름) · 한글 이름이면 옆에 [K] */
export function hotkeyLabelHtml(name: string, key: string): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  if (key.length === 1) {
    const i = name.toUpperCase().indexOf(key.toUpperCase());
    if (i >= 0 && /[A-Za-z]/.test(name[i])) return `${esc(name.slice(0, i))}<b class="hk-l">${esc(name[i])}</b>${esc(name.slice(i + 1))}`;
  }
  return `${esc(name)} <span class="hk-tag">[<b class="hk-l">${esc(key)}</b>]</span>`;
}

const CTX_TITLE: Record<CommandContext, string> = { self: "🙂 내 캐릭터", building: "🏠 건물", bot: "⚙️ 봇" };

export class CommandCard {
  readonly el: HTMLDivElement;
  private title: HTMLDivElement;
  private grid: HTMLDivElement;
  private ctx: CommandContext | "" = "";
  private titleText = "";
  private disabledKey = "";
  private buttons: (HTMLButtonElement | null)[] = [];

  constructor(private onCommand: (id: string) => void) {
    this.el = document.createElement("div");
    this.el.id = "cmd-card";
    this.el.className = "desktop-only";
    this.title = document.createElement("div");
    this.title.className = "cmd-title";
    this.grid = document.createElement("div");
    this.grid.className = "cmd-grid";
    this.el.append(this.title, this.grid);
    // 버튼판을 눌러도 게임 화면(공격·짓기)으로 클릭이 새지 않게
    this.el.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.append(this.el);
    // 키를 바꾸면 버튼 글자도 다시
    this.offKeys = onKeysChange(() => (this.ctx = ""));
  }
  offKeys: () => void;
  destroy() {
    this.offKeys();
    this.el.remove();
  }

  get context() {
    return this.ctx;
  }

  /** 고른 것이 바뀔 때만 버튼을 다시 만듦 · disabled = 지금 못 쓰는 명령 id */
  set(ctx: CommandContext, title: string, disabled: string[] = [], hidden = false) {
    this.el.hidden = hidden;
    if (ctx !== this.ctx) {
      this.ctx = ctx;
      this.el.dataset.ctx = ctx;
      this.grid.textContent = "";
      this.buttons = COMMAND_CARD[ctx].map((c) => this.makeButton(c));
      this.disabledKey = "";
    }
    const t = `${CTX_TITLE[ctx]}${title ? ` · ${title}` : ""}`;
    if (t !== this.titleText) this.title.textContent = this.titleText = t;
    const dk = disabled.join(",");
    if (dk !== this.disabledKey) {
      this.disabledKey = dk;
      COMMAND_CARD[ctx].forEach((c, i) => {
        const b = this.buttons[i];
        if (b && c) b.disabled = disabled.includes(c.id);
      });
    }
  }

  private makeButton(c: CommandDef | null) {
    if (!c) {
      const s = document.createElement("span");
      s.className = "cmd-empty";
      this.grid.append(s);
      return null;
    }
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cmd-btn";
    b.dataset.cmd = c.id;
    // 39단계: 키 설정에서 바꾼 키를 따라감
    const key = label(c.id);
    b.dataset.key = key;
    b.title = `${c.name} (${key})`;
    b.innerHTML = `<span class="cmd-ic">${c.icon}</span><span class="cmd-key">${key}</span><span class="cmd-nm">${hotkeyLabelHtml(c.name, key)}</span>`;
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!b.disabled) this.onCommand(c.id);
    });
    this.grid.append(b);
    return b;
  }
}
