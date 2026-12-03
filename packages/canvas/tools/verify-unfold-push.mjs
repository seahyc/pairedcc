// Browser check for item 292: unfolding a thread never lays it over what the person wrote since.
//
// Since #328 the next card written with N then Enter goes right under a folded thread's line, in
// the room its hidden question and answers still hold. The person asks, picks B, clicks away so the
// thread folds, then writes a second question, which is answered with two options. Pressing the
// first thread's line showed its question, options and state line over the second question and its
// options. Now unfolding pushes what it would cover down, keeping the gap the person left under the
// line, as one undo step; folding again brings it back.
//
// Starts its own dev server with a throwaway board store, at 1440 x 900 and on a 390 x 664 phone.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-unfold-push.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-unfold-push.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.UNFOLD_PUSH_PORT ?? 5339), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'unfold-push-boards-'));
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
    const press = (sel) => (name === 'phone' ? p.locator(sel).tap() : p.locator(sel).click());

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
    await p.screenshot({ path: `${out}/${name}-folded.png` });

    const thread = [q1.id, ...a1.answers.map((a) => a.id)], later = [q2.id, ...a2.answers.map((a) => a.id)];
    const boxes = (ids) => p.evaluate((ids) => ids.map((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return { id, x: b.x, y: b.y, w: b.w, h: b.h }; }), ids);
    const shown = (ids) => p.evaluate((ids) => ids.filter((id) => !window.__pairedEditor.isShapeHidden(window.__pairedEditor.getShape(id))), ids);
    const line = await p.evaluate((id) => { const r = document.querySelector(`[data-fold-line="${id}"]`).getBoundingClientRect(); const ed = window.__pairedEditor; const a = ed.screenToPage({ x: r.left, y: r.top }), z = ed.screenToPage({ x: r.right, y: r.bottom }); return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y }; }, q1.id);
    const before = await boxes(later);
    const gapBefore = before[0].y - (line.y + line.h);
    check(`${name}: the second question sits in the folded thread's room`, (await boxes(thread)).some((t) => before.some((l) => hits(t, l))), `gap under the line ${gapBefore.toFixed(0)}`);

    // The person presses the folded line.
    await press(`[data-fold-line="${q1.id}"]`);
    await p.waitForTimeout(600);
    check(`${name}: the thread is shown again`, (await shown(thread)).length === thread.length);
    const t = await boxes(thread), l = await boxes(later);
    const over = t.flatMap((a) => l.filter((b) => hits(a, b)).map((b) => `${a.id.slice(-4)}/${b.id.slice(-4)}`));
    check(`${name}: nothing the person wrote since is under the unfolded thread`, over.length === 0, over.join(' '));
    const status = await p.evaluate((ids) => {
      const el = [...document.querySelectorAll('.ask-status')].find((e) => e.querySelector(`[data-fold]`)) ?? null;
      if (!el) return null;
      const r = el.getBoundingClientRect(), ed = window.__pairedEditor;
      const a = ed.screenToPage({ x: r.left, y: r.top }), z = ed.screenToPage({ x: r.right, y: r.bottom });
      return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y };
    }, thread);
    check(`${name}: its state line is over none of them`, status !== null && !l.some((b) => hits(status, b)), JSON.stringify(status));
    const bottom = Math.max(...t.map((b) => b.y + b.h));
    check(`${name}: the gap the person left under the line is kept under the thread`, Math.abs(l[0].y - bottom - gapBefore) <= 2, `${(l[0].y - bottom).toFixed(0)} vs ${gapBefore.toFixed(0)}`);
    check(`${name}: the second question's options came along`, l.slice(1).every((b, i) => Math.abs(b.y - before[i + 1].y - (l[0].y - before[0].y)) <= 1));
    await none();
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${name}-unfolded.png` });

    // One undo takes back the unfold and the push together.
    await p.keyboard.press('ControlOrMeta+z');
    await p.waitForTimeout(500);
    const undone = await boxes(later);
    check(`${name}: one undo folds it again and puts the second question back`, (await shown(thread)).length === 0 && undone.every((b, i) => Math.abs(b.y - before[i].y) <= 1), JSON.stringify(undone.map((b) => Math.round(b.y))));

    // Unfold again, then Fold on its state line: what it pushed comes back up.
    await press(`[data-fold-line="${q1.id}"]`);
    await p.waitForTimeout(500);
    await none();
    await p.waitForTimeout(300);
    await press(`[data-fold="${q1.id}"]`);
    await p.waitForTimeout(500);
    const back = await boxes(later);
    check(`${name}: folding it again brings the second question back under the line`, (await shown(thread)).length === 0 && back.every((b, i) => Math.abs(b.y - before[i].y) <= 1), JSON.stringify(back.map((b) => Math.round(b.y))));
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
