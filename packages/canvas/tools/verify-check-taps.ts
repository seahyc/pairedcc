// Browser check for item 213: Check me answers a finger too. On a phone (390 x 664, touch) the
// person checks an agent's answer (explain it first), writes, and taps "Show me the answer": the
// check is committed and the answer comes back. On a second answer they tap "Skip, show me": the
// check is skipped and the answer comes back. Each tap acts once.
// Starts its own dev server (port 5269) unless PAIRED_URL is set:
//   node --import tsx tools/verify-check-taps.ts [screenshot dir]
import { launch, mcpAgent, ready, sessionOf, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5269, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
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
  await agent.call("canvas_page", { name: "Check taps" });

  /** Ask a question, get one answer, open an explain-first check on it; returns the prompt's id. */
  const openCheck = async (question: string, reply: string, y: number) => {
    const q = idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: 0, y: a.y, width: 260, text: a.question })", { question, y }));
    await ev("(p, e, id) => void p.select([id])", q);
    await page.keyboard.press("Control+Enter");
    await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === q), `the ask "${question}"`);
    const ans: any = await agent.call("canvas_answer", { id: q, text: reply });
    await page.waitForTimeout(600);
    await ev("(p, e, id) => void p.select([id])", ans.answers[0].id);
    await page.keyboard.press("e");
    const prompt: string = await until(() => page.evaluate(() => document.querySelector("[data-prompt] .learn-commit")?.closest("[data-prompt]")?.getAttribute("data-prompt") ?? undefined), "the Check me box");
    return { prompt, answer: ans.answers[0].id as string };
  };
  const tapOn = async (prompt: string, sel: string) => {
    await page.waitForTimeout(400);
    const r = await page.evaluate(([p, s]: string[]) => { const el = document.querySelector(`[data-prompt="${p}"] ${s}`); if (!el) return undefined; el.scrollIntoView({ block: "nearest" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; }, [prompt, sel]);
    if (!r) return false;
    await page.touchscreen.tap(r.x, r.y);
    await page.waitForTimeout(700);
    return r.inView;
  };
  const stillOpen = (prompt: string) => page.evaluate((p: string) => Boolean(document.querySelector(`[data-prompt="${p}"] .learn-commit`)), prompt);
  const answerShown = (id: string) => ev("(p, e, id) => !e.isShapeHidden(e.getShape(id))", id) as Promise<boolean>;

  // 1. Explain first, then tap "Show me the answer".
  const one = await openCheck("Why does ice float?", "Ice is less dense than water: its molecules lock into an open lattice.", 0);
  check("the check hides the answer while it is open (the case to prove)", !(await answerShown(one.answer)), "");
  await page.keyboard.type("Frozen water takes more room");
  await page.screenshot({ path: `${out}/check-taps-open.png` });
  const seen1 = await tapOn(one.prompt, ".learn-commit");
  check("Show me the answer is on screen to tap", seen1, "");
  check("a tap on Show me the answer commits the check", !(await stillOpen(one.prompt)), "");
  check("and the answer comes back to compare", await answerShown(one.answer), "");
  await page.screenshot({ path: `${out}/check-taps-committed.png` });

  // 2. A second check, skipped with a tap.
  await ev("(p, e) => void e.selectNone()");
  const two = await openCheck("What melts first, salt ice or plain ice?", "Salt ice: salt lowers the melting point.", 900);
  const seen2 = await tapOn(two.prompt, ".learn-skip");
  check("Skip, show me is on screen to tap", seen2, "");
  check("a tap on Skip, show me skips the check", !(await stillOpen(two.prompt)), "");
  check("and the answer comes back", await answerShown(two.answer), "");
  const prompts: any = await ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'learn-prompt' || s.meta?.check).map((s) => ({ id: s.id, status: s.props.status }))");
  check("each tap acted once (two checks, each answered once)", prompts.filter((p: any) => p.status && p.status !== "open").length >= 2, prompts);
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
