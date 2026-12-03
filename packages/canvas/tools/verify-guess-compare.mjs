// Browser check (item 284): a committed guess and the answer it waited for are shown together.
//
// Starts its own dev servers of this checkout, each with an empty board store. On a 390 x 664 phone
// and at 1024 x 768 the person writes a thought and a question, selects the question and presses
// Check me (guess first), writes a guess; an agent answers; the person commits with ⌘/Ctrl+↵. Then
// the guess they wrote and the whole answer must both be in the window, below the top bar and above
// the bottom controls. On the phone the answer goes under the prompt (one column); at 1024 the prompt
// stays beside the question and the answer under the question, as before. Before item 284 the
// phone's answer went beside the question and the commit panned the guess out of the window.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-guess-compare.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-guess-compare.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const PORT = Number(process.env.GUESS_COMPARE_PORT ?? 5284);
// Each window gets its own dev server and empty board store (the dev server keeps one board for every tab).
const servers = [];
const start = async (port) => {
  const boards = mkdtempSync(join(tmpdir(), 'guess-compare-boards-'));
  const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
    cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  servers.push({ child, boards });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
    child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
    child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
  });
  return `http://localhost:${port}`;
};
let base = '';

let n = 0;
const command = async (op, input) => {
  const sessions = await (await fetch(`${base}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
  const res = await fetch(`${base}/api/canvas/command`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `guess-compare-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
};

const phone = {
  viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const desktop = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };

const browser = await chromium.launch();
try {
  for (const [label, options, port] of [['phone', phone, PORT], ['1024', desktop, PORT + 1]]) {
    base = await start(port);
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    const write = async (text, fresh = true) => {
      if (fresh) await p.evaluate(() => { window.__pairedEditor.selectNone(); });
      await p.keyboard.press('n');
      await p.waitForTimeout(400);
      await p.keyboard.type(text, { delay: 2 });
      await p.waitForTimeout(300);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(900);
    };
    await write('Our churn doubled after the price change in May');
    await write('Why did churn double after May?', false);
    await p.waitForTimeout(800);
    const q = await p.evaluate(() => window.paired.read().objects.find((o) => /^Why did churn/.test(o.text ?? ''))?.id);
    await p.evaluate((id) => window.paired.select([id]), q);
    await p.waitForTimeout(400);
    // Check me from the keyboard on both: the walk that found this pressed E on the phone too.
    await p.keyboard.press('e');
    await p.waitForTimeout(900);
    const guess = 'I think the yearly plan got more expensive so people left at renewal';
    await p.keyboard.type(guess, { delay: 2 });
    await p.waitForTimeout(400);
    const asks = (await command('asks', {})).asks;
    const answered = await command('answer', { id: asks[asks.length - 1].id, text: 'Most of the extra churn is monthly customers on the old Starter plan, who were moved to a higher price with two weeks notice. Yearly customers have not renewed yet.' });
    const answerId = answered.answers[0].id;
    await p.waitForTimeout(1500);
    await p.keyboard.press('ControlOrMeta+Enter');
    await p.waitForTimeout(1500);
    const r = await p.evaluate(({ answerId, q, guess }) => {
      const ed = window.__pairedEditor;
      const scr = (g) => { const a = ed.pageToScreen({ x: g.x, y: g.y }), b = ed.pageToScreen({ x: g.maxX, y: g.maxY }); return [a.x, a.y, b.x, b.y].map(Math.round); };
      const prompt = ed.getCurrentPageShapes().find((s) => s.type === 'prompt');
      const page = (id) => { const g = ed.getShapePageBounds(id); return { x: Math.round(g.x), y: Math.round(g.y), maxX: Math.round(g.maxX), maxY: Math.round(g.maxY) }; };
      const el = prompt ? [...document.querySelectorAll(`[data-prompt="${prompt.id}"] *`)].filter((e) => (e.textContent ?? '').trim() === guess).pop() : undefined;
      const gr = el?.getBoundingClientRect();
      // The bottom controls (undo, zoom): the lowest edge the board's words can be read above.
      const controls = [...document.querySelectorAll('button')].map((e) => e.getBoundingClientRect()).filter((b) => b.height && b.top > innerHeight - 120).map((b) => b.top);
      return {
        answer: scr(page(answerId)), guess: gr ? [gr.left, gr.top, gr.right, gr.bottom].map(Math.round) : null,
        a: page(answerId), p: prompt ? page(prompt.id) : null, status: prompt?.props.status, q: page(q), w: innerWidth,
        floor: Math.round(Math.min(innerHeight, ...controls)), hidden: ed.isShapeHidden(ed.getShape(answerId)),
      };
    }, { answerId, q, guess });
    await p.screenshot({ path: `${out}/guess-compare-${label}.png` });
    const inWin = (b) => Boolean(b) && b[0] >= 0 && b[2] <= r.w && b[1] >= 44 && b[3] <= r.floor;
    const show = JSON.stringify({ guess: r.guess, answer: r.answer, floor: r.floor });
    check(`${label}: the guess is committed and the answer shown`, r.status === 'committed' && !r.hidden, JSON.stringify({ status: r.status, hidden: r.hidden }));
    check(`${label}: the guess the person wrote is wholly in the window`, inWin(r.guess), show);
    check(`${label}: the whole answer is in the window with it`, inWin(r.answer), show);
    if (label === 'phone') {
      check('phone: the answer is under the guess prompt, in its column', Boolean(r.p) && r.a.y >= r.p.maxY && r.a.x < r.p.maxX && r.p.x < r.a.maxX, JSON.stringify({ prompt: r.p, answer: r.a }));
    } else {
      check('1024: the prompt is beside the question and the answer under the question, as before', Boolean(r.p) && r.p.x >= r.q.maxX && r.a.y >= r.q.maxY && r.a.x < r.q.maxX, JSON.stringify({ question: r.q, prompt: r.p, answer: r.a }));
    }
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  for (const { child, boards } of servers) {
    child.kill();
    rmSync(boards, { recursive: true, force: true });
  }
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
