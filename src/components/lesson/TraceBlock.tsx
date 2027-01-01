import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import type { LessonBlock, TraceLane } from "../../types";
import { laneStates, traceLogs, type LaneValue } from "../../lib/trace";
import { Inline } from "./RichText";
import ui from "../../styles/ui.module.css";
import css from "../../styles/visuals.module.css";

/** Code stepped one line at a time beside the state each line changes. The
 * steps are content, calibrated by the selftest against the real runtime, so
 * nothing runs here. */
export function TraceBlock({
  b,
  n,
}: {
  b: Extract<LessonBlock, { kind: "trace" }>;
  n: number;
}) {
  const [at, setAt] = useState(0);
  const next = useRef<HTMLButtonElement>(null);
  const noteId = useId();
  const states = useMemo(() => laneStates(b), [b]);
  const total = b.steps.length;

  const step = b.steps[at];
  const shown = states[at];
  const go = (to: number) => setAt(Math.max(0, Math.min(total - 1, to)));

  // For the controls that go away when used. The arrow keys work from Next.
  const goAndFocus = (to: number) => {
    // at once, not a frame later: a key pressed in between would be lost
    flushSync(() => go(to));
    next.current?.focus();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    go(at + (e.key === "ArrowRight" ? 1 : -1));
  };

  return (
    <div
      role="group"
      aria-label={`Code example ${n}, step by step`}
      className={css.frame}
      data-testid="trace"
      onKeyDown={onKey}
    >
      <ol className={css.phases} aria-label="Phases">
        {b.phases.map((p, i) => (
          <li
            key={p}
            className={i === step.phase ? css.phaseNow : undefined}
            aria-current={i === step.phase ? "step" : undefined}
          >
            {p}
          </li>
        ))}
      </ol>
      <div className={css.split}>
        <pre className={css.code}>
          {b.code.split("\n").map((line, i) => (
            <span
              key={i}
              className={`${css.line} ${step.line === i + 1 ? css.lineNow : ""}`}
              aria-current={step.line === i + 1 ? "true" : undefined}
              // a wrapped line hangs under its own indent
              style={{ paddingLeft: `calc(${line.search(/\S|$/) + 2}ch + 14px)` }}
            >
              {line.trim() || " "}
              {"\n"}
            </span>
          ))}
        </pre>
        <div className={css.controls}>
          <p id={noteId} className={css.note} role="status" aria-live="polite">
            <Inline text={step.note} />
          </p>
          <div className={css.buttons}>
            <button
              className={`hbtn ${ui.ghostBtn}`}
              aria-disabled={at === 0}
              onClick={() => go(at - 1)}
            >
              Back
            </button>
            <button
              ref={next}
              className={`hbright ${ui.accentBtn}`}
              // a live region says nothing about the text it arrives with
              aria-describedby={at === 0 ? noteId : undefined}
              aria-disabled={at === total - 1}
              onClick={() => go(at + 1)}
            >
              Next
            </button>
            <span className={ui.meta}>
              step {at + 1} of {total}
            </span>
          </div>
        </div>
        <div className={css.lanes}>
          {b.lanes.map((lane) => (
            <Lane
              key={lane.id}
              lane={lane}
              value={shown[lane.id]}
              lit={step.lit?.includes(lane.id) ?? false}
              onClick={step.click ? () => goAndFocus(at + 1) : undefined}
            />
          ))}
        </div>
      </div>
      <div role="log" aria-label="Console output" className={css.console}>
        <div className={ui.label}>console</div>
        {traceLogs({ steps: b.steps.slice(0, at + 1) }).map((line, i) => (
          <div key={i} className={css.logRow}>
            {line}
          </div>
        ))}
      </div>
    </div>
  );
}

function Lane({
  lane,
  value,
  lit,
  onClick,
}: {
  lane: TraceLane;
  value: LaneValue | undefined;
  lit: boolean;
  onClick?: () => void;
}) {
  return (
    <div
      className={`${css.lane} ${lit ? css.laneLit : ""} ${value === undefined ? css.laneNone : ""}`}
      data-lane={lane.id}
    >
      <div className={ui.label}>{lane.label}</div>
      <div className={css.value}>
        {value === undefined ? (
          <span className={css.none}>not yet</span>
        ) : Array.isArray(value) ? (
          value.length ? (
            <ol className={css.chips}>
              {value.map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ol>
          ) : (
            <span className={css.none}>empty</span>
          )
        ) : lane.show === "screen" ? (
          onClick ? (
            <button className={`hbtn ${css.screenLive}`} onClick={onClick}>
              {value}
            </button>
          ) : (
            <span className={css.screen}>{value}</span>
          )
        ) : (
          value
        )}
      </div>
      {lane.tag && value !== undefined && <div className={css.tag}>{lane.tag}</div>}
    </div>
  );
}
