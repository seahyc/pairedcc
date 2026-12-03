// Browser check for item 289: a question sent again gives the agent its earlier answers and the
// person's marks on them.
//
// The person writes a question, the agent answers with options A, B and C, the person crosses out
// all three (X) and sends the question again (⌘↵). Before, the waiting ask had `history: []`, so
// nothing told the agent what it had offered or that every option was struck out. Now the re-sent
// ask gives the three options in `history`, each `mark: "rejected"`. The person then rewords the
// question; the third sending gives both earlier rounds, after the words they answered. Once the
// third sending is answered, its own answer is not repeated as history.
//
// Starts its own dev server with a throwaway board store, at 1440 x 900.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-reask-history.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-reask-history.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.REASK_HISTORY_PORT ?? 5337), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'reask-history-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});

const OPTIONS = ['Yes: March is quieter and venues are cheaper', 'No: the release lands in March', 'Split it: one day in March, one in May'];
const SECOND = ['Hold it in April, after the release', 'Go remote: two half days online'];
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
  const waiting = async (attempt) => {
    for (let i = 0; i < 40; i++) {
      const ask = (await command('asks', { state: 'waiting' })).asks.find((a) => a.attempt === attempt);
      if (ask) return ask;
      await p.waitForTimeout(150);
    }
    throw new Error(`no waiting ask at attempt ${attempt}`);
  };
  const crossOut = async (ids) => {
    for (const id of ids) {
      await p.evaluate((id) => window.paired.select([id]), id);
      await p.waitForTimeout(200);
      await p.keyboard.press('x');
      await p.waitForTimeout(250);
    }
  };
  const entries = (ask) => ask.history.map((h) => ({ who: h.who, said: h.said, ...(h.mark ? { mark: h.mark } : {}) }));

  await p.keyboard.press('n');
  await p.waitForTimeout(200);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  await p.keyboard.type('Should we move the team offsite to March?', { delay: 10 });
  await p.keyboard.press('Escape');
  const first = await waiting(0);
  check('the first sending has no history', first.history.length === 0, JSON.stringify(first.history));
  const one = await command('answer', { id: first.id, alternatives: OPTIONS });
  await p.waitForTimeout(800);
  await crossOut(one.answers.map((a) => a.id));

  // Sent again with ⌘↵ on the question.
  await p.evaluate((id) => window.paired.select([id]), first.id);
  await p.waitForTimeout(300);
  await p.keyboard.press('ControlOrMeta+Enter');
  const second = await waiting(1);
  const h2 = entries(second);
  console.log('      history:', JSON.stringify(h2));
  check('sent again, the ask gives the three earlier options', h2.length === 3 && OPTIONS.every((o, i) => h2[i]?.said.includes(o)), JSON.stringify(h2));
  check('each earlier option says the person crossed it out', h2.length === 3 && h2.every((h) => h.mark === 'rejected'));
  check('the earlier options are said to be the agent\'s', h2.length === 3 && h2.every((h) => h.who === 'Claude'));
  await p.evaluate(() => void window.__pairedEditor.selectNone());
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/reask-all-crossed-out.png` });

  const two = await command('answer', { id: second.id, alternatives: SECOND });
  await p.waitForTimeout(800);
  await crossOut(two.answers.map((a) => a.id).slice(1));

  // The person rewords the question; a card ending in ? is sent when they finish writing it.
  await p.evaluate((id) => window.paired.select([id]), first.id);
  await p.waitForTimeout(200);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.type('Should we move the team offsite to May?', { delay: 10 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  const third = await waiting(2);
  const h3 = entries(third);
  console.log('      history:', JSON.stringify(h3));
  check('reworded, the ask first says the words the earlier rounds answered', h3[0]?.who === 'Human asked' && h3[0]?.said === 'Should we move the team offsite to March?', JSON.stringify(h3[0]));
  check('then both rounds, oldest first', h3.length === 6 && [...OPTIONS, ...SECOND].every((o, i) => h3[i + 1]?.said.includes(o)), JSON.stringify(h3.map((h) => h.said.slice(0, 20))));
  check('with each mark as the person left it', JSON.stringify(h3.slice(1).map((h) => h.mark ?? null)) === JSON.stringify(['rejected', 'rejected', 'rejected', null, 'rejected']));

  await command('answer', { id: third.id, text: 'May works: the release is out and the venue has room.' });
  await p.waitForTimeout(800);
  const answered = (await command('asks', { state: 'all' })).asks.find((a) => a.id === first.id);
  check('once answered, its own answer is not given as history', answered && answered.history.length === 6 && !answered.history.some((h) => h.said.includes('May works')), JSON.stringify(answered?.history.map((h) => h.said.slice(0, 20))));
  await p.evaluate(() => void window.__pairedEditor.selectNone());
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/reask-reworded.png` });
  check('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
