// Browser check for item 203: a folded thread's line stops short of anything shown in its row.
// The walk from the filing: ask "Which city for the offsite?", the agent offers three options,
// the person picks B (P) and asks the next question from a card right of the first one, in its
// row (where N, Enter put it in the filing); when the first thread folds, its line must not run under the new card. Then a
// card the person keeps right of a settled question, and a thread with nothing beside it (its line
// still spans its answers, as before).
// Starts its own dev server (port 5263) unless PAIRED_URL is set:
//   node --import tsx tools/verify-fold-room.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5263, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
type R = { x: number; y: number; w: number; h: number };
const hits = (a: R, b: R) => a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5;
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const asked = async (q: string): Promise<string> => (await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.question === q)?.id as string | undefined, `the ask "${q}"`))!;
  /** Every object shown on the page (not hidden, not an arrow), as screen boxes. */
  const shown = () => ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.type !== 'arrow' && !e.isShapeHidden(s)).map((s) => { const b = e.getShapePageBounds(s.id); const a = e.pageToScreen({ x: b.x, y: b.y }), c = e.pageToScreen({ x: b.maxX, y: b.maxY }); return { id: s.id, text: (s.props.richText ? JSON.stringify(s.props.richText).replace(/.*?\"text\":\"([^\"]*).*/, '$1') : s.type).slice(0, 30), x: a.x, y: a.y, w: c.x - a.x, h: c.y - a.y }; })") as Promise<(R & { id: string; text: string })[]>;
  const screenBox = (id: string) => ev("(p, e, id) => { const b = e.getShapePageBounds(id); const a = e.pageToScreen({ x: b.x, y: b.y }), c = e.pageToScreen({ x: b.maxX, y: b.maxY }); return { x: a.x, y: a.y, w: c.x - a.x, h: c.y - a.y }; }", id) as Promise<R>;
  const line = (id: string) => page.evaluate((id: string) => {
    const el = document.querySelector(`[data-fold-line="${id}"]`) as HTMLElement | null;
    if (!el) return undefined;
    // Whole: the words' own width (a Range, in fractions of a pixel) fits the box that shows them.
    const r = el.getBoundingClientRect(), q = el.querySelector(".fold-q") as HTMLElement, a = el.querySelector(".fold-a") as HTMLElement;
    return { x: r.x, y: r.y, w: r.width, h: r.height, question: q?.textContent, answer: a?.textContent, questionWhole: q ? ((range: Range) => (range.selectNodeContents(q), range.getBoundingClientRect().width <= q.getBoundingClientRect().width + 0.25))(document.createRange()) : false };
  }, id) as Promise<(R & { question: string; answer: string; questionWhole: boolean }) | undefined>;
  const clearOfAll = async (label: string, id: string, shot: string) => {
    await until(() => line(id), `${label}: the folded line`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const l = (await line(id))!;
    const crossed = (await shown()).filter((s) => hits(l, s));
    check(`${label}: the folded line runs under or over nothing shown`, crossed.length === 0, { line: l, crossed });
    check(`${label}: it is no narrower than the question card it stands for`, l.w >= (await screenBox(id)).w - 1, { line: l.w });
    check(`${label}: its question reads whole`, l.questionWhole, { question: l.question });
    await page.screenshot({ path: `${out}/${shot}` });
    return l;
  };

  // 1. The walk: question, three options, pick B, then N, Enter and the next question.
  // The welcome board settles its camera as fonts load; start the walk from one fixed view.
  await page.waitForTimeout(500);
  await ev("(p, e) => { e.selectNone(); e.setCamera({ x: 0, y: 0, z: 1 }, { immediate: true }); }");
  await page.waitForTimeout(200);
  await page.mouse.dblclick(1000, 700);
  await page.waitForTimeout(300);
  await page.keyboard.type("Which city for the offsite?");
  await page.keyboard.press("Escape");
  const first = await asked("Which city for the offsite?");
  const answer: any = await agent.call("canvas_answer", { id: first, alternatives: ["Lisbon: cheap flights for most of the team", "Berlin: venue already known", "Remote week, no travel"], dimensions: ["Cost"], values: [["mid"], ["mid"], ["low"]] });
  await page.waitForTimeout(800);
  await ev("(p, e, id) => void p.select([id])", answer.answers[1].id);
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  // In the filing N, Enter put the next card right of the question, in its row; where N puts it
  // depends on the view, so the check writes the person's card at that spot itself.
  const qp: any = await ev("(p, e, id) => { const b = e.getShapePageBounds(id); return { maxX: b.maxX, y: b.y }; }", first);
  const next = idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.maxX + 50, y: a.y + 8, width: 300, text: 'What would Berlin cost per person?' })", qp));
  await ev("(p, e, id) => void p.select([id])", next);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+Enter" : "Control+Enter");
  const second = await asked("What would Berlin cost per person?");
  await ev("(p, e) => void e.selectNone()");
  const nb = await screenBox(second), qb = await screenBox(first);
  check("the next question stands right of the first, in its row (the case to prove)", nb.x > qb.x + qb.w && nb.y < qb.y + 40 && nb.y + nb.h > qb.y, { next: nb, question: qb });
  await clearOfAll("after a pick and the next question", first, "fold-room-walk.png");

  // 2. A card the person keeps right of a question they then settle.
  await agent.call("canvas_page", { name: "Beside" });
  const q = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 0, y: 0, width: 300, text: 'Hire a designer?' })"));
  await ev("(p, e, id) => { e.select(id); }", q);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+Enter" : "Control+Enter");
  const ask2 = await asked("Hire a designer?");
  await agent.call("canvas_answer", { id: ask2, alternatives: ["Yes, for the launch quarter only", "No: move one developer to design reviews"] });
  const beside = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 360, y: 10, width: 220, text: 'Budget is fixed until March' })"));
  await ev("(p, e, a) => { e.selectNone(); e.zoomToBounds({ x: -60, y: -60, w: 1100, h: 520 }, { immediate: true }); }");
  await ev("(p, e, id) => void p.select([id])", q);
  await page.keyboard.press("s");
  await page.waitForTimeout(200);
  await ev("(p, e) => void e.selectNone()");
  await page.waitForTimeout(300);
  const l2 = await clearOfAll("a settled question with a card beside it", q, "fold-room-beside.png");
  check("the card beside it is still shown whole", (await shown()).some((s) => s.id === beside), "");
  void l2;

  // 3. Nothing beside: the line still spans the question and its answers, as before.
  await agent.call("canvas_page", { name: "Alone" });
  const q3 = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 0, y: 0, width: 300, text: 'Which venue?' })"));
  await ev("(p, e, id) => { e.select(id); }", q3);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+Enter" : "Control+Enter");
  const ask3 = await asked("Which venue?");
  await agent.call("canvas_answer", { id: ask3, alternatives: ["The old mill", "The library hall", "A hotel room"] });
  await ev("(p, e) => { e.selectNone(); e.zoomToBounds({ x: -60, y: -60, w: 1100, h: 520 }, { immediate: true }); }");
  await ev("(p, e, id) => void p.select([id])", q3);
  await page.keyboard.press("s");
  await ev("(p, e) => void e.selectNone()");
  const l3 = (await until(() => line(q3), "the lone folded line"))!;
  const z = (await ev("(p, e) => e.getZoomLevel()")) as number;
  check("with nothing beside, the line spans its answers as before (560 on the page)", Math.abs(l3.w / z - 560) < 2, { width: l3.w / z });
  await page.screenshot({ path: `${out}/fold-room-alone.png` });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
