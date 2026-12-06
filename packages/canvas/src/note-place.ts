/**
 * Where an agent's note (`annotate` without x/y) goes, and how wide it is. Pure, so it is
 * tested on fixed layouts (test/note-place.test.ts).
 *
 * Under its target, 60 px down, when that is free (as always). When it is taken, the note goes
 * to the nearest clear spot around the target, sliding out from close beside it. It stays
 * under the target if that is within NOTE_STAY_UNDER of the card and the note there is still
 * nearer its card than anything else; on a crowded grid it no longer runs hundreds of pixels down the page
 * past every row (item 118 (c)). It never covers anything. With `side: "beside"` the same holds
 * to the right of the target (item 140 (a)). A slid note must still read as its target's: nearer
 * to it than to anything else, so it never lands beside another card (item 159 (a)) nor under the
 * next card down (item 208); when no clear spot within reach does, the nearest clear one is taken.
 */
export type Rect = { x: number; y: number; w: number; h: number };

export const NOTE_GAP = 60;
/** The closest a note is put to its target when the usual gap is taken: room for the arrow to show. */
export const NOTE_MIN_GAP = 12;
/** Clear space kept around a placed note, so it never touches another object. */
export const NOTE_AIR = 6;
/** Under the target is kept while it is no further than this from the card. */
export const NOTE_STAY_UNDER = 200;
/** Asked for beside, the note keeps to the right while it is no further than this from the card. */
export const NOTE_STAY_BESIDE = 600;
const FAR = 1200, STEP = 4;

const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const clear = (spot: Rect, others: readonly Rect[]) => {
  const roomy = { x: spot.x - NOTE_AIR, y: spot.y - NOTE_AIR, w: spot.w + 2 * NOTE_AIR, h: spot.h + 2 * NOTE_AIR };
  return !others.some((o) => hits(roomy, o));
};

type Side = "under" | "right" | "above" | "left";
/** The spot `d` px away on one side of the target, lined up with its left/top edge (or right/bottom). */
function at(t: Rect, size: { w: number; h: number }, side: Side, d: number, far: boolean): Rect {
  const { w, h } = size;
  switch (side) {
    case "under": return { x: far ? t.x + t.w - w : t.x, y: t.y + t.h + d, w, h };
    case "above": return { x: far ? t.x + t.w - w : t.x, y: t.y - h - d, w, h };
    case "right": return { x: t.x + t.w + d, y: far ? t.y + t.h - h : t.y, w, h };
    case "left": return { x: t.x - w - d, y: far ? t.y + t.h - h : t.y, w, h };
  }
}

const apart = (a: Rect, b: Rect) =>
  Math.hypot(Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)), Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h)));
/** Whether a note at `spot` reads as the target's: nothing else is nearer to it. */
const belongs = (spot: Rect, t: Rect, others: Rect[]) => others.every((o) => apart(spot, t) < apart(spot, o));

/** The nearest clear distance on one side, or undefined when nothing within FAR is clear (and, with `own`, reads as the target's). */
function nearest(t: Rect, size: { w: number; h: number }, others: Rect[], side: Side, own = false, walls: readonly Rect[] = []) {
  for (let d = NOTE_MIN_GAP; d <= FAR; d += STEP)
    for (const far of [false, true]) {
      const spot = at(t, size, side, d, far);
      if (clear(spot, others) && clear(spot, walls) && (!own || belongs(spot, t, others))) return { spot, d };
    }
  return undefined;
}

/** Which side the note is for: under the target (the default), or beside it (to the right). */
export type NoteSide = "under" | "beside";

/**
 * `walls`: what the note must not cross but which is not another object it could read as belonging
 * to, the person's frames as createBlockers gives them (item 186): a frame holding the target only at
 * its edge, any other frame wholly.
 */
export function notePlace(target: Rect, size: { w: number; h: number }, others: Rect[], side: NoteSide = "under", walls: readonly Rect[] = []): Rect {
  const free = (spot: Rect) => clear(spot, others) && clear(spot, walls);
  const first: Side = side === "beside" ? "right" : "under";
  const usual = at(target, size, first, NOTE_GAP, false);
  if (free(usual)) return usual;
  const stay = side === "beside" ? NOTE_STAY_BESIDE : NOTE_STAY_UNDER;
  // A slid note must read as the target's, under as well as beside: under the next card down it
  // reads as that card's (item 208, which replaces item 118 (c)'s keeping to the column).
  for (const own of [true, false]) {
    const near = nearest(target, size, others, first, own, walls);
    if (near && near.d <= stay) return near.spot;
    let best: { spot: Rect; d: number; side: Side } | undefined = near && { ...near, side: first };
    for (const s of ["under", "right", "above", "left"] as const) {
      if (s === first) continue;
      const found = nearest(target, size, others, s, own, walls);
      if (found && (!best || found.d < best.d)) best = { ...found, side: s };
    }
    if (!best) continue;
    // Moved to another side, a beside note sits at the usual gap there when that is free.
    const usualThere = at(target, size, best.side, NOTE_GAP, false);
    return own && best.side !== first && best.d < NOTE_GAP && free(usualThere) && belongs(usualThere, target, others) ? usualThere : best.spot;
  }
  // Nothing clear within reach on any side: straight down past everything below.
  let y = usual.y;
  while (!free({ ...usual, y })) y += 28;
  return { ...usual, y };
}

/** An agent card's width for a note: narrow for a few words, the usual 420 px for a paragraph. */
export const NOTE_MAX_W = 420;
const NOTE_MIN_W = 200, CHAR_W = 8.5, CARD_PAD = 44;
export function noteWidth(text: string) {
  const longest = Math.max(0, ...text.split("\n").map((line) => [...line].length));
  const w = Math.ceil((longest * CHAR_W + CARD_PAD) / 20) * 20;
  return Math.min(NOTE_MAX_W, Math.max(NOTE_MIN_W, w));
}
