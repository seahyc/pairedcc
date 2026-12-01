// Browser check for item 208: what an ask was given is outlined where the person can see it.
// The person asks "Which city for the offsite?", the agent offers three options, the person picks
// B (P) and asks the next question from a card right of the first, so the first thread folds and
// the new ask is given its cards. With the new ask selected, no outline may be drawn on blank board
// where a folded-away card sits: each is round something shown, the folded line is outlined once,
// and the group outline keeps to what is shown. A thread with nothing folded is outlined as before.
// Starts its own dev server (port 5265) unless PAIRED_URL is set:
//   node --import tsx tools/verify-fold-outline.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5265, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
type R = { x: number; y: number; w: number; h: number };
const near = (a: R, b: R, pad: number, tol = 2) => Math.abs(a.x - (b.x - pad)) <= tol && Math.abs(a.y - (b.y - pad)) <= tol && Math.abs(a.w - (b.w + 2 * pad)) <= tol && Math.abs(a.h - (b.h + 2 * pad)) <= tol;
const within = (a: R, b: R, tol = 2) => a.x >= b.x - tol && a.y >= b.y - tol && a.x + a.w <= b.x + b.w + tol && a.y + a.h <= b.y + b.h + tol;
const union = (list: R[]) => { const x = Math.min(...list.map((r) => r.x)), y = Math.min(...list.map((r) => r.y)); return { x, y, w: Math.max(...list.map((r) => r.x + r.w)) - x, h: Math.max(...list.map((r) => r.y + r.h)) - y }; };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const asked = async (q: string): Promise<string> => (await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.question === q)?.id as string | undefined, `the ask "${q}"`))!;
  const send = () => page.keyboard.press(process.platform === "darwin" ? "Meta+Enter" : "Control+Enter");
  const shown = () => ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.type !== 'arrow' && !e.isShapeHidden(s)).map((s) => { const b = e.getShapePageBounds(s.id); const a = e.pageToScreen({ x: b.x, y: b.y }), c = e.pageToScreen({ x: b.maxX, y: b.maxY }); return { id: s.id, x: a.x, y: a.y, w: c.x - a.x, h: c.y - a.y }; })") as Promise<(R & { id: string })[]>;
  const rects = (sel: string) => page.evaluate((sel: string) => [...document.querySelectorAll(sel)].map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }), sel) as Promise<R[]>;
  const zoom = () => ev("(p, e) => e.getZoomLevel()") as Promise<number>;

  await page.waitForTimeout(500);
  await ev("(p, e) => { e.selectNone(); e.setCamera({ x: 0, y: 0, z: 1 }, { immediate: true }); }");
  const q = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 640, y: 480, width: 300, text: 'Which city for the offsite?' })"));
  await ev("(p, e, id) => void p.select([id])", q);
  await send();
  const first = await asked("Which city for the offsite?");
  const answer: any = await agent.call("canvas_answer", { id: first, alternatives: ["Lisbon: cheap flights for most of the team", "Berlin: venue already known", "Remote week, no travel"], dimensions: ["Cost"], values: [["mid"], ["mid"], ["low"]] });
  await page.waitForTimeout(600);

  // 0. Nothing folded yet: the next question's outlines are round the cards, as before.
  await ev("(p, e, id) => void p.select([id])", answer.answers[1].id);
  await page.keyboard.press("p");
  await page.waitForTimeout(200);
  const qp: any = await ev("(p, e, id) => { const b = e.getShapePageBounds(id); return { maxX: b.maxX, y: b.y }; }", first);
  const next = idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.maxX + 50, y: a.y + 8, width: 300, text: 'What would Berlin cost per person?' })", qp));
  await ev("(p, e, id) => void p.select([id])", next);
  await send();
  const second = await asked("What would Berlin cost per person?");
  const given: any = (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === second);
  check("the next ask is given cards of the folded thread (the case to prove)", given.targets.some((t: any) => answer.answers.some((a: any) => a.id === t.id)), given.targets.map((t: any) => t.text));
  await ev("(p, e, id) => void p.select([id])", second);
  await page.waitForTimeout(600);
  const line: R | undefined = (await rects(`[data-fold-line="${first}"]`))[0];
  check("the first thread is folded while the next ask is selected", Boolean(line), "");
  await page.screenshot({ path: `${out}/fold-outline-selected.png` });

  // 1. Every outline is round something shown: a card in view, or the folded line.
  const z = await zoom();
  const objects = await shown();
  const outlines = await rects(".ask-given");
  const onBlank = outlines.filter((o) => !objects.some((s) => near(o, s, 6 * z)) && !(line && near(o, line, 6 * z)));
  check("no outline is drawn on blank board where a folded-away card sits", outlines.length > 0 && onBlank.length === 0, { outlines: outlines.length, onBlank });
  check("the folded line is outlined, once", Boolean(line) && outlines.filter((o) => near(o, line!, 6 * z)).length === 1, { outlines });
  // 2. The group outline keeps to what is shown: the asking card and the folded line.
  const group = (await rects(`[data-ask-group="${second}"]`))[0];
  if (group) {
    const shownMembers = [objects.find((s) => s.id === second)!, ...(line ? [line] : [])];
    const room = union(shownMembers);
    const pad = 18 * z;
    check("the group outline spans only what is shown in it", within(group, { x: room.x - pad, y: room.y - pad, w: room.w + 2 * pad, h: room.h + 2 * pad }), { group, room });
  } else check("the group outline spans only what is shown in it (no group drawn)", true);

  // 3. A thread with nothing folded: the outlines are round the cards given, as before.
  await agent.call("canvas_page", { name: "Open" });
  const a = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 0, y: 0, width: 260, text: 'Plan A: two contractors' })"));
  const qq = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 300, y: 0, width: 260, text: 'Too expensive?' })"));
  await ev("(p, e) => { e.selectNone(); e.zoomToBounds({ x: -60, y: -60, w: 1100, h: 520 }, { immediate: true }); }");
  await ev("(p, e, id) => void p.select([id])", qq);
  await send();
  const third = await asked("Too expensive?");
  await ev("(p, e, id) => void p.select([id])", third);
  await page.waitForTimeout(500);
  const z3 = await zoom(), objects3 = await shown(), outlines3 = await rects(".ask-given");
  const aBox = objects3.find((s) => s.id === a)!;
  check("with nothing folded, the card beside is outlined round itself, as before", outlines3.some((o) => near(o, aBox, 6 * z3)) && outlines3.every((o) => objects3.some((s) => near(o, s, 6 * z3))), { outlines3 });
  await page.screenshot({ path: `${out}/fold-outline-open.png` });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
