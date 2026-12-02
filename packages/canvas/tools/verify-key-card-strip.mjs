// Browser check for item 239: a card written with N then Enter never ends under the tool strip.
// On a phone's first board, the second thought written with N then Enter had no clear room in view
// and went left of the board; writeFromKeyboard panned it in to just right of the strip, but that
// pan was animated, and the write-in-view effect (item 202) measured the card from the camera
// before the pan had moved and panned again by its own rule, which leaves the strip out: the card
// ended at screen x 16, its first words hidden behind the strip. A desktop window, where the
// first thoughts go in open space, must be placed and framed as before.
// Item 242: on a phone the next thought goes under the last one, which stays in view, instead of
// beside the whole board (the last card used to be dropped as the anchor once its bottom edge
// slipped below the view).
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-key-card-strip.mjs <screenshot dir>
//
// Starts its own dev server of this checkout with an empty board store for each case.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-key-card-strip.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
async function devServer(port) {
  const boards = mkdtempSync(join(tmpdir(), 'key-strip-boards-'));
  const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
    cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
    child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
    child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
  });
  return { url: `http://localhost:${port}/canvas/`, stop: () => { child.kill(); rmSync(boards, { recursive: true, force: true }); } };
}
let port = 5301;
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const fmt = (b) => b && `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}`;
const thoughts = ['Garden beds need more sun in the north corner', 'Compost bins could go by the shed', 'Paths should be wide enough for a wheelbarrow'];

const browser = await chromium.launch();
const cases = [
  ['phone', { ...devices['iPhone 13'], deviceScaleFactor: 2 }],
  ['narrow window', { viewport: { width: 390, height: 844 } }],
  ['desktop', { viewport: { width: 1440, height: 900 } }],
];
for (const [name, opts] of cases) {
  const server = await devServer(port++);
  const context = await browser.newContext(opts);
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await p.goto(server.url);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__pairedEditor.selectNone(); });
  let last;
  for (const [i, text] of thoughts.entries()) {
    const before = await p.evaluate((last) => ({ last, ids: window.__pairedEditor.getCurrentPageShapes().map((s) => s.id), cam: window.__pairedEditor.getCamera() }), last);
    await p.keyboard.press('n');
    await p.waitForTimeout(250);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    await p.keyboard.type(text);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1200);
    const got = await p.evaluate((before) => {
      const e = window.__pairedEditor;
      const box = (id) => { const b = e.getShapePageBounds(id); const a = e.pageToScreen({ x: b.x, y: b.y }), z = e.pageToScreen({ x: b.maxX, y: b.maxY }); return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y }; };
      const made = e.getCurrentPageShapes().find((s) => !before.ids.includes(s.id) && s.type === 'card');
      const prev = before.last && e.getShape(before.last) ? box(before.last) : undefined;
      const r = document.querySelector('.tool-strip')?.getBoundingClientRect();
      const cam = e.getCamera();
      return { id: made?.id, prev, made: made && box(made.id), page: made && { x: made.x, y: made.y }, strip: r && { x: r.x, y: r.y, w: r.width, h: r.height }, win: { w: innerWidth, h: innerHeight }, moved: Math.hypot(cam.x - before.cam.x, cam.y - before.cam.y) > 0.5 || cam.z !== before.cam.z };
    }, before);
    if (!got.made) { check(`${name}, thought ${i + 1}: a card is written`, false); continue; }
    check(`${name}, thought ${i + 1}: the card is clear of the tool strip`, !!got.strip && !overlaps(got.made, got.strip), `card ${fmt(got.made)}, strip ${fmt(got.strip)}`);
    check(`${name}, thought ${i + 1}: the card is wholly in the window`, got.made.x >= 0 && got.made.y >= 0 && got.made.x + got.made.w <= got.win.w && got.made.y + got.made.h <= got.win.h, `card ${fmt(got.made)} in ${got.win.w}×${got.win.h}`);
    // On a desktop the first board leaves open space in view: those cards go there, the view still.
    if (name === 'phone' && got.prev) {
      check(`phone, thought ${i + 1}: it goes under the last thought`, got.made.y >= got.prev.y + got.prev.h && Math.abs(got.made.x - got.prev.x) <= 40, `card ${fmt(got.made)}, last ${fmt(got.prev)}`);
      check(`phone, thought ${i + 1}: the last thought is still wholly in the window`, got.prev.x >= 0 && got.prev.y >= 0 && got.prev.x + got.prev.w <= got.win.w && got.prev.y + got.prev.h <= got.win.h, `last ${fmt(got.prev)}`);
    }
    last = got.id;
    if (name === 'desktop') check(`desktop, thought ${i + 1}: written in open space, the view does not move`, !got.moved, `page ${Math.round(got.page.x)},${Math.round(got.page.y)}`);
    await p.evaluate(() => { window.__pairedEditor.selectNone(); });
    await p.screenshot({ path: `${out}/key-card-strip-${name.replace(/\W/g, '-')}-${i + 1}.png` });
  }
  check(`${name}: no page errors`, errors.length === 0, errors.join(' | '));
  await context.close();
  server.stop();
}
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
