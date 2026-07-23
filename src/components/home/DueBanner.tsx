import { store } from "../../state/store";
import type { Concept } from "../../types";
import { st, MONO } from "../../lib/style";
import ui from "../../styles/ui.module.css";

export function DueBanner({ due }: { due: Concept[] }) {
  return (
    <div style={st("display:flex;flex-wrap:wrap;align-items:center;gap:12px 18px;background:rgba(86,212,200,0.06);border:1px solid rgba(86,212,200,0.35);border-radius:10px;padding:16px 20px;margin-bottom:26px")}>
      <div style={st("min-width:0;flex:1 1 220px")}>
        <div style={st("font-size:17px;font-weight:650")}>Reviews due · {due.length}</div>
        <div style={st(`margin-top:4px;font-family:${MONO};font-size:11.5px;color:#8b949e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`)}>
          {due.map((c) => c.title).join("  ·  ")}
        </div>
      </div>
      <button data-testid="start-reviews" className="hbright" onClick={store.startReviews} style={st("display:inline-flex;align-items:center;gap:9px;background:var(--ac,#56d4c8);border:1px solid var(--ac,#56d4c8);color:#0b1016;border-radius:7px;padding:8px 16px;font-size:13px;font-weight:650")}>
        Start reviews <span className={ui.kbdAc}>↩</span>
      </button>
    </div>
  );
}
