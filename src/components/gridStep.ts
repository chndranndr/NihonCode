/** Keys a roving cell grid answers to. */
export const GRID_KEYS = new Set([
  "ArrowRight",
  "ArrowLeft",
  "ArrowDown",
  "ArrowUp",
  "Home",
  "End",
]);

/**
 * Arrow-key target in a wrapped grid of `count` cells. `columns` is read from
 * the rendered layout, so Up/Down follow whatever width the grid has at the
 * current breakpoint. Moves clamp at the edges instead of wrapping.
 */
export function gridStep(key: string, index: number, count: number, columns: number): number {
  const last = count - 1;
  const cols = Math.max(1, columns);
  switch (key) {
    case "ArrowRight":
      return Math.min(last, index + 1);
    case "ArrowLeft":
      return Math.max(0, index - 1);
    case "ArrowDown":
      return Math.min(last, index + cols);
    case "ArrowUp":
      return index - cols >= 0 ? index - cols : index;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return index;
  }
}
