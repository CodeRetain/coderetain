// Vue starter track. Same calibration rules as tracks/js.ts: every stub
// fails its suite, every solution passes, every predict matches real output.
// The worker has no Vue, no DOM, no imports — reactivity challenges ship a
// compact "do not edit" harness (mini @vue/reactivity: ref/reactive via
// Proxy with deep tracking, lazy cached computed, auto-tracking watchEffect,
// watch, toRefs, shallowRef). Concepts 13-17 flush effects synchronously
// (Vue's flush: 'sync') and say so wherever timing is visible; concept 18
// ships the real microtask batching queue plus nextTick.
import type { Concept } from '../../types';
import { D, H, L, O, P, T } from '../parse';

// The harness the items above ship inline, factored into the pieces an item
// actually needs. Same code, same semantics — assembled rather than retyped.
const V_CORE = `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}`;

const V_REF = `function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}`;

const V_SHALLOW = `function shallowRef(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}`;

const V_REACTIVE = `const proxies = new WeakMap();
function reactive(obj) {
  if (proxies.has(obj)) return proxies.get(obj);
  const p = new Proxy(obj, {
    get(t, k, r) { track(t, k); const v = Reflect.get(t, k, r); return v && typeof v === 'object' ? reactive(v) : v; },
    set(t, k, v, r) { const old = t[k], ok = Reflect.set(t, k, v, r); if (old !== v) trigger(t, k); return ok; },
  });
  proxies.set(obj, p);
  return p;
}`;

const V_EFFECT = `function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}`;

const V_WATCH = `function watch(source, cb, opts) {
  const getter = typeof source === 'function' ? source : () => source.value;
  let oldVal;
  const job = () => { const newVal = read(); if (newVal !== oldVal) { const prev = oldVal; oldVal = newVal; cb(newVal, prev); } };
  function read() { const p = activeEffect; activeEffect = job; try { return getter(); } finally { activeEffect = p; } }
  oldVal = read();
  if (opts && opts.immediate) cb(oldVal, undefined);
}`;

const V_BATCHED = `// Mini @vue/reactivity harness (real Vue batching: microtask flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
let queue = new Set(); let flushing = null;
function queueJob(job) {
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { const jobs = Array.from(queue); queue.clear(); flushing = null; jobs.forEach((j) => j()); });
}
function nextTick() { return flushing || Promise.resolve(); }
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach(queueJob);
}
${V_REF}
${V_EFFECT}`;

const V_END = '// -- end harness --';

// Faithful on both counts, which the two simpler harnesses above are not when
// combined: computed invalidation is synchronous (a computed is not a job),
// while effects are batched onto one microtask and nextTick awaits that flush.
const V_COMPUTED = `function computed(getter) {
  let dirty = true, cache;
  const invalidate = () => { if (!dirty) { dirty = true; trigger(c, 'value'); } };
  const c = {
    get value() {
      track(c, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cache = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cache;
    },
  };
  return c;
}`;

const V_QUEUE = `let queue = new Set(); let flushing = null;
function queueJob(job) {
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { const jobs = Array.from(queue); queue.clear(); flushing = null; jobs.forEach((j) => j()); });
}
function nextTick() { return flushing || Promise.resolve(); }
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = scheduled; try { fn(); } finally { activeEffect = prev; } };
  const scheduled = () => queueJob(run); // subscribers get this: it defers
  run();
}`;

const H_REF = [V_CORE, V_REF, V_EFFECT, V_END].join('\n');
const H_MIXED = [V_CORE, V_REF, V_COMPUTED, V_QUEUE, V_END].join('\n');
const H_REACTIVE = [V_CORE, V_REACTIVE, V_EFFECT, V_END].join('\n');
const H_WATCH = [V_CORE, V_REF, V_WATCH, V_END].join('\n');
const H_SHALLOW = [V_CORE, V_SHALLOW, V_EFFECT, V_END].join('\n');
const H_BATCHED = [V_BATCHED, V_END].join('\n');

export const VUE_CONCEPTS: Concept[] = [
  // ── 13 · ref & .value ─────────────────────────────────────────
  {
    id: 'v-ref', num: '13', track: 'vue', title: 'ref, .value, and losing it',
    short: 'The box, the wire, and the copies that quietly go stale.',
    meta: {
      prerequisites: [],
      objectives: [
        'Read and write through .value instead of copying it out',
        'Tell a live ref read from a frozen snapshot',
        'Explain why reassigning the binding strands every consumer',
      ],
      difficulty: 'foundational',
      runtime: 'worker-js',
      tags: ['vue', 'ref', 'reactivity'],
    },
    lessonTitle: 'A ref is a box; .value is the wire',
    lessonBody: L([
      { model: "The ref is the box; `.value` is the live wire. Copy the value out and you hold a photocopy; reassign the binding and you hold a different box." },
      "`ref(v)` returns an object with one tracked property. Reading `count.value` registers whoever is currently watching; writing it notifies them. Templates unwrap refs automatically — script does not. In script the ref is the box and `.value` is the live wire; everything else is a copy:",
      { code: `const count = ref(0);
const live = () => count.value;  // holds the box, reads late -- tracks updates
const n = count.value;           // copied the number out -- frozen at 0
count.value = 9;
live();  // → 9
n;       // → 0   (the copy never hears about updates)` },
      "Copying out is snapshotting: `const n = count.value` moves the number, not the wire. Passing `count.value` into a function does the same thing, because parameters always snapshot. This is the JS closures lesson wearing Vue clothes: capture the binding (the ref) for live reads, copy the value for frozen ones.",
      { pitfall: "Replacing the box is the silent version", paras: [
        "`count = ref(0)` or `count += 1` reassigns the *local binding* — consumers holding the original ref keep reading the original ref. With `const` you at least get a TypeError; with `let` you get silence and a dead view — the worse of the two. Mutate through `.value`, never the binding.",
      ] },
      { deepdive: "Why a box at all", paras: [
        "Proxies can only wrap objects — a bare number offers nothing to intercept. The box is Vue's answer: `ref` is a one-property object whose `value` getter records the reading effect in a subscriber set and whose setter notifies that set. Track on get, trigger on set — the entire reactivity contract, implemented on a single property.",
        "Template auto-unwrap is sugar over the same box: the render function the compiler emits reads `.value` for you, and that read is itself a tracked get — exactly why the component re-renders when the ref moves. The box never disappears; script just makes you hold it yourself.",
      ] },
      "For every ref access, decide: read-late (pass the ref around, `.value` at use time — reads track updates) or read-now (copy `.value` out — deliberately frozen).",
    ]),
    example: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach((f) => f()); } } };
}
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
// -- end harness --

const count = ref(1);
watchEffect(() => console.log('effect reads:', count.value));
count.value = 2; // tracked write -> effect re-runs

const snap = count.value; // copies the number out of the box
count.value = 3;
console.log('ref is at', count.value, '/ snapshot still', snap);

const alias = count; // same box, second name
alias.value = 4;
console.log('one box, two names:', count.value);`,
    intro: {
      key: 'v-ref.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the counter composable', fileLabel: 'use-counter.js',
      paras: P([
        "`useCounter(start)` has two `.value` slips. First, `report()` serves a string built once at setup: `count.value` was copied out and frozen there, which is the stale-snapshot bug from the closures lesson in Vue clothes. Second, `reset()` assigns a whole new ref to a `const` binding — a TypeError at runtime, and even with `let` it would strand every consumer still holding the old box.",
        "Fix both. All reads and writes go through `.value` on the one ref created at setup; the returned shape stays `{ count, inc, reset, report }`.",
      ]),
      stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
// -- end harness --

function useCounter(start) {
  const count = ref(start);
  const summary = 'count is ' + count.value;
  function inc() { count.value += 1; }
  function reset() { count = ref(start); }
  function report() { return summary; }
  return { count, inc, reset, report };
}`,
      solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
// -- end harness --

function useCounter(start) {
  const count = ref(start);
  function inc() { count.value += 1; }
  function reset() { count.value = start; }
  function report() { return 'count is ' + count.value; }
  return { count, inc, reset, report };
}`,
      tests: [
        T('inc() moves count.value', "const c = useCounter(3); c.inc(); assertEqual(c.count.value, 4);"),
        T('report() reflects the current count', "const c = useCounter(3); c.inc(); assertEqual(c.report(), 'count is 4');"),
        T('report() works right after creation', "assertEqual(useCounter(7).report(), 'count is 7');"),
        T('reset() returns the count to start', "const c = useCounter(2); c.inc(); c.inc(); c.reset(); assertEqual(c.count.value, 2, 'after reset');"),
        T('subscribers stay wired through inc and reset', "const c = useCounter(1); const seen = []; watchEffect(() => seen.push(c.count.value)); c.inc(); c.reset(); assertEqual(seen.join('|'), '1|2|1');"),
      ],
      hints: [
        H('Nudge', ["When is the `summary` string built — once, or per call? And what exactly does `count = ref(start)` reassign: the box's contents, or the name `count`?"]),
        H('Approach', ["Build the report string inside `report()`, reading `count.value` at call time. Reset by writing through the wire — `count.value = start` — so every holder of the ref, including subscribers, sees it."]),
        H('Solution', ["One ref for the composable's lifetime; every read and write goes through `.value`. Nothing is copied at setup, so nothing can go stale."],
          `function useCounter(start) {
  const count = ref(start);
  function inc() { count.value += 1; }
  function reset() { count.value = start; }
  function report() { return 'count is ' + count.value; }
  return { count, inc, reset, report };
}`),
      ],
    },
    variants: [
      {
        key: 'v-ref.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: boxes and snapshots', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "One simplification: this harness re-runs effects synchronously on each write (Vue's `flush: 'sync'`). Default Vue batches them to the microtask — that story is concept 18.",
        ]),
        code: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach((f) => f()); } } };
}
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
// -- end harness --

const count = ref(1);
const snap = count.value;
count.value = 5;
console.log('ref:', count.value, '| snapshot:', snap);

function label(v) { return 'value ' + v; }
const frozen = label(count.value);
watchEffect(() => console.log('effect:', label(count.value)));
count.value = 9;
console.log('frozen:', frozen);`,
        expected: ['ref: 5 | snapshot: 1', 'effect: value 5', 'effect: value 9', 'frozen: value 5'],
        tests: [],
        hints: [
          H('Nudge', ["Separate the wires from the copies: `snap` and `frozen` are numbers-at-a-moment; the effect holds the ref itself."]),
          H('Approach', ["`snap` copied `1` before the write to `5`. `label(count.value)` passes a snapshot too — parameters copy. The effect reads `count.value` inside its body, so it runs once now and re-runs on the write to `9`."]),
          H('Solution', ["Copies stay where they were taken: `snapshot: 1`, `frozen: value 5`. Live reads track: the effect prints `value 5` immediately and `value 9` after the last write."],
            `ref: 5 | snapshot: 1
effect: value 5
effect: value 9
frozen: value 5`),
        ],
      },
      {
        key: 'v-ref.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the frozen status line', fileLabel: 'status-line.js',
        paras: P([
          "`statusLine(session)` should always report who is signed in. The first test passes; the rest fail — the line keeps naming whoever was signed in when it was wired up.",
          "One line snapshots where it should stay live. Find it. `createSession` is fine; keep the returned function shape.",
        ]),
        stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
// -- end harness --

function createSession() {
  const user = ref('guest');
  return { user, login: (name) => { user.value = name; } };
}

function statusLine(session) {
  const who = session.user.value;
  return () => 'signed in as ' + who;
}`,
        solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
// -- end harness --

function createSession() {
  const user = ref('guest');
  return { user, login: (name) => { user.value = name; } };
}

function statusLine(session) {
  return () => 'signed in as ' + session.user.value;
}`,
        tests: [
          T('shows the current user at creation', "const s = createSession(); const line = statusLine(s); assertEqual(line(), 'signed in as guest');"),
          T('tracks a login made after wiring', "const s = createSession(); const line = statusLine(s); s.login('ada'); assertEqual(line(), 'signed in as ada');"),
          T('tracks every login, not just the first', "const s = createSession(); const line = statusLine(s); s.login('ada'); assertEqual(line(), 'signed in as ada', 'first'); s.login('grace'); assertEqual(line(), 'signed in as grace', 'second');"),
          T('two sessions keep separate lines', "const a = createSession(), b = createSession(); const la = statusLine(a), lb = statusLine(b); a.login('ada'); assertEqual(la(), 'signed in as ada', 'a'); assertEqual(lb(), 'signed in as guest', 'b');"),
        ],
        hints: [
          H('Nudge', ["When does `session.user.value` actually get read — once at wiring, or on every call to the returned function?"]),
          H('Approach', ["`const who = session.user.value` copies the string out of the ref; the closure then serves the copy forever. Keep the ref, unwrap at the last moment: read `.value` inside the returned function."]),
          H('Solution', ["Delete the snapshot line and read through the wire at call time. This is the closures stale-poller bug with a ref where the store used to be — pass refs around, `.value` at use time."],
            `function statusLine(session) {
  return () => 'signed in as ' + session.user.value;
}`),
        ],
      },
      {
        key: 'v-ref.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: the box printed vs the number read', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "A ref and the number inside it print very differently — and dropping the ref straight into arithmetic does not throw, it just does the wrong thing quietly.",
        ]),
        code: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach((f) => f()); } } };
}
// -- end harness --

const count = ref(10);
console.log('typeof count:', typeof count);
console.log('logged bare:', count);
console.log('logged .value:', count.value);

const doubled = count + 1; // forgot .value: arithmetic on the box itself
console.log('count + 1 (no .value):', doubled);

const total = count.value + 1; // correct: arithmetic on the number
console.log('count.value + 1:', total);`,
        expected: [
          'typeof count: object',
          'logged bare: { value: 10 }',
          'logged .value: 10',
          'count + 1 (no .value): [object Object]1',
          'count.value + 1: 11',
        ],
        tests: [],
        hints: [
          H('Nudge', ["`count` is the box; `count.value` is the number inside it. What does each one actually look like to `console.log` — and to `+`?"]),
          H('Approach', ["Logging `count` shows the box itself: an object with one property. `count + 1` never unwraps that box — JS coerces the object to a string for `+`, so it concatenates instead of adding. Only `count.value + 1` reaches the number."]),
          H('Solution', ["The bare ref prints as its own shape, `{ value: 10 }`; `.value` alone prints the number. Arithmetic on the box coerces it to `'[object Object]'` and concatenates; arithmetic on `.value` adds. Forgetting `.value` here doesn't crash — it silently becomes string math."],
            `typeof count: object
logged bare: { value: 10 }
logged .value: 10
count + 1 (no .value): [object Object]1
count.value + 1: 11`),
        ],
      },
      {
        key: 'v-ref.v4', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: moving the value or moving the name', fileLabel: 'read-only',
        paras: P([
          "A ref is a box, modeled here as a plain object with a `value` property, plus a list of watchers that re-read whichever box they were handed.",
          "The two versions differ on one line: how the update is applied. Read both, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — write through .value',
          code: `const makeBox = (v) => ({ value: v });
const watchers = [];
const watch = (box, fn) => watchers.push(() => fn(box.value));

let box = makeBox(1);
const holder = box; // a second name for the same box
watch(holder, (v) => console.log('watcher sees', v));

box.value = 2; // the update

watchers.forEach((w) => w());
console.log('holder reads', holder.value);`,
        },
        b: {
          label: 'version B — reassign the binding',
          code: `const makeBox = (v) => ({ value: v });
const watchers = [];
const watch = (box, fn) => watchers.push(() => fn(box.value));

let box = makeBox(1);
const holder = box; // a second name for the same box
watch(holder, (v) => console.log('watcher sees', v));

box = makeBox(2); // the update

watchers.forEach((w) => w());
console.log('holder reads', holder.value);`,
        },
        options: [
          O('b-strands', "A's watcher sees `2` and B's still sees `1`. Writing `.value` changes the box everyone is holding; assigning `box` only repoints that one name, leaving `holder` and the watcher on the original box.", true),
          O('same', "Both print `2` twice. `box` and `holder` refer to the same ref, so updating either the property or the binding updates what both names see."),
          O('b-throws', "B throws. `box` is holding a box the watcher captured, so replacing it while a watcher is registered is what Vue's \"cannot reassign a ref\" error is about."),
          O('a-stale', "A's watcher sees `1` and B's sees `2`. The watcher captured `box.value` when it was registered, so only a brand-new box can deliver a new value to it."),
        ],
        explain: D([
          "`watch(holder, ...)` captured the *box* — the object — and reads `.value` off it whenever it runs. In A the update writes into that object, so the watcher and `holder` both observe `2`. In B the update creates a different object and points the local name `box` at it; the original box is untouched, and everything still holding it reads `1` forever.",
          "This is the failure that has no error message. A `const` ref at least throws when you assign to it — Vue's own \"cannot reassign\" complaint is a linting-level courtesy. Declare it `let`, as here, and reassignment is perfectly legal JavaScript that silently strands every consumer, watcher, and template that took the original box. The view stops updating and nothing anywhere reports a problem.",
          "The `a-stale` option inverts it by assuming the watcher snapshotted the number. It didn't: `fn(box.value)` runs the read at call time, off a reference it holds. That is the whole design — the box exists so that a number, which cannot be tracked, can be reached through something that can.",
          "The rule: mutate through `.value`, never through the binding. If you find yourself wanting to replace the box — to swap in a whole new object, say — write that object into `.value` instead, so the identity everyone is holding survives.",
        ], `count.value = next;   // everyone holding this box sees it
count = ref(next);    // a new box; the old one keeps its watchers`),
        tests: [],
        hints: [
          H('Nudge', ["`holder` was assigned before the update, and it never changes after that. Ask which object `holder` is pointing at once each version's update line has run."]),
          H('Approach', ["The watcher closed over the box object it was given and re-reads `.value` each time it runs. A's update writes into that object. B's update leaves that object alone and repoints the name `box` at a new one — so `holder`, the watcher, and `box` no longer agree on which box is which."]),
          H('Solution', ["The claim that holds is the first: A reaches the watcher, B strands it. Nothing throws in B — that is what makes it the worse bug."]),
        ],
      },
      {
        key: 'v-ref.v5', kind: 'write', kindLabel: 'implement', title: 'Write: useToggle, from spec', fileLabel: 'use-toggle.js',
        paras: P([
          "Implement `useToggle(initial)`. It returns `{ state, toggle, on, off }`, where `state` is the ref itself so consumers stay wired to it, `toggle()` flips the boolean, and `on()`/`off()` force it either way.",
          "Every read and write goes through `.value` on the one ref created at setup. Consumers hold that ref, so anything that replaces it — or works from a copy of its value — leaves them watching a box nothing writes to any more.",
          "A watcher registered before the first change must observe every change after it. That test is the whole point.",
        ]),
        stub: H_REF + `

function useToggle(initial) {
  const state = ref(initial);
  let current = state.value; // copied out at setup
  return {
    state: state,
    toggle() { current = !current; },
    on() { current = true; },
    off() { current = false; },
  };
}`,
        solution: H_REF + `

function useToggle(initial) {
  const state = ref(initial);
  return {
    state: state,
    toggle() { state.value = !state.value; },
    on() { state.value = true; },
    off() { state.value = false; },
  };
}`,
        tests: [
          T('state starts at the initial value', "const t = useToggle(false); assertEqual(t.state.value, false, 'false'); assertEqual(useToggle(true).state.value, true, 'true');"),
          T('toggle flips, and flips back', "const t = useToggle(false); t.toggle(); assertEqual(t.state.value, true, 'once'); t.toggle(); assertEqual(t.state.value, false, 'twice');"),
          T('on and off force the value', "const t = useToggle(false); t.on(); assertEqual(t.state.value, true, 'on'); t.on(); assertEqual(t.state.value, true, 'on again'); t.off(); assertEqual(t.state.value, false, 'off');"),
          T('a watcher sees every change', "const t = useToggle(false); const seen = []; watchEffect(() => seen.push(t.state.value)); t.toggle(); t.toggle(); t.on(); assertDeepEqual(seen, [false, true, false, true]);"),
          T('two toggles are independent', "const a = useToggle(false), b = useToggle(false); a.toggle(); assertEqual(a.state.value, true, 'a'); assertEqual(b.state.value, false, 'b');"),
          T('the returned ref is the one that moves', "const t = useToggle(false); const held = t.state; t.on(); assertEqual(held.value, true);"),
        ],
        hints: [
          H('Nudge', ["`let current = state.value` copies the boolean out of the box at setup. After that, what does writing `current` change about the box?"]),
          H('Approach', ["Delete the copy and operate on the ref directly: `state.value = !state.value`, `state.value = true`, `state.value = false`. Each write goes through the setter, which is the only thing that notifies watchers."]),
          H('Solution', ["Three one-line bodies, all writing through `.value`. There is no second source of truth to keep in sync because there is no second source of truth."],
            `function useToggle(initial) {
  const state = ref(initial);
  return {
    state: state,
    toggle() { state.value = !state.value; },
    on() { state.value = true; },
    off() { state.value = false; },
  };
}`),
        ],
        debrief: D([
          "Routing all three through a single writer is worth considering the moment this grows. `set(next)` becomes the one place a write happens, and `toggle`, `on`, and `off` become thin callers — so validation, logging, or a guard against redundant writes gets added once instead of three times.",
          "The cost is a layer of indirection over three lines that were already obvious, and an extra key on the returned object that consumers can now reach for. Below about four writers it is ceremony; past that it is the thing you wish you had done. The signal to watch for is the second time you have to change the same rule in more than one body.",
          "Either way, notice what stays fixed: `state` is handed out as the ref, not as `state.value`. Returning the unwrapped boolean would give consumers a number-shaped photocopy and no way to hear about the next change — which is the same stranding the compare item in this concept walks through, arrived at from the other direction.",
        ], H_REF + `

function useToggle(initial) {
  const state = ref(initial);
  const set = (next) => { state.value = next; }; // one writer
  return {
    state: state,
    set: set,
    toggle: () => set(!state.value),
    on: () => set(true),
    off: () => set(false),
  };
}`),
      },
    ],
  },
  // ── 14 · Destructuring reactive state ─────────────────────────
  {
    id: 'v-destructure', num: '14', track: 'vue', title: 'Where destructuring kills reactivity',
    short: 'Why const { count } = state goes dead, and the toRefs escape hatch.',
    meta: {
      prerequisites: ['v-ref'],
      objectives: [
        'Explain why destructuring a reactive object hands you dead primitives',
        'Keep bindings wired with toRefs or by reading through the proxy',
        "State where Vue 3.5 makes destructured defineProps reactive — and where it doesn't",
      ],
      difficulty: 'intermediate',
      runtime: 'worker-js',
      tags: ['vue', 'reactive', 'destructuring'],
    },
    lessonTitle: 'Destructuring reads once — and the wire is cut',
    lessonBody: L([
      { model: "Tracking lives in the proxy's property get. Destructuring performs that get once, then hands you a dead primitive — the wire is cut at the `=`." },
      "`reactive(obj)` hands back a Proxy; the tracking lives in the property get on that proxy. `state.count` inside an effect subscribes the effect. `const { count } = state` performs that same get exactly once, at destructure time, and binds a plain number. Watch the gets themselves — a counting proxy makes the mechanism visible. When does the read happen?",
      { code: `let gets = 0;
const state = new Proxy({ count: 0 }, {
  get(t, k) { gets++; return t[k]; },
});
const { count } = state;
console.log('gets after destructure ->', gets);
state.count = 99;
console.log('local count            ->', count);
console.log('gets after mutation    ->', gets);`,
        expected: ['gets after destructure -> 1', 'local count            -> 0', 'gets after mutation    -> 1'] },
      "One get, at the `=` — and never again. That is all Vue's tracking has to work with, so nothing done to `count` afterward involves the proxy. Spreading is destructuring in bulk: `{ ...state }` reads every property once and builds a dead plain object.",
      { pitfall: "The dead computed gives no warning", paras: [
        "A `computed` over destructured primitives evaluates once, registers zero dependencies, and is frozen forever — verified against real Vue: `computed(() => count * 10)` after destructuring serves its first value for good. No warning; it just never updates again.",
      ] },
      "`toRefs(state)` is the escape hatch: it mints one ref per key whose `.value` reads and writes go through the proxy. Those refs you can destructure, return from composables, and pass around freely — they stay wired both directions. The alternative is just as good: keep the proxy and read `state.count` inside the computed or effect, where the get is live.",
      { deepdive: "What `toRefs` actually mints", paras: [
        "A ref from `toRefs(state)` holds no value of its own. It is a forwarding object: its `value` getter performs `state.count` — a live proxy get, at read time — and its setter performs the matching proxy set. The wire holds because the get moved from destructure time to use time; that one-line relocation is the entire fix.",
        "The cost is honesty about what you hold: a forwarding ref is only as alive as its source. `toRefs` over a plain object forwards to dead storage — reads and writes work, nothing ever notifies, and Vue warns in dev (verified against vue 3.5.40). It relocates the get; it cannot invent tracking that was never there.",
      ] },
      "One carve-out, and it is the compiler's doing, not the proxy's: since Vue 3.5, props destructured from `defineProps` stay reactive inside the same `<script setup>` block. `const { count } = defineProps(...)` looks like the dead pattern above, but the compiler rewrites every later use of `count` into `props.count` — the get moves to use time, so the wire holds. The scope is exactly that: destructured props, used in that block. Step outside it and the exception ends. Pass such a binding into a `watch` source or a plain function and you are handing over a value again — wrap it in a getter, `() => count`. And destructuring your own `reactive()` state still cuts the wire exactly as above.",
      "Decision rule: a reactive property may only cross a boundary as a proxy or as a ref — never as a primitive. If you want destructuring syntax, destructure `toRefs(state)`, not `state`; destructured `defineProps` is the one compiler-kept exception, and only inside its own `<script setup>`.",
    ]),
    example: `// -- mini reactivity (Vue semantics) -- do not edit --
let AE = null; const depMap = new WeakMap();
function track(t, k) { if (!AE) return; let d = depMap.get(t); if (!d) depMap.set(t, (d = new Map())); let s = d.get(k); if (!s) d.set(k, (s = new Set())); s.add(AE); }
function trigger(t, k) { const d = depMap.get(t), s = d && d.get(k); if (s) Array.from(s).forEach((f) => f()); }
function reactive(o) {
  return new Proxy(o, {
    get(t, k, r) { track(t, k); return Reflect.get(t, k, r); },
    set(t, k, v, r) { const old = t[k], ok = Reflect.set(t, k, v, r); if (old !== v) trigger(t, k); return ok; },
  });
}
function toRefs(state) {
  const out = {};
  Object.keys(state).forEach((k) => { out[k] = { get value() { return state[k]; }, set value(v) { state[k] = v; } }; });
  return out;
}
// -- end harness --

const state = reactive({ count: 0 });
const { count } = state; // one tracked read, then a dead number
const wired = toRefs(state);

state.count = 5;
console.log('proxy:', state.count, '| destructured:', count, '| toRef:', wired.count.value);

wired.count.value = 9; // writes go back through the proxy
console.log('after a ref write, the proxy sees', state.count);`,
    intro: {
      key: 'v-destructure.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the dead badge', fileLabel: 'use-badge.js',
      paras: P([
        "`useBadge(inbox)` renders a label like `ada: 2 unread`. It renders once and never again: the composable destructures `inbox.state`, so `unread` and `user` are plain copies taken at setup. The `computed` over them evaluates once, tracks nothing, and freezes.",
        "Fix `useBadge` so the label stays live. `toRefs` keeps the destructuring syntax; reading `inbox.state.unread` directly inside the computed also passes. `createInbox` is the store and stays as is.",
      ]),
      stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
const proxies = new WeakMap();
function reactive(obj) {
  if (proxies.has(obj)) return proxies.get(obj);
  const p = new Proxy(obj, {
    get(t, k, r) { track(t, k); const v = Reflect.get(t, k, r); return v && typeof v === 'object' ? reactive(v) : v; },
    set(t, k, v, r) { const old = t[k], ok = Reflect.set(t, k, v, r); if (old !== v) trigger(t, k); return ok; },
  });
  proxies.set(obj, p);
  return p;
}
function computed(getter) {
  let dirty = true, cache;
  const invalidate = () => { if (!dirty) { dirty = true; trigger(c, 'value'); } };
  const c = {
    get value() {
      track(c, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cache = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cache;
    },
  };
  return c;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
function toRefs(state) {
  const out = {};
  Object.keys(state).forEach((k) => { out[k] = { get value() { return state[k]; }, set value(v) { state[k] = v; } }; });
  return out;
}
// -- end harness --

// The store. Do not edit.
function createInbox() {
  const state = reactive({ unread: 2, user: 'ada' });
  return {
    state,
    receive: () => { state.unread += 1; },
    readAll: () => { state.unread = 0; },
    switchUser: (name) => { state.user = name; },
  };
}

function useBadge(inbox) {
  const { unread, user } = inbox.state;
  const label = computed(() => user + ': ' + unread + ' unread');
  return { label };
}`,
      solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
const proxies = new WeakMap();
function reactive(obj) {
  if (proxies.has(obj)) return proxies.get(obj);
  const p = new Proxy(obj, {
    get(t, k, r) { track(t, k); const v = Reflect.get(t, k, r); return v && typeof v === 'object' ? reactive(v) : v; },
    set(t, k, v, r) { const old = t[k], ok = Reflect.set(t, k, v, r); if (old !== v) trigger(t, k); return ok; },
  });
  proxies.set(obj, p);
  return p;
}
function computed(getter) {
  let dirty = true, cache;
  const invalidate = () => { if (!dirty) { dirty = true; trigger(c, 'value'); } };
  const c = {
    get value() {
      track(c, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cache = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cache;
    },
  };
  return c;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
function toRefs(state) {
  const out = {};
  Object.keys(state).forEach((k) => { out[k] = { get value() { return state[k]; }, set value(v) { state[k] = v; } }; });
  return out;
}
// -- end harness --

// The store. Do not edit.
function createInbox() {
  const state = reactive({ unread: 2, user: 'ada' });
  return {
    state,
    receive: () => { state.unread += 1; },
    readAll: () => { state.unread = 0; },
    switchUser: (name) => { state.user = name; },
  };
}

function useBadge(inbox) {
  const { unread, user } = toRefs(inbox.state);
  const label = computed(() => user.value + ': ' + unread.value + ' unread');
  return { label };
}`,
      tests: [
        T('label renders the initial state', "const inbox = createInbox(); const b = useBadge(inbox); assertEqual(b.label.value, 'ada: 2 unread');"),
        T('new mail updates the label', "const inbox = createInbox(); const b = useBadge(inbox); assertEqual(b.label.value, 'ada: 2 unread', 'before'); inbox.receive(); assertEqual(b.label.value, 'ada: 3 unread', 'after receive');"),
        T('readAll() drops it to zero', "const inbox = createInbox(); const b = useBadge(inbox); b.label.value; inbox.readAll(); assertEqual(b.label.value, 'ada: 0 unread');"),
        T('a user switch shows up', "const inbox = createInbox(); const b = useBadge(inbox); b.label.value; inbox.switchUser('grace'); assertEqual(b.label.value, 'grace: 2 unread');"),
        T('subscribers of the label re-run on change', "const inbox = createInbox(); const b = useBadge(inbox); const seen = []; watchEffect(() => seen.push(b.label.value)); inbox.receive(); inbox.receive(); assertEqual(seen.join('|'), 'ada: 2 unread|ada: 3 unread|ada: 4 unread');"),
      ],
      hints: [
        H('Nudge', ["After `const { unread } = inbox.state`, what is `unread` — a proxy, a ref, or just the number `2`? What can the computed possibly track through it?"]),
        H('Approach', ["Either destructure `toRefs(inbox.state)` and read `.value` inside the getter, or skip destructuring and read `inbox.state.unread` in the getter directly. Both keep the get on the proxy, inside a tracking context."]),
        H('Solution', ["`toRefs` mints per-key refs wired through the proxy, so the destructured names stay live and the computed registers real dependencies."],
          `function useBadge(inbox) {
  const { unread, user } = toRefs(inbox.state);
  const label = computed(() => user.value + ': ' + unread.value + ' unread');
  return { label };
}`),
      ],
    },
    variants: [
      {
        key: 'v-destructure.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: what survives a destructure', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Track each name to its source: a get through the proxy, or a copy taken at one moment.",
        ]),
        code: `// -- mini reactivity (Vue semantics) -- do not edit --
let AE = null; const depMap = new WeakMap();
function track(t, k) { if (!AE) return; let d = depMap.get(t); if (!d) depMap.set(t, (d = new Map())); let s = d.get(k); if (!s) d.set(k, (s = new Set())); s.add(AE); }
function trigger(t, k) { const d = depMap.get(t), s = d && d.get(k); if (s) Array.from(s).forEach((f) => f()); }
function reactive(o) {
  return new Proxy(o, {
    get(t, k, r) { track(t, k); return Reflect.get(t, k, r); },
    set(t, k, v, r) { const old = t[k], ok = Reflect.set(t, k, v, r); if (old !== v) trigger(t, k); return ok; },
  });
}
function toRefs(state) {
  const out = {};
  Object.keys(state).forEach((k) => { out[k] = { get value() { return state[k]; }, set value(v) { state[k] = v; } }; });
  return out;
}
// -- end harness --

const stats = reactive({ hits: 0, tag: 'v1' });
const { hits } = stats;
const copy = { ...stats };
const live = toRefs(stats);

stats.hits = 7;
console.log('proxy:', stats.hits);
console.log('destructured:', hits);
console.log('spread copy:', copy.hits);
console.log('toRef:', live.hits.value);

live.tag.value = 'v2';
console.log('written back:', stats.tag);`,
        expected: ['proxy: 7', 'destructured: 0', 'spread copy: 0', 'toRef: 7', 'written back: v2'],
        tests: [],
        hints: [
          H('Nudge', ["For each of `hits`, `copy.hits`, and `live.hits.value`: when does the read through the proxy happen — at line 2-4, or at the `console.log`?"]),
          H('Approach', ["Destructure and spread both read once, before the write to `7` — they hold `0` forever. A toRef defers the read: `live.hits.value` gets through the proxy at log time. Its setter writes through too."]),
          H('Solution', ["Only the proxy and the toRef see `7`; the two copies stay at `0`. The ref write lands back on the proxy, so `stats.tag` is `v2`."],
            `proxy: 7
destructured: 0
spread copy: 0
toRef: 7
written back: v2`),
        ],
      },
      {
        key: 'v-destructure.v2', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: useProfile with toRefs', fileLabel: 'use-profile.js',
        paras: P([
          "`useProfile(state)` exposes `user` and `plan` as live refs plus a `summary` computed — `'ada on free'` style. The two lines that keep it reactive are blanked out as numbered comments.",
          "Replace line (1) with the destructure that stays wired, and line (2) with the derived string. Plain `const { user, plan } = state` is exactly the bug this concept is about — the tests will catch it.",
        ]),
        stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
const proxies = new WeakMap();
function reactive(obj) {
  if (proxies.has(obj)) return proxies.get(obj);
  const p = new Proxy(obj, {
    get(t, k, r) { track(t, k); const v = Reflect.get(t, k, r); return v && typeof v === 'object' ? reactive(v) : v; },
    set(t, k, v, r) { const old = t[k], ok = Reflect.set(t, k, v, r); if (old !== v) trigger(t, k); return ok; },
  });
  proxies.set(obj, p);
  return p;
}
function computed(getter) {
  let dirty = true, cache;
  const invalidate = () => { if (!dirty) { dirty = true; trigger(c, 'value'); } };
  const c = {
    get value() {
      track(c, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cache = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cache;
    },
  };
  return c;
}
function toRefs(state) {
  const out = {};
  Object.keys(state).forEach((k) => { out[k] = { get value() { return state[k]; }, set value(v) { state[k] = v; } }; });
  return out;
}
// -- end harness --

function useProfile(state) {
  /* (1) pull user and plan off the reactive state as LIVE refs */
  /* (2) summary: a computed joining them -- 'ada on free' */
  return { user, plan, summary };
}`,
        solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
const proxies = new WeakMap();
function reactive(obj) {
  if (proxies.has(obj)) return proxies.get(obj);
  const p = new Proxy(obj, {
    get(t, k, r) { track(t, k); const v = Reflect.get(t, k, r); return v && typeof v === 'object' ? reactive(v) : v; },
    set(t, k, v, r) { const old = t[k], ok = Reflect.set(t, k, v, r); if (old !== v) trigger(t, k); return ok; },
  });
  proxies.set(obj, p);
  return p;
}
function computed(getter) {
  let dirty = true, cache;
  const invalidate = () => { if (!dirty) { dirty = true; trigger(c, 'value'); } };
  const c = {
    get value() {
      track(c, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cache = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cache;
    },
  };
  return c;
}
function toRefs(state) {
  const out = {};
  Object.keys(state).forEach((k) => { out[k] = { get value() { return state[k]; }, set value(v) { state[k] = v; } }; });
  return out;
}
// -- end harness --

function useProfile(state) {
  const { user, plan } = toRefs(state);
  const summary = computed(() => user.value + ' on ' + plan.value);
  return { user, plan, summary };
}`,
        tests: [
          T('user.value reads through to the state', "const state = reactive({ user: 'ada', plan: 'free' }); const p = useProfile(state); assertEqual(p.user.value, 'ada');"),
          T('summary joins the live values', "const state = reactive({ user: 'ada', plan: 'free' }); const p = useProfile(state); assertEqual(p.summary.value, 'ada on free');"),
          T('state mutations reach both refs and summary', "const state = reactive({ user: 'ada', plan: 'free' }); const p = useProfile(state); p.summary.value; state.plan = 'pro'; assertEqual(p.plan.value, 'pro', 'ref'); assertEqual(p.summary.value, 'ada on pro', 'summary');"),
          T('ref writes go back through the proxy', "const state = reactive({ user: 'ada', plan: 'free' }); const p = useProfile(state); p.summary.value; p.user.value = 'grace'; assertEqual(state.user, 'grace', 'state'); assertEqual(p.summary.value, 'grace on free', 'summary');"),
        ],
        hints: [
          H('Nudge', ["Line (1) must hand back things with a `.value` that reads the proxy at call time. What in the harness does that per key?"]),
          H('Approach', ["`const { user, plan } = toRefs(state);` for line (1). Line (2) derives inside a tracking context: `computed(() => user.value + ' on ' + plan.value)`."]),
          H('Solution', ["toRefs keeps the destructure wired both directions; the computed tracks through the refs into the proxy."],
            `const { user, plan } = toRefs(state);
const summary = computed(() => user.value + ' on ' + plan.value);`),
        ],
      },
      {
        key: 'v-destructure.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: destructuring, and the escape hatch', fileLabel: 'read-only',
        paras: P([
          "Reactivity stripped back to what it actually depends on: reading the property, late, off the object that owns it. Both versions pull `count` out of `state` and then read it after `state.count` has moved.",
          "Read both, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — const { count } = state',
          code: `const state = { count: 0 };

const { count } = state; // the number, copied out here and now

state.count = 5;

console.log('state:', state.count, '| destructured:', count);`,
        },
        b: {
          label: 'version B — toRefs, a getter per key',
          code: `const state = { count: 0 };

const toRefs = (o) => {
  const out = {};
  Object.keys(o).forEach((k) => {
    out[k] = { get value() { return o[k]; }, set value(v) { o[k] = v; } };
  });
  return out;
};
const { count } = toRefs(state); // a box that reads o[k] on demand

state.count = 5;

console.log('state:', state.count, '| via toRefs:', count.value);`,
        },
        options: [
          O('a-frozen', "A prints `0` for the destructured name and B prints `5`. A copied the number at destructure time; B handed back an object whose getter performs the read when you ask for it.", true),
          O('same', "Both print `5`. `count` refers to `state`'s property in each version, so a later write to `state.count` is visible through either name."),
          O('b-frozen', "B prints `0` and A prints `5`. `toRefs` snapshots each key into its own box when it runs, while a plain destructure keeps a live link to the property."),
          O('a-proxy', "Both print `0`. Neither name is a proxy, so neither can observe a write made after it was created."),
        ],
        explain: D([
          "Destructuring is assignment. `const { count } = state` evaluates `state.count` once, right there, and binds the resulting number to a new name. Nothing about that name is connected to `state` afterwards — there is no property to read, because a number is not a property.",
          "`toRefs` fixes it by giving you back something that still has a property to read. Each key becomes a small object with a `value` getter that performs `o[k]` at the moment you access it, so the read is deferred rather than done up front. That deferral is the entire mechanism: reactivity in Vue is a *tracked property read*, and a value copied into a local has no read left to track.",
          "The `a-proxy` option is worth sitting with, because in real Vue `state` would be a proxy and it still would not save A. The proxy intercepts reads and writes on the object; once the number is out, it is out. A proxy makes reads trackable — it cannot make a primitive that already left the building come back.",
          "The rule: keep the property access at the point of use. Read `state.count` where you need it, or convert with `toRefs`/`toRef` if you want standalone names — and remember it is only primitives that get stranded. Destructure a nested object and both names point at the same object, so mutations through either are visible through both, which is why this bug looks inconsistent until you know what it is.",
        ], `const { count } = state;          // a number, disconnected
const { count } = toRefs(state);  // a box; count.value reads on demand
state.count;                      // or just read it where you use it`),
        tests: [],
        hints: [
          H('Nudge', ["In each version, ask when the read of `state.count` actually happens — before the write, or after it?"]),
          H('Approach', ["A performs the read during destructuring, so the number it binds is the value from before the write. B binds an object with a getter; no read has happened yet, and the one that matters happens inside `count.value` on the last line."]),
          H('Solution', ["The claim that holds is that A prints `0` and B prints `5`. Reactivity needs a property read left to perform — a copied primitive has none, proxy or no proxy."]),
        ],
      },
      {
        key: 'v-destructure.v4', kind: 'write', kindLabel: 'implement', title: 'Write: toRefs, from spec', fileLabel: 'to-refs.js',
        paras: P([
          "Implement `toRefs(state)`, where `state` is a reactive object. Return a plain object with the same keys, each holding a ref-shaped box: reading `.value` reads the live property, and writing `.value` writes through to the property.",
          "The boxes must stay wired. Reading `.value` inside a `watchEffect` has to register the same dependency a direct `state.key` read would, so a later write to `state` re-runs that effect.",
          "The returned container itself is plain — only the values are boxes. Do not copy anything out at conversion time.",
        ]),
        stub: H_REACTIVE + `

function toRefs(state) {
  const out = {};
  Object.keys(state).forEach((k) => {
    out[k] = { value: state[k] }; // read now -- which is the bug
  });
  return out;
}`,
        solution: H_REACTIVE + `

function toRefs(state) {
  const out = {};
  Object.keys(state).forEach((k) => {
    out[k] = {
      get value() { return state[k]; },
      set value(v) { state[k] = v; },
    };
  });
  return out;
}`,
        tests: [
          T('every key comes back', "const s = reactive({ a: 1, b: 2 }); assertDeepEqual(Object.keys(toRefs(s)).sort(), ['a', 'b']);"),
          T('reading a box reads the current value', "const s = reactive({ a: 1 }); const { a } = toRefs(s); assertEqual(a.value, 1, 'before'); s.a = 7; assertEqual(a.value, 7, 'after');"),
          T('writing a box writes through to the state', "const s = reactive({ a: 1 }); const { a } = toRefs(s); a.value = 9; assertEqual(s.a, 9, 'state'); assertEqual(a.value, 9, 'box');"),
          T('a watcher on a box re-runs when the state moves', "const s = reactive({ a: 1 }); const { a } = toRefs(s); const seen = []; watchEffect(() => seen.push(a.value)); s.a = 2; s.a = 3; assertDeepEqual(seen, [1, 2, 3]);"),
          T('a watcher re-runs when the box is written', "const s = reactive({ a: 1 }); const { a } = toRefs(s); const seen = []; watchEffect(() => seen.push(a.value)); a.value = 5; assertDeepEqual(seen, [1, 5]);"),
          T('keys are independent', "const s = reactive({ a: 1, b: 1 }); const r = toRefs(s); const seen = []; watchEffect(() => seen.push(r.a.value)); s.b = 99; assertDeepEqual(seen, [1], 'unrelated key'); s.a = 2; assertDeepEqual(seen, [1, 2], 'own key');"),
        ],
        hints: [
          H('Nudge', ["`{ value: state[k] }` performs the read while `toRefs` is running. You need an object where the read happens later — when someone asks."]),
          H('Approach', ["Give each box a getter and a setter over the property: `get value() { return state[k]; }` and `set value(v) { state[k] = v; }`. Because the getter runs inside whatever effect is active at access time, the proxy's `track` sees it and the dependency is registered exactly as a direct read would be."]),
          H('Solution', ["The accessor pair is the whole implementation. `k` is captured per iteration by the arrow's parameter, so each box is bound to its own key."],
            `out[k] = {
  get value() { return state[k]; },
  set value(v) { state[k] = v; },
};`),
        ],
        debrief: D([
          "`Object.fromEntries` over the keys says the same thing as an expression rather than a loop with a mutable accumulator, and it makes the per-key independence structural — each entry is built in its own callback invocation, so there is no shared `out` to get wrong.",
          "The trade-off is small and mostly taste, but there is one real difference: the loop version can be stepped through and logged per key, and the expression version cannot without being taken apart first. On code this short that rarely matters; on a conversion with edge cases per key it does.",
          "The thing worth internalising from either shape is why the getter is not optional. A ref is not a container that holds a copy — it is a deferred read. Vue's real `toRefs` produces `ObjectRefImpl` objects that do exactly this, holding the source and the key and performing `source[key]` on every access. Once you see refs as deferred reads rather than boxes-with-values, the whole family — `toRef`, `computed`, template unwrap — stops needing separate explanations.",
        ], H_REACTIVE + `

function toRefs(state) {
  return Object.fromEntries(
    Object.keys(state).map((k) => [
      k,
      {
        get value() { return state[k]; },
        set value(v) { state[k] = v; },
      },
    ]),
  );
}`),
      },
    ],
  },
  // ── 15 · computed ─────────────────────────────────────────────
  {
    id: 'v-computed', num: '15', track: 'vue', title: 'computed: lazy and cached',
    short: 'Evaluates on first read, caches until a dependency moves — and the plain variable it cannot see.',
    meta: {
      prerequisites: ['v-ref'],
      objectives: [
        'Say when a computed getter actually runs',
        'Explain what a computed tracks and the plain variable it cannot see',
        'Replace recompute-on-every-read with a cached computed',
      ],
      difficulty: 'foundational',
      runtime: 'worker-js',
      tags: ['vue', 'computed', 'caching'],
    },
    lessonTitle: 'computed evaluates when read, not when written',
    lessonBody: L([
      { model: "A computed is lazy, then cached: the getter runs at the first read, a dependency write only marks it dirty, and the recompute waits for the next read." },
      "`computed(getter)` does nothing at creation. The getter runs on the first `.value` read; while it runs, every reactive read inside is tracked as a dependency, and the result is cached. Further reads serve the cache. That is the whole contract — here it is with a run counter, verified against real Vue:",
      { code: `let runs = 0;
const n = ref(2);
const sq = computed(() => { runs++; return n.value * n.value; });
// runs is 0 -- creation ran nothing
sq.value; sq.value; sq.value;
// runs is 1 -- first read computed, two reads served the cache
n.value = 5;
// runs is still 1 -- the write only marked it dirty
sq.value; // → 25, and runs is 2 -- the recompute happened here` },
      "This is why a computed you never read costs nothing, and why an expensive getter behind three reads runs once, not three times. A method call, by contrast, recomputes on every call, every render.",
      { pitfall: "The invisible dependency", paras: [
        "The cache only invalidates on *tracked* reads. A getter that reads a plain module variable — `let discount = 0.1` — captures whatever it holds at evaluation time and never hears about reassignment. The computed is not broken; the dependency is invisible. Every input to a getter must be reactive: a `ref`, a `reactive` property, or another computed.",
      ] },
      { deepdive: "The cache also absorbs no-op changes", paras: [
        "Since Vue 3.4 a computed compares its recomputed result to the cached one, and when they match its own subscribers are not notified — a dependency can churn while everything downstream stays quiet. Flip `n` from 5 to -5 and `n * n` stands at 25: the getter re-runs, the value holds, and effects reading the computed never fire (verified against vue 3.5.40).",
        "That makes a computed a filter as well as a cache — derive `count > 0` and a stream of writes collapses into the two transitions downstream code cares about. It also hardens the purity rule: the getter now runs on a schedule your code must not care about, so a side effect in there fires on no schedule you chose.",
      ] },
      "Decision rule: derived value → `computed`, always — never a method, never an effect writing a ref. And audit the getter's reads: anything plain in there is a staleness bug waiting for its first repro.",
    ]),
    example: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach((f) => f()); } } };
}
function computed(getter) {
  let dirty = true, cached; const id = IDS++;
  const invalidate = () => { if (!dirty) { dirty = true; Array.from(dep(id)).forEach((f) => f()); } };
  return { get value() { if (AE) dep(id).add(AE); if (dirty) { const p = AE; AE = invalidate; try { cached = getter(); } finally { AE = p; } dirty = false; } return cached; } };
}
// -- end harness --

const n = ref(3);
let runs = 0;
const squared = computed(() => { runs += 1; return n.value * n.value; });
console.log('created, runs =', runs);
console.log('read:', squared.value, '| runs =', runs);
console.log('read again:', squared.value, '| runs =', runs);
n.value = 5;
console.log('after write, runs =', runs);
console.log('read:', squared.value, '| runs =', runs);`,
    intro: {
      key: 'v-computed.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the recomputing total', fileLabel: 'use-invoice.js',
      paras: P([
        "`useInvoice()` derives `total` from two refs. As written, `total` is a getter that calls a method — correct answers, wrong cost: every single read re-multiplies, and `evalCount()` proves it. Real invoices derive a dozen of these; methods turn every render into a full recompute pass.",
        "Fix it with `computed`. The contract the tests enforce: nothing evaluates until the first read, repeated reads evaluate once, a dependency write invalidates without recomputing, and the next read recomputes exactly once. Keep the returned shape — `{ qty, price, total, evalCount }` — and keep counting evaluations inside the getter.",
      ]),
      stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function computed(getter) {
  let dirty = true, cached;
  const cell = {
    get value() {
      track(cell, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cached = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cached;
    },
  };
  function invalidate() { if (!dirty) { dirty = true; trigger(cell, 'value'); } }
  return cell;
}
// -- end harness --

function useInvoice() {
  const qty = ref(2);
  const price = ref(10);
  let evals = 0;
  function compute() { evals += 1; return qty.value * price.value; }
  const total = { get value() { return compute(); } }; // recomputes on every read
  return { qty, price, total, evalCount: () => evals };
}`,
      solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function computed(getter) {
  let dirty = true, cached;
  const cell = {
    get value() {
      track(cell, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cached = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cached;
    },
  };
  function invalidate() { if (!dirty) { dirty = true; trigger(cell, 'value'); } }
  return cell;
}
// -- end harness --

function useInvoice() {
  const qty = ref(2);
  const price = ref(10);
  let evals = 0;
  const total = computed(() => { evals += 1; return qty.value * price.value; });
  return { qty, price, total, evalCount: () => evals };
}`,
      tests: [
        T('lazy until the first read', "const inv = useInvoice(); assertEqual(inv.evalCount(), 0, 'no read yet'); assertEqual(inv.total.value, 20, 'first read'); assertEqual(inv.evalCount(), 1, 'one evaluation');"),
        T('cached across repeated reads', "const inv = useInvoice(); inv.total.value; inv.total.value; inv.total.value; assertEqual(inv.evalCount(), 1, 'three reads, one evaluation');"),
        T('updates after a dependency write', "const inv = useInvoice(); assertEqual(inv.total.value, 20); inv.qty.value = 3; assertEqual(inv.total.value, 30);"),
        T('a write invalidates; the read recomputes', "const inv = useInvoice(); inv.total.value; inv.price.value = 25; assertEqual(inv.evalCount(), 1, 'no eager recompute on write'); inv.total.value; inv.total.value; assertEqual(inv.evalCount(), 2, 'one recompute at the next read');"),
        T('instances keep separate caches', "const a = useInvoice(), b = useInvoice(); a.total.value; assertEqual(a.evalCount(), 1, 'a evaluated'); assertEqual(b.evalCount(), 0, 'b untouched');"),
      ],
      hints: [
        H('Nudge', ["Run the eval math for the stub: three reads cost three multiplications. What should they cost, and what decides when the cached answer expires?"]),
        H('Approach', ["Wrap the derivation in `computed(() => ...)` with the `evals += 1` inside the getter. The harness handles the rest: first read evaluates and tracks `qty`/`price`, writes mark it dirty, the next read recomputes once."]),
        H('Solution', ["One line changes: the method becomes a computed. Lazy at setup, cached between writes, exactly one recompute per invalidation."],
          `function useInvoice() {
  const qty = ref(2);
  const price = ref(10);
  let evals = 0;
  const total = computed(() => { evals += 1; return qty.value * price.value; });
  return { qty, price, total, evalCount: () => evals };
}`),
      ],
    },
    variants: [
      {
        key: 'v-computed.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: when does the getter run?', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare.",
          "Track one thing: the exact moments the getter runs. Creation, reads, and writes are three different events.",
        ]),
        code: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach((f) => f()); } } };
}
function computed(getter) {
  let dirty = true, cached; const id = IDS++;
  const invalidate = () => { if (!dirty) { dirty = true; Array.from(dep(id)).forEach((f) => f()); } };
  return { get value() { if (AE) dep(id).add(AE); if (dirty) { const p = AE; AE = invalidate; try { cached = getter(); } finally { AE = p; } dirty = false; } return cached; } };
}
// -- end harness --

const n = ref(2);
let runs = 0;
const double = computed(() => { runs += 1; return n.value * 2; });
console.log('created, runs =', runs);
console.log('read:', double.value, '| runs =', runs);
console.log('read again:', double.value, '| runs =', runs);
n.value = 5;
console.log('after write, runs =', runs);
console.log('read:', double.value, '| runs =', runs);`,
        expected: [
          'created, runs = 0',
          'read: 4 | runs = 1',
          'read again: 4 | runs = 1',
          'after write, runs = 1',
          'read: 10 | runs = 2',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Does creating a computed run the getter? Does writing a dependency run it? List the events that can."]),
          H('Approach', ["Only reads run the getter, and only when the cache is dirty. Creation: zero runs. First read: one. Second read: cached. The write marks it dirty but computes nothing. The final read recomputes."]),
          H('Solution', ["Lazy at creation (`runs = 0`), evaluated on first read (`4`, `runs = 1`), cached on the second, untouched by the write, recomputed once at the last read (`10`, `runs = 2`)."],
            `created, runs = 0
read: 4 | runs = 1
read again: 4 | runs = 1
after write, runs = 1
read: 10 | runs = 2`),
        ],
      },
      {
        key: 'v-computed.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the discount nobody sees', fileLabel: 'use-pricing.js',
        paras: P([
          "`usePricing()` derives a final price. Price changes work; discount changes do not — `setDiscount` runs, the number is right there in the closure, and `final` keeps serving the old answer.",
          "The computed is not broken. One of its inputs is invisible to tracking. Find it and make it reactive; keep the returned shape `{ price, final, setDiscount }`.",
        ]),
        stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function computed(getter) {
  let dirty = true, cached;
  const cell = {
    get value() {
      track(cell, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cached = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cached;
    },
  };
  function invalidate() { if (!dirty) { dirty = true; trigger(cell, 'value'); } }
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
// -- end harness --

function usePricing() {
  const price = ref(100);
  let discount = 0.1; // a plain number: tracking cannot see it
  const final = computed(() => Math.round(price.value * (1 - discount)));
  function setDiscount(d) { discount = d; }
  return { price, final, setDiscount };
}`,
        solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function computed(getter) {
  let dirty = true, cached;
  const cell = {
    get value() {
      track(cell, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cached = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cached;
    },
  };
  function invalidate() { if (!dirty) { dirty = true; trigger(cell, 'value'); } }
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
// -- end harness --

function usePricing() {
  const price = ref(100);
  const discount = ref(0.1); // reactive: the getter can track it now
  const final = computed(() => Math.round(price.value * (1 - discount.value)));
  function setDiscount(d) { discount.value = d; }
  return { price, final, setDiscount };
}`,
        tests: [
          T('initial price is discounted', "const p = usePricing(); assertEqual(p.final.value, 90);"),
          T('a discount change reaches the computed', "const p = usePricing(); p.final.value; p.setDiscount(0.5); assertEqual(p.final.value, 50);"),
          T('a discount change notifies subscribers', "const p = usePricing(); const seen = []; watchEffect(() => seen.push(p.final.value)); p.setDiscount(0.2); assertEqual(seen.join('|'), '90|80');"),
          T('price stays tracked too', "const p = usePricing(); assertEqual(p.final.value, 90); p.price.value = 200; assertEqual(p.final.value, 180);"),
          T('sequential discounts each land', "const p = usePricing(); p.setDiscount(0.5); assertEqual(p.final.value, 50, 'first'); p.setDiscount(0.25); assertEqual(p.final.value, 75, 'second');"),
        ],
        hints: [
          H('Nudge', ["List the getter's reads: `price.value` and `discount`. Which of those two does the tracking system ever hear about?"]),
          H('Approach', ["`discount` is a plain closure variable — reassigning it invalidates nothing, so the computed stays clean and cached. Make it a `ref`, read `discount.value` in the getter, write it in `setDiscount`."]),
          H('Solution', ["Every input a getter reads must be reactive. The plain `let` becomes `ref(0.1)`; the getter reads `.value`; the setter writes `.value` — now writes mark the computed dirty like any tracked dependency."],
            `function usePricing() {
  const price = ref(100);
  const discount = ref(0.1);
  const final = computed(() => Math.round(price.value * (1 - discount.value)));
  function setDiscount(d) { discount.value = d; }
  return { price, final, setDiscount };
}`),
        ],
      },
      {
        key: 'v-computed.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: three reads, one evaluation, one never touched', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare.",
          "`double` gets read three times. `triple` shares the same dependency but is never read at all.",
        ]),
        code: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach((f) => f()); } } };
}
function computed(getter) {
  let dirty = true, cached; const id = IDS++;
  const invalidate = () => { if (!dirty) { dirty = true; Array.from(dep(id)).forEach((f) => f()); } };
  return { get value() { if (AE) dep(id).add(AE); if (dirty) { const p = AE; AE = invalidate; try { cached = getter(); } finally { AE = p; } dirty = false; } return cached; } };
}
// -- end harness --

const price = ref(4);
let evalsA = 0, evalsB = 0;
const double = computed(() => { evalsA += 1; return price.value * 2; });
const triple = computed(() => { evalsB += 1; return price.value * 3; }); // never read

console.log('double:', double.value);
console.log('double:', double.value);
console.log('double:', double.value);
console.log('double evaluated', evalsA, 'time(s)');
console.log('triple evaluated', evalsB, 'time(s)');`,
        expected: [
          'double: 8',
          'double: 8',
          'double: 8',
          'double evaluated 1 time(s)',
          'triple evaluated 0 time(s)',
        ],
        tests: [],
        hints: [
          H('Nudge', ["`double` gets read three times; `triple` never gets read at all. How many times does each getter actually run?"]),
          H('Approach', ["The first read of `double` evaluates and caches; the next two reads serve that cache — the getter never fires again without a dependency write."]),
          H('Solution', ["Three reads, one evaluation: the cache absorbs the other two. `triple` depends on the same `price` but, unread, its getter never runs even once — a computed you never read costs nothing."],
            `double: 8
double: 8
double: 8
double evaluated 1 time(s)
triple evaluated 0 time(s)`),
        ],
      },
      {
        key: 'v-computed.v4', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: when the derived value is computed', fileLabel: 'read-only',
        paras: P([
          "The same derived value — `source` squared — kept up to date two ways. Both count how many times the calculation actually runs, and both are read twice after two writes.",
          "Read both, then commit to the one claim that holds about the two `runs` sequences.",
        ]),
        a: {
          label: 'version A — lazy and cached (computed)',
          code: `const source = { v: 2 };
let runs = 0, dirty = true, cache;

const square = { get value() {
  if (dirty) { runs += 1; cache = source.v * source.v; dirty = false; }
  return cache;
} };
const write = (n) => { source.v = n; dirty = true; };

write(3);
write(4);
console.log('after two writes, runs =', runs);
console.log('read:', square.value, '| runs =', runs);
console.log('read again:', square.value, '| runs =', runs);`,
        },
        b: {
          label: 'version B — eager (recompute on write)',
          code: `const source = { v: 2 };
let runs = 0, cache;

const recompute = () => { runs += 1; cache = source.v * source.v; };
recompute();
const square = { get value() { return cache; } };
const write = (n) => { source.v = n; recompute(); };

write(3);
write(4);
console.log('after two writes, runs =', runs);
console.log('read:', square.value, '| runs =', runs);
console.log('read again:', square.value, '| runs =', runs);`,
        },
        options: [
          O('a-lazy', "A runs the calculation 0 times before the first read and once in total across both reads; B has already run it 3 times before either read and never runs it again.", true),
          O('same-count', "Both end at the same count. Two writes and two reads happen either way, so the calculation runs the same number of times — only the moment it happens differs."),
          O('a-per-read', "A runs the calculation once per read, so it reaches 2 after the second read; B runs it once per write. The lazy version pays more when reads outnumber writes."),
          O('b-lazy', "B is the lazy one: nothing is computed until `square.value` is read, because a getter cannot run before it is accessed. A recomputes on every write because `write` sets `dirty`."),
        ],
        explain: D([
          "A is what `computed` does. A write does not recompute anything; it only flips `dirty`. The calculation runs on the first read that finds the flag set, and the second read finds it clear and returns the cache — so `runs` goes `0`, `1`, `1`. The two writes cost nothing, and a value nobody reads is never computed at all.",
          "B recomputes on every write, plus once at setup, so `runs` is already `3` before the first read and stays there. Same answers, three times the work, all of it done at moments nobody asked for a result.",
          "The `a-per-read` option is the misreading worth naming, because it is what you would get if `computed` had no cache — and it is what a plain getter function *does* do. The dirty flag is the difference between a computed and a method: a method reruns per call, a computed reruns per invalidation.",
          "The consequence for how you write Vue: a computed is cheap to read repeatedly and cheap to leave unread, so derive freely. What it is not is a place for side effects — because the moment the getter runs is decided by whoever happens to read it first, and \"nobody read it, so it never happened\" is a bug you cannot see.",
        ], `const total = computed(() => rows.value.reduce(sum, 0)); // per invalidation
const total = () => rows.value.reduce(sum, 0);          // per call`),
        tests: [],
        hints: [
          H('Nudge', ["Track `runs` line by line in each version. The first `console.log` fires before either version has been read even once."]),
          H('Approach', ["In A, `write` only sets `dirty` — the getter body is the only place `runs` increases, and it guards on the flag. In B, `recompute` is called at setup and again inside every `write`, while the getter does nothing but return the cache. Count the increments before the first read, then after each read."]),
          H('Solution', ["The claim that holds is the first: A is `0, 1, 1` and B is `3, 3, 3`. The cache is what stops A from recomputing per read; the dirty flag is what stops it from recomputing per write."]),
        ],
      },
    ],
  },
  // ── 16 · watch vs watchEffect ─────────────────────────────────
  {
    id: 'v-watch', num: '16', track: 'vue', title: 'watch vs watchEffect',
    short: 'Auto-tracked and eager versus explicit sources with old and new — and the source that silently dies.',
    meta: {
      prerequisites: ['v-ref'],
      objectives: [
        'Choose watch vs watchEffect by source, eagerness, and old/new',
        'Pass a re-readable source instead of an unwrapped value',
        "Keep an async effect's tracked reads before the first await",
      ],
      difficulty: 'intermediate',
      runtime: 'worker-js',
      tags: ['vue', 'watch', 'watchEffect'],
    },
    lessonTitle: 'Two watchers, two contracts',
    lessonBody: L([
      { model: "`watchEffect` is eager and broad — it follows everything it reads. `watch` is lazy and precise — it follows one source and hands you old and new." },
      "`watchEffect(fn)` runs `fn` immediately and subscribes to every reactive read it makes — no source list, no old value. `watch(source, cb)` is the opposite contract: it tracks only the source, stays quiet until the source changes, and hands the callback `(newValue, oldValue)`:",
      { code: `watchEffect(() => save(draft.value, theme.value));
// fires now, and again when EITHER moves -- autosave on theme toggles

watch(() => draft.value, (next, prev) => save(next));
// quiet until draft itself changes, and prev is there when you need it` },
      "Two things about `watchEffect` are traps. Its breadth: it subscribes to everything the callback happens to read, including reads you did not think of as inputs. And its eagerness: the side effect runs once at setup, before anything has changed. If the reaction should follow *one* thing, or needs the previous value, or must not fire at wiring time, that is `watch` by definition — and `{ immediate: true }` opts `watch` back into the setup call on the occasions you want it.",
      "One more boundary on that auto-tracking: it only sees reads made during the effect's *synchronous* run. Make the effect `async` and dependency collection stops at the first `await`: `url.value`, read before that `await`, is tracked, while `retries.value`, read after it, is invisible — so the effect will never re-fire when `retries` changes. Read everything reactive before the first `await`, or use `watch`, whose explicit source can't fall off the end of a promise.",
      { pitfall: "A source must be re-readable", paras: [
        "`watch(count.value, cb)` passes today's number — a number cannot be re-read, so the watcher never fires again (verified: zero calls after any number of writes). Vue warns about this one in dev; the bug ships when the warning is ignored. A source is a ref, or a getter `watch` can call again later — never an unwrapped value.",
      ] },
      { deepdive: "When the callback actually runs", paras: [
        "Watcher callbacks are queue jobs, and the `flush` option picks their slot. The default `'pre'` runs the callback in the batched flush *before* the component re-renders — state is current, the DOM is not. `'post'` waits until the render commits, for callbacks that measure or touch the updated DOM. `'sync'` abandons the queue entirely and fires on every single write — no batching, so three mutations in one handler mean three callback runs.",
        "The default explains a classic surprise: a `'pre'` callback that reads the DOM sees the previous frame, like any code that runs before the flush. Reach for `'post'` — or `watchPostEffect` — when the callback's subject is the rendered output rather than the data.",
      ] },
      "Decision rule: known source, or need old/new, or must skip the initial run → `watch(() => src.value, cb)`. Genuinely reactive side effect over whatever it reads → `watchEffect`.",
    ]),
    example: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach((f) => f()); } } };
}
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
function watch(source, cb, opts) {
  const getter = typeof source === 'function' ? source : () => source.value;
  let oldVal;
  const job = () => { const newVal = read(); if (newVal !== oldVal) { const prev = oldVal; oldVal = newVal; cb(newVal, prev); } };
  function read() { const p = AE; AE = job; try { return getter(); } finally { AE = p; } }
  oldVal = read();
  if (opts && opts.immediate) cb(oldVal, undefined);
}
// -- end harness --

const q = ref('');
watchEffect(() => console.log('effect fires, q is', JSON.stringify(q.value)));
watch(() => q.value, (next, prev) => console.log('watch:', JSON.stringify(prev), '->', JSON.stringify(next)));
q.value = 'vue';`,
    intro: {
      key: 'v-watch.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the trigger-happy autosave', fileLabel: 'use-autosave.js',
      paras: P([
        "`useAutosave(saveFn)` should call `saveFn` with the draft text when — and only when — the draft changes. As written it uses `watchEffect`, which fires at setup (saving an empty draft), fires on theme toggles (the effect reads `theme.value` too), and saves the wrong payload.",
        "Rewrite the reaction with `watch` on an explicit source. The contract: no save at setup; `saveFn(draftText)` on each draft change; theme changes never save; `lastChange()` returns `{ from, to }` for the most recent draft change. Keep the returned shape `{ setDraft, setTheme, lastChange }`.",
      ]),
      stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
function watch(source, cb, opts) {
  const getter = typeof source === 'function' ? source : () => source.value;
  let oldVal;
  const job = () => { const newVal = read(); if (newVal !== oldVal) { const prev = oldVal; oldVal = newVal; cb(newVal, prev); } };
  function read() { const p = activeEffect; activeEffect = job; try { return getter(); } finally { activeEffect = p; } }
  oldVal = read();
  if (opts && opts.immediate) cb(oldVal, undefined);
}
// -- end harness --

function useAutosave(saveFn) {
  const draft = ref('');
  const theme = ref('dark');
  let last = { from: null, to: null };
  watchEffect(() => {
    last = { from: draft.value, to: draft.value };
    saveFn(draft.value + '|' + theme.value);
  });
  return {
    setDraft: (t) => { draft.value = t; },
    setTheme: (t) => { theme.value = t; },
    lastChange: () => last,
  };
}`,
      solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
function watch(source, cb, opts) {
  const getter = typeof source === 'function' ? source : () => source.value;
  let oldVal;
  const job = () => { const newVal = read(); if (newVal !== oldVal) { const prev = oldVal; oldVal = newVal; cb(newVal, prev); } };
  function read() { const p = activeEffect; activeEffect = job; try { return getter(); } finally { activeEffect = p; } }
  oldVal = read();
  if (opts && opts.immediate) cb(oldVal, undefined);
}
// -- end harness --

function useAutosave(saveFn) {
  const draft = ref('');
  const theme = ref('dark');
  let last = { from: null, to: null };
  watch(() => draft.value, (next, prev) => {
    last = { from: prev, to: next };
    saveFn(next);
  });
  return {
    setDraft: (t) => { draft.value = t; },
    setTheme: (t) => { theme.value = t; },
    lastChange: () => last,
  };
}`,
      tests: [
        T('quiet at setup', "const calls = []; useAutosave((v) => calls.push(v)); assertEqual(calls.length, 0, 'no save at wiring time');"),
        T('saves the draft text on change', "const calls = []; const a = useAutosave((v) => calls.push(v)); a.setDraft('hello'); assertDeepEqual(calls, ['hello']);"),
        T('theme changes never save', "const calls = []; const a = useAutosave((v) => calls.push(v)); a.setDraft('x'); a.setTheme('light'); assertEqual(calls.length, 1, 'theme is not a source');"),
        T('reports old and new', "const a = useAutosave(() => {}); a.setDraft('one'); assertDeepEqual(a.lastChange(), { from: '', to: 'one' }, 'first change'); a.setDraft('two'); assertDeepEqual(a.lastChange(), { from: 'one', to: 'two' }, 'second change');"),
        T('consecutive saves arrive in order', "const calls = []; const a = useAutosave((v) => calls.push(v)); a.setDraft('a'); a.setDraft('ab'); assertDeepEqual(calls, ['a', 'ab']);"),
      ],
      hints: [
        H('Nudge', ["Count the reasons the stub's effect can fire: setup, draft writes, theme writes. How many should there be?"]),
        H('Approach', ["`watch(() => draft.value, (next, prev) => ...)` fires only on draft changes, skips setup, and hands you both values — everything the contract asks for. `saveFn` gets `next`; `last` gets `{ from: prev, to: next }`."]),
        H('Solution', ["The reaction follows one source, needs the old value, and must not fire at wiring: the definition of `watch`. `watchEffect` was wrong on all three counts."],
          `function useAutosave(saveFn) {
  const draft = ref('');
  const theme = ref('dark');
  let last = { from: null, to: null };
  watch(() => draft.value, (next, prev) => {
    last = { from: prev, to: next };
    saveFn(next);
  });
  return {
    setDraft: (t) => { draft.value = t; },
    setTheme: (t) => { theme.value = t; },
    lastChange: () => last,
  };
}`),
      ],
    },
    variants: [
      {
        key: 'v-watch.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: who fires, and when', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "One simplification: this harness re-runs watchers synchronously on each write (Vue's `flush: 'sync'`). Default Vue batches them to the microtask — that story is concept 18. Subscribers fire in the order they subscribed.",
        ]),
        code: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach((f) => f()); } } };
}
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
function watch(source, cb, opts) {
  const getter = typeof source === 'function' ? source : () => source.value;
  let oldVal;
  const job = () => { const newVal = read(); if (newVal !== oldVal) { const prev = oldVal; oldVal = newVal; cb(newVal, prev); } };
  function read() { const p = AE; AE = job; try { return getter(); } finally { AE = p; } }
  oldVal = read();
  if (opts && opts.immediate) cb(oldVal, undefined);
}
// -- end harness --

const a = ref(1);
const b = ref(10);
watchEffect(() => console.log('effect sees', a.value, 'and', b.value));
watch(() => a.value, (next, prev) => console.log('watch a:', prev, '->', next));
watch(() => b.value, (next, prev) => console.log('watch b:', prev === undefined ? 'none' : prev, '->', next), { immediate: true });
a.value = 2;
b.value = 20;
console.log('done');`,
        expected: [
          'effect sees 1 and 10',
          'watch b: none -> 10',
          'effect sees 2 and 10',
          'watch a: 1 -> 2',
          'effect sees 2 and 20',
          'watch b: 10 -> 20',
          'done',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Which of the three watchers runs at setup uninvited? Which one was explicitly invited? And on each write, who subscribed to that particular ref?"]),
          H('Approach', ["`watchEffect` fires once at wiring. `watch a` stays silent; `watch b` fires at setup only because of `immediate` — with no previous value. Each write then wakes the effect (it reads both refs) plus that ref's own watcher, in subscription order."]),
          H('Solution', ["Setup: the effect, then the immediate watcher. `a = 2`: effect, then watch a. `b = 20`: effect, then watch b. The plain `watch a` never fired until its source moved."],
            `effect sees 1 and 10
watch b: none -> 10
effect sees 2 and 10
watch a: 1 -> 2
effect sees 2 and 20
watch b: 10 -> 20
done`),
        ],
      },
      {
        key: 'v-watch.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the alarm that never rings', fileLabel: 'wire-alarm.js',
        paras: P([
          "`wireAlarm(sensor, alarm)` should ring on any reading over 100. The sensor heats, the tests spike it to 120 and 130, and the alarm stays silent forever. No error, no warning here — just a watcher that is already dead at wiring time.",
          "The bug is in what gets passed as the watch source. Find it; one small change. `createSensor` stays as is.",
        ]),
        stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watch(source, cb, opts) {
  const getter = typeof source === 'function' ? source : () => source.value;
  let oldVal;
  const job = () => { const newVal = read(); if (newVal !== oldVal) { const prev = oldVal; oldVal = newVal; cb(newVal, prev); } };
  function read() { const p = activeEffect; activeEffect = job; try { return getter(); } finally { activeEffect = p; } }
  oldVal = read();
  if (opts && opts.immediate) cb(oldVal, undefined);
}
// -- end harness --

function createSensor() {
  const temp = ref(20);
  return { temp, heat: (t) => { temp.value = t; } };
}

function wireAlarm(sensor, alarm) {
  watch(sensor.temp.value, (next) => {
    if (next > 100) alarm('overheat at ' + next);
  });
}`,
        solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watch(source, cb, opts) {
  const getter = typeof source === 'function' ? source : () => source.value;
  let oldVal;
  const job = () => { const newVal = read(); if (newVal !== oldVal) { const prev = oldVal; oldVal = newVal; cb(newVal, prev); } };
  function read() { const p = activeEffect; activeEffect = job; try { return getter(); } finally { activeEffect = p; } }
  oldVal = read();
  if (opts && opts.immediate) cb(oldVal, undefined);
}
// -- end harness --

function createSensor() {
  const temp = ref(20);
  return { temp, heat: (t) => { temp.value = t; } };
}

function wireAlarm(sensor, alarm) {
  watch(() => sensor.temp.value, (next) => {
    if (next > 100) alarm('overheat at ' + next);
  });
}`,
        tests: [
          T('silent at setup and under threshold', "const s = createSensor(); const alerts = []; wireAlarm(s, (m) => alerts.push(m)); s.heat(80); assertEqual(alerts.length, 0);"),
          T('rings on a spike', "const s = createSensor(); const alerts = []; wireAlarm(s, (m) => alerts.push(m)); s.heat(120); assertDeepEqual(alerts, ['overheat at 120']);"),
          T('quiet again when it cools', "const s = createSensor(); const alerts = []; wireAlarm(s, (m) => alerts.push(m)); s.heat(120); s.heat(90); assertEqual(alerts.length, 1, 'no alarm on the way down');"),
          T('rings on every new spike', "const s = createSensor(); const alerts = []; wireAlarm(s, (m) => alerts.push(m)); s.heat(120); s.heat(90); s.heat(130); assertDeepEqual(alerts, ['overheat at 120', 'overheat at 130']);"),
        ],
        hints: [
          H('Nudge', ["Evaluate the source argument by hand: what value does `sensor.temp.value` produce at wiring time, and can `watch` ever read it again?"]),
          H('Approach', ["`watch(sensor.temp.value, ...)` hands over today's number — 20. A number is not re-readable and reads nothing reactive, so the watcher tracks nothing and never fires. Pass something callable: `() => sensor.temp.value` (or the ref itself)."]),
          H('Solution', ["A watch source must be a ref or a getter. Wrapping the read in a function lets `watch` re-run it on every trigger — real Vue warns about exactly this mistake in dev builds."],
            `function wireAlarm(sensor, alarm) {
  watch(() => sensor.temp.value, (next) => {
    if (next > 100) alarm('overheat at ' + next);
  });
}`),
        ],
      },
      {
        key: 'v-watch.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: the two watcher contracts', fileLabel: 'read-only',
        paras: P([
          "Two watchers over the same state, modeled without the framework: `notify` stands in for whatever the reactivity system calls when something changes, and it is called at setup and after each write.",
          "`a` is the value each version cares about; `b` is deliberately unrelated. Read both, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — watch(() => state.a, cb)',
          code: `const log = [];
const state = { a: 1, b: 10 };

let old = state.a; // the source, read once at setup
const notify = () => {
  if (state.a !== old) { log.push('a: ' + old + ' -> ' + state.a); old = state.a; }
};

notify();                 // setup
state.b = 20; notify();
state.a = 2;  notify();

console.log(log.length ? log.join(' | ') : '(no callbacks)');`,
        },
        b: {
          label: 'version B — watchEffect(fn)',
          code: `const log = [];
const state = { a: 1, b: 10 };

const notify = () => {
  log.push('ran with a=' + state.a + ' b=' + state.b); // the body reads both
};

notify();                 // setup
state.b = 20; notify();
state.a = 2;  notify();

console.log(log.join(' | '));`,
        },
        options: [
          O('a-once-b-thrice', "A logs once — only the `a` change, and nothing at setup — while B logs three times, starting immediately and re-running for the unrelated `b` write as well.", true),
          O('same-twice', "Both log twice: once at setup and once for the change to `a`. The unrelated write to `b` is filtered out either way, because neither version's callback is interested in it."),
          O('a-eager', "A logs three times and B logs once. Naming a source explicitly subscribes to every write on the object, while auto-tracking narrows the watcher to exactly what the body read."),
          O('b-no-setup', "Both skip setup and log once each. A watcher that has never seen a previous value has nothing to compare against, so the first run is always suppressed."),
        ],
        explain: D([
          "These are the two contracts, and they differ on both axes at once. `watch` is **lazy and precise**: it reads its source once at setup without calling you, then calls back only when that source's value actually changes — and it hands you the old value along with the new, because it kept the previous read. So A stays silent at setup, ignores the `b` write, and produces exactly one line.",
          "`watchEffect` is **eager and broad**: it runs the body immediately, and whatever that run happened to read becomes the dependency set. B's body reads both `a` and `b`, so both writes re-run it, and it has no notion of an old value to give you — it just runs again.",
          "The `a-eager` option has the two swapped, and it is a natural mistake because \"explicit\" sounds like it should mean \"more.\" It means less: naming the source is what narrows the subscription to that one value, while auto-tracking subscribes to everything the body touched, including things you only read in passing.",
          "Choose by the question you are answering. Reacting to a specific value changing — especially if you need the old one, or the callback is expensive — is `watch`. Keeping something in sync with whatever the code reads, where enumerating the dependencies would be busywork, is `watchEffect`. The trap in the second is that a read added later silently widens the subscription.",
        ], `watch(() => state.a, (next, prev) => {});  // lazy, precise, old + new
watchEffect(() => { use(state.a, state.b); }); // eager, tracks both reads`),
        tests: [],
        hints: [
          H('Nudge', ["Two separate questions for each version: does anything get logged at setup, and does the write to `b` produce a line?"]),
          H('Approach', ["A guards on `state.a !== old`, so setup logs nothing and the `b` write logs nothing — only the `a` change gets through. B's body has no guard and reads both fields, so every call logs, including the first one. Count the lines in each."]),
          H('Solution', ["The claim that holds is the first: A logs once, B logs three times. Naming the source narrows the watcher; auto-tracking widens it to everything the body read."]),
        ],
      },
      {
        key: 'v-watch.v4', kind: 'write', kindLabel: 'implement', title: 'Write: recordChanges, from spec', fileLabel: 'record-changes.js',
        paras: P([
          "Implement `recordChanges(source)`, where `source` is a ref or a getter function. Return an array that gains one entry per change, formatted `'<old>-><new>'`.",
          "`watch` is lazy: nothing is recorded when `recordChanges` is called, only when the source's value actually moves afterwards. A write that sets the same value again is not a change and records nothing.",
          "The callback receives `(next, prev)` in that order. The entries read old-to-new, so one of those has to go on the left.",
        ]),
        stub: H_WATCH + `

function recordChanges(source) {
  const entries = [];
  watch(source, (next, prev) => {
    entries.push(next + '->' + prev);
  }, { immediate: true });
  return entries;
}`,
        solution: H_WATCH + `

function recordChanges(source) {
  const entries = [];
  watch(source, (next, prev) => {
    entries.push(prev + '->' + next);
  });
  return entries;
}`,
        tests: [
          T('nothing is recorded at setup', "const n = ref(1); assertDeepEqual(recordChanges(n), []);"),
          T('one change, one entry, old first', "const n = ref(1); const log = recordChanges(n); n.value = 2; assertDeepEqual(log, ['1->2']);"),
          T('entries accumulate in order', "const n = ref(1); const log = recordChanges(n); n.value = 2; n.value = 5; assertDeepEqual(log, ['1->2', '2->5']);"),
          T('writing the same value records nothing', "const n = ref(1); const log = recordChanges(n); n.value = 1; assertDeepEqual(log, []);"),
          T('a getter source works too', "const n = ref(1); const log = recordChanges(() => n.value * 10); n.value = 2; assertDeepEqual(log, ['10->20']);"),
          T('two recorders are independent', "const a = ref(0), b = ref(0); const la = recordChanges(a), lb = recordChanges(b); a.value = 1; assertDeepEqual(la, ['0->1'], 'a'); assertDeepEqual(lb, [], 'b');"),
        ],
        hints: [
          H('Nudge', ["Two things in the stub are wrong and they are unrelated: one is about *when* the callback runs, the other about the order of two values inside it."]),
          H('Approach', ["Drop `{ immediate: true }` — that option exists to force a call at setup, which is exactly what the spec forbids. Then swap the interpolation: the callback's first parameter is the new value, so `prev` belongs on the left of the arrow."]),
          H('Solution', ["Lazy by default, and `prev + '->' + next`. The same-value case needs no code: `watch` compares before calling, so an unchanged write never reaches the callback."],
            `watch(source, (next, prev) => {
  entries.push(prev + '->' + next);
});`),
        ],
        debrief: D([
          "Worth noticing what you did not have to write: there is no de-duplication check anywhere, and the same-value test still passes. `watch` compares the new read against the old one and only invokes the callback when they differ — so \"ignore no-op writes\" is a property of the watcher, not something each callback re-implements.",
          "That is also the boundary of what it gives you. The comparison is `!==`, so it is identity for objects: a watcher on a ref holding an object will not fire when you mutate a field inside it, and *will* fire every time you replace it with a structurally identical one. When the source is an object and you care about its contents, that is what `deep: true` is for — and what it costs is a full traversal on every check.",
          "The version below returns a small controller instead of the bare array, which is the shape to reach for once anything needs to stop recording or start over. It is the same watcher; the difference is that the caller can no longer be handed a growing array with no way to detach from it — worth having the moment a recorder outlives the thing it was recording.",
        ], H_WATCH + `

function recordChanges(source) {
  const entries = [];
  let recording = true;
  watch(source, (next, prev) => {
    if (recording) entries.push(prev + '->' + next);
  });
  return Object.assign(entries, {
    pause() { recording = false; },
    resume() { recording = true; },
  });
}`),
      },
    ],
  },
  // ── 17 · deep vs shallow ──────────────────────────────────────
  {
    id: 'v-deep', num: '17', track: 'vue', title: 'Deep vs shallow reactivity',
    short: 'Nested mutations that notify, shallow ones that go silent, and the replace-the-object fix.',
    meta: {
      prerequisites: ['v-destructure'],
      objectives: [
        'Predict which nested writes notify and which go silent',
        'Explain what shallow reactivity stops tracking',
        'Use replace-the-object when shallow state must notify',
      ],
      difficulty: 'intermediate',
      runtime: 'worker-js',
      tags: ['vue', 'reactivity', 'shallow'],
    },
    lessonTitle: 'How deep does the tracking go?',
    lessonBody: L([
      { model: "Deep reactivity tracks every nested property; `shallowRef` tracks only the reference in `.value`. Shallow state has one visible move: replace the whole value." },
      "`reactive(obj)` proxies deeply: reading `state.user.name` inside an effect tracks the nested property itself, and mutating it — however deep — notifies. `ref(obj)` does the same by wrapping its object value in `reactive`. Deep is the default, and it is why ordinary mutation code mostly just works.",
      { pitfall: "Keeping the raw original is keeping a back door", paras: [
        "`reactive(obj)` returns a proxy — it does not convert `obj`. Hold on to the original and every write through it skips the traps: `raw.views++` updates the same storage the proxy serves, so the next tracked read shows the new number, but no effect was notified at write time (verified against vue 3.5.40: the watcher never fires). State and screen quietly disagree until an unrelated update forces a refresh, which makes the bug look like anything but its cause. Let the proxy be the only door: pass `reactive`'s return value on, and drop the raw reference.",
      ] },
      "How can tracking reach arbitrarily deep? The proxy's `get` trap wraps what it hands out. Here are both policies stripped to that trap — the deep one re-wraps any object on its way out, the shallow one returns it raw. One read of `.user.name` through each; predict every line each trap logs, then reveal:",
      { code: `function tracked(label, obj, deep) {
  return new Proxy(obj, {
    get(target, key) {
      console.log(label + ' saw a read of .' + String(key));
      const v = target[key];
      return deep && v && typeof v === 'object' ? tracked(label, v, true) : v;
    },
  });
}
const deepState = tracked('deep', { user: { name: 'Ada' } }, true);
const shallowState = tracked('shallow', { user: { name: 'Ada' } }, false);
deepState.user.name;
shallowState.user.name;`,
        expected: ['deep saw a read of .user', 'deep saw a read of .name', 'shallow saw a read of .user'] },
      "Reading `.user` through the deep proxy returns *another proxy*, so the `.name` hop is observed too — every step of every path stays in view, and that is the entire trick behind deep reactivity. The shallow proxy handed back the raw inner object, so the second hop happened behind its back. An unseen read means an unseeable write: whatever the tracker never watched, it can never notify about.",
      "`shallowRef(obj)` opts out: only `.value` — the reference itself — is tracked. Verified against real Vue, an effect watching this shallow ref:",
      { code: `const stats = shallowRef({ views: 0 });
watchEffect(() => render(stats.value.views));

stats.value.views = 1;   // data changed -- effect still saw 0. No notification,
                         // no error, no warning: legal, just invisible.
stats.value = { views: 2 }; // replaced the reference -- effect saw 2` },
      "The effect that rendered `views: 0` keeps standing in front of data that now says 1. The contract with shallow state is *replace, don't mutate*: build a new object and assign it to `.value` — the identity change is the one thing a shallow ref can see. This is the same discipline React state demands everywhere. Vue's deep reactivity is a convenience it normally hands you for free; `shallowRef` is where you give that convenience back in exchange for performance on large or externally-managed objects.",
      { deepdive: "The escape hatch: triggerRef", paras: [
        "When replacement is genuinely impractical — a hundred-thousand-row list, an object a third-party library mutates — Vue sells one manual override: mutate freely, then call `triggerRef(stats)`, and every effect depending on `.value` re-runs against the current data (verified against real Vue: the effect that missed `views = 1` reports it the moment `triggerRef` fires). It is a foghorn, not tracking — nothing knows *what* changed, only that something did, so every dependent recomputes. Reach for it at integration seams; inside your own code, replacement stays the honest move.",
      ] },
      "Decision rule: default to `ref`/`reactive` and mutate freely. Reach for `shallowRef` only when the object is big or foreign — and from that moment, every write is a whole-value replacement.",
    ]),
    example: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const depMap = new WeakMap(); const CELLS = new Map(); let IDS = 0;
function track(t, k) { if (!AE) return; let d = depMap.get(t) || (depMap.set(t, new Map()), depMap.get(t)); let s = d.get(k) || (d.set(k, new Set()), d.get(k)); s.add(AE); }
function trigger(t, k) { const d = depMap.get(t), s = d && d.get(k); if (s) Array.from(s).forEach((f) => f()); }
function reactive(o) { return new Proxy(o, { get(t, k) { track(t, k); const v = t[k]; return v && typeof v === 'object' ? reactive(v) : v; }, set(t, k, v) { const old = t[k]; t[k] = v; if (old !== v) trigger(t, k); return true; } }); }
function shallowRef(v) { const c = { get value() { track(c, 'value'); return v; }, set value(n) { if (n !== v) { v = n; trigger(c, 'value'); } } }; return c; }
function ref(v) { const wrap = (x) => (x && typeof x === 'object' ? reactive(x) : x); let val = wrap(v); const c = { get value() { track(c, 'value'); return val; }, set value(n) { const w = wrap(n); if (w !== val) { val = w; trigger(c, 'value'); } } }; return c; }
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
// -- end harness --

const deep = ref({ n: 1 });
const shallow = shallowRef({ n: 1 });
watchEffect(() => console.log('deep effect:', deep.value.n));
watchEffect(() => console.log('shallow effect:', shallow.value.n));

deep.value.n = 2;    // nested write: tracked, notifies
shallow.value.n = 2; // nested write: legal, silent
console.log('shallow data is', shallow.value.n, 'but nobody was told');
shallow.value = { n: 3 }; // replacement: the one visible write`,
    intro: {
      key: 'v-deep.intro', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the dashboard that stopped counting', fileLabel: 'use-stats.js',
      paras: P([
        "`useStats()` keeps page metrics in a `shallowRef` — the team picked it for performance. The data is correct: `record('views')` really does increment. But every effect wired to the stats renders once and never again; the dashboard shows zeros while the numbers climb underneath.",
        "One line writes in a way the shallow ref cannot see. Find it and switch that write to the discipline shallow state demands. Keep the shape `{ stats, record }` and keep the `shallowRef`.",
      ]),
      stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function shallowRef(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
// -- end harness --

function useStats() {
  const stats = shallowRef({ views: 0, clicks: 0 });
  function record(kind) {
    stats.value[kind] += 1; // mutates in place: the shallow ref never hears it
  }
  return { stats, record };
}`,
      solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function shallowRef(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
// -- end harness --

function useStats() {
  const stats = shallowRef({ views: 0, clicks: 0 });
  function record(kind) {
    const next = Object.assign({}, stats.value);
    next[kind] += 1;
    stats.value = next; // replacement: the write a shallow ref can see
  }
  return { stats, record };
}`,
      tests: [
        T('record updates the data', "const s = useStats(); s.record('views'); s.record('views'); assertEqual(s.stats.value.views, 2);"),
        T('subscribers hear about records', "const s = useStats(); const seen = []; watchEffect(() => seen.push(s.stats.value.views)); s.record('views'); assertDeepEqual(seen, [0, 1]);"),
        T('every record notifies', "const s = useStats(); const seen = []; watchEffect(() => seen.push(s.stats.value.views)); s.record('views'); s.record('views'); s.record('views'); assertEqual(seen.join('|'), '0|1|2|3');"),
        T('untouched keys stay put', "const s = useStats(); s.record('views'); assertEqual(s.stats.value.clicks, 0, 'clicks unchanged'); assertEqual(s.stats.value.views, 1, 'views counted');"),
      ],
      hints: [
        H('Nudge', ["The shallow ref tracks exactly one thing. Is `stats.value[kind] += 1` a write to that thing, or a write *through* it?"]),
        H('Approach', ["In-place mutation never changes `.value`'s identity, so the setter — and every subscriber — stays silent. Copy the object, bump the copy, assign the copy to `stats.value`."]),
        H('Solution', ["Replace, don't mutate: `Object.assign({}, ...)` builds the new identity, and assigning it to `.value` is the notification. Same data, visible write."],
          `function record(kind) {
  const next = Object.assign({}, stats.value);
  next[kind] += 1;
  stats.value = next;
}`),
      ],
    },
    variants: [
      {
        key: 'v-deep.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: which writes notify?', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "One simplification: this harness re-runs effects synchronously on each write (Vue's `flush: 'sync'`). Default Vue batches them to the microtask — that story is concept 18.",
        ]),
        code: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const depMap = new WeakMap();
function track(t, k) { if (!AE) return; let d = depMap.get(t); if (!d) depMap.set(t, (d = new Map())); let s = d.get(k); if (!s) d.set(k, (s = new Set())); s.add(AE); }
function trigger(t, k) { const d = depMap.get(t), s = d && d.get(k); if (s) Array.from(s).forEach((f) => f()); }
function reactive(o) { return new Proxy(o, { get(t, k) { track(t, k); const v = t[k]; return v && typeof v === 'object' ? reactive(v) : v; }, set(t, k, v) { const old = t[k]; t[k] = v; if (old !== v) trigger(t, k); return true; } }); }
function ref(v) { const wrap = (x) => (x && typeof x === 'object' ? reactive(x) : x); let val = wrap(v); const c = { get value() { track(c, 'value'); return val; }, set value(n) { const w = wrap(n); if (w !== val) { val = w; trigger(c, 'value'); } } }; return c; }
function shallowRef(v) { const c = { get value() { track(c, 'value'); return v; }, set value(n) { if (n !== v) { v = n; trigger(c, 'value'); } } }; return c; }
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
// -- end harness --

const deep = ref({ n: 1 });
const shallow = shallowRef({ n: 1 });
watchEffect(() => console.log('deep effect:', deep.value.n));
watchEffect(() => console.log('shallow effect:', shallow.value.n));

deep.value.n = 2;
shallow.value.n = 2;
console.log('shallow data is', shallow.value.n, 'but nobody was told');
shallow.value = { n: 3 };
console.log('done');`,
        expected: [
          'deep effect: 1',
          'shallow effect: 1',
          'deep effect: 2',
          'shallow data is 2 but nobody was told',
          'shallow effect: 3',
          'done',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Three writes matter after setup: a nested write to `deep`, a nested write to `shallow`, and a replacement of `shallow.value`. Which of the three can each ref see?"]),
          H('Approach', ["Both effects log once at wiring. `deep.value.n = 2` goes through the nested proxy — tracked, so the deep effect re-runs. `shallow.value.n = 2` changes data without changing `.value`'s identity — silent. The replacement `{ n: 3 }` is the write a shallow ref tracks."]),
          H('Solution', ["Deep sees nested writes; shallow sees only replacement. The middle log confirms the silent mutation really did land in the data — visibility, not correctness, is what shallow gives up."],
            `deep effect: 1
shallow effect: 1
deep effect: 2
shallow data is 2 but nobody was told
shallow effect: 3
done`),
        ],
      },
      {
        key: 'v-deep.v2', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the settings panel', fileLabel: 'use-settings.js',
        paras: P([
          "`useSettings()` holds a preferences object in a `shallowRef` and updates it by key. Same disease as the dashboard, plus a subtlety: consumers hold snapshots of `settings.value`, so the fix must *replace* the object — mutating the old one in place would corrupt every snapshot already handed out.",
          "The contract: `set(key, value)` updates the setting, notifies subscribers, leaves previously-taken snapshots untouched, and preserves the other keys. Keep the `shallowRef` and the `{ settings, set }` shape.",
        ]),
        stub: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function shallowRef(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
// -- end harness --

function useSettings() {
  const settings = shallowRef({ theme: 'dark', fontSize: 14 });
  function set(key, value) {
    settings.value[key] = value; // in place: silent, and it corrupts snapshots
  }
  return { settings, set };
}`,
        solution: `// Mini @vue/reactivity harness (real semantics, sync flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach((fn) => fn());
}
function shallowRef(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}
// -- end harness --

function useSettings() {
  const settings = shallowRef({ theme: 'dark', fontSize: 14 });
  function set(key, value) {
    const next = Object.assign({}, settings.value);
    next[key] = value;
    settings.value = next;
  }
  return { settings, set };
}`,
        tests: [
          T('set updates the setting', "const s = useSettings(); s.set('theme', 'light'); assertEqual(s.settings.value.theme, 'light');"),
          T('subscribers re-run on set', "const s = useSettings(); const seen = []; watchEffect(() => seen.push(s.settings.value.theme)); s.set('theme', 'light'); assertEqual(seen.join('|'), 'dark|light');"),
          T('snapshots taken earlier stay intact', "const s = useSettings(); const before = s.settings.value; s.set('fontSize', 16); assertEqual(before.fontSize, 14, 'old snapshot untouched'); assertEqual(s.settings.value.fontSize, 16, 'new value live');"),
          T('other keys survive a set', "const s = useSettings(); s.set('theme', 'light'); assertEqual(s.settings.value.fontSize, 14);"),
          T('consecutive sets accumulate', "const s = useSettings(); s.set('theme', 'light'); s.set('fontSize', 18); assertDeepEqual(s.settings.value, { theme: 'light', fontSize: 18 });"),
        ],
        hints: [
          H('Nudge', ["Two requirements point at the same fix: the shallow ref only sees identity changes, and old snapshots must not move. What kind of write satisfies both at once?"]),
          H('Approach', ["Copy first — `Object.assign({}, settings.value)` — set the key on the copy, assign the copy to `.value`. New identity notifies; the old object is left exactly as the snapshot holders saw it."]),
          H('Solution', ["Replacement is doing double duty: it is the notification and the snapshot-safety. In-place mutation fails both — silently."],
            `function set(key, value) {
  const next = Object.assign({}, settings.value);
  next[key] = value;
  settings.value = next;
}`),
        ],
      },
      {
        key: 'v-deep.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: mutating an array vs swapping it out', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "One simplification: this harness re-runs effects synchronously on each write (Vue's `flush: 'sync'`). Default Vue batches them to the microtask — that story is concept 18. Three writes happen here: an element write inside a deep array, the same kind of write inside a shallow ref's array, and a whole-array replace on the shallow ref.",
        ]),
        code: `// -- mini reactivity (Vue semantics, sync flush) -- do not edit --
let AE = null; const depMap = new WeakMap();
function track(t, k) { if (!AE) return; let d = depMap.get(t) || (depMap.set(t, new Map()), depMap.get(t)); let s = d.get(k) || (d.set(k, new Set()), d.get(k)); s.add(AE); }
function trigger(t, k) { const d = depMap.get(t), s = d && d.get(k); if (s) Array.from(s).forEach((f) => f()); }
function reactive(o) { return new Proxy(o, { get(t, k) { track(t, k); const v = t[k]; return v && typeof v === 'object' ? reactive(v) : v; }, set(t, k, v) { const old = t[k]; t[k] = v; if (old !== v) trigger(t, k); return true; } }); }
function shallowRef(v) { const c = { get value() { track(c, 'value'); return v; }, set value(n) { if (n !== v) { v = n; trigger(c, 'value'); } } }; return c; }
function ref(v) { const wrap = (x) => (x && typeof x === 'object' ? reactive(x) : x); let val = wrap(v); const c = { get value() { track(c, 'value'); return val; }, set value(n) { const w = wrap(n); if (w !== val) { val = w; trigger(c, 'value'); } } }; return c; }
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
// -- end harness --

const deep = ref([1, 2]);
const shallow = shallowRef([1, 2]);
let deepRuns = 0, shallowRuns = 0;
watchEffect(() => { deep.value[0]; deepRuns += 1; });
watchEffect(() => { shallow.value[0]; shallowRuns += 1; });

const before1 = deepRuns;
deep.value[0] = 9; // element write inside a deep array
console.log('deep element write triggered:', deepRuns > before1);

const before2 = shallowRuns;
shallow.value[0] = 9; // same kind of write inside a shallow ref's array
console.log('shallow element write triggered:', shallowRuns > before2);
console.log('shallow data is', shallow.value[0], 'but nobody was told');

const before3 = shallowRuns;
shallow.value = [9, 2]; // replace: the write a shallow ref can see
console.log('shallow replace triggered:', shallowRuns > before3);`,
        expected: [
          'deep element write triggered: true',
          'shallow element write triggered: false',
          'shallow data is 9 but nobody was told',
          'shallow replace triggered: true',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Both effects read one index from their array — `deep.value[0]` and `shallow.value[0]` — at setup. Which of the two write paths lands on a proxy that can see an index write, and which one is a plain array with no trap at all?"]),
          H('Approach', ["`deep` wraps its array the same way `reactive` wraps any nested object, so `deep.value[0] = 9` is a normal tracked property write — the deep effect re-runs. `shallow` only instruments `.value` itself; the array underneath is the raw, un-proxied object, so `shallow.value[0] = 9` mutates real data with no trap anywhere to notice. Only reassigning `shallow.value` to a whole new array touches the one thing a shallow ref tracks."]),
          H('Solution', ["Array elements are just properties. A deep `ref` or `reactive` proxies them like any other nested field, so writing into one is a tracked write. A `shallowRef` never wraps the array it holds, so the exact same write is invisible to it — legal and silent, and nothing downstream updates until the whole array is replaced."],
            `deep element write triggered: true
shallow element write triggered: false
shallow data is 9 but nobody was told
shallow replace triggered: true`),
        ],
      },
      {
        key: 'v-deep.v4', kind: 'write', kindLabel: 'implement', title: 'Write: a shallow store that still notifies', fileLabel: 'store.js',
        paras: P([
          "Implement `makeStore(initial)` over a `shallowRef`. It returns `{ state, read, replace, update }`: `state` is the shallow ref, `read()` hands back the current object, `replace(next)` swaps in a whole new one, and `update(patch)` applies a partial change.",
          "A `shallowRef` only tracks writes to `.value` — the object inside it is raw, with no proxy on it. So `update` cannot mutate in place and expect anyone to hear about it; it has to produce a new object and assign that.",
          "`update` must not lose the fields the patch does not mention, and must not mutate the object a previous `read()` handed out.",
        ]),
        stub: H_SHALLOW + `

function makeStore(initial) {
  const state = shallowRef(initial);
  return {
    state: state,
    read() { return state.value; },
    replace(next) { state.value = next; },
    update(patch) { Object.assign(state.value, patch); }, // silent: no .value write
  };
}`,
        solution: H_SHALLOW + `

function makeStore(initial) {
  const state = shallowRef(initial);
  return {
    state: state,
    read() { return state.value; },
    replace(next) { state.value = next; },
    update(patch) { state.value = { ...state.value, ...patch }; },
  };
}`,
        tests: [
          T('read hands back the current object', "const s = makeStore({ a: 1 }); assertDeepEqual(s.read(), { a: 1 });"),
          T('replace swaps the object and notifies', "const s = makeStore({ a: 1 }); let runs = 0; watchEffect(() => { s.state.value; runs += 1; }); const before = runs; s.replace({ a: 2 }); assertEqual(runs - before, 1, 'runs'); assertDeepEqual(s.read(), { a: 2 }, 'value');"),
          T('update notifies too', "const s = makeStore({ a: 1 }); let runs = 0; watchEffect(() => { s.state.value; runs += 1; }); const before = runs; s.update({ a: 2 }); assertEqual(runs - before, 1);"),
          T('update keeps the fields it was not given', "const s = makeStore({ a: 1, b: 'keep' }); s.update({ a: 2 }); assertDeepEqual(s.read(), { a: 2, b: 'keep' });"),
          T('update does not mutate the object already handed out', "const s = makeStore({ a: 1 }); const held = s.read(); s.update({ a: 2 }); assertDeepEqual(held, { a: 1 }, 'the old object'); assertDeepEqual(s.read(), { a: 2 }, 'the new one');"),
          T('a raw mutation stays silent, as a shallow ref promises', "const s = makeStore({ a: 1 }); let runs = 0; watchEffect(() => { s.state.value; runs += 1; }); const before = runs; s.read().a = 99; assertEqual(runs - before, 0);"),
          T('two stores are independent', "const a = makeStore({ n: 0 }), b = makeStore({ n: 0 }); a.update({ n: 1 }); assertDeepEqual(a.read(), { n: 1 }, 'a'); assertDeepEqual(b.read(), { n: 0 }, 'b');"),
        ],
        hints: [
          H('Nudge', ["`Object.assign(state.value, patch)` writes into the object. What did the shallow ref promise to notice — writes into the object, or writes to `.value`?"]),
          H('Approach', ["Build a new object and assign it: `state.value = { ...state.value, ...patch }`. The spread carries the untouched fields forward, and the assignment is a `.value` write, which is the one thing a `shallowRef` tracks."]),
          H('Solution', ["One line. Note that it satisfies three tests at once — it notifies, it preserves the other fields, and because it never touches the old object, anything already holding it is unaffected."],
            `update(patch) { state.value = { ...state.value, ...patch }; },`),
        ],
        debrief: D([
          "The last test is the one to sit with: mutating the object from `read()` changes real data and notifies nobody, and that is a `shallowRef` working correctly. Shallow means the box is tracked and the contents are not — so a store built on one has to treat its value as immutable by convention, because nothing in the system will enforce it.",
          "That convention is worth the trade when the value is large or comes from outside. A deep `ref` proxies every nested object on first access, which costs traversal on big payloads and — more awkwardly — hands back proxies rather than the objects you put in, so identity checks against the original fail. A `shallowRef` keeps the exact object you were given and charges you one replacement per update instead.",
          "The version below makes the immutability explicit by accepting a function rather than a patch object. It is the same mechanism with the contract written into the signature: you are handed the current value and asked to return the next one, which leaves no obvious place to reach for in-place mutation. Worth preferring once the updates get more interesting than a field-level merge.",
        ], H_SHALLOW + `

function makeStore(initial) {
  const state = shallowRef(initial);
  const commit = (next) => { state.value = next; };
  return {
    state: state,
    read() { return state.value; },
    replace: commit,
    // a patch object still works; so does a function of the current value
    update(patch) {
      const next = typeof patch === 'function' ? patch(state.value) : patch;
      commit({ ...state.value, ...next });
    },
  };
}`),
      },
    ],
  },
  // ── 18 · flush timing ─────────────────────────────────────────
  {
    id: 'v-flush', num: '18', track: 'vue', title: 'Effects flush on the microtask',
    short: 'Why three writes cost one render, why sync reads see the old frame, and what nextTick awaits.',
    meta: {
      prerequisites: ['v-watch'],
      objectives: [
        'Explain why three writes cost one render',
        'Say what a synchronous read sees mid-batch',
        'Await nextTick before asserting on the rendered frame',
      ],
      difficulty: 'advanced',
      runtime: 'worker-js',
      tags: ['vue', 'scheduler', 'nextTick'],
    },
    lessonTitle: 'Writes are sync; reactions are batched',
    lessonBody: L([
      { model: "Writes are sync; reactions are batched onto one microtask flush. Between your write and that flush, everything render-derived still shows the previous frame." },
      "Real Vue does not re-run watchers and re-render synchronously on every write. A write queues the subscriber jobs and schedules one flush on the microtask queue; further writes in the same synchronous run join the same flush, deduplicated. The scheduler fits in a few lines — predict when the render actually happens:",
      { code: `const queue = new Set(); // jobs, deduplicated
function trigger(job) {
  queue.add(job);
  if (queue.size === 1) queueMicrotask(() => { queue.forEach((j) => j()); queue.clear(); });
}
const renderJob = () => console.log('flush: render once');
trigger(renderJob); trigger(renderJob); trigger(renderJob);
console.log('three writes queued, still sync');`,
        expected: ['three writes queued, still sync', 'flush: render once'] },
      "Three mutations, one render, and the sync line wins the race — this is the promises-and-microtasks lesson powering a framework. The visible consequence: right after a mutation, anything derived from rendering — the DOM, a rendered string, a measured size — still shows the previous frame. The data is current; the *reaction* has not run yet.",
      { pitfall: "Reading the render right after a write is reading the past", paras: [
        "`nextTick()` returns a promise that settles after the pending flush. `await nextTick()` is the fence: mutate, await, then read the updated output. Any code that mutates state and then inspects the result of rendering needs that fence — most famously tests, which is where this bug is usually met.",
      ] },
      "Decision rule: state reads are always current — read freely. Render-derived reads after a mutation need `await nextTick()` first. And never count renders per write: the contract is per flush.",
      { deepdive: "Inside the real queue", paras: [
        "Vue's actual scheduler is this model plus ordering guarantees. Jobs carry ids and flush parent-before-child, so a parent's re-render can prune a child about to unmount instead of rendering it against dead props. Pre-flush watcher jobs run first, then component renders, then the post-flush queue for DOM readers — and `nextTick` hands back the promise for the current round, which is why awaiting it parks you cleanly after the whole sequence.",
        "The dedup in the model is real too: a component's render job sits in the queue once however many of its dependencies wrote, and a job queued during the flush joins the same round — the queue drains exhaustively, like the microtask drain it rides on.",
      ] },
    ]),
    example: `// -- mini reactivity (real Vue batching: microtask flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
let queue = new Set(); let flushing = null;
function queueJob(job) {
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { const jobs = Array.from(queue); queue.clear(); flushing = null; jobs.forEach((j) => j()); });
}
function nextTick() { return flushing || Promise.resolve(); }
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach(queueJob); } } };
}
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
// -- end harness --

const n = ref(0);
watchEffect(() => console.log('render:', n.value));
n.value = 1;
n.value = 2;
console.log('two writes queued, nothing re-rendered yet');
(async () => {
  await nextTick();
  console.log('after nextTick: rendered once, with the final value');
})();`,
    intro: {
      key: 'v-flush.intro', kind: 'fix', kindLabel: 'fix the bug', title: "Fix the test that reads too soon", fileLabel: 'increment-twice.js',
      paras: P([
        "`mountCounter()` renders a counter through a watch effect with real Vue batching: writes queue the re-render for the microtask flush. `incrementTwice(app)` bumps the counter twice and returns what is on screen — and returns `'count: 0'`, because it reads synchronously, before the flush has happened.",
        "Fix `incrementTwice` only: it must return the post-flush view. The app exposes the fence you need. `mountCounter` and the harness stay as they are.",
      ]),
      stub: `// Mini @vue/reactivity harness (real Vue batching: microtask flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
let queue = new Set(); let flushing = null;
function queueJob(job) {
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { const jobs = Array.from(queue); queue.clear(); flushing = null; jobs.forEach((j) => j()); });
}
function nextTick() { return flushing || Promise.resolve(); }
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach(queueJob);
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}

function mountCounter() {
  const count = ref(0);
  let rendered = '';
  let renders = 0;
  watchEffect(() => { renders += 1; rendered = 'count: ' + count.value; });
  return {
    inc: () => { count.value += 1; },
    view: () => rendered,
    renders: () => renders,
    nextTick,
  };
}
// -- end scaffold --

function incrementTwice(app) {
  app.inc();
  app.inc();
  return app.view(); // reads before the batched effect has flushed
}`,
      solution: `// Mini @vue/reactivity harness (real Vue batching: microtask flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
let queue = new Set(); let flushing = null;
function queueJob(job) {
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { const jobs = Array.from(queue); queue.clear(); flushing = null; jobs.forEach((j) => j()); });
}
function nextTick() { return flushing || Promise.resolve(); }
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach(queueJob);
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}

function mountCounter() {
  const count = ref(0);
  let rendered = '';
  let renders = 0;
  watchEffect(() => { renders += 1; rendered = 'count: ' + count.value; });
  return {
    inc: () => { count.value += 1; },
    view: () => rendered,
    renders: () => renders,
    nextTick,
  };
}
// -- end scaffold --

async function incrementTwice(app) {
  app.inc();
  app.inc();
  await app.nextTick(); // let the batched effect flush
  return app.view();
}`,
      tests: [
        T('initial render is on screen', "const app = mountCounter(); assertEqual(app.view(), 'count: 0');"),
        T('returns the post-flush view', "const app = mountCounter(); assertEqual(await incrementTwice(app), 'count: 2');"),
        T('two writes, one re-render', "const app = mountCounter(); await incrementTwice(app); assertEqual(app.renders(), 2, 'initial render + one batched flush');"),
        T('sync reads are stale by design', "const app = mountCounter(); app.inc(); assertEqual(app.view(), 'count: 0', 'before the flush'); await app.nextTick(); assertEqual(app.view(), 'count: 1', 'after the flush');"),
      ],
      hints: [
        H('Nudge', ["When `return app.view()` runs, where is the re-render job sitting? It has been queued — has it run?"]),
        H('Approach', ["The flush happens on the microtask queue, after the current synchronous run. Make `incrementTwice` async, `await app.nextTick()` after the writes, then read the view."]),
        H('Solution', ["Mutate, fence, read. `nextTick()` resolves after the pending flush, so the view read lands on the new frame — and both increments cost a single re-render."],
          `async function incrementTwice(app) {
  app.inc();
  app.inc();
  await app.nextTick();
  return app.view();
}`),
      ],
    },
    variants: [
      {
        key: 'v-flush.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: writes now, renders later', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Work it like the microtask lesson: all synchronous output first, then the microtask drain — the flush and the awaited resumption are both in there, in a definite order.",
        ]),
        code: `// -- mini reactivity (real Vue batching: microtask flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
let queue = new Set(); let flushing = null;
function queueJob(job) {
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { const jobs = Array.from(queue); queue.clear(); flushing = null; jobs.forEach((j) => j()); });
}
function nextTick() { return flushing || Promise.resolve(); }
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach(queueJob); } } };
}
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
// -- end harness --

const n = ref(0);
watchEffect(() => console.log('render:', n.value));
n.value = 1;
n.value = 2;
console.log('after writes, still rendered as before');
(async () => {
  await nextTick();
  console.log('after nextTick');
})();
console.log('sync end');`,
        expected: [
          'render: 0',
          'after writes, still rendered as before',
          'sync end',
          'render: 2',
          'after nextTick',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Split the run in two: which lines print during the synchronous pass, and which wait for the microtask drain? The two writes print nothing themselves."]),
          H('Approach', ["Sync: the initial render, the after-writes log, `sync end` (the async function pauses at `await`). Drain: the flush runs the one deduplicated render job — with the final value — and only then does the awaited code resume."]),
          H('Solution', ["One render for two writes, and it shows `2` — the queue held one job and the value had already moved on. `after nextTick` prints last: the fence resolves after the flush it was waiting for."],
            `render: 0
after writes, still rendered as before
sync end
render: 2
after nextTick`),
        ],
      },
      {
        key: 'v-flush.v2', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: the async test helper', fileLabel: 'set-and-read.js',
        paras: P([
          "`setAndRead(app, text)` is a test helper: set the badge text, then report what is actually on screen. Two lines are blanked out as numbered comments — the fence and the read.",
          "Replace line (1) with the wait for the batched effect, and line (2) with the line that hands back the rendered view. Leave everything else untouched.",
        ]),
        stub: `// Mini @vue/reactivity harness (real Vue batching: microtask flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
let queue = new Set(); let flushing = null;
function queueJob(job) {
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { const jobs = Array.from(queue); queue.clear(); flushing = null; jobs.forEach((j) => j()); });
}
function nextTick() { return flushing || Promise.resolve(); }
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach(queueJob);
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}

function mountBadge() {
  const label = ref('new');
  let rendered = '';
  let renders = 0;
  watchEffect(() => { renders += 1; rendered = '[' + label.value.toUpperCase() + ']'; });
  return { set: (t) => { label.value = t; }, view: () => rendered, renders: () => renders, nextTick };
}
// -- end scaffold --

async function setAndRead(app, text) {
  app.set(text);
  /* (1) wait for the batched effect to flush */
  /* (2) hand back what is on screen now */
}`,
        solution: `// Mini @vue/reactivity harness (real Vue batching: microtask flush). Do not edit.
let activeEffect = null;
const depMap = new WeakMap();
function track(t, k) {
  if (!activeEffect) return;
  let deps = depMap.get(t); if (!deps) depMap.set(t, (deps = new Map()));
  let subs = deps.get(k); if (!subs) deps.set(k, (subs = new Set()));
  subs.add(activeEffect);
}
let queue = new Set(); let flushing = null;
function queueJob(job) {
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { const jobs = Array.from(queue); queue.clear(); flushing = null; jobs.forEach((j) => j()); });
}
function nextTick() { return flushing || Promise.resolve(); }
function trigger(t, k) {
  const deps = depMap.get(t), subs = deps && deps.get(k);
  if (subs) Array.from(subs).forEach(queueJob);
}
function ref(v) {
  const cell = {
    get value() { track(cell, 'value'); return v; },
    set value(next) { if (next !== v) { v = next; trigger(cell, 'value'); } },
  };
  return cell;
}
function watchEffect(fn) {
  const run = () => { const prev = activeEffect; activeEffect = run; try { fn(); } finally { activeEffect = prev; } };
  run();
}

function mountBadge() {
  const label = ref('new');
  let rendered = '';
  let renders = 0;
  watchEffect(() => { renders += 1; rendered = '[' + label.value.toUpperCase() + ']'; });
  return { set: (t) => { label.value = t; }, view: () => rendered, renders: () => renders, nextTick };
}
// -- end scaffold --

async function setAndRead(app, text) {
  app.set(text);
  await app.nextTick();
  return app.view();
}`,
        tests: [
          T('returns the freshly rendered badge', "const app = mountBadge(); assertEqual(await setAndRead(app, 'sale'), '[SALE]');"),
          T('works across sequential calls', "const app = mountBadge(); assertEqual(await setAndRead(app, 'one'), '[ONE]', 'first'); assertEqual(await setAndRead(app, 'two'), '[TWO]', 'second');"),
          T('one flush per call', "const app = mountBadge(); await setAndRead(app, 'a'); await setAndRead(app, 'b'); assertEqual(app.renders(), 3, 'initial + one per set');"),
          T('no eager render before the tick', "const app = mountBadge(); app.set('x'); assertEqual(app.view(), '[NEW]', 'still the old frame'); await app.nextTick(); assertEqual(app.view(), '[X]');"),
        ],
        hints: [
          H('Nudge', ["Line (1) is the fence from the lesson. Line (2) is a plain read — but only correct because of line (1)."]),
          H('Approach', ["`await app.nextTick();` then `return app.view();` — mutate, fence, read. Without the await, the helper returns the previous frame; without the return, it hands back nothing at all."]),
          H('Solution', ["The helper is the pattern every Vue test uses: write state, await the flush, assert on the output."],
            `await app.nextTick();
return app.view();`),
        ],
      },
      {
        key: 'v-flush.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: reading the frame before and after the flush', fileLabel: 'read-only',
        paras: P([
          "Vue's batching, modeled: a write queues the render job onto a microtask, and `nextTick` resolves once that queue has drained. Both versions write, then read what is on screen.",
          "One line differs. Read both, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — read on the next line',
          code: `let rendered = '';
const state = { text: 'old' };
const queue = new Set();
let flushing = null;
const job = () => { rendered = '[' + state.text + ']'; };
const set = (t) => {
  state.text = t;
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { Array.from(queue).forEach((j) => j()); queue.clear(); flushing = null; });
};

job(); // the first render
set('new');

console.log('read:', rendered);`,
        },
        b: {
          label: 'version B — read after awaiting nextTick',
          code: `let rendered = '';
const state = { text: 'old' };
const queue = new Set();
let flushing = null;
const job = () => { rendered = '[' + state.text + ']'; };
const set = (t) => {
  state.text = t;
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { Array.from(queue).forEach((j) => j()); queue.clear(); flushing = null; });
};

job(); // the first render
set('new');

await (flushing || Promise.resolve());
console.log('read:', rendered);`,
        },
        options: [
          O('a-old-b-new', "A prints `[old]` and B prints `[new]`. The write updates the state synchronously but only queues the render, so the frame on screen is still the previous one until the microtask has run.", true),
          O('same-new', "Both print `[new]`. `set` assigns `state.text` before returning, and the render job reads that same variable, so by the time either `console.log` runs the output has been rebuilt."),
          O('a-empty', "A prints an empty string. Nothing has rendered at all at that point, because the first `job()` call was superseded by the queued one before it could take effect."),
          O('b-old', "B prints `[old]` as well. Awaiting a promise yields to the microtask queue, but the render job was queued after that promise, so it has not run by the time the log fires."),
        ],
        explain: D([
          "Writes are synchronous; reactions are not. `set` assigns `state.text` immediately — read `state.text` on the next line and it is `'new'` — but the render job that turns state into output is added to a queue and run on a microtask. So A's read happens after the state changed and before anything re-rendered, and prints the previous frame.",
          "B awaits that microtask. `flushing` is the promise the queue is draining on, so awaiting it puts the continuation *behind* the flush in the microtask order; by the time the log runs, the job has rebuilt `rendered`. This is exactly what `await nextTick()` is for.",
          "The `b-old` option is worth pinning down because the reasoning sounds like microtask ordering done properly. It fails on one detail: `flushing` is not a promise created after the job was queued — it *is* the promise the queue drains on, created by the first `set`. Awaiting it is awaiting the flush itself, not a tick that happens to come later. Awaiting a bare `Promise.resolve()` instead would be the coin-flip version of this, and it is why `nextTick` exists as an API rather than as folklore.",
          "The rule: after writing state, the DOM is one microtask behind. If the next thing you do reads layout, focus, scroll position, or rendered text, `await nextTick()` first — and if it does not, do not, because the appointment costs a tick you did not need.",
        ], `count.value += 1;
el.textContent;        // still the old frame
await nextTick();
el.textContent;        // now it is caught up`),
        tests: [],
        hints: [
          H('Nudge', ["`rendered` is only ever written inside `job`. Ask how many times `job` has run at the moment each version logs."]),
          H('Approach', ["`set` writes the state and queues `job` on a microtask; it does not call it. A logs while still in synchronous code, so only the initial `job()` has run. B awaits the promise the queue drains on, which puts the log after the flush — so the queued `job` has run and rebuilt the string."]),
          H('Solution', ["The claim that holds is the first: A prints `[old]` and B prints `[new]`. The state changed in both; only B waited for the render that reflects it."]),
        ],
      },
      {
        key: 'v-flush.v4', kind: 'write', kindLabel: 'implement', title: 'Write: applyAll, one flush for many writes', fileLabel: 'apply-all.js',
        paras: P([
          "Implement `async function applyAll(app, texts)`: apply every string in `texts` to the app in order, wait for the batched effect to flush, and resolve to what is on screen afterwards.",
          "`app.set(t)` writes the state, `app.view()` reads the rendered output, `app.renders()` counts how many times the render effect has run, and `app.nextTick()` resolves after the pending flush. The app is a scaffold and stays as is.",
          "Several writes in a row must cost exactly one render — so apply them all before waiting, not one at a time. An empty list still has to resolve to the current view.",
        ]),
        stub: H_BATCHED + `

// App scaffold (do not edit): one batched render effect over one ref.
function mountBadge() {
  const label = ref('new');
  let rendered = '';
  let renders = 0;
  watchEffect(() => { renders += 1; rendered = '[' + label.value.toUpperCase() + ']'; });
  return {
    set: (t) => { label.value = t; },
    view: () => rendered,
    renders: () => renders,
    nextTick: nextTick,
  };
}
// -- end scaffold --

async function applyAll(app, texts) {
  // apply every text, wait for the one flush, then hand back the view
}`,
        solution: H_BATCHED + `

// App scaffold (do not edit): one batched render effect over one ref.
function mountBadge() {
  const label = ref('new');
  let rendered = '';
  let renders = 0;
  watchEffect(() => { renders += 1; rendered = '[' + label.value.toUpperCase() + ']'; });
  return {
    set: (t) => { label.value = t; },
    view: () => rendered,
    renders: () => renders,
    nextTick: nextTick,
  };
}
// -- end scaffold --

async function applyAll(app, texts) {
  texts.forEach((t) => app.set(t));
  await app.nextTick();
  return app.view();
}`,
        tests: [
          T('resolves to the view after the last write', "const app = mountBadge(); assertEqual(await applyAll(app, ['done']), '[DONE]');"),
          T('the last write wins', "const app = mountBadge(); assertEqual(await applyAll(app, ['a', 'b', 'c']), '[C]');"),
          T('several writes cost one render', "const app = mountBadge(); const before = app.renders(); await applyAll(app, ['a', 'b', 'c']); assertEqual(app.renders() - before, 1);"),
          T('the view really is up to date, not merely returned', "const app = mountBadge(); await applyAll(app, ['x']); assertEqual(app.view(), '[X]');"),
          T('an empty list resolves to the current view', "const app = mountBadge(); await app.nextTick(); assertEqual(await applyAll(app, []), '[NEW]');"),
          T('an empty list costs no render', "const app = mountBadge(); await app.nextTick(); const before = app.renders(); await applyAll(app, []); assertEqual(app.renders() - before, 0);"),
          T('a second call sees the first one settled', "const app = mountBadge(); await applyAll(app, ['one']); assertEqual(await applyAll(app, ['two']), '[TWO]');"),
        ],
        hints: [
          H('Nudge', ["Writes are synchronous; the effect they schedule is not. If you `await` between the writes you get a flush between them — which the render-count test forbids."]),
          H('Approach', ["Three lines, in this order: apply every write, `await app.nextTick()` once, then `return app.view()`. Reading the view before the await returns the frame from before the writes."]),
          H('Solution', ["The single `await` after the loop is what turns three writes into one render. `nextTick` resolves after the pending flush, so the view read below it is the post-write frame."],
            `async function applyAll(app, texts) {
  texts.forEach((t) => app.set(t));
  await app.nextTick();
  return app.view();
}`),
        ],
        debrief: D([
          "The empty-list case is the one that quietly proves you understand `nextTick`. With no writes there is no pending flush, so `nextTick()` falls back to an already-resolved promise and the `await` costs one microtask hop and nothing else — no render is scheduled, and the count test confirms it. A `nextTick` that always forced a render would make the batching pointless.",
          "The version below awaits inside the loop, and it is here as a counter-example: it passes the first two tests and fails the render count, because each `await` lets the queue drain before the next write. That is the shape people reach for when a sequence \"feels\" like it should be sequential, and it turns one frame into N. If you genuinely need a frame between two writes — to measure a layout, say — that is the tool; otherwise it is a per-item render you are paying for by accident.",
          "The general rule: writes are synchronous, reactions are batched onto one microtask, and `nextTick` is your appointment after it. Batch the writes, await once, read once.",
        ], H_BATCHED + `

// App scaffold (do not edit): one batched render effect over one ref.
function mountBadge() {
  const label = ref('new');
  let rendered = '';
  let renders = 0;
  watchEffect(() => { renders += 1; rendered = '[' + label.value.toUpperCase() + ']'; });
  return {
    set: (t) => { label.value = t; },
    view: () => rendered,
    renders: () => renders,
    nextTick: nextTick,
  };
}
// -- end scaffold --

async function applyAll(app, texts) {
  texts.forEach((t) => app.set(t));
  await app.nextTick();
  return app.view();
}

// The counter-example -- correct output, one render per write:
//   for (const t of texts) { app.set(t); await app.nextTick(); }
//   return app.view();`),
      },
    ],
  },
  // ── 26 · Checkpoint ───────────────────────────────────────────
  {
    id: 'vue-checkpoint', num: '26', track: 'vue', title: 'Checkpoint: reactivity end to end',
    short: 'Mixed retrieval across the track — every item spans more than one place reactivity can break.',
    checkpoint: true,
    meta: {
      prerequisites: ['v-ref', 'v-destructure', 'v-computed', 'v-flush'],
      objectives: [
        'Find which link in the reactive chain is broken without being told where to look',
        'Debug a composable whose bug needs two rules to explain',
        'Hold tracking, derivation, and flush timing in mind at once',
      ],
      difficulty: 'advanced',
      runtime: 'worker-js',
      tags: ['checkpoint', 'vue', 'reactivity', 'ref'],
    },
    lessonTitle: 'A checkpoint, not a new API',
    lessonBody: L([
      { model: "Reactivity is a chain: a tracked read, a tracked write, and a flush. Every bug in this track is one link missing — and nothing tells you which." },
      "No new API here. Each item crosses at least two of the places the chain can break — a value copied out of its box, a derivation that never re-runs, a read taken before the flush — because in a real composable they break together and none of them announces itself.",
      "Working through one lesson's variants in a row is blocked practice: the heading has already told you which link to check, which is the step that actually costs something. Mixing them puts that step back. Expect these to feel harder than the items they are built from.",
      "One warm-up, spanning a copied value and a live read at once. Both names come from the same object, one line apart:",
      { code: `const state = { count: 0, meta: { tag: 'v1' } };
const { count, meta } = state;

state.count = 5;
state.meta.tag = 'v2';

console.log('count copy:', count, '| live:', state.count);
console.log('meta.tag via copy:', meta.tag, '| live:', state.meta.tag);`,
        expected: ['count copy: 0 | live: 5', 'meta.tag via copy: v2 | live: v2'] },
      "The same destructure, two different outcomes: the number was copied and is stranded, while the object reference was copied and still points at the object being mutated. Knowing which of those you have is the difference between a bug and a non-bug.",
    ]),
    example: `const box = { value: 1 };
let dirty = true, cache, runs = 0;
const doubled = { get value() { if (dirty) { runs += 1; cache = box.value * 2; dirty = false; } return cache; } };
const write = (n) => { box.value = n; dirty = true; };

console.log('read:', doubled.value, '| runs:', runs);
write(2); write(3);
console.log('after two writes, runs:', runs);
console.log('read:', doubled.value, '| runs:', runs);

const copied = box.value;
write(9);
console.log('copy:', copied, '| live:', box.value);`,
    intro: {
      key: 'vue-checkpoint.intro', kind: 'fix', kindLabel: 'checkpoint · fix the bug', title: 'Fix the composable that goes dead twice', fileLabel: 'use-cart.js',
      paras: P([
        "`useCart()` should expose a live `items` ref, a `total` that tracks it, and an `add` that updates both. Two links in the chain are broken, from two different lessons, and each fails its own tests.",
        "Find both. Keep the returned shape — `{ items, total, add, count }` — and leave the harness alone.",
      ]),
      stub: [V_CORE, V_REF, `function computed(getter) {
  let dirty = true, cache;
  const invalidate = () => { if (!dirty) { dirty = true; trigger(c, 'value'); } };
  const c = {
    get value() {
      track(c, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cache = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cache;
    },
  };
  return c;
}`, V_EFFECT, V_END].join('\n') + `

function useCart() {
  const items = ref([]);
  const snapshot = items.value; // taken once at setup
  const total = computed(() => snapshot.reduce((n, i) => n + i.price, 0));
  return {
    items: items,
    total: total,
    count: items.value.length, // read once, never again
    add(item) { items.value = items.value.concat(item); },
  };
}`,
      solution: [V_CORE, V_REF, `function computed(getter) {
  let dirty = true, cache;
  const invalidate = () => { if (!dirty) { dirty = true; trigger(c, 'value'); } };
  const c = {
    get value() {
      track(c, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cache = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cache;
    },
  };
  return c;
}`, V_EFFECT, V_END].join('\n') + `

function useCart() {
  const items = ref([]);
  const total = computed(() => items.value.reduce((n, i) => n + i.price, 0));
  const count = computed(() => items.value.length);
  return {
    items: items,
    total: total,
    count: count,
    add(item) { items.value = items.value.concat(item); },
  };
}`,
      tests: [
        T('an empty cart totals zero', "const c = useCart(); assertEqual(c.total.value, 0);"),
        T('adding an item updates the total', "const c = useCart(); c.add({ price: 5 }); assertEqual(c.total.value, 5);"),
        T('totals accumulate', "const c = useCart(); c.add({ price: 5 }); c.add({ price: 3 }); assertEqual(c.total.value, 8);"),
        T('count tracks the items too', "const c = useCart(); assertEqual(c.count.value, 0, 'empty'); c.add({ price: 1 }); assertEqual(c.count.value, 1, 'one'); c.add({ price: 1 }); assertEqual(c.count.value, 2, 'two');"),
        T('a watcher on total re-runs when items change', "const c = useCart(); const seen = []; watchEffect(() => seen.push(c.total.value)); c.add({ price: 2 }); c.add({ price: 4 }); assertDeepEqual(seen, [0, 2, 6]);"),
        T('two carts are independent', "const a = useCart(), b = useCart(); a.add({ price: 7 }); assertEqual(a.total.value, 7, 'a'); assertEqual(b.total.value, 0, 'b');"),
      ],
      hints: [
        H('Nudge', ["Run the suite and read the two failures apart. One is a number that never moves off zero; the other is a property that is not even a box."]),
        H('Approach', ["Bug one: `const snapshot = items.value` reads the array out at setup, so the computed's getter closes over that first array and never performs a tracked read of `items` again — it can never be invalidated. Bug two: `count` is a plain number computed once during setup, so it is a value on a returned object, not something anyone can subscribe to."]),
        H('Solution', ["Read `items.value` inside the getter so the dependency is registered on every recompute, and make `count` a computed so it has a `.value` to track. Neither fix touches the other's tests."],
          `const total = computed(() => items.value.reduce((n, i) => n + i.price, 0));
const count = computed(() => items.value.length);`),
      ],
      debrief: D([
        "Both bugs are the same mistake at different depths: a read performed too early. `snapshot` moved the array out of the box before anyone was watching; `count` moved the length out before anyone could subscribe. Reactivity is a deferred read — anything you evaluate during setup and hand over as a value is, by construction, un-trackable.",
        "That is why the fix for both is the same shape: put the read back inside something that runs later. A `computed` getter runs on demand and re-registers its dependencies every time it recomputes, which is what makes it invalidatable. A plain property does neither.",
        "The version below swaps `concat` for a spread and derives `count` from `total`'s own source rather than re-reading the ref — worth comparing on one axis only: how many tracked reads each version performs per recompute. Fewer is not automatically better here, and the readable form usually wins, but it is the right thing to be able to see when a computed that should be cheap turns out not to be.",
      ], [V_CORE, V_REF, `function computed(getter) {
  let dirty = true, cache;
  const invalidate = () => { if (!dirty) { dirty = true; trigger(c, 'value'); } };
  const c = {
    get value() {
      track(c, 'value');
      if (dirty) { const prev = activeEffect; activeEffect = invalidate; try { cache = getter(); } finally { activeEffect = prev; } dirty = false; }
      return cache;
    },
  };
  return c;
}`, V_EFFECT, V_END].join('\n') + `

function useCart() {
  const items = ref([]);
  const lines = computed(() => items.value);       // one tracked read
  const total = computed(() => lines.value.reduce((n, i) => n + i.price, 0));
  const count = computed(() => lines.value.length);
  return {
    items: items,
    total: total,
    count: count,
    add(item) { items.value = [...items.value, item]; },
  };
}`),
    },
    variants: [
      {
        key: 'vue-checkpoint.v1', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: useSearch, tracked and batched', fileLabel: 'use-search.js',
        paras: P([
          "Implement `useSearch(rows)`, where `rows` is a ref holding an array of strings. It returns `{ query, matches, count, commit }`.",
          "`query` is a ref starting at `''`. `matches` is a computed of the rows containing the query, and `count` is a computed of how many there are. `commit(text)` sets the query and resolves — after the pending flush — to the new count.",
          "Several writes before a `commit` must cost one flush, and the computed must not recompute until something reads it.",
        ]),
        stub: H_MIXED + `

function useSearch(rows) {
  const query = ref('');
  // matches: the rows containing query. count: how many.
  // commit(text): set the query, wait for the flush, resolve to the new count.
  return { query: query, matches: null, count: null, commit: null };
}`,
        solution: H_MIXED + `

function useSearch(rows) {
  const query = ref('');
  const matches = computed(() => rows.value.filter((r) => r.includes(query.value)));
  const count = computed(() => matches.value.length);
  return {
    query: query,
    matches: matches,
    count: count,
    async commit(text) {
      query.value = text;
      await nextTick();
      return count.value;
    },
  };
}`,
        tests: [
          T('an empty query matches everything', "const rows = ref(['alpha', 'beta']); const s = useSearch(rows); assertDeepEqual(s.matches.value, ['alpha', 'beta'], 'matches'); assertEqual(s.count.value, 2, 'count');"),
          T('the computed filters on the query', "const rows = ref(['alpha', 'beta', 'gamma']); const s = useSearch(rows); s.query.value = 'a'; assertDeepEqual(s.matches.value, ['alpha', 'beta', 'gamma']); s.query.value = 'et'; assertDeepEqual(s.matches.value, ['beta']);"),
          T('commit resolves to the new count', "const rows = ref(['alpha', 'beta', 'gamma']); const s = useSearch(rows); assertEqual(await s.commit('a'), 3, 'a'); assertEqual(await s.commit('et'), 1, 'et');"),
          T('the computed tracks the rows too', "const rows = ref(['alpha']); const s = useSearch(rows); assertEqual(s.count.value, 1, 'before'); rows.value = ['alpha', 'alto']; assertEqual(s.count.value, 2, 'after');"),
          T('the getter is lazy: writes alone never recompute', "const rows = ref(['alpha', 'beta']); let runs = 0; const s = useSearch(rows); const probe = computed(() => { runs += 1; return s.matches.value.length; }); probe.value; const before = runs; s.query.value = 'a'; s.query.value = 'b'; s.query.value = 'e'; assertEqual(runs - before, 0, 'recomputes before a read'); probe.value; assertEqual(runs - before, 1, 'one recompute on read');"),
          T('several writes before a commit still resolve correctly', "const rows = ref(['alpha', 'beta', 'gamma']); const s = useSearch(rows); s.query.value = 'zzz'; assertEqual(await s.commit('a'), 3);"),
          T('two searches are independent', "const rows = ref(['alpha', 'beta']); const a = useSearch(rows), b = useSearch(rows); await a.commit('et'); assertEqual(a.count.value, 1, 'a'); assertEqual(b.count.value, 2, 'b');"),
        ],
        hints: [
          H('Nudge', ["Three lessons meet here: the reads have to happen inside the getters, `count` can derive from `matches` rather than redoing the filter, and `commit` needs one await in the right place."]),
          H('Approach', ["`computed(() => rows.value.filter((r) => r.includes(query.value)))` performs both tracked reads inside the getter, so it invalidates when either moves. `count` reads `matches.value` — deriving from a computed is just another tracked read. `commit` writes the query, awaits `nextTick()` once, then returns `count.value`."]),
          H('Solution', ["Two computeds and a three-line async method. Nothing here needs a watcher: a computed that nobody reads should not run, and `commit` is the read."],
            `const matches = computed(() => rows.value.filter((r) => r.includes(query.value)));
const count = computed(() => matches.value.length);
async commit(text) {
  query.value = text;
  await nextTick();
  return count.value;
}`),
        ],
        debrief: D([
          "The laziness test is the one that catches a plausible wrong answer. Reaching for `watchEffect` to keep `matches` up to date would pass every other test in this suite and fail that one: an effect is eager, so it recomputes on every write whether or not anyone is looking. Three keystrokes would run the filter three times and throw two of the results away.",
          "Chaining `count` off `matches` rather than re-filtering is the second thing worth noticing. A computed reading another computed is an ordinary tracked read, so the dependency graph handles it — and it means the filter runs once per invalidation no matter how many derived values hang off it. Re-deriving from `rows` in each one would double the work for no gain.",
          "The version below is the same shape with the filter extracted, which is the form to reach for once the predicate grows past a line or needs testing on its own. Note that pulling it out of the getter is safe precisely because it takes its inputs as arguments — the moment a helper closes over `query` instead, the tracked read moves outside the getter and the whole chain goes dead in the way this concept's intro walks through.",
        ], H_MIXED + `

// pure, and takes its inputs as arguments -- no captured reads
const filterRows = (list, needle) => list.filter((r) => r.includes(needle));

function useSearch(rows) {
  const query = ref('');
  const matches = computed(() => filterRows(rows.value, query.value));
  const count = computed(() => matches.value.length);
  return {
    query: query,
    matches: matches,
    count: count,
    async commit(text) {
      query.value = text;
      await nextTick();
      return count.value;
    },
  };
}`),
      },
      {
        key: 'vue-checkpoint.v2', kind: 'predict', kindLabel: 'checkpoint · predict output', title: 'Predict: a copy, a computed, and a flush', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Three rules at once: a value copied out of its box, a computed that is lazy and cached, and an effect that only runs on the microtask flush. Work out each independently before combining them.",
        ]),
        code: `// -- mini reactivity (real Vue batching: microtask flush) -- do not edit --
let AE = null; const DEPS = new Map(); let IDS = 0;
const dep = (k) => DEPS.get(k) || DEPS.set(k, new Set()).get(k);
let queue = new Set(); let flushing = null;
function queueJob(job) {
  queue.add(job);
  if (!flushing) flushing = Promise.resolve().then(() => { const jobs = Array.from(queue); queue.clear(); flushing = null; jobs.forEach((j) => j()); });
}
function nextTick() { return flushing || Promise.resolve(); }
function ref(v) {
  const id = IDS++;
  return { get value() { if (AE) dep(id).add(AE); return v; },
           set value(n) { if (n !== v) { v = n; Array.from(dep(id)).forEach(queueJob); } } };
}
function watchEffect(fn) { const run = () => { AE = run; try { fn(); } finally { AE = null; } }; run(); }
// -- end harness --

const n = ref(1);
const copied = n.value;

let runs = 0;
watchEffect(() => { runs += 1; console.log('effect sees', n.value); });

n.value = 2;
n.value = 3;
console.log('sync: copied =', copied, '| runs =', runs);

await nextTick();
console.log('after flush: n =', n.value, '| runs =', runs);`,
        expected: [
          'effect sees 1',
          'sync: copied = 1 | runs = 1',
          'effect sees 3',
          'after flush: n = 3 | runs = 2',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Three questions, and they do not interact: what does `copied` hold after the writes, how many times has the effect run before the flush, and what does it see when it finally runs?"]),
          H('Approach', ["`copied` took the number out of the box at setup — nothing later moves it. The effect runs once eagerly at setup, printing `1`. Both writes only queue the same job into a `Set`, so it is still one job; the synchronous log therefore reports `runs = 1`. After the flush the job runs once and reads whatever `n` holds by then, which is `3`."]),
          H('Solution', ["The copy is frozen at `1`. Two writes queue one job, so the effect runs exactly twice in total — once at setup, once on the flush — and the flushed run sees only the final value. The intermediate `2` is never rendered by anyone."],
            `effect sees 1
sync: copied = 1 | runs = 1
effect sees 3
after flush: n = 3 | runs = 2`),
        ],
      },
    ],
  },
];
