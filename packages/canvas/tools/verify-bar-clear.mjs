// Browser check for item 273: the selection bar never covers the person's words when a clear
// place for it exists.
//
// At 1440 x 900 (and 1024 x 768) the person writes a question; an agent answers it with three
// options; the person clicks option B to pick or cross it out. The bar was lifted above option B
// and covered the question's state line and the question's last line, though the space under the
// options was clear. It must now sit clear of every card and state line, next to the selection,
// and inside the window. With nothing around a selection it stays above it as before. On a 390 px
// phone (item 274) options sit 20 px apart, so nothing next to option B is clear: the bar docks
// just above the bottom controls, covering no option and no control.
//
// Starts its own dev server with a throwaway board store.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-bar-clear.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-bar-clear.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.BAR_CLEAR_PORT ?? 5273), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'bar-clear-boards-'));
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
  const errs = [];
  for (const [w, h, x, y] of [[1440, 900, 500, 260], [1024, 768, 300, 200], [390, 844, 120, 200]]) {
  const phone = w < 600;
  const p = await browser.newPage({ viewport: { width: w, height: h }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${ORIGIN}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  const question = 'Which plan should we offer three people?';
  await p.evaluate(() => { const ed = window.__pairedEditor; ed.deleteShapes([...ed.getCurrentPageShapeIds()]); ed.setCamera({ x: 0, y: 0, z: 1 }); });
  await p.waitForTimeout(300);
  await p.mouse.dblclick(x, y);
  await p.waitForTimeout(300);
  await p.keyboard.type(question, { delay: 5 });
  await p.keyboard.press('Escape');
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
  const ask = (await command('asks', {})).asks.find((a) => a.question === question);
  await command('answer', { id: ask.id, alternatives: ['A flat team price', 'Three single seats', 'A small-team tier'] });
  await p.waitForTimeout(1200);
  const optionB = await p.evaluate(() => {
    const ed = window.__pairedEditor;
    const text = (s) => (s.props.richText?.content ?? []).flatMap((n) => n.content ?? []).map((t) => t.text ?? '').join('');
    const s = ed.getCurrentPageShapes().find((s) => s.type === 'card' && /Three single seats/.test(text(s)));
    const b = ed.getShapePageBounds(s), c = ed.pageToScreen({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    return [c.x, c.y];
  });
  await p.mouse.click(optionB[0], optionB[1]);
  await p.waitForTimeout(800);
  const measure = () => p.evaluate(() => {
    const ed = window.__pairedEditor;
    const text = (s) => (s.props.richText?.content ?? []).flatMap((n) => n.content ?? []).map((t) => t.text ?? '').join('');
    const rect = (s) => {
      const b = ed.getShapePageBounds(s), a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
      return [a.x, a.y, z.x, z.y].map(Math.round);
    };
    const selected = new Set(ed.getSelectedShapeIds());
    const others = ed.getCurrentPageShapes().filter((s) => !selected.has(s.id) && s.type !== 'arrow').map((s) => ({ words: text(s).slice(0, 30), r: rect(s) }));
    const sel = ed.getSelectedShapes().map(rect);
    for (const el of document.querySelectorAll('.ask-status')) {
      const r = el.getBoundingClientRect();
      others.push({ words: 'state line: ' + el.textContent.slice(0, 30), r: [r.left, r.top, r.right, r.bottom].map(Math.round) });
    }
    const bar = document.querySelector('.selection-bar')?.getBoundingClientRect();
    const controls = [...document.querySelectorAll('.topbar, .tool-strip, .bottom-left, .zoom-controls, .toast')].map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => [r.left, r.top, r.right, r.bottom].map(Math.round));
    return {
      controls,
      selected: ed.getSelectedShapes().map((s) => text(s).slice(0, 30)),
      sel, others,
      bar: bar ? [bar.left, bar.top, bar.right, bar.bottom].map(Math.round) : null,
      win: [innerWidth, innerHeight],
    };
  });
  const meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const m = await measure();
  await p.screenshot({ path: `${out}/bar-clear-${w}.png` });
  check(`${w}: option B is selected and the bar shows`, /Three single seats/.test(m.selected[0] ?? '') && Boolean(m.bar), JSON.stringify({ selected: m.selected, bar: m.bar }));
  if (m.bar) {
    const covered = m.others.filter((o) => meet(o.r, m.bar));
    check(`${w}: the bar covers no card or state line`, covered.length === 0, `bar ${JSON.stringify(m.bar)} over ${JSON.stringify(covered)}`);
    check(`${w}: the bar covers nothing selected`, !m.sel.some((r) => meet(r, m.bar)), JSON.stringify({ bar: m.bar, sel: m.sel }));
    const s = m.sel[0];
    const gap = Math.max(s[0] - m.bar[2], m.bar[0] - s[2], s[1] - m.bar[3], m.bar[1] - s[3]);
    if (phone) check(`${w}: the bar covers none of the window's controls`, !m.controls.some((c) => meet(c, m.bar)), JSON.stringify({ bar: m.bar, controls: m.controls }));
    else check(`${w}: the bar stays next to the selection (within 24 px)`, gap <= 24, `gap ${gap}`);
    check(`${w}: the bar is inside the window`, m.bar[0] >= 0 && m.bar[1] >= 0 && m.bar[2] <= m.win[0] && m.bar[3] <= m.win[1], JSON.stringify(m.bar));
  }
  // A lone card in open space keeps the bar above it.
  await p.evaluate(() => { const ed = window.__pairedEditor; ed.selectNone(); });
  await p.mouse.dblclick(w - 380, h - 120);
  await p.waitForTimeout(300);
  await p.keyboard.type('A lone thought', { delay: 5 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(800);
  const lone = await measure();
  check(`${w}: a lone card keeps the bar above it`, Boolean(lone.bar) && lone.bar[3] <= lone.sel[0][1] && lone.bar[3] >= lone.sel[0][1] - 24, JSON.stringify({ bar: lone.bar, sel: lone.sel }));
  await p.close();
  }
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
