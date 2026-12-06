import { describe, expect, it } from "vitest";
import { EDGE_MARGIN, MARK_ROOM, READABLE_ZOOM, readableCamera } from "../src/reframe";

// Item 237: an import is brought into view where its start can be read. Menu → Import a file showed
// a five-paragraph Markdown import on a 390 px phone at 58% (zoomToBounds of the whole first view),
// below the 0.7 floor every other framing keeps (#275), and without allowing for the tool strip.
const phone = { w: 390, h: 800 }, desk = { w: 1440, h: 856 }, strip = { right: 72, bottom: 307 };
type C = { x: number; y: number; z: number };
const at = (c: C, x: number, y: number) => ({ x: (x + c.x) * c.z, y: (y + c.y) * c.z });
const clearOfStrip = (p: { x: number; y: number }) => p.x >= strip.right + EDGE_MARGIN - 0.01 || p.y >= strip.bottom + EDGE_MARGIN - 0.01;
// The Markdown import of the filing: a 520-wide heading and sections, its first view 900 tall.
const prose = { x: 2000, y: 2000, w: 520, h: 900 };
// The CSV import of four rows: one small table.
const table = { x: 2000, y: 2000, w: 212, h: 176 };

describe("an import on a phone (item 237)", () => {
  it("would not read whole at 0.7 (the case to prove)", () => {
    expect(Math.min(1, (phone.w - strip.right - 2 * EDGE_MARGIN) / (prose.w + MARK_ROOM), (phone.h - 2 * EDGE_MARGIN) / prose.h)).toBeLessThan(READABLE_ZOOM);
  });
  it("shows its start at 0.7: the heading's top-left corner in view, clear of the tool strip", () => {
    const c = readableCamera(prose, phone, strip);
    expect(c.z).toBeCloseTo(READABLE_ZOOM, 5);
    const tl = at(c, prose.x - MARK_ROOM, prose.y);
    expect(tl.x).toBeGreaterThanOrEqual(EDGE_MARGIN - 0.01);
    expect(tl.y).toBeGreaterThanOrEqual(EDGE_MARGIN - 0.01);
    expect(tl.x).toBeLessThan(phone.w);
    expect(clearOfStrip(tl)).toBe(true);
  });
  it("shows a small import whole, never past 100%", () => {
    const c = readableCamera(table, phone, strip);
    expect(c.z).toBeLessThanOrEqual(1);
    const tl = at(c, table.x - MARK_ROOM, table.y), br = at(c, table.x + table.w, table.y + table.h);
    expect(tl.x).toBeGreaterThanOrEqual(EDGE_MARGIN - 0.01);
    expect(br.x).toBeLessThanOrEqual(phone.w - EDGE_MARGIN + 0.01);
    expect(br.y).toBeLessThanOrEqual(phone.h - EDGE_MARGIN + 0.01);
    expect(clearOfStrip(tl)).toBe(true);
  });
});

describe("an import at 1440", () => {
  it("shows the whole first view when it reads at 0.7 or more, never past 100%", () => {
    const c = readableCamera(prose, desk, strip);
    expect(c.z).toBeGreaterThanOrEqual(READABLE_ZOOM);
    expect(c.z).toBeLessThanOrEqual(1);
    const tl = at(c, prose.x - MARK_ROOM, prose.y), br = at(c, prose.x + prose.w, prose.y + prose.h);
    expect(tl.y).toBeGreaterThanOrEqual(EDGE_MARGIN - 0.01);
    expect(br.y).toBeLessThanOrEqual(desk.h - EDGE_MARGIN + 0.01);
    expect(clearOfStrip(tl)).toBe(true);
  });
});
