// Browser check for item 212: a card written with N then Enter in a narrow window is narrowed to
// fit and lands on nothing. At 390 px the board beside the tool strip is narrower than the 300 px
// card, so no spot fitted and the card went in the middle of the view, over the first board's
// lavender card, with its state line across that card's words. At 1440 nothing changes.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-keyboard-narrow.mjs <screenshot dir>
//
// Starts its own dev server of this checkout with an empty board store for each case, so each
// first board is laid out for that window.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-keyboard-narrow.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
async function devServer(port) {
  const boards = mkdtempSync(join(tmpdir(), 'keys-narrow-boards-'));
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
let port = 5207;
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const fmt = (b) => b && `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}`;

const browser = await chromium.launch();
const cases = [
  ['phone', devices['iPhone 13']],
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
  const before = await p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().map((s) => s.id));
  await p.keyboard.press('n');
  await p.waitForTimeout(250);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  await p.keyboard.type('Which of these should I try first?');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(2500);
  await p.evaluate(() => { window.__pairedEditor.selectNone(); });
  await p.waitForTimeout(400);
  const got = await p.evaluate((before) => {
    const e = window.__pairedEditor;
    const box = (id) => { const b = e.getShapePageBounds(id); const a = e.pageToScreen({ x: b.x, y: b.y }), z = e.pageToScreen({ x: b.maxX, y: b.maxY }); return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y }; };
    const shapes = e.getCurrentPageShapes().filter((s) => s.type !== 'arrow');
    const made = shapes.find((s) => !before.includes(s.id) && s.type === 'card');
    const others = shapes.filter((s) => s !== made && before.includes(s.id)).map((s) => ({ id: s.id, b: box(s.id) }));
    const line = document.querySelector('.ask-status');
    const lb = line?.getBoundingClientRect();
    return { made: made && { b: box(made.id), w: made.props.w }, others, line: lb && { x: lb.x, y: lb.y, w: lb.width, h: lb.height }, win: { w: innerWidth, h: innerHeight } };
  }, before);
  if (!got.made) { check(`${name}: a card is written`, false); await context.close(); server.stop(); continue; }
  const hit = got.others.find((o) => overlaps(got.made.b, o.b));
  check(`${name}: the new card covers nothing`, !hit, `card ${fmt(got.made.b)}${hit ? `, over ${hit.id} ${fmt(hit.b)}` : ''}`);
  check(`${name}: the new card is wholly in the window`, got.made.b.x >= 0 && got.made.b.y >= 0 && got.made.b.x + got.made.b.w <= got.win.w && got.made.b.y + got.made.b.h <= got.win.h, `card ${fmt(got.made.b)} in ${got.win.w}×${got.win.h}`);
  const lineHit = got.line && got.others.find((o) => overlaps(got.line, o.b));
  check(`${name}: its state line is drawn over no other card`, !!got.line && !lineHit, got.line ? `line ${fmt(got.line)}${lineHit ? `, over ${lineHit.id} ${fmt(lineHit.b)}` : ''}` : 'no state line');
  if (name === 'desktop') check('desktop: the card keeps its full 300 px width', got.made.w === 300, `w ${got.made.w}`);
  await p.screenshot({ path: `${out}/keyboard-narrow-${name.replace(/\W/g, '-')}.png` });
  check(`${name}: no page errors`, errors.length === 0, errors.join(' | '));
  await context.close();
  server.stop();
}
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
