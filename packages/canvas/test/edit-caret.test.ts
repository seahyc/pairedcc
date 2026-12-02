import { describe, expect, it } from "vitest";
import { editCaret } from "../src/edit-caret";

// Item 264: double-clicking into a card with words selected them all, so the first key typed
// replaced the whole thought.
describe("where the caret goes when a card is opened for editing (item 264)", () => {
  it("selects all in an empty card, as a new card has always done", () => {
    expect(editCaret("", true)).toBe("all");
    expect(editCaret("   \n ", false)).toBe("all");
  });
  it("puts the caret where the card was clicked when it holds words", () => {
    expect(editCaret("My own careful thought", true)).toBe("point");
  });
  it("puts the caret at the end when it holds words and the pointer is not on it (Enter on a selected card)", () => {
    expect(editCaret("My own careful thought", false)).toBe("end");
  });
});
