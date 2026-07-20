import { store, useStore } from "../../state/store";
import type { Item } from "../../types";
import { st, MONO } from "../../lib/style";
import { RateBar } from "./RateBar";
import { OutcomeBar } from "./OutcomeBar";

export function ResultsDock({ item }: { item: Item }) {
  const s = useStore();
  const isPredict = item.kind === "predict";
  const res = s.results;
  const due = store.dueList();

  let head: string;
  let headColor: string;
  if (s.timedOut) {
    head = "terminated at 2s — infinite loop suspected";
    headColor = "#f85149";
  } else if (res) {
    const passN = res.filter((r) => r.pass).length;
    const all = passN === res.length;
    headColor = all ? "#3fb950" : "#f85149";
    head = isPredict
      ? all
        ? `output matches · ${passN}/${res.length} lines`
        : `${passN}/${res.length} lines match`
      : `tests ${passN}/${res.length} passing`;
  } else {
    head = isPredict ? "output check" : "tests — not run yet";
    headColor = "#7a848e";
  }

  const showRate = s.passed && s.mode === "review" && !s.sessionDone && !s.outcome;
  const noRun = !res && !s.fatal;
  const noRunText = isPredict
    ? "type your prediction, then Check output (⌘/Ctrl ↩) — it runs the code once in the worker and compares line by line"
    : "⌘/Ctrl ↩ runs the suite · the stub fails as-is — that is the point";
  const continueLabel = s.mode === "review" && due.length ? `Next review (${due.length} due)` : "Done";

  return (
    <div style={st("flex:none;height:252px;display:flex;flex-direction:column;border-top:1px solid #1c222b;background:#0b0f14")}>
      <div style={st("flex:none;display:flex;align-items:center;gap:12px;padding:8px 16px;border-bottom:1px solid #161c24")}>
        <span role="status" aria-live="polite" style={st(`font-family:${MONO};font-size:11.5px;font-weight:600;color:${headColor}`)}>{head}</span>
        <span style={st("flex:1")} />
        <span style={st(`font-family:${MONO};font-size:10px;color:#7a848e`)}>isolated Web Worker · 2s execution timeout · console captured</span>
      </div>

      {showRate && <RateBar />}
      {s.outcome && <OutcomeBar outcome={s.outcome} continueLabel={continueLabel} />}

      <div style={st("flex:1;min-height:0;overflow-y:auto")}>
        {noRun && (
          <div style={st(`padding:14px 16px;font-family:${MONO};font-size:11.5px;color:#7a848e;line-height:1.7`)}>{noRunText}</div>
        )}
        {s.fatal && (
          <div role="alert" style={st(`padding:14px 16px;font-family:${MONO};font-size:12px;color:#f85149`)}>{s.fatal}</div>
        )}
        {s.timedOut && (
          <div role="alert" style={st(`padding:10px 16px;font-family:${MONO};font-size:11.5px;color:#f85149;border-bottom:1px solid #161c24`)}>the worker was terminated at 2s and the app is fine — check for a loop that never exits</div>
        )}
        {(res ?? []).map((r, i) => {
          const name = r.name + (!r.pass && r.label ? ` · ${r.label}` : "");
          const hasDiff = !r.pass && r.expected !== undefined;
          return (
            <div key={i} style={st("padding:7px 16px;border-bottom:1px solid #10151c")}>
              <div style={st("display:flex;align-items:baseline;gap:10px")}>
                <span style={st(`flex:none;font-family:${MONO};font-size:12px;font-weight:700;color:${r.pass ? "#3fb950" : "#f85149"}`)}>{r.pass ? "✓" : "✕"}</span>
                <span style={st(`font-family:${MONO};font-size:12px;color:#cdd7e0`)}>{name}</span>
                {r.pass && r.predict && (
                  <span style={st(`font-family:${MONO};font-size:11.5px;color:#7a848e`)}>{r.expected}</span>
                )}
              </div>
              {hasDiff && (
                <div style={st(`margin:5px 0 2px 22px;display:flex;flex-direction:column;gap:2px;font-family:${MONO};font-size:11.5px;line-height:1.6`)}>
                  <div>
                    <span style={st("color:#7a848e;display:inline-block;min-width:104px")}>{r.predict ? "actual output" : "expected"}</span>{" "}
                    <span style={st("color:#3fb950;white-space:pre-wrap")}>{r.expected}</span>
                  </div>
                  <div>
                    <span style={st("color:#7a848e;display:inline-block;min-width:104px")}>{r.predict ? "you predicted" : "received"}</span>{" "}
                    <span style={st("color:#f85149;white-space:pre-wrap")}>{r.actual}</span>
                  </div>
                </div>
              )}
              {!r.pass && r.error && (
                <div style={st(`margin:5px 0 2px 22px;font-family:${MONO};font-size:11.5px;color:#f85149;white-space:pre-wrap`)}>{r.error}</div>
              )}
              {r.logs && r.logs.length > 0 && (
                <div style={st(`margin:4px 0 2px 22px;font-family:${MONO};font-size:11px;color:#7a848e;white-space:pre-wrap`)}>console: {r.logs.join(" · ")}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
