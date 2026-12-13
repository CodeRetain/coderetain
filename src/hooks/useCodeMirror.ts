import { useEffect, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { onIdle } from "../lib/idle";
import type { CodeDiagnostic } from "../types";

// CM6 plus the lezer parsers is the largest single thing the app depends on and
// only the challenge screen ever shows an editor, so ./codemirror is a chunk of
// its own. The promise is cached at module scope: whoever asks first pays for
// the fetch, every later mount resolves from memory.
let pending: Promise<typeof import("./codemirror")> | null = null;
export const loadEditor = (): Promise<typeof import("./codemirror")> =>
  (pending ??= import("./codemirror").catch((err: unknown) => {
    // don't cache a flaky network: the next mount gets a fresh attempt
    pending = null;
    throw err;
  }));

/**
 * Fetch the editor chunk from a screen a challenge is one click away from, so
 * the click finds it in memory and the pane is never briefly blank. Call it
 * with `when` false where that isn't true of the render: a first-time visitor
 * who reads the home page and leaves should never download an editor. The
 * fetch waits for idle so it never competes with the paint that asked for it.
 */
export function useWarmEditor(when = true): void {
  useEffect(() => {
    if (!when) return;
    onIdle(() => {
      void loadEditor().catch(() => {
        /* the challenge screen retries, and falls back to the textarea */
      });
    });
  }, [when]);
}

/** Draw diagnostics through the lazy chunk, so @codemirror/lint never reaches
 * the entry bundle. A null view is the pre-load state and simply has nothing to
 * mark yet; the create path redraws once it has one. */
function draw(view: EditorView | null, diagnostics: readonly CodeDiagnostic[]): void {
  if (!view) return;
  void loadEditor().then(({ applyDiagnostics }) => applyDiagnostics(view, diagnostics));
}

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
export function useCodeMirror({
  itemKey,
  epoch,
  doc,
  typescript,
  diagnostics,
  onRun,
  onChange,
}: Args) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // Which item the editor failed for, not whether it ever did: the next item
  // renders the editor's mount point again in the same render that starts its
  // fresh attempt. Resetting a boolean from the effect instead loses the race
  // to a cached chunk, whose resolution runs before the reset re-renders.
  const attempt = `${itemKey}#${epoch}`;
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const failed = failedFor === attempt;
  // latest callbacks without re-instantiating the editor every render
  const cbs = useRef({ onRun, onChange, doc, diagnostics });
  cbs.current = { onRun, onChange, doc, diagnostics };

  useEffect(() => {
    let dropped = false;
    void loadEditor()
      .then(({ createEditor }) => {
        if (dropped || !parent.current) return;
        view.current = createEditor({
          parent: parent.current,
          doc: cbs.current.doc,
          typescript,
          onRun: () => cbs.current.onRun(),
          onChange: (d) => cbs.current.onChange(d),
        });
        // the editor arrives after the run that produced them on a cold chunk
        // fetch, so draw whatever is current instead of waiting for the next run
        draw(view.current, cbs.current.diagnostics);
      })
      .catch(() => {
        // a dead chunk fetch and a constructor throw are the same story to the
        // learner: no CM, use the textarea, keep the challenge gradable
        if (!dropped) setFailedFor(attempt);
      });
    return () => {
      dropped = true;
      view.current?.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey, epoch]);

  // Push the last run's diagnostics into the view. A view can only exist once
  // the chunk resolved, so the cached promise is already settled here and the
  // markers land in the same task.
  useEffect(() => {
    draw(view.current, diagnostics);
  }, [diagnostics, itemKey, epoch]);

  return { parent, failed };
}
