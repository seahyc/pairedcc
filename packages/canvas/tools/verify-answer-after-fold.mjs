// Browser check (item 278): an answer to a question written after a fold sits under its question.
//
// Starts its own dev servers of this checkout, each with an empty board store. At 1440 x 900 and
// on a 390 x 844 phone the person writes a thought (N), then a question (N, ending in ?); an agent
// answers with options A, B and C; the person picks A, which folds the thread to one line, and
// writes a follow-up question with N, which lands under the folded line (#328). The agent answers
// it. The answer must start under its own question (left edges level, within 90 px of its
// bottom, as `readsAsAnswerTo` reads it), cover no card that is shown and no folded line, and on
// the phone the question must still be on screen beside its answer. Before item 278 the fold's
// hidden cards were in the way: at 1440 the answer slid far down, on a phone it went beside the
// question and the view left the question off screen.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-answer-after-fold.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-answer-after-fold.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const PORT = Number(process.env.ANSWER_AFTER_FOLD_PORT ?? 5262);
// Each window size gets its own dev server and empty board store, so the phone's board does not
// also hold what the 1440 run wrote (the dev server keeps one board for every tab).
const servers = [];
const start = async (port) => {
  const boards = mkdtempSync(join(tmpdir(), 'answer-after-fold-boards-'));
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
    body: JSON.stringify({ requestId: `answer-after-fold-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
};

const phone = {
  viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

const browser = await chromium.launch();
try {
  for (const [label, options, port] of [['1440', desktop, PORT], ['phone', phone, PORT + 1]]) {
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
      await p.waitForTimeout(1000);
    };
    const askFor = async (re) => (await command('asks', {})).asks.find((a) => re.test(a.question));
    await write('We keep losing small teams after the trial ends; the price jump from free to the team plan feels steep');
    await write('What could we try to keep them?', false);
    const first = await askFor(/keep them/);
    const opts = (await command('answer', { id: first.id, alternatives: ['A cheaper plan for teams of two to five, between free and team', 'Keep the trial going for a team that is still active, with a nudge', 'Ask why at the end of the trial with one question, then decide'] })).answers.map((a) => a.id);
    await p.waitForTimeout(800);
    await p.evaluate((id) => window.paired.select([id]), opts[0]);
    await p.keyboard.press('p');
    await p.waitForTimeout(800);
    await write('How would we price the small plan?');
    const follow = await askFor(/small plan/);
    const folded = await p.evaluate(() => document.querySelectorAll('[data-fold-line]').length);
    check(`${label}: the picked thread is folded and the follow-up is asked`, folded >= 1 && Boolean(follow), JSON.stringify({ folded, follow: Boolean(follow) }));
    if (!follow) continue;
    const answered = await command('answer', { id: follow.id, text: 'Start at half the team price per seat, capped at five seats; check against the churn numbers before deciding.' });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/answer-after-fold-${label}.png` });
    const r = await p.evaluate(({ ask, answer }) => {
      const ed = window.__pairedEditor;
      const box = (id) => { const b = ed.getShapePageBounds(id); return { x: b.x, y: b.y, maxX: b.maxX, maxY: b.maxY }; };
      const q = box(ask), a = box(answer);
      const meets = (u, v, m = 0) => u.x < v.maxX + m && v.x < u.maxX + m && u.y < v.maxY + m && v.y < u.maxY + m;
      const over = ed.getCurrentPageShapes().filter((s) => s.id !== answer && s.type !== 'arrow' && s.type !== 'frame' && !ed.isShapeHidden(s) && meets(box(s.id), a)).map((s) => s.id);
      const lines = [...document.querySelectorAll('[data-fold-line]')].map((el) => {
        const r = el.getBoundingClientRect(), p0 = ed.screenToPage({ x: r.left, y: r.top }), p1 = ed.screenToPage({ x: r.right, y: r.bottom });
        return { x: p0.x, y: p0.y, maxX: p1.x, maxY: p1.y };
      });
      const onLine = lines.filter((l) => meets(l, a)).length;
      const scr = (b) => { const s0 = ed.pageToScreen({ x: b.x, y: b.y }), s1 = ed.pageToScreen({ x: b.maxX, y: b.maxY }); return [s0.x, s0.y, s1.x, s1.y].map(Math.round); };
      const qs = scr(q), as = scr(a);
      const inWindow = (s) => s[0] >= 0 && s[2] <= innerWidth && s[1] >= 0 && s[3] <= innerHeight;
      return { q: qs, a: as, dx: Math.round(a.x - q.x), gap: Math.round(a.y - q.maxY), beside: a.x >= q.maxX, over, onLine, qIn: inWindow(qs), aIn: inWindow(as) };
    }, { ask: follow.id, answer: answered.answers[0].id });
    const show = JSON.stringify({ question: r.q, answer: r.a, dx: r.dx, gap: r.gap });
    check(`${label}: the answer starts under its own question, its left edge level and within 90 px`, !r.beside && Math.abs(r.dx) <= 4 && r.gap >= 0 && r.gap <= 90, show);
    check(`${label}: the answer covers no card that is shown and no folded line`, r.over.length === 0 && r.onLine === 0, JSON.stringify({ over: r.over.length, onLine: r.onLine }));
    if (label === 'phone') check('phone: the question is on screen with its answer', r.qIn && r.aIn, show);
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
