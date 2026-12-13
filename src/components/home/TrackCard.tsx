import { store, useStore } from "../../state/store";
import { conceptById, type TrackMeta } from "../../content/concepts";
import { st, trackVars } from "../../lib/style";
import { NavLink } from "../NavLink";
import ui from "../../styles/ui.module.css";

// One track, summarised as the choice it is: what it teaches, how far it has
// gone, and one button that continues it. The three-way "what's next" rule
// mirrors startSession's own — due first, then the prerequisite graph's
// recommendation, then the opening lesson for a track nobody has touched —
// so the card can never suggest work the rest of the app disagrees about.
export function TrackCard({ track: t }: { track: TrackMeta }) {
  useStore(); // subscribe: progress, due and the recommendation all read live store state
  const p = store.trackProgress(t.id);
  const due = store.dueList().filter((c) => c.track === t.id);
  const recommended = store.trackRecommendedNext(t.id);
  // startHereId always resolves and never carries a hard prerequisite
  // (asserted by meta.test.ts), so this branch never has to handle null.
  const startHere = conceptById(t.startHereId);
  const next = due[0] ?? recommended ?? startHere;
  const isDueNext = due.length > 0;

  const dueClause = p.due > 0 ? ` · ${p.due} due` : "";
  const progress = `${p.introduced}/${p.total} introduced · ${p.durable} durable${dueClause}`;

  const onContinue = () => {
    if (!next) return;
    // Opening a lesson from here is the commitment openLesson already reads
    // off a track page: new instruction should come from this track first.
    // Answering a review is not that commitment — the due queue is
    // cross-track on purpose, and what it happened to serve says nothing
    // about where the learner wants new material from. Focus moves on the
    // lesson branch only, so a review can never quietly rewrite a choice the
    // learner made deliberately.
    if (isDueNext) {
      store.reviewNow(next.id);
      return;
    }
    store.setFocusTrack(t.id);
    store.openLesson(next.id);
  };

  return (
    <div
      className="hcard"
      data-testid={`track-card-${t.id}`}
      style={{
        ...st(
          "display:flex;flex-direction:column;gap:10px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-card);padding:20px 20px 18px;box-shadow:var(--shadow-card);transition:box-shadow 120ms ease",
        ),
        ...trackVars(t.id),
      }}
    >
      <h3 style={st("margin:0;font-size:18px;font-weight:700")}>
        <span className={ui.trackDot} aria-hidden="true" />
        <NavLink
          route={{ kind: "track", trackId: t.id }}
          className="hcardtitle"
          ariaLabel={`${t.label} track`}
          style={st("color:var(--ink);text-decoration:none")}
        >
          {t.label}
        </NavLink>
      </h3>
      <div
        style={st("font-size:14px;line-height:1.55;color:var(--body);text-wrap:pretty")}
      >
        {t.blurb}
      </div>
      <div className={ui.flex1} />
      <div className={ui.progressTrack} aria-hidden="true">
        <div
          className={ui.progressFill}
          style={{ width: `${p.total ? (100 * p.introduced) / p.total : 0}%` }}
        />
      </div>
      <div className={ui.meta}>{progress}</div>
      <div style={st("display:flex;align-items:center;gap:10px;margin-top:2px")}>
        {next && (
          <button
            className="hbright"
            onClick={onContinue}
            aria-label={`Continue in ${t.label}: ${next.title}`}
            style={st(
              "background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:var(--r-btn);padding:6px 15px;font-size:13px;font-weight:600",
            )}
          >
            Continue
          </button>
        )}
        <NavLink
          route={{ kind: "track", trackId: t.id }}
          className="hpractice"
          ariaLabel={`Open ${t.label} track page`}
          style={st(
            "background:transparent;border:1px solid var(--line-strong);color:var(--ink);border-radius:var(--r-btn);padding:6px 15px;font-size:13px;font-weight:550;text-decoration:none",
          )}
        >
          Open track
        </NavLink>
      </div>
    </div>
  );
}
