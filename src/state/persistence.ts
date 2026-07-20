import type { MemoryState, Streak } from "../types";

// localStorage persistence. The key and shape are kept compatible with the
// prototype so an existing user's progress survives the migration untouched.

export const STORAGE_KEY = "coderetain-v1";

/** Bumped when the persisted shape changes. Import refuses anything else. */
export const SCHEMA_VERSION = 1;

export interface Persisted {
  v: 1;
  mem: Record<string, MemoryState>;
  clockOffset: number;
  streak: Streak;
  drafts: Record<string, string>;
  /** epoch ms of the last successful write; drives the "saved locally" line */
  savedAt?: number;
}

export type Snapshot = Omit<Persisted, "v">;

/** What a downloaded backup file looks like. */
export interface ExportEnvelope {
  schemaVersion: number;
  exportedAt: string;
  state: Snapshot;
}

export function probe(): boolean {
  try {
    localStorage.setItem("__cr_probe", "1");
    localStorage.removeItem("__cr_probe");
    return true;
  } catch {
    return false;
  }
}

export function load(): Snapshot | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Persisted>;
    // Only v1 exists today; migrations slot in here when the shape changes.
    return {
      mem: s.mem || {},
      clockOffset: s.clockOffset || 0,
      streak: s.streak || { count: 0, last: null },
      drafts: s.drafts || {},
      savedAt: s.savedAt,
    };
  } catch {
    // corrupt json -> boot fresh, don't throw
    return null;
  }
}

export function save(data: Snapshot): number | null {
  const savedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: SCHEMA_VERSION, ...data, savedAt }));
    return savedAt;
  } catch {
    // quota / private mode: in-memory only
    return null;
  }
}

export function clear(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}

// ---- export / import ----

export function toEnvelope(state: Snapshot, exportedAt: number): ExportEnvelope {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date(exportedAt).toISOString(),
    state,
  };
}

function isMemoryState(v: unknown): v is MemoryState {
  if (!v || typeof v !== "object") return false;
  const m = v as Record<string, unknown>;
  const num = (k: string) => typeof m[k] === "number" && Number.isFinite(m[k] as number);
  return (
    num("stability") &&
    num("difficulty") &&
    num("reps") &&
    num("lapses") &&
    num("vNext") &&
    (m.dueAt === null || typeof m.dueAt === "number")
  );
}

export type ParseResult = { ok: true; state: Snapshot } | { ok: false; error: string };

/**
 * Validate a backup file before it goes anywhere near live state. Better to
 * reject a good file than to half-apply a bad one, so this is strict: a wrong
 * schema version or one malformed memory record fails the whole import.
 */
export function parseEnvelope(raw: string): ParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "That file isn't valid JSON." };
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "That file isn't a CodeRetain backup." };
  }
  const env = parsed as Partial<ExportEnvelope>;
  if (env.schemaVersion !== SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Backup is schema version ${String(env.schemaVersion)}; this build reads version ${SCHEMA_VERSION}.`,
    };
  }
  const state = env.state;
  if (!state || typeof state !== "object" || typeof state.mem !== "object" || state.mem === null) {
    return { ok: false, error: "Backup is missing its progress records." };
  }
  for (const [id, rec] of Object.entries(state.mem)) {
    if (!isMemoryState(rec)) {
      return { ok: false, error: `Progress record for "${id}" is malformed.` };
    }
  }
  const drafts: Record<string, string> = {};
  if (state.drafts && typeof state.drafts === "object") {
    for (const [k, v] of Object.entries(state.drafts)) {
      if (typeof v === "string") drafts[k] = v;
    }
  }
  const streak = state.streak;
  return {
    ok: true,
    state: {
      mem: state.mem,
      clockOffset: typeof state.clockOffset === "number" ? state.clockOffset : 0,
      streak:
        streak && typeof streak.count === "number"
          ? { count: streak.count, last: typeof streak.last === "number" ? streak.last : null }
          : { count: 0, last: null },
      drafts,
      savedAt: typeof state.savedAt === "number" ? state.savedAt : undefined,
    },
  };
}
