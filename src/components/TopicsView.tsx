import { TRACKS, conceptById, topicIndex } from "../content/concepts";
import { HOME, conceptRoute } from "../router/routes";
import { st, MONO, trackVars } from "../lib/style";
import { NavLink } from "./NavLink";
import ui from "../styles/ui.module.css";

// Every idea the curriculum names, A to Z. The index is the union of the tags
// authors already maintained and the terms each lesson's orientation defines,
// so it grows with the content instead of being a second list to keep in sync.
export function TopicsView() {
  const topics = topicIndex();
  const lessons = new Set(topics.flatMap((t) => t.conceptIds)).size;

  return (
    <div style={st("max-width:900px;margin:0 auto;padding:30px 32px 56px")}>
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
          {topics.length} topics · {lessons} lessons
        </span>
      </div>
      <h1 style={st("margin:0;font-size:26px;font-weight:700;letter-spacing:-0.5px")}>
        Topics
      </h1>
      <p
        style={st(
          "max-width:660px;margin:10px 0 26px;font-size:14px;line-height:1.6;color:var(--body);text-wrap:pretty",
        )}
      >
        Every term and tag in the curriculum, alphabetically, with the lessons that cover
        it. Useful when you know the word you are stuck on but not which track it lives
        in.
      </p>

      <div>
        {topics.map(({ id, label, conceptIds }) => (
          <div key={id} className={ui.topicRow}>
            <span className={ui.topicName}>{label}</span>
            <span className={ui.topicLessons}>
              {conceptIds.map((conceptId) => {
                const c = conceptById(conceptId);
                const route = c ? conceptRoute(c.id) : null;
                if (!c || !route) return null;
                const track = TRACKS.find((t) => t.id === c.track);
                return (
                  // The title may wrap; a nowrap pair wider than a phone's
                  // row was clipped at the edge instead. The non-breaking
                  // space keeps the track label on the title's last word.
                  <span key={conceptId} style={trackVars(c.track)}>
                    <NavLink route={route}>{c.title}</NavLink>
                    {"\u00a0"}
                    <span
                      style={st(
                        `font-family:${MONO};font-size:10.5px;color:var(--muted);white-space:nowrap`,
                      )}
                    >
                      {track ? track.label : c.track}
                    </span>
                  </span>
                );
              })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
