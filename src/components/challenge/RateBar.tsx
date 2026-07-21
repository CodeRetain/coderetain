import { store } from "../../state/store";
import { st } from "../../lib/style";
import ui from "../../styles/ui.module.css";

// Shown after an all-green review run: the learner rates recall before credit.
export function RateBar() {
  return (
    <div style={st("flex:none;display:flex;align-items:center;gap:12px;padding:10px 16px;background:rgba(86,212,200,0.06);border-bottom:1px solid rgba(86,212,200,0.3)")}>
      <span style={st("font-size:13px;font-weight:600;color:#e6edf3")}>All green. Rate the recall:</span>
      <button autoFocus className={`${ui.ghostBtn} hbtn`} onClick={() => store.rate(false)}>Pass — felt hard</button>
      <button className={`${ui.ghostBtn} hbtn`} onClick={() => store.rate(true)}>
        Pass — felt easy <span style={st("color:#8b949e")}>×1.3</span>
      </button>
      <span className={ui.monoMuted105}>easy multiplies the new interval by 1.3</span>
    </div>
  );
}
