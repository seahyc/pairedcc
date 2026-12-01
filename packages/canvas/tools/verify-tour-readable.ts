// Browser check for item 225: the tour opens where it can be read. Menu → Tour board used to frame
// the whole page (zoomToFit): its six frames came up at 8% on a phone and 38% at 1440. On a phone
// (390 x 844, touch) and at 1440 x 900, it must open at a readable zoom (0.7 or more) with its first
// frame's top-left corner (its "1") in view, clear of the tool strip.
// Starts its own dev server (port 5287) unless PAIRED_URL is set:
//   node --import tsx tools/verify-tour-readable.ts [screenshot dir]
import { launch, ready, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5287, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const READABLE = 0.7;
const browser = await launch();
// Evaluated from a string: the page has no __name helper for functions named inside it.
const VIEW = `(() => {
  const e = window.__pairedEditor;
  const strip = document.querySelector(".tool-strip").getBoundingClientRect();
  const frames = e.getCurrentPageShapes().filter((s) => s.type === "frame").sort((a, b) => a.x - b.x);
  const first = frames.find((f) => f.props.name === "1") ?? frames[0];
  const corner = first ? e.pageToScreen({ x: e.getShapePageBounds(first.id).x, y: e.getShapePageBounds(first.id).y }) : null;
  const vp = e.getViewportPageBounds();
  const inView = e.getCurrentPageShapes().filter((s) => { const b = e.getShapePageBounds(s.id); return b && b.x < vp.maxX && b.maxX > vp.x && b.y < vp.maxY && b.maxY > vp.y; }).length;
  return { zoom: e.getZoomLevel(), page: e.getCurrentPage().name, frames: frames.length, corner, strip: { right: strip.right, bottom: strip.bottom }, w: innerWidth, h: innerHeight, inView };
})()`;
type V = { zoom: number; page: string; frames: number; corner: { x: number; y: number } | null; strip: { right: number; bottom: number }; w: number; h: number; inView: number };
const open = async (size: { width: number; height: number; touch: boolean }) => {
  const opts = { viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 2 };
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(`${base}/canvas/`);
  await ready(page);
  await page.waitForTimeout(800);
  const menu = async (name: RegExp) => {
    const press = (sel: string) => (size.touch ? page.tap(sel) : page.click(sel));
    await press("button[aria-haspopup='menu']");
    await page.waitForTimeout(250);
    const item = page.getByRole("menuitem", { name }).first();
    await (size.touch ? item.tap() : item.click());
    await page.waitForTimeout(600);
  };
  return { ctx, page, errors, menu };
};
for (const size of [{ name: "phone", width: 390, height: 844, touch: true }, { name: "1440", width: 1440, height: 900, touch: false }]) {
  const { ctx, page, errors, menu } = await open(size);
  await menu(/Tour board/);
  const v = (await page.evaluate(VIEW)) as V;
  check(`${size.name}: Menu → Tour board opens the tour (the case to prove)`, v.page === "Tour" && v.frames >= 2, { page: v.page, frames: v.frames });
  check(`${size.name}: at a readable zoom (0.7 or more)`, v.zoom >= READABLE - 1e-6, { zoom: v.zoom });
  const c = v.corner;
  check(`${size.name}: with its first frame's top-left corner in view, clear of the tool strip`, Boolean(c && c.x >= 0 && c.y >= 44 && c.x < v.w && c.y < v.h && (c.x >= v.strip.right || c.y >= v.strip.bottom)), { corner: c, strip: v.strip });
  await page.screenshot({ path: `${out}/tour-readable-${size.name}.png` });
  check(`${size.name}: no page errors`, errors.length === 0, errors);
  await ctx.close();
}

await browser.close();
server?.stop();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
