/**
 * Where a double-click (or double-tap) on the empty board writes a new card (item 234), and where
 * C pins a comment on empty board (item 236): at the
 * tap, less a small offset so the pointer lands inside the card's first line, as always, unless
 * that covers something. Then the nearest spot that covers nothing, keeping a little air, so a tap
 * just under a card or a little left of one writes beside it rather than over its words.
 */
import type { Editor } from "tldraw";
import { createBlockers } from "./create-spot";

export type Rect = { x: number; y: number; w: number; h: number };

/** The tap point's place inside a new card: 24 px in from its left, 28 px down from its top. */
export const WRITE_OFFSET = { x: 24, y: 28 };
/** Clear space kept between the new card and what it moved off. */
export const WRITE_AIR = 8;
const STEP = 4;
/** How far, in page units, the spot may move from the tap before giving up and keeping it. */
const REACH = 600;

const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** `offset`: where the point sits inside the new card (a comment pinned with C uses 12, 12). */
export function writeSpot(point: { x: number; y: number }, size: { w: number; h: number }, others: readonly Rect[], offset = WRITE_OFFSET): { x: number; y: number } {
  const start = { x: point.x - offset.x, y: point.y - offset.y };
  const roomy = (x: number, y: number) => ({ x: x - WRITE_AIR, y: y - WRITE_AIR, w: size.w + 2 * WRITE_AIR, h: size.h + 2 * WRITE_AIR });
  // Only what lies within reach can be in the way.
  const area = { x: start.x - REACH - WRITE_AIR, y: start.y - REACH - WRITE_AIR, w: size.w + 2 * (REACH + WRITE_AIR), h: size.h + 2 * (REACH + WRITE_AIR) };
  const near = others.filter((o) => hits(o, area));
  const free = (x: number, y: number) => !near.some((o) => hits(roomy(x, y), o));
  // At the tap, the card covers nothing: exactly where it always went (no air asked for here, so a
  // tap in open space is never moved).
  if (!near.some((o) => hits({ ...start, ...size }, o))) return start;
  // Candidate spots: the edges that clear each nearby object, along each axis, from the tap.
  const xs = new Set([start.x]), ys = new Set([start.y]);
  for (const o of near) {
    xs.add(o.x + o.w + WRITE_AIR);
    xs.add(o.x - size.w - WRITE_AIR);
    ys.add(o.y + o.h + WRITE_AIR);
    ys.add(o.y - size.h - WRITE_AIR);
  }
  let best: { x: number; y: number } | undefined, bestD = Infinity;
  for (const x of xs)
    for (const y of ys) {
      // Prefer moving down or right, the way writing continues, over up or left.
      const d = Math.hypot(x - start.x, y - start.y) * (y < start.y || x < start.x ? 1.25 : 1);
      if (d >= bestD || Math.abs(x - start.x) > REACH || Math.abs(y - start.y) > REACH) continue;
      if (free(x, y)) {
        best = { x, y };
        bestD = d;
      }
    }
  if (best) return best;
  // Nothing within reach from the edges: step straight down until clear.
  for (let y = start.y; y <= start.y + REACH; y += STEP) if (free(start.x, y)) return { x: start.x, y };
  return start;
}

/**
 * What is in the way of a card written at `point` on the open page: everything shown there, by
 * `createBlockers`'s rule (arrows never; a frame the point is inside, only at its edges). What a
 * fold has put out of view is not in the way.
 */
export function writeBlockers(editor: Editor, point: { x: number; y: number }): Rect[] {
  const shapes = editor.getCurrentPageShapes().flatMap((s) => {
    const b = editor.isShapeHidden(s) ? undefined : editor.getShapePageBounds(s);
    return b ? [{ type: s.type, bounds: { x: b.x, y: b.y, w: b.w, h: b.h } }] : [];
  });
  // A folded line is in the way like a card (item 268).
  return [...createBlockers(shapes, "card", point), ...foldLineBoxes(editor).values()];
}

/**
 * What a card written on the board keeps clear of (item 268): each shape shown, and each folded
 * line, which is drawn over the board in place of the thread it folded. What a fold hid is not
 * in the way: the line stands for it.
 */
export function shownBoxes(shapes: readonly { box: Rect; hidden: boolean }[], foldLines: readonly Rect[]): Rect[] {
  return [...shapes.filter((s) => !s.hidden).map((s) => s.box), ...foldLines];
}

/**
 * What a card written with N then Enter goes under (item 268): the card last selected while it is
 * shown; once a fold has hid it, the folded line standing for its thread; otherwise nothing.
 */
export function writeAnchor(last: { box: Rect; hidden: boolean; line?: Rect } | undefined): Rect | undefined {
  if (!last) return undefined;
  return last.hidden ? last.line : last.box;
}

/** Each folded line on the open page, in page units, by the ask it folds (as drawn by the ask layer). */
export function foldLineBoxes(editor: Editor): Map<string, Rect> {
  const lines = new Map<string, Rect>();
  if (typeof document === "undefined") return lines;
  for (const el of document.querySelectorAll<HTMLElement>("[data-fold-line]")) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const a = editor.screenToPage({ x: r.left, y: r.top }), z = editor.screenToPage({ x: r.right, y: r.bottom });
    lines.set(el.dataset.foldLine ?? "", { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y });
  }
  return lines;
}
