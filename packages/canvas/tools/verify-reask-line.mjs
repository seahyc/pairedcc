// Browser check for items 252 and 265: a re-asked question's state line never runs over its own earlier answer,
// at 1440, 1024 and on a 390 x 664 phone (265: no room beside there, so the line goes above the question).
//
// A question asked again (reworded or retried) still has its earlier answer close under it. The
// state line left the question's own answers out of what it keeps clear of, and only looked for
// room beside the question when even one line was tight, so a line that is never cut short ("No
// agent is listening. Start one: …", or a failure with Retry) was drawn across the earlier answer.
//
// Starts its own dev server with a throwaway board store. At 1440 x 900, 1024 x 768 and 390 x 664, the
// person writes a question with N and finishes it, an agent answers over the command API, the
// person rewords the question on the board (no agent is listening, so its line says so); then an
// agent takes it and reports a failure. For each line it checks that the whole line is shown and
// does not overlap the earlier answer, and that a first ask with nothing under it keeps its line
// under the question.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-reask-line.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-reask-line.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.REASK_LINE_PORT ?? 5294), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'reask-line-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});


const FIRST = 'Should we raise prices this year?';
const SECOND = 'Should we raise prices next year instead?';
const browser = await chromium.launch();
try {
  for (const [name, options] of [
    ['1440', { viewport: { width: 1440, height: 900 } }],
    ['1024', { viewport: { width: 1024, height: 768 } }],
    ['phone', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }],
  ]) {
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${ORIGIN}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1200);
    await p.evaluate(() => { const ed = window.__pairedEditor; ed.deleteShapes([...ed.getCurrentPageShapeIds()]); });
    const command = async (op, input) => {
      const sessionId = await p.evaluate(() => document.documentElement.dataset.pairedSession);
      const res = await fetch(`${ORIGIN}/api/canvas/command`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
        body: JSON.stringify({ requestId: randomUUID(), sessionId, actor: 'Claude', command: { op, input } }),
      });
      const body = await res.json();
      if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
      return body.result;
    };
    const waitingAsk = async () => {
      for (let i = 0; i < 40; i++) {
        const asks = (await command('asks', { state: 'waiting' })).asks;
        if (asks.length) return asks[0];
        await p.waitForTimeout(150);
      }
      throw new Error('no waiting ask');
    };
    const screenBox = (id) => p.evaluate((id) => {
      const ed = window.__pairedEditor, b = ed.getShapePageBounds(id), c = ed.getContainer().getBoundingClientRect();
      const a = ed.pageToViewport({ x: b.x, y: b.y }), z = ed.pageToViewport({ x: b.maxX, y: b.maxY });
      return [c.left + a.x, c.top + a.y, c.left + z.x, c.top + z.y].map(Math.round);
    }, id);
    const line = () => p.evaluate(() => {
      const el = document.querySelector('.ask-status');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { box: [r.left, r.top, r.right, r.bottom].map(Math.round), text: el.textContent, tone: el.dataset.askTone, side: el.dataset.askSide, cut: el.classList.contains('ask-status--tight') };
    });
    const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    // The whole line is in the window, below the top bar (44 px), so none of it is hidden (item 265).
    const vp = options.viewport;
    const inWindow = (box) => box[0] >= 0 && box[1] >= 44 && box[2] <= vp.width && box[3] <= vp.height;

    await p.keyboard.press('n');
    await p.waitForTimeout(300);
    await p.keyboard.type(FIRST, { delay: 15 });
    await p.keyboard.press('Escape');
    const ask = await waitingAsk();
    await p.waitForTimeout(500);
    let l = await line();
    check(`${name}: a first ask with nothing under it keeps its line under the question`, l?.side === 'under', JSON.stringify(l));
    const answer = (await command('answer', { id: ask.id, text: 'Yes, by about 8%, since costs rose 6%.' })).answers[0];
    await p.evaluate(() => window.paired.select([]));
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}/${name}-1-answered.png` });

    // Reworded on the board, with no agent listening: the line says so, in full.
    const at = await screenBox(ask.id);
    await p.mouse.dblclick((at[0] + at[2]) / 2, (at[1] + at[3]) / 2);
    await p.waitForTimeout(400);
    await p.keyboard.press('ControlOrMeta+a');
    await p.keyboard.type(SECOND, { delay: 15 });
    await p.keyboard.press('Escape');
    await p.evaluate(() => window.paired.select([]));
    await p.waitForFunction(() => document.querySelector('.ask-status')?.dataset.askTone === 'nobody', null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(400);
    l = await line();
    let card = await screenBox(answer.id);
    check(`${name}: asked again with no agent listening, the whole line shows`, Boolean(l) && l.tone === 'nobody' && !l.cut && /No agent is listening/.test(l.text), JSON.stringify(l));
    check(`${name}: that line is not drawn over the earlier answer`, Boolean(l) && !hit(l.box, card), JSON.stringify({ line: l?.box, side: l?.side, answer: card }));
    check(`${name}: that line is wholly in the window, below the top bar`, Boolean(l) && inWindow(l.box), JSON.stringify(l?.box));
    await p.screenshot({ path: `${out}/${name}-2-reasked-nobody.png` });

    // An agent takes it and fails: the failure and its Retry show in full, clear of the answer too.
    await command('ask_status', { id: ask.id, state: 'failed', error: 'The model could not be reached; try again in a minute.' });
    await p.waitForTimeout(600);
    l = await line();
    card = await screenBox(answer.id);
    check(`${name}: a failure on the re-ask shows whole, not over the earlier answer`, Boolean(l) && l.tone === 'failed' && !hit(l.box, card) && inWindow(l.box), JSON.stringify({ line: l?.box, tone: l?.tone, side: l?.side, answer: card }));
    await p.screenshot({ path: `${out}/${name}-3-reasked-failed.png` });
    check(`${name}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
