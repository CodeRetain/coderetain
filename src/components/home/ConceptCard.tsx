import type { CSSProperties } from "react";
import { store, useStore } from "../../state/store";
import { DAY, fdate } from "../../engine/scheduler";
import type { Concept } from "../../types";
import { useWarmEditor } from "../../hooks/useCodeMirror";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";

const STATUS_COLOR = {
  new: "#7a848e",
  learning: "#d29922",
  fragile: "#6cb6ff",
  durable: "#3fb950",
} as const;

const f1 = (x: number) => String(Math.round(x * 10) / 10);

export function ConceptCard({ concept, isDue }: { concept: Concept; isDue: boolean }) {
  const s = useStore();
  // a due card's "Review now" (and home's Enter shortcut) opens a challenge
  // with no lesson in between, so this is where the editor gets warmed
  useWarmEditor(isDue);
  const m = s.mem[concept.id];
  const status = store.statusOf(m);
  const color = STATUS_COLOR[status];

  let meta: string;
  let dueText = "";
  let dueColor = "#7a848e";
  if (status === "new") {
    meta = "not started · lesson ≈ 2 min";
  } else {
    meta =
      `stability ${f1(m.stability)}d · ${m.reps}${m.reps === 1 ? " rep" : " reps"}` +
      (m.lapses ? ` · ${m.lapses}${m.lapses === 1 ? " lapse" : " lapses"}` : "");
    if (isDue) {
      const over = Math.floor((store.now() - (m.dueAt ?? 0)) / DAY);
      dueText = over >= 1 ? `overdue ${over}d` : "due now";
      dueColor = status === "fragile" ? "#6cb6ff" : "#d29922";
    } else {
      dueText = `next ${fdate(m.dueAt ?? 0)}`;
    }
  }

  const openLesson = () => store.openLesson(concept.id);

  return (
    <div
      style={st(
        "display:flex;flex-direction:column;gap:10px;background:#11161d;border:1px solid #232a34;border-radius:10px;padding:18px 18px 16px;min-height:172px",
      )}
    >
      <div className={ui.rowGap10}>
        <span className={ui.monoMuted11}>{concept.num}</span>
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
          "background:none;border:none;padding:0;text-align:left;font-size:16.5px;font-weight:650;color:#e6edf3;letter-spacing:-0.2px;line-height:1.3",
        )}
      >
        {concept.title}
      </button>
      <div style={st("font-size:13px;line-height:1.55;color:#9fb0c0;text-wrap:pretty")}>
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
              "background:rgba(86,212,200,0.08);border:1px solid var(--ac,#56d4c8);color:var(--ac,#56d4c8);border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:600",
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
              "background:var(--ac,#56d4c8);border:1px solid var(--ac,#56d4c8);color:#0b1016;border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:650",
            )}
          >
            Review now
          </button>
        )}
        {!isDue && status !== "new" && (
          <button
            className="hpractice"
            onClick={openLesson}
            aria-label={`Practice again: ${concept.title}`}
            style={st(
              "background:transparent;border:1px solid #5f6a79;color:#adb8c2;border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:500",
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
