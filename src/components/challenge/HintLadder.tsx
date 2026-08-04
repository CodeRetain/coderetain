import { store, useStore } from "../../state/store";
import type { Hint } from "../../types";
import { st, MONO } from "../../lib/style";
import { RichText } from "../lesson/RichText";

// Three-tier hint ladder. Exactly one tier is "next" (revealable); earlier tiers
// are shown, later ones are locked. Reveal is gated to the next tier only.
export function HintLadder({ hints }: { hints: Hint[] }) {
  const s = useStore();

  return (
    <div style={st("margin-top:14px;border-top:1px solid #1c222b;padding-top:14px")}>
      <div
        style={st(
          `font-family:${MONO};font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#7a848e;margin-bottom:10px`,
        )}
      >
        hints — each tier is a deliberate step
      </div>
      <div style={st("display:flex;flex-direction:column;gap:8px")}>
        {hints.map((h, i) => {
          const label = `${i + 1} · ${h.label}`;
          const revealed = s.hintTier > i;
          const isNext = s.hintTier === i;
          return (
            <div key={i}>
              {revealed && (
                <div
                  id={`hint-tier-${i + 1}`}
                  tabIndex={-1}
                  style={st(
                    "background:#11161d;border:1px solid #232a34;border-radius:8px;padding:10px 12px;outline:none",
                  )}
                >
                  <div
                    style={st(
                      `font-family:${MONO};font-size:10px;letter-spacing:0.8px;text-transform:uppercase;color:var(--ac,#56d4c8);margin-bottom:6px`,
                    )}
                  >
                    {label}
                  </div>
                  <RichText
                    paras={h.paras}
                    paraStyle="margin:0 0 6px;font-size:12.5px;line-height:1.6;color:#b6c2cd"
                    codeStyle={`font-family:${MONO};font-size:11px;background:#161c24;border:1px solid #232a34;border-radius:4px;padding:1px 4px;color:#8fd8cf`}
                  />
                  {h.hasCode && (
                    <pre
                      style={st(
                        `margin:6px 0 2px;padding:10px 12px;background:#0d1117;border:1px solid #1c222b;border-radius:6px;font-family:${MONO};font-size:11.5px;line-height:1.6;color:#cdd7e0;overflow-x:auto;white-space:pre`,
                      )}
                    >
                      {h.code}
                    </pre>
                  )}
                </div>
              )}
              {isNext && (
                <button
                  data-testid="hint-reveal"
                  className="hreveal"
                  onClick={() => {
                    store.revealHint(i + 1);
                    // this button unmounts on reveal, which would drop keyboard
                    // focus to <body>; hand it to the revealed hint instead
                    requestAnimationFrame(() =>
                      document.getElementById(`hint-tier-${i + 1}`)?.focus(),
                    );
                  }}
                  style={st(
                    "width:100%;text-align:left;background:transparent;border:1px dashed #5f6a79;color:#8b949e;border-radius:8px;padding:9px 12px;font-size:12.5px",
                  )}
                >
                  Reveal tier {i + 1} — {h.label.toLowerCase()}{" "}
                  <span
                    style={st(
                      `font-family:${MONO};font-size:10px;border:1px solid #2c3440;border-radius:4px;padding:0 5px;margin-left:6px`,
                    )}
                  >
                    {i + 1}
                  </span>
                </button>
              )}
              {s.hintTier < i && (
                <div
                  style={st(
                    `border:1px dashed #1c222b;border-radius:8px;padding:9px 12px;font-family:${MONO};font-size:11px;color:#7a848e`,
                  )}
                >
                  {label} — locked
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
