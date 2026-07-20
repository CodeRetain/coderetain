// Curriculum content, ported verbatim from the prototype (content.js).
// Do not hand-edit prose/stubs/tests here — they are calibrated so every
// stub fails its suite and every solution passes. Edits go through the
// (future) content pipeline, not this file.
import type { Concept } from '../types';
import { P, H, T } from './parse';

export const CONCEPTS: Concept[] = [
  // ── 01 · Closures ─────────────────────────────────────────────
  {
    id: 'closures', num: '01', title: 'Closures & stale values',
    short: 'Bindings vs. values — why state leaks across instances and snapshots go stale.',
    lessonTitle: 'Closures capture bindings, not values',
    lessonParas: P([
      "A closure carries a live reference to the variables around it — the binding, not the value. Reading a captured variable gives whatever it holds at call time, and every function created in the same scope shares the same bindings.",
      "That one fact explains both classic failure modes. First: state declared in a shared scope leaks — two counters closing over one module-level `count` are one counter with two faces. Second: `var` in a loop creates a single binding for the whole loop, so every callback pushed inside sees the final value; `let` mints a fresh binding per iteration.",
      "The inverse bug is the stale snapshot: you copy a value out of a binding once — into a parameter, or a `const` inside a factory — and keep serving the copy while the source moves on. Function parameters always snapshot: `f(value)` hands over the value as of the call.",
      "For every captured variable, decide which you mean: live (capture the binding, read late — reads track updates) or frozen (copy at creation — reads are stable). Most closure bugs are a mismatch between that intent and the mechanism.",
    ]),
    example: `function build() {
  const fns = [];
  for (var i = 0; i < 3; i++) fns.push(() => console.log('var i =', i));
  for (let j = 0; j < 3; j++) fns.push(() => console.log('let j =', j));
  return fns;
}
build().forEach((f) => f());

let mode = 'draft';
const live = () => console.log('live reads:', mode);
const frozen = ((m) => () => console.log('frozen reads:', m))(mode);
mode = 'published';
live();
frozen();`,
    intro: {
      key: 'closures.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the counter factory', fileLabel: 'counter.js',
      paras: P([
        "`makeCounter()` should mint independent counters. As written, every counter closes over the same module-level `count` — one binding, many faces. Two counters increment each other, and `reset` is a broadcast.",
        "Fix it so each call creates its own state. Keep the returned shape — `{ inc, get, reset }` — and the semantics: `inc()` returns the new count.",
      ]),
      stub: `let count = 0; // shared by every counter -- this is the bug

function makeCounter() {
  return {
    inc() { count += 1; return count; },
    get() { return count; },
    reset() { count = 0; },
  };
}`,
      solution: `function makeCounter() {
  let count = 0; // one fresh binding per call
  return {
    inc() { count += 1; return count; },
    get() { return count; },
    reset() { count = 0; },
  };
}`,
      tests: [
        T('inc() returns the updated count', "const c = makeCounter(); assertEqual(c.inc(), 1, 'first inc'); assertEqual(c.inc(), 2, 'second inc');"),
        T('two counters are independent', "const a = makeCounter(), b = makeCounter(); a.inc(); a.inc(); b.inc(); assertEqual(a.get(), 2, 'a.get()'); assertEqual(b.get(), 1, 'b.get()');"),
        T('get() is a pure read', "const c = makeCounter(); c.inc(); c.get(); c.get(); assertEqual(c.get(), 1);"),
        T('reset() only touches its own counter', "const a = makeCounter(), b = makeCounter(); a.inc(); b.inc(); b.inc(); a.reset(); assertEqual(a.get(), 0, 'a after reset'); assertEqual(b.get(), 2, 'b untouched');"),
        T('fresh counters start at 0', "makeCounter().inc(); assertEqual(makeCounter().get(), 0);"),
      ],
      hints: [
        H('Nudge', ["Count the `count` bindings. Create three counters in your head — how many variables named `count` exist?"]),
        H('Approach', ["The state has to be born inside `makeCounter`, so each call mints a fresh binding for the three methods to close over. Moving one line is enough."]),
        H('Solution', ["Declare `count` inside the factory. Each call creates a new binding; the returned methods share it, and nothing else can reach it."],
          `function makeCounter() {
  let count = 0; // one fresh binding per call
  return {
    inc() { count += 1; return count; },
    get() { return count; },
    reset() { count = 0; },
  };
}`),
      ],
    },
    variants: [
      {
        key: 'closures.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: bindings and snapshots', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
        ]),
        code: `function counterPair() {
  let n = 0;
  return [() => ++n, () => n];
}
const [incA, getA] = counterPair();
const [incB, getB] = counterPair();
incA(); incA(); incB();
console.log(getA(), getB());

var handlers = [];
for (var k = 0; k < 2; k++) {
  handlers.push(function () { console.log('k =', k); });
}
handlers.forEach(function (h) { h(); });

function snapshot(x) {
  return function () { console.log('snap:', x); };
}
let value = 1;
const s = snapshot(value);
value = 99;
s();
console.log('value is now', value);`,
        expected: ['2 1', 'k = 2', 'k = 2', 'snap: 1', 'value is now 99'],
        tests: [],
        hints: [
          H('Nudge', ["Settle two counts before typing anything: how many `n` bindings exist, and how many `k` bindings?"]),
          H('Approach', ["`counterPair()` runs twice — two independent `n`s. The `var k` loop has exactly one binding, and both callbacks read it after the loop finished. `snapshot(value)` copies the number into parameter `x` at call time."]),
          H('Solution', ["Two separate counters give `2 1`. One shared `k` ended at `2` — both callbacks agree. The parameter froze `1`; the binding itself moved on to `99`."],
            `2 1
k = 2
k = 2
snap: 1
value is now 99`),
        ],
      },
      {
        key: 'closures.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the stale poller', fileLabel: 'poller.js',
        paras: P([
          "`makePoller(store).report()` should reflect the store's current state. Test 1 passes; the rest fail — the poller keeps reporting whatever the store held when the poller was created.",
          "Classic stale snapshot. Find the line that freezes the value and make the read live instead. `createStore` stays as is; keep the `{ report }` API.",
        ]),
        stub: `function createStore(initial) {
  let state = initial;
  return {
    get: () => state,
    set: (next) => { state = next; },
  };
}

function makePoller(store) {
  const current = store.get();
  return {
    report() { return 'status: ' + current; },
  };
}`,
        solution: `function createStore(initial) {
  let state = initial;
  return {
    get: () => state,
    set: (next) => { state = next; },
  };
}

function makePoller(store) {
  return {
    report() { return 'status: ' + store.get(); },
  };
}`,
        tests: [
          T('report() reads the store', "const s = createStore('ok'); const p = makePoller(s); assertEqual(p.report(), 'status: ok');"),
          T('report() sees updates made after creation', "const s = createStore('ok'); const p = makePoller(s); s.set('degraded'); assertEqual(p.report(), 'status: degraded');"),
          T('repeated reports track the store', "const s = createStore(1); const p = makePoller(s); s.set(2); const first = p.report(); s.set(3); assertEqual(first, 'status: 2', 'after first set'); assertEqual(p.report(), 'status: 3', 'after second set');"),
          T('two pollers stay separate', "const s1 = createStore('a'), s2 = createStore('b'); const p1 = makePoller(s1), p2 = makePoller(s2); s1.set('a2'); assertEqual(p1.report(), 'status: a2'); assertEqual(p2.report(), 'status: b');"),
        ],
        hints: [
          H('Nudge', ["When does `store.get()` actually run — once per report, or once ever?"]),
          H('Approach', ["`const current = store.get()` freezes the value at poller creation. You want a live read: call `store.get()` inside `report`, at call time."]),
          H('Solution', ["Delete the snapshot line and read the store inside `report`. The closure now captures `store` — a stable reference — instead of a copied value."],
            `function makePoller(store) {
  return {
    report() { return 'status: ' + store.get(); },
  };
}`),
        ],
      },
    ],
  },
  // ── 02 · Array methods ────────────────────────────────────────
  {
    id: 'arrays', num: '02', title: 'map / forEach / reduce returns',
    short: 'The three return contracts, and the accumulator everyone forgets to hand back.',
    lessonTitle: 'map, forEach, reduce: what comes back',
    lessonParas: P([
      "`map`, `forEach`, and `reduce` differ in exactly one contract: what comes back. `map` returns a new array, same length, element `i` = `fn(arr[i])` — use it only if you want that array. `forEach` returns `undefined`, always; it exists for side effects, so `const x = arr.forEach(...)` is a bug every time, and `return` inside the callback only skips that element — there is no `break`.",
      "`reduce` threads an accumulator: whatever the callback returns becomes `acc` for the next iteration. Forget the `return` — easy with braced arrows and object accumulators — and the next iteration receives `undefined`, then dies at `acc[key]`. Without a seed, element 0 becomes the initial `acc` and empty arrays throw: pass the seed.",
      "Two sharper edges. Callbacks receive `(value, index, array)` — so `arr.map(parseInt)` feeds the index in as a radix and returns `[10, NaN, 2]`. And none of the three await anything: an `async` callback gives `map` an array of promises, and gives `forEach` nothing you can wait for.",
    ]),
    example: `const ns = [3, 1, 4];
console.log('map:', ns.map((n) => n * 2));
console.log('forEach:', ns.forEach((n) => n * 2));
console.log('reduce:', ns.reduce((acc, n) => acc + n, 0));
console.log('parseInt trap:', ['10', '10', '10'].map(parseInt));`,
    intro: {
      key: 'arrays.intro', kind: 'write', kindLabel: 'implement', title: 'Implement groupBy with reduce', fileLabel: 'group-by.js',
      paras: P([
        "Implement `groupBy(arr, fn)`: an object mapping `String(fn(item))` to the array of items that produced that key, in input order.",
        "Use the `reduce` with the object seed already in place. The contract the tests enforce: empty input gives `{}`, the input array is not mutated, keys are stringified.",
        "The classic failure here is not the bucketing — it is what your callback hands to the next iteration.",
      ]),
      stub: `function groupBy(arr, fn) {
  return arr.reduce((acc, item) => {
    // bucket item under String(fn(item)) -- then hand the accumulator onward
  }, {});
}`,
      solution: `function groupBy(arr, fn) {
  return arr.reduce((acc, item) => {
    const key = String(fn(item));
    (acc[key] = acc[key] || []).push(item);
    return acc;
  }, {});
}`,
      tests: [
        T('groups numbers by parity', "assertDeepEqual(groupBy([1, 2, 3, 4, 5], (n) => n % 2 ? 'odd' : 'even'), { odd: [1, 3, 5], even: [2, 4] });"),
        T('keys are stringified', "assertDeepEqual(groupBy([1, 2, 3], (n) => n > 2), { 'false': [1, 2], 'true': [3] });"),
        T('preserves input order within groups', "assertDeepEqual(groupBy(['bb', 'a', 'cc', 'd'], (s) => s.length), { '1': ['a', 'd'], '2': ['bb', 'cc'] });"),
        T('empty input gives an empty object', "assertDeepEqual(groupBy([], (x) => x), {});"),
        T('does not mutate the input', "const input = [1, 2, 3]; groupBy(input, (n) => n); assertDeepEqual(input, [1, 2, 3]);"),
        T('single group', "assertDeepEqual(groupBy([2, 4], () => 'all'), { all: [2, 4] });"),
      ],
      hints: [
        H('Nudge', ["The seed is already in place. Your callback has two jobs — do the bucketing, and hand the accumulator onward."]),
        H('Approach', ["Compute `const key = String(fn(item))`. Make sure `acc[key]` is an array (create it on first sight), push, then `return acc`. Without that return, the next iteration receives `undefined`."]),
        H('Solution', ["The `(acc[key] = acc[key] || []).push(item)` idiom creates-or-reuses the bucket in one line. The `return acc` is the part the tests are really about."],
          `function groupBy(arr, fn) {
  return arr.reduce((acc, item) => {
    const key = String(fn(item));
    (acc[key] = acc[key] || []).push(item);
    return acc;
  }, {});
}`),
      ],
    },
    variants: [
      {
        key: 'arrays.v1', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: countBy, two missing lines', fileLabel: 'count-by.js',
        paras: P([
          "`countBy` tallies items by key: `countBy(['a','b','a'], (w) => w)` gives `{ a: 2, b: 1 }`. Two critical lines are blanked out as numbered comments.",
          "Replace line (1) with the counting logic — a key you have never seen starts from 0 — and line (2) with the line everyone forgets. Leave the rest untouched.",
        ]),
        stub: `function countBy(arr, fn) {
  return arr.reduce((acc, item) => {
    const key = String(fn(item));
    /* (1) count this key -- a first sighting starts from 0 */
    /* (2) the line everyone forgets */
  }, {});
}`,
        solution: `function countBy(arr, fn) {
  return arr.reduce((acc, item) => {
    const key = String(fn(item));
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}`,
        tests: [
          T('counts words', "assertDeepEqual(countBy(['a', 'b', 'a', 'a'], (w) => w), { a: 3, b: 1 });"),
          T('counts by computed key', "assertDeepEqual(countBy([1.1, 2.7, 1.9], Math.floor), { '1': 2, '2': 1 });"),
          T('empty input gives an empty object', "assertDeepEqual(countBy([], (x) => x), {});"),
          T('accumulator survives every iteration', "assertDeepEqual(countBy('mississippi'.split(''), (c) => c), { m: 1, i: 4, s: 4, p: 2 });"),
        ],
        hints: [
          H('Nudge', ["Line (2) returns something. Line (1) reads a slot that may not exist yet."]),
          H('Approach', ["`acc[key] = (acc[key] || 0) + 1` — the `|| 0` covers the first sighting. Then `return acc`: reduce feeds your return value to the next iteration."]),
          H('Solution', ["Any equivalent counting line passes; the non-negotiable one is `return acc`."],
            `acc[key] = (acc[key] || 0) + 1;
return acc;`),
        ],
      },
      {
        key: 'arrays.v2', kind: 'write', kindLabel: 'implement', title: 'Write: partition from spec', fileLabel: 'partition.js',
        paras: P([
          "Implement `partition(arr, pred)` returning `[kept, rejected]`: `kept` holds items where `pred(item)` is truthy, `rejected` the rest, both preserving input order.",
          "Truthiness, not `=== true`. Empty input yields `[[], []]`. Do not mutate the input. A `reduce` over a `[[], []]` seed is the idiomatic single pass, but any correct implementation passes.",
        ]),
        stub: `function partition(arr, pred) {
  // return [kept, rejected]
}`,
        solution: `function partition(arr, pred) {
  return arr.reduce(([kept, rejected], item) => {
    (pred(item) ? kept : rejected).push(item);
    return [kept, rejected];
  }, [[], []]);
}`,
        tests: [
          T('splits by predicate', "assertDeepEqual(partition([1, 2, 3, 4], (n) => n % 2 === 0), [[2, 4], [1, 3]]);"),
          T('keeps order on both sides', "assertDeepEqual(partition(['aa', 'b', 'ccc', 'd'], (s) => s.length > 1), [['aa', 'ccc'], ['b', 'd']]);"),
          T('empty input gives [[], []]', "assertDeepEqual(partition([], (x) => x), [[], []]);"),
          T('all pass / all fail', "assertDeepEqual(partition([1, 2], () => true), [[1, 2], []]); assertDeepEqual(partition([1, 2], () => false), [[], [1, 2]]);"),
          T('truthiness, not strict boolean', "assertDeepEqual(partition([0, 1, '', 2], (x) => x), [[1, 2], [0, '']]);"),
          T('does not mutate the input', "const inp = [3, 1]; partition(inp, (n) => n > 1); assertDeepEqual(inp, [3, 1]);"),
        ],
        hints: [
          H('Nudge', ["One pass means one traversal building both buckets at once. What single value can thread two arrays through a reduce?"]),
          H('Approach', ["Seed with `[[], []]`, destructure in the callback, push into `kept` or `rejected` by truthiness, return the pair."]),
          H('Solution', ["A `for...of` loop or two `filter` passes also satisfy the spec; the reduce shape is shown because the seed-and-return contract is the concept under test."],
            `function partition(arr, pred) {
  return arr.reduce(([kept, rejected], item) => {
    (pred(item) ? kept : rejected).push(item);
    return [kept, rejected];
  }, [[], []]);
}`),
        ],
      },
    ],
  },
  // ── 03 · Promises & microtasks ────────────────────────────────
  {
    id: 'promises', num: '03', title: 'Promises & the microtask queue',
    short: 'Sync, then microtasks, then timers — and what await actually schedules.',
    lessonTitle: 'The microtask queue',
    lessonParas: P([
      "The event loop runs one macrotask to completion — the script itself, a timer callback, an I/O event — then drains the entire microtask queue, then moves on. Promise reactions (`.then`, `.catch`, `.finally`) and resumption after `await` are microtasks. `setTimeout(fn, 0)` is a macrotask: it waits behind every pending microtask.",
      "Three rules settle most ordering questions. One: synchronous code finishes first — including an `async` function's body up to its first `await`; calling one does not yield. Two: the microtask drain is exhaustive — microtasks queued during the drain run in the same drain, before any timer. Three: `await x` always suspends, even when `x` is not a promise; the rest of the function is queued as a microtask.",
      "The bugs follow mechanically. Calling an async function without `await` hands you a pending promise — `config.retries` on a promise is `undefined`. And `forEach(async ...)` fires every callback and returns immediately; nothing collects those promises, so the caller proceeds with whatever state existed synchronously.",
    ]),
    example: `console.log('A: sync');
setTimeout(() => console.log('E: timer - macrotask'), 0);
Promise.resolve().then(() => console.log('C: .then - microtask'));
(async () => {
  console.log('B: async body is sync until the first await');
  await null;
  console.log('D: resumed after await - microtask');
})();
console.log('A2: still sync');`,
    intro: {
      key: 'promises.intro', kind: 'fix', kindLabel: 'fix the bug', title: "Fix hydrate's early return", fileLabel: 'hydrate.js',
      paras: P([
        "`hydrate(ids)` should resolve to the fetched records in input order. It resolves to `[]`: `forEach(async ...)` fires the callbacks and returns immediately — each `await fakeFetch(id)` suspends its own callback, nothing awaits those, and `return records` runs before a single push.",
        "Fix `hydrate`. `fakeFetch` is the data source and stays as is — its delays are deliberately uneven, so completion order is not input order. `Promise.all` over a `map` preserves input order; a sequential `for...of` with `await` also passes.",
      ]),
      stub: `// Simulated network: uneven delays on purpose. Do not edit.
function fakeFetch(id) {
  const delay = id % 2 === 0 ? 8 : 1;
  return new Promise((resolve) => {
    setTimeout(() => resolve({ id: id, name: 'record-' + id }), delay);
  });
}

async function hydrate(ids) {
  const records = [];
  ids.forEach(async (id) => {
    const r = await fakeFetch(id);
    records.push(r);
  });
  return records; // runs before a single push above
}`,
      solution: `// Simulated network: uneven delays on purpose. Do not edit.
function fakeFetch(id) {
  const delay = id % 2 === 0 ? 8 : 1;
  return new Promise((resolve) => {
    setTimeout(() => resolve({ id: id, name: 'record-' + id }), delay);
  });
}

async function hydrate(ids) {
  return Promise.all(ids.map((id) => fakeFetch(id)));
}`,
      tests: [
        T('resolves with one record per id', "const r = await hydrate([1, 2, 3]); assertEqual(r.length, 3, 'records length');"),
        T('input order survives uneven delays', "const r = await hydrate([2, 1, 4, 3]); assertDeepEqual(r.map((x) => x.id), [2, 1, 4, 3]);"),
        T('records are the resolved objects', "const r = await hydrate([5]); assertDeepEqual(r[0], { id: 5, name: 'record-5' });"),
        T('empty input resolves to []', "assertDeepEqual(await hydrate([]), []);"),
      ],
      hints: [
        H('Nudge', ["Add a `console.log` after the `forEach` and one inside the callback. Which fires first? What is in `records` when `return` runs?"]),
        H('Approach', ["You need promises you can actually await. `ids.map((id) => fakeFetch(id))` gives an array of promises; `Promise.all` resolves them in input order regardless of completion order. A `for...of` with `await` also passes — sequential but correct."]),
        H('Solution', ["`forEach` discards the promises its async callbacks return, so nothing can wait for them. `map` keeps them; `Promise.all` preserves input order."],
          `async function hydrate(ids) {
  return Promise.all(ids.map((id) => fakeFetch(id)));
}`),
      ],
    },
    variants: [
      {
        key: 'promises.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: sync, micro, macro', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Work it in three passes: all synchronous output first, then one exhaustive microtask drain — watch what the drain itself enqueues — then timers.",
        ]),
        code: `console.log('start');

setTimeout(() => console.log('timeout'), 0);

Promise.resolve()
  .then(() => console.log('then 1'))
  .then(() => console.log('then 2'));

(async function main() {
  console.log('main sync');
  await null;
  console.log('after await');
})();

console.log('end');`,
        expected: ['start', 'main sync', 'end', 'then 1', 'after await', 'then 2', 'timeout'],
        tests: [],
        hints: [
          H('Nudge', ["Three passes: every synchronous log first — an async function body is synchronous up to its first `await` — then one exhaustive microtask drain, then timers."]),
          H('Approach', ["When sync ends, the microtask queue holds [`then 1`, resume-after-await] in that order. Running `then 1` enqueues `then 2` behind the resume. The timer goes last no matter what."]),
          H('Solution', ["Sync: `start`, `main sync` (body runs until `await null`), `end`. Drain: `then 1`, `after await`, then the freshly-queued `then 2`. Macrotask: `timeout`."],
            `start
main sync
end
then 1
after await
then 2
timeout`),
        ],
      },
      {
        key: 'promises.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the missing await', fileLabel: 'profile.js',
        paras: P([
          "`getProfile(id)` should resolve to `'<name> on <plan>'`. It resolves to nonsense with `undefined` in it, and the tests say so.",
          "One keyword is missing on one line. Find it. `db` is fine — don't touch it.",
        ]),
        stub: `const db = {
  async user(id) {
    return { id: id, name: ['Ada', 'Grace', 'Edsger'][id % 3], planId: id % 2 };
  },
  async plan(planId) {
    return { name: planId === 0 ? 'free' : 'pro' };
  },
};

async function getProfile(id) {
  const user = db.user(id);
  const plan = await db.plan(user.planId);
  return user.name + ' on ' + plan.name;
}`,
        solution: `const db = {
  async user(id) {
    return { id: id, name: ['Ada', 'Grace', 'Edsger'][id % 3], planId: id % 2 };
  },
  async plan(planId) {
    return { name: planId === 0 ? 'free' : 'pro' };
  },
};

async function getProfile(id) {
  const user = await db.user(id);
  const plan = await db.plan(user.planId);
  return user.name + ' on ' + plan.name;
}`,
        tests: [
          T('id 0 resolves to name on plan', "assertEqual(await getProfile(0), 'Ada on free');"),
          T('id 1 resolves to name on plan', "assertEqual(await getProfile(1), 'Grace on pro');"),
          T("no 'undefined' leaks into the string", "const s = await getProfile(2); assertEqual(s.includes('undefined'), false, 'contains undefined?');"),
          T('getProfile still returns a promise', "const p = getProfile(0); assertEqual(typeof p.then, 'function'); await p;"),
        ],
        hints: [
          H('Nudge', ["Log `user` right after the assignment. What is its type?"]),
          H('Approach', ["`db.user(id)` returns a promise. Without `await`, `user.planId` reads a property off the promise object — `undefined`. One keyword on one line."]),
          H('Solution', ["`await db.user(id)` resolves before the property access. `plan` was already awaited; only `user` was missing it."],
            `async function getProfile(id) {
  const user = await db.user(id);
  const plan = await db.plan(user.planId);
  return user.name + ' on ' + plan.name;
}`),
        ],
      },
    ],
  },
];