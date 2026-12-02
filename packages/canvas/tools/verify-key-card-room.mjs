// Browser check for item 260: N then Enter under a thought near the view's bottom goes under it.
//
// On a fresh first board at 1440 x 900 the person double-clicks low on the board (792, 630),
// writes a thought, presses Esc, then N and writes a question. The question went left of the
// thought, level with it, because the room kept under a keyboard card (item 212) had to fit in
// view as well as the card. It must now go under the thought, and the question and its state line
// must end up in the window.
//
// Starts its own dev server with a throwaway board store.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-key-card-room.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-key-card-room.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.KEY_CARD_ROOM_PORT ?? 5255), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'key-card-room-boards-'));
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
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${ORIGIN}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  const thought = 'Our team plan is too expensive for small teams';
  const question = 'What would a fair price for three people be?';
  await p.mouse.dblclick(792, 630);
  await p.waitForTimeout(300);
  await p.keyboard.type(thought, { delay: 5 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  await p.keyboard.press('n');
  await p.waitForTimeout(300);
  await p.keyboard.type(question, { delay: 5 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(1500);
  const m = await p.evaluate(({ thought, question }) => {
    const ed = window.__pairedEditor;
    const text = (s) => (s.props.richText?.content ?? []).flatMap((n) => n.content ?? []).map((t) => t.text ?? '').join('');
    const find = (words) => ed.getCurrentPageShapes().find((s) => s.type === 'card' && text(s) === words);
    const screen = (s) => {
      const b = ed.getShapePageBounds(s), a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
      return { page: [b.x, b.y, b.maxX, b.maxY].map(Math.round), screen: [a.x, a.y, z.x, z.y].map(Math.round) };
    };
    const t = find(thought), q = find(question);
    // The board holds one ask, the question's.
    const line = q && document.querySelector('.ask-status');
    const lr = line?.getBoundingClientRect();
    return {
      thought: t && screen(t), question: q && screen(q),
      line: lr ? [lr.left, lr.top, lr.right, lr.bottom].map(Math.round) : null,
      win: [innerWidth, innerHeight],
    };
  }, { thought, question });
  await p.screenshot({ path: `${out}/key-card-room-1440.png` });
  check('both cards were written', Boolean(m.thought && m.question), JSON.stringify(m));
  if (m.thought && m.question) {
    const [tx, , , tBottom] = m.thought.page, [qx, qy] = m.question.page;
    check('the question goes under the thought, in its column', qx === tx && qy >= tBottom, `thought ${JSON.stringify(m.thought.page)}, question ${JSON.stringify(m.question.page)}`);
    const [l, t, r, b] = m.question.screen;
    check('the question is wholly in the window', l >= 0 && t >= 0 && r <= m.win[0] && b <= m.win[1], JSON.stringify(m.question.screen));
  }
  check("its state line is shown, in the window", Boolean(m.line) && m.line[3] <= m.win[1] && m.line[1] >= 0, JSON.stringify(m.line));
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
