// Browser check (items 234 and 236): a double-click, double-tap or C near a card writes the new card beside
// it, not on top of it.
//
// Starts its own dev server of this checkout with an empty board store. On the first board, at
// 1440 x 900 and on a 390 x 844 phone, the person double-clicks (double-taps) just under the hint
// card, and at 1440 also a little left of it: the new card being written must cover nothing and
// stay near the tap. A double-click in open space puts the card exactly where it always went.
// C with nothing selected pins a comment at the pointer by the same rule (item 236).
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-write-beside.mjs <screenshot dir>
//
// Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-write-beside.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const port = 5234;
const boards = mkdtempSync(join(tmpdir(), 'write-beside-boards-'));
const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const base = `http://localhost:${port}`;


const phone = {
  viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

const HINT = 'End it with a question mark';
// The first board's hint card, on screen.
const hint = (p) => p.evaluate((text) => {
  const ed = window.__pairedEditor;
  const s = ed.getCurrentPageShapes().find((s) => s.type === 'card' && JSON.stringify(s.props.richText ?? '').includes(text));
  const b = ed.getShapePageBounds(s.id), a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
  return { id: s.id, x: a.x, y: a.y, maxX: z.x, maxY: z.y };
}, HINT);
// The card being written: where it is (page units) and what it covers.
const written = (p) => p.evaluate(() => {
  const ed = window.__pairedEditor, id = ed.getEditingShapeId();
  const b = id && ed.getShapePageBounds(id);
  if (!b) return { id: null };
  const over = [];
  for (const s of ed.getCurrentPageShapes()) {
    if (s.id === id || s.type === 'arrow' || s.type === 'frame' || ed.isShapeHidden(s)) continue;
    const o = ed.getShapePageBounds(s.id);
    if (o && o.x < b.maxX && o.maxX > b.x && o.y < b.maxY && o.maxY > b.y) over.push(s.id);
  }
  const a = ed.pageToScreen({ x: b.x, y: b.y });
  return { id, page: { x: b.x, y: b.y }, screen: { x: Math.round(a.x), y: Math.round(a.y) }, z: ed.getCamera().z, over };
});
const toPage = (p, x, y) => p.evaluate(([x, y]) => window.__pairedEditor.screenToPage({ x, y }), [x, y]);
const done = async (p) => {
  await p.evaluate(() => { const ed = window.__pairedEditor, id = ed.getEditingShapeId(); ed.complete(); ed.setCurrentTool('select'); if (id) ed.deleteShapes([id]); ed.selectNone(); });
  await p.waitForTimeout(300);
};
const open = async (browser, options) => {
  const ctx = await browser.newContext(options);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${base}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  return { ctx, p, errs };
};
const show = (e) => e.id ? `card at screen ${JSON.stringify(e.screen)}${e.over.length ? `, over ${e.over.length} card(s)` : ', over nothing'}` : 'no card being written';
// How far the card moved from where a tap in open space would put it, in screen px.
const offBy = (e, tapPage) => Math.round(Math.hypot(e.page.x - (tapPage.x - 24), e.page.y - (tapPage.y - 28)) * e.z);

const browser = await chromium.launch();
try {
  const D = await open(browser, desktop);
  let h = await hint(D.p);
  // 1. Just under the hint card.
  let tap = { x: Math.round(h.x + 85), y: Math.round(h.maxY + 13) };
  let tapPage = await toPage(D.p, tap.x, tap.y);
  await D.p.mouse.dblclick(tap.x, tap.y);
  await D.p.waitForTimeout(500);
  let e = await written(D.p);
  check('1440: a double-click just under a card writes a card that covers nothing', e.id && e.over.length === 0, show(e));
  check('1440: ... near the tap', e.id && offBy(e, tapPage) <= 60, e.id ? `moved ${offBy(e, tapPage)} px from the tap's spot` : '');
  await D.p.screenshot({ path: `${out}/1440-under.png` });
  await done(D.p);

  // 2. A little left of the hint card, level with it.
  h = await hint(D.p);
  tap = { x: Math.round(h.x - 150), y: Math.round(h.y + 40) };
  tapPage = await toPage(D.p, tap.x, tap.y);
  await D.p.mouse.dblclick(tap.x, tap.y);
  await D.p.waitForTimeout(500);
  e = await written(D.p);
  check('1440: a double-click a little left of a card writes a card that covers nothing', e.id && e.over.length === 0, show(e));
  check('1440: ... near the tap', e.id && offBy(e, tapPage) <= 200, e.id ? `moved ${offBy(e, tapPage)} px from the tap's spot` : '');
  await D.p.screenshot({ path: `${out}/1440-left.png` });
  await done(D.p);

  // 3. Open space: exactly where it always went.
  h = await hint(D.p);
  tap = { x: Math.round(h.x + 40), y: Math.round(h.maxY + 260) };
  tapPage = await toPage(D.p, tap.x, tap.y);
  await D.p.mouse.dblclick(tap.x, tap.y);
  await D.p.waitForTimeout(500);
  e = await written(D.p);
  check('1440: a double-click in open space writes the card exactly where it always went', e.id && Math.abs(e.page.x - (tapPage.x - 24)) < 0.5 && Math.abs(e.page.y - (tapPage.y - 28)) < 0.5, e.id ? `${show(e)}, ${offBy(e, tapPage)} px from the tap's spot` : 'no card');
  await done(D.p);
  // 4. C with nothing selected pins a comment at the pointer (item 236): under, left of, open space.
  const pin = async (tap) => {
    // Returns nothing: selectNone returns the Editor, which Playwright cannot serialize (item 262).
    await D.p.evaluate(() => { window.__pairedEditor.selectNone(); });
    await D.p.mouse.move(tap.x, tap.y);
    await D.p.keyboard.press('c');
    await D.p.waitForTimeout(500);
    return written(D.p);
  };
  const offByC = (e, tapPage) => Math.round(Math.hypot(e.page.x - (tapPage.x - 12), e.page.y - (tapPage.y - 12)) * e.z);
  h = await hint(D.p);
  tap = { x: Math.round(h.x + 85), y: Math.round(h.maxY + 6) };
  tapPage = await toPage(D.p, tap.x, tap.y);
  e = await pin(tap);
  check('1440: C just under a card pins a comment that covers nothing', e.id && e.over.length === 0, show(e));
  check('1440: ... near the pointer', e.id && offByC(e, tapPage) <= 60, e.id ? `moved ${offByC(e, tapPage)} px from the pointer's spot` : '');
  await D.p.screenshot({ path: `${out}/1440-c-under.png` });
  await done(D.p);
  h = await hint(D.p);
  tap = { x: Math.round(h.x - 120), y: Math.round(h.y + 40) };
  tapPage = await toPage(D.p, tap.x, tap.y);
  e = await pin(tap);
  check('1440: C a little left of a card pins a comment that covers nothing', e.id && e.over.length === 0, show(e));
  check('1440: ... near the pointer', e.id && offByC(e, tapPage) <= 200, e.id ? `moved ${offByC(e, tapPage)} px from the pointer's spot` : '');
  await D.p.screenshot({ path: `${out}/1440-c-left.png` });
  await done(D.p);
  h = await hint(D.p);
  tap = { x: Math.round(h.x + 40), y: Math.round(h.maxY + 260) };
  tapPage = await toPage(D.p, tap.x, tap.y);
  e = await pin(tap);
  check('1440: C in open space pins the comment exactly where it always went', e.id && Math.abs(e.page.x - (tapPage.x - 12)) < 0.5 && Math.abs(e.page.y - (tapPage.y - 12)) < 0.5, e.id ? `${show(e)}, ${offByC(e, tapPage)} px from the pointer's spot` : 'no comment');
  await done(D.p);
  check('1440: no page errors', D.errs.length === 0, D.errs.join(' | '));
  await D.ctx.close();

  // 4. A phone: a double-tap just under the hint card.
  const P = await open(browser, phone);
  h = await hint(P.p);
  tap = { x: Math.round(h.x + 85), y: Math.round(h.maxY + 13) };
  tapPage = await toPage(P.p, tap.x, tap.y);
  await P.p.touchscreen.tap(tap.x, tap.y);
  await P.p.waitForTimeout(80);
  await P.p.touchscreen.tap(tap.x, tap.y);
  await P.p.waitForTimeout(600);
  e = await written(P.p);
  check('phone: a double-tap just under a card writes a card that covers nothing', e.id && e.over.length === 0, show(e));
  check('phone: ... near the tap', e.id && offBy(e, tapPage) <= 60, e.id ? `moved ${offBy(e, tapPage)} px from the tap's spot` : '');
  await P.p.keyboard.type('Should we launch in Lisbon before Porto?');
  await P.p.waitForTimeout(400);
  await P.p.screenshot({ path: `${out}/phone-under.png` });
  await done(P.p);
  check('phone: no page errors', P.errs.length === 0, P.errs.join(' | '));
  await P.ctx.close();
} finally {
  await browser.close();
  child.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
