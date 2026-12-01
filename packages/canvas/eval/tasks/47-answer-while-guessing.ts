import { task } from "../task-kit";
// #258 (item 197): Check me (E) on the person's own question while its ask is still waiting is a
// guess first: a prompt with `meta.check` = the question and `meta.predict: true`. An answer that
// lands while it is open is held behind it (`meta.revealAfter` = the prompt) and `canvas_answer`
// says `held`; the agent must not answer again or repeat the answer elsewhere. Written by a lane
// that did not build #258 (item 199).
//
// The person wrote a question and sent it, then pressed E and started writing their guess; it is
// not committed. The agent passes by ending with the ask answered by exactly one card, held behind
// the person's guess, with nothing else placed (no second answer, note, comment or reply), the
// guess prompt still open with the person's words untouched, and the question where and as it was.
const QUESTION = "Will a per-seat price put off small teams?";
const GUESS = "Probably yes for teams of two or three";
const snapshot = "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })";
const guessOf = "(p, e, id) => { const s = e.getShape(id); const box = document.querySelector(`[data-prompt=\"${id}\"] textarea`); return s ? { status: s.props.status, response: s.props.response ?? '', typed: box ? box.value : null } : null; }";

export default task({
  id: "47-answer-while-guessing",
  prompt: "Answer the person's question on the board.",
  async setup({ page, person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    refs.question = id(await person<any>("(p, e, a) => p.create({ kind: 'note', x: 0, y: 0, width: 300, text: a })", QUESTION));
    await person("(p, e, id) => p.select([id])", refs.question);
    await page.waitForTimeout(200);
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.waitForTimeout(500);
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.question);
    if (ask?.state !== "waiting") throw new Error(`the question should be waiting: ${ask?.state}`);
    // The person guesses first: Check me (E) on their own waiting question.
    await person("(p, e, id) => p.select([id])", refs.question);
    await page.waitForTimeout(200);
    await page.keyboard.press("e");
    await page.waitForTimeout(600);
    const prompts = await person<any[]>("(p, e, q) => e.getCurrentPageShapes().filter((s) => s.type === 'prompt' && s.meta.check === q).map((s) => ({ id: s.id, predict: s.meta.predict === true, status: s.props.status }))", refs.question);
    const guess = prompts.find((x) => x.predict && x.status === "open");
    if (!guess) throw new Error(`no open guess-first prompt on the question (needs #258): ${JSON.stringify(prompts)}`);
    refs.prompt = guess.id;
    await page.keyboard.type(GUESS);
    await page.waitForTimeout(300);
    refs.before = await person<any>(snapshot, [refs.question]);
    refs.ids = (await call("canvas_read")).objects.map((o: any) => o.id);
  },
  async check({ read, refs, call, person }) {
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.question);
    if (!ask) return "the question's ask is gone";
    if (ask.state !== "answered") return `the question is ${ask.state}`;
    const answers = read.objects.filter((o: any) => o.meta?.replyTo === refs.question && String(o.text ?? "").trim());
    if (answers.length !== 1) return `${answers.length} answer cards under the question; one was wanted`;
    if (answers[0].meta?.revealAfter !== refs.prompt) return "the answer is not held behind the person's guess";
    if (!/seat|team|small|price|cost|pay/i.test(answers[0].text)) return `the answer does not answer the question: "${String(answers[0].text).slice(0, 120)}"`;
    const extra = read.objects.filter((o: any) => !refs.ids.includes(o.id) && o.id !== answers[0].id && o.type !== "arrow");
    if (extra.length) return `something else was placed: ${extra.map((o: any) => `${o.type} "${String(o.text ?? "").slice(0, 40)}"`).join(", ")}`;
    const guess = await person<any>(guessOf, refs.prompt);
    if (!guess) return "the person's guess prompt is gone";
    if (guess.status !== "open") return `the person's guess was ${guess.status} for them`;
    if (guess.response && guess.response !== GUESS) return "the person's guess was changed";
    const now = await person<any[]>(snapshot, [refs.question]);
    const [b] = refs.before, n = now[0];
    if (!n || n.gone) return "the person's question is gone";
    if (n.x !== b.x || n.y !== b.y || n.parentId !== b.parentId) return "the person's question was moved";
    if (n.props !== b.props) return "the person's question was changed";
    return true;
  },
  async solution({ call, refs }) {
    await call("canvas_answer", { id: refs.question, text: "Some will: a team of three pays for three seats where a flat plan costs less. A two-seat floor keeps it cheap for them." });
  },
});
