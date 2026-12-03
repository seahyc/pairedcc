import { describe, expect, it } from "vitest";
import { placeBar } from "../src/ask-rules";

// Item 293: on a 390 x 664 phone a pasted note is selected and runs past the window's bottom; above
// it is the first board's hint card. The bar docked just above the bottom controls, over the
// selected note's own second line.
const zoomBar = { x: 92, y: 608, maxX: 282, maxY: 648 };
const undoBar = { x: 14, y: 608, maxX: 84, maxY: 648 };
const hintCard = { x: 110, y: 314, maxX: 374, maxY: 510 };
const note = { x: 80, y: 519, right: 366, bottom: 1223 };

describe("the docked bar never covers the selection itself (item 293)", () => {
  it("a tall selection reaching the dock: the bar stays above, as with no clear place", () => {
    const bar = placeBar(note, 306, 390, 44, { obstacles: [hintCard], viewHeight: 664, controls: [zoomBar, undoBar] });
    expect(bar).toEqual(placeBar(note, 306, 390, 44));
  });
  it("the #342 case, the dock under option C, is unchanged", () => {
    const optionA = { x: 80, y: 324, maxX: 330, maxY: 383 };
    const optionB = { x: 80, y: 403, right: 330, bottom: 462 };
    const optionC = { x: 80, y: 483, maxX: 330, maxY: 541 };
    const zoom844 = { x: 92, y: 788, maxX: 282, maxY: 828 };
    const bar = placeBar(optionB, 374, 390, 70, { obstacles: [optionA, optionC], viewHeight: 844, controls: [zoom844] });
    expect(bar.top).toBe(788 - 8 - 70);
  });
});
