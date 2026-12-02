// Browser check for item 272 (friction from #332's 50-task attempt): over HTTP, against real tabs,
// `canvas_overview` says which prototypes the tab runs, and `canvas_feedback` in markdown with
// `allPages: false` names only the open page.
//
// Starts its own dev server with a throwaway board store and opens a canvas tab at 1440 x 900.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-friction-272.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-friction-272.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.FRICTION_272_PORT ?? 5272), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'friction-272-boards-'));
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
  await p.goto(`${ORIGIN}/canvas/?prototype=data`);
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

  const overview = await command('overview', {});
  check('a tab opened with ?prototype=data: canvas_overview gives prototypes ["data"]', JSON.stringify(overview.prototypes) === '["data"]', JSON.stringify(overview.prototypes));
  const md = await command('overview', { format: 'markdown' });
  check('... and keeps it in markdown', JSON.stringify(md.prototypes) === '["data"]', JSON.stringify(md.prototypes));
  const ds = await command('dataset', { title: 'Synthetic sales', columns: [{ name: 'region', type: 'text' }, { name: 'units', type: 'number' }], rows: [{ region: 'North', units: 3 }, { region: 'South', units: 5 }] }).then(() => 'ran', (e) => e.message);
  check('... and that tab runs canvas_dataset', ds === 'ran', ds);

  // Two pages, a comment on the open one.
  await p.evaluate(() => { const ed = window.__pairedEditor; ed.updatePage({ id: ed.getCurrentPageId(), name: 'Trip' }); ed.createPage({ name: 'Budget' }); });
  const card = await command('create', { kind: 'note', x: 100, y: 120, width: 300, text: 'Night train or flight?' });
  await command('annotate', { targetId: card.id, text: 'Check the overnight fares' });
  const openOnly = await command('feedback', { format: 'markdown', allPages: false });
  const firstLine = (openOnly.markdown ?? '').split('\n')[0];
  check('feedback markdown with allPages false names the open page only', /Trip/.test(firstLine) && !/Budget/.test(firstLine), firstLine);
  const whole = await command('feedback', { format: 'markdown' });
  const wholeLine = (whole.markdown ?? '').split('\n')[0];
  check('feedback markdown for the whole board names every page', /Trip/.test(wholeLine) && /Budget/.test(wholeLine), wholeLine);

  // A tab opened without a flag says it runs none.
  const plain = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  plain.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await plain.goto(`${ORIGIN}/canvas/`);
  await plain.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
  const plainSession = await plain.evaluate(() => document.documentElement.dataset.pairedSession);
  const res = await fetch(`${ORIGIN}/api/canvas/command`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ requestId: randomUUID(), sessionId: plainSession, actor: 'Verifier', command: { op: 'overview', input: {} } }),
  });
  const plainBody = await res.json();
  check('a tab opened without a flag: prototypes []', plainBody.ok && JSON.stringify(plainBody.result.prototypes) === '[]', JSON.stringify(plainBody.result?.prototypes ?? plainBody));
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/friction-272.png` });
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
