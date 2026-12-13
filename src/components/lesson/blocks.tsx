import { useId, useState } from "react";
import type { LessonBlock } from "../../types";
import { store } from "../../state/store";
import { st, MONO } from "../../lib/style";
import { Inline, Parts, RichText } from "./RichText";
import ui from "../../styles/ui.module.css";

// Renderers for the interactive lesson-body blocks. Prose and plain snippets
// render inline in LessonView; everything stateful lives here so each block
// owns its own reveal/run state.

const PRE = `margin:2px 0 16px;padding:11px 15px;background:var(--ed-bg);border:1px solid var(--line);border-radius:8px;font-family:${MONO};font-size:12.5px;line-height:1.75;color:var(--ed-ink);overflow-x:auto;tab-size:2`;

function ConsoleRows({
  rows,
  live = true,
}: {
  rows: { text: string; color: string }[];
  /** Announce the rows when they appear. Off for output shown from the start. */
  live?: boolean;
}) {
  return (
    <div
      role={live ? "status" : undefined}
      aria-live={live ? "polite" : undefined}
      style={st(
        "border-top:1px solid var(--line-soft);padding:9px 14px 11px;background:var(--surface-2)",
      )}
    >
      <div
        style={st(
          `font-family:${MONO};font-size:10px;letter-spacing:1px;text-transform:uppercase;color:var(--muted);margin-bottom:5px`,
        )}
      >
        console
      </div>
      {rows.map((row, i) => (
        <div
          key={i}
          style={st(
            `font-family:${MONO};font-size:12px;line-height:1.7;white-space:pre-wrap;color:${row.color}`,
          )}
        >
          {row.text}
        </div>
      ))}
    </div>
  );
}

/** One-line named mental model, pinned under the lesson title. */
export function ModelLine({ b }: { b: Extract<LessonBlock, { kind: "model" }> }) {
  return (
    <div
      style={st(
        "display:flex;gap:10px;align-items:baseline;margin:0 0 16px;padding:10px 14px;background:var(--surface-2);border:1px solid var(--line);border-left:3px solid var(--ac);border-radius:0 8px 8px 0",
      )}
    >
      <span
        style={st(
          `font-family:${MONO};font-size:10px;letter-spacing:1.2px;text-transform:uppercase;color:var(--ac-ink);white-space:nowrap`,
        )}
      >
        the model
      </span>
      <RichText
        paras={[b.parts]}
        paraStyle="margin:0;font-size:14px;line-height:1.6;color:var(--ink)"
        codeStyle={`font-family:${MONO};font-size:12px;background:var(--code-chip-bg);border:1px solid var(--code-chip-border);border-radius:4px;padding:1px 5px;color:var(--code-chip-ink);white-space:nowrap`}
      />
    </div>
  );
}

/** Snippet whose output stays hidden until the reader commits to a guess.
 * The shown output is content-declared and calibrated by the selftest, so no
 * sandbox round-trip is needed at read time. */
export function RevealBlock({ b }: { b: Extract<LessonBlock, { kind: "reveal" }> }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      style={st(
        "margin:2px 0 16px;background:var(--ed-bg);border:1px solid var(--line);border-radius:8px;overflow:hidden",
      )}
    >
      <pre
        style={st(
          `margin:0;padding:11px 15px;font-family:${MONO};font-size:12.5px;line-height:1.75;color:var(--ed-ink);overflow-x:auto;tab-size:2`,
        )}
      >
        {b.code}
      </pre>
      {open ? (
        <ConsoleRows
          rows={b.expected.map((text) => ({ text, color: "var(--ed-ink)" }))}
        />
      ) : (
        <div
          style={st(
            "border-top:1px solid var(--line-soft);padding:7px 14px;background:var(--surface-2)",
          )}
        >
          <button
            className="hbtn"
            aria-expanded={false}
            onClick={() => setOpen(true)}
            style={st(
              "background:var(--surface-2);border:1px solid var(--line-strong);color:var(--ink);border-radius:6px;padding:4px 12px;font-size:12px;font-weight:500",
            )}
          >
            What logs? — decide, then reveal
          </button>
        </div>
      )}
    </div>
  );
}

/** Snippet with a Run button; executes in the same worker sandbox as
 * challenges and prints whatever actually happens. */
export function RunBlock({ b }: { b: Extract<LessonBlock, { kind: "run" }> }) {
  const [rows, setRows] = useState<{ text: string; color: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setRows(await store.runSnippet(b.code));
    setBusy(false);
  };
  return (
    <div
      style={st(
        "margin:2px 0 16px;background:var(--ed-bg);border:1px solid var(--line);border-radius:8px;overflow:hidden",
      )}
    >
      <div
        style={st(
          "display:flex;align-items:center;gap:10px;padding:6px 14px;border-bottom:1px solid var(--line-soft);background:var(--surface-2)",
        )}
      >
        <span className={ui.monoMuted11}>runs in the worker</span>
        <span className={ui.flex1} />
        <button
          className="hbtn"
          onClick={run}
          disabled={busy}
          style={st(
            "background:var(--surface-2);border:1px solid var(--line-strong);color:var(--ink);border-radius:6px;padding:3px 12px;font-size:12px;font-weight:500",
          )}
        >
          {rows ? "Run again" : "Run"}
        </button>
      </div>
      <pre
        style={st(
          `margin:0;padding:11px 15px;font-family:${MONO};font-size:12.5px;line-height:1.75;color:var(--ed-ink);overflow-x:auto;tab-size:2`,
        )}
      >
        {b.code}
      </pre>
      {rows && <ConsoleRows rows={rows} />}
    </div>
  );
}

/** Pitfall (always open, warning-tinted) or deep-dive (collapsed aside). */
export function CalloutBlock({ b }: { b: Extract<LessonBlock, { kind: "callout" }> }) {
  const pit = b.tone === "pitfall";
  const [open, setOpen] = useState(pit);
  const edge = pit ? "var(--overdue)" : "var(--line-strong)";
  const label = pit ? "pitfall" : "deep dive";
  return (
    <div
      style={st(
        `margin:2px 0 16px;background:var(--surface-2);border:1px solid var(--line);border-left:3px solid ${edge};border-radius:0 8px 8px 0`,
      )}
    >
      <button
        className="hbtn"
        aria-expanded={open}
        disabled={pit}
        onClick={() => setOpen(!open)}
        style={st(
          `display:flex;align-items:baseline;gap:10px;width:100%;text-align:left;white-space:normal;background:transparent;border:none;padding:10px 14px ${open ? "2px" : "10px"};cursor:${pit ? "default" : "pointer"}`,
        )}
      >
        <span
          style={st(
            `font-family:${MONO};font-size:10px;letter-spacing:1.2px;text-transform:uppercase;color:${edge};white-space:nowrap`,
          )}
        >
          {pit ? label : `${open ? "▾" : "▸"} ${label}`}
        </span>
        <span style={st("font-size:13.5px;font-weight:600;color:var(--ink)")}>
          <Inline text={b.title} />
        </span>
      </button>
      {open && (
        <div style={st("padding:4px 14px 12px")}>
          <RichText
            paras={b.paras}
            paraStyle="margin:0 0 8px;font-size:13.5px;line-height:1.65;color:var(--body)"
            codeStyle={`font-family:${MONO};font-size:12px;background:var(--code-chip-bg);border:1px solid var(--code-chip-border);border-radius:4px;padding:1px 5px;color:var(--code-chip-ink);white-space:nowrap`}
          />
          {b.code && b.expected && (
            // A callout's paragraphs come before its code and usually explain
            // the result, so the output is shown rather than held back for a
            // prediction the reader has already been told.
            <div
              style={st(
                "margin:2px 0 2px;background:var(--ed-bg);border:1px solid var(--line);border-radius:8px;overflow:hidden",
              )}
            >
              <pre
                style={st(
                  `margin:0;padding:11px 15px;font-family:${MONO};font-size:12.5px;line-height:1.75;color:var(--ed-ink);overflow-x:auto;tab-size:2`,
                )}
              >
                {b.code}
              </pre>
              <ConsoleRows
                live={false}
                rows={b.expected.map((text) => ({ text, color: "var(--ed-ink)" }))}
              />
            </div>
          )}
          {b.code && !b.expected && (
            <pre style={st(PRE + ";margin-bottom:2px")}>{b.code}</pre>
          )}
        </div>
      )}
    </div>
  );
}

/** A worked trace: each row one step, read left to right. A real table with
 * a caption and column headers, so a screen reader announces both. */
export function TableBlock({ b }: { b: Extract<LessonBlock, { kind: "table" }> }) {
  const captionId = useId();
  const cell =
    "padding:7px 12px;border-bottom:1px solid var(--line-soft);text-align:left";
  return (
    // Focusable so a keyboard user can scroll a table wider than the screen.
    <div
      role="region"
      aria-labelledby={captionId}
      tabIndex={0}
      style={st("margin:2px 0 16px;overflow-x:auto")}
    >
      <table
        style={st(
          "border-collapse:collapse;min-width:100%;font-size:14px;line-height:1.5;color:var(--body);border:1px solid var(--line)",
        )}
      >
        <caption
          id={captionId}
          style={st(
            "caption-side:top;text-align:left;padding:0 0 6px;font-size:13px;color:var(--muted)",
          )}
        >
          <Parts para={b.caption} />
        </caption>
        <thead style={st("background:var(--surface-2)")}>
          <tr>
            {b.head.map((h, i) => (
              <th
                key={i}
                scope="col"
                style={st(`${cell};font-weight:600;color:var(--ink)`)}
              >
                <Parts para={h} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {b.rows.map((row, i) => (
            <tr key={i}>
              {row.map((c, j) => (
                <td key={j} style={st(cell)}>
                  <Parts para={c} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
