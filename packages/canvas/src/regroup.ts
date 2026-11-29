// Item 153 (prototype, ?prototype=regroup; principles row 2, moving things is thinking): the agent
// may propose a way to group the person's objects as part of an answer. It never moves anything
// itself: the person picks (P) the answer that proposes it, and only then are the objects arranged,
// one pile per group under a heading with the group's name, as one undo step with the pick.
import type { Editor, TLPageId, TLShape, TLShapeId } from "tldraw";
import { createCard, freeSpot } from "./agent-operations";
import { pickHooks } from "./mark-hooks";
import { prototypeEnabled } from "./prototype-flags";

export type Group = { label: string; ids: string[] };
/** On an answer card that proposes an arrangement: who proposed it, and the groups. */
export type Arrangement = { by: string; groups: Group[] };

/** Space between objects in one pile: well within the 60 px that chains a group. */
export const PILE_GAP = 20;
/** Space between piles: past the 60 px group gap, so each pile reads as a group of its own. */
export const COLUMN_GAP = 120;
/** The narrowest a pile is, so its heading has room. */
export const HEADING_W = 180;

/** What picking the answer does, as the answer card's last line. */
export function arrangementLine(groups: readonly Group[]) {
  return `Pick to arrange: ${groups.map((g) => `${g.label} (${g.ids.length})`).join(" · ")}`;
}

/**
 * Where everything goes: the piles side by side from `origin`, in the order given, each a heading
 * (`headingHeights[i]` tall) over its objects stacked in the order given, a pile as wide as its
 * widest object or `headingW`, whichever is more.
 */
export function arrangePiles(
  groups: readonly { label: string; items: readonly { id: string; w: number; h: number }[] }[],
  origin: { x: number; y: number },
  headingHeights: readonly number[],
  headingW = HEADING_W,
) {
  const headings: { label: string; x: number; y: number; w: number }[] = [];
  const moves: { id: string; x: number; y: number }[] = [];
  let x = origin.x, h = 0;
  groups.forEach((g, i) => {
    const w = Math.max(headingW, ...g.items.map((it) => it.w));
    headings.push({ label: g.label, x, y: origin.y, w });
    let y = origin.y + headingHeights[i] + PILE_GAP;
    for (const it of g.items) {
      moves.push({ id: it.id, x, y });
      y += it.h + PILE_GAP;
    }
    h = Math.max(h, y - PILE_GAP - origin.y);
    x += w + COLUMN_GAP;
  });
  return { headings, moves, size: { w: Math.max(0, x - COLUMN_GAP - origin.x), h } };
}

/** Objects an arrangement may move: on the ask's page, at one level, not locked, not an arrow, frame or pen stroke. */
export function checkArrangement(editor: Editor, groups: readonly Group[], pageId: TLPageId) {
  const shapes = groups.flatMap((g) => g.ids).map((id) => {
    const s = editor.getShape(id as TLShapeId);
    if (!s || editor.getAncestorPageId(s) !== pageId) throw new Error(`Object not on the ask's page: ${id}. Nothing was changed.`);
    if (s.type === "arrow" || s.type === "frame" || s.type === "draw") throw new Error(`An arrangement groups cards and other objects, not ${s.type}s: ${id}. Nothing was changed.`);
    if (editor.isShapeOrAncestorLocked(s)) throw new Error(`Object is locked: ${id}. Nothing was changed.`);
    return s;
  });
  // On the page only: headings are made on the page and the clear spot ignores frames, so piles
  // inside a frame could be cut off by its edge.
  const inFrame = shapes.find((s) => s.parentId !== pageId);
  if (inFrame) throw new Error(`Every object in an arrangement must sit on the page, not inside a frame: ${inFrame.id}. Nothing was changed.`);
}

/** Arrange the objects of a picked answer's arrangement: one pile per group, clear of the rest of the board. */
export function applyArrangement(editor: Editor, card: TLShape) {
  const arrangement = card.meta.arrangement as Arrangement | undefined;
  if (!arrangement?.groups?.length) return;
  const pageId = editor.getAncestorPageId(card);
  if (!pageId) return;
  // Applied once: picking it again (after an unpick, say) leaves the piles as the person has them.
  if ([...editor.getPageShapeIds(pageId)].some((id) => editor.getShape(id)?.meta.arrangedBy === card.id)) return;
  const groups = arrangement.groups
    .map((g) => ({ label: g.label, shapes: g.ids.flatMap((id) => editor.getShape(id as TLShapeId) ?? []).filter((s) => editor.getAncestorPageId(s) === pageId && !editor.isShapeOrAncestorLocked(s)) }))
    .filter((g) => g.shapes.length);
  const members = groups.flatMap((g) => g.shapes);
  if (groups.length < 2 || members.some((s) => s.parentId !== pageId)) return;
  const boxes = new Map(members.map((s) => [s.id as string, editor.getShapePageBounds(s)!]));
  const origin = { x: Math.min(...[...boxes.values()].map((b) => b.x)), y: Math.min(...[...boxes.values()].map((b) => b.y)) };
  const items = groups.map((g) => ({ label: g.label, items: g.shapes.map((s) => ({ id: s.id as string, w: boxes.get(s.id)!.w, h: boxes.get(s.id)!.h })) }));
  // Headings first, where they will go if nothing is in the way, so their real heights are known.
  const draft = arrangePiles(items, origin, items.map(() => 40));
  const headingIds = draft.headings.map((h) =>
    createCard(editor, { x: h.x, y: h.y, width: h.w, text: h.label, style: "heading" }, arrangement.by, { arrangedBy: card.id }, pageId),
  );
  const heights = headingIds.map((id) => editor.getShapePageBounds(id as TLShapeId)?.h ?? 40);
  const sized = arrangePiles(items, origin, heights);
  const skip = new Set<string>([...members.map((s) => s.id as string), ...headingIds]);
  const spot = freeSpot(editor, { x: origin.x, y: origin.y, w: sized.size.w, h: sized.size.h }, skip, pageId);
  const final = arrangePiles(items, spot, heights);
  const put = (id: string, x: number, y: number) => {
    const s = editor.getShape(id as TLShapeId);
    if (!s) return;
    const local = editor.getPointInParentSpace(s, { x, y });
    editor.updateShape({ id: s.id, type: s.type, x: local.x, y: local.y });
  };
  final.headings.forEach((h, i) => put(headingIds[i], h.x, h.y));
  for (const m of final.moves) put(m.id, m.x, m.y);
}

// Picking an answer that proposes an arrangement applies it, in a tab with the prototype on.
pickHooks.push((editor, picked) => {
  if (!prototypeEnabled("regroup")) return;
  for (const card of picked) if (card.meta.arrangement) applyArrangement(editor, card);
});
