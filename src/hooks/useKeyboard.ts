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
export function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = store.state;
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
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
        'textarea, input, [contenteditable="true"], .cm-editor',
      );
      if (e.key === "Escape") {
        if (s.helpOpen) return store.closeHelp();
        if (s.settingsOpen) return store.closeSettings();
        if (s.mapOpen) return store.closeMap();
        if (!typing && s.view !== "home") store.goHome();
        return;
      }
      if (typing) return;
      if (e.key === "Enter") {
        // A focused control activates itself on Enter. Without this the global
        // shortcut fires too, so tabbing to any button on home and pressing
        // Enter ran that button AND started the session.
        if ((e.target as HTMLElement | null)?.closest?.('a, button, [role="button"]'))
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
      if (e.key === "m" || e.key === "M") return store.toggleMap();
      if (s.view === "challenge" && (e.key === "1" || e.key === "2" || e.key === "3")) {
        store.revealHint(Number(e.key));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
