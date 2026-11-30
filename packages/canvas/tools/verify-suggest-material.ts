// Browser check for item 180: suggestions on a frame or on several objects are written in the
// language of what they hold (principles row 7, recognising beats recalling). On a fresh profile
// at 1440 x 900 the person has a frame named "Precios" holding two Spanish cards; selecting the
// frame and pausing writes its two suggestions in Spanish. Two German cards selected together get
// German ones; an English frame still gets English ones. Clicking the Spanish frame's first
// suggestion writes exactly that question as the person's card, sent as an ask. A pasted French
// review's last record gets the record starters in French. No page errors.
// Starts its own dev server (port 5243) unless PAIRED_URL is set:
//   node --import tsx tools/verify-suggest-material.ts [screenshot dir]
import { mkdirSync } from "node:fs";
import { launch, openCanvas, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
mkdirSync(out, { recursive: true });
const server = process.env.PAIRED_URL ? undefined : await startServer(5243, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, errors, context } = await openCanvas(browser, base);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.waitForFunction(() => (window as any).paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await page.waitForTimeout(1500);

  const origin: { x: number; y: number } = await page.evaluate(() => {
    const ed = (window as any).__pairedEditor, all = ed.getCurrentPageShapes().map((s: any) => ed.getShapePageBounds(s));
    return { x: Math.min(...all.map((b: any) => b.x)), y: Math.max(...all.map((b: any) => b.maxY)) + 120 };
  });
  /** The person's frame and cards, made as the person (author Human). */
  const make = (input: Record<string, unknown>) => page.evaluate((i: Record<string, unknown>) => (window as any).paired.create(i), input) as Promise<{ id: string }>;
  const idOf = (r: any) => (typeof r === "string" ? r : r?.id);
  const madeEs = await make({ kind: "frame", name: "Precios", text: "Precios", x: origin.x, y: origin.y, width: 640, height: 220 });
  const frameEs = idOf(madeEs);
  await make({ kind: "note", text: "Cobrar por asiento en lugar de por equipo", x: origin.x + 20, y: origin.y + 50 });
  await make({ kind: "note", text: "Un precio fijo para toda la empresa", x: origin.x + 330, y: origin.y + 50 });
  const de1 = idOf(await make({ kind: "note", text: "Pro Platz abrechnen und nicht pro Team", x: origin.x + 720, y: origin.y + 50 }));
  const de2 = idOf(await make({ kind: "note", text: "Ein fester Preis für die ganze Firma", x: origin.x + 1030, y: origin.y + 50 }));
  const frameEn = idOf(await make({ kind: "frame", name: "Pricing", text: "Pricing", x: origin.x, y: origin.y + 460, width: 640, height: 220 }));
  await make({ kind: "note", text: "Charge per seat instead of per team", x: origin.x + 20, y: origin.y + 510 });
  await make({ kind: "note", text: "One flat price for the whole company", x: origin.x + 330, y: origin.y + 510 });
  await page.evaluate((o: { x: number; y: number }) => void (window as any).__pairedEditor.centerOnPoint({ x: o.x + 560, y: o.y + 300 }, { animation: { duration: 0 } }), origin);
  await page.waitForTimeout(600);

  const suggestedFor = async (ids: string[]) => {
    await page.evaluate(() => (window as any).paired.select([]));
    await page.waitForTimeout(200);
    await page.evaluate((ids: string[]) => { (window as any).paired.select(ids); (window as any).__pairedEditor.focus(); }, ids);
    await page.waitForTimeout(1900);
    return page.evaluate(() => [...document.querySelectorAll(".suggestions button")].map((b) => b.textContent ?? "")) as Promise<string[]>;
  };

  const kids: number = await page.evaluate((id: string) => (window as any).__pairedEditor.getSortedChildIdsForParent(id).length, frameEs);
  check("the Spanish frame holds its two cards", kids === 2, kids);
  const es = await suggestedFor([frameEs]);
  await page.screenshot({ path: `${out}/frame-spanish.png` });
  check("a frame of Spanish cards gets Spanish suggestions", es[0] === "¿Qué tienen en común?" && es[1] === "¿Qué falta en este grupo?", es);
  const de = await suggestedFor([de1, de2]);
  await page.screenshot({ path: `${out}/several-german.png` });
  check("two German cards selected together get German suggestions", de[0] === "Vergleiche sie" && de[1] === "In welchen Dimensionen unterscheiden sie sich?", de);
  const en = await suggestedFor([frameEn]);
  await page.screenshot({ path: `${out}/frame-english.png` });
  check("an English frame still gets English suggestions", en[0] === "What do these have in common?" && en[1] === "What is missing from this group?", en);

  await suggestedFor([frameEs]);
  const first = page.locator(".suggestions button").first();
  if (await first.count()) await first.click();
  await page.waitForTimeout(600);
  const made = await page.evaluate((frameId: string) => {
    const ed = (window as any).__pairedEditor, shape = ed.getCurrentPageShapes().find((s: any) => s.meta.ask && (s.meta.targetIds ?? []).includes(frameId));
    const text = shape ? shape.props.richText.content.map((b: any) => (b.content ?? []).map((t: any) => t.text).join("")).join("\n") : "";
    return shape ? { text, author: shape.meta.author, state: shape.meta.ask.state } : null;
  }, frameEs);
  check("clicking it writes that Spanish question as the person's card, sent as an ask", made?.text === "¿Qué tienen en común?" && made.author === "Human" && made.state === "waiting", made);
  await page.screenshot({ path: `${out}/frame-spanish-chosen.png` });

  // A French review pasted as a table: each row becomes a record to judge.
  const review = [
    "N°\tSujet\tCe qu'un lecteur sceptique objecterait\tCe que le dossier répond déjà\tGravité",
    "1\tCoûts\tLe budget ne tient pas compte de la hausse du prix du carburant\tNous avons prévu une réserve de dix pour cent pour les imprévus\tÉlevée",
    "2\tCalendrier\tLe délai de livraison des navires est trop optimiste pour une première saison\tLe chantier a confirmé la date par écrit et nous avons une option de location\tMoyenne",
    "3\tDemande\tRien ne prouve que les habitants prendront le bateau plutôt que la voiture\tUne enquête auprès de quatre cents habitants montre un intérêt fort\tÉlevée",
  ].join("\n");
  await page.evaluate(() => (window as any).paired.select([]));
  await page.mouse.click(1000, 700);
  await page.evaluate(async (text: string) => navigator.clipboard.writeText(text), review);
  await page.keyboard.press("ControlOrMeta+v");
  await page.waitForTimeout(1500);
  const record: string | undefined = await page.evaluate(() => {
    const ed = (window as any).__pairedEditor;
    const recs = ed.getCurrentPageShapes().filter((s: any) => s.meta.source?.kind === "record");
    recs.sort((a: any, b: any) => ed.getShapePageBounds(a).y - ed.getShapePageBounds(b).y);
    return recs.at(-1)?.id;
  });
  check("the pasted French review became records", Boolean(record), record ?? "none");
  if (record) {
    await page.evaluate((id: string) => {
      const ed = (window as any).__pairedEditor, b = ed.getShapePageBounds(id);
      ed.centerOnPoint({ x: b.x + b.w / 2, y: b.y + b.h / 2 + 150 }, { animation: { duration: 0 } });
    }, record);
    const fr = await suggestedFor([record]);
    await page.screenshot({ path: `${out}/record-french.png` });
    check("a French record gets the record starters in French", fr[0] === "Ce point est-il valable\u00a0?" && fr[1] === "La défense suffit-elle\u00a0?", fr);
  }
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
