import { store, useStore } from "../../state/store";
import { TRACKS } from "../../content/concepts";
import { HOME } from "../../router/routes";
import { st, trackVars } from "../../lib/style";
import { NavLink } from "../NavLink";
import { ConceptCard } from "./ConceptCard";
import ui from "../../styles/ui.module.css";

// One track's slice of the curriculum at its own URL (/javascript etc.) —
// the shareable version of a home-page section.
export function TrackView() {
  const s = useStore();
  const t = TRACKS.find((x) => x.id === s.trackId);
  if (!t) return null;
  const list = store.concepts.filter((c) => c.track === t.id);
  const due = store.dueList();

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
          {list.length} concept{list.length === 1 ? "" : "s"}
        </span>
      </div>
      <div style={st("display:flex;align-items:center;gap:12px")}>
        <span className={ui.trackRule} aria-hidden="true" />
        <h1 style={st("margin:0;font-size:26px;font-weight:700;letter-spacing:-0.5px")}>
          {t.label}
        </h1>
      </div>
      <p
        style={st(
          "max-width:660px;margin:10px 0 26px;font-size:14px;line-height:1.6;color:var(--body);text-wrap:pretty",
        )}
      >
        {t.blurb}
      </p>
      <div
        style={st(
          "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px",
        )}
      >
        {list.map((c) => (
          <ConceptCard key={c.id} concept={c} isDue={due.some((d) => d.id === c.id)} />
        ))}
      </div>
    </div>
  );
}
