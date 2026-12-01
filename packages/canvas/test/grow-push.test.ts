import { describe, expect, it } from "vitest";
import { pushDeltas, pushesFor } from "../src/grow-push";

// Item 229: a card that grows while the person writes in it never slides under the card below.
const box = (x: number, y: number, w = 300, h = 73) => ({ x, y, w, h });
const item = (id: string, x: number, y: number, w = 300, h = 73) => ({ id, ...box(x, y, w, h) });
const grown = (b: { x: number; y: number; w: number; h: number }, h: number) => ({ ...b, h });

describe("what a growing card pushes down", () => {
  it("pushes the card it now covers down by the growth, keeping the gap between them", () => {
    const before = box(850, 480);
    const pushes = pushesFor(before, grown(before, 238), [item("second", 850, 600)]);
    expect(pushes).toEqual(new Map([["second", 165]]));
  });
  it("pushes nothing while the card grows into empty space", () => {
    const before = box(850, 480);
    expect(pushesFor(before, grown(before, 100), [item("second", 850, 600)]).size).toBe(0);
    expect(pushesFor(before, grown(before, 238), []).size).toBe(0);
  });
  it("pushes nothing when the card gets shorter or stays the same", () => {
    const before = box(850, 480, 300, 238);
    expect(pushesFor(before, grown(before, 73), [item("second", 850, 740)]).size).toBe(0);
    expect(pushesFor(before, before, [item("second", 850, 720)]).size).toBe(0);
  });
  it("leaves what sits beside or above alone, even when it is low enough to be reached", () => {
    const before = box(850, 480);
    const others = [item("right", 1180, 560), item("left", 500, 600), item("above", 850, 380)];
    expect(pushesFor(before, grown(before, 300), others).size).toBe(0);
  });
  it("pushes a card that only partly sits under it", () => {
    const before = box(850, 480);
    expect(pushesFor(before, grown(before, 238), [item("offset", 1100, 600)])).toEqual(new Map([["offset", 165]]));
  });
  it("never moves what it already overlapped before it grew", () => {
    const before = box(850, 480);
    expect(pushesFor(before, grown(before, 238), [item("under", 900, 520, 100, 40)]).size).toBe(0);
  });
  it("carries the column below along, so the pushed card never lands on the next one", () => {
    const before = box(850, 480);
    const others = [item("second", 850, 600), item("third", 850, 720), item("far", 850, 2000), item("beside", 1300, 700)];
    expect(pushesFor(before, grown(before, 238), others)).toEqual(new Map([["second", 165], ["third", 165]]));
  });
  it("moves a card in the column only when what comes down would reach it", () => {
    const before = box(850, 480);
    // The third card is 300 px below the second: pushing the second 165 px does not reach it.
    const others = [item("second", 850, 600), item("third", 850, 973)];
    expect(pushesFor(before, grown(before, 238), others)).toEqual(new Map([["second", 165]]));
  });
  it("follows the column sideways: what the pushed card reaches comes too, though the grown card never would", () => {
    const before = box(850, 480);
    const others = [item("second", 850, 600, 500), item("under-second", 1250, 700)];
    expect(pushesFor(before, grown(before, 238), others)).toEqual(new Map([["second", 165], ["under-second", 165]]));
  });
  it("treats edges that only touch as clear", () => {
    const before = box(850, 480);
    expect(pushesFor(before, grown(before, 120), [item("touching", 850, 600)]).size).toBe(0);
    expect(pushesFor(before, grown(before, 238), [item("edge", 1150, 600)]).size).toBe(0);
  });
});

describe("one edit, a line at a time", () => {
  it("measured from where the edit began, the gap is kept whole however the card grew", () => {
    const base = box(850, 480);
    // 73 → 106 reaches nothing (gap 47); 73 → 139 reaches the second card: pushed 66, not 33.
    const others = [item("second", 850, 600)];
    expect(pushesFor(base, grown(base, 106), others).size).toBe(0);
    expect(pushesFor(base, grown(base, 139), others)).toEqual(new Map([["second", 66]]));
  });
  it("moves each neighbour by what is still owed, and back up when words come out", () => {
    expect(pushDeltas(new Map([["second", 66]]), new Map())).toEqual(new Map([["second", 66]]));
    expect(pushDeltas(new Map([["second", 99]]), new Map([["second", 66]]))).toEqual(new Map([["second", 33]]));
    expect(pushDeltas(new Map([["second", 66]]), new Map([["second", 66]])).size).toBe(0);
    // Back below the gap: the card returns to where it stood, and no further.
    expect(pushDeltas(new Map(), new Map([["second", 66]]))).toEqual(new Map([["second", -66]]));
  });
});
