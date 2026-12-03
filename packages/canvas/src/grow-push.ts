// Item 229: a card that grows while the person writes in it never slides under the card below.
// What the grown card newly covers is pushed down by exactly the growth, which keeps the gap the
// person left between them, and the column below comes along wherever a pushed card would reach
// it. Nothing beside or above moves, and nothing it already overlapped before it grew.
import type { Editor, TLShape, TLShapeId } from "tldraw";
import { followers } from "./follow";

export type Box = { x: number; y: number; w: number; h: number };
export type Item = Box & { id: string };

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * How far down to push each of `others` when a box grows from `before` to `after` (same top and
 * width, taller). Every push is the same: the growth.
 */
export function pushesFor(before: Box, after: Box, others: readonly Item[]): Map<string, number> {
  return pushesFrom([[before, after]], after.y + after.h - (before.y + before.h), others);
}

/**
 * Item 292: a folded thread the person unfolds takes back the room under its line, where they may
 * have written since (#328 puts the next card there). What its question, answers and attachments
 * (`members`) now cover below the line is pushed down by the thread's extra height, so the gap the
 * person left under the line is kept under the thread, with the column below as for a growing card.
 */
export function unfoldPushes(line: Box, members: readonly Box[], others: readonly Item[]): Map<string, number> {
  if (!members.length) return new Map();
  const bottom = Math.max(...members.map((m) => m.y + m.h));
  return pushesFrom(members.map((m) => [line, m] as [Box, Box]), bottom - (line.y + line.h), others);
}

/** What an unfold pushed, saved on the ask so folding again can bring it back: each id's push and where it then stood. */
export type UnfoldPushed = Record<string, { dy: number; y: number }>;

/**
 * Folding the thread again brings back up what its unfold pushed (`pushed`, as saved), but only
 * what still stands where the push left it (`now`: each shape's y): something the person has moved
 * since stays where they put it.
 */
export function returnsOnFold(pushed: unknown, now: ReadonlyMap<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  if (!pushed || typeof pushed !== "object") return out;
  for (const [id, entry] of Object.entries(pushed as Record<string, unknown>)) {
    const e = entry as { dy?: unknown; y?: unknown } | null;
    if (!e || typeof e.dy !== "number" || typeof e.y !== "number") continue;
    if (now.get(id) === e.y) out.set(id, -e.dy);
  }
  return out;
}

/** Each mover's box before and after, all moving down by `grow`: what they newly cover goes down too. */
function pushesFrom(movers: Array<[Box, Box]>, grow: number, others: readonly Item[]): Map<string, number> {
  const out = new Map<string, number>();
  if (grow <= 0) return out;
  // Each mover: where it was, and where it is now. The grown card, then each pushed one.
  const queue: Array<[Box, Box]> = [...movers];
  while (queue.length) {
    const [was, now] = queue.shift()!;
    for (const other of others) {
      if (out.has(other.id) || overlaps(was, other) || !overlaps(now, other)) continue;
      // Only what sits below: something beside it, or above, is never reached by growing down.
      if (other.y < was.y + was.h) continue;
      out.set(other.id, grow);
      queue.push([other, { ...other, y: other.y + grow }]);
    }
  }
  return out;
}

/**
 * How far to move each neighbour now, given how far this edit wants each pushed (`want`) and how
 * far each already was (`pushed`): the difference, so a card pushed earlier in the edit comes
 * back up when words are taken out, and never past where it stood.
 */
export function pushDeltas(want: ReadonlyMap<string, number>, pushed: ReadonlyMap<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of new Set([...want.keys(), ...pushed.keys()])) {
    const dy = (want.get(id) ?? 0) - (pushed.get(id) ?? 0);
    if (dy) out.set(id, dy);
  }
  return out;
}

const heightOf = (shape: TLShape) => {
  const p = shape.props as { h?: unknown; growY?: unknown };
  return (typeof p.h === "number" ? p.h : 0) + (typeof p.growY === "number" ? p.growY : 0);
};

/**
 * While the person writes in a card (or a shape with words in it) and it grows, push what it
 * now covers down in the same step, so the undo that takes back the words takes back the push.
 * A card grows a line at a time, so each edit is measured from where the card and its
 * neighbours stood when the person started writing in it: the gap the person left is kept
 * whole, and taking words out again lets the pushed cards come back up, never past where they
 * were. Only the shape being edited by the person counts: an agent's edit never moves the
 * person's objects. `paused` is true while undo or redo replays history. Returns the
 * unregister function.
 */
export function pushOnGrow(editor: Editor, paused: () => boolean) {
  // The edit in progress: the card's box when it began, and how far each neighbour was pushed.
  let session: { id: string; base: Box; pushed: Map<string, number> } | undefined;
  // A new edit (or the end of one) starts afresh: a later edit of the same card is measured from
  // where things stand then, not from where they stood the first time.
  const offEditing = editor.sideEffects.registerAfterChangeHandler("instance_page_state", (previous, next) => {
    if (previous.editingShapeId !== next.editingShapeId) session = undefined;
  });
  const offShapes = editor.sideEffects.registerAfterChangeHandler("shape", (previous, next) => {
    if (paused() || editor.getEditingShapeId() !== next.id) return;
    const change = heightOf(next) - heightOf(previous);
    if (!change || previous.x !== next.x || previous.y !== next.y || previous.parentId !== next.parentId) return;
    const after = editor.getShapePageBounds(next.id);
    if (!after) return;
    if (session?.id !== next.id) session = { id: next.id, base: { x: after.x, y: after.y, w: after.w, h: after.h - change }, pushed: new Map() };
    const { base, pushed } = session;
    if (after.x !== base.x || after.y !== base.y || after.w !== base.w) return;
    const ancestors = new Set<string>(editor.getShapeAncestors(next.id).map((s) => s.id));
    // Each neighbour where it stood before this edit pushed it.
    const siblings = editor.getSortedChildIdsForParent(next.parentId).flatMap((id) => {
      const s = editor.getShape(id);
      if (!s || s.id === next.id || s.type === "arrow" || s.isLocked || ancestors.has(s.id)) return [];
      const b = editor.getShapePageBounds(s);
      return b ? [{ id: s.id as string, x: b.x, y: b.y - (pushed.get(s.id) ?? 0), w: b.w, h: b.h }] : [];
    });
    const want = pushesFor(base, after, siblings);
    const deltas = pushDeltas(want, pushed);
    if (!deltas.size) return;
    // Comments and notes on a pushed card go with it, as when the person moves it.
    const moves = new Map<string, number>();
    const shapes = editor.getCurrentPageShapes();
    for (const [id, dy] of deltas) {
      moves.set(id, (moves.get(id) ?? 0) + dy);
      want.get(id) ? pushed.set(id, want.get(id)!) : pushed.delete(id);
      for (const f of followers([id], shapes, new Set([...deltas.keys(), next.id]))) moves.set(f, (moves.get(f) ?? 0) + dy);
    }
    editor.updateShapes(
      [...moves].flatMap(([id, dy]) => {
        const s = editor.getShape(id as TLShapeId);
        return s && !s.isLocked ? [{ id: s.id, type: s.type, y: s.y + dy }] : [];
      }),
    );
  });
  return () => {
    offEditing();
    offShapes();
  };
}
