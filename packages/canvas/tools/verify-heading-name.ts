// Browser check for item 256: a heading written over a group names it (principles row 3, "a
// region still cannot be named without drawing a loop or a frame"). The person writes three notes
// in a row, then a short card, "Constraints", 100 px above them: further than the 60 px that chains
// a pile, nearer to the row than to anything else. Afterwards `canvas_overview` reports the heading
// in the row's group and names the group by it; the overview (O) labels the row's box by it; an ask
// from a card in the row says its group is "Constraints"; nothing new is drawn on the board. The
// heading moved far above, or turned into a question, names nothing. Starts its own dev server
// (port 5290) unless PAIRED_URL is set:
//   node --import tsx tools/verify-heading-name.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5290, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  await agent.call("canvas_page", { name: "Heading name" });
  const words = ["Rent is the biggest cost", "Food adds up fast", "Travel only twice a year"];
  const ids: string[] = [];
  for (const w of words) ids.push(idOf(await ev("(p, e, text) => p.create({ kind: 'note', x: 0, y: 0, width: 200, text })", w)));
  const size: any = await ev("(p, e, ids) => ids.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 })", ids);
  await ev("(p, e, a) => a.ids.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: i * (a.w + 30), y: 0 }); })", { ids, w: size.w });
  const rowW = 3 * size.w + 60;
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds({ x: -150, y: -400, w: 1100, h: 700 }, { immediate: true, targetZoom: 1 }); }", ids);
  await page.waitForTimeout(300);

  const groupsOf = async () => ((await agent.call("canvas_overview", {})).clusters ?? []) as any[];
  const labels = async (name: string) => {
    await ev("(p, e) => void e.selectNone()");
    await page.keyboard.press("o");
    await page.locator("[data-overview-map]").waitFor({ timeout: 5000 });
    const got = await page.evaluate(() => [...document.querySelectorAll("[data-overview-group] .overview-label")].map((el) => el.textContent));
    await page.screenshot({ path: `${out}/${name}.png` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    return got;
  };

  // The heading, written far above the row first (300 px): it names nothing.
  const nameId = idOf(await ev("(p, e, text) => p.create({ kind: 'note', x: 0, y: 0, width: 160, text })", "Constraints"));
  const place = (gap: number) => ev("(p, e, a) => { const s = e.getShape(a.id), b = e.getShapePageBounds(a.id); e.updateShape({ id: a.id, type: s.type, x: a.mid - b.w / 2, y: -a.gap - b.h }); }", { id: nameId, mid: rowW / 2, gap });
  await place(300);
  await ev("(p, e) => void e.selectNone()");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/heading-name-1-far.png` });
  const far = (await groupsOf()).find((c: any) => c.ids.includes(ids[0]));
  check("a card 300 px above the row names nothing; the row is named by its first words", Boolean(far) && !far.ids.includes(nameId) && far.label === words[0], far && { label: far.label, ids: far.ids.length });
  const before = await labels("heading-name-2-overview-before");
  check("before, O labels the row by its first card", before.includes(words[0]), before);

  // Written 100 px above the row: past the 60 px that chains a pile, within reach of a heading.
  const shapesBefore = await ev("(p, e) => e.getCurrentPageShapes().length");
  await place(100);
  await ev("(p, e) => void e.selectNone()");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/heading-name-3-written.png` });
  const named = (await groupsOf()).find((c: any) => c.ids.includes(ids[0]));
  check("canvas_overview puts the heading in the row's group and names the group by it", Boolean(named) && named.ids.includes(nameId) && ids.every((id) => named.ids.includes(id)) && named.label === "Constraints" && named.name === nameId, named && { label: named.label, name: named.name, count: named.count });
  const after = await labels("heading-name-4-overview-after");
  check("O labels the row's box by the heading, as one group", after.length === 1 && after[0] === "Constraints", after);
  const shapesAfter = await ev("(p, e) => e.getCurrentPageShapes().length");
  check("nothing new is drawn on the board", shapesBefore === shapesAfter, { shapesBefore, shapesAfter });

  // An ask from a card in the row: its group is called by the heading.
  await ev("(p, e, id) => void p.select([id])", ids[2]);
  await page.keyboard.press("ControlOrMeta+Enter");
  const view: any = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => (a.targets ?? []).some((t: any) => t.id === ids[2]) || a.id === ids[2]), "the ask");
  check("an ask from a card in the row says its group is \"Constraints\"", view.group === "Constraints", { group: view.group });
  await agent.call("canvas_ask_status", { id: view.id, state: "failed", note: "check done" }).catch(() => undefined);
  await page.keyboard.press("Escape");

  // A question in the heading's place is a question, not a name.
  const setText = (text: string) => ev("(p, e, a) => { const o = p.read().objects.find((o) => o.id === a.id); return p.update({ id: a.id, expectedRevision: o.revision, text: a.text }); }", { id: nameId, text });
  await setText("What can we cut?");
  await place(100);
  await page.waitForTimeout(200);
  const asked = (await groupsOf()).find((c: any) => c.ids.includes(ids[0]));
  check("a question written there names nothing", Boolean(asked) && asked.label !== "What can we cut?" && asked.name === undefined, asked && { label: asked.label });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
