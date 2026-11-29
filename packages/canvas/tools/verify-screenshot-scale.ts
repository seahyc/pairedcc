// Browser check for item 168 (a): a screenshot of a few objects is drawn at their own size, not
// shrunk to fit the whole page. One 240 px card renders about 290 px wide (24 px padding each
// side) on a fresh board, and must still do so once another card sits 12,000 px away; a
// screenshot of the whole page still fits within 1,600 px. Starts its own dev server (port 5238)
// unless PAIRED_URL is set:
//   node --import tsx tools/verify-screenshot-scale.ts
import { launch, mcpAgent, openCanvas, startServer } from "../eval/lib";

const server = process.env.PAIRED_URL ? undefined : await startServer(5238, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  let n = 0;
  const shot = async (input: unknown) => {
    const body = await fetch(`${base}/api/canvas/command`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId: `shot-${++n}`, sessionId: session, actor: "Verifier", command: { op: "screenshot", input } }) }).then((r) => r.json());
    if (!body.ok) throw new Error(JSON.stringify(body));
    const { width, height } = body.result as { width: number; height: number };
    return { width: Math.round(width), height: Math.round(height) };
  };
  const card = (await agent.call("canvas_create", { kind: "note", x: 0, y: 0, text: "Here" })) as { id: string; bounds: { w: number } };
  const alone = await shot({ ids: [card.id] });
  check("one card on a small board renders at its own size", Math.abs(alone.width - (card.bounds.w + 48)) <= 2, alone);
  await agent.call("canvas_create", { kind: "note", x: 12000, y: 0, text: "Far away" });
  const wide = await shot({ ids: [card.id] });
  check("the same card still renders at its own size on a wide page", Math.abs(wide.width - alone.width) <= 2 && Math.abs(wide.height - alone.height) <= 2, wide);
  const page = await shot({});
  check("the whole page is still scaled to about 1,600 px", page.width <= 1600 + 48 + 2 && page.width > 1000, page);
  check("no page errors", errors.length === 0, errors);
  await agent.close();
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
