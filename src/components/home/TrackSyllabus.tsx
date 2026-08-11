import { store, useStore } from "../../state/store";
import { TRACKS, conceptById, trackConcepts } from "../../content/concepts";
import type { TrackId } from "../../types";
import { st } from "../../lib/style";
import { ConceptCard } from "./ConceptCard";
import ui from "../../styles/ui.module.css";

// Section headers plus a ConceptCard grid, one track's worth. Shared by the
// track page and by home's single-track preview below the track cards, so a
// concept can never render differently depending on which page found it.
export function TrackSyllabus({ trackId }: { trackId: TrackId }) {
  const s = useStore();
  const t = TRACKS.find((x) => x.id === trackId);
  if (!t) return null;
  const list = trackConcepts(t.id);
  const due = store.dueList();
  // "start here" is guidance for someone with nothing behind them; once the
  // track is underway it is noise, and the scheduler is the better guide
  const started = list.some((c) => (s.mem[c.id]?.reps ?? 0) > 0);

  return (
    <>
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
    </>
  );
}
