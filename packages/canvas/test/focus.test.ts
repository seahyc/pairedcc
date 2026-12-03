import { describe, expect, it } from "vitest";
import { focusBox, focusJoins, focusMembers, focusRoot } from "../src/focus";

const board = [
  { id: "frame", type: "frame", ask: false },
  { id: "card", type: "card", ask: false },
  { id: "ask", type: "card", ask: true },
  { id: "a", type: "card", ask: false, replyTo: "ask" },
  { id: "b", type: "card", ask: false, replyTo: "ask" },
  { id: "ask2", type: "card", ask: true },
  { id: "c", type: "card", ask: false, replyTo: "ask2" },
  { id: "comment", type: "card", ask: false, replyTo: "card" },
];
const byId = (id: string) => board.find((s) => s.id === id);
const pick = (...ids: string[]) => ids.map((id) => byId(id)!);

describe("focus (F)", () => {
  it("focuses a selected frame", () => {
    expect(focusRoot(pick("frame"), byId)).toBe("frame");
  });
  it("focuses the thread of a selected ask or answer", () => {
    expect(focusRoot(pick("ask"), byId)).toBe("ask");
    expect(focusRoot(pick("b"), byId)).toBe("ask");
    expect(focusRoot(pick("ask", "a", "b"), byId)).toBe("ask");
  });
  it("leaves F to the Frame tool for anything else", () => {
    expect(focusRoot([], byId)).toBeUndefined();
    expect(focusRoot(pick("card"), byId)).toBeUndefined();
    // A reply to a plain card is not a thread.
    expect(focusRoot(pick("comment"), byId)).toBeUndefined();
    // Two threads at once, or a thread and something else, is not one thing to focus on.
    expect(focusRoot(pick("a", "c"), byId)).toBeUndefined();
    expect(focusRoot(pick("ask", "card"), byId)).toBeUndefined();
    expect(focusRoot(pick("frame", "card"), byId)).toBeUndefined();
  });
  it("keeps the ask and every answer in view, or the frame", () => {
    expect(focusMembers(byId("ask")!, board)).toEqual(["ask", "a", "b"]);
    expect(focusMembers(byId("frame")!, board)).toEqual(["frame"]);
  });
  it("keeps what the person wrote during focus in view, and the answers to it (item 281)", () => {
    const more = [...board, { id: "new", type: "card", ask: true }, { id: "d", type: "card", ask: false, replyTo: "new" }, { id: "e", type: "card", ask: false, replyTo: "d" }];
    expect(focusMembers(byId("ask")!, more, ["new"])).toEqual(["ask", "new", "a", "b", "d"]);
    expect(focusMembers(byId("frame")!, more, ["new"])).toEqual(["frame", "new", "d"]);
    // A joined card that was deleted since is simply gone; a stray id adds nothing.
    expect(focusMembers(byId("ask")!, board, ["gone"])).toEqual(["ask", "a", "b"]);
    // An object marked as the agent's after it was created leaves again.
    expect(focusMembers(byId("ask")!, [...more, { id: "late", type: "frame", ask: false, agent: true }], ["new", "late"])).toEqual(["ask", "new", "a", "b", "d"]);
    // Other threads stay dimmed.
    expect(focusMembers(byId("ask")!, more, ["new"])).not.toContain("c");
  });
  it("joins a shape created during focus only when the person made it (item 281)", () => {
    expect(focusJoins({ meta: {} }, true)).toBe(true);
    expect(focusJoins({ meta: { author: "Human" } }, true)).toBe(true);
    // An agent's card, wherever it lands, is not the person's writing; answers join by replyTo.
    expect(focusJoins({ meta: { createdBy: "Claude" } }, true)).toBe(false);
    expect(focusJoins({ meta: { author: "Claude" } }, true)).toBe(false);
    // With no focus, nothing joins.
    expect(focusJoins({ meta: {} }, false)).toBe(false);
  });
  it("draws one rectangle around them with a margin", () => {
    expect(focusBox([{ x: 0, y: 0, maxX: 100, maxY: 50 }, { x: 40, y: 80, maxX: 300, maxY: 120 }], 10)).toEqual({ x: -10, y: -10, w: 320, h: 140 });
    expect(focusBox([])).toBeUndefined();
  });
});
