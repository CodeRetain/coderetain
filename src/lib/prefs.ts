// Tiny local preferences that aren't part of exported progress state.

const SHORTCUTS_KEY = "coderetain-shortcuts";

/**
 * Single-key shortcuts (?, m, 1-3) can be turned off — WCAG 2.1.4: speech-input
 * and switch users trigger bare-character shortcuts by accident. Esc and
 * modifier combos (Cmd/Ctrl-Enter) stay active regardless.
 */
export function shortcutsEnabled(): boolean {
  try {
    return localStorage.getItem(SHORTCUTS_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setShortcutsEnabled(on: boolean): void {
  try {
    if (on) localStorage.removeItem(SHORTCUTS_KEY);
    else localStorage.setItem(SHORTCUTS_KEY, "off");
  } catch {
    /* private mode: stays session-default */
  }
}
