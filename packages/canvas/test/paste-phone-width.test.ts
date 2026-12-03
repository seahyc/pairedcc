import { describe, expect, it } from "vitest";
import { PASTE_TEXT_MIN_W, pasteTextWidth } from "../src/paste-spot";

// Item 291: on a 390 x 664 phone a pasted note landed 351 wide on a visible board 286 wide beside the
// tool strip, so every line ran past the window's right edge. Page units at 100%.
const phone = { x: 80, y: 104, w: 286, h: 470 };
const desktop = { x: 80, y: 60, w: 920, h: 640 };

describe("pasted text fits the visible board (item 291)", () => {
  it("on a phone, no wider than the visible board", () => {
    expect(pasteTextWidth(351, phone)).toBe(286);
  });
  it("on a desktop, the reading width as before", () => {
    expect(pasteTextWidth(351, desktop)).toBe(351);
  });
  it("never under the floor, however narrow the view", () => {
    expect(pasteTextWidth(351, { ...phone, w: 90 })).toBe(PASTE_TEXT_MIN_W);
  });
  it("never wider than it came", () => {
    expect(pasteTextWidth(120, phone)).toBe(120);
  });
});
