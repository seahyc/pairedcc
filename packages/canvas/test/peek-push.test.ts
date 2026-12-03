import { describe, expect, it } from "vitest";
import { peekStep } from "../src/fold";

// Item 295: a folded thread shown only because the person is on it (Tab onto it) makes room as a
// pressed line does (#356), and gives it back when it folds again.
describe("peekStep", () => {
  it("makes room when a folded thread is shown because the person is on it", () => {
    expect(peekStep({ folded: true, on: true, pushed: false })).toBe("push");
  });
  it("gives the room back when the person moves on and it folds again", () => {
    expect(peekStep({ folded: true, on: false, pushed: true })).toBe("return");
  });
  it("keeps the room, and forgets it, when the thread stops folding at all (no longer finished): it stays in view", () => {
    expect(peekStep({ folded: false, on: true, pushed: true })).toBe("keep");
    expect(peekStep({ folded: false, on: false, pushed: true })).toBe("keep");
  });
  it("does nothing twice, and nothing for a thread that is open or out of view", () => {
    expect(peekStep({ folded: true, on: true, pushed: true })).toBeUndefined();
    expect(peekStep({ folded: true, on: false, pushed: false })).toBeUndefined();
    expect(peekStep({ folded: false, on: true, pushed: false })).toBeUndefined();
  });
});
