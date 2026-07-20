import { useEffect } from "react";
import { store } from "../state/store";

// Global shortcut handling, ported straight from the prototype's onKey. The
// typing guard is the important bit: inside an editor only Cmd/Ctrl-Enter and
// Esc get through.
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
      if (e.key === "Escape") {
        if (s.helpOpen) return store.closeHelp();
        if (s.mapOpen) return store.closeMap();
        if (s.view !== "home") store.goHome();
        return;
      }
      const t = e.target as HTMLElement | null;
      if (t?.closest?.('textarea, input, [contenteditable="true"], .cm-editor')) return;
      if (e.key === "?") {
        e.preventDefault();
        return store.toggleHelp();
      }
      if (e.key === "m" || e.key === "M") return store.toggleMap();
      if (e.key === "Enter") {
        if (s.view === "lesson") {
          e.preventDefault();
          store.startChallenge();
        } else if (s.view === "challenge" && s.outcome) {
          e.preventDefault();
          store.continueAfter();
        } else if (s.view === "home" && store.dueList().length) {
          e.preventDefault();
          store.startReviews();
        }
        return;
      }
      if (s.view === "challenge" && (e.key === "1" || e.key === "2" || e.key === "3")) {
        store.revealHint(Number(e.key));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
