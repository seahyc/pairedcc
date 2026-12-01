import { describe, expect, it } from "vitest";
import { CHECK_SIZE, checkLayout } from "../src/learning/check";

// Item 198: Check me fits the window it opens in. On a phone the prompt narrows to the room and
// goes under what it checks when beside would not fit; on a wide window nothing changes.

const target = { x: 100, y: 100, w: 300, h: 120 };
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("Check me on a wide window", () => {
  it("is beside what it checks, at its usual size, as before", () => {
    expect(checkLayout(target, [], 1336)).toEqual({ x: 100 + 300 + 24, y: 100, ...CHECK_SIZE });
  });
});

describe("Check me on a phone", () => {
  const room = 390 - 104;
  it("is never wider than the room the window has", () => {
    expect(checkLayout(target, [], room).w).toBeLessThanOrEqual(room);
  });
  it("goes under what it checks, left aligned, when beside would not fit", () => {
    const l = checkLayout(target, [], room);
    expect(l.x).toBe(100);
    expect(l.y).toBe(100 + 120 + 24);
  });
  it("is taller when narrower, so its words still fit", () => {
    expect(checkLayout(target, [], room).h).toBeGreaterThan(CHECK_SIZE.h);
  });
  it("never lands on anything: further down when under is taken", () => {
    const below = { x: 80, y: 230, w: 320, h: 200 };
    const l = checkLayout(target, [below], room);
    expect(overlaps(l, below)).toBe(false);
    expect(overlaps(l, target)).toBe(false);
    expect(l.x).toBe(100);
  });
  it("keeps a sensible width on the narrowest windows", () => {
    expect(checkLayout(target, [], 120).w).toBeGreaterThanOrEqual(220);
  });
});

import { revealPan } from "../src/learning/check";

describe("bringing the answer into view once the check is answered", () => {
  const view = { x: 0, y: 0, w: 286, h: 470 };
  it("does nothing when it is already in view", () => {
    expect(revealPan(view, { x: 10, y: 10, w: 200, h: 100 })).toEqual({ dx: 0, dy: 0 });
  });
  it("moves just enough to show an answer off to the right or below", () => {
    expect(revealPan(view, { x: 420, y: 100, w: 286, h: 128 })).toEqual({ dx: 420, dy: 0 });
    expect(revealPan(view, { x: 10, y: 500, w: 200, h: 100 })).toEqual({ dx: 0, dy: 130 });
  });
  it("shows the top-left first when the answer is bigger than the view", () => {
    expect(revealPan(view, { x: 50, y: 60, w: 900, h: 900 })).toEqual({ dx: 50, dy: 60 });
  });
});
