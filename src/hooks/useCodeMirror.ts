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
import { oneDark } from "@codemirror/theme-one-dark";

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
  onRun: () => void;
  onChange: (doc: string) => void;
}

// Owns the CM6 instance lifecycle: recreate when the active item (or a reset)
// changes, tear down on unmount. Keeps the "which key is mounted" bookkeeping
// the prototype did by hand in one place.
export function useCodeMirror({ itemKey, epoch, doc, onRun, onChange }: Args) {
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
              keymap.of([{ key: "Mod-Enter", run: () => (cbs.current.onRun(), true) }]),
            ),
            lineNumbers(),
            highlightActiveLineGutter(),
            highlightSpecialChars(),
            history(),
            drawSelection(),
            indentOnInput(),
            bracketMatching(),
            syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
            highlightActiveLine(),
            keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
            javascript(),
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

  return { parent, failed };
}
