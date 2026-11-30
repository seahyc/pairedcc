// Browser check for item 175 (f): `canvas_overview` with format "markdown" gives the same listing as
// compact text over real MCP, one line per object and per cluster, much shorter than the JSON.
// Starts its own dev server (port 5241) unless PAIRED_URL is set:
//   node --import tsx tools/verify-overview-markdown.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5241, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  await agent.call("canvas_page", { name: "Overview as text" });
  const texts = ["Landing page test: 3 days", "Price survey: 5 days", "Concierge pilot: 2 weeks", "Fake door: 1 day"];
  for (const [i, t] of texts.entries()) await ev("(p, e, a) => p.create({ kind: 'note', x: a.x, y: 0, width: 200, text: a.t })", { x: i * 240, t });
  await ev("(p, e, a) => p.create({ kind: 'note', x: 0, y: 900, width: 200, text: a })", "Budget: one week");

  const json = await agent.call("canvas_overview", {});
  const md = await agent.call("canvas_overview", { format: "markdown" });
  const lines = String(md.markdown ?? "").split("\n");
  console.log(md.markdown);
  check("markdown is given in place of the lists", typeof md.markdown === "string" && md.objects === undefined && md.clusters === undefined, Object.keys(md));
  check("page, total and selection stay", md.page?.id === json.page.id && md.total === json.total && Array.isArray(md.selection), { page: md.page, total: md.total });
  check("one line per object, each with its ID and text", json.objects.every((o: any) => lines.some((l) => l.startsWith(`- ${o.id} `) && (!o.text || l.includes(JSON.stringify(o.text))))), json.objects.length);
  const pile = json.clusters.find((c: any) => c.count === 4);
  check("the row of four is one cluster line listing every member's ID", Boolean(pile) && lines.some((l) => pile.ids.every((id: string) => l.includes(id)) && l.includes(", 4: ")), pile?.ids);
  const jsonSize = JSON.stringify(json).length, mdSize = JSON.stringify(md).length;
  check("the markdown result is at most two thirds of the JSON's size", mdSize <= (jsonSize * 2) / 3, { jsonSize, mdSize });
  check("the default is still JSON", Array.isArray(json.objects) && json.markdown === undefined);
  await page.screenshot({ path: `${out}/overview-markdown.png` });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
  await agent.close();
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
