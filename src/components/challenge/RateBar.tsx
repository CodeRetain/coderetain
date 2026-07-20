import { store } from "../../state/store";
import { st, MONO } from "../../lib/style";

// Shown after an all-green review run: the learner rates recall before credit.
export function RateBar() {
  return (
    <div style={st("flex:none;display:flex;align-items:center;gap:12px;padding:10px 16px;background:rgba(86,212,200,0.06);border-bottom:1px solid rgba(86,212,200,0.3)")}>
      <span style={st("font-size:13px;font-weight:600;color:#e6edf3")}>All green. Rate the recall:</span>
      <button autoFocus className="hbtn" onClick={() => store.rate(false)} style={st("background:#161c24;border:1px solid #2c3440;color:#dbe4ee;border-radius:6px;padding:5px 12px;font-size:12.5px;font-weight:500")}>Pass — felt hard</button>
      <button className="hbtn" onClick={() => store.rate(true)} style={st("background:#161c24;border:1px solid #2c3440;color:#dbe4ee;border-radius:6px;padding:5px 12px;font-size:12.5px;font-weight:500")}>
        Pass — felt easy <span style={st("color:#8b949e")}>×1.3</span>
      </button>
      <span style={st(`font-family:${MONO};font-size:10.5px;color:#57606a`)}>easy multiplies the new interval by 1.3</span>
    </div>
  );
}
