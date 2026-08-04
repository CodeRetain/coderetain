import type { Text } from "@codemirror/state";
import type { Diagnostic } from "@codemirror/lint";
import type { CodeDiagnostic } from "../types";

// Compiler diagnostics are 1-based line/column with a character length; the
// editor wants absolute document offsets. Translating between them is the only
// part of the inline-marker path that can be wrong in an interesting way, so
// it lives here as a pure function over a CodeMirror Text and is tested in
// node. Everything else is a dispatch (see hooks/useCodeMirror).

/** A diagnostic the compiler could not place (line 0) has no marker to draw. */
const isPlaced = (d: CodeDiagnostic) => d.line >= 1;

/**
 * Map diagnostics onto the document they were produced from. Positions past
 * the end of a line or of the document are clamped rather than dropped: the
 * learner may have typed since the run, and a marker in roughly the right
 * place beats a crash or a silent disappearance.
 */
export function toEditorDiagnostics(
  doc: Text,
  diags: readonly CodeDiagnostic[],
): Diagnostic[] {
  return diags.filter(isPlaced).map((d) => {
    const line = doc.line(Math.min(d.line, doc.lines));
    const from = Math.min(line.from + Math.max(d.col - 1, 0), line.to);
    // zero-length diagnostics still need a visible span, so cover one char
    const to = Math.min(doc.length, Math.max(from + d.length, from + 1));
    return {
      from,
      to,
      severity: "error" as const,
      source: `TS${d.code}`,
      message: d.message,
    };
  });
}
