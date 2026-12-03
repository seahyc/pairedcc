import type { Editor, TLShape } from "tldraw";

/**
 * Settled (finding 8's opposite: rough means unfinished, so settled means done). The person marks
 * a thought settled with S, and again to unsettle it. A settled card of theirs is shown in a clean
 * print style with a small check instead of rough handwriting; agents read it as `settled: true`.
 */
export const isSettled = (meta: Record<string, unknown>) => meta.settled === true;

/** What S does to a selection: settle all of it, unless all of it is already settled. */
export function settleAll(metas: Record<string, unknown>[]) {
  return !metas.every(isSettled);
}

/** The person, as `meta.author` and `resolvedBy` name them (scratchbook's HUMAN). */
const PERSON = "Human";

/**
 * A card's meta after S (pure). Settling the person's own open comment also closes it in the
 * queue, resolved by the person (item 302): they have said it is done, and an open comment of
 * theirs keeps its thread from folding. Unsettling reopens a comment only if settling closed it.
 */
export function settledMeta(before: Record<string, unknown>, settle: boolean, now: number) {
  const meta = { ...before };
  const comment = meta.role === "annotation" && meta.author === PERSON;
  if (settle) {
    Object.assign(meta, { settled: true, settledAt: now });
    if (comment && meta.status === "open")
      Object.assign(meta, { status: "resolved", name: "Feedback · resolved", resolvedBy: PERSON, resolvedAt: now, resolvedBySettle: true });
    return meta;
  }
  delete meta.settled;
  delete meta.settledAt;
  if (comment && meta.resolvedBySettle === true) {
    Object.assign(meta, { status: "open", name: "Feedback" });
    delete meta.resolvedBy;
    delete meta.resolvedAt;
    delete meta.resolvedBySettle;
  }
  return meta;
}

/** Settle or unsettle the selection (connectors aside), as one undo step. */
export function toggleSettled(editor: Editor, shapes: TLShape[]) {
  const targets = shapes.filter((s) => s.type !== "arrow");
  if (!targets.length) return;
  const settle = settleAll(targets.map((s) => s.meta));
  const now = Date.now();
  editor.markHistoryStoppingPoint(settle ? "settle" : "unsettle");
  editor.run(() => {
    for (const s of targets) {
      const meta = settledMeta(s.meta, settle, now) as TLShape["meta"];
      // updateShape merges metadata, so a removed key would survive; replace the record's meta.
      editor.store.update(s.id, (record) => ({ ...record, meta }));
    }
  });
}
