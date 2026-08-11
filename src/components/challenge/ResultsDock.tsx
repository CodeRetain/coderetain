import { store, useStore } from "../../state/store";
import type { Item } from "../../types";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";
import { RateBar } from "./RateBar";
import { OutcomeBar } from "./OutcomeBar";

export function ResultsDock({ item }: { item: Item }) {
  const s = useStore();
  const isPredict = item.kind === "predict";
  const isCompare = item.kind === "compare";
  const res = s.results;

  let head: string;
  let headColor: string;
  if (s.timedOut) {
    head = "terminated at 2s — infinite loop suspected";
    headColor = "var(--fail)";
  } else if (res) {
    const passN = res.filter((r) => r.pass).length;
    const all = passN === res.length;
    headColor = all ? "var(--pass)" : "var(--fail)";
    head = isPredict
      ? all
        ? `output matches · ${passN}/${res.length} lines`
        : `${passN}/${res.length} lines match`
      : isCompare
        ? all
          ? "correct — the expert read is open above"
          : "not it yet"
        : `tests ${passN}/${res.length} passing`;
  } else if (s.passed) {
    // A restored review: the pass happened before a reload and the results
    // that proved it are gone, but the pass itself isn't in question — a
    // rerun would only repeat it. The rate bar below is waiting on the
    // rating, not on a fresh grade, so "not run yet" would read as a lie.
    head = "passed before the reload — rate it below";
    headColor = "var(--pass)";
  } else {
    head = isPredict
      ? "output check"
      : isCompare
        ? "answer check"
        : "tests — not run yet";
    headColor = "var(--muted)";
  }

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
          : "Done";

  // The dock's height lives in globals.css, not here: it answers to the
  // window's height, and an inline style cannot carry a media query.
  return (
    <div className="crResultsDock">
      <div
        style={st(
          "flex:none;display:flex;align-items:center;gap:12px;padding:8px 16px;border-bottom:1px solid var(--line-soft)",
        )}
      >
        <span
          data-testid="results-head"
          role="status"
          aria-live="polite"
          style={st(
            `font-family:${MONO};font-size:11.5px;font-weight:600;color:${headColor}`,
          )}
        >
          {head}
        </span>
        <span className={ui.flex1} />
        <span className={ui.monoMuted10}>
          {isCompare
            ? "graded locally · one claim is correct · wrong picks stay wrong, not explained"
            : "isolated Web Worker · 2s execution timeout · console captured"}
        </span>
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
              style={st("padding:7px 16px;border-bottom:1px solid var(--line-soft)")}
            >
              <div style={st("display:flex;align-items:baseline;gap:10px")}>
                <span
                  style={st(
                    `flex:none;font-family:${MONO};font-size:12px;font-weight:700;color:${r.pass ? "var(--pass)" : "var(--fail)"}`,
                  )}
                >
                  {r.pass ? "✓" : "✕"}
                </span>
                <span
                  style={st(`font-family:${MONO};font-size:12px;color:var(--ed-ink)`)}
                >
                  {name}
                </span>
                {r.pass && r.predict && (
                  <span
                    style={st(`font-family:${MONO};font-size:11.5px;color:var(--muted)`)}
                  >
                    {r.expected}
                  </span>
                )}
              </div>
              {hasDiff && (
                <div
                  style={st(
                    `margin:5px 0 2px 22px;display:flex;flex-direction:column;gap:2px;font-family:${MONO};font-size:11.5px;line-height:1.6`,
                  )}
                >
                  <div>
                    <span className={ui.resultKey}>
                      {r.predict ? "actual output" : "expected"}
                    </span>{" "}
                    <span style={st("color:var(--pass);white-space:pre-wrap")}>
                      {r.expected}
                    </span>
                  </div>
                  <div>
                    <span className={ui.resultKey}>
                      {r.predict ? "you predicted" : "received"}
                    </span>{" "}
                    <span style={st("color:var(--fail);white-space:pre-wrap")}>
                      {r.actual}
                    </span>
                  </div>
                </div>
              )}
              {!r.pass && r.error && (
                <div
                  style={st(
                    `margin:5px 0 2px 22px;font-family:${MONO};font-size:11.5px;color:var(--fail);white-space:pre-wrap`,
                  )}
                >
                  {r.error}
                </div>
              )}
              {r.logs && r.logs.length > 0 && (
                <div
                  style={st(
                    `margin:4px 0 2px 22px;font-family:${MONO};font-size:11px;color:var(--muted);white-space:pre-wrap`,
                  )}
                >
                  console: {r.logs.join(" · ")}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
