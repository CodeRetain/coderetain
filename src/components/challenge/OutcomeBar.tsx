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
  superseded: "Already done.",
};

// The result of a committed attempt. Lapsed/still-relearning are red + a ghost
// continue; the rest are green with the stability gain floating up. Layout
// comes from ui.reviewBar so the detail line and the continue button reflow
// instead of clipping on a phone.
export function OutcomeBar({
  outcome,
  continueLabel,
}: {
  outcome: Outcome;
  continueLabel: string;
}) {
  const bad = outcome.kind === "lapsed" || outcome.kind === "relearn";
  const wrap = bad
    ? "background:rgba(248,81,73,0.07);border-bottom:1px solid rgba(248,81,73,0.3)"
    : "background:rgba(63,185,80,0.07);border-bottom:1px solid rgba(63,185,80,0.3)";

  return (
    <div data-testid="outcome-bar" className={ui.reviewBar} style={st(wrap)}>
      <span
        data-testid="outcome-title"
        style={st(`font-size:13px;font-weight:650;color:${bad ? "#f85149" : "#3fb950"}`)}
      >
        {TITLE[outcome.kind]}
      </span>
      <span
        data-testid="outcome-detail"
        className={ui.reviewBarNote}
        style={st(`font-family:${MONO};font-size:11.5px;color:#9fb0c0`)}
      >
        {outcome.detail}
      </span>
      {outcome.gain && (
        <span
          style={st(
            `font-family:${MONO};font-size:11.5px;font-weight:700;color:var(--ac,#56d4c8);animation:crFloat 2.4s ease-out both`,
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
            "display:inline-flex;align-items:center;gap:8px;background:#161c24;border:1px solid #5f6a79;color:#dbe4ee;border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:600",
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
            "display:inline-flex;align-items:center;gap:8px;background:var(--ac,#56d4c8);border:1px solid var(--ac,#56d4c8);color:#0b1016;border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:650",
          )}
        >
          {continueLabel} <span className={ui.kbdAc}>↩</span>
        </button>
      )}
    </div>
  );
}
