import { describe, it, expect } from "vitest";
import { foldLandingShift } from "../src/fold";

// Item 259: on a phone the options stack under the question and the view follows them down;
// picking one folds the thread to one line where the question was, above the view.
describe("a thread folded while the person is looking at it stays in view", () => {
  const view = { x: 0, y: 300, w: 300, h: 500 };
  const line = { x: 10, y: 120, w: 320, h: 40 };
  const options = [{ x: 10, y: 350, w: 280, h: 120 }, { x: 10, y: 490, w: 280, h: 120 }];

  it("brings a line left above the view down into it, with a little air", () => {
    expect(foldLandingShift(line, options, view)).toBe(300 - 120 + 16);
  });
  it("brings a line left below the view up into it", () => {
    const below = { ...line, y: 900 };
    expect(foldLandingShift(below, [{ x: 10, y: 700, w: 280, h: 120 }], view)).toBe(300 + 500 - (900 + 40) - 16);
  });
  it("leaves the view alone when the line is already in it", () => {
    expect(foldLandingShift({ ...line, y: 400 }, options, view)).toBe(0);
  });
  it("leaves the view alone when none of the thread was in view: the person was looking elsewhere", () => {
    expect(foldLandingShift(line, [{ x: 10, y: 160, w: 280, h: 100 }], view)).toBe(0);
    expect(foldLandingShift(line, [], view)).toBe(0);
  });
});
