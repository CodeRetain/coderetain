import { useEffect, useRef } from "react";
import { store, useStore } from "../../state/store";
import { useCodeMirror } from "../../hooks/useCodeMirror";
import type { EditorItem } from "../../types";
import { st, MONO } from "../../lib/style";

// Editor pane: CM6 when it mounts, a plain textarea if construction throws. The
// app stays fully gradable either way — the buffer flows to the store on change.
export function Editor({ item }: { item: EditorItem }) {
  const s = useStore();
  const doc = store.draftFor(item);
  const { parent, failed } = useCodeMirror({
    itemKey: item.key,
    epoch: s.editorEpoch,
    doc,
    onRun: () => void store.runTests(),
    onChange: (d) => store.setDraft(item.key, d),
  });

  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (failed && ta.current) ta.current.value = store.draftFor(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed, item.key, s.editorEpoch]);

  return (
    <div style={st("flex:1;min-height:0;display:flex;flex-direction:column;border:1px solid #232a34;border-radius:9px;overflow:hidden;background:#0d1117")}>
      <div style={st("flex:none;display:flex;align-items:center;gap:10px;padding:7px 12px;border-bottom:1px solid #1c222b;background:#11161d")}>
        <span style={st(`font-family:${MONO};font-size:11px;color:#6e7681`)}>{item.fileLabel}</span>
        <span style={st("flex:1")} />
        <button className="hghost" onClick={store.resetCode} style={st("background:transparent;border:1px solid #2c3440;color:#8b949e;border-radius:6px;padding:3px 10px;font-size:11.5px")}>Reset to stub</button>
        <button className="hbright" onClick={() => void store.runTests()} disabled={s.running} style={st("display:inline-flex;align-items:center;gap:8px;background:var(--ac,#56d4c8);border:1px solid var(--ac,#56d4c8);color:#0b1016;border-radius:6px;padding:3px 12px;font-size:12px;font-weight:650")}>
          {s.running ? "running…" : "Run tests"} <span style={st(`font-family:${MONO};font-size:10px;border:1px solid rgba(11,16,22,0.4);border-radius:4px;padding:0 5px;line-height:1.6`)}>⌘/Ctrl ↩</span>
        </button>
      </div>
      {failed ? (
        <textarea
          ref={ta}
          spellCheck={false}
          aria-label="Code editor (fallback)"
          defaultValue={doc}
          onChange={(e) => store.setDraft(item.key, e.target.value)}
          style={st(`flex:1;min-height:0;width:100%;resize:none;border:none;outline:none;background:#0d1117;color:#e6edf3;font-family:${MONO};font-size:var(--efs,13px);line-height:1.6;padding:12px 14px;tab-size:2`)}
        />
      ) : (
        <div ref={parent} style={st("flex:1;min-height:0;font-size:var(--efs,13px)")} />
      )}
    </div>
  );
}
