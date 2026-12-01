import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { toolDefs } from "../tools/tool-defs";

// Keeps README.md and AGENT_API.md true to the tool definitions: a tool, operation
// or input field added without documentation fails here.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const agentApi = read("../AGENT_API.md");
const readme = read("../README.md");

/** Rows of the HTTP operations table, keyed by op, with the row's text. */
function operationRows(doc: string) {
  const rows = new Map<string, string>();
  for (const line of doc.split("\n")) {
    const m = /^\| `([a-z_]+)` \|(.*)\|$/.exec(line);
    if (m) rows.set(m[1], m[2]);
  }
  return rows;
}

describe("agent documentation", () => {
  it("names every MCP tool in AGENT_API.md", () => {
    expect(toolDefs.map((t) => t.name).filter((name) => !agentApi.includes(`\`${name}\``))).toEqual([]);
  });

  it("states the right number of tools in README.md", () => {
    const m = /The (\d+) tools/.exec(readme);
    expect(m, "README.md should say how many tools there are").not.toBeNull();
    expect(Number(m![1])).toBe(toolDefs.length);
  });

  it("has a row in the operations table for every operation", () => {
    const rows = operationRows(agentApi);
    expect(toolDefs.flatMap((t) => (t.op && !rows.has(t.op) ? [t.op] : []))).toEqual([]);
  });

  it("documents every input field of every operation", () => {
    const missing: string[] = [];
    for (const t of toolDefs)
      for (const field of Object.keys(t.input))
        if (!agentApi.includes(`\`${field}\``) && !operationRows(agentApi).get(t.op ?? "")?.includes(field))
          missing.push(`${t.name}.${field}`);
    expect(missing).toEqual([]);
  });

  it("documents the data fields that read and get return", () => {
    const fields = ["dataset", "widget", "stale", "rowCount", "rowsInView", "datasetVersion"];
    expect(fields.filter((f) => !agentApi.includes(`\`${f}\``))).toEqual([]);
  });

  it("does not point at one machine's absolute paths", () => {
    expect((readme + agentApi).match(/\/Users\/[a-z]+\/\S*/g) ?? []).toEqual([]);
  });
});

describe("AGENT_API.md starts with what most tasks need (item 135)", () => {
  const start = /\n## Start here\n([\s\S]*?)\n## /.exec(agentApi)?.[1] ?? "";
  const slug = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9 -]/g, "").trim().replace(/ /g, "-");
  const anchors = new Set([...agentApi.matchAll(/^#{1,4} (.+)$/gm)].map((m) => slug(m[1])));
  it("is the first section, and short", () => {
    expect(start, "AGENT_API.md should have a Start here section").not.toBe("");
    expect(/^## (.+)$/m.exec(agentApi)?.[1]).toBe("Start here");
    expect(new TextEncoder().encode(start).length).toBeLessThanOrEqual(3000);
  });
  it("names only tools that exist", () => {
    const names = new Set(toolDefs.map((t) => t.name));
    expect([...start.matchAll(/`(canvas_[a-z_]+)`/g)].map((m) => m[1]).filter((n) => !names.has(n))).toEqual([]);
  });
  it("covers the common loop", () => {
    for (const tool of ["canvas_asks", "canvas_answer", "canvas_overview", "canvas_read", "canvas_undo_run"]) expect(start).toContain(`\`${tool}\``);
  });
  it("says a feedback item that is an Ask is answered with canvas_answer, not a reply", () => {
    // A fresh agent that stopped at Start here would otherwise reply and leave the Ask waiting.
    expect(start).toMatch(/item with an `ask` field[^.]*`canvas_answer`/);
  });
  it("says in one table which tool answers what (item 175 (f))", () => {
    // Reply, annotate and answer were spread over several paragraphs: one row each, in Start here.
    const rows = start.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("| ") && !/^\|[- |]+\|$/.test(l));
    const row = (tool: string) => rows.find((r) => r.includes(`\`${tool}\``));
    expect(row("canvas_answer")).toMatch(/ask/i);
    expect(row("canvas_reply")).toMatch(/comment/i);
    expect(row("canvas_annotate")).toBeTruthy();
    expect(new Set([row("canvas_answer"), row("canvas_reply"), row("canvas_annotate")]).size).toBe(3);
  });
  it("says to answer in the language the person wrote in (item 189)", () => {
    // A fresh agent skimming Start here for a Chinese question found the rule only deep in Asks.
    expect(start).toMatch(/`canvas_answer`[^.]*language the person wrote in/);
  });
  it("says `group` names the pile, not the card asked about (item 192)", () => {
    // A fresh agent read `group: "Plan A: ..."` as the question being about plan A; the warning
    // was only deep in Asks.
    expect(start).toMatch(/`group`[^.]*first words[^.]*not[^.]*about/);
  });
  it("says a `held` answer is the person guessing first, answered once (item 199)", () => {
    // A fresh agent found the guess-first case only deep in Asks, and was unsure it was meant to
    // answer while the person's Check me prompt was open.
    expect(start).toMatch(/`held`[^.]*guess[^.]*once/);
  });
  it("the Asks field table lists `guessing` (item 204)", () => {
    expect(agentApi).toMatch(/\| `guessing` \|[^\n]*held[^\n]*commit/);
  });
  it("links only to sections that exist", () => {
    const links = [...start.matchAll(/\]\(#([a-z0-9-]+)\)/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((l) => !anchors.has(l))).toEqual([]);
  });
  it("says how to put a note on a group, and whether it joins it (item 171)", () => {
    // A fresh agent asked for a note on "the group called risks" could not tell what to target.
    const annotate = toolDefs.find((t) => t.name === "canvas_annotate")!.description;
    expect(annotate).toMatch(/group[^.]*(loop|frame)/i);
    expect(agentApi).toMatch(/note on a group[^.]*`canvas_annotate`[^.]*`targetId`[^.]*loop/i);
    expect(agentApi).toMatch(/not a member of (its|the group's) cluster/i);
  });
  it("gives the overview's clusters and drawn loops their own paragraphs (item 171)", () => {
    expect(agentApi).toMatch(/^Clusters: /m);
    expect(agentApi).toMatch(/^Drawn loops: /m);
  });
  it("puts the prototype sections after the core ones (item 136)", () => {
    // An agent reading from the top meets overview, asks and the feedback queue before any prototype.
    const headings = [...agentApi.matchAll(/^### (.+)$/gm)].map((m) => ({ name: m[1], at: m.index! }));
    const http = agentApi.indexOf("\n## HTTP");
    const mcp = headings.filter((h) => h.at < http);
    const firstPrototype = mcp.findIndex((h) => /prototype/i.test(h.name));
    expect(firstPrototype).toBeGreaterThan(0);
    expect(mcp.slice(firstPrototype).filter((h) => !/prototype/i.test(h.name)).map((h) => h.name)).toEqual([]);
    for (const core of ["Overview, then detail", "Asks", "The feedback queue"]) expect(mcp.slice(0, firstPrototype).map((h) => h.name)).toContain(core);
  });
});
