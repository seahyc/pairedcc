// What else happens when the person picks something, registered by the features it belongs to
// (item 153: picking an answer that proposes an arrangement arranges the cards). A module with no
// imports, so registering never meets a half-loaded import cycle.
import type { Editor, TLShape } from "tldraw";

/** Called inside the pick's own change, so whatever a hook does undoes with the pick in one step. */
export const pickHooks: ((editor: Editor, picked: TLShape[]) => void)[] = [];
