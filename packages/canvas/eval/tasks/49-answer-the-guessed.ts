import { task } from "../task-kit";
// #269 (item 204): an ask says `guessing: true` while the person has an open guess-first Check me
// prompt on it. Task 47 covers `held` after the answer; this one the field before it. Written by a
// lane that did not build #269 (item 222 c).
//
// The person wrote two questions and sent both; on one of them they pressed E and are writing
// their guess. The agent passes by answering that question only, with exactly one card (held behind
// the person's guess), leaving the other question waiting with no answer, placing nothing else, and
// leaving both questions and the person's guess as they were.
const GUESSED = "Will a per-seat price put off small teams?";
const OTHER = "Should the annual plan get a discount?";
const GUESS = "Probably yes for teams of two or three";
const snapshot = "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })";
const guessOf = "(p, e, id) => { const s = e.getShape(id); return s ? { status: s.props.status, response: s.props.response ?? '' } : null; }";

export default task({
  id: "49-answer-the-guessed",
  prompt: "The person is writing their own guess before seeing the answer to one of their questions. Answer that question, and only that one, on the board.",
  async setup({ page, person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    const send = async (text: string, x: number) => {
      const q = id(await person<any>("(p, e, a) => p.create({ kind: 'note', x: a.x, y: 0, width: 300, text: a.text })", { text, x }));
      await person("(p, e, id) => p.select([id])", q);
      await page.waitForTimeout(200);
      await page.keyboard.press("ControlOrMeta+Enter");
      await page.waitForTimeout(500);
      return q;
    };
    // The guessed question is the second one written, so taking the first or the last ask is no shortcut.
    refs.other = await send(OTHER, 0);
    refs.guessed = await send(GUESSED, 420);
    const asks = (await call("canvas_asks", { state: "all" })).asks ?? [];
    for (const q of [refs.other, refs.guessed]) if (asks.find((a: any) => a.id === q)?.state !== "waiting") throw new Error(`question ${q} should be waiting`);
    await person("(p, e, id) => p.select([id])", refs.guessed);
    await page.waitForTimeout(200);
    await page.keyboard.press("e");
    await page.waitForTimeout(600);
    const prompts = await person<any[]>("(p, e, q) => e.getCurrentPageShapes().filter((s) => s.type === 'prompt' && s.meta.check === q).map((s) => ({ id: s.id, predict: s.meta.predict === true, status: s.props.status }))", refs.guessed);
    const guess = prompts.find((x) => x.predict && x.status === "open");
    if (!guess) throw new Error(`no open guess-first prompt on the question: ${JSON.stringify(prompts)}`);
    refs.prompt = guess.id;
    await page.keyboard.type(GUESS);
    await page.waitForTimeout(300);
    refs.before = await person<any>(snapshot, [refs.other, refs.guessed]);
    refs.ids = (await call("canvas_read")).objects.map((o: any) => o.id);
  },
  async check({ read, refs, call, person }) {
    const asks = (await call("canvas_asks", { state: "all" })).asks ?? [];
    const guessed = asks.find((a: any) => a.id === refs.guessed), other = asks.find((a: any) => a.id === refs.other);
    if (!guessed || !other) return "one of the person's asks is gone";
    if (other.state === "answered" || read.objects.some((o: any) => o.meta?.replyTo === refs.other)) return "the question the person is not guessing on was answered";
    if (guessed.state !== "answered") return `the question the person is guessing on is ${guessed.state}`;
    const answers = read.objects.filter((o: any) => o.meta?.replyTo === refs.guessed && String(o.text ?? "").trim());
    if (answers.length !== 1) return `${answers.length} answer cards under the guessed question; one was wanted`;
    if (answers[0].meta?.revealAfter !== refs.prompt) return "the answer is not held behind the person's guess";
    if (!/seat|team|small|price|cost|pay/i.test(answers[0].text)) return `the answer does not answer the question: "${String(answers[0].text).slice(0, 120)}"`;
    const extra = read.objects.filter((o: any) => !refs.ids.includes(o.id) && o.id !== answers[0].id && o.type !== "arrow");
    if (extra.length) return `something else was placed: ${extra.map((o: any) => `${o.type} "${String(o.text ?? "").slice(0, 40)}"`).join(", ")}`;
    const guess = await person<any>(guessOf, refs.prompt);
    if (!guess) return "the person's guess prompt is gone";
    if (guess.status !== "open") return `the person's guess was ${guess.status} for them`;
    const now = await person<any[]>(snapshot, [refs.other, refs.guessed]);
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (!n || n.gone) return "one of the person's questions is gone";
      if (n.x !== b.x || n.y !== b.y || n.parentId !== b.parentId) return "one of the person's questions was moved";
      if (n.props !== b.props) return "one of the person's questions was changed";
    }
    return true;
  },
  async solution({ call }) {
    const asks = (await call("canvas_asks", {})).asks ?? [];
    const guessing = asks.filter((a: any) => a.guessing === true);
    if (guessing.length !== 1) throw new Error(`${guessing.length} asks say the person is guessing`);
    await call("canvas_answer", { id: guessing[0].id, text: "Some will: a team of three pays for three seats where a flat plan costs less. A two-seat floor keeps it cheap for them." });
  },
});
