import { createPlace, type Rect } from "./create-spot";

/**
 * Where a copy the person makes with ⌘D (or Duplicate) goes (item 218): the nearest clear spot
 * beside or under what it copies, by the rule objects made without x/y follow (`createPlace`), so
 * the copy never lands on top of its original or anything else. Pure, so it is tested on fixed
 * layouts (test/duplicate-spot.test.ts).
 *
 * `sel` is the selection's page bounds, `view` the visible page, `around` what is in the way
 * (`createBlockers` of the rest of the page, and the window's controls). A copy stays in the frame
 * its original sits in (`container`), which would clip it outside: a spot is looked for inside the
 * frame where it is in view, then anywhere in the frame, and when the frame has no clear room the
 * copy goes just under its original as before (it is the frame's to grow).
 *
 * Returns the offset to move the copy by, and whether that spot is out of view.
 */
export function duplicateOffset(sel: Rect, view: Rect, around: Rect[], container?: Rect): { x: number; y: number; offView: boolean } {
  // The original is in the way of its own copy.
  const others = [...around, sel];
  const size = { w: sel.w, h: sel.h };
  const inside = (a: Rect, b: Rect) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  const offset = (spot: Rect) => ({ x: Math.round(spot.x - sel.x), y: Math.round(spot.y - sel.y), offView: !inside(spot, view) });
  if (!container) return offset(createPlace(size, { view, selection: sel }, others).spot);
  const seen = intersect(view, container);
  for (const area of seen ? [seen, container] : [container]) {
    const { spot, at } = createPlace(size, { view: area, selection: sel }, others);
    if (at !== "below" && inside(spot, container)) return offset(spot);
  }
  const under = { ...sel, y: sel.y + sel.h + 24 };
  return offset(under);
}

function intersect(a: Rect, b: Rect): Rect | undefined {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : undefined;
}

/**
 * The camera move (page units) that brings `box` into `view`, or none when it is wholly in view
 * already with `margin` to spare. A box out of view is brought to the middle of the view, clear of
 * the window's controls along its edges; a box larger than the view is lined up by its top-left.
 */
export function panToShow(view: Rect, box: Rect, margin = 48): { x: number; y: number } | null {
  const shown = box.x - margin >= view.x && box.y - margin >= view.y && box.x + box.w + margin <= view.x + view.w && box.y + box.h + margin <= view.y + view.h;
  if (shown) return null;
  const axis = (v: number, vl: number, b: number, bl: number) => (bl + 2 * margin > vl ? b - margin - v : b + bl / 2 - (v + vl / 2));
  return { x: Math.round(axis(view.x, view.w, box.x, box.w)), y: Math.round(axis(view.y, view.h, box.y, box.h)) };
}
