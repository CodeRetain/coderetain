import type { ReactNode, ReactElement } from "react";
import type { ThemePref } from "../lib/theme";

// Stroke glyphs for the theme controls. They inherit currentColor, so a button
// that already flips its color for the selected state says nothing about the
// icon. Decorative everywhere they're used here — every button carries its own
// text or aria-label — so they stay out of the accessibility tree.

export interface IconProps {
  /** px, sized to sit with the label next to it */
  size?: number;
}

/** Lets a caller hold one of these in a table alongside its label. */
export type ThemeGlyph = (props: IconProps) => ReactElement;

function Glyph({ size = 14, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ flex: "none" }}
    >
      {children}
    </svg>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.2v2.1M12 19.7v2.1M4.6 4.6l1.5 1.5M17.9 17.9l1.5 1.5M2.2 12h2.1M19.7 12h2.1M4.6 19.4l1.5-1.5M17.9 6.1l1.5-1.5" />
    </Glyph>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M20.1 14.3A8.3 8.3 0 0 1 9.7 3.9a8.5 8.5 0 1 0 10.4 10.4Z" />
    </Glyph>
  );
}

export function MonitorIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <rect x="2.6" y="4.2" width="18.8" height="12.4" rx="1.8" />
      <path d="M8.6 20.4h6.8M12 16.6v3.8" />
    </Glyph>
  );
}

export function ThemeIcon({ theme, size }: { theme: ThemePref; size?: number }) {
  if (theme === "dark") return <MoonIcon size={size} />;
  if (theme === "system") return <MonitorIcon size={size} />;
  return <SunIcon size={size} />;
}
