import { useEffect, useRef } from "react";
import { store, useStore } from "../../state/store";
import { useDrafts } from "../../hooks/useDrafts";
import type { PredictItem } from "../../types";
import { st, MONO } from "../../lib/style";

// Read-only source box + a prediction textarea. Grading compares your typed
// lines against the captured console output, one per line.
export function PredictPane({ item }: { item: PredictItem }) {
  const s = useStore();
  const { setDraft } = useDrafts();
  const lines = item.code.split("\n").map((t, i) => ({ n: String(i + 1), t: t || " " }));

  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (ta.current) ta.current.value = store.draftFor(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.key, s.editorEpoch]);

  return (
    <>
      <div style={st("flex:1;min-height:0;display:flex;flex-direction:column;border:1px solid #232a34;border-radius:9px;overflow:hidden;background:#0d1117")}>
        <div style={st("flex:none;display:flex;align-items:center;gap:10px;padding:7px 12px;border-bottom:1px solid #1c222b;background:#11161d")}>
          <span style={st(`font-family:${MONO};font-size:11px;color:#6e7681`)}>{item.fileLabel} · do not run it in your head twice — commit</span>
        </div>
        <div style={st("flex:1;min-height:0;overflow:auto;padding:12px 0")}>
          {lines.map((line, i) => (
            <div key={i} style={st(`display:flex;font-family:${MONO};font-size:12.5px;line-height:1.65`)}>
              <span style={st("flex:none;width:44px;padding-right:14px;text-align:right;color:#3d4550;user-select:none")}>{line.n}</span>
              <span style={st("white-space:pre;color:#cdd7e0")}>{line.t}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={st("flex:none;border:1px solid #232a34;border-radius:9px;overflow:hidden;background:#0d1117")}>
        <div style={st("display:flex;align-items:center;gap:10px;padding:7px 12px;border-bottom:1px solid #1c222b;background:#11161d")}>
          <span style={st(`font-family:${MONO};font-size:11px;color:#6e7681`)}>your prediction · one line per console.log</span>
          <span style={st("flex:1")} />
          <button className="hbright" onClick={() => void store.runTests()} disabled={s.running} style={st("display:inline-flex;align-items:center;gap:8px;background:var(--ac,#56d4c8);border:1px solid var(--ac,#56d4c8);color:#0b1016;border-radius:6px;padding:3px 12px;font-size:12px;font-weight:650")}>
            {s.running ? "running…" : "Check output"} <span style={st(`font-family:${MONO};font-size:10px;border:1px solid rgba(11,16,22,0.4);border-radius:4px;padding:0 5px;line-height:1.6`)}>⌘/Ctrl ↩</span>
          </button>
        </div>
        <textarea
          ref={ta}
          spellCheck={false}
          aria-label="Your predicted console output"
          placeholder="first line printed goes on the first line"
          onChange={(e) => setDraft(item.key, e.target.value)}
          style={st(`display:block;width:100%;height:104px;resize:none;border:none;outline:none;background:#0d1117;color:#e6edf3;font-family:${MONO};font-size:var(--efs,13px);line-height:1.7;padding:10px 14px`)}
        />
      </div>
    </>
  );
}
