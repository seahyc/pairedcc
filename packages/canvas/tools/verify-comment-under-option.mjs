// Browser check for item 273: a comment on an option in a row goes under it, not under its neighbour.
//
// The agent answers with options A, B and C in a row. The person selects A and presses C: the spot
// right of A is option B, so the card slid down until clear and landed under B, its arrow running
// back to A's corner, reading as a comment on B though the space under A was empty. Now, once the
// right spot has slid below the targets' middle, the card goes under the targets when that is in view.
//
// Starts its own dev server with a throwaway board store. At 1440 x 900: comment on A, then on C
// (the last in the row), then ⌘↵ on B (the pink question card). On a 390 x 664 phone: comment on A.
// For each, the card must sit under its own option (most of its width over that option's column,
// its top below it), cover nothing, and the page must log no errors.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-comment-under-option.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-comment-under-option.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.COMMENT_UNDER_PORT ?? 5309), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'comment-under-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});


const overlapX = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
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
    await p.keyboard.press('n');
    await p.waitForTimeout(300);
    await p.keyboard.type('What would cut review time?', { delay: 15 });
    await p.keyboard.press('Escape');
    let ask;
    for (let i = 0; i < 40 && !ask; i++) {
      ask = (await command('asks', { state: 'waiting' })).asks[0];
      if (!ask) await p.waitForTimeout(150);
    }
    const res = await command('answer', { id: ask.id, alternatives: ['Pair review as you go: two people write the change together, so there is little left to review', 'Smaller pull requests, at most 200 lines', 'A daily 30-minute review slot for the whole team'] });
    await p.waitForTimeout(800);
    const ids = res.answers.map((a) => a.id);
    const box = (id) => p.evaluate((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return { x: b.x, y: b.y, w: b.w, h: b.h }; }, id);
    const others = (except) => p.evaluate((except) => { const ed = window.__pairedEditor; return ed.getCurrentPageShapes().filter((s) => s.type !== 'arrow' && !except.includes(s.id)).map((s) => { const b = ed.getShapePageBounds(s.id); return { id: s.id, x: b.x, y: b.y, w: b.w, h: b.h }; }); }, except);
    const newCard = async (before) => {
      for (let i = 0; i < 20; i++) {
        const now = await p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().filter((s) => s.type !== 'arrow').map((s) => s.id));
        const made = now.filter((id) => !before.includes(id));
        if (made.length) return made[0];
        await p.waitForTimeout(150);
      }
    };
    const ids0 = () => p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().filter((s) => s.type !== 'arrow').map((s) => s.id));
    const under = async (label, card, target) => {
      const c = await box(card), t = await box(target);
      const opts = await Promise.all(ids.map(box));
      const best = opts.reduce((m, o, i) => (overlapX(c, o) > overlapX(c, opts[m]) ? i : m), 0);
      const own = ids.indexOf(target);
      check(`${name}: ${label} sits under its own option`, best === own && c.y >= t.y + t.h, JSON.stringify({ card: c, target: t, mostlyOver: 'ABC'[best] }));
      const covered = (await others([card])).filter((o) => hits(c, o));
      check(`${name}: ${label} covers nothing`, covered.length === 0, JSON.stringify(covered.map((o) => o.id)));
    };
    const comment = async (target, text) => {
      const before = await ids0();
      await p.evaluate((id) => window.paired.select([id]), target);
      await p.waitForTimeout(300);
      await p.keyboard.press('c');
      await p.waitForTimeout(300);
      await p.keyboard.type(text, { delay: 15 });
      await p.keyboard.press('Escape');
      await p.evaluate(() => void window.__pairedEditor.selectNone());
      await p.waitForTimeout(500);
      return newCard(before);
    };
    const onA = await comment(ids[0], 'we tried this, people hated it');
    await under('a comment on A', onA, ids[0]);
    await p.screenshot({ path: `${out}/${name}-comment-on-a.png` });
    if (name === '1440') {
      const onC = await comment(ids[2], 'nobody would come');
      await under('a comment on C, the last in the row', onC, ids[2]);
      const before = await ids0();
      await p.evaluate((id) => window.paired.select([id]), ids[1]);
      await p.waitForTimeout(300);
      await p.keyboard.press('ControlOrMeta+Enter');
      await p.waitForTimeout(800);
      const asked = await newCard(before);
      // Measured while it is open: an empty question card is removed on Escape.
      await under('a question card about B (⌘↵)', asked, ids[1]);
      await p.keyboard.press('Escape');
      await p.evaluate(() => void window.__pairedEditor.selectNone());
      await p.waitForTimeout(500);
      await p.screenshot({ path: `${out}/${name}-all.png` });
    }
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
