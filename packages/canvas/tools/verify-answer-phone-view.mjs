// Browser check (item 232): an answer that lands beside its question on a phone is brought into
// view.
//
// Starts its own dev server of this checkout with an empty board store. The person has a question
// with another of their cards right under it, so an agent's four options go beside the question.
// On a 390 x 844 phone at 100% that is past the window's right edge: the view must bring the
// options wholly into the window. At 1440 x 900 a row of four options also reaches past the
// visible board and is brought into view; two options fit beside the question and the view does
// not move.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-answer-phone-view.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-answer-phone-view.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const port = 5233;
const boards = mkdtempSync(join(tmpdir(), 'answer-phone-boards-'));
const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const base = `http://localhost:${port}`;

let n = 0;
const command = async (op, input) => {
  const sessions = await (await fetch(`${base}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
  const res = await fetch(`${base}/api/canvas/command`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `answer-phone-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
};

const phone = {
  viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

// One run: a question with the person's card under it, asked, then answered with four options.
async function run(browser, label, options, question, alternatives = ['Lisbon', 'Porto', 'Madrid', 'Valencia']) {
  const ctx = await browser.newContext(options);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${base}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  // At 100%, with the person's two cards in open space below the first board, in view.
  const ids = await p.evaluate((question) => {
    const ed = window.__pairedEditor;
    const bottom = Math.max(...ed.getCurrentPageShapes().map((s) => ed.getShapePageBounds(s.id)?.maxY ?? 0));
    const x = 0, y = bottom + 400;
    ed.setCamera({ x: 90 - x, y: 160 - y, z: 1 });
    const id = (r) => (typeof r === 'string' ? r : r.id);
    const q = id(window.paired.create({ kind: 'note', x, y, width: 280, text: question }));
    const qb = ed.getShapePageBounds(q);
    const under = id(window.paired.create({ kind: 'note', x, y: qb.maxY + 24, width: 280, text: 'Notes so far: two cities have the team we need.' }));
    return { q, under };
  }, question);
  await p.evaluate((id) => window.paired.select([id]), ids.q);
  await p.waitForTimeout(200);
  await p.keyboard.press('ControlOrMeta+Enter');
  await p.waitForTimeout(600);
  await p.evaluate(() => { window.__pairedEditor.selectNone(); });
  await p.waitForTimeout(300);
  const askId = (await command('asks', {})).asks.find((a) => a.question === question).id;
  const before = await p.evaluate(() => { const c = window.__pairedEditor.getCamera(); return { x: c.x, y: c.y, z: c.z }; });
  const answered = await command('answer', { id: askId, alternatives });
  await p.waitForTimeout(1200);
  const seen = await p.evaluate((ids) => {
    const ed = window.__pairedEditor, c = ed.getCamera();
    const strip = document.querySelector('.tool-strip')?.getBoundingClientRect();
    const boxes = ids.map((id) => { const b = ed.getShapePageBounds(id), a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY }); return [a.x, a.y, z.x, z.y].map(Math.round); });
    const inWindow = boxes.every(([x, y, r, b]) => x >= 0 && y >= 0 && r <= innerWidth && b <= innerHeight);
    const clearOfStrip = !strip || !strip.width || boxes.every(([x, y, r, b]) => r <= strip.left || x >= strip.right || b <= strip.top || y >= strip.bottom);
    return { boxes, inWindow, clearOfStrip, camera: { x: c.x, y: c.y, z: c.z } };
  }, answered.answers.map((a) => a.id));
  await p.screenshot({ path: `${out}/${label}-answered.png` });
  await ctx.close();
  return { seen, before, placed: answered.placed, errs };
}

const browser = await chromium.launch();
try {
  const P = await run(browser, 'phone', phone, 'Which launch city should we try first?');
  check('phone: the options go beside the question (the space under it is taken)', P.placed === 'right of', `placed: ${P.placed}`);
  check('phone: all four options are brought wholly into the window, clear of the tool strip', P.seen.inWindow && P.seen.clearOfStrip, `options at ${JSON.stringify(P.seen.boxes)}`);
  check('phone: no page errors', P.errs.length === 0, P.errs.join(' | '));

  // 1440, four options: the row reaches past the visible board's right edge, so it is the answer
  // that is brought into view (before, the view moved 10 px and option D stayed cut off).
  const D = await run(browser, 'desktop-four', desktop, 'Which launch city should we try first, at 1440?');
  check('1440: the options go beside the question', D.placed === 'right of', `placed: ${D.placed}`);
  check('1440: all four options are wholly in the window', D.seen.inWindow, `options at ${JSON.stringify(D.seen.boxes)}`);
  check('1440: no page errors', D.errs.length === 0, D.errs.join(' | '));

  // 1440, two options: the question and its options fit together, so the view does not move.
  const T = await run(browser, 'desktop-two', desktop, 'Lisbon or Porto first, at 1440?', ['Lisbon', 'Porto']);
  check('1440, two options: both are in the window', T.seen.inWindow, `options at ${JSON.stringify(T.seen.boxes)}`);
  const moved = Math.round(Math.hypot((T.seen.camera.x - T.before.x) * T.before.z, (T.seen.camera.y - T.before.y) * T.before.z));
  check('1440, two options: the view does not move when the question and its options fit together', moved === 0, `view moved ${moved} px`);
  check('1440, two options: no page errors', T.errs.length === 0, T.errs.join(' | '));
} finally {
  await browser.close();
  child.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
