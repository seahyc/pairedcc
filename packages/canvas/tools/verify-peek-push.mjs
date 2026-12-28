// Browser check for item 295: a folded thread shown while the person is on it never covers what was written since.
//
// As in verify-peek-push: the person asks, picks B, clicks away so the thread folds, then writes a
// second question in its room (#328), answered with two options. Tab onto the folded thread selects
// its question, which shows the thread while the person is on it (#144), and it was drawn over the
// second question and its options. Now it makes room as a pressed line does (#356), off the undo
// history, and gives it back when Tab moves on, or on a reload while it was open.
//
// Starts its own dev server with a throwaway board store. At 1440 x 900 with Tab; on a 390 x 664
// phone, which has no Tab key, by selecting the folded question through the page's own API.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-peek-push.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-peek-push.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PEEK_PUSH_PORT ?? 5341), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'peek-push-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});

const hits = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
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
    const write = async (text) => {
      await p.keyboard.press('n');
      await p.waitForTimeout(200);
      await p.keyboard.press('Enter');
      await p.waitForTimeout(300);
      await p.keyboard.type(text, { delay: 10 });
      await p.keyboard.press('Escape');
      for (let i = 0; i < 40; i++) {
        const ask = (await command('asks', { state: 'waiting' })).asks[0];
        if (ask) return ask;
        await p.waitForTimeout(150);
      }
      throw new Error('no waiting ask');
    };
    const none = () => p.evaluate(() => void window.__pairedEditor.selectNone());
    const q1 = await write('Should we move the team offsite to March?');
    const a1 = await command('answer', { id: q1.id, alternatives: ['Yes: March is quieter and venues are cheaper', 'No: the release lands in March', 'Split it: one day in March, one in May'] });
    await p.waitForTimeout(800);
    await p.evaluate((id) => window.paired.select([id]), a1.answers[1].id);
    await p.keyboard.press('p');
    await p.waitForTimeout(300);
    await none();
    await p.waitForSelector(`[data-fold-line="${q1.id}"]`, { timeout: 5000 });
    const q2 = await write('Who books the venue?');
    const a2 = await command('answer', { id: q2.id, alternatives: ['Ops', 'The team lead'] });
    await p.waitForTimeout(800);
    await none();
    await p.waitForTimeout(300);

    const thread = [q1.id, ...a1.answers.map((a) => a.id)], later = [q2.id, ...a2.answers.map((a) => a.id)];
    const boxes = (ids) => p.evaluate((ids) => ids.map((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return { id, x: b.x, y: b.y, w: b.w, h: b.h }; }), ids);
    const shown = (ids) => p.evaluate((ids) => ids.filter((id) => !window.__pairedEditor.isShapeHidden(window.__pairedEditor.getShape(id))), ids);
    const selected = () => p.evaluate(() => window.__pairedEditor.getSelectedShapeIds()[0]);
    const before = await boxes(later);
    const covered = async () => {
      const t = (await boxes(await shown(thread))), l = await boxes(later);
      return t.flatMap((a) => l.filter((b) => hits(a, b)).map((b) => `${a.id.slice(-4)}/${b.id.slice(-4)}`));
    };
    const atStart = async () => (await boxes(later)).every((b, i) => Math.abs(b.y - before[i].y) <= 1);

    // Onto the folded thread's question: Tab on a desktop, a selection by the page's API on a phone.
    if (name === '1440') {
      for (let i = 0; i < 8 && (await selected()) !== q1.id; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(250); }
    } else {
      await p.evaluate((id) => window.paired.select([id]), q1.id);
    }
    await p.waitForTimeout(400);
    check(`${name}: the folded question is selected and its thread shown`, (await selected()) === q1.id && (await shown(thread)).length === thread.length);
    let over = await covered();
    check(`${name}: on its question, the thread covers nothing written since`, over.length === 0, over.join(' '));
    await p.screenshot({ path: `${out}/${name}-on-question.png` });
    if (name === '1440') {
      const seen = [];
      for (let i = 0; i < 3; i++) {
        await p.keyboard.press('Tab');
        await p.waitForTimeout(250);
        seen.push(...(await covered()));
      }
      check(`${name}: Tab through its options, it covers nothing written since`, seen.length === 0 && (await selected()) === a1.answers[2].id, seen.join(' '));
      await p.keyboard.press('Tab');
      await p.waitForTimeout(400);
      check(`${name}: Tab on to the second question folds the thread and gives the room back`, (await selected()) === q2.id && (await shown(thread)).length === 0 && (await atStart()), JSON.stringify((await boxes(later)).map((b) => Math.round(b.y))));
      await p.keyboard.press('ControlOrMeta+z');
      await p.waitForTimeout(400);
      // Ctrl+Z takes back the person's last real step (here their second question; its answer is the
      // agent's and stays); what is still on the board stays where it stood before the look.
      const after = await p.evaluate((ids) => ids.map((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return b ? b.y : null; }), later);
      check(`${name}: the look was no undo step: Ctrl+Z moves nothing back into the thread's room`, after.every((y, i) => y === null || Math.abs(y - before[i].y) <= 1) && after[0] === null && after.slice(1).every((y) => y !== null), JSON.stringify(after.map((y) => (y === null ? null : Math.round(y)))));
      await p.keyboard.press('ControlOrMeta+Shift+z');
      await p.waitForTimeout(300);
    } else {
      await none();
      await p.waitForTimeout(400);
      check(`${name}: moving on folds it and gives the room back`, (await shown(thread)).length === 0 && (await atStart()), JSON.stringify((await boxes(later)).map((b) => Math.round(b.y))));
    }

    // Open for a look, then the page is reloaded before the person moves on: the tab keeps its
    // selection, so the thread is still open and must still cover nothing.
    await p.evaluate((id) => window.paired.select([id]), q1.id);
    await p.waitForTimeout(400);
    const pushedNow = !(await atStart());
    await p.waitForTimeout(2500);
    await p.reload();
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    over = (await shown(thread)).length ? await covered() : [];
    check(`${name}: reloaded while open for a look, it still covers nothing written since`, pushedNow && over.length === 0, over.join(' '));
    // The board saved while it was open, opened in a clean browser where nothing is selected.
    const ctx2 = await browser.newContext(options);
    const p2 = await ctx2.newPage();
    p2.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p2.goto(`${ORIGIN}/canvas/`);
    await p2.waitForFunction((id) => Boolean(window.__pairedEditor?.getShape(id)), q1.id, { timeout: 30000 });
    await p2.waitForTimeout(1500);
    const there = await p2.evaluate(({ thread, later }) => {
      const ed = window.__pairedEditor;
      return { hidden: thread.every((id) => ed.isShapeHidden(ed.getShape(id))), ys: later.map((id) => ed.getShapePageBounds(id)?.y), peek: Boolean(ed.getShape(thread[0])?.meta.peekPushed) };
    }, { thread, later });
    check(`${name}: opened in a clean browser, the thread is folded and the room is given back`, there.hidden && !there.peek && there.ys.every((y, i) => Math.abs(y - before[i].y) <= 1), JSON.stringify(there));
    await p2.screenshot({ path: `${out}/${name}-clean-browser.png` });
    await ctx2.close();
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
