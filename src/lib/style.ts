import type { CSSProperties } from "react";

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

// Mirror of the --mono CSS token (src/styles/tokens.css). Used by style blocks still inline.
export const MONO = "'JetBrains Mono',ui-monospace,monospace";
