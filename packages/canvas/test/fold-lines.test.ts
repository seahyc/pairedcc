import { describe, it, expect } from "vitest";
import { foldLine, oneLine } from "../src/fold";

// Item 258: an option on dimensions is several lines (headline, then "Cost: Medium" and so on).
// Folded to one line, they ran together ("cold in March Cost: Medium"), reading as one sentence.
describe("a folded thread's line keeps an answer's lines apart", () => {
  const option = "B · Berlin: central, cold in March\nCost: Medium\nWeather: Cold";
  it("joins lines with a middle dot", () => {
    expect(oneLine(option)).toBe("B · Berlin: central, cold in March · Cost: Medium · Weather: Cold");
  });
  it("drops blank lines and spaces at line ends, and leaves one-line text as it is", () => {
    expect(oneLine("  First \n\n  Second  ")).toBe("First · Second");
    expect(oneLine("Just one line")).toBe("Just one line");
  });
  it("the picked option on the folded line reads its dimensions apart from its headline", () => {
    const line = foldLine("Which city for the offsite?", [
      { text: "A · Lisbon\nCost: Low", meta: {} },
      { text: option, meta: { mark: "picked" } },
    ]);
    expect(line.answer).toBe("B · Berlin: central, cold in March · Cost: Medium · Weather: Cold");
  });
  it("a question written on two lines folds to one readable line too", () => {
    expect(foldLine("Pricing\nShould we charge per seat?", []).question).toBe("Pricing · Should we charge per seat?");
  });
});
