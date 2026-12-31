import type { Editor, TLShape } from "tldraw";

/**
 * The person's undo takes back only what they did. tldraw's history puts whole objects back as
 * they were, so undoing a move the person made while their question was waiting would also put the
 * question back to "waiting" after its answer had come. The agent's progress on a question is
 * never the person's edit, so undo and redo leave it as it is now.
 */
type Meta = Record<string, unknown>;

/** What the agent's progress writes on a question: the ask itself, and its row in the queue. */
const PROGRESS = ["ask", "status", "resolvedBy", "resolvedAt"] as const;

/**
 * The meta to put back: `restored`, with the agent's progress from `now` when the ask has moved on
 * since. With the ask unchanged, `restored` stands (the person may be undoing their own Resolve).
 */
export function keepProgress(now: Meta, restored: Meta): Meta {
  if (!now.ask || JSON.stringify(now.ask) === JSON.stringify(restored.ask)) return restored;
  const kept: Meta = { ...restored };
  for (const key of PROGRESS) {
    if (key in now) kept[key] = now[key];
    else delete kept[key];
  }
  return kept;
}

/** Keep the agent's progress through undo and redo, also for a question undone and then redone. */
export function keepAgentProgress(editor: Editor, replaying: () => boolean) {
  const gone = new Map<string, Meta>();
  const withProgress = (shape: TLShape, now: Meta | undefined): TLShape => {
    if (!now) return shape;
    const meta = keepProgress(now, shape.meta);
    return meta === shape.meta ? shape : { ...shape, meta: meta as TLShape["meta"] };
  };
  editor.sideEffects.registerBeforeDeleteHandler("shape", (shape) => {
    if (shape.meta.ask) gone.set(shape.id, shape.meta);
  });
  editor.sideEffects.registerBeforeCreateHandler("shape", (shape) => {
    const now = gone.get(shape.id);
    gone.delete(shape.id);
    return replaying() ? withProgress(shape, now) : shape;
  });
  editor.sideEffects.registerBeforeChangeHandler("shape", (now, restored) => (replaying() ? withProgress(restored, now.meta) : restored));
}
