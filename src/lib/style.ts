import type { CSSProperties } from "react";

// The prototype used string inline styles everywhere. During the decomposition
// we keep them as-is rather than rewrite ~100 style blocks into CSS modules in
// one churny pass. `st` turns a CSS string into a React style object.
// TODO: extract the repeated token blocks into CSS modules once the views settle.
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

export const MONO = "'JetBrains Mono',ui-monospace,monospace";

// kbd chip styles: on an accent (dark-text) button vs a ghost/secondary one.
export const acKbd = st(
  `font-family:${MONO};font-size:10px;border:1px solid rgba(11,16,22,0.4);border-radius:4px;padding:0 5px;line-height:1.6`,
);
export const ghKbd = st(
  `font-family:${MONO};font-size:10px;color:#7a848e;border:1px solid #2c3440;border-radius:4px;padding:0 5px;line-height:1.6`,
);
