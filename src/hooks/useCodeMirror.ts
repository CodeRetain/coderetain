import { useEffect, useRef, useState } from "react";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  highlightActiveLine,
} from "@codemirror/view";
import { EditorState, Prec } from "@codemirror/state";
import {
  defaultHighlightStyle,
  syntaxHighlighting,
  indentOnInput,
  bracketMatching,
} from "@codemirror/language";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { lintGutter, setDiagnostics } from "@codemirror/lint";
import { oneDark } from "@codemirror/theme-one-dark";
import { toEditorDiagnostics } from "../lib/diagnostics";
import type { CodeDiagnostic } from "../types";

const theme = EditorView.theme(
  {
    "&": { backgroundColor: "#0d1117", fontSize: "inherit", height: "100%" },
    ".cm-scroller": { fontFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace", lineHeight: "1.6" },
    ".cm-gutters": { backgroundColor: "#0d1117", borderRight: "1px solid #1c222b" },
    ".cm-activeLine": { backgroundColor: "rgba(86, 212, 200, 0.05)" },
    ".cm-activeLineGutter": { backgroundColor: "transparent" },
  },
  { dark: true },
);

interface Args {
  itemKey: string;
  epoch: number;
  doc: string;
  /** TypeScript-runtime items get the TS dialect for correct highlighting. */
  typescript?: boolean;
  /** Compiler diagnostics from the last graded run, drawn inline. */
  diagnostics: readonly CodeDiagnostic[];
  onRun: () => void;
  onChange: (doc: string) => void;
}

// Owns the CM6 instance lifecycle: recreate when the active item (or a reset)
// changes, tear down on unmount. Keeps the "which key is mounted" bookkeeping
// the prototype did by hand in one place.
export function useCodeMirror({ itemKey, epoch, doc, typescript, diagnostics, onRun, onChange }: Args) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [failed, setFailed] = useState(false);
  // latest callbacks without re-instantiating the editor every render
  const cbs = useRef({ onRun, onChange, doc });
  cbs.current = { onRun, onChange, doc };

  useEffect(() => {
    if (!parent.current) return;
    let v: EditorView;
    try {
      v = new EditorView({
        parent: parent.current,
        state: EditorState.create({
          doc: cbs.current.doc,
          extensions: [
            Prec.high(
              keymap.of([
                { key: "Mod-Enter", run: () => (cbs.current.onRun(), true) },
                // Tab indents (indentWithTab below), so Esc is the documented
                // way out of the editor — blur, then Tab moves normally. This
                // is what keeps Tab-as-indent from being a WCAG 2.1.2 keyboard
                // trap. The global handler ignores Esc while typing, so this
                // never also exits the challenge view.
                { key: "Escape", run: (view) => (view.contentDOM.blur(), true) },
              ]),
            ),
            // The app's primary input needs a name (WCAG 4.1.2); tabindex is
            // pinned to 0 so the editor is unambiguously in the tab order.
            EditorView.contentAttributes.of({
              "aria-label": "Code editor. Tab indents; press Escape to leave the editor.",
              tabindex: "0",
            }),
            lineNumbers(),
            highlightActiveLineGutter(),
            // the squiggle gutter is only ever fed by a compiling runtime, so
            // worker-js items don't pay for the extra column
            ...(typescript ? [lintGutter()] : []),
            highlightSpecialChars(),
            history(),
            drawSelection(),
            indentOnInput(),
            bracketMatching(),
            syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
            highlightActiveLine(),
            keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
            javascript({ typescript: !!typescript }),
            oneDark,
            theme,
            EditorView.updateListener.of((u) => {
              if (u.docChanged) cbs.current.onChange(u.state.doc.toString());
            }),
          ],
        }),
      });
    } catch {
      setFailed(true);
      return;
    }
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey, epoch]);

  // Push the last run's diagnostics into the view. CM6's lint state maps its
  // decorations through edits, so markers follow the code the learner keeps
  // typing — they stay put, and stale, until the next run replaces them.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.dispatch(setDiagnostics(v.state, toEditorDiagnostics(v.state.doc, diagnostics)));
  }, [diagnostics, itemKey, epoch]);

  return { parent, failed };
}
