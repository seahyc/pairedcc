// Item 163 (a), (b): an agent's change says where its object went and what it now covers, so the
// agent need not work it out from coordinates or spend a read to check.
import { relation } from "./arrangement";

type Box = { x: number; y: number; w: number; h: number };

/**
 * Where `box` went relative to `ref`, in words ("above", "right of", "under", "left of",
 * "overlapping"). With `name`, the reference is named ("right of the person's selection"); with a
 * name and no reference, the object went into the middle of the person's view.
 */
export function placedWords(box: Box, ref: Box | undefined, name?: string) {
  if (!ref) return "in the person's view";
  const side = relation({ id: "", ...box }, { id: "", ...ref });
  return name ? `${side} ${name}` : side;
}

/**
 * Why an agent's note is not where it asked (item 249 c): `side` is what `annotate` was given
 * (`under` by default; `beside` means right of the target), `placed` the words `placedWords` gave.
 * Undefined when the note is on the side asked for.
 */
export function placedWhy(side: "under" | "beside" | undefined, placed: string) {
  if (side === "beside")
    return placed.startsWith("right of") ? undefined : "the space beside the target (to its right) was not clear, so the note went to the nearest clear side; move your own object out of the way and annotate again, or update the note, if it must be beside";
  return placed.startsWith("under") ? undefined : "the space under the target was taken, so the note went to the nearest clear side where it still reads as the target's";
}

/** The ids of `others` that any of `moved` overlaps (edges touching do not count). */
export function coveredBy(moved: readonly Box[], others: readonly (Box & { id: string })[]) {
  return others.filter((o) => moved.some((m) => m.x < o.x + o.w && o.x < m.x + m.w && m.y < o.y + o.h && o.y < m.y + m.h)).map((o) => o.id);
}

/**
 * Where `create` without x/y put an object (item 173 a), from the rule that chose the spot: beside
 * the person's selection (and on which side), in their view, or below it when it had no clear room.
 */
export function placedFor(place: { spot: Box; at: "beside" | "view" | "below" }, selection: Box | undefined, name = "the person's selection") {
  if (place.at === "beside" && selection) return placedWords(place.spot, selection, name);
  const where = place.at === "below" ? "below the person's view (there was no clear room in it)" : "in the person's view";
  // Fallen back to the view's rule but still right next to what it was meant to go beside (a chart
  // under its dataset, item 187 a): say that first, so the agent need not read the board to find it.
  return selection && apart(place.spot, selection) <= NEXT_TO ? `${placedWords(place.spot, selection, name)}, ${where}` : where;
}

/** How close an object that fell back to the view's rule must be to its reference to be named beside it. */
const NEXT_TO = 120;
const apart = (a: Box, b: Box) =>
  Math.hypot(Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)), Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h)));

/** The longest side a screenshot is drawn at, in pixels (item 173 d): well under a model's 8,000. */
export const SHOT_MAX = 1600;

/** The scale a screenshot of something `w` by `h` is drawn at: its own size, or its longest side at SHOT_MAX. */
export function shotScale(w: number, h: number, max = SHOT_MAX) {
  return Math.min(1, max / Math.max(1, w), max / Math.max(1, h));
}
