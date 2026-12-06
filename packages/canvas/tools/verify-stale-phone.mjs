// Browser check for item 246: a stale flag's whole reason stays inside a phone's window.
//
// The opened (selected) or focused reason was capped at 420 px, wider than a 390 px phone, so it
// ran off the window (focused: left edge at -34 px), and a selected reason opened from the
// object's left edge whatever lay to its right.
//
// Starts its own dev server with a throwaway board store. On a 390 x 664 phone and at 1440 x 900,
// an agent's note derived from an input with a long name goes stale; for a note near the view's
// right edge and one across the whole view, it checks that the selected reason and the focused
// reason show whole (nothing cut short) and lie inside the window.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-stale-phone.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-stale-phone.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.STALE_PHONE_PORT ?? 5251), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'stale-phone-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});

const longName = 'Quarterly revenue estimate for the northern sales region, before returns';
const browser = await chromium.launch();
try {
  for (const [name, options] of [
    ['phone', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ['1440', { viewport: { width: 1440, height: 900 } }],
  ]) {
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${ORIGIN}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1200);
    const command = async (op, input) => {
      const sessionId = await p.evaluate(() => document.documentElement.dataset.pairedSession);
      const res = await fetch(`${ORIGIN}/api/canvas/command`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
        body: JSON.stringify({ requestId: randomUUID(), sessionId, actor: 'Verifier', command: { op, input } }),
      });
      const body = await res.json();
      if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
      return body.result;
    };
    const view = await p.evaluate(() => {
      const ed = window.__pairedEditor;
      ed.deleteShapes([...ed.getCurrentPageShapeIds()]);
      ed.setCamera({ x: 0, y: 0, z: 1 });
      const v = ed.getViewportPageBounds();
      return { w: Math.round(v.w), h: Math.round(v.h) };
    });
    // A note near the view's right edge, and one across the whole view.
    const input = await command('create', { kind: 'note', x: 90, y: 90, width: 200, text: 'Revenue: 1.2m', name: longName });
    const cases = [
      ['near the right edge', { x: view.w - 190, y: 230, width: 170, text: 'So we can hire two', name: 'Hiring plan' }],
      ['across the view', { x: 90, y: 400, width: Math.min(600, view.w - 110), text: 'Then marketing waits a quarter', name: 'Marketing plan' }],
    ];
    const notes = [];
    for (const [label, spec] of cases) notes.push([label, spec.name, (await command('create', { kind: 'note', ...spec, inputs: [input.id] })).id]);
    await command('update', { id: input.id, expectedRevision: input.revision, text: 'Revenue: 0.9m' });
    await p.waitForTimeout(500);
    const flag = (plan) => p.evaluate((plan) => {
      const el = [...document.querySelectorAll('.stale-flag')].find((f) => (f.getAttribute('aria-label') ?? '').startsWith(`${plan} is out of date`));
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { box: [r.left, r.top, r.right, r.bottom].map(Math.round), cut: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1, win: [innerWidth, innerHeight], text: el.textContent };
    }, plan);
    const inWindow = (f) => f && f.box[0] >= 0 && f.box[1] >= 0 && f.box[2] <= f.win[0] && f.box[3] <= f.win[1];
    for (const [label, plan, id] of notes) {
      await p.evaluate((id) => window.paired.select([id]), id);
      await p.waitForTimeout(300);
      let f = await flag(plan);
      check(`${name}, ${label}: selected, the whole reason shows inside the window`, Boolean(f) && f.text.includes(longName) && !f.cut && inWindow(f), JSON.stringify(f && { box: f.box, cut: f.cut, win: f.win }));
      await p.screenshot({ path: `${out}/${name}-${label.replace(/\W+/g, '-')}-selected.png` });
      await p.evaluate(() => window.paired.select([]));
      await p.waitForTimeout(200);
      await p.evaluate((plan) => [...document.querySelectorAll('.stale-flag')].find((el) => (el.getAttribute('aria-label') ?? '').startsWith(`${plan} is out of date`))?.focus(), plan);
      await p.waitForTimeout(250);
      f = await flag(plan);
      const focused = await p.evaluate(() => document.activeElement?.classList.contains('stale-flag') ?? false);
      check(`${name}, ${label}: focused, the whole reason shows inside the window`, focused && Boolean(f) && !f.cut && inWindow(f), JSON.stringify(f && { box: f.box, cut: f.cut, win: f.win, focused }));
      await p.screenshot({ path: `${out}/${name}-${label.replace(/\W+/g, '-')}-focused.png` });
      await p.evaluate(() => document.activeElement?.blur());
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
