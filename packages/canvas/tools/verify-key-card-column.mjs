// Browser check (item 285): N then Enter after an answered question keeps its column.
//
// Starts its own dev servers of this checkout, each with an empty board store. At 1024 x 768, 1440 x
// 900 and on a 390 x 664 phone the person writes five questions in turn with N then Enter, each
// answered by an agent with two options. Each question must start in the column of the one before
// or right of it (never left), meet no other object, and be wholly in the window when written.
// Before item 285, at 1024 each question went 80 px left of the one before (x 320, 240, 160, 80).
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-key-card-column.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-key-card-column.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const PORT = Number(process.env.KEY_CARD_COLUMN_PORT ?? 5285);
// Each window gets its own dev server and empty board store (the dev server keeps one board for every tab).
const servers = [];
const start = async (port) => {
  const boards = mkdtempSync(join(tmpdir(), 'key-card-column-boards-'));
  const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
    cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  servers.push({ child, boards });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
    child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
    child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
  });
  return `http://localhost:${port}`;
};
let base = '';

let n = 0;
const command = async (op, input) => {
  const sessions = await (await fetch(`${base}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
  const res = await fetch(`${base}/api/canvas/command`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `key-card-column-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
};

const phone = {
  viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const desktop = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const wide = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

const browser = await chromium.launch();
try {
  for (const [label, options, port] of [['1024', desktop, PORT], ['1440', wide, PORT + 1], ['phone', phone, PORT + 2]]) {
    base = await start(port);
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    const qs = ['Which day suits the launch?', 'Who writes the release note?', 'Do we need a beta group?', 'What price for the team plan?', 'Should onboarding be a video?'];
    const placed = [];
    for (const [i, q] of qs.entries()) {
      if (i === 0) await p.evaluate(() => { window.__pairedEditor.selectNone(); });
      await p.keyboard.press('n');
      await p.waitForTimeout(400);
      await p.keyboard.type(q, { delay: 2 });
      await p.waitForTimeout(300);
      const id = await p.evaluate(() => window.__pairedEditor.getEditingShapeId());
      const scr = await p.evaluate((sid) => { const ed = window.__pairedEditor; const g = ed.getShapePageBounds(sid); const a = ed.pageToScreen({ x: g.x, y: g.y }), b = ed.pageToScreen({ x: g.maxX, y: g.maxY }); return [a.x, a.y, b.x, b.y].map(Math.round); }, id);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(1000);
      const asks = (await command('asks', {})).asks;
      await command('answer', { id: asks[asks.length - 1].id, alternatives: [`Option one for ${i + 1}`, `Option two for ${i + 1}, a little longer to read`] });
      await p.waitForTimeout(1200);
      const box = await p.evaluate((sid) => { const g = window.__pairedEditor.getShapePageBounds(sid); return { x: Math.round(g.x), y: Math.round(g.y), maxX: Math.round(g.maxX), maxY: Math.round(g.maxY) }; }, id);
      placed.push({ id, box, scr, w: await p.evaluate(() => innerWidth), h: await p.evaluate(() => innerHeight) });
    }
    await p.screenshot({ path: `${out}/key-card-column-${label}.png` });
    for (let i = 1; i < placed.length; i++) {
      const prev = placed[i - 1].box, cur = placed[i].box;
      check(`${label}: question ${i + 1} starts in the column of question ${i} or right of it, under it`, cur.x >= prev.x - 1 && cur.y > prev.y, JSON.stringify({ prev, cur }));
    }
    for (const [i, c] of placed.entries()) {
      check(`${label}: question ${i + 1} was wholly in the window when written`, c.scr[0] >= 0 && c.scr[1] >= 44 && c.scr[2] <= c.w && c.scr[3] <= c.h, JSON.stringify(c.scr));
    }
    const overlaps = await p.evaluate(() => {
      const ed = window.__pairedEditor;
      const all = ed.getCurrentPageShapes().filter((s) => s.type !== 'arrow' && s.type !== 'frame' && !ed.isShapeHidden(s)).map((s) => ed.getShapePageBounds(s.id));
      let n = 0;
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (all[i].x < all[j].maxX && all[j].x < all[i].maxX && all[i].y < all[j].maxY && all[j].y < all[i].maxY) n++;
      return n;
    });
    check(`${label}: nothing on the board meets anything else`, overlaps === 0, `${overlaps} overlapping pair(s)`);
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  for (const { child, boards } of servers) {
    child.kill();
    rmSync(boards, { recursive: true, force: true });
  }
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
