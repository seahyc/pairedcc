// Browser check for item 303: when the agent asks back, the board says it is the person's turn.
//
// The person writes "Our onboarding loses half the new users in the first week" and sends it with
// ⌘↵; the agent asks back (`answer` with `question: true`). The thought's state line said
// "Claude answered in 1s" and the agent's question offered Ask about this, Pick and Check me. Now
// the line says the agent asked back and to Reply on its question; selecting the question leads
// with Reply (no Pick or Check me), which opens a pink card beside it; what the person writes there
// is sent when they finish, and the line then reads as before.
//
// Starts its own dev server with a throwaway board store. At 1024 x 768 with keys; on a 390 x 664
// phone with taps on the bar.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-ask-back.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-ask-back.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.ASK_BACK_PORT ?? 5345), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'ask-back-boards-'));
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
    ['1024', { viewport: { width: 1024, height: 768 } }],
    ['phone', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }],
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
    const waiting = async (not = []) => {
      for (let i = 0; i < 40; i++) {
        const ask = (await command('asks', { state: 'waiting' })).asks.find((a) => !not.includes(a.id));
        if (ask) return ask;
        await p.waitForTimeout(150);
      }
      return undefined;
    };
    const line = (id) => p.evaluate((id) => {
      const ed = window.__pairedEditor, b = ed.getShapePageBounds(id), a = ed.pageToScreen({ x: b.x, y: b.maxY });
      const el = [...document.querySelectorAll('.ask-status')].find((e) => { const r = e.getBoundingClientRect(); return Math.abs(r.left - a.x) < 40 && r.top >= a.y - 6 && r.top < a.y + 40; });
      return el?.querySelector('.ask-status-text')?.textContent ?? '';
    }, id);
    const bar = () => p.evaluate(() => [...document.querySelectorAll('.selection-bar button')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()));

    // The person writes a thought and sends it as it stands.
    await p.keyboard.press('n');
    await p.waitForTimeout(200);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    await p.keyboard.type('Our onboarding loses half the new users in the first week', { delay: 10 });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    await p.keyboard.press('ControlOrMeta+Enter');
    const thought = await waiting();
    check(`${name}: the thought is sent`, Boolean(thought));
    const back = await command('answer', { id: thought.id, text: 'Which step do they leave at: signing up, the first project, or inviting a teammate?', question: true });
    const q = back.answers[0].id;
    await p.waitForTimeout(800);
    const l1 = await line(thought.id);
    check(`${name}: the thought's line says the agent asked back and how to reply`, /asked you back/.test(l1) && /Reply on its question/.test(l1) && !/answered in/.test(l1), l1);
    await p.evaluate((id) => window.paired.select([id]), q);
    await p.waitForTimeout(400);
    const b1 = await bar();
    check(`${name}: on the agent's question, the bar leads with Reply`, /^✦ Reply/.test(b1[0] ?? ''), JSON.stringify(b1));
    check(`${name}: and offers neither Pick nor Check me`, !b1.some((t) => /^Pick|^Check me/.test(t)), JSON.stringify(b1));
    await p.screenshot({ path: `${out}/${name}-question-selected.png` });

    // Reply: a pink card beside the question, sent when finished.
    if (name === 'phone') await p.locator('.selection-bar button.primary').tap();
    else await p.keyboard.press('ControlOrMeta+Enter');
    await p.waitForTimeout(500);
    await p.keyboard.type('Most leave before the first project', { delay: 10 });
    await p.waitForTimeout(200);
    await p.screenshot({ path: `${out}/${name}-replying.png` });
    await p.keyboard.press('Escape');
    const reply = await waiting([thought.id]);
    check(`${name}: the reply is sent when the person finishes it`, Boolean(reply) && /first project/.test(reply?.question ?? ''), reply?.question ?? 'none');
    const replyCard = reply && (await p.evaluate((id) => window.__pairedEditor.getShape(id)?.meta.targetId, reply.id));
    check(`${name}: the reply points at the agent's question`, replyCard === q, String(replyCard));
    await p.waitForTimeout(300);
    const l2 = await line(thought.id);
    check(`${name}: once replied, the thought's line reads as before`, /answered in/.test(l2) && !/asked you back/.test(l2), l2);
    if (reply) await command('answer', { id: reply.id, text: 'Then the first project is the wall. Try a ready-made sample project they can change, so the first win comes in a minute.' });
    await p.waitForTimeout(800);
    await p.evaluate(() => void window.__pairedEditor.selectNone());
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${name}-answered.png` });
    // An ordinary answer's bar is as it was.
    const ans = (await command('read', {})).objects.find((o) => /sample project/.test(o.text ?? ''));
    await p.evaluate((id) => window.paired.select([id]), ans.id);
    await p.waitForTimeout(400);
    const b2 = await bar();
    check(`${name}: an answer's bar is unchanged (Ask about this, Pick, Check me)`, /^✦ Ask about this/.test(b2[0] ?? '') && b2.some((t) => /^Pick/.test(t)) && b2.some((t) => /^Check me/.test(t)), JSON.stringify(b2));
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
