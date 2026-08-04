import { useEffect, useRef } from "react";
import { store } from "../state/store";
import { st, MONO } from "../lib/style";
import ui from "../styles/ui.module.css";

const ROWS = [
  {
    keys: "↩",
    desc: "lesson → challenge · continue after a pass · start today's session from home",
  },
  { keys: "⌘/Ctrl ↩", desc: "run tests / check output — works inside the editor" },
  { keys: "1 2 3", desc: "reveal hint tiers, in order" },
  { keys: "m", desc: "toggle the skill map" },
  { keys: "?", desc: "this panel" },
  { keys: "esc", desc: "leave the editor · close panels · leave the challenge" },
];

export function HelpModal() {
  const closeBtn = useRef<HTMLButtonElement>(null);

  // Modal focus contract: focus moves in on open, cycles inside (the close
  // button is the only stop), and returns to the opener on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const trapTab = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    e.preventDefault();
    closeBtn.current?.focus();
  };

  return (
    <div
      onClick={store.closeHelp}
      onKeyDown={trapTab}
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-title"
      style={st(
        "position:fixed;inset:0;background:var(--scrim);z-index:60;display:flex;align-items:center;justify-content:center",
      )}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={st(
          "width:480px;max-width:calc(100vw - 48px);background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:22px 24px;box-shadow:var(--shadow-modal)",
        )}
      >
        <div style={st("display:flex;align-items:center;gap:10px;margin-bottom:14px")}>
          <h2 id="help-title" style={st("margin:0;font-size:15px;font-weight:700")}>
            Keyboard
          </h2>
          <span className={ui.flex1} />
          <button
            ref={closeBtn}
            className={`${ui.iconBtn} hghost`}
            onClick={store.closeHelp}
            aria-label="Close keyboard help"
          >
            ✕
          </button>
        </div>
        <div style={st("display:flex;flex-direction:column;gap:9px")}>
          {ROWS.map((row, i) => (
            <div key={i} style={st("display:flex;align-items:baseline;gap:14px")}>
              <span
                style={st(
                  `flex:none;min-width:86px;font-family:${MONO};font-size:11px;color:var(--ac-ink);border:1px solid var(--line);border-radius:5px;padding:2px 8px;text-align:center;background:var(--surface-2)`,
                )}
              >
                {row.keys}
              </span>
              <span style={st("font-size:12.5px;color:var(--body);line-height:1.5")}>
                {row.desc}
              </span>
            </div>
          ))}
        </div>
        <div
          style={st(
            `margin-top:14px;font-family:${MONO};font-size:10.5px;color:var(--muted);line-height:1.6`,
          )}
        >
          while typing in the editor only ⌘/Ctrl ↩ and esc apply · single-key shortcuts
          can be turned off under Progress &amp; privacy
        </div>
      </div>
    </div>
  );
}
