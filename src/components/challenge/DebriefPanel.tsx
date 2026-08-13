import type { Debrief } from "../../types";
import { st, MONO } from "../../lib/style";
import { RichText } from "../lesson/RichText";

// The expert read. One component, two mouths: an editor item's `debrief`
// ("compare with an expert solution") and a compare item's `explain` both
// render through it. An editor item mounts it only after a pass, since
// there's always another attempt to spoil. A compare item mounts it after
// any real check, pass or fail, because the item locks the moment it does —
// there is no later attempt left for it to spoil.
export function DebriefPanel({ title, d }: { title: string; d: Debrief }) {
  return (
    <div
      data-testid="debrief"
      style={st(
        "margin-top:14px;border:1px solid var(--ac-border);border-radius:9px;background:var(--ac-wash);padding:10px 14px",
      )}
    >
      <div
        style={st(
          `font-family:${MONO};font-size:10.5px;letter-spacing:0.6px;text-transform:uppercase;color:var(--ac-ink);margin-bottom:8px`,
        )}
      >
        {title}
      </div>
      <RichText
        paras={d.paras}
        paraStyle="margin:0 0 10px;font-size:13px;line-height:1.65;color:var(--body);text-wrap:pretty"
        codeStyle={`font-family:${MONO};font-size:11px;background:var(--code-chip-bg);border:1px solid var(--code-chip-border);border-radius:4px;padding:1px 5px;color:var(--code-chip-ink);white-space:nowrap`}
      />
      {d.code && (
        <pre
          style={st(
            `margin:2px 0 4px;overflow:auto;font-family:${MONO};font-size:11.5px;line-height:1.6;color:var(--body);background:var(--ed-bg);border:1px solid var(--line-soft);border-radius:6px;padding:10px 12px`,
          )}
        >
          {d.code}
        </pre>
      )}
    </div>
  );
}
