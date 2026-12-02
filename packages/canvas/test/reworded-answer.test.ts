import { describe, it, expect } from "vitest";
import { answeredEarlier, rewordedReason } from "../src/ask-rules";

// Item 251: rewording an answered question sends it again, and the earlier answer must say
// that it answered the earlier words, so it is not read as an answer to the new ones.
describe("an answer to a question the person has since reworded", () => {
  it("names the words it answered once the question says something else", () => {
    expect(answeredEarlier("Should we raise prices this year?", "Should we raise prices next year instead?")).toBe("Should we raise prices this year?");
  });
  it("is not flagged while the question still says what it answered", () => {
    expect(answeredEarlier("Should we raise prices this year?", "Should we raise prices this year?")).toBeUndefined();
  });
  it("ignores spacing and line breaks the person changed without changing a word", () => {
    expect(answeredEarlier("Should we raise\nprices this year?", "  Should we raise prices   this year? ")).toBeUndefined();
  });
  it("says nothing for an answer made before answers recorded their question, or a question that is gone or empty", () => {
    expect(answeredEarlier(undefined, "Anything?")).toBeUndefined();
    expect(answeredEarlier(42, "Anything?")).toBeUndefined();
    expect(answeredEarlier("Anything?", undefined)).toBeUndefined();
    expect(answeredEarlier("Anything?", "   ")).toBeUndefined();
    expect(answeredEarlier("   ", "Anything?")).toBeUndefined();
  });
  it("gives a reason in the stale flag's words, quoting the earlier question", () => {
    expect(rewordedReason("Should we raise prices this year?")).toBe("answered the earlier question “Should we raise prices this year?”");
  });
  it("keeps a long earlier question to one readable line", () => {
    const long = `Should we ${"really ".repeat(40)}raise prices?`;
    const reason = rewordedReason(long);
    expect(reason.length).toBeLessThanOrEqual(160);
    expect(reason.endsWith("…”")).toBe(true);
  });
});
