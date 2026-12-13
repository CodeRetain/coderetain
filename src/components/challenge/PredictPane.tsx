import { useEffect, useRef, useState } from "react";
import { store, useStore } from "../../state/store";
import { useDrafts } from "../../hooks/useDrafts";
import type { PredictItem } from "../../types";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";

// Read-only source + a prediction textarea. Grading compares your typed lines
// against the captured console output, one per line, after the same `norm`
// the format note below describes — keep the two in step. The note starts
// closed because the dock's height comes out of the source window, which has
// to keep four readable lines on a phone; the textarea's description still
// carries it to screen readers while it is hidden.

const FORMAT_NOTE_ID = "predict-format-note";
export function PredictPane({ item }: { item: PredictItem }) {
  const s = useStore();
  const { setDraft } = useDrafts();
  const lines = item.code.split("\n").map((t, i) => ({ n: String(i + 1), t: t || " " }));

  const [formatOpen, setFormatOpen] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (ta.current) ta.current.value = store.draftFor(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.key, s.editorEpoch]);

  return (
    <>
      <div className={ui.paneShell}>
        <div className={ui.paneHead}>
          <span className={ui.monoMuted11}>{item.fileLabel}</span>
        </div>
        <div style={st("flex:1;min-height:0;overflow:auto;padding:12px 0")}>
          {lines.map((line, i) => (
            <div key={i} className={ui.codeRow}>
              <span className={ui.gutter}>{line.n}</span>
              <span className={ui.preOut}>{line.t}</span>
            </div>
          ))}
        </div>
      </div>
      <div
        style={st(
          "flex:none;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:var(--ed-bg)",
        )}
      >
        <div
          style={st(
            "display:flex;align-items:center;gap:10px;padding:7px 12px;border-bottom:1px solid var(--line-soft);background:var(--surface-2)",
          )}
        >
          <span className={ui.monoMuted11}>your prediction</span>
          <button
            type="button"
            className={ui.ghostBtn}
            aria-expanded={formatOpen}
            aria-controls={FORMAT_NOTE_ID}
            onClick={() => setFormatOpen((o) => !o)}
          >
            output format
          </button>
          <span className={ui.flex1} />
          <button
            className={`${ui.accentBtn} hbright`}
            onClick={() => void store.runTests()}
            disabled={s.running}
          >
            {s.running ? "running…" : "Check output"}{" "}
            <span className={ui.kbdAc}>⌘/Ctrl ↩</span>
          </button>
        </div>
        <textarea
          ref={ta}
          spellCheck={false}
          aria-label="Your predicted console output"
          aria-describedby={FORMAT_NOTE_ID}
          placeholder="first line printed goes on the first line"
          onChange={(e) => setDraft(item, e.target.value)}
          style={st(
            `display:block;width:100%;height:104px;resize:none;border:none;outline:none;background:var(--ed-bg);color:var(--ed-ink);font-family:${MONO};font-size:var(--efs,13px);line-height:1.7;padding:10px 14px`,
          )}
        />
        <p
          id={FORMAT_NOTE_ID}
          hidden={!formatOpen}
          className={ui.monoMuted11}
          style={st(
            "margin:0;padding:8px 12px;border-top:1px solid var(--line-soft);background:var(--surface-2);line-height:1.6",
          )}
        >
          One line per <code>console.log</code> call, in the order they print. Spaces at
          the start or end of a line don&apos;t matter, several spaces in a row count as
          one, and blank lines are skipped; everything else must match. Values print as{" "}
          <code>console.log</code> shows them here: strings without quotes, arrays as{" "}
          <code>[1, &apos;a&apos;]</code>, objects as <code>{"{ a: 1 }"}</code>, and
          several arguments separated by one space.
        </p>
      </div>
    </>
  );
}
