// Browser check for item 153 (prototype, ?prototype=regroup; principles row 2): the agent may
// propose an arrangement with its answer, and only the person's pick applies it. The person writes
// five notes scattered over the board and asks how they could be grouped. The agent answers with
// two alternatives, each proposing an arrangement. Nothing moves until the person picks A (P):
// then the notes are arranged in one pile per group under a heading, `canvas_overview` reports each
// pile as its own cluster, nothing covers anything else, and one undo puts every note back. A tab
// without the flag refuses `arrangements`. Starts its own dev server (port 5233) unless PAIRED_URL is set:
//   node --import tsx tools/verify-regroup.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5233, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base, "?prototype=regroup");
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  await agent.call("canvas_page", { name: "Shop" });
  const notes = [
    { text: "Rent", x: 0, y: 0 },
    { text: "Supplier delay", x: 520, y: 40 },
    { text: "Staff wages", x: 120, y: 260 },
    { text: "Key person leaves", x: 700, y: 300 },
    { text: "Card fees", x: 380, y: 480 },
  ];
  const ids: string[] = [];
  for (const n of notes) ids.push(idOf(await ev("(p, e, n) => p.create({ kind: 'note', x: n.x, y: n.y, width: 180, text: n.text })", n)));
  const [rent, delay, wages, leaves, fees] = ids;
  const q = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 1100, y: 0, width: 200, text: 'How would you group these' })"));
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 120, immediate: true }); }", [...ids, q]);
  await ev("(p, e, id) => void p.select([id])", q);
  await page.keyboard.press("ControlOrMeta+Enter");
  await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === q), "the ask");
  const where = async () => (await ev("(p, e, ids) => ids.map((id) => { const b = e.getShapePageBounds(id); return [Math.round(b.x), Math.round(b.y)]; })", ids)) as number[][];
  const start = await where();

  const answer = await agent.call("canvas_answer", {
    id: q,
    alternatives: ["By money: what it costs us each month, and what could go wrong.", "By who owns it: the landlord and bank, or our own team."],
    arrangements: [
      [{ label: "Costs", ids: [rent, wages, fees] }, { label: "Risks", ids: [delay, leaves] }],
      [{ label: "Outside us", ids: [rent, fees, delay] }, { label: "Our team", ids: [wages, leaves] }],
    ],
  });
  const options: string[] = answer.answers.map((a: any) => a.id);
  const texts: string[] = await ev("(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s.meta.name + ': ' + JSON.stringify(s.props.richText); })", options);
  check("each option says what picking it does", texts[0]?.includes("Pick to arrange: Costs (3) · Risks (2)") && texts[1]?.includes("Pick to arrange: Outside us (3) · Our team (2)"), texts);
  check("nothing moves when the agent answers", JSON.stringify(await where()) === JSON.stringify(start));
  await ev("(p, e) => void e.selectNone()");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/regroup-1-answered.png` });

  // The person picks A.
  await ev("(p, e, id) => void p.select([id])", options[0]);
  await page.keyboard.press("p");
  await page.waitForTimeout(400);
  const moved = await where();
  check("picking A moves the notes", JSON.stringify(moved) !== JSON.stringify(start), moved);
  const view: any = await agent.call("canvas_overview", {});
  const headings = view.objects.filter((o: any) => o.style === "heading" && (o.text === "Costs" || o.text === "Risks"));
  check("a heading names each pile, written as the agent's", headings.length === 2 && headings.every((h: any) => h.author === "Verifier"), headings.map((h: any) => [h.text, h.author]));
  const pileOf = (id: string) => (view.clusters ?? []).find((c: any) => c.ids.includes(id));
  const costs = pileOf(rent), risks = pileOf(delay);
  const has = (c: any, list: string[]) => Boolean(c) && list.every((id) => c.ids.includes(id));
  check("Costs is one pile: rent, wages, fees and its heading", has(costs, [rent, wages, fees]) && costs.label === "Costs" && !costs.ids.includes(delay), costs && { label: costs.label, count: costs.count });
  check("Risks is another pile: the delay, the person leaving and its heading", has(risks, [delay, leaves]) && risks.label === "Risks" && risks !== costs, risks && { label: risks.label, count: risks.count });
  const overlaps: any = await ev("(p, e, ids) => { const all = e.getCurrentPageShapes().filter((s) => s.type !== 'arrow'); const bad = []; for (const id of ids) { const a = e.getShapePageBounds(id); for (const s of all) { if (s.id === id) continue; const b = e.getShapePageBounds(s); if (a.x < b.maxX && b.x < a.maxX && a.y < b.maxY && b.y < a.maxY) bad.push([e.getShape(id).meta.name, s.meta.name]); } } return bad; }", [...ids, ...headings.map((h: any) => h.id)]);
  check("nothing in the piles covers anything else", overlaps.length === 0, overlaps);
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 120, immediate: true }); }", [...ids, q, ...options, ...headings.map((h: any) => h.id)]);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/regroup-2-picked.png` });

  // One undo puts it all back.
  await page.keyboard.press("ControlOrMeta+z");
  await page.waitForTimeout(400);
  const back = await where();
  const headingsLeft: number = await ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.meta.arrangedBy).length");
  const stillPicked = await ev("(p, e, id) => e.getShape(id).meta.mark === 'picked'", options[0]);
  check("one undo puts every note back, removes the headings and the pick", JSON.stringify(back) === JSON.stringify(start) && headingsLeft === 0 && !stillPicked, { back, headingsLeft, stillPicked });

  // Picking it again with something else selected does not arrange the notes a second time.
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await page.waitForTimeout(400);
  const redone = await where();
  await ev("(p, e, ids) => void p.select(ids)", [options[0], q]);
  await page.keyboard.press("p");
  await page.waitForTimeout(400);
  const headingsNow: number = await ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.meta.arrangedBy).length");
  check("picking an already picked answer again with another card adds no headings and moves nothing", headingsNow === 2 && JSON.stringify(await where()) === JSON.stringify(redone), { headingsNow });
  await page.keyboard.press("ControlOrMeta+z");
  await page.waitForTimeout(200);

  // An arrangement of objects inside a frame is refused: its piles could be cut off by the frame.
  const lamp = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 3000, y: 0, width: 180, text: 'Lamp' })"));
  const desk = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 3000, y: 240, width: 180, text: 'Desk' })"));
  const framed: any = await agent.call("canvas_group", { name: "Furniture", objects: (await agent.call("canvas_read", { ids: [lamp, desk] })).objects.map((o: any) => ({ id: o.id, expectedRevision: o.revision })) });
  const q3 = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 3400, y: 0, width: 200, text: 'Group the framed ones' })"));
  await ev("(p, e, id) => void p.select([id])", q3);
  await page.keyboard.press("ControlOrMeta+Enter");
  await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === q3), "the framed ask");
  const inFrame = await agent.call("canvas_answer", { id: q3, text: "Two piles.", arrangements: [[{ label: "Light", ids: [lamp] }, { label: "Work", ids: [desk] }]] }).then(() => "accepted", (e: Error) => e.message);
  check("an arrangement of objects inside a frame is refused", Boolean(framed) && /not inside a frame/.test(inFrame), inFrame.slice(0, 140));

  // A tab without the flag refuses arrangements and changes nothing.
  const plain = await openCanvas(browser, base);
  const agent2 = await mcpAgent(base, plain.session, "Verifier");
  const ev2 = (fn: string, arg?: unknown) => plain.page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const a = idOf(await ev2("(p) => p.create({ kind: 'note', x: 0, y: 0, width: 180, text: 'Rent' })"));
  const b = idOf(await ev2("(p) => p.create({ kind: 'note', x: 400, y: 0, width: 180, text: 'Delay' })"));
  const q2 = idOf(await ev2("(p) => p.create({ kind: 'note', x: 0, y: 300, width: 200, text: 'Group these' })"));
  await ev2("(p, e, id) => void p.select([id])", q2);
  await plain.page.keyboard.press("ControlOrMeta+Enter");
  await until(async () => (await agent2.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.id === q2), "the plain ask");
  const refused = await agent2.call("canvas_answer", { id: q2, text: "Two piles.", arrangements: [[{ label: "Costs", ids: [a] }, { label: "Risks", ids: [b] }]] }).then(() => "accepted", (e: Error) => e.message);
  const answers2: number = await ev2("(p, e, id) => e.getCurrentPageShapes().filter((s) => s.meta.replyTo === id).length", q2);
  check("a tab without the flag refuses arrangements, says how to turn it on and adds nothing", /prototype=regroup/.test(refused) && answers2 === 0, { refused: refused.slice(0, 140), answers2 });
  await agent2.close();
  check("no page errors", errors.length === 0 && plain.errors.length === 0, [...errors, ...plain.errors].slice(0, 3));
  await agent.close();
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
