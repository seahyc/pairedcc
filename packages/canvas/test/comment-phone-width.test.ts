import { describe, expect, it } from "vitest";
import { UNDER_MIN_W, commentSpot, underStart, underWidth } from "../src/comment-spot";

// Item 282, on the phone layout of the filing (page units): option B of an answer stacked beside
// the person's column of cards, the visible board ending 14 px past B's right edge.
const view = { x: 290, y: 47, w: 380, h: 800 };
const option = { x: 406, maxX: 656, y: 280, maxY: 431 };

describe("a card under its targets on a narrow view (item 282)", () => {
  it("is as wide as the room from the targets' left edge to the view's right edge", () => {
    expect(underWidth(option.x, 300, view)).toBe(264);
  });

  it("so it starts at the targets' left edge instead of being pulled into the column beside them", () => {
    const w = underWidth(option.x, 300, view);
    expect(underStart(option, w, view).x).toBe(option.x);
    // The fault: a 300-wide card was pulled left to x 370, into the column ending at 374.
    expect(underStart(option, 300, view).x).toBe(370);
  });

  it("keeps its usual width when that fits, and on every view without one (agents, tests)", () => {
    expect(underWidth(100, 300, { x: 0, y: 0, w: 1200, h: 800 })).toBe(300);
    expect(underWidth(option.x, 300)).toBe(300);
  });

  it("is never narrower than the floor; then it is pulled left to fit, as before", () => {
    const w = underWidth(600, 300, view);
    expect(w).toBe(UNDER_MIN_W);
    expect(underStart({ x: 600, maxX: 660, maxY: 500 }, w, view).x).toBe(view.x + view.w - UNDER_MIN_W);
  });

  it("still goes under the targets when the spot beside them is out of the view", () => {
    const w = underWidth(option.x, 300, view);
    const under = { ...underStart(option, w, view), w, h: 72 };
    const right = { x: option.maxX + 56, y: option.y, w: 300, h: 72 };
    expect(commentSpot(right, under, view, option)).toBe(under);
  });
});
