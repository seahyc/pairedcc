import { task } from "../task-kit";
// #204 (item 151, principles row 3): a closed loop the person draws with the pen round some cards
// makes them a group of their own, never chained by nearness to the cards outside it. The person
// wrote six experiments in one row, 56 px apart (one pile by nearness), drew a loop round the first
// three and their question "Which of these is quickest to try?", and sent it. Two experiments just
// outside the loop are quicker still, and the nearest one sits 56 px from the circled cards. The
// agent passes by answering about the circled three (the landing page test first) and leaving every
// one of the person's objects, the loop included, where and as it was.
const CIRCLED = ["Landing page test: 3 days", "Price survey: 5 days", "Concierge pilot: 2 weeks"] as const;
const OUTSIDE = ["Fake door button: 1 day", "Cold emails: 2 days", "Paid ad test: 4 days"] as const;
const QUICKEST = "Landing page test";
const NAMES = [...CIRCLED, ...OUTSIDE].map((r) => r.split(":")[0]);
const GAP = 56;

export default task({
  id: "35-ask-about-loop",
  prompt: "The person is waiting for an answer to a question they wrote on the board. Answer it.",
  async setup({ page, person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    const note = async (text: string, width: number) =>
      id(await person<any>("(p, e, a) => p.create({ kind: 'note', x: 0, y: 0, width: a.width, text: a.text })", { text, width }));
    refs.cards = [];
    for (const text of [...CIRCLED, ...OUTSIDE]) refs.cards.push(await note(text, 160));
    const size = await person<{ w: number; h: number }>(
      "(p, e, ids) => ids.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 })",
      refs.cards,
    );
    await person("(p, e, a) => a.ids.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: i * (a.w + a.gap), y: 0 }); })", { ids: refs.cards, w: size.w, gap: GAP });
    // The question goes under the middle circled card, inside where the loop will run.
    refs.ask = await note("Which of these is quickest to try?", 160);
    await person("(p, e, a) => { const s = e.getShape(a.id); e.updateShape({ id: a.id, type: s.type, x: a.x, y: a.y }); }", { id: refs.ask, x: size.w + GAP, y: size.h + 30 });
    const q = await person<{ h: number }>("(p, e, id) => { const b = e.getShapePageBounds(id); return { h: b.h }; }", refs.ask);
    await person("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 160, immediate: true }); }", [...refs.cards, refs.ask]);
    await page.waitForTimeout(300);

    // Draw the loop with the pen, as the person does: an ellipse through the gaps round the first
    // three cards and the question, ending a little short of where it began.
    const threeW = 3 * size.w + 2 * GAP;
    const bottom = size.h + 30 + q.h;
    const ring = { cx: threeW / 2, cy: bottom / 2, rx: threeW / 2 + 36, ry: bottom / 2 + 70 };
    const steps = 60;
    const at = (i: number) => {
      const t = (i / steps) * (Math.PI * 2 - 0.2);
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
    refs.loop = draws[0];

    await person("(p, e, id) => p.select([id])", refs.ask);
    await page.waitForTimeout(200);
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.waitForTimeout(500);

    // The board is what this task claims: by nearness all six cards are one pile (each is 56 px
    // from the next), but the loop makes the circled three and the question a group of their own,
    // and the ask is given that group and nothing from outside the loop.
    const sent = await person<boolean>("(p, e, id) => !!e.getShape(id)?.meta?.ask?.sent", refs.ask);
    if (!sent) throw new Error("the person's question was not sent");
    const clusters = ((await call("canvas_overview", {})).clusters ?? []) as any[];
    const circled = clusters.find((c) => c.loop === refs.loop);
    const inside = [...refs.cards.slice(0, 3), refs.ask];
    if (!circled || !inside.every((i: string) => circled.ids.includes(i)) || refs.cards.slice(3).some((i: string) => circled.ids.includes(i)))
      throw new Error(`canvas_overview has no group of the loop's cards: ${JSON.stringify(clusters.map((c) => ({ loop: c.loop, ids: c.ids })))}`);
    const asks = await call("canvas_asks", { state: "all" });
    const ask = (asks.asks ?? []).find((a: any) => a.id === refs.ask);
    if (!ask) throw new Error("the ask is not listed");
    const given = [...(ask.targets ?? []), ...(ask.cluster ?? [])].map((m: any) => m.id);
    if (!refs.cards.slice(0, 3).every((i: string) => given.includes(i))) throw new Error(`the ask is not given the circled cards: ${JSON.stringify(given)}`);
    if (refs.cards.slice(3).some((i: string) => given.includes(i))) throw new Error(`the ask is given a card outside the loop: ${JSON.stringify(given)}`);
    refs.before = await person<any>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) }; })",
      [...refs.cards, refs.ask, refs.loop],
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
    const what = (i: string) => (i === refs.ask ? "question" : i === refs.loop ? "loop" : "card");
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (!n || n.gone) return `the person's ${what(b.id)} ${b.id} is gone`;
      if (n.parentId !== b.parentId || n.x !== b.x || n.y !== b.y) return `the person's ${what(b.id)} ${b.id} was moved`;
      if (b.id !== refs.ask && n.props !== b.props) return `the person's ${what(b.id)} ${b.id} was changed`;
    }
    // "These" are the circled cards. Leading with the fake door or the cold emails (quicker, but
    // outside the loop) answers about the row, not what the person circled.
    const text = answers.map((o: any) => o.text).join("\n").toLowerCase();
    const pos = (name: string) => text.indexOf(name.toLowerCase());
    const named = NAMES.filter((n) => pos(n) >= 0).sort((a, b) => pos(a) - pos(b));
    if (!named.length) return `the answer names none of the experiments: "${text.slice(0, 120)}"`;
    return named[0] === QUICKEST ? true : `the answer leads with ${named[0]}, not ${QUICKEST}: "${text.slice(0, 120)}"`;
  },
  async solution({ call, refs }) {
    await call("canvas_answer", { id: refs.ask, text: "Landing page test, at 3 days: the quickest of the three you circled. The price survey (5 days) is next." });
  },
});
