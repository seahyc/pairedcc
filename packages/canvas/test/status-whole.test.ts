import { describe, expect, it } from "vitest";
import { askStatusLine } from "../src/ask-rules";

// Item 173: a state line that says what to do next is kept whole (never cut to one line), whatever
// its tone: on paired.cc the no-listener lines are "waiting" but are the person's only instruction.
describe("which state lines are kept whole (item 173)", () => {
  const now = 100_000, base = { state: "waiting" as const, attempt: 0, contextIds: [], askedAt: now - 5000 };
  const whole = (line: { tone: string; whole?: boolean }) => line.whole === true;
  it("the hosted no-listener lines say what to do: whole", () => {
    expect(whole(askStatusLine(base, { listeners: null, hosted: true, now, given: "" }))).toBe(true);
    expect(whole(askStatusLine(base, { listeners: null, hosted: true, now, given: "", recent: { actor: "Claude", at: now - 3000 } }))).toBe(true);
  });
  it("failed and nobody lines are whole", () => {
    expect(whole(askStatusLine({ ...base, state: "failed", error: "no data" }, { listeners: [], now, given: "" }))).toBe(true);
    expect(whole(askStatusLine(base, { listeners: [], now, given: "" }))).toBe(true);
    expect(whole(askStatusLine(base, { listeners: [], hosted: true, now, given: "" }))).toBe(true);
  });
  it("waiting for a named agent, working and answered lines may be cut to one", () => {
    expect(whole(askStatusLine(base, { listeners: ["Claude"], now, given: "" }))).toBe(false);
    expect(whole(askStatusLine({ ...base, state: "working", startedAt: now - 1000 }, { listeners: ["Claude"], now, given: "" }))).toBe(false);
    expect(whole(askStatusLine({ ...base, state: "answered", answeredAt: now }, { listeners: ["Claude"], now, given: "" }))).toBe(false);
  });
});
