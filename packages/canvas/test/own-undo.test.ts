import { describe, expect, it } from "vitest";
import { calmSeedIds, isFirstBoardHint } from "../src/calm-ids";
import { keepProgress } from "../src/own-undo";
import { explainFailure } from "../tools/resident-prompt";

describe("keepProgress: undo never puts a question back to before its answer", () => {
  const waiting = { state: "waiting", attempt: 0 }, answered = { state: "answered", attempt: 0 };
  it("keeps the answer's progress and the closed row, and takes back the rest", () => {
    expect(keepProgress({ ask: answered, status: "resolved", resolvedBy: "Claude", resolvedAt: 5, name: "new" }, { ask: waiting, status: "open", name: "old" })).toEqual({
      ask: answered, status: "resolved", resolvedBy: "Claude", resolvedAt: 5, name: "old",
    });
  });
  it("drops a stale row state the question no longer has", () => {
    expect(keepProgress({ ask: waiting }, { status: "resolved" })).toEqual({ ask: waiting });
  });
  it("lets the person undo their own Resolve when the ask has not moved", () => {
    const restored = { ask: answered, status: "open" };
    expect(keepProgress({ ask: answered, status: "resolved" }, restored)).toBe(restored);
  });
  it("leaves cards that were never asked alone", () => {
    const restored = { name: "old" };
    expect(keepProgress({ name: "new" }, restored)).toBe(restored);
  });
});

describe("isFirstBoardHint", () => {
  const page = "page:one", id = calmSeedIds(page).title;
  it("is one of the first board's own cards, untouched", () => {
    expect(isFirstBoardHint({ id, parentId: page, meta: { seed: true } })).toBe(true);
  });
  it("is not a hint the person wrote over, a tour card or a thought", () => {
    expect(isFirstBoardHint({ id, parentId: page, meta: { seed: true, updatedAt: 1 } })).toBe(false);
    expect(isFirstBoardHint({ id: "shape:tour", parentId: page, meta: { seed: true } })).toBe(false);
    expect(isFirstBoardHint({ id, parentId: page, meta: {} })).toBe(false);
  });
});

describe("explainFailure: plain words on the board", () => {
  const raw = 'Claude exited with 1: {"type":"result","is_error":true,"api_error_status":401,"result":"Failed to authenticate. API Error: 401 OAuth access token has expired"}';
  it("says the sign-in stopped, and tries once more", () => {
    expect(explainFailure(raw)).toEqual({ say: "Claude is signed out on the computer that answers. Sign in to Claude there, then press Retry.", retry: true });
  });
  it("does not try again on a usage limit", () => {
    expect(explainFailure("API Error: 429 usage limit reached").retry).toBe(false);
  });
  it("never shows raw text", () => {
    for (const text of [raw, "Unreadable reply from Claude", '{"x":1}', "Claude took longer than 90 seconds"]) expect(explainFailure(text).say).not.toMatch(/[{}"]|exited/);
  });
});
