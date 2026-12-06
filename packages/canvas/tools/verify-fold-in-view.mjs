// Browser check (item 304): a thread that folds while the person was on what folds with it
// (their comment under an option, and the agent's reply) leaves its folded line in view.
//
// Starts its own dev server of this checkout with an empty board store, at 1024 x 768 and on a
// 390 x 664 phone. A question, two options, A picked, a comment on B and the agent's reply; the
// comment is selected (on a phone the view is then down at the comment). The comment is resolved
// in the queue and the person moves on: the thread folds to one line where its question was, and
// that line must be wholly in the visible board (under the header, above the bottom controls),
// at the same zoom.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-fold-in-view.mjs <screenshot dir>
//
// Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-fold-in-view.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch();
const run = async ({ label, context, port }) => {
  const boards = mkdtempSync(join(tmpdir(), 'fold-in-view-boards-'));
  const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
    cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
      child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
      child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
    });
    const base = `http://localhost:${port}`;
    let n = 0;
    const cmd = async (op, input) => {
      const sessions = await (await fetch(`${base}/api/canvas/sessions`)).json();
      const list = sessions.sessions ?? sessions;
      const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
      const res = await fetch(`${base}/api/canvas/command`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: `fold-in-view-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
      });
      const body = await res.json();
      if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
      return body.result;
    };
    const ctx = await browser.newContext(context);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    const hidden = (id) => p.evaluate((id) => window.__pairedEditor.isShapeHidden(id), id);
    const deselect = async () => { await p.evaluate(() => void window.__pairedEditor.selectNone()); await p.waitForTimeout(300); };
    const select = async (id) => { await p.evaluate((id) => void window.paired.select([id]), id); await p.waitForTimeout(400); };
    const write = async (text) => { await deselect(); await p.keyboard.press('n'); await p.waitForTimeout(250); await p.keyboard.press('Enter'); await p.waitForTimeout(250); await p.keyboard.type(text, { delay: 2 }); await p.keyboard.press('Escape'); await p.waitForTimeout(1500); };
    const cardWith = (re) => p.evaluate((src) => window.paired.read().objects.find((o) => o.type !== 'arrow' && new RegExp(src).test(o.text ?? ''))?.id, re);
    // The folded line on screen against the part of the window the board shows (under the header,
    // above the undo and zoom bars).
    const lineInView = (id) => p.evaluate((id) => {
      const el = document.querySelector(`[data-fold-line="${id}"]`);
      if (!el) return { found: false };
      const r = el.getBoundingClientRect();
      const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
      const bottoms = [...document.querySelectorAll('.zoom-controls, .bottom-left')].map((e) => e.getBoundingClientRect().top).filter((t) => t > innerHeight / 2);
      const floor = Math.min(innerHeight, ...bottoms);
      return { found: true, top: Math.round(r.top), bottom: Math.round(r.bottom), header: Math.round(header), floor: Math.round(floor), inView: r.top >= header && r.bottom <= floor && r.left >= 0 && r.right <= innerWidth + 1 };
    }, id);

    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
    await p.waitForTimeout(1200);
    await write('Which delivery day suits our regulars best?');
    const q = (await cmd('asks', {})).asks.find((a) => /delivery day/.test(a.question));
    await cmd('answer', { id: q.id, alternatives: ['Friday: most regulars shop before the weekend, so a Friday round meets them at home', 'Tuesday: our quietest baking day, so the loaves are fresher and the van is free'] });
    await p.waitForTimeout(1500);
    const A = await cardWith('^A · Friday'), B = await cardWith('^B · Tuesday');
    await select(A);
    await p.keyboard.press('p');
    await p.waitForTimeout(600);
    await select(B);
    await p.keyboard.press('c');
    await p.waitForTimeout(400);
    await p.keyboard.type('Tuesday clashes with the school run for two of us', { delay: 2 });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1200);
    const comment = await cardWith('school run');
    await cmd('reply', { id: comment, text: 'Then Friday is the safer choice; Tuesday only works with a later pickup.' });
    await p.waitForTimeout(1000);
    await select(comment);
    await p.waitForTimeout(600);
    const zoom = await p.evaluate(() => window.__pairedEditor.getZoomLevel());
    await p.screenshot({ path: `${out}/${label}-1-on-the-comment.png` });
    check(`${label}: with the comment open, the thread is open`, !(await hidden(q.id)));

    const fb = await cmd('feedback', {});
    const item = (fb.items ?? []).find((i) => i.id === comment);
    await cmd('resolve', { id: comment, status: 'resolved', expectedRevision: item.revision });
    await p.waitForTimeout(600);
    await deselect();
    await p.waitForTimeout(1200);
    check(`${label}: once the comment is resolved and the person moves on, the thread folds`, (await hidden(q.id)) && (await hidden(comment)));
    const seen = await lineInView(q.id);
    await p.screenshot({ path: `${out}/${label}-2-folded.png` });
    check(`${label}: the folded line is wholly in the visible board`, seen.found && seen.inView, JSON.stringify(seen));
    check(`${label}: at the same zoom`, Math.abs((await p.evaluate(() => window.__pairedEditor.getZoomLevel())) - zoom) < 1e-6);
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  } finally {
    child.kill();
    rmSync(boards, { recursive: true, force: true });
  }
};
try {
  await run({ label: '1024', context: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 }, port: 5336 });
  const { defaultBrowserType, ...phone } = devices['iPhone 12'];
  await run({ label: 'phone', context: { ...phone, viewport: { width: 390, height: 664 } }, port: 5337 });
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
