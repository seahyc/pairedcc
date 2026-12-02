// Where the caret goes when a card is opened for editing (item 264). tldraw opens a card on a
// double-click (or Enter) with all its text selected, so the first key typed replaced the whole
// thought. A card with words keeps them: the caret goes where it was clicked, or at the end when
// the pointer is not on the card. An empty card (a new one) is selected whole, as before.
export type Caret = "all" | "point" | "end";

export function editCaret(words: string, pointerOnCard: boolean): Caret {
  if (!words.trim()) return "all";
  return pointerOnCard ? "point" : "end";
}
