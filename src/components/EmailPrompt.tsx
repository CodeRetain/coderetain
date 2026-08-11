import { useEffect, useState } from "react";
import { store } from "../state/store";
import { st, MONO } from "../lib/style";
import ui from "../styles/ui.module.css";

// Shown once, inline, after the first challenge is completed — never on load and
// never as a modal. Nothing in the app is gated behind it.
//
// The form is a Tally embed carrying both fields: email, and the one roadmap
// question. Without VITE_TALLY_FORM_URL set there's nothing to embed, so the
// prompt doesn't render at all (which is also what dev builds do).

const FORM_URL = import.meta.env.VITE_TALLY_FORM_URL as string | undefined;

interface TallyMessage {
  event?: string;
}

export function EmailPrompt() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!FORM_URL) return;
    function onMessage(e: MessageEvent) {
      // Only the embedded form gets to say it was submitted. Without this, any
      // frame on the page could mark the prompt complete with a crafted string.
      if (e.origin !== "https://tally.so") return;
      if (typeof e.data !== "string") return;
      let msg: TallyMessage;
      try {
        msg = JSON.parse(e.data) as TallyMessage;
      } catch {
        return;
      }
      if (msg.event === "Tally.FormSubmitted") store.completeEmailPrompt();
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  if (!FORM_URL) return null;

  return (
    <div
      style={st(
        "flex:none;border-top:1px solid var(--line-soft);background:var(--surface);padding:14px 20px;display:flex;flex-direction:column;gap:10px",
      )}
    >
      <div style={st("display:flex;align-items:flex-start;gap:14px")}>
        <div style={st("min-width:0")}>
          <div style={st("font-size:13.5px;font-weight:600;margin-bottom:3px")}>
            Nice — that one's scheduled now.
          </div>
          <div
            style={st(
              "font-size:12.5px;line-height:1.6;color:var(--body);max-width:60ch",
            )}
          >
            Want new lessons as they land, plus early access to sync and review reminders?
            Leave an email. Nothing here is locked behind it, and I'll ask one question
            about what to build next.
          </div>
        </div>
        <span className={ui.flex1} />
        {!open && (
          <button
            className="hbright"
            onClick={() => setOpen(true)}
            style={st(
              "flex:none;background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:6px;padding:6px 14px;font-size:12.5px;font-weight:650",
            )}
          >
            Sure
          </button>
        )}
        <button
          className="hghost"
          onClick={store.dismissEmailPrompt}
          style={st(
            `flex:none;background:transparent;border:1px solid var(--line-strong);color:var(--muted);border-radius:6px;padding:6px 12px;font-size:12.5px;font-family:${MONO}`,
          )}
        >
          No thanks
        </button>
      </div>
      {open && (
        <iframe
          src={FORM_URL}
          title="Get new lessons by email"
          loading="lazy"
          style={st(
            "width:100%;height:280px;border:1px solid var(--line);border-radius:8px;background:var(--ed-bg)",
          )}
        />
      )}
    </div>
  );
}
