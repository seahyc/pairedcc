// Browser check for item 159 (a), from task 26 in #210's attempt: an agent's note asked to go
// beside a card (`canvas_annotate` with `side: "beside"`) never slides past the next card along,
// where it would read as that card's note. Four cards as task 26 lays them out; a note beside the
// quote must be nearer the quote than any other card, cover nothing, and keep its arrow to the
// quote. A note beside a card with open space to its right still goes 60 px right of it.
// Starts its own dev server (port 5234) unless PAIRED_URL is set:
//   node --import tsx tools/verify-beside-own.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5234, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
type B = { x: number; y: number; w: number; h: number };
const apart = (a: B, b: B) => Math.hypot(Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)), Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h)));
const hits = (a: B, b: B) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  await agent.call("canvas_page", { name: "Beside" });
  const make = async (x: number, y: number, text: string, style = "note") => (await agent.call("canvas_create", { kind: "note", x, y, width: 260, text, style })).id as string;
  const heading = await make(0, 0, "Findings", "heading");
  const note = await make(0, 220, "Export usage is low");
  const quote = await make(420, 220, "The export button was impossible to find", "quote");
  const other = await make(840, 220, "Most teams export monthly");
  const boundsOf = async () => {
    const read = await agent.call("canvas_read", {});
    return new Map<string, B>((read.objects ?? []).map((o: any) => [o.id, o.bounds]));
  };
  const made = await agent.call("canvas_annotate", { targetId: quote, text: "source?", side: "beside" });
  const id = made.id ?? made.annotation?.id ?? made.noteId;
  const b = await boundsOf();
  const spot = b.get(id)!;
  const cards = [heading, note, other].map((c) => ({ c, b: b.get(c)! }));
  check("the note beside the quote covers no card", Boolean(spot) && cards.every(({ b: o }) => !hits(spot, o)) && !hits(spot, b.get(quote)!), spot);
  const dq = apart(spot, b.get(quote)!);
  const nearer = cards.filter(({ b: o }) => apart(spot, o) <= dq).map(({ c }) => c);
  check("it is nearer the quote than any other card, so it reads as the quote's", Boolean(spot) && nearer.length === 0, { toQuote: Math.round(dq), toOther: Math.round(apart(spot, b.get(other)!)), spot });
  const read = await agent.call("canvas_read", {});
  const arrow = (read.objects ?? []).find((o: any) => o.type === "arrow" && (o.meta?.annotationFor === quote || o.to === quote || o.end?.id === quote || JSON.stringify(o).includes(quote)));
  check("its arrow still points at the quote", Boolean(arrow), arrow ? "" : "no arrow to the quote");
  await page.evaluate(`(() => { const e = window.__pairedEditor; e.zoomToFit({ animation: { duration: 0 } }); })()`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/beside-own-task26.png` });

  // Open space to the right: the usual spot, 60 px right of the card, level with its top.
  const lone = await make(0, 700, "A card with room beside it");
  const made2 = await agent.call("canvas_annotate", { targetId: lone, text: "and here", side: "beside" });
  const b2 = await boundsOf();
  const s2 = b2.get(made2.id ?? made2.annotation?.id ?? made2.noteId)!, l2 = b2.get(lone)!;
  check("with room to its right, a note beside goes 60 px right of the card, level with its top", Boolean(s2) && Math.round(s2.x - (l2.x + l2.w)) === 60 && Math.round(s2.y) === Math.round(l2.y), { s2, l2 });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
