// Browser check for item 227: Fit everything (the zoom bar's fit button, Shift 1) and Fit selection
// (Shift 2) never take the board past 100%, and show what they fit whole, clear of the tool strip,
// as every other framing on the canvas does (fitCamera). They used tldraw's zoomToFit and
// zoomToSelection: the first board went to 296% at 1440. A board bigger than the window still fits
// whole, zoomed out.
// Starts its own dev server (port 5295) unless PAIRED_URL is set:
//   node --import tsx tools/verify-fit-calm.ts [screenshot dir]
import { launch, ready, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5295, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
// Evaluated from a string: the page has no __name helper for functions named inside it.
// `ids` null: every object on the page; otherwise those objects.
const VIEW = (ids: string[] | null) => `(() => {
  const e = window.__pairedEditor;
  const strip = document.querySelector(".tool-strip").getBoundingClientRect();
  const shapes = ${JSON.stringify(ids)} ? ${JSON.stringify(ids)}.map((id) => e.getShape(id)) : e.getCurrentPageShapes();
  const boxes = shapes.map((s) => { const b = e.getShapePageBounds(s.id); const a = e.pageToScreen({ x: b.x, y: b.y }), c = e.pageToScreen({ x: b.maxX, y: b.maxY }); return { x: a.x, y: a.y, r: c.x, b: c.y }; });
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y)), r = Math.max(...boxes.map((b) => b.r)), b = Math.max(...boxes.map((b) => b.b));
  return { zoom: e.getZoomLevel(), box: { x: Math.round(x), y: Math.round(y), r: Math.round(r), b: Math.round(b) }, strip: { right: strip.right, bottom: strip.bottom }, w: innerWidth, h: innerHeight };
})()`;
type V = { zoom: number; box: { x: number; y: number; r: number; b: number }; strip: { right: number; bottom: number }; w: number; h: number };
const whole = (v: V) => v.box.x >= 0 && v.box.y >= 44 && v.box.r <= v.w && v.box.b <= v.h;
const clear = (v: V) => v.box.x >= v.strip.right || v.box.y >= v.strip.bottom;
for (const size of [{ name: "1440", width: 1440, height: 900, touch: false }, { name: "phone", width: 390, height: 844, touch: true }]) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(`${base}/canvas/`);
  await ready(page);
  await page.waitForTimeout(800);
  const view = async (ids: string[] | null) => (await page.evaluate(VIEW(ids))) as V;
  const reset = () => page.evaluate(`void window.__pairedEditor.setCamera({ x: 0, y: 0, z: 1 }, { immediate: true })`);
  const fitButton = page.getByRole("button", { name: "Fit all objects" });

  // 1. The first board, with the fit button.
  await reset();
  await (size.touch ? fitButton.tap() : fitButton.click());
  await page.waitForTimeout(500);
  const a = await view(null);
  check(`${size.name}: the fit button never zooms past 100%`, a.zoom <= 1 + 1e-6, { zoom: a.zoom });
  check(`${size.name}: it shows the whole board, clear of the tool strip`, whole(a) && clear(a), a);
  await page.screenshot({ path: `${out}/fit-calm-${size.name}-button.png` });

  // 2. Shift 1 does the same (keyboard; on the phone too, as a hardware keyboard would).
  await reset();
  await page.evaluate(`void window.__pairedEditor.selectNone()`);
  await page.keyboard.press("Shift+1");
  await page.waitForTimeout(500);
  const b = await view(null);
  check(`${size.name}: Shift 1 never zooms past 100% and shows the whole board clear of the strip`, b.zoom <= 1 + 1e-6 && whole(b) && clear(b), b);

  // 3. Shift 2 on one selected card.
  const card = (await page.evaluate(`(() => { const e = window.__pairedEditor; const s = e.getCurrentPageShapes().filter((x) => x.type === "card").sort((p, q) => q.y - p.y)[0]; e.select(s.id); return s.id; })()`)) as string;
  await reset();
  await page.evaluate(`void window.__pairedEditor.select(${JSON.stringify(card)})`);
  await page.keyboard.press("Shift+2");
  await page.waitForTimeout(500);
  const c = await view([card]);
  check(`${size.name}: Shift 2 on one card never zooms past 100% and shows it whole, clear of the strip`, c.zoom <= 1 + 1e-6 && whole(c) && clear(c), c);

  // 4. A board bigger than the window still fits whole, zoomed out.
  await page.evaluate(`(() => { for (let i = 0; i < 4; i++) window.paired.create({ kind: "note", x: 1500 * i, y: 1000 * i, width: 300, text: "Far card " + i }); })()`);
  await page.evaluate(`void window.__pairedEditor.selectNone()`);
  await reset();
  await (size.touch ? fitButton.tap() : fitButton.click());
  await page.waitForTimeout(500);
  const d = await view(null);
  check(`${size.name}: a board bigger than the window fits whole, zoomed out`, d.zoom < 1 && whole(d) && clear(d), d);
  check(`${size.name}: no page errors`, errors.length === 0, errors);
  await ctx.close();
}
await browser.close();
server?.stop();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
