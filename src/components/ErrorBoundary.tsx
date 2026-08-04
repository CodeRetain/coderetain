import { Component, type ReactNode } from "react";
import * as persistence from "../state/persistence";
import { trackError } from "../lib/analytics";
import { st, MONO } from "../lib/style";

// Last line of defence: a render crash swaps the app for this screen instead
// of a blank page. It deliberately depends on nothing that can crash with the
// app — no store, no views — just persistence helpers and static markup.
//
// The escape hatches are ordered by how much they destroy: reload (nothing),
// download a backup (nothing), reset saved data (everything, and only after a
// second confirming click — memory data is the product, it is never cleared
// silently).

interface EBState {
  crashed: boolean;
  armed: boolean;
  note: string | null;
}

/** The saved data as a downloadable file: a normal importable backup when the
 * snapshot still parses, otherwise the raw localStorage strings — corrupt
 * saved data is exactly when a rescue copy matters most. */
function downloadSavedData(): string {
  let payload: unknown = null;
  try {
    const snap = persistence.load();
    if (snap) {
      payload = persistence.toEnvelope(snap, Date.now(), persistence.loadLog());
    } else {
      const raw = localStorage.getItem(persistence.STORAGE_KEY);
      const rawLog = localStorage.getItem(persistence.LOG_KEY);
      if (raw === null && rawLog === null) return "No saved data found in this browser.";
      payload = { [persistence.STORAGE_KEY]: raw, [persistence.LOG_KEY]: rawLog };
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `coderetain-rescue-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return "Backup downloaded — it restores via Progress & privacy → Import backup.";
  } catch {
    return "Couldn't read saved data (storage is blocked in this browser).";
  }
}

const ghost = `background:var(--surface-2);border:1px solid var(--line-strong);color:var(--ink);border-radius:6px;padding:7px 14px;font-size:12.5px;font-weight:500`;

export class ErrorBoundary extends Component<{ children: ReactNode }, EBState> {
  state: EBState = { crashed: false, armed: false, note: null };
  private disarmTimer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(): Partial<EBState> {
    return { crashed: true };
  }

  componentDidCatch(error: unknown) {
    // privacy rule: only the event name and a coarse repeat count leave the
    // browser. Stacks can quote challenge code, so the error object goes to
    // the local console alone — and, hashed, to the dedupe key that keeps a
    // crash loop from sending hundreds of identical events.
    trackError(error);
    console.error(error);
  }

  componentWillUnmount() {
    clearTimeout(this.disarmTimer);
  }

  private download = () => {
    this.setState({ note: downloadSavedData(), armed: false });
  };

  private reset = () => {
    if (!this.state.armed) {
      this.setState({
        armed: true,
        note:
          "This erases your progress, review history, and drafts in this browser. " +
          "Download your data first. Click again to confirm.",
      });
      clearTimeout(this.disarmTimer);
      this.disarmTimer = setTimeout(
        () => this.setState({ armed: false, note: null }),
        4000,
      );
      return;
    }
    clearTimeout(this.disarmTimer);
    try {
      persistence.clear();
      persistence.clearLog();
    } catch {
      /* storage blocked: nothing to clear anyway */
    }
    window.location.reload();
  };

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div
        style={st(
          `min-height:100dvh;display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--ink);font-family:var(--font-body);font-size:14px;padding:24px`,
        )}
      >
        <div role="alert" style={st("max-width:560px")}>
          <div
            style={st(
              `font-family:${MONO};font-size:12px;color:var(--fail);letter-spacing:1px`,
            )}
          >
            something went wrong
          </div>
          <h1
            style={st(
              "margin:10px 0 0;font-size:22px;font-weight:700;letter-spacing:-0.4px;line-height:1.3",
            )}
          >
            CodeRetain hit an error it couldn't recover from.
          </h1>
          <p
            style={st(
              "margin:12px 0 0;font-size:13.5px;line-height:1.7;color:var(--body);text-wrap:pretty",
            )}
          >
            Your progress lives in this browser's storage and a crash like this doesn't
            touch it — reloading almost always brings everything back.
          </p>
          <div
            style={st(
              "display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:20px",
            )}
          >
            <button
              className="hbright"
              onClick={() => window.location.reload()}
              style={st(
                "background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:7px;padding:7px 18px;font-size:13px;font-weight:650",
              )}
            >
              Reload
            </button>
            <button className="hbtn" onClick={this.download} style={st(ghost)}>
              Download my data
            </button>
            <button
              className="hwipe"
              onClick={this.reset}
              style={st(
                "background:transparent;border:1px solid var(--fail-border);color:var(--fail);border-radius:7px;padding:7px 14px;font-size:12.5px",
              )}
            >
              {this.state.armed ? "Click again to erase everything" : "Reset saved data"}
            </button>
          </div>
          {this.state.note && (
            <div
              style={st(
                `margin-top:14px;font-family:${MONO};font-size:11.5px;line-height:1.7;color:${this.state.armed ? "var(--fail)" : "var(--code-chip-ink)"}`,
              )}
            >
              {this.state.note}
            </div>
          )}
          <p
            style={st(
              `margin:18px 0 0;font-family:${MONO};font-size:10.5px;line-height:1.7;color:var(--muted)`,
            )}
          >
            Reset is the last resort for a crash that returns after every reload — it
            clears this browser's saved CodeRetain data so the app can boot fresh.
          </p>
        </div>
      </div>
    );
  }
}
