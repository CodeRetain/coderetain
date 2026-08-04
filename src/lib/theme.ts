// Appearance preferences — theme, highlight accent, code font, editor size.
// New file: src/lib/theme.ts. One localStorage key, applied as data-* attributes
// on <html>; src/styles/theme.css holds every value they select. Like prefs.ts,
// this is local to the browser and not part of exported progress state.

export type ThemePref = "light" | "dark" | "system";
export type Accent = "amber" | "teal" | "violet" | "rose";
export type CodeFont = "jetbrains" | "fira" | "plex" | "source";

export interface Appearance {
  theme: ThemePref;
  accent: Accent;
  codeFont: CodeFont;
  /** editor panes only, px (drives --efs) */
  editorSize: number;
}

export const APPEARANCE_DEFAULTS: Appearance = {
  theme: "light", // switch to "system" to follow the OS by default
  accent: "amber",
  codeFont: "jetbrains",
  editorSize: 13,
};

export const EDITOR_SIZE = { min: 11, max: 18 } as const;

export const CODE_FONTS: { id: CodeFont; label: string; family: string }[] = [
  {
    id: "jetbrains",
    label: "JetBrains Mono",
    family: "'JetBrains Mono', ui-monospace, monospace",
  },
  { id: "fira", label: "Fira Code", family: "'Fira Code', ui-monospace, monospace" },
  {
    id: "plex",
    label: "IBM Plex Mono",
    family: "'IBM Plex Mono', ui-monospace, monospace",
  },
  {
    id: "source",
    label: "Source Code Pro",
    family: "'Source Code Pro', ui-monospace, monospace",
  },
];

const KEY = "coderetain-appearance";

const THEMES: readonly ThemePref[] = ["light", "dark", "system"];
const ACCENTS: readonly Accent[] = ["amber", "teal", "violet", "rose"];
const FONTS: readonly CodeFont[] = ["jetbrains", "fira", "plex", "source"];

function clampSize(n: unknown): number {
  const v =
    typeof n === "number" && Number.isFinite(n)
      ? Math.round(n)
      : APPEARANCE_DEFAULTS.editorSize;
  return Math.min(EDITOR_SIZE.max, Math.max(EDITOR_SIZE.min, v));
}

export function loadAppearance(): Appearance {
  let raw: Partial<Appearance> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Appearance>;
  } catch {
    /* corrupt or private mode: defaults */
  }
  return {
    theme: THEMES.includes(raw.theme as ThemePref)
      ? (raw.theme as ThemePref)
      : APPEARANCE_DEFAULTS.theme,
    accent: ACCENTS.includes(raw.accent as Accent)
      ? (raw.accent as Accent)
      : APPEARANCE_DEFAULTS.accent,
    codeFont: FONTS.includes(raw.codeFont as CodeFont)
      ? (raw.codeFont as CodeFont)
      : APPEARANCE_DEFAULTS.codeFont,
    editorSize: clampSize(raw.editorSize),
  };
}

function systemDark(): boolean {
  return (
    typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function applyAppearance(a: Appearance = loadAppearance()): void {
  const el = document.documentElement;
  const dark = a.theme === "dark" || (a.theme === "system" && systemDark());
  el.dataset.theme = dark ? "dark" : "light";
  if (a.accent === "amber") delete el.dataset.accent;
  else el.dataset.accent = a.accent;
  if (a.codeFont === "jetbrains") delete el.dataset.codefont;
  else el.dataset.codefont = a.codeFont;
  el.style.setProperty("--efs", `${a.editorSize}px`);
}

/** Merge, persist, apply. Returns the resolved value for UI state. */
export function setAppearance(patch: Partial<Appearance>): Appearance {
  const next = {
    ...loadAppearance(),
    ...patch,
    editorSize: clampSize(patch.editorSize ?? loadAppearance().editorSize),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: applies for this session only */
  }
  applyAppearance(next);
  return next;
}

/** Call once in main.tsx, before createRoot. Re-applies on OS theme change
 * (when following "system") and on writes from other tabs. */
export function initAppearance(): void {
  applyAppearance();
  if (typeof matchMedia === "function") {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener?.("change", () => {
      if (loadAppearance().theme === "system") applyAppearance();
    });
  }
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) applyAppearance();
  });
}
