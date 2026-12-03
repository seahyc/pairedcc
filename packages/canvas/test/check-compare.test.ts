import { describe, it, expect } from "vitest";
import { checkCompare, revealPan } from "../src/learning/check";

// Item 286: after Check me on a settled thought on a phone, the prompt says "Your thought is
// uncovered beside this: compare the two", but the thought sat above the window: only what the
// check had hidden was brought into view, and a settled thought is covered, not hidden.
describe("what is brought into view when a check is committed or skipped", () => {
  it("an answer the check held: that answer, as before", () => {
    expect(checkCompare({ revealed: ["a"], checked: "q", ownSettled: false, prompt: "p" })).toEqual(["a"]);
  });
  it("a settled thought of the person's: the thought and what they wrote", () => {
    expect(checkCompare({ revealed: [], checked: "t", ownSettled: true, prompt: "p" })).toEqual(["t", "p"]);
  });
  it("a guess committed before its answer came: nothing", () => {
    expect(checkCompare({ revealed: [], checked: "q", ownSettled: false, prompt: "p" })).toEqual([]);
  });
  it("on a phone, a thought above the window with the prompt under it comes back whole, top first", () => {
    // Visible board on a 390 x 664 phone at 100%, under the top bar and above the bottom controls.
    const view = { x: 0, y: 0, w: 286, h: 470 };
    const thought = { x: 10, y: -90, w: 250, h: 82 };
    const prompt = { x: 10, y: 10, w: 280, h: 380 };
    const box = { x: 10, y: thought.y, w: 280, h: prompt.y + prompt.h - thought.y };
    const { dy } = revealPan(view, box);
    expect(thought.y - dy).toBeGreaterThanOrEqual(view.y);
    expect(thought.y + thought.h - dy).toBeLessThanOrEqual(view.y + view.h);
  });
});
