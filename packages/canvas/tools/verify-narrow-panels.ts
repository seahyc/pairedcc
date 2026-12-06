// Browser check for item 216: the feedback queue, properties and layers open on a narrow screen.
// Below 800 px the side panels used to be hidden whatever the person chose, so Menu → Feedback
// queue, Show properties, Show layers and pages, and the open-marks chip in the top bar did
// nothing on screen. On a phone (390 x 844, touch) and at 700 x 800, each must show its panel over
// the board, above the tool strip, inside the window (the layers at 700 sit beside it, as before);
// the close button and Escape close it; and with no panel open the board keeps the full width.
// Starts its own dev server (port 5277) unless PAIRED_URL is set:
//   node --import tsx tools/verify-narrow-panels.ts [screenshot dir]
import { launch, ready, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5277, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();

/** Where a panel is and whether it is what the person sees at the tool strip and at its middle. */
// Evaluated from a string: the page has no __name helper for functions named inside it.
const panelSeen = (p: any, sel: string) => p.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(sel)});
  if (!el || getComputedStyle(el).display === "none") return { shown: false };
  const r = el.getBoundingClientRect();
  const strip = document.querySelector(".tool-strip").getBoundingClientRect();
  const mid = el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  const overStrip = r.left < strip.right && r.right > strip.left ? el.contains(document.elementFromPoint(Math.max(r.left, strip.left) + 4, strip.top + strip.height / 2)) : true;
  return {
    shown: r.width > 100 && r.height > 200 && mid,
    inside: r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
    overStrip,
    box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
  };
})()`) as Promise<{ shown: boolean; inside?: boolean; overStrip?: boolean; box?: unknown }>;
const stageWidth = (p: any) => p.evaluate(() => { const r = document.querySelector(".canvas-stage")!.getBoundingClientRect(); return { left: r.left, right: innerWidth - r.right }; }) as Promise<{ left: number; right: number }>;

for (const size of [{ name: "phone", width: 390, height: 844, touch: true }, { name: "700", width: 700, height: 800, touch: false }]) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(`${base}/canvas/`);
  await ready(page);
  await page.waitForTimeout(800);
  const press = (sel: string) => (size.touch ? page.tap(sel, { timeout: 3000 }) : page.click(sel, { timeout: 3000 }));
  const menu = async (label: RegExp) => {
    await press("button[aria-haspopup='menu']");
    await page.waitForTimeout(250);
    await page.getByRole("menuitem", { name: label }).first()[size.touch ? "tap" : "click"]();
    await page.waitForTimeout(400);
  };
  const tag = `${size.name}:`;
  const closed = await stageWidth(page);
  check(`${tag} with no panel open, the board has the full width`, closed.left === 0 && closed.right === 0, closed);

  // The feedback queue from the menu; closed with its close button.
  await menu(/Feedback queue/);
  const fb = await panelSeen(page, ".right-panel");
  check(`${tag} Menu → Feedback queue shows the queue over the board, inside the window`, fb.shown && fb.inside === true, fb);
  check(`${tag} the queue is above the tool strip`, fb.overStrip === true, fb);
  await page.screenshot({ path: `${out}/narrow-panels-${size.name}-feedback.png` });
  // Before the fix the button is never visible; close the queue from the menu then, so the walk goes on.
  await press(".right-panel [aria-label='Close panel']").catch(() => menu(/Feedback queue/));
  await page.waitForTimeout(300);
  check(`${tag} its close button closes it`, !(await panelSeen(page, ".right-panel")).shown);

  // Properties from the menu; closed with Escape.
  await menu(/Show properties/);
  check(`${tag} Menu → Show properties shows the properties`, (await panelSeen(page, ".right-panel")).shown);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check(`${tag} Escape closes it`, !(await panelSeen(page, ".right-panel")).shown);

  // Layers and pages from the menu.
  await menu(/Show layers and pages/);
  const layers = await panelSeen(page, ".left-panel");
  check(`${tag} Menu → Show layers and pages shows them, inside the window`, layers.shown && layers.inside === true, layers);
  check(`${tag} the layers are above the tool strip`, layers.overStrip === true, layers);
  await page.screenshot({ path: `${out}/narrow-panels-${size.name}-layers.png` });
  if (size.width <= 520) {
    // Over the board on a phone: Escape closes them, like the right panel.
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check(`${tag} Escape closes the layers too`, !(await panelSeen(page, ".left-panel")).shown);
  } else {
    // From 521 to 800 px the layers sit beside the board, as before; their own button hides them.
    const stage = await stageWidth(page);
    check(`${tag} the layers sit beside the board, which makes room for them (as before)`, stage.left >= 180, stage);
    await press(".left-panel [aria-label='Hide layers']");
    await page.waitForTimeout(300);
    check(`${tag} Hide layers closes them`, !(await panelSeen(page, ".left-panel")).shown);
  }
  const after = await stageWidth(page);
  check(`${tag} and the board has the full width again`, after.left === 0 && after.right === 0, after);

  // The open-marks chip: a comment on the person's card makes one open mark.
  if (size.touch) {
    await page.evaluate(() => {
      const w = window as any;
      const made = w.paired.create({ kind: "note", x: 60, y: 420, width: 260, text: "Ask the neighbours about the hedge" });
      w.paired.select([typeof made === "string" ? made : made.id]);
    });
    await page.keyboard.press("c");
    await page.waitForTimeout(300);
    await page.keyboard.type("Before Saturday");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    await page.evaluate(() => void (window as any).__pairedEditor.selectNone());
    await page.waitForSelector(".marks-counter");
    await press(".marks-counter");
    await page.waitForTimeout(400);
    const chip = await panelSeen(page, ".right-panel");
    check(`${tag} the open-marks chip shows the feedback queue`, chip.shown, chip);
    const listed = await page.evaluate(() => document.querySelector(".right-panel")?.textContent?.includes("Before Saturday") ?? false);
    check(`${tag} and the queue it shows lists the comment`, chip.shown && listed);
    await page.screenshot({ path: `${out}/narrow-panels-${size.name}-chip.png` });
    // Going to the comment from the queue gets the sheet out of the way of what it went to.
    await press(".right-panel .feedback-jump").catch(() => undefined);
    await page.waitForTimeout(500);
    const went = await page.evaluate(`(() => {
      const e = window.__pairedEditor, id = e.getSelectedShapeIds()[0];
      if (!id) return { selected: false };
      const b = e.getShapePageBounds(id), a = e.pageToScreen({ x: b.x, y: b.y }), c = e.pageToScreen({ x: b.maxX, y: b.maxY });
      return { selected: true, x: a.x, y: a.y, right: c.x, bottom: c.y };
    })()`) as { selected: boolean; x?: number; y?: number; right?: number; bottom?: number };
    const sheet = await panelSeen(page, ".right-panel");
    check(`${tag} going to the comment from the queue closes the sheet and shows the comment`, !sheet.shown && went.selected && went.x! >= 0 && went.right! <= size.width && went.y! >= 44 && went.bottom! <= size.height, { sheet: sheet.shown, went });
  }
  check(`${tag} no page errors`, errors.length === 0, errors);
  await ctx.close();
}

// Desktop unchanged: at 1440 the panel opens beside the board, which makes room for it.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${base}/canvas/`);
  await ready(page);
  await page.waitForTimeout(500);
  await page.click("button[aria-haspopup='menu']");
  await page.waitForTimeout(250);
  await page.getByRole("menuitem", { name: /Feedback queue/ }).first().click();
  await page.waitForTimeout(400);
  const fb = await panelSeen(page, ".right-panel");
  const stage = await stageWidth(page);
  check("1440: the queue opens beside the board, which leaves room for it (as before)", fb.shown && stage.right >= 230, { fb, stage });
  await ctx.close();
}
await browser.close();
server?.stop();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
