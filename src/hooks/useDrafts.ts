import { store } from "../state/store";
import type { Item } from "../types";

// Small binding used by the panes that own a text buffer (predict textarea,
// CM fallback). The editor buffer itself is kept off reactive state — see store.
// Writes go through the item's versioned draft key, so a rewritten item never
// silently reuses (or clobbers) a draft from its previous revision.
export function useDrafts() {
  return {
    draftFor: (it: Item) => store.draftFor(it),
    setDraft: (it: Item, code: string) => store.setDraft(store.draftKeyOf(it), code),
  };
}
