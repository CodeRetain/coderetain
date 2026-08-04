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
  HighlightStyle,
  syntaxHighlighting,
  indentOnInput,
  bracketMatching,
} from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { lintGutter, setDiagnostics } from "@codemirror/lint";
import { toEditorDiagnostics } from "../lib/diagnostics";
import type { CodeDiagnostic } from "../types";

// Every CM6 and lezer import in the app is funnelled through this module so
// the whole editor stack lands in one chunk that useCodeMirror pulls on
// demand. Nothing here may be imported statically from the app graph.

// Both the chrome and the highlighting are written in --ed-* tokens rather
// than literals, so one theme object serves light and dark: theme.css
// re-points every token and the editor follows without a remount. This is
// also why oneDark is gone — it hardcodes its palette.
const theme = EditorView.theme({
  "&": { backgroundColor: "var(--ed-bg)", fontSize: "inherit", height: "100%" },
  "&, .cm-content": { color: "var(--ed-ink)" },
  ".cm-scroller": { fontFamily: "var(--mono)", lineHeight: "1.6" },
  ".cm-gutters": {
    backgroundColor: "var(--ed-bg)",
    color: "var(--ed-gutter)",
    borderRight: "1px solid var(--line-soft)",
  },
  ".cm-activeLine": { backgroundColor: "var(--ac-wash)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--ed-punct)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--ed-ink)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
    { backgroundColor: "var(--ac-wash-strong)" },
  ".cm-selectionMatch": { backgroundColor: "var(--ac-wash)" },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--ac-wash)",
    outline: "1px solid var(--ac-border)",
  },
  ".cm-lintRange-error": { backgroundColor: "var(--ed-bugline)" },
});

const highlight = HighlightStyle.define([
  {
    tag: [t.keyword, t.moduleKeyword, t.controlKeyword, t.operatorKeyword],
    color: "var(--ed-kw)",
  },
  { tag: [t.definitionKeyword, t.modifier, t.self], color: "var(--ed-kw)" },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName)],
    color: "var(--ed-fn)",
  },
  { tag: [t.definition(t.function(t.variableName))], color: "var(--ed-fn)" },
  { tag: [t.className, t.typeName, t.namespace], color: "var(--ed-fn)" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "var(--ed-lit)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--ed-lit)" },
  {
    tag: [t.comment, t.lineComment, t.blockComment],
    color: "var(--ed-comment)",
    fontStyle: "italic",
  },
  { tag: [t.punctuation, t.separator, t.bracket, t.operator], color: "var(--ed-punct)" },
  { tag: [t.variableName, t.propertyName, t.attributeName], color: "var(--ed-ink)" },
  { tag: t.invalid, color: "var(--fail)" },
  { tag: t.strong, fontWeight: "600" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.link, textDecoration: "underline" },
]);

export interface CreateEditorArgs {
  parent: HTMLElement;
  doc: string;
  /** TypeScript-runtime items get the TS dialect for correct highlighting. */
  typescript?: boolean;
  onRun: () => void;
  onChange: (doc: string) => void;
}

export function createEditor({
  parent,
  doc,
  typescript,
  onRun,
  onChange,
}: CreateEditorArgs): EditorView {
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
        // the squiggle gutter is only ever fed by a compiling runtime, so
        // worker-js items don't pay for the extra column
        ...(typescript ? [lintGutter()] : []),
        highlightSpecialChars(),
        history(),
        drawSelection(),
        indentOnInput(),
        bracketMatching(),
        syntaxHighlighting(highlight, { fallback: true }),
        highlightActiveLine(),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        javascript({ typescript: !!typescript }),
        theme,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChange(u.state.doc.toString());
        }),
      ],
    }),
  });
}

/**
 * Draw the last run's compiler diagnostics inline. Lives here rather than in
 * the hook so @codemirror/lint stays inside the lazy chunk — the hook holds a
 * view it can only have got from createEditor, so this is always loaded by the
 * time anything calls it.
 *
 * CM6's lint state maps its decorations through edits, so markers follow the
 * code the learner keeps typing: they stay put, and stale, until the next run
 * replaces them. An empty list is what clears the previous run.
 */
export function applyDiagnostics(
  view: EditorView,
  diagnostics: readonly CodeDiagnostic[],
): void {
  view.dispatch(
    setDiagnostics(view.state, toEditorDiagnostics(view.state.doc, diagnostics)),
  );
}
