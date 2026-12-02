// Where the caret goes when a card with words is opened for editing (items 264 and 275).
// tldraw selects all the text, so the first key typed replaced the whole thought. A card opened
// by the pointer (a double-click or double-tap on it) puts the caret where it was clicked; one
// opened from the keyboard (Enter on a selected card) puts it at the end, wherever the mouse
// happens to rest. An empty card (a new one) is selected whole, as before.
export type Caret = "all" | "point" | "end";
export type EditOpenedBy = "pointer" | "key";

export function editCaret(words: string, openedBy: EditOpenedBy, pointerOnCard: boolean): Caret {
  if (!words.trim()) return "all";
  return openedBy === "pointer" && pointerOnCard ? "point" : "end";
}
