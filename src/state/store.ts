import { useSyncExternalStore } from "react";
import {
  SYLLABUS_ORDER,
  TRACKS,
  draftKey,
  draftKeyAt,
  itemVersion,
} from "../content/concepts";
import { norm } from "../content/parse";
import {
  isEditorItem,
  type AssistanceLevel,
  type CodeDiagnostic,
  type Concept,
  type Item,
  type MemoryState,
  type ReviewRecord,
  type RuntimeId,
  type Streak,
  type TestResult,
  type TrackId,
} from "../types";
import {
  HOME,
  PRIVACY,
  TOPICS,
  backRouteFor,
  conceptRoute,
  parsePath,
  pathFor,
  type Route,
} from "../router/routes";
import { applyHead } from "../lib/head";
import {
  DAY,
  applyIntro,
  applyLapse,
  assistanceOf,
  classifyReview,
  dueDayMissed,
  dueList,
  localDayNumber,
  memOf,
  missedOutcome,
  nextStreak,
  practiceOutcome,
  resolveReview,
  statusOf,
  type Outcome,
} from "../engine/scheduler";
import { Easy, Good } from "../engine/fsrs";
import { tierOf, type StabilityTier } from "../engine/tiers";
import {
  matchMisconception,
  misconceptionCount,
  type MisconceptionHit,
} from "../engine/misconceptions";
import { unmetPrerequisites } from "../engine/prereqs";
import {
  applyBound,
  planSession,
  recommendedNext,
  type BoundedSession,
  type DailySession,
  type SessionBound,
} from "../engine/session";
import { Sandbox } from "../sandbox/runner";
import {
  RUNTIME_BUDGET_MS,
  WorkerJsAdapter,
  snippetRuntime,
  type Payload,
  type RunResult,
  type RunSpec,
  type RuntimeAdapter,
} from "../sandbox/runtime";
import type { FrameworkId } from "../sandbox/fw/protocol";
import { track as trackEvent } from "../lib/analytics";
import * as persistence from "./persistence";

export type View =
  "home" | "track" | "topics" | "lesson" | "challenge" | "privacy" | "notFound";
export type Mode = "intro" | "practice" | "review";

/** Where a committed result continues to. See Store.continueTarget. */
export type ContinueTarget =
  | { kind: "review"; due: number }
  | { kind: "new"; concept: Concept }
  | { kind: "bounded-done"; remaining: number }
  /** A "test what I know" walk is active and this cold pass was not its last
   * eligible concept — the next one to chain into. See Store.startTestWalk. */
  | { kind: "cold-next"; concept: Concept }
  /** The walk's last eligible concept just passed cold. `tested` and `clean`
   * are the walk's own running tallies (`clean` counts unhinted
   * first-attempt passes), not the frozen starting count — every concept the
   * walk actually served has, by construction, passed. */
  | { kind: "walk-done"; trackId: TrackId; tested: number; clean: number }
  | { kind: "done" };

export interface AppState {
  ready: boolean;
  view: View;
  conceptId: string | null;
  /** which track the track view shows; null everywhere else */
  trackId: TrackId | null;
  /** The track new instruction is drawn from first, or null for no preference.
   * Persisted (schema v4). Reviews are unaffected — they stay cross-track. */
  focusTrackId: TrackId | null;
  mode: Mode;
  variantIdx: number;
  /** The catch-up chooser's pick (D12) — 5, 10, or null for "All due", which
   * is also the untouched default. Per-session UI state only: never
   * persisted, and it plays no part in the schema. */
  sessionBound: SessionBound;
  hintTier: number;
  running: boolean;
  results: TestResult[] | null;
  /** Compiler diagnostics from the last graded run of the active item, for the
   * editor's inline markers. Empty under runtimes that don't compile. */
  diagnostics: CodeDiagnostic[];
  fatal: string | null;
  timedOut: boolean;
  passed: boolean;
  /** A compare item has been checked against a real selection, pass or fail —
   * unlike `passed`, this stays true on a wrong pick. It gates the debrief
   * and the option lock on a miss; an empty submit never sets it, so "nothing
   * picked yet" and "checked and wrong" stay distinguishable. Reset wherever
   * `passed` resets, for a fresh attempt. */
  graded: boolean;
  outcome: Outcome | null;
  exampleOut: { text: string; color: string }[] | null;
  exampleRunning: boolean;
  mapOpen: boolean;
  helpOpen: boolean;
  wipeArmed: boolean;
  sandboxOk: boolean;
  /** prototype time-travel + wipe tooling; only mounted with ?demo=1 */
  demoTools: boolean;
  settingsOpen: boolean;
  /** epoch ms of the last localStorage write, for the "saved locally" line */
  savedAt: number | null;
  /** first click arms, second confirms — no one-click wipe */
  resetArmed: boolean;
  importError: string | null;
  importNotice: string | null;
  /** shown inline after the first challenge is completed, never on load */
  emailPromptOpen: boolean;
  emailPromptDone: boolean;
  mem: Record<string, MemoryState>;
  clockOffset: number;
  streak: Streak;
  storage: "memory" | "local";
  /** a save failed after a good probe (quota/private mode) — the UI warns */
  storageError: boolean;
  lastGain: { id: string; text: string } | null;
  sessionDone: boolean;
  // bumped to force the editor to re-seed its document (reset-to-stub)
  editorEpoch: number;
  /**
   * Cold diagnostics (docs/cold-diagnostics.md). Both are per-visit, not
   * persisted: they describe what is on screen right now, and coming back to
   * an unstarted concept tomorrow is a fresh first contact.
   *
   * `refreshChosen` is the concept whose lesson body the learner asked to
   * read. Until they ask, an unstarted concept shows the choice and nothing
   * else — showing the lesson and then measuring recall measures the reading.
   * `coldAttempt` says the challenge on screen was entered without it.
   */
  refreshChosen: string | null;
  coldAttempt: boolean;
  /**
   * The belief the first graded miss pointed at, if the content could name one
   * (engine/misconceptions). Per item, cleared with everything else on entry.
   */
  misconception: MisconceptionHit | null;
}

const EMAIL_PROMPT_KEY = "coderetain-email-prompt";

/** Prototype clock + wipe tooling stays out of the shipped UI unless asked for. */
function readDemoFlag(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("demo") === "1";
  } catch {
    return false;
  }
}

function readEmailDone(): boolean {
  try {
    return localStorage.getItem(EMAIL_PROMPT_KEY) != null;
  } catch {
    return false;
  }
}

function markEmailDone(how: "submitted" | "dismissed"): void {
  try {
    localStorage.setItem(EMAIL_PROMPT_KEY, how);
  } catch {
    /* private mode: the prompt may reappear next session */
  }
}

const initial = (): AppState => {
  const base: AppState = {
    ready: false,
    view: "home",
    conceptId: null,
    trackId: null,
    focusTrackId: null,
    mode: "intro",
    variantIdx: 0,
    sessionBound: null,
    hintTier: 0,
    running: false,
    results: null,
    diagnostics: [],
    fatal: null,
    timedOut: false,
    passed: false,
    graded: false,
    outcome: null,
    exampleOut: null,
    exampleRunning: false,
    mapOpen: false,
    helpOpen: false,
    wipeArmed: false,
    sandboxOk: true,
    demoTools: false,
    settingsOpen: false,
    savedAt: null,
    resetArmed: false,
    importError: null,
    importNotice: null,
    emailPromptOpen: false,
    emailPromptDone: false,
    mem: {},
    clockOffset: 0,
    streak: { count: 0, last: null },
    storage: "memory",
    storageError: false,
    lastGain: null,
    sessionDone: false,
    editorEpoch: 0,
    refreshChosen: null,
    coldAttempt: false,
    misconception: null,
  };
  return base;
};

/** ~1s: short enough that a closing tab loses almost nothing, long enough
 * that typing doesn't hammer localStorage. */
const DRAFT_SAVE_DELAY = 1000;

const round2 = (n: number) => Math.round(n * 100) / 100;

// how overdue a review ran, in coarse buckets — negative/early counts as on time
const delayBucket = (days: number) =>
  days < 0.5
    ? "on_time"
    : days < 1.5
      ? "1d"
      : days < 3.5
        ? "2_3d"
        : days < 7.5
          ? "4_7d"
          : "8d_plus";

/** Per-item-session measurements. The scheduler grades the FIRST attempt;
 * everything else here feeds the review log and analytics buckets. */
interface ItemSession {
  startedAt: number;
  attempts: number;
  firstResult: "pass" | "fail" | null;
  /** hint-ladder state when the passing run was graded (post-pass curiosity
   * reveals don't count against the learner) */
  assistAtPass: AssistanceLevel;
  /** the due date this review was measured against, captured on entry */
  prevDueAt: number | null;
  /**
   * The concept revision this session is grading, captured on entry.
   *
   * `reps` and `vNext` both advance exactly once per graded review, so together
   * they name a revision that can legitimately be graded once. Another tab
   * holding the same item open and grading it first moves them; this session is
   * then measuring a revision that no longer exists, and committing would write
   * a second log line for one act of recall. See `revisionSuperseded`.
   */
  revision: { conceptId: string; reps: number; vNext: number } | null;
  /** The belief the FIRST graded attempt matched. Frozen with firstResult, for
   * the same reason: it is a diagnosis of the recall, not of the iteration. */
  misconception: MisconceptionHit | null;
}

const emptySession = (): ItemSession => ({
  startedAt: 0,
  attempts: 0,
  firstResult: null,
  assistAtPass: "none",
  prevDueAt: null,
  revision: null,
  misconception: null,
});

const sessionFromRecord = ({
  startedAt,
  attempts,
  firstResult,
  assistAtPass,
  prevDueAt,
  revision,
  misconception,
}: persistence.OpenItem): ItemSession => ({
  startedAt,
  attempts,
  firstResult,
  assistAtPass,
  prevDueAt,
  revision,
  misconception,
});

/**
 * Which item a grading request was issued for, frozen before the first await.
 *
 * Grading is asynchronous and navigation is not, so a submission can outlive
 * the item that made it: leave a challenge mid-run and the reply arrives with
 * nothing to belong to. Applied blindly it would land on whatever is on
 * screen now — writing memory, streak, results and a review-log line for an
 * item the learner never answered. Every path that resumes after an await
 * re-checks this against the live state and drops the result if it moved.
 */
interface RunContext {
  runId: number;
  conceptId: string;
  itemKey: string;
  mode: Mode;
  variantIdx: number;
}

/** What the store needs from the sandbox — injectable so store tests can run
 * full challenge flows without a real Worker. */
type SandboxLike = Pick<Sandbox, "run" | "probe">;

/**
 * Everything a practice run can serve: the lesson's own challenge and every
 * review variant, in that order.
 *
 * `variantIdx` indexes into this in practice mode and into `variants` in
 * review mode. The offset is deliberate — review rotation is scheduler state
 * (`vNext`) and must keep meaning the same thing it always has — so the two
 * modes read their item through `itemAt` rather than duplicating the rule.
 */
const practicePool = (c: Concept): Item[] => [c.intro, ...c.variants];

// Intro reads the pool too, and almost always lands on index 0 — the lesson's
// own challenge, which is what someone who just read it came for. The
// exception is a cold attempt that failed: that item has been seen, its
// solution shape has been read, and serving it again after the refresher would
// measure the reading. `startChallenge` picks the index; this only has to stop
// pinning it to the intro.
const itemAt = (c: Concept, mode: Mode, vIdx: number): Item | undefined =>
  mode === "review" ? c.variants[vIdx] : (practicePool(c)[vIdx] ?? c.intro);

/** How the typescript runtime reaches the JS sandbox for the execution half:
 * the emitted code, and the signal that withdraws it. The 2s budget is the
 * sandbox's own default — the compile has its own, longer one. */
type TsJsRunner = (payload: Payload, signal?: AbortSignal) => Promise<RunResult>;

/** Default 'typescript' runtime factory: dynamic import, so the compiler is a
 * separate chunk that never rides in the initial bundle — it is fetched the
 * first time a typescript-runtime item is graded (or prefetched on entry). */
const loadTsRuntime = async (runJs: TsJsRunner): Promise<RuntimeAdapter> => {
  const m = await import("../sandbox/ts/adapter");
  return m.makeBrowserTsRuntime(runJs);
};

/** Default 'react'/'vue' runtime factory. Same lazy-chunk argument as the
 * compiler: React and Vue ride in the framework worker, which is fetched the
 * first time a framework item is graded (or prefetched on entry). */
const loadFrameworkRuntime = async (id: FrameworkId): Promise<RuntimeAdapter> => {
  const m = await import("../sandbox/fw/adapter");
  return m.makeBrowserFrameworkRuntime(id);
};

/** Default 'dom' runtime factory. The harness page and its a11y vocabulary
 * ride in their own chunk behind the same dynamic-import seam. */
const loadDomRuntime = async (): Promise<RuntimeAdapter> => {
  const m = await import("../sandbox/dom/adapter");
  return m.makeBrowserDomRuntime();
};

export class Store {
  state = initial();
  /** Course order, not authoring order. `recommendedNext` uses array position
   * as its curriculum tiebreak, so this is the array that decides what a
   * learner is taught next — see SYLLABUS_ORDER in content/concepts. */
  concepts: Concept[] = SYLLABUS_ORDER;
  private listeners = new Set<() => void>();
  private sandbox: SandboxLike | null = null;
  // drafts are held outside reactive state so keystrokes don't re-render the app;
  // the editor pushes the live buffer here, the same way the prototype read the
  // CM doc at run time.
  private drafts: Record<string, string> = {};
  /** When focus was last set or cleared here. Out of AppState because no view
   * renders it — it exists only so a cross-tab merge can tell a deliberate
   * clear from never having chosen. See laterFocus in ./persistence. */
  private focusSetAt: number | undefined;
  /** Item key -> when a practice run last showed it. Out of AppState for the
   * same reason drafts are: nothing renders it, and writing it must not
   * re-render the app. */
  private practicedAt: Record<string, number> = {};
  /** Whether THIS tab currently has a challenge open that has neither been
   * committed nor left — the flag `snapshot()` reads to decide whether to
   * derive an OpenItem record at all. Can't be read off `this.state.view`
   * alone: on boot the URL decides the first view (see routes.ts), so right
   * after a reload this is false even while a real record still sits on
   * disk waiting to be resumed. Out of AppState for the same reason
   * focusSetAt is — nothing renders it directly. */
  private hasOpenItem = false;
  /** When `hasOpenItem` was last set or cleared. See laterOpenItem in
   * ./persistence — absent means this tab has neither opened nor cleared an
   * item since boot, which a cross-tab merge must not read as "cleared". */
  private openItemAt: number | undefined;
  /** The snapshot epoch this tab's state descends from; see Persisted.epoch. */
  private snapshotEpoch: string | undefined;
  private adoptionQueued = false;
  private rerunQueued = false;
  /** monotonic id per grading request; only the newest one may write */
  private runSeq = 0;
  private activeRun: RunContext | null = null;
  private runAbort: AbortController | null = null;
  /** the lesson example's own run identity, bumped by every navigation the
   * way runSeq is by every graded run */
  private exampleSeq = 0;
  private exampleAbort: AbortController | null = null;
  private gainTimer: ReturnType<typeof setTimeout> | undefined;
  private wipeTimer: ReturnType<typeof setTimeout> | undefined;
  private resetTimer: ReturnType<typeof setTimeout> | undefined;
  private draftTimer: ReturnType<typeof setTimeout> | undefined;
  private session: ItemSession = emptySession();
  /**
   * The active catch-up walk's cap, frozen at the click that started it.
   *
   * Set once, in `beginBoundedWalk`, from whatever the chooser said at that
   * moment — never re-derived mid-walk, so continuing into the next review
   * (still the plain `startReviews`) can't quietly renegotiate what "done"
   * means. Null for an unbounded session, which is every session before this
   * feature existed and every one where the chooser never rendered.
   */
  private boundedWalk: { reviewsLeft: number; reviewsOnly: boolean } | null = null;
  /**
   * The active "test what I know" walk's frozen scope, set by `startTestWalk`
   * — the same idiom as `boundedWalk` above, one track instead of one review
   * queue.
   *
   * `total` is frozen at the click that started the walk: how many concepts
   * in the track were unstarted and unlocked right then. The walk itself
   * never reads it back to decide what to serve next — `nextColdTarget`
   * recomputes from `mem` after every step, so a concept that unlocks
   * mid-walk (passing one often clears another's prerequisite) still gets
   * served — `total` exists only for the "N of M" progress indicator, which
   * is why `completed` can run past it. `clean` is the subset of `completed`
   * passed without a hint, for the walk-done summary. Not in AppState: a
   * reload mid-walk drops the chain the same way it drops the OpenItem
   * record's context, and re-clicking "Test what I know" resumes cleanly
   * anyway, because the driver skips every concept already introduced.
   */
  private coldWalk: {
    trackId: TrackId;
    total: number;
    completed: number;
    clean: number;
    /** the concept `completed` last counted, so the indicator can tell the
     * result of a pass it already counted from the next concept's challenge */
    lastCounted: string | null;
  } | null = null;
  /** review records buffered when localStorage is blocked, so exports still
   * carry the session's history */
  private volatileLog: ReviewRecord[] = [];
  /** dismissed the storage warning: stay quiet until a save succeeds again */
  private storageWarnMuted = false;
  /**
   * Last `dueDayMissed` result, so the header isn't re-scanning the streak's
   * gap on every render — only when the inputs that could change it do.
   *
   * Keyed on the memory map's identity rather than on the review log, because
   * reading the log means parsing it off disk (`reviewLog` re-reads every
   * call, deliberately) and the header is mounted on every page. Nothing
   * appends a review without also writing memory — `logReview` is followed by
   * `commitMem` on both paths that call it, an import replaces both, and
   * another tab's review arrives as a merge — so a new `mem` reference is a
   * sound proxy for "the log may have moved", and a cheap one.
   */
  private streakMissCache: {
    mem: Record<string, MemoryState>;
    last: number;
    today: number;
    result: boolean;
  } | null = null;
  /** The index page the current view was navigated in from. Deliberately not
   * persisted and not in the URL: a refresh or a shared link genuinely has no
   * origin, and pretending otherwise is how a back control lies. */
  private origin: Route | null = null;
  /** grading adapters, keyed by lifecycle: worker-js wraps the sandbox; the
   * typescript and framework ones are promises because their chunks load on
   * demand */
  private workerRuntime: RuntimeAdapter | null = null;
  private tsRuntime: Promise<RuntimeAdapter> | null = null;
  private fwRuntimes = new Map<FrameworkId, Promise<RuntimeAdapter>>();
  private domRuntime: Promise<RuntimeAdapter> | null = null;

  constructor(
    private makeSandbox: () => SandboxLike = () => new Sandbox(),
    private makeTsRuntime: (runJs: TsJsRunner) => Promise<RuntimeAdapter> = loadTsRuntime,
    private makeFrameworkRuntime: (
      id: FrameworkId,
    ) => Promise<RuntimeAdapter> = loadFrameworkRuntime,
    private makeDomRuntime: () => Promise<RuntimeAdapter> = loadDomRuntime,
  ) {}

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  getSnapshot = () => this.state;

  private emit() {
    for (const l of this.listeners) l();
  }
  /** `"replace"` saves this tab's state as the whole truth instead of
   * folding it over disk — only for an import, which means exactly that. */
  private set(patch: Partial<AppState>, persist: boolean | "replace" = true) {
    this.state = { ...this.state, ...patch };
    if (persist) this.persist(persist === "replace");
    this.emit();
  }
  private snapshot(): persistence.Snapshot {
    return {
      mem: this.state.mem,
      clockOffset: this.state.clockOffset,
      streak: this.state.streak,
      drafts: this.drafts,
      focusTrackId: this.state.focusTrackId,
      focusSetAt: this.focusSetAt,
      practicedAt: this.practicedAt,
      openItem: this.openItemRecord(),
      openItemAt: this.openItemAt,
      epoch: this.snapshotEpoch,
    };
  }
  /** The persistable half of the item this tab has open, or undefined. Derived
   * fresh from live state and session on every save — the same way mem,
   * streak and drafts are — so it can never go stale between the specific
   * moments (enterItem, a graded run, a hint reveal) that call persist(). */
  private openItemRecord(): persistence.OpenItem | undefined {
    if (!this.hasOpenItem) return undefined;
    const s = this.state;
    const it = this.item();
    if (!s.conceptId || !it) return undefined;
    const ses = this.session;
    return {
      conceptId: s.conceptId,
      mode: s.mode,
      variantIdx: s.variantIdx,
      hintTier: s.hintTier,
      coldAttempt: s.coldAttempt,
      itemVersion: itemVersion(it),
      passed: s.passed,
      startedAt: ses.startedAt,
      attempts: ses.attempts,
      firstResult: ses.firstResult,
      assistAtPass: ses.assistAtPass,
      prevDueAt: ses.prevDueAt,
      revision: ses.revision,
      misconception: ses.misconception,
    };
  }
  /** Mark this tab's currently-open item as worth persisting — called on
   * every entry, whether the session it opens is fresh or restored. */
  private markItemOpen() {
    this.hasOpenItem = true;
    this.openItemAt = Date.now();
  }
  /**
   * Stop offering this tab's open item back on a later visit. Called on every
   * commit path, on leaving an item that was genuinely open, and wherever a
   * record read back off disk turns out not to be worth resuming.
   *
   * Always stamps, even when nothing was open here this boot: the resume
   * affordance's dismiss goes through this too, and it has to be able to
   * clear a record this tab never itself opened.
   */
  private clearOpenItem() {
    this.hasOpenItem = false;
    this.openItemAt = Date.now();
  }
  /**
   * This tab's state folded over whatever is on disk right now.
   *
   * Session 8 made the snapshot mergeable and reconciled it on the `storage`
   * event and on foreground. Both of those are notifications, and
   * notifications get missed. A frozen tab will miss one. So will a bfcache
   * restore, or two writes landing closer together than the event loop. Every
   * save in between still went out wholesale until now, so the merge was a
   * repair rather than a guarantee.
   *
   * Merging at the point of writing makes it a guarantee. A save can't move
   * progress backwards any more, even if this tab never hears about the other
   * one. It also makes disk reliable enough to read as the revision token in
   * `revisionSuperseded`, which is how I found this. The intro guard couldn't
   * see the other tab's review because our own save had already flattened it.
   *
   * Only `mem` and `streak` come from the merge. Drafts stay as this tab's own
   * map on purpose. `mergeSnapshots` unions draft keys and a union can't say
   * "this one was deleted", so folding disk back in on every save brings back
   * exactly the drafts the review-integrity fix clears when an item is
   * completed. The finished answer lands back in the buffer and gets handed
   * over again on the next rotation, which is the bug session 7 existed to fix.
   * Another tab's drafts still arrive through `reconcile`, which is the path
   * that has the context to adopt them.
   */
  private mergedSnapshot(): persistence.Snapshot | null {
    const mine = this.snapshot();
    const onDisk = persistence.load();
    if (!onDisk) return mine;
    if (this.replacedSince(onDisk)) {
      if (this.state.savedAt !== null) {
        // An import landed in another tab and this one never heard. Anything
        // written now would merge pre-import progress back under the backup,
        // so nothing is: the tab adopts disk once the action that is saving
        // has finished, and its next save goes out as part of the restore.
        this.queueAdoption();
        return null;
      }
      this.snapshotEpoch = onDisk.epoch;
    }
    const merged = persistence.mergeSnapshots(mine, onDisk);
    // Disk's epoch, not this tab's: they differ only when disk has none, after
    // another tab's reset, and stamping ours onto that would read to the
    // resetting tab as an import to adopt.
    return { ...merged, drafts: mine.drafts, epoch: onDisk.epoch };
  }

  /** Disk was replaced wholesale since this tab last read it. */
  private replacedSince(disk: persistence.Snapshot): boolean {
    return disk.epoch !== undefined && disk.epoch !== this.snapshotEpoch;
  }

  private queueAdoption() {
    if (this.adoptionQueued) return;
    this.adoptionQueued = true;
    queueMicrotask(() => {
      this.adoptionQueued = false;
      this.reconcile();
    });
  }

  private persist(replace = false) {
    if (this.state.storage !== "local") return;
    // a full save supersedes any debounced draft save still pending
    clearTimeout(this.draftTimer);
    this.draftTimer = undefined;
    const data = replace ? this.snapshot() : this.mergedSnapshot();
    if (!data) return;
    const savedAt = persistence.save(data);
    // set() emits right after this, so folding savedAt in here is enough to
    // keep the footer's timestamp live without a second render.
    if (savedAt !== null) {
      this.state = { ...this.state, savedAt };
      this.saveSucceeded();
    } else {
      this.saveFailed();
    }
  }

  // A save failed after a good probe — quota filled up or access got revoked
  // mid-session. These write state directly rather than through set(): set()
  // persists, and a failing save must never recurse back into itself.
  private saveFailed() {
    if (this.storageWarnMuted || this.state.storageError) return;
    this.state = { ...this.state, storageError: true };
    this.emit();
  }
  private saveSucceeded() {
    this.storageWarnMuted = false;
    if (!this.state.storageError) return;
    this.state = { ...this.state, storageError: false };
    this.emit();
  }

  dismissStorageError = () => {
    this.storageWarnMuted = true;
    this.set({ storageError: false }, false);
  };

  /**
   * Another tab wrote to storage. `storage` fires only in the tabs that did
   * not do the writing, which makes it the one honest signal that this tab's
   * in-memory state has fallen behind. That matters because the snapshot is
   * saved wholesale: a tab left open since before a review session will, on
   * its next keystroke, write its boot-time state over everything the other
   * tab earned. Folding the other tab's work in here is what stops that.
   *
   * Nothing is written back. The merged state reaches disk on this tab's next
   * real action, and a handler that saved would bounce an event straight back
   * at the tab that started it.
   *
   * The view is left alone. Whatever challenge is open here belongs to this
   * tab; only the progress underneath it is reconciled.
   *
   * Takes the key rather than the event: the event's `newValue` is a snapshot
   * of the moment it was queued, and by the time this runs a third write may
   * have landed. Storage is read back instead, so the merge always folds in
   * what is actually on disk.
   */
  applyExternalWrite = (key: string | null) => {
    if (this.state.storage !== "local") return;
    if (key === persistence.LOG_KEY) {
      // the log is append-only and merges cleanly, so this only ever restores
      // records the other tab's write was too old to know about
      persistence.repairLog();
      return;
    }
    // a null key is localStorage.clear(); anything else is not ours
    if (key !== null && key !== persistence.STORAGE_KEY) return;
    this.reconcile();
  };

  /**
   * Fold what is on disk right now into this tab's state.
   *
   * Also runs when the tab comes back to the foreground, because a `storage`
   * event is delivered once and never replayed: a tab frozen or restored from
   * the back/forward cache misses every write that happened while it was away
   * and would wake up holding state old enough to undo them.
   */
  reconcile = () => {
    if (this.state.storage !== "local") return;
    const incoming = persistence.load();
    if (!incoming) {
      // Nothing on disk. If this tab has never saved there is simply nothing
      // to adopt; if it has, the snapshot was deleted — a reset in another
      // tab, which is adopted in memory only, or the next save here would put
      // the wiped progress straight back.
      if (this.state.savedAt !== null) this.resetInMemory();
      return;
    }
    if (this.replacedSince(incoming)) {
      // an import in another tab: adopted whole, the way a reset is, since
      // merging would keep everything here that is further along than the
      // backup. A tab with nothing saved has nothing to lose and just joins.
      if (this.state.savedAt !== null) return this.adoptReplacement(incoming);
      this.snapshotEpoch = incoming.epoch;
    }
    const merged = persistence.mergeSnapshots(this.snapshot(), incoming);
    this.drafts = merged.drafts;
    this.focusSetAt = merged.focusSetAt;
    this.practicedAt = merged.practicedAt;
    this.state = {
      ...this.state,
      mem: merged.mem,
      streak: merged.streak,
      focusTrackId: merged.focusTrackId,
      savedAt: merged.savedAt ?? this.state.savedAt,
    };
    this.emit();
  };

  private inited = false;
  init() {
    if (this.inited) return; // StrictMode double-invokes effects in dev
    this.inited = true;
    this.state = {
      ...this.state,
      demoTools: readDemoFlag(),
      emailPromptDone: readEmailDone(),
    };
    if (persistence.probe()) {
      const loaded = persistence.load();
      this.state = { ...this.state, storage: "local" };
      if (loaded) {
        this.snapshotEpoch = loaded.epoch;
        this.drafts = loaded.drafts;
        this.focusSetAt = loaded.focusSetAt;
        this.practicedAt = loaded.practicedAt;
        this.state = {
          ...this.state,
          mem: loaded.mem,
          // The demo clock is prototype tooling. Without ?demo=1 there's no way
          // to change or see the offset, so a stale one from an earlier demo
          // session would silently skew every due date. Start at real time.
          clockOffset: this.state.demoTools ? loaded.clockOffset : 0,
          streak: loaded.streak,
          focusTrackId: loaded.focusTrackId,
          savedAt: loaded.savedAt ?? null,
        };
      }
    }
    // the URL decides the first view, so a refreshed or shared link lands on
    // the page it names instead of home
    if (typeof window !== "undefined") {
      const route = parsePath(window.location.pathname);
      const canonical = pathFor(route);
      if (route.kind !== "notFound" && canonical !== window.location.pathname) {
        // alias or sloppy spelling (/js, trailing slash, case): fix the bar
        // without adding a history entry. A 404 keeps its path visible.
        try {
          window.history.replaceState({}, "", canonical + window.location.search);
        } catch {
          /* history quota — the odd spelling still renders the right view */
        }
      }
      applyHead(route);
      this.state = { ...this.state, ...this.routePatch(route) };
      window.addEventListener("popstate", this.onPopState);
    }
    // last chance to save before a closing/backgrounded tab is frozen — this is
    // what keeps a debounced draft from dying with the tab
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (e) => this.applyExternalWrite(e.key));
      window.addEventListener("pagehide", this.flushPendingSaves);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
          this.flushPendingSaves();
        } else {
          this.reconcile();
          persistence.repairLog();
        }
      });
    }
    this.sandbox = this.makeSandbox();
    this.set({ ready: true }, false);
    void this.sandbox.probe().then((ok) => {
      if (!ok) this.set({ sandboxOk: false }, false);
    });
  }

  now = () => Date.now() + this.state.clockOffset;
  concept = (): Concept | undefined =>
    this.concepts.find((c) => c.id === this.state.conceptId);
  item = (): Item | undefined => {
    const c = this.concept();
    return c ? itemAt(c, this.state.mode, this.state.variantIdx) : undefined;
  };
  dueList = () => dueList(this.concepts, this.state.mem, this.now());
  /** The streak day count to show, or 0 if a due day has passed uncompleted
   * since it was last recorded — the same check `commitMem` uses to decide
   * whether to reset it, so the display never disagrees with the schedule. */
  streakDays = (): number => {
    const last = this.state.streak.last;
    if (last === null) return 0;
    return this.streakMissed(last, localDayNumber(this.now()))
      ? 0
      : this.state.streak.count;
  };
  private streakMissed(last: number, today: number): boolean {
    const mem = this.state.mem;
    const c = this.streakMissCache;
    if (c && c.mem === mem && c.last === last && c.today === today) return c.result;
    const result = dueDayMissed(mem, this.reviewLog(), last, today);
    this.streakMissCache = { mem, last, today, result };
    return result;
  }
  sessionPlan = (): DailySession =>
    planSession(this.concepts, this.state.mem, this.now(), this.state.focusTrackId);
  /** The plan as the chooser's current pick would actually walk it. Built
   * from sessionPlan rather than a fresh dueList for the same reason
   * sessionPlan itself is: the card and the button have to agree. */
  boundedSession = (): BoundedSession =>
    applyBound(this.sessionPlan(), this.state.sessionBound);
  setSessionBound = (bound: SessionBound) => this.set({ sessionBound: bound }, false);
  recommendedNext = (): Concept | null =>
    recommendedNext(this.concepts, this.state.mem, this.state.focusTrackId);
  /** `recommendedNext`, scoped to one track's own concepts — what the home
   * page's track cards continue into once nothing in the track is due. Focus
   * cannot change the answer here (every candidate already shares the same
   * track), so it isn't threaded through. */
  trackRecommendedNext = (trackId: TrackId): Concept | null =>
    recommendedNext(
      this.concepts.filter((c) => c.track === trackId),
      this.state.mem,
    );
  unmetPrerequisites = (c: Concept): Concept[] =>
    unmetPrerequisites(this.concepts, c, this.state.mem);

  /**
   * The next concept a "test what I know" walk should serve: the reps===0
   * variant of `recommendedNext`, scoped to one track. First match in
   * syllabus order wins — same tiebreak, same unlock predicate
   * (`unmetPrerequisites`) — but ranked by nothing else, since every
   * candidate already shares the walk's one track. Null once the track has
   * no unstarted concept left that a completed prerequisite doesn't still
   * gate.
   */
  nextColdTarget = (trackId: TrackId): Concept | null =>
    this.concepts.find(
      (c) =>
        c.track === trackId &&
        memOf(this.state.mem, c.id).reps === 0 &&
        this.unmetPrerequisites(c).length === 0,
    ) ?? null;

  /**
   * How far one section of a track has been taken.
   *
   * Same two measures the skill map reports over the whole curriculum, and
   * deliberately the same words: introduced means it has been completed at
   * least once, durable is the scheduler's own status. A section header that
   * counted differently from the map would be two answers to one question.
   *
   * Returns zeroes for a section index that does not exist rather than
   * throwing — a caller iterating `t.sections` cannot produce one, and a
   * caller that does has a bug worth seeing on screen instead of a blank page.
   */
  sectionProgress = (
    trackId: TrackId,
    sectionIndex: number,
  ): { introduced: number; durable: number; total: number } => {
    const section = TRACKS.find((t) => t.id === trackId)?.sections[sectionIndex];
    if (!section) return { introduced: 0, durable: 0, total: 0 };
    const ids = section.conceptIds;
    return {
      introduced: ids.filter((id) => (this.state.mem[id]?.reps ?? 0) > 0).length,
      durable: ids.filter((id) => this.statusOf(this.state.mem[id]) === "durable").length,
      total: ids.length,
    };
  };

  /**
   * How far a whole track has been taken. Same two measures as
   * `sectionProgress`, over every concept in the track instead of one
   * section, plus how many of them are due right now — the count the
   * home page's track cards read. Reviews are still never filtered by
   * track (see the focus-button comment on the track page); this is a
   * read of the schedule, not a queue of its own.
   */
  trackProgress = (
    trackId: TrackId,
  ): { introduced: number; durable: number; total: number; due: number } => {
    const ids = this.concepts.filter((c) => c.track === trackId).map((c) => c.id);
    const due = this.dueList().filter((c) => c.track === trackId).length;
    return {
      introduced: ids.filter((id) => (this.state.mem[id]?.reps ?? 0) > 0).length,
      durable: ids.filter((id) => this.statusOf(this.state.mem[id]) === "durable").length,
      total: ids.length,
      due,
    };
  };

  // ---- editor buffer plumbing ----
  /** The key the active revision's draft lives under. Components hand this to
   * setDraft so a rewritten item (version bump) writes beside the old draft,
   * never over it. */
  draftKeyOf = (it: Item): string => draftKey(it);
  draftFor(it: Item): string {
    const d = this.drafts[draftKey(it)];
    if (d != null) return d;
    return isEditorItem(it) ? it.stub : "";
  }
  /** A draft written against an EARLIER revision of this item, when no draft
   * exists for the current one. It is never auto-loaded — the challenge was
   * rewritten under it — but it stays recoverable text until the learner
   * saves something new or resets progress. */
  staleDraftFor(it: Item): string | null {
    if (this.drafts[draftKey(it)] != null) return null;
    for (let v = itemVersion(it) - 1; v >= 1; v--) {
      const d = this.drafts[draftKeyAt(it.key, v)];
      if (d != null) return d;
    }
    return null;
  }
  setDraft(key: string, code: string) {
    this.drafts[key] = code; // silent: no re-render
    // debounced write so closing the tab can't lose more than ~1s of typing —
    // before this, drafts only hit disk when some other action persisted
    if (this.state.storage !== "local") return;
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(this.flushPendingSaves, DRAFT_SAVE_DELAY);
  }

  /** Write any pending debounced save right now (pagehide / tab hidden). */
  flushPendingSaves = () => {
    if (this.draftTimer === undefined) return;
    clearTimeout(this.draftTimer);
    this.draftTimer = undefined;
    this.persist();
  };

  resetCode = () => {
    const it = this.item();
    if (!it || it.kind === "predict") return;
    delete this.drafts[draftKey(it)];
    this.set({
      results: null,
      diagnostics: [],
      passed: false,
      graded: false,
      timedOut: false,
      editorEpoch: this.state.editorEpoch + 1,
    });
  };

  // ---- navigation ----
  // Internal navigation is History-API routing: write the URL, then the state.
  // Back/forward land in onPopState and replay the same routePatch, so a
  // refreshed, shared, or history-walked URL always renders the view it names.

  /** State for a URL-addressed view. Everything transient about a running
   * challenge resets — arriving on a route is a navigation, not a mode switch. */
  private routePatch(route: Route): Partial<AppState> {
    const base: Partial<AppState> = {
      conceptId: null,
      trackId: null,
      results: null,
      diagnostics: [],
      passed: false,
      graded: false,
      outcome: null,
      fatal: null,
      timedOut: false,
      sessionDone: false,
      mapOpen: false,
      settingsOpen: false,
      // the run that was in flight is withdrawn on the way here, so nothing
      // is left to clear this and the spinner would never stop
      running: false,
      exampleRunning: false,
      // navigating away ends the first-contact choice: arriving at an
      // unstarted concept is always a fresh one
      refreshChosen: null,
      coldAttempt: false,
      misconception: null,
    };
    switch (route.kind) {
      case "home":
        return { ...base, view: "home" };
      case "privacy":
        return { ...base, view: "privacy" };
      case "topics":
        return { ...base, view: "topics" };
      case "track":
        return { ...base, view: "track", trackId: route.trackId };
      case "concept":
        return {
          ...base,
          view: "lesson",
          conceptId: route.conceptId,
          trackId: route.trackId,
          exampleOut: null,
        };
      case "notFound":
        return { ...base, view: "notFound" };
    }
  }

  /** Point the URL bar and the document head at a route; no state change. The
   * query string rides along so ?demo=1 survives navigation. */
  private syncUrl(route: Route, how: "push" | "replace") {
    if (typeof window === "undefined") return;
    applyHead(route);
    const target = pathFor(route) + window.location.search;
    if (target === window.location.pathname + window.location.search) return;
    try {
      if (how === "push") window.history.pushState({}, "", target);
      else window.history.replaceState({}, "", target);
    } catch {
      /* history throttled: the in-app view still changes */
    }
  }

  /** Parse a pathname and show what it names — the popstate half of routing. */
  applyPath = (path: string) => {
    this.cancelRun();
    this.leaveOpenItem();
    this.endWalks();
    const route = parsePath(path);
    applyHead(route);
    // A history step or a refresh replays a URL; the app can't know what the
    // learner was looking at before it, so the back control falls back to the
    // concept's own track page rather than guessing.
    this.origin = null;
    this.set(this.routePatch(route));
  };

  private onPopState = () => this.applyPath(window.location.pathname);

  /**
   * Leaving an item that was genuinely open here discards its resume record,
   * the same as committing it does — a deliberate "esc" is not the
   * interruption this feature exists to survive, and offering to resume
   * something the learner just walked away from on purpose would be odd.
   *
   * Guarded on `hasOpenItem`: navigating around while nothing is open in
   * THIS tab must not touch a record it never opened. That guard is what
   * lets a genuine interruption survive — a reload never runs this at all,
   * so the record's stamp is untouched and `persist()`'s merge keeps
   * preferring it over whatever a later, unstamped save from this tab writes.
   */
  private leaveOpenItem() {
    if (!this.hasOpenItem) return;
    // Walking away does not un-solve the item. A pass that was never rated
    // still proved the answer, so the draft holding it goes with the record,
    // exactly as a discarded record's does at entry and as dismissing one
    // does. Without this the record is gone but the solution is still in the
    // buffer, and the item's next rotation hands the learner their own answer
    // — one Run then logs an unassisted first-attempt pass that measured
    // nothing, which is the corruption this whole feature exists to stop.
    if (this.state.passed) this.dropCompletedDraft();
    this.clearOpenItem();
  }

  /** Any navigation the learner makes ends whatever walk was running: a walk
   * is a chain of continue clicks, and leaving it is how it stops. The walk's
   * own steps go through `goToRoute` instead, so they keep it. */
  navigateTo = (route: Route) => {
    this.endWalks();
    this.goToRoute(route);
  };

  private goToRoute(route: Route) {
    this.cancelRun();
    this.leaveOpenItem();
    this.origin = this.indexRoute();
    this.syncUrl(route, "push");
    this.set(this.routePatch(route));
  }

  private endWalks() {
    this.coldWalk = null;
    this.boundedWalk = null;
  }

  /** The index page currently on screen, if this is one. Only home and track
   * pages can be a back destination — a lesson is never the page you go "back
   * to" from another lesson. */
  private indexRoute(): Route | null {
    const s = this.state;
    if (s.view === "home") return HOME;
    if (s.view === "track" && s.trackId) return { kind: "track", trackId: s.trackId };
    return null;
  }

  /**
   * Where the in-app back control on a lesson leads. This is NOT the browser
   * back button: that one walks history through popstate and is untouched.
   * This is an "up" link with a real href, so it also copies and opens in a
   * new tab like any other link.
   */
  backRoute = (): Route => {
    const current = this.state.conceptId ? conceptRoute(this.state.conceptId) : null;
    return backRouteFor(current ?? HOME, this.origin);
  };

  openLesson = (id: string) => {
    const route = conceptRoute(id);
    if (!route) return;
    // Opening a lesson from a track page is a commitment to that track, so it
    // moves focus rather than asking. Nothing is lost by being wrong: focus
    // only reorders new instruction, reviews stay cross-track, and the track
    // page's own control switches it back.
    if (this.state.view === "track" && this.state.trackId) {
      this.setFocusTrack(this.state.trackId);
    }
    trackEvent("lesson_open", { concept: id, track: this.trackOf(id) });
    this.navigateTo(route);
  };
  openTrack = (id: TrackId) => this.navigateTo({ kind: "track", trackId: id });

  /** Name the track new instruction comes from first, or clear the preference.
   * Persisted; another tab picks it up through the usual snapshot merge. */
  setFocusTrack = (id: TrackId | null) => {
    if (this.state.focusTrackId === id) return;
    // Real wall clock, not the demo one: this stamp arbitrates between tabs,
    // and a learner who wound the demo clock back must not thereby make their
    // newest choice look like the older one.
    this.focusSetAt = Date.now();
    trackEvent("focus_track_set", { track: id ?? "none" });
    this.set({ focusTrackId: id });
  };
  private trackOf = (id: string) => this.concepts.find((c) => c.id === id)?.track;
  private enterItem(id: string, mode: Mode, vIdx: number, cold = false) {
    // the previous item's run can no longer mean anything, and the next
    // review in a queue enters through here without a navigation
    this.cancelRun();
    const c = this.concepts.find((x) => x.id === id);
    const item = c ? itemAt(c, mode, vIdx) : undefined;

    // A record left open by an earlier visit — this tab's own, most often,
    // since surviving a reload is the whole reason it exists. It resumes
    // only when it names the exact item about to open and still checks out
    // (live content, ungraded elsewhere); anything else is discarded, and a
    // discarded PASS takes its draft with it — leaving a solved answer in
    // the buffer is exactly the corruption this feature exists to stop,
    // whether the record itself gets resumed or not. See OpenItem.
    const disk =
      this.state.storage === "local" ? persistence.load()?.openItem : undefined;
    const matches =
      !!disk && disk.conceptId === id && disk.mode === mode && disk.variantIdx === vIdx;
    const restoring = matches && this.validOpenRecord(disk!);
    if (disk && !restoring) this.dropDraftForRecord(disk);

    // Shown, not completed: a learner who opens an item and walks away has
    // still seen it, and the rotation's whole job is to stop handing back
    // something they just looked at. A cold attempt counts for the same
    // reason and is what makes the post-refresher item a different one.
    if ((mode === "practice" || cold) && item) {
      this.practicedAt = { ...this.practicedAt, [item.key]: Date.now() };
    }
    // A review session lives at its entry point: the queue and the item are
    // store state, not URL state, so a mid-review refresh lands on home with
    // the remaining queue intact. Browse challenges keep their concept's URL.
    if (mode === "review") this.syncUrl(HOME, "push");
    // Read through liveMem, not this.state: the revision token is compared
    // against disk at commit, so it has to be captured from disk too.
    const entryMem = this.liveMem(id) ?? memOf(this.state.mem, id);
    this.session = restoring
      ? sessionFromRecord(disk!)
      : {
          startedAt: Date.now(),
          attempts: 0,
          firstResult: null,
          assistAtPass: "none",
          prevDueAt: memOf(this.state.mem, id).dueAt,
          revision: { conceptId: id, reps: entryMem.reps, vNext: entryMem.vNext },
          misconception: null,
        };
    this.markItemOpen();
    trackEvent("challenge_start", {
      concept: id,
      track: c?.track,
      mode,
      kind: item?.kind,
    });
    if (mode === "review") trackEvent("review_return", { concept: id, track: c?.track });
    if (cold) trackEvent("cold_attempt_start", { concept: id, track: c?.track });
    // warm a lazy runtime (the TS compiler chunk) while the brief is read;
    // failures stay quiet here and surface on the first graded run instead
    if (c && c.meta.runtime !== "worker-js") {
      void this.runtimeFor(c.meta.runtime)
        .then((a) => a.prepare())
        .catch(() => undefined);
    }
    this.set({
      view: "challenge",
      conceptId: id,
      mode,
      coldAttempt: restoring ? disk!.coldAttempt : cold,
      misconception: restoring ? disk!.misconception : null,
      variantIdx: vIdx,
      hintTier: restoring ? disk!.hintTier : 0,
      results: null,
      diagnostics: [],
      fatal: null,
      timedOut: false,
      passed: restoring ? disk!.passed : false,
      // Not part of OpenItem: a locked-but-failed compare item that survives
      // only in memory re-opens unlocked, the same way a mid-run editor
      // draft re-opens un-graded — `results`/`diagnostics` don't survive a
      // reload either, and this is the same kind of transient grading state.
      graded: false,
      outcome: null,
      sessionDone: false,
      running: false,
      exampleRunning: false,
      mapOpen: false,
      editorEpoch: this.state.editorEpoch + 1,
    });
  }

  /** The item this tab left open, if the record is still trustworthy — what
   * the resume affordance offers. Reads disk directly: the derived record
   * never enters AppState, so nothing else keeps a live copy of it around to
   * read back. */
  openRecord = (): persistence.OpenItem | null => {
    if (this.state.storage !== "local") return null;
    const rec = persistence.load()?.openItem;
    return rec && this.validOpenRecord(rec) ? rec : null;
  };

  /** Pick the open record back up. Re-entering restores the session through
   * the usual check `enterItem` makes on every entry. */
  resumeOpenItem = () => {
    const rec = this.openRecord();
    if (!rec) return;
    this.enterItem(rec.conceptId, rec.mode, rec.variantIdx, rec.coldAttempt);
  };

  /** Decline to resume: the record goes, and so does its draft if it had
   * already passed — the same rule `enterItem` applies to a record it
   * discards on its own. Emits directly: neither the record nor the draft
   * buffer is AppState, so nothing else would tell the banner to disappear. */
  dismissOpenItem = () => {
    const rec = this.openRecord();
    if (!rec) return;
    this.dropDraftForRecord(rec);
    this.clearOpenItem();
    this.persist();
    this.emit();
  };
  startChallenge = () => {
    const c = this.concept();
    if (!c) return;
    if (memOf(this.state.mem, c.id).reps > 0) {
      // Index 0 of the practice pool is the intro, which is what someone who
      // just read the lesson came for. "Practice again" is the affordance that
      // wants a different item, and it goes through practiceRun.
      this.enterItem(c.id, "practice", 0);
      return;
    }
    // Unstarted: normally the intro, which nothing has seen. After a cold
    // attempt the intro HAS been seen — and its solution has been read on the
    // way back through the lesson — so the rotation hands over a variant
    // instead. Serving the burned item would measure the reading.
    this.enterItem(c.id, "intro", this.nextPracticeIndex(c));
  };

  /**
   * First contact with an unstarted concept, the two ways it can go.
   *
   * `chooseRefresh` opens the lesson body the chooser was hiding.
   * `startCold` goes straight to the challenge with the lesson unread, which
   * is the only order that measures what was already there — see
   * docs/cold-diagnostics.md.
   */
  chooseRefresh = () => {
    const c = this.concept();
    if (!c) return;
    this.set({ refreshChosen: c.id }, false);
  };
  startCold = () => {
    const c = this.concept();
    if (!c) return;
    this.enterItem(c.id, "intro", this.nextPracticeIndex(c), true);
  };
  /** The way out of a cold attempt: the refresher it was hiding. Set after the
   * navigation, because routePatch clears the choice on the way through. */
  openRefresher = () => {
    const c = this.concept();
    if (!c) return;
    this.openLesson(c.id);
    this.set({ refreshChosen: c.id }, false);
  };
  /** Whether the lesson body is showing rather than the first-contact choice.
   * Started concepts always show it — the choice is about first contact, and
   * they have had theirs. */
  lessonRevealed = (c: Concept): boolean =>
    memOf(this.state.mem, c.id).reps > 0 || this.state.refreshChosen === c.id;

  /**
   * Retrieval practice on a concept that is not due: a real item, chosen so it
   * is not the one the learner just did.
   *
   * The button used to reopen the lesson, which replayed the intro challenge
   * they had already solved — a reread dressed as practice, and the one form
   * of practice that measures nothing. Nothing is written to the scheduler
   * here: no memory record, no due date, no streak, no review log line. A
   * session the scheduler did not ask for must not be able to move it.
   */
  practiceRun = (id: string, attacks?: string) => {
    const c = this.concepts.find((x) => x.id === id);
    if (!c) return;
    // a new task, not a step of whatever walk was running
    this.endWalks();
    trackEvent("practice_run", { concept: id, track: c.track });
    const targeted = attacks === undefined ? -1 : this.indexAttacking(c, attacks);
    this.enterItem(id, "practice", targeted >= 0 ? targeted : this.nextPracticeIndex(c));
  };

  /**
   * Where in the pool an item that catches this belief sits, or -1.
   *
   * Targeted practice is the whole point of naming a misconception: the answer
   * to "you keep believing this" is an item built to catch it, not another
   * random variant. The rotation's own ordering is the fallback, so a belief
   * with nothing left to attack degrades to ordinary practice rather than to
   * nothing.
   */
  private indexAttacking(c: Concept, id: string): number {
    return practicePool(c).findIndex((it) =>
      (it.misconceptions ?? []).some((m) => m.id === id),
    );
  }

  /** The concept a recurring belief can be practised against, if any item in
   * the curriculum catches it. Searched over concepts the learner has started,
   * because practice on something never introduced is a lesson, not practice. */
  practiceTargetFor = (id: string): Concept | null =>
    this.concepts.find(
      (c) => memOf(this.state.mem, c.id).reps > 0 && this.indexAttacking(c, id) >= 0,
    ) ?? null;

  /** Practise a belief rather than a concept: the item that catches it, wherever
   * it lives. Still a practice run, so it still moves nothing in the scheduler. */
  practiceMisconception = (id: string) => {
    const c = this.practiceTargetFor(id);
    if (!c) return;
    trackEvent("misconception_practice", { concept: c.id, track: c.track });
    this.practiceRun(c.id, id);
  };

  /**
   * Which item a practice run should serve next.
   *
   * Unseen items first, in pool order, then the least recently seen. "Seen"
   * pools two sources because neither is complete on its own: the review log
   * knows which variants a review served, and `practicedAt` knows what
   * practice showed. The intro appears in neither — an intro pass is not a
   * measurement, so it is never logged — so a completed concept counts its
   * intro as seen at time zero. That makes it the oldest thing in the pool,
   * which is exactly right: it was the first item the learner ever saw, and
   * it should come round again only after everything else has.
   *
   * Falls out of the ordering rather than being special-cased: whatever was
   * shown most recently has the newest timestamp and therefore sorts last.
   */
  private nextPracticeIndex(c: Concept): number {
    const log = this.reviewLog();
    const reviewedAt = new Map<string, number>();
    for (const r of log) {
      reviewedAt.set(r.variantId, Math.max(reviewedAt.get(r.variantId) ?? 0, r.ts));
    }
    const started = memOf(this.state.mem, c.id).reps > 0;
    const pool = practicePool(c);
    let best = 0;
    let bestRank = Number.POSITIVE_INFINITY;
    pool.forEach((it, i) => {
      const seenAt = Math.max(reviewedAt.get(it.key) ?? 0, this.practicedAt[it.key] ?? 0);
      const introSeen = i === 0 && started;
      // unseen sorts ahead of everything seen, whenever it was seen
      const rank = seenAt > 0 ? seenAt : introSeen ? 0 : -1;
      if (rank < bestRank) {
        bestRank = rank;
        best = i;
      }
    });
    return best;
  }
  /** One review, picked by the learner rather than by a session, so no
   * catch-up cap from an earlier session applies to it, and no test walk it
   * interrupted carries on after it. */
  reviewNow = (id: string) => {
    this.endWalks();
    const c = this.concepts.find((x) => x.id === id);
    this.enterItem(
      id,
      "review",
      memOf(this.state.mem, id).vNext % (c ? c.variants.length : 1),
    );
  };
  /** The due queue from the top, outside any catch-up session — the header's
   * entry point. A session's own steps go through `nextReview`, which keeps
   * the cap the session started with. */
  startReviews = () => {
    this.endWalks();
    this.nextReview();
  };
  private nextReview() {
    const q = this.dueList();
    if (!q.length) {
      this.set({ mapOpen: true }, false);
      return;
    }
    const c = q[0];
    this.enterItem(c.id, "review", memOf(this.state.mem, c.id).vNext % c.variants.length);
  }
  /** The home screen's single entry point. Due reviews are the session while
   * any remain; once the queue is empty it opens the one new concept the
   * prerequisite graph has cleared. Nothing left to do falls back to the map,
   * which is the only view that can explain why. */
  startSession = () => {
    const plan = this.sessionPlan();
    if (plan.due.length > 0) {
      this.beginBoundedWalk(plan);
      this.nextReview();
      return;
    }
    if (plan.newConcept) {
      this.openLesson(plan.newConcept.id);
      return;
    }
    this.set({ mapOpen: true }, false);
  };
  /** Freeze the chooser's pick for the walk this click is about to start. */
  private beginBoundedWalk(plan: DailySession) {
    const bound = this.state.sessionBound;
    if (bound === null) {
      this.boundedWalk = null;
      return;
    }
    const bounded = applyBound(plan, bound);
    this.boundedWalk = {
      reviewsLeft: bounded.due.length,
      reviewsOnly: bounded.reviewsOnly,
    };
  }
  goHome = () => this.navigateTo(HOME);

  /**
   * Start a "test what I know" walk over one track: chain its cold challenges
   * concept to concept, from the track page, instead of testing out one at a
   * time from each lesson. The Test entry path — docs/audience-expansion-plan.md
   * E2/E10 — orchestrated over D7's cold-attempt machinery, untouched here.
   *
   * A no-op with nothing eligible: the track page only shows the affordance
   * that calls this when `nextColdTarget` is non-null, but a second click
   * racing a just-finished walk must not restart one over an empty track.
   */
  startTestWalk = (trackId: TrackId) => {
    const first = this.nextColdTarget(trackId);
    if (!first) return;
    const total = this.concepts.filter(
      (c) =>
        c.track === trackId &&
        memOf(this.state.mem, c.id).reps === 0 &&
        this.unmetPrerequisites(c).length === 0,
    ).length;
    this.coldWalk = { trackId, total, completed: 0, clean: 0, lastCounted: null };
    trackEvent("test_walk_start", { track: trackId });
    this.enterColdWalkTarget(first.id);
  };
  /** Navigate to a walk target's own URL, then go straight to its cold
   * challenge — the chooser LessonView shows on a manual visit never
   * renders, because measuring what is still there is the entire point of
   * the walk clicking through it. */
  private enterColdWalkTarget(id: string) {
    const route = conceptRoute(id);
    if (!route) return;
    this.goToRoute(route);
    this.startCold();
  }
  /** End a finished walk and land back on the track page it walked — the
   * ResultsDock outcome bar was the completion state (its continue label
   * carries the clean count); this only clears the state and navigates. */
  private finishTestWalk(trackId: TrackId) {
    trackEvent("test_walk_complete", { track: trackId });
    this.coldWalk = null;
    this.openTrack(trackId);
  }
  /** The active walk's live position, for the challenge screen's small "N of
   * M" indicator — null whenever no walk is on screen. `n` counts the item
   * on screen as already "in", the same way a lesson's own "Lesson N of M"
   * does, and keeps counting it while its own result is showing. A concept
   * that unlocked past the frozen starting count (see `coldWalk`) grows the
   * total to the position rather than being clamped under it, so the
   * indicator never reads "4 of 4" on a fifth item. */
  testWalkProgress = (): { n: number; m: number } | null => {
    const walk = this.coldWalk;
    if (!walk || !this.state.coldAttempt) return null;
    if (this.concept()?.track !== walk.trackId) return null;
    const onScreen = walk.lastCounted === this.state.conceptId ? 0 : 1;
    const n = walk.completed + onScreen;
    return { n, m: Math.max(walk.total, n) };
  };

  /**
   * What the continue button on a committed result will do. Returned rather
   * than acted on so the button's label is derived from the same answer:
   * naming a destination the click doesn't go to is the one bug this shape
   * makes impossible.
   *
   * A review session ends where the home card said it would — due reviews,
   * then the one new concept the prerequisite graph has cleared — instead of
   * dropping the learner on home to press Start session again. A practice run
   * or a first pass was never part of a planned session, so those still end.
   *
   * A "test what I know" walk is the same idea, one track at a time: while
   * one is active and the item just committed was that walk's own cold pass,
   * the destination is the driver's next pick rather than "done" — checked
   * first and independently of `mode !== "review"` below, since a walk lives
   * entirely in intro mode.
   */
  continueTarget = (): ContinueTarget => {
    const testWalk = this.coldWalk;
    if (
      testWalk &&
      this.state.mode === "intro" &&
      this.state.coldAttempt &&
      this.state.passed &&
      this.concept()?.track === testWalk.trackId
    ) {
      const next = this.nextColdTarget(testWalk.trackId);
      return next
        ? { kind: "cold-next", concept: next }
        : {
            kind: "walk-done",
            trackId: testWalk.trackId,
            tested: testWalk.completed,
            clean: testWalk.clean,
          };
    }
    if (this.state.mode !== "review") return { kind: "done" };
    const due = this.dueList();
    const walk = this.boundedWalk;
    if (due.length) {
      // the bound is spent but the queue isn't — stop here rather than
      // quietly walking past what the learner chose
      if (walk && walk.reviewsLeft <= 0)
        return { kind: "bounded-done", remaining: due.length };
      return { kind: "review", due: due.length };
    }
    if (walk?.reviewsOnly) return { kind: "done" };
    const next = this.recommendedNext();
    return next ? { kind: "new", concept: next } : { kind: "done" };
  };
  continueAfter = () => {
    const target = this.continueTarget();
    if (target.kind === "review") this.nextReview();
    else if (target.kind === "new") this.openLesson(target.concept.id);
    else if (target.kind === "cold-next") this.enterColdWalkTarget(target.concept.id);
    else if (target.kind === "walk-done") this.finishTestWalk(target.trackId);
    else this.goHome();
  };

  revealHint = (n: number) => {
    if (this.state.view !== "challenge") return;
    // persists (unlike a keystroke): a reveal changes what a resumed session
    // shows, and it happens once per tier, not once per keystroke.
    if (n === this.state.hintTier + 1) this.set({ hintTier: n });
  };

  // ---- grading ----
  /** The adapter a concept's meta.runtime names. worker-js wraps the
   * (injectable) sandbox; typescript and the framework runtimes load their
   * chunks on first use. */
  private runtimeFor(id: RuntimeId): Promise<RuntimeAdapter> {
    if (id === "react" || id === "vue") {
      let fw = this.fwRuntimes.get(id);
      if (!fw) {
        fw = this.makeFrameworkRuntime(id);
        // a failed chunk load must not poison every later attempt
        fw.catch(() => this.fwRuntimes.delete(id));
        this.fwRuntimes.set(id, fw);
      }
      return fw;
    }
    if (id === "typescript") {
      if (!this.tsRuntime) {
        this.tsRuntime = this.makeTsRuntime((p, signal) =>
          this.sandbox!.run(p, undefined, signal),
        );
        // a failed chunk load must not poison every later attempt
        this.tsRuntime.catch(() => (this.tsRuntime = null));
      }
      return this.tsRuntime;
    }
    if (id === "dom") {
      if (!this.domRuntime) {
        this.domRuntime = this.makeDomRuntime();
        // a failed chunk load must not poison every later attempt
        this.domRuntime.catch(() => (this.domRuntime = null));
      }
      return this.domRuntime;
    }
    if (!this.workerRuntime) {
      this.workerRuntime = new WorkerJsAdapter({
        run: (p, t, signal) => this.sandbox!.run(p, t, signal),
      });
    }
    return Promise.resolve(this.workerRuntime);
  }

  /** Open a run for the item on screen, withdrawing whatever preceded it.
   * Nothing may be written on this run's behalf once it stops being active. */
  private beginRun(c: Concept, it: Item): RunContext {
    this.cancelRun();
    const ctx: RunContext = {
      runId: ++this.runSeq,
      conceptId: c.id,
      itemKey: it.key,
      mode: this.state.mode,
      variantIdx: this.state.variantIdx,
    };
    this.activeRun = ctx;
    this.runAbort = new AbortController();
    return ctx;
  }

  /** Withdraw the in-flight run: its result becomes unwritable and the
   * runtime terminates whatever it can. Called on every navigation and on
   * entering any item, including the next one in a review queue. */
  private cancelRun() {
    this.activeRun = null;
    this.rerunQueued = false;
    this.runAbort?.abort();
    this.runAbort = null;
    this.exampleSeq += 1;
    this.exampleAbort?.abort();
    this.exampleAbort = null;
  }

  /** Whether `ctx` still describes both the newest run and the item on
   * screen. The run id alone would do while every invalidation point is
   * covered; comparing the item too means a missed one degrades into a
   * dropped result rather than a corrupted record. */
  private isCurrentRun(ctx: RunContext): boolean {
    if (this.activeRun?.runId !== ctx.runId) return false;
    const s = this.state;
    return (
      s.view === "challenge" &&
      s.conceptId === ctx.conceptId &&
      s.mode === ctx.mode &&
      s.variantIdx === ctx.variantIdx &&
      this.item()?.key === ctx.itemKey
    );
  }

  private async gradeItem(
    c: Concept,
    code: string,
    spec: RunSpec,
    signal: AbortSignal,
  ): Promise<RunResult> {
    try {
      const adapter = await this.runtimeFor(c.meta.runtime);
      // the chunk load above is itself awaited, so re-check before handing
      // learner code to a runtime nobody is waiting on any more
      if (signal.aborted) return { aborted: true };
      return await adapter.execute(code, spec, signal);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      return {
        fatal: `the ${c.meta.runtime} runtime failed to load (${why}) — check your connection and re-run`,
      };
    }
  }

  runTests = async () => {
    // A request while a run is in flight means "run again with my latest code":
    // coalesce it into one trailing rerun instead of dropping it.
    if (this.state.running) {
      this.rerunQueued = true;
      return;
    }
    do {
      this.rerunQueued = false;
      // a discarded run takes the queued rerun with it — the item it would
      // have re-run is gone
      if (!(await this.runOnce())) return;
    } while (this.rerunQueued && this.state.view === "challenge" && !this.state.passed);
  };

  /** Grade once. Returns false when the result was discarded as stale, which
   * also means no state was touched. */
  private runOnce = async (): Promise<boolean> => {
    const it = this.item();
    const c = this.concept();
    if (!it || !c || !this.sandbox) return false;
    if (it.kind === "predict") return this.gradePredict(it, c);
    if (it.kind === "compare") return this.gradeCompare(it);
    const code = this.draftFor(it);
    const ctx = this.beginRun(c, it);
    const signal = this.runAbort!.signal;
    this.set({ running: true, fatal: null, timedOut: false });
    const r = await this.gradeItem(
      c,
      code,
      { mode: "tests", tests: it.tests, fileName: it.fileLabel, ts: it.ts },
      signal,
    );
    if (!this.isCurrentRun(ctx)) return false;
    if (r.fatal) {
      this.set({ running: false, fatal: r.fatal, results: null, diagnostics: [] });
      return true;
    }
    // a compiling runtime reports what it found even when the run then failed
    // some other way; worker-js reports nothing, which reads as "clear them"
    const diagnostics = r.diagnostics ?? [];
    if (r.timeout) {
      this.set({
        running: false,
        timedOut: true,
        passed: false,
        diagnostics,
        results: it.tests.map((t) => ({
          name: t.name,
          pass: false,
          error: `not run — execution terminated at ${RUNTIME_BUDGET_MS[c.meta.runtime] / 1000}s`,
        })),
      });
      this.trackOutcome(false);
      return true;
    }
    const results = r.results || [];
    const passed = results.length > 0 && results.every((t) => t.pass);
    this.set({ running: false, results, passed, diagnostics });
    this.trackOutcome(passed);
    if (passed) this.onPass();
    return true;
  };

  private async gradePredict(it: Item, c: Concept): Promise<boolean> {
    if (it.kind !== "predict" || !this.sandbox) return false;
    const text = this.drafts[draftKey(it)] || "";
    const ctx = this.beginRun(c, it);
    const signal = this.runAbort!.signal;
    this.set({ running: true, fatal: null, timedOut: false });
    const r = await this.gradeItem(c, it.code, { mode: "exec", ts: it.ts }, signal);
    if (!this.isCurrentRun(ctx)) return false;
    if (r.fatal) {
      this.set({ running: false, fatal: r.fatal });
      return true;
    }
    if (r.timeout) {
      this.set({ running: false, timedOut: true, results: [] });
      return true;
    }
    const actual = (r.logs || []).map(norm).filter(Boolean);
    const mine = text.split("\n").map(norm).filter(Boolean);
    const n = Math.max(actual.length, mine.length);
    const results: TestResult[] = [];
    for (let i = 0; i < n; i++) {
      const a = actual[i];
      const u = mine[i];
      results.push({
        name: "line " + (i + 1),
        pass: a !== undefined && u !== undefined && a === u,
        predict: true,
        expected: a === undefined ? "(no more output)" : a,
        actual: u === undefined ? "(you typed nothing)" : u,
      });
    }
    if (n === 0)
      results.push({
        name: "no prediction typed",
        pass: false,
        error: "type at least one line, then check again",
      });
    const passed = n > 0 && results.every((t) => t.pass);
    this.set({ running: false, results, passed });
    this.trackOutcome(passed);
    if (passed) this.onPass();
    return true;
  }

  /** Compare items grade locally — the selection either names the one correct
   * claim or it doesn't. Synchronous, so it can never go stale the way a
   * worker run can. A check with nothing selected explains itself but is NOT
   * an attempt: no recall measurement is recorded for an empty submit, and
   * `graded` stays false so nothing unlocks or reveals. A real pick, right or
   * wrong, grades once and locks — the debrief is the expert read either way,
   * not a reward reserved for a pass. */
  private gradeCompare(it: Item): boolean {
    if (it.kind !== "compare") return false;
    const chosen = this.drafts[draftKey(it)] || "";
    const opt = it.options.find((o) => o.id === chosen);
    if (!opt) {
      this.set({
        running: false,
        fatal: null,
        timedOut: false,
        passed: false,
        results: [
          {
            name: "no answer selected",
            pass: false,
            error: "pick the claim you believe, then check it",
          },
        ],
      });
      return true;
    }
    const passed = !!opt.correct;
    this.set({
      running: false,
      fatal: null,
      timedOut: false,
      passed,
      graded: true,
      results: [
        {
          name: "your call",
          pass: passed,
          ...(passed ? {} : { error: "not this one — the expert read above says why" }),
        },
      ],
    });
    this.trackOutcome(passed);
    if (passed) this.onPass();
    // Locked and revealed, so there is no retry to offer. Review mode already
    // has one — "give up" — the moment `results` holds a miss (ChallengeView).
    // Intro and practice have no fail grade to record (applyIntro only ever
    // grades a pass, and practice never touches the schedule either way), so
    // the miss ends the serving the same schedule-neutral way a practice pass
    // already does, rather than stranding the learner on a pane with nothing
    // left to click.
    else if (this.state.mode !== "review") this.resolveCompareMiss();
    return true;
  }

  /** Ends a locked compare item's serving on a miss, outside review — see
   * gradeCompare. Mirrors the practice-pass branch of onPass exactly, except
   * for the outcome it commits: `missedOutcome` reads as a miss, not a pass. */
  private resolveCompareMiss() {
    const c = this.concept();
    if (!c) return;
    this.dropCompletedDraft();
    this.clearOpenItem();
    this.set({ outcome: missedOutcome(memOf(this.state.mem, c.id)), sessionDone: true });
  }

  // Every graded run lands here: session measurement first, then the pass/fail
  // event. Never the code that produced it, and never hint text — assistance is
  // sent only as a coarse tier enum. See src/lib/analytics.ts for the allowlist.
  private trackOutcome(passed: boolean) {
    const c = this.concept();
    const it = this.item();
    const ses = this.session;
    ses.attempts += 1;
    if (ses.firstResult === null) {
      // the first graded attempt is the recall measurement the scheduler uses
      ses.firstResult = passed ? "pass" : "fail";
      if (passed && this.state.mode === "review") {
        trackEvent("first_attempt_success", {
          concept: c?.id,
          track: c?.track,
          kind: it?.kind,
        });
      }
      // A cold attempt that missed has done its job: it found the gap. The
      // refresher it was hiding opens now rather than after the item is
      // finished, because the gap is the reason to read it.
      if (!passed && this.state.coldAttempt && c) {
        this.set({ refreshChosen: c.id }, false);
        // Cold-fail mid-walk ends it: the walk chains clean passes, and a
        // miss is the signal to read the refresher, not to keep marching
        // cold. Nothing is lost — re-clicking "Test what I know" later
        // resumes exactly where things stand, because `nextColdTarget` skips
        // every concept already introduced, this one included once its
        // refresher pass lands.
        if (this.coldWalk && this.coldWalk.trackId === c.track) {
          trackEvent("test_walk_abandon", { track: c.track });
          this.coldWalk = null;
        }
      }
    }
    // Why, not just whether. Re-run on every miss, because narrowing is useful:
    // a stub that fails everything matches two beliefs at once and says
    // "possible", and the same suite with one bug fixed matches one and says so.
    if (!passed && it)
      this.diagnose(it, ses.firstResult === "fail" && ses.attempts === 1);
    if (passed && it) ses.assistAtPass = assistanceOf(it.hints, this.state.hintTier);
    trackEvent(passed ? "challenge_pass" : "challenge_fail", {
      concept: c?.id,
      track: c?.track,
      mode: this.state.mode,
      kind: it?.kind,
    });
    // The `set()` a few lines up in runOnce/gradePredict/gradeCompare already
    // persisted once, before `ses.attempts`/`firstResult`/`assistAtPass` above
    // were touched — a resume built from that save would show the PREVIOUS
    // attempt. This is the actual "a graded run finished" save.
    this.persist();
  }

  /**
   * Name the belief a miss points at, if the content can.
   *
   * The evidence is whatever the item's own grader already produced — the
   * graded rows, the typed prediction, the selected claim — so this adds no new
   * measurement and cannot be wrong about anything the grader was right about.
   * Most misses match nothing, which is the correct outcome: a wrong answer
   * usually means "not sure", and telling someone they hold a specific
   * misconception they do not is worse than saying nothing.
   */
  private diagnose(it: Item, isFirstAttempt: boolean) {
    const hit = matchMisconception(it, {
      results: this.state.results,
      optionId: it.kind === "compare" ? this.drafts[draftKey(it)] || null : null,
      predicted:
        it.kind === "predict"
          ? (this.drafts[draftKey(it)] || "").split("\n").map(norm).filter(Boolean)
          : null,
    });
    // The log takes the first graded answer's diagnosis and keeps it: that is
    // the recall measurement, and a belief named after two more attempts is a
    // diagnosis of the iteration. The screen takes the latest.
    if (isFirstAttempt) this.session.misconception = hit;
    this.set({ misconception: hit }, false);
    if (hit) {
      trackEvent("misconception_matched", {
        concept: this.state.conceptId ?? undefined,
        kind: it.kind,
        bucket: hit.confident ? "confident" : "possible",
      });
    }
  }

  /** How many times this belief has been recorded, this one included once it is
   * logged. The mistake log and the targeted-practice offer both read it. */
  misconceptionSeen = (id: string): number => misconceptionCount(this.reviewLog(), id);

  private onPass() {
    if (this.state.sessionDone) return;
    const c = this.concept();
    if (!c) return;
    // Ask for an email only once the product has actually done something for
    // them — first completed challenge, never on load.
    if (!this.state.emailPromptDone && !this.state.emailPromptOpen) {
      this.set({ emailPromptOpen: true }, false);
    }
    if (this.state.mode === "intro") {
      if (this.revisionSuperseded(c.id)) return this.declineSupersededGrade(c.id);
      // A clean cold pass is an Easy first exposure and nothing else is: hints
      // or a failed first attempt make it the same Good the read-then-pass
      // path earns. Both are passes; they are not the same measurement.
      const cleanCold =
        this.state.coldAttempt &&
        this.session.firstResult === "pass" &&
        this.session.assistAtPass === "none";
      if (this.state.coldAttempt) {
        trackEvent("cold_attempt_result", {
          concept: c.id,
          track: c.track,
          level: this.session.assistAtPass,
        });
      }
      const { mem, outcome } = applyIntro(
        memOf(this.state.mem, c.id),
        this.now(),
        cleanCold ? Easy : Good,
      );
      this.commitMem(c.id, mem, outcome);
      // The walk's own tally, so continueTarget and the walk-done summary
      // can read it without re-deriving "clean" from the session that just
      // ended. Scoped to this concept's own track: a manual cold test taken
      // elsewhere while a walk sits idle in another track must not count
      // against it.
      if (this.state.coldAttempt && this.coldWalk && this.coldWalk.trackId === c.track) {
        this.coldWalk = {
          ...this.coldWalk,
          completed: this.coldWalk.completed + 1,
          clean: this.coldWalk.clean + (cleanCold ? 1 : 0),
          lastCounted: c.id,
        };
      }
    } else if (this.state.mode === "practice") {
      // no schedule change, but it is still a finished answer
      this.dropCompletedDraft();
      this.clearOpenItem();
      this.set({
        outcome: practiceOutcome(memOf(this.state.mem, c.id)),
        sessionDone: true,
      });
    } else if (memOf(this.state.mem, c.id).relearn) {
      // corrective completion commits at pass time — relearn items skip the
      // felt rating, since the schedule wouldn't bend to it anyway
      this.finishReview(c, { easy: false, rating: null });
    }
    // a normal review waits for the hard/easy rating
  }

  rate = (easy: boolean) => {
    const s = this.state;
    if (s.sessionDone || s.mode !== "review" || !s.passed) return;
    const c = this.concept();
    if (!c) return;
    this.finishReview(c, { easy, rating: easy ? "easy" : "hard" });
  };

  /** True when this pass can't earn the full easy interval (hints were used or
   * the first attempt failed) — the rate bar says so instead of promising a
   * longer one. Under FSRS the rating cannot reach the grade at all on these
   * sessions: `gradeOf` returns Again or Hard whatever the learner clicks. */
  reviewCapped = () =>
    this.session.firstResult !== "pass" || this.session.assistAtPass !== "none";

  private finishReview(
    c: Concept,
    opts: { easy: boolean; rating: "easy" | "hard" | null },
  ) {
    if (this.revisionSuperseded(c.id)) return this.declineSupersededGrade(c.id);
    const ses = this.session;
    const now = this.now();
    const sig = {
      firstAttemptPass: ses.firstResult === "pass",
      assistance: ses.assistAtPass,
      easy: opts.easy,
      now,
    };
    const { mem, outcome } = resolveReview(memOf(this.state.mem, c.id), sig);
    this.logReview(c, {
      result: ses.firstResult ?? "fail",
      assistance: sig.assistance,
      rating: opts.rating,
      mem,
      now,
    });
    this.emitReviewStats(c, sig, opts.rating, outcome.kind);
    this.commitMem(c.id, mem, outcome);
    if (outcome.gain) this.flashGain(c.id, outcome.gain + " stability");
  }

  giveUp = () => {
    const s = this.state;
    if (s.mode !== "review" || s.sessionDone) return;
    const c = this.concept();
    if (!c) return;
    if (this.revisionSuperseded(c.id)) return this.declineSupersededGrade(c.id);
    const it = this.item();
    const now = this.now();
    const assistance = it ? assistanceOf(it.hints, s.hintTier) : "none";
    const { mem, outcome } = applyLapse(memOf(s.mem, c.id), now);
    this.logReview(c, {
      result: this.session.firstResult ?? "fail",
      assistance,
      rating: null,
      mem,
      now,
    });
    this.emitReviewStats(
      c,
      { firstAttemptPass: this.session.firstResult === "pass", assistance },
      null,
      outcome.kind,
    );
    this.commitMem(c.id, mem, outcome);
  };

  /** One immutable log line per finished review — the raw history a future
   * FSRS migration calibrates against. Appended, never edited. */
  private logReview(
    c: Concept,
    a: {
      result: "pass" | "fail";
      assistance: AssistanceLevel;
      rating: "easy" | "hard" | null;
      mem: MemoryState;
      now: number;
    },
  ) {
    const ses = this.session;
    const it = this.item();
    const rec: ReviewRecord = {
      ts: a.now,
      conceptId: c.id,
      variantId: it?.key ?? `${c.id}#${this.state.variantIdx}`,
      itemVersion: it ? itemVersion(it) : 1,
      // the diagnosis of the first graded answer, so recurrence is countable
      // from the history rather than from a counter that could disagree with it
      ...(ses.misconception ? { misconception: ses.misconception.id } : {}),
      firstAttemptResult: a.result,
      attempts: ses.attempts,
      assistanceLevel: a.assistance,
      rating: a.rating,
      elapsedMs: Math.max(0, Date.now() - ses.startedAt),
      scheduledIntervalDays:
        a.mem.dueAt === null ? 0 : round2((a.mem.dueAt - a.now) / DAY),
      actualDelayDays:
        ses.prevDueAt === null ? null : round2((a.now - ses.prevDueAt) / DAY),
    };
    if (this.state.storage === "local") {
      if (!persistence.appendReview(rec)) this.saveFailed();
    } else {
      this.volatileLog.push(rec);
    }
  }

  private emitReviewStats(
    c: Concept,
    sig: { firstAttemptPass: boolean; assistance: AssistanceLevel },
    rating: "easy" | "hard" | null,
    kind: Outcome["kind"],
  ) {
    const ses = this.session;
    const base = { concept: c.id, track: c.track };
    trackEvent("attempt_count", {
      ...base,
      bucket: ses.attempts >= 4 ? "4+" : String(ses.attempts),
    });
    trackEvent("assistance_level", { ...base, level: sig.assistance });
    if (rating) trackEvent("review_rating", { ...base, rating });
    if (ses.prevDueAt !== null) {
      trackEvent("overdue_delay", {
        ...base,
        bucket: delayBucket((this.now() - ses.prevDueAt) / DAY),
      });
    }
    const outcome = classifyReview(sig, kind);
    if (outcome === "corrective_success") trackEvent("lapse_corrective_completion", base);
    trackEvent("review_session_completed", { ...base, outcome });
  }

  /**
   * A finished item must not hand the learner their own answer back.
   *
   * Drafts are keyed by item, so without this the solution to a completed
   * variant is still sitting in the buffer when that variant comes round
   * again — the learner opens a review already answered, hits run, and the
   * log records an unassisted first-attempt pass that measured nothing. That
   * record is indistinguishable from real recall and it is what the scheduler
   * calibrates on, so the draft goes before the state it would corrupt is
   * written.
   *
   * Only the current revision, and only on a terminal outcome. Failed and
   * abandoned work keeps its draft so a reload resumes it, and drafts written
   * against earlier revisions stay recoverable through staleDraftFor.
   */
  private dropCompletedDraft() {
    const it = this.item();
    if (!it) return;
    delete this.drafts[draftKey(it)];
  }

  /**
   * True when another tab already graded the revision this session is holding.
   *
   * The last multi-tab hole, carried over from session 8, which parked it as
   * needing real leader election. It doesn't. A lease would have to be taken
   * before the learner starts typing and released on a tab that might just get
   * closed, and all of that machinery would be protecting a counter we already
   * have. `reps` and `vNext` go up exactly once per graded review, so the
   * revision captured on entry works as an optimistic-concurrency token. Check
   * it at commit and a stale grade identifies itself.
   *
   * We re-read disk instead of trusting `this.state` because the `storage`
   * event that would have reconciled the other tab's write fires whenever the
   * browser gets round to it, and the commit path can't wait for that.
   */
  private revisionSuperseded(id: string): boolean {
    const started = this.session.revision;
    if (!started || started.conceptId !== id) return false;
    return this.revisionAlreadyGraded(started);
  }

  /**
   * The check `revisionSuperseded` makes, generalized to any captured
   * revision rather than only the one the live session is holding — an
   * OpenItem record read back off disk at entry needs the same check before
   * it can be trusted to resume. See `revisionSuperseded` for why comparing
   * `reps`/`vNext` against disk is the right test.
   */
  private revisionAlreadyGraded(
    revision: { conceptId: string; reps: number; vNext: number } | null,
  ): boolean {
    if (!revision) return false;
    const current = this.liveMem(revision.conceptId);
    if (!current) return false;
    return current.reps > revision.reps || current.vNext > revision.vNext;
  }

  /**
   * Whether an OpenItem record read off disk still describes something worth
   * resuming: its own item still exists at the revision it graded, and no
   * other tab has already graded that revision. Doesn't check WHICH item is
   * being entered now — `enterItem` makes that comparison itself, since only
   * it knows what it was asked to open.
   */
  private validOpenRecord(rec: persistence.OpenItem): boolean {
    const c = this.concepts.find((x) => x.id === rec.conceptId);
    const it = c ? itemAt(c, rec.mode, rec.variantIdx) : undefined;
    if (!it) return false;
    if (itemVersion(it) !== rec.itemVersion) return false;
    return !this.revisionAlreadyGraded(rec.revision);
  }

  /**
   * Drop the draft an OpenItem record graded, if it passed. A record that is
   * being thrown away rather than resumed must not leave the solution it
   * proved sitting in the buffer — the same corruption `dropCompletedDraft`
   * exists to prevent on the ordinary commit paths, reachable here by a
   * record nobody ever rated.
   */
  private dropDraftForRecord(rec: persistence.OpenItem) {
    if (!rec.passed) return;
    const c = this.concepts.find((x) => x.id === rec.conceptId);
    const it = c ? itemAt(c, rec.mode, rec.variantIdx) : undefined;
    if (it) delete this.drafts[draftKeyAt(it.key, rec.itemVersion)];
  }

  /**
   * This concept's memory as it stands on disk, falling back to ours.
   *
   * Both ends of the revision check have to read the same source or the
   * comparison means nothing. Reading disk at commit but memory at entry means
   * any write another tab made *before* this session started looks like a
   * supersede. That false positive quietly stops recording reviews, which is
   * worse than the duplicate it was meant to prevent. The "lets a genuine
   * second review through" case caught it.
   */
  private liveMem(id: string): MemoryState | undefined {
    const onDisk =
      this.state.storage === "local" ? persistence.load()?.mem[id] : undefined;
    return onDisk ?? this.state.mem[id];
  }

  /**
   * Fold in the other tab's result and tell the learner, instead of writing a
   * second review for one act of recall.
   *
   * Nothing is lost: the grade that landed first is a real grading of a real
   * attempt, and this tab adopts it. What is refused is only the duplicate log
   * line and the second scheduler advance.
   */
  private declineSupersededGrade(id: string): void {
    const winner = this.liveMem(id);
    this.dropCompletedDraft();
    this.clearOpenItem();
    this.set({
      mem: winner ? { ...this.state.mem, [id]: winner } : this.state.mem,
      outcome: {
        kind: "superseded",
        detail: "already completed in another tab · this one wasn't counted twice",
      },
      sessionDone: true,
    });
    trackEvent("review_superseded", { concept: id });
  }

  private commitMem(id: string, m: MemoryState, outcome: Outcome) {
    this.dropCompletedDraft();
    // a review just resolved, whatever the outcome — count it against the
    // walk's cap. Intro (new-concept) commits reach here too, but never in
    // review mode, so they never spend it.
    if (this.state.mode === "review" && this.boundedWalk) {
      this.boundedWalk = {
        ...this.boundedWalk,
        reviewsLeft: Math.max(0, this.boundedWalk.reviewsLeft - 1),
      };
    }
    this.clearOpenItem();
    // D13 keeps a streak with due reviews. An intro is not one — it is never
    // logged, so the missed-day check cannot see it — and letting it advance
    // `streak.last` marked a due day handled while the review sat skipped.
    // A learner's first-ever pass still starts the count.
    const counts = this.state.mode === "review" || this.state.streak.last === null;
    this.set({
      mem: { ...this.state.mem, [id]: m },
      outcome,
      sessionDone: true,
      streak: counts
        ? nextStreak(this.state.streak, this.state.mem, this.reviewLog(), this.now())
        : this.state.streak,
    });
  }
  private flashGain(id: string, text: string) {
    this.set({ lastGain: { id, text } }, false);
    clearTimeout(this.gainTimer);
    this.gainTimer = setTimeout(() => this.set({ lastGain: null }, false), 2600);
  }

  /** Run arbitrary lesson-snippet code; rows for a console box. Component
   * holds the state — lessons can have several runnable blocks.
   *
   * Snippets execute on the concept's own runtime, not always on worker-js: a
   * React lesson demonstrating a stale closure should be demonstrating it in
   * React, and a Vue one should be showing Vue's real scheduler. The lesson
   * and the challenge below it agree about what the framework does because
   * they are the same framework. `snippetRuntime` is what decides. */
  runSnippet = async (
    code: string,
    signal?: AbortSignal,
  ): Promise<{ text: string; color: string }[]> => {
    if (!this.sandbox) return [{ text: "sandbox unavailable", color: "var(--fail)" }];
    const runtime = snippetRuntime(this.concept()?.meta.runtime ?? "worker-js");
    let r: RunResult;
    try {
      r = await (await this.runtimeFor(runtime)).execute(code, { mode: "exec" }, signal);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      return [
        { text: `the ${runtime} runtime failed to load (${why})`, color: "var(--fail)" },
      ];
    }
    if (r.fatal) return [{ text: r.fatal, color: "var(--fail)" }];
    if (r.timeout)
      return [
        {
          text: `terminated at ${RUNTIME_BUDGET_MS[runtime] / 1000}s`,
          color: "var(--fail)",
        },
      ];
    const rows = (r.logs || []).map((t) => ({ text: t, color: "var(--ed-ink)" }));
    if (r.ok === false && r.error) rows.push({ text: r.error, color: "var(--fail)" });
    return rows;
  };

  /** The lesson's own example. Withdrawn by any navigation (see cancelRun):
   * output that lands after the learner has moved on belongs to nothing on
   * screen, and the Run button on the page they moved to is already free. */
  runExample = async () => {
    const c = this.concept();
    if (!c || this.state.exampleRunning || !this.sandbox) return;
    const seq = ++this.exampleSeq;
    const abort = new AbortController();
    this.exampleAbort = abort;
    this.set({ exampleRunning: true }, false);
    const rows = await this.runSnippet(c.example, abort.signal);
    if (seq !== this.exampleSeq) return;
    this.exampleAbort = null;
    this.set({ exampleRunning: false, exampleOut: rows }, false);
  };

  // ---- demo clock + wipe ----
  advance = (days: number) =>
    this.set({ clockOffset: this.state.clockOffset + days * DAY });
  resetClock = () => this.set({ clockOffset: 0 });
  wipe = () => {
    if (!this.state.wipeArmed) {
      this.set({ wipeArmed: true }, false);
      clearTimeout(this.wipeTimer);
      this.wipeTimer = setTimeout(() => this.set({ wipeArmed: false }, false), 3000);
      return;
    }
    clearTimeout(this.wipeTimer);
    this.wipeAll();
    this.set({ wipeArmed: false }, false);
  };

  // ---- progress export / import / reset ----
  /** The full review history, wherever it currently lives. */
  private reviewLog(): ReviewRecord[] {
    return this.state.storage === "local" ? persistence.loadLog() : this.volatileLog;
  }

  exportProgress = () => {
    const env = persistence.toEnvelope(this.snapshot(), Date.now(), this.reviewLog());
    const blob = new Blob([JSON.stringify(env, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `coderetain-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Revoking synchronously can race the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    this.set({ importError: null, importNotice: "Progress downloaded." }, false);
  };

  /**
   * Replace all progress with a backup file. Destructive, so the caller is
   * expected to have confirmed first — this does the work, not the asking.
   */
  importProgress = (raw: string) => {
    const parsed = persistence.parseEnvelope(raw);
    if (!parsed.ok) {
      this.set({ importError: parsed.error, importNotice: null }, false);
      return false;
    }
    const { state, log } = parsed;
    const n = Object.keys(state.mem).length;
    this.cancelRun();
    this.endWalks();
    // a new lineage, so every other open tab adopts this instead of merging
    this.snapshotEpoch = persistence.newRecordId();
    this.drafts = state.drafts;
    this.practicedAt = state.practicedAt;
    // an import is this tab speaking now, so the restored choice outranks
    // anything another tab wrote before it
    this.focusSetAt = Date.now();
    // a bulk restore replaces the schedule an open item would have been
    // measured against, so there is nothing left for it to resume into
    this.clearOpenItem();
    // restoring a backup is the one sanctioned wholesale log replacement
    if (this.state.storage === "local") {
      if (!persistence.replaceLog(log)) this.saveFailed();
      this.volatileLog = [];
    } else {
      this.volatileLog = log;
    }
    this.syncUrl(HOME, "push");
    // "replace", not a merge: folding the pre-import snapshot back in would
    // put every concept the backup doesn't have, and every one further along
    // on disk, straight back under the progress just restored
    this.set(
      {
        ...this.homeAfterReplace(),
        mem: state.mem,
        streak: state.streak,
        focusTrackId: state.focusTrackId,
        clockOffset: this.state.demoTools ? state.clockOffset : 0,
        importError: null,
        importNotice: `Imported ${n} progress record${n === 1 ? "" : "s"}.`,
      },
      "replace",
    );
    return true;
  };

  /** Two-step: the first call arms, the second wipes. Auto-disarms after 4s. */
  resetProgress = () => {
    if (!this.state.resetArmed) {
      this.set({ resetArmed: true, importError: null, importNotice: null }, false);
      clearTimeout(this.resetTimer);
      this.resetTimer = setTimeout(() => this.set({ resetArmed: false }, false), 4000);
      return;
    }
    clearTimeout(this.resetTimer);
    this.wipeAll();
    this.set({ resetArmed: false, importNotice: "Progress reset." }, false);
  };

  private wipeAll() {
    persistence.clear();
    persistence.clearLog();
    this.resetInMemory();
  }

  /** The state-only half of a reset. Split out because a tab adopting another
   * tab's reset must not clear storage again — that would bounce the wipe back
   * at the tab that asked for it, and around. */
  private resetInMemory() {
    this.cancelRun();
    this.endWalks();
    // a debounced draft save landing after this would write a snapshot back
    // and undo the deletion the reset depends on
    clearTimeout(this.draftTimer);
    this.draftTimer = undefined;
    this.snapshotEpoch = undefined;
    this.drafts = {};
    this.practicedAt = {};
    this.focusSetAt = Date.now();
    this.clearOpenItem();
    this.volatileLog = [];
    this.syncUrl(HOME, "push");
    // Not persisted. The snapshot stays absent until the next real save: a
    // present-but-empty one reads to another open tab as progress to merge
    // its own old state into, not as a reset to adopt (see reconcile).
    this.set(
      {
        ...this.homeAfterReplace(),
        mem: {},
        streak: { count: 0, last: null },
        focusTrackId: null,
        clockOffset: 0,
        savedAt: null,
      },
      false,
    );
  }

  /** Another tab's import, taken in memory only. The same shape as adopting
   * a reset, and for the same reason it writes nothing: the other tab already
   * put this on disk. */
  private adoptReplacement(incoming: persistence.Snapshot) {
    this.cancelRun();
    this.endWalks();
    clearTimeout(this.draftTimer);
    this.draftTimer = undefined;
    this.snapshotEpoch = incoming.epoch;
    this.drafts = incoming.drafts;
    this.practicedAt = incoming.practicedAt;
    this.focusSetAt = incoming.focusSetAt;
    this.clearOpenItem();
    this.syncUrl(HOME, "push");
    this.set(
      {
        ...this.homeAfterReplace(),
        mem: incoming.mem,
        streak: incoming.streak,
        focusTrackId: incoming.focusTrackId,
        savedAt: incoming.savedAt ?? this.state.savedAt,
      },
      false,
    );
  }

  /** Home, with nothing of the item that was open left behind — what both a
   * reset and an import land on. Panels stay as they are: both are run from
   * settings, and their notice is shown there. */
  private homeAfterReplace(): Partial<AppState> {
    return {
      view: "home",
      conceptId: null,
      trackId: null,
      results: null,
      diagnostics: [],
      fatal: null,
      timedOut: false,
      passed: false,
      graded: false,
      outcome: null,
      sessionDone: false,
      running: false,
      exampleRunning: false,
      refreshChosen: null,
      coldAttempt: false,
      misconception: null,
      lastGain: null,
    };
  }

  dismissNotice = () => this.set({ importError: null, importNotice: null }, false);

  // ---- email capture ----
  dismissEmailPrompt = () => {
    markEmailDone("dismissed");
    this.set({ emailPromptOpen: false, emailPromptDone: true }, false);
  };
  completeEmailPrompt = () => {
    markEmailDone("submitted");
    trackEvent("email_submit");
    this.set({ emailPromptOpen: false, emailPromptDone: true }, false);
  };

  // ---- panel toggles ----
  openPrivacy = () => this.navigateTo(PRIVACY);
  openTopics = () => this.navigateTo(TOPICS);
  toggleSettings = () =>
    this.set(
      { settingsOpen: !this.state.settingsOpen, importError: null, importNotice: null },
      false,
    );
  closeSettings = () => this.set({ settingsOpen: false, resetArmed: false }, false);
  toggleMap = () => this.set({ mapOpen: !this.state.mapOpen }, false);
  closeMap = () => this.set({ mapOpen: false }, false);
  toggleHelp = () => this.set({ helpOpen: !this.state.helpOpen }, false);
  closeHelp = () => this.set({ helpOpen: false }, false);

  statusOf = (m: MemoryState | undefined) => statusOf(m, this.now());

  /**
   * How much the running challenge tells the learner about itself.
   *
   * A first pass is always fully cued — there is nothing held yet to reduce
   * cues on. Everything else follows the concept's own tier, which is why a
   * practice run on a durable concept is as blind as a review of it: the
   * question "can you still do this without being told which rule it is" does
   * not depend on who asked for the session.
   */
  cueTier = (c: Concept): StabilityTier =>
    this.state.mode === "intro" ? "learning" : tierOf(this.state.mem[c.id]);
}

export const store = new Store();

export function useStore(): AppState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
