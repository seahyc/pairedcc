import { describe, it, expect } from "vitest";
import { answersGoingWith } from "../src/delete-answers";

// Item 285: deleting a question left its three options on the board, answering nothing.
const q = { id: "q", type: "card", meta: { createdBy: "Human", ask: { state: "answered" } } };
const option = (id: string, meta: Record<string, unknown> = {}) => ({
  id, type: "card", meta: { createdBy: "Verifier", role: "annotation", replyTo: "q", targetId: "q", answeredAt: 1, ...meta },
});

describe("which answers go with a deleted question", () => {
  it("its agent's untouched answers, including crossed-out ones", () => {
    const shapes = [q, option("a", { mark: "rejected" }), option("b"), option("c")];
    expect(answersGoingWith(new Set(["q"]), shapes).sort()).toEqual(["a", "b", "c"]);
  });
  it("nothing when the deleted card has no answers, or nothing is deleted", () => {
    expect(answersGoingWith(new Set(["x"]), [q, option("a")])).toEqual([]);
    expect(answersGoingWith(new Set(), [q, option("a")])).toEqual([]);
  });
  it("keeps an answer the person picked, settled, edited, or is checking themselves on", () => {
    const shapes = [q, option("a", { mark: "picked" }), option("b", { settled: true }), option("c", { wordsEditedAt: 5 }), option("d", { revealAfter: "p" }), option("e")];
    expect(answersGoingWith(new Set(["q"]), shapes)).toEqual(["e"]);
  });
  it("keeps an answer something on the board is about: a comment, a note or a follow-up question", () => {
    const comment = { id: "k", type: "card", meta: { createdBy: "Human", targetIds: ["a"] } };
    const follow = { id: "f", type: "card", meta: { createdBy: "Human", replyTo: "b", ask: { state: "waiting" } } };
    expect(answersGoingWith(new Set(["q"]), [q, option("a"), option("b"), option("c"), comment, follow])).toEqual(["c"]);
  });
  it("takes an answer whose comment is deleted with it", () => {
    const comment = { id: "k", type: "card", meta: { createdBy: "Human", targetIds: ["a"] } };
    expect(answersGoingWith(new Set(["q", "k"]), [q, option("a"), comment])).toEqual(["a"]);
  });
  it("never takes the person's own cards that point at the question", () => {
    const mine = { id: "m", type: "card", meta: { createdBy: "Human", replyTo: "q", targetId: "q" } };
    const theirs = { id: "t", type: "card", meta: { createdBy: "Human", replyTo: "q", answeredAt: 1 } };
    expect(answersGoingWith(new Set(["q"]), [q, mine, theirs, option("a")])).toEqual(["a"]);
  });
  it("leaves answers already being deleted out of the list", () => {
    expect(answersGoingWith(new Set(["q", "a"]), [q, option("a"), option("b")])).toEqual(["b"]);
  });
});
