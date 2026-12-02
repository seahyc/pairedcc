import { describe, it, expect } from "vitest";
import { foldFit, foldLandingShift } from "../src/fold";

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

// Item 267: a folded line is at least 320 page units wide, so on a 390 px phone at 100% it ran
// from the tool strip's edge (x 80) to x 400, past the window. It is never wider than the visible board.
describe("a folded line fits the visible board", () => {
  it("is cut to the visible board's width, less a little air, on a phone", () => {
    // A 390 px phone at 100%: the visible board is 286 page units wide (80 px strip, 24 px right edge).
    expect(foldFit(320, 286)).toBe(270);
  });
  it("leaves a line that already fits alone, as on a desktop", () => {
    expect(foldFit(560, 870)).toBe(560);
    expect(foldFit(320, 1336)).toBe(320);
  });
  it("follows the zoom, not where the view is panned: zoomed out, the same phone fits the whole line", () => {
    // At 50% the same window shows twice the page units.
    expect(foldFit(320, 572)).toBe(320);
  });
  it("never shrinks a line below a readable width, however narrow the window or deep the zoom", () => {
    expect(foldFit(320, 90)).toBe(160);
    expect(foldFit(120, 90)).toBe(120);
  });
  it("is never narrower than the question card it stands for (item 203)", () => {
    expect(foldFit(320, 286, 300)).toBe(300);
    expect(foldFit(320, 286, 200)).toBe(270);
  });
});
