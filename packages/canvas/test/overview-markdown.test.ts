import { describe, expect, it } from "vitest";
import { overviewInput, overviewMarkdown } from "../src/overview";
import { toolDefs } from "../tools/tool-defs";

// Item 175 (f): `canvas_overview` with format "markdown" gives one line per object and per cluster,
// so an agent need not pipe the JSON through a script to see the board.
const result = {
  page: { id: "page:1", name: "Plans" },
  pages: [{ id: "page:1", name: "Plans" }, { id: "page:2", name: "Retro" }],
  counts: { objects: 5, byType: { card: 4, draw: 1 }, openMarks: 1 },
  selection: ["shape:b"],
  parentId: "page:1",
  total: 5,
  objects: [
    { id: "shape:a", type: "card", name: "Card", author: "Human", revision: 2, bounds: { x: 0, y: 0, w: 200, h: 80 }, mark: "picked", settled: true, text: "Landing page test: 3 days" },
    { id: "shape:b", type: "card", name: "Card", author: "Claude", revision: 0, bounds: { x: 260, y: 0, w: 200, h: 80 }, style: "quote", text: "A \"quoted\" line" },
    { id: "shape:f", type: "frame", name: "Pricing", author: "Human", revision: 1, bounds: { x: 0, y: 400, w: 600, h: 300 }, children: 3, locked: true },
    { id: "shape:c", type: "chart", name: "sum of orders by region", author: "Claude", revision: 1, bounds: { x: 700, y: 0, w: 560, h: 420 }, chart: { summary: "sum of orders by region; 48 of 48 rows" } },
    { id: "shape:l", type: "draw", name: "Draw", author: "Human", revision: 0, bounds: { x: -40, y: -40, w: 540, h: 180 }, folded: true, pick: { id: "shape:k", text: "Kraków" } },
  ],
  clusters: [
    { ids: ["shape:a", "shape:b", "shape:l"], count: 3, bounds: { x: -40, y: -40, w: 540, h: 180 }, loop: "shape:l", label: "risks" },
    { ids: ["shape:f"], count: 1, bounds: { x: 0, y: 400, w: 600, h: 300 }, label: "Pricing" },
  ],
  nextCursor: "5",
};

describe("the overview as markdown", () => {
  const md = overviewMarkdown(result);
  const lines = md.split("\n");
  it("opens with the page, the level, how many are shown and open marks", () => {
    expect(lines[0]).toBe('Page "Plans" (page:1), top level: 5 of 5 objects shown, 1 open mark. Selected: shape:b. Other pages: "Retro" (page:2).');
  });
  it("gives one line per object with id, type, author, revision, bounds and its flags and text", () => {
    expect(md).toContain('- shape:a card by Human, rev 2, at 0,0 200×80, picked, settled: "Landing page test: 3 days"');
    expect(md).toContain('- shape:b card by Claude, rev 0, at 260,0 200×80, style quote: "A \\"quoted\\" line"');
    expect(md).toContain('- shape:f frame "Pricing" by Human, rev 1, at 0,400 600×300, 3 children, locked');
    expect(md).toContain('- shape:c chart by Claude, rev 1, at 700,0 560×420: sum of orders by region; 48 of 48 rows');
    expect(md).toContain('- shape:l draw by Human, rev 0, at -40,-40 540×180, folded, pick shape:k "Kraków"');
  });
  it("gives one line per cluster with its name, loop and every member id", () => {
    expect(md).toContain('- "risks" (loop shape:l), 3: shape:a, shape:b, shape:l');
    expect(md).toContain('- "Pricing", 1: shape:f');
  });
  it("names an object that has no text by its name, such as a dataset's title", () => {
    const named = overviewMarkdown({ ...result, objects: [{ id: "shape:d", type: "dataset", name: "Café orders (synthetic)", author: "Claude", revision: 0, bounds: { x: 0, y: 0, w: 420, h: 460 } }] });
    expect(named).toContain('- shape:d dataset "Café orders (synthetic)" by Claude, rev 0, at 0,0 420×460');
  });
  it("says how many members a cluster line leaves out past the cap", () => {
    const big = overviewMarkdown({ ...result, clusters: [{ ids: ["shape:a", "shape:b"], count: 60, label: "Many" }] });
    expect(big).toContain('- "Many", 60: shape:a, shape:b, and 58 more');
  });
  it("says how to get the next page", () => {
    expect(lines.at(-1)).toBe('More: pass cursor "5".');
  });
  it("is much shorter than the JSON", () => {
    expect(md.length).toBeLessThan(JSON.stringify(result, null, 1).length / 2);
  });
  it("does not say handwriting on the person's cards, which by Human already says", () => {
    const hand = overviewMarkdown({ ...result, objects: [{ ...result.objects[0], style: "handwriting" }] });
    expect(hand).not.toContain("handwriting");
  });
  it("is chosen with format, and the tool says so", () => {
    expect(overviewInput.parse({}).format).toBe("json");
    expect(overviewInput.parse({ format: "markdown" }).format).toBe("markdown");
    expect(toolDefs.find((t) => t.name === "canvas_overview")?.description).toMatch(/format: "markdown"/);
  });
});
