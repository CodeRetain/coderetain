// Vue starter track. Same calibration rules as tracks/js.ts: every stub
// fails its suite, every solution passes, every predict matches real output.
// The worker has no Vue, no DOM, no imports — reactivity challenges ship a
// compact "do not edit" harness (mini @vue/reactivity: ref/reactive via
// Proxy with deep tracking, lazy cached computed, auto-tracking watchEffect,
// watch, toRefs, shallowRef). Concepts 13-17 flush effects synchronously
// (Vue's flush: 'sync') and say so wherever timing is visible; concept 18
// ships the real microtask batching queue plus nextTick.
import type { Concept } from '../../types';
import { H, L, P, T } from '../parse';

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
        key: 'v-ref.v4', kind: 'predict', kindLabel: 'predict output', title: 'Predict: reassign the wire vs reassign the name', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Track two different operations on `box`: writing through `.value`, and replacing `box` itself with a new ref. Only one of them is visible to code already holding the old box.",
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

let box = ref(1);
const holder = box; // second name, same box
watchEffect(() => console.log('effect reads:', box.value));

box.value = 2; // write through the wire: the effect is watching this box
console.log('after .value write, holder sees', holder.value);

box = ref(9); // reassign the binding: box now names a brand new box
console.log('after reassigning box, holder still sees', holder.value);

box.value = 20; // this only moves the NEW box; the old one -- and its watcher -- never hears it
console.log('box now', box.value, '| holder still', holder.value);`,
        expected: [
          'effect reads: 1',
          'effect reads: 2',
          'after .value write, holder sees 2',
          'after reassigning box, holder still sees 2',
          'box now 20 | holder still 2',
        ],
        tests: [],
        hints: [
          H('Nudge', ["`holder` was assigned before anything else happened. After `box = ref(9)`, does `holder` still point at the box the effect is watching?"]),
          H('Approach', ["`box.value = 2` writes through the original box — the effect and `holder` both see it. `box = ref(9)` replaces what the name `box` points to; it does not touch the original box, so `holder` and the effect are untouched. The final write lands on the new box, which nothing is watching."]),
          H('Solution', ["Writing through `.value` stays reactive for everyone holding that box. Reassigning the binding severs `box` from the box the effect and `holder` are still watching — the last write goes nowhere anyone can see."],
            `effect reads: 1
effect reads: 2
after .value write, holder sees 2
after reassigning box, holder still sees 2
box now 20 | holder still 2`),
        ],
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
        key: 'v-destructure.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: a copied number vs a shared object', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Neither `hits` nor `meta` is being tracked here — there is no effect in sight. The question is what each name actually holds after the destructure, and whether the later writes reach it.",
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
// -- end harness --

const state = reactive({ hits: 0, meta: { tag: 'v1' } });
const { hits, meta } = state; // hits: a number copy; meta: a shared object reference

state.hits = 99;
state.meta.tag = 'v2'; // mutates the object meta already points to

console.log('proxy hits:', state.hits, '| destructured hits:', hits);
console.log('proxy meta.tag:', state.meta.tag, '| destructured meta.tag:', meta.tag);`,
        expected: [
          'proxy hits: 99 | destructured hits: 0',
          'proxy meta.tag: v2 | destructured meta.tag: v2',
        ],
        tests: [],
        hints: [
          H('Nudge', ["`hits` destructures a number; `meta` destructures an object. What gets copied out in each case — a value, or a reference?"]),
          H('Approach', ["A primitive destructure copies the number itself, so `hits` is frozen at `0` no matter what `state.hits` becomes later. An object destructure copies the reference — `meta` and `state.meta` point at the exact same object, so mutating one's property shows up through the other."]),
          H('Solution', ["Nothing here is reactive tracking — there is no effect. It is plain object identity. The number was copied out, so `hits` is stuck at `0`. The object reference was copied too, but the underlying object is mutated rather than replaced, so `meta` and `state.meta` still point at the same object and both see the change."],
            `proxy hits: 99 | destructured hits: 0
proxy meta.tag: v2 | destructured meta.tag: v2`),
        ],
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
        key: 'v-computed.v4', kind: 'predict', kindLabel: 'predict output', title: 'Predict: two writes, one recompute', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare.",
          "Between the two reads, `n` is written to twice. Track when the getter actually runs, not when `n` changes.",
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
const square = computed(() => { runs += 1; return n.value * n.value; });
console.log('read:', square.value, '| runs =', runs);

n.value = 3;
n.value = 4; // two writes before the next read
console.log('after two writes, runs =', runs);

console.log('read:', square.value, '| runs =', runs);`,
        expected: [
          'read: 4 | runs = 1',
          'after two writes, runs = 1',
          'read: 16 | runs = 2',
        ],
        tests: [],
        hints: [
          H('Nudge', ["A write only marks the computed dirty; it does not recompute. What does the second write find — a clean computed, or one already marked dirty?"]),
          H('Approach', ["The first write flips `dirty` to true. The second write's invalidation checks `dirty` first and finds it already true, so it does nothing further — no second notification, no second run."]),
          H('Solution', ["The getter runs exactly once per read that finds it dirty, no matter how many writes piled up first. It runs at the first read, and then not again until the read that comes after both writes — and that run uses whatever `n` holds by then, which is `4`."],
            `read: 4 | runs = 1
after two writes, runs = 1
read: 16 | runs = 2`),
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
        key: 'v-watch.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: three watchers, one write, who fires first', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "One simplification: this harness re-runs watchers synchronously on each write (Vue's `flush: 'sync'`). Subscribers fire in the order they subscribed — and a lazy `watch` subscribes at construction, before it ever calls back.",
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

const q = ref('a');
watch(() => q.value, (next, prev) => console.log('watch (lazy):', prev, '->', next));
watchEffect(() => console.log('effect:', q.value));
watch(() => q.value, (next, prev) => console.log('watch (immediate):', prev === undefined ? 'none' : prev, '->', next), { immediate: true });

console.log('-- setup done --');
q.value = 'b';`,
        expected: [
          'effect: a',
          'watch (immediate): none -> a',
          '-- setup done --',
          'watch (lazy): a -> b',
          'effect: b',
          'watch (immediate): a -> b',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Which of the three watchers speaks up at setup, uninvited? And when `q.value` changes, does the order they were declared in decide who fires first — or the order they first subscribed?"]),
          H('Approach', ["Only `watchEffect` and the immediate `watch` produce output at setup — the plain `watch` stays silent until its source moves. All three subscribed to `q` during their first tracked read at construction, in declaration order, so that is the firing order on the write."]),
          H('Solution', ["Setup: the effect, then the immediate watcher's forced call — with no previous value. The write wakes subscribers in subscription order: the lazy watch first, then the effect, then the immediate watch."],
            `effect: a
watch (immediate): none -> a
-- setup done --
watch (lazy): a -> b
effect: b
watch (immediate): a -> b`),
        ],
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
        key: 'v-flush.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: sync code, the flush, and a macrotask', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Three kinds of code are in flight: plain synchronous lines, an awaited `nextTick()`, and a `setTimeout(fn, 0)`. Work it in passes: everything synchronous first, then every microtask, and only then the timer.",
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
n.value = 5;
console.log('sync: still shows the pre-write render');

setTimeout(() => console.log('macrotask (setTimeout 0)'), 0);

(async () => {
  await nextTick();
  console.log('microtask (nextTick): flushed, render is caught up');
})();

console.log('sync end');`,
        expected: [
          'render: 0',
          'sync: still shows the pre-write render',
          'sync end',
          'render: 5',
          'microtask (nextTick): flushed, render is caught up',
          'macrotask (setTimeout 0)',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Three kinds of code are in flight: the plain synchronous lines, the awaited `nextTick()`, and a `setTimeout(fn, 0)`. Which finishes first — and does the timer ever get ahead of the microtask queue?"]),
          H('Approach', ["All synchronous lines run first, including the log right before the IIFE suspends at `await` — the effect's re-run is only queued, not run yet. Once the synchronous code is done, microtasks drain: the flush runs the render job, then the awaited `nextTick()` resumes. Only after every microtask is gone does the `setTimeout` callback — a macrotask — get a turn."]),
          H('Solution', ["Sync first, in program order; then the whole microtask queue drains, flush and all; the macrotask waits for every microtask to finish, even one scheduled for `0` ms."],
            `render: 0
sync: still shows the pre-write render
sync end
render: 5
microtask (nextTick): flushed, render is caught up
macrotask (setTimeout 0)`),
        ],
      },
    ],
  },
];
