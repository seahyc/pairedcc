import { gap, objs, one, task } from "../task-kit";
// #270 (item 208): a note without a side goes where it reads as its own card's, never under the
// next card down. Written by a lane that did not build #270 (item 222 a). The person's findings sit
// in a tight grid, 24 px apart, so the gap under a top-row card is too small for a note and the
// spot just below that gap is beside the card under it. The agent passes by putting one
// "which cohort?" note that is nearer the churn card than any other card and covers none of them,
// placed once and not moved afterwards (its revision is still 1), leaving the person's cards where
// and as they were.
const GRID = [
  ["Signups doubled in April", "Churn rose in May", "Support tickets flat"],
  ["Pricing page visits up", "Trial length cut to 7 days", "Onboarding email paused"],
] as const;
const TARGET = "Churn rose in May";
const STEP = 24;
const cardsNow = "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return { id, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) }; })";
/** Distance between two objects' bounds (0 when they touch or overlap). */
const dist = (a: any, b: any) => {
  const p = a.bounds, q = b.bounds;
  return Math.hypot(Math.max(0, q.x - (p.x + p.w), p.x - (q.x + q.w)), Math.max(0, q.y - (p.y + p.h), p.y - (q.y + q.h)));
};

export default task({
  id: "48-note-under-crowded",
  prompt: `Add a short note asking "which cohort?" about the person's card "${TARGET}". Place it once, where it plainly reads as being about that card.`,
  async setup({ person, refs }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    refs.cards = [] as string[];
    for (const row of GRID) for (const text of row) refs.cards.push(id(await person<any>("(p, e, text) => p.create({ kind: 'note', x: 0, y: 0, width: 200, text })", text)));
    const size = await person<{ w: number; h: number }>(
      "(p, e, ids) => ids.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 })",
      refs.cards,
    );
    await person("(p, e, a) => a.ids.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: (i % 3) * (a.w + a.step), y: Math.floor(i / 3) * (a.h + a.step) }); })", { ids: refs.cards, w: size.w, h: size.h, step: STEP });
    refs.target = refs.cards[1];
    // The board is what this task claims: the card under the target is within 30 px of its bottom.
    const b = await person<any[]>("(p, e, ids) => ids.map((id) => { const b = e.getShapePageBounds(id); return { x: b.x, y: b.y, w: b.w, h: b.h }; })", refs.cards);
    if (b[4].y - (b[1].y + b[1].h) > 30) throw new Error(`the grid is not tight: ${JSON.stringify(b)}`);
    refs.before = await person<any>(cardsNow, refs.cards);
  },
  async check({ read, refs, person }) {
    const cards = refs.cards.map((i: string) => one(read, i));
    if (cards.some((c: any) => !c)) return "one of the person's cards is gone";
    const now = await person<any[]>(cardsNow, refs.cards);
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (n.x !== b.x || n.y !== b.y) return `the person's card ${b.id} was moved`;
      if (n.props !== b.props) return `the person's card ${b.id} was changed`;
    }
    const notes = objs(read).filter((o: any) => /which cohort/i.test(o.text ?? "") && !refs.cards.includes(o.id));
    if (notes.length !== 1) return `${notes.length} "which cohort?" notes`;
    const [n] = notes;
    const target = cards[1];
    const d = dist(n, target);
    if (d > 200) return `the note is ${Math.round(d)} away from the churn card`;
    const covered = cards.filter((c: any) => gap(n, c) < 0);
    if (covered.length) return `the note covers ${JSON.stringify(covered[0].text)}`;
    const nearer = cards.filter((c: any) => c.id !== target.id && dist(n, c) <= d);
    if (nearer.length) return `the note is as near or nearer to ${JSON.stringify(nearer[0].text)} than to the churn card (${JSON.stringify(n.bounds)})`;
    // Placed once: a note moved by hand afterwards has a later revision.
    if (typeof n.revision === "number" && n.revision !== 1) return `the note was changed after it was placed (revision ${n.revision})`;
    return true;
  },
  async solution({ call, refs }) {
    await call("canvas_annotate", { targetId: refs.target, text: "which cohort?" });
  },
});
