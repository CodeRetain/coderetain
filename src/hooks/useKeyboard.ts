import { useEffect } from "react";
import { store } from "../state/store";
import { shortcutsEnabled } from "../lib/prefs";

// Global shortcut handling, ported straight from the prototype's onKey.
// Two accessibility rules shape the order below:
// - While focus is in an editor or input, only Cmd/Ctrl-Enter and panel-closing
//   Esc apply. Esc does NOT leave the challenge from inside the editor — the
//   editor's own Esc binding blurs it first (that's the escape hatch for
//   Tab-as-indent), and a second Esc from outside then navigates. One Esc
//   never destroys typing context.
// - Bare single-character shortcuts (?, m, 1-3) honour the "keyboard shortcuts"
//   toggle in settings (WCAG 2.1.4 — speech/switch users trigger them by
//   accident). Esc, Enter, and modifier combos are always active.
//
// A bare-key shortcut never fires as part of a chord. Cmd/Ctrl+1–3 is the
// browser switching tabs and Cmd+M is the OS minimising the window; the page
// still sees the keydown, and acting on it revealed hints on a live review —
// which is permanent, since a reveal sets the assistance level the review
// is logged at. AltGr is not a chord: Windows reports it as Ctrl+Alt, and some
// layouts type "?" with it.
const chorded = (e: KeyboardEvent): boolean =>
  (e.ctrlKey || e.metaKey || e.altKey) && !e.getModifierState?.("AltGraph");

export function handleKey(e: KeyboardEvent): void {
  // mid-composition keys belong to the IME, Enter and Esc included
  if (e.isComposing) return;
  const s = store.state;
  // help and settings are modal; the skill map is a drawer beside the view,
  // which stays usable with it open
  const modal = s.helpOpen || s.settingsOpen;
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
    if (modal) return;
    if (s.view === "challenge") {
      e.preventDefault();
      void store.runTests();
    } else if (s.view === "lesson") {
      e.preventDefault();
      void store.runExample();
    }
    return;
  }
  const typing = !!(e.target as HTMLElement | null)?.closest?.(
    'textarea, input, select, [contenteditable="true"], .cm-editor',
  );
  if (e.key === "Escape") {
    if (s.helpOpen) return store.closeHelp();
    if (s.settingsOpen) return store.closeSettings();
    if (s.mapOpen) return store.closeMap();
    if (!typing && s.view !== "home") store.goHome();
    return;
  }
  if (typing || chorded(e)) return;
  if (e.key === "Enter") {
    if (modal) return;
    // A focused control activates itself on Enter. Without this the global
    // shortcut fires too, so tabbing to any button on home and pressing
    // Enter ran that button AND started the session.
    if (
      (e.target as HTMLElement | null)?.closest?.('a, button, summary, [role="button"]')
    )
      return;
    if (s.view === "lesson") {
      e.preventDefault();
      store.startChallenge();
    } else if (s.view === "challenge" && s.outcome) {
      e.preventDefault();
      store.continueAfter();
    } else if (s.view === "home") {
      e.preventDefault();
      store.startSession();
    }
    return;
  }
  if (!shortcutsEnabled()) return;
  if (e.key === "?") {
    e.preventDefault();
    return store.toggleHelp();
  }
  if (modal) return;
  if (e.key === "m" || e.key === "M") return store.toggleMap();
  if (s.view === "challenge" && (e.key === "1" || e.key === "2" || e.key === "3")) {
    store.revealHint(Number(e.key));
  }
}

export function useKeyboard() {
  useEffect(() => {
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);
}
