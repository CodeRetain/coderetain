import { useEffect, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { onIdle } from "../lib/idle";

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

interface Args {
  itemKey: string;
  epoch: number;
  doc: string;
  /** TypeScript-runtime items get the TS dialect for correct highlighting. */
  typescript?: boolean;
  onRun: () => void;
  onChange: (doc: string) => void;
}

// Owns the CM6 instance lifecycle: recreate when the active item (or a reset)
// changes, tear down on unmount. Keeps the "which key is mounted" bookkeeping
// the prototype did by hand in one place.
export function useCodeMirror({ itemKey, epoch, doc, typescript, onRun, onChange }: Args) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [failed, setFailed] = useState(false);
  // latest callbacks without re-instantiating the editor every render
  const cbs = useRef({ onRun, onChange, doc });
  cbs.current = { onRun, onChange, doc };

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
      })
      .catch(() => {
        // a dead chunk fetch and a constructor throw are the same story to the
        // learner: no CM, use the textarea, keep the challenge gradable
        if (!dropped) setFailed(true);
      });
    return () => {
      dropped = true;
      view.current?.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey, epoch]);

  return { parent, failed };
}
