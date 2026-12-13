import { store } from "../state/store";
import type { OpenItem } from "../state/persistence";
import { st } from "../lib/style";
import ui from "../styles/ui.module.css";

/**
 * Offers to pick back up a challenge this tab left open — mid-attempt, or an
 * all-green run still waiting on its hard/easy rating. The second case used
 * to be unrecoverable: the pass never reached mem or the review log until the
 * rating landed, so a reload between the two lost the review outright and
 * left the passing draft to be handed back on the item's next rotation. See
 * OpenItem in state/persistence and enterItem in state/store.
 *
 * Shown on whichever view the URL names for the record's mode (home for a
 * review, the concept's own lesson page for practice or intro) — taking the
 * offer just re-enters the item, which is the same restore every other path
 * back to it gets.
 */
export function ResumeBanner({ record, title }: { record: OpenItem; title: string }) {
  const status = record.passed
    ? "the pass is waiting on its rating"
    : "you left it mid-attempt";
  return (
    <div
      data-testid="resume-banner"
      style={st(
        "display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:var(--surface);border:1px solid var(--line);box-shadow:inset 3px 0 0 var(--ac);border-radius:var(--r-card);padding:12px 16px;margin-bottom:22px",
      )}
    >
      <span style={st("font-size:13px;color:var(--ink)")}>
        You left {title} open — {status}.
      </span>
      <span className={ui.flex1} />
      <button
        data-testid="resume-open-item"
        autoFocus
        className="hbright"
        onClick={store.resumeOpenItem}
        style={st(
          "background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:650",
        )}
      >
        Resume
      </button>
      <button
        data-testid="dismiss-open-item"
        className={`hbtn ${ui.ghostBtn}`}
        onClick={store.dismissOpenItem}
      >
        Not now
      </button>
    </div>
  );
}
