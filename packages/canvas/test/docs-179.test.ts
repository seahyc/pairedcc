import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Item 179 (c)-(e): facts a fresh agent had to guess in #240's attempt are written down.
const doc = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");
const row = (op: string) => doc.split("\n").find((l) => l.startsWith(`| \`${op}\` |`)) ?? "";
const startHere = doc.slice(0, doc.indexOf("## MCP"));

describe("AGENT_API answers what #240's agent guessed", () => {
  it("says in Start here how to make a heading", () => expect(startHere).toMatch(/style: "heading"/));
  it("says page switches the person's view", () => expect(row("page")).toMatch(/person's view/));
  it("says which revision resolve takes for a pick, and that reply leaves it", () => {
    expect(row("resolve")).toMatch(/picked object's own revision/);
    expect(row("resolve")).toMatch(/reply.*does not change the item's revision/);
  });
  it("says update keeps a derived card's inputs and links", () => expect(row("update")).toMatch(/`inputs`.*stay/));
});
