// Browser check for item 157: a word written on a drawn loop's line names its group (principles
// row 3, "a drawn region still has no name of its own beyond its first words"). The person writes
// five notes in a row, draws a loop with the pen (D) round the first three, then writes a short
// card, "Constraints", astride the loop's top line. Afterwards `canvas_overview` reports the card
// in the loop's group and the group by its name; the overview (O) labels the loop's box by it; an
// ask from a circled card says its group is "Constraints". A long thought on the line names
// nothing, and nor does the name moved off the line. Starts its own dev server (port 5233) unless
// PAIRED_URL is set:
//   node --import tsx tools/verify-loop-name.ts [screenshot dir]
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
  await agent.call("canvas_page", { name: "Loop name" });
  const words = ["Cost", "Speed", "Risk", "Team", "Users"];
  const ids: string[] = [];
  for (const w of words) ids.push(idOf(await ev("(p, e, text) => p.create({ kind: 'note', x: 0, y: 0, width: 160, text })", w)));
  const size: any = await ev("(p, e, ids) => ids.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 })", ids);
  await ev("(p, e, a) => a.ids.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: i * (a.w + 56), y: 0 }); })", { ids, w: size.w });
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 200, immediate: true, targetZoom: 1 }); }", ids);
  await page.waitForTimeout(300);

  // Draw a loop with the pen round the first three, as verify-loop-group does.
  const threeW = 3 * size.w + 112;
  const ring = { cx: threeW / 2, cy: size.h / 2, rx: threeW / 2 + 50, ry: size.h / 2 + 70 };
  await page.keyboard.press("d");
  const steps = 60, sweep = Math.PI * 2 - 0.2;
  const at = (i: number) => { const t = (i / steps) * sweep; return { x: ring.cx + Math.cos(t) * ring.rx, y: ring.cy + Math.sin(t) * ring.ry }; };
  const screen = async (p: { x: number; y: number }) => (await ev("(p, e, pt) => e.pageToScreen(pt)", p)) as { x: number; y: number };
  const first = await screen(at(0));
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) { const s = await screen(at(i)); await page.mouse.move(s.x, s.y); }
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.waitForTimeout(300);
  const loops: any[] = await ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'draw').map((s) => s.id)");
  check("the pen drew one stroke", loops.length === 1, loops);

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
  const unnamed = await labels("loop-name-1-overview-before");
  check("before a name is written, O labels the loop's box by its first words", unnamed.includes("Cost") && unnamed.includes("Team"), unnamed);

  // The person writes "Constraints" astride the loop's top line: its middle on the line.
  const top: any = await ev("(p, e, id) => { const b = e.getShapePageBounds(id); return { x: b.x + b.w / 2, y: b.y }; }", loops[0]);
  const nameId = idOf(await ev("(p, e, text) => p.create({ kind: 'note', x: 0, y: 0, width: 160, text })", "Constraints"));
  const place = (dy: number) => ev("(p, e, a) => { const s = e.getShape(a.id), b = e.getShapePageBounds(a.id); e.updateShape({ id: a.id, type: s.type, x: a.x - b.w / 2, y: a.y - b.h / 2 + a.dy }); }", { id: nameId, x: top.x, y: top.y, dy });
  await place(0);
  await ev("(p, e) => void e.selectNone()");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/loop-name-2-written.png` });

  const named = (await groupsOf()).find((c: any) => c.loop === loops[0]);
  check("canvas_overview puts the card on the line in the loop's group and names the group by it", Boolean(named) && named.ids.includes(nameId) && ids.slice(0, 3).every((id) => named.ids.includes(id)) && named.label === "Constraints", named && { label: named.label, count: named.count });
  const after = await labels("loop-name-3-overview-after");
  check("O labels the loop's box by the name on its line; the pile outside keeps its own", after.length === 2 && after.includes("Constraints") && after.includes("Team"), after);

  // Ask from a circled card: its group is called by the name.
  await ev("(p, e, id) => void p.select([id])", ids[1]);
  await page.keyboard.press("ControlOrMeta+Enter");
  const view: any = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => (a.targets ?? []).some((t: any) => t.id === ids[1]) || a.id === ids[1]), "the ask");
  // The name card sits right above the circled card, so it may come as a target (beside) or in the group.
  const given = [...(view.targets ?? []), ...(view.cluster ?? [])];
  check("an ask from a circled card says its group is \"Constraints\" and gives the name card with it", view.group === "Constraints" && given.some((m: any) => m.id === nameId), { group: view.group, given: given.map((m: any) => m.text) });
  await agent.call("canvas_ask_status", { id: view.id, state: "failed", note: "check done" }).catch(() => undefined);

  // A long thought on the line is a thought, not a name.
  const setText = (text: string) => ev("(p, e, a) => { const o = p.read().objects.find((o) => o.id === a.id); return p.update({ id: a.id, expectedRevision: o.revision, text: a.text }); }", { id: nameId, text });
  await setText("Costs we cannot move before the spring launch window");
  await place(0);
  await page.waitForTimeout(200);
  const long = (await groupsOf()).find((c: any) => c.loop === loops[0]);
  check("a long thought on the line names nothing", Boolean(long) && long.label === "Cost" && !long.ids.includes(nameId), long && { label: long.label });

  // The name moved well clear of the line names nothing.
  await setText("Constraints");
  await place(-140);
  await page.waitForTimeout(200);
  const off = (await groupsOf()).find((c: any) => c.loop === loops[0]);
  check("the name moved off the line names nothing", Boolean(off) && off.label === "Cost" && !off.ids.includes(nameId), off && { label: off.label });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
