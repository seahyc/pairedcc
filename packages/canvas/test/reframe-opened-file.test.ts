import { describe, expect, it } from "vitest";
import type { Editor } from "tldraw";
import { READABLE_ZOOM, showOpenedBoard } from "../src/reframe";

// Item 225, an opened board file: loading a snapshot replaces tldraw's instance record, the screen
// size included, so right after Menu → Open board file the editor still believes the window is the
// one the file was saved in (1080 x 720 here) until it re-measures the canvas a moment later. A board
// framed on that size comes up wrong on a phone: the camera is set for a window that is not there.
type B = { x: number; y: number; w: number; h: number };
const cards: (B & { id: string; at: number })[] = [
  ...Array.from({ length: 12 }, (_, i) => ({ id: `shape:${i}`, x: 200 + (i % 4) * 900, y: 600 + Math.floor(i / 4) * 700, w: 300, h: 100, at: 1000 + i })),
  { id: "shape:last", x: 3000, y: 2400, w: 300, h: 73, at: 9999 },
];
function fakeEditor(saved: B, real: B) {
  let screen = saved;
  const calls: string[] = [];
  let camera: { x: number; y: number; z: number } | undefined;
  const shapes = cards.map((c) => ({ id: c.id, parentId: "page:p", type: "card", meta: { createdAt: c.at } }));
  const box = (id: string) => cards.find((c) => c.id === id)!;
  const x0 = Math.min(...cards.map((c) => c.x)), y0 = Math.min(...cards.map((c) => c.y));
  const editor = {
    getContainer: () => ({ tag: "container" }),
    updateViewportScreenBounds: (el: unknown) => { calls.push("measure"); expect(el).toEqual({ tag: "container" }); screen = real; return editor; },
    getViewportScreenBounds: () => screen,
    getCurrentPageBounds: () => ({ x: x0, y: y0, w: Math.max(...cards.map((c) => c.x + c.w)) - x0, h: Math.max(...cards.map((c) => c.y + c.h)) - y0 }),
    getCurrentPageShapes: () => shapes,
    getCurrentPageId: () => "page:p",
    isShapeHidden: () => false,
    getShapePageBounds: (s: { id: string } | string) => box(typeof s === "string" ? s : s.id),
    getShapeAndDescendantIds: (ids: string[]) => new Set(ids),
    getShape: (id: string) => shapes.find((s) => s.id === id),
    setCamera: (c: { x: number; y: number; z: number }) => { calls.push("camera"); camera = c; },
  };
  return { editor: editor as unknown as Editor, calls, camera: () => camera! };
}
const onScreen = (c: { x: number; y: number; z: number }, b: B, s: B) => {
  const l = (b.x + c.x) * c.z, t = (b.y + c.y) * c.z, r = (b.x + b.w + c.x) * c.z, btm = (b.y + b.h + c.y) * c.z;
  return l >= 0 && t >= 0 && r <= s.w && btm <= s.h;
};

describe("a board file opened on a phone (item 225)", () => {
  const saved = { x: 0, y: 0, w: 1080, h: 720 }, phone = { x: 0, y: 44, w: 390, h: 800 };
  it("measures the window before it frames the board", () => {
    const f = fakeEditor(saved, phone);
    showOpenedBoard(f.editor);
    expect(f.calls).toEqual(["measure", "camera"]);
  });
  it("opens at a readable zoom on what was last touched, whole in the phone's window", () => {
    const f = fakeEditor(saved, phone);
    showOpenedBoard(f.editor);
    const c = f.camera();
    expect(c.z).toBeGreaterThanOrEqual(READABLE_ZOOM);
    expect(onScreen(c, cards.at(-1)!, phone)).toBe(true);
  });
  it("framed on the saved window's size instead, the last card would be off the phone (the case to prove)", () => {
    const f = fakeEditor(saved, saved);
    showOpenedBoard(f.editor);
    expect(onScreen(f.camera(), cards.at(-1)!, saved)).toBe(true);
    expect(onScreen(f.camera(), cards.at(-1)!, phone)).toBe(false);
  });
});
