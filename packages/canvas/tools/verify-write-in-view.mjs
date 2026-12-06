// Browser check (item 202): what the person is writing stays in view.
//
// Starts its own dev server of this checkout with an empty board store. On a 1440 x 900 desktop
// and a 390 x 844 phone, the person starts a card near the window's right edge (double-click, or
// Write then a click) or near its bottom, and types; the card being written must stay wholly in
// the window, clear of the window's controls (tool strip, zoom bar, undo, top bar), as it starts
// and as it grows line by line. A card started in open space must not move the view.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-write-in-view.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-write-in-view.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const port = 5223;
const boards = mkdtempSync(join(tmpdir(), 'write-view-boards-'));
const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const base = `http://localhost:${port}`;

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
// The card being written, on screen, and whether it is wholly in the window and clear of the
// window's controls.
const editing = (p) => p.evaluate(() => {
  const ed = window.__pairedEditor;
  const id = ed.getEditingShapeId();
  const b = id && ed.getShapePageBounds(id);
  if (!b) return { id: null };
  const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
  const box = { x: a.x, y: a.y, maxX: z.x, maxY: z.y };
  const covered = [];
  for (const el of document.querySelectorAll('.topbar, .tool-strip, .bottom-left, .zoom-controls')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.left < box.maxX && r.right > box.x && r.top < box.maxY && r.bottom > box.y) covered.push(el.className.split(' ')[0]);
  }
  const inWindow = box.x >= 0 && box.y >= 0 && box.maxX <= innerWidth && box.maxY <= innerHeight;
  const text = document.querySelector(`[data-shape-id="${id}"] [contenteditable="true"]`)?.textContent ?? '';
  return { id, box: [box.x, box.y, box.maxX, box.maxY].map(Math.round), win: [innerWidth, innerHeight], inWindow, covered, text };
});
const camera = (p) => p.evaluate(() => { const c = window.__pairedEditor.getCamera(); return [c.x, c.y, c.z].map((n) => Math.round(n * 100) / 100); });
const finish = async (p) => {
  await p.evaluate(() => { const ed = window.__pairedEditor; ed.complete(); ed.setCurrentTool('select'); ed.selectNone(); });
  await p.waitForTimeout(300);
};
const seen = (e) => e.id && e.inWindow && e.covered.length === 0;
const show = (e) => `card at ${JSON.stringify(e.box)} in ${JSON.stringify(e.win)}${e.covered.length ? `, under ${e.covered.join(', ')}` : ''}`;
const LONG = 'Which of these is the cheapest option for a team of five, counting the yearly discount?';

const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const phone = {
  viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const browser = await chromium.launch();
let e;
try {
  // 1. A phone, first (the boards are shared, so it opens the first board at its own zoom):
  // double-tap right of the middle and type.
  const P = await open(browser, phone);
  await P.p.screenshot({ path: `${out}/phone-0-first-board.png` });
  await P.p.mouse.dblclick(300, 250);
  await P.p.waitForTimeout(500);
  e = await editing(P.p);
  check('phone: a double-tap right of the middle starts a card wholly in view', seen(e), show(e));
  await P.p.keyboard.type(LONG);
  await P.p.waitForTimeout(500);
  e = await editing(P.p);
  check('phone: what is typed there stays in view', seen(e) && e.text.includes('yearly discount'), show(e));
  await P.p.screenshot({ path: `${out}/phone-1-typing.png` });
  await finish(P.p);
  check('phone: no page errors', P.errs.length === 0, P.errs.join(' | '));
  await P.ctx.close();

  const D = await open(browser, desktop);
  await D.p.screenshot({ path: `${out}/desktop-0-first-board.png` });

  // 2. Double-click near the right edge and type.
  await D.p.mouse.dblclick(1380, 500);
  await D.p.waitForTimeout(500);
  e = await editing(D.p);
  check('desktop: a double-click near the right edge starts a card wholly in view', seen(e), show(e));
  await D.p.keyboard.type(LONG);
  await D.p.waitForTimeout(500);
  e = await editing(D.p);
  check('desktop: what is typed there stays in view', seen(e) && e.text.includes('yearly discount'), show(e));
  await D.p.screenshot({ path: `${out}/desktop-1-right-edge.png` });
  await finish(D.p);

  // 3. Write (N), then a click near the right edge.
  await D.p.keyboard.press('n');
  await D.p.waitForTimeout(200);
  await D.p.mouse.click(1410, 250);
  await D.p.waitForTimeout(500);
  e = await editing(D.p);
  check('desktop: Write then a click near the right edge starts a card wholly in view', seen(e), show(e));
  await finish(D.p);

  // 4. Double-click near the bottom and write line after line: the card grows under the zoom bar
  // unless the view follows it.
  await D.p.mouse.dblclick(1180, 780);
  await D.p.waitForTimeout(500);
  for (let i = 1; i <= 6; i++) {
    await D.p.keyboard.type(`line ${i} of a longer thought`);
    if (i < 6) await D.p.keyboard.press('Shift+Enter');
  }
  await D.p.waitForTimeout(500);
  e = await editing(D.p);
  check('desktop: a card growing line by line near the bottom stays in view', seen(e) && e.text.includes('line 6'), show(e));
  await D.p.screenshot({ path: `${out}/desktop-2-bottom-grows.png` });
  await finish(D.p);

  // 5. A double-click in open space moves nothing.
  await D.p.evaluate(() => { const ed = window.__pairedEditor; ed.setCamera({ x: 0, y: 0, z: 1 }); });
  await D.p.waitForTimeout(300);
  const before = await camera(D.p);
  await D.p.mouse.dblclick(760, 640);
  await D.p.waitForTimeout(500);
  await D.p.keyboard.type('A short thought');
  await D.p.waitForTimeout(500);
  e = await editing(D.p);
  const after = await camera(D.p);
  check('desktop: a card started in open space does not move the view', seen(e) && JSON.stringify(before) === JSON.stringify(after), `${JSON.stringify(before)} → ${JSON.stringify(after)}`);
  await finish(D.p);
  // 6. Editing a long card that runs above the window, from its visible end: the view stays put,
  // since the card cannot be shown whole.
  const long = await D.p.evaluate(() => {
    const text = Array.from({ length: 40 }, (_, i) => `point ${i + 1} of a long list of thoughts`).join('\n');
    const r = window.paired.create({ kind: 'note', x: 300, y: -900, width: 320, text });
    return typeof r === 'string' ? r : r.id;
  });
  await D.p.waitForTimeout(600);
  const camBefore = await camera(D.p);
  const longBox = await D.p.evaluate((id) => { const ed = window.__pairedEditor; const b = ed.getShapePageBounds(id); const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY }); return [a.x, a.y, z.x, z.y].map(Math.round); }, long);
  await D.p.evaluate((id) => { const ed = window.__pairedEditor; ed.select(id); ed.setEditingShape(id); }, long);
  await D.p.waitForTimeout(600);
  const camAfter = await camera(D.p);
  check('desktop: editing a long card that runs above the window does not move the view', longBox[1] < 0 && JSON.stringify(camBefore) === JSON.stringify(camAfter), `card ${JSON.stringify(longBox)}; ${JSON.stringify(camBefore)} → ${JSON.stringify(camAfter)}`);
  await finish(D.p);
  check('desktop: no page errors', D.errs.length === 0, D.errs.join(' | '));
  await D.ctx.close();

} finally {
  await browser.close();
  child.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks pass`);
process.exit(failed ? 1 : 0);
