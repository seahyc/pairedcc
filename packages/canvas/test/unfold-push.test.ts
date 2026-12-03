import { describe, expect, it } from "vitest";
import { pushesFor, returnsOnFold, unfoldPushes } from "../src/grow-push";

// Item 292: a thread the person unfolds pushes down what was written in the room its line freed.
// The folded line of "Should we move the team offsite to March?" at 390,311 (300 x 30); unfolded,
// the question is 106 tall and its options run to 545.
const line = { x: 390, y: 311, w: 380, h: 30 };
const thread = [
  { x: 390, y: 311, w: 300, h: 106 },
  { x: 390, y: 463, w: 250, h: 82 },
  { x: 660, y: 463, w: 250, h: 82 },
  { x: 930, y: 463, w: 250, h: 59 },
];

describe("unfoldPushes", () => {
  it("pushes a card written under the line down by the thread's extra height, keeping the gap under the line", () => {
    const next = { id: "next", x: 390, y: 375, w: 300, h: 73 };
    const pushes = unfoldPushes(line, thread, [next]);
    // The gap the person left under the line (375 - 341 = 34) is kept under the thread (545 + 34).
    expect(pushes.get("next")).toBe(545 - 341);
    expect(next.y + pushes.get("next")!).toBe(545 + 34);
  });
  it("brings the column under a pushed card along, and leaves what is beside or above alone", () => {
    const others = [
      { id: "next", x: 390, y: 375, w: 300, h: 73 },
      { id: "optA", x: 390, y: 494, w: 250, h: 59 },
      { id: "optB", x: 660, y: 494, w: 250, h: 59 },
      { id: "far", x: 390, y: 900, w: 300, h: 60 },
      { id: "beside", x: 1300, y: 375, w: 200, h: 60 },
      { id: "above", x: 390, y: 200, w: 300, h: 60 },
    ];
    const pushes = unfoldPushes(line, thread, others);
    expect([...pushes.keys()].sort()).toEqual(["next", "optA", "optB"]);
    expect(new Set(pushes.values())).toEqual(new Set([204]));
  });
  it("pushes nothing when nothing sits in the thread's room", () => {
    expect(unfoldPushes(line, thread, [{ id: "below", x: 390, y: 700, w: 300, h: 60 }]).size).toBe(0);
  });
  it("never pushes what overlaps the folded line itself", () => {
    expect(unfoldPushes(line, thread, [{ id: "on", x: 500, y: 320, w: 100, h: 40 }]).size).toBe(0);
  });
  it("leaves the growing card's rule as it was", () => {
    const pushes = pushesFor({ x: 0, y: 0, w: 100, h: 50 }, { x: 0, y: 0, w: 100, h: 150 }, [{ id: "b", x: 0, y: 80, w: 100, h: 40 }]);
    expect(pushes.get("b")).toBe(100);
  });
});

describe("returnsOnFold", () => {
  it("brings back up what the unfold pushed and the person has not moved since", () => {
    const pushed = { next: { dy: 204, y: 579 }, moved: { dy: 204, y: 698 } };
    const now = new Map([["next", 579], ["moved", 760]]);
    expect(returnsOnFold(pushed, now)).toEqual(new Map([["next", -204]]));
  });
  it("skips what is gone", () => {
    expect(returnsOnFold({ gone: { dy: 10, y: 50 } }, new Map()).size).toBe(0);
  });
  it("reads nothing from a malformed record", () => {
    expect(returnsOnFold("nonsense", new Map([["a", 1]])).size).toBe(0);
    expect(returnsOnFold({ a: { dy: "x", y: 1 } }, new Map([["a", 1]])).size).toBe(0);
  });
});
