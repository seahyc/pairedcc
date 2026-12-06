import type { Editor, TLShape, TLShapeId } from "tldraw";
import { answeredEarlier } from "./ask-rules";
import { richTextPlain } from "./operations";

/**
 * The question an agent's answer was given to, when the person has since reworded that question
 * (item 251); undefined for anything else. The board flags such an answer as stale and agents are
 * told the same, so it is never read as an answer to the new words.
 */
export function earlierQuestionOf(editor: Editor, shape: TLShape): string | undefined {
  if (typeof shape.meta.answered !== "string" || typeof shape.meta.replyTo !== "string") return undefined;
  const ask = editor.getShape(shape.meta.replyTo as TLShapeId);
  if (!ask || !("richText" in ask.props)) return undefined;
  return answeredEarlier(shape.meta.answered, richTextPlain(ask.props.richText));
}
