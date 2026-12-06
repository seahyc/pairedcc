// Browser check for item 187 (b): a question the person writes on its own a little under the cards
// it is about (past the 60 px group gap) is given those cards. The person writes two travel options
// side by side and, under them, "Which is quicker door to door?", as eval task 44 lays them out,
// and sends it. The ask must give both options as its group, each above the card, with
// `clusterNearest`, and the board outlines them while the ask is worked on, so the person sees
// what the agent was given. A question written above the cards, or far under them, is given
// nothing. Starts its own dev server (port 5243) unless PAIRED_URL is set:
//   node --import tsx tools/verify-ask-nearest.ts [screenshot dir]
import { ASK_REACH, CLUSTER_GAP } from "../src/arrangement";
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5243, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { context, page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const note = async (x: number, y: number, width: number, text: string) => idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: a.width, text: a.text })", { x, y, width, text }));
  const gapTo = (q: string, ids: string[]): Promise<number> => ev("(p, e, a) => { const q = e.getShapePageBounds(a.q); return Math.round(Math.min(...a.ids.map((id) => { const b = e.getShapePageBounds(id); return Math.hypot(Math.max(0, b.x - q.maxX, q.x - b.maxX), Math.max(0, b.y - q.maxY, q.y - b.maxY)); }))); }", { q, ids }) as Promise<number>;
  const send = async (id: string) => {
    await ev("(p, e, id) => void p.select([id])", id);
    await page.waitForTimeout(200);
    await page.keyboard.press("ControlOrMeta+Enter");
    return until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === id), "the ask") as Promise<any>;
  };
  await agent.call("canvas_page", { name: "Travel" });
  const cards = [await note(0, 0, 260, "Train: 2 hours, city centre to city centre"), await note(300, 0, 260, "Flight: 1 hour in the air, plus 90 minutes at the airports")];
  const q = await note(0, 200, 320, "Which is quicker door to door?");
  const gap = await gapTo(q, cards);
  check(`the question sits under the options past the group gap (${CLUSTER_GAP} px) and within reach (${ASK_REACH} px)`, gap > CLUSTER_GAP && gap <= ASK_REACH, { gap });
  const view = await send(q);
  const cl = view.cluster ?? [];
  check("the ask is given both options as its group", cl.length === 2 && cards.every((id) => cl.some((m: any) => m.id === id)), { cluster: cl.map((m: any) => [m.text, m.relation]), targets: (view.targets ?? []).length });
  check("each option is said to be above the question", cl.length > 0 && cl.every((m: any) => m.relation === "above"));
  check("the ask says the question stands on its own just after the group", view.clusterNearest === true, { clusterNearest: view.clusterNearest });
  await agent.call("canvas_ask_status", { id: q, state: "working", note: "comparing the two" });
  await ev("(p, e) => void e.selectNone()");
  await ev("(p, e, ids) => void e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 160, targetZoom: 1, immediate: true })", [...cards, q]);
  await page.waitForTimeout(500);
  const drawn: any = await ev("(p, e, ids) => { const el = document.querySelector('.ask-group'); if (!el) return { ok: false, why: 'no group outline' }; const r = el.getBoundingClientRect(); const inside = (id) => { const b = e.getShapePageBounds(id), a = e.pageToScreen({ x: b.x, y: b.y }), z = e.pageToScreen({ x: b.maxX, y: b.maxY }); return a.x >= r.left - 2 && a.y >= r.top - 2 && z.x <= r.right + 2 && z.y <= r.bottom + 2; }; return { ok: ids.every(inside), r: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }; }", cards);
  check("while it is worked on, the board outlines the options the agent was given", drawn.ok, drawn);
  await page.screenshot({ path: `${out}/ask-nearest.png` });
  // Above the options: a question comes after what it is about, so nothing under it is taken.
  await agent.call("canvas_page", { name: "Above" });
  const cards2 = [await note(0, 200, 260, "Train: 2 hours"), await note(300, 200, 260, "Flight: 1 hour plus the airports")];
  const above = await note(0, 0, 320, "Which is quicker?");
  const gap2 = await gapTo(above, cards2);
  const v2 = await send(above);
  check("a question written above the options is given no group", gap2 > CLUSTER_GAP && !(v2.cluster ?? []).length, { gap: gap2, cluster: v2.cluster });
  // Far under them: past the reach.
  await agent.call("canvas_page", { name: "Far" });
  const cards3 = [await note(0, 0, 260, "Train: 2 hours"), await note(300, 0, 260, "Flight: 1 hour plus the airports")];
  const far = await note(0, 400, 320, "Which is quicker?");
  const gap3 = await gapTo(far, cards3);
  const v3 = await send(far);
  check("a question written far under them is given no group", gap3 > ASK_REACH && !(v3.cluster ?? []).length, { gap: gap3, cluster: v3.cluster });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
  await agent.close();
  await context.close();
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
