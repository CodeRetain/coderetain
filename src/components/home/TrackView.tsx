import { store, useStore } from "../../state/store";
import { TRACKS, trackConcepts } from "../../content/concepts";
import { HOME } from "../../router/routes";
import { st, trackVars } from "../../lib/style";
import { NavLink } from "../NavLink";
import { TrackSyllabus } from "./TrackSyllabus";
import ui from "../../styles/ui.module.css";

// One track's slice of the curriculum at its own URL (/javascript etc.) —
// the shareable version of a home-page section, and the only page that states
// what the track is for before you commit to it.
export function TrackView() {
  const s = useStore();
  const t = TRACKS.find((x) => x.id === s.trackId);
  if (!t) return null;
  const list = trackConcepts(t.id);
  const isFocus = s.focusTrackId === t.id;
  // Test entry path (audience-expansion-plan.md E2/E10): a learner who
  // already knows the technology walks its cold challenges concept to
  // concept instead of one at a time from each lesson. Hidden once nothing
  // is left eligible, the same way the affordance it launches would end.
  const testTarget = store.nextColdTarget(t.id);

  return (
    <div
      style={{
        ...st("max-width:1180px;margin:0 auto;padding:30px 32px 56px"),
        ...trackVars(t.id),
      }}
    >
      <div style={st("display:flex;align-items:center;gap:12px;margin-bottom:18px")}>
        <NavLink
          route={HOME}
          className="hghost"
          style={st(
            "border:1px solid var(--line-strong);color:var(--body);border-radius:var(--r-btn);padding:4px 11px;font-size:13px;text-decoration:none",
          )}
        >
          ← all tracks
        </NavLink>
        <span className={ui.meta}>
          {list.length} concept{list.length === 1 ? "" : "s"} in {t.sections.length}{" "}
          section{t.sections.length === 1 ? "" : "s"}
        </span>
      </div>
      <div style={st("display:flex;align-items:center;gap:12px;flex-wrap:wrap")}>
        <span className={ui.trackRule} aria-hidden="true" />
        <h1 style={st("margin:0;font-size:36px;font-weight:700;letter-spacing:-0.03em")}>
          {t.label}
        </h1>
        <span className={ui.flex1} />
        {testTarget && (
          <button
            data-testid="test-track"
            className="hbright"
            aria-label={`Test what I know: ${t.label}`}
            onClick={() => store.startTestWalk(t.id)}
            style={st(
              "background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:var(--r-btn);padding:6px 15px;font-size:13px;font-weight:600",
            )}
          >
            Test what I know
          </button>
        )}
        {/* Focus steers which track NEW lessons come from. Reviews are never
            filtered by it, so this can't hide work the learner has earned. */}
        <button
          data-testid="focus-track"
          className={isFocus ? `hbright ${ui.accentBtn}` : `hbtn ${ui.ghostBtn}`}
          aria-pressed={isFocus}
          aria-label={
            isFocus
              ? `Focused on ${t.label}: new lessons come from this track first. Activate to clear.`
              : `Focus ${t.label}: new lessons come from this track first.`
          }
          onClick={() => store.setFocusTrack(isFocus ? null : t.id)}
        >
          {isFocus ? "Focused" : "Focus this track"}
        </button>
      </div>
      <p
        style={st(
          "max-width:660px;margin:12px 0 6px;font-size:15px;line-height:1.6;color:var(--ink);font-weight:500;text-wrap:pretty",
        )}
      >
        {t.blurb}
      </p>
      {/* the lead reads as the lead by size and position, not by running
          wider: the same measure as the prose above and below it, because a
          line that crosses the whole page is the hardest thing here to read */}
      <p
        style={st(
          "max-width:660px;margin:0 0 14px;font-size:15px;line-height:1.7;color:var(--body);text-wrap:pretty",
        )}
      >
        {t.overview}
      </p>
      <p
        style={st(
          "max-width:660px;margin:0 0 22px;font-size:14px;line-height:1.6;color:var(--muted);text-wrap:pretty",
        )}
      >
        {t.audience}
      </p>

      <div
        style={st(
          "display:flex;flex-wrap:wrap;gap:26px;margin:0 0 40px;padding:20px 22px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-card);box-shadow:var(--shadow-card)",
        )}
      >
        <div style={st("flex:1 1 300px;min-width:0")}>
          <div className={ui.orientationLabel} style={st("margin-top:0")}>
            After this track you can
          </div>
          <ul className={ui.orientationList}>
            {t.outcomes.map((o) => (
              <li key={o.id}>{o.text}</li>
            ))}
          </ul>
        </div>
        <div style={st("flex:1 1 220px;min-width:0")}>
          <div className={ui.orientationLabel} style={st("margin-top:0")}>
            You&rsquo;ll want
          </div>
          <ul className={ui.orientationList}>
            {t.assumes.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      </div>

      <TrackSyllabus trackId={t.id} />
    </div>
  );
}
