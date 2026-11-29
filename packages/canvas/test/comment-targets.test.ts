import { describe, expect, it } from "vitest";
import { besideFor, pointsAt } from "../src/ask-rules";

// Item 164: a card the canvas placed pointing at something (a comment from C, the pink card Ask
// opens beside an agent's answer, a clicked suggestion) is about what it points at; where it
// happened to land means nothing. A card the person wrote freely is still given what sits beside it.
describe("what an ask is given besides what it points at (item 164)", () => {
  const comment = { name: "Feedback", author: "Human", targetId: "shape:a", targetIds: ["shape:a"] };
  const askCard = { name: "Ask", author: "Human", askWhenWritten: true, targetId: "shape:answer", targetIds: ["shape:answer"] };
  const free = { name: "Note", author: "Human" };
  // After its first send, a freely written card carries the targets it was sent with, but the
  // canvas never set `targetId` on it: it still was not placed pointing at anything.
  const freeSent = { name: "Note", author: "Human", targetIds: ["shape:a", "shape:b"], ask: { state: "answered", beside: ["shape:b"] } };

  it("a comment from C points at what was selected", () => {
    expect(pointsAt(comment)).toBe(true);
    expect(pointsAt(askCard)).toBe(true);
  });
  it("a card the person wrote freely points at nothing, before and after it was sent", () => {
    expect(pointsAt(free)).toBe(false);
    expect(pointsAt(freeSent)).toBe(false);
    expect(pointsAt({ ...free, targetId: "shape:a", targetIds: [] })).toBe(false);
    expect(pointsAt({ ...free, targetId: 3, targetIds: ["shape:a"] })).toBe(false);
  });
  it("a card that points at something is given nothing that only sits beside it", () => {
    expect(besideFor(comment, ["shape:b"])).toEqual([]);
    expect(besideFor(askCard, ["shape:b", "shape:c"])).toEqual([]);
  });
  it("a freely written card is still given what sits beside it", () => {
    expect(besideFor(free, ["shape:b"])).toEqual(["shape:b"]);
    expect(besideFor(freeSent, ["shape:c"])).toEqual(["shape:c"]);
  });
});
