// Browser check for item 171: what AGENT_API and canvas_annotate say about a note on a group holds.
// The person circles two cards with the pen and writes "risks" on the loop's line; an agent
// annotates the loop (the cluster's `loop` ID). The note's arrow is bound to the loop, the note
// covers none of the person's cards, and it is not a member of the loop's cluster.
// Starts its own dev server (port 5237) unless PAIRED_URL is set:
//   node --import tsx tools/verify-group-note.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5237, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const hits = (a: any, b: any) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const note = async (text: string, x: number, y: number, width = 180) => idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: a.width, text: a.text })", { text, x, y, width }));
  await agent.call("canvas_page", { name: "Group note" });
  const cards = [await note("Vendor contract ends in March", 0, 0), await note("Only Dana knows the billing code", 236, 0)];
  const box: any = await ev("(p, e, ids) => { const b = e.getShapesPageBounds(ids); return { x: b.x, y: b.y, w: b.w, h: b.h }; }", cards);
  const ring = { cx: box.x + box.w / 2, cy: box.y + box.h / 2, rx: box.w / 2 + 50, ry: box.h / 2 + 70 };
  await ev("(p, e, r) => { e.selectNone(); e.zoomToBounds({ x: r.cx - r.rx, y: r.cy - r.ry - 80, w: 2 * r.rx, h: 2 * r.ry + 320 }, { inset: 120, immediate: true }); }", ring);
  await page.waitForTimeout(300);
  const at = (i: number) => { const t = (i / 60) * (Math.PI * 2 - 0.2); return { x: ring.cx + Math.cos(t) * ring.rx, y: ring.cy + Math.sin(t) * ring.ry }; };
  const screen = async (pt: { x: number; y: number }) => (await ev("(p, e, pt) => e.pageToScreen(pt)", pt)) as { x: number; y: number };
  await page.keyboard.press("d");
  const first = await screen(at(0));
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (let i = 1; i <= 60; i++) { const s = await screen(at(i)); await page.mouse.move(s.x, s.y); }
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.waitForTimeout(300);
  const draws: any = await ev("(p, e) => ({ page: e.getCurrentPage().name, types: e.getCurrentPageShapes().map((s) => s.type), tool: e.getCurrentToolId() })");
  check("the pen drew the loop", draws.types.includes("draw"), draws);
  const top: any = await ev("(p, e) => { const d = e.getCurrentPageShapes().find((s) => s.type === 'draw'); const b = e.getShapePageBounds(d); return { x: b.x + b.w / 2, y: b.y }; }");
  const word = await note("risks", 0, 0, 120);
  await ev("(p, e, a) => { const s = e.getShape(a.id), b = e.getShapePageBounds(a.id); e.updateShape({ id: a.id, type: s.type, x: a.x - b.w / 2, y: a.y - b.h / 2 }); e.selectNone(); }", { id: word, x: top.x, y: top.y });
  await page.waitForTimeout(300);
  const overview = await agent.call("canvas_overview", {});
  const group = (overview.clusters ?? []).find((c: any) => c.label === "risks");
  check("canvas_overview names the loop's group \"risks\" and gives its loop", Boolean(group?.loop), group);
  const made = await agent.call("canvas_annotate", { targetId: group.loop, text: "Walk through these with legal before Friday." });
  const id = idOf(made);
  const read = await agent.call("canvas_read", {});
  const objects = read.objects ?? [];
  const arrow = objects.find((o: any) => o.type === "arrow" && JSON.stringify(o).includes(id) && JSON.stringify(o).includes(group.loop));
  check("annotating the loop binds the note's arrow to the loop", Boolean(arrow));
  const nb = objects.find((o: any) => o.id === id)?.bounds;
  const covered = [...cards, word].filter((c) => hits(nb, objects.find((o: any) => o.id === c).bounds));
  check("the note covers none of the person's cards", Boolean(nb) && covered.length === 0, { note: nb, covered });
  const after = (await agent.call("canvas_overview", {})).clusters.find((c: any) => c.loop === group.loop);
  check("the note is not a member of the loop's cluster (the arrow is what ties it)", Boolean(after) && !after.ids.includes(id), after?.ids);
  await ev("(p, e) => void e.zoomToFit({ animation: { duration: 0 } })");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/group-note.png` });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
