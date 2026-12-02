import { describe, expect, it } from "vitest";
import { pasteFit, pasteShift } from "../src/paste-spot";

// Item 255: a pasted image (or several pasted files) moves as one block by pasteSpot's rule.
const view = { x: 0, y: 0, w: 1400, h: 840 };
const hits = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

describe("pasteShift (item 255)", () => {
  it("leaves a paste that covers nothing where it landed", () => {
    expect(pasteShift([{ x: 400, y: 200, w: 600, h: 375 }], view, [{ x: 0, y: 0, w: 100, h: 100 }])).toEqual({ dx: 0, dy: 0 });
  });
  it("moves a pasted image off the card it would cover, into the visible board", () => {
    const image = { x: 400, y: 230, w: 600, h: 375 };
    const card = { x: 490, y: 400, w: 400, h: 128 };
    const { dx, dy } = pasteShift([image], view, [card]);
    const moved = { ...image, x: image.x + dx, y: image.y + dy };
    expect(hits(moved, card)).toBe(false);
    expect(moved.x >= view.x && moved.y >= view.y && moved.x + moved.w <= view.w && moved.y + moved.h <= view.h).toBe(true);
  });
  it("moves several pasted files together, keeping how they sit beside each other", () => {
    const a = { x: 400, y: 230, w: 300, h: 200 }, b = { x: 720, y: 230, w: 300, h: 200 };
    const card = { x: 490, y: 300, w: 400, h: 128 };
    const { dx, dy } = pasteShift([a, b], view, [card]);
    expect(dx !== 0 || dy !== 0).toBe(true);
    for (const r of [a, b]) expect(hits({ ...r, x: r.x + dx, y: r.y + dy }, card)).toBe(false);
  });
  it("does nothing with an empty paste", () => {
    expect(pasteShift([], view, [{ x: 0, y: 0, w: 10, h: 10 }])).toEqual({ dx: 0, dy: 0 });
  });
});

describe("pasteFit (item 255)", () => {
  it("leaves a paste that fits the visible board at its size", () => {
    expect(pasteFit({ x: 0, y: 0, w: 600, h: 375 }, { x: 0, y: 0, w: 1400, h: 840 }, 24)).toBe(1);
  });
  it("scales a paste wider than a phone's visible board to fit it, margins included, keeping its shape", () => {
    const f = pasteFit({ x: 0, y: 0, w: 600, h: 375 }, { x: 0, y: 0, w: 450, h: 900 }, 24);
    expect(600 * f).toBeCloseTo(450 - 48);
  });
  it("scales by the tighter side", () => {
    expect(pasteFit({ x: 0, y: 0, w: 400, h: 1000 }, { x: 0, y: 0, w: 1400, h: 548 }, 24)).toBeCloseTo(0.5);
  });
});
