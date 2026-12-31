// Browser check for item 301: an answer's options stacked in rows are evenly spaced.
//
// The person asks "Which city for the offsite?" and the agent answers with options. On a phone they
// stack one per row; at 1024 four options go three and one. Each row was placed under the row above
// at the height its cards estimated when made, which errs tall, so a card drawn a line shorter left
// a wider gap under it (43 px between A and B, 20 between B and C). Now every row sits the option
// gap (20) under the drawn row above. At 1440 the options are one row and do not move.
//
// Starts its own dev server with a throwaway board store.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-option-gaps.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-option-gaps.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.OPTION_GAPS_PORT ?? 5343), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'option-gaps-boards-'));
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
  for (const [name, options, alternatives] of [
    ['phone', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }, ['Lisbon: cheap flights and mild weather in spring', 'Berlin: most of the team is within a train ride', 'Stay local: no travel, more budget for the venue']],
    ['1024', { viewport: { width: 1024, height: 768 } }, ['Lisbon: cheap flights and mild weather in spring', 'Berlin: most of the team is within a train ride', 'Stay local', 'Porto: the venue we liked last year, with a big garden for the dinner']],
    ['1440', { viewport: { width: 1440, height: 900 } }, ['Lisbon: cheap flights and mild weather in spring', 'Berlin: most of the team is within a train ride', 'Stay local: no travel, more budget for the venue']],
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
    await p.waitForTimeout(200);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    await p.keyboard.type('Which city for the offsite?', { delay: 10 });
    await p.keyboard.press('Escape');
    let q;
    for (let i = 0; i < 40 && !q; i++) {
      q = (await command('asks', { state: 'waiting' })).asks[0];
      if (!q) await p.waitForTimeout(150);
    }
    const result = await command('answer', { id: q.id, alternatives });
    const ids = result.answers.map((a) => a.id);
    await p.waitForTimeout(1200);
    const boxes = await p.evaluate((ids) => ids.map((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return { y: b.y, h: b.h, maxY: b.maxY }; }), ids);
    const tops = [...new Set(boxes.map((b) => Math.round(b.y)))].sort((a, b) => a - b);
    const gaps = tops.slice(1).map((top, k) => Math.round(top - Math.max(...boxes.filter((b) => Math.round(b.y) === tops[k]).map((b) => b.maxY))));
    await p.screenshot({ path: `${out}/${name}-answered.png` });
    if (name === '1440') {
      check(`${name}: the options are one row`, tops.length === 1, JSON.stringify(tops));
    } else {
      check(`${name}: the options are in ${name === 'phone' ? 'three rows' : 'two rows'}`, tops.length === (name === 'phone' ? 3 : 2), JSON.stringify(tops));
      check(`${name}: every row sits the option gap (20) under the drawn row above`, gaps.length > 0 && gaps.every((g) => Math.abs(g - 20) <= 1), `gaps ${JSON.stringify(gaps)}`);
    }
    // What the agent was told is where the cards are.
    const told = result.answers.map((a) => Math.round(a.y)), now = boxes.map((b) => Math.round(b.y));
    check(`${name}: the answer's result gives where the cards now stand`, told.every((y, i) => Math.abs(y - now[i]) <= 1), `${JSON.stringify(told)} vs ${JSON.stringify(now)}`);
    // Nothing the answer placed sits on anything else.
    const covered = await p.evaluate((ids) => {
      const ed = window.__pairedEditor;
      const mine = ids.map((id) => ed.getShapePageBounds(id));
      return ed.getCurrentPageShapes().filter((s) => !ids.includes(s.id) && s.type !== 'arrow' && !ed.isShapeHidden(s)).flatMap((s) => {
        const b = ed.getShapePageBounds(s);
        return mine.some((m) => Math.min(m.maxX, b.maxX) - Math.max(m.minX, b.minX) > 1 && Math.min(m.maxY, b.maxY) - Math.max(m.minY, b.minY) > 1) ? [s.id.slice(-4)] : [];
      });
    }, ids);
    check(`${name}: no option covers anything`, covered.length === 0, covered.join(' '));
    // Undo takes back only the person's own work: their question goes, the answer stays whole.
    await p.evaluate(() => void window.__pairedEditor.selectNone());
    await p.keyboard.press('ControlOrMeta+z');
    await p.waitForTimeout(400);
    const [left, asked] = await p.evaluate(({ ids, q }) => [ids.filter((id) => window.__pairedEditor.getShape(id)).length, !!window.__pairedEditor.getShape(q)], { ids, q: q.id });
    check(`${name}: one undo takes back the question and leaves the answer whole`, left === ids.length && !asked, `${left} of ${ids.length} options left; question ${asked ? 'still there' : 'gone'}`);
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
