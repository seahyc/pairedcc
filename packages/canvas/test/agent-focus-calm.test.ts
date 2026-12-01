import { describe, expect, it } from "vitest";
import type { Editor } from "tldraw";
import { executeCommand } from "../src/agent-operations";
import { EDGE_MARGIN, MARK_ROOM } from "../src/reframe";

// Item 233: an agent's canvas_focus frames by the canvas's own rule (#291's fitInView): whole, never
// past 100%. It called tldraw's zoomToSelection and zoomToFit, which took one short card at 1440 to
// 437%. A fake editor that records the camera and fails the test if tldraw's own fits are used.
type B = { x: number; y: number; w: number; h: number };
const card: B = { x: 300, y: 1200, w: 300, h: 73 };
const other: B = { x: 900, y: 200, w: 300, h: 73 };
function fakeEditor(screen = { x: 0, y: 0, w: 1440, h: 856 }) {
  const shapes = [{ id: "shape:card", ...card }, { id: "shape:other", ...other }];
  let selected: string[] = [];
  const cameras: { x: number; y: number; z: number }[] = [];
  const union = (bs: B[]) => {
    const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
    return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y };
  };
  const editor = {
    getCurrentPageShapes: () => shapes,
    setCurrentTool: () => editor,
    select: (...ids: string[]) => { selected = ids; return editor; },
    getSelectedShapeIds: () => selected,
    getSelectionPageBounds: () => (selected.length ? union(shapes.filter((s) => selected.includes(s.id))) : undefined),
    getCurrentPageBounds: () => union(shapes),
    getViewportScreenBounds: () => screen,
    setCamera: (c: { x: number; y: number; z: number }) => { cameras.push(c); return editor; },
    zoomToSelection: () => { throw new Error("tldraw's zoomToSelection was used"); },
    zoomToFit: () => { throw new Error("tldraw's zoomToFit was used"); },
  };
  return { editor: editor as unknown as Editor, cameras, screen };
}
const whole = (c: { x: number; y: number; z: number }, b: B, s: B) => {
  const l = (b.x - MARK_ROOM + c.x) * c.z, t = (b.y + c.y) * c.z, r = (b.x + b.w + c.x) * c.z, btm = (b.y + b.h + c.y) * c.z;
  return l >= EDGE_MARGIN - 0.01 && t >= EDGE_MARGIN - 0.01 && r <= s.w - EDGE_MARGIN + 0.01 && btm <= s.h - EDGE_MARGIN + 0.01;
};

describe("an agent's focus (item 233)", () => {
  it("on one short card stays at 100%, the card whole in view", async () => {
    const f = fakeEditor();
    expect(await executeCommand(f.editor, { op: "focus", input: { ids: ["shape:card"] } } as never, "Agent")).toEqual({ focused: ["shape:card"] });
    const c = f.cameras.at(-1)!;
    expect(c.z).toBeLessThanOrEqual(1);
    expect(whole(c, card, f.screen)).toBe(true);
  });
  it("with no ids fits the whole board, never past 100%", async () => {
    const f = fakeEditor();
    expect(await executeCommand(f.editor, { op: "focus", input: {} } as never, "Agent")).toEqual({ focused: "all" });
    const c = f.cameras.at(-1)!;
    expect(c.z).toBeLessThanOrEqual(1);
    expect(whole(c, card, f.screen) && whole(c, other, f.screen)).toBe(true);
  });
});
