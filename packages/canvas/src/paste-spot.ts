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
