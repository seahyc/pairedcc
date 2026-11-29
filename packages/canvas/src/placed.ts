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

/** The ids of `others` that any of `moved` overlaps (edges touching do not count). */
export function coveredBy(moved: readonly Box[], others: readonly (Box & { id: string })[]) {
  return others.filter((o) => moved.some((m) => m.x < o.x + o.w && o.x < m.x + m.w && m.y < o.y + o.h && o.y < m.y + m.h)).map((o) => o.id);
}
