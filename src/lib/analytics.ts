import type { PostHog } from "posthog-js";
import { onIdle } from "./idle";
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
  // retrieval practice on a concept that was not due. Concept and track only.
  // Worth counting separately from a review: it is the one loop the scheduler
  // never asked for, so how much of it people do is a product question
  "practice_run",
  // the learner named (or cleared) the track new instruction comes from. The
  // track id or "none", nothing else — this is what tells us whether focus is
  // a thing people actually set or a control nobody touches
  "focus_track_set",
  "email_submit",
  // first contact with an unstarted concept went to the challenge instead of
  // the lesson, and how that turned out. The result carries the assistance
  // level only — whether people take the cold route at all, and whether it
  // finds anything, is the whole question the feature exists to answer
  "cold_attempt_start",
  "cold_attempt_result",
  // "test what I know": a whole-track chain of cold attempts, launched from
  // the track page (audience-expansion-plan.md E2/E10). Track id only —
  // start, a clean finish, and a cold fail cutting it short, so whether the
  // Test path is used at all is answerable without touching per-concept data
  "test_walk_start",
  "test_walk_complete",
  "test_walk_abandon",
  // a miss matched an authored misconception. The concept, the item kind, and
  // whether the evidence was decisive or hedged — never the belief's own id,
  // which would say what the learner got wrong rather than that they did
  "misconception_matched",
  // targeted practice, launched from a belief seen more than once
  "misconception_practice",
  // review-quality events: fixed buckets and enum levels only. Which hint TIER
  // was reached is sent (none/conceptual/code/solution); hint text never is.
  "first_attempt_success",
  "attempt_count",
  "assistance_level",
  "review_rating",
  "lapse_corrective_completion",
  "overdue_delay",
  // a second tab reached commit on a revision already graded elsewhere, and we
  // refused it. Concept id only. How often this fires tells us whether
  // multi-tab review is a real habit or a corner case
  "review_superseded",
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
const HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ?? "https://us.i.posthog.com";

let started = false;
/** the live client, once its chunk has landed and init() has run on it */
let client: PostHog | null = null;
/** in-flight (or settled) load, so opt-in/opt-out can chain onto it */
let loading: Promise<PostHog | null> | null = null;
/** events raised before the client arrived. Bounded: a load that never lands
 * must not turn into an unbounded array for the rest of the session. */
const pending: Array<[EventName, Record<string, string>]> = [];
const PENDING_MAX = 50;

function dnt(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { msDoNotTrack?: string };
  const win =
    typeof window !== "undefined"
      ? (window as Window & { doNotTrack?: string })
      : undefined;
  return [nav.doNotTrack, nav.msDoNotTrack, win?.doNotTrack].some(
    (v) => v === "1" || v === "yes",
  );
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
  // the client may still be in flight, so apply the choice to whatever the
  // load resolves to rather than to a null instance
  if (optOut) {
    pending.length = 0;
    void loading?.then((p) => p?.opt_out_capturing());
    return;
  }
  // Opting back in may find no load at all: the idle one skipped because the
  // opt-out was already set, or resolved to nothing because it landed first.
  // load() starts one in that case. The check comes first because a client
  // that already loaded is cached, and load() would hand it straight back to
  // opt in even with Do Not Track now set.
  if (isEnabled()) void load().then((p) => p?.opt_in_capturing());
}

const POSTHOG_OPTIONS = {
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
} as const;

/** Fetches posthog-js and initialises it. Separate from init() because the
 * ~150 kB client has no business in the first-paint bundle: init() only marks
 * analytics on, this runs when the browser is idle. */
function load(): Promise<PostHog | null> {
  return (loading ??= import("posthog-js")
    .then(({ default: posthog }) => {
      if (!isEnabled()) {
        // opted out mid-flight: nothing is cached, so opting back in loads
        loading = null;
        return null;
      }
      posthog.init(KEY!, POSTHOG_OPTIONS);
      client = posthog;
      for (const [event, props] of pending) posthog.capture(event, props);
      pending.length = 0;
      return posthog;
    })
    .catch(() => {
      // blocked by an extension, or offline. Usage stats are not worth a retry
      // loop, and buffered events must not leak for the rest of the session.
      pending.length = 0;
      return null;
    }));
}

export function init(): void {
  if (started || !isEnabled()) return;
  started = true;
  onIdle(() => {
    if (isEnabled()) void load();
  });
}

export function track(event: EventName, props: EventProps = {}): void {
  if (!started || !isEnabled()) return;
  // Belt and braces: only allowlisted keys survive, so a future caller can't
  // widen the payload by accident.
  const safe: Record<string, string> = {};
  for (const k of [
    "track",
    "concept",
    "mode",
    "kind",
    "bucket",
    "level",
    "rating",
    "outcome",
  ] as const) {
    const v = props[k];
    if (typeof v === "string") safe[k] = v;
  }
  if (client) {
    client.capture(event, safe);
    return;
  }
  // deferring the client must not silently drop the events raised before it
  // lands — "visit" fires during boot, and a fast learner can open a lesson
  // before an idle callback ever runs
  if (pending.length < PENDING_MAX) pending.push([event, safe]);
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
  for (const e of errors.record(error, Date.now()))
    track("client_error", { bucket: e.bucket });
}
