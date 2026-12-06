import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Item 250: friction from #310's attempt on task 40. The annotate row did not say what an explicit
// x, y does: whether the note keeps its arrow, and whether a spot that covers something is refused.
const api = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");
const row = api.split("\n").find((l) => l.startsWith("| `annotate` |")) ?? "";

describe("AGENT_API on canvas_annotate with x and y (item 250)", () => {
  it("says the note goes exactly there and keeps its arrow to the target", () => {
    expect(row).toMatch(/With `x` and `y`[^.]*exactly there[^.]*arrow/);
  });
  it("says nothing is checked for room, so it can cover something, and placed still says the side", () => {
    expect(row).toMatch(/With `x` and `y`[^|]*not checked for room[^|]*`placed`/);
  });
});
