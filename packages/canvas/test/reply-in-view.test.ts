import { describe, expect, it } from "vitest";
import { landedAnswers, replyLandings } from "../src/ask-rules";

// Item 228: an agent's reply to a comment lands where the person can see it, as an answer does (#87).
const comment = { id: "shape:c", meta: { role: "annotation", author: "Human", status: "open", targetIds: ["shape:card"] } };
const reply = (at: number, over: Record<string, unknown> = {}) => ({ id: `shape:r${at}`, meta: { role: "annotation", author: "Claude", replyTo: "shape:c", createdAt: at, ...over } });

describe("a reply to a comment lands like an answer (item 228)", () => {
  it("an agent's reply to a comment is a landing on that comment, at the time it was made", () => {
    expect(replyLandings([comment, reply(1000)])).toEqual([{ id: "shape:c", answeredAt: 1000 }]);
  });
  it("the newest reply on a comment counts once", () => {
    expect(replyLandings([comment, reply(1000), reply(2000)])).toEqual([{ id: "shape:c", answeredAt: 2000 }]);
  });
  it("answers to an ask are left to the ask's own landing, and the person's own replies are not landings", () => {
    const ask = { id: "shape:q", meta: { ask: { state: "answered" } } };
    const answer = { id: "shape:a", meta: { author: "Claude", replyTo: "shape:q", createdAt: 500 } };
    expect(replyLandings([ask, answer, comment, reply(900, { author: "Human" })])).toEqual([]);
  });
  it("goes through the same landing rule: new, recent, once", () => {
    const seen = new Set<string>();
    const now = 10_000;
    expect(landedAnswers(replyLandings([comment, reply(now - 100)]), seen, now)).toEqual(["shape:c"]);
    expect(landedAnswers(replyLandings([comment, reply(now - 100)]), seen, now)).toEqual([]);
  });
});
