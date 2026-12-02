// Browser check for item 238: going to a group from the whole board (O) and to a mark from the
// feedback queue lands where it can be read. Both framed with tldraw's zoomToBounds and a padding,
// with no floor and no tool strip: on a 390 px phone a two-by-two group of the person's cards came up
// at about half size, and a comment with its card smaller still. On a phone (390 x 844, touch) and
// at 1440 x 900: after pressing the group in O, the view is at 0.7 to 100% with the group's first
// card's top-left corner in view, clear of the tool strip; after pressing the comment in the queue,
// the view is at 0.7 to 100% with the comment whole in view, clear of the tool strip.
// Starts its own dev servers (ports 5296, 5297; one board store per size) unless PAIRED_URL is set:
//   node --import tsx tools/verify-jump-readable.ts [screenshot dir]
import { launch, ready, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const READABLE = 0.7;
const browser = await launch();
const errors: string[] = [];
// Evaluated from a string: the page has no __name helper for functions named inside it.
const VIEW = (match: string) => `(() => {
  const e = window.__pairedEditor;
  const canvas = e.getContainer().getBoundingClientRect();
  const s = document.querySelector(".tool-strip").getBoundingClientRect();
  const strip = { right: s.right - canvas.left, bottom: s.bottom - canvas.top };
  const x = e.getCurrentPageShapes().find((x) => JSON.stringify(x.props).includes(${JSON.stringify(match)}));
  const b = x && e.getShapePageBounds(x.id);
  const p = b && e.pageToViewport({ x: b.x, y: b.y }), q = b && e.pageToViewport({ x: b.maxX, y: b.maxY });
  return { zoom: +e.getZoomLevel().toFixed(3), box: b ? { x: Math.round(p.x), y: Math.round(p.y), r: Math.round(q.x), b: Math.round(q.y) } : null, strip, canvas: { w: canvas.width, h: canvas.height } };
})()`;
type V = { zoom: number; box: { x: number; y: number; r: number; b: number } | null; strip: { right: number; bottom: number }; canvas: { w: number; h: number } };
const cornerIn = (v: V) => Boolean(v.box && v.box.x >= 0 && v.box.y >= 0 && v.box.x < v.canvas.w && v.box.y < v.canvas.h && (v.box.x >= v.strip.right || v.box.y >= v.strip.bottom));
const wholeIn = (v: V) => cornerIn(v) && Boolean(v.box && v.box.r <= v.canvas.w && v.box.b <= v.canvas.h);
const readable = (v: V) => v.zoom >= READABLE - 1e-6 && v.zoom <= 1 + 1e-6;

let port = 5296;
for (const size of [{ name: "phone", width: 390, height: 844, touch: true }, { name: "1440", width: 1440, height: 900, touch: false }]) {
  const server = process.env.PAIRED_URL ? undefined : await startServer(port++, true);
  const base = process.env.PAIRED_URL ?? server!.base;
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("pageerror", (e: Error) => errors.push(e.message));
  const press = (sel: string) => (size.touch ? page.tap(sel) : page.click(sel));
  await page.goto(`${base}/canvas/`);
  await ready(page);
  await page.waitForTimeout(800);
  // A two-by-two group of the person's cards, well away from the first board.
  const first: string = await page.evaluate(() => {
    const w = window as unknown as { paired: { create(i: unknown): string } };
    const texts = ["Rent near the office", "Buy further out", "Ask the bank first", "Wait a year"];
    const ids = texts.map((text, i) => w.paired.create({ kind: "note", x: 2000 + (i % 2) * 330, y: 2000 + Math.floor(i / 2) * 140, text }));
    return ids[0];
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => void (window as any).__pairedEditor.selectNone());
  await page.keyboard.press("o");
  await page.waitForTimeout(500);
  await press(`[data-overview-group]:has-text("Rent")`).catch(async () => press("[data-overview-group]:last-child"));
  await page.waitForTimeout(700);
  const fly = (await page.evaluate(VIEW("Rent near the office"))) as V;
  check(`${size.name}: O, then the group, lands at a readable zoom, never past 100%`, readable(fly), { zoom: fly.zoom });
  check(`${size.name}: with the group's first card's top-left corner in view, clear of the tool strip`, cornerIn(fly), fly);
  await page.screenshot({ path: `${out}/jump-readable-${size.name}-overview.png` });

  // A comment on the first card, then the view moved away, then the comment from the queue.
  await page.evaluate((id: string) => (window as any).paired.select([id]), first);
  await page.keyboard.press("c");
  await page.waitForTimeout(300);
  await page.keyboard.type("Before the lease ends in June, check the notice period");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.evaluate(() => { const e = (window as any).__pairedEditor; e.selectNone(); e.setCamera({ x: 0, y: 0, z: 1 }, { immediate: true }); });
  await page.waitForSelector(".marks-counter");
  await press(".marks-counter");
  await page.waitForTimeout(400);
  await press(".right-panel .feedback-jump");
  await page.waitForTimeout(700);
  const jump = (await page.evaluate(VIEW("notice period"))) as V;
  check(`${size.name}: the comment from the feedback queue lands at a readable zoom, never past 100%`, readable(jump), { zoom: jump.zoom });
  check(`${size.name}: with the comment whole in view, clear of the tool strip`, wholeIn(jump), jump);
  await page.screenshot({ path: `${out}/jump-readable-${size.name}-queue.png` });
  await ctx.close();
  server?.stop();
}
check("no page errors", errors.length === 0, errors);

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
