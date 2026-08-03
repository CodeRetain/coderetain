// React starter track. Same calibration rules as tracks/js.ts: every stub
// fails its suite, every solution passes, every predict matches real output.
//
// Concepts on the 'react' runtime execute against the real React package —
// real reconciler, real hooks, real effect ordering — in the framework worker,
// with JSX transpiled on the way in. They are written the way React is
// written: components return JSX, `render` mounts, `act` flushes.
//
// The concepts still on 'worker-js' predate that runtime and embed the
// mini-React harness below (a "do not edit" block, like fakeFetch in the js
// track), driving plain function components through a model of the hook
// semantics. Migrating them is a per-concept content pass — see TODO.md —
// and the model is retired with the last of them, not before.
import type { Concept } from '../../types';
import { H, L, P, T } from '../parse';

// One mini-React harness, reused and trimmed per item (each stub embeds only
// the hooks its scenario touches). Faithful to React for everything the items
// test: hooks live in per-instance slots by call order; setState queues
// (values replace, updater functions transform) and act() folds the queue
// into one batched re-render; effects run after the render that scheduled
// them when a dep slot fails Object.is (no array: every render; []: mount
// only); cleanup runs before that effect's next run and at unmount, all due
// cleanups before any setup, in hook order; refs and memo caches persist
// across renders. Not modeled (no item depends on them): the same-value
// setState bail-out, StrictMode double-render, concurrent features.
const mini = (o: { fx?: boolean; ref?: boolean; memo?: boolean; un?: boolean }): string =>
  [
    '// -- Mini React (do not edit): real hook semantics, no DOM. --------',
    'let _i = null;',
    'function _slot(make) {',
    '  const h = _i.hooks, k = _i.n++;',
    '  return h[k] || (h[k] = make());',
    '}',
    ...(o.fx || o.memo
      ? [
          'const _same = (a, b) => !!a && !!b && a.length === b.length &&',
          '  a.every((x, k) => Object.is(x, b[k]));',
        ]
      : []),
    'function useState(init) {',
    "  const inst = _i, s = _slot(() => ({ v: typeof init === 'function' ? init() : init, q: [] }));",
    "  s.q.forEach((u) => { s.v = typeof u === 'function' ? u(s.v) : u; });",
    '  s.q = [];',
    o.un
      ? '  return [s.v, (u) => { if (inst.dead) return; s.q.push(u); inst.dirty = true; }];'
      : '  return [s.v, (u) => { s.q.push(u); inst.dirty = true; }];',
    '}',
    ...(o.fx
      ? [
          'function useEffect(fn, deps) {',
          '  const s = _slot(() => ({ eff: true, cleanup: null, first: true }));',
          '  s.run = s.first || !deps || !_same(deps, s.deps);',
          '  s.first = false; s.fn = fn; s.deps = deps;',
          '}',
        ]
      : []),
    ...(o.ref ? ['function useRef(init) { return _slot(() => ({ current: init })); }'] : []),
    ...(o.memo
      ? [
          'function useMemo(fn, deps) {',
          '  const s = _slot(() => ({ has: false }));',
          '  if (!s.has || !deps || !_same(deps, s.deps)) { s.val = fn(); s.deps = deps; s.has = true; }',
          '  return s.val;',
          '}',
        ]
      : []),
    'function render(Component) {',
    o.un
      ? '  const inst = { hooks: [], n: 0, dirty: false, dead: false, out: undefined };'
      : '  const inst = { hooks: [], n: 0, dirty: false, out: undefined };',
    '  function pass() {',
    '    inst.n = 0; inst.dirty = false; _i = inst;',
    '    inst.out = Component();',
    '    _i = null;',
    ...(o.fx
      ? [
          '    const due = inst.hooks.filter((s) => s && s.eff && s.run);',
          '    due.forEach((s) => { if (s.cleanup) { s.cleanup(); s.cleanup = null; } });',
          "    due.forEach((s) => { s.run = false; const c = s.fn(); s.cleanup = typeof c === 'function' ? c : null; });",
        ]
      : []),
    '  }',
    "  function flush() { let g = 0; do { if (g++ > 25) throw new Error('render loop'); pass(); } while (inst.dirty); }",
    '  flush();',
    '  return {',
    '    output: () => inst.out,',
    '    act: (fn) => { fn(); if (inst.dirty) flush(); },',
    '    rerender: () => flush(),',
    ...(o.un
      ? [
          '    unmount: () => { inst.dead = true; inst.hooks.forEach((s) => { if (s && s.eff && s.cleanup) s.cleanup(); }); },',
        ]
      : []),
    '  };',
    '}',
    '// ------------------------------------------------------------------',
  ].join('\n');

const MINI_S = mini({});
const MINI_SE = mini({ fx: true });
const MINI_SEU = mini({ fx: true, un: true });
const MINI_SR = mini({ ref: true });
const MINI_SER = mini({ fx: true, ref: true });
const MINI_SERU = mini({ fx: true, ref: true, un: true });
const MINI_SM = mini({ memo: true });
const MINI_SME = mini({ fx: true, memo: true });

// Test doubles the 'react'-runtime items ship inside the learner's file, as
// "do not edit" blocks. They exist so the item can assert on something the
// component talks to — a subscription's live count, the last callback a
// registry was handed — without the assertion having to reach into React.
const TICKER = `// Ticker: a subscribe/tick test double. Do not edit.
function makeTicker() {
  let subs = [], total = 0;
  return {
    subscribe(fn) { subs.push(fn); total += 1; return () => { subs = subs.filter((f) => f !== fn); }; },
    tick() { subs.slice().forEach((f) => f()); },
    active: () => subs.length,
    subscribes: () => total,
  };
}`;

const REGISTRY = `// Registry: whoever registered last answers who(). Do not edit.
function makeRegistry() {
  let entries = [];
  return {
    register(fn) { entries.push(fn); return () => { entries = entries.filter((f) => f !== fn); }; },
    who: () => (entries.length ? entries[entries.length - 1]() : 'nobody'),
    active: () => entries.length,
  };
}

// Types into the rendered input the way a user would. Do not edit.
const type = (r, value) => r.act(() => r.find('input').props.onChange({ target: { value } }));`;

export const REACT_CONCEPTS: Concept[] = [
  // ── 07 · Stale closures in effects ────────────────────────────
  {
    id: 'r-stale', num: '07', track: 'react', title: 'Stale closures in effects',
    short: 'Why the interval sees count = 0 forever — and the updater that ends it.',
    meta: {
      prerequisites: [],
      objectives: [
        "Explain why an effect callback keeps its render's values forever",
        'Fix a frozen callback with the functional updater',
        'Choose between updater, deps re-subscription, and useEffectEvent for callbacks that outlive their render',
      ],
      difficulty: 'intermediate',
      runtime: 'react',
      tags: ['react', 'useEffect', 'closures'],
    },
    lessonTitle: 'Effects capture the render that made them',
    lessonBody: L([
      { model: "Each render is a fresh function call, and every callback born in it keeps that render's values forever. A stale effect is just a closure doing its job." },
      "Every render is a fresh call of your component function. State arrives as plain locals — `const [count, setCount] = useState(0)` hands over this render's snapshot — and every function created in the body closes over those locals. The function you pass to `useEffect` is no exception: it captures this render's values, permanently. Strip the framework away and it is the closures lesson — decide all three lines, then reveal:",
      { code: `// each render, modeled: a fresh call with that render's count
function render(count) {
  return () => console.log('effect sees count =', count);
}
const effectFromRender0 = render(0);
const effectFromRender3 = render(3);
effectFromRender0();
effectFromRender3();
effectFromRender0();`,
        expected: ['effect sees count = 0', 'effect sees count = 3', 'effect sees count = 0'] },
      "The old callback never updates — it *belongs* to its render. Now the bug: an effect with `[]` deps runs once and is never replaced. Whatever it registers — an interval, a subscription, a listener — keeps calling the mount render's closure:",
      { code: `useEffect(() => {
  const id = setInterval(() => setCount(count + 1), 1000); // count is 0, forever
  return () => clearInterval(id);
}, []); // never replaced -- the counter reaches 1 and sticks` },
      "The events are fine; the closure is just old. Three honest exits. If the callback only writes state, switch to the functional updater: `setCount((c) => c + 1)` reads nothing from the closure — React supplies the current value at apply time. If the callback must read state, the closure itself has to be replaced: put the value in the deps array and let cleanup-plus-re-run swap in a fresh one on every change.",
      "The third exit is for reading without resubscribing: `useEffectEvent` (stable since React 19.2). Wrap the reading callback in an Effect Event and call it from inside the effect — an Effect Event always sees the latest committed values, and it never goes in the deps array, so the mount-only subscription stays mount-only while its callback stops being frozen. It exists for exactly this seam — an effect-fired callback that needs current values — not as a general license to hide things from deps.",
      { pitfall: "Deleting the dep silences the linter, not the bug", paras: [
        "The tempting fourth exit — drop `count` from the deps array, or suppress the `exhaustive-deps` warning — changes nothing about the closure: the effect still holds the values of the render that created it, and now nothing will ever replace them. The linter was reporting the staleness, not causing it. Each honest exit changes which values the callback can see; editing the deps array only changes whether anyone warns you.",
      ] },
      { deepdive: "How an Effect Event stays current", paras: [
        "It is the latest-ref pattern with a seatbelt. Every commit writes the freshest callback — new closure, new values — into a ref; the wrapper you call is one stable function that reads `ref.current` at fire time. Identity never changes, which is why it is exempt from deps; the read happens late, which is why it always sees the last committed render.",
        "The seatbelt is the timing rule: the swap happens during commit, so calling an Effect Event while rendering would hand you a callback from an older commit. That is why the rules confine it to effects and handlers — the code that runs after commit.",
      ] },
      "For every callback that outlives its render, decide which vintage of values it may see. Writing state: updater, keep the deps tight. Reading state: name it in the deps and pay the re-run — or, when the cost you are trying to avoid is tearing the subscription down and rebuilding it, wrap the reader in `useEffectEvent` instead. What you may not do is read the past and call it current.",
    ]),
    example: `// One render of a component, reduced to plain closures.
function mountEffect(count, setCount) {
  // the callback a [] effect registers -- created once, on mount
  return () => {
    console.log('tick sees count =', count);
    setCount(count + 1);
  };
}
let count = 0;
const setCount = (v) => { count = v; console.log('state moved to', count); };
const onTick = mountEffect(count, setCount);
onTick();
onTick(); // same closure: still sees the mount count
const updater = (c) => c + 1;
console.log('an updater reads at apply time:', updater(count));`,
    intro: {
      key: 'r-stale.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the frozen ticker', fileLabel: 'ticker.jsx',
      version: 2,
      paras: P([
        "`Counter` subscribes once and bumps `count` on every tick. It reaches `count: 1` and freezes: the subscription callback was created by the mount render, so it reads that render's `count` — `0` — forever, and keeps setting `1`.",
        "Fix it with the functional updater so the callback stops reading its stale snapshot. Keep the single mount-only subscription: the tests count `subscribe` calls, so re-subscribing on every change also fails.",
        "This runs on real React. `render(Component)` mounts it, `await r.act(fn)` flushes whatever `fn` triggers, and `r.text()` is what the component rendered.",
      ]),
      stub: TICKER + `

function makeCounter(ticker) {
  return function Counter() {
    const [count, setCount] = React.useState(0);
    React.useEffect(() => {
      return ticker.subscribe(() => {
        setCount(count + 1); // the mount closure: count is 0 in here, forever
      });
    }, []);
    return <p>count: {count}</p>;
  };
}`,
      solution: TICKER + `

function makeCounter(ticker) {
  return function Counter() {
    const [count, setCount] = React.useState(0);
    React.useEffect(() => {
      return ticker.subscribe(() => {
        setCount((c) => c + 1); // updater: React supplies the current value
      });
    }, []);
    return <p>count: {count}</p>;
  };
}`,
      tests: [
        T('first tick advances the count', "const t = makeTicker(); const r = render(makeCounter(t)); await r.act(() => t.tick()); assertEqual(r.text(), 'count: 1');"),
        T('three ticks reach 3, not 1', "const t = makeTicker(); const r = render(makeCounter(t)); await r.act(() => t.tick()); await r.act(() => t.tick()); await r.act(() => t.tick()); assertEqual(r.text(), 'count: 3');"),
        T('a burst of two ticks lands both', "const t = makeTicker(); const r = render(makeCounter(t)); await r.act(() => { t.tick(); t.tick(); }); assertEqual(r.text(), 'count: 2');"),
        T('subscribes exactly once', "const t = makeTicker(); const r = render(makeCounter(t)); await r.act(() => t.tick()); await r.act(() => t.tick()); assertEqual(t.subscribes(), 1, 'subscribe calls');"),
        T('unmount unsubscribes', "const t = makeTicker(); const r = render(makeCounter(t)); await r.unmount(); assertEqual(t.active(), 0, 'active subscriptions');"),
      ],
      hints: [
        H('Nudge', ["Which render created the function the ticker calls? Log `count` inside it, right before the `setCount`."]),
        H('Approach', ["The `[]` effect runs once, so its callback keeps the mount `count` forever. You cannot read fresh state from an old closure — but `setCount(fn)` does not read: React calls `fn` with whatever the value is at apply time."]),
        H('Solution', ["The updater sidesteps the closure entirely, so the subscription can stay mount-only — exactly what `[]` is for. The alternative fix, deps `[count]`, re-subscribes on every change and fails the subscribe-count test."],
          `React.useEffect(() => {
  return ticker.subscribe(() => {
    setCount((c) => c + 1); // updater: React supplies the current value
  });
}, []);`),
      ],
    },
    variants: [
      {
        key: 'r-stale.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: the frozen subscriber', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "This is real React. Effects run after the render that scheduled them, `[]` means the effect never re-runs, and `await r.act(fn)` flushes the state updates `fn` queues; `r.text()` is what the component rendered.",
        ]),
        version: 2,
        code: `const listeners = [];
const emit = () => listeners.slice().forEach((f) => f());

function Badge() {
  const [count, setCount] = React.useState(0);
  React.useEffect(() => {
    console.log('subscribed with count =', count);
    listeners.push(() => {
      console.log('tick sees count =', count);
      setCount(count + 1);
    });
  }, []);
  return <span>render: {count}</span>;
}

const r = render(<Badge />);
console.log(r.text());
await r.act(emit);
console.log(r.text());
await r.act(emit);
console.log(r.text());`,
        expected: ['subscribed with count = 0', 'render: 0', 'tick sees count = 0', 'render: 1', 'tick sees count = 0', 'render: 1'],
        tests: [],
        hints: [
          H('Nudge', ["The effect has `[]` deps: it runs once, after the mount render. How many times is the pushed callback created — and which `count` does it hold?"]),
          H('Approach', ["Mount: the effect logs its captured `count`, then the first output prints. Each `emit` runs the mount callback: it logs its frozen `count = 0`, then sets `0 + 1`. The first tick genuinely moves state to 1; the second sets 1 again."]),
          H('Solution', ["The subscriber logs `0` on every tick — the stale closure — while the rendered output moves to 1 once and then holds."],
            `subscribed with count = 0
render: 0
tick sees count = 0
render: 1
tick sees count = 0
render: 1`),
        ],
      },
      {
        key: 'r-stale.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the presence reporter', fileLabel: 'presence.jsx',
        version: 2,
        paras: P([
          "`Presence` registers a `who()` callback so the registry can ask who is online. The first test passes; after the name changes the registry still answers `guest` — the registration is the mount closure, and nothing ever replaces it.",
          "The updater trick cannot save you here: this callback reads state, it does not write it. One token decides which renders re-register. Find it. `makeRegistry` stays as is.",
        ]),
        stub: REGISTRY + `

function makePresence(registry) {
  return function Presence() {
    const [user, setUser] = React.useState('guest');
    React.useEffect(() => {
      return registry.register(() => user);
    }, []);
    return <input value={user} onChange={(e) => setUser(e.target.value)} />;
  };
}`,
        solution: REGISTRY + `

function makePresence(registry) {
  return function Presence() {
    const [user, setUser] = React.useState('guest');
    React.useEffect(() => {
      return registry.register(() => user);
    }, [user]);
    return <input value={user} onChange={(e) => setUser(e.target.value)} />;
  };
}`,
        tests: [
          T('answers the initial user', "const g = makeRegistry(); render(makePresence(g)); assertEqual(g.who(), 'guest');"),
          T('answers the current user after a change', "const g = makeRegistry(); const r = render(makePresence(g)); await type(r, 'ada'); assertEqual(g.who(), 'ada');"),
          T('tracks a second change', "const g = makeRegistry(); const r = render(makePresence(g)); await type(r, 'ada'); await type(r, 'grace'); assertEqual(g.who(), 'grace');"),
          T('never more than one live registration', "const g = makeRegistry(); const r = render(makePresence(g)); await type(r, 'ada'); await type(r, 'grace'); assertEqual(g.active(), 1, 'live registrations');"),
          T('unmount deregisters', "const g = makeRegistry(); const r = render(makePresence(g)); await type(r, 'ada'); await r.unmount(); assertEqual(g.who(), 'nobody');"),
        ],
        hints: [
          H('Nudge', ["`who()` calls a function created during some render. Which render, and what was `user` then?"]),
          H('Approach', ["`[]` pins the registration to the mount closure. The callback reads `user`, so no updater can help — the effect must re-run when `user` changes: cleanup deregisters the old closure, the re-run registers a fresh one. The cleanup is already written."]),
          H('Solution', ["`[user]` re-runs the effect per change. Registrations never stack because each re-run is a cleanup-then-register pair — that ordering is concept 11's whole story."],
            `React.useEffect(() => {
  return registry.register(() => user);
}, [user]); // re-register when user changes`),
        ],
      },
      {
        key: 'r-stale.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: the frozen mount log', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "The `[]` effect below runs exactly once, right after the mount render, and stashes a closure in `captured` for later. Nothing ever runs that effect body again — watch what its stashed closure still says after the state moves on.",
        ]),
        version: 2,
        code: `const captured = [];
let bump;

function Watcher() {
  const [count, setCount] = React.useState(0);
  bump = setCount;
  React.useEffect(() => {
    console.log('mount effect, count =', count);
    captured.push(() => console.log('frozen count =', count));
  }, []);
  return <p>live count = {count}</p>;
}

const r = render(<Watcher />);
await r.act(() => bump(1));
await r.act(() => bump(2));
console.log(r.text());
captured[0]();`,
        expected: ['mount effect, count = 0', 'live count = 2', 'frozen count = 0'],
        tests: [],
        hints: [
          H('Nudge', ["The effect runs once, at mount, and never again. Whatever it closes over that render is what it prints when `captured[0]()` finally runs — no matter how many renders happen after."]),
          H('Approach', ["Mount logs the effect's own line, capturing `count = 0` in the pushed closure. Two direct `setCount` calls move the rendered `count` to 2 — each act reads the current output, not a stale closure. `captured[0]` still holds the mount closure, so it reports `0`."]),
          H('Solution', ["The live output moves normally; the closure the effect stashed once is frozen at whatever `count` was on the render that created it."],
            `mount effect, count = 0
live count = 2
frozen count = 0`),
        ],
      },
      {
        key: 'r-stale.v4', kind: 'predict', kindLabel: 'predict output', title: 'Predict: replace vs transform, frozen either way', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "Both `tickA` and `tickB` are created once, by a `[]` effect, and never replaced — both are stale closures. One of them still gets the right answer.",
        ]),
        version: 2,
        code: `let tickA, tickB;

function DualCounter() {
  const [a, setA] = React.useState(0);
  const [b, setB] = React.useState(0);
  React.useEffect(() => {
    tickA = () => setA(a + 1); // stale closure: a is 0 in here, forever
  }, []);
  React.useEffect(() => {
    tickB = () => setB((x) => x + 1); // updater: reads the live value at apply time
  }, []);
  return <p>a = {a}, b = {b}</p>;
}

const r = render(<DualCounter />);
console.log(r.text());
await r.act(() => tickA());
await r.act(() => tickA());
await r.act(() => tickA());
console.log(r.text());
await r.act(() => tickB());
await r.act(() => tickB());
await r.act(() => tickB());
console.log(r.text());`,
        expected: ['a = 0, b = 0', 'a = 1, b = 0', 'a = 1, b = 3'],
        tests: [],
        hints: [
          H('Nudge', ["`tickA` and `tickB` are both mount closures — same staleness. One of them reads `a` (or `b`) out of that closure to compute the next value; the other does not. Which?"]),
          H('Approach', ["Every `tickA()` call reads the same frozen `a = 0` and queues `0 + 1`: three replacements, all the same value, so `a` reaches 1 and sticks. Every `tickB()` call queues an updater; React applies it to whatever `b` currently is, so three calls really add three."]),
          H('Solution', ["The closure is stale either way — only the updater sidesteps reading from it."],
            `direct value updater, a = 1
functional updater, b = 3`),
        ],
      },
    ],
  },
  // ── 08 · Dependency arrays & Object.is ────────────────────────
  {
    id: 'r-deps', num: '08', track: 'react', title: 'Dependency arrays & Object.is',
    short: 'One Object.is per slot decides every re-run — primitives can win it, fresh objects never do.',
    meta: {
      prerequisites: ['r-stale'],
      objectives: [
        'Predict which effects re-fire from one Object.is per dep slot',
        'Explain why a fresh object literal can never win the comparison',
        'Choose deps that fire exactly when the data changes',
      ],
      difficulty: 'intermediate',
      runtime: 'worker-js',
      tags: ['react', 'useEffect', 'dependencies'],
    },
    lessonTitle: 'Deps are compared with Object.is',
    lessonBody: L([
      { model: "The entire re-run policy is `Object.is`, slot by slot, against last render's array. Primitives match by value; everything rebuilt in the body is new every time." },
      "After a render, React walks each effect's deps array and compares it slot by slot against the previous render's array, using `Object.is`. Any slot differs: cleanup, then re-run. All equal: skip. No array at all means re-run after every render, and `[]` means never again — that comparison is the entire re-run policy.",
      "So the whole question is what `Object.is` says about a value your component body just rebuilt. Call all four before revealing:",
      { code: `console.log("Object.is('pro', 'pro') ->", Object.is('pro', 'pro'));
console.log('Object.is(42, 42)       ->', Object.is(42, 42));
console.log('Object.is({id:1},{id:1})->', Object.is({ id: 1 }, { id: 1 }));
console.log('Object.is([1], [1])     ->', Object.is([1], [1]));`,
        expected: ["Object.is('pro', 'pro') -> true", 'Object.is(42, 42)       -> true', 'Object.is({id:1},{id:1})-> false', 'Object.is([1], [1])     -> false'] },
      "Identity, not deep equality. Primitives compare by value; objects, arrays, and functions compare by reference — and the component body rebuilds them every render, so `{ id }` never matches last render's `{ id }`. An inline object dep re-fires the effect on every render, including renders caused by state it never touches.",
      { pitfall: "The comparison fails in both directions", paras: [
        "A fresh-reference dep re-runs the effect forever — noisy, at least visible. A *missing* dep is the same comparison failing silently: the effect reads a value React is not watching, nothing re-runs when it changes, and the old closure serves stale reads — the previous lesson's bug, self-inflicted.",
      ] },
      { deepdive: "Where last render's array lives", paras: [
        "Each component instance keeps its hooks as a list on React's internal fiber, in call order — slot 1, slot 2, slot 3. An effect's slot stores the previous deps array, and the comparison walks stored against new, index by index. Nothing is keyed by name; position is the only identity a hook has.",
        "That storage model is the real content of the rules of hooks: a conditional hook call shifts every later hook into the wrong slot, and deps start being compared against a different hook's history. The lint rule about call order and the one about exhaustive deps are guarding the two halves of the same comparison.",
      ] },
      "The rule: depend on exactly what the effect reads, and make each dep primitive when you can — reach through for `user.id`, not `user`. A reference that must be a dep needs a stable identity (state, a memo), never a fresh literal.",
    ]),
    example: `console.log('primitives:', Object.is('pro', 'pro'), Object.is(42, 42));
console.log('fresh objects:', Object.is({ id: 1 }, { id: 1 }));
console.log('fresh arrays:', Object.is([1], [1]));
const user = { id: 1 };
console.log('same reference:', Object.is(user, user));
// React's actual check, one slot at a time:
function depsChanged(prev, next) {
  return next.some((d, i) => !Object.is(d, prev[i]));
}
console.log('[id, plan] after an unrelated render:', depsChanged([1, 'pro'], [1, 'pro']));
console.log('[{ id }] after an unrelated render:', depsChanged([{ id: 1 }], [{ id: 1 }]));`,
    intro: {
      key: 'r-deps.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the over-eager sync', fileLabel: 'profile-sync.js',
      paras: P([
        "`Profile` should push `id` and `plan` to the server when they change. It also syncs on every theme toggle: the dep is `user`, an object built fresh each render, and `Object.is` never matches two fresh objects — the effect fires every render.",
        "Fix the deps so the effect re-runs exactly when the synced fields change. Depend on the primitives the effect reads, not the wrapper around them. The tests also fail a sync on bare rerenders, so deleting the array entirely is not a fix.",
      ]),
      stub: MINI_SE + `

// Sync spy: records every sync call. Do not edit.
function makeApi() {
  const calls = [];
  return { sync: (id, plan) => calls.push(id + ':' + plan), calls: calls };
}

function makeProfile(api) {
  return function Profile() {
    const [id, setId] = useState('u1');
    const [plan, setPlan] = useState('free');
    const [theme, setTheme] = useState('light');
    const user = { id: id, plan: plan }; // rebuilt on every render
    useEffect(() => {
      api.sync(user.id, user.plan);
    }, [user]); // Object.is(fresh, fresh) is false -- fires every render
    return { theme: theme, setId: setId, setPlan: setPlan, setTheme: setTheme };
  };
}`,
      solution: MINI_SE + `

// Sync spy: records every sync call. Do not edit.
function makeApi() {
  const calls = [];
  return { sync: (id, plan) => calls.push(id + ':' + plan), calls: calls };
}

function makeProfile(api) {
  return function Profile() {
    const [id, setId] = useState('u1');
    const [plan, setPlan] = useState('free');
    const [theme, setTheme] = useState('light');
    const user = { id: id, plan: plan }; // rebuilt on every render
    useEffect(() => {
      api.sync(user.id, user.plan);
    }, [user.id, user.plan]); // primitives: unchanged values match
    return { theme: theme, setId: setId, setPlan: setPlan, setTheme: setTheme };
  };
}`,
      tests: [
        T('syncs once on mount', "const api = makeApi(); render(makeProfile(api)); assertDeepEqual(api.calls, ['u1:free']);"),
        T('theme toggles do not re-sync', "const api = makeApi(); const r = render(makeProfile(api)); r.act(() => r.output().setTheme('dark')); r.act(() => r.output().setTheme('light')); assertEqual(api.calls.length, 1, 'sync calls');"),
        T('changing the plan syncs the new pair', "const api = makeApi(); const r = render(makeProfile(api)); r.act(() => r.output().setPlan('pro')); assertDeepEqual(api.calls, ['u1:free', 'u1:pro']);"),
        T('changing the id syncs the new pair', "const api = makeApi(); const r = render(makeProfile(api)); r.act(() => r.output().setId('u2')); assertDeepEqual(api.calls, ['u1:free', 'u2:free']);"),
        T('a bare rerender does not sync', "const api = makeApi(); const r = render(makeProfile(api)); r.rerender(); r.rerender(); assertEqual(api.calls.length, 1, 'sync calls');"),
      ],
      hints: [
        H('Nudge', ["Two consecutive renders both compute `user = { id: 'u1', plan: 'free' }`. What does `Object.is(prev, next)` return, and why?"]),
        H('Approach', ["Deps are compared one slot at a time with `Object.is`. A rebuilt object loses every time; the strings inside it match whenever they are unchanged. List what the effect reads: `user.id` and `user.plan`."]),
        H('Solution', ["Two primitive slots: the comparison now fails only when a synced field really changed. `[]` would silence the re-syncs the tests demand; no array at all fires per render — both are caught."],
          `useEffect(() => {
  api.sync(user.id, user.plan);
}, [user.id, user.plan]); // primitives: unchanged values match`),
      ],
    },
    variants: [
      {
        key: 'r-deps.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: which effects re-fire', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "Two `Object.is` probes run first. Then `Panel` mounts and two state changes re-render it; each effect re-runs only if a dep slot fails `Object.is` against the previous render.",
        ]),
        code: MINI_SE + `

console.log('strings:', Object.is('dark', 'dark'));
console.log('objects:', Object.is({ pad: 4 }, { pad: 4 }));

function Panel() {
  const [n, setN] = useState(0);
  const style = { pad: 4 };
  useEffect(() => { console.log('style effect, n =', n); }, [style]);
  useEffect(() => { console.log('theme effect'); }, ['dark']);
  return { n: n, setN: setN };
}

const r = render(Panel);
r.act(() => r.output().setN(1));
r.act(() => r.output().setN(2));
console.log('final n =', r.output().n);`,
        expected: ['strings: true', 'objects: false', 'style effect, n = 0', 'theme effect', 'style effect, n = 1', 'style effect, n = 2', 'final n = 2'],
        tests: [],
        hints: [
          H('Nudge', ["`style` is rebuilt on every render; the string `'dark'` is written out fresh every render too. Which of those two comparisons can ever succeed?"]),
          H('Approach', ["Mount runs both effects, in hook order. Each `setN` re-render rebuilds `style`, so `[style]` fails `Object.is` and re-fires, logging the current `n`. The string always matches itself, so `['dark']` never fires again."]),
          H('Solution', ["The object dep pays on every render; the primitive dep pays once."],
            `strings: true
objects: false
style effect, n = 0
theme effect
style effect, n = 1
style effect, n = 2
final n = 2`),
        ],
      },
      {
        key: 'r-deps.v2', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: two deps arrays', fileLabel: 'settings.js',
        paras: P([
          "`Settings` saves `digest` and `volume` when either changes, and writes one audit line on mount. Both deps arguments are blanked to `null` — no array at all — so both effects re-fire on every render, and the open/close toggle spams the API.",
          "Fill blank (1) with deps meaning exactly when the saved fields change and blank (2) with deps meaning once, on mount. Touch nothing else.",
        ]),
        stub: MINI_SE + `

// Save spy. Do not edit.
function makeApi() {
  const saved = []; let audits = 0;
  return {
    save: (digest, volume) => saved.push(digest + ':' + volume),
    audit: () => { audits += 1; },
    saved: saved,
    audits: () => audits,
  };
}

function makeSettings(api) {
  return function Settings() {
    const [digest, setDigest] = useState('off');
    const [volume, setVolume] = useState(2);
    const [open, setOpen] = useState(false);
    useEffect(() => {
      api.save(digest, volume);
    }, null /* (1) re-save exactly when digest or volume change */);
    useEffect(() => {
      api.audit();
    }, null /* (2) once, on mount */);
    return { open: open, setDigest: setDigest, setVolume: setVolume, setOpen: setOpen };
  };
}`,
        solution: MINI_SE + `

// Save spy. Do not edit.
function makeApi() {
  const saved = []; let audits = 0;
  return {
    save: (digest, volume) => saved.push(digest + ':' + volume),
    audit: () => { audits += 1; },
    saved: saved,
    audits: () => audits,
  };
}

function makeSettings(api) {
  return function Settings() {
    const [digest, setDigest] = useState('off');
    const [volume, setVolume] = useState(2);
    const [open, setOpen] = useState(false);
    useEffect(() => {
      api.save(digest, volume);
    }, [digest, volume]);
    useEffect(() => {
      api.audit();
    }, []);
    return { open: open, setDigest: setDigest, setVolume: setVolume, setOpen: setOpen };
  };
}`,
        tests: [
          T('saves and audits once on mount', "const api = makeApi(); render(makeSettings(api)); assertDeepEqual(api.saved, ['off:2']); assertEqual(api.audits(), 1, 'audit calls');"),
          T('toggling the panel does not save again', "const api = makeApi(); const r = render(makeSettings(api)); r.act(() => r.output().setOpen(true)); r.act(() => r.output().setOpen(false)); assertEqual(api.saved.length, 1, 'save calls');"),
          T('changing digest saves the new pair', "const api = makeApi(); const r = render(makeSettings(api)); r.act(() => r.output().setDigest('daily')); assertDeepEqual(api.saved, ['off:2', 'daily:2']);"),
          T('changing volume saves the new pair', "const api = makeApi(); const r = render(makeSettings(api)); r.act(() => r.output().setVolume(5)); assertDeepEqual(api.saved, ['off:2', 'off:5']);"),
          T('the audit never repeats', "const api = makeApi(); const r = render(makeSettings(api)); r.act(() => r.output().setDigest('daily')); r.act(() => r.output().setOpen(true)); assertEqual(api.audits(), 1, 'audit calls');"),
        ],
        hints: [
          H('Nudge', ["Read each effect body: what does it read? A deps array answers exactly that question. `null` here means no array at all — every render."]),
          H('Approach', ["(1) reads `digest` and `volume`, so list both — either alone goes stale when the other changes. (2) reads nothing that changes: the empty array pins it to mount."]),
          H('Solution', ["Deps mirror reads: `[digest, volume]` for the save, `[]` for the one-shot audit."],
            `useEffect(() => {
  api.save(digest, volume);
}, [digest, volume]);
useEffect(() => {
  api.audit();
}, []);`),
        ],
      },
      {
        key: 'r-deps.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: contents never matter, only identity', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "`config` is a fresh object literal, rebuilt inside the component on every render — but its contents never change. `stash` is the mirror image: it is declared once, outside the component, and between renders this script writes into its field in place. That means the dep slot holds the same object every time, even after the contents change. `Object.is` only ever compares the dep slot itself, never what is stored inside it.",
        ]),
        code: MINI_SE + `

const stash = { id: 1 };

function Widget() {
  const [n, setN] = useState(0);
  const config = { id: 1 }; // fresh object, same contents, every render
  useEffect(() => { console.log('fresh literal effect, n =', n); }, [config]);
  useEffect(() => { console.log('mutated-in-place effect, n =', n); }, [stash]);
  return { n: n, setN: setN };
}

const r = render(Widget);
stash.id = 2;
r.act(() => r.output().setN(1));
stash.id = 3;
r.act(() => r.output().setN(2));
console.log('final stash id =', stash.id);`,
        expected: ['fresh literal effect, n = 0', 'mutated-in-place effect, n = 0', 'fresh literal effect, n = 1', 'fresh literal effect, n = 2', 'final stash id = 3'],
        tests: [],
        hints: [
          H('Nudge', ["`config` is a new object every render, even though `{ id: 1 }` never stops equaling `{ id: 1 }` in the everyday sense. `stash` is the exact same object every render, even after its field is overwritten. Which one can `Object.is(prev, next)` ever call a match?"]),
          H('Approach', ["Mount runs both effects, hook order. Every later render rebuilds `config` from scratch, so `[config]` fails `Object.is` and re-fires — its contents were never the point. `stash` is one object the whole script through; mutating `stash.id` changes what is inside it but not which object it is, so `[stash]` keeps matching and never re-fires again."]),
          H('Solution', ["The fresh literal re-fires on every render despite unchanged contents; the stable reference stays silent despite two real content changes — deps compare identity, never contents."],
            `fresh literal effect, n = 0
mutated-in-place effect, n = 0
fresh literal effect, n = 1
fresh literal effect, n = 2
final stash id = 3`),
        ],
      },
    ],
  },
  // ── 09 · State updates are queued ─────────────────────────────
  {
    id: 'r-batch', num: '09', track: 'react', title: 'State updates are queued',
    short: 'Three setCount(count + 1) calls, one render, +1 — values replace, updaters transform.',
    meta: {
      prerequisites: [],
      objectives: [
        'Explain why three setCount(count + 1) calls advance one step',
        'Say when React folds a queue of updates into one render',
        'Use updater functions when the next state depends on the last',
      ],
      difficulty: 'foundational',
      runtime: 'worker-js',
      tags: ['react', 'useState', 'batching'],
    },
    lessonTitle: 'setState queues; updaters compose',
    lessonBody: L([
      { model: "A set call queues; the queue folds at the next render. Plain values replace, updater functions transform — and nothing exists to read until the fold runs." },
      "`setCount(x)` assigns nothing. It queues an update and requests a render; until that render commits, `count` in your handler keeps this render's value. And React batches: every update queued during one event is paid for with a single re-render.",
      "At render time the queue folds in order — and the fold is small enough to hold in one hand. Predict all three, then reveal (verified against real React: 1, 3, and 6 are what `useState` produces):",
      { code: `// the queue's fold, extracted: values replace, updaters transform
function fold(queue, base) {
  return queue.reduce((acc, u) => (typeof u === 'function' ? u(acc) : u), base);
}
// three setCount(count + 1) calls -- each read the same stale count = 0
console.log('three plain sets  ->', fold([1, 1, 1], 0));
console.log('three updaters    ->', fold([(c) => c + 1, (c) => c + 1, (c) => c + 1], 0));
console.log('value then updater->', fold([5, (c) => c + 1], 0));`,
        expected: ['three plain sets  -> 1', 'three updaters    -> 3', 'value then updater-> 6'] },
      "A plain value wipes everything before it; an updater receives the previous queue result and builds on it. That is the entire rule — and it is why reading state right after a `set` call still shows the old value: the fold has not run yet.",
      { pitfall: "Updaters run twice in development", paras: [
        "An updater must be a pure transform: previous state in, next state out. Strict Mode deliberately runs each one twice in development to surface impurity — an updater that also mutates its argument, bumps an outside counter, or fires a request does that work double. If two runs with the same input would misbehave, the code belongs in a handler or an effect, not in the fold.",
      ] },
      { deepdive: "Where a batch begins and ends", paras: [
        "React 18 batches by scheduling window, not by event type: every update queued in one synchronous run — event handler, timeout callback, promise reaction — folds into one render. An `await` splits the window: the code after it resumes in a new microtask, so updates on either side are two batches and two renders.",
        "`flushSync` is the deliberate hole: it forces the queued fold to run before the next line, at the cost of a synchronous render per call. It exists for imperative seams like reading layout right after an update — using it to 'fix' reading state after a set call is paying a render to keep the wrong mental model.",
      ] },
      "Decide per call: next state computed from previous state — updater, always. Genuinely independent value — a plain set is fine. Either way, never read the result synchronously; it does not exist until the next render.",
    ]),
    example: `function fold(queue, state) {
  queue.forEach((u) => {
    state = typeof u === 'function' ? u(state) : u;
    console.log('after update:', state);
  });
  return state;
}
const count = 0; // what the event handler's closure sees
console.log('-- three values, all computed from count = 0 --');
fold([count + 1, count + 1, count + 1], 0);
console.log('-- three updaters --');
fold([(c) => c + 1, (c) => c + 1, (c) => c + 1], 0);
console.log('-- replace, then transform --');
fold([5, (c) => c + 1], 0);`,
    intro: {
      key: 'r-batch.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the add-three button', fileLabel: 'stepper.js',
      paras: P([
        "`Stepper` sells by the crate: `addThree` calls `setQty(qty + 1)` three times and moves the count by one. All three calls read this render's `qty`, so the queue holds the same replacement value three times.",
        "Rewrite the updates as updaters so each builds on the last. The tests mix `addThree` and `addOne` inside one event — every update that derives from previous state must compose — and one event must still cost exactly one render.",
      ]),
      stub: MINI_S + `

function makeStepper(stats) {
  return function Stepper() {
    stats.renders += 1;
    const [qty, setQty] = useState(0);
    const addOne = () => setQty(qty + 1);
    const addThree = () => {
      setQty(qty + 1); // all three read the same qty --
      setQty(qty + 1); // the queue holds [1, 1, 1],
      setQty(qty + 1); // and the fold ends at 1
    };
    return { qty: qty, addOne: addOne, addThree: addThree };
  };
}`,
      solution: MINI_S + `

function makeStepper(stats) {
  return function Stepper() {
    stats.renders += 1;
    const [qty, setQty] = useState(0);
    const addOne = () => setQty((q) => q + 1);
    const addThree = () => {
      setQty((q) => q + 1); // each updater transforms
      setQty((q) => q + 1); // the previous queue result:
      setQty((q) => q + 1); // 1, 2, 3
    };
    return { qty: qty, addOne: addOne, addThree: addThree };
  };
}`,
      tests: [
        T('addOne increments', "const s = { renders: 0 }; const r = render(makeStepper(s)); r.act(() => r.output().addOne()); assertEqual(r.output().qty, 1);"),
        T('addThree adds three', "const s = { renders: 0 }; const r = render(makeStepper(s)); r.act(() => r.output().addThree()); assertEqual(r.output().qty, 3);"),
        T('two addThree in one event add six', "const s = { renders: 0 }; const r = render(makeStepper(s)); r.act(() => { r.output().addThree(); r.output().addThree(); }); assertEqual(r.output().qty, 6);"),
        T('addThree then addOne in one event add four', "const s = { renders: 0 }; const r = render(makeStepper(s)); r.act(() => { r.output().addThree(); r.output().addOne(); }); assertEqual(r.output().qty, 4);"),
        T('one event costs one render', "const s = { renders: 0 }; const r = render(makeStepper(s)); const before = s.renders; r.act(() => r.output().addThree()); assertEqual(s.renders - before, 1, 'renders for the event');"),
      ],
      hints: [
        H('Nudge', ["Log `qty` before each `setQty` inside `addThree`. Three logs — what value, every time?"]),
        H('Approach', ["Queued values replace; queued updaters transform. `setQty((q) => q + 1)` is applied to the previous queue result, not to this render's `qty`. Both handlers derive from previous state, so both get updaters — the mixed-event test insists."]),
        H('Solution', ["`setQty(qty + 3)` once would pass the first test and fail the mixed events: it replaces, wiping whatever `addOne` queued before it. Updaters compose no matter what shares the queue."],
          `const addOne = () => setQty((q) => q + 1);
const addThree = () => {
  setQty((q) => q + 1);
  setQty((q) => q + 1);
  setQty((q) => q + 1);
};`),
      ],
    },
    variants: [
      {
        key: 'r-batch.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: the update queue', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "The harness mounts `Counter`, and `act` batches whatever its callback queues, then flushes one re-render — the component logs every time it runs.",
        ]),
        code: MINI_S + `

function Counter() {
  const [n, set] = useState(0);
  console.log('render, n =', n);
  return { n: n, set: set };
}

const r = render(Counter);
r.act(() => {
  const o = r.output();
  o.set(o.n + 1); o.set(o.n + 1); o.set(o.n + 1);
  console.log('inside the event, n is still', r.output().n);
});
console.log('after:', r.output().n);
r.act(() => {
  const o = r.output();
  o.set((x) => x + 1);
  o.set((x) => x + 1);
});
console.log('after updaters:', r.output().n);
r.act(() => {
  const o = r.output();
  o.set(10);
  o.set((x) => x + 1);
});
console.log('replace then transform:', r.output().n);`,
        expected: ['render, n = 0', 'inside the event, n is still 0', 'render, n = 1', 'after: 1', 'render, n = 3', 'after updaters: 3', 'render, n = 11', 'replace then transform: 11'],
        tests: [],
        hints: [
          H('Nudge', ["Count the `render, n =` lines: one per flush, not one per `set`. And what does `r.output().n` hold while you are still inside the event?"]),
          H('Approach', ["Event one queues `1, 1, 1` — three replacements, all computed from `n = 0` — and one render folds them to 1. Event two queues two transforms: 3. Event three queues a replacement, then a transform: 10, then 11."]),
          H('Solution', ["Three events, three renders — never one per `set`. Values replace, updaters transform, and reads inside the event stay stale."],
            `render, n = 0
inside the event, n is still 0
render, n = 1
after: 1
render, n = 3
after updaters: 3
render, n = 11
replace then transform: 11`),
        ],
      },
      {
        key: 'r-batch.v2', kind: 'write', kindLabel: 'implement', title: 'Write: a tally that composes', fileLabel: 'tally.js',
        paras: P([
          "Implement the component returned by `makeTally(stats)`: state `count` starting at 0, returned as `{ count, add }` where `add(n)` adds `n`. Keep the `stats.renders` bump at the top of the body — the tests meter renders per event.",
          "The contract with teeth: several `add` calls inside one event must all land — `add(2); add(3)` ends at 5 — and one event pays exactly one render. Queue transforms, not replacements.",
        ]),
        stub: MINI_S + `

function makeTally(stats) {
  return function Tally() {
    stats.renders += 1;
    // state: a count starting at 0.
    // add(n) must queue an update that composes with the other
    // updates queued in the same event.
    return { count: 0, add: (n) => {} };
  };
}`,
        solution: MINI_S + `

function makeTally(stats) {
  return function Tally() {
    stats.renders += 1;
    const [count, setCount] = useState(0);
    return {
      count: count,
      add: (n) => setCount((c) => c + n),
    };
  };
}`,
        tests: [
          T('add(1) lands', "const s = { renders: 0 }; const r = render(makeTally(s)); r.act(() => r.output().add(1)); assertEqual(r.output().count, 1);"),
          T('add(5) adds five', "const s = { renders: 0 }; const r = render(makeTally(s)); r.act(() => r.output().add(5)); assertEqual(r.output().count, 5);"),
          T('add(2) then add(3) in one event reach 5', "const s = { renders: 0 }; const r = render(makeTally(s)); r.act(() => { r.output().add(2); r.output().add(3); }); assertEqual(r.output().count, 5);"),
          T('three add(1) in one event reach 3', "const s = { renders: 0 }; const r = render(makeTally(s)); r.act(() => { const o = r.output(); o.add(1); o.add(1); o.add(1); }); assertEqual(r.output().count, 3);"),
          T('separate events accumulate', "const s = { renders: 0 }; const r = render(makeTally(s)); r.act(() => r.output().add(2)); r.act(() => r.output().add(3)); assertEqual(r.output().count, 5);"),
          T('one event costs one render', "const s = { renders: 0 }; const r = render(makeTally(s)); const before = s.renders; r.act(() => { r.output().add(2); r.output().add(3); }); assertEqual(s.renders - before, 1, 'renders for the event');"),
        ],
        hints: [
          H('Nudge', ["If two `add` calls run in the same event, the second cannot read the first's result out of `count` — the fold has not happened yet. Where does the running value live?"]),
          H('Approach', ["`useState(0)` for the count. In `add`, queue a transform: `setCount((c) => c + n)` — `c` is the previous queue result, `n` rides in on the argument."]),
          H('Solution', ["`setCount(count + n)` passes the single-call tests and folds multi-call events to the last replacement — the composing tests exist to kill exactly that."],
            `function makeTally(stats) {
  return function Tally() {
    stats.renders += 1;
    const [count, setCount] = useState(0);
    return {
      count: count,
      add: (n) => setCount((c) => c + n),
    };
  };
}`),
        ],
      },
      {
        key: 'r-batch.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: one event, two update styles', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "One event queues six updates across two pieces of state — three plain values for `a`, three updaters for `b` — and `act` folds all of it into a single render.",
        ]),
        code: MINI_S + `

function Panel() {
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  console.log('render, a =', a, 'b =', b);
  const bump = () => {
    setA(a + 1); setA(a + 1); setA(a + 1);
    setB((x) => x + 1); setB((x) => x + 1); setB((x) => x + 1);
  };
  return { a: a, b: b, bump: bump };
}

const r = render(Panel);
r.act(() => r.output().bump());
console.log('after one event, a =', r.output().a, 'b =', r.output().b);`,
        expected: ['render, a = 0 b = 0', 'render, a = 1 b = 3', 'after one event, a = 1 b = 3'],
        tests: [],
        hints: [
          H('Nudge', ["All three `setA` calls read the same `a` from this render's closure. All three `setB` calls are updaters. Fold each queue by itself before combining."]),
          H('Approach', ["Six queued updates, one render: `setA` queues `[1, 1, 1]` — three replacements computed from the same stale `a = 0` — folding to 1. `setB` queues three transforms on top of 0, folding to 3."]),
          H('Solution', ["Three direct calls collapse to the value they all compute once; three updaters compose into three real steps — in the same single render."],
            `render, a = 0 b = 0
render, a = 1 b = 3
after one event, a = 1 b = 3`),
        ],
      },
      {
        key: 'r-batch.v4', kind: 'predict', kindLabel: 'predict output', title: 'Predict: a handler render vs a queued timeout', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "This mini React only re-renders inside `act`'s callback or on an explicit `rerender()` call — nothing else pumps it. Track which `setN` call sits inside one of those, and which is just sitting in the queue, waiting.",
          "Real React 18 does not share that limitation: automatic batching flushes the timeout's queued update on its own, no explicit `rerender()` needed. Waiting on `rerender()` here is a harness artifact — this mini React has no scheduler of its own to do that flush for you.",
        ]),
        code: MINI_S + `

const stats = { renders: 0 };
function Timer() {
  stats.renders += 1;
  const [n, setN] = useState(0);
  return { n: n, setN: setN };
}

const r = render(Timer);
r.act(() => { r.output().setN(r.output().n + 1); }); // inside the handler: act flushes it
console.log('renders after the handler event:', stats.renders);

setTimeout(() => { r.output().setN(r.output().n + 1); }, 2); // queued from outside any handler
await new Promise((res) => setTimeout(res, 15));
console.log('renders right after the timeout fires:', stats.renders);
r.rerender();
console.log('renders after the next rerender:', stats.renders);`,
        expected: ['renders after the handler event: 2', 'renders right after the timeout fires: 2', 'renders after the next rerender: 3'],
        tests: [],
        hints: [
          H('Nudge', ["`act` flushes as soon as its callback returns. The `setTimeout` callback runs on its own, much later, with nobody's `act` wrapped around it — so what flushes that update?"]),
          H('Approach', ["Mount is render 1. `act`'s callback queues one update and `act` flushes it before returning: render 2. The timeout callback queues another update, but nothing calls `act` or `rerender` for it — the count holds at 2 until the explicit `r.rerender()` finally flushes it: render 3."]),
          H('Solution', ["A handler-scoped update renders itself; a queued update from anywhere else waits for someone to ask for a render — in this harness. Real React 18 would flush that timeout's update on its own via automatic batching; needing `rerender()` here only reflects the mini-React's missing scheduler."],
            `renders after the handler event: 2
renders right after the timeout fires: 2
renders after the next rerender: 3`),
        ],
      },
    ],
  },
  // ── 10 · useRef vs useState ───────────────────────────────────
  {
    id: 'r-ref', num: '10', track: 'react', title: 'useRef vs useState',
    short: 'State re-renders, refs persist in silence, locals reset — pick the box by who reads it.',
    meta: {
      prerequisites: [],
      objectives: [
        'Pick between state, a ref, and a local by who reads the value',
        'Explain why writing a ref never re-renders',
        'Explain why a plain local resets on every render',
      ],
      difficulty: 'foundational',
      runtime: 'worker-js',
      tags: ['react', 'useRef', 'useState'],
    },
    lessonTitle: 'Three kinds of box',
    lessonBody: L([
      { model: "Two questions sort every value: does it survive the next render, and does writing to it cause a render? Local: no/no. State: yes/yes. Ref: yes/no — and that second no is the trap." },
      "A component has three places to keep a value. A plain local survives nothing — the body re-runs and rebuilds it. State survives and re-renders: the setter queues a render, and the next call of the body sees the new value. A ref survives and stays silent: `ref.current = x` takes effect immediately, and React is not told:",
      { code: `const renders = useRef(0);   // same { current } object, every render
renders.current += 1;        // immediate -- and invisible to React

const [count, setCount] = useState(0);
setCount(count + 1);         // queued -- and causes the next render` },
      "`useRef(init)` returns the same `{ current }` object on every render — identity is the point, and `init` only counts the first time. Because mutation is invisible, a ref that feeds the output produces a lying UI:",
      { pitfall: "A ref in the render output is a lying UI", paras: [
        "`<span>{votes.current}</span>` moves the number without moving the render — the screen shows a stale value and catches up only when something unrelated re-renders. No warning fires; the mutation is legal, just unseen. Anything the component *renders* must live in state.",
      ] },
      { deepdive: "When a DOM ref actually fills in", paras: [
        "The other job of `useRef` is holding a DOM node, and the filling is scheduled, not magic: React assigns `ref.current` during commit, after the DOM exists — during render it is still `null`, which is exactly why measurement code belongs in an effect. Effects run after commit; render runs before the node is real.",
        "On unmount, or when the ref moves to a different element, React writes `null` back before detaching the old node. A callback ref makes both moments explicit — called with the node on attach, with `null` on detach; the object form is just that pair of calls writing into `{ current }` for you.",
      ] },
      "So choose by reader. Rendered by the component: state, no exceptions. Read only by effects, callbacks, or bookkeeping — previous values, timer ids, has-this-run flags: a ref. Recomputed fresh from other values each render: a plain local; it never needed to survive.",
    ]),
    example: `// The three boxes, outside React: a local, a ref, and state.
const ref = { current: 0 };
let state = 0;
function renderComponent() {
  let local = 0;
  local += 1; ref.current += 1;
  console.log('local =', local, '| ref.current =', ref.current, '| state =', state);
}
renderComponent();
renderComponent(); // the ref remembered; the local started over
ref.current = 99; // silent: no render happens
console.log('mutated the ref; nothing re-rendered');
state = 7; // in React only setState may do this -- and it re-renders:
renderComponent();`,
    intro: {
      key: 'r-ref.intro', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the silent click counter', fileLabel: 'clicks.js',
      paras: P([
        "`Clicks` counts clicks and renders the count. The number genuinely moves — log `count.current` and watch — but the label is stuck at `clicks: 0` through every test.",
        "The arithmetic is fine. Ask which box the count lives in, and what that box refuses to do. Fix the storage; keep the `{ label, click }` shape.",
      ]),
      stub: MINI_SR + `

function Clicks() {
  const count = useRef(0);
  const click = () => { count.current += 1; };
  return { label: 'clicks: ' + count.current, click: click };
}`,
      solution: MINI_SR + `

function Clicks() {
  const [count, setCount] = useState(0);
  const click = () => setCount((c) => c + 1);
  return { label: 'clicks: ' + count, click: click };
}`,
      tests: [
        T('starts at zero', "const r = render(Clicks); assertEqual(r.output().label, 'clicks: 0');"),
        T('one click shows one', "const r = render(Clicks); r.act(() => r.output().click()); assertEqual(r.output().label, 'clicks: 1');"),
        T('clicks accumulate', "const r = render(Clicks); r.act(() => r.output().click()); r.act(() => r.output().click()); r.act(() => r.output().click()); assertEqual(r.output().label, 'clicks: 3');"),
        T('two instances count separately', "const a = render(Clicks); const b = render(Clicks); a.act(() => a.output().click()); assertEqual(a.output().label, 'clicks: 1', 'clicked instance'); assertEqual(b.output().label, 'clicks: 0', 'untouched instance');"),
      ],
      hints: [
        H('Nudge', ["Add `console.log(count.current)` inside `click`. It prints 1, 2, 3 — so what never happens after those writes?"]),
        H('Approach', ["A ref is the silent box: writing `current` schedules nothing, so the body never re-runs and the label is never rebuilt. Rendered values live in state — swap the ref for `useState` and go through the setter."]),
        H('Solution', ["State makes the write loud: the setter queues a render, the body re-runs, the label rebuilds from the new value."],
          `function Clicks() {
  const [count, setCount] = useState(0);
  const click = () => setCount((c) => c + 1);
  return { label: 'clicks: ' + count, click: click };
}`),
      ],
    },
    variants: [
      {
        key: 'r-ref.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: three boxes, one component', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "`useRef` hands back the same `{ current }` box every render; `rerender()` re-runs the body with nothing changed. Watch which numbers survive, and which writes cause a render at all.",
        ]),
        code: MINI_SR + `

function Widget() {
  const renders = useRef(0);
  renders.current += 1;
  let local = 0;
  local += 1;
  const [v, setV] = useState('a');
  console.log('render ' + renders.current + ': local =', local, 'v =', v);
  return { setV: setV, bumpRef: () => { renders.current += 100; } };
}

const r = render(Widget);
r.act(() => r.output().bumpRef());
console.log('after bumpRef: nothing re-rendered');
r.act(() => r.output().setV('b'));
r.rerender();`,
        expected: ['render 1: local = 1 v = a', 'after bumpRef: nothing re-rendered', 'render 102: local = 1 v = b', 'render 103: local = 1 v = b'],
        tests: [],
        hints: [
          H('Nudge', ["Three boxes: `renders` (a ref), `local`, and `v` (state). Which write in the script is the only one that does not cause a render?"]),
          H('Approach', ["`bumpRef` writes the ref: silent, no render line — but the `+100` is not lost. `setV` renders: the ref shows 1 + 100 + 1 = 102 and the local rebuilds to 1. `rerender()` runs the body once more: 103."]),
          H('Solution', ["The ref accumulates across renders (1, 102, 103), and mutating it never triggers a render on its own; the local is 1 every single time; only `setV` and `rerender()` run the body."],
            `render 1: local = 1 v = a
after bumpRef: nothing re-rendered
render 102: local = 1 v = b
render 103: local = 1 v = b`),
        ],
      },
      {
        key: 'r-ref.v2', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the amnesiac tracker', fileLabel: 'tracker.js',
        paras: P([
          "`Tracker` should show the value and the one before it: set `1` from `0` and the label reads `n=1 prev=0`. It always reads `prev=null` — the previous value is kept in a plain local, and locals are rebuilt from scratch on every render.",
          "The effect already runs at the right moments: after the commit, only when `n` changed. Give it a box that survives renders without causing one. State is the wrong box here — recording in state pays an extra render that overwrites the very value being shown, and the render meter will catch it.",
        ]),
        stub: MINI_SER + `

function makeTracker(stats) {
  return function Tracker() {
    stats.renders += 1;
    const [n, setN] = useState(0);
    let prev = null; // rebuilt as null on every render
    useEffect(() => {
      prev = n; // records into a box that dies with this render
    }, [n]);
    return { label: 'n=' + n + ' prev=' + prev, set: setN };
  };
}`,
        solution: MINI_SER + `

function makeTracker(stats) {
  return function Tracker() {
    stats.renders += 1;
    const [n, setN] = useState(0);
    const prev = useRef(null); // survives renders, never causes one
    useEffect(() => {
      prev.current = n; // records after the render committed
    }, [n]);
    return { label: 'n=' + n + ' prev=' + prev.current, set: setN };
  };
}`,
        tests: [
          T('first render has no previous', "const s = { renders: 0 }; const r = render(makeTracker(s)); assertEqual(r.output().label, 'n=0 prev=null');"),
          T('one change shows the old value', "const s = { renders: 0 }; const r = render(makeTracker(s)); r.act(() => r.output().set(1)); assertEqual(r.output().label, 'n=1 prev=0');"),
          T('tracks across changes', "const s = { renders: 0 }; const r = render(makeTracker(s)); r.act(() => r.output().set(1)); r.act(() => r.output().set(5)); assertEqual(r.output().label, 'n=5 prev=1');"),
          T('recording costs no extra renders', "const s = { renders: 0 }; const r = render(makeTracker(s)); r.act(() => r.output().set(1)); assertEqual(s.renders, 2, 'mount plus one change');"),
        ],
        hints: [
          H('Nudge', ["How many times does `let prev = null` execute? Once per what?"]),
          H('Approach', ["`useRef(null)` is the box that survives without re-rendering: write `prev.current` in the effect, read `prev.current` in the label. The label shows the old value because the render reads the ref before the effect overwrites it."]),
          H('Solution', ["Storing `prev` in state 'works' too — and the meter reads 3 renders, because the effect's set pays for an extra pass that immediately overwrites the displayed value with the current one."],
            `function makeTracker(stats) {
  return function Tracker() {
    stats.renders += 1;
    const [n, setN] = useState(0);
    const prev = useRef(null); // survives renders, never causes one
    useEffect(() => {
      prev.current = n; // records after the render committed
    }, [n]);
    return { label: 'n=' + n + ' prev=' + prev.current, set: setN };
  };
}`),
        ],
      },
      {
        key: 'r-ref.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: a poke and a bump', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "`Panel` logs its own render every time its body runs. `poke` mutates the ref directly; `bump` goes through `setState`. Watch which one adds a new render line.",
        ]),
        code: MINI_SR + `

function Panel() {
  const [state, setState] = useState(0);
  const ref = useRef(0);
  console.log('render: ref =', ref.current, 'state =', state);
  return {
    ref: ref,
    state: state,
    poke: () => { ref.current += 1; },
    bump: () => setState((s) => s + 1),
  };
}

const r = render(Panel);
r.output().poke();
r.output().poke();
console.log('after two pokes:', 'ref =', r.output().ref.current, 'state =', r.output().state);
r.act(() => r.output().bump());
console.log('after one bump:', 'ref =', r.output().ref.current, 'state =', r.output().state);`,
        expected: ['render: ref = 0 state = 0', 'after two pokes: ref = 2 state = 0', 'render: ref = 2 state = 1', 'after one bump: ref = 2 state = 1'],
        tests: [],
        hints: [
          H('Nudge', ["Count the `render:` lines — one per body run, not one per write. `poke` writes `ref.current` twice. Does either write get one?"]),
          H('Approach', ["`ref` is the same object every render, so reading `r.output().ref.current` after a poke sees the mutation immediately — no render required. But nothing about that write is loud: no new `render:` line. `bump` goes through `setState`, which does schedule one, and the body re-runs and re-logs."]),
          H('Solution', ["Two pokes move the ref with zero renders; one bump moves the state with exactly one."],
            `render: ref = 0 state = 0
after two pokes: ref = 2 state = 0
render: ref = 2 state = 1
after one bump: ref = 2 state = 1`),
        ],
      },
    ],
  },
  // ── 11 · Effect cleanup ordering ──────────────────────────────
  {
    id: 'r-cleanup', num: '11', track: 'react', title: 'Effect cleanup ordering',
    short: 'Cleanup N runs before effect N+1, and at unmount — return the release or leak.',
    meta: {
      prerequisites: ['r-deps'],
      objectives: [
        'Order setups and cleanups across re-renders and unmount',
        'Explain why cleanup N runs before effect N+1',
        'Return the release from the effect that acquired the resource',
      ],
      difficulty: 'intermediate',
      runtime: 'worker-js',
      tags: ['react', 'useEffect', 'cleanup'],
    },
    lessonTitle: 'Cleanup pairs with its own render',
    lessonBody: L([
      { model: "The cleanup is born in the same render as its setup — same closure, same values — so it releases exactly what that run acquired, right before the next run or at unmount." },
      "Whatever an effect returns becomes its cleanup, and React calls it at exactly two moments: right before that effect re-runs, and at unmount. The pairing is per render, and it is pure closure mechanics — the release remembers what its own setup acquired:",
      { code: `function setup(room) {
  console.log('subscribe', room);
  return () => console.log('unsubscribe', room); // closes over THIS room
}
let cleanup = setup('lobby');   // effect run, render N
cleanup();                      // deps changed: cleanup N first...
cleanup = setup('general');     // ...then effect run, render N+1
cleanup();                      // unmount`,
        expected: ['subscribe lobby', 'unsubscribe lobby', 'subscribe general', 'unsubscribe general'] },
      "Three guarantees follow from that schedule: the old subscription goes out before the new one comes in, a single effect never has two live setups at once, and nothing survives unmount. With several effects in one component, all due cleanups run first, then all the setups, each pass in hook order.",
      { pitfall: "The leak is the default", paras: [
        "`subscribe` without returning the unsubscribe means every re-run stacks one more live subscription and unmount abandons them all. It passes every quick test — one mount, no changes — and surfaces later as double-fired handlers and counts that drift.",
      ] },
      { deepdive: "Why development mounts everything twice", paras: [
        "Strict Mode runs every effect's first cycle twice in development: setup, cleanup, setup again. It is a fire drill for the schedule above — if cleanup truly releases what setup acquired, the double pass is invisible; if it leaks, you see doubled subscriptions at mount instead of months later in production.",
        "The drill exists because React reserves the right to detach and re-attach live trees — offscreen restoration, fast refresh — which replays the same cycle with state preserved. An effect that only survives one setup per lifetime is exactly the thing being flushed out.",
      ] },
      "The rule: an effect that acquires returns the matching release, built in the same closure. If you find yourself releasing by hand 'at the right moment' instead, you are re-implementing this schedule — and the moment you will miss is unmount.",
    ]),
    example: `// React's contract for one effect, replayed by hand.
let live = 0;
function effect(renderN) {
  live += 1;
  console.log('setup', renderN, '-> live:', live);
  return function cleanup() {
    live -= 1;
    console.log('cleanup', renderN, '-> live:', live);
  };
}
let dispose = effect(1);        // mount: effect runs after render 1
dispose(); dispose = effect(2); // dep changed: cleanup 1 BEFORE setup 2
dispose(); dispose = effect(3);
dispose();                      // unmount: the last cleanup
console.log('after unmount, live:', live);`,
    intro: {
      key: 'r-cleanup.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the leaking room switcher', fileLabel: 'chat.js',
      paras: P([
        "`Chat` connects to the current room whenever `room` changes. Switching opens the next connection without closing the last: the effect acquires and never releases, so live connections stack and unmount abandons them all.",
        "`connect` already returns the matching disconnect. Hand it to React so it runs before every re-run and at unmount. The tests meter live connections and total connects — reconnecting on bare rerenders fails too.",
      ]),
      stub: MINI_SEU + `

// Connection hub: counts live connections per room. Do not edit.
function makeHub() {
  const live = {}; let total = 0;
  return {
    connect(room) {
      live[room] = (live[room] || 0) + 1; total += 1;
      return () => { live[room] -= 1; };
    },
    liveIn: (room) => live[room] || 0,
    liveTotal: () => Object.keys(live).reduce((a, k) => a + live[k], 0),
    connects: () => total,
  };
}

function makeChat(hub) {
  return function Chat() {
    const [room, setRoom] = useState('general');
    useEffect(() => {
      hub.connect(room); // the disconnect it returns is thrown away
    }, [room]);
    return { room: room, join: setRoom };
  };
}`,
      solution: MINI_SEU + `

// Connection hub: counts live connections per room. Do not edit.
function makeHub() {
  const live = {}; let total = 0;
  return {
    connect(room) {
      live[room] = (live[room] || 0) + 1; total += 1;
      return () => { live[room] -= 1; };
    },
    liveIn: (room) => live[room] || 0,
    liveTotal: () => Object.keys(live).reduce((a, k) => a + live[k], 0),
    connects: () => total,
  };
}

function makeChat(hub) {
  return function Chat() {
    const [room, setRoom] = useState('general');
    useEffect(() => {
      return hub.connect(room); // React disconnects before the next run, and at unmount
    }, [room]);
    return { room: room, join: setRoom };
  };
}`,
      tests: [
        T('mount opens one connection', "const h = makeHub(); render(makeChat(h)); assertEqual(h.liveTotal(), 1);"),
        T('switching rooms keeps one live connection', "const h = makeHub(); const r = render(makeChat(h)); r.act(() => r.output().join('dev')); assertEqual(h.liveTotal(), 1, 'live connections');"),
        T('the survivor is the current room', "const h = makeHub(); const r = render(makeChat(h)); r.act(() => r.output().join('dev')); assertEqual(h.liveIn('dev'), 1, 'dev'); assertEqual(h.liveIn('general'), 0, 'general');"),
        T('three switches, one survivor', "const h = makeHub(); const r = render(makeChat(h)); r.act(() => r.output().join('dev')); r.act(() => r.output().join('ops')); r.act(() => r.output().join('help')); assertEqual(h.liveTotal(), 1, 'live connections');"),
        T('unmount disconnects', "const h = makeHub(); const r = render(makeChat(h)); r.act(() => r.output().join('dev')); r.unmount(); assertEqual(h.liveTotal(), 0, 'live connections');"),
        T('bare rerenders do not reconnect', "const h = makeHub(); const r = render(makeChat(h)); r.rerender(); r.rerender(); assertEqual(h.connects(), 1, 'total connects');"),
      ],
      hints: [
        H('Nudge', ["After `join('dev')`, how many disconnect functions has anyone ever called? Who was supposed to call them, and when?"]),
        H('Approach', ["Return the release: `return hub.connect(room)`. React pairs it with this run of the effect — before the next connect it disconnects the old room, and at unmount it disconnects the last one. Keep deps `[room]`: dropping them reconnects on every render, and the connect meter objects."]),
        H('Solution', ["One line: the acquire's return value goes back to React. The cleanup closes over this run's `room`, so it always disconnects the right one."],
          `useEffect(() => {
  return hub.connect(room); // React disconnects before the next run, and at unmount
}, [room]);`),
      ],
    },
    variants: [
      {
        key: 'r-cleanup.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: setup and cleanup, interleaved', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Two effects: one keyed to `ch`, one mount-only. On a change, the due cleanups run first — each closing over its own render — then the new setups, in hook order; unmount runs every remaining cleanup.",
        ]),
        code: MINI_SEU + `

function Feed() {
  const [ch, setCh] = useState('a');
  useEffect(() => {
    console.log('subscribe', ch);
    return () => console.log('unsubscribe', ch);
  }, [ch]);
  useEffect(() => {
    console.log('online');
    return () => console.log('offline');
  }, []);
  return { swap: setCh };
}

const r = render(Feed);
console.log('-- swap to b --');
r.act(() => r.output().swap('b'));
console.log('-- unmount --');
r.unmount();`,
        expected: ['subscribe a', 'online', '-- swap to b --', 'unsubscribe a', 'subscribe b', '-- unmount --', 'unsubscribe b', 'offline'],
        tests: [],
        hints: [
          H('Nudge', ["When the swap re-renders, which `ch` does the outgoing cleanup hold — the old render's, or the new one's?"]),
          H('Approach', ["Mount: both setups, hook order. Swap: only the `[ch]` effect is due — its old cleanup runs first and logs the `a` it closed over, then the new setup logs `b`. The `[]` effect sits still until unmount, where cleanups run in hook order."]),
          H('Solution', ["The cleanup always speaks for the render that created it: `unsubscribe a` before `subscribe b`, and at unmount `unsubscribe b` then `offline`."],
            `subscribe a
online
-- swap to b --
unsubscribe a
subscribe b
-- unmount --
unsubscribe b
offline`),
        ],
      },
      {
        key: 'r-cleanup.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the manual janitor', fileLabel: 'beacon.js',
        paras: P([
          "`Beacon` announces presence on the current channel, and every switching test passes — move around all you like, exactly one announcement stays live. The unmount test fails: one announcement survives forever.",
          "The author does React's job by hand. Trace when the manual release runs, and find the moment that schedule can never cover. The fix deletes code; `makeBus` stays as is.",
        ]),
        stub: MINI_SERU + `

// Presence bus. Do not edit.
function makeBus() {
  const live = [];
  return {
    announce(channel) {
      live.push(channel);
      return () => live.splice(live.indexOf(channel), 1);
    },
    live: () => live.slice(),
  };
}

function makeBeacon(bus) {
  return function Beacon() {
    const [channel, setChannel] = useState('lobby');
    const drop = useRef(null);
    useEffect(() => {
      if (drop.current) drop.current();
      drop.current = bus.announce(channel);
    }, [channel]);
    return { move: setChannel };
  };
}`,
        solution: MINI_SERU + `

// Presence bus. Do not edit.
function makeBus() {
  const live = [];
  return {
    announce(channel) {
      live.push(channel);
      return () => live.splice(live.indexOf(channel), 1);
    },
    live: () => live.slice(),
  };
}

function makeBeacon(bus) {
  return function Beacon() {
    const [channel, setChannel] = useState('lobby');
    useEffect(() => {
      return bus.announce(channel);
    }, [channel]);
    return { move: setChannel };
  };
}`,
        tests: [
          T('announces on mount', "const b = makeBus(); render(makeBeacon(b)); assertDeepEqual(b.live(), ['lobby']);"),
          T('moving replaces the announcement', "const b = makeBus(); const r = render(makeBeacon(b)); r.act(() => r.output().move('dev')); assertDeepEqual(b.live(), ['dev']);"),
          T('moving back replaces it again', "const b = makeBus(); const r = render(makeBeacon(b)); r.act(() => r.output().move('dev')); r.act(() => r.output().move('lobby')); assertDeepEqual(b.live(), ['lobby']);"),
          T('unmount goes silent', "const b = makeBus(); const r = render(makeBeacon(b)); r.act(() => r.output().move('dev')); r.unmount(); assertDeepEqual(b.live(), []);"),
        ],
        hints: [
          H('Nudge', ["List the moments a live announcement must be released. The `if (drop.current)` line covers which of them — and misses which?"]),
          H('Approach', ["Manual release-at-next-run rebuilds half of React's schedule and skips unmount entirely: nothing ever calls the last disposer. Return the release from the effect and delete the ref — React runs it before each re-run and at unmount."]),
          H('Solution', ["Three lines shorter and unmount-safe. If the effect returns the release, the 'call the old one first' bookkeeping is React's job again."],
            `function makeBeacon(bus) {
  return function Beacon() {
    const [channel, setChannel] = useState('lobby');
    useEffect(() => {
      return bus.announce(channel);
    }, [channel]);
    return { move: setChannel };
  };
}`),
        ],
      },
      {
        key: 'r-cleanup.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: both cleanups before either setup', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "Two effects, same deps, same render. When `id` changes both are due — all due cleanups run first, then all due setups, each pass in hook order.",
        ]),
        code: MINI_SE + `

function Session() {
  const [id, setId] = useState(1);
  useEffect(() => {
    console.log('setup A', id);
    return () => console.log('cleanup A', id);
  }, [id]);
  useEffect(() => {
    console.log('setup B', id);
    return () => console.log('cleanup B', id);
  }, [id]);
  return { next: setId };
}

const r = render(Session);
console.log('-- change id --');
r.act(() => r.output().next(2));`,
        expected: ['setup A 1', 'setup B 1', '-- change id --', 'cleanup A 1', 'cleanup B 1', 'setup A 2', 'setup B 2'],
        tests: [],
        hints: [
          H('Nudge', ["Both effects share `[id]`, so an `id` change makes both due at once. Does `cleanup B` wait for `setup A`, or does every cleanup go first?"]),
          H('Approach', ["Mount runs both setups in hook order. On the change, React gathers every due effect, runs all their cleanups first — A's, then B's, both closing over the render they came from — and only then runs the new setups, A then B."]),
          H('Solution', ["Cleanup never interleaves with setup across effects: both `cleanup` lines land before either `setup` line for the new render."],
            `setup A 1
setup B 1
-- change id --
cleanup A 1
cleanup B 1
setup A 2
setup B 2`),
        ],
      },
    ],
  },
  // ── 12 · useMemo & referential identity ───────────────────────
  {
    id: 'r-memo', num: '12', track: 'react', title: 'useMemo & referential identity',
    short: 'Cache by deps: skip the recompute and keep one identity for everything downstream.',
    meta: {
      prerequisites: ['r-deps'],
      objectives: [
        'Say what useMemo buys: skipped work and a stable identity',
        'Give a memo deps that are primitive or stable',
        'Treat the cache as an optimization, never a semantic guarantee',
      ],
      difficulty: 'intermediate',
      runtime: 'worker-js',
      tags: ['react', 'useMemo', 'memoization'],
    },
    lessonTitle: 'useMemo caches by deps',
    lessonBody: L([
      { model: "`useMemo` trades a deps comparison for a recompute — buying skipped work, or a stable reference for some downstream `Object.is` to trust." },
      "`useMemo(fn, deps)` calls `fn` during render and keeps the result. On later renders React compares deps slot by slot with `Object.is`: all equal hands back the cached value — the same reference, zero calls — and any change runs `fn` again and replaces the cache.",
      "That buys two different things. Skipped work is the obvious one: an expensive derive stops re-running on renders that did not touch its inputs. The subtler one is stable identity — because without the memo, running the same computation twice gives you two different references, even when the contents are identical. Decide both lines, then reveal:",
      { code: `const rows = [{ active: true }, { active: false }];
const a = rows.filter((r) => r.active); // render N
const b = rows.filter((r) => r.active); // render N+1, same work
console.log('same contents?  ->', JSON.stringify(a) === JSON.stringify(b));
console.log('Object.is(a, b) ->', Object.is(a, b));`,
        expected: ['same contents?  -> true', 'Object.is(a, b) -> false'] },
      "Equal contents, fresh reference — and every downstream `Object.is` sees change where there is none: effect deps re-fire, memoized children re-render. `useMemo` with stable deps hands back literally the same array, and those comparisons go quiet.",
      { pitfall: "A memo with literal deps is no memo", paras: [
        "The failure modes are symmetric. Deps too narrow: a stale value served after an input changed. Deps that are fresh references — an object literal in the deps array — recompute on every render; the memo moved the churn one hook up and bought nothing.",
      ] },
      "And be clear about what `useMemo` is: a performance optimization, not a semantic guarantee. React may discard the cache and run `fn` again with the same deps — it already does this for offscreen trees, and reserves the right to do it for memory reclamation later — so nothing may *depend* on the recompute being skipped. Keep `fn` pure and side-effect free, and your code cannot tell the difference between a cache hit and a recompute; if forgetting the cache would break correctness, `useMemo` was the wrong tool.",
      { deepdive: "The version of this the compiler writes for you", paras: [
        "React Compiler does this transform automatically: it analyzes the component body, finds values whose inputs did not change, and reuses them across renders — effectively inserting the memo and its deps at every site worth memoizing. Under the compiler, hand-written `useMemo` stops being a performance chore and shrinks to its semantic uses, like pinning an identity a downstream comparison depends on.",
        "The contract does not soften: compiled memoization still assumes render-time code is pure, and it is still a cache React may drop. The compiler removes the labor of memoizing, not the rule that correctness may never depend on it.",
      ] },
      "Memoize when the compute is heavy or when the result's identity feeds another comparison — an effect's deps, a memoized child. And give the memo primitive or stable deps, or you have bought nothing.",
    ]),
    example: `// useMemo's core, outside React: cache one result, keyed by deps.
function memo(fn) {
  let deps = null, val;
  return (nextDeps) => {
    const hit = deps && nextDeps.every((d, i) => Object.is(d, deps[i]));
    if (!hit) { console.log('recompute'); val = fn.apply(null, nextDeps); deps = nextDeps; }
    else { console.log('cache hit'); }
    return val;
  };
}
const pick = memo((csv, min) => csv.split(',').filter((s) => s.length >= min));
const a = pick(['ant,bee,ox', 3]);
const b = pick(['ant,bee,ox', 3]);
console.log('same reference:', a === b);
const c = pick(['ant,bee,ox', 2]);
console.log('same reference after a dep change:', b === c);`,
    intro: {
      key: 'r-memo.intro', kind: 'write', kindLabel: 'implement', title: 'Write: memoize the report summary', fileLabel: 'report.js',
      paras: P([
        "`Report` derives a summary from `rows` next to a theme toggle. `summarize` is metered: as written it runs on every render, so each theme toggle pays a full pass over the data — and returns a fresh object, so anything watching the summary's identity re-fires with it.",
        "Make `summary` a `useMemo` that recomputes exactly when `rows` changes. The tests meter `summarize` calls and check that the summary keeps its identity across unrelated renders.",
      ]),
      stub: MINI_SM + `

// Metered derive. Do not edit.
function summarize(rows, stats) {
  stats.computes += 1;
  let total = 0;
  rows.forEach((n) => { total += n; });
  return { total: total, count: rows.length };
}

function makeReport(stats) {
  return function Report() {
    const [rows, setRows] = useState([2, 3, 4]);
    const [theme, setTheme] = useState('light');
    const summary = summarize(rows, stats); // every render pays the full pass
    return { label: theme + ' / total ' + summary.total, summary: summary, setRows: setRows, setTheme: setTheme };
  };
}`,
      solution: MINI_SM + `

// Metered derive. Do not edit.
function summarize(rows, stats) {
  stats.computes += 1;
  let total = 0;
  rows.forEach((n) => { total += n; });
  return { total: total, count: rows.length };
}

function makeReport(stats) {
  return function Report() {
    const [rows, setRows] = useState([2, 3, 4]);
    const [theme, setTheme] = useState('light');
    const summary = useMemo(() => summarize(rows, stats), [rows]);
    return { label: theme + ' / total ' + summary.total, summary: summary, setRows: setRows, setTheme: setTheme };
  };
}`,
      tests: [
        T('computes once on mount', "const s = { computes: 0 }; const r = render(makeReport(s)); assertEqual(s.computes, 1, 'summarize calls'); assertEqual(r.output().label, 'light / total 9');"),
        T('theme toggles do not recompute', "const s = { computes: 0 }; const r = render(makeReport(s)); r.act(() => r.output().setTheme('dark')); r.act(() => r.output().setTheme('midnight')); assertEqual(s.computes, 1, 'summarize calls'); assertEqual(r.output().label, 'midnight / total 9');"),
        T('the summary keeps its identity across theme renders', "const s = { computes: 0 }; const r = render(makeReport(s)); const before = r.output().summary; r.act(() => r.output().setTheme('dark')); assertEqual(r.output().summary === before, true, 'same object back');"),
        T('changing rows recomputes once', "const s = { computes: 0 }; const r = render(makeReport(s)); r.act(() => r.output().setRows([1, 1, 1, 1])); assertEqual(s.computes, 2, 'summarize calls'); assertEqual(r.output().label, 'light / total 4');"),
        T('new rows give a new summary object', "const s = { computes: 0 }; const r = render(makeReport(s)); const before = r.output().summary; r.act(() => r.output().setRows([5])); assertEqual(r.output().summary === before, false, 'fresh object');"),
        T('a bare rerender stays cached', "const s = { computes: 0 }; const r = render(makeReport(s)); r.rerender(); r.rerender(); assertEqual(s.computes, 1, 'summarize calls');"),
      ],
      hints: [
        H('Nudge', ["Which state changes actually change the summary, and which merely re-render past it?"]),
        H('Approach', ["`useMemo(() => summarize(rows, stats), [rows])`: compute during render, cache by deps. Theme renders hit the cache and get the same object back — zero calls, stable identity. A new `rows` array fails `Object.is` and recomputes once."]),
        H('Solution', ["One line. The deps list is `[rows]` because that is all the derive reads; adding `theme` would recompute on toggles, and `[]` would serve a stale total after `setRows`."],
          `const summary = useMemo(() => summarize(rows, stats), [rows]);`),
      ],
    },
    variants: [
      {
        key: 'r-memo.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: cache hits and identity churn', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "`big` depends on a primitive; `label` depends on `style`, an object rebuilt every render. A memo logs only when its function actually runs.",
        ]),
        code: MINI_SM + `

function Board() {
  const [n, setN] = useState(2);
  const [theme, setTheme] = useState('light');
  const big = useMemo(() => {
    console.log('computing big for n =', n);
    return n * 10;
  }, [n]);
  const style = { theme: theme };
  const label = useMemo(() => {
    console.log('computing label');
    return 'board-' + style.theme;
  }, [style]);
  console.log('render:', big, label);
  return { setN: setN, setTheme: setTheme };
}

const r = render(Board);
r.act(() => r.output().setTheme('dark'));
r.act(() => r.output().setN(3));`,
        expected: ['computing big for n = 2', 'computing label', 'render: 20 board-light', 'computing label', 'render: 20 board-dark', 'computing big for n = 3', 'computing label', 'render: 30 board-dark'],
        tests: [],
        hints: [
          H('Nudge', ["Two memos, two kinds of dep: the number `n`, and the object `style`. Which comparison can ever succeed across renders?"]),
          H('Approach', ["Mount computes both. The theme render: `[n]` matches, so `big` comes from cache; `[style]` holds a rebuilt object, so `label` recomputes. The `setN` render recomputes both — `n` changed, and `style` is fresh yet again."]),
          H('Solution', ["`big` logs twice in three renders; `label` logs three times in three — an object-literal dep defeats the memo completely."],
            `computing big for n = 2
computing label
render: 20 board-light
computing label
render: 20 board-dark
computing big for n = 3
computing label
render: 30 board-dark`),
        ],
      },
      {
        key: 'r-memo.v2', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: the stable pipeline', fileLabel: 'search.js',
        paras: P([
          "`Search` filters `items` by `query`, and an effect syncs the visible list downstream. Both deps arguments are blanked to `null` — no array at all — so the filter re-runs and the sync re-fires on every render, including unrelated `poke`s.",
          "Blank (1): recompute the list exactly when its inputs change. Blank (2): re-sync only when the visible list really changes — which works only because (1) keeps the list's identity stable.",
        ]),
        stub: MINI_SME + `

function makeSearch(stats) {
  return function Search() {
    const [items, setItems] = useState(['ant', 'bee', 'cat']);
    const [query, setQuery] = useState('');
    const [tick, setTick] = useState(0);
    const visible = useMemo(() => {
      return items.filter((w) => w.indexOf(query) !== -1);
    }, null /* (1) recompute exactly when the inputs change */);
    useEffect(() => {
      stats.syncs += 1;
    }, null /* (2) re-sync only when the visible list changes */);
    return { visible: visible, setItems: setItems, setQuery: setQuery, poke: () => setTick(tick + 1) };
  };
}`,
        solution: MINI_SME + `

function makeSearch(stats) {
  return function Search() {
    const [items, setItems] = useState(['ant', 'bee', 'cat']);
    const [query, setQuery] = useState('');
    const [tick, setTick] = useState(0);
    const visible = useMemo(() => {
      return items.filter((w) => w.indexOf(query) !== -1);
    }, [items, query]);
    useEffect(() => {
      stats.syncs += 1;
    }, [visible]);
    return { visible: visible, setItems: setItems, setQuery: setQuery, poke: () => setTick(tick + 1) };
  };
}`,
        tests: [
          T('filters and syncs once on mount', "const s = { syncs: 0 }; const r = render(makeSearch(s)); assertDeepEqual(r.output().visible, ['ant', 'bee', 'cat']); assertEqual(s.syncs, 1, 'sync calls');"),
          T('pokes do not re-sync', "const s = { syncs: 0 }; const r = render(makeSearch(s)); r.act(() => r.output().poke()); r.act(() => r.output().poke()); assertEqual(s.syncs, 1, 'sync calls');"),
          T('the visible list keeps its identity across pokes', "const s = { syncs: 0 }; const r = render(makeSearch(s)); const before = r.output().visible; r.act(() => r.output().poke()); assertEqual(r.output().visible === before, true, 'same array back');"),
          T('a query change refilters and re-syncs', "const s = { syncs: 0 }; const r = render(makeSearch(s)); r.act(() => r.output().setQuery('c')); assertDeepEqual(r.output().visible, ['cat']); assertEqual(s.syncs, 2, 'sync calls');"),
          T('new items refilter and re-sync', "const s = { syncs: 0 }; const r = render(makeSearch(s)); r.act(() => r.output().setItems(['owl', 'ox'])); assertDeepEqual(r.output().visible, ['owl', 'ox']); assertEqual(s.syncs, 2, 'sync calls');"),
        ],
        hints: [
          H('Nudge', ["`null` means no deps array at all — both hooks run every render. What does the memo read? What should the effect watch?"]),
          H('Approach', ["(1) reads `items` and `query`: `[items, query]`. Now `visible` keeps one identity until an input changes — which is exactly the signal (2) wants: `[visible]`. (`[items, query]` also passes there; `[visible]` names the dependency you actually mean.)"]),
          H('Solution', ["The memo stabilizes the identity; the effect rides on it. Without (1), (2) has nothing stable to watch — that chain is the concept."],
            `const visible = useMemo(() => {
  return items.filter((w) => w.indexOf(query) !== -1);
}, [items, query]);
useEffect(() => {
  stats.syncs += 1;
}, [visible]);`),
        ],
      },
      {
        key: 'r-memo.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: identity across two kinds of render', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "No logging inside the memo this time — the script compares the memoized object itself, by reference, across two different kinds of render.",
        ]),
        code: MINI_SM + `

function Calc() {
  const [n, setN] = useState(2);
  const [noise, setNoise] = useState(0);
  const heavy = useMemo(() => ({ squared: n * n }), [n]);
  return { heavy: heavy, setN: setN, setNoise: setNoise };
}

const r = render(Calc);
const first = r.output().heavy;
r.act(() => r.output().setNoise(1));
console.log('stable after an unrelated render:', Object.is(r.output().heavy, first));
const second = r.output().heavy;
r.act(() => r.output().setN(3));
console.log('stable after a dep change:', Object.is(r.output().heavy, second));
console.log('recomputed value:', r.output().heavy.squared);`,
        expected: ['stable after an unrelated render: true', 'stable after a dep change: false', 'recomputed value: 9'],
        tests: [],
        hints: [
          H('Nudge', ["`[n]` is the only dep. `setNoise` never touches `n`. What does `Object.is` say about two renders where the memo's own dep never moved?"]),
          H('Approach', ["The noise render leaves `n` at 2, so `[n]` matches and the cache hands back the exact object from before — `Object.is` true. `setN(3)` changes the dep, so the memo recomputes a fresh object — `Object.is` false, and the new value reflects `3 * 3`."]),
          H('Solution', ["Same reference through renders the memo doesn't care about; a fresh reference the moment its own dependency actually changes."],
            `stable after an unrelated render: true
stable after a dep change: false
recomputed value: 9`),
        ],
      },
    ],
  },
];
