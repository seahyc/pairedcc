// Browser check (item 302): settling the person's own comment closes it, so a decided thread folds.
//
// Starts its own dev server of this checkout with an empty board store, at 1024 x 768 and on a
// 390 x 664 phone. The person asks a question, the agent answers with two options, the person
// comments on B, the agent replies, the person picks A and moves on: the open comment keeps the
// thread open (#220). The person then settles their comment (S, or Settle on the bar on a phone):
// it must be resolved by the person in the queue, the open marks drop by one, and the thread
// folds once they move on, its folded line counting the comment. One undo reopens the comment.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-settle-comment.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-settle-comment.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch();
const run = async ({ label, context, port, touch }) => {
  const boards = mkdtempSync(join(tmpdir(), 'settle-comment-boards-'));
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
        body: JSON.stringify({ requestId: `settle-comment-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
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
    const item = async (id) => ((await cmd('feedback', {})).items ?? []).find((i) => i.id === id);
    const openMarks = () => p.evaluate(() => document.body.innerText.match(/(\d+) open marks?/)?.[1] ?? '0').then(Number);

    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
    await p.waitForTimeout(1200);

    await write('Which delivery day suits our regulars best?');
    const q = (await cmd('asks', {})).asks.find((a) => /delivery day/.test(a.question));
    await cmd('answer', { id: q.id, alternatives: ['Friday: most regulars shop before the weekend', 'Tuesday: our quietest baking day'] });
    await p.waitForTimeout(1500);
    const A = await cardWith('^A · Friday'), B = await cardWith('^B · Tuesday');
    await select(B);
    await p.keyboard.press('c');
    await p.waitForTimeout(400);
    await p.keyboard.type('Tuesday clashes with the school run', { delay: 2 });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1200);
    const comment = await cardWith('school run');
    await cmd('reply', { id: comment, text: 'Then Friday is the safer choice.' });
    await p.waitForTimeout(800);
    await select(A);
    await p.keyboard.press('p');
    await p.waitForTimeout(600);
    await deselect();
    await p.waitForTimeout(800);
    check(`${label}: with the comment open, the thread stays open (as before)`, !(await hidden(q.id)) && !(await hidden(B)));
    const marksBefore = await openMarks();

    // The person settles their own comment.
    await select(comment);
    await p.screenshot({ path: `${out}/${label}-1-comment-selected.png` });
    if (touch) await p.locator('.selection-bar button', { hasText: /^Settle/ }).first().tap();
    else await p.keyboard.press('s');
    await p.waitForTimeout(700);
    const settled = await item(comment);
    check(`${label}: settling the comment closes it, resolved by the person`, settled?.status === 'resolved' && settled?.resolvedBy === 'Human', JSON.stringify({ status: settled?.status, by: settled?.resolvedBy }));
    const read = (await cmd('read', { ids: [comment] })).objects[0];
    check(`${label}: an agent reads it as settled and resolved`, read?.settled === true && (read?.meta?.status ?? read?.status) === 'resolved', JSON.stringify({ settled: read?.settled, status: read?.meta?.status ?? read?.status }));
    await deselect();
    await p.waitForTimeout(900);
    check(`${label}: the open marks drop by one`, (await openMarks()) === marksBefore - 1, `${marksBefore} → ${await openMarks()}`);
    check(`${label}: once the person moves on, the thread folds with the comment`, (await hidden(q.id)) && (await hidden(B)) && (await hidden(comment)));
    const line = await p.evaluate((id) => document.querySelector(`[data-fold-line="${id}"]`)?.textContent ?? '', q.id);
    check(`${label}: the folded line counts the comment`, /1 comment/.test(line), JSON.stringify(line));
    await p.screenshot({ path: `${out}/${label}-2-folded.png` });

    // One undo takes the settle back: the comment is open again.
    await p.keyboard.press('ControlOrMeta+z');
    await p.waitForTimeout(800);
    const undone = await item(comment);
    check(`${label}: one undo reopens the comment`, undone?.status === 'open', JSON.stringify(undone?.status));
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  } finally {
    child.kill();
    rmSync(boards, { recursive: true, force: true });
  }
};
try {
  await run({ label: '1024', context: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 }, port: 5334, touch: false });
  const { defaultBrowserType, ...phone } = devices['iPhone 12'];
  await run({ label: 'phone', context: { ...phone, viewport: { width: 390, height: 664 } }, port: 5335, touch: true });
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
