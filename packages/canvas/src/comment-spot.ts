import type { Editor } from "tldraw";

export type Rect = { x: number; y: number; w: number; h: number };

/** The gap between targets and a comment placed under them, room for its arrow. */
export const UNDER_GAP = 40;

const inside = (a: Rect, v: Rect) => a.x >= v.x && a.y >= v.y && a.x + a.w <= v.x + v.w && a.y + a.h <= v.y + v.h;

/**
 * Where a comment or a question about some cards goes: right of them while that spot is in the
 * visible board, else under them when that is, else right as before (the view then pans to it).
 * Both spots come already clear of everything. Without a view (agents, tests) it is always right.
 */
export function commentSpot(right: Rect, under: Rect, view?: Rect): Rect {
  if (!view || inside(right, view)) return right;
  return inside(under, view) ? under : right;
}

/** Where the card under the targets starts: at their left edge, pulled left to end inside the view. */
export function underStart(targets: { x: number; maxX: number; maxY: number }, width: number, view?: Rect) {
  const x = view ? Math.max(view.x, Math.min(targets.x, view.x + view.w - width)) : targets.x;
  return { x, y: targets.maxY + UNDER_GAP };
}

/** The part of the board the person can see, in page space, clear of the side panels, top bar and zoom bar. */
export function visibleBoard(editor: Editor): Rect {
  const left = document.querySelector(".editor-chrome.left-closed") ? 80 : 310;
  const right = window.innerWidth - (document.querySelector(".editor-chrome.right-closed") ? 24 : 260), top = 104, bottom = window.innerHeight - 90;
  const from = editor.screenToPage({ x: left, y: top }), to = editor.screenToPage({ x: Math.max(left + 1, right), y: Math.max(top + 1, bottom) });
  return { x: from.x, y: from.y, w: to.x - from.x, h: to.y - from.y };
}
