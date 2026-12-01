// Browser check for item 221: the shortcuts sheet (?) keeps its words inside it at every width
// (text never leaves its container). Each row's keys used to be one unbroken line
// (`white-space: nowrap`), so a long one ("N, then click or Enter; or double-click the board")
// ran past the sheet's padding, and on a phone past its edge, where it was cut off. At 1440 x 900,
// 700 x 800 and on a phone (390 x 844), every row's name and keys must sit inside the sheet's
// padding and inside its own column, side by side without overlapping, and the keys must read
// whole (not clipped).
// Starts its own dev server (port 5279) unless PAIRED_URL is set:
//   node --import tsx tools/verify-shortcuts-fit.ts [screenshot dir]
import { launch, ready, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5279, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
// Evaluated from a string: the page has no __name helper for functions named inside it.
const MEASURE = `(() => {
  const sheet = document.querySelector(".shortcut-dialog");
  if (!sheet) return null;
  const s = sheet.getBoundingClientRect(), cs = getComputedStyle(sheet);
  const inner = { left: s.left + parseFloat(cs.paddingLeft), right: s.right - parseFloat(cs.paddingRight) };
  const range = document.createRange();
  const words = (el) => { range.selectNodeContents(el); return range.getBoundingClientRect(); };
  const rows = [...sheet.querySelectorAll(".shortcuts > div")].map((row) => {
    const dt = row.querySelector("dt"), dd = row.querySelector("dd");
    const a = words(dt), b = words(dd), box = dd.getBoundingClientRect();
    // The row's own column: the group it is listed in, so a row never runs into its neighbour column.
    const col = row.closest(".shortcut-grid > div").getBoundingClientRect();
    return {
      name: dt.textContent, keys: dd.textContent,
      inside: a.left >= inner.left - 0.5 && b.right <= inner.right + 0.5 && b.left >= inner.left - 0.5,
      inColumn: a.left >= col.left - 0.5 && b.right <= col.right + 0.5,
      apart: a.right <= b.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5,
      whole: b.width <= box.width + 0.5 && box.right <= innerWidth,
    };
  });
  return { rows, sheet: { left: Math.round(s.left), right: Math.round(s.right) }, inner };
})()`;
type Row = { name: string; keys: string; inside: boolean; inColumn: boolean; apart: boolean; whole: boolean };
for (const size of [{ name: "1440", width: 1440, height: 900, touch: false }, { name: "700", width: 700, height: 800, touch: false }, { name: "phone", width: 390, height: 844, touch: true }]) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(`${base}/canvas/`);
  await ready(page);
  await page.waitForTimeout(500);
  await page.keyboard.press("?");
  await page.waitForSelector(".shortcut-dialog");
  await page.evaluate("document.fonts.ready");
  await page.waitForTimeout(300);
  const m = (await page.evaluate(MEASURE)) as { rows: Row[] } | null;
  const rows = m?.rows ?? [];
  check(`${size.name}: the sheet lists its shortcuts`, rows.length >= 10, rows.length);
  const outside = rows.filter((r) => !r.inside), over = rows.filter((r) => !r.apart), cut = rows.filter((r) => !r.whole);
  check(`${size.name}: every row's words sit inside the sheet's padding`, outside.length === 0, outside.map((r) => r.keys));
  const spill = rows.filter((r) => !r.inColumn);
  check(`${size.name}: every row stays inside its own column`, spill.length === 0, spill.map((r) => r.keys));
  check(`${size.name}: a row's name and keys never overlap`, over.length === 0, over.map((r) => r.name));
  check(`${size.name}: every row's keys read whole`, cut.length === 0, cut.map((r) => r.keys));
  await page.screenshot({ path: `${out}/shortcuts-fit-${size.name}.png` });
  check(`${size.name}: no page errors`, errors.length === 0, errors);
  await ctx.close();
}
await browser.close();
server?.stop();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
