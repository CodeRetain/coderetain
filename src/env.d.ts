/// <reference types="vite/client" />

/** Injected by vite.config.ts from package.json — shown in the footer. */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** PostHog project key. Unset means analytics is a no-op (dev, local builds). */
  readonly VITE_POSTHOG_KEY?: string;
  readonly VITE_POSTHOG_HOST?: string;
  /** Tally form for the post-first-challenge email prompt. Unset hides it. */
  readonly VITE_TALLY_FORM_URL?: string;
  /** Public repo link for the footer. Unset hides it (repo isn't public yet). */
  readonly VITE_REPO_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
