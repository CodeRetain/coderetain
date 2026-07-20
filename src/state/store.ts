import { useSyncExternalStore } from "react";
import { CONCEPTS } from "../content/concepts";
import { norm } from "../content/parse";
import type { Concept, Item, MemoryState, Streak, TestResult } from "../types";
import {
  DAY,
  applyIntro,
  applyLapse,
  applyReviewPass,
  dueList,
  memOf,
  nextStreak,
  practiceOutcome,
  statusOf,
  type Outcome,
} from "../engine/scheduler";
import { Sandbox } from "../sandbox/runner";
import * as persistence from "./persistence";

export type View = "home" | "lesson" | "challenge";
export type Mode = "intro" | "practice" | "review";

export interface AppState {
  ready: boolean;
  view: View;
  conceptId: string | null;
  mode: Mode;
  variantIdx: number;
  hintTier: number;
  running: boolean;
  results: TestResult[] | null;
  fatal: string | null;
  timedOut: boolean;
  passed: boolean;
  outcome: Outcome | null;
  exampleOut: { text: string; color: string }[] | null;
  exampleRunning: boolean;
  mapOpen: boolean;
  helpOpen: boolean;
  wipeArmed: boolean;
  sandboxOk: boolean;
  mem: Record<string, MemoryState>;
  clockOffset: number;
  streak: Streak;
  storage: "memory" | "local";
  lastGain: { id: string; text: string } | null;
  sessionDone: boolean;
  // bumped to force the editor to re-seed its document (reset-to-stub)
  editorEpoch: number;
}

const initial = (): AppState => {
  const base: AppState = {
    ready: false,
    view: "home",
    conceptId: null,
    mode: "intro",
    variantIdx: 0,
    hintTier: 0,
    running: false,
    results: null,
    fatal: null,
    timedOut: false,
    passed: false,
    outcome: null,
    exampleOut: null,
    exampleRunning: false,
    mapOpen: false,
    helpOpen: false,
    wipeArmed: false,
    sandboxOk: true,
    mem: {},
    clockOffset: 0,
    streak: { count: 0, last: null },
    storage: "memory",
    lastGain: null,
    sessionDone: false,
    editorEpoch: 0,
  };
  return base;
};

class Store {
  state = initial();
  concepts: Concept[] = CONCEPTS;
  private listeners = new Set<() => void>();
  private sandbox: Sandbox | null = null;
  // drafts are held outside reactive state so keystrokes don't re-render the app;
  // the editor pushes the live buffer here, the same way the prototype read the
  // CM doc at run time.
  private drafts: Record<string, string> = {};
  private lastRun = 0;
  private gainTimer: ReturnType<typeof setTimeout> | undefined;
  private wipeTimer: ReturnType<typeof setTimeout> | undefined;

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  getSnapshot = () => this.state;

  private emit() {
    for (const l of this.listeners) l();
  }
  private set(patch: Partial<AppState>, persist = true) {
    this.state = { ...this.state, ...patch };
    if (persist) this.persist();
    this.emit();
  }
  private persist() {
    if (this.state.storage !== "local") return;
    persistence.save({
      mem: this.state.mem,
      clockOffset: this.state.clockOffset,
      streak: this.state.streak,
      drafts: this.drafts,
    });
  }

  private inited = false;
  init() {
    if (this.inited) return; // StrictMode double-invokes effects in dev
    this.inited = true;
    if (persistence.probe()) {
      const loaded = persistence.load();
      this.state = { ...this.state, storage: "local" };
      if (loaded) {
        this.drafts = loaded.drafts;
        this.state = {
          ...this.state,
          mem: loaded.mem,
          clockOffset: loaded.clockOffset,
          streak: loaded.streak,
        };
      }
    }
    this.sandbox = new Sandbox();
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
    if (!c) return undefined;
    return this.state.mode === "review" ? c.variants[this.state.variantIdx] : c.intro;
  };
  dueList = () => dueList(this.concepts, this.state.mem, this.now());

  // ---- editor buffer plumbing ----
  draftFor(it: Item): string {
    const d = this.drafts[it.key];
    if (d != null) return d;
    return it.kind === "predict" ? "" : it.stub;
  }
  setDraft(key: string, code: string) {
    this.drafts[key] = code; // silent: no re-render
  }

  resetCode = () => {
    const it = this.item();
    if (!it || it.kind === "predict") return;
    delete this.drafts[it.key];
    this.set({
      results: null,
      passed: false,
      timedOut: false,
      editorEpoch: this.state.editorEpoch + 1,
    });
  };

  // ---- navigation ----
  openLesson = (id: string) =>
    this.set({ view: "lesson", conceptId: id, exampleOut: null, mapOpen: false });
  private enterItem(id: string, mode: Mode, vIdx: number) {
    this.set({
      view: "challenge",
      conceptId: id,
      mode,
      variantIdx: vIdx,
      hintTier: 0,
      results: null,
      fatal: null,
      timedOut: false,
      passed: false,
      outcome: null,
      sessionDone: false,
      running: false,
      mapOpen: false,
      editorEpoch: this.state.editorEpoch + 1,
    });
  }
  startChallenge = () => {
    const c = this.concept();
    if (!c) return;
    this.enterItem(c.id, memOf(this.state.mem, c.id).reps > 0 ? "practice" : "intro", 0);
  };
  reviewNow = (id: string) =>
    this.enterItem(id, "review", memOf(this.state.mem, id).vNext % 2);
  startReviews = () => {
    const q = this.dueList();
    if (!q.length) {
      this.set({ mapOpen: true }, false);
      return;
    }
    const id = q[0].id;
    this.enterItem(id, "review", memOf(this.state.mem, id).vNext % 2);
  };
  goHome = () => this.set({ view: "home", outcome: null, results: null, passed: false });
  continueAfter = () => {
    if (this.state.mode === "review" && this.dueList().length) this.startReviews();
    else this.goHome();
  };

  revealHint = (n: number) => {
    if (this.state.view !== "challenge") return;
    if (n === this.state.hintTier + 1) this.set({ hintTier: n }, false);
  };

  // ---- grading ----
  runTests = async () => {
    if (this.state.running) return;
    if (Date.now() - this.lastRun < 250) return; // crude debounce; see TODO.md
    this.lastRun = Date.now();
    const it = this.item();
    if (!it || !this.sandbox) return;
    if (it.kind === "predict") {
      await this.gradePredict(it);
      return;
    }
    const code = this.draftFor(it);
    this.set({ running: true, fatal: null, timedOut: false });
    const r = await this.sandbox.run({ mode: "tests", code, tests: it.tests });
    if (r.fatal) {
      this.set({ running: false, fatal: r.fatal, results: null });
      return;
    }
    if (r.timeout) {
      this.set({
        running: false,
        timedOut: true,
        passed: false,
        results: it.tests.map((t) => ({
          name: t.name,
          pass: false,
          error: "not run — sandbox terminated at 2s",
        })),
      });
      return;
    }
    const results = r.results || [];
    const passed = results.length > 0 && results.every((t) => t.pass);
    this.set({ running: false, results, passed });
    if (passed) this.onPass();
  };

  private async gradePredict(it: Item) {
    if (it.kind !== "predict" || !this.sandbox) return;
    const text = this.drafts[it.key] || "";
    this.set({ running: true, fatal: null, timedOut: false });
    const r = await this.sandbox.run({ mode: "exec", code: it.code });
    if (r.fatal) {
      this.set({ running: false, fatal: r.fatal });
      return;
    }
    if (r.timeout) {
      this.set({ running: false, timedOut: true, results: [] });
      return;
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
    if (passed) this.onPass();
  }

  private onPass() {
    if (this.state.sessionDone) return;
    const c = this.concept();
    if (!c) return;
    if (this.state.mode === "intro") {
      const { mem, outcome } = applyIntro(memOf(this.state.mem, c.id), this.now());
      this.commitMem(c.id, mem, outcome);
    } else if (this.state.mode === "practice") {
      this.set({ outcome: practiceOutcome(memOf(this.state.mem, c.id)), sessionDone: true });
    }
    // review waits for the hard/easy rating
  }

  rate = (easy: boolean) => {
    const s = this.state;
    if (s.sessionDone || s.mode !== "review" || !s.passed) return;
    const c = this.concept();
    if (!c) return;
    const { mem, outcome } = applyReviewPass(memOf(s.mem, c.id), { easy, now: this.now() });
    this.commitMem(c.id, mem, outcome);
    if (outcome.gain) this.flashGain(c.id, outcome.gain + " stability");
  };

  giveUp = () => {
    const s = this.state;
    if (s.mode !== "review" || s.sessionDone) return;
    const c = this.concept();
    if (!c) return;
    const { mem, outcome } = applyLapse(memOf(s.mem, c.id), this.now());
    this.commitMem(c.id, mem, outcome);
  };

  private commitMem(id: string, m: MemoryState, outcome: Outcome) {
    this.set({
      mem: { ...this.state.mem, [id]: m },
      outcome,
      sessionDone: true,
      streak: nextStreak(this.state.streak, this.now()),
    });
  }
  private flashGain(id: string, text: string) {
    this.set({ lastGain: { id, text } }, false);
    clearTimeout(this.gainTimer);
    this.gainTimer = setTimeout(() => this.set({ lastGain: null }, false), 2600);
  }

  runExample = async () => {
    const c = this.concept();
    if (!c || this.state.exampleRunning || !this.sandbox) return;
    this.set({ exampleRunning: true }, false);
    const r = await this.sandbox.run({ mode: "exec", code: c.example });
    let rows: { text: string; color: string }[];
    if (r.fatal) rows = [{ text: r.fatal, color: "#f85149" }];
    else if (r.timeout) rows = [{ text: "terminated at 2s", color: "#f85149" }];
    else {
      rows = (r.logs || []).map((t) => ({ text: t, color: "#9fb0c0" }));
      if (r.ok === false && r.error) rows.push({ text: r.error, color: "#f85149" });
    }
    this.set({ exampleRunning: false, exampleOut: rows }, false);
  };

  // ---- demo clock + wipe ----
  advance = (days: number) => this.set({ clockOffset: this.state.clockOffset + days * DAY });
  resetClock = () => this.set({ clockOffset: 0 });
  wipe = () => {
    if (!this.state.wipeArmed) {
      this.set({ wipeArmed: true }, false);
      clearTimeout(this.wipeTimer);
      this.wipeTimer = setTimeout(() => this.set({ wipeArmed: false }, false), 3000);
      return;
    }
    clearTimeout(this.wipeTimer);
    this.drafts = {};
    persistence.clear();
    this.set({
      mem: {},
      streak: { count: 0, last: null },
      clockOffset: 0,
      wipeArmed: false,
      view: "home",
      outcome: null,
      results: null,
      passed: false,
      conceptId: null,
      lastGain: null,
    });
  };

  // ---- panel toggles ----
  toggleMap = () => this.set({ mapOpen: !this.state.mapOpen }, false);
  closeMap = () => this.set({ mapOpen: false }, false);
  toggleHelp = () => this.set({ helpOpen: !this.state.helpOpen }, false);
  closeHelp = () => this.set({ helpOpen: false }, false);

  statusOf = (m: MemoryState | undefined) => statusOf(m, this.now());
}

export const store = new Store();

export function useStore(): AppState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
