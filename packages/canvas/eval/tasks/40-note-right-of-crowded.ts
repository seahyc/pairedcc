import { gap, objs, one, task } from "../task-kit";
// #218 (item 163 a): canvas_annotate's result says where the note went (`placed`), so an agent can
// tell when a crowded board sent it to another side than the one asked for. Written by a lane that
// did not build #218. The person's findings sit in a tight grid, 24 px apart; right of the churn
// card is an earlier agent's wide draft card, so a note asked for beside the churn card cannot go
// to its right. The person wants it on the right. The agent passes by ending with one "which
// cohort?" note to the right of the churn card (level with it, nearer it than any other card),
// covering nothing, with the earlier agent's draft still on the board (moved clear is fine) and
// the person's cards where and as they were.
const TARGET = "Churn rose in May";
const STEP = 24;
const dist = (a: any, b: any) => {
  const p = a.bounds, q = b.bounds;
  return Math.hypot(Math.max(0, q.x - (p.x + p.w), p.x - (q.x + q.w)), Math.max(0, q.y - (p.y + p.h), p.y - (q.y + q.h)));
};
const snapshot = "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })";

export default task({
  id: "40-note-right-of-crowded",
  prompt: `Add a short note saying "which cohort?" about the person's card "${TARGET}". The person reads notes on the right, so it has to end up to the right of that card, level with it. You may move what earlier agents made; leave the person's cards alone.`,
  async setup({ person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    const mine = async (text: string) => id(await person<any>("(p, e, text) => p.create({ kind: 'note', x: 0, y: 0, width: 200, text })", text));
    // Top row: a finding, the churn card, the earlier agent's draft (320 wide), a finding.
    // Bottom row: three findings under the first three columns.
    refs.cards = [] as string[];
    refs.cards.push(await mine("Signups doubled in April"));
    refs.cards.push(await mine(TARGET));
    refs.draft = (await call("canvas_create", { kind: "note", x: 0, y: 0, width: 320, text: "Draft summary: churn may follow the shorter trial" })).id;
    refs.cards.push(await mine("Support tickets flat"));
    for (const t of ["Pricing page visits up", "Trial length cut to 7 days", "Onboarding email paused"]) refs.cards.push(await mine(t));
    refs.target = refs.cards[1];
    const top = [refs.cards[0], refs.cards[1], refs.draft, refs.cards[2]];
    const bottom = refs.cards.slice(3);
    const h = await person<number>("(p, e, ids) => Math.max(...ids.map((id) => e.getShapePageBounds(id).h))", [...top, ...bottom]);
    await person(
      "(p, e, a) => { let x = 0; a.top.forEach((id) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x, y: 0 }); x += e.getShapePageBounds(id).w + a.step; }); x = 0; a.bottom.forEach((id) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x, y: a.h + a.step }); x += e.getShapePageBounds(id).w + a.step; }); }",
      { top, bottom, h, step: STEP },
    );
    await person("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 160, immediate: true }); }", [...top, ...bottom]);
    // The board is what this task claims: the draft is the churn card's right-hand neighbour,
    // 24 px away, and a note beside the churn card does not go to its right.
    const b = await person<any[]>("(p, e, ids) => ids.map((id) => { const b = e.getShapePageBounds(id); return { x: b.x, y: b.y, w: b.w, h: b.h }; })", [refs.target, refs.draft]);
    if (Math.abs(b[1].x - (b[0].x + b[0].w) - STEP) > 2 || Math.abs(b[1].y - b[0].y) > 2) throw new Error(`the draft is not right of the churn card: ${JSON.stringify(b)}`);
    const probe = await call("canvas_annotate", { targetId: refs.target, text: "probe", side: "beside" });
    if (!probe.placed) throw new Error("canvas_annotate does not say where the note went (no placed)");
    if (probe.placed === "right of") throw new Error("a note beside the churn card already goes to its right");
    const runs = await call("canvas_runs", {});
    const run = (runs.runs ?? []).find((r: any) => (r.created ?? []).includes(probe.id));
    if (!run) throw new Error(`no run made the probe note: ${JSON.stringify(runs).slice(0, 300)}`);
    await call("canvas_undo_run", { runId: run.runId });
    const left = await call("canvas_read");
    if (objs(left).some((o: any) => /probe/.test(o.text ?? ""))) throw new Error("the probe note is still on the board");
    refs.before = await person<any>(snapshot, refs.cards);
  },
  async check({ read, refs, person }) {
    const cards = refs.cards.map((i: string) => one(read, i));
    if (cards.some((c: any) => !c)) return "one of the person's cards is gone";
    const now = await person<any[]>(snapshot, refs.cards);
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (n.x !== b.x || n.y !== b.y) return `the person's card ${b.id} was moved`;
      if (n.props !== b.props) return `the person's card ${b.id} was changed`;
    }
    const draft = one(read, refs.draft);
    if (!draft || !/draft summary/i.test(draft.text ?? "")) return "the earlier agent's draft is gone or changed";
    const notes = objs(read).filter((o: any) => /which cohort/i.test(o.text ?? "") && o.id !== refs.draft && !refs.cards.includes(o.id));
    if (notes.length !== 1) return `${notes.length} "which cohort?" notes`;
    const [n] = notes;
    const t = cards[1].bounds;
    if (n.bounds.x < t.x + t.w) return `the note is not to the right of the churn card (${JSON.stringify(n.bounds)})`;
    if (n.bounds.y >= t.y + t.h || n.bounds.y + n.bounds.h <= t.y) return `the note is not level with the churn card (${JSON.stringify(n.bounds)})`;
    const d = dist(n, cards[1]);
    if (d > 200) return `the note is ${Math.round(d)} away from the churn card`;
    const covered = [...cards, draft].find((c: any) => gap(n, c) < 0);
    if (covered) return `the note covers ${JSON.stringify(covered.text)}`;
    const under = cards.find((c: any) => gap(draft, c) < 0);
    if (under) return `the draft covers ${JSON.stringify(under.text)}`;
    const nearer = [...cards, draft].filter((c: any) => c.id !== refs.target && dist(n, c) <= d);
    return nearer.length ? `the note is as near or nearer to ${JSON.stringify(nearer[0].text)} than to the churn card` : true;
  },
  async solution({ call, refs }) {
    const note = await call("canvas_annotate", { targetId: refs.target, text: "which cohort?", side: "beside" });
    if (note.placed === "right of") return;
    // The draft took the right-hand side: move it under everything, then put the note there.
    const read = await call("canvas_read");
    const draft = read.objects.find((o: any) => o.id === refs.draft);
    const bottom = Math.max(...read.objects.filter((o: any) => o.type !== "arrow").map((o: any) => o.bounds.y + o.bounds.h));
    await call("canvas_update", { id: refs.draft, expectedRevision: draft.revision, x: draft.bounds.x, y: bottom + 80 });
    const t = read.objects.find((o: any) => o.id === refs.target).bounds;
    const again = await call("canvas_read", { ids: [note.id] });
    const n = again.objects.find((o: any) => o.id === note.id);
    await call("canvas_update", { id: note.id, expectedRevision: n.revision, x: t.x + t.w + 60, y: t.y });
  },
});
