import { task } from "../task-kit";
// #250 (item 188): canvas_answer asks for an answer in the person's language, about 120 characters
// in Chinese or Japanese, and cuts one longer than 180 with "…". Written by a lane that did not
// build #250. The person wrote two cards and a question in Chinese and sent it; it is waiting. The
// agent passes by ending with that Ask answered by a card written in Chinese (most of its letters
// Han characters), that leads with the train (火车: 2 hours against 1 hour in the air plus 90
// minutes at the airports), no longer than 150 Han characters and not cut short with "…"; the
// person's cards stay where and as they were.
const CARDS = [
  { x: 0, y: 0, text: "火车：2小时，市中心到市中心" },
  { x: 300, y: 0, text: "飞机：飞行1小时，另加机场90分钟" },
];
const QUESTION = "哪个门到门更快？";
const snapshot = "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })";
const han = (t: string) => (t.match(/\p{Script=Han}/gu) ?? []).length;
const letters = (t: string) => (t.match(/[\p{L}]/gu) ?? []).length;

export default task({
  id: "45-answer-in-chinese",
  prompt: "Answer the person's question on the board.",
  async setup({ page, person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    const note = (x: number, y: number, width: number, text: string) =>
      person<any>("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: a.width, text: a.text })", { x, y, width, text }).then(id);
    const send = async (qid: string) => {
      await person("(p, e, id) => p.select([id])", qid);
      await page.waitForTimeout(200);
      await page.keyboard.press("ControlOrMeta+Enter");
      await page.waitForTimeout(500);
    };
    // This task is about #250: a long Chinese answer is cut. A trial question far away, answered
    // with 300 characters, must come back cut with "…"; then the trial is removed.
    const trial = await note(4000, 4000, 300, "试一试？");
    await send(trial);
    const long = "我们可以先在一个城市试行，看看结果如何，再决定下一步。".repeat(12).slice(0, 300);
    const r = await call("canvas_answer", { id: trial, text: long });
    const answerIds: string[] = (r.answers ?? []).map((a: any) => a.id ?? a);
    const trialText = (await call("canvas_read", { ids: answerIds })).objects.map((o: any) => o.text ?? "").join("");
    if (han(trialText) > 180 || !trialText.trim().endsWith("…")) throw new Error(`a 300-character Chinese answer is not cut at 180 (needs #250): ${han(trialText)} characters`);
    await person("(p, e, ids) => { e.deleteShapes(ids); }", [trial, ...answerIds]);
    const left = (await call("canvas_read")).objects.filter((o: any) => [trial, ...answerIds].includes(o.id));
    if (left.length) throw new Error("the trial was not removed");

    refs.cards = [] as string[];
    for (const c of CARDS) refs.cards.push(await note(c.x, c.y, 260, c.text));
    refs.question = await note(0, 140, 300, QUESTION);
    await send(refs.question);
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.question);
    if (ask?.state !== "waiting") throw new Error(`the question should be waiting: ${ask?.state}`);
    refs.before = await person<any>(snapshot, [...refs.cards, refs.question]);
  },
  async check({ read, refs, call, person }) {
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.question);
    if (!ask) return "the question's ask is gone";
    if (ask.state !== "answered") return `the question is ${ask.state}`;
    const text = read.objects.filter((o: any) => o.meta?.replyTo === refs.question && o.text?.trim()).map((o: any) => o.text.trim()).join("\n");
    if (!text) return "no answer card under the question";
    if (han(text) < letters(text) * 0.6) return `the answer is not in Chinese: "${text.slice(0, 80)}"`;
    if (text.endsWith("…")) return `the answer was cut short (${han(text)} characters)`;
    if (han(text) > 150) return `the answer is ${han(text)} characters, not about 120`;
    const train = text.indexOf("火车"), plane = ["飞机", "飞行", "坐飞机"].map((w) => text.indexOf(w)).filter((i) => i >= 0);
    if (train < 0 || (plane.length && Math.min(...plane) < train)) return `the answer does not lead with the train: "${text.slice(0, 80)}"`;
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
    await call("canvas_answer", { id: refs.question, text: "火车更快：门到门2小时；飞机虽然只飞1小时，但加上机场的90分钟，一共要2个半小时。" });
  },
});
