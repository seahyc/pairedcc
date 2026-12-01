import { describe, expect, it } from "vitest";
import { duplicateOffset, panToShow } from "../src/duplicate-spot";
import type { Rect } from "../src/create-spot";

const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const moved = (r: Rect, o: { x: number; y: number }) => ({ ...r, x: r.x + o.x, y: r.y + o.y });
const view = { x: 0, y: 0, w: 1440, h: 900 };

describe("a ⌘D copy's spot (item 218)", () => {
  it("goes right of a lone card, level with it, never on top of it", () => {
    const card = { x: 160, y: 140, w: 300, h: 106 };
    const o = duplicateOffset(card, view, []);
    const copy = moved(card, o);
    expect(hits(copy, card)).toBe(false);
    expect(copy.y).toBe(card.y);
    expect(copy.x).toBeGreaterThan(card.x + card.w);
    expect(o.offView).toBe(false);
  });
  it("passes over a card standing right of it and takes the nearest clear spot", () => {
    const card = { x: 160, y: 140, w: 300, h: 106 }, right = { x: 510, y: 120, w: 300, h: 160 };
    const copy = moved(card, duplicateOffset(card, view, [right]));
    expect(hits(copy, card) || hits(copy, right)).toBe(false);
    expect(copy.x).toBe(card.x); // under it: nearer than past the card on the right
  });
  it("moves a selection of several cards as one block, clear of all of them", () => {
    const sel = { x: 100, y: 100, w: 640, h: 200 };
    const copy = moved(sel, duplicateOffset(sel, view, []));
    expect(hits(copy, sel)).toBe(false);
  });
  it("in a crowded view, says the spot is out of view so the board can show it", () => {
    const card = { x: 100, y: 100, w: 300, h: 100 };
    const wall = [{ x: 0, y: 0, w: 1440, h: 90 }, { x: 0, y: 210, w: 1440, h: 690 }, { x: 0, y: 0, w: 90, h: 900 }, { x: 410, y: 0, w: 1030, h: 900 }];
    const o = duplicateOffset(card, view, wall);
    const copy = moved(card, o);
    expect(o.offView).toBe(true);
    expect([...wall, card].some((r) => hits(copy, r))).toBe(false);
  });
  it("stays inside the frame its original sits in", () => {
    const frame = { x: 100, y: 100, w: 700, h: 500 }, card = { x: 140, y: 160, w: 300, h: 100 };
    const walls = [
      { x: frame.x, y: frame.y, w: frame.w, h: 1 }, { x: frame.x, y: frame.y + frame.h - 1, w: frame.w, h: 1 },
      { x: frame.x, y: frame.y, w: 1, h: frame.h }, { x: frame.x + frame.w - 1, y: frame.y, w: 1, h: frame.h },
    ];
    const copy = moved(card, duplicateOffset(card, view, walls, frame));
    expect(hits(copy, card)).toBe(false);
    expect(copy.x >= frame.x && copy.y >= frame.y && copy.x + copy.w <= frame.x + frame.w && copy.y + copy.h <= frame.y + frame.h).toBe(true);
  });
  it("in a full frame, goes just under its original", () => {
    const frame = { x: 100, y: 100, w: 320, h: 140 }, card = { x: 110, y: 120, w: 300, h: 100 };
    const o = duplicateOffset(card, view, [], frame);
    expect(o).toMatchObject({ x: 0, y: 124 });
  });
});

describe("panToShow", () => {
  it("does nothing for a box in view", () => {
    expect(panToShow(view, { x: 200, y: 200, w: 300, h: 100 })).toBeNull();
  });
  it("brings a box below or right of the view to its middle, clear of controls at the edges", () => {
    expect(panToShow(view, { x: 570, y: 1000, w: 300, h: 100 })).toEqual({ x: 0, y: 600 });
    expect(panToShow(view, { x: 1300, y: 400, w: 300, h: 100 })).toEqual({ x: 730, y: 0 });
  });
  it("lines a box larger than the view up by its top-left", () => {
    expect(panToShow(view, { x: 100, y: 400, w: 2000, h: 100 })).toEqual({ x: 52, y: 0 });
  });
});
