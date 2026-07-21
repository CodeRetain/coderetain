import { describe, it, expect } from "vitest";

// WCAG 2.x contrast regression net for the decided palette. These are the
// text/background and control-border pairs the UI uses; if someone dims a gray
// back below threshold, this fails before a human has to notice.
// Normal text needs 4.5:1 (AA); non-text control boundaries need 3:1 (1.4.11).

const lin = (c: number): number => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const lum = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
export const ratio = (a: string, b: string): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};

const BGS = ["#0d1117", "#161c24", "#11161d", "#0f141b", "#0b0f14", "#0b1016"];

// [color, min ratio, what it is]
const TEXT: [string, number, string][] = [
  ["#e6edf3", 4.5, "primary text"],
  ["#b6c2cd", 4.5, "prose"],
  ["#9fb0c0", 4.5, "secondary prose"],
  ["#8b949e", 4.5, "secondary labels"],
  ["#7a848e", 4.5, "muted labels (dimmest text tier)"],
  ["#56d4c8", 4.5, "accent text/links"],
  ["#f85149", 4.5, "error text"],
  ["#3fb950", 4.5, "pass text"],
  ["#d29922", 4.5, "warning text"],
  ["#6cb6ff", 4.5, "info text"],
];

describe("palette contrast (WCAG AA)", () => {
  for (const [fg, min, what] of TEXT) {
    for (const bg of BGS) {
      it(`${what} ${fg} >= ${min}:1 on ${bg}`, () => {
        expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min);
      });
    }
  }

  it("interactive control border #5f6a79 >= 3:1 on every background", () => {
    for (const bg of BGS) expect(ratio("#5f6a79", bg)).toBeGreaterThanOrEqual(3);
  });

  it("dark text on accent buttons >= 4.5:1", () => {
    expect(ratio("#0b1016", "#56d4c8")).toBeGreaterThanOrEqual(4.5);
  });

  it("focus outline #56d4c8 >= 3:1 on the app background", () => {
    expect(ratio("#56d4c8", "#0d1117")).toBeGreaterThanOrEqual(3);
  });

  it("no retired grays left in the source", () => {
    // the tiers retired by the a11y pass must not creep back in
    const RETIRED = ["#6e7681", "#57606a", "#4b535e", "#3d4550", "#767f89", "#5b6675"];
    const files = import.meta.glob(["../**/*.{ts,tsx,css}", "!../**/*.module.css"], {
      query: "?raw",
      import: "default",
      eager: true,
    }) as Record<string, string>;
    // *.module.css can't be read via ?raw (the CSS-modules plugin claims it
    // first and hands back the locals object); ?inline yields the compiled
    // stylesheet text, which is what we want to scan anyway.
    const moduleCss = import.meta.glob("../**/*.module.css", {
      query: "?inline",
      import: "default",
      eager: true,
    }) as Record<string, string>;
    const offenders: string[] = [];
    for (const [path, src] of Object.entries({ ...files, ...moduleCss })) {
      if (path.endsWith("contrast.test.ts")) continue;
      for (const hex of RETIRED) {
        if (src.includes(hex)) offenders.push(`${path}: ${hex}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
