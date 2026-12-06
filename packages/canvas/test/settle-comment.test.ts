import { describe, expect, it } from "vitest";
import { settledMeta } from "../src/settled";

// Item 302: S on the person's own open comment also closes it (resolved by the person), so a
// decided thread can fold; S again reopens a comment that S closed. Anything else only settles.
const comment = (extra: Record<string, unknown> = {}) => ({ role: "annotation", author: "Human", status: "open", name: "Feedback", ...extra });

describe("settling a comment", () => {
  it("closes the person's open comment, resolved by the person", () => {
    expect(settledMeta(comment(), true, 1000)).toEqual({
      role: "annotation", author: "Human", status: "resolved", name: "Feedback · resolved",
      settled: true, settledAt: 1000, resolvedBy: "Human", resolvedAt: 1000, resolvedBySettle: true,
    });
  });
  it("reopens a comment that settling closed", () => {
    expect(settledMeta(settledMeta(comment(), true, 1000), false, 2000)).toEqual(comment());
  });
  it("leaves a comment closed in the queue closed when unsettled", () => {
    const closed = comment({ status: "resolved", name: "Feedback · resolved", resolvedBy: "Walker", resolvedAt: 500 });
    const settled = settledMeta(closed, true, 1000);
    expect(settled).toEqual({ ...closed, settled: true, settledAt: 1000 });
    expect(settledMeta(settled, false, 2000)).toEqual(closed);
  });
  it("does not close an agent's comment or reply", () => {
    const agent = { role: "annotation", author: "Walker", status: "open" };
    expect(settledMeta(agent, true, 1000)).toEqual({ ...agent, settled: true, settledAt: 1000 });
  });
  it("only settles a card that is not a comment", () => {
    expect(settledMeta({ author: "Human" }, true, 1000)).toEqual({ author: "Human", settled: true, settledAt: 1000 });
    expect(settledMeta({ author: "Human", settled: true, settledAt: 1000 }, false, 2000)).toEqual({ author: "Human" });
  });
});
