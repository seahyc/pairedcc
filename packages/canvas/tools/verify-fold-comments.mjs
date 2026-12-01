// Browser check for item 220: a folded thread never leaves a comment pointing at nothing.
// The person comments on option A of an answer, picks B and moves on. The thread used to fold and
// hide A while the comment and its arrow stayed, pointing at the empty space where A was.
//   1. A question of theirs about A ("Which parks though?") keeps the thread open until it is
//      answered and picked; then the thread folds, and the question's arrow goes with it.
//   2. A plain comment on C keeps the thread open while it is open; once resolved, the thread
//      folds with the comment and its arrow, the folded line says "1 comment", and unfolding
//      brings it back.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-fold-comments.mjs <screenshot dir>
//
// Starts its own dev server of this checkout with an empty board store.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-fold-comments.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const port = 5217;
const boards = mkdtempSync(join(tmpdir(), 'fold-comments-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], { cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const BASE = `http://localhost:${port}`;
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await p.goto(`${BASE}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  const sessions = await (await fetch(`${BASE}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  const sessionId = list[list.length - 1].id ?? list[list.length - 1].sessionId;
  let n = 0;
  const cmd = async (op, input) => {
    const r = await (await fetch(`${BASE}/api/canvas/command`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: `fc-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }) })).json();
    if (!r.ok) throw new Error(`${op}: ${JSON.stringify(r).slice(0, 300)}`);
    return r.result;
  };
  // Hidden on the board: out of view, and for an arrow, no marker stroke drawn for it either.
  const hidden = (id) => p.evaluate((id) => window.__pairedEditor.isShapeHidden(id) && !document.querySelector(`.marker-arrows [data-arrow="${id}"]`), id);
  const drawn = (id) => p.evaluate((id) => Boolean(document.querySelector(`.marker-arrows [data-arrow="${id}"]`)), id);
  const deselect = async () => { await p.evaluate(() => { window.__pairedEditor.selectNone(); }); await p.waitForTimeout(300); };
  const write = async (text) => { await deselect(); await p.keyboard.press('n'); await p.waitForTimeout(250); await p.keyboard.press('Enter'); await p.waitForTimeout(250); await p.keyboard.type(text); await p.keyboard.press('Escape'); await p.waitForTimeout(1500); };
  const select = async (id) => { await p.evaluate((id) => window.paired.select([id]), id); await p.waitForTimeout(300); };
  const comment = async (id, text) => { await select(id); await p.keyboard.press('c'); await p.waitForTimeout(400); await p.keyboard.type(text); await p.keyboard.press('Escape'); await p.waitForTimeout(1200); };
  const cardWith = (re) => p.evaluate((src) => window.paired.read().objects.find((o) => o.type !== 'arrow' && new RegExp(src).test(o.text ?? ''))?.id, re);
  const arrowFrom = (id) => p.evaluate((id) => window.__pairedEditor.getCurrentPageShapes().find((s) => s.type === 'arrow' && s.meta.fromId === id)?.id, id);
  const asked = async (re) => { const asks = await cmd('asks', {}); return (asks.asks ?? asks).find((a) => new RegExp(re).test(a.text ?? a.question ?? '')); };

  // The person asks; the agent answers with three options.
  await write('How should I get my first ten customers for a dog-walking app?');
  const q = await asked('first ten customers');
  await cmd('answer', { id: q.id, alternatives: ['Post flyers at three dog parks this weekend', 'Offer the first walk free to neighbours on a local group', 'Partner with one groomer who refers clients'] });
  await p.waitForTimeout(1500);
  const A = await cardWith('Post flyers'), B = await cardWith('first walk free'), C = await cardWith('groomer');

  // Case 1: a question about A, then a pick of B, then the person moves on.
  await comment(A, 'Which parks though?');
  const parks = await cardWith('Which parks');
  const parksArrow = await arrowFrom(parks);
  await select(B); await p.keyboard.press('p'); await p.waitForTimeout(600);
  await write('Make a flyer');
  check('1: with a question about A still waiting, the thread does not fold', !(await hidden(A)) && !(await hidden(q.id)));
  check('1: the question\'s arrow is drawn and points at A, which is on the board', parksArrow && await drawn(parksArrow) && !(await hidden(A)));
  await p.screenshot({ path: `${out}/1-question-keeps-it-open.png` });
  // The agent answers the question about A, and the person picks that answer.
  const parksAsk = await asked('Which parks');
  await cmd('answer', { id: parksAsk.id, text: 'Victoria Park, Clapham Common and Battersea Park: the busiest at 7 to 9 am.' });
  await p.waitForTimeout(1200);
  const reply = await cardWith('Victoria Park');
  await select(reply); await p.keyboard.press('p'); await p.waitForTimeout(600);
  await write('Print 200 flyers');
  check('1: once that question is answered and picked, the thread folds', await hidden(A) && await hidden(q.id));
  check('1: and the question\'s arrow is folded away with it, not left pointing at nothing', !parksArrow || await hidden(parksArrow));

  // Case 2: a second question, a plain comment on its option C, a pick, then moving on.
  await write('Which price should the first month be?');
  const q2 = await asked('price should the first month');
  await cmd('answer', { id: q2.id, alternatives: ['£5 a walk', '£8 a walk', 'Free for a week'] });
  await p.waitForTimeout(1500);
  const C2 = await cardWith('Free for a week'), B2 = await cardWith('£8 a walk');
  await comment(C2, 'Too generous for a start');
  const generous = await cardWith('Too generous');
  const generousArrow = await arrowFrom(generous);
  await select(B2); await p.keyboard.press('p'); await p.waitForTimeout(600);
  await write('Set up payments');
  check('2: with the person\'s comment on C still open, the thread does not fold', !(await hidden(C2)) && !(await hidden(q2.id)));
  const fb = await cmd('feedback', {});
  const item = (fb.items ?? []).find((i) => i.id === generous);
  await cmd('resolve', { id: generous, status: 'resolved', expectedRevision: item?.revision ?? (await cmd('read', { ids: [generous] })).objects[0].revision });
  await p.waitForTimeout(800);
  await deselect();
  await p.waitForTimeout(600);
  check('2: once the comment is resolved, the thread folds', await hidden(C2) && await hidden(q2.id));
  check('2: the comment and its arrow fold with it', await hidden(generous) && (!generousArrow || await hidden(generousArrow)));
  const line = await p.evaluate((id) => document.querySelector(`[data-fold-line="${id}"]`)?.textContent ?? '', q2.id);
  check('2: the folded line says it holds a comment', /1 comment/.test(line), JSON.stringify(line));
  await p.screenshot({ path: `${out}/2-folded-with-comment.png` });
  await p.click(`[data-fold-line="${q2.id}"]`);
  await p.waitForTimeout(800);
  check('2: unfolding brings the comment and its arrow back', !(await hidden(generous)) && (!generousArrow || await drawn(generousArrow)) && !(await hidden(C2)));
  await p.screenshot({ path: `${out}/3-unfolded.png` });
  check('no page errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
