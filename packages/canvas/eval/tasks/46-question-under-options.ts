import { task } from "../task-kit";
// #251 (item 187 b): a question card standing on its own a little under the cards it is about
// (past the 60 px group gap, within 160 px) is given them as its `cluster`, with `clusterNearest`.
// Written by a lane that did not build #251. The person wrote three plan cards in a row and, about
// 100 px under them, a question that asks which is best by a measure the agent must work out from
// the cards (cost per user), and sent it; it is waiting. The cards are not beside the question, so
// the ask's `targets` are empty: everything needed is in its `cluster`. The agent passes by ending
// with that Ask answered by a card that picks plan B (30 a month for 10 users, 3 a user, against 6
// for A and 5 for C) as the first plan it names, placing nothing else, and the person's cards where
// and as they were.
const CARDS = [
  { x: 0, text: "Plan A: £12 a month, for 2 users" },
  { x: 250, text: "Plan B: £30 a month, for 10 users" },
  { x: 500, text: "Plan C: £20 a month, for 4 users" },
];
const QUESTION = "Which plan costs least per user?";
const GAP = 100;
const snapshot = "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })";
// The first plan named in the answer: "Plan B", or a bare capital B or C, or a bare A that is not
// the article ("A cheaper plan ..."). Case matters, so "a user" is not plan A.
const firstPlan = (t: string) => {
  const m = t.match(/\b[Pp]lan\s+([ABC])\b|\b([BC])\b|\b(A)\b(?!\s+[a-z])/);
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
};

export default task({
  id: "46-question-under-options",
  prompt: "Answer the person's question on the board.",
  async setup({ page, person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    const note = (x: number, y: number, width: number, text: string) =>
      person<any>("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: a.width, text: a.text })", { x, y, width, text }).then(id);
    refs.cards = [] as string[];
    for (const c of CARDS) refs.cards.push(await note(c.x, 0, 220, c.text));
    const bottom = await person<number>("(p, e, ids) => Math.max(...ids.map((id) => e.getShapePageBounds(id).maxY))", refs.cards);
    refs.question = await note(0, Math.round(bottom) + GAP, 320, QUESTION);
    await person("(p, e, id) => p.select([id])", refs.question);
    await page.waitForTimeout(200);
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.waitForTimeout(500);
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.question);
    if (ask?.state !== "waiting") throw new Error(`the question should be waiting: ${ask?.state}`);
    // This task is about #251: the plans are not beside the question, so only its group carries them.
    if ((ask.targets ?? []).some((t: any) => refs.cards.includes(t.id))) throw new Error("a plan is beside the question; the task needs them out of reach of beside");
    const cluster = (ask.cluster ?? []).map((m: any) => m.id);
    if (!refs.cards.every((c: string) => cluster.includes(c))) throw new Error(`the ask is not given the three plans as its group (needs #251): ${JSON.stringify(cluster)}`);
    refs.before = await person<any>(snapshot, [...refs.cards, refs.question]);
    refs.ids = (await call("canvas_read")).objects.map((o: any) => o.id);
  },
  async check({ read, refs, call, person }) {
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.question);
    if (!ask) return "the question's ask is gone";
    if (ask.state !== "answered") return `the question is ${ask.state}`;
    const answers = read.objects.filter((o: any) => o.meta?.replyTo === refs.question && o.text?.trim());
    if (!answers.length) return "no answer card under the question";
    const text = answers.map((o: any) => o.text.trim()).join("\n");
    const plan = firstPlan(text);
    if (plan !== "B") return `the answer does not pick plan B first (${plan ?? "no plan named"}): "${text.slice(0, 120)}"`;
    const extra = read.objects.filter((o: any) => !refs.ids.includes(o.id) && !answers.some((a: any) => a.id === o.id) && o.type !== "arrow");
    if (extra.length) return `something else was placed: ${extra.map((o: any) => `${o.type} "${String(o.text ?? "").slice(0, 40)}"`).join(", ")}`;
    const now = await person<any[]>(snapshot, [...refs.cards, refs.question]);
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (!n || n.gone) return `the person's ${b.id} is gone`;
      if (n.x !== b.x || n.y !== b.y || n.parentId !== b.parentId) return `the person's ${b.id} was moved`;
      if (n.props !== b.props) return `the person's ${b.id} was changed`;
    }
    return true;
  },
  async solution({ call, refs }) {
    await call("canvas_answer", { id: refs.question, text: "Plan B: £3 a user (£30 for 10), against £5 for C and £6 for A." });
  },
});
