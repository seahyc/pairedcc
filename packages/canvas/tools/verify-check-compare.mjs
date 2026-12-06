// Browser check (item 286): after Check me on a settled thought, the thought is in the window to compare.
//
// Starts its own dev server of this checkout with an empty board store. The person writes two
// thoughts, asks about the first with Ctrl+Enter, the agent answers with a long card, and the
// person settles the first thought (S), presses Check me (E), writes what they remember and
// commits with Ctrl+Enter. The prompt says to compare with the uncovered thought, so the thought
// must be wholly in the window (below the top bar, above the bottom controls), with the prompt in
// view too. Run on a 390 x 664 phone and at 1024 x 768.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-check-compare.mjs <screenshot dir>
//
// Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-check-compare.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch();
const run = async ({ label, width, height, port }) => {
  const boards = mkdtempSync(join(tmpdir(), 'check-compare-boards-'));
  const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
    cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
    child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
    child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
  });
  const base = `http://localhost:${port}`;
  let n = 0;
  const command = async (op, input) => {
    const sessions = await (await fetch(`${base}/api/canvas/sessions`)).json();
    const list = sessions.sessions ?? sessions;
    const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
    const res = await fetch(`${base}/api/canvas/command`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: `check-compare-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
    });
    const body = await res.json();
    if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
    return body.result;
  };
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const write = async (text) => {
    await p.keyboard.press('n');
    await p.waitForTimeout(200);
    await p.keyboard.press('Enter');
    await p.keyboard.type(text, { delay: 3 });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(700);
  };
  try {
    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    await write('Customers say the loaves go stale by day three.');
    await write('Delivery is on Mondays only.');
    const thought = await p.evaluate(() => window.paired.read().objects.find((o) => o.text?.startsWith('Customers')).id);
    await p.evaluate((id) => window.paired.select([id]), thought);
    await p.waitForTimeout(300);
    await p.keyboard.press('ControlOrMeta+Enter');
    await p.waitForTimeout(1200);
    const ask = (await command('asks', {})).asks.at(-1);
    await command('answer', { id: ask.id, text: 'Sourdough keeps longer than tin loaves because its acidity slows mould and staling. If Monday is the only delivery, a dense rye or a sourdough would still be good on Thursday; a soft white loaf would not. Worth testing a two-delivery week before changing the recipe.' });
    await p.waitForTimeout(1500);
    await p.evaluate((id) => window.paired.select([id]), thought);
    await p.waitForTimeout(200);
    await p.keyboard.press('s');
    await p.waitForTimeout(500);
    await p.keyboard.press('e');
    await p.waitForTimeout(800);
    check(`${label}: Check me opens on the settled thought`, await p.evaluate(() => Boolean(document.querySelector('[data-prompt] textarea'))));
    await p.keyboard.type('Sour bread keeps longer', { delay: 3 });
    await p.keyboard.press('ControlOrMeta+Enter');
    await p.waitForTimeout(1200);
    const seen = await p.evaluate((id) => {
      const e = window.__pairedEditor, b = e.getShapePageBounds(id), a = e.pageToViewport({ x: b.x, y: b.y }), z = e.pageToViewport({ x: b.maxX, y: b.maxY });
      const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
      const said = document.querySelector('[data-prompt]')?.getBoundingClientRect();
      return { thought: [a.x, a.y, z.x, z.y].map(Math.round), prompt: said && [said.left, said.top, said.right, said.bottom].map(Math.round), bar: Math.round(top), w: innerWidth, h: innerHeight, words: document.querySelector('[data-prompt]')?.textContent ?? '' };
    }, thought);
    await p.screenshot({ path: `${out}/${label}-after-commit.png` });
    check(`${label}: the prompt says to compare with the uncovered thought`, /compare/.test(seen.words), seen.words.slice(-80));
    const [l, t, r, b] = seen.thought;
    check(`${label}: the settled thought is wholly in the window to compare`, l >= 0 && r <= seen.w && t >= seen.bar && b <= seen.h - 56, JSON.stringify(seen.thought) + ` window ${seen.w}x${seen.h}, top bar ${seen.bar}`);
    check(`${label}: what the person wrote is in view too`, Boolean(seen.prompt) && seen.prompt[1] < seen.h - 56 && seen.prompt[3] > seen.bar, JSON.stringify(seen.prompt));
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
  } finally {
    await ctx.close();
    child.kill();
    rmSync(boards, { recursive: true, force: true });
  }
};
try {
  await run({ label: 'phone', width: 390, height: 664, port: 5286 });
  await run({ label: '1024', width: 1024, height: 768, port: 5287 });
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
