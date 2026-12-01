// Browser check for item 228: an agent's reply to a comment lands where the person can see it.
// The person writes two thoughts and comments on the second, near the bottom of the view; the
// agent answers with canvas_reply. The reply went under the comment, below the window's edge and
// under the zoom bar, and nothing brought it into view. Now it is brought wholly into view, as an
// answer to an ask is (#87), without zooming.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-reply-in-view.mjs <screenshot dir>
//
// Starts its own dev server of this checkout with an empty board store.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-reply-in-view.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const port = 5219;
const boards = mkdtempSync(join(tmpdir(), 'reply-in-view-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], { cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const BASE = `http://localhost:${port}`;
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await p.goto(`${BASE}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  const sessions = await (await fetch(`${BASE}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  const sessionId = list[list.length - 1].id ?? list[list.length - 1].sessionId;
  let n = 0;
  const cmd = async (op, input) => {
    const r = await (await fetch(`${BASE}/api/canvas/command`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: `riv-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }) })).json();
    if (!r.ok) throw new Error(`${op}: ${JSON.stringify(r).slice(0, 300)}`);
    return r.result;
  };
  const write = async (text) => { await p.evaluate(() => { window.__pairedEditor.selectNone(); }); await p.keyboard.press('n'); await p.waitForTimeout(250); await p.keyboard.press('Enter'); await p.waitForTimeout(250); await p.keyboard.type(text); await p.keyboard.press('Escape'); await p.waitForTimeout(1200); };
  const screenBox = (id) => p.evaluate((id) => { const e = window.__pairedEditor; const b = e.getShapePageBounds(id); const a = e.pageToScreen({ x: b.x, y: b.y }), z = e.pageToScreen({ x: b.maxX, y: b.maxY }); return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y }; }, id);
  const fmt = (b) => `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}`;
  const idOf = (re) => p.evaluate((src) => window.paired.read().objects.find((o) => new RegExp(src).test(o.text ?? ''))?.id, re);

  await write('Our churn is mostly people who never finished onboarding');
  await write('Plan: shorten onboarding to three steps');
  await p.evaluate((id) => window.paired.select([id]), await idOf('three steps'));
  await p.waitForTimeout(300);
  await p.keyboard.press('c');
  await p.waitForTimeout(400);
  await p.keyboard.type('Check this against the support tickets first');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(1500);
  await p.evaluate(() => { window.__pairedEditor.selectNone(); });
  await p.waitForTimeout(500);
  const comment = await idOf('support tickets');
  const zoom = await p.evaluate(() => window.__pairedEditor.getZoomLevel());
  const fb = await cmd('feedback', {});
  const item = (fb.items ?? []).find((i) => i.id === comment);
  check('the person\'s comment is a comment, not an ask', Boolean(item) && !item.ask, JSON.stringify({ kind: item?.kind, ask: item?.ask }));
  await cmd('reply', { id: comment, text: 'Checked 40 tickets from May: 26 mention the email step, 9 the payment step. The three-step plan removes both.' });
  await p.waitForTimeout(1500);
  const replyBox = await screenBox(await idOf('Checked 40 tickets'));
  const commentBox = await screenBox(comment);
  const zoombar = await p.evaluate(() => { const z = document.querySelector('.zoom-controls')?.getBoundingClientRect(); return z ? { x: z.x, y: z.y, w: z.width, h: z.height } : null; });
  const inWindow = (b) => b.x >= 0 && b.y >= 44 && b.x + b.w <= 1440 && b.y + b.h <= 900;
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  check('the reply is wholly in the window', inWindow(replyBox), `reply ${fmt(replyBox)}`);
  check('the reply is not under the zoom bar', !zoombar || !overlaps(replyBox, zoombar), `reply ${fmt(replyBox)}${zoombar ? `, zoom bar ${fmt(zoombar)}` : ''}`);
  check('the comment it answers is still in view', inWindow(commentBox), `comment ${fmt(commentBox)}`);
  check('the view did not zoom', Math.abs((await p.evaluate(() => window.__pairedEditor.getZoomLevel())) - zoom) < 1e-6);
  await p.screenshot({ path: `${out}/reply-in-view.png` });
  check('no page errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
