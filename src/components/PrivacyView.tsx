import { useState } from "react";
import { store } from "../state/store";
import { EVENTS, hasOptedOut, setOptOut } from "../lib/analytics";
import { st, MONO } from "../lib/style";
import ui from "../styles/ui.module.css";

// One screen, no legal boilerplate. If something on this page stops being true,
// the fix is the code, not the wording.

const H = "margin:26px 0 8px;font-size:14px;font-weight:650";
const P =
  "margin:0 0 10px;font-size:13.5px;line-height:1.7;color:var(--body);max-width:64ch;text-wrap:pretty";

export function PrivacyView() {
  const [optedOut, setOptedOut] = useState(hasOptedOut);

  return (
    <div style={st("max-width:760px;margin:0 auto;padding:36px 32px 72px")}>
      <button
        className="hghost"
        onClick={store.goHome}
        style={st(
          `background:transparent;border:1px solid var(--line-strong);color:var(--muted);border-radius:6px;padding:3px 10px;font-size:12px;font-family:${MONO}`,
        )}
      >
        ← back
      </button>

      <h1
        style={st(
          "margin:20px 0 6px;font-size:26px;font-weight:700;letter-spacing:-0.5px",
        )}
      >
        Privacy
      </h1>
      <div className={ui.monoMuted11}>last updated 2026-07-22</div>

      <p style={st(`${P};margin-top:18px`)}>
        No account, no login. Your code and your progress stay in this browser. CodeRetain
        does send a small amount of anonymous usage data so I can tell which lessons work
        and which ones people bounce off. You can turn that off below and everything keeps
        working.
      </p>

      <h2 style={st(H)}>What stays on your machine</h2>
      <p style={st(P)}>
        Everything you write. Challenge code runs in a Web Worker in your own browser and
        is graded there. Your drafts, review schedule, streak, and ratings are stored in
        localStorage under the key{" "}
        <code style={st(`font-family:${MONO};font-size:12px;color:var(--code-chip-ink)`)}>
          coderetain-v1
        </code>
        , and your review history (when you reviewed what, how many tries, which hint tier
        you reached) under{" "}
        <code style={st(`font-family:${MONO};font-size:12px;color:var(--code-chip-ink)`)}>
          coderetain-log-v1
        </code>
        . Neither is uploaded. Nothing you type in the editor leaves the page.
      </p>

      <h2 style={st(H)}>What gets sent</h2>
      <p style={st(P)}>
        A fixed list of events, with no free text attached. Each one can carry the concept
        id, the track, the mode (first pass, practice, review), the challenge kind, and —
        for review-quality events — fixed categories only: whether the first try passed,
        an attempt-count bucket (1/2/3/4+), which hint tier was reached (none / conceptual
        / code / solution), the easy or hard rating, and a coarse how-overdue bucket.
        That's the whole payload:
      </p>
      <ul
        style={st(
          `margin:0 0 10px;padding-left:20px;font-family:${MONO};font-size:12px;color:var(--body);line-height:1.9`,
        )}
      >
        {EVENTS.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
      <p style={st(P)}>
        If the app itself crashes, a{" "}
        <code style={st(`font-family:${MONO};font-size:12px;color:var(--code-chip-ink)`)}>
          client_error
        </code>{" "}
        event records that it happened, with a coarse repeat count so a crash that loops
        sends a handful of events instead of hundreds. The error text and stack trace,
        which could quote your code, never leave the browser — telling one crash from
        another is done inside the page, against a hash of the error with every number and
        quoted value stripped out first.
      </p>
      <p style={st(P)}>
        Not sent, ever: editor contents, submitted code, predict answers, the text of any
        hint or solution, or any identifier you'd recognise as you. Autocapture and
        session replay are both switched off in code, so there's no recording of your
        screen or your clicks.
      </p>

      <h2 style={st(H)}>Third parties</h2>
      <p style={st(P)}>
        Two, and only these two. <strong>PostHog</strong> (EU/US cloud, free tier)
        receives the events above. <strong>Tally</strong> receives your email address and
        your answer to the roadmap question, but only if you choose to fill in that form.
        Fonts are bundled with the app rather than loaded from Google, so a normal visit
        talks to nobody except the host it's served from.
      </p>

      <h2 style={st(H)}>Retention</h2>
      <p style={st(P)}>
        Usage events are kept for 12 months, then dropped. Email addresses are kept until
        you unsubscribe, and every email has an unsubscribe link. If you'd rather I delete
        something sooner, mail me and I will.
      </p>

      <h2 style={st(H)}>Opting out</h2>
      <p style={st(P)}>
        The toggle below is stored in this browser and takes effect immediately. If your
        browser sends Do Not Track, CodeRetain treats that as opted out and never
        initialises analytics at all, whatever the toggle says.
      </p>
      <label
        style={st(
          "display:inline-flex;align-items:center;gap:9px;font-size:13.5px;color:var(--body);cursor:pointer;border:1px solid var(--line-strong);border-radius:8px;padding:10px 14px",
        )}
      >
        <input
          type="checkbox"
          checked={!optedOut}
          onChange={(e) => {
            const on = e.target.checked;
            setOptedOut(!on);
            setOptOut(!on);
          }}
        />
        Share anonymous usage stats
      </label>
    </div>
  );
}
