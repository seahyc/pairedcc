/**
 * Key hints in the person's own keys. Hints are written with Apple's symbols (⌘ ⇧ ⌫); on any
 * other keyboard they read Ctrl, Shift and Backspace, the keys printed there. The keyboard
 * handlers already accept Ctrl wherever they accept ⌘.
 */
type NavigatorLike = { platform?: string; userAgent?: string; userAgentData?: { platform?: string } };

export function isApple(nav: NavigatorLike): boolean {
  const platform = nav.userAgentData?.platform || nav.platform || "";
  if (platform) return /mac|iphone|ipad|ipod/i.test(platform);
  return /Mac OS X|Macintosh|iPhone|iPad|iPod/.test(nav.userAgent ?? "");
}

export function keyHint(text: string, apple: boolean): string {
  if (apple) return text;
  return text
    .replace(/⇧ ⌘ /g, "Ctrl Shift ")
    .replace(/⌘( ?)/g, (_m, space: string) => (space ? "Ctrl " : "Ctrl+"))
    .replace(/⇧ ?/g, "Shift ")
    .replace(/⌫/g, "Backspace");
}

const APPLE = typeof navigator === "undefined" ? true : isApple(navigator as NavigatorLike);

/** A hint for this browser's keyboard. */
export const keys = (text: string) => keyHint(text, APPLE);

/** A touch screen with no mouse or trackpad: hints say tap, and key caps mean nothing. */
export function touchOnly(matches: (query: string) => boolean): boolean {
  return matches("(hover: none) and (pointer: coarse)") && !matches("(any-pointer: fine)");
}

export const TOUCH =
  typeof window !== "undefined" && typeof window.matchMedia === "function" ? touchOnly((q) => window.matchMedia(q).matches) : false;

/** The first board's two lines on how to write and how to ask, in this device's terms. */
export function firstBoardLines(touch: boolean, apple: boolean) {
  return touch
    ? {
        write: "Double-tap anywhere, or tap Write. Pink handwriting is you.",
        ask: "End it with a question mark and I answer under it when you finish writing. For anything else, tap it and tap ✦ Ask. Lavender is me. Then pick, cross out, or write the next thing.",
      }
    : {
        write: "Double-click anywhere, or press N. Pink handwriting is you.",
        ask: keyHint("End it with a question mark and I answer under it when you finish writing. For anything else, press ⌘↵. Lavender is me. Then pick (P), cross out (X), or write the next thing.", apple),
      };
}

// The ask line as shipped before the card became the question (7cc29ef). Boards laid out then
// still hold it.
const OLD_ASK = {
  touch: "Then tap it and tap ✦ Ask. I answer beside it in a few lines; lavender is me. After that you pick, cross out or comment, and ask again.",
  keys: "Then select it and press ⌘↵ to ask. I answer beside it in a few lines; lavender is me. After that you pick (P), cross out (X) or comment (C), and ask again.",
};
const HINTS = { "How to write": "write", "How to ask": "ask" } as const;
const flat = (text: string) => text.replace(/\s+/g, " ").trim();
const SHIPPED = (() => {
  const lines = { write: new Set<string>(), ask: new Set<string>() };
  for (const touch of [true, false])
    for (const apple of [true, false]) {
      const l = firstBoardLines(touch, apple);
      lines.write.add(flat(l.write));
      lines.ask.add(flat(l.ask));
    }
  lines.ask.add(flat(OLD_ASK.touch));
  for (const apple of [true, false]) lines.ask.add(flat(keyHint(OLD_ASK.keys, apple)));
  return lines;
})();

/**
 * The first board's hint cards are written once, in the words of the device that laid the board
 * out, and saved with it. Shown on another device they would name keys it does not have (⌘↵ on a
 * phone) or tell a desktop to tap. A hint card still holding any shipped wording is shown in this
 * device's line (null: show the card as stored). The stored text is never changed, so two devices
 * never fight over it, and a hint the person edited is theirs.
 */
export function firstBoardHint(meta: { seed?: unknown; name?: unknown } | undefined, text: string, touch: boolean, apple: boolean): string | null {
  if (meta?.seed !== true || typeof meta.name !== "string" || !(meta.name in HINTS)) return null;
  const which = HINTS[meta.name as keyof typeof HINTS];
  if (!SHIPPED[which].has(flat(text))) return null;
  return firstBoardLines(touch, apple)[which];
}

/** The first board's lines for this browser. */
export const firstBoard = () => firstBoardLines(TOUCH, APPLE);

/** firstBoardHint for this browser. */
export const firstBoardHintHere = (meta: Parameters<typeof firstBoardHint>[0], text: string) => firstBoardHint(meta, text, TOUCH, APPLE);
