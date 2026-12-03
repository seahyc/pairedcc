import { describe, expect, it } from "vitest";
import { comparePan, heldUnderPrompt, revealPan } from "../src/learning/check";

// Item 287: on a 390 x 664 phone the guess prompt sits under the question, so the held answer went
// beside the question, past the window's edge, and the commit panned to the answer alone: the guess
// was out of view. Page units at 100%, as measured in the walk.
const view = { x: 80, y: 104, w: 286, h: 470 };
const question = { x: 80, y: 16, w: 286, h: 106 };
const promptUnder = { x: 80, y: 146, w: 286, h: 357 };
const promptBeside = { x: 660, y: 204, w: 340, h: 300 };

describe("a held answer goes under a guess prompt that sits under its question (item 287)", () => {
  it("under: the prompt starts below the question and shares its column", () => {
    expect(heldUnderPrompt(question, promptUnder)).toBe(true);
  });
  it("not when the prompt is beside the question (desktop): the answer goes under the question as before", () => {
    expect(heldUnderPrompt({ x: 336, y: 204, w: 300, h: 106 }, promptBeside)).toBe(false);
  });
  it("not without a prompt", () => {
    expect(heldUnderPrompt(question, undefined)).toBe(false);
  });
});

describe("on commit the view shows the answer with the guess above it (item 287)", () => {
  const answer = { x: 80, y: 527, w: 286, h: 174 };
  it("both fit: just enough to show both", () => {
    const small = { x: 80, y: 300, w: 286, h: 150 };
    const near = { x: 80, y: 470, w: 286, h: 90 };
    expect(comparePan(view, small, near)).toEqual(revealPan(view, { x: 80, y: 300, w: 286, h: 260 }));
  });
  it("too tall for both: the answer whole at the bottom of the view, as much of the guess as fits above", () => {
    const { dx, dy } = comparePan(view, promptUnder, answer);
    const shown = { y: view.y + dy, maxY: view.y + dy + view.h };
    expect(dx).toBe(0);
    expect(shown.maxY).toBe(answer.y + answer.h);
    expect(shown.y).toBeGreaterThan(promptUnder.y);
    expect(shown.y).toBeLessThan(promptUnder.y + promptUnder.h);
  });
  it("an answer taller than the view shows its top, as revealPan does", () => {
    const tall = { x: 80, y: 527, w: 286, h: 600 };
    expect(comparePan(view, promptUnder, tall)).toEqual(revealPan(view, tall));
  });
  it("too wide for both: the answer's columns, as before", () => {
    const beside = { x: 420, y: 16, w: 286, h: 174 };
    expect(comparePan(view, promptUnder, beside).dx).toBe(revealPan(view, beside).dx);
  });
  it("no prompt: as revealPan", () => {
    expect(comparePan(view, undefined, answer)).toEqual(revealPan(view, answer));
  });
});
