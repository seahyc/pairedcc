import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Item 254: in #310's attempt `canvas_duplicate` returned "Outcome is unknown; read before issuing a
// new request" while the tab reloaded, and the agent reported the task done without reading, so the
// copy was lost. Every "outcome unknown" message must name the read to make and say not to report
// success or retry before it; Start here must say the same.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const relays = {
  "the development relay": read("../server/relay.ts"),
  "the hosted relay": read("../../server/src/canvas/relay.ts"),
};
const unknowns = (source: string) => [...source.matchAll(/["'`]([^"'`]*[Oo]utcome (?:is )?unknown[^"'`]*)["'`]/g)].map((m) => m[1]);

describe("an outcome-unknown error names the read to make (item 254)", () => {
  for (const [name, source] of Object.entries(relays)) {
    it(`${name}: each outcome-unknown message names canvas_read and canvas_runs, and says runs are cleared on reload`, () => {
      const messages = unknowns(source);
      expect(messages.length, name).toBeGreaterThanOrEqual(2);
      for (const m of messages) {
        expect(m).toMatch(/canvas_read/);
        expect(m).toMatch(/canvas_runs/);
        expect(m).toMatch(/reload/);
      }
    });
    it(`${name}: each says not to report it done or retry before checking`, () => {
      for (const m of unknowns(source)) expect(m).toMatch(/[Dd]o not report it done or (?:retry|repeat) it/);
    });
  }
  it("Start here says what to do after an outcome-unknown error", () => {
    const start = read("../AGENT_API.md").split("## Start here")[1]?.split("\n## ")[0] ?? "";
    expect(start).toMatch(/[Oo]utcome unknown/);
    expect(start).toMatch(/[Oo]utcome unknown[^\n]*canvas_read[^\n]*canvas_runs[^\n]*reload/);
    expect(start).toMatch(/[Oo]utcome unknown[^\n]*(?:[Nn]ever|not) report[^\n]*done/);
  });
});
