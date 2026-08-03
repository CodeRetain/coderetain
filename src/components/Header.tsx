import { store, useStore } from "../state/store";
import { localDayNumber } from "../engine/scheduler";
import { st, MONO } from "../lib/style";
import ui from "../styles/ui.module.css";

export function Header() {
  const s = useStore();
  const due = store.dueList();
  // local calendar days, same as the streak itself — a 11pm review still
  // counts for today here
  const today = localDayNumber(store.now());
  const streakN =
    s.streak.last != null && today - s.streak.last <= 1 ? s.streak.count : 0;

  return (
    <header data-testid="app-header" className="crHeader">
      <div style={st("display:flex;align-items:center;gap:10px;min-width:0")}>
        <div
          style={st(
            `width:26px;height:26px;border:1.5px solid var(--ac,#56d4c8);border-radius:7px;display:flex;align-items:center;justify-content:center;font-family:${MONO};font-size:11px;font-weight:700;color:var(--ac,#56d4c8);letter-spacing:0.5px`,
          )}
        >
          cr
        </div>
        <div style={st("font-size:14.5px;font-weight:650;letter-spacing:-0.2px")}>
          CodeRetain
        </div>
        <div
          style={st(`font-family:${MONO};font-size:10.5px;color:#7a848e;margin-top:1px`)}
        >
          retention prototype
        </div>
      </div>
      <div className={ui.flex1} />
      <div className={`crHeaderActions ${ui.rowGap10}`}>
        {due.length > 0 ? (
          <button
            className="hbright"
            onClick={store.startReviews}
            title="Start reviews (Enter on home)"
            style={st(
              "display:inline-flex;align-items:center;gap:8px;background:var(--ac,#56d4c8);border:1px solid var(--ac,#56d4c8);color:#0b1016;border-radius:999px;padding:5px 14px;font-size:12.5px;font-weight:650",
            )}
          >
            Reviews due · {due.length}
          </button>
        ) : (
          <button
            className="hpillghost"
            onClick={store.toggleMap}
            aria-expanded={s.mapOpen}
            title="Nothing due — open the skill map"
            style={st(
              "display:inline-flex;align-items:center;gap:8px;background:transparent;border:1px solid #5f6a79;color:#8b949e;border-radius:999px;padding:5px 14px;font-size:12.5px;font-weight:500",
            )}
          >
            Reviews due · 0
          </button>
        )}
        <span style={st(`font-family:${MONO};font-size:11.5px;color:#8b949e`)}>
          streak {streakN}d
        </span>
        <div
          className="crHeaderRule"
          style={st("width:1px;height:20px;background:#232a34")}
        />
        <button
          className="hbtn"
          onClick={store.toggleMap}
          aria-expanded={s.mapOpen}
          style={st(
            "display:inline-flex;align-items:center;gap:7px;background:#161c24;border:1px solid #5f6a79;color:#dbe4ee;border-radius:6px;padding:5px 12px;font-size:12.5px;font-weight:500",
          )}
        >
          Skill map <span className={ui.kbdGh}>m</span>
        </button>
        <button
          className="hicon"
          onClick={store.toggleHelp}
          aria-label="Keyboard shortcuts"
          style={st(
            "width:30px;height:30px;background:#161c24;border:1px solid #5f6a79;color:#8b949e;border-radius:6px;font-size:13px;font-weight:600",
          )}
        >
          ?
        </button>
      </div>
    </header>
  );
}
