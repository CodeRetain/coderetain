import posthog from "posthog-js";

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
] as const;

export type EventName = (typeof EVENTS)[number];

/** Properties allowed alongside an event. Ids and enums only — never free text. */
export interface EventProps {
  track?: string;
  concept?: string;
  mode?: string;
  kind?: string;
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
  for (const k of ["track", "concept", "mode", "kind"] as const) {
    const v = props[k];
    if (typeof v === "string") safe[k] = v;
  }
  posthog.capture(event, safe);
}
