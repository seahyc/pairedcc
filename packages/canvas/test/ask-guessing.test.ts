import { describe, expect, it } from "vitest";
import { isOpenCheckPrompt } from "../src/learning/check";
import { buildPrompt } from "../tools/resident-prompt";

// Item 204: an ask says when the person is guessing first, and the person's own Check me prompt is
// never given as the ask's context (it is their private guess, hidden until they commit).

describe("isOpenCheckPrompt", () => {
  const guess = { type: "prompt", meta: { check: "shape:q", predict: true, createdBy: "Human" }, props: { status: "open" } };
  it("is true for an open guess-first prompt and an open explain-first Check me prompt", () => {
    expect(isOpenCheckPrompt(guess)).toBe(true);
    expect(isOpenCheckPrompt({ type: "prompt", meta: { check: "shape:answer", createdBy: "Human" }, props: { status: "open" } })).toBe(true);
  });
  it("is false once the person committed or skipped it: then it is theirs to share", () => {
    expect(isOpenCheckPrompt({ ...guess, props: { status: "committed" } })).toBe(false);
    expect(isOpenCheckPrompt({ ...guess, props: { status: "skipped" } })).toBe(false);
  });
  it("is false for an agent's learning prompt (no check), a card, or a card that names a check", () => {
    expect(isOpenCheckPrompt({ type: "prompt", meta: { createdBy: "Verifier" }, props: { status: "open" } })).toBe(false);
    expect(isOpenCheckPrompt({ type: "card", meta: {} })).toBe(false);
    expect(isOpenCheckPrompt({ type: "card", meta: { check: "shape:q" }, props: { status: "open" } })).toBe(false);
  });
});

describe("the resident agent's prompt for an ask whose person is guessing first", () => {
  const ask = { question: "Will a per-seat price put off small teams?", targets: [] };
  it("says the person is guessing and to answer once, as usual", () => {
    const prompt = buildPrompt({ ...ask, guessing: true });
    expect(prompt).toMatch(/guessing what you will say/);
    expect(prompt).toMatch(/answer as usual, once/);
  });
  it("says nothing of it otherwise", () => {
    expect(buildPrompt(ask)).not.toMatch(/guess/);
  });
});
