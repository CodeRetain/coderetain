import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";

// WCAG 2.x contrast regression net for the decided palette. These are the
// text/background and control-border pairs the UI uses; if someone dims a gray
// back below threshold, this fails before a human has to notice.
// Normal text needs 4.5:1 (AA); non-text control boundaries need 3:1 (1.4.11).
//
// The pairs are read out of tokens.css and theme.css rather than restated
// here, because the palette moved into tokens and a test that restated it
// would only prove the restatement was self-consistent. Both themes are
// checked: dark is a user setting, not a second-class mode.

type Rgb = [number, number, number];

const clamp = (x: number): number => Math.min(1, Math.max(0, x));

// oklch -> sRGB (Björn Ottosson's matrices), gamut-clipped the way a browser
// clips it, so the ratio matches what a person actually sees.
function oklch(L: number, C: number, H: number): Rgb {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const enc = (x: number): number => {
    const v = clamp(x);
    return clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  };
  return [
    enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    enc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const lin = (c: number): number =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

const lum = ([r, g, b]: Rgb): number =>
  0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

export const ratio = (a: Rgb, b: Rgb): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};

function parseColor(v: string): Rgb | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(v.trim());
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  // opaque oklch only; the washes and borders carry alpha and composite
  const ok = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/i.exec(v.trim());
  return ok ? oklch(+ok[1], +ok[2], +ok[3]) : null;
}

/** Custom properties declared in the first block whose selector matches. */
function declarations(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`no ${selector} block`);
  const body = css.slice(start + selector.length, css.indexOf("}", start));
  const out: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    out[name] = value.trim();
  }
  return out;
}

// Read off disk rather than imported: vitest stubs CSS imports, so `?raw` and
// `?inline` both hand back an empty string here and any scan of them silently
// passes. This test runs in the node environment, so the file is right there.
const sheet = (name: string): string =>
  readFileSync(new URL(`../styles/${name}`, import.meta.url), "utf8");

const LIGHT = declarations(sheet("tokens.css"), ":root {");
const DARK = {
  ...LIGHT,
  ...declarations(sheet("theme.css"), 'html[data-theme="dark"] {'),
};

function color(theme: Record<string, string>, name: string): Rgb {
  let v: string | undefined = theme[name];
  for (let i = 0; i < 4 && v?.startsWith("var("); i++) {
    v = theme[/var\(--([\w-]+)\)/.exec(v)![1]];
  }
  const c = v == null ? null : parseColor(v);
  if (!c) throw new Error(`--${name} is not an opaque color: ${String(v)}`);
  return c;
}

const APP_SURFACES = ["bg", "surface", "surface-2"];
const EDITOR = ["ed-bg"];
// the run-status band is the one dark tier on the light ramp (and one step
// further down on the dark one), so its text is checked against itself, not
// against the app surfaces it never sits on
const CHROME = ["chrome"];

// [token, min ratio, the surfaces it actually sits on, what it is]
const PAIRS: [string, number, string[], string][] = [
  ["ink", 4.5, APP_SURFACES, "primary text"],
  ["body", 4.5, APP_SURFACES, "prose"],
  ["muted", 4.5, APP_SURFACES, "secondary labels"],
  ["faint", 4.5, APP_SURFACES, "tertiary labels (dimmest text tier)"],
  ["ac-ink", 4.5, APP_SURFACES, "accent text/links"],
  ["code-chip-ink", 4.5, APP_SURFACES, "inline code"],
  ["fail", 4.5, APP_SURFACES, "error text"],
  ["pass", 4.5, APP_SURFACES, "pass text"],
  ["overdue", 4.5, APP_SURFACES, "warning text"],
  ["st-fragile-ink", 4.5, APP_SURFACES, "fragile label"],
  ["st-learning-ink", 4.5, APP_SURFACES, "learning label"],
  ["st-durable-ink", 4.5, APP_SURFACES, "durable label"],
  ["track-js-ink", 4.5, APP_SURFACES, "js track label"],
  ["track-react-ink", 4.5, APP_SURFACES, "react track label"],
  ["track-vue-ink", 4.5, APP_SURFACES, "vue track label"],
  ["track-ts-ink", 4.5, APP_SURFACES, "ts track label"],
  ["ed-ink", 4.5, EDITOR, "code text"],
  ["ed-kw", 4.5, EDITOR, "keywords"],
  ["ed-fn", 4.5, EDITOR, "function names"],
  ["ed-lit", 4.5, EDITOR, "literals"],
  ["ed-comment", 4.5, EDITOR, "comments"],
  ["ed-punct", 4.5, EDITOR, "punctuation"],
  ["ed-gutter", 4.5, EDITOR, "line numbers"],
  ["chrome-ink", 4.5, CHROME, "status band text"],
  ["chrome-faint", 4.5, CHROME, "status band secondary text"],
  ["pass-on-chrome", 4.5, CHROME, "passing run count"],
  ["fail-on-chrome", 4.5, CHROME, "failing run count"],
  // non-text: control boundaries and the status dots, 1.4.11
  ["line-strong", 3, APP_SURFACES, "interactive border"],
  ["focus", 3, APP_SURFACES, "focus ring"],
  ["st-fragile", 3, APP_SURFACES, "fragile dot"],
  ["st-learning", 3, APP_SURFACES, "learning dot"],
  ["st-durable", 3, APP_SURFACES, "durable dot"],
];

for (const [themeName, theme] of [
  ["light", LIGHT],
  ["dark", DARK],
] as const) {
  describe(`palette contrast, ${themeName} (WCAG AA)`, () => {
    for (const [token, min, surfaces, what] of PAIRS) {
      for (const surface of surfaces) {
        it(`${what} --${token} >= ${min}:1 on --${surface}`, () => {
          expect(
            ratio(color(theme, token), color(theme, surface)),
          ).toBeGreaterThanOrEqual(min);
        });
      }
    }

    it("text on the primary action >= 4.5:1", () => {
      expect(ratio(color(theme, "cta-ink"), color(theme, "cta"))).toBeGreaterThanOrEqual(
        4.5,
      );
    });

    it("focus outline >= 3:1 on every surface", () => {
      for (const surface of APP_SURFACES) {
        expect(ratio(color(theme, "ac"), color(theme, surface))).toBeGreaterThanOrEqual(
          3,
        );
      }
    });
  });
}

// A chosen highlight color re-points the accent, and the primary action with
// it, so each one has to clear the same bars the theme's own accent does. The
// formulas in theme.css are written against --ac-c and --ac-h; this resolves
// them per accent rather than restating the results.
const ACCENT_VARS = (name: string): Record<string, string> =>
  declarations(sheet("theme.css"), `html[data-accent="${name}"] {`);

function resolveAccent(v: string, vars: Record<string, string>): string {
  const sub = v.replace(/var\(--(ac-[ch])\)/g, (_, k: string) => vars[k]);
  return sub.replace(
    /calc\(\s*([\d.]+)\s*-\s*([\d.]+)\s*\)/g,
    (_, a: string, b: string) => String(+a - +b),
  );
}

for (const [themeName, base, formula] of [
  ["light", LIGHT, "html[data-accent] {"],
  ["dark", DARK, 'html[data-theme="dark"][data-accent] {'],
] as const) {
  for (const accent of ["teal", "violet", "rose"]) {
    describe(`${accent} highlight, ${themeName} (WCAG AA)`, () => {
      const vars = ACCENT_VARS(accent);
      const theme: Record<string, string> = { ...base };
      // the dark formula block layers over the light one, as it does in the page
      const blocks = themeName === "dark" ? ["html[data-accent] {", formula] : [formula];
      for (const b of blocks) {
        for (const [k, v] of Object.entries(declarations(sheet("theme.css"), b))) {
          theme[k] = resolveAccent(v, vars);
        }
      }

      it("accent text >= 4.5:1 on every surface", () => {
        for (const surface of APP_SURFACES) {
          expect(
            ratio(color(theme, "ac-ink"), color(theme, surface)),
          ).toBeGreaterThanOrEqual(4.5);
        }
      });

      it("accent and focus ring >= 3:1 on every surface", () => {
        for (const surface of APP_SURFACES) {
          expect(ratio(color(theme, "ac"), color(theme, surface))).toBeGreaterThanOrEqual(
            3,
          );
          expect(
            ratio(color(theme, "focus"), color(theme, surface)),
          ).toBeGreaterThanOrEqual(3);
        }
      });

      it("text on the primary action >= 4.5:1", () => {
        expect(
          ratio(color(theme, "cta-ink"), color(theme, "cta")),
        ).toBeGreaterThanOrEqual(4.5);
      });
    });
  }
}

describe("palette hygiene", () => {
  it("no retired colors left in the source", () => {
    // Every palette this app has retired: the prototype's dark one, the grays
    // the a11y pass replaced, and the slate set the visual refresh replaced. Components read tokens now; a literal from either set creeping back
    // means something skipped the theme and won't follow a theme switch.
    const RETIRED = [
      "#6e7681",
      "#57606a",
      "#4b535e",
      "#3d4550",
      "#767f89",
      "#5b6675",
      "#0d1117",
      "#11161d",
      "#161c24",
      "#0f141b",
      "#0b0f14",
      "#0b1016",
      "#e6edf3",
      "#dbe4ee",
      "#b6c2cd",
      "#9fb0c0",
      "#8b949e",
      "#7a848e",
      "#56d4c8",
      "#8fd8cf",
      "#5f6a79",
      "#1c222b",
      "#232a34",
      "#2c3440",
      "#cdd7e0",
      "#f85149",
      "#3fb950",
      "#d29922",
      "#6cb6ff",
      // the blue-gray slate palette and its navy dark theme, retired by the
      // 2026-12-13 visual refresh (zinc light, graphite dark)
      "#070d14",
      "#0e161e",
      "#0f171f",
      "#101828",
      "#101a23",
      "#121c26",
      "#131f29",
      "#16212b",
      "#1b2733",
      "#1c2836",
      "#22303c",
      "#253045",
      "#2b3742",
      "#2c3a47",
      "#46555f",
      "#475467",
      "#566577",
      "#5f6e80",
      "#63727d",
      "#68798b",
      "#69757f",
      "#6b757d",
      "#768692",
      "#778591",
      "#79899b",
      "#7b8899",
      "#7b8a95",
      "#7f8e9e",
      "#8695a5",
      "#98a5b8",
      "#a8b6c4",
      "#c3cdd6",
      "#c9d2da",
      "#cfdae3",
      "#d5dde4",
      "#d8e0ea",
      "#e2e8ee",
      "#e8edf4",
      "#eaf1f8",
      "#ecf2f7",
      "#eef1f5",
      "#eef2f6",
      "#f1f5fa",
      "#f2f4f7",
      "#f6f9fc",
      "#f7f9fb",
      "#f8fafb",
      "#f9fafb",
      "#fbfcfd",
    ];
    // Walked off disk for the same reason the stylesheets above are: the glob
    // form this used to use returned "" for every .css file, so the stylesheets
    // it claimed to scan were never actually scanned.
    const src = fileURLToPath(new URL("..", import.meta.url));
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = join(dir, e.name);
        if (e.isDirectory()) return walk(p);
        return /\.(ts|tsx|css)$/.test(e.name) ? [p] : [];
      });

    const offenders: string[] = [];
    for (const path of walk(src)) {
      if (path.endsWith("contrast.test.ts")) continue;
      const text = readFileSync(path, "utf8");
      for (const hex of RETIRED) {
        if (text.includes(hex)) offenders.push(`${relative(src, path)}: ${hex}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
