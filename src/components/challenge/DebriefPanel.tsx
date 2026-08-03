import type { Debrief } from "../../types";
import { st, MONO } from "../../lib/style";
import { RichText } from "../lesson/RichText";

// The post-pass expert read. One component, two mouths: an editor item's
// `debrief` ("compare with an expert solution") and a compare item's `explain`
// both render through it. Only ever mounted after a pass — showing it earlier
// would hand the answer over.
export function DebriefPanel({ title, d }: { title: string; d: Debrief }) {
  return (
    <div
      data-testid="debrief"
      style={st(
        "margin-top:14px;border:1px solid rgba(86,212,200,0.35);border-radius:9px;background:rgba(86,212,200,0.05);padding:10px 14px",
      )}
    >
      <div
        style={st(
          `font-family:${MONO};font-size:10.5px;letter-spacing:0.6px;text-transform:uppercase;color:var(--ac,#56d4c8);margin-bottom:8px`,
        )}
      >
        {title}
      </div>
      <RichText
        paras={d.paras}
        paraStyle="margin:0 0 10px;font-size:13px;line-height:1.65;color:#b6c2cd;text-wrap:pretty"
        codeStyle={`font-family:${MONO};font-size:11px;background:#161c24;border:1px solid #232a34;border-radius:4px;padding:1px 5px;color:#8fd8cf;white-space:nowrap`}
      />
      {d.code && (
        <pre
          style={st(
            `margin:2px 0 4px;overflow:auto;font-family:${MONO};font-size:11.5px;line-height:1.6;color:#9fb0c0;background:#0d1117;border:1px solid #1c222b;border-radius:6px;padding:10px 12px`,
          )}
        >
          {d.code}
        </pre>
      )}
    </div>
  );
}
