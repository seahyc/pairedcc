// Browser check for item 225, its second half: a board file opens where it can be read. Menu → Open
// board file used to frame the whole page (zoomToFit), and on a phone the camera was set for the
// window the file was saved in (loading a snapshot replaces tldraw's instance record, screen size
// included, until tldraw measures the canvas again): a board saved at 1440 came up at 27% with its
// last card off the phone. A board of thirteen cards is laid out and exported at 1440, then opened
// on a phone (390 x 844, touch) and at 1440 x 900. Once the board has settled (1.5 s later, after
// tldraw has measured the canvas itself) it must show the card last written, whole, at a readable
// zoom (0.7 or more), clear of the tool strip, with every card in the file on the board.
// Starts its own dev server (port 5288) unless PAIRED_URL is set:
//   node --import tsx tools/verify-open-file-readable.ts [screenshot dir]
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch, ready, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5288, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const READABLE = 0.7, LAST = "The last thing I wrote";
const browser = await launch();
const errors: string[] = [];

// The file: thirteen of the person's cards spread over a 1440 board, the last one written far right.
const maker = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const mk = await maker.newPage();
mk.on("pageerror", (e: Error) => errors.push(e.message));
await mk.goto(`${base}/canvas/`);
await ready(mk);
await mk.waitForTimeout(800);
await mk.evaluate((last: string) => {
  const w = window as unknown as { paired: { create(i: unknown): string } };
  for (let i = 0; i < 12; i++) w.paired.create({ kind: "note", x: 200 + (i % 4) * 900, y: 600 + Math.floor(i / 4) * 700, text: `Thought ${i + 1}: written at 1440, to be read on a phone` });
  w.paired.create({ kind: "note", x: 3000, y: 2400, text: last });
}, LAST);
await mk.waitForTimeout(500);
const COUNT = `(() => window.__pairedEditor.getCurrentPageShapes().length)()`;
const made = (await mk.evaluate(COUNT)) as number;
await mk.click("button[aria-haspopup='menu']");
await mk.waitForTimeout(250);
const [download] = await Promise.all([mk.waitForEvent("download"), mk.getByRole("menuitem", { name: /Export board file/ }).click()]);
const file = join(mkdtempSync(join(tmpdir(), "open-file-")), "board.json");
await download.saveAs(file);
await maker.close();

// Evaluated from a string: the page has no __name helper for functions named inside it.
const VIEW = `(() => {
  const e = window.__pairedEditor;
  const strip = document.querySelector(".tool-strip").getBoundingClientRect();
  const canvas = e.getContainer().getBoundingClientRect();
  const shapes = e.getCurrentPageShapes();
  const last = shapes.find((s) => JSON.stringify(s.props).includes(${JSON.stringify(LAST)}));
  const b = last && e.getShapePageBounds(last.id);
  const tl = b && e.pageToViewport({ x: b.x, y: b.y }), br = b && e.pageToViewport({ x: b.maxX, y: b.maxY });
  return { zoom: e.getZoomLevel(), count: shapes.length, tl, br, canvas: { w: canvas.width, h: canvas.height }, strip: { right: strip.right - canvas.left, bottom: strip.bottom - canvas.top } };
})()`;
type P = { x: number; y: number };
type V = { zoom: number; count: number; tl?: P; br?: P; canvas: { w: number; h: number }; strip: { right: number; bottom: number } };
for (const size of [{ name: "phone", width: 390, height: 844, touch: true }, { name: "1440", width: 1440, height: 900, touch: false }]) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(`${base}/canvas/`);
  await ready(page);
  await page.waitForTimeout(800);
  const press = (sel: string) => (size.touch ? page.tap(sel) : page.click(sel));
  await press("button[aria-haspopup='menu']");
  await page.waitForTimeout(250);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("menuitem", { name: /Open board file/ }).first().click()]);
  await chooser.setFiles(file);
  // Settled: tldraw has measured the canvas again by now (it took about half a second in the filing).
  await page.waitForTimeout(1500);
  const v = (await page.evaluate(VIEW)) as V;
  check(`${size.name}: every card in the file is on the board`, v.count === made, { opened: v.count, made });
  check(`${size.name}: at a readable zoom (0.7 or more)`, v.zoom >= READABLE - 1e-6, { zoom: +v.zoom.toFixed(3) });
  const whole = Boolean(v.tl && v.br && v.tl.x >= 0 && v.tl.y >= 0 && v.br.x <= v.canvas.w && v.br.y <= v.canvas.h);
  const clear = Boolean(v.tl && (v.tl.x >= v.strip.right || v.tl.y >= v.strip.bottom));
  check(`${size.name}: the card last written is whole in view, clear of the tool strip`, whole && clear, { tl: v.tl, br: v.br, canvas: v.canvas, strip: v.strip });
  await page.screenshot({ path: `${out}/open-file-readable-${size.name}.png` });
  await ctx.close();
}
check("no page errors", errors.length === 0, errors);

await browser.close();
server?.stop();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
