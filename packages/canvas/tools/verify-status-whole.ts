// Browser check for item 173 (built on item 172's check): a state line that says what to do next (nobody listening, failed)
// is never cut short. On paired.cc, for an account no agent listens for, those lines are tone
// "waiting" ("<agent> was here … In your chat, ask it to answer this.", "No agent is listening
// for this account. Connect yours …"); with card B 24 px under the question they must show every
// word and cover none of B.
// Starts its own dev server (port 5239) unless PAIRED_URL is set:
//   node --import tsx tools/verify-status-whole.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5239, true);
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

  // paired.cc for an account no agent listens for: the link is hosted and nobody long-polls.
  // The dev page sets the same atoms the relay connection sets (same module, served by Vite).
  const hostedNobody = () => page.evaluate(async () => {
    const m = await import("/canvas/src/agent-client.ts" as string);
    m.agentLink.set({ ...m.agentLink.get(), mode: "hosted" });
    m.agentListeners.set(null);
  });
  const lineCase = async (label: string, want: RegExp, shot: string) => {
    const s: any = await until(async () => { const v = await status(); return v && want.test(v.text ?? "") ? v : undefined; }, `the ${label} line`);
    const card = await screenBox(b);
    check(`${label}: every word of it shows ("${s.text}")`, s.whole && !s.tight, s);
    check(`${label}: it is drawn over no part of card B`, !hits(s, card), { line: s, card });
    await page.screenshot({ path: `${out}/${shot}` });
  };
  await hostedNobody();
  await lineCase("hosted, an agent was here", /was here .* In your chat, ask it to answer this/, "status-whole-recent.png");
  // No agent has acted on this tab: the line says to connect one.
  await page.evaluate(async () => {
    const m = await import("/canvas/src/agent-client.ts" as string);
    m.agentActivity.set(null);
    m.agentListeners.set(null);
  });
  await lineCase("hosted, no agent for this account", /No agent is listening for this account/, "status-whole-nobody.png");
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
