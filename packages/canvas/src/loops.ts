// Item 151: a loop the person draws with the pen round some cards makes them a group (see
// `closedOutline` and `clusters`). This reads a pen stroke's outline off the board.
import type { Editor, TLShape } from "tldraw";
import { closedOutline, type Point } from "./clusters";
import { isAgentShape } from "./scratchbook";
import { richTextPlain } from "./operations";

/** How many words a card on a loop's line may have to name it: a name, not a thought. */
export const NAME_WORDS = 6;

/**
 * Item 157: whether a card's words can name the loop they are written on, as one writes a name on
 * a circle's line: a short statement, at most NAME_WORDS words, not a question.
 */
export function canName(text: string) {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t || /[?？]$/.test(t)) return false;
  return t.split(" ").length <= NAME_WORDS;
}

/**
 * The page outline of a pen stroke the person drew, when it is a closed loop. An agent's stroke
 * or the first board's example loop never groups anything: grouping is the person's arrangement.
 */
export function loopOutline(editor: Editor, shape: TLShape): Point[] | undefined {
  if (shape.type !== "draw" || shape.meta.seed || isAgentShape(shape)) return undefined;
  const vertices = editor.getShapeGeometry(shape).vertices;
  if (vertices.length < 3) return undefined;
  const page = editor.getShapePageTransform(shape).applyToPoints(vertices).map((p) => ({ x: p.x, y: p.y }));
  return closedOutline(page, Boolean((shape.props as { isClosed?: unknown }).isClosed));
}

/**
 * `{ loop }` for spreading into a placed box when the shape is a closed loop; `{ names: true }` when
 * it is a short card of the person's that would name a loop whose line it is written on (item 157).
 * An ask, a comment, an agent's card or the first board's cards never name one.
 */
export function loopField(editor: Editor, shape: TLShape): { loop?: Point[]; names?: true } {
  const loop = loopOutline(editor, shape);
  if (loop) return { loop };
  if (shape.type === "draw" || shape.type === "frame" || !("richText" in shape.props)) return {};
  if (shape.meta.seed || shape.meta.ask || shape.meta.role === "annotation" || isAgentShape(shape)) return {};
  return canName(richTextPlain(shape.props.richText as never)) ? { names: true } : {};
}

/**
 * Item 169: a pen stroke the person draws is never filled. `mount` gives every next shape a solid
 * fill (for rectangles), and a closed pen loop took it too, covering the card it circles in solid
 * colour. The first board's example loop never had a fill; neither does the person's.
 */
export function unfilledPen<S extends { type: string; props: object }>(shape: S, tool: string): S {
  // Only a stroke the pen is drawing (item 173 c): a pasted or duplicated pen shape, or one undo
  // brings back, keeps the fill the person may have given it.
  if (tool !== "draw" || shape.type !== "draw" || (shape.props as { fill?: unknown }).fill === "none") return shape;
  return { ...shape, props: { ...shape.props, fill: "none" } };
}
