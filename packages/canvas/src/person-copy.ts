import type { Editor, TLShape } from "tldraw";

/**
 * A copy the person makes (⌘D, Alt-drag, Duplicate, copy and paste) is a fresh card (item 217).
 * It keeps its words, its look and whose words they are, but not the state of the thread the
 * original stands in: a copied question was never asked, a copied answer answers nothing, a
 * copied pick is not a second pick. Without this a copy of an answered question says "… answered
 * in 1s" with no answer under it, and a fold line counts every copied pick.
 */
const THREAD_STATE = [
  // An ask and its life: sent, waiting, answered, failed; the card asks when written.
  "ask", "askWhenWritten",
  // What it answers or comments on, and when that was answered or resolved.
  "replyTo", "targetId", "targetIds", "option", "answeredAt", "answered", "resolvedBy", "resolvedAt", "status",
  // The person's marks on the original: pick, cross out, settled, and its spaced return.
  "mark", "markStatus", "markedAt", "settled", "settledAt", "recall", "fold",
  // What unfolding the thread pushed down, to bring back when it folds again (item 292).
  "unfoldPushed", "peekPushed",
  // Chosen for the next ask's context (at most a few; a copy would take a second place).
  "pinned",
  // The first board's own hint: a copy is the person's doing.
  "seed",
  // An arrangement's headings, made for one card's proposal.
  "arrangedBy",
  // Edit stamps of the original; the copy is new.
  "updatedAt", "wordsEditedAt",
] as const;

export function copiedMeta<M extends Record<string, unknown>>(meta: M): Partial<M> {
  const next: Record<string, unknown> = { ...meta };
  for (const key of THREAD_STATE) delete next[key];
  return next as Partial<M>;
}

type Copier = { depth: number; bypass: number };
const copiers = new WeakMap<Editor, Copier>();

/**
 * Copies the person makes go through `duplicateShapes` (⌘D, Alt-drag, the menu) or
 * `putContentOntoCurrentPage` (paste). A page move also puts content, with the same ids; that is
 * not a copy and keeps everything. Undo and redo put records back without either, so they keep
 * everything too. Returns a function that removes the wrapping.
 */
export function installPersonCopies(editor: Editor) {
  const state: Copier = { depth: 0, bypass: 0 };
  copiers.set(editor, state);
  const duplicate = editor.duplicateShapes;
  const put = editor.putContentOntoCurrentPage;
  const copying = <T>(work: () => T): T => {
    state.depth++;
    try {
      return work();
    } finally {
      state.depth--;
    }
  };
  editor.duplicateShapes = function (this: Editor, ...args: Parameters<Editor["duplicateShapes"]>) {
    return copying(() => duplicate.apply(this, args));
  } as Editor["duplicateShapes"];
  editor.putContentOntoCurrentPage = function (this: Editor, ...args: Parameters<Editor["putContentOntoCurrentPage"]>) {
    if (args[1]?.preserveIds) return put.apply(this, args);
    return copying(() => put.apply(this, args));
  } as Editor["putContentOntoCurrentPage"];
  const off = editor.sideEffects.registerBeforeCreateHandler("shape", (shape: TLShape) =>
    state.depth > 0 && state.bypass === 0 ? ({ ...shape, meta: copiedMeta(shape.meta) } as TLShape) : shape,
  );
  return () => {
    off();
    editor.duplicateShapes = duplicate;
    editor.putContentOntoCurrentPage = put;
    copiers.delete(editor);
  };
}

/** An agent's `duplicate` operation copies an exploration as it stands, thread and all. */
export function asAgentCopy<T>(editor: Editor, work: () => T): T {
  const state = copiers.get(editor);
  if (!state) return work();
  state.bypass++;
  try {
    return work();
  } finally {
    state.bypass--;
  }
}
