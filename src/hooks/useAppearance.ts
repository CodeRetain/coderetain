import { useSyncExternalStore } from "react";
import { currentAppearance, subscribeAppearance, type Appearance } from "../lib/theme";

/** The appearance preferences, re-rendering the caller when they change —
 * including changes made by another component, another tab, or the OS. */
export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribeAppearance, currentAppearance, currentAppearance);
}
