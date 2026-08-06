import { useEffect, useRef, useState } from "react";
import { store, useStore } from "../state/store";
import { hasOptedOut, setOptOut } from "../lib/analytics";
import { shortcutsEnabled, setShortcutsEnabled } from "../lib/prefs";
import { st, MONO } from "../lib/style";
import { AppearanceSection } from "./AppearanceSection";
import ui from "../styles/ui.module.css";

// Data safety lives here: download a backup, restore one, or reset. Every
// destructive path asks twice, because localStorage is the only copy.

function fmtSaved(ts: number | null): string {
  if (ts == null) return "not saved yet";
  const d = new Date(ts);
  return (
    d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
    " " +
    d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
  );
}

const btn = `background:var(--surface-2);border:1px solid var(--line-strong);color:var(--ink);border-radius:6px;padding:6px 12px;font-size:12.5px;font-family:${MONO}`;
const danger = `background:transparent;border:1px solid var(--fail-border);color:var(--fail);border-radius:6px;padding:6px 12px;font-size:12.5px;font-family:${MONO}`;

export function SettingsPanel() {
  const s = useStore();
  const fileInput = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [optedOut, setOptedOut] = useState(hasOptedOut);
  const [keysOn, setKeysOn] = useState(shortcutsEnabled);

  // Non-modal dialog focus contract: focus moves into the panel on open and
  // back to the opener on close (Esc closes via the global handler). No trap —
  // tabbing past the edge intentionally returns to the page.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => opener?.focus?.();
  }, []);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // let the same file be picked twice
    if (!file) return;
    const text = await file.text();
    const ok = window.confirm(
      "Import replaces your current progress with the contents of this file. " +
        "This can't be undone — export a backup first if you want to keep what you have.\n\nReplace current progress?",
    );
    if (!ok) return;
    store.importProgress(text);
  }

  return (
    <div
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-labelledby="settings-title"
      style={st(
        // The panel is anchored to the footer and grows upward, so on a short
        // viewport its top — and the controls up there — used to end up above
        // the fold with no way to reach them. It scrolls itself instead.
        //
        // The cap is 100% of the positioned ancestor, not 100dvh. That
        // ancestor already sits below the header, so a viewport-relative cap
        // let the panel grow taller than its own container and overflow
        // upward across the header — where, at z-index 40, it swallowed the
        // clicks meant for the theme toggle. A container-relative cap also
        // survives the header wrapping to two rows under 360px, which a fixed
        // pixel subtraction would not.
        "position:absolute;right:16px;bottom:52px;z-index:40;width:min(420px,calc(100vw - 32px));max-height:calc(100% - 60px);overflow-y:auto;overscroll-behavior:contain;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-card);padding:16px;box-shadow:var(--shadow-modal)",
      )}
    >
      <div style={st("display:flex;align-items:baseline;gap:10px;margin-bottom:12px")}>
        <h2 id="settings-title" style={st("margin:0;font-size:14px;font-weight:650")}>
          Your progress
        </h2>
        <span className={ui.flex1} />
        <button
          className="hghost"
          onClick={store.closeSettings}
          aria-label="Close settings"
          style={st(
            `background:transparent;border:1px solid var(--line-strong);color:var(--muted);border-radius:6px;padding:2px 9px;font-size:12px;font-family:${MONO}`,
          )}
        >
          close
        </button>
      </div>

      <p style={st("margin:0 0 12px;font-size:12.5px;line-height:1.6;color:var(--body)")}>
        Progress saved locally · {fmtSaved(s.savedAt)}. It lives in this browser only.
        Clearing site data, using a private window, or switching browsers loses it, so
        download a backup if it matters to you.
      </p>

      <div style={st("display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px")}>
        <button className="hbtn" onClick={store.exportProgress} style={st(btn)}>
          Export backup
        </button>
        <button
          className="hbtn"
          onClick={() => fileInput.current?.click()}
          style={st(btn)}
        >
          Import backup
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          onChange={onFile}
          style={st("display:none")}
          aria-hidden="true"
          tabIndex={-1}
        />
        <button className="hwipe" onClick={store.resetProgress} style={st(danger)}>
          {s.resetArmed ? "Click again to erase everything" : "Reset progress"}
        </button>
      </div>

      {s.importError && (
        <div
          role="alert"
          style={st(
            `font-family:${MONO};font-size:11.5px;color:var(--fail);border:1px solid var(--fail-border);border-radius:6px;padding:8px 10px;margin-bottom:12px;line-height:1.6`,
          )}
        >
          {s.importError}
        </div>
      )}
      {s.importNotice && (
        <div
          role="status"
          style={st(
            `font-family:${MONO};font-size:11.5px;color:var(--code-chip-ink);border:1px solid var(--ac-border);border-radius:6px;padding:8px 10px;margin-bottom:12px;line-height:1.6`,
          )}
        >
          {s.importNotice}
        </div>
      )}

      <AppearanceSection />

      <div style={st("border-top:1px solid var(--line-soft);padding-top:12px")}>
        <label className={ui.checkRow}>
          <input
            type="checkbox"
            checked={!optedOut}
            onChange={(e) => {
              const on = e.target.checked;
              setOptedOut(!on);
              setOptOut(!on);
            }}
            className={ui.mt3}
          />
          <span>
            Share anonymous usage stats. Which lessons get opened and whether challenges
            pass — never your code, your answers, or anything you type.
          </span>
        </label>
        {/* outside the label: an interactive control nested in a label toggles
            the checkbox in some browsers */}
        <button
          onClick={store.openPrivacy}
          style={st(
            "margin:4px 0 0 26px;background:none;border:none;padding:0;color:var(--ac-ink);font-size:12.5px;text-decoration:underline;cursor:pointer",
          )}
        >
          What's collected
        </button>
      </div>

      <div
        style={st(
          "border-top:1px solid var(--line-soft);margin-top:12px;padding-top:12px",
        )}
      >
        <label className={ui.checkRow}>
          <input
            type="checkbox"
            checked={keysOn}
            onChange={(e) => {
              setKeysOn(e.target.checked);
              setShortcutsEnabled(e.target.checked);
            }}
            className={ui.mt3}
          />
          <span>
            Single-key shortcuts (?, m, 1–3). Turn off if you use speech input or hit them
            by accident — Esc and ⌘/Ctrl ↩ always work.
          </span>
        </label>
      </div>
    </div>
  );
}
