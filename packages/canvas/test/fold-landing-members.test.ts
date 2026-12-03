import { describe, expect, it } from "vitest";
import { foldedWithSelection, foldLandingShift, landingMemberIds } from "../src/fold";

// Item 304: what the person was looking at when a thread folded includes what folds with it
// (their comments on its options and the replies to those), not only the question and answers.
describe("what of a thread counts as looked at when it folds", () => {
  const shapes = [
    { id: "q", meta: {} },
    { id: "a", meta: { replyTo: "q" } },
    { id: "b", meta: { replyTo: "q" } },
    { id: "comment", meta: { targetIds: ["b"] } },
    { id: "reply", meta: { replyTo: "comment" } },
    { id: "elsewhere", meta: {} },
  ];
  it("is the question, its answers and what folds with it", () => {
    expect(landingMemberIds("q", shapes, new Set(["comment", "reply"]))).toEqual(["q", "a", "b", "comment", "reply"]);
  });
  it("is never anything that does not fold with it", () => {
    expect(landingMemberIds("q", shapes, new Set())).not.toContain("elsewhere");
  });
  it("so a view on the comment under option B brings the folded line into view", () => {
    const view = { x: 0, y: 900, w: 300, h: 500 };
    const line = { x: 10, y: 120, w: 300, h: 40 };
    const options = [{ x: 10, y: 300, w: 280, h: 160 }, { x: 10, y: 480, w: 280, h: 160 }];
    const comment = [{ x: 10, y: 920, w: 280, h: 100 }];
    expect(foldLandingShift(line, options, view)).toBe(0);
    expect(foldLandingShift(line, [...options, ...comment], view)).toBe(900 - 120 + 16);
  });
});

describe("a fold with something selected", () => {
  const members = ["q", "a", "b", "comment", "reply"];
  it("counts as on the thread when nothing is selected", () => {
    expect(foldedWithSelection([], members)).toBe(true);
  });
  it("counts as on the thread when what is selected folded with it (the comment just resolved)", () => {
    expect(foldedWithSelection(["comment"], members)).toBe(true);
  });
  it("does not when something else is selected: the person is elsewhere", () => {
    expect(foldedWithSelection(["elsewhere"], members)).toBe(false);
    expect(foldedWithSelection(["comment", "elsewhere"], members)).toBe(false);
  });
});
