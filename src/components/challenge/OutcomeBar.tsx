import { store } from "../../state/store";
import type { Outcome } from "../../engine/scheduler";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";

const TITLE: Record<Outcome["kind"], string> = {
  learned: "Learned.",
  reviewPass: "Retained.",
  practice: "Practice pass.",
  relearned: "Relearned.",
  corrective: "Back on schedule.",
  relearn: "Still relearning.",
  lapsed: "Lapsed.",
  missed: "Not it.",
  superseded: "Already done.",
};

// The result of a committed attempt. Lapsed/still-relearning/missed are red +
// a ghost continue; the rest are green with the stability gain floating up.
// Layout comes from ui.reviewBar so the detail line and the continue button
// reflow instead of clipping on a phone.
export function OutcomeBar({
  outcome,
  continueLabel,
}: {
  outcome: Outcome;
  continueLabel: string;
}) {
  const bad =
    outcome.kind === "lapsed" || outcome.kind === "relearn" || outcome.kind === "missed";
  const wrap = bad
    ? "background:var(--fail-wash);border-bottom:1px solid var(--fail-border)"
    : "background:var(--pass-wash);border-bottom:1px solid var(--pass-border)";

  return (
    <div data-testid="outcome-bar" className={ui.reviewBar} style={st(wrap)}>
      <span
        data-testid="outcome-title"
        style={st(
          `font-size:13px;font-weight:650;color:${bad ? "var(--fail)" : "var(--pass)"}`,
        )}
      >
        {TITLE[outcome.kind]}
      </span>
      <span
        data-testid="outcome-detail"
        className={ui.reviewBarNote}
        style={st(`font-family:${MONO};font-size:11.5px;color:var(--body)`)}
      >
        {outcome.detail}
      </span>
      {outcome.gain && (
        <span
          style={st(
            `font-family:${MONO};font-size:11.5px;font-weight:700;color:var(--ac-ink);animation:crFloat 2.4s ease-out both`,
          )}
        >
          {outcome.gain} stability
        </span>
      )}
      {bad ? (
        <button
          data-testid="outcome-continue"
          autoFocus
          className={`hbtn ${ui.reviewBarEnd} ${ui.btnWrapLabel}`}
          onClick={store.continueAfter}
          style={st(
            "display:inline-flex;align-items:center;gap:8px;background:var(--surface-2);border:1px solid var(--line-strong);color:var(--ink);border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:600",
          )}
        >
          {continueLabel} <span className={ui.kbdGh}>↩</span>
        </button>
      ) : (
        <button
          data-testid="outcome-continue"
          autoFocus
          className={`hbright ${ui.reviewBarEnd} ${ui.btnWrapLabel}`}
          onClick={store.continueAfter}
          style={st(
            "display:inline-flex;align-items:center;gap:8px;background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:650",
          )}
        >
          {continueLabel} <span className={ui.kbdAc}>↩</span>
        </button>
      )}
    </div>
  );
}
