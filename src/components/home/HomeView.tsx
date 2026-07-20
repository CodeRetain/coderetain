import { store, useStore } from "../../state/store";
import { TRACKS } from "../../content/concepts";
import { fdate } from "../../engine/scheduler";
import { st, MONO } from "../../lib/style";
import { ConceptCard } from "./ConceptCard";
import { DueBanner } from "./DueBanner";

export function HomeView() {
  const s = useStore();
  const concepts = store.concepts;
  const due = store.dueList();

  const anyReps = concepts.some((c) => (s.mem[c.id]?.reps ?? 0) > 0);
  const scheduled = concepts.map((c) => s.mem[c.id]).filter((m) => m && m.reps > 0);
  const nextDue = scheduled.length ? Math.min(...scheduled.map((m) => m.dueAt ?? 0)) : null;
  const allDurable =
    scheduled.length === concepts.length &&
    concepts.every((c) => store.statusOf(s.mem[c.id]) === "durable");

  return (
    <div style={st("max-width:1180px;margin:0 auto;padding:36px 32px 56px")}>
      {!anyReps && (
        <div style={st("padding:8px 0 34px")}>
          <div style={st("font-size:30px;font-weight:700;letter-spacing:-0.6px;line-height:1.15")}>Learn once. Keep it.</div>
          <div style={st("max-width:660px;margin-top:12px;font-size:15px;line-height:1.6;color:#9fb0c0;text-wrap:pretty")}>
            Deep JavaScript mechanics plus starter tracks for React, Vue, and TypeScript. A two-minute lesson, a challenge graded in a sandbox, then scheduled review variants as your memory hardens.
          </div>
          <div style={st(`margin-top:14px;font-family:${MONO};font-size:11px;color:#6e7681`)}>no accounts · runs and grades locally · state stays in this browser</div>
        </div>
      )}

      {due.length > 0 && <DueBanner due={due} />}

      {anyReps && due.length === 0 && (
        <div style={st(`font-family:${MONO};font-size:12px;color:#8b949e;border:1px dashed #232a34;border-radius:8px;padding:12px 16px;margin-bottom:26px`)}>
          {allDurable
            ? `all ${concepts.length} concepts durable (stability ≥ 21d) — long gaps are the point · next review ${fdate(nextDue ?? 0)}`
            : `nothing due · next review ${fdate(nextDue ?? 0)} — nothing to do is the system working`}
        </div>
      )}

      {TRACKS.map((t) => {
        const list = concepts.filter((c) => c.track === t.id);
        if (list.length === 0) return null;
        return (
          <div key={t.id} style={st("margin-bottom:34px")}>
            <div style={st("display:flex;align-items:baseline;gap:12px;margin-bottom:14px")}>
              <div style={st("font-size:17px;font-weight:700;letter-spacing:-0.2px")}>{t.label}</div>
              <div style={st(`font-family:${MONO};font-size:11px;color:#6e7681`)}>{t.blurb}</div>
            </div>
            <div style={st("display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px")}>
              {list.map((c) => (
                <ConceptCard key={c.id} concept={c} isDue={due.some((d) => d.id === c.id)} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
