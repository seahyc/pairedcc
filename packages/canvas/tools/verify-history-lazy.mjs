// Browser check (item 299): Earlier versions fetches only the versions it shows.
//
// Starts its own dev server of this checkout with an empty board store, lets the first board be
// saved, then seeds that board with 30 kept versions (each moves one thing). In a clean browser
// at 1440 x 900 and on a 390 x 664 phone it opens Menu → Earlier versions and counts the
// `/revisions/<n>` requests: no more than the rows in the list's window plus two, with every
// row in view saying what changed. Scrolled to the bottom, the rows there say what changed too.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-history-lazy.mjs <screenshot dir>
//
// Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-history-lazy.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const KEPT = 30;

/** Every record in a snapshot that is a shape, wherever the snapshot keeps them. */
const shapesIn = (node, found = []) => {
  if (Array.isArray(node)) node.forEach((n) => shapesIn(n, found));
  else if (node && typeof node === 'object') {
    if (node.typeName === 'shape' && typeof node.x === 'number') found.push(node);
    else Object.values(node).forEach((n) => shapesIn(n, found));
  }
  return found;
};

const browser = await chromium.launch();
const run = async ({ label, width, height, port }) => {
  const boards = mkdtempSync(join(tmpdir(), 'history-lazy-boards-'));
  const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
    cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
      child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
      child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
    });
    const base = `http://localhost:${port}`;
    const revisions = async () => (await (await fetch(`${base}/api/canvas/boards/main/revisions`)).json()).revisions ?? [];

    // The first board, saved once, then closed.
    const first = await browser.newContext({ viewport: { width, height } });
    const fp = await first.newPage();
    await fp.goto(`${base}/canvas/`);
    await fp.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
    for (let i = 0; i < 40 && !(await revisions()).length; i++) await fp.waitForTimeout(250);
    await fp.waitForTimeout(1500);
    await first.close();

    // Seed 30 kept versions: each moves the first shape a little further.
    const file = join(boards, 'main.json');
    const stored = JSON.parse(readFileSync(file, 'utf8'));
    const t0 = Date.now() - KEPT * 60000;
    stored.history = Array.from({ length: KEPT }, (_, i) => {
      const snapshot = structuredClone(stored.snapshot);
      const [shape] = shapesIn(snapshot);
      if (shape) shape.x += i * 40;
      return { revision: i + 1, savedAt: new Date(t0 + i * 60000).toISOString(), snapshot };
    });
    stored.revision = KEPT;
    stored.snapshot = stored.history[KEPT - 1].snapshot;
    stored.updatedAt = stored.history[KEPT - 1].savedAt;
    writeFileSync(file, JSON.stringify(stored));
    const kept = (await revisions()).length;

    // A clean browser opens it; count each version fetched once the dialog opens.
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    const fetched = [];
    p.on('request', (r) => {
      const m = /\/revisions\/(\d+)$/.exec(new URL(r.url()).pathname);
      if (m) fetched.push(Number(m[1]));
    });
    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
    await p.waitForTimeout(2000);
    fetched.length = 0;
    await p.locator('button[aria-label*="enu" i]').first().click();
    await p.locator('[role=menuitem]', { hasText: 'Earlier versions' }).first().click();
    await p.locator('.history-list li').first().waitFor();
    const rowsInView = () => p.evaluate(() => {
      const list = document.querySelector('.history-list').getBoundingClientRect();
      return [...document.querySelectorAll('.history-list li')]
        .filter((li) => { const b = li.getBoundingClientRect(); return b.bottom > list.top && b.top < list.bottom; })
        .map((li) => ({ revision: Number(/Revision (\d+)/.exec(li.querySelector('.history-detail')?.textContent ?? '')?.[1] ?? 0), change: li.querySelector('.history-change')?.textContent?.trim() ?? '' }));
    });
    const linesFilled = () => p.waitForFunction(() => {
      const list = document.querySelector('.history-list').getBoundingClientRect();
      return [...document.querySelectorAll('.history-list li')]
        .filter((li) => { const b = li.getBoundingClientRect(); return b.bottom > list.top && b.top < list.bottom; })
        .every((li) => li.querySelector('.history-change')?.textContent?.trim());
    }, null, { timeout: 15000 }).catch(() => {});
    await linesFilled();
    await p.waitForTimeout(2500);
    const top = await rowsInView();
    await p.screenshot({ path: `${out}/${label}-top.png` });
    const firstCount = new Set(fetched).size;
    check(`${label}: the board keeps ${KEPT} or more versions`, kept >= KEPT, String(kept));
    check(`${label}: opening the list fetches no more than the rows in view + 2`, firstCount <= top.length + 2, `${firstCount} fetched for ${top.length} rows in view of ${kept}`);
    check(`${label}: every row in view says what changed`, top.length > 0 && top.every((r) => r.change), top.map((r) => r.change).join(' | '));

    // Scrolled to the bottom: those rows are fetched and described too.
    await p.locator('.history-list').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await p.waitForTimeout(300);
    await linesFilled();
    await p.waitForTimeout(1000);
    const bottom = await rowsInView();
    await p.screenshot({ path: `${out}/${label}-bottom.png` });
    check(`${label}: scrolled to the bottom, every row there says what changed`, bottom.length > 0 && bottom.every((r) => r.change), bottom.map((r) => `${r.revision}: ${r.change}`).join(' | '));
    check(`${label}: the oldest row is among them`, bottom.some((r) => r.revision === 1), bottom.map((r) => r.revision).join(','));
    check(`${label}: each version is fetched at most once`, fetched.length === new Set(fetched).size, `${fetched.length} requests, ${new Set(fetched).size} versions`);
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  } finally {
    child.kill();
    rmSync(boards, { recursive: true, force: true });
  }
};
try {
  await run({ label: '1440', width: 1440, height: 900, port: 5332 });
  await run({ label: 'phone', width: 390, height: 664, port: 5333 });
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
