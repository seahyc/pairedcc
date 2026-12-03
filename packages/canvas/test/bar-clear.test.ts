import { describe, expect, it } from "vitest";
import { BAR_MARGIN, placeBar } from "../src/ask-rules";

// Item 273: the bar is lifted above the selection by default, but never over the person's words
// when under, right or left of the selection is clear and inside the window.
const meet = (a: { x: number; y: number; maxX: number; maxY: number }, b: { left: number; top: number; width: number }, h = 44) =>
  a.x < b.left + b.width && b.left < a.maxX && a.y < b.top + h && b.top < a.maxY;
// The 1440 walk: a question selected just under the thought it follows.
const question = { x: 896, y: 464, right: 1196, bottom: 570 };
const thought = { x: 536, y: 308, maxX: 836, maxY: 480 };

describe("placeBar keeps clear of other objects (item 273)", () => {
  it("with nothing in the way it stays above the selection, as before", () => {
    expect(placeBar(question, 611, 1440, 44, { obstacles: [], viewHeight: 900 })).toEqual(placeBar(question, 611, 1440, 44));
  });
  it("goes under the selection when above meets the person's thought", () => {
    const bar = placeBar(question, 611, 1440, 44, { obstacles: [thought], viewHeight: 900 });
    expect(meet(thought, bar)).toBe(false);
    expect(bar.top).toBe(question.bottom + 12);
  });
  it("goes right of the selection, level with its top, when above and under are taken", () => {
    const stateLine = { x: 896, y: 576, maxX: 1196, maxY: 640 };
    const sel = { x: 300, y: 464, right: 600, bottom: 570 };
    const bar = placeBar(sel, 380, 1440, 44, { obstacles: [{ ...thought, x: 300, maxX: 700, maxY: 455 }, { ...stateLine, x: 300, maxX: 600 }], viewHeight: 900 });
    expect(bar).toEqual({ left: 612, top: 464, width: 380 });
  });
  it("goes left when only left is clear and inside the window", () => {
    const sel = { x: 900, y: 464, right: 1300, bottom: 570 };
    const obstacles = [{ x: 880, y: 380, maxX: 1300, maxY: 460 }, { x: 880, y: 575, maxX: 1300, maxY: 650 }];
    const bar = placeBar(sel, 380, 1440, 44, { obstacles, viewHeight: 900 });
    expect(bar).toEqual({ left: 900 - 12 - 380, top: 464, width: 380 });
  });
  it("never leaves the window: under is refused when it would pass the bottom edge", () => {
    const low = { x: 600, y: 760, right: 900, bottom: 860 };
    const bar = placeBar(low, 380, 1440, 44, { obstacles: [{ x: 600, y: 700, maxX: 900, maxY: 755 }], viewHeight: 900 });
    expect(bar.top + 44).toBeLessThanOrEqual(900 - BAR_MARGIN);
    expect(bar).toEqual({ left: 912, top: 760, width: 380 });
  });
  it("keeps above when nothing is clear (on a phone, with the bottom strip taken too: item 274)", () => {
    const sel = { x: 75, y: 300, right: 315, bottom: 380 };
    const wall = [{ x: 0, y: 200, maxX: 390, maxY: 296 }, { x: 0, y: 384, maxX: 390, maxY: 500 }, { x: 0, y: 700, maxX: 390, maxY: 840 }];
    expect(placeBar(sel, 373, 390, 80, { obstacles: wall, viewHeight: 844 })).toEqual(placeBar(sel, 373, 390, 80));
  });
});
