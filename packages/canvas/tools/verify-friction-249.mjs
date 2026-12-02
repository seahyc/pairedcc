// Browser check for item 249 (c): over HTTP, against a real tab, `canvas_annotate` says why its
// note is not on the side asked for, and says nothing when it is.
//
// Starts its own dev server with a throwaway board store and opens a canvas tab at 1440 x 900.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-friction-249.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-friction-249.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.FRICTION_249_PORT ?? 5253), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'friction-249-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});

const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${ORIGIN}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
  await p.waitForTimeout(1000);
  await p.evaluate(() => { const ed = window.__pairedEditor; ed.deleteShapes([...ed.getCurrentPageShapeIds()]); ed.setCamera({ x: 0, y: 0, z: 1 }); });
  const command = async (op, input) => {
    const sessionId = await p.evaluate(() => document.documentElement.dataset.pairedSession);
    const res = await fetch(`${ORIGIN}/api/canvas/command`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: JSON.stringify({ requestId: randomUUID(), sessionId, actor: 'Verifier', command: { op, input } }),
    });
    const body = await res.json();
    if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
    return body.result;
  };

  // A card with a wide block right beside it: beside is not clear.
  const target = await command('create', { kind: 'note', x: 100, y: 120, width: 300, text: 'Price per seat' });
  await command('create', { kind: 'rectangle', x: 420, y: 40, width: 900, height: 260, text: 'Taken' });
  const blocked = await command('annotate', { targetId: target.id, text: 'Seats scale with the team', side: 'beside' });
  check('side beside with beside taken: the note goes elsewhere and says so', blocked.placed !== 'right of', blocked.placed);
  check('... and the result says why', typeof blocked.why === 'string' && /beside/.test(blocked.why), blocked.why ?? 'no why');

  // A card in open space: the note goes where asked, and there is no why.
  const open = await command('create', { kind: 'note', x: 100, y: 600, width: 300, text: 'Flat fee per workspace' });
  const beside = await command('annotate', { targetId: open.id, text: 'Simple to explain', side: 'beside' });
  check('side beside in open space: right of the card, no why', beside.placed === 'right of' && beside.why === undefined, JSON.stringify({ placed: beside.placed, why: beside.why }));
  const under = await command('annotate', { targetId: open.id, text: 'Cheaper for big teams' });
  check('the default (under) in open space: under, no why', under.placed === 'under' && under.why === undefined, JSON.stringify({ placed: under.placed, why: under.why }));
  // A chosen spot is never explained: the agent picked it.
  const chosen = await command('annotate', { targetId: open.id, text: 'Chosen spot', x: 900, y: 600 });
  check('a note at a chosen x, y has no why', chosen.why === undefined, JSON.stringify({ placed: chosen.placed, why: chosen.why }));
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/friction-249.png` });
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
