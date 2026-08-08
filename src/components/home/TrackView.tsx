import { store, useStore } from "../../state/store";
import { TRACKS, conceptById, trackConcepts } from "../../content/concepts";
import { HOME } from "../../router/routes";
import { st, trackVars } from "../../lib/style";
import { NavLink } from "../NavLink";
import { ConceptCard } from "./ConceptCard";
import ui from "../../styles/ui.module.css";

// One track's slice of the curriculum at its own URL (/javascript etc.) —
// the shareable version of a home-page section, and the only page that states
// what the track is for before you commit to it.
export function TrackView() {
  const s = useStore();
  const t = TRACKS.find((x) => x.id === s.trackId);
  if (!t) return null;
  const list = trackConcepts(t.id);
  const due = store.dueList();
  // "start here" is guidance for someone with nothing behind them; once the
  // track is underway it is noise, and the scheduler is the better guide
  const started = list.some((c) => (s.mem[c.id]?.reps ?? 0) > 0);
  const isFocus = s.focusTrackId === t.id;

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
            "border:1px solid var(--line-strong);color:var(--muted);border-radius:6px;padding:4px 10px;font-size:12px;text-decoration:none",
          )}
        >
          ← all tracks
        </NavLink>
        <span className={ui.monoMuted11}>
          {list.length} concept{list.length === 1 ? "" : "s"} in {t.sections.length}{" "}
          section{t.sections.length === 1 ? "" : "s"}
        </span>
      </div>
      <div style={st("display:flex;align-items:center;gap:12px;flex-wrap:wrap")}>
        <span className={ui.trackRule} aria-hidden="true" />
        <h1 style={st("margin:0;font-size:26px;font-weight:700;letter-spacing:-0.5px")}>
          {t.label}
        </h1>
        <span className={ui.flex1} />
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
          "max-width:660px;margin:10px 0 4px;font-size:14px;line-height:1.6;color:var(--body);text-wrap:pretty",
        )}
      >
        {t.blurb}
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
          "display:flex;flex-wrap:wrap;gap:26px;margin:0 0 34px;padding:16px 18px;background:var(--surface-2);border:1px solid var(--line);border-radius:var(--r-card)",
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

      {t.sections.map((section, i) => {
        const p = store.sectionProgress(t.id, i);
        return (
          <section key={section.title} style={st("margin-bottom:34px")}>
            <div
              style={st("display:flex;align-items:baseline;gap:12px;margin-bottom:14px")}
            >
              <span className={ui.trackRule} aria-hidden="true" />
              <div style={st("min-width:0")}>
                <h2
                  style={st(
                    "margin:0;font-size:17px;font-weight:700;letter-spacing:-0.2px",
                  )}
                >
                  {section.title}
                </h2>
                <p className={ui.sectionGoal}>{section.goal}</p>
              </div>
              <span className={ui.flex1} />
              {/* the same two measures the skill map reports over the whole
                curriculum, in the same words, so they cannot disagree */}
              <span className={ui.monoMuted11Nowrap}>
                {p.introduced}/{p.total} introduced · {p.durable}/{p.total} durable
              </span>
            </div>
            <div
              style={st(
                "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px",
              )}
            >
              {section.conceptIds.map((id) => {
                const c = conceptById(id);
                if (!c) return null;
                return (
                  <ConceptCard
                    key={c.id}
                    concept={c}
                    isDue={due.some((d) => d.id === c.id)}
                    startHere={!started && c.id === t.startHereId}
                  />
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
