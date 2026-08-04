import { store } from "../../state/store";
import { st } from "../../lib/style";
import ui from "../../styles/ui.module.css";

// Shown after an all-green review run, so the learner rates their recall before
// getting credit. If the pass leaned on hints or retries we still collect the
// rating and put it in the review log, but it can't reach the interval any
// more. Assisted recall schedules a short confirmation however it felt.
//
// The note used to promise "×1.3", which is what SM-2 literally did. FSRS has
// no multiplier. "Felt easy" grades the review Easy rather than Good, and how
// far that stretches the next interval depends on the concept's own stability
// and difficulty, so any fixed number here would be a lie. We say which way it
// goes and leave the arithmetic to the outcome line, which reports the real
// before and after.
export function RateBar() {
  const capped = store.reviewCapped();
  return (
    <div
      data-testid="rate-bar"
      className={ui.reviewBar}
      style={st(
        "background:rgba(86,212,200,0.06);border-bottom:1px solid rgba(86,212,200,0.3)",
      )}
    >
      <span style={st("font-size:13px;font-weight:600;color:#e6edf3")}>
        All green. Rate the recall:
      </span>
      <button
        data-testid="rate-hard"
        autoFocus
        className={`${ui.ghostBtn} hbtn`}
        onClick={() => store.rate(false)}
      >
        Pass — felt hard
      </button>
      <button
        data-testid="rate-easy"
        className={`${ui.ghostBtn} hbtn`}
        onClick={() => store.rate(true)}
      >
        Pass — felt easy {!capped && <span style={st("color:#8b949e")}>longer</span>}
      </button>
      <span data-testid="rate-note" className={`${ui.monoMuted105} ${ui.reviewBarNote}`}>
        {capped
          ? "assisted recall — the rating is recorded but can't stretch the interval"
          : "easy stretches the next interval further than a plain pass"}
      </span>
    </div>
  );
}
