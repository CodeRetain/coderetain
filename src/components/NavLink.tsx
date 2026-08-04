import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { store } from "../state/store";
import { pathFor, type Route } from "../router/routes";

/** Internal anchor: a real href so copy-link / open-in-new-tab work, with
 * plain left clicks intercepted into pushState so nothing ever reloads. */
export function NavLink({
  route,
  children,
  className,
  style,
  ariaLabel,
}: {
  route: Route;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
}) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // modified or non-primary clicks keep native behaviour (new tab, etc.)
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    )
      return;
    e.preventDefault();
    store.navigateTo(route);
  };
  return (
    <a
      href={pathFor(route)}
      onClick={onClick}
      className={className}
      style={style}
      aria-label={ariaLabel}
    >
      {children}
    </a>
  );
}
