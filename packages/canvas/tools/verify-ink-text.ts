// Browser check for item 154: a pen mark given with an ask says what it is drawn over. The person
// writes two options, circles one with the pen (D), and writes a question just under them. The
// ask gives the circle as "A pen mark drawn over “Job post at £99”", not "(Draw, no text)". A
// scribble on empty space beside a second question is given as drawn over nothing with words.
// Starts its own dev server (port 5234) unless PAIRED_URL is set:
//   node --import tsx tools/verify-ink-text.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5234, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  await agent.call("canvas_page", { name: "Ink" });
  const seat = idOf(await ev("(p) => p.create({ kind: 'note', x: 0, y: 0, width: 200, text: 'Seat price at £12' })"));
  const post = idOf(await ev("(p) => p.create({ kind: 'note', x: 300, y: 0, width: 200, text: 'Job post at £99' })"));
  const b: any = await ev("(p, e, id) => { const b = e.getShapePageBounds(id); return { x: b.x, y: b.y, w: b.w, h: b.h }; }", post);
  const q = idOf(await ev("(p, e, y) => p.create({ kind: 'note', x: 0, y, width: 260, text: 'Which should we test first' })", b.y + b.h + 60));
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 200, immediate: true }); }", [seat, post, q]);
  await page.waitForTimeout(300);
  const stroke = async (from: number, sweep: number, c: { cx: number; cy: number; rx: number; ry: number }) => {
    // The pen, as D picks it (after an ask the key can land in the ask's state line instead of the canvas).
    await ev("(p, e) => void e.setCurrentTool('draw')");
    const steps = 50;
    const at = (i: number) => { const t = from + (i / steps) * sweep; return { x: c.cx + Math.cos(t) * c.rx, y: c.cy + Math.sin(t) * c.ry }; };
    const screen = async (pt: { x: number; y: number }) => (await ev("(p, e, pt) => e.pageToScreen(pt)", pt)) as { x: number; y: number };
    const first = await screen(at(0));
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) { const s = await screen(at(i)); await page.mouse.move(s.x, s.y); }
    await page.mouse.up();
    await ev("(p, e) => void e.setCurrentTool('select')");
    await page.waitForTimeout(300);
  };
  // A circle round the job post, reaching down to within a few pixels of the question.
  await stroke(0, Math.PI * 2 - 0.15, { cx: b.x + b.w / 2, cy: b.y + b.h / 2, rx: b.w / 2 + 24, ry: b.h / 2 + 24 });
  const ink = (await ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'draw').map((s) => s.id)")) as string[];
  check("the pen drew the circle", ink.length === 1, ink);
  await ev("(p, e, id) => void p.select([id])", q);
  await page.keyboard.press("ControlOrMeta+Enter");
  const view: any = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === q), "the ask");
  const all = [...(view.targets ?? []), ...(view.cluster ?? [])];
  const mark = all.find((t: any) => t.id === ink[0]);
  check("the ask gives the circle", Boolean(mark), all.map((t: any) => [t.type, t.text]));
  check("as a pen mark drawn over the option it circles, not \"(Draw, no text)\"", mark?.text === "A pen mark drawn over “Job post at £99”", mark?.text);
  await page.screenshot({ path: `${out}/ink-text.png` });

  // A scribble on empty space beside another question.
  const q2 = idOf(await ev("(p, e, y) => p.create({ kind: 'note', x: 1200, y, width: 220, text: 'What does this mean' })", 0));
  const b2: any = await ev("(p, e, id) => { const b = e.getShapePageBounds(id); return { x: b.x, y: b.y, w: b.w, h: b.h }; }", q2);
  // The first ask may still be bringing itself into view; frame the second question once that is done.
  await page.waitForTimeout(1000);
  await ev("(p, e, ids) => { e.selectNone(); e.stopCameraAnimation?.(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 300, targetZoom: 1, immediate: true }); }", [q2]);
  await page.waitForTimeout(300);
  await stroke(Math.PI, Math.PI, { cx: b2.x + b2.w / 2, cy: b2.y + b2.h + 50, rx: 60, ry: 20 });
  const ink2 = ((await ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'draw').map((s) => s.id)")) as string[]).filter((id) => id !== ink[0]);
  await ev("(p, e, id) => void p.select([id])", q2);
  await page.keyboard.press("ControlOrMeta+Enter");
  const view2: any = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === q2), "the second ask");
  const scribble = [...(view2.targets ?? []), ...(view2.cluster ?? [])].find((t: any) => t.id === ink2[0]);
  check("a scribble over nothing says so", scribble?.text === "A pen mark, drawn over nothing with words", scribble?.text ?? { ink2, targets: (view2.targets ?? []).map((t: any) => [t.type, t.text]), boxes: await ev("(p, e, ids) => ids.map((id) => { const b = e.getShapePageBounds(id); return b && [Math.round(b.x), Math.round(b.y), Math.round(b.maxX), Math.round(b.maxY)]; })", [q2, ...ink2]) });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
  await agent.close();
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
