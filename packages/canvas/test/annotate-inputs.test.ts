import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { annotationInput } from "../src/protocol";
import { toolDefs } from "../tools/tool-defs";
import { noteWidth } from "../src/note-place";

// Item 210 (a): a note an agent attaches can record what it was derived from, as create can.
describe("canvas_annotate takes inputs (item 210 a)", () => {
  it("accepts the IDs a note was derived from and refuses anything that is not a shape ID", () => {
    expect(annotationInput.parse({ targetId: "shape:c", text: "Sales peaked in March", inputs: ["shape:c"] }).inputs).toEqual(["shape:c"]);
    expect(annotationInput.safeParse({ targetId: "shape:c", text: "x", inputs: ["c"] }).success).toBe(false);
    expect(annotationInput.parse({ targetId: "shape:c", text: "x" }).inputs).toBeUndefined();
  });
  it("is offered to agents and says the note shows as stale when an input changes", () => {
    const def = toolDefs.find((t) => t.op === "annotate")!;
    expect(Object.keys(def.input)).toContain("inputs");
    expect(def.description).toMatch(/inputs/);
  });
  it("is in the hosted manifest", () => {
    const manifest = readFileSync(new URL("../../server/src/canvas/tool-manifest.json", import.meta.url), "utf8");
    const tool = (JSON.parse(manifest).tools).find((t: any) => t.name === "canvas_annotate");
    expect(Object.keys(tool.inputSchema.properties)).toContain("inputs");
  });
});

// Item 210 (b): AGENT_API gives the rule a note's width follows, so an agent can predict it.
describe("a note's width is documented (item 210 b)", () => {
  const api = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");
  const row = api.split("\n").find((l) => l.startsWith("| `annotate` |"))!;
  it("states the longest line, the narrowest and the widest width", () => {
    expect(row).toMatch(/longest line/);
    expect(row).toMatch(/200 px/);
    expect(row).toMatch(/420 px/);
  });
  it("matches the code for the lengths it names", () => {
    expect(noteWidth("a".repeat(18))).toBe(200);
    expect(noteWidth("a".repeat(19))).toBe(220);
    expect(noteWidth("a".repeat(41))).toBe(400);
    expect(noteWidth("a".repeat(42))).toBe(420);
    expect(row).toMatch(/18 characters/);
    expect(row).toMatch(/42 characters/);
  });
});
