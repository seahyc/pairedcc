// Browser check for item 271: a board opened on a phone is framed clear of the bottom controls.
//
// At 1440 x 900 the person writes a thought and a question, an agent answers with three options,
// the person crosses one out and comments on another. A clean 390 x 664 phone context on the same
// account (the dev board store) then opens the canvas, and sync loads the account's board. The
// board does not fit a phone at a readable zoom, so it is framed from what was last touched, the
// comment (items 30 and 211). That framing kept 16 px from the canvas's bottom edge, but the undo
// and zoom bars sit there: the comment's last line ran under the zoom bar. Now the room ends a
// margin above those bars (`floor` in reframe.ts). A phone tab that reloads keeps its view.
//
// Starts its own dev server with a throwaway board store.
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-reframe-floor.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-reframe-floor.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.REFRAME_FLOOR_PORT ?? 5307), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'reframe-floor-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});

const QUESTION = 'What would cut review time?';
const COMMENT = 'we tried this, people hated it';
const browser = await chromium.launch();
const open = async (options) => {
  const ctx = await browser.newContext(options);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  return { ctx, p, errs };
};
// What the person sees of each of their cards and the agent's: its screen box, and whether it is
// wholly inside the visible board (right of or below the tool strip, inside the window).
const view = (p) => p.evaluate(() => {
  const ed = window.__pairedEditor;
  const strip = document.querySelector('.tool-strip').getBoundingClientRect();
  const canvas = ed.getContainer().getBoundingClientRect();
  const boxes = window.paired.read().objects.filter((o) => o.type !== 'arrow' && o.text).map((o) => {
    const b = ed.getShapePageBounds(o.id);
    const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.x + b.w, y: b.y + b.h });
    const box = [a.x, a.y, z.x, z.y].map(Math.round);
    const inWindow = box[0] >= canvas.left && box[1] >= canvas.top && box[2] <= canvas.right && box[3] <= canvas.bottom;
    const clearOfStrip = box[0] >= strip.right || box[1] >= strip.bottom || box[3] <= strip.top;
    return { text: o.text.slice(0, 24), box, whole: inWindow && clearOfStrip };
  });
  const bars = [...document.querySelectorAll('.bottom-left, .zoom-controls')].map((el) => (({ left, top, right, bottom }) => [left, top, right, bottom].map(Math.round))(el.getBoundingClientRect()));
  for (const b of boxes) b.underBar = bars.some((r) => b.box[0] < r[2] && b.box[2] > r[0] && b.box[1] < r[3] && b.box[3] > r[1]);
  return { zoom: Math.round(ed.getZoomLevel() * 100) / 100, camera: ed.getCamera(), boxes, bars };
});
try {
  // The work, at 1440.
  const desk = await open({ viewport: { width: 1440, height: 900 } });
  const p = desk.p;
  await p.goto(`${ORIGIN}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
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
  await p.evaluate(() => { const ed = window.__pairedEditor; ed.deleteShapes([...ed.getCurrentPageShapeIds()]); });
  await p.keyboard.press('n');
  await p.waitForTimeout(300);
  await p.keyboard.type('Reviews pile up at the end of each sprint and we miss the deadline', { delay: 10 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  await p.keyboard.press('n');
  await p.waitForTimeout(300);
  await p.keyboard.type(QUESTION, { delay: 10 });
  await p.keyboard.press('Escape');
  let ask;
  for (let i = 0; i < 40 && !ask; i++) {
    ask = (await command('asks', { state: 'waiting' })).asks[0];
    if (!ask) await p.waitForTimeout(150);
  }
  const res = await command('answer', { id: ask.id, alternatives: ['Pair review as you go: two people write the change together', 'Smaller pull requests, at most 200 lines', 'A daily 30-minute review slot for the whole team'] });
  await p.evaluate((id) => window.paired.select([id]), res.answers[2].id);
  await p.keyboard.press('x');
  await p.waitForTimeout(300);
  await p.evaluate((id) => window.paired.select([id]), res.answers[0].id);
  await p.waitForTimeout(300);
  await p.keyboard.press('c');
  await p.waitForTimeout(300);
  await p.keyboard.type(COMMENT, { delay: 10 });
  await p.keyboard.press('Escape');
  await p.evaluate(() => void window.__pairedEditor.selectNone());
  // Saved to the account.
  await p.waitForFunction(() => /Saved/.test(document.body.innerText), null, { timeout: 15000 });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${out}/1-desk.png` });
  const desktop = await view(p);
  check('1440: the work is all in view where it was written, clear of the controls', desktop.boxes.length >= 6 && desktop.boxes.every((b) => b.whole && !b.underBar), JSON.stringify(desktop.boxes.filter((b) => !b.whole)));

  // A clean phone on the same account.
  const phone = await open({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
  await phone.p.goto(`${ORIGIN}/canvas/`);
  await phone.p.waitForFunction((c) => window.paired?.read().objects.some((o) => o.text === c), COMMENT, { timeout: 30000 });
  await phone.p.waitForTimeout(1500);
  await phone.p.screenshot({ path: `${out}/2-phone-opened.png` });
  const opened = await view(phone.p);
  const comment = opened.boxes.find((b) => b.text === COMMENT.slice(0, 24));
  check('phone: the newest work (the comment) is wholly in view, clear of the tool strip', Boolean(comment?.whole), JSON.stringify(comment));
  check('phone: it reads at 0.7 or more', opened.zoom >= 0.7, String(opened.zoom));
  check('phone: the comment ends above the undo and zoom bars', Boolean(comment) && !comment.underBar && comment.box[3] <= Math.min(...opened.bars.map((r) => r[1])), JSON.stringify({ comment: comment?.box, bars: opened.bars }));
  const under = opened.boxes.filter((b) => b.underBar);
  check('phone: no card runs under the bottom controls', under.length === 0, JSON.stringify(under));

  // The phone now has its own copy: a reload keeps where the person was.
  await phone.p.evaluate(() => { const ed = window.__pairedEditor; const c = ed.getCamera(); ed.setCamera({ x: c.x - 40, y: c.y - 30, z: c.z }, { immediate: true }); });
  await phone.p.waitForTimeout(1500);
  const before = await view(phone.p);
  await phone.p.reload();
  await phone.p.waitForFunction((c) => window.paired?.read().objects.some((o) => o.text === c), COMMENT, { timeout: 30000 });
  await phone.p.waitForTimeout(2000);
  const after = await view(phone.p);
  const same = ['x', 'y', 'z'].every((k) => Math.abs(before.camera[k] - after.camera[k]) < 1);
  check('phone reload: a tab with its own copy keeps its view', same, JSON.stringify({ before: before.camera, after: after.camera }));
  await phone.p.screenshot({ path: `${out}/3-phone-reloaded.png` });
  check('no page errors', desk.errs.length === 0 && phone.errs.length === 0, [...desk.errs, ...phone.errs].join(' | '));
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
