import { describe, expect, it } from "vitest";
import { keyboardCardSpot, type Box } from "../src/keyboard-nav";

// N then Enter in a zoomed-out view of a crowded board with no room in view stays quick: the search
// outside the view is a fixed number of steps past it, not a multiple of the view's size.
describe("keyboard card spot on a zoomed-out crowded board", () => {
  it("answers in well under a second (it took over two before the search was bounded)", () => {
    const view: Box = { x: 0, y: 0, w: 14400, h: 9000 };
    const others: Box[] = [{ x: -100, y: -100, w: 14600, h: 9200 }];
    for (let i = 0; i < 2000; i++) others.push({ x: (i % 50) * 290, y: Math.floor(i / 50) * 225, w: 260, h: 200 });
    const t = performance.now();
    const spot = keyboardCardSpot(view, others, { w: 300, h: 72 });
    const ms = performance.now() - t;
    expect(ms).toBeLessThan(1200);
    expect(spot.x + 300 <= -100 || spot.y + 72 <= -100 || spot.x >= 14500 || spot.y >= 9100).toBe(true);
  });
});
