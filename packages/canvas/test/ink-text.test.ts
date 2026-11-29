import { describe, expect, it } from "vitest";
import { inkText } from "../src/ask-rules";

// Item 154: a pen mark given with an ask says what it is drawn over, not "(Draw, no text)".
describe("a pen mark, in words", () => {
  it("names what it is drawn over", () => {
    expect(inkText(["Speed"])).toBe("A pen mark drawn over “Speed”");
    expect(inkText(["Rent", "Card fees"])).toBe("A pen mark drawn over “Rent” and “Card fees”");
  });
  it("names at most three and counts the rest", () => {
    expect(inkText(["A", "B", "C", "D", "E"])).toBe("A pen mark drawn over “A”, “B”, “C” and 2 more");
    expect(inkText(["A", "B", "C"])).toBe("A pen mark drawn over “A”, “B” and “C”");
  });
  it("clips a long name to one short line", () => {
    const got = inkText(["word ".repeat(30)]);
    expect(got.length).toBeLessThan(90);
    expect(got).toMatch(/…”$/);
  });
  it("says so when it is drawn over nothing", () => {
    expect(inkText([])).toBe("A pen mark, drawn over nothing with words");
  });
});
