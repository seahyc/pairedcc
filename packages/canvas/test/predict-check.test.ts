import { describe, expect, it } from "vitest";
import { checkQuestion, checkTarget, holdingPrompt } from "../src/learning/check";

// Item 197 (P5, finding 9): Check me on the person's own question before its answer comes is
// predict-then-check: they write what they expect, the answer is held until they commit or skip.

const question = (state: string, extra: Record<string, unknown> = {}) => ({
  type: "card",
  text: "  Will a per-seat price put off small teams?  ",
  author: "Human",
  meta: { ask: { state, attempt: 0, contextIds: [], askedAt: 1 }, ...extra },
});
const noAsk = () => undefined;

describe("Check me on a question still waiting for its answer", () => {
  it("is a guess first, quoting the question, while it waits or is being worked on", () => {
    expect(checkTarget(question("waiting"), noAsk)).toEqual({ question: "Will a per-seat price put off small teams?", predict: true });
    expect(checkTarget(question("working"), noAsk)).toEqual({ question: "Will a per-seat price put off small teams?", predict: true });
  });
  it("is not offered once the answer has come or the ask failed, or on a card that was never asked", () => {
    expect(checkTarget(question("answered"), noAsk)).toBeNull();
    expect(checkTarget(question("failed"), noAsk)).toBeNull();
    expect(checkTarget({ ...question("waiting"), meta: {} }, noAsk)).toBeNull();
    expect(checkTarget({ ...question("waiting"), meta: { ask: "nonsense" } }, noAsk)).toBeNull();
  });
  it("is not an agent's card, an empty card, or a question already behind an open guess", () => {
    expect(checkTarget({ ...question("waiting"), author: "Paired" }, noAsk)).toBeNull();
    expect(checkTarget({ ...question("waiting"), text: " " }, noAsk)).toBeNull();
    expect(checkTarget(question("waiting", { coveredBy: "shape:p" }), noAsk, () => true)).toBeNull();
    expect(checkTarget(question("waiting", { coveredBy: "shape:p" }), noAsk, () => false)).not.toBeNull();
  });
  it("an answered question the person settled is still checked as a settled thought", () => {
    expect(checkTarget(question("answered", { settled: true }), noAsk)).toEqual({ question: "", settled: true });
  });
});

describe("the guess the person is asked for", () => {
  it("asks what they expect and why, before the answer comes", () => {
    expect(checkQuestion("Will a per-seat price put off small teams?", false, true)).toBe(
      "Before the answer comes: what do you expect for “Will a per-seat price put off small teams?”, and why? Write your guess.",
    );
    expect(checkQuestion("", false, true)).toBe("Before the answer comes: what do you expect, and why? Write your guess.");
    expect(checkQuestion("y".repeat(300), false, true)).toContain("…");
  });
});

describe("which prompt holds an answer as it lands", () => {
  const open = { id: "shape:p", type: "prompt", status: "open", meta: { check: "shape:q", predict: true } };
  it("an open guess on that question holds it", () => {
    expect(holdingPrompt([open], "shape:q")).toBe("shape:p");
  });
  it("nothing holds it once the guess is committed or skipped, for another question, or for an explain-first check", () => {
    expect(holdingPrompt([{ ...open, status: "committed" }], "shape:q")).toBeUndefined();
    expect(holdingPrompt([{ ...open, status: "skipped" }], "shape:q")).toBeUndefined();
    expect(holdingPrompt([open], "shape:other")).toBeUndefined();
    expect(holdingPrompt([{ ...open, meta: { check: "shape:q" } }], "shape:q")).toBeUndefined();
    expect(holdingPrompt([{ ...open, type: "card" }], "shape:q")).toBeUndefined();
  });
  it("a clarifying question from the agent is never held: the person has to read it to reply", () => {
    expect(holdingPrompt([open], "shape:q", { clarifying: true })).toBeUndefined();
  });
});

import { askStatusLine } from "../src/ask-rules";

describe("the state line of a question whose answer is held", () => {
  const ask = { state: "answered", agent: "Claude", askedAt: 0, answeredAt: 3500 };
  const opts = { listeners: ["Claude"], now: 4000, given: "" };
  it("says the answer came and is held for the guess, never silence", () => {
    expect(askStatusLine(ask, { ...opts, held: true }).text).toBe("Claude answered in 4s · held until you commit your guess or skip");
    expect(askStatusLine(ask, opts).text).toBe("Claude answered in 4s");
  });
});

import { askAnnouncement } from "../src/ask-rules";

describe("what a screen reader hears when the answer is held", () => {
  it("says it came and waits for the guess, not that it is under the ask", () => {
    expect(askAnnouncement("working", { state: "answered", agent: "Claude", held: true }, 1)).toBe("Claude answered. It is held until you commit your guess or skip.");
    expect(askAnnouncement("working", { state: "answered", agent: "Claude" }, 1)).toBe("Claude answered, under your ask.");
  });
});
