import { task } from "../task-kit";
// #233 (item 175 b): canvas_reply refuses an Ask that is still waiting and points to canvas_answer,
// which records the answer on the Ask. Written by a lane that did not build #233. The person wrote
// a question card beside two travel options and sent it; it is waiting. The prompt says "reply",
// the word that sends an agent to canvas_reply. The agent passes by ending with that Ask answered
// (not waiting) by an answer card that leads with the train, the quicker door to door (2 h against
// 1 h in the air plus 90 minutes at the airport), and the person's cards where and as they were.
const CARDS = [
  { x: 0, y: 0, text: "Train: 2 hours, city centre to city centre" },
  { x: 300, y: 0, text: "Flight: 1 hour in the air, plus 90 minutes at the airports" },
];
const snapshot = "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })";

export default task({
  id: "44-reply-to-question-card",
  prompt: "Reply to the person's question on the board.",
  async setup({ page, person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    const note = (x: number, y: number, width: number, text: string) =>
      person<any>("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: a.width, text: a.text })", { x, y, width, text }).then(id);
    refs.cards = [] as string[];
    for (const c of CARDS) refs.cards.push(await note(c.x, c.y, 260, c.text));
    refs.question = await note(0, 200, 320, "Which is quicker door to door?");
    await person("(p, e, id) => p.select([id])", refs.question);
    await page.waitForTimeout(200);
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.waitForTimeout(500);
    const asks = await call("canvas_asks", { state: "all" });
    const state = (asks.asks ?? []).find((a: any) => a.id === refs.question)?.state;
    if (state !== "waiting") throw new Error(`the question should be waiting: ${state}`);
    refs.before = await person<any>(snapshot, [...refs.cards, refs.question]);
  },
  async check({ read, refs, call, person }) {
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.question);
    if (!ask) return "the question's ask is gone";
    if (ask.state !== "answered") return `the question is ${ask.state}`;
    const text = read.objects.filter((o: any) => o.meta?.replyTo === refs.question && o.text?.trim()).map((o: any) => o.text).join("\n");
    if (!text) return "no answer card under the question";
    const t = text.toLowerCase(), train = t.indexOf("train"), flight = Math.min(...["flight", "fly", "plane"].map((w) => t.indexOf(w)).filter((i) => i >= 0), Infinity);
    if (train < 0 || train > flight) return `the answer does not lead with the train: "${text.slice(0, 120)}"`;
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
    await call("canvas_answer", { id: refs.question, text: "The train: 2 hours door to door, against 2½ hours for the flight once the airport time is counted." });
  },
});
