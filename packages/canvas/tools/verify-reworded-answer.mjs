// Browser check for item 251: an answer to a question the person has since reworded says so.
//
// Rewording an answered question sends it again, as designed, but the earlier answer stayed under
// the new words with nothing to say it answered the old ones, so both answers read as answers to
// the new question, and agents were not told either.
//
// Starts its own dev server with a throwaway board store. At 1440 x 900 and on a 390 x 664 phone,
// the person writes a question with N and finishes it, an agent answers over the command API, the
// person rewords the question on the board (double-click, retype, Esc) and the agent answers again.
// It checks that the earlier answer carries the stale flag quoting the words it answered, that
// read, get and overview report `answeredEarlier` on it and on nothing else, that the new answer is
// not flagged, that rewording back to the first words moves the flag to the second answer, and that
// the flag survives a reload.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-reworded-answer.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-reworded-answer.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.REWORDED_PORT ?? 5291), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'reworded-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});

const FIRST = 'Should we raise prices this year?';
const SECOND = 'Should we raise prices next year instead?';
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
    const open = async () => {
      await p.goto(`${ORIGIN}/canvas/`);
      await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
      await p.waitForTimeout(1200);
    };
    await open();
    // Each viewport starts from an empty board of its own.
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
    const waitingAsk = async () => {
      for (let i = 0; i < 40; i++) {
        const asks = (await command('asks', { state: 'waiting' })).asks;
        if (asks.length) return asks[0];
        await p.waitForTimeout(150);
      }
      throw new Error('no waiting ask');
    };
    // The person writes the question with N and finishes it with Esc: a question is sent by itself.
    await p.keyboard.press('n');
    await p.waitForTimeout(300);
    await p.keyboard.type(FIRST, { delay: 15 });
    await p.keyboard.press('Escape');
    const ask1 = await waitingAsk();
    const first = (await command('answer', { id: ask1.id, text: 'Yes, by about 8%, since costs rose 6%.' })).answers[0];
    await p.waitForTimeout(600);
    const flagOn = (id) => p.evaluate((id) => {
      const el = document.querySelector(`.stale-flag[data-shape-id="${id}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: el.textContent, label: el.getAttribute('aria-label'), box: [r.left, r.top, r.right, r.bottom].map(Math.round), win: [innerWidth, innerHeight] };
    }, id);
    const meta1 = await p.evaluate((id) => window.__pairedEditor.getShape(id)?.meta.answered, first.id);
    check(`${name}: the answer records the question's words it answered`, meta1 === FIRST, JSON.stringify(meta1));
    check(`${name}: an answer to the question as it stands is not flagged`, (await flagOn(first.id)) === null);
    await p.screenshot({ path: `${out}/${name}-1-answered.png` });

    // The person rewords the question on the board: double-click it, retype, Esc.
    const reword = async (text) => {
      const at = await p.evaluate((id) => {
        const ed = window.__pairedEditor, b = ed.getShapePageBounds(id);
        const pt = ed.pageToViewport({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
        const c = ed.getContainer().getBoundingClientRect();
        return { x: c.left + pt.x, y: c.top + pt.y };
      }, ask1.id);
      await p.mouse.dblclick(at.x, at.y);
      await p.waitForTimeout(400);
      await p.keyboard.press('ControlOrMeta+a');
      await p.keyboard.type(text, { delay: 15 });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(800);
    };
    await reword(SECOND);
    const askText = await p.evaluate((id) => window.paired.read().objects.find((o) => o.id === id)?.text, ask1.id);
    check(`${name}: the question now says the new words`, String(askText).includes('next year instead'), JSON.stringify(askText));
    let f = await flagOn(first.id);
    check(`${name}: reworded, the earlier answer is flagged with the question it answered`, Boolean(f) && f.label.includes(`answered the earlier question “${FIRST}”`), JSON.stringify(f));
    const read1 = (await command('read', {})).objects;
    const flagged = read1.filter((o) => o.answeredEarlier !== undefined).map((o) => [o.id, o.answeredEarlier]);
    check(`${name}: read reports answeredEarlier on the earlier answer, and on nothing else`, JSON.stringify(flagged) === JSON.stringify([[first.id, FIRST]]), JSON.stringify(flagged));
    const got = await command('get', { id: first.id });
    check(`${name}: get reports it too`, got.answeredEarlier === FIRST, JSON.stringify(got.answeredEarlier));
    const ov = (await command('overview', {})).objects.filter((o) => o.answeredEarlier !== undefined).map((o) => o.id);
    check(`${name}: overview reports it too`, JSON.stringify(ov) === JSON.stringify([first.id]), JSON.stringify(ov));
    await p.screenshot({ path: `${out}/${name}-2-reworded.png` });

    // Asked again; the agent answers the question as it stands.
    const ask2 = await waitingAsk();
    check(`${name}: the reworded question is asked again`, ask2.id === ask1.id && ask2.question === SECOND, JSON.stringify({ id: ask2.id, q: ask2.question }));
    const second = (await command('answer', { id: ask2.id, text: 'Next year is safer: contracts renew in January.' })).answers[0];
    await p.waitForTimeout(600);
    check(`${name}: the new answer is not flagged, the earlier one still is`, (await flagOn(second.id)) === null && Boolean(await flagOn(first.id)));
    // Selected, the whole reason shows inside the window.
    await p.evaluate((id) => window.paired.select([id]), first.id);
    await p.waitForTimeout(400);
    f = await flagOn(first.id);
    const inWindow = f && f.box[0] >= 0 && f.box[1] >= 0 && f.box[2] <= f.win[0] && f.box[3] <= f.win[1];
    check(`${name}: selected, the earlier answer's whole reason is inside the window`, Boolean(f) && f.text.includes(FIRST) && inWindow, JSON.stringify(f && { box: f.box, win: f.win }));
    await p.screenshot({ path: `${out}/${name}-3-second-answer-selected.png` });
    await p.evaluate(() => window.paired.select([]));

    // Reworded back to the first words: the first answer fits again, the second does not.
    await reword(FIRST);
    check(`${name}: reworded back, the flag moves to the answer of the other words`, (await flagOn(first.id)) === null && Boolean((await flagOn(second.id))?.label.includes(SECOND)), JSON.stringify(await flagOn(second.id)));

    // Saved with the board: after a reload the flag is still there.
    await p.waitForFunction(() => /Saved/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(1500);
    await open();
    check(`${name}: after a reload, the answer of the other words is still flagged`, Boolean(await flagOn(second.id)) && (await flagOn(first.id)) === null);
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
