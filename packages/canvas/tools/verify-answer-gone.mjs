// Browser check (item 219): an ask never says "answered" when its answer is gone.
//
// Starts its own dev server with a throwaway board store, opens the canvas at 1440 x 900, and a
// stand-in agent answers the person's question over HTTP with two options. Then:
//   1. the person deletes both options: the question's state line says the answer is gone, with
//      Retry, and the live region says so;
//   2. ⌘Z takes the delete back: the options return and the line says answered again;
//   3. deleting both options: the line says gone again;
//   4. Retry asks again: the agent receives a new attempt, the line waits for it, and its new
//      answer shows answered.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-answer-gone.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-answer-gone.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.ANSWER_GONE_PORT ?? 5292), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'answer-gone-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const post = (path, body) => fetch(`${ORIGIN}/api/canvas${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: JSON.stringify(body),
}).then((r) => r.json());

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
try {
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${ORIGIN}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  const sid = await p.evaluate(() => document.documentElement.dataset.pairedSession);
  const command = async (op, input) => {
    const body = await post('/command', { requestId: randomUUID(), sessionId: sid, actor: 'Check agent', command: { op, input } });
    if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
    return body.result;
  };
  // The question's state line, and whether it offers Retry.
  const line = (id) => p.evaluate((id) => {
    const ed = window.__pairedEditor, b = ed.getShapePageBounds(id), a = ed.pageToScreen({ x: b.x, y: b.maxY });
    const el = [...document.querySelectorAll('.ask-status')].find((e) => { const r = e.getBoundingClientRect(); return Math.abs(r.left - a.x) < 40 && r.top >= a.y - 6 && r.top < a.y + 40; });
    return el ? { text: el.querySelector('.ask-status-text')?.textContent ?? '', retry: [...el.querySelectorAll('button')].map((b) => b.textContent) } : null;
  }, id);
  const said = () => p.evaluate(() => document.querySelector('[data-ask-announcer]')?.textContent ?? '');
  const options = (ask) => p.evaluate((ask) => window.__pairedEditor.getCurrentPageShapes().filter((s) => s.meta.replyTo === ask).map((s) => s.id), ask);

  const ask = await p.evaluate(() => {
    const made = window.paired.create({ kind: 'note', x: 420, y: 560, width: 300, text: 'How long should I boil an egg?' });
    return typeof made === 'string' ? made : made.id;
  });
  await p.evaluate((id) => window.paired.select([id]), ask);
  await p.waitForTimeout(150);
  let waiting = post('/asks/wait', { agent: 'Check agent', waitMs: 10000 });
  await p.keyboard.press('Control+Enter');
  let got = await waiting;
  if (!got.ask) throw new Error('no ask arrived');
  await p.mouse.click(1300, 820);
  await command('answer', { id: got.ask.id, alternatives: ['Six minutes, soft', 'Nine minutes, hard'] });
  await p.waitForTimeout(600);
  let l = await line(ask);
  check('answered: the line says so', /answered/.test(l?.text ?? '') && (await options(ask)).length === 2, JSON.stringify(l));
  await p.screenshot({ path: `${out}/0-answered.png` });

  // 1. The person deletes the answer.
  await p.evaluate((ids) => { window.__pairedEditor.markHistoryStoppingPoint('delete'); window.__pairedEditor.deleteShapes(ids); }, await options(ask));
  await p.waitForTimeout(600);
  l = await line(ask);
  check('deleted: the options are gone', (await options(ask)).length === 0);
  check('the line no longer says answered', l && !/answered in/.test(l.text), JSON.stringify(l));
  check('it says the answer is gone, with Retry', /answer is gone/.test(l?.text ?? '') && l.retry.includes('Retry'), JSON.stringify(l));
  check('the live region says so', /answer is gone/.test(await said()), await said());
  await p.screenshot({ path: `${out}/1-undone.png` });

  // 2. ⌘Z takes the delete back.
  await p.keyboard.press('Control+z');
  await p.waitForTimeout(600);
  l = await line(ask);
  check('⌘Z: the options are back and the line says answered', (await options(ask)).length === 2 && /answered in/.test(l?.text ?? ''), JSON.stringify(l));

  // 3. Deleting both options.
  await p.evaluate((ids) => { window.__pairedEditor.deleteShapes(ids); }, await options(ask));
  await p.waitForTimeout(600);
  l = await line(ask);
  check('deleting every answer: the line says gone', /answer is gone/.test(l?.text ?? ''), JSON.stringify(l));
  await p.screenshot({ path: `${out}/3-deleted.png` });

  // 4. Retry asks again.
  waiting = post('/asks/wait', { agent: 'Check agent', waitMs: 10000 });
  await p.locator('.ask-status button', { hasText: 'Retry' }).first().click().catch(() => {});
  got = await waiting;
  check('Retry sends the ask again', got.ask?.id === ask && got.ask?.attempt === 1, JSON.stringify(got.ask ?? got).slice(0, 160));
  if (got.ask) {
    await command('answer', { id: got.ask.id, text: 'Seven minutes, then into cold water.' });
    await p.waitForTimeout(600);
    l = await line(ask);
    check('its new answer shows answered', /answered/.test(l?.text ?? '') && !/gone/.test(l?.text ?? ''), JSON.stringify(l));
  }
  await p.screenshot({ path: `${out}/4-asked-again.png` });
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
