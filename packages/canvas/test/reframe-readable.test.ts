import { describe, expect, it } from "vitest";
import { EDGE_MARGIN, MARK_ROOM, READABLE_ZOOM, fitCamera, lastTouched, reframeCamera } from "../src/reframe";

// Item 211: a board laid out on a wide screen and opened on a phone opens where it can be read.
// tldraw's camera: screen = (page + camera) * z.
const toScreen = (c: { x: number; y: number; z: number }, x: number, y: number) => ({ x: (x + c.x) * c.z, y: (y + c.y) * c.z });
const phone = { w: 390, h: 844 };
const strip = { right: 72, bottom: 350 };
type O = { x: number; y: number; w: number; h: number; at?: number };
const union = (os: O[]) => {
  const x = Math.min(...os.map((o) => o.x)), y = Math.min(...os.map((o) => o.y));
  return { x, y, w: Math.max(...os.map((o) => o.x + o.w)) - x, h: Math.max(...os.map((o) => o.y + o.h)) - y };
};
/** The object is whole on screen, clear of the strip's column or row, a margin from every edge. */
const wholeOnScreen = (c: { x: number; y: number; z: number }, o: O) => {
  const tl = toScreen(c, o.x - MARK_ROOM, o.y), br = toScreen(c, o.x + o.w, o.y + o.h);
  const clearOfStrip = tl.x >= strip.right + EDGE_MARGIN - 0.01 || tl.y >= strip.bottom + EDGE_MARGIN - 0.01;
  return tl.x >= EDGE_MARGIN - 0.01 && tl.y >= EDGE_MARGIN - 0.01 && br.x <= phone.w - EDGE_MARGIN + 0.01 && br.y <= phone.h - EDGE_MARGIN + 0.01 && clearOfStrip;
};

// The walk behind the filing, as laid out at 1440: the first board's hints, a question, its answer
// under it and the person's comment right of the answer.
const hints: O = { x: 490, y: 150, w: 400, h: 220 };
const question: O = { x: 598, y: 428, w: 300, h: 138, at: 1000 };
const answer: O = { x: 598, y: 613, w: 340, h: 196, at: 2000 };
const comment: O = { x: 994, y: 613, w: 300, h: 105, at: 3000 };
const walk = [hints, question, answer, comment];

describe("a reframe never shows the board below a readable zoom", () => {
  it("the filing's board does not fit a phone at a readable zoom (the case to prove)", () => {
    expect(fitCamera(union(walk), phone, strip).z).toBeLessThan(READABLE_ZOOM);
  });
  it("shows the newest thing whole, at a readable zoom, clear of the tool strip", () => {
    const c = reframeCamera(union(walk), walk, phone, strip);
    expect(c.z).toBeGreaterThanOrEqual(READABLE_ZOOM);
    expect(c.z).toBeLessThanOrEqual(1);
    expect(wholeOnScreen(c, comment)).toBe(true);
  });
  it("brings what stands next to it as long as everything stays readable", () => {
    // The answer the comment is about stands 56 px to its left. At 390 the two together
    // (340 + 56 + 300 and the ✦) read only at 0.5, so the comment is shown alone (above);
    // in a 640-wide window they read together at 0.7 or more.
    const wide = { w: 640, h: 844 };
    const c = reframeCamera(union(walk), walk, wide, strip);
    expect(c.z).toBeGreaterThanOrEqual(READABLE_ZOOM);
    const tl = toScreen(c, answer.x - MARK_ROOM, answer.y), br = toScreen(c, comment.x + comment.w, comment.y + comment.h);
    expect(tl.x).toBeGreaterThanOrEqual(EDGE_MARGIN - 0.01);
    expect(br.x).toBeLessThanOrEqual(wide.w - EDGE_MARGIN + 0.01);
    expect(br.y).toBeLessThanOrEqual(wide.h - EDGE_MARGIN + 0.01);
  });
  it("leaves out a neighbour that would make it unreadable, and anything not next to it", () => {
    const far: O = { x: 3000, y: 3000, w: 300, h: 100, at: 1 };
    const c = reframeCamera(union([...walk, far]), [...walk, far], phone, strip);
    expect(c.z).toBeGreaterThanOrEqual(READABLE_ZOOM);
    expect(wholeOnScreen(c, comment)).toBe(true);
  });
  it("with no times, starts from the top-left object in reading order", () => {
    const plain = walk.map(({ at: _at, ...o }) => o);
    const c = reframeCamera(union(plain), plain, phone, strip);
    expect(c.z).toBeGreaterThanOrEqual(READABLE_ZOOM);
    expect(wholeOnScreen(c, hints)).toBe(true);
  });
  it("an object too big to read whole shows its top-left corner at the readable zoom", () => {
    const big: O = { x: 0, y: 0, w: 2000, h: 1500, at: 5 };
    const c = reframeCamera(union([big, hints]), [big, hints], phone, strip);
    expect(c.z).toBeCloseTo(READABLE_ZOOM);
    const tl = toScreen(c, big.x - MARK_ROOM, big.y);
    expect(tl.x).toBeCloseTo(EDGE_MARGIN);
    expect(tl.y).toBeCloseTo(strip.bottom + EDGE_MARGIN);
  });
  it("frames the whole board as before when it fits at a readable zoom (desktop unchanged)", () => {
    const desk = { w: 1440, h: 856 };
    expect(reframeCamera(union(walk), walk, desk, { right: 72, bottom: 350 })).toEqual(fitCamera(union(walk), desk, { right: 72, bottom: 350 }));
    const small = [{ x: 0, y: 0, w: 200, h: 80, at: 1 }];
    expect(reframeCamera(union(small), small, phone, strip)).toEqual(fitCamera(union(small), phone, strip));
  });
});

describe("when the person last touched an object", () => {
  it("is the newest of the times the board records on it", () => {
    expect(lastTouched({ createdAt: 10, updatedAt: 40 })).toBe(40);
    expect(lastTouched({ answeredAt: 50, createdAt: 5 })).toBe(50);
    expect(lastTouched({ markedAt: 70, settledAt: 60 })).toBe(70);
    expect(lastTouched({ ask: { state: "answered", askedAt: 90 }, createdAt: 1 })).toBe(90);
  });
  it("is undefined when the object carries no time", () => {
    expect(lastTouched({})).toBeUndefined();
    expect(lastTouched({ createdAt: "yesterday", ask: "x" })).toBeUndefined();
  });
});

describe("the tour, framed from its start (item 225)", () => {
  // The tour's layout: a wide heading over six 520-wide frames side by side, none with a time.
  const heading = { x: 0, y: 0, w: 1300, h: 230 };
  const frames = Array.from({ length: 6 }, (_, i) => ({ x: i * 580, y: 300, w: 520, h: 1400 }));
  const tour = [heading, ...frames];
  it("does not fit a phone or a desktop at a readable zoom whole", () => {
    expect(fitCamera(union(tour), phone, strip).z).toBeLessThan(READABLE_ZOOM);
    expect(fitCamera(union(tour), { w: 1440, h: 856 }, strip).z).toBeLessThan(READABLE_ZOOM);
  });
  it("opens at a readable zoom from its top-left, with the first frame's corner in view", () => {
    for (const screen of [phone, { w: 1440, h: 856 }]) {
      const c = reframeCamera(union(tour), tour, screen, strip);
      expect(c.z).toBeGreaterThanOrEqual(READABLE_ZOOM);
      const corner = toScreen(c, frames[0].x, frames[0].y);
      expect(corner.x).toBeGreaterThanOrEqual(0);
      expect(corner.y).toBeLessThan(screen.h);
      const tl = toScreen(c, heading.x - MARK_ROOM, heading.y);
      expect(tl.x).toBeGreaterThanOrEqual(EDGE_MARGIN - 0.01);
    }
  });
});
