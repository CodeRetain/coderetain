import { st } from "../lib/style";
import {
  setAppearance,
  CODE_FONTS,
  EDITOR_SIZE,
  type Appearance,
  type ThemePref,
  type Accent,
} from "../lib/theme";
import { useAppearance } from "../hooks/useAppearance";
import { SunIcon, MoonIcon, MonitorIcon, type ThemeGlyph } from "./ThemeIcons";

// Quick switcher (design option 3b) — drop into SettingsPanel between the data
// section and the checkboxes: <AppearanceSection />. Token-driven, so it renders
// correctly in both themes.

const THEMES: { id: ThemePref; label: string; Icon: ThemeGlyph }[] = [
  { id: "light", label: "Light", Icon: SunIcon },
  { id: "dark", label: "Dark", Icon: MoonIcon },
  { id: "system", label: "System", Icon: MonitorIcon },
];

// The default swatch shows whichever accent the current theme uses, read from
// --ac-default so it stays right while another highlight color is chosen.
const SWATCHES: { id: Accent; label: string; color: string }[] = [
  { id: "default", label: "Default", color: "var(--ac-default)" },
  { id: "teal", label: "Teal", color: "oklch(0.6 0.11 190)" },
  { id: "violet", label: "Violet", color: "oklch(0.6 0.13 300)" },
  { id: "rose", label: "Rose", color: "oklch(0.6 0.13 15)" },
];

const heading = "font-size:13px;font-weight:600;color:var(--ink)";
const stepBtn =
  "width:24px;height:24px;border:1px solid var(--line-strong);background:transparent;border-radius:7px;display:flex;align-items:center;justify-content:center;color:var(--body);font-size:13px;cursor:pointer";

export function AppearanceSection() {
  // shared with the header toggle, so changing the theme in either place moves
  // both
  const a = useAppearance();
  const set = (patch: Partial<Appearance>) => setAppearance(patch);

  return (
    <div
      style={st("border-top:1px solid var(--line-soft);margin-top:12px;padding-top:12px")}
    >
      <div style={st(heading)}>Theme</div>
      <div
        role="radiogroup"
        aria-label="Theme"
        style={st(
          "display:flex;background:var(--bg);border:1px solid var(--line);border-radius:var(--r-btn);padding:3px;margin-top:8px",
        )}
      >
        {THEMES.map((t) => (
          <button
            key={t.id}
            role="radio"
            aria-checked={a.theme === t.id}
            onClick={() => set({ theme: t.id })}
            style={st(
              "flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;border:none;cursor:pointer;padding:6px 0;font-size:12.5px;font-weight:600;border-radius:6px;" +
                (a.theme === t.id
                  ? "background:var(--cta);color:var(--cta-ink)"
                  : "background:transparent;color:var(--muted)"),
            )}
          >
            <t.Icon />
            {t.label}
          </button>
        ))}
      </div>

      <div style={st(`${heading};margin-top:16px`)}>Highlight</div>
      <div
        role="radiogroup"
        aria-label="Highlight color"
        style={st("display:flex;align-items:center;gap:14px;margin-top:10px")}
      >
        {SWATCHES.map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={a.accent === s.id}
            aria-label={s.label}
            onClick={() => set({ accent: s.id })}
            style={st(
              `width:24px;height:24px;border:none;cursor:pointer;border-radius:50%;background:${s.color};` +
                (a.accent === s.id
                  ? `box-shadow:0 0 0 2px var(--surface), 0 0 0 4px ${s.color}`
                  : ""),
            )}
          />
        ))}
        <span style={st("flex:1")} />
        <span style={st("font-size:12.5px;color:var(--muted)")}>
          {SWATCHES.find((s) => s.id === a.accent)?.label}
        </span>
      </div>
      <p style={st("margin:8px 0 0;font-size:12px;line-height:1.5;color:var(--muted)")}>
        Streaks, rings and selected states pick it up — track colors on cards stay their
        own.
      </p>

      <div style={st(`${heading};margin-top:16px`)}>Code font</div>
      <div
        role="radiogroup"
        aria-label="Code font"
        style={st("display:flex;flex-direction:column;gap:6px;margin-top:8px")}
      >
        {CODE_FONTS.map((f) => (
          <button
            key={f.id}
            role="radio"
            aria-checked={a.codeFont === f.id}
            onClick={() => set({ codeFont: f.id })}
            style={st(
              "display:flex;align-items:center;gap:10px;cursor:pointer;text-align:left;padding:7px 12px;border-radius:var(--r-btn);background:transparent;" +
                (a.codeFont === f.id
                  ? "border:1px solid var(--ac);box-shadow:inset 0 0 0 1px var(--ac)"
                  : "border:1px solid var(--line)"),
            )}
          >
            <span
              style={st(
                "font-size:12.5px;font-weight:600;color:var(--ink);width:118px;flex:none",
              )}
            >
              {f.label}
            </span>
            <span style={st("flex:1")} />
            <span
              style={st(
                `font-family:${f.family};font-size:11.5px;color:var(--body);white-space:nowrap`,
              )}
            >
              {"const tick = () => n += 1"}
            </span>
          </button>
        ))}
      </div>

      <div style={st("display:flex;align-items:center;gap:10px;margin-top:14px")}>
        <span style={st("font-size:12px;color:var(--body)")}>Editor size</span>
        <span style={st("flex:1")} />
        <button
          aria-label="Smaller editor text"
          disabled={a.editorSize <= EDITOR_SIZE.min}
          onClick={() => set({ editorSize: a.editorSize - 1 })}
          style={st(
            stepBtn +
              (a.editorSize <= EDITOR_SIZE.min ? ";opacity:0.4;cursor:default" : ""),
          )}
        >
          −
        </button>
        <span
          aria-live="polite"
          style={st(
            "font-family:var(--mono);font-size:12px;color:var(--ink);width:36px;text-align:center",
          )}
        >
          {a.editorSize}px
        </span>
        <button
          aria-label="Larger editor text"
          disabled={a.editorSize >= EDITOR_SIZE.max}
          onClick={() => set({ editorSize: a.editorSize + 1 })}
          style={st(
            stepBtn +
              (a.editorSize >= EDITOR_SIZE.max ? ";opacity:0.4;cursor:default" : ""),
          )}
        >
          +
        </button>
      </div>
    </div>
  );
}
