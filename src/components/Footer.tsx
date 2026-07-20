import { store, useStore } from "../state/store";
import { fdate } from "../engine/scheduler";
import { st, MONO } from "../lib/style";

export function Footer() {
  const s = useStore();
  const clockLabel = `${fdate(store.now())} ${new Date(store.now()).getFullYear()}`;
  const offsetLabel = `+${Math.round(s.clockOffset / 86_400_000)}d`;
  const mono5 = `background:#161c24;border:1px solid #2c3440;color:#adb8c2;border-radius:5px;padding:2px 9px;font-size:11px;font-family:${MONO}`;

  return (
    <footer style={st("flex:none;display:flex;align-items:center;gap:12px;height:40px;padding:0 20px;border-top:1px solid #1c222b;background:#0d1117")}>
      <span style={st(`font-family:${MONO};font-size:11px;color:#6e7681`)}>
        demo clock — {clockLabel} ({offsetLabel})
      </span>
      <button className="hclock" onClick={() => store.advance(1)} style={st(mono5)}>+1 day</button>
      <button className="hclock" onClick={() => store.advance(7)} style={st(mono5)}>+1 week</button>
      <button className="hresetclock" onClick={store.resetClock} style={st(`background:transparent;border:1px solid #232a34;color:#6e7681;border-radius:5px;padding:2px 9px;font-size:11px;font-family:${MONO}`)}>reset</button>
      <span style={st("flex:1")} />
      <span style={st(`font-family:${MONO};font-size:10.5px;color:#57606a`)}>
        {s.storage === "local" ? "state: localStorage" : "state: in-memory (no localStorage)"}
      </span>
      <button className="hwipe" onClick={store.wipe} style={st(`background:transparent;border:1px solid #232a34;color:#6e7681;border-radius:5px;padding:2px 9px;font-size:10.5px;font-family:${MONO}`)}>
        {s.wipeArmed ? "sure? click again" : "wipe demo data"}
      </button>
      <span style={st(`font-family:${MONO};font-size:10.5px;color:#57606a`)}>? shortcuts · ⌘/Ctrl ↩ run</span>
    </footer>
  );
}
