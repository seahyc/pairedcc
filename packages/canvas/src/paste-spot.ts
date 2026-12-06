/**
 * Where pasted plain text goes (item 240). tldraw's paste centres the text in the viewport
 * whatever is there, so a sentence pasted on a board with a card in the middle was drawn across
 * that card's words. The text keeps that spot when it covers nothing; otherwise it takes the
 * nearest clear spot in the middle of the visible board, by the rule an agent's `canvas_create`
 * without x/y uses (`createSpot`).
 */
import { createSpot, type Rect } from "./create-spot";

const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export function pasteSpot(pasted: Rect, view: Rect, others: readonly Rect[]): { x: number; y: number } {
  if (!others.some((o) => hits(pasted, o))) return { x: pasted.x, y: pasted.y };
  const spot = createSpot({ w: pasted.w, h: pasted.h }, { view }, [...others]);
  return { x: spot.x, y: spot.y };
}

/**
 * How far to move what one paste made (item 255): a pasted image, or several pasted files, as one
 * block by `pasteSpot`'s rule, so files pasted together keep how they sit beside each other.
 */
export function pasteShift(pasted: readonly Rect[], view: Rect, others: readonly Rect[]): { dx: number; dy: number } {
  if (!pasted.length) return { dx: 0, dy: 0 };
  const x = Math.min(...pasted.map((r) => r.x)), y = Math.min(...pasted.map((r) => r.y));
  const block = { x, y, w: Math.max(...pasted.map((r) => r.x + r.w)) - x, h: Math.max(...pasted.map((r) => r.y + r.h)) - y };
  const spot = pasteSpot(block, view, others);
  return { dx: spot.x - block.x, dy: spot.y - block.y };
}

/**
 * The scale a paste lands at so it fits the visible board with `margin` on every side (item 255):
 * 1 when it fits, never larger. On a phone the visible board is about 450 page units wide at the
 * readable zoom, narrower than an image as it first lands (600), so it could never be seen whole.
 */
export function pasteFit(block: Rect, view: Rect, margin: number): number {
  if (!(block.w > 0) || !(block.h > 0)) return 1;
  return Math.min(1, (view.w - 2 * margin) / block.w, (view.h - 2 * margin) / block.h);
}

/** The narrowest pasted text is made to fit a narrow view (item 291). */
export const PASTE_TEXT_MIN_W = 160;

/**
 * How wide pasted text lands, in page units (item 291): as it came, but no wider than the visible
 * board, never under PASTE_TEXT_MIN_W. On a phone the reading width is wider than the board beside
 * the tool strip, so every line of a pasted note ran past the window's edge.
 */
export function pasteTextWidth(w: number, view: Rect): number {
  return Math.min(w, Math.max(PASTE_TEXT_MIN_W, Math.floor(view.w)));
}
