import { describe, expect, it } from "vitest";
import { askBackClosed } from "../src/ask-rules";

// Item 306: answering the person's reply to a question back closes the thought it began from.
describe("askBackClosed", () => {
  const back = { id: "shape:q", meta: { questionBack: true, replyTo: "shape:thought" } };
  const thought = { id: "shape:thought", meta: { status: "open", ask: { state: "answered" } } };
  const find = (id: string) => [back, thought].find((s) => s.id === id);
  it("gives the thought a reply to the agent's question back began from, while its row is open", () => {
    expect(askBackClosed({ targetId: "shape:q" }, find, false)).toBe("shape:thought");
  });
  it("closes nothing when the reply was answered with another question back", () => {
    expect(askBackClosed({ targetId: "shape:q" }, find, true)).toBeUndefined();
  });
  it("closes nothing already resolved, and nothing for a reply to an ordinary answer or to nothing", () => {
    const resolved = { ...thought, meta: { ...thought.meta, status: "resolved" } };
    expect(askBackClosed({ targetId: "shape:q" }, (id) => (id === "shape:q" ? back : resolved), false)).toBeUndefined();
    const answer = { id: "shape:a", meta: { name: "Answer", replyTo: "shape:thought" } };
    expect(askBackClosed({ targetId: "shape:a" }, (id) => (id === "shape:a" ? answer : thought), false)).toBeUndefined();
    expect(askBackClosed({}, find, false)).toBeUndefined();
  });
});
