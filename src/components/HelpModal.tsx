import { store } from "../state/store";
import { st, MONO } from "../lib/style";

const ROWS = [
  { keys: "↩", desc: "lesson → challenge · continue after a pass · start due reviews from home" },
  { keys: "⌘/Ctrl ↩", desc: "run tests / check output — works inside the editor" },
  { keys: "1 2 3", desc: "reveal hint tiers, in order" },
  { keys: "m", desc: "toggle the skill map" },
  { keys: "?", desc: "this panel" },
  { keys: "esc", desc: "close panels · leave the challenge" },
];

export function HelpModal() {
  return (
    <div onClick={store.closeHelp} role="dialog" aria-label="Keyboard shortcuts" style={st("position:fixed;inset:0;background:rgba(1,4,9,0.72);z-index:60;display:flex;align-items:center;justify-content:center")}>
      <div onClick={(e) => e.stopPropagation()} style={st("width:480px;max-width:calc(100vw - 48px);background:#11161d;border:1px solid #2c3440;border-radius:12px;padding:22px 24px;box-shadow:0 24px 64px rgba(0,0,0,0.55)")}>
        <div style={st("display:flex;align-items:center;gap:10px;margin-bottom:14px")}>
          <div style={st("font-size:15px;font-weight:700")}>Keyboard</div>
          <span style={st("flex:1")} />
          <button className="hghost" onClick={store.closeHelp} aria-label="Close" style={st("width:26px;height:26px;background:transparent;border:1px solid #2c3440;color:#8b949e;border-radius:6px;font-size:12px")}>✕</button>
        </div>
        <div style={st("display:flex;flex-direction:column;gap:9px")}>
          {ROWS.map((row, i) => (
            <div key={i} style={st("display:flex;align-items:baseline;gap:14px")}>
              <span style={st(`flex:none;min-width:86px;font-family:${MONO};font-size:11px;color:var(--ac,#56d4c8);border:1px solid #2c3440;border-radius:5px;padding:2px 8px;text-align:center;background:#0d1117`)}>{row.keys}</span>
              <span style={st("font-size:12.5px;color:#b6c2cd;line-height:1.5")}>{row.desc}</span>
            </div>
          ))}
        </div>
        <div style={st(`margin-top:14px;font-family:${MONO};font-size:10.5px;color:#57606a;line-height:1.6`)}>while typing in the editor only ⌘/Ctrl ↩ and esc apply</div>
      </div>
    </div>
  );
}
