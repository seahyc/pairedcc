// Item 226: friction from #282's focused attempt on tasks 48 and 49.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const agentApi = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");
const startHere = agentApi.slice(agentApi.indexOf("## Start here"), agentApi.indexOf("## MCP"));
const waiting = agentApi.slice(agentApi.indexOf("- **The person is waiting for an answer.**"), agentApi.indexOf("- **Look before you act.**"));

describe("(a) Start here says when looking around before an answer is worth a call", () => {
  it("with nothing given, look around only when the question points at the board", () => {
    expect(waiting).toMatch(/no `cluster`/);
    expect(waiting).toMatch(/`canvas_overview`/);
    expect(waiting).toMatch(/points at the board/);
    expect(waiting).toMatch(/stands on its own/);
  });
});

describe("(b) Start here says canvas_annotate picks its own spot", () => {
  it("the annotate row says to pass no x/y", () => {
    const row = startHere.split("\n").find((l) => l.includes("| asked for nothing"));
    expect(row).toBeDefined();
    expect(row).toMatch(/no `x`\/`y`/);
  });
});
