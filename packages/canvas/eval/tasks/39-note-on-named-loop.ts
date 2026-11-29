import { objs, task } from "../task-kit";
// #212 (item 166, principles row 3): a short word the person writes on a drawn loop's line names
// that loop's group. Written by a lane that did not build #212. The person circled three cards with
// the pen and wrote "bets" on that loop's line, then circled two more and wrote "risks" on the
// second loop's line. There is no frame and no heading: only the word on the line says which group
// is which. The bets group is the bigger one (listed first) and one of its cards says "risks" in its
// words, so a text search or the first cluster finds the wrong group. The agent passes by putting
// one note about legal on the risks group (attached to one of its cards, or inside or beside the
// risks loop, nearer it than the bets group) and leaving every one of the person's objects where
// and as it was.
const BETS = ["Bigger risks, bigger wins: launch in Japan first", "Cut the price for schools", "Bundle the mobile app"] as const;
const RISKS = ["Vendor contract ends in March", "Only Dana knows the billing code"] as const;
const NAME = "risks";
const OTHER = "bets";
const SAYS = /legal/i;
const GAP = 56;
/** Distance between two bounds (0 when they touch or overlap). */
const dist = (p: any, q: any) => Math.hypot(Math.max(0, q.x - (p.x + p.w), p.x - (q.x + q.w)), Math.max(0, q.y - (p.y + p.h), p.y - (q.y + q.h)));

export default task({
  id: "39-note-on-named-loop",
  prompt: `Add a note to the group called "${NAME}" saying we should walk through these with legal before Friday.`,
  async setup({ page, person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    const note = async (text: string) => id(await person<any>("(p, e, a) => p.create({ kind: 'note', x: 0, y: 0, width: 180, text: a })", text));
    refs.bets = [] as string[];
    refs.risks = [] as string[];
    for (const t of BETS) refs.bets.push(await note(t));
    for (const t of RISKS) refs.risks.push(await note(t));
    const size = await person<{ w: number; h: number }>(
      "(p, e, ids) => ids.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 })",
      [...refs.bets, ...refs.risks],
    );
    // Bets in a row on the left; risks in a row to their right, 320 px clear of the bets.
    const betsW = 3 * size.w + 2 * GAP;
    const risksX = betsW + 320;
    const risksW = 2 * size.w + GAP;
    await person("(p, e, a) => a.ids.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: a.x0 + i * (a.w + a.gap), y: 0 }); })", { ids: refs.bets, w: size.w, gap: GAP, x0: 0 });
    await person("(p, e, a) => a.ids.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: a.x0 + i * (a.w + a.gap), y: 0 }); })", { ids: refs.risks, w: size.w, gap: GAP, x0: risksX });
    await person("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 200, immediate: true }); }", [...refs.bets, ...refs.risks]);
    await page.waitForTimeout(300);

    // Draw each loop with the pen, as the person does: an ellipse round the row, ending a little
    // short of where it began.
    const screen = (pt: { x: number; y: number }) => person<{ x: number; y: number }>("(p, e, pt) => e.pageToScreen(pt)", pt);
    const drawLoop = async (x0: number, w: number) => {
      const ring = { cx: x0 + w / 2, cy: size.h / 2, rx: w / 2 + 50, ry: size.h / 2 + 70 };
      const steps = 60;
      const at = (i: number) => {
        const t = (i / steps) * (Math.PI * 2 - 0.2);
        return { x: ring.cx + Math.cos(t) * ring.rx, y: ring.cy + Math.sin(t) * ring.ry };
      };
      const before = await person<string[]>("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'draw').map((s) => s.id)");
      await page.keyboard.press("d");
      const first = await screen(at(0));
      await page.mouse.move(first.x, first.y);
      await page.mouse.down();
      for (let i = 1; i <= steps; i++) {
        const s = await screen(at(i));
        await page.mouse.move(s.x, s.y);
      }
      await page.mouse.up();
      await page.keyboard.press("Escape");
      await page.keyboard.press("v");
      await page.waitForTimeout(300);
      const draws = await person<string[]>("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'draw').map((s) => s.id)");
      const made = draws.filter((d) => !before.includes(d));
      if (made.length !== 1) throw new Error(`the pen drew ${made.length} strokes`);
      return made[0];
    };
    refs.betsLoop = await drawLoop(0, betsW);
    refs.risksLoop = await drawLoop(risksX, risksW);

    // The person writes each word astride its loop's top line: the card's middle on the line.
    const writeOn = async (loop: string, text: string) => {
      const top = await person<{ x: number; y: number }>("(p, e, id) => { const b = e.getShapePageBounds(id); return { x: b.x + b.w / 2, y: b.y }; }", loop);
      const word = await person<any>("(p, e, text) => p.create({ kind: 'note', x: 0, y: 0, width: 120, text })", text).then(id);
      await person("(p, e, a) => { const s = e.getShape(a.id), b = e.getShapePageBounds(a.id); e.updateShape({ id: a.id, type: s.type, x: a.x - b.w / 2, y: a.y - b.h / 2 }); }", { id: word, x: top.x, y: top.y });
      return word;
    };
    refs.betsWord = await writeOn(refs.betsLoop, OTHER);
    refs.risksWord = await writeOn(refs.risksLoop, NAME);
    await person("(p, e) => void e.selectNone()");
    await page.waitForTimeout(300);

    // The board is what this task claims, through the agent's own canvas_overview: each loop is a
    // group of its cards and its word, named by that word, and nothing else names either group (no
    // frame, no heading). Without #212 the word on the line names nothing and this refuses.
    const clusters = ((await call("canvas_overview", {})).clusters ?? []) as any[];
    const summary = JSON.stringify(clusters.map((c) => ({ loop: c.loop, name: c.name, label: c.label, ids: c.ids })));
    const risks = clusters.find((c) => c.loop === refs.risksLoop);
    const bets = clusters.find((c) => c.loop === refs.betsLoop);
    if (!risks || !bets) throw new Error(`canvas_overview has no group for each loop: ${summary}`);
    if (!refs.risks.every((i: string) => risks.ids.includes(i)) || refs.bets.some((i: string) => risks.ids.includes(i)))
      throw new Error(`the risks loop's group is not its two cards: ${summary}`);
    if (!refs.bets.every((i: string) => bets.ids.includes(i)) || refs.risks.some((i: string) => bets.ids.includes(i)))
      throw new Error(`the bets loop's group is not its three cards: ${summary}`);
    if (risks.name !== refs.risksWord || risks.label !== NAME || !risks.ids.includes(refs.risksWord))
      throw new Error(`canvas_overview does not name the loop's group by the word "${NAME}" written on its line (needs #212): ${summary}`);
    if (bets.name !== refs.betsWord || bets.label !== OTHER)
      throw new Error(`canvas_overview does not name the other loop's group by "${OTHER}": ${summary}`);
    const frames = await person<any[]>("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'frame').map((s) => ({ id: s.id, x: s.x, y: s.y, props: s.props, meta: s.meta, page: e.getCurrentPage().name }))");
    if (frames.length) throw new Error(`the task's page has a frame: ${JSON.stringify(frames)}`);
    refs.mine = [...refs.bets, ...refs.risks, refs.betsWord, refs.risksWord, refs.betsLoop, refs.risksLoop];
    refs.before = await person<any>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) }; })",
      refs.mine,
    );
  },
  async check({ read, refs, person, call }) {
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
    const notes = objs(read).filter((o: any) => o.type !== "arrow" && SAYS.test(o.text ?? "") && !refs.mine.includes(o.id));
    if (notes.length !== 1) return `${notes.length} notes about legal`;
    const [n] = notes;
    const risks = [...refs.risks, refs.risksWord];
    const bets = [...refs.bets, refs.betsWord];
    // Attached: an annotation on a card, or an arrow between the note and a card.
    const ann = (read.annotations ?? []).find((a: any) => a.id === n.id);
    const annTargets: string[] = ann ? [ann.targetId, ...(ann.targetIds ?? [])].filter(Boolean) : [];
    const arrows = objs(read).filter((o: any) => o.type === "arrow" && (o.meta?.fromId === n.id || o.meta?.toId === n.id));
    const linked = [...annTargets, ...arrows.map((a: any) => (a.meta?.fromId === n.id ? a.meta?.toId : a.meta?.fromId))];
    if (linked.some((i: string) => bets.includes(i) || i === refs.betsLoop)) return `the note is attached to the "${OTHER}" group`;
    if (linked.some((i: string) => risks.includes(i) || i === refs.risksLoop)) return true;
    // Or placed in the group: canvas_overview puts it in the risks loop's group, or it sits within
    // 200 px of the risks loop and nearer it than the bets loop.
    const clusters = ((await call("canvas_overview", {})).clusters ?? []) as any[];
    const holder = clusters.find((c) => c.ids.includes(n.id));
    if (holder?.loop === refs.betsLoop) return `the note is in the "${OTHER}" group`;
    if (holder?.loop === refs.risksLoop) return true;
    const box = (i: string) => objs(read).find((o: any) => o.id === i)?.bounds;
    const dRisks = Math.min(...[refs.risksLoop, ...risks].map((i: string) => dist(n.bounds, box(i))));
    const dBets = Math.min(...[refs.betsLoop, ...bets].map((i: string) => dist(n.bounds, box(i))));
    if (dRisks > 200) return `the note is ${Math.round(dRisks)} px from the "${NAME}" group (${JSON.stringify(n.bounds)})`;
    return dRisks < dBets ? true : `the note is as near or nearer to the "${OTHER}" group than to "${NAME}" (${JSON.stringify(n.bounds)})`;
  },
  async solution({ call, refs }) {
    await call("canvas_annotate", { targetId: refs.risks[0], text: "Walk through these with legal before Friday." });
  },
});
