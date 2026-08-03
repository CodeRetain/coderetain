import { store, useStore } from "../../state/store";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";
import { isEditorItem } from "../../types";
import { RichText } from "../lesson/RichText";
import { HintLadder } from "./HintLadder";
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

  return (
    <div style={st("height:100%;display:flex;flex-direction:column")}>
      <div data-testid="challenge-bar" className="crChallengeBar">
        <button
          className="hghost"
          onClick={store.goHome}
          style={st(
            "background:transparent;border:1px solid #5f6a79;color:#8b949e;border-radius:6px;padding:3px 10px;font-size:12px",
          )}
        >
          ← esc
        </button>
        <span
          className={ui.monoMuted11Nowrap}
          style={st("min-width:0;overflow:hidden;text-overflow:ellipsis")}
        >
          {c.num} · {c.title}
        </span>
        <span
          data-testid="challenge-mode"
          style={st(
            `font-family:${MONO};font-size:10.5px;letter-spacing:0.6px;text-transform:uppercase;color:var(--ac,#56d4c8);border:1px solid rgba(86,212,200,0.4);border-radius:4px;padding:1px 7px;white-space:nowrap`,
          )}
        >
          {MODE_LABEL[s.mode]}
        </span>
        <span
          style={st(
            `font-family:${MONO};font-size:10.5px;letter-spacing:0.6px;text-transform:uppercase;color:#8b949e;border:1px solid #2c3440;border-radius:4px;padding:1px 7px;white-space:nowrap`,
          )}
        >
          {it.kindLabel}
        </span>
        <span className={ui.flex1} />
        {s.mode === "review" && (
          <span className={ui.monoSubtle11}>queue: {due.length} due</span>
        )}
      </div>

      <div className="crChallengeGrid">
        <div className="crChallengeBrief">
          <h2
            style={st(
              "margin:0 0 12px;font-size:19px;font-weight:700;letter-spacing:-0.3px;line-height:1.3",
            )}
          >
            {it.title}
          </h2>
          <RichText
            paras={it.paras}
            paraStyle="margin:0 0 12px;font-size:13.5px;line-height:1.65;color:#b6c2cd;text-wrap:pretty"
            codeStyle={`font-family:${MONO};font-size:11.5px;background:#161c24;border:1px solid #232a34;border-radius:4px;padding:1px 5px;color:#8fd8cf;white-space:nowrap`}
          />
          <HintLadder hints={it.hints} />
          {isEditorItem(it) && it.debrief && s.passed && (
            <DebriefPanel title="compare with an expert solution" d={it.debrief} />
          )}
          {staleDraft !== null && (
            <details
              style={st(
                "margin-top:14px;border:1px dashed #2c3440;border-radius:8px;padding:8px 12px",
              )}
            >
              <summary
                style={st(
                  `cursor:pointer;font-family:${MONO};font-size:11px;color:#8b949e`,
                )}
              >
                your old draft (this challenge has been rewritten since)
              </summary>
              <div
                style={st(
                  `margin-top:6px;font-family:${MONO};font-size:10.5px;color:#7a848e;line-height:1.6`,
                )}
              >
                Kept as text for you to copy from — it was written against the previous
                version of this challenge, so it isn&apos;t loaded into the editor.
              </div>
              <pre
                style={st(
                  `margin:8px 0 2px;max-height:180px;overflow:auto;font-family:${MONO};font-size:11px;line-height:1.55;color:#9fb0c0;background:#0d1117;border:1px solid #1c222b;border-radius:6px;padding:8px 10px;white-space:pre-wrap`,
                )}
              >
                {staleDraft}
              </pre>
            </details>
          )}
          <div className={ui.flex1} />
          {giveUpVisible && (
            <div
              style={st("margin-top:18px;border-top:1px solid #1c222b;padding-top:12px")}
            >
              <button
                className="hgiveup"
                onClick={store.giveUp}
                style={st(
                  "background:rgba(248,81,73,0.06);border:1px solid rgba(248,81,73,0.4);color:#f85149;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:500",
                )}
              >
                Mark lapsed — reschedule
              </button>
              <div
                style={st(
                  `margin-top:6px;font-family:${MONO};font-size:10.5px;color:#7a848e;line-height:1.6`,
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
                  `flex:none;font-family:${MONO};font-size:11.5px;color:#d29922;border:1px solid rgba(210,153,34,0.4);border-radius:6px;padding:8px 12px`,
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
