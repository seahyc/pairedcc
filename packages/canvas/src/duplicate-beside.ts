import type { Editor, TLShapeId } from "tldraw";
import { createBlockers } from "./create-spot";
import { duplicateOffset, panToShow } from "./duplicate-spot";
import { windowControls } from "./window-controls";

/**
 * The person's ⌘D and Duplicate (item 218): copy the selection to the nearest clear spot beside
 * or under it (duplicate-spot.ts), inside the frame it sits in, and bring the copy into view when
 * that spot is off screen. One undo step removes the copy.
 */
export function duplicateBeside(editor: Editor) {
  const ids = editor.getSelectedShapeIds();
  if (!ids.length) return;
  const shapes = ids.flatMap((id) => editor.getShape(id) ?? []);
  const boxes = shapes.flatMap((s) => editor.getShapePageBounds(s) ?? []);
  if (!boxes.length) return;
  const x = Math.min(...boxes.map((b) => b.minX)), y = Math.min(...boxes.map((b) => b.minY));
  const sel = { x, y, w: Math.max(...boxes.map((b) => b.maxX)) - x, h: Math.max(...boxes.map((b) => b.maxY)) - y };
  const copied = new Set<string>(editor.getShapeAndDescendantIds(ids));
  const page = [...editor.getCurrentPageShapeIds()]
    .filter((id) => !copied.has(id))
    .flatMap((id) => {
      const s = editor.getShape(id), b = s && editor.getShapePageBounds(s);
      return s && b ? [{ type: s.type, bounds: { x: b.x, y: b.y, w: b.w, h: b.h } }] : [];
    });
  const newType = shapes.some((s) => s.type === "frame") ? "frame" : shapes[0].type;
  const around = [...createBlockers(page, newType, { x: sel.x + sel.w / 2, y: sel.y + sel.h / 2 }), ...windowControls(editor)];
  // A copy keeps its original's parent frame, which clips it: it must fit inside that frame.
  const parents = new Set(shapes.map((s) => s.parentId));
  const parent = parents.size === 1 ? editor.getShape([...parents][0] as TLShapeId) : undefined;
  const frame = parent?.type === "frame" && !copied.has(parent.id) ? editor.getShapePageBounds(parent) : undefined;
  const v = editor.getViewportPageBounds();
  const view = { x: v.x, y: v.y, w: v.w, h: v.h };
  const offset = duplicateOffset(sel, view, around, frame ? { x: frame.x, y: frame.y, w: frame.w, h: frame.h } : undefined);
  editor.markHistoryStoppingPoint("duplicate");
  editor.duplicateShapes(ids, { x: offset.x, y: offset.y });
  if (!offset.offView) return;
  const pan = panToShow(view, { ...sel, x: sel.x + offset.x, y: sel.y + offset.y });
  if (pan) {
    const c = editor.getCamera();
    editor.setCamera({ x: c.x - pan.x, y: c.y - pan.y, z: c.z }, { animation: { duration: 180 } });
  }
}

