// Browser check for item 233: an agent's canvas_focus frames by the canvas's own rule (#291's
// fitInView), over MCP. It called tldraw's zoomToSelection and zoomToFit: one short card on a first
// board at 1440 went to 437% with its left edge under the tool strip, and on a phone focus with no
// ids came up with the board's left edge under the strip. At 1440 x 900 and 390 x 844 (touch), focus
// on one card and focus on everything must each show what was asked for whole, clear of the tool
// strip, never past 100%.
// Starts its own dev server (port 5289) unless PAIRED_URL is set:
//   node --import tsx tools/verify-focus-calm.ts [screenshot dir]
import { launch, mcpAgent, ready, sessionOf, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5289, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
const errors: string[] = [];
// Evaluated from a string: the page has no __name helper for functions named inside it. `ids` empty
// means every top-level object on the page.
const VIEW = (ids: string[]) => `(() => {
  const e = window.__pairedEditor;
  const canvas = e.getContainer().getBoundingClientRect();
  const s = document.querySelector(".tool-strip").getBoundingClientRect();
  const strip = { right: s.right - canvas.left, bottom: s.bottom - canvas.top };
  const want = ${JSON.stringify(ids)};
  const shapes = want.length ? want.map((id) => e.getShape(id)) : e.getCurrentPageShapes().filter((x) => x.parentId === e.getCurrentPageId());
  const boxes = shapes.map((x) => { const b = e.getShapePageBounds(x.id); const tl = e.pageToViewport({ x: b.x, y: b.y }), br = e.pageToViewport({ x: b.maxX, y: b.maxY }); return { tl: { x: Math.round(tl.x), y: Math.round(tl.y) }, br: { x: Math.round(br.x), y: Math.round(br.y) } }; });
  const whole = boxes.every((b) => b.tl.x >= 0 && b.tl.y >= 0 && b.br.x <= canvas.width && b.br.y <= canvas.height);
  const clear = boxes.every((b) => b.tl.x >= strip.right || b.tl.y >= strip.bottom || b.br.y <= 0);
  return { zoom: +e.getZoomLevel().toFixed(3), whole, clear, boxes: boxes.slice(0, 4), strip, canvas: { w: canvas.width, h: canvas.height } };
})()`;
type V = { zoom: number; whole: boolean; clear: boolean };
for (const size of [{ name: "1440", width: 1440, height: 900, touch: false }, { name: "phone", width: 390, height: 844, touch: true }]) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(`${base}/canvas/`);
  await ready(page);
  await page.waitForTimeout(800);
  const agent = await mcpAgent(base, await sessionOf(page, base));
  const id: string = await page.evaluate(() => (window as unknown as { paired: { create(i: unknown): string } }).paired.create({ kind: "note", x: 300, y: 1200, text: "Short" }));
  await agent.call("canvas_focus", { ids: [id] });
  await page.waitForTimeout(600);
  const one = (await page.evaluate(VIEW([id]))) as V;
  check(`${size.name}: focus on one short card never zooms past 100%`, one.zoom <= 1 + 1e-6, one);
  check(`${size.name}: the card is whole in view, clear of the tool strip`, one.whole && one.clear, one);
  await page.screenshot({ path: `${out}/focus-calm-${size.name}-one.png` });
  await agent.call("canvas_focus", {});
  await page.waitForTimeout(600);
  const all = (await page.evaluate(VIEW([]))) as V;
  check(`${size.name}: focus on everything never zooms past 100%`, all.zoom <= 1 + 1e-6, all);
  check(`${size.name}: everything is whole in view, clear of the tool strip`, all.whole && all.clear, all);
  await page.screenshot({ path: `${out}/focus-calm-${size.name}-all.png` });
  await agent.close();
  await ctx.close();
}
check("no page errors", errors.length === 0, errors);

await browser.close();
server?.stop();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
