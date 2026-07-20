import { store, useStore } from "../state/store";
import { fdate } from "../engine/scheduler";
import { st, MONO } from "../lib/style";

const APP_VERSION = __APP_VERSION__;
const REPO_URL = import.meta.env.VITE_REPO_URL as string | undefined;

const mono5 = `background:#161c24;border:1px solid #2c3440;color:#adb8c2;border-radius:5px;padding:2px 9px;font-size:11px;font-family:${MONO}`;
const link = `background:none;border:none;padding:0;font-family:${MONO};font-size:10.5px;color:#6e7681;text-decoration:underline;cursor:pointer`;

// Time travel and one-click wipe are prototype tooling, not launch UI. They're
// still useful for recording the demo GIF, so they live behind ?demo=1.
function DemoTools() {
  const s = useStore();
  const clockLabel = `${fdate(store.now())} ${new Date(store.now()).getFullYear()}`;
  const offsetLabel = `+${Math.round(s.clockOffset / 86_400_000)}d`;

  return (
    <>
      <span style={st(`font-family:${MONO};font-size:11px;color:#6e7681;white-space:nowrap`)}>
        demo clock — {clockLabel} ({offsetLabel})
      </span>
      <button className="hclock" onClick={() => store.advance(1)} style={st(mono5)}>+1 day</button>
      <button className="hclock" onClick={() => store.advance(7)} style={st(mono5)}>+1 week</button>
      <button className="hresetclock" onClick={store.resetClock} style={st(`background:transparent;border:1px solid #232a34;color:#6e7681;border-radius:5px;padding:2px 9px;font-size:11px;font-family:${MONO}`)}>reset</button>
      <button className="hwipe" onClick={store.wipe} style={st(`background:transparent;border:1px solid #232a34;color:#6e7681;border-radius:5px;padding:2px 9px;font-size:10.5px;font-family:${MONO}`)}>
        {s.wipeArmed ? "sure? click again" : "wipe demo data"}
      </button>
      <span style={st("flex:none;width:1px;height:16px;background:#232a34")} />
    </>
  );
}

export function Footer() {
  const s = useStore();

  return (
    <footer style={st("flex:none;display:flex;align-items:center;gap:12px;height:40px;padding:0 20px;border-top:1px solid #1c222b;background:#0d1117;overflow-x:auto")}>
      {s.demoTools && <DemoTools />}

      <button className="hbtn" onClick={store.toggleSettings} aria-expanded={s.settingsOpen} style={st(mono5)}>
        Progress &amp; privacy
      </button>
      <span style={st(`font-family:${MONO};font-size:10.5px;color:#57606a;white-space:nowrap`)}>
        {s.storage === "local"
          ? "saved in this browser — export a backup before clearing site data"
          : "in-memory only — localStorage is blocked, so progress won't survive a reload"}
      </span>

      <span style={st("flex:1")} />

      <button onClick={store.openPrivacy} style={st(link)}>privacy</button>
      {REPO_URL && (
        <a href={REPO_URL} target="_blank" rel="noreferrer noopener" style={st(`font-family:${MONO};font-size:10.5px;color:#6e7681`)}>
          source
        </a>
      )}
      <span style={st(`font-family:${MONO};font-size:10.5px;color:#57606a;white-space:nowrap`)}>v{APP_VERSION}</span>
      <span style={st(`font-family:${MONO};font-size:10.5px;color:#57606a;white-space:nowrap`)}>? shortcuts · ⌘/Ctrl ↩ run</span>
    </footer>
  );
}
