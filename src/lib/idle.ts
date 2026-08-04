/** Run `fn` once the browser has nothing better to do, so warm-up fetches never
 * compete with first paint. requestIdleCallback where it exists, a short timer
 * where it doesn't (older Safari), and a no-op with no window at all. */
export function onIdle(fn: () => void, timeout = 3000): void {
  if (typeof window === "undefined") return;
  const ric = (
    window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
    }
  ).requestIdleCallback;
  if (ric) ric.call(window, fn, { timeout });
  else window.setTimeout(fn, 200);
}
