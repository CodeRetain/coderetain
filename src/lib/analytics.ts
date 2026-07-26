import posthog from "posthog-js";
import { ErrorLimiter } from "./error-dedupe";

// Usage stats, deliberately small. The rule this file exists to enforce: the
// only things that leave the browser are the event names below, and nothing
// carries user-authored text. No autocapture, no session replay, no editor
// contents, no submitted code, no predict answers, no hint text.
//
// Everything is a no-op unless VITE_POSTHOG_KEY is set, so dev and local
// builds send nothing at all.

export const EVENTS = [
  "visit",
  "lesson_open",
  "challenge_start",
  "challenge_pass",
  "challenge_fail",
  "review_return",
  "email_submit",
  // review-quality events: fixed buckets and enum levels only. Which hint TIER
  // was reached is sent (none/conceptual/code/solution); hint text never is.
  "first_attempt_success",
  "attempt_count",
  "assistance_level",
  "review_rating",
  "lapse_corrective_completion",
  "overdue_delay",
  "review_session_completed",
  // the top-level error boundary caught a render crash. The name and an
  // occurrence bucket are the whole payload — no message, no stack, nothing
  // derived from user code. See trackError below for why the bucket exists.
  "client_error",
] as const;

export type EventName = (typeof EVENTS)[number];

/** Properties allowed alongside an event. Ids and enums only — never free text. */
export interface EventProps {
  track?: string;
  concept?: string;
  mode?: string;
  kind?: string;
  /** coarse count/delay bucket, e.g. "2" or "4+" or "2_3d" or "100+" */
  bucket?: string;
  /** assistance level enum: none | conceptual_hint | code_hint | solution_revealed */
  level?: string;
  /** the felt rating: easy | hard */
  rating?: string;
  /** session classification enum, e.g. independent | after_errors | gave_up */
  outcome?: string;
}

const OPT_OUT_KEY = "coderetain-analytics-optout";

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ?? "https://us.i.posthog.com";

let started = false;

function dnt(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { msDoNotTrack?: string };
  const win = typeof window !== "undefined" ? (window as Window & { doNotTrack?: string }) : undefined;
  return [nav.doNotTrack, nav.msDoNotTrack, win?.doNotTrack].some((v) => v === "1" || v === "yes");
}

export function hasOptedOut(): boolean {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

/** True when we would actually send anything — drives the settings toggle copy. */
export function isEnabled(): boolean {
  return Boolean(KEY) && !dnt() && !hasOptedOut();
}

export function setOptOut(optOut: boolean): void {
  try {
    if (optOut) localStorage.setItem(OPT_OUT_KEY, "1");
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    /* private mode: the choice just doesn't persist */
  }
  if (!started) {
    if (!optOut) init();
    return;
  }
  if (optOut) posthog.opt_out_capturing();
  else posthog.opt_in_capturing();
}

export function init(): void {
  if (started || !isEnabled()) return;
  started = true;
  posthog.init(KEY!, {
    api_host: HOST,
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    disable_session_recording: true,
    disable_surveys: true,
    // The remote-config add-ons (web vitals, dead-click autocapture, web
    // experiments) load extra scripts from us-assets.i.posthog.com, which
    // script-src 'self' blocks by design. We don't want them anyway, so turn
    // them off at the source rather than widen the CSP for scripts we'd
    // immediately have to audit.
    capture_performance: false,
    disable_web_experiments: true,
    persistence: "localStorage",
    // No user-level identity: we never call identify(), so events stay tied to
    // an anonymous device id and nothing else.
    mask_all_text: true,
    mask_all_element_attributes: true,
  });
}

export function track(event: EventName, props: EventProps = {}): void {
  if (!started || !isEnabled()) return;
  // Belt and braces: only allowlisted keys survive, so a future caller can't
  // widen the payload by accident.
  const safe: Record<string, string> = {};
  for (const k of ["track", "concept", "mode", "kind", "bucket", "level", "rating", "outcome"] as const) {
    const v = props[k];
    if (typeof v === "string") safe[k] = v;
  }
  posthog.capture(event, safe);
}

const errors = new ErrorLimiter();
let flushBound = false;

function bindErrorFlush(): void {
  if (flushBound || typeof window === "undefined") return;
  flushBound = true;
  // a crash loop that ends when the tab closes would otherwise lose its tail
  window.addEventListener("pagehide", () => {
    for (const e of errors.flush()) track("client_error", { bucket: e.bucket });
  });
}

/**
 * A render crash caught by the error boundary. Identical crashes repeat — a
 * loop fires the same one hundreds of times a minute — so only the first few
 * of each distinct error go out, and the suppressed ones survive as an
 * occurrence-count bucket instead of as volume.
 *
 * The error itself still never leaves the browser: what tells one crash from
 * another is a local hash (src/lib/error-dedupe.ts), and the bucket is the
 * same coarse count the one-event-per-crash stream already implied. Opt-out
 * and DNT short-circuit before anything is recorded, so a disabled session
 * doesn't even count.
 */
export function trackError(error: unknown): void {
  if (!started || !isEnabled()) return;
  bindErrorFlush();
  for (const e of errors.record(error, Date.now())) track("client_error", { bucket: e.bucket });
}
