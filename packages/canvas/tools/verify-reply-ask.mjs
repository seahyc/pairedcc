// Browser check for item 175 (b): `canvas_reply` on an open Ask is refused with a reason that names
// canvas_answer, and changes nothing; a comment still takes a reply, and so does an Ask once answered.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-reply-ask.mjs <screenshot dir>
//
// Needs the dev server on :5183 (`pnpm dev:canvas`; another port through CANVAS_BASE) with an empty board store (PAIRED_BOARDS_DIR
// set to a new folder).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-reply-ask.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const BASE = process.env.CANVAS_BASE ?? 'http://localhost:5183';
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await p.goto(`${BASE}/canvas/`);
await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
await p.waitForTimeout(800);
const sessions = await (await fetch(`${BASE}/api/canvas/sessions`)).json();
const list = sessions.sessions ?? sessions;
const sessionId = list[list.length - 1].id ?? list[list.length - 1].sessionId;
let n = 0;
async function send(op, input) {
  const res = await fetch(`${BASE}/api/canvas/command`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: `reply-ask-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }) });
  return res.json();
}
const objects = () => p.evaluate(() => window.paired.read().objects);
const select = async (ids) => { await p.evaluate((ids) => window.paired.select(ids), ids); await p.waitForTimeout(250); };
const make = (x, y, text) => p.evaluate(([x, y, text]) => window.paired.create({ kind: 'note', x, y, width: 240, text }), [x, y, text]).then((r) => (typeof r === 'string' ? r : r.id));

// The person writes a thought, a question under it (sent with Ctrl/⌘+Enter), and a comment on the thought.
const thought = await make(160, 760, 'Open on Saturdays');
const q = await make(160, 860, 'Is a Saturday worth the staff cost?');
await select([q]);
await p.keyboard.press('ControlOrMeta+Enter');
await p.waitForTimeout(700);
await select([thought]);
await p.keyboard.press('c');
await p.waitForTimeout(300);
await p.keyboard.type('Check footfall first');
await p.keyboard.press('Escape');
await p.waitForTimeout(500);
const feedback = (await send('feedback', { status: 'open' })).result.items;
const ask = feedback.find((i) => i.ask);
const comment = feedback.find((i) => i.kind === 'comment' && !i.ask);
check('the board has an open Ask and a plain comment', !!ask && !!comment, JSON.stringify(feedback.map((i) => ({ kind: i.kind, ask: i.ask, text: i.text }))));

// A reply to the open Ask is refused, says to use canvas_answer, and adds nothing.
const before = (await objects()).length;
const refused = ask ? await send('reply', { id: ask.id, text: 'Probably, if footfall holds.' }) : { ok: true };
check('a reply to the open Ask is refused', refused.ok === false, JSON.stringify(refused).slice(0, 200));
check('the refusal names canvas_answer', /canvas_answer/.test(refused.error ?? ''), refused.error ?? '');
check('nothing was added to the board', (await objects()).length === before, `${before} → ${(await objects()).length}`);
const still = (await send('feedback', { status: 'all' })).result.items.find((i) => i.id === ask?.id);
check('the Ask is still open with no replies', still?.status === 'open' && still?.replies.length === 0, JSON.stringify({ status: still?.status, ask: still?.ask, replies: still?.replies.length }));

// A comment still takes a reply.
const replied = comment ? await send('reply', { id: comment.id, text: 'Footfall data is in the March report.' }) : { ok: false };
check('a reply to a plain comment works', replied.ok === true && !!replied.result?.reply?.id, JSON.stringify(replied).slice(0, 160));

// Answer the Ask; afterwards a follow-up reply to it is allowed.
const answered = ask ? await send('answer', { id: ask.id, text: 'Try one Saturday a month first and compare takings with staff cost.' }) : { ok: false };
check('canvas_answer answers the Ask', answered.ok === true, JSON.stringify(answered).slice(0, 160));
const follow = ask ? await send('reply', { id: ask.id, text: 'The March report has the footfall.' }) : { ok: false };
check('a reply to an answered Ask is allowed', follow.ok === true, JSON.stringify(follow).slice(0, 200));

await select([]);
await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/reply-ask.png` });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
