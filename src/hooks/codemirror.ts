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

// Every CM6 and lezer import in the app is funnelled through this module so
// the whole editor stack lands in one chunk that useCodeMirror pulls on
// demand. Nothing here may be imported statically from the app graph.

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

export interface CreateEditorArgs {
  parent: HTMLElement;
  doc: string;
  /** TypeScript-runtime items get the TS dialect for correct highlighting. */
  typescript?: boolean;
  onRun: () => void;
  onChange: (doc: string) => void;
}

export function createEditor({ parent, doc, typescript, onRun, onChange }: CreateEditorArgs): EditorView {
  return new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        Prec.high(
          keymap.of([
            { key: "Mod-Enter", run: () => (onRun(), true) },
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
          if (u.docChanged) onChange(u.state.doc.toString());
        }),
      ],
    }),
  });
}
