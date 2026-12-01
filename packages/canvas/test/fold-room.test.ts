import { describe, expect, it } from "vitest";
import { FOLD_LINE_H, foldWidth } from "../src/fold";

// Item 203: the folded line spans the question and its answers, but stops short of anything
// shown in its row, and is never narrower than the question card it stands for.
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, maxX: x + w, maxY: y + h });
const ask = box(0, 0, 300, 73);
const options = [box(0, 120, 250, 105), box(270, 120, 250, 105), box(540, 120, 250, 105)];

describe("the folded line's width", () => {
  it("spans the question and its answers within readable limits, as before", () => {
    expect(foldWidth(ask, options)).toBe(560);
    expect(foldWidth(ask, [box(0, 120, 250, 100)])).toBe(320);
    expect(foldWidth(ask, [box(0, 120, 400, 100)])).toBe(400);
  });
  it("stops short of a card standing right of the question in its row", () => {
    const next = box(350, 8, 300, 106);
    const w = foldWidth(ask, options, [next]);
    expect(w).toBeLessThanOrEqual(next.x - ask.x - 8);
    expect(w).toBeGreaterThanOrEqual(ask.w);
  });
  it("takes the nearest of several cards in the row", () => {
    expect(foldWidth(ask, options, [box(500, 0, 100, 40), box(420, 30, 100, 40)])).toBe(412);
  });
  it("is never narrower than the question card, even with a card overlapping it", () => {
    expect(foldWidth(ask, options, [box(200, 0, 300, 60)])).toBe(300);
    expect(foldWidth(box(0, 0, 200, 73), options, [box(205, 0, 100, 60)])).toBe(200);
  });
  it("ignores what is outside its row: above, below, or left of where the line starts", () => {
    expect(foldWidth(ask, options, [box(400, FOLD_LINE_H + 1, 200, 80)])).toBe(560);
    expect(foldWidth(ask, options, [box(400, -90, 200, 89)])).toBe(560);
    expect(foldWidth(ask, options, [box(-400, 0, 380, 60)])).toBe(560);
    expect(foldWidth(ask, options, [box(700, 0, 100, 40)])).toBe(560);
  });
});
