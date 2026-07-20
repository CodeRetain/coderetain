import { store } from "../../state/store";
import type { Outcome } from "../../engine/scheduler";
import { st, MONO } from "../../lib/style";

const TITLE: Record<Outcome["kind"], string> = {
  learned: "Learned.",
  reviewPass: "Retained.",
  practice: "Practice pass.",
  lapsed: "Lapsed.",
};

// The result of a committed attempt. Lapsed is red + a ghost continue; the rest
// are green with the stability gain floating up.
export function OutcomeBar({ outcome, continueLabel }: { outcome: Outcome; continueLabel: string }) {
  const bad = outcome.kind === "lapsed";
  const wrap = bad
    ? "flex:none;display:flex;align-items:center;gap:12px;padding:10px 16px;background:rgba(248,81,73,0.07);border-bottom:1px solid rgba(248,81,73,0.3)"
    : "flex:none;display:flex;align-items:center;gap:12px;padding:10px 16px;background:rgba(63,185,80,0.07);border-bottom:1px solid rgba(63,185,80,0.3)";

  return (
    <div style={st(wrap)}>
      <span style={st(`font-size:13px;font-weight:650;color:${bad ? "#f85149" : "#3fb950"}`)}>{TITLE[outcome.kind]}</span>
      <span style={st(`font-family:${MONO};font-size:11.5px;color:#9fb0c0`)}>{outcome.detail}</span>
      {outcome.gain && (
        <span style={st(`font-family:${MONO};font-size:11.5px;font-weight:700;color:var(--ac,#56d4c8);animation:crFloat 2.4s ease-out both`)}>{outcome.gain} stability</span>
      )}
      <span style={st("flex:1")} />
      {bad ? (
        <button autoFocus className="hbtn" onClick={store.continueAfter} style={st("display:inline-flex;align-items:center;gap:8px;background:#161c24;border:1px solid #2c3440;color:#dbe4ee;border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:600")}>
          {continueLabel} <span style={st(`font-family:${MONO};font-size:10px;color:#6e7681;border:1px solid #2c3440;border-radius:4px;padding:0 5px;line-height:1.6`)}>↩</span>
        </button>
      ) : (
        <button autoFocus className="hbright" onClick={store.continueAfter} style={st("display:inline-flex;align-items:center;gap:8px;background:var(--ac,#56d4c8);border:1px solid var(--ac,#56d4c8);color:#0b1016;border-radius:6px;padding:5px 14px;font-size:12.5px;font-weight:650")}>
          {continueLabel} <span style={st(`font-family:${MONO};font-size:10px;border:1px solid rgba(11,16,22,0.4);border-radius:4px;padding:0 5px;line-height:1.6`)}>↩</span>
        </button>
      )}
    </div>
  );
}
