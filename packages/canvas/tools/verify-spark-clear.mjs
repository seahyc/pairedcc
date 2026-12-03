// Browser check for item 263: the ✦ on an agent's card never sits on its words.
//
// The mark that says a card is the agent's was drawn 10 px from the top and 12 px from the right
// at 16 px, inside the card's text box, so a first line that filled the card ran under it
// ("…costs rose 6% and✦").
//
// Starts its own dev server with a throwaway board store. At 1440 x 900 and on a 390 x 664 phone,
// an agent answers a question the person wrote and creates a note, a quote and a code card whose
// first lines fill the card. For each, it measures the ✦ against the line boxes of the card's
// text (a Range over its text) and checks that they do not meet, and that the ✦ is inside the card.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-spark-clear.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-spark-clear.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.SPARK_CLEAR_PORT ?? 5304), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'spark-clear-boards-'));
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
    await p.evaluate(() => { const ed = window.__pairedEditor; ed.deleteShapes([...ed.getCurrentPageShapeIds()]); ed.setCamera({ x: 0, y: 0, z: 1 }); });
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
    // The person's question, answered: the walk that found it.
    await p.keyboard.press('n');
    await p.waitForTimeout(300);
    await p.keyboard.type('Should we raise prices this year?', { delay: 15 });
    await p.keyboard.press('Escape');
    let ask;
    for (let i = 0; i < 40 && !ask; i++) {
      ask = (await command('asks', { state: 'waiting' })).asks[0];
      if (!ask) await p.waitForTimeout(150);
    }
    const answer = (await command('answer', { id: ask.id, text: 'Raise by about 8%: costs rose 6% and churn is low.' })).answers[0];
    const cards = [['answer', answer.id]];
    const width = name === 'phone' ? 250 : 300;
    for (const [style, text] of [
      ['note', 'Mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm then more words after it'],
      ['quote', 'WWWWWWWW WWWWWWWW WWWWWWWW WWWWWWWW WWWWWWWW WWWWWWWW WWWWWWWW'],
      ['code', 'const total = rows.reduce((sum, row) => sum + row.amount, 0); // and the rest'],
    ]) cards.push([style, (await command('create', { kind: 'note', style, x: 120, y: 900 + cards.length * 220, width, text })).id]);
    for (const [label, id] of cards) {
      await p.evaluate((id) => {
        const ed = window.__pairedEditor, b = ed.getShapePageBounds(id), v = ed.getViewportPageBounds();
        ed.setCamera({ x: -(b.x - Math.min(80, v.w / 4)), y: -(b.y - 150), z: 1 });
      }, id);
      await p.waitForTimeout(400);
      const m = await p.evaluate((id) => {
        const ed = window.__pairedEditor, b = ed.getShapePageBounds(id), c = ed.getContainer().getBoundingClientRect();
        const a = ed.pageToViewport({ x: b.x, y: b.y }), z = ed.pageToViewport({ x: b.maxX, y: b.maxY });
        const card = [c.left + a.x, c.top + a.y, c.left + z.x, c.top + z.y];
        const inCard = (r) => r.left >= card[0] - 1 && r.right <= card[2] + 1 && r.top >= card[1] - 1 && r.bottom <= card[3] + 1;
        const spark = [...document.querySelectorAll('.scratch-spark')].map((el) => el.getBoundingClientRect()).find(inCard);
        const label = document.querySelector(`[data-shape-id="${id}"] .tl-rich-text`) ?? document.querySelector(`[data-shape-id="${id}"]`);
        const range = document.createRange();
        range.selectNodeContents(label);
        const lines = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0).map((r) => [r.left, r.top, r.right, r.bottom].map(Math.round));
        const s = spark && [spark.left, spark.top, spark.right, spark.bottom].map(Math.round);
        const hit = s ? lines.filter((l) => l[0] < s[2] && l[2] > s[0] && l[1] < s[3] && l[3] > s[1]) : [];
        return { card: card.map(Math.round), spark: s, lines: lines.length, hit, inside: Boolean(spark) };
      }, id);
      check(`${name}, ${label}: the ✦ is drawn in the card`, m.inside, JSON.stringify({ card: m.card, spark: m.spark }));
      check(`${name}, ${label}: the ✦ meets none of the card's ${m.lines} line boxes`, m.inside && m.lines > 0 && m.hit.length === 0, JSON.stringify({ spark: m.spark, hit: m.hit }));
      await p.screenshot({ path: `${out}/${name}-${label}.png` });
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
