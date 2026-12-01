import { describe, expect, it } from "vitest";
import { heldByGuess } from "../src/learning/check";

// Item 201: only an answer held behind an open guess-first prompt is "held until you commit your
// guess". An answer the person put away to explain from memory is not held behind a guess.

const prompts: Record<string, { type: string; status: string; meta: Record<string, unknown> }> = {
  "shape:guess": { type: "prompt", status: "open", meta: { check: "shape:q", predict: true } },
  "shape:explain": { type: "prompt", status: "open", meta: { check: "shape:a" } },
  "shape:done": { type: "prompt", status: "committed", meta: { check: "shape:q", predict: true } },
  "shape:lesson": { type: "prompt", status: "open", meta: { learning: true } },
};
const lookup = (id: string) => prompts[id];

describe("an answer held behind a guess", () => {
  it("is held when an open guess-first prompt holds it", () => {
    expect(heldByGuess([{ meta: { revealAfter: "shape:guess" } }], lookup)).toBe(true);
  });
  it("is not held behind a guess when an explain-first check put it away", () => {
    expect(heldByGuess([{ meta: { revealAfter: "shape:explain" } }], lookup)).toBe(false);
  });
  it("is not held once the guess is committed", () => {
    expect(heldByGuess([{ meta: { revealAfter: "shape:done" } }], lookup)).toBe(false);
  });
  it("is not held behind a guess by a learning prototype prompt", () => {
    expect(heldByGuess([{ meta: { revealAfter: "shape:lesson" } }], lookup)).toBe(false);
  });
  it("is not held when nothing hides it, or its prompt is gone", () => {
    expect(heldByGuess([{ meta: {} }, { meta: { revealAfter: "shape:missing" } }], lookup)).toBe(false);
  });
  it("is held when any one of several options is held behind a guess", () => {
    expect(heldByGuess([{ meta: {} }, { meta: { revealAfter: "shape:guess" } }], lookup)).toBe(true);
  });
});
