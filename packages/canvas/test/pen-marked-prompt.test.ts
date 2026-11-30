import { describe, expect, it } from "vitest";
import { buildPrompt } from "../tools/resident-prompt";

// Item 177 (a): the resident agent is told which object the person marked with the pen.
describe("the resident prompt names what a pen mark is drawn over", () => {
  it("says so on the circled target and not on its neighbour", () => {
    const prompt = buildPrompt({
      id: "q",
      question: "When would the one I circled ship?",
      targets: [
        { id: "a", type: "card", author: "Human", text: "Plan A: ships in March", relation: "above", beside: true },
        { id: "b", type: "card", author: "Human", text: "Plan B: ships in June", relation: "above", beside: true, penMark: "m" },
      ],
      cluster: [{ id: "m", type: "draw", author: "Human", text: "A pen mark drawn over “Plan B: ships in June”", over: ["b"], relation: "above" }],
    } as any);
    const a = prompt.split("\n").find((l) => l.includes("Plan A: ships"))!;
    const b = prompt.split("\n").find((l) => l.includes('"""Plan B: ships'))!;
    expect(b).toMatch(/marked with the pen/);
    expect(a).not.toMatch(/marked with the pen/);
  });
});
