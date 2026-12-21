import { useLayoutEffect, useRef } from "react";

export function useDashboardLayout() {
  const gridRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid || typeof ResizeObserver === "undefined") return;
    const slots = Array.from(grid.children) as HTMLElement[];
    const cards = slots.map((slot) => slot.firstElementChild as HTMLElement);
    // Схема рассчитана на шесть Tile в порядке dashboard-page; иначе остаётся обычный Grid.
    if (slots.length !== 6 || cards.some((card) => !card)) return;
    let frame = 0;
    let previousColumns = 0;
    let observedWidth = grid.getBoundingClientRect().width;

    function measure() {
      frame = 0;
      const styles = getComputedStyle(grid!);
      const columns = Number(styles.getPropertyValue("--dashboard-columns"));
      // Сначала применяем базовые ширины нового breakpoint, затем измеряем.
      if (columns !== previousColumns) {
        grid!.removeAttribute("data-measured");
        previousColumns = columns;
      }
      if (columns === 1) {
        grid!.removeAttribute("data-measured");
        return;
      }
      const step = parseFloat(styles.getPropertyValue("--dashboard-row-size"));
      const gap = Math.ceil(
        parseFloat(styles.getPropertyValue("--dashboard-gap")) / step,
      );
      // Читаем естественные размеры всех карточек до записи стилей обёрток.
      const spans = cards.map((card) =>
        Math.max(1, Math.ceil(card.getBoundingClientRect().height / step)),
      );
      const columnOrder = columns === 3 ? [0, 1, 2, 1, 2, 0] : [0, 0, 1, 0, 1, 0];
      const cursors = Array<number>(columns).fill(1);
      const placements = spans.map((span, index) => {
        const column = columnOrder[index];
        const fullWidth = columns === 2 && (index === 0 || index === 5);
        const start = fullWidth ? Math.max(...cursors) : cursors[column];
        const next = start + span + gap;
        if (fullWidth) cursors.fill(next);
        else cursors[column] = next;
        return {
          column: fullWidth ? "1 / -1" : String(column + 1),
          row: `${start} / span ${span}`,
        };
      });
      placements.forEach(({ column, row }, index) => {
        const slot = slots[index];
        if (slot.style.getPropertyValue("--tile-column") !== column)
          slot.style.setProperty("--tile-column", column);
        if (slot.style.getPropertyValue("--tile-row") !== row)
          slot.style.setProperty("--tile-row", row);
      });
      if (!grid!.hasAttribute("data-measured"))
        grid!.setAttribute("data-measured", "");
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    const observer = new ResizeObserver((entries) => {
      const changed = entries.some((entry) => {
        if (entry.target !== grid) return true;
        const width = grid.getBoundingClientRect().width;
        if (width === observedWidth) return false;
        observedWidth = width;
        return true;
      });
      if (changed) schedule();
    });
    // Высота Grid зависит от span: наблюдаем у него только изменение ширины.
    observer.observe(grid);
    cards.forEach((card) => observer.observe(card, { box: "border-box" }));
    window.addEventListener("resize", schedule);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      grid.removeAttribute("data-measured");
      slots.forEach((slot) => {
        slot.style.removeProperty("--tile-column");
        slot.style.removeProperty("--tile-row");
      });
    };
  }, []);

  return gridRef;
}
