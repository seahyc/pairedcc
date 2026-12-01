// Item 216: on a screen too narrow for the side panels, a panel the person opens shows over the
// board instead of beside it (style.css, "Narrow screens"), and Escape closes it, as it would a
// sheet. The widths match the style sheet's breakpoints.

/** At or below this width the right panel (properties, feedback queue) shows over the board. */
export const RIGHT_OVER_BOARD = 800;
/** At or below this width the left panel (layers and pages) shows over the board. */
export const LEFT_OVER_BOARD = 520;

/** Which panel Escape closes at this window width: the one over the board, the right one first. */
export function panelToClose(width: number, open: { right: boolean; left: boolean }): "right" | "left" | null {
  if (open.right && width <= RIGHT_OVER_BOARD) return "right";
  if (open.left && width <= LEFT_OVER_BOARD) return "left";
  return null;
}
