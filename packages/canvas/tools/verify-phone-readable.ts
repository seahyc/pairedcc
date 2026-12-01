// Browser check for item 211: a board laid out at 1440 and opened on a phone opens where it can be
// read. At 1440 the person asks "Should our reading group switch…?", the agent answers under it and
// the person comments on the answer (C). The board is then opened in a clean 390 x 844 touch
// profile, where nothing of it is in view, so it is reframed: it must show at a readable zoom
// (0.7 or more), the newest thing (the comment) whole and clear of the tool strip. A board that
// fits a phone at a readable zoom is still framed whole, as before.
// Starts its own dev server (port 5273) unless PAIRED_URL is set:
//   node --import tsx tools/verify-phone-readable.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, ready, savedToAccount, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5273, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const READABLE = 0.7;
const browser = await launch();
const phone = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errors: string[] = [];
  p.on("pageerror", (e: Error) => errors.push(e.message));
  await p.goto(`${base}/canvas/`);
  await ready(p);
  // The load from the board store, then its reframe.
  await p.waitForTimeout(2500);
  return { p, ctx, errors };
};
/** Screen box of a shape, the camera's zoom and the tool strip's box, in the page `p`. */
const view = (p: any, id: string) => p.evaluate((id: string) => {
  const e = (window as any).__pairedEditor;
  const b = e.getShapePageBounds(id);
  const a = e.pageToScreen({ x: b.x, y: b.y }), c = e.pageToScreen({ x: b.maxX, y: b.maxY });
  const s = document.querySelector(".tool-strip")!.getBoundingClientRect();
  return { box: { x: a.x, y: a.y, w: c.x - a.x, h: c.y - a.y }, z: e.getZoomLevel(), strip: { right: s.right, bottom: s.bottom }, screen: { w: innerWidth, h: innerHeight } };
}, id);
type V = Awaited<ReturnType<typeof view>>;
const whole = (v: V) => v.box.x >= 0 && v.box.y >= 0 && v.box.x + v.box.w <= v.screen.w && v.box.y + v.box.h <= v.screen.h;
const clearOfStrip = (v: V) => v.box.x >= v.strip.right || v.box.y >= v.strip.bottom;
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const asked = async (q: string): Promise<string> => (await until(async () => (await agent.call("canvas_asks", { state: "all" })).asks.find((x: any) => x.question === q)?.id as string | undefined, `the ask "${q}"`))!;

  // 1. The walk at 1440: question, answer, a comment on the answer.
  await page.waitForTimeout(500);
  await page.keyboard.press("n");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const question = "Should our reading group switch from monthly to fortnightly meetings?";
  await page.keyboard.type(question);
  await page.keyboard.press("Escape");
  const q = await asked(question);
  const a: any = await agent.call("canvas_answer", { id: q, text: "Picture the last month: three people finished the book, five did not. Fortnightly halves the pages per meeting, so more finish, but it doubles the evenings asked of them. What does the group miss most now: finishing, or meeting?" });
  const answerId = a.answers?.[0]?.id ?? a.id;
  await page.waitForTimeout(600);
  await ev("(p, e, id) => void p.select([id])", answerId);
  await page.keyboard.press("c");
  await page.waitForTimeout(300);
  await page.keyboard.type("Meeting, mostly. Half come for the people.");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const comment = (await ev("(p, e) => e.getCurrentPageShapes().find((s) => JSON.stringify(s.props.richText ?? '').includes('Half come for the people'))?.id")) as string;
  check("the person's comment is on the board at 1440", Boolean(comment));
  await ev("(p, e) => void e.selectNone()");
  check("the board is saved", await savedToAccount(page));
  await page.screenshot({ path: `${out}/phone-readable-desk.png` });

  // 2. The same board on a phone.
  const one = await phone();
  const v = await view(one.p, comment);
  check("on a phone, the board shows at a readable zoom (0.7 or more; card words at 11 px or more)", v.z >= READABLE - 1e-6, { zoom: v.z });
  check("the newest thing, the person's comment, is whole on screen", whole(v), v);
  check("it stands clear of the tool strip", clearOfStrip(v), { box: v.box, strip: v.strip });
  check("no page errors on the phone", one.errors.length === 0, one.errors);
  await one.p.screenshot({ path: `${out}/phone-readable-phone.png` });
  await one.ctx.close();

  // 3. A board that fits a phone readably is still framed whole: the page cleared to one card
  // far from where the phone's view starts.
  await ev("(p, e) => { e.deleteShapes([...e.getCurrentPageShapeIds()]); }");
  const small = (await ev("(p, e) => p.create({ kind: 'note', x: 2000, y: 2000, width: 300, text: 'Which venue is quieter?' })")) as any;
  const smallId = typeof small === "string" ? small : small.id;
  check("the small board is saved", await savedToAccount(page));
  const two = await phone();
  const w = await view(two.p, smallId);
  check("a small board is framed whole, at a readable zoom, as before", whole(w) && w.z >= READABLE - 1e-6, w);
  await two.ctx.close();
  check("no page errors at 1440", errors.length === 0, errors);
} finally {
  await browser.close();
  server?.stop();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
