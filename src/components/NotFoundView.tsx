import { HOME } from "../router/routes";
import { st, MONO } from "../lib/style";
import { NavLink } from "./NavLink";

export function NotFoundView() {
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  return (
    <div style={st("max-width:640px;margin:0 auto;padding:72px 32px 60px")}>
      <div
        style={st(
          `font-family:${MONO};font-size:12px;color:var(--muted);letter-spacing:1px`,
        )}
      >
        404
      </div>
      <h1
        style={st("margin:10px 0 0;font-size:24px;font-weight:700;letter-spacing:-0.4px")}
      >
        No page here.
      </h1>
      <p
        style={st(
          "margin:14px 0 0;font-size:14px;line-height:1.7;color:var(--body);text-wrap:pretty",
        )}
      >
        Nothing lives at{" "}
        <code
          style={st(
            `font-family:${MONO};font-size:12.5px;background:var(--code-chip-bg);border:1px solid var(--code-chip-border);border-radius:4px;padding:1px 6px;color:var(--code-chip-ink);word-break:break-all`,
          )}
        >
          {path}
        </code>
        . The link may have lost a piece in transit, or the concept it pointed at was
        renamed.
      </p>
      <div style={st("margin-top:22px")}>
        <NavLink
          route={HOME}
          style={st(
            "display:inline-block;background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:7px;padding:8px 18px;font-size:13.5px;font-weight:650;text-decoration:none",
          )}
        >
          ← back to all concepts
        </NavLink>
      </div>
    </div>
  );
}
