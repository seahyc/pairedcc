// Browser check for item 209: a tap works on the buttons drawn on the board. A touch over the
// board never becomes a click, so on a phone (390 x 664, touch) the person taps: a folded thread's
// line (it opens), Fold on its state line (it folds again), and Send again on an ask nobody has
// picked up (it is sent again, once). Each tap acts once. A mouse click on the folded line still
// opens it at 1440.
// Starts its own dev server (port 5267) unless PAIRED_URL is set:
//   node --import tsx tools/verify-board-taps.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, ready, sessionOf, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5267, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
type R = { x: number; y: number; w: number; h: number };
const browser = await launch();
const centre = (r: R) => ({ x: r.x + Math.min(40, r.w / 2), y: r.y + r.h / 2 });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(`${base}/canvas/`);
  await ready(page);
  const agent = await mcpAgent(base, await sessionOf(page, base), "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const rect = (sel: string) => page.evaluate((sel: string) => { const el = document.querySelector(sel); if (!el) return undefined; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel) as Promise<R | undefined>;
  const askState = async (id: string) => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === id);

  await agent.call("canvas_page", { name: "Taps" });
  const q = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 0, y: 0, width: 260, text: 'Which venue for the offsite?' })"));
  await ev("(p, e, id) => { e.select(id); e.setCamera({ x: 100, y: 60, z: 1 }, { immediate: true }); }", q);
  await page.keyboard.press("Control+Enter");
  await until(() => askState(q), "the ask");
  const ans: any = await agent.call("canvas_answer", { id: q, alternatives: ["The old mill by the river", "The library hall"] });
  await page.waitForTimeout(800);
  await ev("(p, e, id) => void p.select([id])", ans.answers[0].id);
  await page.keyboard.press("p");
  await ev("(p, e) => { e.selectNone(); e.setCamera({ x: 100, y: 60, z: 1 }, { immediate: true }); }");
  const line = await until(() => rect(`[data-fold-line="${q}"]`), "the folded line");
  check("the finished thread is folded to one line (the case to prove)", Boolean(line), line);
  await page.screenshot({ path: `${out}/board-taps-folded.png` });

  // 1. Tap the folded line: the thread opens, once.
  await page.touchscreen.tap(centre(line!).x, centre(line!).y);
  await page.waitForTimeout(500);
  const opened = !(await rect(`[data-fold-line="${q}"]`)) && Boolean(await ev("(p, e, id) => !e.isShapeHidden(e.getShape(id))", q));
  check("a tap on the folded line opens the thread", opened, "");
  await page.screenshot({ path: `${out}/board-taps-opened.png` });

  // 2. Tap Fold on its state line: it folds again.
  const fold = await rect(`[data-fold="${q}"]`);
  check("the opened thread offers Fold", Boolean(fold), fold);
  if (fold) {
    await page.touchscreen.tap(fold.x + fold.w / 2, fold.y + fold.h / 2);
    await page.waitForTimeout(500);
    check("a tap on Fold folds the thread again", Boolean(await rect(`[data-fold-line="${q}"]`)), "");
  }

  // 3. Tap Send again on an ask nobody picked up: it is sent again, once.
  const q2 = idOf(await ev("(p, e) => p.create({ kind: 'note', x: 0, y: 300, width: 260, text: 'Is the mill free in May?' })"));
  await ev("(p, e, id) => { e.select(id); }", q2);
  await page.keyboard.press("Control+Enter");
  const before = await until(() => askState(q2), "the second ask");
  await ev("(p, e) => { e.selectNone(); e.setCamera({ x: 100, y: -200, z: 1 }, { immediate: true }); }");
  const again = await until(async () => {
    const r = await page.evaluate((id: string) => { const el = [...document.querySelectorAll(".ask-status button")].find((b) => /Send again|Retry/.test(b.textContent ?? "")) as HTMLElement | undefined; if (!el) return undefined; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, text: el.textContent }; }, q2);
    return r;
  }, "Send again on the unheard ask", 20000);
  await page.screenshot({ path: `${out}/board-taps-send-again.png` });
  await page.touchscreen.tap(again!.x + again!.w / 2, again!.y + again!.h / 2);
  await page.waitForTimeout(600);
  const after = await askState(q2);
  check(`a tap on ${again!.text} sends the ask again, once`, after.attempt === before.attempt + 1, { before: before.attempt, after: after.attempt });
  check("no page errors on the phone", errors.length === 0, errors.slice(0, 3));
  await context.close();

  // 4. A mouse click on the folded line still opens it.
  const { page: desk, session: deskSession, errors: deskErrors } = await openCanvas(browser, base);
  const deskAgent = await mcpAgent(base, deskSession, "Verifier");
  const dev = (fn: string, arg?: unknown) => desk.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  await deskAgent.call("canvas_page", { name: "Click" });
  const dq = idOf(await dev("(p, e) => p.create({ kind: 'note', x: 0, y: 0, width: 300, text: 'Which venue for the offsite?' })"));
  await dev("(p, e, id) => void p.select([id])", dq);
  await desk.keyboard.press("Control+Enter");
  await until(async () => (await deskAgent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === dq), "the ask at 1440");
  const dans: any = await deskAgent.call("canvas_answer", { id: dq, alternatives: ["The old mill by the river", "The library hall"] });
  await desk.waitForTimeout(600);
  await dev("(p, e, id) => void p.select([id])", dans.answers[0].id);
  await desk.keyboard.press("p");
  await dev("(p, e) => { e.selectNone(); e.setCamera({ x: 300, y: 300, z: 1 }, { immediate: true }); }");
  const deskLine = await until(() => desk.evaluate((id: string) => { const el = document.querySelector(`[data-fold-line="${id}"]`); if (!el) return undefined; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, dq) as Promise<R | undefined>, "the folded line at 1440");
  void deskLine;
  await desk.waitForTimeout(400);
  await desk.locator(`[data-fold-line="${dq}"]`).click();
  await desk.waitForTimeout(400);
  check("a mouse click on the folded line still opens it, once (1440)", !(await desk.evaluate((id: string) => Boolean(document.querySelector(`[data-fold-line="${id}"]`)), dq)) && Boolean(await dev("(p, e, id) => !e.isShapeHidden(e.getShape(id))", dq)), "");
  await desk.screenshot({ path: `${out}/board-taps-desktop.png` });
  check("no page errors at 1440", deskErrors.length === 0, deskErrors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
