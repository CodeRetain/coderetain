import { store, useStore } from "../../state/store";
import { challengeCue } from "../../content/concepts";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";
import { isEditorItem } from "../../types";
import { RichText } from "../lesson/RichText";
import { HintLadder } from "./HintLadder";
import { MisconceptionNote } from "./MisconceptionNote";
import { Editor } from "./Editor";
import { PredictPane } from "./PredictPane";
import { ComparePane } from "./ComparePane";
import { DebriefPanel } from "./DebriefPanel";
import { ResultsDock } from "./ResultsDock";

const MODE_LABEL = {
  review: "review",
  practice: "practice",
  intro: "first pass",
} as const;

export function ChallengeView() {
  const s = useStore();
  const c = store.concept();
  const it = store.item();
  if (!c || !it) return null;
  const due = store.dueList();
  const giveUpVisible =
    s.mode === "review" &&
    !s.sessionDone &&
    !!s.results &&
    s.results.some((r) => !r.pass);
  // a draft from before this item was rewritten: offered as text, never loaded
  const staleDraft = store.staleDraftFor(it);
  // how much this challenge is allowed to say about itself, decided in one
  // place (content/concepts) from one tier (engine/tiers) — never here
  const cue = challengeCue(c, it, store.cueTier(c));
  // "test what I know": non-null only while a walk's own cold item is on
  // screen (Store.testWalkProgress)
  const walkProgress = store.testWalkProgress();

  return (
    <div style={st("height:100%;display:flex;flex-direction:column")}>
      <div data-testid="challenge-bar" className="crChallengeBar">
        <button
          className="hghost"
          onClick={store.goHome}
          style={st(
            "background:transparent;border:1px solid var(--line-strong);color:var(--muted);border-radius:6px;padding:3px 10px;font-size:12px",
          )}
        >
          ← esc
        </button>
        {cue.heading && (
          <span
            className={ui.monoMuted11Nowrap}
            style={st("min-width:0;overflow:hidden;text-overflow:ellipsis")}
          >
            {cue.heading}
          </span>
        )}
        <span
          data-testid="challenge-mode"
          style={st(
            `font-family:${MONO};font-size:10.5px;letter-spacing:0.6px;text-transform:uppercase;color:var(--ac-ink);border:1px solid var(--ac-border);border-radius:4px;padding:1px 7px;white-space:nowrap`,
          )}
        >
          {s.coldAttempt ? "cold" : MODE_LABEL[s.mode]}
        </span>
        <span
          style={st(
            `font-family:${MONO};font-size:10.5px;letter-spacing:0.6px;text-transform:uppercase;color:var(--muted);border:1px solid var(--line);border-radius:4px;padding:1px 7px;white-space:nowrap`,
          )}
        >
          {it.kindLabel}
        </span>
        <span className={ui.flex1} />
        {/* The way out of a cold attempt. It is always available — the point
            is measuring what was there before the reading, not withholding
            the lesson from someone who wants it. */}
        {s.coldAttempt && (
          <button
            data-testid="open-refresher"
            className="hghost"
            onClick={store.openRefresher}
            style={st(
              "background:transparent;border:1px solid var(--line-strong);color:var(--muted);border-radius:6px;padding:3px 10px;font-size:12px;white-space:nowrap",
            )}
          >
            Read the refresher
          </button>
        )}
        {s.mode === "review" && (
          <span className={ui.monoSubtle11}>queue: {due.length} due</span>
        )}
        {walkProgress && (
          <span data-testid="test-walk-progress" className={ui.monoSubtle11}>
            testing out · {walkProgress.n} of {walkProgress.m}
          </span>
        )}
      </div>

      <div className="crChallengeGrid">
        <div className="crChallengeBrief">
          <h2
            style={st(
              "margin:0 0 12px;font-size:19px;font-weight:700;letter-spacing:-0.3px;line-height:1.3",
            )}
          >
            {cue.title}
          </h2>
          {/* a blind item says what it was about once the attempt is over,
              pass or fail: that is the whole exchange for hiding it */}
          {cue.reveal && s.results && (
            <p
              data-testid="cue-reveal"
              className={ui.monoMuted11}
              style={st("margin:-6px 0 12px;line-height:1.6")}
            >
              {cue.reveal}
            </p>
          )}
          <RichText
            paras={it.paras}
            paraStyle="margin:0 0 12px;font-size:13.5px;line-height:1.65;color:var(--body);text-wrap:pretty"
            codeStyle={`font-family:${MONO};font-size:11.5px;background:var(--code-chip-bg);border:1px solid var(--code-chip-border);border-radius:4px;padding:1px 5px;color:var(--code-chip-ink);white-space:nowrap`}
          />
          {/* the cold attempt found a gap, which is what it was for */}
          {s.coldAttempt && s.refreshChosen === c.id && !s.passed && (
            <p
              data-testid="cold-miss"
              className={ui.monoMuted11}
              style={st("margin:0 0 12px;line-height:1.6")}
            >
              not there — the refresher is open now, and coming back to a different
              variant afterwards is the loop
            </p>
          )}
          <MisconceptionNote />
          <HintLadder hints={it.hints} />
          {isEditorItem(it) && it.debrief && s.passed && (
            <DebriefPanel title="compare with an expert solution" d={it.debrief} />
          )}
          {staleDraft !== null && (
            <details
              style={st(
                "margin-top:14px;border:1px dashed var(--line);border-radius:8px;padding:8px 12px",
              )}
            >
              <summary
                style={st(
                  `cursor:pointer;font-family:${MONO};font-size:11px;color:var(--muted)`,
                )}
              >
                your old draft (this challenge has been rewritten since)
              </summary>
              <div
                style={st(
                  `margin-top:6px;font-family:${MONO};font-size:10.5px;color:var(--muted);line-height:1.6`,
                )}
              >
                Kept as text for you to copy from — it was written against the previous
                version of this challenge, so it isn&apos;t loaded into the editor.
              </div>
              <pre
                style={st(
                  `margin:8px 0 2px;max-height:180px;overflow:auto;font-family:${MONO};font-size:11px;line-height:1.55;color:var(--body);background:var(--ed-bg);border:1px solid var(--line-soft);border-radius:6px;padding:8px 10px;white-space:pre-wrap`,
                )}
              >
                {staleDraft}
              </pre>
            </details>
          )}
          <div className={ui.flex1} />
          {giveUpVisible && (
            <div
              style={st(
                "margin-top:18px;border-top:1px solid var(--line-soft);padding-top:12px",
              )}
            >
              <button
                className="hgiveup"
                onClick={store.giveUp}
                style={st(
                  "background:var(--fail-wash);border:1px solid var(--fail-border);color:var(--fail);border-radius:6px;padding:6px 12px;font-size:12px;font-weight:500",
                )}
              >
                Mark lapsed — reschedule
              </button>
              <div
                style={st(
                  `margin-top:6px;font-family:${MONO};font-size:10.5px;color:var(--muted);line-height:1.6`,
                )}
              >
                counts as a failed review: stability shortens in proportion to how
                established it was — never to zero · difficulty rises · due tomorrow, and
                it stays in relearning until you pass it once
              </div>
            </div>
          )}
        </div>

        <div style={st("display:flex;flex-direction:column;min-width:0")}>
          <div
            style={st(
              "flex:1;min-height:0;padding:14px 16px;display:flex;flex-direction:column;gap:12px",
            )}
          >
            {!s.sandboxOk && (
              <div
                style={st(
                  `flex:none;font-family:${MONO};font-size:11.5px;color:var(--overdue);border:1px solid var(--overdue-border);border-radius:6px;padding:8px 12px`,
                )}
              >
                code runner unavailable — this browser blocked Web Workers, so nothing can
                be graded
              </div>
            )}
            {it.kind === "predict" ? (
              <PredictPane item={it} />
            ) : it.kind === "compare" ? (
              <ComparePane item={it} />
            ) : (
              <Editor item={it} typescript={c.meta.runtime === "typescript"} />
            )}
          </div>
          <ResultsDock item={it} />
        </div>
      </div>
    </div>
  );
}
