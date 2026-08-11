import type { CSSProperties } from "react";
import type { Concept } from "../../types";
import { store, useStore } from "../../state/store";
import { fdate } from "../../engine/scheduler";
import { unmetPrerequisites } from "../../engine/prereqs";
import {
  DURABLE_MIN_REPS,
  DURABLE_STABILITY_DAYS,
  durableFraction,
} from "../../engine/tiers";
import { TRACKS, lessonPos, trackConcepts } from "../../content/concepts";
import { st, MONO, trackVars } from "../../lib/style";
import { StabilityRing } from "./StabilityRing";
import ui from "../../styles/ui.module.css";

const STATUS_COLOR = {
  new: "var(--st-new)",
  learning: "var(--st-learning)",
  fragile: "var(--st-fragile)",
  durable: "var(--st-durable)",
} as const;
const f1 = (x: number) => String(Math.round(x * 10) / 10);
const names = (list: { title: string }[]) => list.map((c) => c.title).join(" · ");

export function SkillMapDrawer() {
  const s = useStore();
  const concepts = store.concepts;
  // through the store, never the engine primitive: the map and Today's session
  // have to name the same concept, and only the store knows the focus track
  const rec = store.recommendedNext();
  const scheduled = concepts.map((c) => s.mem[c.id]).filter((m) => m && m.reps > 0);
  const nextDue = scheduled.length
    ? Math.min(...scheduled.map((m) => m.dueAt ?? 0))
    : null;
  const introduced = concepts.filter((c) => (s.mem[c.id]?.reps ?? 0) > 0).length;
  const durableN = concepts.filter(
    (c) => store.statusOf(s.mem[c.id]) === "durable",
  ).length;
  const summary = `introduced ${introduced}/${concepts.length} · durable ${durableN}/${concepts.length}${nextDue ? ` · next due ${fdate(nextDue)}` : ""}`;

  return (
    <div
      role="dialog"
      aria-labelledby="skillmap-title"
      style={st(
        "position:absolute;top:0;right:0;bottom:0;width:min(390px,100vw);background:var(--surface);border-left:1px solid var(--line);box-shadow:var(--shadow-drawer);z-index:30;overflow-y:auto;overflow-x:hidden;padding:20px 22px 28px",
      )}
    >
      <div className={ui.rowGap10}>
        <h2 id="skillmap-title" style={st("margin:0;font-size:14.5px;font-weight:700")}>
          Skill map
        </h2>
        <span className={ui.flex1} />
        <button
          className={`hghost ${ui.iconBtn}`}
          onClick={store.closeMap}
          aria-label="Close skill map"
        >
          ✕
        </button>
      </div>
      <div
        style={st(`margin-top:6px;font-family:${MONO};font-size:11px;color:var(--muted)`)}
      >
        {summary}
      </div>
      <div
        style={st(
          "display:flex;gap:14px;flex-wrap:wrap;margin:16px 0 6px;padding:10px 12px;background:var(--surface-2);border:1px solid var(--line);border-radius:8px",
        )}
      >
        {(["new", "learning", "fragile", "durable"] as const).map((k) => (
          <span
            key={k}
            style={st(
              `display:inline-flex;align-items:center;gap:6px;font-family:${MONO};font-size:10.5px;color:var(--muted)`,
            )}
          >
            <span
              className={ui.statusDot}
              style={{ ["--dot"]: STATUS_COLOR[k] } as CSSProperties}
            />
            {k}
          </span>
        ))}
      </div>
      {rec && (
        <div
          data-testid="map-recommended"
          className={ui.sessionHead}
          style={st(
            "margin-top:16px;background:var(--ac-wash);border:1px solid var(--ac-border);border-radius:8px;padding:12px 14px",
          )}
        >
          <div className={ui.sessionHeadText}>
            <div className={ui.sessionTitle}>Recommended next</div>
            <div
              style={st(
                "font-size:13.5px;font-weight:650;margin-top:3px;overflow-wrap:anywhere",
              )}
            >
              {rec.title}
            </div>
            <div className={ui.nodeNote} style={st("margin-top:3px")}>
              {rec.meta.prerequisites.length
                ? `unlocked — you finished ${names(rec.meta.prerequisites.map((id) => concepts.find((x) => x.id === id)).filter((x) => x !== undefined))}`
                : "no prerequisites — it stands on its own"}
            </div>
          </div>
          <button
            data-testid="map-recommended-learn"
            className="hbright"
            onClick={() => store.openLesson(rec.id)}
            aria-label={`Learn the recommended next concept: ${rec.title}`}
            style={st(
              "background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:6px;padding:6px 14px;font-size:12.5px;font-weight:650",
            )}
          >
            Learn
          </button>
        </div>
      )}
      {/* one group per track, in the track's own syllabus order, so the map
          and the track page can never disagree about what comes next */}
      {TRACKS.map((t) => {
        const list = trackConcepts(t.id);
        if (list.length === 0) return null;
        return (
          <div key={t.id} style={{ ...st("margin-top:18px"), ...trackVars(t.id) }}>
            <div style={st("display:flex;align-items:center;gap:10px")}>
              <span className={ui.trackRule} aria-hidden="true" />
              <h3 style={st("margin:0;font-size:12.5px;font-weight:700")}>{t.label}</h3>
            </div>
            <MapNodes concepts={list} />
          </div>
        );
      })}
      <div
        style={st(
          `margin-top:18px;font-family:${MONO};font-size:10.5px;color:var(--muted);line-height:1.7`,
        )}
      >
        durable = {DURABLE_MIN_REPS}+ reps and stability ≥ {DURABLE_STABILITY_DAYS}d ·
        fragile = recall has dropped below 85% · the ring fills toward{" "}
        {DURABLE_STABILITY_DAYS}d · locked concepts are still openable — the label says
        what they assume, it doesn&rsquo;t bar the door
      </div>
    </div>
  );
}

/** One track's nodes. `concepts` is that track in syllabus order; prerequisite
 * lookups still go through the full registry so a note can never silently drop
 * a name it couldn't resolve. */
function MapNodes({ concepts }: { concepts: Concept[] }) {
  const s = useStore();
  const all = store.concepts;
  const rec = store.recommendedNext();

  return (
    <div style={st("margin-top:8px")}>
      {concepts.map((c, i) => {
        const m = s.mem[c.id];
        const status = store.statusOf(m);
        const started = !!(m && m.reps > 0);
        const p = started ? durableFraction(m.stability) : 0;
        const gain = s.lastGain && s.lastGain.id === c.id ? s.lastGain.text : null;
        const missing = started ? [] : unmetPrerequisites(all, c, s.mem);
        const prereqs = c.meta.prerequisites
          .map((id) => all.find((x) => x.id === id))
          .filter((x) => x !== undefined);
        const note = missing.length
          ? `locked · finish ${names(missing)} first`
          : prereqs.length
            ? `builds on ${names(prereqs)}`
            : "";
        return (
          <div key={c.id}>
            <button
              data-testid={`map-node-${c.id}`}
              className="hmapnode"
              onClick={() => store.openLesson(c.id)}
              title={
                c.title +
                (started
                  ? ` — stability ${f1(m.stability)}d, next ${fdate(m.dueAt ?? 0)}`
                  : " — not started")
              }
              style={st(
                "position:relative;display:flex;align-items:flex-start;gap:14px;width:100%;text-align:left;background:transparent;border:1px solid transparent;border-radius:10px;padding:10px",
              )}
            >
              <StabilityRing color={STATUS_COLOR[status]} p={p} />
              <span style={st("display:flex;flex-direction:column;gap:3px;min-width:0")}>
                <span
                  style={st("display:flex;align-items:center;gap:8px;flex-wrap:wrap")}
                >
                  <span className={ui.monoMuted10}>
                    {lessonPos(c).i}/{lessonPos(c).n}
                  </span>
                  <span className={ui.nodeTitle}>{c.title}</span>
                  {rec && rec.id === c.id && (
                    <span
                      style={st(
                        `font-family:${MONO};font-size:10px;letter-spacing:0.6px;text-transform:uppercase;color:var(--ac-ink);background:var(--ac-wash-strong);border-radius:4px;padding:1px 6px`,
                      )}
                    >
                      recommended next
                    </span>
                  )}
                </span>
                <span
                  className={ui.statusLabel}
                  style={{ ["--fg"]: STATUS_COLOR[status] } as CSSProperties}
                >
                  {status}
                </span>
                {/* stability-in-days reads as a fact about the memory; raw FSRS
                    difficulty reads as a verdict about the learner, so it stays
                    in the export and out of the map */}
                <span className={ui.monoSubtle11}>
                  {started ? `stability ${f1(m.stability)}d` : "not started"}
                </span>
                <span className={ui.monoSubtle11}>
                  {started ? `next review ${fdate(m.dueAt ?? 0)}` : "short refresher"}
                </span>
                <span className={ui.monoMuted105}>
                  {started ? `${m.reps} reps · ${m.lapses} lapses` : ""}
                </span>
                {note && <span className={ui.nodeNote}>{note}</span>}
              </span>
              {gain && (
                <span
                  style={st(
                    `position:absolute;top:8px;right:10px;font-family:${MONO};font-size:11px;font-weight:700;color:var(--ac-ink);animation:crFloat 2.4s ease-out both`,
                  )}
                >
                  {gain}
                </span>
              )}
            </button>
            {i < concepts.length - 1 && (
              <div
                style={st(
                  "margin-left:32px;height:16px;border-left:2px dashed var(--line)",
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
