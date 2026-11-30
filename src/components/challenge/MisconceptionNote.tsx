import { store, useStore } from "../../state/store";
import { st, MONO } from "../../lib/style";
import { Inline } from "../lesson/RichText";
import ui from "../../styles/ui.module.css";

/**
 * What the miss looked like, when the content can say.
 *
 * "Incorrect." is the least useful true sentence a grader can produce. This is
 * the other half of it: the belief the answer points at, in the learner's own
 * terms, and the correction.
 *
 * Two rules the copy has to keep. Ambiguous evidence says "Possible issue"
 * rather than asserting — a wrong answer usually means "not sure", and telling
 * someone they hold a misconception they do not is worse than saying nothing.
 * And a belief seen more than once says so and offers an item built to catch
 * it, because "you keep believing this" is only useful with something to do
 * about it.
 */
export function MisconceptionNote() {
  const s = useStore();
  const hit = s.misconception;
  if (!hit || s.passed) return null;
  const seen = store.misconceptionSeen(hit.id);
  const target = seen >= 1 ? store.practiceTargetFor(hit.id) : null;

  return (
    <div
      data-testid="misconception-note"
      style={st(
        "margin:0 0 14px;padding:11px 13px;background:var(--surface-2);border:1px solid var(--line);border-left:3px solid var(--overdue);border-radius:6px",
      )}
    >
      <div
        style={st(
          `font-family:${MONO};font-size:10.5px;letter-spacing:0.6px;text-transform:uppercase;color:var(--muted)`,
        )}
      >
        {hit.confident ? "This looks like" : "Possible issue"}
      </div>
      <p
        data-testid="misconception-note-belief"
        style={st(
          "margin:5px 0 0;font-size:13.5px;font-weight:650;line-height:1.5;text-wrap:pretty",
        )}
      >
        <Inline text={hit.note} />
      </p>
      <p
        style={st(
          "margin:6px 0 0;font-size:13px;line-height:1.6;color:var(--body);text-wrap:pretty",
        )}
      >
        <Inline text={hit.fix} />
      </p>
      {seen >= 1 && (
        <div
          style={st(
            "display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px",
          )}
        >
          <span data-testid="misconception-recurrence" className={ui.monoMuted11}>
            {seen === 1
              ? "seen once before"
              : `seen ${seen} times before — this one keeps coming back`}
          </span>
          {target && (
            <button
              data-testid="misconception-practice"
              className={`hbtn ${ui.ghostBtn}`}
              onClick={() => store.practiceMisconception(hit.id)}
            >
              Practice this
            </button>
          )}
        </div>
      )}
    </div>
  );
}
