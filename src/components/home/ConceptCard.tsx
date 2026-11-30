import type { CSSProperties } from "react";
import { store, useStore } from "../../state/store";
import { DAY, fdate } from "../../engine/scheduler";
import type { Concept } from "../../types";
import { isCheckpoint, lessonPos } from "../../content/concepts";
import { useWarmEditor } from "../../hooks/useCodeMirror";
import { st, MONO, trackVars } from "../../lib/style";
import ui from "../../styles/ui.module.css";

const STATUS_COLOR = {
  new: "var(--st-new)",
  learning: "var(--st-learning)",
  fragile: "var(--st-fragile)",
  durable: "var(--st-durable)",
} as const;

const f1 = (x: number) => String(Math.round(x * 10) / 10);

export function ConceptCard({
  concept,
  isDue,
  startHere = false,
}: {
  concept: Concept;
  isDue: boolean;
  /** Marks the track's opening lesson, for a learner with no reps in it yet. */
  startHere?: boolean;
}) {
  const s = useStore();
  // a due card's "Review now" (and home's Enter shortcut) opens a challenge
  // with no lesson in between, so this is where the editor gets warmed
  useWarmEditor(isDue);
  const m = s.mem[concept.id];
  const status = store.statusOf(m);
  const color = STATUS_COLOR[status];
  const pos = lessonPos(concept);

  let meta: string;
  let dueText = "";
  let dueColor = "var(--st-new)";
  if (status === "new") {
    meta = "not started · short refresher";
  } else {
    meta =
      `stability ${f1(m.stability)}d · ${m.reps}${m.reps === 1 ? " rep" : " reps"}` +
      (m.lapses ? ` · ${m.lapses}${m.lapses === 1 ? " lapse" : " lapses"}` : "");
    if (isDue) {
      const over = Math.floor((store.now() - (m.dueAt ?? 0)) / DAY);
      dueText = over >= 1 ? `overdue ${over}d` : "due now";
      dueColor = status === "fragile" ? "var(--st-fragile)" : "var(--st-learning)";
    } else {
      dueText = `next ${fdate(m.dueAt ?? 0)}`;
    }
  }

  const openLesson = () => store.openLesson(concept.id);

  return (
    <div
      className="hcard"
      style={{
        ...st(
          "display:flex;flex-direction:column;gap:10px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-card);padding:18px 18px 16px;min-height:172px;box-shadow:var(--shadow-card);transition:box-shadow 120ms ease",
        ),
        ...trackVars(concept.track),
      }}
    >
      <div className={ui.rowGap10}>
        {/* position in the track's own syllabus, not the global num — the
            TypeScript track used to open on a card badged "19" */}
        <span className={ui.trackBadge}>
          {pos.i}/{pos.n}
        </span>
        <span className={ui.difficultyTag}>{concept.meta.difficulty}</span>
        {/* both kinds of checkpoint read the same here: what a learner needs
            to know is that this one mixes several lessons, not which scope it
            summarises */}
        {isCheckpoint(concept) && <span className={ui.checkpointTag}>checkpoint</span>}
        {startHere && <span className={ui.startHere}>start here</span>}
        <span className={ui.flex1} />
        <span className={ui.statusDot} style={{ ["--dot"]: color } as CSSProperties} />
        <span className={ui.statusLabel} style={{ ["--fg"]: color } as CSSProperties}>
          {status}
        </span>
      </div>
      <button
        className="hcardtitle"
        onClick={openLesson}
        style={st(
          "background:none;border:none;padding:0;text-align:left;font-size:16.5px;font-weight:650;color:var(--ink);letter-spacing:-0.2px;line-height:1.3;white-space:normal",
        )}
      >
        {concept.title}
      </button>
      <div
        style={st("font-size:13px;line-height:1.55;color:var(--body);text-wrap:pretty")}
      >
        {concept.short}
      </div>
      <div className={ui.flex1} />
      <div className={ui.monoMuted11}>{meta}</div>
      <div style={st("display:flex;align-items:center;gap:10px;margin-top:2px")}>
        {status === "new" && (
          <button
            className="hlearn"
            onClick={openLesson}
            aria-label={`Learn: ${concept.title}`}
            style={st(
              "background:var(--ac-wash);border:1px solid var(--ac-border);color:var(--ac-ink);border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:600",
            )}
          >
            Learn
          </button>
        )}
        {isDue && (
          <button
            className="hbright"
            onClick={() => store.reviewNow(concept.id)}
            aria-label={`Review now: ${concept.title}`}
            style={st(
              "background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:650",
            )}
          >
            Review now
          </button>
        )}
        {!isDue && status !== "new" && (
          <button
            className="hpractice"
            onClick={() => store.practiceRun(concept.id)}
            aria-label={`Practice again: ${concept.title}`}
            style={st(
              "background:transparent;border:1px solid var(--line-strong);color:var(--body);border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:500",
            )}
          >
            Practice again
          </button>
        )}
        <span className={ui.flex1} />
        <span style={st(`font-family:${MONO};font-size:11px;color:${dueColor}`)}>
          {dueText}
        </span>
      </div>
    </div>
  );
}
