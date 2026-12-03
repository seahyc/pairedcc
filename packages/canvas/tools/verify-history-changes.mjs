// Browser check (item 297): each row of Earlier versions says what changed in that version.
//
// Starts its own dev server of this checkout with an empty board store, at 1440 x 900 and on a
// 390 x 664 phone. The person writes a question with N, an agent answers it with three options,
// the person picks A and writes a note; each step is saved as its own version. Menu → Earlier
// versions must then say, in rows that fit the dialog, that the person wrote the question, that
// the agent answered it with 3 options, that A was picked and the note written; rows can be
// restored before their words arrive, and restoring the version before the pick says so again.
// Each Restore button is named by its row's time and change line, for a screen reader (item 300).
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-history-changes.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-history-changes.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch();
const run = async ({ label, width, height, port }) => {
  const boards = mkdtempSync(join(tmpdir(), 'history-changes-boards-'));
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
      body: JSON.stringify({ requestId: `history-changes-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
    });
    const body = await res.json();
    if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
    return body.result;
  };
  const revisions = async () => (await (await fetch(`${base}/api/canvas/boards/main/revisions`)).json()).revisions ?? [];
  // Each step is its own kept version: wait until the board has been saved past `count`.
  const savedPast = async (count) => {
    for (let i = 0; i < 40; i++) {
      if ((await revisions()).length > count) return;
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error(`no new version after ${count}`);
  };
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const openHistory = async () => {
    await p.locator('button[aria-label*="enu" i]').first().click();
    await p.locator('[role=menuitem]', { hasText: 'Earlier versions' }).first().click();
    await p.locator('.history-list li').first().waitFor();
  };
  const rows = () => p.evaluate(() => {
    const dialog = document.querySelector('.history-dialog').getBoundingClientRect();
    return [...document.querySelectorAll('.history-list li')].map((li) => {
      const change = li.querySelector('.history-change');
      const box = change?.getBoundingClientRect();
      return {
        when: li.querySelector('.history-when')?.textContent ?? '',
        change: change?.textContent?.trim() ?? '',
        inside: !box || (box.left >= dialog.left && box.right <= dialog.right),
        restore: Boolean(li.querySelector('button:not([disabled])')),
      };
    });
  });
  try {
    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
    await savedPast(0);
    const question = 'Which bread should the subscription start with?';
    let kept = (await revisions()).length;
    await p.keyboard.press('n');
    await p.waitForTimeout(200);
    await p.keyboard.press('Enter');
    await p.keyboard.type(question, { delay: 5 });
    await p.keyboard.press('Escape');
    await savedPast(kept);
    await p.waitForTimeout(1500);
    kept = (await revisions()).length;
    const askId = (await command('asks', {})).asks.find((a) => a.question === question).id;
    const answered = await command('answer', { id: askId, alternatives: ['Sourdough: the bestseller.', 'Rye: fewer bakers offer it.', 'A rotating loaf each week.'] });
    await savedPast(kept);
    await p.waitForTimeout(1500);
    kept = (await revisions()).length;
    await p.evaluate((id) => window.paired.select([id]), answered.answers[0].id);
    await p.keyboard.press('p');
    await savedPast(kept);
    await p.waitForTimeout(1500);
    kept = (await revisions()).length;
    const beforePick = (await revisions())[1]?.revision; // newest first: the version just before the pick
    await p.evaluate(() => window.paired.select([]));
    await p.keyboard.press('Escape');
    await p.keyboard.press('n');
    await p.waitForTimeout(200);
    await p.keyboard.press('Enter');
    await p.keyboard.type('Ask the bakers first', { delay: 5 });
    await p.keyboard.press('Escape');
    await savedPast(kept);
    await p.waitForTimeout(1500);

    await openHistory();
    const early = await rows();
    check(`${label}: rows can be restored as soon as the list shows`, early.slice(1).every((r) => r.restore), JSON.stringify(early.map((r) => r.restore)));
    await p.waitForFunction(() => [...document.querySelectorAll('.history-change')].every((e) => e.textContent.trim()), null, { timeout: 15000 }).catch(() => {});
    const seen = await rows();
    await p.screenshot({ path: `${out}/${label}-earlier-versions.png` });
    const texts = seen.map((r) => r.change);
    console.log(`  ${label} rows:\n    ${seen.map((r) => `${r.when} | ${r.change}`).join('\n    ')}`);
    check(`${label}: every row says what changed`, seen.length >= 5 && seen.every((r) => r.change.length > 0), `${seen.filter((r) => r.change).length}/${seen.length}`);
    check(`${label}: the first version is named as the first board`, texts.at(-1) === 'The first board', texts.at(-1));
    check(`${label}: a row says the person wrote the question, and nothing the canvas re-measured`, texts.includes('You wrote “Which bread should the…”'), texts.find((t) => t.startsWith('You wrote “Which')));
    check(`${label}: a row says the agent answered it with 3 options`, texts.some((t) => /^Verifier answered “Which bread.*with 3 options$/.test(t)), '');
    check(`${label}: a row says which option was picked`, texts.some((t) => t.startsWith('Picked “A · Sourdough')), '');
    check(`${label}: the newest row says what was written last`, texts[0] === 'You wrote “Ask the bakers first”', texts[0]);
    check(`${label}: every line stays inside the dialog`, seen.every((r) => r.inside), '');
    // Item 300: each Restore button is heard with its row's time and what changed in it.
    const dialog = p.getByRole('dialog', { name: 'Earlier versions' });
    const names = await dialog.getByRole('button', { name: /^Restore/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent.trim()));
    const expected = seen.slice(1).map((r) => `Restore ${r.when}: ${r.change}`);
    check(`${label}: each Restore button is named by its row's time and change line`, names.length === expected.length && names.every((n, i) => n === expected[i]), JSON.stringify(names.slice(0, 2)));
    const picked = seen.find((r) => r.change.startsWith('Picked “A · Sourdough'));
    check(`${label}: the version where A was picked is found by its name`, Boolean(picked) && (await dialog.getByRole('button', { name: `Restore ${picked.when}: ${picked.change}` }).count()) === 1);

    // Restore the version before the pick; the dialog lists again, still saying what changed.
    const target = await p.locator('.history-list li', { hasText: `Revision ${beforePick} ·` });
    await target.locator('button', { hasText: 'Restore' }).click();
    await p.locator('.history-status.done').waitFor({ timeout: 15000 });
    await p.waitForFunction(() => [...document.querySelectorAll('.history-change')].every((e) => e.textContent.trim()), null, { timeout: 15000 }).catch(() => {});
    const after = await rows();
    await p.screenshot({ path: `${out}/${label}-after-restore.png` });
    const mark = await p.evaluate((id) => window.paired.read().objects.find((o) => o.id === id)?.meta?.mark ?? null, answered.answers[0].id);
    check(`${label}: restoring the version before the pick un-picks A`, mark === null, String(mark));
    check(`${label}: after the restore the newest row says what the restore changed`, after[0]?.change.length > 0 && !after[0].change.includes('No visible change'), after[0]?.change);
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
  } finally {
    await ctx.close();
    child.kill();
    rmSync(boards, { recursive: true, force: true });
  }
};
try {
  await run({ label: '1440', width: 1440, height: 900, port: 5330 });
  await run({ label: 'phone', width: 390, height: 664, port: 5331 });
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
