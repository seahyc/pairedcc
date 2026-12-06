import { describe, expect, it } from "vitest";
import { EDGE_MARGIN, READABLE_ZOOM, fitCamera, readableCamera, reframeCamera } from "../src/reframe";

// Item 271: a reframe kept the board 16 px from the canvas's bottom edge, but the undo and zoom bars
// sit there (on a 390 x 664 phone from y 608), so the newest card framed on a board opened on a phone
// ran under the zoom bar. `floor` is where those controls begin; the board stays a margin above it.
const toScreen = (c: { x: number; y: number; z: number }, x: number, y: number) => ({ x: (x + c.x) * c.z, y: (y + c.y) * c.z });
const phone = { w: 390, h: 664 };
const strip = { right: 72, bottom: 351, floor: 608 };
type O = { x: number; y: number; w: number; h: number; at?: number };
const bottomOf = (c: { x: number; y: number; z: number }, o: O) => toScreen(c, o.x, o.y + o.h).y;

// The walk behind the filing, as laid out at 1440: a thought, a question, three options and a
// comment on option A, sitting under option B.
const thought: O = { x: 598, y: 175, w: 300, h: 138, at: 1000 };
const question: O = { x: 598, y: 338, w: 300, h: 105, at: 2000 };
const a: O = { x: 598, y: 490, w: 250, h: 127, at: 3000 };
const b: O = { x: 868, y: 490, w: 250, h: 82, at: 3001 };
const c: O = { x: 1138, y: 490, w: 250, h: 105, at: 3002 };
const comment: O = { x: 905, y: 630, w: 300, h: 105, at: 4000 };
const walk = [thought, question, a, b, c, comment];
const page = { x: 598, y: 175, w: 790, h: 560 };

describe("a reframe keeps the board above the bottom controls", () => {
  it("the newest card on a phone ends a margin above the zoom bar", () => {
    const cam = reframeCamera(page, walk, phone, strip);
    expect(cam.z).toBeGreaterThanOrEqual(READABLE_ZOOM);
    expect(bottomOf(cam, comment)).toBeLessThanOrEqual(strip.floor - EDGE_MARGIN + 0.01);
  });
  it("a fitted board ends a margin above the controls too", () => {
    const tall = { x: 0, y: 0, w: 200, h: 900 };
    const cam = fitCamera(tall, phone, strip);
    expect(bottomOf(cam, tall)).toBeLessThanOrEqual(strip.floor - EDGE_MARGIN + 0.01);
  });
  it("a box read from its top-left (an import, a group from the overview) leaves room above the controls", () => {
    const box = { x: 0, y: 0, w: 260, h: 560 };
    const cam = readableCamera(box, phone, strip);
    expect(bottomOf(cam, box)).toBeLessThanOrEqual(strip.floor - EDGE_MARGIN + 0.01);
  });
  it("without a floor, the canvas's own edge is the limit, as before", () => {
    const tall = { x: 0, y: 0, w: 200, h: 900 };
    const cam = fitCamera(tall, phone, { right: 72, bottom: 351 });
    expect(bottomOf(cam, tall)).toBeGreaterThan(strip.floor - EDGE_MARGIN + 0.01);
    expect(bottomOf(cam, tall)).toBeLessThanOrEqual(phone.h - EDGE_MARGIN + 0.01);
  });
});
