import { describe, expect, it } from "vitest";
import { announceState, askAnnouncement, askStatusLine, retryLabel } from "../src/ask-rules";

const answered = { state: "answered", attempt: 0, contextIds: [], askedAt: 1000, answeredAt: 2000, agent: "Probe agent" } as const;
const opts = { listeners: [] as string[], now: 5000, given: "" };

describe("an answered ask whose answer is gone (item 219)", () => {
  it("still says answered while an answer is on the board", () => {
    expect(askStatusLine(answered, { ...opts, gone: false })).toMatchObject({ tone: "done", text: "Probe agent answered in 1s" });
  });
  it("says the answer is gone, whole, with Retry, when none is left", () => {
    const line = askStatusLine(answered, { ...opts, gone: true });
    expect(line.tone).toBe("failed");
    expect(line.text).toBe("Probe agent's answer is gone: undone or deleted.");
    expect("whole" in line && line.whole).toBe(true);
    expect(retryLabel(line)).toBe("Retry");
  });
  it("is only about answered asks: a waiting or failed ask has no answer to lose", () => {
    expect(askStatusLine({ ...answered, state: "waiting" }, { ...opts, listeners: ["Probe agent"], gone: true }).tone).toBe("waiting");
    expect(askStatusLine({ ...answered, state: "failed", error: "timed out" }, { ...opts, gone: true }).text).toBe("No answer: timed out");
  });
  it("is announced once, as news, and answered again when the answer comes back", () => {
    expect(announceState(answered, 5000, true)).toBe("gone");
    expect(announceState(answered, 5000, false)).toBe("answered");
    expect(askAnnouncement("answered", { ...answered, state: "gone" }, 0)).toBe("Probe agent's answer is gone: undone or deleted. Retry is under the ask.");
    expect(askAnnouncement("gone", { ...answered, state: "gone" }, 0)).toBeUndefined();
    expect(askAnnouncement("gone", { ...answered, state: "answered" }, 2)).toBe("Probe agent answered with 2 options, under your ask.");
  });
});
