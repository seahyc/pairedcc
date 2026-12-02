import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Item 252: the working spec's implemented sections list every visible PR merged from #295 to #310.
const spec = readFileSync(new URL("../../../docs/canvas/working-spec.md", import.meta.url), "utf8");

describe("the working spec after the 1 and 2 Dec merges (item 252)", () => {
  it("names every visible PR from #295 to #310", () => {
    for (const n of [295, 296, 297, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310]) expect(spec).toContain(`#${n}`);
  });
  it("gives the latest merged full attempt as 49 of 49", () => {
    const checks = spec.split("\n").find((l) => l.startsWith("- **Checks.** `pnpm eval:canvas` writes the sprint scorecard")) ?? "";
    expect(checks).toMatch(/50 tasks/);
    expect(checks).toMatch(/49 of 49[^.]*#310/);
  });
});
