import type { NamedTest, TestResult } from "../../types";
import type { RunResult } from "../runtime";

// The grading harness the framework runtimes share. This is a TypeScript port
// of the same three jobs /sandbox-worker.js does — capture console output
// under caps, format values the one way the whole app formats them, and run
// either an exec or a tests pass over learner code — differing only in what
// gets injected into scope alongside `console`.
//
// It is a port and not a reuse because WORKER_SRC is a self-contained ES5
// string for a classic worker: it cannot be imported, and the framework
// worker is a Vite-bundled module worker that cannot eval it without giving
// up its own bundling. The duplication is deliberate and it is pinned:
// harness.test.ts formats the same battery of values through both and fails
// if they ever disagree. Change one, change both.

export const MAX_LOGS = 500;
export const MAX_LOG_CHARS = 2000;

/** An AsyncFunction constructor — grading appends test code to learner code
 * and awaits the whole thing, exactly as the worker-js sandbox does. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as any;

function inner(v: unknown, d: number): string {
  if (d > 4) return "...";
  if (v === null) return "null";
  if (v === undefined) return "undefined";
  const t = typeof v;
  if (t === "number") return Object.is(v, -0) ? "-0" : String(v);
  if (t === "string") return "'" + (v as string) + "'";
  if (t === "boolean" || t === "bigint" || t === "symbol") return String(v);
  if (t === "function")
    return "[Function: " + ((v as { name?: string }).name || "anonymous") + "]";
  if (Array.isArray(v)) return "[" + v.map((x) => inner(x, d + 1)).join(", ") + "]";
  if (v instanceof Error) return v.name + ": " + v.message;
  if (t === "object") {
    const o = v as Record<string, unknown>;
    if (typeof (o as { then?: unknown }).then === "function") return "Promise { ... }";
    try {
      return (
        "{ " +
        Object.keys(o)
          .map((k) => k + ": " + inner(o[k], d + 1))
          .join(", ") +
        " }"
      );
    } catch {
      return String(v);
    }
  }
  return String(v);
}

/** How a value reads inside a log line: strings bare, everything else shown. */
export const fmt = (v: unknown): string => (typeof v === "string" ? v : inner(v, 0));
/** How a value reads in an assertion's expected/actual — strings quoted. */
export const show = (v: unknown): string => inner(v, 0);

/**
 * Structural equality for assertDeepEqual. Built-ins compare by what they
 * hold: a Date, a Set, a Map and {} all have no own keys, so keys alone
 * called each of them equal to every other. Sets and Maps match without
 * regard to order, the way assert.deepStrictEqual does. `path` is the pairs
 * being compared further up: meeting one again is a cycle closing, and
 * assumed equal there.
 */
export function deepEq(
  a: unknown,
  b: unknown,
  path: Array<[object, object]> = [],
): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null)
    return false;
  const tag = Object.prototype.toString.call(a);
  if (tag !== Object.prototype.toString.call(b)) return false;
  if (a instanceof Date) return Object.is(a.getTime(), (b as Date).getTime());
  if (a instanceof RegExp) return String(a) === String(b);
  if (path.some(([x, y]) => x === a && y === b)) return true;
  path.push([a, b]);
  const eq = sameContents(a, b, tag, path);
  path.pop();
  return eq;
}

function sameContents(
  a: object,
  b: object,
  tag: string,
  path: Array<[object, object]>,
): boolean {
  if (tag === "[object Set]" || tag === "[object Map]") {
    const x = Array.from(a as Set<unknown>);
    const y = Array.from(b as Set<unknown>);
    if (x.length !== y.length) return false;
    const used: boolean[] = [];
    return x.every((v) => {
      const i = y.findIndex((w, j) => !used[j] && deepEq(v, w, path));
      if (i < 0) return false;
      used[i] = true;
      return true;
    });
  }
  if (Array.isArray(a)) {
    const y = b as unknown[];
    if (a.length !== y.length) return false;
    return a.every((v, i) => deepEq(v, y[i], path));
  }
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const ka = Object.keys(x);
  const kb = Object.keys(y);
  if (ka.length !== kb.length) return false;
  return ka.every(
    (k) => Object.prototype.hasOwnProperty.call(y, k) && deepEq(x[k], y[k], path),
  );
}

export interface HarnessConsole {
  log(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
  debug(...args: unknown[]): void;
}

/** Console capped on both axes: a logging loop can allocate faster than the
 * host's terminate fires, and a million rows freezes the UI on arrival. */
export function mkConsole(logs: string[]): HarnessConsole {
  let capped = false;
  const push = (...args: unknown[]) => {
    if (logs.length >= MAX_LOGS) {
      if (!capped) {
        capped = true;
        logs.push("... output truncated at " + MAX_LOGS + " lines");
      }
      return;
    }
    let line = args.map(fmt).join(" ");
    if (line.length > MAX_LOG_CHARS)
      line = line.slice(0, MAX_LOG_CHARS) + "... (truncated)";
    logs.push(line);
  };
  return { log: push, info: push, warn: push, error: push, debug: push };
}

export const errStr = (e: unknown): string =>
  e instanceof Error ? e.name + ": " + e.message : "threw: " + show(e);

interface AssertFailure {
  __a: 1;
  actual: string;
  expected: string;
  label: string | null;
}

const isAssertFailure = (e: unknown): e is AssertFailure =>
  typeof e === "object" && e !== null && (e as { __a?: unknown }).__a === 1;

export function makeAsserts() {
  const fail = (actual: unknown, expected: unknown, label?: string): never => {
    throw {
      __a: 1,
      actual: show(actual),
      expected: show(expected),
      label: label || null,
    } as AssertFailure;
  };
  return {
    assertEqual: (actual: unknown, expected: unknown, label?: string) => {
      if (!Object.is(actual, expected)) fail(actual, expected, label);
    },
    assertDeepEqual: (actual: unknown, expected: unknown, label?: string) => {
      if (!deepEq(actual, expected)) fail(actual, expected, label);
    },
  };
}

/** Let queued microtasks and timers land before a run is called finished —
 * effects, watchers and scheduler flushes routinely sit behind one. */
const flush = (): Promise<void> =>
  new Promise<void>((r) => setTimeout(r, 30)).then(
    () => new Promise<void>((r) => setTimeout(r, 0)),
  );

/** Everything a framework contributes to the learner's scope, by name. Each
 * key becomes a parameter of the compiled function, so the names are the
 * lesson's public vocabulary — keep them small and real. */
export type Globals = Record<string, unknown>;

/**
 * What a framework binding hands the harness for one run. `globals` is the
 * scope; `reset` tears down whatever the previous item mounted so a tests
 * pass — which runs the learner's code once per named check — starts each
 * check from a clean renderer rather than inheriting the last one's tree.
 */
export interface FrameworkBinding {
  globals: Globals;
  reset(): void;
}

async function invoke(
  binding: FrameworkBinding,
  source: string,
  console: HarnessConsole,
  extra: Globals,
) {
  binding.reset();
  const scope: Globals = { console, ...binding.globals, ...extra };
  const names = Object.keys(scope);
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const fn = new AsyncFunction(...names, '"use strict";\n' + source);
  await fn(...names.map((n) => scope[n]));
  await flush();
}

/** The slice of a payload the harness itself grades — FwPayload and
 * DomPayload both satisfy it; which runtime booted underneath is the
 * binding's business, not the harness's. */
export type HarnessPayload = {
  mode: "exec" | "tests";
  code: string;
  tests: NamedTest[];
};

/**
 * Grade one submission against a booted runtime. Mirrors the worker-js
 * contract exactly: exec resolves `{ ok, logs, error }`, tests resolves one
 * row per named check with the learner's code re-executed ahead of each. It
 * never throws — a runtime blowing up is a failed row or a failed run, not
 * a rejected promise.
 */
export async function runHarness(
  payload: HarnessPayload,
  binding: FrameworkBinding,
): Promise<RunResult> {
  if (payload.mode === "exec") {
    const logs: string[] = [];
    try {
      await invoke(binding, payload.code, mkConsole(logs), {});
      return { ok: true, logs };
    } catch (err) {
      return { ok: false, logs, error: errStr(err) };
    }
  }

  const results: TestResult[] = [];
  for (const t of payload.tests as NamedTest[]) {
    const logs: string[] = [];
    const a = makeAsserts();
    try {
      await invoke(binding, payload.code + "\n;\n" + t.code, mkConsole(logs), {
        assertEqual: a.assertEqual,
        assertDeepEqual: a.assertDeepEqual,
      });
      results.push({ name: t.name, pass: true, logs });
    } catch (err) {
      if (isAssertFailure(err)) {
        results.push({
          name: t.name,
          pass: false,
          expected: err.expected,
          actual: err.actual,
          label: err.label,
          logs,
        });
      } else {
        results.push({ name: t.name, pass: false, error: errStr(err), logs });
      }
    }
  }
  return { results };
}
