import type { AssistanceLevel, MemoryState, ReviewRecord, Streak } from "../types";
import { migrateStreakToLocalDays } from "../engine/scheduler";

// localStorage persistence. The key is kept compatible with the prototype so
// an existing user's progress survives the migration untouched; the shape is
// versioned and older shapes are migrated on load, never rejected.

export const STORAGE_KEY = "coderetain-v1";

/** Bumped when the persisted shape changes. v2: streak days are local calendar
 * days (v1 used UTC) and memory records may carry a `relearn` flag. */
export const SCHEMA_VERSION = 2;

export interface Persisted {
  v: 2;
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
  /** the append-only review history; absent in v1 backups */
  log?: ReviewRecord[];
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
    const s = JSON.parse(raw) as Partial<Persisted> & { v?: number };
    const streak = s.streak || { count: 0, last: null };
    return {
      mem: s.mem || {},
      clockOffset: s.clockOffset || 0,
      streak: (s.v ?? 1) < 2 ? migrateStreakToLocalDays(streak) : streak,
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
    // quota / private mode: in-memory only — the caller surfaces this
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

/** Which of two states for the same concept came later. `reps` only ever goes
 * up, so a higher count is strictly further along; the rest are tie-breaks for
 * the outcomes that leave reps alone. */
function laterMem(a: MemoryState, b: MemoryState): MemoryState {
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b;
  if (a.lapses !== b.lapses) return a.lapses > b.lapses ? a : b;
  if (a.vNext !== b.vNext) return a.vNext > b.vNext ? a : b;
  return (b.dueAt ?? -Infinity) > (a.dueAt ?? -Infinity) ? b : a;
}

function laterStreak(a: Streak, b: Streak): Streak {
  const al = a.last ?? -Infinity;
  const bl = b.last ?? -Infinity;
  if (al !== bl) return al > bl ? a : b;
  return a.count >= b.count ? a : b;
}

/**
 * Fold another tab's snapshot into this one.
 *
 * The snapshot is rewritten wholesale on every save, so without this a second
 * tab that has been sitting open since before a review session will, on its
 * next keystroke, write its boot-time state over everything the first tab
 * earned. localStorage gives no write ordering to arbitrate with, so each
 * field gets a rule that can only move progress forward:
 *
 * - `mem` merges per concept and keeps whichever side is further along
 * - `streak` keeps the later day, and the longer count on the same day
 * - `drafts` keeps local text — that is what the learner is typing in this
 *   tab — and adopts keys only the other tab has
 * - `clockOffset` stays local: the demo clock is per-tab tooling
 */
export function mergeSnapshots(local: Snapshot, incoming: Snapshot): Snapshot {
  const mem: Record<string, MemoryState> = { ...incoming.mem };
  for (const [id, m] of Object.entries(local.mem)) {
    const other = incoming.mem[id];
    mem[id] = other ? laterMem(m, other) : m;
  }
  return {
    mem,
    clockOffset: local.clockOffset,
    streak: laterStreak(local.streak, incoming.streak),
    drafts: { ...incoming.drafts, ...local.drafts },
    savedAt: Math.max(local.savedAt ?? 0, incoming.savedAt ?? 0) || undefined,
  };
}

// ---- append-only review log ----
//
// Lives under its own key, versioned separately from the snapshot: the
// snapshot is rewritten wholesale on every save, the log only ever grows.
// Past records are never edited — this history is the raw material for the
// future FSRS migration and must stay trustworthy.

export const LOG_KEY = "coderetain-log-v1";
export const LOG_SCHEMA_VERSION = 1;

interface PersistedLog {
  v: number;
  /** changes only when the log is replaced wholesale (import) or cleared
   * (reset). Lets another tab tell "someone appended" from "someone threw the
   * history away", which decides whether its own records should be restored
   * or forgotten. Absent in logs written before this existed. */
  epoch?: string;
  records: ReviewRecord[];
}

const ASSISTANCE_LEVELS: readonly AssistanceLevel[] = [
  "none",
  "conceptual_hint",
  "code_hint",
  "solution_revealed",
];

export function isReviewRecord(v: unknown): v is ReviewRecord {
  if (!v || typeof v !== "object") return false;
  const r = v as Record<string, unknown>;
  const num = (k: string) => typeof r[k] === "number" && Number.isFinite(r[k] as number);
  return (
    num("ts") &&
    // absent in records written before cross-tab merging; identity falls back
    // to the record's own fields
    (r.id === undefined || typeof r.id === "string") &&
    typeof r.conceptId === "string" &&
    typeof r.variantId === "string" &&
    // absent in records written before content versioning; reads as 1
    (r.itemVersion === undefined || num("itemVersion")) &&
    (r.firstAttemptResult === "pass" || r.firstAttemptResult === "fail") &&
    num("attempts") &&
    ASSISTANCE_LEVELS.includes(r.assistanceLevel as AssistanceLevel) &&
    (r.rating === "easy" || r.rating === "hard" || r.rating === null) &&
    num("elapsedMs") &&
    num("scheduledIntervalDays") &&
    (r.actualDelayDays === null || num("actualDelayDays"))
  );
}

function readLog(): { present: boolean; epoch?: string; records: ReviewRecord[] } {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    if (!raw) return { present: false, records: [] };
    const l = JSON.parse(raw) as Partial<PersistedLog>;
    return {
      present: true,
      epoch: typeof l.epoch === "string" ? l.epoch : undefined,
      records: Array.isArray(l.records) ? l.records.filter(isReviewRecord) : [],
    };
  } catch {
    return { present: false, records: [] };
  }
}

export function loadLog(): ReviewRecord[] {
  return readLog().records;
}

function writeLog(epoch: string | undefined, records: ReviewRecord[]): boolean {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify({ v: LOG_SCHEMA_VERSION, epoch, records }));
    return true;
  } catch {
    return false;
  }
}

let idCounter = 0;
export function newRecordId(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${rand}-${idCounter++}`;
}

/** Records written before ids existed still have to survive a merge, so they
 * fall back to the fields that identify a review: one learner cannot finish
 * the same variant twice in the same millisecond. */
function identity(r: ReviewRecord): string {
  return r.id ?? `${r.ts}|${r.conceptId}|${r.variantId}|${r.attempts}|${r.elapsedMs}`;
}

/** Two logs of the same history, differing only in what each tab happened to
 * see. Union by identity, keeping `a`'s order and appending whatever only `b`
 * has: records are immutable, so the same id always means the same review and
 * either copy will do. Nothing is sorted — `ts` is the ordering key for
 * anything that cares, and rewriting positions would edit a log whose whole
 * value is that it is never edited. */
export function mergeLogs(a: readonly ReviewRecord[], b: readonly ReviewRecord[]): ReviewRecord[] {
  const seen = new Set(a.map(identity));
  const out = a.slice();
  for (const r of b) {
    const k = identity(r);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

/** Records this tab wrote, kept so a concurrent write from another tab that
 * read the log before they existed can't retire them. Bounded by the reviews
 * of one session. Dropped when the log is replaced or cleared anywhere. */
let written: ReviewRecord[] = [];
let seenEpoch: string | undefined;

/** True when the log on disk is no longer the one this tab's records belong
 * to, in which case restoring them would undo whatever replaced it. A missing
 * key counts: reset leaves a tombstone behind, so nothing there at all means
 * this origin has no history yet. */
function historyChanged(disk: { present: boolean; epoch?: string }): boolean {
  if (disk.present && disk.epoch === seenEpoch) return false;
  written = [];
  seenEpoch = disk.present ? disk.epoch : undefined;
  return true;
}

/**
 * Append one record. Existing records are read back and left untouched, and
 * this tab's own earlier records are folded back in: two tabs each do
 * read-modify-write on one key with no lock between them, so the later write
 * can be built on a read that predates the earlier one. Merging on every
 * append makes that self-healing instead of silent.
 *
 * Returns false when the write failed so the caller can surface it.
 */
export function appendReview(rec: ReviewRecord): boolean {
  const stamped = rec.id ? rec : { ...rec, id: newRecordId() };
  const disk = readLog();
  historyChanged(disk);
  written.push(stamped);
  return writeLog(seenEpoch, mergeLogs(disk.records, written));
}

/**
 * Another tab rewrote the log. Put back anything of ours its write dropped,
 * unless it replaced the history wholesale, in which case ours is stale and
 * goes quietly. Returns true when a repair was written.
 */
export function repairLog(): boolean {
  const disk = readLog();
  if (historyChanged(disk) || written.length === 0) return false;
  const merged = mergeLogs(disk.records, written);
  if (merged.length === disk.records.length) return false;
  return writeLog(seenEpoch, merged);
}

/** Wholesale replacement — only for restoring a backup, never for edits. */
export function replaceLog(records: ReviewRecord[]): boolean {
  written = [];
  seenEpoch = newRecordId();
  return writeLog(seenEpoch, records);
}

/**
 * Reset leaves an empty log behind rather than removing the key. The snapshot
 * can be deleted outright, but another tab holding its own records needs to
 * be able to tell "the history was thrown away" from "the history has not
 * been written yet" — without the tombstone's new epoch it would helpfully
 * restore everything the learner just asked to be rid of.
 */
export function clearLog(): void {
  written = [];
  seenEpoch = newRecordId();
  writeLog(seenEpoch, []);
}

// ---- export / import ----

export function toEnvelope(state: Snapshot, exportedAt: number, log: ReviewRecord[] = []): ExportEnvelope {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date(exportedAt).toISOString(),
    state,
    log,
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
    (m.dueAt === null || typeof m.dueAt === "number") &&
    (m.relearn === undefined || typeof m.relearn === "boolean")
  );
}

export type ParseResult =
  | { ok: true; state: Snapshot; log: ReviewRecord[] }
  | { ok: false; error: string };

/**
 * Validate a backup file before it goes anywhere near live state. Better to
 * reject a good file than to half-apply a bad one, so this is strict: an
 * unknown schema version or one malformed memory record fails the whole
 * import. v1 backups are accepted and migrated the same way load() migrates.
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
  if (env.schemaVersion !== SCHEMA_VERSION && env.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Backup is schema version ${String(env.schemaVersion)}; this build reads versions 1–${SCHEMA_VERSION}.`,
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
  const rawStreak = state.streak;
  let streak: Streak =
    rawStreak && typeof rawStreak.count === "number"
      ? { count: rawStreak.count, last: typeof rawStreak.last === "number" ? rawStreak.last : null }
      : { count: 0, last: null };
  if (env.schemaVersion === 1) streak = migrateStreakToLocalDays(streak);
  return {
    ok: true,
    state: {
      mem: state.mem,
      clockOffset: typeof state.clockOffset === "number" ? state.clockOffset : 0,
      streak,
      drafts,
      savedAt: typeof state.savedAt === "number" ? state.savedAt : undefined,
    },
    log: Array.isArray(env.log) ? env.log.filter(isReviewRecord) : [],
  };
}
