/**
 * 71단계: 목록 끌어서 순서 바꾸기 (마우스·터치 둘 다 — pointer 이벤트).
 * 손잡이(.drag-h)를 누른 채 위아래로 끌면 줄이 따라 움직이고, 놓으면 done(새 순서 열쇠들).
 * 키보드: 손잡이에 초점을 두고 ↑/↓ 로 한 칸씩.
 */
let active = false;
/** 끄는 중 (다른 곳에서 목록을 새로 그리지 않게) */
export function isDragSorting() {
  return active;
}

export interface DragSortOpts {
  /** 줄 고르기 (열쇠는 data-key) */
  row: string;
  done(keys: string[]): void;
}

export function makeDragSortable(list: HTMLElement, o: DragSortOpts) {
  const rows = () => [...list.querySelectorAll<HTMLElement>(o.row)];
  const keys = () => rows().map((r) => r.dataset.key ?? "");
  const renumber = () => rows().forEach((r, i) => r.querySelector(".drag-n") && (r.querySelector(".drag-n")!.textContent = String(i + 1)));
  list.querySelectorAll<HTMLElement>(`${o.row} .drag-h`).forEach((h) => {
    const row = h.closest<HTMLElement>(o.row)!;
    h.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "ArrowUp") {
        const prev = row.previousElementSibling;
        if (!prev?.matches(o.row)) return;
        list.insertBefore(row, prev);
      } else {
        const next = row.nextElementSibling;
        if (!next?.matches(o.row)) return;
        list.insertBefore(next, row);
      }
      h.focus();
      renumber();
      o.done(keys());
    });
    h.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      active = true;
      const before = keys().join(",");
      row.classList.add("dragging");
      // 줄을 옮기면 포인터 잡기가 풀려서, 창 전체에서 듣는다
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        const x = ev.clientX;
        const y = ev.clientY;
        const others = rows().filter((r) => r !== row);
        // 줄 목록·2칸 격자 둘 다: 손가락이 그 칸보다 위에 있거나, 같은 줄에서 그 칸 가운데보다 왼쪽이면 그 앞에
        const vertical = others.length < 2 || others.every((r, i) => !i || Math.abs(r.getBoundingClientRect().left - others[0].getBoundingClientRect().left) < 4);
        let target: HTMLElement | null = null;
        for (const r of others) {
          const b = r.getBoundingClientRect();
          if (vertical ? y < b.top + b.height / 2 : y < b.top || (y < b.bottom && x < b.left + b.width / 2)) {
            target = r;
            break;
          }
        }
        if (target) {
          if (row.nextElementSibling !== target) list.insertBefore(row, target);
        } else if (list.lastElementChild !== row) list.appendChild(row);
        renumber();
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        row.classList.remove("dragging");
        active = false;
        const now = keys();
        if (now.join(",") !== before) o.done(now);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    });
  });
}
