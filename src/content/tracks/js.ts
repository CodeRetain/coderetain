// Curriculum content, ported verbatim from the prototype (content.js).
// Do not hand-edit prose/stubs/tests here — they are calibrated so every
// stub fails its suite and every solution passes. Edits go through the
// (future) content pipeline, not this file.
import type { Concept } from '../../types';
import { D, H, L, O, ORI, P, T } from '../parse';

export const JS_CONCEPTS: Concept[] = [
  // ── 01 · Closures ─────────────────────────────────────────────
  {
    id: 'closures', num: '01', track: 'js', title: 'Closures & stale values',
    short: 'A closure reads variables, not saved values. What changes later depends on whether code reassigns a variable or mutates an object.',
    meta: {
      prerequisites: [],
      objectives: [
        'Explain why a closure sees a reassignment that happens after it was created',
        'Distinguish reassigning a variable, copying a primitive and copying an object reference',
        'Explain why var loops share one binding and let loops create one per iteration',
        'Give each factory call its own state instead of a shared module binding',
      ],
      difficulty: 'foundational',
      runtime: 'worker-js',
      tags: ['closures', 'scope', 'bindings'],
    },
    lessonTitle: 'Closures capture bindings, not values',
    orientation: ORI({
      hook: 'You built two counters from the same factory, and incrementing one also incremented the other. Or a callback ran later and logged the value a loop variable had when the loop ended.',
      what: 'A closure is a function that can still use the variables of the scope it was created in, after that scope has finished running. Both bugs above come from which variables a function can use, and whether other functions share them.',
      terms: [
        ['closure', 'A function together with the variables of the scope it was created in.'],
        ['binding', 'The association between a declared name and its current value. Reassigning the name changes the binding.'],
        ['capture', 'A closure keeping access to a binding from an outer scope. The closure reads the binding when it runs, not when it was created.'],
        ['object reference', 'The value a variable holds when it refers to an object. Copying it gives a second reference to the same object.'],
        ['factory function', 'A function whose job is to create and return a new object or function, usually with its own private state.'],
      ],
    }),
    lessonBody: L([
      { model: "A closure keeps access to the outer variable itself, not to the value it held when the closure was created. Passing a variable as an argument copies its current value into the parameter, and for an object that value is a reference to the same object." },
      "In the code below, `speak` does not save `'hi'`. It reads `greeting` each time it runs, so a reassignment before the call is visible inside it:",
      { code: `let greeting = 'hi';
const speak = () => console.log(greeting);
greeting = 'hello';
speak(); // logs: hello` },
      "Functions created in the same scope share that scope's bindings. If a factory's state is declared outside the factory, every object it returns uses the same variable:",
      { code: `let count = 0; // declared once, outside the factory
const makeCounter = () => ({ inc: () => ++count });
const a = makeCounter();
const b = makeCounter();
a.inc(); a.inc();
b.inc(); // returns 3, because a and b increment the same count` },
      "Declaring `count` inside `makeCounter` fixes it, because each call then creates a new scope with its own `count`.",
      "Loops follow the same rule. A `var` loop has one binding for the whole loop. A `let` loop creates a new binding for each iteration and copies the current value into it. Predict both lines, then reveal them:",
      { code: `const fns = [];
for (var i = 0; i < 3; i++) fns.push(() => i);
console.log('var:', fns.map((f) => f()));

const gns = [];
for (let j = 0; j < 3; j++) gns.push(() => j);
console.log('let:', gns.map((g) => g()));`,
        expected: ['var: [3, 3, 3]', 'let: [0, 1, 2]'] },
      "Passing a value as an argument is different from capturing a variable. JavaScript copies the argument's current value into the parameter. A closure that reads the parameter does not see later reassignments of the original variable. What the copy means depends on the kind of value:",
      "1. A primitive, such as a string or a number, is copied. Nothing done to the original variable afterwards affects the parameter.",
      "2. An object is not copied. The parameter receives a copy of the reference, so it refers to the same object. Changing a property of that object is visible through both names. Reassigning the original variable to a different object is not.",
      "The program below captures one variable directly and passes two others as arguments. Predict both lines, then reveal them:",
      { code: `let label = 'draft';
let settings = { mode: 'draft' };

const readSettings = () => settings.mode;           // reads the variable when called
const keepLabel = ((l) => () => l)(label);          // parameter holds a copy of the string
const keepObject = ((s) => () => s.mode)(settings); // parameter holds a reference to the object

label = 'review';
settings.mode = 'review'; // changes the object both names refer to
console.log(readSettings(), keepLabel(), keepObject());

settings = { mode: 'published' }; // binds the variable to a new object
console.log(readSettings(), keepObject());`,
        expected: ['review draft review', 'published review'] },
      "Check each value against the three cases. `readSettings` reads the variable `settings` when it runs, so it follows both the mutation and the reassignment. `keepLabel` holds its own copy of the string `'draft'`. `keepObject` holds a reference to the original object, so it sees the property change, and it keeps referring to that object after `settings` is reassigned.",
      { pitfall: "const on the function does not fix the captured value", paras: [
        "`const` prevents reassigning the name it declares. It has no effect on the variables a function reads. `const speak = () => greeting` still reads `greeting` each time it runs. To keep a value from one moment, copy it into a parameter or into a variable declared inside the scope that creates the function. If that value is an object, remember that you copied a reference, not the object.",
      ] },
      { deepdive: "How the specification describes closures", paras: [
        "The language specification models each scope as an Environment Record. A function object stores a reference to the Environment Record that was current when the function was created, and reading a variable looks it up there when the function runs. Two functions created in the same scope evaluation store the same record, which is why they share bindings.",
        "For a `let` loop, the specification creates a new Environment Record for each iteration and copies the loop variable's value into it. That is why each callback in the `let` loop sees its own value.",
        "Where an engine stores these records is not part of the language. An engine might keep captured variables in a heap-allocated object and leave the others on the stack, and that choice can change between engine versions. The behavior you can rely on is the one the specification defines.",
      ] },
      "For each variable a function uses, decide which behavior you need. If it should see later changes, read the outer variable. If it should keep the value from one moment, copy the value into a parameter or a local variable, and copy the object as well if later mutations must not show through.",
      "Recap: (1) A closure reads an outer variable when it runs, so it sees reassignments made before that call. (2) Functions created in the same scope share its bindings, which is how two counters from one factory can share one `count`. (3) A `var` loop has one binding, and a `let` loop creates a new binding for each iteration. (4) An argument copies the current value into a parameter. A primitive is copied, and an object reference still refers to the same object, so later mutations show through it. (5) How an engine stores captured variables is an implementation detail. Rely on the behavior the specification defines.",
    ]),
    example: `function build() {
  const fns = [];
  for (var i = 0; i < 3; i++) fns.push(() => console.log('var i =', i));
  for (let j = 0; j < 3; j++) fns.push(() => console.log('let j =', j));
  return fns;
}
build().forEach((f) => f());

let mode = 'draft';
const readMode = () => console.log('reads the variable:', mode);
const keepMode = ((m) => () => console.log('reads the parameter:', m))(mode);
mode = 'published';
readMode();
keepMode();`,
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
          H('Approach', ["`counterPair()` runs twice — two independent `n`s. The `var k` loop has exactly one binding, and both callbacks read it after the loop has finished, when `k` sits at `2`. `snapshot(value)` copies the number into parameter `x` at call time."]),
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
      {
        key: 'closures.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: var vs let in a loop of arrow closures', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Two loops, two binding rules. Count how many `i` bindings `var` creates for the whole loop, and how many `j` bindings `let` mints — one per iteration — before you read what each closure sees.",
        ]),
        code: `const closuresVar = [];
for (var i = 0; i < 3; i++) {
  closuresVar.push(() => i);
}
console.log('var:', closuresVar[0](), closuresVar[1](), closuresVar[2]());

const closuresLet = [];
for (let j = 0; j < 3; j++) {
  closuresLet.push(() => j);
}
console.log('let:', closuresLet[0](), closuresLet[1](), closuresLet[2]());`,
        expected: ['var: 3 3 3', 'let: 0 1 2'],
        tests: [],
        hints: [
          H('Nudge', ["Before reading a single call, count the bindings: how many `i`s does the `var` loop create for its whole run, and how many `j`s does `let` mint?"]),
          H('Approach', ["`var i` is one function-scoped binding, and it increments one last time after the final passing test — so it ends at `3`, and every closure reads that same final `i`. `let j` mints a fresh binding each iteration, so each closure keeps its own snapshot of `j`."]),
          H('Solution', ["One shared `i` ends at `3` — all three arrows agree. Three independent `j` bindings preserve `0`, `1`, `2` in order."],
            `var: 3 3 3
let: 0 1 2`),
        ],
      },
      {
        key: 'closures.v4', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: where the counter keeps its state', fileLabel: 'read-only',
        paras: P([
          "Two versions of the same counter factory, one line apart. Both build two counters, increment `a` twice and `b` once, then print the two readings.",
          "Read both, then commit to the one claim that holds. The wrong options are the models that let this bug ship.",
        ]),
        a: {
          label: 'version A — counter.js',
          code: `function makeCounter(start) {
  let n = start;
  return { inc: () => ++n, get: () => n };
}
const a = makeCounter(0);
const b = makeCounter(10);
a.inc(); a.inc();
b.inc();
console.log(a.get(), b.get());`,
        },
        b: {
          label: 'version B — counter.js',
          code: `let n;
function makeCounter(start) {
  n = start;
  return { inc: () => ++n, get: () => n };
}
const a = makeCounter(0);
const b = makeCounter(10);
a.inc(); a.inc();
b.inc();
console.log(a.get(), b.get());`,
        },
        options: [
          O('one-binding', "B prints `13 13`: one `n` exists in the whole program, `makeCounter(10)` overwrote it, and every method on both counters reads that one binding.", true),
          O('same-output', "Both print `2 11`. `n = start` inside the factory gives each call its own `n`, the same way A's `let n = start` does."),
          O('last-write', "B prints `12 11`: each counter keeps the value it was built with, and only writes made after construction are shared."),
          O('tdz', "B throws: the arrows read `n` while it is still uninitialized, which is a temporal dead zone error."),
        ],
        explain: D([
          "The difference is one keyword, and it decides how many bindings exist. A declares `let n` inside the factory, so every call allocates a fresh binding and the two arrows returned by that call are the only things that can reach it. B declares `n` once at module scope; `n = start` is an assignment to that single binding, not a declaration, so the second `makeCounter` call reset the counter the first one was already using.",
          "That is why B prints `13 13` and not `12 11`. There is no per-counter state to keep — `a.get` and `b.get` are two functions reading the same slot, so after three increments off a base of `10` they agree, and they will keep agreeing forever.",
          "The dead-zone reading is the tempting one because `let n;` looks unfinished. It isn't: a `let` with no initializer is initialized to `undefined` the moment the declaration executes, and that happens on line 1, long before any arrow runs. TDZ would only bite if a call reached `n` from above its declaration.",
          "The transferable rule: count the bindings before you reason about the values. State that must be per-instance has to be declared inside the factory — assigning to an outer name from inside one is the same shared-state bug wearing a factory's clothes.",
        ], `function makeCounter(start) {
  let n = start; // declaration inside the factory -> one binding per call
  return { inc: () => ++n, get: () => n };
}`),
        tests: [],
        hints: [
          H('Nudge', ["Count the `n` bindings in each version. Not the assignments — the declarations."]),
          H('Approach', ["In A, `let n = start` runs once per call, so two calls mean two bindings. In B there is a single module-level `n`; `n = start` writes to it, so the second `makeCounter(10)` clobbers whatever the first counter was using. Then work out what three increments off that one binding print."]),
          H('Solution', ["The claim that holds is that B prints `13 13` from a single shared `n`. B's `let n;` is initialized to `undefined` on line 1, so nothing is ever read inside a dead zone."]),
        ],
      },
      {
        key: 'closures.v5', kind: 'write', kindLabel: 'implement', title: 'Write: once, from spec', fileLabel: 'once.js',
        paras: P([
          "Implement `once(fn)`: it returns a wrapper that calls `fn` on the first invocation and, from then on, hands back that first result without calling `fn` again.",
          "Later arguments are ignored — the wrapper is a latch, not a cache keyed by input. Two wrappers built from the same function are independent. And `undefined` is a real result: a `fn` that returns nothing must still be called exactly once.",
          "That last clause is what rules out the shortest implementation. Decide what you are actually remembering: that a value arrived, or that the call happened.",
        ]),
        stub: `function once(fn) {
  // return a wrapper that calls fn at most once and reuses its first result
}`,
        solution: `function once(fn) {
  let called = false;
  let value;
  return function (...args) {
    if (!called) {
      called = true;
      value = fn.apply(this, args);
    }
    return value;
  };
}`,
        tests: [
          T('the first call goes through', "const w = once((n) => n * 2); assertEqual(w(5), 10);"),
          T('later calls reuse the first result', "const w = once((n) => n * 2); w(5); assertEqual(w(100), 10, 'second call'); assertEqual(w(), 10, 'third call, no args');"),
          T('fn runs exactly once', "let calls = 0; const w = once(() => { calls += 1; return calls; }); w(); w(); w(); assertEqual(calls, 1);"),
          T('a fn returning undefined is still called only once', "let calls = 0; const w = once(() => { calls += 1; }); assertEqual(w(), undefined, 'result'); w(); assertEqual(calls, 1, 'call count');"),
          T('two wrappers are independent', "const make = () => once((n) => n); const a = make(), b = make(); assertEqual(a(1), 1, 'a'); assertEqual(b(2), 2, 'b'); assertEqual(a(9), 1, 'a again');"),
          T('all arguments reach fn on that first call', "const w = once((...args) => args.join('-')); assertEqual(w(1, 2, 3), '1-2-3');"),
        ],
        hints: [
          H('Nudge', ["The wrapper needs to remember something between calls, and a closure is where that something lives. What exactly does it need to remember?"]),
          H('Approach', ["Two bindings inside `once`: a boolean for whether the call has happened, and a slot for the result. Guard on the boolean — not on whether the slot is still `undefined`, because `undefined` is a legal result."]),
          H('Solution', ["`called` is the latch; `value` is the memory. Both are declared inside `once`, so every wrapper gets its own pair."],
            `function once(fn) {
  let called = false;
  let value;
  return function (...args) {
    if (!called) {
      called = true;
      value = fn.apply(this, args);
    }
    return value;
  };
}`),
        ],
        debrief: D([
          "A working alternative drops the boolean by rewriting the thing being called. The wrapper delegates to an inner `impl`; the first invocation computes the value and then replaces `impl` with a function that only returns it. The latch is no longer a flag you check — it is the fact that the code path itself has been swapped out.",
          "The trade-off is legibility against branch count. The flag version says what it does on the line you read; the self-replacing version says it in the shape of the code, and a reader has to notice the reassignment to see the guard at all. The flag version is the one to reach for in shared code.",
          "Both share the property that matters here: neither one asks whether the stored value is `undefined`. A `value === undefined` check would look correct on every function that returns something and quietly re-run the ones that don't — which is exactly the kind of bug that only shows up under load, when the second call was supposed to be free.",
        ], `function once(fn) {
  let impl = function (...args) {
    const value = fn.apply(this, args);
    impl = () => value; // the guard becomes the code path
    return value;
  };
  return function (...args) {
    return impl.apply(this, args);
  };
}`),
      },
    ],
  },
  // ── 02 · Array methods ────────────────────────────────────────
  {
    id: 'arrays', num: '02', track: 'js', title: 'map / forEach / reduce returns',
    short: 'The three return contracts, and the accumulator everyone forgets to hand back.',
    meta: {
      prerequisites: [],
      objectives: [
        'Name what map, forEach, and reduce each hand back',
        'Thread a reduce accumulator without dropping it',
        'Spot the (value, index, array) callback trap behind map(parseInt)',
      ],
      difficulty: 'foundational',
      runtime: 'worker-js',
      tags: ['arrays', 'iteration', 'reduce'],
    },
    lessonTitle: 'map, forEach, reduce: what comes back',
    orientation: ORI({
      hook: 'You returned a value inside `forEach` and got `undefined` back. Or the `map` you wrote came out full of `undefined`s, because the callback did the work and never returned it.',
      what: 'These three verbs walk an array the same way and differ in exactly one thing: what they hand back. That single contract is the whole lesson, and it is what every one of those bugs is really about.',
      terms: [
        ['callback', 'The function you hand to the array method; it gets called once per element.'],
        ['accumulator', "The running value `reduce` threads from one step to the next — whatever your callback returned last time."],
        ['chaining', 'Calling another array method straight onto the result, which only works when the previous one handed an array back.'],
      ],
    }),
    lessonBody: L([
      { model: "`map` hands back a new array. `forEach` hands back nothing. `reduce` hands back whatever your callback returns." },
      "It would be reasonable to expect `forEach`'s callback to build a result, the way `map`'s does. It doesn't: `forEach` always hands back `undefined`, and whatever the callback returns is thrown away. `map` collects every return value into a new array, always the same length as the input. Watch the two run over the same numbers:",
      { code: `const doubled = [1, 2, 3].map((n) => n * 2);
const nothing = [1, 2, 3].forEach((n) => n * 2);
console.log(doubled); // → [2, 4, 6]
console.log(nothing); // → undefined   (always -- forEach has no other answer)` },
      "`map`'s output is always the same length as its input, because it writes `fn(arr[i])` at every index. It cannot filter and it cannot skip an element, so an output shorter than the input came from something other than `map`.",
      "`const x = arr.forEach(...)` is a bug every time: `x` is `undefined` on the very first line. And `return` inside a `forEach` callback only ends that one call — it cannot stop the loop, because `forEach` has no `break`.",
      "`reduce` threads an accumulator. Whatever the callback returns becomes `acc` for the next iteration. Watch the thread run:",
      { run: `const sum = [3, 1, 4].reduce((acc, n) => {
  console.log('acc', acc, '+', n, '->', acc + n);
  return acc + n;
}, 0);
console.log('sum:', sum);` },
      { pitfall: "The return you forget is the accumulator", paras: [
        "With a braced arrow and an object accumulator, forgetting `return acc` hands `undefined` to the next iteration, and that iteration dies on its first property access. And without a seed, element 0 becomes the initial `acc` — so an empty array has nothing to start from and throws. Pass the seed.",
      ], code: `['a', 'b', 'a'].reduce((acc, k) => { acc[k] = (acc[k] || 0) + 1; }, {});
// → TypeError: Cannot read properties of undefined (reading 'b')

[].reduce((a, b) => a + b);
// → TypeError: Reduce of empty array with no initial value` },
      { deepdive: "The loop underneath reads `length` once", paras: [
        "All three methods snapshot `length` before the first callback, so elements you push during iteration are never visited — `arr.forEach((v) => arr.push(v))` terminates instead of running forever. And each index gets a has-property check before the callback runs, so a hole in a sparse array is skipped entirely, not handed to you as `undefined`.",
        "`map` keeps those holes in its output: where the callback never ran, nothing was produced, so the new array has the same missing keys. `[1, , 3].map((x) => x * 2)` is `[2, , 6]` — length 3, one key short of it.",
      ] },
      "One sharper edge: callbacks receive `(value, index, array)` — all three arguments, whether you wanted them or not. Predict this one, then reveal:",
      { code: `console.log(['10', '10', '10'].map(parseInt));`,
        expected: ['[10, NaN, 2]'] },
      "`map` calls `parseInt(value, index)`, so the index rides along as `parseInt`'s radix argument. Walk the three calls in order:",
      "1. Index `0` means no radix was given, and `parseInt` treats a missing radix as base 10 — `parseInt('10', 0)` is `10`.",
      "2. Index `1` is not a valid radix at all, so that call gives `NaN`.",
      "3. Index `2` is binary, and `'10'` read in base 2 is `2`.",
      "Pass a one-argument wrapper instead, `(s) => parseInt(s, 10)`, or use `Number`. One more edge worth knowing: none of the three methods await anything, so an `async` callback handed to `map` produces an array of pending promises, and handed to `forEach` produces nothing you can wait for at all.",
      "Recap: (1) `map` returns a new array built from your callback's return values, always the same length as the input. (2) `forEach` always returns `undefined`, so assigning its result or expecting it to build a collection is a bug. (3) `reduce` returns whatever the callback returned last, threaded forward as the accumulator — forgetting to return it is the most common `reduce` bug there is. (4) All three call the callback with `(value, index, array)`, which is why `map(parseInt)` misfires: the index rides in as `parseInt`'s radix. (5) None of the three await anything, so an async callback handed to `map` leaves you an array of pending promises, and one handed to `forEach` leaves you nothing to wait on at all.",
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
        "The classic failure here is what your callback hands to the next iteration, not the bucketing itself.",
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
      {
        key: 'arrays.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: what forEach, map, and reduce hand back', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Arrays print like `[10, 20, 30]`.",
          "All three methods run the same callback shape over the same array. Only their contract for the return value differs — that is the whole puzzle here.",
        ]),
        code: `const nums = [1, 2, 3];
console.log(nums.map((n) => n * 10));
console.log(nums.forEach((n) => n * 10));
console.log(nums.reduce((acc, n) => acc + n, 0));
console.log(nums);`,
        expected: ['[10, 20, 30]', 'undefined', '6', '[1, 2, 3]'],
        tests: [],
        hints: [
          H('Nudge', ["Three different return contracts, same input array. Before reading further, name what each of `map`, `forEach`, and `reduce` hands back — independent of what the callback computes."]),
          H('Approach', ["`map` builds and returns a new array of the callback's results. `forEach` always returns `undefined` — it exists for side effects only. `reduce` returns whatever the callback's last return value was, here the running sum starting from the seed `0`. None of the three touch the original array."]),
          H('Solution', ["`map` gives back a new, transformed array. `forEach` gives back nothing. `reduce` gives back the accumulator's final value. `nums` itself never changed."],
            `[10, 20, 30]
undefined
6
[1, 2, 3]`),
        ],
      },
      {
        key: 'arrays.v4', kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: the reduce callback that forgets', fileLabel: 'read-only',
        paras: P([
          "Two tallies over the same three words. The bucketing line is identical in both; the callbacks differ by one statement.",
          "Read both, then commit to the one claim that holds. Note that the difference does not show up on the first iteration — that is most of why this bug is hard to see in a diff.",
        ]),
        a: {
          label: 'version A — count-by.js',
          code: `const words = ['a', 'b', 'a'];
const counts = words.reduce((acc, w) => {
  acc[w] = (acc[w] || 0) + 1;
  return acc;
}, {});
console.log(counts);`,
        },
        b: {
          label: 'version B — count-by.js',
          code: `const words = ['a', 'b', 'a'];
const counts = words.reduce((acc, w) => {
  acc[w] = (acc[w] || 0) + 1;
}, {});
console.log(counts);`,
          throws: true,
        },
        options: [
          O('b-throws', "B throws on the second element: its callback returns `undefined`, that becomes the next `acc`, and `acc['b']` is a property read on `undefined`.", true),
          O('b-empty', "B prints `{}`. The bucketing still happens on the seed object, but `reduce` returns the callback's last value, which is `undefined` — so nothing is kept."),
          O('b-partial', "B prints `{ a: 1 }`: the seed object survives, so the first tally sticks and the later iterations are simply dropped."),
          O('same', "Both print `{ a: 2, b: 1 }`. The seed object is mutated in place, so what the callback returns makes no difference to the result."),
        ],
        explain: D([
          "`reduce` has exactly one contract: whatever your callback returns becomes `acc` for the next element. A's callback hands the accumulator onward, so all three iterations write to the same object. B's braced arrow returns `undefined`, so the second iteration receives `undefined` as `acc` — and `acc['b'] = ...` on `undefined` is a `TypeError`, thrown before any of the later options could come true.",
          "The first iteration is the trap. It gets the seed `{}` from `reduce` itself, so `acc.a` is set and everything looks fine; the failure is one element later, which is why a two-line smoke test with a single-element array passes and the bug reaches production. Version B on `['a']` alone returns `undefined` without throwing at all.",
          "The two 'partial result' options both assume the mutation is what matters. It isn't — the seed object really is mutated, and if you had held a reference to it you would find `{ a: 1 }` in there afterwards. But `reduce` never looks at that object again; it only ever passes forward what the callback returned.",
          "The rule worth carrying: a braced arrow body returns `undefined` unless you say otherwise. Any reduce whose callback has `{}` around it needs `return acc` as its last line — or drop the braces and let a concise body do it for you.",
        ], `const counts = words.reduce((acc, w) => {
  acc[w] = (acc[w] || 0) + 1;
  return acc; // the accumulator, handed to the next element
}, {});`),
        tests: [],
        hints: [
          H('Nudge', ["Trace the value of `acc` at the start of each of the three iterations, in both versions. The first one is the same in each."]),
          H('Approach', ["`reduce` feeds the callback's return value forward. B's braced arrow has no `return`, so it evaluates to `undefined` — which is what iteration two gets handed as `acc`. Ask what `acc[w] = ...` does when `acc` is `undefined`."]),
          H('Solution', ["The claim that holds is that B throws on the second element. The mutation of the seed object is real but irrelevant: `reduce` passes forward the return value, never the object it handed in."]),
        ],
      },
    ],
  },
  // ── 03 · Promises & microtasks ────────────────────────────────
  {
    id: 'promises', num: '03', track: 'js', title: 'Promises & the microtask queue',
    short: 'Sync, then microtasks, then timers — and what await actually schedules.',
    meta: {
      prerequisites: ['arrays'],
      objectives: [
        'Order sync code, microtasks, and timers for any snippet',
        'Explain what await suspends and what it schedules',
        'Collect async work with Promise.all instead of a forEach that discards it',
      ],
      difficulty: 'intermediate',
      runtime: 'worker-js',
      tags: ['promises', 'async', 'event-loop'],
    },
    lessonTitle: 'The microtask queue',
    orientation: ORI({
      hook: 'Your logs printed in an order you never wrote. A `setTimeout(..., 0)` you expected first came out last, behind a `.then()` you queued after it.',
      what: 'A promise is a placeholder for a value that is not ready yet. The runtime keeps callbacks from settled promises on a separate, higher-priority queue than timers, so the order things run in is not the order you wrote them in.',
      terms: [
        ['event loop', 'The runtime loop that decides what runs next once the current work finishes.'],
        ['macrotask', 'One unit of work from the ordinary queue: a timer callback, an I/O callback, the initial script.'],
        ['microtask', 'A promise callback. The whole microtask queue drains after the current macrotask, before the next one starts.'],
        ['settled', 'A promise that has finished, either fulfilled with a value or rejected with a reason. Only a settled promise queues its callbacks.'],
      ],
    }),
    lessonBody: L([
      { model: "One macrotask runs to completion. Then the microtask queue drains completely. Only then does the next timer get a turn." },
      "Intuition says `setTimeout(fn, 0)` should run before a `.then()` you queue right after it on an already-resolved promise. It runs after, every time. Nothing in the syntax announces why: it lands on a different, higher-priority queue than the timer does. A promise that has not settled yet is a different question — it queues nothing until it does.",
      "Promise reactions — `.then`, `.catch`, `.finally` — and everything after an `await` are microtasks. `setTimeout(fn, 0)` is a macrotask. The zero buys it nothing: a macrotask still waits behind every microtask queued ahead of it, however many that turns out to be.",
      "Now add the two ordering rules, and predict the exact order before revealing:",
      "1. Synchronous code finishes first. An `async` function's body is synchronous too, up to its first `await` — calling the function does not yield by itself.",
      "2. `await x` always suspends the function, even when `x` is not a promise. Everything after it queues as a microtask.",
      { code: `console.log('start');
setTimeout(() => console.log('timer'), 0);
Promise.resolve().then(() => console.log('then 1')).then(() => console.log('then 2'));
(async () => {
  console.log('async body');
  await null;
  console.log('after await');
})();
console.log('end');`,
        expected: ['start', 'async body', 'end', 'then 1', 'after await', 'then 2', 'timer'] },
      "Check your trace against the walk. Four steps, in order:",
      "1. All the synchronous lines run first: `start`, `async body`, `end`.",
      "2. The microtask queue drains next. `then 1` and the resumption after `await null` were both queued during the synchronous code, in that order, so `then 1` runs and then `after await` runs.",
      "3. Running `then 1` queues `then 2`, so it joins the drain already in progress, behind the resumption that was already queued — which is why it lands after `after await`.",
      "4. The timer runs last, behind the entire drain, however long that drain turned out to be.",
      "One more rule, and it's the subtle one. The drain is exhaustive: a microtask queued during the drain still runs in that same drain. A promise chain of any length finishes before a zero-delay timer gets a turn. Run it:",
      { run: `setTimeout(() => console.log('timer, at last'), 0);
Promise.resolve()
  .then(() => console.log('microtask 1'))
  .then(() => console.log('microtask 2 - queued during the drain'))
  .then(() => console.log('microtask 3 - still before the timer'));` },
      { pitfall: "async in the wrong seat", paras: [
        "Calling an async function without `await` hands you a pending promise — `config.retries` on a promise is `undefined`, no error thrown. And `forEach(async ...)` fires every callback and returns immediately; nothing collects those promises, so the caller proceeds with whatever state existed synchronously. Collect with `Promise.all(arr.map(async ...))`, or go sequential with `for...of` and `await`.",
      ] },
      { deepdive: "What `await` compiles into", paras: [
        "An `async` function is one function cut into pieces at every `await`. Each piece after an `await` is registered as a reaction on the awaited promise — the same machinery as `.then` — which is why resumption queues as a microtask even when the value is already known: `await null` first wraps the value in a resolved promise, then schedules the rest of the body on it.",
        "Awaiting a native promise reuses it directly, so `await p` resumes one microtask after `p` settles. Awaiting a hand-rolled thenable goes through the wrap instead, and the resumption lands a tick later — same-looking code, visibly different ordering.",
      ] },
      "Every ordering puzzle here reduces to the same three-way sort: run the synchronous code, drain the microtask queue completely, then let a timer through — in that order, every time.",
      "Recap: (1) Synchronous code always finishes first, including an `async` function's body up to its first `await`. (2) `.then` callbacks and the code after an `await` are microtasks, and the entire microtask queue drains before the next timer runs. (3) `setTimeout(fn, 0)` is a macrotask no matter how small the delay, so it waits behind every microtask queued ahead of it. (4) A microtask queued during the drain still runs in that same drain, which is why a long promise chain finishes before a zero-delay timer. (5) `forEach` cannot wait for the promises its callbacks return, so collect them with `Promise.all` or await them one at a time in a real loop.",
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
        "`hydrate(ids)` should resolve to the fetched records in input order. It resolves to `[]` instead. `forEach(async ...)` fires the callbacks and returns immediately: each `await fakeFetch(id)` suspends its own callback, and `forEach` throws away the promise that callback returned, so nothing can wait for it. `return records` therefore runs before a single push has happened.",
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
      {
        key: 'promises.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: two timers, two microtasks', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "No async functions this time — just synchronous code, two `Promise.resolve().then` calls, and two zero-delay timers. Both queues are first-in-first-out: work out what gets queued, in what order, before anything runs.",
        ]),
        code: `console.log('1: sync start');
setTimeout(() => console.log('2: timeout A'), 0);
Promise.resolve().then(() => console.log('3: microtask A'));
setTimeout(() => console.log('4: timeout B'), 0);
Promise.resolve().then(() => console.log('5: microtask B'));
console.log('6: sync end');`,
        expected: ['1: sync start', '6: sync end', '3: microtask A', '5: microtask B', '2: timeout A', '4: timeout B'],
        tests: [],
        hints: [
          H('Nudge', ["Nothing here awaits anything — sort the six lines into three buckets: synchronous, microtask, macrotask. The label numbers are not the print order."]),
          H('Approach', ["Synchronous code always finishes first: `1` then `6`. Both `.then` callbacks were queued as microtasks before either timer fires, and the microtask queue drains in the order things were queued: `3` before `5`. Only then do the two zero-delay timers fire, in the order they were registered: `2` before `4`."]),
          H('Solution', ["Sync first, both lines. Then the microtask queue drains in FIFO order. Then the timer queue, also FIFO."],
            `1: sync start
6: sync end
3: microtask A
5: microtask B
2: timeout A
4: timeout B`),
        ],
      },
      {
        key: 'promises.v4', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: two ways to run two jobs', fileLabel: 'read-only',
        paras: P([
          "The same `job` function, driven two ways. Each job logs when it starts and when it finishes, with one `await` in between.",
          "Read both, then commit to the one claim that holds about the two output orders.",
        ]),
        a: {
          label: 'version A — runner.js',
          code: `async function job(label) {
  console.log(label, 'start');
  await null;
  console.log(label, 'end');
}
job('one');
job('two');
console.log('after the calls');`,
        },
        b: {
          label: 'version B — runner.js',
          code: `async function job(label) {
  console.log(label, 'start');
  await null;
  console.log(label, 'end');
}
(async () => {
  await job('one');
  await job('two');
  console.log('after the calls');
})();`,
        },
        options: [
          O('interleaved', "A interleaves — `one start`, `two start`, `after the calls`, then `one end`, `two end` — while B runs each job to completion before the next, ending with `after the calls` last.", true),
          O('identical', "Both print the same five lines in the same order. `await` only changes what the caller receives, not when the awaited function's own body runs."),
          O('a-blocks', "A prints `one start`, `one end`, `two start`, `two end`, `after the calls`: each call runs to completion before the next statement, because the body is synchronous until it returns."),
          O('b-last', "B prints `after the calls` first — the arrow's body is suspended at its first `await`, so the surrounding statement finishes ahead of both jobs."),
        ],
        explain: D([
          "Both versions call the same function; only the caller differs. A calls `job` twice without awaiting, so each call runs its body up to the first `await` and returns a pending promise on the spot. Two `start` lines land synchronously, `after the calls` follows them, and only when the script yields do the two queued resumptions print their `end` lines — in the order they were suspended.",
          "B awaits each call, which suspends the arrow's body until `job('one')`'s promise settles. Nothing else in that function runs in the meantime, so the jobs are strictly serialized and `after the calls` prints last.",
          "The `identical` option is the one worth naming, because it states a true fact and draws the wrong conclusion from it. `await` really does not change what happens inside `job` — the body is identical in both versions. What it changes is whether the caller proceeds to its next statement while that body is suspended, and that is what reorders the output.",
          "The rule: a call without `await` starts the work and moves on; a call with `await` starts the work and waits. Neither is the right default. Fan out with `Promise.all` when the jobs are independent, serialize with `await` in a loop when each one depends on the last — and never let the choice be an accident of where you did or didn't type the keyword.",
        ], `await Promise.all([job('one'), job('two')]); // fan out, then join
for (const label of ['one', 'two']) await job(label); // strictly in order`),
        tests: [],
        hints: [
          H('Nudge', ["An async function body is synchronous up to its first `await`. In each version, ask what the caller does at that moment — keep going, or stop?"]),
          H('Approach', ["In A nothing awaits the two calls, so both bodies reach their `await null` and park, and the script keeps running. In B the arrow awaits each call in turn, so `job('two')` cannot start until `job('one')`'s promise has settled. Write out the five lines for each."]),
          H('Solution', ["The claim that holds is the first one: A interleaves the two jobs and prints `after the calls` before either `end`, while B serializes them and prints it last."]),
        ],
      },
      {
        key: 'promises.v5', kind: 'write', kindLabel: 'implement', title: 'Write: inSeries, from spec', fileLabel: 'in-series.js',
        paras: P([
          "Implement `async function inSeries(tasks)`, where `tasks` is an array of zero-argument functions that each return a promise. Run them one at a time, in order, and resolve to the array of their results in that same order.",
          "Strictly sequential: task `n + 1` must not start until task `n` has settled. Empty input resolves to `[]`. If a task rejects, `inSeries` rejects and the remaining tasks never run.",
          "`Promise.all` is the wrong tool here — it starts everything at once. The tests watch for overlap.",
        ]),
        stub: `async function inSeries(tasks) {
  // run each task to completion before starting the next; collect the results
}`,
        solution: `async function inSeries(tasks) {
  const out = [];
  for (const task of tasks) {
    out.push(await task());
  }
  return out;
}`,
        tests: [
          T('results come back in input order', "const mk = (v, ms) => () => new Promise((r) => setTimeout(() => r(v), ms)); assertDeepEqual(await inSeries([mk('a', 8), mk('b', 1), mk('c', 4)]), ['a', 'b', 'c']);"),
          T('no two tasks overlap', "let live = 0, peak = 0; const mk = () => async () => { live += 1; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 2)); live -= 1; }; await inSeries([mk(), mk(), mk()]); assertEqual(peak, 1, 'concurrent tasks');"),
          T('tasks start in order, not all at once', "const started = []; const mk = (n) => async () => { started.push(n); await new Promise((r) => setTimeout(r, 2)); return n; }; const out = await inSeries([mk(1), mk(2), mk(3)]); assertDeepEqual(started, [1, 2, 3], 'start order'); assertDeepEqual(out, [1, 2, 3], 'results');"),
          T('empty input resolves to an empty array', "assertDeepEqual(await inSeries([]), []);"),
          T('a rejection propagates and stops the run', "let ran = 0; const ok = async () => { ran += 1; }; const bad = async () => { throw new Error('nope'); }; let caught = null; try { await inSeries([ok, bad, ok]); } catch (e) { caught = e.message; } assertEqual(caught, 'nope', 'rejection'); assertEqual(ran, 1, 'tasks run before the failure');"),
          T('inSeries returns a promise', "const p = inSeries([]); assertEqual(typeof p.then, 'function'); await p;"),
        ],
        hints: [
          H('Nudge', ["`Promise.all(tasks.map(...))` calls every task before awaiting anything — that is exactly the overlap the tests forbid. What loop shape lets you await inside the loop body?"]),
          H('Approach', ["A `for...of` over `tasks`, awaiting each call and pushing the result, is the whole implementation. `await` inside a `for...of` genuinely suspends the loop; the same `await` inside a `forEach` callback would not."]),
          H('Solution', ["Four lines. The sequencing comes free from awaiting inside a real loop rather than a callback."],
            `async function inSeries(tasks) {
  const out = [];
  for (const task of tasks) {
    out.push(await task());
  }
  return out;
}`),
        ],
        debrief: D([
          "The same sequencing falls out of a `reduce` that threads a promise instead of an array. Each step chains onto the previous promise, so the next task is only called inside a `.then` that runs after the last one settled — the chain is the ordering, and there is no mutable array and no loop.",
          "It is worth being able to read, because the shape shows up wherever tasks are built dynamically. It is not worth preferring: it allocates a promise per task, the accumulator's type (`Promise<T[]>`) is a step removed from what the function returns, and a stack trace from the middle of the chain names the reducer rather than a line you wrote. The `for...of` version says 'in order' out loud.",
          "Both versions get rejection handling for free — an unhandled rejection anywhere short-circuits the rest, because in one case the `await` throws and in the other the chain adopts the rejected state. Neither needs a `try`/`catch` to satisfy the spec.",
        ], `async function inSeries(tasks) {
  return tasks.reduce(
    (chain, task) => chain.then(async (acc) => [...acc, await task()]),
    Promise.resolve([]),
  );
}`),
      },
    ],
  },
  // ── 04 · this & call-sites ────────────────────────────────────
  {
    id: 'this', num: '04', track: 'js', title: 'this & call-sites',
    short: 'The receiver is chosen at the call-site — extraction loses it; bind and arrows pin it down.',
    meta: {
      prerequisites: ['closures'],
      objectives: [
        'Find the receiver at the call-site instead of the definition',
        'Predict what a detached method call does in strict mode',
        'Pin a receiver with bind or an arrow at the hand-off',
      ],
      difficulty: 'intermediate',
      runtime: 'worker-js',
      tags: ['this', 'call-sites', 'bind'],
    },
    lessonTitle: 'this is decided at the call-site',
    orientation: ORI({
      hook: 'The method worked until you passed it somewhere as a callback. Then `this` came back `undefined` and a property read threw, from code you had not touched.',
      what: '`this` is not a property of the function. It is an extra argument that whoever calls the function fills in, and a bare call fills it in with nothing. Move the function and you change the answer.',
      terms: [
        ['call-site', 'The place a function is actually called from. That expression, not the definition, decides `this`.'],
        ['method extraction', 'Pulling a method off its object into a plain variable or a callback slot, which leaves the receiver behind.'],
        ['arrow function', 'A function that has no `this` of its own and reads the one from where it was written.'],
        ['strict mode', 'The mode module and class code always runs in. A plain call gets `this === undefined` here instead of the global object.'],
      ],
    }),
    lessonBody: L([
      { model: "`this` is an argument the call-site fills in — whatever sits left of the dot. The function never carries its object; the dot supplies it, every call." },
      "A method looks like it should remember the object it lives on. It doesn't — a function never carries a receiver of its own, only a call-site supplies one.",
      "`obj.method()` supplies `obj`, the value left of the dot. A plain `f()` supplies no receiver at all.",
      "In strict mode — module code, and this sandbox — that missing receiver is `undefined` rather than the global object, so the first property read explodes instead of quietly reading something wrong. Same function, two call-sites — decide both lines, then reveal:",
      { code: `const counter = { n: 7, get: function () { return this.n; } };
console.log('with the dot:', counter.get());
const bare = counter.get;
try {
  bare();
} catch (e) {
  console.log('no dot:', e.name);
}`,
        expected: ['with the dot: 7', 'no dot: TypeError'] },
      "That second call is the classic way to lose `this`, and it usually hides in a hand-off: passing `obj.method` as a callback is the same move — the plain call just happens inside someone else's code. The method never contained its object; the dot did.",
      "Three tools pin a receiver. `call` and `apply` choose one for a single invocation. `bind` returns a copy welded to a receiver — a later `call` cannot re-aim it. Arrows opt out entirely: no `this` of their own, they read the enclosing scope's, fixed at creation:",
      { code: `const pinned = bare.bind(counter);
pinned();                      // → 7   (welded -- works at any call-site)
const wrapped = () => counter.get();
wrapped();                     // → 7   (the arrow restores the dot inside)` },
      { pitfall: "An arrow is the wrong syntax for a method", paras: [
        "Arrows read the enclosing scope's `this` — and at the top level of a module there is no useful one. An arrow as an object-literal method never sees the object it lives on:",
      ], code: `const greeter = { who: 'crew', greet: () => 'hello, ' + this.who };
greeter.greet();
// → TypeError: Cannot read properties of undefined (reading 'who')` },
      { deepdive: "The dot survives parentheses, not commas", paras: [
        "`obj.method` evaluates to a reference — the function plus the base it was read off — and a call expression consumes that base as the receiver. Plain parentheses preserve the reference, so `(counter.get)()` still sees the dot. Any other operation collapses it to a bare value first: `(0, counter.get)()` calls with no receiver, which is why that comma shows up in minified code as a deliberate this-stripper.",
        "Outside strict mode the lost receiver used to be papered over — a plain call boxed `this` to the global object. Module code is strict, so the papering is gone and the `TypeError` surfaces at the call-site where the hand-off bug always was.",
      ] },
      "For every function that reads `this`, find its call-site and name the receiver. If you cannot — you handed the function away as a bare value — supply one at the hand-off: wrap it in an arrow, or `bind` it once.",
      "Recap: (1) `this` is supplied by the call-site, not carried by the function — the value left of the dot decides it, every call. (2) A plain call supplies no receiver at all, and in strict mode that leaves `this` as `undefined`, so the first property read throws. (3) Extracting a method into a variable or passing it as a callback strips the dot away, which is why a hand-off is the most common way to lose `this`. (4) `bind` welds a receiver on permanently and survives any later call-site, while `call` and `apply` choose one for a single invocation. (5) An arrow has no `this` of its own — it reads the enclosing scope's, fixed at creation, which is why it makes a poor object-literal method but a good hand-off wrapper.",
    ]),
    example: `const greeter = {
  who: 'crew',
  greet: function () { return 'hello, ' + this.who; },
};
console.log('method call:', greeter.greet());

const bare = greeter.greet;
try {
  bare();
} catch (e) {
  console.log('plain call threw', e.name, '- strict this is undefined');
}

console.log('bound:', bare.bind(greeter)());

const other = { who: 'ops', greet: greeter.greet };
console.log('reattached:', other.greet());

const arrows = { who: 'js', talk: () => 'arrow this is ' + typeof this };
console.log(arrows.talk());`,
    intro: {
      key: 'this.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the detached listener', fileLabel: 'stats.js',
      paras: P([
        "`makeStats(label).listen(bus)` should route every bus event into `seen`, tagged with the label. Direct `record` calls work; bus deliveries explode with a `TypeError`: `listen` hands the bus `this.record` — a bare function value. The bus invokes it plainly, no receiver, so `this.seen` is a property read on `undefined`.",
        "Fix `listen` so delivered events reach the right instance. `bind` or an arrow wrapper both work. The bus is a harness and stays as is; the tests run two listeners with different labels, so hardcoding a label or sharing state fails.",
      ]),
      stub: `// Minimal event bus: emit() invokes each handler as a plain call. Do not edit.
function createBus() {
  const handlers = [];
  return {
    on(handler) { handlers.push(handler); },
    emit(event) { handlers.forEach((h) => h(event)); },
  };
}

function makeStats(label) {
  return {
    label: label,
    seen: [],
    record(event) { this.seen.push(this.label + ':' + event); },
    listen(bus) { bus.on(this.record); }, // hands over the bare method
  };
}`,
      solution: `// Minimal event bus: emit() invokes each handler as a plain call. Do not edit.
function createBus() {
  const handlers = [];
  return {
    on(handler) { handlers.push(handler); },
    emit(event) { handlers.forEach((h) => h(event)); },
  };
}

function makeStats(label) {
  return {
    label: label,
    seen: [],
    record(event) { this.seen.push(this.label + ':' + event); },
    listen(bus) { bus.on(this.record.bind(this)); }, // receiver pinned at the hand-off
  };
}`,
      tests: [
        T('record() tags events with the label', "const s = makeStats('api'); s.record('GET'); assertDeepEqual(s.seen, ['api:GET']);"),
        T('listen() routes bus events into seen', "const bus = createBus(); const s = makeStats('web'); s.listen(bus); bus.emit('load'); bus.emit('click'); assertDeepEqual(s.seen, ['web:load', 'web:click']);"),
        T('the label comes from the instance', "const bus = createBus(); const s = makeStats('db'); s.listen(bus); bus.emit('query'); assertDeepEqual(s.seen, ['db:query']);"),
        T('two listeners keep separate state', "const bus = createBus(); const a = makeStats('a'); const b = makeStats('b'); a.listen(bus); b.listen(bus); bus.emit('x'); assertDeepEqual(a.seen, ['a:x'], 'a.seen'); assertDeepEqual(b.seen, ['b:x'], 'b.seen');"),
        T('direct record() and bus events interleave', "const bus = createBus(); const s = makeStats('m'); s.listen(bus); s.record('manual'); bus.emit('auto'); assertDeepEqual(s.seen, ['m:manual', 'm:auto']);"),
      ],
      hints: [
        H('Nudge', ["Find every call-site of `record`. The direct call has a receiver before the dot — what does the bus's `h(event)` call have?"]),
        H('Approach', ["`bus.on(this.record)` ships the bare function; the dot that supplied the receiver is gone by the time the bus calls it. Pin the receiver at the hand-off: `this.record.bind(this)`, or register an arrow that calls `this.record(event)` — the arrow reads `listen`'s `this`."]),
        H('Solution', ["Bind once at registration. An arrow wrapper — `bus.on((event) => this.record(event))` — is equivalent. Making `record` itself an arrow is not: an object literal is not a scope, so that arrow would capture the module's `undefined`."],
          `listen(bus) { bus.on(this.record.bind(this)); }`),
      ],
    },
    variants: [
      {
        key: 'this.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: receivers at the call-site', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "This sandbox is strict mode, like all module code: a plain call leaves `this` as `undefined`. For every line, ask what stands left of the dot at the call-site — and whether `bind` or an arrow overrides it.",
        ]),
        code: `const account = {
  owner: 'Ada',
  describe: function () { return 'owner: ' + this.owner; },
};
console.log(account.describe());

const loose = account.describe;
try {
  loose();
} catch (e) {
  console.log('loose threw: ' + e.name);
}

const bound = account.describe.bind(account);
console.log(bound());
console.log(bound.call({ owner: 'Hopper' }));

const clone = { owner: 'Grace', describe: account.describe };
console.log(clone.describe());

const gadget = {
  regular: function () { return 'regular sees ' + typeof this; },
  arrow: () => 'arrow sees ' + typeof this,
};
console.log(gadget.regular());
console.log(gadget.arrow());`,
        expected: ['owner: Ada', 'loose threw: TypeError', 'owner: Ada', 'owner: Ada', 'owner: Grace', 'regular sees object', 'arrow sees undefined'],
        tests: [],
        hints: [
          H('Nudge', ["Two of the seven lines are settled before any call happens — one by `bind`, one by an arrow's birthplace. Find those first."]),
          H('Approach', ["`account.describe()` and `clone.describe()` take the object before the dot. `loose()` has none — strict `this` is `undefined`, so `.owner` throws. `bind(account)` is permanent; the later `.call` loses. In the literal, `regular` gets `gadget` at the call; the arrow captured the module scope's `undefined` at creation."]),
          H('Solution', ["Receivers, in order: `account`, none (throw), bound `account` twice — `call` cannot re-aim a bound function — then `clone`. The method shorthand sees an object; the arrow sees the lexical `undefined`."],
            `owner: Ada
loose threw: TypeError
owner: Ada
owner: Ada
owner: Grace
regular sees object
arrow sees undefined`),
        ],
      },
      {
        key: 'this.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the cart that loses count', fileLabel: 'cart.js',
        paras: P([
          "`createCart(owner).addItems(prices)` should push each price and grow the total. The first test passes; every test that calls `addItems` dies with a `TypeError` on `this.items` — inside a method sitting right next to a real `items` array.",
          "The method is fine; the callback is not. Find the function whose `this` is not the cart and fix it in place — one line changes. `summary` and the object shape stay.",
        ]),
        stub: `function createCart(owner) {
  return {
    owner: owner,
    items: [],
    total: 0,
    addItems(prices) {
      prices.forEach(function (price) {
        this.items.push(price);
        this.total += price;
      });
    },
    summary() { return this.owner + ':' + this.items.length + ':' + this.total; },
  };
}`,
        solution: `function createCart(owner) {
  return {
    owner: owner,
    items: [],
    total: 0,
    addItems(prices) {
      prices.forEach((price) => {
        this.items.push(price);
        this.total += price;
      });
    },
    summary() { return this.owner + ':' + this.items.length + ':' + this.total; },
  };
}`,
        tests: [
          T('a fresh cart summarizes empty', "assertEqual(createCart('ada').summary(), 'ada:0:0');"),
          T('addItems records every price', "const c = createCart('ada'); c.addItems([5, 10]); assertDeepEqual(c.items, [5, 10]);"),
          T('totals accumulate across calls', "const c = createCart('ada'); c.addItems([5, 10]); c.addItems([1]); assertEqual(c.total, 16);"),
          T('two carts stay independent', "const a = createCart('a'); const b = createCart('b'); a.addItems([2]); b.addItems([3, 4]); assertEqual(a.total, 2, 'a.total'); assertEqual(b.total, 7, 'b.total');"),
          T('summary is owner:count:total', "const c = createCart('grace'); c.addItems([20]); assertEqual(c.summary(), 'grace:1:20');"),
        ],
        hints: [
          H('Nudge', ["Which function is executing when `this.items` explodes — `addItems`, or the anonymous `function` inside it? Who calls that inner one, and with what before the dot?"]),
          H('Approach', ["`forEach` invokes its callback as a plain call, so a regular `function` gets `this = undefined` in strict mode. An arrow has no `this` of its own — inside `addItems` it reads the method's, which is the cart. Swap `function (price)` for `(price) =>`. Passing `this` as `forEach`'s second argument also works."]),
          H('Solution', ["One line: the callback becomes an arrow and inherits `addItems`'s receiver. The object shape never mattered — only the inner function's call-site did."],
            `addItems(prices) {
  prices.forEach((price) => {
    this.items.push(price);
    this.total += price;
  });
},`),
        ],
      },
      {
        key: 'this.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: handing a method to someone else', fileLabel: 'read-only',
        paras: P([
          "The same `wallet` object and the same `render` helper in both versions. The only difference is what gets passed to `render` on the first call.",
          "Read both, then commit to the one claim that holds. Both versions end with an identical second call — that line is a control, and it matters.",
        ]),
        a: {
          label: 'version A — report.js',
          code: `const wallet = {
  balance: 100,
  show() { return 'balance: ' + this.balance; },
};
function render(fn) { return '[' + fn() + ']'; }

console.log(render(wallet.show.bind(wallet)));
console.log(render(() => wallet.show()));`,
        },
        b: {
          label: 'version B — report.js',
          code: `const wallet = {
  balance: 100,
  show() { return 'balance: ' + this.balance; },
};
function render(fn) { return '[' + fn() + ']'; }

console.log(render(wallet.show));
console.log(render(() => wallet.show()));`,
          throws: true,
        },
        options: [
          O('b-throws', "B throws a `TypeError` on its first call: `render` receives a bare function and invokes it with no receiver, so `this` is `undefined` and `this.balance` is a property read on nothing.", true),
          O('b-undefined', "B prints `[balance: undefined]` then `[balance: 100]`. `this` falls back to an empty global object, so the lookup misses rather than throwing."),
          O('same', "Both print `[balance: 100]` twice. `wallet.show` carries the object it was defined on, so passing it to `render` keeps the receiver attached."),
          O('both-fail', "Both versions throw. `render` calls `fn()` with no receiver in either case, and neither `bind` nor the arrow can survive being passed through a parameter."),
        ],
        explain: D([
          "`wallet.show` is a property read that evaluates to a plain function value. The dot supplied a receiver at the moment of the call in `wallet.show()` — it does not staple `wallet` onto the function for later. So by the time `render` runs `fn()`, there is no dot and no receiver, and strict mode leaves `this` as `undefined` rather than papering over it.",
          "The `undefined` reading is the pre-strict-mode answer, and it is worth knowing why it is wrong now. Sloppy-mode code boxed a missing receiver to the global object, so `this.balance` quietly read `undefined` and the bug surfaced somewhere downstream. Module code is strict, so the failure lands at the call-site where the hand-off actually went wrong — which is the improvement.",
          "The second call is in both versions to rule out the last option. An arrow does not have a `this` of its own; it re-creates the dot inside its body by calling `wallet.show()` there. That works no matter where the arrow is invoked from, which is why the control line prints cleanly in A and would have printed cleanly in B too, had the first line not thrown first.",
          "The rule: pin the receiver at the hand-off, not at the definition. `fn.bind(obj)` welds one on permanently; an arrow wrapper restores the dot at call time. Both are fine. Passing `obj.method` bare and hoping is the move that breaks.",
        ], `bus.on(this.record.bind(this));      // welded once, survives any call-site
bus.on((event) => this.record(event)); // the arrow puts the dot back`),
        tests: [],
        hints: [
          H('Nudge', ["Look at what `render` actually does with its parameter: `fn()`. Is there anything to the left of that call?"]),
          H('Approach', ["A property read hands back the function on its own — the receiver came from the dot at the call-site, and there is no dot inside `render`. So ask what `this` is during a plain call in strict mode, and what reading `.balance` off that value does."]),
          H('Solution', ["The claim that holds is that B throws a `TypeError` on its first call. The shared second line is the control: an arrow wrapper restores the dot inside its own body, so it works in both versions."]),
        ],
      },
      {
        key: 'this.v4', kind: 'write', kindLabel: 'implement', title: 'Write: bindAll, from spec', fileLabel: 'bind-all.js',
        paras: P([
          "Implement `bindAll(obj, names)`: for every method name in `names`, replace `obj[name]` with a copy permanently bound to `obj`, then return `obj` itself.",
          "Mutate in place — callers rely on the object they passed in being fixed, and on getting it back so the call can be chained. Names not listed are left exactly as they were. An empty `names` array is a no-op.",
          "The point is that the bound methods keep working after they are detached: `const f = obj.method; f()` must behave as if the dot were still there.",
        ]),
        stub: `function bindAll(obj, names) {
  // bind each named method to obj, in place, and return obj
}`,
        solution: `function bindAll(obj, names) {
  for (const name of names) {
    obj[name] = obj[name].bind(obj);
  }
  return obj;
}`,
        tests: [
          T('a bound method survives detachment', "const o = bindAll({ n: 7, get() { return this.n; } }, ['get']); const f = o.get; assertEqual(f(), 7);"),
          T('returns the same object, not a copy', "const o = { n: 1, get() { return this.n; } }; assertEqual(bindAll(o, ['get']), o);"),
          T('unlisted methods are left alone', "const o = bindAll({ n: 2, a() { return this.n; }, b() { return this.n; } }, ['a']); const a = o.a, b = o.b; assertEqual(a(), 2, 'bound'); let threw = false; try { b(); } catch (e) { threw = true; } assertEqual(threw, true, 'b still loses this');"),
          T('binds several names at once', "const o = bindAll({ n: 3, a() { return this.n; }, b() { return this.n * 2; } }, ['a', 'b']); const { a, b } = o; assertEqual(a(), 3, 'a'); assertEqual(b(), 6, 'b');"),
          T('an empty name list changes nothing', "const o = { n: 4, get() { return this.n; } }; const before = o.get; assertEqual(bindAll(o, []).get, before);"),
          T('bound methods still take arguments', "const o = bindAll({ n: 10, add(x, y) { return this.n + x + y; } }, ['add']); const add = o.add; assertEqual(add(1, 2), 13);"),
          T('two objects bind independently', "const mk = () => bindAll({ n: 0, bump() { this.n += 1; return this.n; } }, ['bump']); const p = mk(), q = mk(); const pb = p.bump; pb(); pb(); q.bump(); assertEqual(p.n, 2, 'p'); assertEqual(q.n, 1, 'q');"),
        ],
        hints: [
          H('Nudge', ["`bind` already does the per-method work. The whole job is applying it to the right names and putting the results back where they came from."]),
          H('Approach', ["Loop the `names` array. For each one, read `obj[name]`, call `.bind(obj)` on it, and assign the result back to `obj[name]`. Then return `obj` — the tests check identity, not just shape."]),
          H('Solution', ["Four lines. Assigning back over the original property is what makes the fix visible to everyone holding the object, including code that destructures it later."],
            `function bindAll(obj, names) {
  for (const name of names) {
    obj[name] = obj[name].bind(obj);
  }
  return obj;
}`),
        ],
        debrief: D([
          "The same mutation can be expressed as a single `Object.assign`: build an object of just the bound methods with `Object.fromEntries`, then fold it onto the original. It is one expression, and it separates the two ideas cleanly — deriving the bound versions, then applying them — instead of interleaving read and write inside a loop.",
          "The trade-off is allocation and directness. The loop writes each property once and touches nothing else; the `Object.assign` version builds an intermediate array of pairs and an intermediate object on the way. At the sizes this is ever used for that cost is noise, so choose on which one reads better to you — but know that only the loop makes the in-place mutation obvious at a glance, and this function's whole contract is that it mutates.",
          "What neither version can do is bind a method it looks up lazily. `bind` snapshots the function value at the moment it runs, so replacing `obj.get` afterwards leaves the bound copy pointing at the old implementation. That is the same live-vs-frozen choice the closures lesson makes, showing up one layer down.",
        ], `function bindAll(obj, names) {
  return Object.assign(
    obj,
    Object.fromEntries(names.map((name) => [name, obj[name].bind(obj)])),
  );
}`),
      },
    ],
  },
  // ── 05 · Equality & coercion ──────────────────────────────────
  {
    id: 'coercion', num: '05', track: 'js', title: '== vs === & coercion',
    short: 'What loose equality converts before comparing, why truthiness disagrees, and the one honest == idiom.',
    meta: {
      prerequisites: [],
      objectives: [
        'Say what == converts before it compares',
        'Explain where truthiness and loose equality disagree',
        'Reserve == for the null/undefined idiom and use === everywhere else',
      ],
      difficulty: 'foundational',
      runtime: 'worker-js',
      tags: ['coercion', 'equality', 'truthiness'],
    },
    lessonTitle: 'What == does before it compares',
    orientation: ORI({
      hook: "An `if` skipped a value you knew was there, because the value was `0`. Or a guard let something through, because `'' == 0` is true.",
      what: 'There are three different questions in play and people reach for them as if there were one. `===` compares as-is, `==` converts first and then compares, and a conditional asks a third question that agrees with neither.',
      terms: [
        ['coercion', 'The conversion JavaScript performs before comparing two values of different types.'],
        ['truthy / falsy', "How a value answers an `if`. The falsy list is short and fixed: `false`, `0`, `-0`, `0n`, `''`, `null`, `undefined`, `NaN`."],
        ['NaN', 'The numeric result of an impossible calculation. It is the one value not equal to itself.'],
      ],
    }),
    lessonBody: L([
      { model: "`===` compares. `==` converts, then compares. `if (x)` asks a third question that agrees with neither." },
      "Common sense says `'' == 0` should be false — an empty string and a number share nothing obviously in common. It's `true`, because `==` converts before it compares. `===` asks two questions, in order: same type? same value? It never converts. It has one asterisk: `NaN === NaN` is `false` — `NaN` is the only value not equal to itself. `Object.is` repairs that (and, separately, tells `0` from `-0`):",
      { code: `NaN === NaN;        // → false   (the one value === refuses)
Object.is(NaN, NaN); // → true
Object.is(0, -0);    // → false   (=== says true)` },
      "`==` runs a conversion algorithm first. Two rules carry most cases: `null` and `undefined` equal each other and nothing else; and when types differ, both sides get pushed toward numbers — strings numerically, booleans first of all. Score yourself on all six before revealing:",
      { code: `console.log('null == 0        ->', null == 0);
console.log("'' == 0          ->", '' == 0);
console.log("'0' == false     ->", '0' == false);
console.log("'1' == true      ->", '1' == true);
console.log("'true' == true   ->", 'true' == true);
console.log('null == undefined->', null == undefined);`,
        expected: ['null == 0        -> false', "'' == 0          -> true", "'0' == false     -> true", "'1' == true      -> true", "'true' == true   -> false", 'null == undefined-> true'] },
      "The misses are the rules working: `null` matches only `undefined` — never `0`. `Number('')` is `0`, so `'' == 0` holds. `true` becomes `1` before anything else, so `'1' == true` — and `'true' == true` fails because `Number('true')` is `NaN`. Nobody predicts `==` by intuition, only by the rules.",
      { deepdive: "The algorithm, in the order the spec runs it", paras: [
        "1. Same types? `==` behaves exactly as `===`.",
        "2. `null` vs `undefined`? Equal, done.",
        "3. String vs number? Convert the string to a number and start the algorithm over.",
        "4. Boolean on either side? Convert that boolean to a number and start the algorithm over.",
        "5. Object vs primitive? Ask the object for a primitive (`valueOf`, then `toString`) and start over.",
        "6. Everything else is `false`.",
        "The restarts are why the results cascade: `'1' == true` is really `'1' == 1`, then `1 == 1`.",
      ] },
      "Truthiness is a third question, and it is not equality. `if (x)` runs ToBoolean; the falsy set is exactly `false`, `0`, `-0`, `0n`, `NaN`, `''`, `null`, `undefined`. So `'0'` is truthy even though `'0' == false` — the two tests disagree. `+` has its own trap: one string operand makes it concatenation, so `'2' + 1` is `'21'` while `'2' - 1` is `1`.",
      { pitfall: "An empty array is loosely equal to false", paras: [
        "The object-vs-primitive restart makes container checks lie: `[] == false` converts `[]` → `''` → `0` and lands `true` — while `[]` itself is truthy, so `if ([])` takes the very branch its `==` test just denied. Ask arrays about their `length`, never their equality.",
      ], code: `[] == false;  // → true    ('' -> 0, both sides 0)
if ([]) { }   // runs -- [] is truthy
[0] == false; // → true    ('0' -> 0)
[1] == true;  // → true    ('1' -> 1)
[2] == true;  // → false   ('2' -> 2, and 2 != 1)` },
      "Default to `===`. Allow yourself exactly one loose idiom: `x == null`, the terse null-or-undefined check. And when `NaN` can flow through a comparison, use `Object.is` — or the self-inequality test it formalizes.",
      "Recap: (1) `===` never converts and compares type then value directly, except for `NaN === NaN`, which is `false` because `NaN` is the one value not equal to itself. (2) `==` runs a conversion algorithm first: `null` and `undefined` equal only each other, and any other type mismatch pushes both sides toward numbers. (3) Truthiness is a third, separate question — `if (x)` runs ToBoolean against a short, fixed falsy list, and it can disagree with what `==` says about the same value. (4) `+` concatenates the moment either operand is a string, while `-` always forces both sides numeric, which is why the same two operands answer differently under each operator. (5) Default to `===`, reserve `==` for the `x == null` idiom, and reach for `Object.is` when `NaN` might flow through a comparison.",
    ]),
    example: `console.log('1 == "1" ->', 1 == '1', '| 1 === "1" ->', 1 === '1');
console.log('null == undefined ->', null == undefined, '| null == 0 ->', null == 0);
console.log('"" == 0 ->', '' == 0, '| "0" == false ->', '0' == false);
console.log('yet "0" is', '0' ? 'truthy' : 'falsy');
console.log('"2" + 1 ->', '2' + 1, '| "2" - 1 ->', '2' - 1);
console.log('NaN === NaN ->', NaN === NaN, '| Object.is ->', Object.is(NaN, NaN));`,
    intro: {
      key: 'coercion.intro', kind: 'write', kindLabel: 'implement', title: 'Implement safeEquals from spec', fileLabel: 'safe-equals.js',
      paras: P([
        "Implement `safeEquals(a, b)`: exactly `===`, with its one lie repaired — `NaN` counts as equal to `NaN`.",
        "No coercion anywhere. Different types are never equal, `null` is not `undefined`, objects compare by reference. And `0` equals `-0`, just as `===` has it — the test that rules out delegating to `Object.is`.",
        "You do not need `Number.isNaN`. One value in the language fails `x === x`; that self-inequality is the whole trick.",
      ]),
      stub: `function safeEquals(a, b) {
  // exactly === -- except NaN equals NaN. No coercion anywhere.
}`,
      solution: `function safeEquals(a, b) {
  if (a !== a && b !== b) return true; // both NaN -- the one value === refuses
  return a === b;
}`,
      tests: [
        T('never equates across types', "assertEqual(safeEquals(1, '1'), false, 'number vs string'); assertEqual(safeEquals(0, false), false, 'zero vs false'); assertEqual(safeEquals('', 0), false, 'empty string vs zero');"),
        T('null and undefined are different values', "assertEqual(safeEquals(null, undefined), false, 'null vs undefined'); assertEqual(safeEquals(null, null), true); assertEqual(safeEquals(undefined, undefined), true);"),
        T('NaN equals NaN', "assertEqual(safeEquals(NaN, NaN), true);"),
        T('NaN equals nothing else', "assertEqual(safeEquals(NaN, 0), false, 'NaN vs 0'); assertEqual(safeEquals(NaN, 'NaN'), false, 'NaN vs string');"),
        T('same-type values follow ===', "assertEqual(safeEquals(2, 2), true); assertEqual(safeEquals('a', 'a'), true); assertEqual(safeEquals(0, -0), true, 'zero vs minus zero');"),
        T('objects compare by reference, not shape', "const o = { a: 1 }; assertEqual(safeEquals(o, o), true, 'same reference'); assertEqual(safeEquals({ a: 1 }, { a: 1 }), false, 'same shape');"),
      ],
      hints: [
        H('Nudge', ["Which value in the language is not `===` to itself? Test for that case first; everything else is one operator."]),
        H('Approach', ["`a !== a` is `true` only when `a` is `NaN` — no helper needed. If both operands pass that test, return `true`; otherwise return `a === b`. Delegating to `Object.is` fails the spec on purpose: `Object.is(0, -0)` is `false`, and this spec follows `===` there."]),
        H('Solution', ["Two lines: repair the `NaN` case, defer everything else to `===`. No coercion can sneak in because no conversion ever runs."],
          `function safeEquals(a, b) {
  if (a !== a && b !== b) return true; // both NaN -- the one value === refuses
  return a === b;
}`),
      ],
    },
    variants: [
      {
        key: 'coercion.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: seven comparisons', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Booleans print bare: `console.log('A:', true)` prints `A: true`.",
          "Take each operand pair on its own terms: `==` follows its algorithm, `===` never converts, `+` concatenates the moment either side is a string, and the ternary asks ToBoolean — a different question entirely.",
        ]),
        code: `console.log('A:', 1 == '1', 1 === '1');
console.log('B:', null == undefined, null === undefined);
console.log('C:', null == 0, undefined == 0);
console.log('D:', '' == 0, '' == '0');
console.log('E:', '0' == false, '0' ? 'truthy' : 'falsy');
console.log('F:', '2' + 1, '2' - 1);
console.log('G:', NaN == NaN, NaN === NaN);`,
        expected: ['A: true false', 'B: true false', 'C: false false', 'D: true false', 'E: true truthy', 'F: 21 1', 'G: false false'],
        tests: [],
        hints: [
          H('Nudge', ["Which lines pit two different questions against each other? E mixes equality with truthiness; F mixes two operators that disagree about strings."]),
          H('Approach', ["A: string-vs-number converts the string. B and C: `null` and `undefined` pair with each other and nothing else. D: `'' == 0` numbers the string, but `'' == '0'` is same-type — no conversion, plain mismatch. E: `false` becomes `0` and `'0'` becomes `0`, yet ToBoolean of a nonempty string is `true`. F: `+` concatenates, `-` must go numeric. G: `NaN` equals nothing, under either operator."]),
          H('Solution', ["The disagreements are the lesson: `''` loose-equals `0` but not `'0'`; `'0'` loose-equals `false` while being truthy; `+` and `-` pull the same string opposite ways; `NaN` refuses everyone, both operators."],
            `A: true false
B: true false
C: false false
D: true false
E: true truthy
F: 21 1
G: false false`),
        ],
      },
      {
        key: 'coercion.v2', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: classifyField, two comparisons', fileLabel: 'classify.js',
        paras: P([
          "`classifyField` audits form values: `null` or `undefined` mean the field never arrived — `'missing'`. The number `0` is a real answer — `'zero'`. The empty string is `'empty'`, and anything else echoes back. The two comparison lines are blanked.",
          "Line (1) must catch exactly two values, and there is a one-comparison idiom for the pair. Line (2) must not let `'0'` or `false` impersonate the number `0`. Every coercion shortcut here fails a test.",
        ]),
        stub: `function classifyField(value) {
  /* (1) return 'missing' for exactly null and undefined -- one comparison covers the pair */
  /* (2) return 'zero' for exactly the number 0 */
  if (value === '') return 'empty';
  return 'kept:' + String(value);
}`,
        solution: `function classifyField(value) {
  if (value == null) return 'missing';
  if (value === 0) return 'zero';
  if (value === '') return 'empty';
  return 'kept:' + String(value);
}`,
        tests: [
          T('null and undefined are missing', "assertEqual(classifyField(null), 'missing', 'null'); assertEqual(classifyField(undefined), 'missing', 'undefined');"),
          T('0 is zero, not missing', "assertEqual(classifyField(0), 'zero');"),
          T('the string 0 is not the number 0', "assertEqual(classifyField('0'), 'kept:0');"),
          T('false is neither missing nor zero', "assertEqual(classifyField(false), 'kept:false');"),
          T('empty string is empty, not missing', "assertEqual(classifyField(''), 'empty');"),
          T('ordinary values echo back', "assertEqual(classifyField('ok'), 'kept:ok'); assertEqual(classifyField(12), 'kept:12');"),
        ],
        hints: [
          H('Nudge', ["Line (1) wants `null` and `undefined` — which operator already treats them as a pair? Line (2): which equality refuses to let `'0'` or `false` stand in for `0`?"]),
          H('Approach', ["`value == null` is the one idiomatic loose comparison: `true` for `null` and `undefined`, `false` for everything else — `0`, `''`, and `false` included. Line (2) is strict: `value === 0`."]),
          H('Solution', ["A truthiness check on line (1) — `!value` — would swallow `0`, `''`, and `false`; a loose `value == 0` on line (2) would admit `'0'`, `''`, and `false`. The tests fail both shortcuts."],
            `if (value == null) return 'missing';
if (value === 0) return 'zero';`),
        ],
      },
      {
        key: 'coercion.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: two ways to ask "did this field arrive?"', fileLabel: 'read-only',
        paras: P([
          "The same form-field classifier, guarded two ways. Both run over the same six inputs and print one word per input.",
          "Read both, then commit to the one claim that holds. Three of these inputs are the whole question.",
        ]),
        a: {
          label: 'version A — classify.js',
          code: `function classify(value) {
  if (value == null) return 'missing';
  return 'kept';
}
const inputs = [null, undefined, 0, '', false, 'ok'];
console.log(inputs.map(classify).join(' '));`,
        },
        b: {
          label: 'version B — classify.js',
          code: `function classify(value) {
  if (!value) return 'missing';
  return 'kept';
}
const inputs = [null, undefined, 0, '', false, 'ok'];
console.log(inputs.map(classify).join(' '));`,
        },
        options: [
          O('b-swallows', "They agree on `null`, `undefined` and `'ok'`, but B also reports `0`, `''` and `false` as missing — it prints `missing` five times where A prints it twice.", true),
          O('same', "Both print the same six words. `value == null` and `!value` are two spellings of the same emptiness test."),
          O('a-broader', "A is the broader test: `==` converts, so `value == null` also matches `0` and `''`, while `!value` only catches the two nullish values."),
          O('b-numeric', "B differs from A on `0` alone. `''` and `false` are objects of a different kind to the falsy numbers, so `!value` leaves them as `kept`."),
        ],
        explain: D([
          "These are two different questions wearing similar syntax. `value == null` is the one loose comparison worth keeping: by the `==` algorithm, `null` and `undefined` equal each other and nothing else, so it means exactly \"this field never arrived.\" `!value` runs ToBoolean, whose falsy set is `false`, `0`, `-0`, `0n`, `NaN`, `''`, `null` and `undefined` — it means \"this field is empty, or it is one of several perfectly good answers.\"",
          "So A prints `missing missing kept kept kept kept` and B prints `missing missing missing missing missing kept`. The three inputs where they diverge — `0`, `''`, `false` — are precisely the values a form legitimately submits: a quantity of zero, a cleared text box, an unchecked box. B reports all three as absent, which is how a saved `0` turns back into a default on the next load.",
          "The `a-broader` option inverts the two. It is tempting because `==` is the operator with a reputation for converting, so it feels like the promiscuous one — but here the conversion rules are narrow and it is truthiness, which converts nothing and just consults a list, that casts the wide net.",
          "The rule: `x == null` is the null-or-undefined idiom and the only loose equality worth writing. Reach for truthiness when you genuinely mean \"empty or falsy,\" and never as a shorthand for \"absent\" on data where `0`, `''` or `false` can legally show up.",
        ], `if (value == null) return 'missing'; // absent: null or undefined, nothing else
if (!value) return 'empty';          // falsy: 0, '', false, NaN included`),
        tests: [],
        hints: [
          H('Nudge', ["Six inputs. Work down them one at a time in each version and mark where the two answers stop agreeing."]),
          H('Approach', ["`value == null` is `true` for exactly `null` and `undefined` — that pairing is a rule of the `==` algorithm, not a conversion. `!value` asks ToBoolean instead, and its falsy set includes `0`, `''` and `false`. Count how many `missing`s each version produces."]),
          H('Solution', ["The claim that holds is the first: the versions agree on the two nullish inputs and on `'ok'`, and diverge on `0`, `''` and `false`, which B calls missing and A keeps."]),
        ],
      },
    ],
  },
  // ── 06 · Hoisting & TDZ ───────────────────────────────────────
  {
    id: 'tdz', num: '06', track: 'js', title: 'Hoisting, TDZ & var/let/const',
    short: 'What the engine registers before your first line runs — undefined vars, dead zones, whole-hoisted functions.',
    meta: {
      prerequisites: [],
      objectives: [
        'Describe what the engine registers before the first line runs',
        'Predict undefined vs ReferenceError for var, let, and function reads',
        'Spot the shadowing that puts a read inside the dead zone',
      ],
      difficulty: 'intermediate',
      runtime: 'worker-js',
      tags: ['hoisting', 'tdz', 'scope'],
    },
    lessonTitle: 'Declarations run before your code does',
    orientation: ORI({
      hook: 'One variable read `undefined` before its declaration and you shrugged. The same read a line earlier, on a `const`, threw a ReferenceError instead. Different declaration keyword, different failure.',
      what: 'Every declaration in a scope is registered before the first line of that scope runs. The keywords differ only in what state the name starts in: usable, or armed to throw.',
      terms: [
        ['hoisting', 'The registration pass. Names exist from the start of the scope; only their starting state differs.'],
        ['temporal dead zone (TDZ)', 'The stretch between a `let` or `const` name being registered and its declaration line running. Reading it there throws.'],
        ['function scope vs block scope', '`var` belongs to the whole function; `let` and `const` belong to the nearest `{ }`.'],
        ['shadowing', 'An inner declaration of the same name hiding an outer one for the length of that block.'],
      ],
    }),
    lessonBody: L([
      { model: "Every declaration is registered before line one runs. The kinds differ only in the state the name starts in: `var` starts as `undefined`, `let`/`const` start armed to throw, function declarations start whole." },
      "A name feels like it shouldn't exist until its declaration line runs. It exists from the top of the scope instead: every declaration is registered before line one executes, and only the state behind the name differs.",
      "`var` hides this, because it starts pre-initialized to `undefined`. An early read hands back a value instead of a crash, so nothing tells you the declaration line has not run yet.",
      "`var` is also function-scoped, so a block never contains it — a `var` inside an `if` is the same variable everywhere in the function.",
      "`let` and `const` are registered too — the name is claimed from the top of the block. But they stay uninitialized until their line executes, and that gap is the temporal dead zone. Three early reads, three different outcomes — call them before you look:",
      { code: `try {
  console.log(zone);
} catch (e) {
  console.log('let, read early ->', e.name);
}
let zone = 'ready';
console.log('typeof undeclared ->', typeof neverDeclared);
console.log('var, read early ->', early);
var early = 'ready';`,
        expected: ['let, read early -> ReferenceError', 'typeof undeclared -> undefined', 'var, read early -> undefined'] },
      { pitfall: "The dead zone is where typeof stops being safe", paras: [
        "The reveal above is the whole trap in one frame: `typeof` on a truly undeclared name gives `'undefined'` quietly — on a TDZ name it throws `ReferenceError`. A feature-detect that worked for years can start throwing because someone added `let flag` further down the block.",
      ] },
      "Function declarations hoist whole, body included, so a call above the line works. A function expression assigned to a variable follows the variable's rules instead:",
      { code: `hoisted();                      // → works -- the body hoisted with the name
function hoisted() {}

notYet();
// → TypeError: notYet is not a function   (the var exists, holding undefined)
var notYet = function () {};` },
      { deepdive: "Why the dead zone exists at all", paras: [
        "TDZ is the price of making `const` mean anything. If early reads returned `undefined` the way `var` does, a `const` could be observed holding two values across its lifetime — `undefined`, then the real one. Throwing until the initializer runs is the only way one-binding-one-value survives hoisting.",
        "The engine implements it as a poisoned slot: the binding is allocated at scope entry holding a marker, and every read checks for the marker until the declaration executes. `typeof` performs an ordinary read, which is exactly why it throws inside the zone but stays quiet on names no scope ever registered.",
      ] },
      "In loops, `var` means one binding for the whole loop, leaking past it; `let` mints a fresh binding per iteration and stays inside. Write `const` by default, `let` when you reassign, `var` never — then every dead-zone throw reads as what it is: a use-before-declaration bug, visible top to bottom.",
      "Recap: (1) Every declaration in a scope is registered before the first line of that scope runs — the keywords differ only in the state the name starts in. (2) `var` starts pre-initialized to `undefined`, so an early read returns a value instead of throwing, and it is function-scoped, so a block never contains it. (3) `let` and `const` are registered too but stay uninitialized until their declaration line runs — that gap is the temporal dead zone, and even `typeof` throws inside it. (4) A function declaration hoists whole, body included, so it can be called above its own line; a function expression assigned to a variable follows that variable's rules instead. (5) `let` mints a fresh binding every loop iteration while `var` shares one binding for the whole loop, which is why `var` state leaks past the loop and `let` state doesn't.",
    ]),
    example: `console.log('var read early:', early);
var early = 'ready';

try {
  console.log(zone);
} catch (e) {
  console.log('let read early ->', e.name);
}
let zone = 'ready';

console.log(hoisted());
function hoisted() { return 'declarations hoist whole'; }

try {
  notYet();
} catch (e) {
  console.log('var fn expression ->', e.name);
}
var notYet = function () { return 'now it exists'; };

for (var i = 0; i < 3; i++) {}
console.log('loop var leaked:', i);`,
    intro: {
      key: 'tdz.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the leaking flag', fileLabel: 'flag-rows.js',
      paras: P([
        "`flagRows` marks values over 100 with a `!`. Feed it one big value and every row after it comes out flagged too: `var flag` is function-scoped, so the `if` block writes a variable the whole loop shares, and that value is still sitting there on the next pass. The rows before the first big value survive only because `var` pre-initializes `flag` to `undefined`.",
        "Convert the function to block-scoped declarations, with `flag` born fresh each iteration. Keep the output shape — each row becomes the value then its flag, as a string. The leak test feeds a big row followed by small ones.",
      ]),
      stub: `function flagRows(rows) {
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i] > 100) {
      var flag = '!';
    }
    out.push(rows[i] + (flag || ''));
  }
  return out;
}`,
      solution: `function flagRows(rows) {
  const out = [];
  for (const value of rows) {
    const flag = value > 100 ? '!' : ''; // fresh binding per iteration
    out.push(value + flag);
  }
  return out;
}`,
      tests: [
        T('values over 100 get flagged', "assertDeepEqual(flagRows([250]), ['250!']);"),
        T('values at or under 100 stay bare', "assertDeepEqual(flagRows([100, 7]), ['100', '7']);"),
        T('a flag must not leak onto later rows', "assertDeepEqual(flagRows([50, 200, 30]), ['50', '200!', '30']);"),
        T('flags and bare rows interleave cleanly', "assertDeepEqual(flagRows([200, 1, 300, 2]), ['200!', '1', '300!', '2']);"),
        T('empty input gives empty output', "assertDeepEqual(flagRows([]), []);"),
      ],
      hints: [
        H('Nudge', ["Count the `flag` variables alive during a five-row call. And on a row that assigns nothing, where does `flag`'s value come from?"]),
        H('Approach', ["`var` ignores blocks: one `flag` per call, assigned once, read by every later iteration — the first rows read the hoisted `undefined` and survive. Declare `flag` with `const` inside the loop body, computed unconditionally: a fresh binding per iteration cannot leak."]),
        H('Solution', ["Block-scoped throughout: a `const` born each iteration cannot outlive its row. Note the half-fix — `let flag` above the loop, still assigned inside the `if` — keeps the leak; the declaration must live inside the loop body."],
          `function flagRows(rows) {
  const out = [];
  for (const value of rows) {
    const flag = value > 100 ? '!' : ''; // fresh binding per iteration
    out.push(value + flag);
  }
  return out;
}`),
      ],
    },
    variants: [
      {
        key: 'tdz.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: before the first line runs', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Every risky read is wrapped in `try`/`catch`, and the catch blocks log lines like `read threw: ReferenceError` — an error's name, never its message. Sort each touch into: hoisted-as-`undefined`, dead zone, or hoisted whole.",
        ]),
        code: `console.log('undeclared:', typeof ghost);
console.log('var before line:', typeof later);
var later = 'ready';
console.log('var after line:', typeof later);

try {
  console.log('read:', secret);
} catch (e) {
  console.log('read threw: ' + e.name);
}
try {
  console.log('typeof:', typeof secret);
} catch (e) {
  console.log('typeof threw: ' + e.name);
}
let secret = 42;

console.log('hoisted call:', shout('hi'));
function shout(word) { return word + '!'; }

try {
  console.log('early call:', whisper('HI'));
} catch (e) {
  console.log('call threw: ' + e.name);
}
var whisper = function (word) { return word.toLowerCase(); };
console.log('late call:', whisper('HI'));`,
        expected: ['undeclared: undefined', 'var before line: undefined', 'var after line: string', 'read threw: ReferenceError', 'typeof threw: ReferenceError', 'hoisted call: hi!', 'call threw: TypeError', 'late call: hi'],
        tests: [],
        hints: [
          H('Nudge', ["Three families, three behaviors: `var` names, `let` names, `function` declarations. For each touch, name the family — and ask whether its line has run yet."]),
          H('Approach', ["`typeof` on an undeclared name and on a hoisted `var` both say `undefined` — but `secret` is a `let` in its dead zone, where even `typeof` throws. `shout` hoists whole and is callable early. `whisper` is a `var` holding `undefined` at call time: invoking it is a `TypeError`, not a `ReferenceError`."]),
          H('Solution', ["The dead zone throws on both touches — the read and the `typeof`. The `var` function expression is the mirror case: the name exists, holds `undefined`, and calling it is a type error. Only the function declaration works above its line."],
            `undeclared: undefined
var before line: undefined
var after line: string
read threw: ReferenceError
typeof threw: ReferenceError
hoisted call: hi!
call threw: TypeError
late call: hi`),
        ],
      },
      {
        key: 'tdz.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the shadowed accumulator', fileLabel: 'discounts.js',
        paras: P([
          "`applyDiscounts` caps prices at `cutoff` and reports the total shaved off. The no-discount tests pass; any list with a big price dies with `ReferenceError: Cannot access 'saved' before initialization`. The error points at a line that looks like a plain assignment to the `saved` declared at the top — but it is not one.",
          "One keyword turns that line into a declaration instead: it creates a second `saved`, scoped to the `if` block, whose initializer reads that new binding while it is still inside its own dead zone. The fix deletes a single word.",
        ]),
        stub: `function applyDiscounts(prices, cutoff) {
  let saved = 0;
  const capped = prices.map((price) => {
    if (price > cutoff) {
      let saved = saved + (price - cutoff);
      return cutoff;
    }
    return price;
  });
  return { prices: capped, saved: saved };
}`,
        solution: `function applyDiscounts(prices, cutoff) {
  let saved = 0;
  const capped = prices.map((price) => {
    if (price > cutoff) {
      saved = saved + (price - cutoff);
      return cutoff;
    }
    return price;
  });
  return { prices: capped, saved: saved };
}`,
        tests: [
          T('prices at or under the cutoff pass through', "assertDeepEqual(applyDiscounts([40, 100], 100), { prices: [40, 100], saved: 0 });"),
          T('prices above the cutoff are capped', "assertDeepEqual(applyDiscounts([120, 80], 100).prices, [100, 80]);"),
          T('saved accumulates every discount', "assertEqual(applyDiscounts([120, 130], 100).saved, 50);"),
          T('caps and savings agree on a mixed list', "const r = applyDiscounts([90, 150, 200], 100); assertDeepEqual(r.prices, [90, 100, 100], 'prices'); assertEqual(r.saved, 150, 'saved');"),
          T('empty input saves nothing', "assertDeepEqual(applyDiscounts([], 100), { prices: [], saved: 0 });"),
        ],
        hints: [
          H('Nudge', ["The error names `saved` — but which `saved`? Read the failing line again and count the declarations of that name."]),
          H('Approach', ["`let saved = saved + ...` declares a new block-scoped `saved` shadowing the outer one, and the right-hand side resolves to the new binding — still uninitialized, so the read throws. Delete `let`: the line becomes an assignment to the accumulator at the top."]),
          H('Solution', ["One accidental `let` turned an assignment into a shadow with a self-referential initializer. Strip it and the arrow closes over the outer `saved`, which accumulates as intended."],
            `if (price > cutoff) {
  saved = saved + (price - cutoff);
  return cutoff;
}`),
        ],
      },
      {
        key: 'tdz.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: caught in the dead zone', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Every risky read is wrapped in `try`/`catch`, and the catch logs the error's name only. Sort each read into hoisted-as-`undefined` (no throw) or dead zone (`ReferenceError`) before you trace the sequence.",
        ]),
        code: `function inspect() {
  const log = [];
  try {
    log.push('read a: ' + a);
  } catch (e) {
    log.push('read a threw: ' + e.name);
  }
  var a = 1;
  log.push('read a again: ' + a);

  log.push('read b: ' + b);
  var b = 2;

  try {
    log.push('read c: ' + c);
  } catch (e) {
    log.push('read c threw: ' + e.name);
  }
  let c = 3;
  return log;
}
inspect().forEach((line) => console.log(line));`,
        expected: ['read a: undefined', 'read a again: 1', 'read b: undefined', 'read c threw: ReferenceError'],
        tests: [],
        hints: [
          H('Nudge', ["Three variables, three families: `a` and `b` are `var`, `c` is `let`. Which reads can only ever print `undefined`, and which one can only ever throw?"]),
          H('Approach', ["`var a` and `var b` are hoisted and pre-initialized to `undefined` — reading either above its assignment never throws, it just reads `undefined`. `let c` is hoisted but stays uninitialized until its line runs; touching it inside the dead zone throws `ReferenceError`, caught here instead of crashing the function."]),
          H('Solution', ["Both `var` reads succeed with `undefined`, the second `a` read seeing the assignment that ran between them. The `let` read never gets a value — it throws, and the catch reports it."],
            `read a: undefined
read a again: 1
read b: undefined
read c threw: ReferenceError`),
        ],
      },
    ],
  },
  // ── 24 · Checkpoint ───────────────────────────────────────────
  {
    id: 'js-checkpoint', num: '24', track: 'js', title: 'Checkpoint: the mechanics together',
    short: 'Mixed retrieval across the track — every item spans more than one lesson.',
    checkpoint: true,
    meta: {
      prerequisites: ['closures', 'this', 'arrays', 'promises', 'coercion', 'tdz'],
      objectives: [
        'Recognise which mechanic is in play without being told which lesson you are in',
        'Debug a failure whose cause is two mechanics interacting, not one',
        'Hold binding rules and queue order in mind at the same time',
      ],
      difficulty: 'advanced',
      runtime: 'worker-js',
      tags: ['checkpoint', 'closures', 'this', 'promises', 'tdz'],
    },
    lessonTitle: 'A checkpoint, not a new mechanic',
    orientation: ORI({
      hook: 'You can pass each of these lessons on its own. Real bugs do not arrive one mechanic at a time.',
      what: 'A checkpoint is a review that deliberately mixes several earlier concepts into one file, because retrieval that has to pick the right mechanic first is the kind that sticks.',
      terms: [
        ['mixed retrieval', 'Recalling under interference: several concepts in play at once, and no heading telling you which.'],
        ['interleaving', 'Practising topics shuffled together rather than one block at a time. Mixing removes the label that tells you which kind of problem this is, so identifying the mechanism becomes part of the task.'],
      ],
    }),
    lessonBody: L([
      { model: "Every earlier lesson told you which mechanic you were about to use. Here nothing does — naming it is the work." },
      "Nothing below introduces a new mechanic. Each item deliberately crosses two of the mechanics you have already practised, because that is the part practice normally skips. When you work through one lesson's variants in a row, the hardest step — deciding which rule applies — has already been taken for you by the page you are on.",
      "That is the difference between blocked and mixed practice. Blocked practice feels smoother and measures worse. The fluency belongs to the block, not to you, because the page already named the rule before you read the question. Mixing takes that name away, so retrieval has to start with identification. That is where a real bug starts too, since none of them announce which lesson they came from. Expect these to be harder than the items they are built from. That is the instrument working.",
      "One warm-up, spanning two lessons at once — a detached method and a counter that lives in a closure. Decide both lines before you reveal:",
      { code: `let count = 0;
const bump = () => ++count;
const timer = { label: 'timer', report() { return this.label + ':' + bump(); } };

const detached = timer.report;
try { detached(); } catch (e) { console.log('detached ->', e.name); }
console.log('with the dot ->', timer.report());`,
        expected: ['detached -> TypeError', 'with the dot -> timer:1'] },
      "Note what the first line proves about the second. Walk the two calls in order:",
      "1. `detached()` threw while evaluating `this.label`, which is before `bump()` ever ran.",
      "2. So the counter is still at `0` when the working call increments it to `1`.",
      "Two mechanics, and the order they fail in decides the answer.",
      "Recap: (1) No item names the mechanic it needs, so working out which one applies is part of the problem. (2) The six in play are what a closure captures, what the call-site does to `this`, what each array verb hands back, which queue a callback waits in, what `==` converts before it compares, and what a name is doing before its declaration line. (3) A method pulled off its object loses its receiver, and the call throws while evaluating the receiver, before a line of the body runs. (4) When two mechanics land in one snippet they fail in an order, and that order decides the answer. (5) These items will feel harder than the lessons they came from, and that is the point rather than a side effect.",
    ]),
    example: `const scheduler = [];
function makeJob(name) {
  let runs = 0;
  return {
    name: name,
    run() { runs += 1; return this.name + ' #' + runs; },
    queue() { scheduler.push(this.run.bind(this)); },
  };
}
makeJob('alpha').queue();
makeJob('beta').queue();
scheduler.forEach((job) => console.log(job()));

for (var i = 0; i < 2; i++) Promise.resolve().then(() => console.log('var i =', i));
console.log('sync last line');`,
    intro: {
      key: 'js-checkpoint.intro', kind: 'fix', kindLabel: 'checkpoint · fix the bug', title: 'Fix the ticker that shares its count and loses its receiver', fileLabel: 'ticker.js',
      assesses: ['js.closure-scope', 'js.this-callsite'],
      paras: P([
        "`makeTicker(label)` should mint independent tickers that record `label:n` on every tick, and keep working after `register` hands `tick` to a scheduler. Two things are wrong, from two different lessons, and each one fails a different test.",
        "Find both. Keep the returned shape — `{ label, ticks, tick, register }` — and the recorded format. The scheduler is a harness and stays as is: like a real one, it invokes every callback as a plain call.",
      ]),
      stub: `// Minimal scheduler: run() invokes each callback as a plain call. Do not edit.
function createScheduler() {
  const queue = [];
  return {
    add(fn) { queue.push(fn); },
    run() { queue.forEach((fn) => fn()); },
  };
}

let count = 0; // every ticker shares this

function makeTicker(label) {
  return {
    label: label,
    ticks: [],
    tick() { count += 1; this.ticks.push(this.label + ':' + count); },
    register(scheduler) { scheduler.add(this.tick); },
  };
}`,
      solution: `// Minimal scheduler: run() invokes each callback as a plain call. Do not edit.
function createScheduler() {
  const queue = [];
  return {
    add(fn) { queue.push(fn); },
    run() { queue.forEach((fn) => fn()); },
  };
}

function makeTicker(label) {
  let count = 0; // one fresh binding per ticker
  return {
    label: label,
    ticks: [],
    tick() { count += 1; this.ticks.push(this.label + ':' + count); },
    register(scheduler) { scheduler.add(this.tick.bind(this)); },
  };
}`,
      tests: [
        T('a direct tick records label and count', "const t = makeTicker('a'); t.tick(); assertDeepEqual(t.ticks, ['a:1']);"),
        T('each ticker counts from its own zero', "const a = makeTicker('a'), b = makeTicker('b'); a.tick(); a.tick(); b.tick(); assertDeepEqual(a.ticks, ['a:1', 'a:2'], 'a'); assertDeepEqual(b.ticks, ['b:1'], 'b');"),
        T('a scheduled tick reaches its own instance', "const s = createScheduler(); const t = makeTicker('web'); t.register(s); s.run(); assertDeepEqual(t.ticks, ['web:1']);"),
        T('two registered tickers stay separate', "const s = createScheduler(); const a = makeTicker('a'), b = makeTicker('b'); a.register(s); b.register(s); s.run(); s.run(); assertDeepEqual(a.ticks, ['a:1', 'a:2'], 'a'); assertDeepEqual(b.ticks, ['b:1', 'b:2'], 'b');"),
        T('direct and scheduled ticks share one counter per ticker', "const s = createScheduler(); const t = makeTicker('m'); t.register(s); t.tick(); s.run(); assertDeepEqual(t.ticks, ['m:1', 'm:2']);"),
      ],
      hints: [
        H('Nudge', ["Two tests fail for two unrelated reasons. Run them and read which is which: one is about a number being too high, the other is about a crash."]),
        H('Approach', ["Bug one is the shared `count` at module scope — every ticker increments the same binding, so the second ticker's first tick reads `2`. Bug two is `scheduler.add(this.tick)`: that hands over a bare function, and the scheduler calls it with no receiver, so `this.ticks` throws. Move the state in, and pin the receiver at the hand-off."]),
        H('Solution', ["Declare `count` inside the factory so each call mints its own, and bind at registration. Neither fix helps the other test — they are genuinely two lessons meeting in one file."],
          `function makeTicker(label) {
  let count = 0; // one fresh binding per ticker
  return {
    label: label,
    ticks: [],
    tick() { count += 1; this.ticks.push(this.label + ':' + count); },
    register(scheduler) { scheduler.add(this.tick.bind(this)); },
  };
}`),
      ],
      debrief: D([
        "There is a version of this with no `this` in it at all. Close over `count` and `ticks` in the factory, define `tick` as an arrow, and expose that same function on the object: the receiver question stops existing, because nothing in the implementation ever reads `this`. `register` can then hand `tick` over bare and it still works — there is no dot to lose.",
        "The trade-off is what the object means afterwards. In the bound version, `t.tick` is a method of `t` and reassigning `t.label` changes what later ticks record; in the closure version the label was captured at construction and the object's properties are a read-only view of state that lives somewhere else. Neither is more correct — but the second one quietly stops being an object with behaviour and becomes a record beside a function, and the tests cannot tell you which you wanted.",
        "The rule worth taking: `this` is a feature you opt into. If a factory closes over everything anyway, methods that read `this` add a call-site requirement — every hand-off must preserve the dot — in exchange for nothing.",
      ], `// Minimal scheduler: run() invokes each callback as a plain call. Do not edit.
function createScheduler() {
  const queue = [];
  return {
    add(fn) { queue.push(fn); },
    run() { queue.forEach((fn) => fn()); },
  };
}

function makeTicker(label) {
  let count = 0;
  const ticks = [];
  const tick = () => {
    count += 1;
    ticks.push(label + ':' + count);
  };
  return {
    label: label,
    ticks: ticks,
    tick: tick,
    register(scheduler) { scheduler.add(tick); }, // nothing to lose
  };
}`),
    },
    variants: [
      {
        key: 'js-checkpoint.v1', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: loadSummary, order and tally in one pass', fileLabel: 'load-summary.js',
        assesses: ['js.async-order', 'js.array-verbs'],
        paras: P([
          "Implement `async function loadSummary(ids, load)`. `load(id)` returns a promise for a record shaped `{ name, status }`. Resolve to `{ names, byStatus }`: `names` is every record's `name` in input order, and `byStatus` counts how many records carried each status.",
          "The loads are independent, so run them concurrently — but the delays are uneven on purpose and the tests check that `names` still follows the order of `ids`, not the order the promises settled in.",
          "Empty input resolves to `{ names: [], byStatus: {} }`. A status nobody has must not appear as a key.",
        ]),
        stub: `async function loadSummary(ids, load) {
  // load concurrently; return { names (input order), byStatus (tally) }
}`,
        solution: `async function loadSummary(ids, load) {
  const records = await Promise.all(ids.map((id) => load(id)));
  return {
    names: records.map((r) => r.name),
    byStatus: records.reduce((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {}),
  };
}`,
        tests: [
          T('names follow input order despite uneven delays', "const load = (id) => new Promise((r) => setTimeout(() => r({ name: 'n' + id, status: 'ok' }), id % 2 ? 1 : 8)); const out = await loadSummary([2, 1, 4, 3], load); assertDeepEqual(out.names, ['n2', 'n1', 'n4', 'n3']);"),
          T('byStatus tallies every record', "const rows = { a: 'ok', b: 'ok', c: 'failed' }; const load = async (id) => ({ name: id, status: rows[id] }); const out = await loadSummary(['a', 'b', 'c'], load); assertDeepEqual(out.byStatus, { ok: 2, failed: 1 });"),
          T('empty input resolves to the empty summary', "assertDeepEqual(await loadSummary([], async () => ({ name: 'x', status: 'ok' })), { names: [], byStatus: {} });"),
          T('absent statuses are not keys', "const load = async (id) => ({ name: id, status: 'ok' }); const out = await loadSummary(['a'], load); assertDeepEqual(Object.keys(out.byStatus), ['ok']);"),
          T('the loads actually overlap', "let live = 0, peak = 0; const load = async (id) => { live += 1; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 4)); live -= 1; return { name: id, status: 'ok' }; }; await loadSummary(['a', 'b', 'c'], load); assertEqual(peak, 3, 'concurrent loads');"),
          T('load is called once per id, in input order', "const seen = []; const load = async (id) => { seen.push(id); return { name: id, status: 'ok' }; }; await loadSummary(['x', 'y'], load); assertDeepEqual(seen, ['x', 'y']);"),
        ],
        hints: [
          H('Nudge', ["Two lessons meet here. One decides how the loads are started and how order survives them; the other decides how a list becomes a tally."]),
          H('Approach', ["`ids.map((id) => load(id))` starts every load immediately and gives you an array of promises; `Promise.all` resolves them in input order regardless of which settled first. Then it is ordinary array work over the settled records: `map` for the names, `reduce` with an object seed for the counts — and the accumulator has to be returned."]),
          H('Solution', ["`Promise.all` over a `map` is the concurrency and the ordering in one move. The tally is the standard count-by reduce; the `|| 0` covers a status's first sighting and `return acc` is the line that keeps it alive."],
            `async function loadSummary(ids, load) {
  const records = await Promise.all(ids.map((id) => load(id)));
  return {
    names: records.map((r) => r.name),
    byStatus: records.reduce((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {}),
  };
}`),
        ],
        debrief: D([
          "Both outputs can come out of one `reduce` over the settled records, seeded with the finished shape. It is a single traversal instead of two, and the seed states the return type on the line where the fold starts — which is a real readability win when the shape grows past two fields.",
          "The trade-off is that one callback now does two unrelated jobs, and they degrade differently: push order is the contract for `names`, key accumulation is the contract for `byStatus`, and a future edit that reorders or filters inside that callback silently breaks one of them while the other keeps passing. The two-pass version can't have that bug, because each pass has exactly one thing to get right.",
          "Neither version should reach for a sequential loop here. `await` inside a `for...of` would serialize four independent network calls into four round trips — the ordering guarantee you would be buying is one `Promise.all` already gives you for free.",
        ], `async function loadSummary(ids, load) {
  const records = await Promise.all(ids.map((id) => load(id)));
  return records.reduce(
    (acc, r) => {
      acc.names.push(r.name);
      acc.byStatus[r.status] = (acc.byStatus[r.status] || 0) + 1;
      return acc;
    },
    { names: [], byStatus: {} },
  );
}`),
      },
      {
        key: 'js-checkpoint.v2', kind: 'predict', kindLabel: 'checkpoint · predict output', title: 'Predict: loop bindings meet the microtask queue', fileLabel: 'read-only',
        assesses: ['js.closure-scope', 'js.async-order'],
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Two questions at once, and they are independent: which binding each callback reads, and when each callback runs. Settle the binding count for both loops first, then sort the six lines into sync and microtask.",
        ]),
        code: `for (var i = 0; i < 2; i++) {
  Promise.resolve().then(() => console.log('var i =', i));
}

for (let j = 0; j < 2; j++) {
  Promise.resolve().then(() => console.log('let j =', j));
}

console.log('sync end');`,
        expected: ['sync end', 'var i = 2', 'var i = 2', 'let j = 0', 'let j = 1'],
        tests: [],
        hints: [
          H('Nudge', ["Nothing in either loop runs when the loop runs — `.then` only queues. So ask what `i` and `j` hold after both loops have finished, which is when every callback finally reads them."]),
          H('Approach', ["`var i` is one function-scoped binding that ends at `2`, and both its callbacks read that same one. `let j` mints a fresh binding per iteration, so each callback kept its own `0` and `1`. All four callbacks were queued as microtasks during synchronous code, so `sync end` prints first and the four drain in the order they were queued."]),
          H('Solution', ["Synchronous code finishes first. Then the microtask queue drains FIFO: the two `var` callbacks — both reading the single `i`, now `2` — then the two `let` callbacks with their per-iteration snapshots."],
            `sync end
var i = 2
var i = 2
let j = 0
let j = 1`),
        ],
      },
      {
        key: 'js-checkpoint.v3', kind: 'compare', kindLabel: 'checkpoint · compare & explain', title: 'Compare: two ways to read a config value', fileLabel: 'read-only',
        assesses: ['js.array-verbs'],
        paras: P([
          "Two readers over the same settings list. Both are asked for a key that is configured, a key that is configured with a deliberate zero, and a key that is not there at all.",
          "Read both, then commit to the one claim that holds. Nothing here is exotic — the difference is one operator and one lookup contract, and between them they decide whether a real setting survives.",
        ]),
        a: {
          label: 'version A — read.js',
          code: `const settings = [
  { key: 'retries', value: 0 },
  { key: 'timeout', value: 30 },
];

function read(key, fallback) {
  const hit = settings.find((s) => s.key === key);
  return hit ? hit.value || fallback : fallback;
}

console.log(read('retries', 3), read('timeout', 3), read('nope', 3));`,
        },
        b: {
          label: 'version B — read.js',
          code: `const settings = [
  { key: 'retries', value: 0 },
  { key: 'timeout', value: 30 },
];

function read(key, fallback) {
  const hit = settings.find((s) => s.key === key);
  return hit?.value ?? fallback;
}

console.log(read('retries', 3), read('timeout', 3), read('nope', 3));`,
        },
        options: [
          O('falsy-zero', "A prints `3 30 3` and B prints `0 30 3`. `||` rejects every falsy value, so the configured `0` is thrown away and replaced by the fallback; `??` steps in only for `null` and `undefined`, so the `0` survives. Both handle the missing key the same way.", true),
          O('same', "Both print `0 30 3`. `||` and `??` differ only over `null` versus `undefined`, and neither of those appears anywhere in this data."),
          O('chain-swallows', "A prints `3 30 3` and B prints `0 30 undefined`. `?.` short-circuits the whole expression when `hit` is missing, so the `??` on the right never gets a turn."),
          O('find-throws', "A prints `3 30 3` and B throws on the last call: `find` returns `undefined` for a miss, and `undefined?.value` is a TypeError."),
        ],
        explain: D([
          "`||` asks whether the left side is truthy. `0` is not, so `hit.value || fallback` discards a setting somebody deliberately configured and hands back `3` instead — the reader is now lying about the state of the system, and every test that uses a non-zero value passes. `??` asks a narrower question, whether the left side is `null` or `undefined`, which is the question a fallback actually wants to ask.",
          "The missing key behaves identically in both, and that is worth noticing rather than skipping past. `find` returns `undefined` when nothing matches — that is its whole contract for a miss, not an error condition — so A's ternary and B's `?.` are two spellings of the same guard. `undefined?.value` is `undefined`, not a throw, because optional chaining short-circuits the member access and yields `undefined`; the `??` to its right still runs on that `undefined` and supplies the fallback.",
          "The failure mode is worth naming because it is silent. Nothing throws, nothing logs, and the only symptom is a system that quietly refuses to use a value you configured — usually `0`, sometimes `''`, occasionally `false`. Those are exactly the values a config file is most likely to hold on purpose.",
          "The transferable rule: reach for `??` when you mean \"if this was not provided\", and keep `||` for when you genuinely mean \"if this is falsy\". They are different questions and only one of them is usually the one you meant.",
        ], `function read(key, fallback) {
  const hit = settings.find((s) => s.key === key);
  return hit?.value ?? fallback; // absent, not merely falsy
}`),
        tests: [],
        hints: [
          H('Nudge', ["Three calls, three different situations: a real non-zero value, a real zero, and nothing at all. Only one of the three tells the two versions apart."]),
          H('Approach', ["Work out what `hit` is for each key first — `find` hands back the matching element, or `undefined` when there is no match. Then apply each version's fallback operator to that. `||` and `??` disagree about exactly one of the six results."]),
          H('Solution', ["`0 || 3` is `3` and `0 ?? 3` is `0`; everything else agrees. The missing key resolves to the fallback in both, because `undefined?.value` yields `undefined` rather than throwing, and `??` then takes over."]),
        ],
      },
      {
        key: 'js-checkpoint.v4', kind: 'debug', kindLabel: 'checkpoint · fix the bug', title: 'Fix the report that loses its lines and carries a total forward', fileLabel: 'report.js',
        assesses: ['js.array-verbs', 'js.closure-scope'],
        paras: P([
          "`buildReport(rows)` should return `{ lines, total }` — one formatted `label: amount` string per row, and the sum of the amounts. It is used once per request, so two reports built in the same process must not know about each other.",
          "Two things are wrong, from two different lessons, and each one fails a different test. Keep the returned shape and the line format, and do not mutate the rows you were handed.",
        ]),
        stub: `let total = 0; // every report adds to this

function buildReport(rows) {
  const lines = rows.forEach((r) => r.label + ': ' + r.amount);
  rows.forEach((r) => { total += r.amount; });
  return { lines: lines, total: total };
}`,
        solution: `function buildReport(rows) {
  const lines = rows.map((r) => r.label + ': ' + r.amount);
  const total = rows.reduce((acc, r) => acc + r.amount, 0);
  return { lines: lines, total: total };
}`,
        tests: [
          T('every row becomes a line', "const r = buildReport([{ label: 'a', amount: 2 }, { label: 'b', amount: 3 }]); assertDeepEqual(r.lines, ['a: 2', 'b: 3']);"),
          T('the total sums the amounts', "const r = buildReport([{ label: 'a', amount: 2 }, { label: 'b', amount: 3 }]); assertEqual(r.total, 5);"),
          T('a second report starts from zero', "buildReport([{ label: 'a', amount: 2 }]); const r = buildReport([{ label: 'b', amount: 3 }]); assertEqual(r.total, 3);"),
          T('an empty report is empty, not undefined', "assertDeepEqual(buildReport([]), { lines: [], total: 0 });"),
          T('the rows are handed back unchanged', "const rows = [{ label: 'a', amount: 2 }]; buildReport(rows); assertDeepEqual(rows, [{ label: 'a', amount: 2 }]);"),
        ],
        hints: [
          H('Nudge', ["Run it and read the two failures side by side. One is about a value that is not an array at all; the other is about a number that is correct the first time and wrong the second."]),
          H('Approach', ["Bug one: `forEach` hands back `undefined`, always — the callback's return value is discarded, so `lines` was never going to be an array. The verb that keeps what the callback returns is `map`. Bug two: `total` is declared at module scope, so it is one binding shared by every call; the second report opens with whatever the first one left behind. The sum belongs inside the function, which is what `reduce` with a `0` seed gives you."]),
          H('Solution', ["`map` for the lines, `reduce` for the total, and no state outside the function at all. Neither fix helps the other test — they are two lessons meeting in one file."],
            `function buildReport(rows) {
  const lines = rows.map((r) => r.label + ': ' + r.amount);
  const total = rows.reduce((acc, r) => acc + r.amount, 0);
  return { lines: lines, total: total };
}`),
        ],
        debrief: D([
          "One pass does both jobs, and for a report this size that is the version worth writing: the seed states the shape on the line where the fold starts, and there is one traversal instead of two.",
          "What it costs is that a single callback now owns two contracts that fail differently. `lines` depends on push order; `total` depends on accumulation. An edit that adds a filter to that callback silently breaks one of them while the other keeps passing, and the tests will only tell you which if you happened to write a test for both. The two-verb version cannot have that bug, because each verb has exactly one thing to get right.",
          "The part that is not a matter of taste is the shared binding. A module-level accumulator inside something built once per request is the closure bug from the first lesson with no closure in sight — one binding, several callers, and a value that is only correct until somebody calls it twice. It survives in real code because the first call always looks right.",
        ], `function buildReport(rows) {
  return rows.reduce(
    (acc, r) => {
      acc.lines.push(r.label + ': ' + r.amount);
      acc.total += r.amount;
      return acc;
    },
    { lines: [], total: 0 },
  );
}`),
      },
      {
        key: 'js-checkpoint.v5', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: a wrapper that survives being handed around', fileLabel: 'retrying.js',
        assesses: ['js.this-callsite', 'js.async-order'],
        paras: P([
          "Implement `retrying(target, name)`. It returns a function that calls `target[name](...args)` and resolves with its value. If that call rejects, it tries exactly once more and resolves with the second result; if the second attempt rejects too, it rejects with that second error.",
          "The returned function gets handed to schedulers and event handlers, so it is called bare, with no receiver. The method it wraps still reads `this`, and the tests check that it sees the target.",
          "One attempt at a time: the retry starts only after the first attempt has settled. Arguments are forwarded to both attempts.",
        ]),
        stub: `function retrying(target, name) {
  // return a function: call the method, retry once on rejection
}`,
        solution: `function retrying(target, name) {
  return async (...args) => {
    try {
      return await target[name](...args);
    } catch (first) {
      return await target[name](...args);
    }
  };
}`,
        tests: [
          T('a method that succeeds resolves with its value', "const target = { n: 7, async read() { return this.n; } }; assertEqual(await retrying(target, 'read')(), 7);"),
          T('the receiver survives a bare call', "const target = { label: 'db', async ping() { return this.label; } }; const run = retrying(target, 'ping'); const bare = run; assertEqual(await bare(), 'db');"),
          T('a success is not retried', "let calls = 0; const target = { async read() { calls += 1; return 'ok'; } }; await retrying(target, 'read')(); assertEqual(calls, 1);"),
          T('one rejection is retried and the second result comes back', "let calls = 0; const target = { async read() { calls += 1; if (calls === 1) throw new Error('flaky'); return 'second'; } }; assertEqual(await retrying(target, 'read')(), 'second'); assertEqual(calls, 2, 'attempts');"),
          T('two rejections reject with the second error', "let calls = 0; const target = { async read() { calls += 1; throw new Error('attempt ' + calls); } }; let caught = null; try { await retrying(target, 'read')(); } catch (e) { caught = e.message; } assertEqual(caught, 'attempt 2'); assertEqual(calls, 2, 'attempts');"),
          T('arguments reach both attempts', "const seen = []; let calls = 0; const target = { async read(a, b) { seen.push([a, b]); calls += 1; if (calls === 1) throw new Error('flaky'); return 'ok'; } }; await retrying(target, 'read')('x', 2); assertDeepEqual(seen, [['x', 2], ['x', 2]]);"),
          T('the attempts do not overlap', "let live = 0, peak = 0, calls = 0; const target = { async read() { live += 1; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 4)); live -= 1; calls += 1; if (calls === 1) throw new Error('flaky'); return 'ok'; } }; await retrying(target, 'read')(); assertEqual(peak, 1, 'concurrent attempts');"),
        ],
        hints: [
          H('Nudge', ["Two lessons meet here. One decides how you reach the method so that it still sees its object; the other decides how the second attempt waits for the first."]),
          H('Approach', ["Pull the method into a variable and you have thrown the receiver away — `const fn = target[name]; fn()` is the classic detached call, and `this` inside it is `undefined`. Calling it as `target[name](...args)` at the moment of the call supplies the receiver from the dot, every time, with no binding needed. For the retry: `await` the first attempt inside a `try`, and put the second attempt in the `catch`. `await` is what makes them sequential; a `.catch()` chained onto the same promise would be sequential too, but a second call started before the first settled would not."]),
          H('Solution', ["An `async` arrow so the returned function collects its own arguments and always hands back a promise, and a `try`/`catch` where both branches call through `target[name]` rather than through a saved reference."],
            `function retrying(target, name) {
  return async (...args) => {
    try {
      return await target[name](...args);
    } catch (first) {
      return await target[name](...args); // the dot is back, so is the receiver
    }
  };
}`),
        ],
        debrief: D([
          "Generalising to `n` attempts is a loop, and the loop is worth writing once because the two-attempt version hides a decision: what to do with the errors you swallowed. Rethrowing only the last one is the common choice and it is lossy — the first failure is often the interesting one, and by the time the last attempt fails it has usually failed for a different reason.",
          "The receiver question does not go away in the loop version, and it is the reason this cannot be written as `const fn = target[name]` outside it. Reaching through `target[name]` on every attempt also means a target that swaps its own method between attempts is honoured, which is occasionally what a reconnecting client actually does.",
          "What should stay uncomfortable is the retry itself. A retry is only safe on an operation that can be run twice without consequence; wrap a POST in this and a flaky network turns into two orders. The wrapper cannot tell, which is why the decision belongs at the call-site rather than in here.",
        ], `function retrying(target, name, attempts = 2) {
  return async (...args) => {
    let last;
    for (let i = 0; i < attempts; i++) {
      try {
        return await target[name](...args);
      } catch (e) {
        last = e;
      }
    }
    throw last;
  };
}`),
      },
    ],
  },
];