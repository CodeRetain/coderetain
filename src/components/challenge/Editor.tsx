import { useEffect, useRef } from "react";
import { store, useStore } from "../../state/store";
import { useCodeMirror } from "../../hooks/useCodeMirror";
import type { EditorItem } from "../../types";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";

// Editor pane: CM6 when it mounts, a plain textarea if construction throws. The
// app stays fully gradable either way — the buffer flows to the store on change.
export function Editor({ item, typescript }: { item: EditorItem; typescript?: boolean }) {
  const s = useStore();
  const doc = store.draftFor(item);
  const { parent, failed } = useCodeMirror({
    itemKey: item.key,
    epoch: s.editorEpoch,
    doc,
    typescript,
    diagnostics: s.diagnostics,
    onRun: () => void store.runTests(),
    onChange: (d) => store.setDraft(store.draftKeyOf(item), d),
  });

  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (failed && ta.current) ta.current.value = store.draftFor(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed, item.key, s.editorEpoch]);

  return (
    <div className={ui.paneShell}>
      <div className={ui.paneHead}>
        <span className={ui.monoMuted11}>{item.fileLabel}</span>
        <span className={ui.flex1} />
        <button
          className="hghost"
          onClick={store.resetCode}
          style={st(
            "background:transparent;border:1px solid var(--line-strong);color:var(--muted);border-radius:6px;padding:3px 10px;font-size:11.5px",
          )}
        >
          Reset to stub
        </button>
        <button
          data-testid="run-tests"
          className={`${ui.accentBtn} hbright`}
          onClick={() => void store.runTests()}
          disabled={s.running}
        >
          {s.running ? "running…" : "Run tests"}{" "}
          <span className={ui.kbdAc}>⌘/Ctrl ↩</span>
        </button>
      </div>
      {failed ? (
        <textarea
          ref={ta}
          spellCheck={false}
          aria-label="Code editor (fallback)"
          defaultValue={doc}
          onChange={(e) => store.setDraft(store.draftKeyOf(item), e.target.value)}
          style={st(
            `flex:1;min-height:0;width:100%;resize:none;border:none;outline:none;background:var(--ed-bg);color:var(--ed-ink);font-family:${MONO};font-size:var(--efs,13px);line-height:1.6;padding:12px 14px;tab-size:2`,
          )}
        />
      ) : (
        <div ref={parent} style={st("flex:1;min-height:0;font-size:var(--efs,13px)")} />
      )}
    </div>
  );
}
