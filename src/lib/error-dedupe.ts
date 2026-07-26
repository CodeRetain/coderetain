// Rate limiting for the client_error event. A crash loop — a render error that
// throws again on every retry — fires the same error hundreds of times a
// minute, and unthrottled that buries every other signal in the analytics
// project under one bug.
//
// Nothing new leaves the browser because of this file. The fingerprint that
// groups identical errors is a local map key and never a payload: it is built
// from the error's shape with numbers and quoted strings stripped out, then
// hashed, so it can hold nothing recognisable even in memory. The only thing
// added to the wire is a coarse occurrence bucket, which is strictly less than
// the one-event-per-occurrence stream it replaces.

/** How long one fingerprint's budget lasts. */
export const ERROR_WINDOW_MS = 60_000;
/** Immediate sends allowed per fingerprint per window, before suppression. */
export const ERROR_SENDS_PER_WINDOW = 3;
/** Distinct fingerprints tracked at once; the oldest is dropped past this. A
 * loop that mints a unique message every time must not grow a map forever. */
export const ERROR_MAX_FINGERPRINTS = 50;

/**
 * Everything variable is removed before hashing: quoted strings (which can
 * quote challenge code), numbers, hex, and URLs. What survives is the shape of
 * the failure — "Cannot read properties of undefined (reading <str>)" — which
 * is what makes two crashes the same crash.
 */
function normalizeMessage(message: string): string {
  return message
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/["'`][^"'`]*["'`]/g, "<str>")
    .replace(/0x[0-9a-fA-F]+/g, "<hex>")
    .replace(/\d+/g, "<n>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

/** The first file:line:col in a stack, with the origin dropped so the same
 * error fingerprints the same across dev, preview, and production. */
function stackSite(stack: string): string {
  const m = stack.match(/((?:https?:\/\/|\/)[^\s()]+:\d+:\d+)/);
  return m ? m[1].replace(/^https?:\/\/[^/]+/, "") : "";
}

/** FNV-1a. Not a security hash — the point is that the map key is a digest
 * rather than error text, so there is nothing here to leak by accident. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export function fingerprint(error: unknown): string {
  const e = error as
    { name?: unknown; message?: unknown; stack?: unknown } | null | undefined;
  const name = typeof e?.name === "string" ? e.name : "Error";
  const message =
    typeof e?.message === "string" ? e.message : typeof error === "string" ? error : "";
  const stack = typeof e?.stack === "string" ? e.stack : "";
  return hash(`${name}|${normalizeMessage(message)}|${stackSite(stack)}`);
}

/** Occurrence counts as coarse buckets, the same shape the other bucketed
 * events use. */
export function countBucket(n: number): string {
  if (n < 4) return String(n);
  if (n < 10) return "4_9";
  if (n < 25) return "10_24";
  if (n < 100) return "25_99";
  return "100+";
}

/** One client_error to send, carrying how many occurrences it stands for. */
export interface ErrorSend {
  bucket: string;
}

interface Window {
  start: number;
  /** occurrences seen in this window */
  count: number;
  /** of those, how many were sent */
  sent: number;
}

export class ErrorLimiter {
  private windows = new Map<string, Window>();

  /**
   * Record one occurrence and say what to send for it. The first
   * ERROR_SENDS_PER_WINDOW occurrences of a fingerprint go out as they happen;
   * the rest are counted in silence. When the window closes, one summary send
   * carries the total, so a loop of five hundred shows up as a handful of
   * events with a "100+" bucket rather than five hundred events or none.
   */
  record(error: unknown, now: number): ErrorSend[] {
    const fp = fingerprint(error);
    const out: ErrorSend[] = [];
    let w = this.windows.get(fp);
    if (w && now - w.start >= ERROR_WINDOW_MS) {
      if (w.count > w.sent) out.push({ bucket: countBucket(w.count) });
      w = undefined;
    }
    if (!w) {
      w = { start: now, count: 0, sent: 0 };
      this.windows.delete(fp);
      this.windows.set(fp, w);
      if (this.windows.size > ERROR_MAX_FINGERPRINTS) {
        const oldest = this.windows.keys().next().value;
        if (oldest !== undefined) this.windows.delete(oldest);
      }
    }
    w.count += 1;
    if (w.sent < ERROR_SENDS_PER_WINDOW) {
      w.sent += 1;
      out.push({ bucket: countBucket(w.count) });
    }
    return out;
  }

  /**
   * Close every open window, emitting the summary for any that suppressed
   * occurrences. A crash loop that ends with the tab closing would otherwise
   * lose its tail entirely.
   */
  flush(): ErrorSend[] {
    const out: ErrorSend[] = [];
    for (const w of this.windows.values()) {
      if (w.count > w.sent) out.push({ bucket: countBucket(w.count) });
    }
    this.windows.clear();
    return out;
  }
}
