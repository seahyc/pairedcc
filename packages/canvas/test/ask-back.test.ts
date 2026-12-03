import { describe, expect, it } from "vitest";
import { askStatusLine, askedBack, isQuestionBack } from "../src/ask-rules";

// Item 303: when the agent asks back, the board says it is the person's turn.
describe("isQuestionBack", () => {
  it("is a card the agent placed as a question back", () => {
    expect(isQuestionBack({ questionBack: true, replyTo: "shape:a" })).toBe(true);
    // Boards from before the mark: the answer named "Question" under an ask.
    expect(isQuestionBack({ name: "Question", replyTo: "shape:a" })).toBe(true);
  });
  it("is not an answer, an option or a card of the person's named Question", () => {
    expect(isQuestionBack({ name: "Answer", replyTo: "shape:a" })).toBe(false);
    expect(isQuestionBack({ name: "Option A", option: "A", replyTo: "shape:a" })).toBe(false);
    expect(isQuestionBack({ name: "Question" })).toBe(false);
  });
});

describe("askedBack", () => {
  const q = { id: "shape:q", meta: { questionBack: true, replyTo: "shape:a", answeredAt: 2 } };
  it("gives the question back of the latest round that nobody has replied to", () => {
    expect(askedBack([q], new Set())).toBe("shape:q");
  });
  it("is nothing once the person replied to it, or when a later round answered", () => {
    expect(askedBack([q], new Set(["shape:q"]))).toBeUndefined();
    const later = { id: "shape:n", meta: { name: "Answer", replyTo: "shape:a", answeredAt: 3 } };
    expect(askedBack([q, later], new Set())).toBeUndefined();
  });
  it("is nothing for an ordinary answer", () => {
    expect(askedBack([{ id: "shape:n", meta: { name: "Answer", replyTo: "shape:a", answeredAt: 2 } }], new Set())).toBeUndefined();
  });
});

describe("the state line after a question back", () => {
  const ask = { state: "answered", agent: "Claude", askedAt: 0, answeredAt: 1000 };
  const opts = { listeners: ["Claude"], now: 5000, given: "" };
  it("says the agent asked back and how to reply", () => {
    expect(askStatusLine(ask, { ...opts, askedBack: true }).text).toBe("Claude asked you back in 1s · Reply on its question");
  });
  it("reads as before for an answer", () => {
    expect(askStatusLine(ask, opts).text).toBe("Claude answered in 1s");
  });
});
