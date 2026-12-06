// Browser check for item 155 (friction from #207's attempt on task 35). (a) An ask from the
// person's own card gives what sat right beside the card among its targets; those say
// `beside: true`, and what the person selected with the card does not. (b) An ask whose card is
// inside a loop the person drew says so with `loop` (the loop's ID); an ask in a pile made by
// nearness alone has no `loop`. (d, item 175) A target in the card's own group says `inGroup: true`. Starts its own dev server (port 5233) unless PAIRED_URL is set:
//   node --import tsx tools/verify-loop-friction.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5233, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const note = async (text: string, x = 0, y = 0) => idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: 160, text: a.text })", { text, x, y }));
  const move = (id: string, x: number, y: number) => ev("(p, e, a) => { const s = e.getShape(a.id); e.updateShape({ id: a.id, type: s.type, x: a.x, y: a.y }); }", { id, x, y });
  await agent.call("canvas_page", { name: "Loop friction" });

  // Five experiments in a row, 56 px apart (one pile by nearness), a question under the middle of
  // the first three, and a budget card well away from everything.
  const ids: string[] = [];
  for (const w of ["Landing page: 3 days", "Price survey: 5 days", "Concierge: 2 weeks", "Fake door: 1 day", "Cold emails: 2 days"]) ids.push(await note(w));
  const size: any = await ev("(p, e, ids) => ids.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 })", ids);
  for (const [i, id] of ids.entries()) await move(id, i * (size.w + 56), 0);
  const ask = await note("Which of these is quickest?");
  await move(ask, size.w + 56, size.h + 30);
  const q: any = await ev("(p, e, id) => e.getShapePageBounds(id).h", ask);
  const budget = await note("Budget: one week", 0, size.h + 700);
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 160, immediate: true }); }", [...ids, ask, budget]);
  await page.waitForTimeout(300);

  // The pen loop round the first three and the question.
  const threeW = 3 * size.w + 112, bottom = size.h + 30 + q;
  const ring = { cx: threeW / 2, cy: bottom / 2, rx: threeW / 2 + 36, ry: bottom / 2 + 70 };
  await page.keyboard.press("d");
  const at = (i: number) => { const t = (i / 60) * (Math.PI * 2 - 0.2); return { x: ring.cx + Math.cos(t) * ring.rx, y: ring.cy + Math.sin(t) * ring.ry }; };
  const screen = async (pt: { x: number; y: number }) => (await ev("(p, e, pt) => e.pageToScreen(pt)", pt)) as { x: number; y: number };
  const first = await screen(at(0));
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (let i = 1; i <= 60; i++) { const s = await screen(at(i)); await page.mouse.move(s.x, s.y); }
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.waitForTimeout(300);
  const loops: any[] = await ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'draw').map((s) => s.id)");
  check("the pen drew one stroke", loops.length === 1, loops);

  // The person selects their question and the budget card, and asks.
  await ev("(p, e, ids) => void p.select(ids)", [ask, budget]);
  await page.waitForTimeout(200);
  await page.keyboard.press("ControlOrMeta+Enter");
  const view: any = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === ask), "the ask");
  const targets = (view.targets ?? []) as any[];
  const t = (id: string) => targets.find((x) => x.id === id);
  check("the ask is given the budget card the person selected, and the card right above the question", Boolean(t(budget)) && Boolean(t(ids[1])), targets.map((x) => [x.text, x.beside]));
  check("(a) the card that only sat beside the question says beside: true", t(ids[1])?.beside === true, t(ids[1]));
  check("(a) the budget card the person selected does not", Boolean(t(budget)) && t(budget).beside === undefined, t(budget));
  // Item 175 (d): whether a target is in the card's own group (here the loop) is said on the target.
  check("(d) the card beside the question, inside the loop, says inGroup: true", t(ids[1])?.inGroup === true, t(ids[1]));
  check("(d) the budget card, selected but far outside the loop, does not", Boolean(t(budget)) && t(budget).inGroup === undefined, t(budget));
  check("(b) the ask names the loop its group comes from", view.loop === loops[0], { loop: view.loop, drawn: loops[0], cluster: (view.cluster ?? []).map((m: any) => m.id) });
  check("(b) its group is still the circled cards, without the stroke", (view.cluster ?? []).every((m: any) => ids.slice(0, 3).includes(m.id)) && (view.cluster ?? []).length >= 1, (view.cluster ?? []).map((m: any) => m.text));
  await ev("(p, e) => void e.selectNone()");
  await page.screenshot({ path: `${out}/loop-friction-ask.png` });

  // The person rewrites the question and sends it again: what only sat beside it still says so.
  const resend = async (text: string) => {
    await ev("(p, e, a) => { const s = e.getShape(a.id); e.updateShape({ id: a.id, type: s.type, props: { richText: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: a.text }] }] } } }); }", { id: ask, text });
    await ev("(p, e, ids) => void p.select(ids)", [ask, budget]);
    await page.waitForTimeout(200);
    await page.keyboard.press("ControlOrMeta+Enter");
    return until(async () => { const a = (await agent.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.id === ask); return a?.question === text ? a : undefined; }, "the resent ask");
  };
  const again: any = await resend("Which of these is quickest to run?");
  const ta = (again.targets ?? []).find((x: any) => x.id === ids[1]);
  check("(a) sent again after an edit, the card beside still says beside: true", ta?.beside === true, ta);
  // The person leaves the loop out of their asks: its ID is not given either.
  await ev("(p, e, id) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, meta: { ...s.meta, leftOut: true } }); }", loops[0]);
  const third: any = await resend("Which of these is quickest to start?");
  check("(b) a loop the person left out is not named", third.loop === undefined, { loop: third.loop });
  await ev("(p, e, id) => { const s = e.getShape(id); const m = { ...s.meta }; delete m.leftOut; e.store.update(id, (r) => ({ ...r, meta: m })); }", loops[0]);

  // A question in the pile outside the loop: a group by nearness, so no loop.
  const other = await note("Which of these two?");
  const fakeDoor: any = await ev("(p, e, id) => e.getShapePageBounds(id).maxY", ids[3]);
  await move(other, 3 * (size.w + 56), fakeDoor + 30);
  await ev("(p, e, id) => void p.select([id])", other);
  await page.waitForTimeout(200);
  await page.keyboard.press("ControlOrMeta+Enter");
  const view2: any = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === other), "the second ask");
  const given2 = [...(view2.targets ?? []), ...(view2.cluster ?? [])].map((m: any) => m.id);
  check("(b) an ask in a pile made by nearness has a group and no loop", given2.includes(ids[4]) && view2.loop === undefined, { loop: view2.loop, given: given2.length });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
