import { describe, expect, it } from "vitest";
import { crowdFolded, foldLine, foldedSaved, foldedShown, threadAttachments, threadFinished, type ThreadState } from "../src/fold";

// Item 220: a folded thread never leaves a comment pointing at nothing. The person comments on
// option A ("Which parks though?"), picks B and moves on: the thread used to fold and hide A while
// the comment and its arrow stayed, pointing at empty space.
const ask = { id: "shape:q", type: "card", meta: { ask: { state: "answered" } } };
const A = { id: "shape:a", type: "card", meta: { role: "annotation", author: "Claude", status: "open", replyTo: "shape:q", targetId: "shape:q" } };
const B = { id: "shape:b", type: "card", meta: { role: "annotation", author: "Claude", status: "open", replyTo: "shape:q", targetId: "shape:q", mark: "picked" } };
const comment = (status: string, over: Record<string, unknown> = {}) => ({
  id: "shape:c", type: "card", meta: { role: "annotation", author: "Human", status, targetId: "shape:a", targetIds: ["shape:a"], ...over },
});
const arrow = { id: "shape:arrow", type: "arrow", meta: { fromId: "shape:c", toId: "shape:a", relation: "feedback" } };
const members = new Set(["shape:q", "shape:a", "shape:b"]);

describe("what hangs off a thread (item 220)", () => {
  it("a comment on one of its answers, and the comment's arrow, belong to the thread", () => {
    const got = threadAttachments(members, [ask, A, B, comment("resolved"), arrow]);
    expect([...got.ids].sort()).toEqual(["shape:arrow", "shape:c"]);
    expect(got.comments).toBe(1);
    expect(got.open).toBe(0);
  });
  it("an open comment of the person's on it is counted as open", () => {
    expect(threadAttachments(members, [ask, A, B, comment("open"), arrow]).open).toBe(1);
  });
  it("an agent's open note on an answer is not something the person left open", () => {
    const note = comment("open", { author: "Claude" });
    expect(threadAttachments(members, [ask, A, B, note]).open).toBe(0);
  });
  it("a question of the person's about one of its answers is not folded away with it, but its arrow is", () => {
    const reply = { id: "shape:r", type: "card", meta: { role: "annotation", author: "Claude", status: "open", replyTo: "shape:c", targetId: "shape:c" } };
    const got = threadAttachments(members, [ask, A, B, comment("open", { ask: { state: "waiting" } }), arrow, reply]);
    expect(got.asks).toEqual(["shape:c"]);
    expect([...got.ids]).toEqual(["shape:arrow"]);
    expect(got.open).toBe(0);
  });
  it("a comment about the thread and something outside it stays out", () => {
    const both = comment("resolved", { targetIds: ["shape:a", "shape:elsewhere"] });
    expect(threadAttachments(members, [ask, A, B, both, arrow]).ids.size).toBe(0);
  });
  it("a card with no targets is not a comment", () => {
    const free = { id: "shape:f", type: "card", meta: { targetIds: [] } };
    expect(threadAttachments(members, [ask, A, B, free]).ids.size).toBe(0);
  });
});

describe("a thread with an open comment does not fold (item 220)", () => {
  const answers = [A.meta, B.meta];
  it("is not finished while the person's comment on it is open, though B is picked", () => {
    expect(threadFinished(ask.meta, answers)).toBe(true);
    expect(threadFinished(ask.meta, answers, true)).toBe(false);
    expect(foldedSaved(ask.meta, answers, true)).toBe(false);
    expect(foldedShown(ask.meta, answers, false, true)).toBe(false);
  });
  it("still folds when the person folds it themselves", () => {
    expect(foldedSaved({ ...ask.meta, fold: "folded" }, answers, true)).toBe(true);
  });
  it("is never folded to make room", () => {
    const threads: ThreadState[] = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, askedAt: i, state: "answered", answers: 2, finished: false, choice: undefined, touched: false, blocked: i === 0 }));
    const folded = crowdFolded(threads);
    expect(folded.has("t0")).toBe(false);
    expect(folded.has("t1")).toBe(true);
  });
  it("the folded line says how many comments it holds", () => {
    expect(foldLine("Q?", [{ text: "B", meta: { mark: "picked" } }], false, 2).comments).toBe(2);
    expect(foldLine("Q?", [{ text: "B", meta: { mark: "picked" } }]).comments ?? 0).toBe(0);
  });
});
