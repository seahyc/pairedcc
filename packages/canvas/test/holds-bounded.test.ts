import { describe, expect, it } from "vitest";
import { collectTexts } from "../src/suggest";
import { MATERIAL_LINES, materialLanguage } from "../src/thought-language";

// Item 191: reading a big frame's language for its suggestions stays cheap. Only the first lines
// are read, and the walk over what a frame holds stops once it has them.
describe("material language reads only the first lines", () => {
  it("decides on the first MATERIAL_LINES lines", () => {
    const es = Array.from({ length: MATERIAL_LINES }, () => "Cobrar por asiento en lugar de por equipo");
    const de = Array.from({ length: 5000 }, () => "Pro Platz abrechnen und nicht pro Team");
    // Read whole, the German lines would make it mixed (English); the first lines say Spanish.
    expect(materialLanguage([...es, ...de])).toBe("es");
  });
});

describe("collecting what a frame holds stops early", () => {
  // A tree of 1 frame holding 50 groups of 100 cards each.
  const children = (id: string): string[] =>
    id === "root" ? Array.from({ length: 50 }, (_, i) => `g${i}`) : id.startsWith("g") && !id.includes(":") ? Array.from({ length: 100 }, (_, j) => `${id}:c${j}`) : [];
  it("visits only as many objects as it needs", () => {
    let visits = 0;
    const texts = collectTexts(["root"], children, (id) => (visits++, id.includes(":") ? `card ${id}` : ""), 60);
    expect(texts).toHaveLength(60);
    expect(visits).toBeLessThan(80);
  });
  it("keeps reading order: depth first, as before", () => {
    expect(collectTexts(["root"], children, (id) => (id.includes(":") ? id : ""), 3)).toEqual(["g0:c0", "g0:c1", "g0:c2"]);
  });
});
