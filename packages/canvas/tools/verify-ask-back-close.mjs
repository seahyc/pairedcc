// Browser check for item 306: answering the person's reply to a question back closes the thought
// it began from.
//
// The person sends a thought with ⌘↵, the agent asks back (`question: true`, which leaves the
// thought's queue row open), the person replies with Reply and the agent answers the reply. The
// reply's row closed, the thought's stayed open: "1 open mark" for good. Now the answer closes
// both, in one undo step; a reply answered with another question back leaves both open.
//
// Starts its own dev server with a throwaway board store, at 1024 x 768.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-ask-back-close.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-ask-back-close.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.ASK_BACK_CLOSE_PORT ?? 5347), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'ask-back-close-boards-'));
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
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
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
  const waiting = async (not = []) => {
    for (let i = 0; i < 40; i++) {
      const ask = (await command('asks', { state: 'waiting' })).asks.find((a) => !not.includes(a.id));
      if (ask) return ask;
      await p.waitForTimeout(150);
    }
    return undefined;
  };
  const chip = () => p.evaluate(() => document.querySelector('.marks-counter')?.textContent ?? '');
  const openIds = async () => (await command('feedback', { status: 'open' })).items.map((i) => i.id);
  const reply = async (to, text) => {
    await p.evaluate((id) => window.paired.select([id]), to);
    await p.waitForTimeout(300);
    await p.keyboard.press('ControlOrMeta+Enter');
    await p.waitForTimeout(500);
    await p.keyboard.type(text, { delay: 10 });
    await p.keyboard.press('Escape');
  };
  const send = async (text) => {
    await p.evaluate(() => void window.__pairedEditor.selectNone());
    await p.keyboard.press('n');
    await p.waitForTimeout(200);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    await p.keyboard.type(text, { delay: 10 });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    await p.keyboard.press('ControlOrMeta+Enter');
  };

  // 1. Thought, question back, reply, answer.
  await send('Our onboarding loses half the new users in the first week');
  const thought = await waiting();
  const back = (await command('answer', { id: thought.id, text: 'Which step do they leave at: signing up, the first project, or inviting a teammate?', question: true })).answers[0].id;
  await p.waitForTimeout(500);
  check('after the question back, the thought is open in the queue', (await openIds()).includes(thought.id), await chip());
  await reply(back, 'Most leave before the first project');
  const r = await waiting([thought.id]);
  const last = (await command('answer', { id: r.id, text: 'Then the first project is the wall. Try a ready-made sample project they can change, so the first win comes in a minute.' })).answers[0].id;
  await p.waitForTimeout(600);
  const open1 = await openIds();
  check('once the reply is answered, the thought is no longer open', !open1.includes(thought.id), JSON.stringify(open1));
  check('and the reply is not open either', !open1.includes(r.id), JSON.stringify(open1));
  const shown = await chip();
  check('the header shows no open marks', !/[1-9]\d* open mark/.test(shown), shown || '(no count shown)');
  await p.evaluate(() => void window.__pairedEditor.selectNone());
  await p.screenshot({ path: `${out}/1-reply-answered.png` });
  // Undo takes back only the person's own reply: the answer stays and nothing reopens.
  await p.keyboard.press('ControlOrMeta+z');
  await p.waitForTimeout(500);
  const open2 = await openIds();
  const [answerLeft, replyLeft] = await p.evaluate((ids) => ids.map((id) => !!window.__pairedEditor.getShape(id)), [last, r.id]);
  check('one undo takes back the reply and leaves the answer', answerLeft && !replyLeft, JSON.stringify({ answerLeft, replyLeft }));
  check('the answered thought stays closed', !open2.includes(thought.id), JSON.stringify(open2));
  await p.keyboard.press('ControlOrMeta+Shift+z');
  await p.waitForTimeout(500);
  const open2b = await openIds();
  check('redo brings the reply back, still answered', (await p.evaluate((id) => !!window.__pairedEditor.getShape(id), r.id)) && !open2b.includes(thought.id) && !open2b.includes(r.id), JSON.stringify(open2b));

  // 2. A reply answered with another question back leaves both open.
  await send('Our trial users rarely invite a teammate');
  const t2 = await waiting([thought.id, r.id]);
  const b2 = (await command('answer', { id: t2.id, text: 'Do they see the invite button before day three?', question: true })).answers[0].id;
  await reply(b2, 'Not sure, it is in settings');
  const r2 = await waiting([thought.id, r.id, t2.id]);
  await command('answer', { id: r2.id, text: 'Where in settings: the first screen or a sub-page?', question: true });
  await p.waitForTimeout(600);
  const open3 = await openIds();
  check('a reply answered with another question back leaves the thought and the reply open', open3.includes(t2.id) && open3.includes(r2.id), JSON.stringify(open3));
  await p.evaluate(() => void window.__pairedEditor.selectNone());
  await p.screenshot({ path: `${out}/2-asked-back-again.png` });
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
