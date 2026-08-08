import { store, useStore } from "../../state/store";
import { TRACKS, trackConcepts } from "../../content/concepts";
import { CONTENT_COUNTS } from "../../content/counts.generated";
import { st, MONO, trackVars } from "../../lib/style";
import { NavLink } from "../NavLink";
import { ConceptCard } from "./ConceptCard";
import { TodaySession } from "./TodaySession";
import ui from "../../styles/ui.module.css";

// Five steps, stated plainly. The claim we can defend is "shaky concepts come
// back sooner" — not that a review lands the moment before you'd forget, and
// not a lesson length nothing in the app measures.
const STEPS = [
  ["learn", "a short lesson on one concept"],
  ["write code", "a real challenge, not a quiz"],
  ["test feedback", "graded by tests in your browser"],
  ["rate it", "hard or easy, once you've passed"],
  ["it comes back", "a different variant, on a schedule"],
] as const;

function Hero() {
  // every number here comes from the generated counts, never a hand-typed one
  const counts = CONTENT_COUNTS.perTrack
    .map((t) => `${t.label} ${t.concepts}`)
    .join(" · ");
  const variants = CONTENT_COUNTS.variantsPerConcept;

  return (
    <div style={st("padding:8px 0 34px")}>
      <h1
        style={st(
          "margin:0;font-size:30px;font-weight:700;letter-spacing:-0.6px;line-height:1.15",
        )}
      >
        Stop relearning the same frontend concepts
      </h1>
      <p
        style={st(
          "max-width:660px;margin:12px 0 0;font-size:15px;line-height:1.6;color:var(--body);text-wrap:pretty",
        )}
      >
        Retention practice for frontend developers who have learned this material before —
        it assumes you know functions, objects, callbacks, components, and hooks. Six
        JavaScript mechanics treated in depth plus starter tracks for React, Vue, and
        TypeScript: a short refresher, a real challenge graded by tests, then review
        variants scheduled with spaced repetition — shaky concepts come back sooner, solid
        ones later.
      </p>

      <ol
        style={st(
          "display:flex;flex-wrap:wrap;gap:10px;list-style:none;margin:20px 0 0;padding:0",
        )}
      >
        {STEPS.map(([label, detail], i) => (
          <li
            key={label}
            style={st(
              "flex:1 1 180px;min-width:170px;border:1px solid var(--line-soft);border-radius:8px;padding:10px 12px",
            )}
          >
            <div className={ui.monoMuted105}>{i + 1}</div>
            <div style={st("font-size:13px;font-weight:600;margin-top:2px")}>{label}</div>
            <div
              style={st(
                "font-size:12px;line-height:1.5;color:var(--muted);margin-top:3px",
              )}
            >
              {detail}
            </div>
          </li>
        ))}
      </ol>

      <div
        style={st(
          `margin-top:16px;font-family:${MONO};font-size:11px;color:var(--muted);line-height:1.8`,
        )}
      >
        <div>
          {CONTENT_COUNTS.concepts} concepts across {CONTENT_COUNTS.tracks} tracks —{" "}
          {counts} — each with a lesson, an intro challenge, and {variants.min}–
          {variants.max} review variants ({CONTENT_COUNTS.items} graded items).
        </div>
        <div>
          No account. Your code and progress stay in your browser. Limited anonymous usage
          stats help improve the lessons — opt out anytime.
        </div>
      </div>

      <p
        style={st(
          "max-width:660px;margin:14px 0 0;font-size:12.5px;line-height:1.6;color:var(--muted)",
        )}
      >
        Early experiment; the scheduler is FSRS-based and will keep being tuned against
        real usage.
      </p>
    </div>
  );
}

export function HomeView() {
  const s = useStore();
  const concepts = store.concepts;
  const due = store.dueList();

  const anyReps = concepts.some((c) => (s.mem[c.id]?.reps ?? 0) > 0);

  return (
    <div style={st("max-width:1180px;margin:0 auto;padding:36px 32px 56px")}>
      {/* the hero carries the h1; when it hides, a visually-hidden one keeps the heading tree rooted */}
      {!anyReps && <Hero />}
      {anyReps && <h1 className="visually-hidden">CodeRetain</h1>}

      <TodaySession />

      {TRACKS.map((t) => {
        // syllabus order, the same order the track page teaches in
        const list = trackConcepts(t.id);
        if (list.length === 0) return null;
        const started = list.some((c) => (s.mem[c.id]?.reps ?? 0) > 0);
        return (
          <div key={t.id} style={{ ...st("margin-bottom:34px"), ...trackVars(t.id) }}>
            <div
              style={st("display:flex;align-items:baseline;gap:12px;margin-bottom:14px")}
            >
              <span className={ui.trackRule} aria-hidden="true" />
              <h2
                style={st(
                  "margin:0;font-size:17px;font-weight:700;letter-spacing:-0.2px",
                )}
              >
                <NavLink
                  route={{ kind: "track", trackId: t.id }}
                  className="hcardtitle"
                  ariaLabel={`${t.label} track`}
                  style={st("color:var(--ink);text-decoration:none")}
                >
                  {t.label}
                </NavLink>
              </h2>
              <div className={ui.monoMuted11}>{t.blurb}</div>
            </div>
            <div
              style={st(
                "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px",
              )}
            >
              {list.map((c) => (
                <ConceptCard
                  key={c.id}
                  concept={c}
                  isDue={due.some((d) => d.id === c.id)}
                  startHere={!started && c.id === t.startHereId}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
