import { useEffect, useRef } from "react";
import { store, useStore } from "../../state/store";
import type { Item } from "../../types";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";
import { RateBar } from "./RateBar";
import { OutcomeBar } from "./OutcomeBar";

/* 13px functional marks, one family, one stroke weight. Text ✓/✕ sat on the
   baseline and read as punctuation next to the mono test names. */
function PassMark() {
  return (
    <svg className={ui.resultIcon} viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3.5 8.5l3 3 6-6.5"
        fill="none"
        stroke="var(--pass)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FailMark() {
  return (
    <svg className={ui.resultIcon} viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M4 4l8 8M12 4l-8 8"
        fill="none"
        stroke="var(--fail)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ResultsDock({ item }: { item: Item }) {
  const s = useStore();
  const isPredict = item.kind === "predict";
  const isCompare = item.kind === "compare";
  const res = s.results;

  // In the stacked layout the dock sits below the code, and on a phone that
  // is usually below the fold: Run was pressed and nothing on screen changed.
  // Bring the dock up when a run starts and again when its rows land. Side by
  // side the dock is always in view, and "nearest" then scrolls nothing.
  const dock = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (s.running || res) dock.current?.scrollIntoView({ block: "nearest" });
  }, [s.running, res]);

  const passN = res ? res.filter((r) => r.pass).length : 0;
  const allPass = !!res && passN === res.length;
  // the count is the headline and the state says what it counts. Before a run
  // there is no count to set large, so the band carries the state alone rather
  // than a placeholder standing in for a number nobody has produced yet.
  let count: string | null;
  let state: string;
  let rail: string;
  if (s.running) {
    // "live or paused is unmistakable" is the one thing a diagnostic surface
    // owes the person waiting on it, and the store already knew — the band
    // just never read it
    count = null;
    state = isCompare ? "grading the answer" : "running in the worker";
    rail = "var(--chrome-faint)";
  } else if (s.timedOut) {
    count = "2s";
    state = "terminated — infinite loop suspected";
    rail = "var(--fail-on-chrome)";
  } else if (res) {
    // a compare item has no ratio to set large, and a ✓ glyph standing in for
    // one is decoration — the rail and the sentence already carry the verdict
    count = isCompare ? null : `${passN}/${res.length}`;
    rail = allPass ? "var(--pass-on-chrome)" : "var(--fail-on-chrome)";
    state = isPredict
      ? "lines match"
      : isCompare
        ? allPass
          ? "correct — the expert read is open above"
          : "not it — the expert read is open above"
        : "tests passing";
  } else if (s.passed) {
    // A restored review: the pass happened before a reload and the results
    // that proved it are gone, but the pass itself isn't in question — a
    // rerun would only repeat it. The rate bar below is waiting on the
    // rating, not on a fresh grade, so "not run yet" would read as a lie.
    // No count either: the tally is exactly what the reload took.
    count = null;
    state = "passed before the reload — rate it below";
    rail = "var(--pass-on-chrome)";
  } else {
    count = null;
    rail = "var(--chrome-faint)";
    state = isPredict
      ? "output not checked yet"
      : isCompare
        ? "answer not checked yet"
        : "tests not run yet";
  }
  // the first failure, named in the band: this is the tie from run status to
  // the one assertion that explains it
  const firstFailIdx = res ? res.findIndex((r) => !r.pass) : -1;
  const firstFail = firstFailIdx < 0 ? undefined : res?.[firstFailIdx];
  const jumpToFirstFail = () => {
    const el = document.getElementById(`result-${firstFailIdx}`);
    if (!el) return;
    // the global reduced-motion rule only reaches CSS; a scripted smooth
    // scroll has to opt out on its own
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
    el.classList.add(ui.resultRowFocus);
    window.setTimeout(() => el.classList.remove(ui.resultRowFocus), 1400);
  };

  const showRate = s.passed && s.mode === "review" && !s.sessionDone && !s.outcome;
  const noRun = !res && !s.fatal && !s.passed;
  const noRunText = isPredict
    ? "type your prediction, then Check output (⌘/Ctrl ↩) — it runs the code once in the worker and compares line by line"
    : isCompare
      ? "read both versions, commit to the one claim that holds, then Check answer (⌘/Ctrl ↩) — graded locally, no code runs"
      : "⌘/Ctrl ↩ runs the suite · the stub fails as-is — that is the point";
  // the label states the destination continueAfter will actually take, because
  // both read the same answer
  const target = store.continueTarget();
  const continueLabel =
    target.kind === "review"
      ? `Next review (${target.due} due)`
      : target.kind === "new"
        ? `Learn ${target.concept.title}`
        : target.kind === "bounded-done"
          ? `Back to today's session (${target.remaining} still due)`
          : target.kind === "cold-next"
            ? `Test ${target.concept.title}`
            : target.kind === "walk-done"
              ? `Finish testing out (${target.clean}/${target.tested} clean)`
              : "Done";

  // The dock's height lives in globals.css, not here: it answers to the
  // window's height, and an inline style cannot carry a media query.
  return (
    <div ref={dock} className="crResultsDock" data-testid="results-dock">
      <div className={ui.runBand} style={st(`--rail:${rail}`)} aria-busy={s.running}>
        <span className={`${ui.runRail} ${s.running ? ui.runRailLive : ""}`} />
        {/* count and state are one live region: a screen reader should hear
            "2/5 tests passing", not two announcements it has to reassemble */}
        <span
          data-testid="results-head"
          role="status"
          aria-live="polite"
          className={ui.runHead}
        >
          {/* the space is a real text node, not the count's margin: this is
              one sentence, and margin does not survive textContent */}
          {count !== null && (
            <>
              <span className={ui.runCount}>{count}</span>{" "}
            </>
          )}
          <span className={ui.runState}>{state}</span>
        </span>
        <span className={ui.flex1} />
        {/* before a run the reassurance about how grading works is the most
            useful thing in this slot; after one, the failure is */}
        {firstFail ? (
          <button
            data-testid="jump-first-failure"
            className={ui.runJump}
            onClick={jumpToFirstFail}
          >
            first failure <b>{firstFail.name}</b>
          </button>
        ) : (
          <span className={ui.runNote}>
            {isCompare
              ? "graded locally · one claim is correct · the first check locks it, right or wrong"
              : "isolated Web Worker · 2s execution timeout · console captured"}
          </span>
        )}
      </div>

      {showRate && <RateBar />}
      {s.outcome && <OutcomeBar outcome={s.outcome} continueLabel={continueLabel} />}

      <div style={st("flex:1;min-height:0;overflow-y:auto")}>
        {noRun && (
          <div
            style={st(
              `padding:14px 16px;font-family:${MONO};font-size:11.5px;color:var(--muted);line-height:1.7`,
            )}
          >
            {noRunText}
          </div>
        )}
        {s.fatal && (
          <div
            role="alert"
            style={st(
              `padding:14px 16px;font-family:${MONO};font-size:12px;color:var(--fail)`,
            )}
          >
            {s.fatal}
          </div>
        )}
        {s.timedOut && (
          <div
            role="alert"
            style={st(
              `padding:10px 16px;font-family:${MONO};font-size:11.5px;color:var(--fail);border-bottom:1px solid var(--line-soft)`,
            )}
          >
            the worker was terminated at 2s and the app is fine — check for a loop that
            never exits
          </div>
        )}
        {(res ?? []).map((r, i) => {
          const name = r.name + (!r.pass && r.label ? ` · ${r.label}` : "");
          const hasDiff = !r.pass && r.expected !== undefined;
          return (
            <div
              key={i}
              id={`result-${i}`}
              data-result={r.pass ? "pass" : "fail"}
              className={`${ui.resultRow} ${r.pass ? "" : ui.resultRowFail}`}
            >
              {r.pass ? <PassMark /> : <FailMark />}
              <div className={ui.flex1} style={st("min-width:0")}>
                <div style={st("display:flex;align-items:baseline;gap:10px")}>
                  <span className={`${ui.resultName} ${r.pass ? ui.resultNamePass : ""}`}>
                    {/* the mark, the rail and the tint all say this in colour;
                        a screen reader gets none of them */}
                    <span className="visually-hidden">
                      {r.pass ? "passed: " : "failed: "}
                    </span>
                    {name}
                  </span>
                  {r.pass && r.predict && (
                    <span
                      style={st(
                        `font-family:${MONO};font-size:11.5px;color:var(--muted)`,
                      )}
                    >
                      {r.expected}
                    </span>
                  )}
                </div>
                {hasDiff && (
                  <div className={ui.evidence}>
                    {/* one element per pair, with the label a fixed-width
                        inline-block: the two values line up without a grid
                        flattening "expected 2" into one run of text */}
                    <div>
                      <span className={ui.evidenceKey}>
                        {r.predict ? "actual output" : "expected"}
                      </span>{" "}
                      <span className={ui.evidenceWant}>{r.expected}</span>
                    </div>
                    <div>
                      <span className={ui.evidenceKey}>
                        {r.predict ? "you predicted" : "received"}
                      </span>{" "}
                      <span className={ui.evidenceGot}>{r.actual}</span>
                    </div>
                  </div>
                )}
                {!r.pass && r.error && (
                  <div
                    style={st(
                      `margin-top:8px;font-family:${MONO};font-size:11.5px;color:var(--fail);white-space:pre-wrap;overflow-wrap:anywhere`,
                    )}
                  >
                    {r.error}
                  </div>
                )}
                {r.logs && r.logs.length > 0 && (
                  <div
                    style={st(
                      `margin-top:8px;font-family:${MONO};font-size:11px;color:var(--muted);white-space:pre-wrap`,
                    )}
                  >
                    console: {r.logs.join(" · ")}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
