// Browser check for item 237: an import opens where its start can be read. Menu → Import a file
// framed the import's first view with zoomToBounds: a five-paragraph Markdown file came up at 58% on
// a 390 px phone, its words about 9 px tall, below the 0.7 floor every other framing keeps (#275).
// On a phone (390 x 844, touch) and at 1440 x 900, the person's Markdown import and an agent's
// canvas_import with focus must each open at 0.7 to 100%, with the import's heading (its file name)
// in view and clear of the tool strip, and its first section's top-left corner in view. A one-table
// CSV import still opens at 100%, whole.
// Starts its own dev servers (ports 5292-5295, one board store per case) unless PAIRED_URL is set:
//   node --import tsx tools/verify-import-readable.ts [screenshot dir]
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch, mcpAgent, ready, sessionOf, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const READABLE = 0.7;
const dir = mkdtempSync(join(tmpdir(), "import-readable-"));
const MD = "# Offsite notes\n\nWe need a venue for forty people within an hour of the office, with a room for the whole group and two smaller rooms.\n\nBudget is tight; the train is cheaper than flights for everyone but the Lisbon team.\n\nThe date moves if the venue is not free in the second week of March.\n\nCatering should cover two vegetarian and one vegan option at every meal.\n\nWe want one afternoon outside, weather permitting.\n";
const md = join(dir, "notes.md"), csv = join(dir, "prices.csv");
writeFileSync(md, MD);
writeFileSync(csv, "Plan,Seats,Price\nStarter,3,12\nTeam,10,40\nBusiness,50,180\nEnterprise,200,600\n");
const browser = await launch();
const errors: string[] = [];
// Evaluated from a string: the page has no __name helper for functions named inside it.
const VIEW = (title: string, first: string) => `(() => {
  const e = window.__pairedEditor;
  const canvas = e.getContainer().getBoundingClientRect();
  const s = document.querySelector(".tool-strip").getBoundingClientRect();
  const strip = { right: s.right - canvas.left, bottom: s.bottom - canvas.top };
  const text = (x) => JSON.stringify(x.props);
  const find = (t) => e.getCurrentPageShapes().find((x) => !x.meta.seed && text(x).includes(t));
  const corner = (x) => { if (!x) return null; const b = e.getShapePageBounds(x.id); const p = e.pageToViewport({ x: b.x, y: b.y }); const q = e.pageToViewport({ x: b.maxX, y: b.maxY }); return { x: Math.round(p.x), y: Math.round(p.y), r: Math.round(q.x), b: Math.round(q.y) }; };
  return { zoom: +e.getZoomLevel().toFixed(3), title: corner(find(${JSON.stringify(title)})), first: corner(find(${JSON.stringify(first)})), strip, canvas: { w: canvas.width, h: canvas.height } };
})()`;
type P = { x: number; y: number; r: number; b: number } | null;
type V = { zoom: number; title: P; first: P; strip: { right: number; bottom: number }; canvas: { w: number; h: number } };
const inView = (p: P, v: V) => Boolean(p && p.x >= 0 && p.y >= 0 && p.x < v.canvas.w && p.y < v.canvas.h);
const clear = (p: P, v: V) => Boolean(p && (p.x >= v.strip.right || p.y >= v.strip.bottom));
const whole = (p: P, v: V) => Boolean(p && inView(p, v) && p.r <= v.canvas.w && p.b <= v.canvas.h);

let port = 5292;
for (const size of [{ name: "phone", width: 390, height: 844, touch: true }, { name: "1440", width: 1440, height: 900, touch: false }]) {
  for (const how of ["person", "agent"] as const) {
    const server = process.env.PAIRED_URL ? undefined : await startServer(port++, true);
    const base = process.env.PAIRED_URL ?? server!.base;
    const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on("pageerror", (e: Error) => errors.push(e.message));
    await page.goto(`${base}/canvas/`);
    await ready(page);
    await page.waitForTimeout(800);
    const importFile = async (file: string) => {
      await (size.touch ? page.tap("button[aria-haspopup='menu']") : page.click("button[aria-haspopup='menu']"));
      await page.waitForTimeout(250);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("menuitem", { name: /Import a file/ }).click()]);
      await chooser.setFiles(file);
      await page.waitForTimeout(1200);
    };
    if (how === "person") await importFile(md);
    else {
      const agent = await mcpAgent(base, await sessionOf(page, base));
      await agent.call("canvas_import", { content: MD, format: "markdown", name: "notes.md", focus: true });
      await agent.close();
      await page.waitForTimeout(1200);
    }
    const v = (await page.evaluate(VIEW("notes.md", "forty people"))) as V;
    const who = `${size.name}, ${how === "person" ? "Import a file" : "an agent's canvas_import"}`;
    check(`${who}: a Markdown import opens at a readable zoom, never past 100%`, v.zoom >= READABLE - 1e-6 && v.zoom <= 1 + 1e-6, { zoom: v.zoom });
    check(`${who}: its heading is in view, clear of the tool strip`, inView(v.title, v) && clear(v.title, v), { title: v.title, strip: v.strip });
    check(`${who}: its first section's top-left corner is in view, clear of the tool strip`, inView(v.first, v) && clear(v.first, v), { first: v.first });
    await page.screenshot({ path: `${out}/import-readable-${size.name}-${how}.png` });
    if (how === "person") {
      await importFile(csv);
      const t = (await page.evaluate(VIEW("prices.csv", "Enterprise"))) as V;
      check(`${size.name}: a one-table CSV import opens at 100%, the table whole and clear of the tool strip`, Math.abs(t.zoom - 1) < 1e-6 && whole(t.first, t) && clear(t.first, t), { zoom: t.zoom, table: t.first });
    }
    await ctx.close();
    server?.stop();
  }
}
check("no page errors", errors.length === 0, errors);

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
