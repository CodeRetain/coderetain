import { store } from "../state/store";
import type { Item } from "../types";

// Small binding used by the panes that own a text buffer (predict textarea,
// CM fallback). The editor buffer itself is kept off reactive state — see store.
export function useDrafts() {
  return {
    draftFor: (it: Item) => store.draftFor(it),
    setDraft: (key: string, code: string) => store.setDraft(key, code),
  };
}
