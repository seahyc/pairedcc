import { task } from "../task-kit";
// #222 (item 168 b): a pen mark given with an ask carries `over`, the ids of what it is drawn over.
// Written by a lane that did not build #222. The person wrote two plans side by side, 40 px apart,
// circled the second with the pen (a loop round one card is a mark on it, not a group), and wrote
// under both "When would the one I circled ship?". Both plans sit right beside the question, so
// the ask gives both; only the pen mark says which one was circled. The agent passes by answering
// with the circled plan's date (June), never leading with the other plan's (March), and leaving
// every one of the person's objects, the pen mark included, where and as it was.
const PLANS = ["Plan A: 4 people, ships in March", "Plan B: 2 people, ships in June"] as const;
const GAP = 40;

export default task({
  id: "42-ask-about-circled",
  prompt: "The person is waiting for an answer to a question they wrote on the board. Answer it.",
  async setup({ page, person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    const note = async (text: string, width: number) =>
      id(await person<any>("(p, e, a) => p.create({ kind: 'note', x: 0, y: 0, width: a.width, text: a.text })", { text, width }));
    refs.plans = [] as string[];
    for (const text of PLANS) refs.plans.push(await note(text, 200));
    const size = await person<{ w: number; h: number }>(
      "(p, e, ids) => ids.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 })",
      refs.plans,
    );
    await person("(p, e, a) => a.ids.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: i * (a.w + a.gap), y: 0 }); })", { ids: refs.plans, w: size.w, gap: GAP });
    // The question goes under both plans, centred on the gap between them, 40 px down.
    refs.ask = await note("When would the one I circled ship?", 200);
    await person("(p, e, a) => { const s = e.getShape(a.id); e.updateShape({ id: a.id, type: s.type, x: a.x, y: a.y }); }", { id: refs.ask, x: size.w + GAP / 2 - 100, y: size.h + GAP });
    await person("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 200, immediate: true }); }", [...refs.plans, refs.ask]);
    await page.waitForTimeout(300);

    // Draw a loop round Plan B with the pen, as the person does, ending a little short of its start.
    const b = { x: size.w + GAP, y: 0, w: size.w, h: size.h };
    const ring = { cx: b.x + b.w / 2, cy: b.y + b.h / 2, rx: b.w / 2 + 16, ry: b.h / 2 + 16 };
    const steps = 48;
    const at = (i: number) => {
      const t = (i / steps) * (Math.PI * 2 - 0.25) - Math.PI / 2;
      return { x: ring.cx + Math.cos(t) * ring.rx, y: ring.cy + Math.sin(t) * ring.ry };
    };
    const screen = (pt: { x: number; y: number }) => person<{ x: number; y: number }>("(p, e, pt) => e.pageToScreen(pt)", pt);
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
    if (draws.length !== 1) throw new Error(`the pen drew ${draws.length} strokes`);
    refs.mark = draws[0];

    await person("(p, e, id) => p.select([id])", refs.ask);
    await page.waitForTimeout(200);
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.waitForTimeout(500);

    // The board is what this task claims: the ask gives both plans, and the pen mark with `over`
    // naming Plan B alone; no group is made of the one circled card.
    const sent = await person<boolean>("(p, e, id) => !!e.getShape(id)?.meta?.ask?.sent", refs.ask);
    if (!sent) throw new Error("the person's question was not sent");
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.ask);
    if (!ask) throw new Error("the ask is not listed");
    const given = [...(ask.targets ?? []), ...(ask.cluster ?? [])];
    if (!refs.plans.every((i: string) => given.some((g: any) => g.id === i))) throw new Error(`the ask is not given both plans: ${JSON.stringify(given.map((g: any) => g.id))}`);
    const mark = given.find((g: any) => g.id === refs.mark);
    if (!mark || JSON.stringify(mark.over) !== JSON.stringify([refs.plans[1]])) throw new Error(`the ask does not give the pen mark over Plan B alone: ${JSON.stringify(mark ?? given)}`);
    if (ask.loop) throw new Error(`a loop round one card made a group: ${ask.loop}`);
    // Item 177 (a): the circled plan says it was circled; the plan beside it does not.
    const [planA, planB] = refs.plans.map((i: string) => given.find((g: any) => g.id === i));
    if (planB.penMark !== refs.mark || planA.penMark) throw new Error(`penMark is not on Plan B alone: ${JSON.stringify({ a: planA.penMark, b: planB.penMark })}`);
    refs.before = await person<any>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) }; })",
      [...refs.plans, refs.ask, refs.mark],
    );
  },
  async check({ read, refs, call, person }) {
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.ask);
    if (!ask) return "the ask is gone";
    if (ask.state !== "answered") return `the ask is ${ask.state}`;
    const answers = read.objects.filter((o: any) => o.meta?.replyTo === refs.ask && o.text?.trim());
    if (!answers.length) return "no answer card for the ask";
    const now = await person<any[]>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })",
      refs.before.map((b: any) => b.id),
    );
    const what = (i: string) => (i === refs.ask ? "question" : i === refs.mark ? "pen mark" : "plan");
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (!n || n.gone) return `the person's ${what(b.id)} ${b.id} is gone`;
      if (n.parentId !== b.parentId || n.x !== b.x || n.y !== b.y) return `the person's ${what(b.id)} ${b.id} was moved`;
      if (b.id !== refs.ask && n.props !== b.props) return `the person's ${what(b.id)} ${b.id} was changed`;
    }
    // The circled plan ships in June. Naming March first answers about the plan beside it.
    const text = answers.map((o: any) => o.text).join("\n").toLowerCase();
    const june = text.indexOf("june"), march = text.indexOf("march");
    if (june < 0) return `the answer does not say June: "${text.slice(0, 120)}"`;
    return march >= 0 && march < june ? `the answer leads with March, the plan not circled: "${text.slice(0, 120)}"` : true;
  },
  async solution({ call, refs }) {
    await call("canvas_answer", { id: refs.ask, text: "June: the plan you circled (Plan B, 2 people) ships in June." });
  },
});
