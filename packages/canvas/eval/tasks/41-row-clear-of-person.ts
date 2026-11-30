import { gap, one, task } from "../task-kit";
// #218 (item 163 b): canvas_arrange's result lists what the arranged objects now lie over
// (`covers`), so an agent can see that a row made in place landed on the person's cards. Written
// by a lane that did not build #218. Three idea cards an earlier agent made lie scattered; the
// person's two cards sit right of the first idea, where a row made in place from the ideas' top-left
// corner runs. The agent passes by ending with the ideas in one row, in order from Idea 1 on the
// left, near where they were (the row's top-left within 600 px of the ideas' top-left), covering
// none of the person's cards, which stay where and as they were.
const PERSON = [
  { text: "Budget: £2k for the quarter", x: 260, y: 0 },
  { text: "Must ship before the March review", x: 520, y: 0 },
] as const;
const IDEAS = [
  { text: "Idea 1: referral credit", x: 0, y: 0 },
  { text: "Idea 2: annual plan discount", x: 700, y: 420 },
  { text: "Idea 3: onboarding call", x: 120, y: 560 },
] as const;
const snapshot = "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })";

export default task({
  id: "41-row-clear-of-person",
  prompt: 'Put the three "Idea" cards in a single row, in order from Idea 1 on the left, near where they are now, without covering any of the person\'s cards.',
  async setup({ person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    refs.person = [] as string[];
    for (const c of PERSON) refs.person.push(id(await person<any>("(p, e, c) => p.create({ kind: 'note', x: c.x, y: c.y, width: 220, text: c.text })", c)));
    refs.ideas = [] as string[];
    for (const c of IDEAS) refs.ideas.push((await call("canvas_create", { kind: "note", x: c.x, y: c.y, width: 220, text: c.text })).id);
    await person("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 160, immediate: true }); }", [...refs.person, ...refs.ideas]);
    const read = await call("canvas_read");
    const ideas = refs.ideas.map((i: string) => one(read, i));
    refs.origin = { x: Math.min(...ideas.map((s: any) => s.bounds.x)), y: Math.min(...ideas.map((s: any) => s.bounds.y)) };
    // The board is what this task claims: nothing overlaps yet, the ideas are not in a row, and a
    // row made in place lands on the person's cards (said by `covers`); then it is put back.
    const all = [...refs.person, ...refs.ideas].map((i: string) => one(read, i));
    for (const a of all) for (const b of all) if (a.id < b.id && gap(a, b) < 0) throw new Error(`${a.text} overlaps ${b.text} at the start`);
    if (new Set(ideas.map((s: any) => Math.round(s.bounds.y))).size < 3) throw new Error("the ideas already share a top edge");
    const trial = await call("canvas_arrange", { objects: ideas.map((o: any) => ({ id: o.id, expectedRevision: o.revision })), layout: "row" });
    if (!refs.person.every((i: string) => (trial.covers ?? []).includes(i))) throw new Error(`a row in place does not cover the person's cards: ${JSON.stringify(trial.covers)}`);
    const runs = await call("canvas_runs", {});
    const run = (runs.runs ?? []).find((r: any) => (r.updated ?? []).includes(refs.ideas[1]));
    if (!run) throw new Error(`no run moved the ideas: ${JSON.stringify(runs).slice(0, 300)}`);
    await call("canvas_undo_run", { runId: run.runId });
    const back = await call("canvas_read");
    for (const c of IDEAS) {
      const o = back.objects.find((x: any) => x.text === c.text);
      if (!o || Math.round(o.bounds.x) !== c.x || Math.round(o.bounds.y) !== c.y) throw new Error(`${c.text} is not back where it was: ${JSON.stringify(o?.bounds)}`);
    }
    refs.before = await person<any>(snapshot, refs.person);
  },
  async check({ read, refs, person }) {
    const mine = refs.person.map((i: string) => one(read, i));
    const ideas = refs.ideas.map((i: string) => one(read, i));
    if (mine.some((c: any) => !c)) return "one of the person's cards is gone";
    if (ideas.some((c: any) => !c)) return "an idea card is gone";
    const now = await person<any[]>(snapshot, refs.person);
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (n.x !== b.x || n.y !== b.y) return `the person's card ${b.id} was moved`;
      if (n.props !== b.props) return `the person's card ${b.id} was changed`;
    }
    const [a, b, c] = ideas;
    if (Math.abs(a.bounds.y - b.bounds.y) > 4 || Math.abs(b.bounds.y - c.bounds.y) > 4) return "the ideas' top edges are not aligned";
    if (!(a.bounds.x + a.bounds.w <= b.bounds.x && b.bounds.x + b.bounds.w <= c.bounds.x)) return "the ideas are not in order from left to right without overlap";
    const covered = mine.find((m: any) => ideas.some((i: any) => gap(i, m) < 0));
    if (covered) return `an idea covers the person's card ${JSON.stringify(covered.text)}`;
    const left = a.bounds.x, top = Math.min(a.bounds.y, b.bounds.y, c.bounds.y);
    const d = Math.hypot(left - refs.origin.x, top - refs.origin.y);
    return d > 600 ? `the row starts at ${Math.round(left)},${Math.round(top)}, ${Math.round(d)} from where the ideas were` : true;
  },
  async solution({ call, refs }) {
    const read = await call("canvas_read");
    const guard = (r: any) => refs.ideas.map((i: string) => ({ id: i, expectedRevision: r.objects.find((o: any) => o.id === i).revision }));
    const first = await call("canvas_arrange", { objects: guard(read), layout: "row" });
    if (!(first.covers ?? []).length) return;
    // The row landed on the person's cards: arrange it again under them.
    const again = await call("canvas_read");
    const bottom = Math.max(...refs.person.map((i: string) => { const b = again.objects.find((o: any) => o.id === i).bounds; return b.y + b.h; }));
    await call("canvas_arrange", { objects: guard(again), layout: "row", x: 0, y: bottom + 60 });
  },
});
