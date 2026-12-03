// Browser check for item 214: the whole board (O) counts and names only what was written, not the
// first board's own hints. On a fresh first board, O must say nothing is written. Then the walk from
// the filing: ask "What should the garden grow first next spring?", four options, pick A, cross out
// B, settle the question. O must count the decided thread once, as settled (1 settled; before item
// 283 its four options also counted open, 4 open · 1 settled), not the first board's heading, subtitle and hint card, and must not name the group
// after the hint heading but by the person's question (item 215); canvas_overview names that
// cluster as O does.
// Starts its own dev server (port 5275) unless PAIRED_URL is set:
//   node --import tsx tools/verify-overview-hints.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5275, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const asked = async (q: string): Promise<string> => (await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.question === q)?.id as string | undefined, `the ask "${q}"`))!;
  /** Open O and read its totals and groups, then close it. */
  const overview = async (shot: string): Promise<{ total?: string | null; groups: (string | null | undefined)[][] }> => {
    await ev("(p, e) => void e.selectNone()");
    await page.keyboard.press("o");
    await page.waitForSelector(".overview-dialog");
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => ({
      total: document.querySelector(".overview-total")?.textContent,
      groups: [...document.querySelectorAll(".overview-group")].map((g) => [g.querySelector(".overview-label")?.textContent, g.querySelector(".overview-counts")?.textContent]),
    }));
    await page.screenshot({ path: `${out}/${shot}` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    return seen;
  };

  // 1. A fresh first board: the person has written nothing.
  await page.waitForTimeout(600);
  const fresh = await overview("overview-hints-fresh.png");
  check("on a fresh first board, O says nothing is written", fresh.total === "nothing written", fresh);

  // 2. The walk.
  await page.keyboard.press("n");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const question = "What should the garden grow first next spring?";
  await page.keyboard.type(question);
  await page.keyboard.press("Escape");
  const q = await asked(question);
  const a: any = await agent.call("canvas_answer", { id: q, alternatives: ["Peas: sown in March, cropping by June", "Lettuce: quick, but slugs", "Potatoes: one big harvest, lots of digging", "Garlic: planted in autumn instead"] });
  await page.waitForTimeout(800);
  await ev("(p, e, id) => void p.select([id])", a.answers[1].id);
  await page.keyboard.press("x");
  await ev("(p, e, id) => void p.select([id])", a.answers[0].id);
  await page.keyboard.press("p");
  await ev("(p, e, id) => void p.select([id])", q);
  await page.keyboard.press("s");
  await page.waitForTimeout(300);
  const groupOfQuestion = (await ev("(p, e, id) => { const all = e.getCurrentPageShapes(); return all.filter((s) => s.meta.seed === true).length; }", q)) as number;
  check("the first board's hints stand beside the person's question (the case to prove)", groupOfQuestion >= 3, { hints: groupOfQuestion });
  const after = await overview("overview-hints-walk.png");
  check("O counts the decided thread once, as settled (item 283), not the hints", after.total === "1 settled", after);
  check("no group in O is named after the first board's heading", after.groups.every(([label]) => label !== "Write a thought."), after.groups);
  // Item 215: the thread is named by the person's question, not by the agent's first option.
  check("O names the thread by the person's question", after.groups[0]?.[0] === question, after.groups);
  const map: any = await agent.call("canvas_overview", {});
  const labels = (map.clusters ?? []).map((c: any) => c.label);
  check("canvas_overview names no cluster after the first board's heading either", !labels.includes("Write a thought."), labels);
  check("canvas_overview's cluster names match O's", after.groups.every(([label]) => labels.includes(label)), { o: after.groups.map((g) => g[0]), agent: labels });
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  server?.stop();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${failed ? "" : ""}${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
