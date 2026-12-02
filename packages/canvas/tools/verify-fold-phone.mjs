// Browser check for item 259: a thread folded by a pick stays in view, on a phone too.
//
// On a phone the options stack under the question and the view follows them down. Picking one
// folds the thread to one line where the question was, which was then above the view and under
// the top bar: the person saw an empty board after their pick.
//
// Starts its own dev server with a throwaway board store. On a 390 x 664 phone and at 1440 x 900,
// the person writes a question with N, an agent answers with three options on two dimensions, the
// person scrolls down to the last option as they would to read it, picks B (P) and leaves it
// (Esc). It checks that the folded line is then on screen, below the top bar. And it checks that
// the view does not move when the thread folds while the person has selected something else.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-fold-phone.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-fold-phone.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.FOLD_PHONE_PORT ?? 5299), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'fold-phone-boards-'));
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
  for (const [name, options] of [
    ['phone', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }],
    ['1440', { viewport: { width: 1440, height: 900 } }],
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
    const askAndAnswer = async (question) => {
      await p.keyboard.press('n');
      await p.waitForTimeout(300);
      await p.keyboard.type(question, { delay: 15 });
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
      return { ask, answers: res.answers };
    };
    // The person reads down to the last option, as they would on a phone, then picks B and leaves it.
    const readDownTo = (id) => p.evaluate((id) => {
      const ed = window.__pairedEditor, b = ed.getShapePageBounds(id), v = ed.getViewportPageBounds(), c = ed.getCamera();
      if (b.maxY > v.maxY - 100) ed.setCamera({ ...c, y: c.y - (b.maxY - v.maxY + 100) });
    }, id);
    const foldBox = () => p.evaluate(() => {
      const a = document.querySelector('.fold-a'), r = a?.closest('button')?.getBoundingClientRect();
      const bar = document.querySelector('.topbar, header')?.getBoundingClientRect();
      const words = a?.getBoundingClientRect();
      return r && { box: [r.left, r.top, r.right, r.bottom].map(Math.round), barBottom: Math.round(bar?.bottom ?? 0), win: [innerWidth, innerHeight], answerRight: Math.round(words.right), answerCut: a.scrollWidth > a.clientWidth, ellipsis: getComputedStyle(a).textOverflow };
    });
    const first = await askAndAnswer('Which city for the offsite?');
    await readDownTo(first.answers[2].id);
    await p.waitForTimeout(300);
    await p.evaluate((id) => window.paired.select([id]), first.answers[1].id);
    await p.waitForTimeout(300);
    await p.keyboard.press('p');
    await p.waitForTimeout(600);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1200);
    const f = await foldBox();
    const onScreen = f && f.box[1] >= Math.max(f.barBottom, 0) && f.box[3] <= f.win[1] && f.box[2] > 0 && f.box[0] < f.win[0];
    check(`${name}: after a pick, the folded line is on screen below the top bar`, Boolean(onScreen), JSON.stringify(f));
    // Item 267: the line ends inside the window, and the picked answer's words inside the line.
    check(`${name}: the folded line ends inside the window, its words inside it`, Boolean(f) && f.box[2] <= f.win[0] && f.answerRight <= f.box[2] && (!f.answerCut || f.ellipsis === 'ellipsis'), JSON.stringify(f && { box: f.box, win: f.win, answerRight: f.answerRight, answerCut: f.answerCut }));
    if (name === '1440') check(`${name}: a desktop line keeps its width`, Boolean(f) && f.box[2] - f.box[0] === 560, JSON.stringify(f && f.box));
    await p.screenshot({ path: `${out}/${name}-1-folded-after-pick.png` });

    // The same, but the person has selected one of their own cards elsewhere when the thread folds:
    // the view stays where they are.
    const second = await askAndAnswer('Which week for the offsite?');
    const mine = await p.evaluate(() => window.paired.create({ kind: 'note', x: 2000, y: 2000, width: 200, text: 'Book the rooms' }));
    await readDownTo(second.answers[2].id);
    await p.evaluate((id) => window.paired.select([id]), second.answers[0].id);
    await p.keyboard.press('p');
    await p.waitForTimeout(400);
    const before = await p.evaluate((id) => { window.paired.select([id]); return window.__pairedEditor.getCamera(); }, mine.id ?? mine);
    await p.waitForTimeout(1200);
    const after = await p.evaluate(() => window.__pairedEditor.getCamera());
    const folded = (await command('overview', {})).objects.find((o) => o.id === second.ask.id)?.folded === true;
    check(`${name}: folding while the person has something else selected does not move the view`, folded && before.x === after.x && before.y === after.y && before.z === after.z, JSON.stringify({ folded, before, after }));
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
