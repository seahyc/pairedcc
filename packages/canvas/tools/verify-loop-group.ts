// Browser check for item 151: a loop the person draws with the pen round some cards makes them a
// group of their own (principles row 3, "there is no way to draw or name a region without a
// frame"; finding 2, moving things is thinking). The person writes five notes in a row, 56 px
// apart (one pile: within the 60 px group gap, past the 48 px an ask counts as right beside), then draws a loop with the pen (D) round the first three. Afterwards:
// `canvas_overview` reports the three with the loop as a cluster and the two outside as another;
// the overview (O) draws two boxes; asking from a circled card gives only the circled ones as its
// group, and the board outlines just those while the ask is worked on; an open scribble over the
// other two changes nothing. Starts its own dev server (port 5232) unless PAIRED_URL is set:
//   node --import tsx tools/verify-loop-group.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5232, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  await agent.call("canvas_page", { name: "Loop" });
  const words = ["Cost", "Speed", "Risk", "Team", "Users"];
  const ids: string[] = [];
  for (const w of words) ids.push(idOf(await ev("(p, e, text) => p.create({ kind: 'note', x: 0, y: 0, width: 160, text })", w)));
  const size: any = await ev("(p, e, ids) => ids.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 })", ids);
  await ev("(p, e, a) => a.ids.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: i * (a.w + 56), y: 0 }); })", { ids, w: size.w });
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 160, immediate: true }); }", ids);
  await page.waitForTimeout(300);

  const groupsOf = async () => ((await agent.call("canvas_overview", {})).clusters ?? []) as any[];
  const before = await groupsOf();
  check("before: the five notes are one pile", before.length === 1 && ids.every((id) => before[0].ids.includes(id)) && !before[0].loop, before.map((c: any) => c.ids.length));
  const boxes = async (name: string) => {
    await page.keyboard.press("o");
    await page.locator("[data-overview-map]").waitFor({ timeout: 5000 });
    const got = await page.evaluate(() => [...document.querySelectorAll("[data-overview-group] .overview-label")].map((el) => el.textContent));
    await page.screenshot({ path: `${out}/${name}.png` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    return got;
  };
  const beforeO = await boxes("loop-1-overview-before");
  check("before: the overview (O) draws one box", beforeO.length === 1, beforeO);

  // Draw a loop with the pen round the first three: an ellipse through the gaps, ending a little short of where it began.
  const stroke = async (from: number, sweep: number, pts: { cx: number; cy: number; rx: number; ry: number }) => {
    await page.keyboard.press("d");
    const steps = 60;
    const at = (i: number) => { const t = from + (i / steps) * sweep; return { x: pts.cx + Math.cos(t) * pts.rx, y: pts.cy + Math.sin(t) * pts.ry }; };
    const screen = async (p: { x: number; y: number }) => (await ev("(p, e, pt) => e.pageToScreen(pt)", p)) as { x: number; y: number };
    const first = await screen(at(0));
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) { const s = await screen(at(i)); await page.mouse.move(s.x, s.y); }
    await page.mouse.up();
    await page.keyboard.press("Escape");
    await page.keyboard.press("v");
    await page.waitForTimeout(300);
  };
  const threeW = 3 * size.w + 112;
  await stroke(0, Math.PI * 2 - 0.2, { cx: threeW / 2, cy: size.h / 2, rx: threeW / 2 + 50, ry: size.h / 2 + 60 });
  const loops: any[] = await ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'draw').map((s) => s.id)");
  check("the pen drew one stroke", loops.length === 1, loops);
  await ev("(p, e) => void e.selectNone()");
  await page.screenshot({ path: `${out}/loop-2-drawn.png` });

  const after = await groupsOf();
  const circled = after.find((c: any) => c.loop === loops[0]);
  check("canvas_overview reports the loop's group: the three circled notes and the loop", Boolean(circled) && circled.count === 4 && ids.slice(0, 3).every((id) => circled.ids.includes(id)), circled);
  const rest = after.find((c: any) => c.ids.includes(ids[3]));
  check("the two notes outside are a pile of their own, not chained to the circled ones", Boolean(rest) && !rest.loop && rest.count === 2 && rest.ids.includes(ids[4]), rest);
  const afterO = await boxes("loop-3-overview-after");
  check("the overview (O) draws the loop's group as its own box, labelled as any group", afterO.length === 2 && afterO.includes("Cost") && afterO.includes("Team"), afterO);

  // Ask from a circled card: its group is only the circled ones.
  await ev("(p, e, id) => void p.select([id])", ids[1]);
  await page.keyboard.press("ControlOrMeta+Enter");
  const view: any = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => (a.targets ?? []).some((t: any) => t.id === ids[1]) || a.id === ids[1]), "the ask");
  const members = (view.cluster ?? []).map((m: any) => m.id);
  const given = [...(view.targets ?? []), ...(view.cluster ?? [])].map((m: any) => m.id);
  check("an ask on a circled card is given only the circled ones as its group, and not the loop's stroke", members.length === 2 && members.includes(ids[0]) && members.includes(ids[2]) && !view.clusterMore && !given.includes(ids[3]) && !given.includes(ids[4]) && !(view.targets ?? []).some((t: any) => t.type === "draw"), { members, more: view.clusterMore, group: view.group, targets: (view.targets ?? []).map((t: any) => [t.type, t.text]) });
  await agent.call("canvas_ask_status", { id: view.id, state: "working", note: "reading the circle" });
  await ev("(p, e) => void e.selectNone()");
  await page.waitForTimeout(500);
  const drawn: any = await ev("(p, e, ids) => { const el = document.querySelector('.ask-group'); if (!el) return { ok: false, why: 'no group outline' }; const r = el.getBoundingClientRect(); const box = (id) => { const b = e.getShapePageBounds(id), a = e.pageToScreen({ x: b.x, y: b.y }), z = e.pageToScreen({ x: b.maxX, y: b.maxY }); return { a, z }; }; const within = (id) => { const { a, z } = box(id); return a.x >= r.left - 2 && a.y >= r.top - 2 && z.x <= r.right + 2 && z.y <= r.bottom + 2; }; const { a, z } = box(ids[3]); const mid = { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 }; const holdsD = mid.x >= r.left && mid.x <= r.right && mid.y >= r.top && mid.y <= r.bottom; return { ok: ids.slice(0, 3).every(within) && !holdsD, holdsD, r: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }; }", ids);
  check("while it is worked on, the board outlines the circled notes and not the ones outside", drawn.ok, drawn);
  await page.screenshot({ path: `${out}/loop-4-ask-outline.png` });
  await agent.call("canvas_ask_status", { id: view.id, state: "failed", note: "check done" }).catch(() => undefined);

  // An open scribble (half a loop) over the other two changes nothing.
  const twoX = 3 * (size.w + 56);
  const twoW = 2 * size.w + 56;
  await stroke(0, Math.PI, { cx: twoX + twoW / 2, cy: size.h / 2, rx: twoW / 2 + 40, ry: size.h / 2 + 50 });
  const scribbled = await groupsOf();
  check("an open scribble over the other two makes no group", scribbled.filter((c: any) => c.loop).length === 1 && scribbled.some((c: any) => c.loop === loops[0] && c.count === 4), scribbled.map((c: any) => ({ count: c.count, loop: c.loop })));
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
