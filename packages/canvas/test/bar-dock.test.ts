import { describe, expect, it } from "vitest";
import { placeBar } from "../src/ask-rules";

// Item 274: on a phone, options sit about 20 px apart, so a two-row bar above option B hides A and
// under it would hide C. With no clear place next to the selection, a narrow window docks the bar
// just above its bottom controls when that strip is clear; otherwise it stays above.
const optionA = { x: 80, y: 324, maxX: 330, maxY: 383 };
const optionB = { x: 80, y: 403, right: 330, bottom: 462 };
const optionC = { x: 80, y: 483, maxX: 330, maxY: 541 };
const zoomBar = { x: 92, y: 788, maxX: 282, maxY: 828 };
const undoBar = { x: 14, y: 788, maxX: 84, maxY: 828 };

describe("placeBar docks on a phone when nothing near is clear (item 274)", () => {
  it("docks just above the bottom controls, clear of every object", () => {
    const bar = placeBar(optionB, 374, 390, 70, { obstacles: [optionA, optionC], viewHeight: 844, controls: [zoomBar, undoBar] });
    expect(bar).toEqual({ left: 8, top: 788 - 8 - 70, width: 374 });
  });
  it("stays above when the bottom strip holds an object too", () => {
    const low = { x: 40, y: 700, maxX: 300, maxY: 760 };
    const bar = placeBar(optionB, 374, 390, 70, { obstacles: [optionA, optionC, low], viewHeight: 844, controls: [zoomBar, undoBar] });
    expect(bar).toEqual(placeBar(optionB, 374, 390, 70));
  });
  it("without controls, docks above the window's bottom edge", () => {
    const bar = placeBar(optionB, 374, 390, 70, { obstacles: [optionA, optionC], viewHeight: 844 });
    expect(bar.top).toBe(844 - 8 - 70);
  });
  it("never docks on a wide window: desktop keeps above when nothing is clear", () => {
    const wall = [{ x: 0, y: 200, maxX: 1440, maxY: 398 }, { x: 0, y: 470, maxX: 1440, maxY: 600 }];
    const sel = { x: 80, y: 403, right: 1400, bottom: 462 };
    expect(placeBar(sel, 600, 1440, 44, { obstacles: wall, viewHeight: 900, controls: [] })).toEqual(placeBar(sel, 600, 1440, 44));
  });
  it("prefers a clear place next to the selection over docking", () => {
    const bar = placeBar(optionB, 374, 390, 70, { obstacles: [optionA], viewHeight: 844, controls: [zoomBar] });
    expect(bar.top).toBe(462 + 12);
  });
  it("never docks while the person is writing: a phone's keyboard may cover the bottom", () => {
    const bar = placeBar(optionB, 374, 390, 70, { obstacles: [optionA, optionC], viewHeight: 844, controls: [zoomBar, undoBar], dock: false });
    expect(bar).toEqual(placeBar(optionB, 374, 390, 70));
  });
});
