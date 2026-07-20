import { store, useStore } from "../../state/store";
import { st, MONO } from "../../lib/style";

// The runnable "example.js" box on the lesson screen.
export function ExampleRunner({ example }: { example: string }) {
  const s = useStore();
  const lines = example.split("\n").map((t, i) => ({ n: String(i + 1), t: t || " " }));

  return (
    <div style={st("margin-top:22px;background:#0d1117;border:1px solid #232a34;border-radius:9px;overflow:hidden")}>
      <div style={st("display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid #1c222b;background:#11161d")}>
        <span style={st(`font-family:${MONO};font-size:11px;color:#7a848e`)}>example.js · runs in the worker</span>
        <span style={st("flex:1")} />
        <button className="hbtn" onClick={store.runExample} disabled={s.exampleRunning} style={st("display:inline-flex;align-items:center;gap:8px;background:#161c24;border:1px solid #5f6a79;color:#dbe4ee;border-radius:6px;padding:4px 12px;font-size:12px;font-weight:500")}>
          Run example <span style={st(`font-family:${MONO};font-size:10px;color:#7a848e;border:1px solid #5f6a79;border-radius:4px;padding:0 5px;line-height:1.6`)}>⌘/Ctrl ↩</span>
        </button>
      </div>
      <div style={st("padding:12px 0;overflow-x:auto")}>
        {lines.map((line, i) => (
          <div key={i} style={st(`display:flex;font-family:${MONO};font-size:12.5px;line-height:1.65`)}>
            <span style={st("flex:none;width:44px;padding-right:14px;text-align:right;color:#7a848e;user-select:none")}>{line.n}</span>
            <span style={st("white-space:pre;color:#cdd7e0")}>{line.t}</span>
          </div>
        ))}
      </div>
      {s.exampleOut && (
        <div role="status" aria-live="polite" style={st("border-top:1px solid #1c222b;padding:10px 14px 12px;background:#0b0f14")}>
          <div style={st(`font-family:${MONO};font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#7a848e;margin-bottom:6px`)}>console</div>
          {s.exampleOut.map((row, i) => (
            <div key={i} style={st(`font-family:${MONO};font-size:12px;line-height:1.7;white-space:pre-wrap;color:${row.color}`)}>{row.text}</div>
          ))}
        </div>
      )}
    </div>
  );
}
