// Browser check for item 190 (filed as 185): a record in the middle of a stack of pasted records gets its
// suggestions (P4, finding 7). On a fresh profile the person pastes a three-row review as record
// cards and selects the first record, which has the next record close under it: at 1440 x 900 in
// French, German and English, the record's starters are shown in its language, covering no object
// (French and German starters are wider than the gap to the window's right edge, item 180); and at
// 390 x 844 zoomed to 100% to read it, where the record is wider than the window and its left edge
// sits under the tool strip (item 193). Clicking a suggestion writes the person's card, sent as an
// ask, on top of nothing and in the window (item 194). No page errors.
// Starts a dev server with an empty board store for each case (port 5249):
//   node --import tsx tools/verify-suggest-stacked.ts [screenshot dir]
import { mkdirSync } from "node:fs";
import { launch, ready, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
mkdirSync(out, { recursive: true });
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };

const REVIEWS = {
  fr: [
    "N°\tSujet\tCe qu'un lecteur sceptique objecterait\tCe que le dossier répond déjà\tGravité",
    "1\tCoûts\tLe budget ne tient pas compte de la hausse du prix du carburant\tNous avons prévu une réserve de dix pour cent pour les imprévus\tÉlevée",
    "2\tCalendrier\tLe délai de livraison des navires est trop optimiste pour une première saison\tLe chantier a confirmé la date par écrit et nous avons une option de location\tMoyenne",
    "3\tDemande\tRien ne prouve que les habitants prendront le bateau plutôt que la voiture\tUne enquête auprès de quatre cents habitants montre un intérêt fort\tÉlevée",
  ],
  de: [
    "Nr.\tThema\tWas ein skeptischer Leser einwenden würde\tWas die Unterlagen schon dazu sagen\tSchwere",
    "1\tKosten\tDas Budget berücksichtigt nicht, dass der Preis für den Treibstoff steigt\tWir haben eine Reserve von zehn Prozent für alles Unvorhergesehene eingeplant\tHoch",
    "2\tZeitplan\tDer Liefertermin für die Schiffe ist für die erste Saison zu optimistisch\tDie Werft hat den Termin schriftlich bestätigt und wir haben eine Option auf Miete\tMittel",
    "3\tNachfrage\tNichts zeigt, dass die Bewohner das Schiff statt des Autos nehmen werden\tEine Umfrage unter vierhundert Bewohnern zeigt ein starkes Interesse\tHoch",
  ],
  en: [
    "No.\tTopic\tHow a sceptical reader would attack this\tWhat the pack already says in defence\tSeverity",
    "1\tCosts\tThe budget ignores the rise in the price of fuel this year\tWe set aside a ten per cent reserve for anything unforeseen\tHigh",
    "2\tSchedule\tThe delivery date for the boats is too optimistic for a first season\tThe yard confirmed the date in writing and we hold an option to lease\tMedium",
    "3\tDemand\tNothing shows residents will take the boat rather than the car\tA survey of four hundred residents shows strong interest\tHigh",
  ],
};

const browser = await launch();
try {
  for (const [lang, viewport] of [["fr", { width: 1440, height: 900 }], ["de", { width: 1440, height: 900 }], ["en", { width: 1440, height: 900 }], ["en", { width: 390, height: 844 }]] as const) {
    const label = `${lang} at ${viewport.width}`;
    const server = await startServer(5249, true);
    const base = server.base;
    const context = await browser.newContext({ viewport });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e: Error) => errors.push(e.message));
    await page.goto(`${base}/canvas/`);
    await ready(page);
    await page.waitForTimeout(1500);
    await page.mouse.click(viewport.width / 2, viewport.height - 200);
    await page.evaluate(async (text: string) => navigator.clipboard.writeText(text), REVIEWS[lang].join("\n"));
    await page.keyboard.press("ControlOrMeta+v");
    // Let the paste's own camera move finish before the person moves the view.
    await page.waitForTimeout(3000);
    const record: string | undefined = await page.evaluate(() => {
      const ed = (window as any).__pairedEditor;
      const recs = ed.getCurrentPageShapes().filter((s: any) => s.meta.source?.kind === "record");
      recs.sort((a: any, b: any) => ed.getShapePageBounds(a).y - ed.getShapePageBounds(b).y);
      return recs[0]?.id;
    });
    if (!record) { check(`${label}: the pasted review became records`, false); continue; }
    await page.evaluate((id: string) => {
      const ed = (window as any).__pairedEditor, b = ed.getShapePageBounds(id), v = ed.getViewportPageBounds();
      // On a phone the person zooms in to read the record, which is then wider than the window.
      const phone = window.innerWidth < 600;
      if (phone) ed.setCamera({ ...ed.getCamera(), z: 1 });
      const v2 = ed.getViewportPageBounds();
      ed.centerOnPoint({ x: phone ? b.x + v2.w / 2 - 20 : b.x + b.w / 2, y: b.y + v2.h / 2 - 120 }, { animation: { duration: 0 } });
      (window as any).paired.select([]);
    }, record);
    await page.waitForTimeout(300);
    await page.evaluate((id: string) => { (window as any).paired.select([id]); (window as any).__pairedEditor.focus(); }, record);
    await page.waitForTimeout(1900);
    const shown = await page.evaluate((id: string) => {
      const ed = (window as any).__pairedEditor;
      const box = document.querySelector(".suggestions")?.getBoundingClientRect();
      const texts = [...document.querySelectorAll(".suggestions button")].map((b) => b.textContent ?? "");
      if (!box) return { texts, covers: [] as string[] };
      const tl = ed.screenToPage({ x: box.left, y: box.top }), br = ed.screenToPage({ x: box.right, y: box.bottom });
      const covers = ed.getCurrentPageShapes().filter((s: any) => {
        if (s.type === "arrow" || s.id === id || ed.hasAncestor(s, id) || ed.isShapeHidden(s)) return false;
        const b = ed.getShapePageBounds(s);
        return b.x < br.x && tl.x < b.maxX && b.y < br.y && tl.y < b.maxY;
      }).map((s: any) => s.id);
      return { texts, covers };
    }, record);
    await page.screenshot({ path: `${out}/stacked-${lang}-${viewport.width}.png` });
    const firstWanted = { fr: "Ce point est-il valable\u00a0?", de: "Ist dieser Punkt stichhaltig?", en: "Is this point valid?" }[lang];
    check(`${label}: the first record in the stack gets its suggestions, in its language`, shown.texts[0] === firstWanted, shown.texts);
    check(`${label}: they cover nothing`, shown.covers.length === 0, shown.covers);
    const first = page.locator(".suggestions button").first();
    if (await first.count()) {
      await first.click();
      await page.waitForTimeout(600);
      const made = await page.evaluate((id: string) => {
        const ed = (window as any).__pairedEditor;
        const ask = ed.getCurrentPageShapes().find((s: any) => s.meta.ask && (s.meta.targetIds ?? []).includes(id));
        if (!ask) return null;
        const a = ed.getShapePageBounds(ask);
        const under = ed.getCurrentPageShapes().filter((s: any) => {
          if (s.id === ask.id || s.type === "arrow" || ed.hasAncestor(s, ask.id) || ed.hasAncestor(ask, s.id) || s.type === "frame") return false;
          const b = ed.getShapePageBounds(s);
          return b.x < a.maxX && a.x < b.maxX && b.y < a.maxY && a.y < b.maxY;
        }).map((s: any) => s.id);
        const tl = ed.pageToScreen({ x: a.x, y: a.y }), br = ed.pageToScreen({ x: a.maxX, y: a.maxY });
        const inWindow = tl.x >= 0 && tl.y >= 0 && br.x <= window.innerWidth && br.y <= window.innerHeight;
        return { author: ask.meta.author, state: ask.meta.ask.state, under, inWindow };
      }, record);
      await page.screenshot({ path: `${out}/stacked-${lang}-${viewport.width}-chosen.png` });
      check(`${label}: the card it makes is in the window (item 194)`, made?.inWindow === true, made?.inWindow);
      check(`${label}: clicking it writes the person's card, sent as an ask, on top of nothing`, made?.author === "Human" && made.state === "waiting" && made.under.length === 0, made);
    }
    check(`${label}: no page errors`, errors.length === 0, errors);
    await context.close();
    server.stop();
    await new Promise((done) => setTimeout(done, 1000));
  }
} finally {
  await browser.close();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
