import {
  TRACK_IDS,
  type AssistanceLevel,
  type MemoryState,
  type ReviewRecord,
  type Streak,
  type TrackId,
} from "../types";
import { DAY, migrateStreakToLocalDays } from "../engine/scheduler";
import { clamp, S_MAX, S_MIN } from "../engine/fsrs";
import type { MisconceptionHit } from "../engine/misconceptions";

// localStorage persistence. The key is kept compatible with the prototype so
// an existing user's progress survives the migration untouched; the shape is
// versioned and older shapes are migrated on load, never rejected.

export const STORAGE_KEY = "coderetain-v1";

/** Bumped when the persisted shape changes. v2: streak days are local calendar
 * days (v1 used UTC) and memory records may carry a `relearn` flag. v3:
 * stability and difficulty are FSRS-6 quantities, difficulty moved from a 0–1
 * scale to 1–10, and records carry `lastReview` and `updatedAt`. v4: the
 * learner can name a focus track, which steers new instruction. v5: practice
 * runs remember which item they served. v6: the challenge currently open —
 * position, hint tier, and the session's own measurements — persists too, so
 * a reload between an all-green run and its hard/easy rating can't lose the
 * review, and a mid-item crash can't lose the attempt count either. */
export const SCHEMA_VERSION = 6;

/**
 * The challenge one tab currently has open, if any — enough of ItemSession
 * (store.ts) and the view state around it to pick a review back up exactly
 * where a reload, close, or crash interrupted it.
 *
 * Exists for one specific hole: a normal review's pass commits nothing until
 * the hard/easy rating (see `finishReview`/`rate` in store.ts), so a reload in
 * that window used to lose the review outright — no mem advance, no
 * ReviewRecord — while the passing draft survived and handed the learner
 * their own solution back the next time the item rotated round. `passed` is
 * what closes that hole: a restored record with it true reopens straight on
 * the rate prompt instead of asking for a rerun that would just repeat it.
 *
 * `results` and `outcome` are deliberately absent — a re-run reproduces them,
 * and nothing here is graded evidence in its own right.
 */
export interface OpenItem {
  conceptId: string;
  mode: "intro" | "practice" | "review";
  variantIdx: number;
  hintTier: number;
  coldAttempt: boolean;
  /** Content revision of the item this session is grading, from itemVersion()
   * — the same discipline `staleDraftFor` uses to keep a rewritten challenge
   * from loading a draft that no longer means the same thing. A live item at
   * a different revision makes the whole record stale. */
  itemVersion: number;
  /** True once an all-green run is waiting on the hard/easy rating. */
  passed: boolean;
  startedAt: number;
  attempts: number;
  firstResult: "pass" | "fail" | null;
  assistAtPass: AssistanceLevel;
  prevDueAt: number | null;
  revision: { conceptId: string; reps: number; vNext: number } | null;
  misconception: MisconceptionHit | null;
}

export interface Persisted {
  v: 6;
  mem: Record<string, MemoryState>;
  clockOffset: number;
  streak: Streak;
  drafts: Record<string, string>;
  /** The track new instruction is drawn from first. Null is the honest
   * default and stays reachable: a learner who never chose, and one who
   * cleared their choice, both mean "no preference", and the scheduler falls
   * back to started-track then syllabus order for either. */
  focusTrackId: TrackId | null;
  /** When `focusTrackId` was last set OR cleared. Absent means this snapshot
   * has never expressed a choice — which is not the same as having cleared
   * one, and telling those apart is the whole reason the stamp exists. See
   * `laterFocus`. */
  focusSetAt?: number;
  /**
   * When each item was last SHOWN by a practice run, keyed the way drafts are.
   *
   * The review log already records which variant a review served, but nothing
   * recorded practice: the intro pass is not logged either (it is not a
   * measurement), so without this the rotation would hand back the intro
   * forever. Show time rather than completion time, because a learner who
   * opens an item and walks away has still seen it.
   *
   * Bounded by the number of items in the curriculum. Absent means none.
   */
  practicedAt: Record<string, number>;
  /** The challenge this tab currently has open, if any — restores a running
   * review or practice session across a reload. Absent means nothing is
   * open, which is also what every snapshot before v6 reads as. See
   * OpenItem. */
  openItem?: OpenItem;
  /** When `openItem` was last set OR cleared — the same role `focusSetAt`
   * plays and for the same reason: the record is tab-local, so "I just
   * finished it" and "I never opened one" are both absent, and only the
   * stamp tells a cross-tab merge which one it is looking at. See
   * `laterOpenItem`. */
  openItemAt?: number;
  /** epoch ms of the last successful write; drives the "saved locally" line */
  savedAt?: number;
  /**
   * Which wholesale replacement this snapshot descends from. Only an import
   * sets one, and every save after it carries it forward. A tab that finds a
   * different one on disk than it read is holding progress from before a
   * restore it never saw, and adopts disk instead of merging that progress
   * back under the backup — the snapshot's version of the log's epoch.
   * Absent before any import, and in every snapshot older than this field,
   * which all merge exactly as they did.
   */
  epoch?: string;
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

/**
 * Convert one v2 memory record to FSRS quantities.
 *
 * Three things move:
 *
 * - **difficulty** was 0–1 (0.3 to start, +0.15 per lapse, capped at 1) and is
 *   now FSRS's 1–10. The old value only ever encoded "how many lapses", so a
 *   linear remap preserves everything it actually meant. It will not equal what
 *   FSRS would have derived from a real history — nothing can, that history was
 *   never recorded — but the ordering between concepts survives, and FSRS
 *   reverts difficulty toward the mean over the next few reviews anyway.
 * - **stability** carries over unchanged. Both models measure it in days and
 *   both mean "about how long this holds", so the number is a fair starting
 *   point even though the two grew it differently.
 * - **lastReview** did not exist, because the old model never needed elapsed
 *   time. It is reconstructed exactly: under v2, `dueAt` was always set to
 *   `now + stability` days at review time, so `dueAt - stability` days *is*
 *   the moment of the last review.
 *
 * A concept never reviewed keeps the zero sentinel rather than being handed a
 * fabricated 1-day stability, which is what v2's defaults would otherwise
 * migrate into.
 */
export function migrateMemoryToFsrs(m: MemoryState): MemoryState {
  if (m.reps === 0) {
    return { ...m, stability: 0, difficulty: 0, lastReview: null };
  }
  const stability = clamp(m.stability, S_MIN, S_MAX);
  return {
    ...m,
    stability,
    difficulty: clamp(1 + m.difficulty * 9, 1, 10),
    lastReview: m.dueAt != null ? m.dueAt - stability * DAY : null,
  };
}

function migrateMemMap(
  mem: Record<string, MemoryState>,
  from: number,
): Record<string, MemoryState> {
  if (from >= 3) return mem;
  const out: Record<string, MemoryState> = {};
  for (const [id, m] of Object.entries(mem)) out[id] = migrateMemoryToFsrs(m);
  return out;
}

/** A `Record<string, number>` off disk, keeping only the entries that really
 * are numbers. Same tolerance the rest of the loader has: a malformed entry
 * costs its own key, never the whole snapshot. */
function numberMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    if (typeof n === "number" && Number.isFinite(n)) out[k] = n;
  }
  return out;
}

/** A persisted or imported focus track, or null. Anything that isn't a track
 * we ship reads as "no preference" rather than failing the load: a snapshot
 * written by a build with a track this one doesn't have is still a snapshot
 * full of real progress. */
export function asTrackId(v: unknown): TrackId | null {
  return typeof v === "string" && (TRACK_IDS as readonly string[]).includes(v)
    ? (v as TrackId)
    : null;
}

const OPEN_ITEM_MODES = ["intro", "practice", "review"] as const;

/** True when a hint-ladder assistance level is one of the four the app can
 * actually produce. Shared by the review-log validator further down and by
 * `asOpenItem` — both are reading the same enum off disk. */
function isAssistanceLevel(v: unknown): v is AssistanceLevel {
  return ASSISTANCE_LEVELS.includes(v as AssistanceLevel);
}

function isOpenItemRevision(v: unknown): v is OpenItem["revision"] {
  if (v === null) return true;
  if (!v || typeof v !== "object") return false;
  const r = v as Record<string, unknown>;
  const count = (k: string) => Number.isInteger(r[k]) && (r[k] as number) >= 0;
  // compared against the memory record's own counters, which load as integers
  return typeof r.conceptId === "string" && count("reps") && count("vNext");
}

function isMisconceptionHit(v: unknown): v is MisconceptionHit {
  if (!v || typeof v !== "object") return false;
  const m = v as Record<string, unknown>;
  return (
    typeof m.id === "string" &&
    typeof m.note === "string" &&
    typeof m.fix === "string" &&
    typeof m.confident === "boolean"
  );
}

/** A persisted or imported open-item record, or undefined. Validated as
 * defensively as everything else here: a malformed record loads as absent
 * rather than throwing, or, worse, resuming into a session it cannot
 * honestly reconstruct. */
export function asOpenItem(v: unknown): OpenItem | undefined {
  if (!v || typeof v !== "object") return undefined;
  const r = v as Record<string, unknown>;
  const num = (k: string) => typeof r[k] === "number" && Number.isFinite(r[k] as number);
  // the hint ladder offers the next rung where hintTier === i, and variantIdx
  // picks a variant, so a fraction or a negative breaks either outright
  const count = (k: string) => Number.isInteger(r[k]) && (r[k] as number) >= 0;
  const ok =
    typeof r.conceptId === "string" &&
    typeof r.mode === "string" &&
    (OPEN_ITEM_MODES as readonly string[]).includes(r.mode) &&
    count("variantIdx") &&
    count("hintTier") &&
    typeof r.coldAttempt === "boolean" &&
    // itemVersion() reads an absent version as 1, so nothing is ever below it
    count("itemVersion") &&
    (r.itemVersion as number) >= 1 &&
    typeof r.passed === "boolean" &&
    num("startedAt") &&
    count("attempts") &&
    (r.firstResult === "pass" || r.firstResult === "fail" || r.firstResult === null) &&
    isAssistanceLevel(r.assistAtPass) &&
    (r.prevDueAt === null || num("prevDueAt")) &&
    isOpenItemRevision(r.revision) &&
    (r.misconception === null || isMisconceptionHit(r.misconception));
  if (!ok) return undefined;
  return {
    conceptId: r.conceptId as string,
    mode: r.mode as OpenItem["mode"],
    variantIdx: r.variantIdx as number,
    hintTier: r.hintTier as number,
    coldAttempt: r.coldAttempt as boolean,
    itemVersion: r.itemVersion as number,
    passed: r.passed as boolean,
    startedAt: r.startedAt as number,
    attempts: r.attempts as number,
    firstResult: r.firstResult as OpenItem["firstResult"],
    assistAtPass: r.assistAtPass as AssistanceLevel,
    prevDueAt: r.prevDueAt as number | null,
    revision: r.revision as OpenItem["revision"],
    misconception: r.misconception as OpenItem["misconception"],
  };
}

export function load(): Snapshot | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Persisted> & { v?: number };
    const streak = s.streak || { count: 0, last: null };
    const v = s.v ?? 1;
    return {
      mem: migrateMemMap(s.mem || {}, v),
      clockOffset: s.clockOffset || 0,
      streak: v < 2 ? migrateStreakToLocalDays(streak) : streak,
      drafts: s.drafts || {},
      // v3 and earlier had no focus; they load as "no preference", which is
      // exactly the behaviour those snapshots were written under
      focusTrackId: asTrackId(s.focusTrackId),
      focusSetAt: typeof s.focusSetAt === "number" ? s.focusSetAt : undefined,
      practicedAt: numberMap(s.practicedAt),
      // absent in snapshots written before v6, which is exactly "nothing open"
      openItem: asOpenItem(s.openItem),
      openItemAt: typeof s.openItemAt === "number" ? s.openItemAt : undefined,
      savedAt: s.savedAt,
      epoch: typeof s.epoch === "string" ? s.epoch : undefined,
    };
  } catch {
    // corrupt json -> boot fresh, don't throw
    return null;
  }
}

export function save(data: Snapshot): number | null {
  const savedAt = Date.now();
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ v: SCHEMA_VERSION, ...data, savedAt }),
    );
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

/** Which of two states for the same concept came later.
 *
 * `updatedAt` is the honest answer and is checked first — it is stamped on
 * every write from v3 on, and it settles the case session 8 could not: two tabs
 * that each reviewed the same concept within one interval. Before it existed
 * the merge fell through to `reps`, which is a good proxy but keeps whichever
 * side happened to have more reviews rather than whichever happened last.
 *
 * Everything below it is the v2 ladder, still needed for records written before
 * the stamp: `reps` only ever goes up, so a higher count is strictly further
 * along; the rest are tie-breaks for the outcomes that leave reps alone.
 *
 * Note this picks a whole record rather than merging field by field. Stability
 * and difficulty from two different reviews are not independently meaningful —
 * FSRS derives each from the other — so a per-field merge would produce a state
 * neither tab ever held.
 */
function laterMem(a: MemoryState, b: MemoryState): MemoryState {
  if (a.updatedAt != null && b.updatedAt != null && a.updatedAt !== b.updatedAt) {
    return a.updatedAt > b.updatedAt ? a : b;
  }
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b;
  if (a.lapses !== b.lapses) return a.lapses > b.lapses ? a : b;
  if (a.vNext !== b.vNext) return a.vNext > b.vNext ? a : b;
  return (b.dueAt ?? -Infinity) > (a.dueAt ?? -Infinity) ? b : a;
}

/**
 * Whichever side named a focus track more recently.
 *
 * This is the same problem `updatedAt` settles for memory records and it gets
 * the same answer, for the same reason: without a stamp, "I just cleared my
 * focus" and "I never had one" are both `null`, so a merge that prefers a
 * non-null value would put a cleared choice straight back. The learner clears
 * it, this tab saves, the merge reads the old value off disk, and the control
 * appears not to work.
 *
 * An unstamped side is older than any stamped one. Nothing written before v4
 * could have set a focus at all, so there is no case where that ordering is
 * wrong. Two unstamped sides keep the local one, which is null either way.
 */
function laterFocus(
  a: Snapshot,
  b: Snapshot,
): Pick<Snapshot, "focusTrackId" | "focusSetAt"> {
  const pick = (b.focusSetAt ?? -Infinity) > (a.focusSetAt ?? -Infinity) ? b : a;
  return { focusTrackId: pick.focusTrackId, focusSetAt: pick.focusSetAt };
}

/**
 * Whichever side's open item is more recent.
 *
 * Same shape as `laterFocus` and for the same reason: the record names the
 * one challenge THIS tab currently has open, so "I just finished it" and "I
 * never opened one" are both absent, and an unstamped merge would resurrect a
 * record this tab just cleared — on a reload, that is the passing draft's
 * solution handed back on the item's next rotation, exactly the corruption
 * the whole feature exists to stop. An unstamped side is older than any
 * stamped one; nothing written before v6 could have set one at all.
 */
function laterOpenItem(
  a: Snapshot,
  b: Snapshot,
): Pick<Snapshot, "openItem" | "openItemAt"> {
  const pick = (b.openItemAt ?? -Infinity) > (a.openItemAt ?? -Infinity) ? b : a;
  return { openItem: pick.openItem, openItemAt: pick.openItemAt };
}

/** Union of two practice histories, keeping the later show per item. An item
 * shown in either tab has been shown; there is no way to un-see one. */
function laterShown(
  a: Record<string, number>,
  b: Record<string, number>,
): Record<string, number> {
  const out = { ...b };
  for (const [k, t] of Object.entries(a)) out[k] = Math.max(t, out[k] ?? 0);
  return out;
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
 * - `focusTrackId` keeps whichever side named it last, stamp and all
 * - `practicedAt` keeps the later show per item; an item shown in either tab
 *   has been shown, so the union is the honest answer
 * - `openItem` keeps whichever side set OR cleared it more recently, stamp
 *   and all — it is tab-local, so the other side's is never adopted on its
 *   own merit, only kept from being clobbered by a stale write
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
    ...laterFocus(local, incoming),
    practicedAt: laterShown(local.practicedAt, incoming.practicedAt),
    ...laterOpenItem(local, incoming),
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
    // absent in records written before the review-integrity fixes; that absence
    // is load-bearing, so an unknown value is rejected rather than coerced
    (r.provenance === undefined || r.provenance === "verified") &&
    typeof r.conceptId === "string" &&
    typeof r.variantId === "string" &&
    // absent in records written before content versioning; reads as 1
    (r.itemVersion === undefined || num("itemVersion")) &&
    // absent in records written before misconception matching, and absent on
    // any attempt no authored belief explained
    (r.misconception === undefined || typeof r.misconception === "string") &&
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
    localStorage.setItem(
      LOG_KEY,
      JSON.stringify({ v: LOG_SCHEMA_VERSION, epoch, records }),
    );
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
export function mergeLogs(
  a: readonly ReviewRecord[],
  b: readonly ReviewRecord[],
): ReviewRecord[] {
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
  // `provenance` is stamped here rather than at the call site for the same
  // reason `id` is: this is the only write path, so a record cannot reach disk
  // without it, and a future caller cannot forget. Its meaning is entirely
  // negative — records lacking it were written by a build whose grading could
  // fabricate unassisted passes. See ReviewRecord in types.ts.
  const stamped: ReviewRecord = {
    ...rec,
    id: rec.id ?? newRecordId(),
    provenance: "verified",
  };
  const disk = readLog();
  historyChanged(disk);
  written.push(stamped);
  const merged = mergeLogs(disk.records, written);
  if (merged.length <= LOG_LIMIT) return writeLog(seenEpoch, merged);
  // Over the cap. Prune and retry once — a review that happened must reach
  // disk, and losing the oldest low-value record is a better failure than
  // losing the review the learner just did.
  return writeLog(seenEpoch, pruneLog(merged).kept);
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

/**
 * Largest log we keep. At roughly 200 bytes a record this is ~4 MB, which is
 * most of a 5 MB origin quota — the snapshot and drafts need the rest.
 *
 * A learner doing 50 reviews a day reaches this in about a year, so for almost
 * everyone pruning never runs at all. It exists so that the one person who does
 * reach it gets a working app rather than a failed write.
 */
export const LOG_LIMIT = 20_000;

/**
 * Drop records to fit a limit, worst-value first.
 *
 * Pruning edits an append-only log, which is not something to do casually, so
 * the order is chosen to give up as little as possible:
 *
 * 1. **Pre-fix records go first.** They already cannot be calibrated against
 *    (see state/calibration) so their only remaining value is display, and they
 *    are by definition the oldest thing on file.
 * 2. **Then oldest-first among the rest**, but never the last `keepPerConcept`
 *    records for any concept — a concept reviewed twice a year would otherwise
 *    lose its entire history to a concept reviewed daily, and per-variant
 *    calibration needs a spread across concepts more than it needs depth in
 *    one.
 *
 * The per-concept floor is a preference, not a veto. If keeping it in full
 * would leave the log over `limit`, it gives way. The alternative is a write
 * that blows the origin quota and fails, and then the learner loses the review
 * they just did. Keeping a rare concept's history is worth a lot but it isn't
 * worth that. The floor gives way in order, protected-but-not-newest records
 * first and each concept's single newest record last, so what we lose is at
 * least the least valuable thing available.
 *
 * With 23 concepts against a 20k limit this can't happen in the app. It is
 * reachable through the exported `limit` parameter though, and an exported
 * function should do what its own docstring says it does.
 *
 * Returns the kept records in their original relative order. Nothing is
 * reordered. `ts` is still the ordering key for anything that cares.
 */
export function pruneLog(
  records: readonly ReviewRecord[],
  limit = LOG_LIMIT,
  keepPerConcept = 20,
): { kept: ReviewRecord[]; dropped: number } {
  if (records.length <= limit) return { kept: records.slice(), dropped: 0 };

  // Newest-first per concept, so the first `keepPerConcept` seen are protected
  // and the very first is the concept's most recent review.
  const byTsDesc = records
    .map((r, i) => ({ r, i }))
    .sort((a, b) => b.r.ts - a.r.ts || b.i - a.i);
  const seen = new Map<string, number>();
  /** 0 unprotected · 1 inside the floor · 2 the concept's newest review. */
  const tier = new Map<number, 0 | 1 | 2>();
  for (const { r, i } of byTsDesc) {
    const n = seen.get(r.conceptId) ?? 0;
    tier.set(i, n === 0 ? 2 : n < keepPerConcept ? 1 : 0);
    seen.set(r.conceptId, n + 1);
  }

  // Worst value FIRST, so the drop loop reads front to back. Tier has to sort
  // ahead of provenance. The floor exists to stop a rare concept losing its
  // history to a busy one, and that matters more than whether any single
  // record is unverified.
  const candidates = [...byTsDesc].sort((a, b) => {
    const at = tier.get(a.i) as number;
    const bt = tier.get(b.i) as number;
    if (at !== bt) return at - bt;
    const av = a.r.provenance === "verified" ? 1 : 0;
    const bv = b.r.provenance === "verified" ? 1 : 0;
    if (av !== bv) return av - bv;
    return a.r.ts - b.r.ts;
  });

  const drop = new Set<number>();
  let need = records.length - limit;
  for (const { i } of candidates) {
    if (need <= 0) break;
    drop.add(i);
    need--;
  }
  const kept = records.filter((_, i) => !drop.has(i));
  return { kept, dropped: drop.size };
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

export function toEnvelope(
  state: Snapshot,
  exportedAt: number,
  log: ReviewRecord[] = [],
): ExportEnvelope {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date(exportedAt).toISOString(),
    // the epoch only orders writes within one browser's storage; importing
    // the file starts a new one wherever it lands
    state: { ...state, epoch: undefined },
    log,
  };
}

function isMemoryState(v: unknown): v is MemoryState {
  if (!v || typeof v !== "object") return false;
  const m = v as Record<string, unknown>;
  const num = (k: string) => typeof m[k] === "number" && Number.isFinite(m[k] as number);
  // counters index things: a negative or fractional vNext picks no variant
  const count = (k: string) => Number.isInteger(m[k]) && (m[k] as number) >= 0;
  return (
    num("stability") &&
    num("difficulty") &&
    count("reps") &&
    count("lapses") &&
    count("vNext") &&
    (m.dueAt === null || num("dueAt")) &&
    (m.relearn === undefined || typeof m.relearn === "boolean") &&
    // both absent in v1/v2 backups, added in v3
    (m.lastReview === undefined || m.lastReview === null || num("lastReview")) &&
    (m.updatedAt === undefined || num("updatedAt"))
  );
}

export type ParseResult =
  { ok: true; state: Snapshot; log: ReviewRecord[] } | { ok: false; error: string };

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
  const version = env.schemaVersion;
  if (typeof version !== "number" || version < 1 || version > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Backup is schema version ${String(version)}; this build reads versions 1–${SCHEMA_VERSION}.`,
    };
  }
  const state = env.state;
  if (
    !state ||
    typeof state !== "object" ||
    typeof state.mem !== "object" ||
    state.mem === null
  ) {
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
      ? {
          count: rawStreak.count,
          last: typeof rawStreak.last === "number" ? rawStreak.last : null,
        }
      : { count: 0, last: null };
  if (version === 1) streak = migrateStreakToLocalDays(streak);
  return {
    ok: true,
    state: {
      mem: migrateMemMap(state.mem, version),
      clockOffset: typeof state.clockOffset === "number" ? state.clockOffset : 0,
      streak,
      drafts,
      focusTrackId: asTrackId(state.focusTrackId),
      focusSetAt: typeof state.focusSetAt === "number" ? state.focusSetAt : undefined,
      practicedAt: numberMap(state.practicedAt),
      savedAt: typeof state.savedAt === "number" ? state.savedAt : undefined,
    },
    log: Array.isArray(env.log) ? env.log.filter(isReviewRecord) : [],
  };
}
