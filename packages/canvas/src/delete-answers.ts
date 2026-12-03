import type { Editor, TLShapeId, TLUiOverrides } from "tldraw";

/** The person's author name (as `HUMAN` in scratchbook.tsx, kept here so this rule stays free of React). */
const PERSON = "Human";

type Meta = Record<string, unknown>;
type Shape = { id: string; type: string; meta: Meta };

const pointsAt = (meta: Meta): string[] => [
  ...(Array.isArray(meta.targetIds) ? meta.targetIds.filter((t): t is string => typeof t === "string") : []),
  ...(typeof meta.targetId === "string" ? [meta.targetId] : []),
  ...(typeof meta.replyTo === "string" ? [meta.replyTo] : []),
];

/** Whether the person did something with an answer: picked, settled, edited it, or is checking themselves on it. */
const engaged = (meta: Meta) =>
  meta.mark === "picked" || meta.settled === true || (meta.wordsEditedAt !== undefined && meta.wordsEditedAt !== null) || typeof meta.revealAfter === "string";

/**
 * Item 285: the agent's answers that go with the cards being deleted. An answer goes with its
 * question when the person never engaged with it (a crossed-out one goes too) and nothing staying
 * on the board is about it (a comment, a note, a follow-up question). The person's own cards never go.
 * Returns the ids to delete besides `deleting`.
 */
export function answersGoingWith(deleting: ReadonlySet<string>, shapes: readonly Shape[]): string[] {
  if (!deleting.size) return [];
  const answers = shapes.filter(
    (s) =>
      !deleting.has(s.id) &&
      typeof s.meta.replyTo === "string" &&
      deleting.has(s.meta.replyTo) &&
      typeof s.meta.answeredAt === "number" &&
      s.meta.createdBy !== PERSON &&
      !engaged(s.meta),
  );
  if (!answers.length) return [];
  const going = new Set(answers.map((a) => a.id));
  const about = new Set(shapes.filter((s) => !deleting.has(s.id) && !going.has(s.id)).flatMap((s) => pointsAt(s.meta)));
  return answers.filter((a) => !about.has(a.id)).map((a) => a.id);
}

/** The person deletes `ids` (Delete or Backspace, or the selection's Delete button): their untouched answers go too, in the same undo step. */
export function deleteWithAnswers(editor: Editor, ids: readonly TLShapeId[]) {
  editor.deleteShapes([...ids, ...goingWith(editor, ids)]);
}

const goingWith = (editor: Editor, ids: readonly TLShapeId[]) =>
  answersGoingWith(
    new Set(ids as readonly string[]),
    editor.getCurrentPageShapes().map((s) => ({ id: s.id as string, type: s.type, meta: s.meta as Meta })),
  ) as TLShapeId[];

/**
 * tldraw's own Delete and Backspace shortcut (the `delete` action) runs before the board's key
 * handler, so it is where the person's delete is met: the untouched answers of what it deleted go
 * too, after its history mark, so one undo brings everything back.
 */
export const deleteAnswersOverrides: TLUiOverrides = {
  actions(editor, actions) {
    const own = actions["delete"];
    if (!own) return actions;
    return {
      ...actions,
      delete: {
        ...own,
        onSelect(source) {
          const extra = goingWith(editor, editor.getSelectedShapeIds());
          own.onSelect(source);
          // Only when the question really went (a locked card or another tool can stop the delete).
          const gone = extra.filter((id) => editor.getShape(id) && !editor.getShape(editor.getShape(id)!.meta.replyTo as TLShapeId));
          if (gone.length) editor.deleteShapes(gone);
        },
      },
    };
  },
};
