import type { Editor } from "tldraw";

export type Rect = { x: number; y: number; w: number; h: number };

/** The gap between targets and a comment placed under them, room for its arrow. */
export const UNDER_GAP = 40;

/** How far the view may pan to show the card under its targets when the spot beside them is taken (item 273). */
export const SLID_PAN = 120;

const inside = (a: Rect, v: Rect) => a.x >= v.x && a.y >= v.y && a.x + a.w <= v.x + v.w && a.y + a.h <= v.y + v.h;

/** How far the view must pan to show a box (its nearer edges when the box is larger than the view). */
const panTo = (a: Rect, v: Rect) =>
  Math.hypot(Math.max(0, v.x - a.x, a.x + a.w - (v.x + v.w)), Math.max(0, v.y - a.y, a.y + a.h - (v.y + v.h)));

/**
 * Where a comment or a question about some cards goes: right of them while that spot is in the
 * visible board, else under them when that is, else whichever needs the smaller pan (right on a
 * tie; the view then pans to it). On a phone the visible board is narrower than the card, so
 * neither fits and under wins, keeping what is asked about on screen. Both spots come already
 * clear of everything. Without a view (agents, tests) it is always right.
 *
 * `targets` (their top and bottom): when the right spot had to slide down below the targets' middle
 * to be clear, it no longer sits beside them but under whatever stands right of them (a comment on
 * option A of a row lands under option B and reads as about B), so under the targets wins when that
 * is in view or a short pan away (at most SLID_PAN; the view then pans to show it) (item 273).
 */
export function commentSpot(right: Rect, under: Rect, view?: Rect, targets?: { y: number; maxY: number }): Rect {
  if (view && targets && right.y > (targets.y + targets.maxY) / 2 && panTo(under, view) <= SLID_PAN) return under;
  if (!view || inside(right, view)) return right;
  if (inside(under, view)) return under;
  return panTo(under, view) < panTo(right, view) ? under : right;
}

/** The narrowest a card under its targets is made so it fits beside the view's right edge (item 282). */
export const UNDER_MIN_W = 200;

/**
 * How wide the card under the targets is (item 282): its usual `width` when that fits from the
 * targets' left edge to the visible board's right edge, else that room, but never under
 * UNDER_MIN_W. On a phone a full-width card pulled left to fit would reach into the column beside
 * the targets and slide far down past it; one as wide as the room stays under its targets.
 */
export function underWidth(targetsX: number, width: number, view?: Rect) {
  if (!view) return width;
  const room = view.x + view.w - Math.max(view.x, targetsX);
  return Math.round(Math.max(Math.min(width, room), Math.min(width, UNDER_MIN_W)));
}

/** Where the card under the targets starts: at their left edge, pulled left to end inside the view. */
export function underStart(targets: { x: number; maxX: number; maxY: number }, width: number, view?: Rect) {
  const x = view ? Math.max(view.x, Math.min(targets.x, view.x + view.w - width)) : targets.x;
  return { x, y: targets.maxY + UNDER_GAP };
}

/**
 * The visible board's width in page units (as `visibleBoard`), from the zoom and the window alone:
 * reading only the zoom, a value computed from it does not change while the view is panned (item 267).
 */
export function visibleBoardWidth(editor: Editor) {
  const left = document.querySelector(".editor-chrome.left-closed") ? 80 : 310;
  const right = window.innerWidth - (document.querySelector(".editor-chrome.right-closed") ? 24 : 260);
  return Math.max(1, right - left) / editor.getZoomLevel();
}

/** The part of the board the person can see, in page space, clear of the side panels, top bar and zoom bar. */
export function visibleBoard(editor: Editor): Rect {
  const left = document.querySelector(".editor-chrome.left-closed") ? 80 : 310;
  const right = window.innerWidth - (document.querySelector(".editor-chrome.right-closed") ? 24 : 260), top = 104, bottom = window.innerHeight - 90;
  const from = editor.screenToPage({ x: left, y: top }), to = editor.screenToPage({ x: Math.max(left + 1, right), y: Math.max(top + 1, bottom) });
  return { x: from.x, y: from.y, w: to.x - from.x, h: to.y - from.y };
}
