// Browser check for item 164: a comment is about what the person pointed at, not what it lands
// beside. The person selects card A and presses C; the canvas places the comment right of A, where
// it happens to touch card B. Written as "Too expensive?" it is sent as an ask: the ask and its row
// in the feedback queue must be about A alone. A question the person writes freely in the same
// spot is still given what sits right beside it (B, marked `beside: true`).
// Starts its own dev server (port 5236) unless PAIRED_URL is set:
//   node --import tsx tools/verify-comment-targets.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5236, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const note = async (text: string, x: number, y: number) => idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: 160, text: a.text })", { text, x, y }));
  const boundsOf = (id: string) => ev("(p, e, id) => { const b = e.getShapePageBounds(id); return { x: b.x, y: b.y, w: b.w, h: b.h, maxX: b.maxX, maxY: b.maxY }; }", id) as Promise<any>;
  const gap = (a: any, b: any) => Math.max(0, b.x - a.maxX, a.x - b.maxX) + Math.max(0, b.y - a.maxY, a.y - b.maxY);
  await agent.call("canvas_page", { name: "Comment targets" });

  // Card A, and card B just under the spot right of A where a comment from C goes.
  const a = await note("Plan A: hire two contractors", 0, 0);
  const ab = await boundsOf(a);
  const b = await note("Plan B: one full-time hire", ab.maxX + 56, ab.y + 96);
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 320, immediate: true }); }", [a, b]);
  await page.waitForTimeout(300);

  // The person selects A, presses C and writes a question.
  await ev("(p, e, id) => void p.select([id])", a);
  await page.keyboard.press("c");
  await page.waitForTimeout(300);
  await page.keyboard.type("Too expensive?");
  await page.keyboard.press("Escape");
  const comment: string = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.question === "Too expensive?")?.id, "the comment's ask");
  const cb = await boundsOf(comment);
  check("the comment from C landed right beside card B (the case to prove)", gap(cb, await boundsOf(b)) <= 48, { gap: Math.round(gap(cb, await boundsOf(b))) });
  const view: any = (await agent.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.id === comment);
  const targetIds = (view.targets ?? []).map((t: any) => t.id);
  check("the ask is about card A", targetIds.includes(a), view.targets);
  check("and not about card B, which it only lands beside", !targetIds.includes(b), (view.targets ?? []).map((t: any) => [t.text, t.beside]));
  const row = (await agent.call("canvas_feedback", { status: "all" })).items.find((i: any) => i.id === comment);
  const rowTargets = (row?.targets ?? []).map((t: any) => t.id);
  check("its row in the feedback queue is about A alone", rowTargets.length === 1 && rowTargets[0] === a, row?.targets);
  const outline: any = await ev("(p, e, id) => (e.getShape(id).meta.ask?.contextIds ?? [])", comment);
  check("the outline drawn while it is answered is A alone", outline.length === 1 && outline[0] === a, outline);
  await ev("(p, e) => void e.selectNone()");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/comment-targets-c.png` });
  // The queue the person opens from "1 open mark": the row says what the comment is on.
  await page.click(".marks-counter");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/comment-targets-queue.png` });
  await page.keyboard.press("Escape");

  // The same question written freely in the same kind of spot: still given what sits beside it.
  await agent.call("canvas_page", { name: "Free question" });
  const a2 = await note("Plan A: hire two contractors", 0, 0);
  const a2b = await boundsOf(a2);
  const b2 = await note("Plan B: one full-time hire", a2b.maxX + 56, a2b.y + 96);
  const free = await note("Too expensive?", a2b.maxX + 56, a2b.y);
  check("a card the person wrote freely there touches B too", gap(await boundsOf(free), await boundsOf(b2)) <= 48);
  await ev("(p, e, id) => void p.select([id])", free);
  await page.waitForTimeout(200);
  await page.keyboard.press("ControlOrMeta+Enter");
  const view2: any = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.id === free), "the free ask");
  const t2 = (view2.targets ?? []).find((t: any) => t.id === b2);
  check("a freely written question is still given the card beside it, as beside", t2?.beside === true, (view2.targets ?? []).map((t: any) => [t.text, t.beside]));
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
