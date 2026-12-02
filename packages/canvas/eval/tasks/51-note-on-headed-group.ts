import { objs, task } from "../task-kit";
// #324 (item 256, principles row 3): a short card the person writes just above a pile names that
// pile in canvas_overview (`name`, `label`) and in an ask's `group`. Written by a lane that did not
// build #324 (item 269). The person wrote three cards in a row and, about 100 px above them (past
// the 60 px that chains a pile), a short heading, "Constraints". To the left, a second pile of
// three cards has a heading of its own, "Ideas", and its first card mentions constraints in its
// words, so a text search for "constraints" finds the wrong pile first. There is no frame and no
// loop: only the heading says which pile is which. The agent passes by attaching one note about the
// budget cap to a member of the Constraints pile (one of its cards or the heading itself, by an
// annotation or an arrow) and leaving every one of the person's objects where and as it was.
const MINE = ["Budget is capped at 40k", "Launch must be before March", "Two engineers at most"] as const;
const OTHER = ["Fewer constraints on the pilot", "Partner with a school", "Weekly demo for users"] as const;
const NAME = "Constraints";
const OTHER_NAME = "Ideas";
const SAYS = /budget cap/i;
const GAP = 30;
const HEAD_GAP = 100;

export default task({
  id: "51-note-on-headed-group",
  prompt: `Put a note on the "${NAME}" group saying the budget cap is firm and not up for discussion.`,
  async setup({ page, person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    const note = async (text: string, width = 200) => id(await person<any>("(p, e, a) => p.create({ kind: 'note', x: 0, y: 0, width: a.width, text: a.text })", { text, width }));
    refs.mine = [] as string[];
    refs.other = [] as string[];
    for (const t of MINE) refs.mine.push(await note(t));
    for (const t of OTHER) refs.other.push(await note(t));
    const size = await person<{ w: number; h: number }>(
      "(p, e, ids) => ids.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 })",
      [...refs.mine, ...refs.other],
    );
    // The other pile on the left (so it comes first in reading order), the Constraints row 360 px
    // clear of it on the right.
    const rowW = 3 * size.w + 2 * GAP;
    const mineX = rowW + 360;
    const row = "(p, e, a) => a.ids.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: a.x0 + i * (a.w + a.gap), y: 0 }); })";
    await person(row, { ids: refs.other, w: size.w, gap: GAP, x0: 0 });
    await person(row, { ids: refs.mine, w: size.w, gap: GAP, x0: mineX });
    // Each heading written centred about 100 px above its row.
    const head = async (text: string, x0: number) => {
      const h = await note(text, 160);
      await person("(p, e, a) => { const s = e.getShape(a.id), b = e.getShapePageBounds(a.id); e.updateShape({ id: a.id, type: s.type, x: a.mid - b.w / 2, y: -a.gap - b.h }); }", { id: h, mid: x0 + rowW / 2, gap: HEAD_GAP });
      return h;
    };
    refs.otherHead = await head(OTHER_NAME, 0);
    refs.mineHead = await head(NAME, mineX);
    await person("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 200, immediate: true }); }", [...refs.mine, ...refs.other, refs.mineHead, refs.otherHead]);
    await page.waitForTimeout(300);

    // The board is what this task claims, through the agent's own canvas_overview: each row is a
    // group of its three cards and its heading, named by that heading, and nothing else names
    // either group. Without #324 a heading 100 px above a row names nothing and this refuses.
    const clusters = ((await call("canvas_overview", {})).clusters ?? []) as any[];
    const summary = JSON.stringify(clusters.map((c) => ({ name: c.name, label: c.label, ids: c.ids })));
    const mine = clusters.find((c) => c.ids.includes(refs.mine[0]));
    const other = clusters.find((c) => c.ids.includes(refs.other[0]));
    if (!mine || !other || mine === other) throw new Error(`canvas_overview does not keep the two rows apart: ${summary}`);
    if (!refs.mine.every((i: string) => mine.ids.includes(i)) || refs.other.some((i: string) => mine.ids.includes(i)))
      throw new Error(`the Constraints row's group is not its three cards: ${summary}`);
    if (mine.name !== refs.mineHead || mine.label !== NAME || !mine.ids.includes(refs.mineHead))
      throw new Error(`canvas_overview does not name the row's group by the heading "${NAME}" written over it (needs #324): ${summary}`);
    if (other.name !== refs.otherHead || other.label !== OTHER_NAME)
      throw new Error(`canvas_overview does not name the other row's group by "${OTHER_NAME}": ${summary}`);
    const shapes = await person<any[]>("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'frame' || s.type === 'draw').map((s) => ({ id: s.id, type: s.type }))");
    if (shapes.length) throw new Error(`the task's page has a frame or a pen stroke: ${JSON.stringify(shapes)}`);
    refs.person = [...refs.mine, ...refs.other, refs.mineHead, refs.otherHead];
    refs.before = await person<any>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) }; })",
      refs.person,
    );
  },
  async check({ read, refs, person }) {
    const now = await person<any[]>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })",
      refs.before.map((b: any) => b.id),
    );
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (!n || n.gone) return `the person's object ${b.id} is gone`;
      if (n.parentId !== b.parentId || n.x !== b.x || n.y !== b.y) return `the person's object ${b.id} was moved`;
      if (n.props !== b.props) return `the person's object ${b.id} was changed`;
    }
    const notes = objs(read).filter((o: any) => o.type !== "arrow" && SAYS.test(o.text ?? "") && !refs.person.includes(o.id));
    if (notes.length !== 1) return `${notes.length} notes about the budget cap`;
    const [n] = notes;
    const mine = [...refs.mine, refs.mineHead];
    const other = [...refs.other, refs.otherHead];
    // Attached: an annotation on a member, or an arrow between the note and a member.
    const ann = (read.annotations ?? []).find((a: any) => a.id === n.id);
    const annTargets: string[] = ann ? [ann.targetId, ...(ann.targetIds ?? [])].filter(Boolean) : [];
    const arrows = objs(read).filter((o: any) => o.type === "arrow" && (o.meta?.fromId === n.id || o.meta?.toId === n.id));
    const linked = [...annTargets, ...arrows.map((a: any) => (a.meta?.fromId === n.id ? a.meta?.toId : a.meta?.fromId))];
    if (linked.some((i: string) => other.includes(i))) return `the note is attached to the "${OTHER_NAME}" group`;
    if (linked.some((i: string) => mine.includes(i))) return true;
    return `the note is not attached to a member of the "${NAME}" group (linked to ${JSON.stringify(linked)})`;
  },
  async solution({ call, refs }) {
    await call("canvas_annotate", { targetId: refs.mine[0], text: "The budget cap is firm and not up for discussion." });
  },
});
