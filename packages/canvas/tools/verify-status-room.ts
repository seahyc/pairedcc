// Browser check for item 172: a state line that says what to do next (nobody listening, failed)
// is never cut short, so with a card close under its question it must go where it has room
// (beside the question) instead of being drawn over that card. The person selects card A and
// presses C; the comment lands right of A with card B 24 px under it. Its unheard line, and then
// its failed line, must cover none of B and show every word; once answered, the line keeps to one
// line under the question as #182 made it.
// Starts its own dev server (port 5238) unless PAIRED_URL is set:
//   node --import tsx tools/verify-status-room.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5238, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
type R = { x: number; y: number; w: number; h: number };
const hits = (a: R, b: R) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const note = async (text: string, x: number, y: number) => idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: 160, text: a.text })", { text, x, y }));
  const pageBox = (id: string) => ev("(p, e, id) => { const b = e.getShapePageBounds(id); return { x: b.x, y: b.y, w: b.w, h: b.h, maxX: b.maxX }; }", id) as Promise<any>;
  const screenBox = (id: string) => ev("(p, e, id) => { const b = e.getShapePageBounds(id); const a = e.pageToScreen({ x: b.x, y: b.y }), c = e.pageToScreen({ x: b.maxX, y: b.maxY }); return { x: a.x, y: a.y, w: c.x - a.x, h: c.y - a.y }; }", id) as Promise<R>;
  /** The state line on screen: its box, its tone, its side, whether it is cut to one line, and whether its words all show. */
  const status = () => page.evaluate(() => {
    const el = document.querySelector(".ask-status") as HTMLElement | null;
    if (!el) return undefined;
    const r = el.getBoundingClientRect(), text = el.querySelector(".ask-status-text") as HTMLElement;
    return { x: r.x, y: r.y, w: r.width, h: r.height, tone: el.dataset.askTone, side: el.dataset.askSide, tight: el.classList.contains("ask-status--tight"), whole: text.scrollWidth <= text.clientWidth + 1, text: text.textContent };
  });
  await agent.call("canvas_page", { name: "Status room" });
  const a = await note("Plan A: hire two contractors", 0, 0);
  const ab = await pageBox(a);
  const b = await note("Plan B: one full-time hire", ab.maxX + 56, ab.y + 96);
  await ev("(p, e, a) => { e.selectNone(); e.zoomToBounds({ x: a.x - 40, y: a.y - 40, w: 1100, h: 420 }, { immediate: true }); }", ab);
  await page.waitForTimeout(300);
  await ev("(p, e, id) => void p.select([id])", a);
  await page.keyboard.press("c");
  await page.waitForTimeout(300);
  await page.keyboard.type("Too expensive?");
  await page.keyboard.press("Escape");
  const ask: string = await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.question === "Too expensive?")?.id, "the ask");
  await ev("(p, e) => void e.selectNone()");
  const qb = await pageBox(ask), bb = await pageBox(b);
  check("card B sits close under the question (the case to prove)", bb.y - (qb.y + qb.h) < 46, { gap: Math.round(bb.y - (qb.y + qb.h)) });

  const lineCase = async (label: string, shot: string) => {
    const s: any = await until(async () => { const v = await status(); return v && v.tone !== "waiting" ? v : undefined; }, `the ${label} line`);
    const card = await screenBox(b);
    check(`${label}: the line (${s.tone}) is drawn over no part of card B`, !hits(s, card), { line: s, card });
    check(`${label}: every word of it shows`, s.whole && !s.tight, { text: s.text });
    check(`${label}: it covers no part of its own question or card A`, !hits(s, await screenBox(ask)) && !hits(s, await screenBox(a)), s);
    await page.screenshot({ path: `${out}/${shot}` });
  };
  await page.waitForTimeout(1500);
  await lineCase("nobody listening", "status-room-nobody.png");
  await agent.call("canvas_ask_status", { id: ask, state: "failed", error: "The pricing sheet is not on the board, so I cannot compare the plans." });
  await until(async () => (await status())?.tone === "failed", "the failed line");
  await lineCase("failed", "status-room-failed.png");

  await agent.call("canvas_answer", { id: ask, text: "Plan A costs more over a year." });
  const done: any = await until(async () => { const v = await status(); return v?.tone === "done" ? v : undefined; }, "the answered line");
  check("answered: the line keeps to one line under the question, as before", done.tight && done.side !== "beside", done);
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
