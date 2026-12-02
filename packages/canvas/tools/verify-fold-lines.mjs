// Browser check for item 258: a folded thread's line keeps an option's dimension lines apart from
// its headline.
//
// An option on dimensions is a headline and then a line per dimension. Folded to one line after
// the person picked it, the lines were joined by spaces ("✓ B · Berlin: central, cold in March
// Cost: Medi…"), reading as one sentence; agents got the same run-together `pick.text`.
//
// Starts its own dev server with a throwaway board store. At 1440 x 900 and on a 390 x 664 phone,
// the person writes a question with N, an agent answers with three options on two dimensions, the
// person picks B (P) and leaves it (Esc). It checks the folded line's answer and the `pick.text`
// that overview and read give, and that the folded line stays one line inside its box.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-fold-lines.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-fold-lines.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.FOLD_LINES_PORT ?? 5298), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'fold-lines-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});


const WANT = 'B · Berlin: central, cold in March · Cost: Medium · Weather: Cold';
const browser = await chromium.launch();
try {
  for (const [name, options] of [
    ['1440', { viewport: { width: 1440, height: 900 } }],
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
    await p.keyboard.press('n');
    await p.waitForTimeout(300);
    await p.keyboard.type('Which city for the offsite?', { delay: 15 });
    await p.keyboard.press('Escape');
    let ask;
    for (let i = 0; i < 40 && !ask; i++) {
      ask = (await command('asks', { state: 'waiting' })).asks[0];
      if (!ask) await p.waitForTimeout(150);
    }
    const res = await command('answer', {
      id: ask.id,
      alternatives: ['Lisbon: cheap flights, warm', 'Berlin: central, cold in March', 'Porto: small, very cheap'],
      dimensions: ['Cost', 'Weather'],
      values: [['Low', 'Warm'], ['Medium', 'Cold'], ['Lowest', 'Mild']],
    });
    await p.waitForTimeout(800);
    await p.evaluate((id) => window.paired.select([id]), res.answers[1].id);
    await p.waitForTimeout(300);
    await p.keyboard.press('p');
    await p.waitForTimeout(800);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1000);
    const fold = await p.evaluate(() => {
      const a = document.querySelector('.fold-a'), q = document.querySelector('.fold-q'), btn = a?.closest('button');
      const r = btn?.getBoundingClientRect();
      return a && { answer: a.textContent, question: q?.textContent, box: r && [r.left, r.top, r.right, r.bottom].map(Math.round), height: r && Math.round(r.height), win: [innerWidth, innerHeight] };
    });
    check(`${name}: the thread folds to one line`, Boolean(fold), JSON.stringify(fold));
    check(`${name}: the folded line keeps the option's dimension lines apart from its headline`, fold?.answer === `✓ ${WANT}`, JSON.stringify(fold?.answer));
    check(`${name}: the folded line is one line`, Boolean(fold) && fold.height < 50, JSON.stringify(fold && { box: fold.box, h: fold.height }));
    // On a phone the view has moved down to the options by the time the person picks, and the line
    // folds to where the question was, above the view (item 259 keeps it in view).
    if (name === '1440') check(`${name}: the folded line is inside the window`, Boolean(fold) && fold.box[0] >= 0 && fold.box[1] >= 0 && fold.box[2] <= fold.win[0], JSON.stringify(fold?.box));
    await p.screenshot({ path: `${out}/${name}-folded.png` });
    const ov = (await command('overview', {})).objects.find((o) => o.id === ask.id);
    check(`${name}: overview's pick reads the same`, ov?.folded === true && ov?.pick?.text === WANT, JSON.stringify(ov?.pick));
    const rd = (await command('read', { ids: [ask.id] })).objects[0];
    check(`${name}: read's pick reads the same`, rd?.pick?.text === WANT, JSON.stringify(rd?.pick));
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
