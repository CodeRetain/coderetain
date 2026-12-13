import type { CSSProperties } from "react";
import type { TrackId } from "../types";

// The prototype used string inline styles everywhere. The repeated token
// blocks now live in src/styles/ui.module.css; `st` remains for the one-off
// styles that aren't worth a class. It turns a CSS string into a React style
// object.
export function st(s: string): CSSProperties {
  const o: Record<string, string> = {};
  for (const decl of s.split(";")) {
    const d = decl.trim();
    if (!d) continue;
    const i = d.indexOf(":");
    if (i < 0) continue;
    const k = d.slice(0, i).trim();
    const v = d.slice(i + 1).trim();
    if (k.startsWith("--")) {
      o[k] = v;
      continue;
    }
    o[k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = v;
  }
  return o as CSSProperties;
}

// The code face, for inline style blocks. It reads the token rather than naming
// a family, so the code font picked in settings reaches inline snippets too.
export const MONO = "var(--mono)";

// Each track gets a hue. Set the pair once on a section or a card and
// everything inside — badges, rules, progress fills — reads --track without
// knowing which track it is in. The values themselves live in tokens.css so a
// theme can re-point them.
export function trackVars(track: TrackId): CSSProperties {
  return {
    ["--track"]: `var(--track-${track})`,
    ["--track-ink"]: `var(--track-${track}-ink)`,
  } as CSSProperties;
}
