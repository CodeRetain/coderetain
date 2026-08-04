import { useEffect, useState } from "react";
import { store, useStore } from "../../state/store";
import { useDrafts } from "../../hooks/useDrafts";
import type { CompareItem, CompareSide, Paragraph } from "../../types";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";
import { DebriefPanel } from "./DebriefPanel";

// Two versions of the same code plus claims about them. The learner commits to
// the one claim that holds; grading is a local comparison against the keyed
// option, and the expert explanation stays sealed until the answer is right.
// The selection persists under the item's versioned draft key like any draft —
// completion drops it, so a later cycle can't hand the answer back.

function Inline({ p }: { p: Paragraph }) {
  return (
    <>
      {p.map((part, i) =>
        part.code ? (
          <code
            key={i}
            style={st(
              `font-family:${MONO};font-size:11px;background:#161c24;border:1px solid #232a34;border-radius:4px;padding:0 4px;color:#8fd8cf;white-space:nowrap`,
            )}
          >
            {part.s}
          </code>
        ) : (
          <span key={i}>{part.s}</span>
        ),
      )}
    </>
  );
}

function SidePane({ side }: { side: CompareSide }) {
  const lines = side.code.split("\n").map((t, i) => ({ n: String(i + 1), t: t || " " }));
  return (
    <div className={ui.paneShell} style={st("flex:none")}>
      <div className={ui.paneHead}>
        <span className={ui.monoMuted11}>{side.label}</span>
      </div>
      <div style={st("overflow:auto;padding:10px 0;max-height:220px")}>
        {lines.map((line, i) => (
          <div key={i} className={ui.codeRow}>
            <span className={ui.gutter}>{line.n}</span>
            <span className={ui.preOut}>{line.t}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ComparePane({ item }: { item: CompareItem }) {
  const s = useStore();
  const { setDraft } = useDrafts();
  const [selected, setSelected] = useState(() => store.draftFor(item));
  useEffect(() => {
    setSelected(store.draftFor(item));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.key, s.editorEpoch]);

  const locked = s.passed || s.sessionDone;
  const choose = (id: string) => {
    if (locked) return;
    setSelected(id);
    setDraft(item, id);
  };

  return (
    <div
      style={st(
        "flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:12px",
      )}
    >
      <SidePane side={item.a} />
      <SidePane side={item.b} />

      <fieldset
        style={st(
          "border:1px solid #232a34;border-radius:9px;background:#0d1117;margin:0;padding:0;min-inline-size:0",
        )}
      >
        <legend className="visually-hidden">Which claim holds?</legend>
        <div
          style={st(
            "display:flex;align-items:center;gap:10px;padding:7px 12px;border-bottom:1px solid #1c222b;background:#11161d",
          )}
        >
          <span className={ui.monoMuted11}>
            one of these claims holds — commit to it, then check
          </span>
          <span className={ui.flex1} />
          <button
            className={`${ui.accentBtn} hbright`}
            onClick={() => void store.runTests()}
            disabled={s.running || !selected || locked}
          >
            Check answer <span className={ui.kbdAc}>⌘/Ctrl ↩</span>
          </button>
        </div>
        <div style={st("padding:8px 10px;display:flex;flex-direction:column;gap:2px")}>
          {item.options.map((o) => (
            <label
              key={o.id}
              style={st(
                `display:flex;gap:10px;align-items:baseline;padding:7px 10px;border-radius:6px;cursor:${locked ? "default" : "pointer"};border:1px solid ${selected === o.id ? "rgba(86,212,200,0.45)" : "transparent"};background:${selected === o.id ? "rgba(86,212,200,0.06)" : "transparent"}`,
              )}
            >
              <input
                type="radio"
                name={`compare-${item.key}`}
                value={o.id}
                checked={selected === o.id}
                disabled={locked}
                onChange={() => choose(o.id)}
                style={st("accent-color:var(--ac,#56d4c8);margin-top:2px;flex:none")}
              />
              <span style={st("font-size:13px;line-height:1.55;color:#b6c2cd")}>
                <Inline p={o.text} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {s.passed && <DebriefPanel title="why — the expert read" d={item.explain} />}
    </div>
  );
}
