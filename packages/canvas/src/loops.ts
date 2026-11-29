// Item 151: a loop the person draws with the pen round some cards makes them a group (see
// `closedOutline` and `clusters`). This reads a pen stroke's outline off the board.
import type { Editor, TLShape } from "tldraw";
import { closedOutline, type Point } from "./clusters";
import { isAgentShape } from "./scratchbook";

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

/** `{ loop }` for spreading into a placed box: present only for a closed loop. */
export function loopField(editor: Editor, shape: TLShape) {
  const loop = loopOutline(editor, shape);
  return loop ? { loop } : {};
}
