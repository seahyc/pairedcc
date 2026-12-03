import { describe, expect, it } from "vitest";
import { versionsToFetch } from "../src/history-changes";

// Item 299: Earlier versions fetches only the rows in view, and the version kept just before the
// oldest of them (to describe it), never every kept revision.
const kept = (n: number, big: number[] = []) =>
  Array.from({ length: n }, (_, i) => ({ revision: n - i, sizeBytes: big.includes(n - i) ? 3 * 1024 * 1024 : 5000 }));

describe("which kept versions Earlier versions fetches", () => {
  it("fetches the rows in view and the one kept before the oldest of them", () => {
    expect(versionsToFetch(kept(30), new Set([30, 29, 28, 27, 26]), new Set())).toEqual([30, 29, 28, 27, 26, 25]);
  });
  it("fetches nothing already fetched or on its way", () => {
    expect(versionsToFetch(kept(30), new Set([30, 29, 28]), new Set([30, 29, 28, 27]))).toEqual([]);
    expect(versionsToFetch(kept(30), new Set([27, 26]), new Set([30, 29, 28, 27]))).toEqual([26, 25]);
  });
  it("scrolled to the bottom: the oldest row needs no version before it", () => {
    expect(versionsToFetch(kept(30), new Set([3, 2, 1]), new Set())).toEqual([3, 2, 1]);
  });
  it("compares with the version kept before, after thinning (not revision − 1)", () => {
    const thinned = [{ revision: 40, sizeBytes: 10 }, { revision: 31, sizeBytes: 10 }, { revision: 12, sizeBytes: 10 }];
    expect(versionsToFetch(thinned, new Set([40]), new Set())).toEqual([40, 31]);
  });
  it("leaves out versions too large to fetch just to describe them", () => {
    // 9 is too large: neither 9 nor 10 (which compares with 9) can say what changed.
    expect(versionsToFetch(kept(10, [9]), new Set([10, 9]), new Set())).toEqual([]);
    expect(versionsToFetch(kept(10, [9]), new Set([10, 9, 8]), new Set())).toEqual([8, 7]);
  });
  it("fetches nothing while no row is in view", () => {
    expect(versionsToFetch(kept(30), new Set(), new Set())).toEqual([]);
  });
});
