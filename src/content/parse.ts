import type { Hint, NamedTest, Paragraph } from "../types";

// Output normalization for predict grading: trim, collapse runs.
export const norm = (s: string): string => s.trim().replace(/\s+/g, " ");

// Inline-code parser: backtick spans inside prose -> {plain|code} parts.
export const P = (paras: string[]): Paragraph[] =>
  paras.map((p) =>
    p
      .split("`")
      .map((s, i) => ({ s, code: i % 2 === 1, plain: i % 2 === 0 }))
      .filter((x) => x.s.length > 0),
  );

export const H = (label: string, paras: string[], code?: string): Hint => ({
  label,
  paras: P(paras),
  code: code || null,
  hasCode: !!code,
});

export const T = (name: string, code: string): NamedTest => ({ name, code });
