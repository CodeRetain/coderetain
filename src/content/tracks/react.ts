// React starter track. Same calibration rules as tracks/js.ts: every stub
// fails its suite, every solution passes, every predict matches real output.
//
// Every concept here executes against the real React package — real
// reconciler, real hooks, real effect ordering — in the framework worker,
// with JSX transpiled on the way in. They are written the way React is
// written: components return JSX, `render` mounts, `act` flushes.
//
// This track was authored against a mini-React model and migrated off it one
// concept at a time; the model was deleted with the last item that used it.
// Nothing below asserts on a rule React does not enforce itself, and the
// selftest proves that by grading every item through the real package.
import type { Concept } from '../../types';
import { D, H, L, O, ORI, P, T } from '../parse';

// Test doubles the items ship inside the learner's file, as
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

// The other way a dep slot changes: a parent hands down new props. Each
// mounter below renders its item's component with the props it starts on and
// returns `send(patch)`, which re-renders with those props patched — which is
// all a parent-driven update is. Props rather than state because this concept
// is about the comparison, not about who triggered the render, and a prop
// patch says which slot moved in one line.
const SYNC_API = `// Sync spy and a mounter. Do not edit.
function makeApi() {
  const calls = [];
  return { sync: (id, plan) => calls.push(id + ':' + plan), calls };
}

const mountProfile = (api) => {
  let props = { api, id: 'u1', plan: 'free', theme: 'light' };
  const r = render(Profile, props);
  return {
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Profile, props);
    },
  };
};`;

const SAVE_API = `// Save spy and a mounter. Do not edit.
function makeApi() {
  const saved = [];
  let audits = 0;
  return {
    save: (digest, volume) => saved.push(digest + ':' + volume),
    audit: () => { audits += 1; },
    saved,
    audits: () => audits,
  };
}

const mountSettings = (api) => {
  let props = { api, digest: 'off', volume: 2, open: false };
  const r = render(Settings, props);
  return {
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Settings, props);
    },
  };
};`;

const WATCH_MOUNT = `// Mounter. Do not edit.
const mountWatcher = (log) => {
  let props = { log, id: 'a', n: 0 };
  const r = render(Watcher, props);
  return {
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Watcher, props);
    },
  };
};`;

// Two concepts make claims about how many renders something costs — batching,
// and the state/ref split — so they share one double: a counter the component
// bumps from its own body, the only place that sees every render, paired with
// a helper that fires several buttons inside one act(), which is what "one
// event" means once the queue is React's own.
const RENDER_METER = `// Render counter and a click helper. Do not edit.
function makeStats() {
  let renders = 0;
  return { mark: () => { renders += 1; }, renders: () => renders };
}

// Fires the named buttons inside one act(): one event, however many clicks.
const clicks = (r, ...names) =>
  r.act(() => {
    for (const name of names) r.root.findByProps({ name: name }).props.onClick();
  });`;

const TRACKER_MOUNT =
  RENDER_METER +
  `

// Mounter. Do not edit.
const mountTracker = (stats) => {
  let props = { stats, n: 0 };
  const r = render(Tracker, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Tracker, props);
    },
  };
};`;

// Cleanup ordering is a claim about what happens between two renders and at
// unmount, so each of its items ships the resource it acquires plus a mounter
// that moves the prop the effect depends on. `send({})` — a re-render that
// changes nothing — is how the suites prove an effect did not re-run.
const CHAT_HUB = `// Connection hub: counts live connections per room. Do not edit.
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

// Mounter. Do not edit.
const mountChat = (hub) => {
  let props = { hub, room: 'general' };
  const r = render(Chat, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Chat, props);
    },
  };
};`;

const PRESENCE_BUS = `// Presence bus. Do not edit.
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

// Mounter. Do not edit.
const mountBeacon = (bus) => {
  let props = { bus, channel: 'lobby' };
  const r = render(Beacon, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Beacon, props);
    },
  };
};`;

const FEED_BUS = `// Subscription bus (do not edit): live lists open subscriptions.
function createBus() {
  const live = [], log = [];
  return {
    live: live, log: log,
    subscribe(t) { live.push(t); log.push('sub ' + t); },
    unsubscribe(t) { const i = live.indexOf(t); if (i >= 0) live.splice(i, 1); log.push('unsub ' + t); },
  };
}

// Mounter. Do not edit.
const mountFeed = (bus) => {
  let props = { bus, topic: 'a' };
  const r = render(Feed, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Feed, props);
    },
  };
};`;

// Memoization is half a claim about work skipped and half a claim about a
// reference held, and the second one is only observable from inside the
// render that produced it — so both of its items ship a spy the component
// hands each render's memoized value to, and the suites compare the ones it
// collected.
const REPORT_HARNESS = `// Metered derive and an identity spy. Do not edit.
function makeStats() {
  const seen = [];
  let computes = 0;
  return {
    summarize(rows) {
      computes += 1;
      let total = 0;
      rows.forEach((n) => { total += n; });
      return { total: total, count: rows.length };
    },
    saw(summary) { seen.push(summary); },
    computes: () => computes,
    last: () => seen[seen.length - 1],
  };
}

// Mounter. Do not edit.
const mountReport = (stats) => {
  let props = { stats, rows: [2, 3, 4], theme: 'light' };
  const r = render(Report, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Report, props);
    },
  };
};`;

const SEARCH_HARNESS = `// Sync meter and an identity spy. Do not edit.
function makeStats() {
  const seen = [];
  let syncs = 0;
  return {
    sync() { syncs += 1; },
    saw(list) { seen.push(list); },
    syncs: () => syncs,
    last: () => seen[seen.length - 1],
  };
}

// Mounter. Do not edit.
const mountSearch = (stats) => {
  let props = { stats, items: ['ant', 'bee', 'cat'], query: '', tick: 0 };
  const r = render(Search, props);
  const update = () => r.update(Search, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return update();
    },
    poke() {
      props = { ...props, tick: props.tick + 1 };
      return update();
    },
  };
};`;

// The checkpoint's doubles are deliberately the same shapes the four concepts
// before it established — a resource with a live list, a prop-driven mounter,
// a metered API — because the difficulty it adds is working out which rule is
// biting, not learning a new harness.
const POLLER_BUS = `// Delivery bus (do not edit): deliver() calls every live handler once.
function createBus() {
  const live = [];
  return {
    live: live,
    subscribe(topic, fn) { live.push({ topic: topic, fn: fn }); },
    unsubscribe(fn) { const i = live.findIndex((s) => s.fn === fn); if (i >= 0) live.splice(i, 1); },
    deliver() { live.slice().forEach((s) => s.fn()); },
  };
}

// Mounter. Do not edit.
const mountPoller = (bus) => {
  let props = { bus, topic: 'a' };
  const r = render(Poller, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Poller, props);
    },
  };
};`;

const TALLY_SPY = `// Id source and a click log. Do not edit.
function makeSpy() {
  let next = 0;
  const records = [];
  return {
    nextId() { next += 1; return next; },
    issued: () => next,
    record(id) { records.push(id); },
    records: records,
  };
}

// Mounter. Do not edit. click(n) presses the button n times in one event;
// poke() re-renders with nothing the component reads having changed.
const mountTally = (spy) => {
  let props = { spy, tick: 0 };
  const r = render(Tally, props);
  return {
    r,
    poke() {
      props = { ...props, tick: props.tick + 1 };
      return r.update(Tally, props);
    },
    click(times) {
      return r.act(() => {
        for (let i = 0; i < times; i++) r.find('button').props.onClick();
      });
    },
  };
};`;

const FEED_HARNESS = `// Derive meter and an identity spy. Do not edit.
function makeStats() {
  const seen = [];
  let derives = 0;
  return {
    derive() { derives += 1; },
    saw(list) { seen.push(list); },
    derives: () => derives,
    seen: seen,
    last: () => seen[seen.length - 1],
  };
}

// Mounter. Do not edit. poke() re-renders with items and query unchanged.
const mountFeed = (stats) => {
  let props = { stats, items: ['ant', 'ape', 'bee'], query: 'a', tick: 0 };
  const r = render(Feed, props);
  const update = () => r.update(Feed, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return update();
    },
    poke() {
      props = { ...props, tick: props.tick + 1 };
      return update();
    },
  };
};`;

const SEARCH_BOX_API = `// Search API (do not edit): fetch() records the call synchronously.
function createApi() {
  const calls = [];
  return { calls: calls, fetch(q, p) { calls.push(q + '/' + p); } };
}

// Mounter. Do not edit. next(n) clicks the page button n times in one event.
const mountBox = (api) => {
  let props = { api, query: '' };
  const r = render(SearchBox, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return r.update(SearchBox, props);
    },
    next(times) {
      return r.act(() => {
        for (let i = 0; i < times; i++) r.find('button').props.onClick();
      });
    },
  };
};`;

export const REACT_CONCEPTS: Concept[] = [
  // ── 07 · Stale closures in effects ────────────────────────────
  {
    id: 'r-stale', num: '07', track: 'react', title: 'Stale closures in effects',
    short: 'Why the interval sees count = 0 forever — and the updater that ends it.',
    meta: {
      prerequisites: [],
      recommends: ['closures'],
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
    orientation: ORI({
      hook: 'You started an interval that increments a counter. It climbed to 1 and stopped there, forever, while the interval kept firing.',
      what: "Every render is a fresh call of your component function, with its own copy of every value in it. Anything created during that render — a handler, an effect, a timer callback — keeps that call's values for as long as it lives.",
      terms: [
        ['render', "One call of the component function. React calls it again for the next version rather than mutating the last one."],
        ['commit', 'The step after a render where React applies the result to the DOM and runs effects.'],
        ['effect', 'A function you hand to `useEffect`, run after commit rather than during the render.'],
        ['mount / unmount', 'The first time a component appears, and the moment it is removed.'],
        ['stale closure', "A function still holding an old render's values after newer ones exist."],
      ],
    }),
    lessonBody: L([
      { model: "Each render is a fresh function call, and every callback born in it keeps that render's values forever. A stale effect is just a closure doing its job." },
      "Strip the framework away and this is the closures lesson with a hook on top. `const [count, setCount] = useState(0)` hands over one render's snapshot as a plain local; every function written in the body closes over it, and the one you pass to `useEffect` is not an exception. Decide all three lines, then reveal:",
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
        key: 'r-stale.v4', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: what a frozen callback can still get right', fileLabel: 'read-only',
        paras: P([
          "React stripped out, so the mechanic is the only thing left. In both versions `tick` is created once — a mount callback that closes over `count` as it stood at that moment — and the queue is folded once at the end, exactly as a render does it.",
          "The single difference is what `tick` puts in the queue. Read both, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — setCount(count + 1), modeled',
          code: `let count = 0;
const queue = [];
const setCount = (u) => queue.push(u);

// created once, closing over count as it is now: 0
const tick = () => setCount(count + 1);
tick(); tick(); tick();

queue.forEach((u) => { count = typeof u === 'function' ? u(count) : u; });
console.log('count =', count);`,
        },
        b: {
          label: 'version B — setCount((c) => c + 1), modeled',
          code: `let count = 0;
const queue = [];
const setCount = (u) => queue.push(u);

// created once, in the same stale closure -- but it reads nothing from it
const tick = () => setCount((c) => c + 1);
tick(); tick(); tick();

queue.forEach((u) => { count = typeof u === 'function' ? u(count) : u; });
console.log('count =', count);`,
        },
        options: [
          O('b-composes', "A prints `count = 1` and B prints `count = 3`. Both callbacks are equally stale; only B never reads the frozen value, so its three updates compose instead of overwriting each other.", true),
          O('same', "Both print `count = 3`. The three calls queue three separate updates either way, and folding a queue of three increments gets to 3 however each one was written."),
          O('a-fresh', "A prints `count = 3` and B prints `count = 1`. Reading `count` at call time picks up each previous update, while the arrow captures `c` once when it is created."),
          O('b-fixes-staleness', "B prints `count = 3` because passing a function makes the closure fresh — `tick` now sees the current `count`, which is what fixes the bug."),
        ],
        explain: D([
          "A's `tick` computes `count + 1` **when it is called**, and the `count` it can see is the one its closure captured: `0`, forever. So all three calls push the number `1`. Folding a queue of `[1, 1, 1]` by replacement lands on `1` — three updates, one of them wins, and the other two were the same value anyway.",
          "B's `tick` pushes a *function*. It never reads the captured `count` at all, so the staleness has nothing to bite on. The fold applies each function to the running result — `0 → 1 → 2 → 3` — and every update contributes.",
          "The last option is the one worth arguing with, because it reaches the right answer through a false mechanism. The updater does **not** un-stale the closure: `tick` in version B is exactly as frozen as in version A, captured at the same moment, and if you added `console.log(count)` inside it you would still print `0`. What changed is that the next value is now computed by the fold, from the value the fold is holding, rather than by the callback from a value it captured.",
          "The rule: when the next state depends on the previous state, hand over a function. It is not a style preference and it is not about closures being fresh — it is about moving the read to the only place that knows the current answer.",
        ], `setCount((c) => c + 1); // the fold supplies c -- staleness has nothing to bite
setCount(count + 1);    // computed here, from whatever this closure captured`),
        tests: [],
        hints: [
          H('Nudge', ["Write out what each of the three `tick()` calls actually pushes into `queue`, in both versions. In one of them the three entries are identical."]),
          H('Approach', ["In A, `count` inside `tick` is the captured `0` on every call, so the queue is `[1, 1, 1]` and the fold replaces three times. In B the queue holds three functions, and the fold applies each one to its running result. Now ask whether the closure itself is any less stale in B."]),
          H('Solution', ["The claim that holds is the first: A ends at 1, B ends at 3, and both closures are equally stale. B wins by never reading the captured value, not by having a fresher one."]),
        ],
      },
      {
        key: 'r-stale.v5', kind: 'write', kindLabel: 'implement', title: 'Write: a mount callback that keeps working', fileLabel: 'ticker.jsx',
        version: 2,
        paras: P([
          "Implement the component returned by `makeTicker(slot)`. It renders `count: N` starting at 0, and a mount-only effect — deps `[]`, so it runs once and its callback is never replaced — must publish a `tick` function onto `slot`.",
          "`slot.tick()` has to increment the count every time it is called, no matter how many renders have gone by since the effect ran, and several calls inside one event all have to land.",
          "This runs on real React. The effect genuinely runs once; you cannot fix this by re-subscribing. The callback it creates has to be right the first time.",
        ]),
        stub: `function makeTicker(slot) {
  return function Ticker() {
    const [count, setCount] = React.useState(0);
    React.useEffect(() => {
      // publish a tick that still works on the hundredth call
      slot.tick = () => setCount(count + 1);
    }, []);
    return <p>count: {count}</p>;
  };
}`,
        solution: `function makeTicker(slot) {
  return function Ticker() {
    const [count, setCount] = React.useState(0);
    React.useEffect(() => {
      slot.tick = () => setCount((c) => c + 1);
    }, []);
    return <p>count: {count}</p>;
  };
}`,
        tests: [
          T('the effect publishes a tick', "const s = {}; render(makeTicker(s)); assertEqual(typeof s.tick, 'function');"),
          T('one tick increments', "const s = {}; const r = render(makeTicker(s)); await r.act(() => s.tick()); assertEqual(r.text(), 'count: 1');"),
          T('ticks keep landing across separate events', "const s = {}; const r = render(makeTicker(s)); await r.act(() => s.tick()); await r.act(() => s.tick()); await r.act(() => s.tick()); assertEqual(r.text(), 'count: 3');"),
          T('several ticks in one event all land', "const s = {}; const r = render(makeTicker(s)); await r.act(() => { s.tick(); s.tick(); s.tick(); }); assertEqual(r.text(), 'count: 3');"),
          T('two tickers keep separate counts', "const a = {}, b = {}; const ra = render(makeTicker(a)); const rb = render(makeTicker(b)); await ra.act(() => { a.tick(); a.tick(); }); await rb.act(() => b.tick()); assertEqual(ra.text(), 'count: 2', 'a'); assertEqual(rb.text(), 'count: 1', 'b');"),
        ],
        hints: [
          H('Nudge', ["The effect body runs once, at mount, where `count` is `0`. Anything the published callback reads out of that scope is `0` for the rest of the component's life."]),
          H('Approach', ["Stop reading `count` in the callback. `setCount((c) => c + 1)` hands the increment to React, which applies it to the value it is currently holding — so the callback needs nothing from its own frozen scope."]),
          H('Solution', ["One expression changes. The effect still runs exactly once and the closure is still stale; the updater just makes that irrelevant."],
            `React.useEffect(() => {
  slot.tick = () => setCount((c) => c + 1);
}, []);`),
        ],
        debrief: D([
          "The other fix that actually holds keeps a ref pointing at the newest count and lets the published callback read *that* instead of its captured local. A ref is one mutable box that survives every render, so the mount closure captures the box — which never goes stale — rather than the number inside it. This is the shape `useEffectEvent` formalizes.",
          "It is worth being able to write, and worth reaching for second. The updater says what it means in one expression and keeps the whole increment inside React's fold. The ref version splits the state across two places that have to be kept in sync by hand — note the bare `latest.current = count` in the render body, which is the line that does the syncing and the line a later edit will delete.",
          "The approach that looks obvious and does **not** pass this suite is worth naming too: changing the deps to `[count]` so the effect republishes a callback closing over the newest value. It fixes ticks across separate events and still fails the same-event tests, because within one event no render has happened yet and every republished callback is still reading the value from before. Three `tick()` calls in one handler queue `[1, 1, 1]` and land on 1. Widening a dependency array cannot make a callback compose with itself.",
        ], `function makeTicker(slot) {
  return function Ticker() {
    const [count, setCount] = React.useState(0);
    const latest = React.useRef(0);
    latest.current = count; // keep the box level with the state
    React.useEffect(() => {
      slot.tick = () => {
        latest.current += 1;
        setCount(latest.current);
      };
    }, []);
    return <p>count: {count}</p>;
  };
}`),
      },
    ],
  },
  // ── 08 · Dependency arrays & Object.is ────────────────────────
  {
    id: 'r-deps', num: '08', track: 'react', title: 'Dependency arrays & Object.is',
    short: 'One Object.is per slot decides every re-run — primitives can win it, fresh objects never do.',
    meta: {
      prerequisites: ['r-stale'],
      recommends: ['coercion'],
      objectives: [
        'Predict which effects re-fire from one Object.is per dep slot',
        'Explain why a fresh object literal can never win the comparison',
        'Choose deps that fire exactly when the data changes',
      ],
      difficulty: 'intermediate',
      runtime: 'react',
      tags: ['react', 'useEffect', 'dependencies'],
    },
    lessonTitle: 'Deps are compared with Object.is',
    orientation: ORI({
      hook: 'An effect re-runs on every render even though nothing changed, because one of its deps is an object rebuilt in the body. A new object is never the old object.',
      what: "The dependency array is the effect's re-run policy, and the policy is one comparison per slot against last render's array. Nothing about the meaning of the values enters into it.",
      terms: [
        ['dependency array', 'The second argument to `useEffect`. React compares it slot by slot with the previous render to decide whether to re-run.'],
        ['Object.is', 'The comparison React uses. Like `===` except it calls `NaN` equal to itself and `0` different from `-0`.'],
        ['referential identity', 'Whether two references point at the same object. Two objects with identical contents still fail this.'],
      ],
    }),
    lessonBody: L([
      { model: "The entire re-run policy is `Object.is`, slot by slot, against last render's array. Primitives match by value; everything rebuilt in the body is new every time." },
      "Two cases sit outside that comparison and both read backwards. No array at all is not \"compare nothing\" — it is re-run after every render, comparison skipped entirely. And `[]` is not \"compare an empty list\" — it is a list that can never differ, so the effect runs once and is never replaced for the life of the component. Everything between those two is decided one slot at a time.",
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
      key: 'r-deps.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the over-eager sync', fileLabel: 'profile-sync.jsx',
      version: 2,
      paras: P([
        "`Profile` should push `id` and `plan` to the server when they change. It also syncs on every theme change: the dep is `user`, an object built fresh each render, and `Object.is` never matches two fresh objects — the effect fires every render.",
        "Fix the deps so the effect re-runs exactly when the synced fields change. Depend on the primitives the effect reads, not the wrapper around them. The tests also fail a sync on a re-render that changed nothing, so deleting the array entirely is not a fix.",
        "This runs on real React. `mountProfile(api)` renders it and hands back `send`, so `await send({ plan: 'pro' })` re-renders it with that one prop patched — a parent-driven update, which is the ordinary way a dep slot moves.",
      ]),
      stub: SYNC_API + `

function Profile({ api, id, plan, theme }) {
  const user = { id, plan }; // rebuilt on every render
  React.useEffect(() => {
    api.sync(user.id, user.plan);
  }, [user]); // Object.is(fresh, fresh) is false -- fires every render
  return <p data-theme={theme}>{user.id} / {user.plan}</p>;
}`,
      solution: SYNC_API + `

function Profile({ api, id, plan, theme }) {
  const user = { id, plan }; // rebuilt on every render
  React.useEffect(() => {
    api.sync(user.id, user.plan);
  }, [user.id, user.plan]); // primitives: unchanged values match
  return <p data-theme={theme}>{user.id} / {user.plan}</p>;
}`,
      tests: [
        T('syncs once on mount', "const api = makeApi(); mountProfile(api); assertDeepEqual(api.calls, ['u1:free']);"),
        T('theme changes do not re-sync', "const api = makeApi(); const p = mountProfile(api); await p.send({ theme: 'dark' }); await p.send({ theme: 'light' }); assertEqual(api.calls.length, 1, 'sync calls');"),
        T('changing the plan syncs the new pair', "const api = makeApi(); const p = mountProfile(api); await p.send({ plan: 'pro' }); assertDeepEqual(api.calls, ['u1:free', 'u1:pro']);"),
        T('changing the id syncs the new pair', "const api = makeApi(); const p = mountProfile(api); await p.send({ id: 'u2' }); assertDeepEqual(api.calls, ['u1:free', 'u2:free']);"),
        T('a re-render that changed nothing does not sync', "const api = makeApi(); const p = mountProfile(api); await p.send({}); await p.send({}); assertEqual(api.calls.length, 1, 'sync calls');"),
      ],
      hints: [
        H('Nudge', ["Two consecutive renders both compute `user = { id: 'u1', plan: 'free' }`. What does `Object.is(prev, next)` return, and why?"]),
        H('Approach', ["Deps are compared one slot at a time with `Object.is`. A rebuilt object loses every time; the strings inside it match whenever they are unchanged. List what the effect reads: `user.id` and `user.plan`."]),
        H('Solution', ["Two primitive slots: the comparison now fails only when a synced field really changed. `[]` would silence the re-syncs the tests demand; no array at all fires per render — both are caught."],
          `React.useEffect(() => {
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
          "This is real React. Two `Object.is` probes run first, then `Panel` mounts and two state changes re-render it; each effect re-runs only if a dep slot fails `Object.is` against the previous render. `r.text()` is what the component rendered.",
        ]),
        version: 2,
        code: `console.log('strings:', Object.is('dark', 'dark'));
console.log('objects:', Object.is({ pad: 4 }, { pad: 4 }));

let bump;

function Panel() {
  const [n, setN] = React.useState(0);
  bump = setN;
  const style = { pad: 4 };
  React.useEffect(() => { console.log('style effect, n =', n); }, [style]);
  React.useEffect(() => { console.log('theme effect'); }, ['dark']);
  return <p>final n = {n}</p>;
}

const r = render(<Panel />);
await r.act(() => bump(1));
await r.act(() => bump(2));
console.log(r.text());`,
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
        key: 'r-deps.v2', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: two deps arrays', fileLabel: 'settings.jsx',
        version: 2,
        paras: P([
          "`Settings` saves `digest` and `volume` when either changes, and writes one audit line on mount. Both deps arguments are blanked to `null` — no array at all — so both effects re-fire on every render, and opening the panel spams the API.",
          "Fill blank (1) with deps meaning exactly when the saved fields change and blank (2) with deps meaning once, on mount. Touch nothing else.",
        ]),
        stub: SAVE_API + `

function Settings({ api, digest, volume, open }) {
  React.useEffect(() => {
    api.save(digest, volume);
  }, null /* (1) re-save exactly when digest or volume change */);
  React.useEffect(() => {
    api.audit();
  }, null /* (2) once, on mount */);
  return <p>{open ? digest + ' at ' + volume : 'closed'}</p>;
}`,
        solution: SAVE_API + `

function Settings({ api, digest, volume, open }) {
  React.useEffect(() => {
    api.save(digest, volume);
  }, [digest, volume]);
  React.useEffect(() => {
    api.audit();
  }, []);
  return <p>{open ? digest + ' at ' + volume : 'closed'}</p>;
}`,
        tests: [
          T('saves and audits once on mount', "const api = makeApi(); mountSettings(api); assertDeepEqual(api.saved, ['off:2']); assertEqual(api.audits(), 1, 'audit calls');"),
          T('toggling the panel does not save again', "const api = makeApi(); const s = mountSettings(api); await s.send({ open: true }); await s.send({ open: false }); assertEqual(api.saved.length, 1, 'save calls');"),
          T('changing digest saves the new pair', "const api = makeApi(); const s = mountSettings(api); await s.send({ digest: 'daily' }); assertDeepEqual(api.saved, ['off:2', 'daily:2']);"),
          T('changing volume saves the new pair', "const api = makeApi(); const s = mountSettings(api); await s.send({ volume: 5 }); assertDeepEqual(api.saved, ['off:2', 'off:5']);"),
          T('the audit never repeats', "const api = makeApi(); const s = mountSettings(api); await s.send({ digest: 'daily' }); await s.send({ open: true }); assertEqual(api.audits(), 1, 'audit calls');"),
        ],
        hints: [
          H('Nudge', ["Read each effect body: what does it read? A deps array answers exactly that question. `null` here means no array at all — every render."]),
          H('Approach', ["(1) reads `digest` and `volume`, so list both — either alone goes stale when the other changes. (2) reads nothing that changes: the empty array pins it to mount."]),
          H('Solution', ["Deps mirror reads: `[digest, volume]` for the save, `[]` for the one-shot audit."],
            `React.useEffect(() => {
  api.save(digest, volume);
}, [digest, volume]);
React.useEffect(() => {
  api.audit();
}, []);`),
        ],
      },
      {
        key: 'r-deps.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: which dep slot ever matches', fileLabel: 'read-only',
        paras: P([
          "The deps comparison, modeled directly: three renders, one dep slot, and React's actual rule — `Object.is` on each slot against the previous render's. `runs` counts how often the effect would fire.",
          "The two versions are opposites. A rebuilds an object whose contents never change; B keeps one object and changes its contents every render. Read both, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — deps [config], rebuilt each render',
          code: `const same = (a, b) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
let prev = null, runs = 0;

for (let pass = 0; pass < 3; pass++) {
  const config = { id: 1 }; // fresh literal, identical contents
  const deps = [config];
  if (!prev || !same(deps, prev)) runs += 1;
  prev = deps;
}
console.log('effect runs:', runs);`,
        },
        b: {
          label: 'version B — deps [stash], mutated in place',
          code: `const same = (a, b) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
const stash = { id: 0 };
let prev = null, runs = 0;

for (let pass = 0; pass < 3; pass++) {
  stash.id = pass; // same object, genuinely different contents
  const deps = [stash];
  if (!prev || !same(deps, prev)) runs += 1;
  prev = deps;
}
console.log('effect runs:', runs);`,
        },
        options: [
          O('a3-b1', "A runs 3 times and B runs once. The comparison is identity per slot, so A's fresh literal never matches despite unchanged contents, and B's single object always matches despite two real content changes.", true),
          O('a1-b3', "A runs once and B runs 3 times. `{ id: 1 }` is the same value each render so the slot matches, while overwriting `stash.id` is exactly the change a dependency array exists to notice."),
          O('both3', "Both run 3 times. A fails on identity and B fails on contents, so neither slot can ever match the previous render's."),
          O('both1', "Both run once. `Object.is` compares dep slots structurally, so an object with the same shape matches in A, and in B the slot is literally the same reference."),
        ],
        explain: D([
          "A dependency array is compared slot by slot with `Object.is`, and `Object.is` on two objects asks one question: are these the same object? Not the same shape, not the same contents — the same one.",
          "So A re-runs every render. `{ id: 1 }` allocates a new object each time through, and a new object is never `Object.is` to the old one, no matter how identical it looks. That is the everyday version of this bug: an effect that fires constantly because one of its deps is an object literal, an array literal, or an inline arrow built in the render body.",
          "And B runs exactly once. `stash` is one object for the whole loop; writing `stash.id` changes what is inside it and leaves its identity untouched, so the slot matches on renders 1 and 2 and the effect never fires again. That is the mirror bug, and the nastier one — the data really did change, and React had no way to know, because you never gave it anything that changed.",
          "The rule this yields: put values in the deps array that change when you want the effect to change. Primitives compare by value and are usually the right thing to depend on (`[stash.id]`, not `[stash]`); objects you build in the render body need `useMemo` to earn a stable identity, or they should not be deps at all.",
        ], `useEffect(() => { load(stash.id); }, [stash.id]); // a primitive that moves
useEffect(() => { load(config); }, [config]);      // a literal: new every render`),
        tests: [],
        hints: [
          H('Nudge', ["Ignore the contents entirely and ask only one question per render: is this dep slot holding the same object the previous render held?"]),
          H('Approach', ["In A, `const config = { id: 1 }` allocates a new object every pass, so `Object.is(config, prevConfig)` is `false` on every comparison. In B there is one `stash` for the whole loop, so `Object.is(stash, stash)` is `true` every time — the `stash.id` writes are invisible to the comparison. Count the increments."]),
          H('Solution', ["The claim that holds is that A runs 3 times and B runs once. Identity is the whole comparison: unchanged contents don't buy a match, and changed contents don't cost one."]),
        ],
      },
      {
        key: 'r-deps.v4', kind: 'write', kindLabel: 'implement', title: 'Write: a watcher that fetches only when it should', fileLabel: 'watcher.jsx',
        version: 2,
        paras: P([
          "Implement `Watcher`. Its parent hands it a `log`, an `id` starting at `'a'`, and an unrelated `n` starting at 0, and re-renders it with those props patched whenever any of them moves.",
          "An effect must push `'fetch ' + id` onto `log` when the component mounts and every time `id` changes. A new `n` must not refetch, and a re-render handing over the `id` it already had must not refetch either.",
          "`query` is rebuilt in the render body on purpose. It is there to be the wrong answer.",
        ]),
        stub: WATCH_MOUNT + `

function Watcher({ log, id, n }) {
  const query = { id }; // fresh object every render
  React.useEffect(() => {
    log.push('fetch ' + query.id);
  }, [query]);
  return <p>watching {query.id}, n = {n}</p>;
}`,
        solution: WATCH_MOUNT + `

function Watcher({ log, id, n }) {
  const query = { id };
  React.useEffect(() => {
    log.push('fetch ' + query.id);
  }, [id]);
  return <p>watching {query.id}, n = {n}</p>;
}`,
        tests: [
          T('mount fetches once', "const log = []; mountWatcher(log); assertDeepEqual(log, ['fetch a']);"),
          T('changing the id refetches', "const log = []; const w = mountWatcher(log); await w.send({ id: 'b' }); assertDeepEqual(log, ['fetch a', 'fetch b']);"),
          T('a new n does not refetch', "const log = []; const w = mountWatcher(log); await w.send({ n: 1 }); await w.send({ n: 2 }); assertDeepEqual(log, ['fetch a']);"),
          T('the same id again does not refetch', "const log = []; const w = mountWatcher(log); await w.send({ id: 'a' }); assertDeepEqual(log, ['fetch a']);"),
          T('a re-render that changed nothing does not refetch', "const log = []; const w = mountWatcher(log); await w.send({}); await w.send({}); assertDeepEqual(log, ['fetch a']);"),
          T('several id changes each fetch once', "const log = []; const w = mountWatcher(log); await w.send({ id: 'b' }); await w.send({ n: 1 }); await w.send({ id: 'c' }); assertDeepEqual(log, ['fetch a', 'fetch b', 'fetch c']);"),
        ],
        hints: [
          H('Nudge', ["The effect body can read whatever it likes. The deps array is a separate decision — it is the re-run policy, not a list of everything the body touches."]),
          H('Approach', ["`query` is allocated fresh every render, so `[query]` fails `Object.is` every time and the effect fires on every render. Depend on the primitive that actually decides the fetch: `[id]`. A string compares by value, so an unchanged id is a match and a new `n` is invisible."]),
          H('Solution', ["One slot changes. Leave `query` alone in the body if you like it there — what it must not be is the dependency."],
            `React.useEffect(() => {
  log.push('fetch ' + query.id);
}, [id]);`),
        ],
        debrief: D([
          "If `query` has to stay an object — because something downstream wants the whole thing — the fix is to give it a stable identity instead of removing it from the deps. `useMemo(() => ({ id }), [id])` rebuilds the object only when `id` changes, so `[query]` becomes a correct dependency rather than a broken one, and the effect fires exactly when it should.",
          "Choose between them on what the object is for. If nothing but the effect reads `query`, depending on `[id]` is simpler and has one less moving part — the memo is ceremony around a value you didn't need to preserve. If `query` is passed to a memoized child or into another hook's deps, its identity is already load-bearing and the memo is what you wanted anyway.",
          "What both versions reject is the shortcut of leaving `[query]` alone and adding a guard inside the effect body to bail out when the id hasn't changed. That trades a re-run you can see in the deps array for a comparison buried in the body, and it still runs every render — it just does nothing loudly instead of quietly.",
        ], WATCH_MOUNT + `

function Watcher({ log, id, n }) {
  const query = React.useMemo(() => ({ id }), [id]); // identity earned
  React.useEffect(() => {
    log.push('fetch ' + query.id);
  }, [query]);
  return <p>watching {query.id}, n = {n}</p>;
}`),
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
      runtime: 'react',
      tags: ['react', 'useState', 'batching'],
    },
    lessonTitle: 'setState queues; updaters compose',
    orientation: ORI({
      hook: 'Three `setCount(count + 1)` calls in one handler, and the count went up by one. You checked the value right after setting it and it had not moved.',
      what: 'A set call does not change a variable. It queues an update, and the queue is folded on the way into the next render, so nothing you can read inside the handler ever changes.',
      terms: [
        ['queue / batching', 'React collects the set calls from one event and applies them together in a single re-render.'],
        ['updater function', 'Passing `(c) => c + 1` instead of a value, so the update is computed against whatever the queue has so far rather than against a captured value.'],
        ['re-render', 'The next call of the component function, where the folded queue arrives as new state.'],
      ],
    }),
    lessonBody: L([
      { model: "A set call queues; the queue folds at the next render. Plain values replace, updater functions transform — and nothing exists to read until the fold runs." },
      "Which means there is nothing to read back. `count` inside your handler is a local belonging to the render that created the handler, so it cannot move while the handler runs — checking it after a set call is reading the wrong thing, not catching React out. Batching widens the gap: every update queued during one event is paid for with a single re-render, so three set calls and one render is the normal case.",
      "At render time the queue folds in order — and the fold is small enough to hold in one hand. Below, `fold` queues whatever you hand it inside one event and reads back what the render landed on: this is real React answering, not a model of it. Predict all three, then reveal:",
      { code: `const fold = async (queue) => {
  let set;
  function Box() {
    const [n, setN] = React.useState(0);
    set = setN;
    return <p>{n}</p>;
  }
  const r = render(<Box />);
  await r.act(() => queue.forEach((u) => set(u))); // one event, one render
  return r.text();
};
// three setCount(count + 1) calls -- each read the same stale count = 0
console.log('three plain sets  ->', await fold([1, 1, 1]));
console.log('three updaters    ->', await fold([(c) => c + 1, (c) => c + 1, (c) => c + 1]));
console.log('value then updater->', await fold([5, (c) => c + 1]));`,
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
    example: `let set;

function Counter() {
  const [count, setCount] = React.useState(0);
  set = setCount;
  console.log('render, count =', count);
  return <p>{count}</p>;
}

const r = render(<Counter />);

console.log('-- three plain values, all computed from count = 0 --');
await r.act(() => {
  set(0 + 1);
  set(0 + 1);
  set(0 + 1);
});
console.log('one render later, count =', r.text());

console.log('-- three updaters, each transforming the last --');
await r.act(() => {
  set((c) => { console.log('  updater got', c); return c + 1; });
  set((c) => { console.log('  updater got', c); return c + 1; });
  set((c) => { console.log('  updater got', c); return c + 1; });
});
console.log('one render later, count =', r.text());

console.log('-- replace, then transform --');
await r.act(() => {
  set(5);
  set((c) => { console.log('  updater got', c); return c + 1; });
});
console.log('one render later, count =', r.text());`,
    intro: {
      key: 'r-batch.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the add-three button', fileLabel: 'stepper.jsx',
      version: 2,
      paras: P([
        "`Stepper` sells by the crate: `addThree` calls `setQty(qty + 1)` three times and moves the count by one. All three calls read this render's `qty`, so the queue holds the same replacement value three times.",
        "Rewrite the updates as updaters so each builds on the last. The tests mix `addThree` and `addOne` inside one event — every update that derives from previous state must compose — and one event must still cost exactly one render.",
        "This runs on real React, so the batching is React's own. `clicks(r, 'three', 'one')` fires both buttons inside a single `act()` — one event — and `stats.mark()` is how the tests count the renders it cost.",
      ]),
      stub: RENDER_METER + `

function makeStepper(stats) {
  return function Stepper() {
    stats.mark();
    const [qty, setQty] = React.useState(0);
    const addOne = () => setQty(qty + 1);
    const addThree = () => {
      setQty(qty + 1); // all three read the same qty --
      setQty(qty + 1); // the queue holds [1, 1, 1],
      setQty(qty + 1); // and the fold ends at 1
    };
    return (
      <p>
        qty: {qty}
        <button name="one" onClick={addOne} />
        <button name="three" onClick={addThree} />
      </p>
    );
  };
}`,
      solution: RENDER_METER + `

function makeStepper(stats) {
  return function Stepper() {
    stats.mark();
    const [qty, setQty] = React.useState(0);
    const addOne = () => setQty((q) => q + 1);
    const addThree = () => {
      setQty((q) => q + 1); // each updater transforms
      setQty((q) => q + 1); // the previous queue result:
      setQty((q) => q + 1); // 1, 2, 3
    };
    return (
      <p>
        qty: {qty}
        <button name="one" onClick={addOne} />
        <button name="three" onClick={addThree} />
      </p>
    );
  };
}`,
      tests: [
        T('addOne increments', "const s = makeStats(); const r = render(makeStepper(s)); await clicks(r, 'one'); assertEqual(r.text(), 'qty: 1');"),
        T('addThree adds three', "const s = makeStats(); const r = render(makeStepper(s)); await clicks(r, 'three'); assertEqual(r.text(), 'qty: 3');"),
        T('two addThree in one event add six', "const s = makeStats(); const r = render(makeStepper(s)); await clicks(r, 'three', 'three'); assertEqual(r.text(), 'qty: 6');"),
        T('addThree then addOne in one event add four', "const s = makeStats(); const r = render(makeStepper(s)); await clicks(r, 'three', 'one'); assertEqual(r.text(), 'qty: 4');"),
        T('one event costs one render', "const s = makeStats(); const r = render(makeStepper(s)); const before = s.renders(); await clicks(r, 'three'); assertEqual(s.renders() - before, 1, 'renders for the event');"),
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
          "This is real React. Each `click` fires one button's handler inside a single `act()`, so everything that handler queues is one event; the component logs every time it runs, and `r.text()` is what it rendered.",
        ]),
        version: 2,
        code: `function Counter() {
  const [n, setN] = React.useState(0);
  console.log('render, n =', n);
  const three = () => {
    setN(n + 1);
    setN(n + 1);
    setN(n + 1);
    console.log('inside the event, n is still', n);
  };
  const updaters = () => {
    setN((x) => x + 1);
    setN((x) => x + 1);
  };
  const mixed = () => {
    setN(10);
    setN((x) => x + 1);
  };
  return (
    <p>
      n = {n}
      <button name="three" onClick={three} />
      <button name="updaters" onClick={updaters} />
      <button name="mixed" onClick={mixed} />
    </p>
  );
}

const r = render(<Counter />);
const click = (name) => r.act(() => r.root.findByProps({ name: name }).props.onClick());
await click('three');
console.log('after:', r.text());
await click('updaters');
console.log('after updaters:', r.text());
await click('mixed');
console.log('replace then transform:', r.text());`,
        expected: ['render, n = 0', 'inside the event, n is still 0', 'render, n = 1', 'after: n = 1', 'render, n = 3', 'after updaters: n = 3', 'render, n = 11', 'replace then transform: n = 11'],
        tests: [],
        hints: [
          H('Nudge', ["Count the `render, n =` lines: one per event, not one per `setN`. And the log at the end of `three` reads the `n` its own render handed it — has anything replaced that yet?"]),
          H('Approach', ["Event one queues `1, 1, 1` — three replacements, all computed from `n = 0` — and one render folds them to 1; the handler's own log runs before that render. Event two queues two transforms: 3. Event three queues a replacement, then a transform: 10, then 11."]),
          H('Solution', ["Three events, three renders — never one per `setN`. Values replace, updaters transform, and the `n` a handler can see stays this render's until the next one commits."],
            `render, n = 0
inside the event, n is still 0
render, n = 1
after: n = 1
render, n = 3
after updaters: n = 3
render, n = 11
replace then transform: n = 11`),
        ],
      },
      {
        key: 'r-batch.v2', kind: 'write', kindLabel: 'implement', title: 'Write: a tally that composes', fileLabel: 'tally.jsx',
        version: 2,
        paras: P([
          "Implement the component returned by `makeTally(stats)`: state `count` starting at 0, rendered as `count: N`, with an `add(n)` each button hands its own amount to. Keep the `stats.mark()` call at the top of the body — the tests meter renders per event.",
          "The contract with teeth: several buttons clicked inside one event must all land — `clicks(r, '2', '3')` ends at 5 — and one event pays exactly one render. Queue transforms, not replacements.",
        ]),
        stub: RENDER_METER + `

function makeTally(stats) {
  return function Tally() {
    stats.mark();
    // state: a count starting at 0, rendered where the 0 is now.
    // add(n) must queue an update that composes with the other
    // updates queued in the same event.
    const add = (n) => {};
    return (
      <p>
        count: 0
        <button name="1" onClick={() => add(1)} />
        <button name="2" onClick={() => add(2)} />
        <button name="3" onClick={() => add(3)} />
        <button name="5" onClick={() => add(5)} />
      </p>
    );
  };
}`,
        solution: RENDER_METER + `

function makeTally(stats) {
  return function Tally() {
    stats.mark();
    const [count, setCount] = React.useState(0);
    const add = (n) => setCount((c) => c + n);
    return (
      <p>
        count: {count}
        <button name="1" onClick={() => add(1)} />
        <button name="2" onClick={() => add(2)} />
        <button name="3" onClick={() => add(3)} />
        <button name="5" onClick={() => add(5)} />
      </p>
    );
  };
}`,
        tests: [
          T('add(1) lands', "const s = makeStats(); const r = render(makeTally(s)); await clicks(r, '1'); assertEqual(r.text(), 'count: 1');"),
          T('add(5) adds five', "const s = makeStats(); const r = render(makeTally(s)); await clicks(r, '5'); assertEqual(r.text(), 'count: 5');"),
          T('add(2) then add(3) in one event reach 5', "const s = makeStats(); const r = render(makeTally(s)); await clicks(r, '2', '3'); assertEqual(r.text(), 'count: 5');"),
          T('three add(1) in one event reach 3', "const s = makeStats(); const r = render(makeTally(s)); await clicks(r, '1', '1', '1'); assertEqual(r.text(), 'count: 3');"),
          T('separate events accumulate', "const s = makeStats(); const r = render(makeTally(s)); await clicks(r, '2'); await clicks(r, '3'); assertEqual(r.text(), 'count: 5');"),
          T('one event costs one render', "const s = makeStats(); const r = render(makeTally(s)); const before = s.renders(); await clicks(r, '2', '3'); assertEqual(s.renders() - before, 1, 'renders for the event');"),
        ],
        hints: [
          H('Nudge', ["If two clicks land in the same event, the second `add` cannot read the first's result out of `count` — the fold has not happened yet. Where does the running value live?"]),
          H('Approach', ["`useState(0)` for the count, and render it instead of the literal `0`. In `add`, queue a transform: `setCount((c) => c + n)` — `c` is the previous queue result, `n` rides in on the argument."]),
          H('Solution', ["`setCount(count + n)` passes the single-click tests and folds multi-click events to the last replacement — the composing tests exist to kill exactly that."],
            `function makeTally(stats) {
  return function Tally() {
    stats.mark();
    const [count, setCount] = React.useState(0);
    const add = (n) => setCount((c) => c + n);
    return (
      <p>
        count: {count}
        <button name="1" onClick={() => add(1)} />
        <button name="2" onClick={() => add(2)} />
        <button name="3" onClick={() => add(3)} />
        <button name="5" onClick={() => add(5)} />
      </p>
    );
  };
}`),
        ],
      },
      {
        key: 'r-batch.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: one event, two update styles', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "This is real React. One click queues six updates across two pieces of state — three plain values for `a`, three updaters for `b` — and `act` folds all of it into a single render.",
        ]),
        version: 2,
        code: `function Panel() {
  const [a, setA] = React.useState(0);
  const [b, setB] = React.useState(0);
  console.log('render, a =', a, 'b =', b);
  const bump = () => {
    setA(a + 1); setA(a + 1); setA(a + 1);
    setB((x) => x + 1); setB((x) => x + 1); setB((x) => x + 1);
  };
  return (
    <p>
      a = {a}, b = {b}
      <button onClick={bump} />
    </p>
  );
}

const r = render(<Panel />);
await r.act(() => r.find('button').props.onClick());
console.log('after one event:', r.text());`,
        expected: ['render, a = 0 b = 0', 'render, a = 1 b = 3', 'after one event: a = 1, b = 3'],
        tests: [],
        hints: [
          H('Nudge', ["All three `setA` calls read the same `a` from this render's closure. All three `setB` calls are updaters. Fold each queue by itself before combining."]),
          H('Approach', ["Six queued updates, one render: `setA` queues `[1, 1, 1]` — three replacements computed from the same stale `a = 0` — folding to 1. `setB` queues three transforms on top of 0, folding to 3."]),
          H('Solution', ["Three direct calls collapse to the value they all compute once; three updaters compose into three real steps — in the same single render."],
            `render, a = 0 b = 0
render, a = 1 b = 3
after one event: a = 1, b = 3`),
        ],
      },
      {
        key: 'r-batch.v4', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: one flush or three', fileLabel: 'read-only',
        paras: P([
          "Batching on its own, with React stripped out. The same three `setCount(count + 1)` calls, written the same way, computed from the same live `count` — the only difference is where the fold happens.",
          "Read both, then commit to the one claim that holds. Note that neither version uses an updater; that variable is deliberately held still.",
        ]),
        a: {
          label: 'version A — one event, one flush',
          code: `let count = 0;
const queue = [];
const setCount = (u) => queue.push(u);
const flush = () => {
  queue.forEach((u) => { count = typeof u === 'function' ? u(count) : u; });
  queue.length = 0;
};

// one handler: three calls, then the render
setCount(count + 1); setCount(count + 1); setCount(count + 1);
flush();
console.log('count =', count);`,
        },
        b: {
          label: 'version B — three events, three flushes',
          code: `let count = 0;
const queue = [];
const setCount = (u) => queue.push(u);
const flush = () => {
  queue.forEach((u) => { count = typeof u === 'function' ? u(count) : u; });
  queue.length = 0;
};

// three separate events, each rendering before the next
setCount(count + 1); flush();
setCount(count + 1); flush();
setCount(count + 1); flush();
console.log('count =', count);`,
        },
        options: [
          O('a1-b3', "A prints `count = 1` and B prints `count = 3`. In A all three calls read the same `count` before any flush, so they queue the same value three times; in B each flush updates `count` before the next call reads it.", true),
          O('same3', "Both print `count = 3`. Three calls to `setCount` queue three separate updates in both versions, and folding three increments reaches 3 either way."),
          O('same1', "Both print `count = 1`. `count + 1` is computed from the same starting value in both, and a fold by replacement keeps only the last update regardless of how many flushes there were."),
          O('a-loses', "A prints `count = 1` because two of its three updates are discarded when the queue is folded, and B prints `count = 3` because each update gets its own queue rather than sharing one."),
        ],
        explain: D([
          "This is what batching *is*: several updates queued from one event, folded into one render. It is not a bug and it is not lossy — the three entries in A's queue are all present, they are all the number `1`, and replacing three times with `1` lands on `1`.",
          "They are all `1` because `count + 1` is evaluated at the moment `setCount` is called, and in A no flush has happened yet, so all three calls read `count` as `0`. B interleaves a flush between the calls, so the second call reads `1` and the third reads `2`. The expression is identical; what differs is the value it sees.",
          "The `a-loses` option gets A's number right and the reason wrong, which is the misreading worth killing. Nothing is discarded — try changing A's three calls to `setCount(count + 1)`, `setCount(count + 5)`, `setCount(count + 9)` and the fold lands on `9`, the last one, not on some merged total. \"Last write wins\" is different from \"updates were dropped,\" and only the first explains what you will see.",
          "The practical consequence: you can never read your own update back within the same event, because the value you are reading is this render's snapshot and the render hasn't happened. If the next state depends on the previous one, queue a function and let the fold supply it.",
        ], `setCount(count + 1); // computed now, from this render's snapshot
setCount((c) => c + 1); // computed during the fold, from the running value`),
        tests: [],
        hints: [
          H('Nudge', ["Write down the three values that get pushed into `queue` in each version. In one of them all three are the same number."]),
          H('Approach', ["`count + 1` is evaluated when `setCount` is called, not when the queue is folded. A calls all three before flushing, so all three read `count = 0` and push `1`. B flushes between calls, so `count` has already moved by the time the next expression is evaluated."]),
          H('Solution', ["The claim that holds is the first: A lands on 1 and B on 3, because A's three calls all read the same pre-flush value. Nothing was discarded — the three queued updates were simply the same number."]),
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
      runtime: 'react',
      tags: ['react', 'useRef', 'useState'],
    },
    lessonTitle: 'Three kinds of box',
    orientation: ORI({
      hook: 'You kept a value in a local and it vanished on the next render. You moved it into state and got a render loop. Neither box was the one you wanted.',
      what: 'There are three places to keep a value in a component, and two questions sort them: does it survive the next render, and does writing to it cause one?',
      terms: [
        ['ref', 'The box `useRef` hands you. It survives renders, and writing to `.current` does not schedule one.'],
        ['re-render', 'A fresh call of the component function. Locals declared in the body do not survive it.'],
        ['mutable box', 'An object you are meant to write into, as opposed to state, which you replace.'],
      ],
    }),
    lessonBody: L([
      { model: "Two questions sort every value: does it survive the next render, and does writing to it cause a render? Local: no/no. State: yes/yes. Ref: yes/no — and that second no is the trap." },
      "The trap is that second `no`. A ref updates the instant you write to it — `ref.current = x` is a plain assignment, no queue and no fold — and React is never told, so nothing on screen moves. Every ref bug lives in that gap between what the value is and what was last rendered:",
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
    example: `// The three boxes, in one real component.
let poke, bump;

function Boxes() {
  const ref = React.useRef(0); // survives renders, silent when written
  const [state, setState] = React.useState(0);
  let local = 0; // rebuilt from scratch every render
  ref.current += 1;
  local += 1;
  poke = () => { ref.current += 10; };
  bump = () => setState((s) => s + 1);
  console.log('render: local =', local, '| ref.current =', ref.current, '| state =', state);
  return <p>state = {state}</p>;
}

const r = render(<Boxes />);
await r.update(<Boxes />); // a plain re-render: the ref remembers, the local starts over
poke();
console.log('poked the ref; nothing re-rendered');
await r.act(() => bump()); // the only write that schedules a render`,
    intro: {
      key: 'r-ref.intro', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the silent click counter', fileLabel: 'clicks.jsx',
      version: 2,
      paras: P([
        "`Clicks` counts clicks and renders the count. The number genuinely moves — log `count.current` and watch — but the label is stuck at `clicks: 0` through every test.",
        "The arithmetic is fine. Ask which box the count lives in, and what that box refuses to do. Fix the storage; leave the markup alone.",
        "This runs on real React. `clicks(r, 'count')` fires the button inside an `act()`, and `r.text()` is what the component rendered.",
      ]),
      stub: RENDER_METER + `

function Clicks() {
  const count = React.useRef(0);
  const click = () => { count.current += 1; };
  return (
    <p>
      clicks: {count.current}
      <button name="count" onClick={click} />
    </p>
  );
}`,
      solution: RENDER_METER + `

function Clicks() {
  const [count, setCount] = React.useState(0);
  const click = () => setCount((c) => c + 1);
  return (
    <p>
      clicks: {count}
      <button name="count" onClick={click} />
    </p>
  );
}`,
      tests: [
        T('starts at zero', "const r = render(<Clicks />); assertEqual(r.text(), 'clicks: 0');"),
        T('one click shows one', "const r = render(<Clicks />); await clicks(r, 'count'); assertEqual(r.text(), 'clicks: 1');"),
        T('clicks accumulate', "const r = render(<Clicks />); await clicks(r, 'count'); await clicks(r, 'count'); await clicks(r, 'count'); assertEqual(r.text(), 'clicks: 3');"),
        T('two instances count separately', "const a = render(<Clicks />); const b = render(<Clicks />); await clicks(a, 'count'); assertEqual(a.text(), 'clicks: 1', 'clicked instance'); assertEqual(b.text(), 'clicks: 0', 'untouched instance');"),
      ],
      hints: [
        H('Nudge', ["Add `console.log(count.current)` inside `click`. It prints 1, 2, 3 — so what never happens after those writes?"]),
        H('Approach', ["A ref is the silent box: writing `current` schedules nothing, so the body never re-runs and the markup is never rebuilt. Rendered values live in state — swap the ref for `useState` and go through the setter."]),
        H('Solution', ["State makes the write loud: the setter queues a render, the body re-runs, and the number in the output is rebuilt from the new value."],
          `function Clicks() {
  const [count, setCount] = React.useState(0);
  const click = () => setCount((c) => c + 1);
  return (
    <p>
      clicks: {count}
      <button name="count" onClick={click} />
    </p>
  );
}`),
      ],
    },
    variants: [
      {
        key: 'r-ref.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: three boxes, one component', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "This is real React. `useRef` hands back the same `{ current }` box every render, and `r.update(<Widget />)` is a parent-driven re-render with nothing changed — the same component instance, so its hooks survive. Watch which numbers survive, and which writes cause a render at all.",
        ]),
        version: 2,
        code: `function Widget() {
  const renders = React.useRef(0);
  renders.current += 1;
  let local = 0;
  local += 1;
  const [v, setV] = React.useState('a');
  console.log('render ' + renders.current + ': local =', local, 'v =', v);
  return (
    <p>
      v = {v}
      <button name="bumpRef" onClick={() => { renders.current += 100; }} />
      <button name="setV" onClick={() => setV('b')} />
    </p>
  );
}

const r = render(<Widget />);
const click = (name) => r.act(() => r.root.findByProps({ name: name }).props.onClick());
await click('bumpRef');
console.log('after bumpRef: nothing re-rendered');
await click('setV');
await r.update(<Widget />);`,
        expected: ['render 1: local = 1 v = a', 'after bumpRef: nothing re-rendered', 'render 102: local = 1 v = b', 'render 103: local = 1 v = b'],
        tests: [],
        hints: [
          H('Nudge', ["Three boxes: `renders` (a ref), `local`, and `v` (state). Which write in the script is the only one that does not cause a render?"]),
          H('Approach', ["`bumpRef` writes the ref: silent, no render line — but the `+100` is not lost. `setV` renders: the ref shows 1 + 100 + 1 = 102 and the local rebuilds to 1. `update` renders the same instance once more: 103."]),
          H('Solution', ["The ref accumulates across renders (1, 102, 103), and mutating it never triggers a render on its own; the local is 1 every single time; only `setV` and the `update` run the body."],
            `render 1: local = 1 v = a
after bumpRef: nothing re-rendered
render 102: local = 1 v = b
render 103: local = 1 v = b`),
        ],
      },
      {
        key: 'r-ref.v2', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the amnesiac tracker', fileLabel: 'tracker.jsx',
        version: 2,
        paras: P([
          "`Tracker` should show the value and the one before it: hand it `n = 1` after `0` and it should read `n=1 prev=0`. It always reads `prev=null` — the previous value is kept in a plain local, and locals are rebuilt from scratch on every render.",
          "The effect already runs at the right moments: after the commit, only when `n` changed. Give it a box that survives renders without causing one. State is the wrong box here — recording in state schedules another render that publishes the value it just recorded, so the label reports the current `n` twice and the render meter counts double.",
          "This runs on real React. `mountTracker(stats)` renders it and hands back `send`, so `await t.send({ n: 1 })` re-renders it with that prop patched.",
        ]),
        stub: TRACKER_MOUNT + `

function Tracker({ stats, n }) {
  stats.mark();
  let prev = null; // rebuilt as null on every render
  React.useEffect(() => {
    prev = n; // records into a box that dies with this render
  }, [n]);
  return <p>{'n=' + n + ' prev=' + prev}</p>;
}`,
        solution: TRACKER_MOUNT + `

function Tracker({ stats, n }) {
  stats.mark();
  const prev = React.useRef(null); // survives renders, never causes one
  React.useEffect(() => {
    prev.current = n; // records after the render committed
  }, [n]);
  return <p>{'n=' + n + ' prev=' + prev.current}</p>;
}`,
        tests: [
          T('first render has no previous', "const s = makeStats(); const t = mountTracker(s); assertEqual(t.r.text(), 'n=0 prev=null');"),
          T('one change shows the old value', "const s = makeStats(); const t = mountTracker(s); await t.send({ n: 1 }); assertEqual(t.r.text(), 'n=1 prev=0');"),
          T('tracks across changes', "const s = makeStats(); const t = mountTracker(s); await t.send({ n: 1 }); await t.send({ n: 5 }); assertEqual(t.r.text(), 'n=5 prev=1');"),
          T('recording costs no extra renders', "const s = makeStats(); const t = mountTracker(s); await t.send({ n: 1 }); assertEqual(s.renders(), 2, 'mount plus one change');"),
        ],
        hints: [
          H('Nudge', ["How many times does `let prev = null` execute? Once per what?"]),
          H('Approach', ["`useRef(null)` is the box that survives without re-rendering: write `prev.current` in the effect, read `prev.current` in the output. The rendered value is the old one because the render reads the ref before the effect overwrites it."]),
          H('Solution', ["Storing `prev` in state does not merely cost renders, it destroys the item: `setPrev(n)` schedules a pass that renders `prev` equal to `n`, so the output reads `n=1 prev=1` and the meter reads 4 instead of 2. The ref works precisely because writing it is invisible."],
            `function Tracker({ stats, n }) {
  stats.mark();
  const prev = React.useRef(null); // survives renders, never causes one
  React.useEffect(() => {
    prev.current = n; // records after the render committed
  }, [n]);
  return <p>{'n=' + n + ' prev=' + prev.current}</p>;
}`),
        ],
      },
      {
        key: 'r-ref.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: a poke and a bump', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "This is real React. `Panel` logs its own render every time its body runs, and publishes its ref and its two handlers so the script can reach them. `poke` mutates the ref directly; `bump` goes through `setState`. Watch which one adds a new render line — and what `r.text()`, the rendered output, says in the meantime.",
        ]),
        version: 2,
        code: `let box, poke, bump;

function Panel() {
  const [state, setState] = React.useState(0);
  box = React.useRef(0);
  poke = () => { box.current += 1; };
  bump = () => setState((s) => s + 1);
  console.log('render: ref =', box.current, 'state =', state);
  return <p>state = {state}</p>;
}

const r = render(<Panel />);
poke();
poke();
console.log('after two pokes: ref =', box.current, '| rendered:', r.text());
await r.act(() => bump());
console.log('after one bump: ref =', box.current, '| rendered:', r.text());`,
        expected: ['render: ref = 0 state = 0', 'after two pokes: ref = 2 | rendered: state = 0', 'render: ref = 2 state = 1', 'after one bump: ref = 2 | rendered: state = 1'],
        tests: [],
        hints: [
          H('Nudge', ["Count the `render:` lines — one per body run, not one per write. `poke` writes `box.current` twice. Does either write get one?"]),
          H('Approach', ["`box` is the same object every render, so reading `box.current` after a poke sees the mutation immediately — no render required. But nothing about that write is loud: no new `render:` line, and the rendered output cannot have moved either. `bump` goes through `setState`, which does schedule a render, and the body re-runs and re-logs."]),
          H('Solution', ["Two pokes move the ref with zero renders; one bump moves the state with exactly one. The ref's new value only reaches the log because the script reads the box directly — the render never carried it."],
            `render: ref = 0 state = 0
after two pokes: ref = 2 | rendered: state = 0
render: ref = 2 state = 1
after one bump: ref = 2 | rendered: state = 1`),
        ],
      },
      {
        key: 'r-ref.v4', kind: 'write', kindLabel: 'implement', title: 'Write: two tallies, one loud and one silent', fileLabel: 'tallies.jsx',
        version: 2,
        paras: P([
          "Implement the component returned by `makeTallies(stats)`. It renders `shown: N silent: N` and carries two buttons: `bump` increases the shown tally and must cause a render; `note` increases the silent tally and must cause **no** render at all.",
          "The silent tally therefore appears in the output as of the render that produced it — because nothing re-rendered to publish a newer one, that is the only honest thing it could show.",
          "Keep the `stats.mark()` call at the top of the body; the tests meter renders and will catch a silent tally that isn't silent.",
        ]),
        stub: RENDER_METER + `

function makeTallies(stats) {
  return function Tallies() {
    stats.mark();
    const [shown, setShown] = React.useState(0);
    const [silent, setSilent] = React.useState(0); // wrong box: writing this renders
    return (
      <p>
        shown: {shown} silent: {silent}
        <button name="bump" onClick={() => setShown((n) => n + 1)} />
        <button name="note" onClick={() => setSilent((n) => n + 1)} />
      </p>
    );
  };
}`,
        solution: RENDER_METER + `

function makeTallies(stats) {
  return function Tallies() {
    stats.mark();
    const [shown, setShown] = React.useState(0);
    const silent = React.useRef(0); // survives renders, never causes one
    return (
      <p>
        shown: {shown} silent: {silent.current}
        <button name="bump" onClick={() => setShown((n) => n + 1)} />
        <button name="note" onClick={() => { silent.current += 1; }} />
      </p>
    );
  };
}`,
        tests: [
          T('both tallies start at zero', "const s = makeStats(); const r = render(makeTallies(s)); assertEqual(r.text(), 'shown: 0 silent: 0');"),
          T('bump raises the shown tally', "const s = makeStats(); const r = render(makeTallies(s)); await clicks(r, 'bump'); assertEqual(r.text(), 'shown: 1 silent: 0');"),
          T('bump costs exactly one render', "const s = makeStats(); const r = render(makeTallies(s)); const before = s.renders(); await clicks(r, 'bump'); assertEqual(s.renders() - before, 1);"),
          T('note costs no render at all', "const s = makeStats(); const r = render(makeTallies(s)); const before = s.renders(); await clicks(r, 'note', 'note'); assertEqual(s.renders() - before, 0);"),
          T('the silent tally is published by the next render', "const s = makeStats(); const r = render(makeTallies(s)); await clicks(r, 'note', 'note', 'note'); await clicks(r, 'bump'); assertEqual(r.text(), 'shown: 1 silent: 3');"),
          T('the two tallies do not interfere', "const s = makeStats(); const r = render(makeTallies(s)); await clicks(r, 'note'); await clicks(r, 'bump'); await clicks(r, 'bump'); assertEqual(r.text(), 'shown: 2 silent: 1');"),
          T('two components keep separate boxes', "const a = makeStats(), b = makeStats(); const ra = render(makeTallies(a)); const rb = render(makeTallies(b)); await clicks(ra, 'note', 'bump'); await clicks(rb, 'bump'); assertEqual(ra.text(), 'shown: 1 silent: 1', 'a'); assertEqual(rb.text(), 'shown: 1 silent: 0', 'b');"),
        ],
        hints: [
          H('Nudge', ["Two questions sort the boxes: does it survive the next render, and does writing it cause one? Write down the answers you need for each tally, then pick."]),
          H('Approach', ["`shown` needs survive-yes / render-yes — that is `useState`. `silent` needs survive-yes / render-no, which only `useRef` gives you. A plain local would be silent but would reset every render, so it fails the accumulation test."]),
          H('Solution', ["`useRef(0)` for the silent tally, mutated directly in `note`. Render `silent.current` — a number — rather than the ref object, so the output stays a snapshot of that render."],
            `const silent = React.useRef(0);
return (
  <p>
    shown: {shown} silent: {silent.current}
    <button name="bump" onClick={() => setShown((n) => n + 1)} />
    <button name="note" onClick={() => { silent.current += 1; }} />
  </p>
);`),
        ],
        debrief: D([
          "The same silence can be bought with `useState` — by never calling the setter. A lazy initializer creates one mutable box on mount and hands back the *same object* on every render; mutating a field on it changes nothing React is watching, so no render is scheduled. It passes this suite exactly like the ref version.",
          "This is worth writing once and then never again, because it shows what a ref actually is: a state slot with the setter amputated. That is also the argument against it. `useRef` announces \"this value is deliberately outside the render cycle\" in its name; `const [silent] = useState(() => ({ n: 0 }))` announces the opposite and relies on every future reader noticing the missing setter. Same behaviour, worse signal.",
          "Whichever box you pick, render the value and not the container — `silent.current`, `silent.n` — so the output stays a snapshot of that render. Handing the live object to a child lets it read a number React never scheduled a render for, and nothing in the dependency system will ever tell you the screen has drifted from it.",
        ], RENDER_METER + `

function makeTallies(stats) {
  return function Tallies() {
    stats.mark();
    const [shown, setShown] = React.useState(0);
    // one mutable box, created on mount; the setter is deliberately unused
    const [silent] = React.useState(() => ({ n: 0 }));
    return (
      <p>
        shown: {shown} silent: {silent.n}
        <button name="bump" onClick={() => setShown((n) => n + 1)} />
        <button name="note" onClick={() => { silent.n += 1; }} />
      </p>
    );
  };
}`),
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
      runtime: 'react',
      tags: ['react', 'useEffect', 'cleanup'],
    },
    lessonTitle: 'Cleanup pairs with its own render',
    orientation: ORI({
      hook: 'A prop changed and you ended up with two live subscriptions instead of one. Or a listener kept firing after the component was gone.',
      what: 'Whatever an effect returns is its cleanup, and React runs it paired with the render that produced it: the old cleanup goes first, then the new setup. Nothing is left to guess about which subscription is being released.',
      terms: [
        ['cleanup', 'The function an effect returns. React calls it before the next run of that effect, and once more at unmount.'],
        ['unmount', 'The moment the component is removed. Every effect that is still set up gets its cleanup call here.'],
        ['subscription', 'Anything acquired that has to be released: a listener, a timer, an open socket.'],
      ],
    }),
    lessonBody: L([
      { model: "The cleanup is born in the same render as its setup — same closure, same values — so it releases exactly what that run acquired, right before the next run or at unmount." },
      "The order is what makes it safe: the old cleanup runs before the new setup, never after. Reverse those two and a re-subscribe would tear down the subscription it had just opened, which is exactly what you get from hand-rolling this with a flag instead of a return value. Predict all four lines, then reveal:",
      { code: `function Room({ room }) {
  React.useEffect(() => {
    console.log('subscribe', room);
    return () => console.log('unsubscribe', room); // closes over THIS room
  }, [room]);
  return <p>{room}</p>;
}

const r = render(Room, { room: 'lobby' });
await r.update(Room, { room: 'general' }); // dep changed: cleanup, then setup
await r.unmount();`,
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
    example: `// React's contract for one effect, run by React.
let live = 0;

function Session({ n }) {
  React.useEffect(() => {
    live += 1;
    console.log('setup', n, '-> live:', live);
    return () => {
      live -= 1;
      console.log('cleanup', n, '-> live:', live);
    };
  }, [n]);
  return <p>session {n}</p>;
}

const r = render(Session, { n: 1 });      // mount: setup after the first render
await r.update(Session, { n: 2 });        // dep changed: cleanup 1 BEFORE setup 2
await r.update(Session, { n: 3 });
await r.unmount();                        // unmount: the last cleanup
console.log('after unmount, live:', live);`,
    intro: {
      key: 'r-cleanup.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the leaking room switcher', fileLabel: 'chat.jsx',
      version: 2,
      paras: P([
        "`Chat` connects to the current room whenever `room` changes. Switching opens the next connection without closing the last: the effect acquires and never releases, so live connections stack and unmount abandons them all.",
        "`connect` already returns the matching disconnect. Hand it to React so it runs before every re-run and at unmount. The tests meter live connections and total connects — reconnecting on bare re-renders fails too.",
        "This runs on real React. `mountChat(hub)` renders it and hands back `send`, so `await c.send({ room: 'dev' })` is a parent switching rooms and `await c.send({})` is a re-render that changes nothing.",
      ]),
      stub: CHAT_HUB + `

function Chat({ hub, room }) {
  React.useEffect(() => {
    hub.connect(room); // the disconnect it returns is thrown away
  }, [room]);
  return <p>room: {room}</p>;
}`,
      solution: CHAT_HUB + `

function Chat({ hub, room }) {
  React.useEffect(() => {
    return hub.connect(room); // React disconnects before the next run, and at unmount
  }, [room]);
  return <p>room: {room}</p>;
}`,
      tests: [
        T('mount opens one connection', "const h = makeHub(); mountChat(h); assertEqual(h.liveTotal(), 1);"),
        T('switching rooms keeps one live connection', "const h = makeHub(); const c = mountChat(h); await c.send({ room: 'dev' }); assertEqual(h.liveTotal(), 1, 'live connections');"),
        T('the survivor is the current room', "const h = makeHub(); const c = mountChat(h); await c.send({ room: 'dev' }); assertEqual(h.liveIn('dev'), 1, 'dev'); assertEqual(h.liveIn('general'), 0, 'general');"),
        T('three switches, one survivor', "const h = makeHub(); const c = mountChat(h); await c.send({ room: 'dev' }); await c.send({ room: 'ops' }); await c.send({ room: 'help' }); assertEqual(h.liveTotal(), 1, 'live connections');"),
        T('unmount disconnects', "const h = makeHub(); const c = mountChat(h); await c.send({ room: 'dev' }); await c.r.unmount(); assertEqual(h.liveTotal(), 0, 'live connections');"),
        T('bare rerenders do not reconnect', "const h = makeHub(); const c = mountChat(h); await c.send({}); await c.send({}); assertEqual(h.connects(), 1, 'total connects');"),
      ],
      hints: [
        H('Nudge', ["After `send({ room: 'dev' })`, how many disconnect functions has anyone ever called? Who was supposed to call them, and when?"]),
        H('Approach', ["Return the release: `return hub.connect(room)`. React pairs it with this run of the effect — before the next connect it disconnects the old room, and at unmount it disconnects the last one. Keep deps `[room]`: dropping them reconnects on every render, and the connect meter objects."]),
        H('Solution', ["One line: the acquire's return value goes back to React. The cleanup closes over this run's `room`, so it always disconnects the right one."],
          `React.useEffect(() => {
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
          "This is real React. Two effects: one keyed to `ch`, one mount-only. On a change, the due cleanups run first — each closing over its own render — then the new setups, in hook order; unmount runs every remaining cleanup.",
        ]),
        version: 2,
        code: `let swap;

function Feed() {
  const [ch, setCh] = React.useState('a');
  swap = setCh;
  React.useEffect(() => {
    console.log('subscribe', ch);
    return () => console.log('unsubscribe', ch);
  }, [ch]);
  React.useEffect(() => {
    console.log('online');
    return () => console.log('offline');
  }, []);
  return <p>channel: {ch}</p>;
}

const r = render(<Feed />);
console.log('-- swap to b --');
await r.act(() => swap('b'));
console.log('-- unmount --');
await r.unmount();`,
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
        key: 'r-cleanup.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the manual janitor', fileLabel: 'beacon.jsx',
        version: 2,
        paras: P([
          "`Beacon` announces presence on the current channel, and every switching test passes — move around all you like, exactly one announcement stays live. The unmount test fails: one announcement survives forever.",
          "The author does React's job by hand. Trace when the manual release runs, and find the moment that schedule can never cover. The fix deletes code; `makeBus` stays as is.",
          "This runs on real React. `mountBeacon(bus)` renders it and hands back `send`, so `await p.send({ channel: 'dev' })` moves the beacon and `await p.r.unmount()` tears it down.",
        ]),
        stub: PRESENCE_BUS + `

function Beacon({ bus, channel }) {
  const drop = React.useRef(null);
  React.useEffect(() => {
    if (drop.current) drop.current();
    drop.current = bus.announce(channel);
  }, [channel]);
  return <p>on {channel}</p>;
}`,
        solution: PRESENCE_BUS + `

function Beacon({ bus, channel }) {
  React.useEffect(() => {
    return bus.announce(channel);
  }, [channel]);
  return <p>on {channel}</p>;
}`,
        tests: [
          T('announces on mount', "const b = makeBus(); mountBeacon(b); assertDeepEqual(b.live(), ['lobby']);"),
          T('moving replaces the announcement', "const b = makeBus(); const p = mountBeacon(b); await p.send({ channel: 'dev' }); assertDeepEqual(b.live(), ['dev']);"),
          T('moving back replaces it again', "const b = makeBus(); const p = mountBeacon(b); await p.send({ channel: 'dev' }); await p.send({ channel: 'lobby' }); assertDeepEqual(b.live(), ['lobby']);"),
          T('unmount goes silent', "const b = makeBus(); const p = mountBeacon(b); await p.send({ channel: 'dev' }); await p.r.unmount(); assertDeepEqual(b.live(), []);"),
        ],
        hints: [
          H('Nudge', ["List the moments a live announcement must be released. The `if (drop.current)` line covers which of them — and misses which?"]),
          H('Approach', ["Manual release-at-next-run rebuilds half of React's schedule and skips unmount entirely: nothing ever calls the last disposer. Return the release from the effect and delete the ref — React runs it before each re-run and at unmount."]),
          H('Solution', ["Three lines shorter and unmount-safe. If the effect returns the release, the 'call the old one first' bookkeeping is React's job again."],
            `function Beacon({ bus, channel }) {
  React.useEffect(() => {
    return bus.announce(channel);
  }, [channel]);
  return <p>on {channel}</p>;
}`),
        ],
      },
      {
        key: 'r-cleanup.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: two orders for tearing down and setting up', fileLabel: 'read-only',
        paras: P([
          "Two effects are due on the same render, so each one has a cleanup to run and a setup to run. The only question is the order — modeled here with the framework stripped out.",
          "One of these is what React actually does. Read both, then commit to the one claim that holds, including why the difference is worth caring about.",
        ]),
        a: {
          label: 'version A — all cleanups, then all setups',
          code: `const log = [];
const effects = [
  { name: 'A', cleanup: () => log.push('cleanup A'), setup: () => log.push('setup A') },
  { name: 'B', cleanup: () => log.push('cleanup B'), setup: () => log.push('setup B') },
];

effects.forEach((e) => e.cleanup());
effects.forEach((e) => e.setup());

console.log(log.join(' | '));`,
        },
        b: {
          label: 'version B — each effect torn down and set up in turn',
          code: `const log = [];
const effects = [
  { name: 'A', cleanup: () => log.push('cleanup A'), setup: () => log.push('setup A') },
  { name: 'B', cleanup: () => log.push('cleanup B'), setup: () => log.push('setup B') },
];

effects.forEach((e) => { e.cleanup(); e.setup(); });

console.log(log.join(' | '));`,
        },
        options: [
          O('a-is-react', "A is React's order: every due cleanup runs before any setup does, so an effect's setup can assume the whole previous render's effects have already released what they held.", true),
          O('b-is-react', "B is React's order: each effect is a self-contained unit, so React finishes with one before touching the next, keeping every resource's teardown next to its own setup."),
          O('same-log', "Both produce the same log. `forEach` visits the effects in hook order either way, and both cleanups and both setups run exactly once, so the four lines come out in the same sequence."),
          O('order-irrelevant', "The difference is real but never observable. Cleanups and setups touch independent resources by construction, so no program can tell the two orders apart."),
        ],
        explain: D([
          "A prints `cleanup A | cleanup B | setup A | setup B`; B prints `cleanup A | setup A | cleanup B | setup B`. React does A: it collects every effect whose deps changed, runs all of their cleanups in hook order, and only then runs all of their setups in hook order.",
          "The reason is the guarantee it buys. Under A, any setup can assume the entire previous render has let go of everything it held. Under B, `setup A` runs while `cleanup B` is still pending — so if both effects touch the same resource, A's new subscription is created while B's old one is still live, and for that instant the resource has two owners. Same code, same effects, and a duplicate-subscription bug that only exists in one of the two orders.",
          "The `order-irrelevant` option is the comfortable one and it is wrong for exactly the reason the ordering exists: effects that share a resource are common, not pathological. Two effects on the same socket, the same event target, the same third-party widget — that is the normal case in an app large enough to have this problem.",
          "The consequence for you as an author: never rely on one effect's setup having already run when another's cleanup runs. Within one render pass, the phases are separated, not the effects — cleanup is a phase and setup is a phase, and hook order only sorts within each.",
        ], `// React, on a render where both effects are due:
//   cleanup A -> cleanup B   (every teardown, hook order)
//   setup A   -> setup B     (then every setup, hook order)`),
        tests: [],
        hints: [
          H('Nudge', ["Write out the four lines each version produces. Then ask what is true at the moment `setup A` runs in each one."]),
          H('Approach', ["A separates the work into two phases — every cleanup, then every setup. B keeps each effect's pair together. Now imagine both effects subscribe to the same socket, and ask which order can leave two live subscriptions at once."]),
          H('Solution', ["The claim that holds is that A is React's order. The guarantee is that a setup never runs while another due effect's cleanup is still outstanding, which is what stops two effects sharing a resource from overlapping."]),
        ],
      },
      {
        key: 'r-cleanup.v4', kind: 'write', kindLabel: 'implement', title: 'Write: a subscription that never doubles up', fileLabel: 'feed.jsx',
        version: 2,
        paras: P([
          "Implement `Feed`. Its parent hands it a `bus` and a `topic` starting at `'a'`, and re-renders it with a new topic whenever the reader moves.",
          "An effect must keep the bus subscribed to exactly the current topic: subscribe on mount, and whenever `topic` changes, release the old subscription before taking the new one. Unmounting must leave nothing subscribed.",
          "`bus.live` is the list of open subscriptions and `bus.log` records every call in order — the tests read both. The bus and the mounter are a harness and stay as they are.",
        ]),
        stub: FEED_BUS + `

function Feed({ bus, topic }) {
  React.useEffect(() => {
    bus.subscribe(topic);
    // nothing releases this one
  }, [topic]);
  return <p>topic: {topic}</p>;
}`,
        solution: FEED_BUS + `

function Feed({ bus, topic }) {
  React.useEffect(() => {
    bus.subscribe(topic);
    return () => bus.unsubscribe(topic);
  }, [topic]);
  return <p>topic: {topic}</p>;
}`,
        tests: [
          T('mount opens one subscription', "const bus = createBus(); mountFeed(bus); assertDeepEqual(bus.live, ['a']);"),
          T('changing topic leaves exactly one open', "const bus = createBus(); const f = mountFeed(bus); await f.send({ topic: 'b' }); assertDeepEqual(bus.live, ['b']);"),
          T('the old topic is released before the new one is taken', "const bus = createBus(); const f = mountFeed(bus); await f.send({ topic: 'b' }); assertDeepEqual(bus.log, ['sub a', 'unsub a', 'sub b']);"),
          T('the release names the topic it acquired', "const bus = createBus(); const f = mountFeed(bus); await f.send({ topic: 'b' }); await f.send({ topic: 'c' }); assertDeepEqual(bus.log, ['sub a', 'unsub a', 'sub b', 'unsub b', 'sub c'], 'log'); assertDeepEqual(bus.live, ['c'], 'live');"),
          T('a re-render with no topic change does not resubscribe', "const bus = createBus(); const f = mountFeed(bus); await f.send({}); await f.send({}); assertDeepEqual(bus.log, ['sub a']);"),
          T('unmount leaves nothing subscribed', "const bus = createBus(); const f = mountFeed(bus); await f.send({ topic: 'b' }); await f.r.unmount(); assertDeepEqual(bus.live, [], 'live'); assertDeepEqual(bus.log, ['sub a', 'unsub a', 'sub b', 'unsub b'], 'log');"),
        ],
        hints: [
          H('Nudge', ["The effect acquires something. React has exactly one channel for giving it back, and it is the effect's return value."]),
          H('Approach', ["Return a function from the effect body: `return () => bus.unsubscribe(topic)`. React runs it before this effect's next run and again at unmount, so both the change case and the teardown case are covered by the same line."]),
          H('Solution', ["One returned arrow. Note that it closes over `topic` from the render that subscribed — which is exactly right, because that is the subscription it is releasing."],
            `React.useEffect(() => {
  bus.subscribe(topic);
  return () => bus.unsubscribe(topic);
}, [topic]);`),
        ],
        debrief: D([
          "The cleanup could read the topic out of a ref instead of closing over it, and that is almost always a mistake — but it is worth seeing why, because the instinct behind it (\"the closure might be stale\") is the one this whole track spends its time correcting. Here staleness is the feature. The cleanup's job is to release the subscription *this run acquired*, so it must see the value that run saw, not the newest one. A ref would hand it the new topic and it would unsubscribe from something it never opened.",
          "The version below makes the pairing explicit instead: capture what was acquired in a local, and release exactly that. It is the same behaviour with the dependence written down, and it is the shape to reach for when the setup computes something the teardown needs — a subscription handle, a timer id, an abort controller.",
          "The rule underneath: cleanup is scoped to its own effect run, not to the component. Anything the teardown needs should come from the setup that ran beside it, whether by closure or by a local the setup wrote. Reaching outside that pair for a \"current\" value is how you end up releasing the wrong resource.",
        ], FEED_BUS + `

function Feed({ bus, topic }) {
  React.useEffect(() => {
    const acquired = topic; // what this run took
    bus.subscribe(acquired);
    return () => bus.unsubscribe(acquired); // exactly that, given back
  }, [topic]);
  return <p>topic: {topic}</p>;
}`),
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
      runtime: 'react',
      tags: ['react', 'useMemo', 'memoization'],
    },
    lessonTitle: 'useMemo caches by deps',
    orientation: ORI({
      hook: 'You wrapped a child in `memo` and it re-rendered anyway. The prop was an object literal, rebuilt fresh in the parent on every render.',
      what: '`useMemo` trades a dependency comparison for a recompute. You are buying one of two things with it: work you get to skip, or a reference that stays the same so something downstream can trust it.',
      terms: [
        ['memoization', 'Caching a computed value against the inputs it was computed from, and recomputing only when those change.'],
      ],
    }),
    lessonBody: L([
      { model: "You are always buying one of two things: work you get to skip, or a reference that survives the next render. Buying neither means you are paying for a comparison and getting nothing." },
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
    example: `// One memo, watched across three renders.
const seen = [];
let bump, retune;

function Picker() {
  const [min, setMin] = React.useState(3);
  const [tick, setTick] = React.useState(0);
  bump = () => setTick((t) => t + 1);
  retune = setMin;
  const words = React.useMemo(() => {
    console.log('recompute for min =', min);
    return 'ant,bee,ox'.split(',').filter((s) => s.length >= min);
  }, [min]);
  seen.push(words);
  console.log('render', tick, '->', words.join('|'));
  return <p>{words.join('|')}</p>;
}

const r = render(<Picker />);
await r.act(() => bump()); // a render that changes nothing the memo reads
console.log('same reference:', Object.is(seen[0], seen[1]));
await r.act(() => retune(2));
console.log('same reference after a dep change:', Object.is(seen[1], seen[2]));`,
    intro: {
      key: 'r-memo.intro', kind: 'write', kindLabel: 'implement', title: 'Write: memoize the report summary', fileLabel: 'report.jsx',
      version: 2,
      paras: P([
        "`Report` derives a summary from `rows` while its parent also hands down a `theme`. `stats.summarize` is metered: as written it runs on every render, so each theme change pays a full pass over the data — and returns a fresh object, so anything watching the summary's identity re-fires with it.",
        "Make `summary` a `useMemo` that recomputes exactly when `rows` changes. The tests meter `summarize` calls and check that the summary keeps its identity across unrelated renders.",
        "This runs on real React. `stats.saw(summary)` hands each render's summary to the spy so the tests can compare them; leave that line and the harness alone.",
      ]),
      stub: REPORT_HARNESS + `

function Report({ stats, rows, theme }) {
  const summary = stats.summarize(rows); // every render pays the full pass
  stats.saw(summary);
  return <p>{theme + ' / total ' + summary.total}</p>;
}`,
      solution: REPORT_HARNESS + `

function Report({ stats, rows, theme }) {
  const summary = React.useMemo(() => stats.summarize(rows), [rows]);
  stats.saw(summary);
  return <p>{theme + ' / total ' + summary.total}</p>;
}`,
      tests: [
        T('computes once on mount', "const s = makeStats(); const p = mountReport(s); assertEqual(s.computes(), 1, 'summarize calls'); assertEqual(p.r.text(), 'light / total 9');"),
        T('theme changes do not recompute', "const s = makeStats(); const p = mountReport(s); await p.send({ theme: 'dark' }); await p.send({ theme: 'midnight' }); assertEqual(s.computes(), 1, 'summarize calls'); assertEqual(p.r.text(), 'midnight / total 9');"),
        T('the summary keeps its identity across theme renders', "const s = makeStats(); const p = mountReport(s); const before = s.last(); await p.send({ theme: 'dark' }); assertEqual(s.last() === before, true, 'same object back');"),
        T('changing rows recomputes once', "const s = makeStats(); const p = mountReport(s); await p.send({ rows: [1, 1, 1, 1] }); assertEqual(s.computes(), 2, 'summarize calls'); assertEqual(p.r.text(), 'light / total 4');"),
        T('new rows give a new summary object', "const s = makeStats(); const p = mountReport(s); const before = s.last(); await p.send({ rows: [5] }); assertEqual(s.last() === before, false, 'fresh object');"),
        T('a bare rerender stays cached', "const s = makeStats(); const p = mountReport(s); await p.send({}); await p.send({}); assertEqual(s.computes(), 1, 'summarize calls');"),
      ],
      hints: [
        H('Nudge', ["Which prop changes actually change the summary, and which merely re-render past it?"]),
        H('Approach', ["`React.useMemo(() => stats.summarize(rows), [rows])`: compute during render, cache by deps. Theme renders hit the cache and get the same object back — zero calls, stable identity. A new `rows` array fails `Object.is` and recomputes once."]),
        H('Solution', ["One line. The deps list is `[rows]` because that is all the derive reads; adding `theme` would recompute on every theme change, and `[]` would serve a stale total after new rows arrive."],
          `const summary = React.useMemo(() => stats.summarize(rows), [rows]);`),
      ],
    },
    variants: [
      {
        key: 'r-memo.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: cache hits and identity churn', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "This is real React. `big` depends on a primitive; `label` depends on `style`, an object rebuilt every render. A memo logs only when its function actually runs.",
        ]),
        version: 2,
        code: `let bumpN, swapTheme;

function Board() {
  const [n, setN] = React.useState(2);
  const [theme, setTheme] = React.useState('light');
  bumpN = setN;
  swapTheme = setTheme;
  const big = React.useMemo(() => {
    console.log('computing big for n =', n);
    return n * 10;
  }, [n]);
  const style = { theme: theme };
  const label = React.useMemo(() => {
    console.log('computing label');
    return 'board-' + style.theme;
  }, [style]);
  console.log('render:', big, label);
  return <p>{label}</p>;
}

const r = render(<Board />);
await r.act(() => swapTheme('dark'));
await r.act(() => bumpN(3));`,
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
        key: 'r-memo.v2', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: the stable pipeline', fileLabel: 'search.jsx',
        version: 2,
        paras: P([
          "`Search` filters `items` by `query`, and an effect syncs the visible list downstream. Both deps arguments are blanked to `null` — no array at all — so the filter re-runs and the sync re-fires on every render, including the unrelated `poke`s that only move `tick`.",
          "Blank (1): recompute the list exactly when its inputs change. Blank (2): re-sync only when the visible list really changes — which works only because (1) keeps the list's identity stable.",
          "This runs on real React. `stats.saw(visible)` hands each render's list to a spy so the tests can compare identities; leave it and the harness alone.",
        ]),
        stub: SEARCH_HARNESS + `

function Search({ stats, items, query, tick }) {
  const visible = React.useMemo(() => {
    return items.filter((w) => w.indexOf(query) !== -1);
  }, null /* (1) recompute exactly when the inputs change */);
  React.useEffect(() => {
    stats.sync();
  }, null /* (2) re-sync only when the visible list changes */);
  stats.saw(visible);
  return <p>{tick + ': ' + visible.join(',')}</p>;
}`,
        solution: SEARCH_HARNESS + `

function Search({ stats, items, query, tick }) {
  const visible = React.useMemo(() => {
    return items.filter((w) => w.indexOf(query) !== -1);
  }, [items, query]);
  React.useEffect(() => {
    stats.sync();
  }, [visible]);
  stats.saw(visible);
  return <p>{tick + ': ' + visible.join(',')}</p>;
}`,
        tests: [
          T('filters and syncs once on mount', "const s = makeStats(); mountSearch(s); assertDeepEqual(s.last(), ['ant', 'bee', 'cat']); assertEqual(s.syncs(), 1, 'sync calls');"),
          T('pokes do not re-sync', "const s = makeStats(); const p = mountSearch(s); await p.poke(); await p.poke(); assertEqual(s.syncs(), 1, 'sync calls');"),
          T('the visible list keeps its identity across pokes', "const s = makeStats(); const p = mountSearch(s); const before = s.last(); await p.poke(); assertEqual(s.last() === before, true, 'same array back');"),
          T('a query change refilters and re-syncs', "const s = makeStats(); const p = mountSearch(s); await p.send({ query: 'c' }); assertDeepEqual(s.last(), ['cat']); assertEqual(s.syncs(), 2, 'sync calls');"),
          T('new items refilter and re-sync', "const s = makeStats(); const p = mountSearch(s); await p.send({ items: ['owl', 'ox'] }); assertDeepEqual(s.last(), ['owl', 'ox']); assertEqual(s.syncs(), 2, 'sync calls');"),
        ],
        hints: [
          H('Nudge', ["`null` means no deps array at all — both hooks run every render. What does the memo read? What should the effect watch?"]),
          H('Approach', ["(1) reads `items` and `query`: `[items, query]`. Now `visible` keeps one identity until an input changes — which is exactly the signal (2) wants: `[visible]`. (`[items, query]` also passes there; `[visible]` names the dependency you actually mean.)"]),
          H('Solution', ["The memo stabilizes the identity; the effect rides on it. Without (1), (2) has nothing stable to watch — that chain is the concept."],
            `const visible = React.useMemo(() => {
  return items.filter((w) => w.indexOf(query) !== -1);
}, [items, query]);
React.useEffect(() => {
  stats.sync();
}, [visible]);`),
        ],
      },
      {
        key: 'r-memo.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: a memo that holds and a memo that never does', fileLabel: 'read-only',
        paras: P([
          "`useMemo` modeled with the real rule — one cache, one deps comparison by `Object.is` per slot. Both versions call it twice with a callback that computes the same thing, and ask whether the two results are the same object.",
          "The bodies are equivalent. The deps are not. Read both, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — deps [ids], a value that lives outside',
          code: `const same = (a, b) => !!a && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
let cache = null, cacheDeps = null;
const useMemo = (fn, deps) => {
  if (!cache || !same(deps, cacheDeps)) { cache = { v: fn() }; cacheDeps = deps; }
  return cache.v;
};

const ids = [1, 2];
const first = useMemo(() => ids.map((n) => n * 2), [ids]);
const second = useMemo(() => ids.map((n) => n * 2), [ids]);
console.log('same reference:', Object.is(first, second));`,
        },
        b: {
          label: 'version B — deps [[1, 2]], a literal at the call site',
          code: `const same = (a, b) => !!a && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
let cache = null, cacheDeps = null;
const useMemo = (fn, deps) => {
  if (!cache || !same(deps, cacheDeps)) { cache = { v: fn() }; cacheDeps = deps; }
  return cache.v;
};

const first = useMemo(() => [1, 2].map((n) => n * 2), [[1, 2]]);
const second = useMemo(() => [1, 2].map((n) => n * 2), [[1, 2]]);
console.log('same reference:', Object.is(first, second));`,
        },
        options: [
          O('a-true-b-false', "A prints `true` and B prints `false`. A's dep is one array the whole way through, so the second call hits the cache; B builds a fresh dep array literal at each call site, so the comparison fails and the memo recomputes.", true),
          O('both-true', "Both print `true`. The callbacks compute the same value from the same numbers, so the cache recognises the result and hands back the reference it already had."),
          O('both-false', "Both print `false`. `useMemo` returns a new object whenever its callback runs, and the callback is written out separately at each call site in both versions."),
          O('a-false-b-true', "A prints `false` and B prints `true`. Depending on a mutable array is exactly what invalidates a memo, while two identical literals are the same value and therefore match."),
        ],
        explain: D([
          "`useMemo` caches on the deps, never on the result. It runs the callback, keeps the value, and on the next call asks one question: is each dep slot `Object.is` to the one from last time? Nothing ever inspects what the callback produced or whether it would produce the same thing again.",
          "So A hits the cache. `ids` is one array declared once, and `Object.is(ids, ids)` is `true`, so the second call returns the stored reference without running the callback at all. B misses. `[[1, 2]]` allocates a fresh outer array *and* a fresh inner one at each call site, so the slot comparison fails and the memo recomputes — producing a second, different result array.",
          "B is the failure mode that matters, because it is invisible at the call site. The code looks memoized, the deps array is right there, and the memo does exactly nothing except add the cost of a comparison to every render. This is what people mean when they say a memo \"isn't working\": it is working perfectly, on deps that can never match.",
          "The rule: a memo is only as stable as its least stable dep. Depend on primitives where you can, and on values whose identity you control where you can't — never on an object or array literal written into the deps array itself.",
        ], `useMemo(() => rows.filter(f), [rows, f]); // stable if rows and f are
useMemo(() => rows.filter(f), [[...rows]]); // never matches, never caches`),
        tests: [],
        hints: [
          H('Nudge', ["Trace the second `useMemo` call in each version and ask only this: does `same(deps, cacheDeps)` return true? Ignore what the callbacks compute."]),
          H('Approach', ["In A the dep slot holds `ids` both times, and `Object.is(ids, ids)` is `true`, so the cached value comes straight back. In B each call builds `[[1, 2]]` fresh, so the inner arrays are different objects and `Object.is` fails — the callback runs again and returns a new array."]),
          H('Solution', ["The claim that holds is that A prints `true` and B prints `false`. The cache compares deps by identity and never looks at the value it is caching."]),
        ],
      },
    ],
  },
  // ── 25 · Checkpoint ───────────────────────────────────────────
  {
    id: 'react-checkpoint', num: '25', track: 'react', title: 'Checkpoint: hooks under one roof',
    short: 'Mixed retrieval across the track — every item spans more than one hook rule.',
    checkpoint: true,
    meta: {
      prerequisites: ['r-batch', 'r-ref', 'r-stale', 'r-deps', 'r-cleanup', 'r-memo'],
      objectives: [
        'Name which hook rule is in play without being told which lesson you are in',
        'Debug a component whose bug needs two rules to explain',
        'Hold capture, identity, queueing, and teardown in mind at once',
      ],
      difficulty: 'advanced',
      runtime: 'react',
      tags: ['checkpoint', 'react', 'useEffect', 'useState'],
    },
    lessonTitle: 'A checkpoint, not a new hook',
    orientation: ORI({
      hook: 'You can pass each of these lessons on its own. Real components do not hand you one hook rule at a time.',
      what: 'A checkpoint is a review that deliberately mixes several earlier concepts into one file, because retrieval that has to pick the right rule first is the kind that sticks.',
      terms: [
        ['mixed retrieval', 'Recalling under interference: several concepts in play at once, and no heading telling you which.'],
        ['interleaving', 'Practising topics shuffled together rather than one block at a time. Mixing removes the label that tells you which kind of problem this is, so identifying the mechanism becomes part of the task.'],
      ],
    }),
    lessonBody: L([
      { model: "Four rules you already know, arriving without labels. Deciding which one is biting is the skill this measures." },
      "Nothing new here. Every item crosses at least two of the rules this track has already covered — what a render captures, what a dep slot compares, when a queue folds, when a cleanup runs — because in real components those rules never arrive one at a time.",
      "Practising a lesson's variants back to back is blocked practice: it feels fluent, and the fluency belongs to the page rather than to you, because the hardest step — working out which rule applies — was already taken by the heading. Mixed practice puts that step back. Expect these to be harder than the items they are built from.",
      "One warm-up, spanning capture and queueing at once. Both handlers are written in the same render and all four calls run in the same event:",
      { code: `let bump;

function Counter() {
  const [count, setCount] = React.useState(0);
  const addValue = () => setCount(count + 1);
  const addUpdater = () => setCount((c) => c + 1);
  bump = () => { addValue(); addValue(); addUpdater(); addUpdater(); };
  return <p>count = {count}</p>;
}

const r = render(<Counter />);
await r.act(() => bump()); // four calls, one event, one fold
console.log(r.text());`,
        expected: ['count = 3'] },
      "Four calls, one fold, and the answer is `3` rather than `4`: the two value updates both queued `1` and replaced each other, then the two updaters each added one on top. Two rules, and neither one alone predicts the number.",
    ]),
    example: `const bus = { live: [], sub(t) { this.live.push(t); }, unsub(t) { this.live.splice(this.live.indexOf(t), 1); } };

function Room({ topic }) {
  React.useEffect(() => {
    bus.sub(topic);
    console.log('after render', topic, '-> live:', bus.live.join(','));
    return () => bus.unsub(topic);
  }, [topic]);
  return <p>{topic}</p>;
}

const r = render(Room, { topic: 'a' });
await r.update(Room, { topic: 'b' });
await r.unmount();
console.log('after unmount -> live:', bus.live.length);`,
    intro: {
      key: 'react-checkpoint.intro', kind: 'fix', kindLabel: 'checkpoint · fix the bug', title: 'Fix the poller that leaks and freezes', fileLabel: 'poller.jsx',
      assesses: ['react.stale-diagnosis', 'react.deps-deliberate'],
      version: 2,
      paras: P([
        "`Poller` should keep exactly one subscription open on the current `topic`, and count every delivery it receives. Two things are wrong, from two different lessons, and each fails its own tests.",
        "Find both. Leave the bus and the mounter alone: they are a harness, and `deliver` invokes each live handler once.",
        "This runs on real React. `mountPoller(bus)` renders it and hands back `send`, so `await p.send({ topic: 'b' })` is a parent switching topics.",
      ]),
      stub: POLLER_BUS + `

function Poller({ bus, topic }) {
  const [hits, setHits] = React.useState(0);
  React.useEffect(() => {
    const handler = () => setHits(hits + 1);
    bus.subscribe(topic, handler);
  }, [topic]);
  return <p>{topic + ' / hits ' + hits}</p>;
}`,
      solution: POLLER_BUS + `

function Poller({ bus, topic }) {
  const [hits, setHits] = React.useState(0);
  React.useEffect(() => {
    const handler = () => setHits((n) => n + 1);
    bus.subscribe(topic, handler);
    return () => bus.unsubscribe(handler);
  }, [topic]);
  return <p>{topic + ' / hits ' + hits}</p>;
}`,
      tests: [
        T('mount opens exactly one subscription', "const bus = createBus(); mountPoller(bus); assertEqual(bus.live.length, 1, 'live'); assertEqual(bus.live[0].topic, 'a', 'topic');"),
        T('one delivery is one hit', "const bus = createBus(); const p = mountPoller(bus); await p.r.act(() => bus.deliver()); assertEqual(p.r.text(), 'a / hits 1');"),
        T('changing topic leaves one subscription, on the new topic', "const bus = createBus(); const p = mountPoller(bus); await p.send({ topic: 'b' }); assertEqual(bus.live.length, 1, 'live'); assertEqual(bus.live[0].topic, 'b', 'topic');"),
        T('hits keep counting across separate deliveries', "const bus = createBus(); const p = mountPoller(bus); await p.r.act(() => bus.deliver()); await p.r.act(() => bus.deliver()); await p.r.act(() => bus.deliver()); assertEqual(p.r.text(), 'a / hits 3');"),
        T('two deliveries in one event both count', "const bus = createBus(); const p = mountPoller(bus); await p.r.act(() => { bus.deliver(); bus.deliver(); }); assertEqual(p.r.text(), 'a / hits 2');"),
        T('unmount closes the subscription', "const bus = createBus(); const p = mountPoller(bus); await p.r.unmount(); assertEqual(bus.live.length, 0);"),
      ],
      hints: [
        H('Nudge', ["Run the suite and read the two failures separately. One is about how many things are in `bus.live`; the other is about a number that stops climbing."]),
        H('Approach', ["Bug one: the effect acquires a subscription and never returns a release, so a topic change stacks a second one and unmount leaves the first alive. Bug two: `setHits(hits + 1)` reads `hits` out of the render that created the handler — that handler is reused for every delivery until the topic changes, so it keeps queueing the same number."]),
        H('Solution', ["Return the cleanup that unsubscribes the exact handler this run registered, and queue a transform instead of a value. Neither fix touches the other's tests."],
          `React.useEffect(() => {
  const handler = () => setHits((n) => n + 1);
  bus.subscribe(topic, handler);
  return () => bus.unsubscribe(handler);
}, [topic]);`),
      ],
      debrief: D([
        "Worth noticing what the two bugs have in common: both are about a callback outliving the render that made it. The handler is registered once per topic and then invoked an unbounded number of times, so anything it captured — the `hits` number, the identity it must be unregistered by — has to be chosen with that lifetime in mind. The updater fixes the value question; the returned cleanup fixes the identity question.",
        "The version below shows the cleanup pairing written out rather than relying on the closure, which is the habit to build when the setup produces a handle the teardown needs. It is the same fix; it just refuses to make you check that `handler` in the cleanup is the same `handler` that was subscribed.",
        "One thing neither version does is depend on `hits`. It is tempting — the effect body mentions it in the buggy code — but adding it to the deps would resubscribe the bus on every single delivery, turning a counter into a subscription churn. When a dependency array and an updater can both silence the same lint warning, the updater is nearly always the one that costs nothing.",
      ], POLLER_BUS + `

function Poller({ bus, topic }) {
  const [hits, setHits] = React.useState(0);
  React.useEffect(() => {
    const registered = () => setHits((n) => n + 1); // what this run created
    bus.subscribe(topic, registered);
    return () => bus.unsubscribe(registered); // exactly that, removed
  }, [topic]);
  return <p>{topic + ' / hits ' + hits}</p>;
}`),
    },
    variants: [
      {
        key: 'react-checkpoint.v1', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: a search box that refetches only when it should', fileLabel: 'search.jsx',
        assesses: ['react.deps-deliberate'],
        version: 2,
        paras: P([
          "Implement `SearchBox`. Its parent hands down a `query` starting at `''`; the box owns its own `page`, starting at 1, and a `results` count. The button advances the page.",
          "An effect must call `api.fetch(query, page)` on mount and whenever either value changes — and never otherwise. `results` is the count of completed fetches, which several clicks in one event must all contribute to.",
          "`api.calls` records every fetch as `'<query>/<page>'`. Depending on an object you build in the render body will fire the effect every render, and the tests check for it. The output line is already written — leave it as it is.",
        ]),
        stub: SEARCH_BOX_API + `

function SearchBox({ api, query }) {
  const [page, setPage] = React.useState(1);
  const [results, setResults] = React.useState(0);
  // fetch on mount and whenever query or page changes -- never otherwise.
  // the page button must compose when clicked several times in one event.
  return (
    <p>
      {query + ' / page ' + page + ' / results ' + results}
      <button name="next" onClick={() => {}} />
    </p>
  );
}`,
        solution: SEARCH_BOX_API + `

function SearchBox({ api, query }) {
  const [page, setPage] = React.useState(1);
  const [results, setResults] = React.useState(0);
  React.useEffect(() => {
    api.fetch(query, page);
    setResults((n) => n + 1);
  }, [query, page]);
  return (
    <p>
      {query + ' / page ' + page + ' / results ' + results}
      <button name="next" onClick={() => setPage((p) => p + 1)} />
    </p>
  );
}`,
        tests: [
          T('mount fetches once', "const api = createApi(); mountBox(api); assertDeepEqual(api.calls, ['/1']);"),
          T('a new query refetches', "const api = createApi(); const b = mountBox(api); await b.send({ query: 'cat' }); assertDeepEqual(api.calls, ['/1', 'cat/1']);"),
          T('a new page refetches', "const api = createApi(); const b = mountBox(api); await b.next(1); assertDeepEqual(api.calls, ['/1', '/2']);"),
          T('setting the same query does not refetch', "const api = createApi(); const b = mountBox(api); await b.send({ query: '' }); assertDeepEqual(api.calls, ['/1']);"),
          T('two clicks in one event advance two pages, one fetch', "const api = createApi(); const b = mountBox(api); await b.next(2); assertEqual(b.r.text(), ' / page 3 / results 2', 'output'); assertDeepEqual(api.calls, ['/1', '/3'], 'calls');"),
          T('results counts completed fetches', "const api = createApi(); const b = mountBox(api); await b.send({ query: 'dog' }); await b.next(1); assertEqual(b.r.text(), 'dog / page 2 / results 3');"),
          T('two boxes keep separate state', "const a = createApi(), c = createApi(); const ba = mountBox(a); const bc = mountBox(c); await ba.send({ query: 'x' }); assertDeepEqual(a.calls, ['/1', 'x/1'], 'a'); assertDeepEqual(c.calls, ['/1'], 'c');"),
        ],
        hints: [
          H('Nudge', ["Three lessons meet here: what goes in the deps array, how the button must queue its update, and how the effect can raise a count without depending on it."]),
          H('Approach', ["Depend on the two primitives — `[query, page]` — not on an object you assemble in the body. The click has to queue a transform, `setPage((p) => p + 1)`, so two clicks in one event reach page 3. And `setResults((n) => n + 1)` inside the effect avoids putting `results` in the deps, which would make the effect retrigger itself forever."]),
          H('Solution', ["The effect is three lines and its deps are two values. Every state write in this component is an updater, and none of them reads the value it is updating."],
            `React.useEffect(() => {
  api.fetch(query, page);
  setResults((n) => n + 1);
}, [query, page]);`),
        ],
        debrief: D([
          "The detail that carries the most weight here is the one that isn't written down: `results` never appears in the deps array. The effect writes it, so a reader who has internalised \"list everything the body touches\" will want to add it — and that is an infinite loop, because the effect's own write would retrigger the effect. `setResults((n) => n + 1)` is what makes the omission correct rather than an oversight: the effect never *reads* `results`, so it does not depend on it.",
          "That is the general shape. A dependency array lists what the effect reads, not what it touches. An updater is the tool that converts a read into a non-read, which is why it shows up wherever an effect needs to advance a counter it isn't otherwise interested in.",
          "The version below folds the page and the fetch counter into one state object. It passes, and it is what you would reach for if the two values had to move together atomically — but note what it costs: every update now has to spread the previous object, and forgetting one field silently drops it. Two independent numbers are usually two `useState` calls, and the composition problem the updater solves is per-slot anyway.",
        ], SEARCH_BOX_API + `

function SearchBox({ api, query }) {
  const [state, setState] = React.useState({ page: 1, results: 0 });
  React.useEffect(() => {
    api.fetch(query, state.page);
    setState((s) => ({ ...s, results: s.results + 1 }));
  }, [query, state.page]); // a primitive read out of the object
  return (
    <p>
      {query + ' / page ' + state.page + ' / results ' + state.results}
      <button name="next" onClick={() => setState((s) => ({ ...s, page: s.page + 1 }))} />
    </p>
  );
}`),
      },
      {
        key: 'react-checkpoint.v2', kind: 'predict', kindLabel: 'checkpoint · predict output', title: 'Predict: a queue, a capture, and a teardown', fileLabel: 'read-only',
        assesses: ['react.stale-diagnosis'],
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log(2, 1)` prints `2 1`.",
          "This is real React. Three rules at once: one handler queues two updates of different kinds, and one effect depends on the result and logs both its setup and its cleanup, each closing over its own render.",
        ]),
        version: 2,
        code: `let bump;

function Panel() {
  const [n, setN] = React.useState(0);
  bump = () => { setN(n + 1); setN((x) => x + 1); };
  React.useEffect(() => {
    console.log('setup n =', n);
    return () => console.log('cleanup n =', n);
  }, [n]);
  return <p>n = {n}</p>;
}

const r = render(<Panel />);
console.log('-- bump --');
await r.act(() => bump());
console.log('-- unmount --');
await r.unmount();`,
        expected: ['setup n = 0', '-- bump --', 'cleanup n = 0', 'setup n = 2', '-- unmount --', 'cleanup n = 2'],
        tests: [],
        hints: [
          H('Nudge', ["Fold the queue before you think about the effect. `bump` queues a value and then an updater — work out the single number the render lands on, then ask what the effect does about it."]),
          H('Approach', ["`setN(n + 1)` queues the number `1`, computed from this render's `n = 0`. `setN((x) => x + 1)` then queues a transform, which the fold applies to that `1`, giving `2`. One render at `n = 2`, so `[n]` changed: the previous run's cleanup goes first — closing over `n = 0` — then the new setup logs `2`. At unmount, the live cleanup is the one from that render."]),
          H('Solution', ["The queue folds to 2, not 1 and not 3. Cleanup always runs before the new setup and reports the render it came from, which is why the numbers are 0 then 2."],
            `setup n = 0
-- bump --
cleanup n = 0
setup n = 2
-- unmount --
cleanup n = 2`),
        ],
      },
      {
        key: 'react-checkpoint.v3', kind: 'debug', kindLabel: 'checkpoint · fix the bug', title: 'Fix the tally whose number never moves and whose name keeps changing', fileLabel: 'tally.jsx',
        assesses: ['react.storage-choice'],
        paras: P([
          "`Tally` shows a running count and reports every click to a spy under its own id. The id comes from `spy.nextId()` and must be requested exactly once for the life of the component — two tallies on the page get different ids, and one tally keeps the same id for as long as it is mounted.",
          "Two values, two wrong boxes, and each one fails a different test. Keep the rendered text as `count N`, keep the button, and do not change the spy.",
        ]),
        stub: TALLY_SPY + `

function Tally({ spy }) {
  const id = spy.nextId();
  const count = React.useRef(0);
  return (
    <p>
      {'count ' + count.current}
      <button name="bump" onClick={() => { count.current += 1; spy.record(id); }} />
    </p>
  );
}`,
        solution: TALLY_SPY + `

function Tally({ spy }) {
  const idRef = React.useRef(null);
  if (idRef.current === null) idRef.current = spy.nextId();
  const [count, setCount] = React.useState(0);
  return (
    <p>
      {'count ' + count}
      <button name="bump" onClick={() => { setCount((n) => n + 1); spy.record(idRef.current); }} />
    </p>
  );
}`,
        tests: [
          T('the count reaches the screen', "const spy = makeSpy(); const t = mountTally(spy); await t.click(1); assertEqual(t.r.text(), 'count 1');"),
          T('clicks in one event compose', "const spy = makeSpy(); const t = mountTally(spy); await t.click(3); assertEqual(t.r.text(), 'count 3');"),
          T('the id is issued once for the life of the component', "const spy = makeSpy(); const t = mountTally(spy); await t.poke(); await t.poke(); assertEqual(spy.issued(), 1);"),
          T('every click reports the same id', "const spy = makeSpy(); const t = mountTally(spy); await t.click(1); await t.poke(); await t.click(1); assertDeepEqual(spy.records, [1, 1]);"),
          T('two tallies get different ids', "const spy = makeSpy(); const a = mountTally(spy); const b = mountTally(spy); await a.click(1); await b.click(1); assertDeepEqual(spy.records, [1, 2]);"),
          T('a re-render from the parent does not disturb the count', "const spy = makeSpy(); const t = mountTally(spy); await t.click(2); await t.poke(); assertEqual(t.r.text(), 'count 2');"),
        ],
        hints: [
          H('Nudge', ["Two questions sort every value in a component: does it survive the next render, and does writing to it cause one. Ask both of `count` and of `id`, then read which box each one is in."]),
          H('Approach', ["`count` is on screen, so writing to it has to cause a render — that is state, and the click has to queue an updater so several clicks in one event compose. `id` is the mirror image: it must survive every render and writing it must cause none, which is a ref. A plain local is the third box and the one the stub reached for; it survives nothing, so `spy.nextId()` runs again on every render and the id keeps changing."]),
          H('Solution', ["State for the visible number, a ref for the identity. The ref is initialised lazily — `if (idRef.current === null)` — because a ref's initial value argument is evaluated on every render even though only the first one is kept, and `spy.nextId()` has a side effect."],
            `const idRef = React.useRef(null);
if (idRef.current === null) idRef.current = spy.nextId();
const [count, setCount] = React.useState(0);`),
        ],
        debrief: D([
          "The lazy initialisation is worth a second look, because `React.useRef(spy.nextId())` reads as if it runs once and does not. The argument is an ordinary expression evaluated on every render; React keeps the first result and throws the rest away. With a pure default that is only waste. With a side effect — an id counter, a subscription, a `new` of something expensive — it is a bug that the tests here would catch and a lot of real code would not, because the wasted work usually has no visible symptom.",
          "The stub's other half is the more common mistake and the harder one to see, because a ref genuinely does hold the number correctly. `count.current` is `3` after three clicks; the component simply was never told, so the screen keeps showing whatever the last render committed. A value that appears in the output is state, always — there is no version of \"keep it in a ref and it will catch up\" that works.",
          "The version below skips the lazy guard by taking the id as a prop. Which is worth noticing: half of the times you reach for a ref to hold an identity, the identity did not belong to the component at all, and hoisting it to the caller removes the question rather than answering it.",
        ], TALLY_SPY + `

function Tally({ spy }) {
  const idRef = React.useRef(null);
  if (idRef.current === null) idRef.current = spy.nextId();
  const [count, setCount] = React.useState(0);
  const bump = () => {
    setCount((n) => n + 1);
    spy.record(idRef.current);
  };
  return (
    <p>
      {'count ' + count}
      <button name="bump" onClick={bump} />
    </p>
  );
}`),
      },
      {
        key: 'react-checkpoint.v4', kind: 'compare', kindLabel: 'checkpoint · compare & explain', title: 'Compare: two caches that are asked the same question twice', fileLabel: 'read-only',
        assesses: ['react.memo-real'],
        paras: P([
          "The memo mechanism with React stripped out: a cache, a deps array, and `Object.is` slot by slot — which is all `useMemo` is. Both versions render twice with the same `min`, and both ask for the same derived list.",
          "Read both, then commit to the one claim that holds. The only difference is what each one puts in the deps array.",
        ]),
        a: {
          label: 'version A — deps: [min]',
          code: `let cache = null, cacheDeps = null, computes = 0;
const memo = (fn, deps) => {
  if (cacheDeps && deps.every((d, i) => Object.is(d, cacheDeps[i]))) return cache;
  computes += 1;
  cacheDeps = deps;
  cache = fn();
  return cache;
};

const words = ['ant', 'bee', 'ox'];
const min = 3;
const pass = () => memo(() => words.filter((w) => w.length >= min), [min]);

const first = pass();
const second = pass();
console.log('computes =', computes);
console.log('same reference =', Object.is(first, second));`,
        },
        b: {
          label: 'version B — deps: [{ min }]',
          code: `let cache = null, cacheDeps = null, computes = 0;
const memo = (fn, deps) => {
  if (cacheDeps && deps.every((d, i) => Object.is(d, cacheDeps[i]))) return cache;
  computes += 1;
  cacheDeps = deps;
  cache = fn();
  return cache;
};

const words = ['ant', 'bee', 'ox'];
const min = 3;
const pass = () => memo(() => words.filter((w) => w.length >= min), [{ min: min }]);

const first = pass();
const second = pass();
console.log('computes =', computes);
console.log('same reference =', Object.is(first, second));`,
        },
        options: [
          O('a-hits', "A prints `computes = 1` and `same reference = true`; B prints `computes = 2` and `same reference = false`. A's dep is a number, so the second render's `[3]` matches the first. B builds a fresh object every render, and a fresh object is never `Object.is` the previous one, so the cache can never hit.", true),
          O('both-hit', "Both print `computes = 1` and `same reference = true`. The deps arrays hold equivalent values in both versions, and a deps comparison is a comparison of what the slots mean."),
          O('b-keeps-ref', "B prints `computes = 2` and `same reference = true`. The getter is called again, but the cache is only replaced when the newly computed value differs from the one already stored."),
          O('a-recomputes', "Both print `computes = 2`. A memo recomputes on every render regardless; the deps array only decides whether the previous result is kept for comparison."),
        ],
        explain: D([
          "The comparison is `Object.is`, slot by slot, and nothing else. A's slot holds `3` both times and `Object.is(3, 3)` is true, so `fn` runs once and both renders receive literally the same array. B's slot holds a different object each time — same shape, same contents, different identity — so `Object.is` is false, `fn` runs again, and the second render receives a new array.",
          "B is the failure that is hardest to see in real code, because it looks like a memo and it is a memo. It just never hits. The compute still runs every render, the cache is still written every render, and everything downstream that compares the result by identity — an effect's deps, a memoized child — sees a change every render too. You paid for the machinery and got the un-memoized behaviour back, plus a comparison.",
          "The `b-keeps-ref` reading is worth killing because it inverts the direction. A memo has no idea whether the newly computed value \"differs\" — it never compares results, only deps. It compares before it computes, and whatever `fn` returns is what gets stored.",
          "The rule: deps slots must be primitives or references that survive the render. If a dep is built in the component body, hoist it, memo it, or destructure the primitive you actually depend on — `[obj.min]` rather than `[obj]` — and the memo starts doing the job you hired it for.",
        ], `React.useMemo(() => words.filter((w) => w.length >= min), [min]); // a primitive slot`),
        tests: [],
        hints: [
          H('Nudge', ["Both versions call `pass()` twice. Write down what is in `deps` on each of the four passes, then apply `Object.is` to the pairs."]),
          H('Approach', ["`Object.is(3, 3)` is true. `Object.is({ min: 3 }, { min: 3 })` is false — two object literals are two objects however identical their contents. The comparison happens before `fn` is called, so a false comparison means a recompute and a new stored value."]),
          H('Solution', ["A hits the cache and hands back the same array; B misses every time and hands back a new one. The claim that gets both numbers and both reasons right is the first."]),
        ],
      },
      {
        key: 'react-checkpoint.v5', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: a list that only rebuilds when it has to', fileLabel: 'feed.jsx',
        assesses: ['react.memo-real', 'react.deps-deliberate'],
        paras: P([
          "Implement `Feed({ stats, items, query })`. It shows the items that start with `query`, joined by `|`.",
          "Deriving that list is metered: call `stats.derive()` exactly once each time you actually build it, and do not build it again on a render where neither `items` nor `query` changed. Hand the list to `stats.saw(list)` when — and only when — it is a genuinely different list.",
          "The parent re-renders `Feed` for reasons of its own, which is what `poke()` does in the tests. Those renders must cost nothing.",
        ]),
        stub: FEED_HARNESS + `

function Feed({ stats, items, query }) {
  // derive the visible list, rebuilding only when items or query change;
  // call stats.derive() when you build it, and stats.saw() when it changes
  const visible = items.filter((i) => i.startsWith(query));
  React.useEffect(() => {
    stats.saw(visible);
  }, [visible]);
  return <p>{visible.join('|')}</p>;
}`,
        solution: FEED_HARNESS + `

function Feed({ stats, items, query }) {
  const visible = React.useMemo(() => {
    stats.derive();
    return items.filter((i) => i.startsWith(query));
  }, [items, query]);
  React.useEffect(() => {
    stats.saw(visible);
  }, [visible]);
  return <p>{visible.join('|')}</p>;
}`,
        tests: [
          T('mount derives once', "const s = makeStats(); mountFeed(s); assertEqual(s.derives(), 1);"),
          T('the text follows the query', "const s = makeStats(); const f = mountFeed(s); assertEqual(f.r.text(), 'ant|ape'); await f.send({ query: 'b' }); assertEqual(f.r.text(), 'bee');"),
          T('a render that changes nothing relevant does not rebuild', "const s = makeStats(); const f = mountFeed(s); await f.poke(); await f.poke(); assertEqual(s.derives(), 1);"),
          T('a new query rebuilds', "const s = makeStats(); const f = mountFeed(s); await f.send({ query: 'b' }); assertEqual(s.derives(), 2);"),
          T('new items rebuild', "const s = makeStats(); const f = mountFeed(s); await f.send({ items: ['ant', 'axe'] }); assertEqual(s.derives(), 2);"),
          T('the list keeps its identity across an unrelated render', "const s = makeStats(); const f = mountFeed(s); await f.poke(); assertEqual(s.seen.length, 1);"),
          T('a changed list is handed over exactly once', "const s = makeStats(); const f = mountFeed(s); await f.send({ query: 'b' }); await f.poke(); assertEqual(s.seen.length, 2, 'handovers'); assertDeepEqual(s.last(), ['bee'], 'list');"),
        ],
        hints: [
          H('Nudge', ["Two things are being measured and they are not the same thing: how often the list is built, and how often it is a different list. One is about the deps you give the memo; the other is about what those deps buy you downstream."]),
          H('Approach', ["Wrap the filter in `React.useMemo` with `[items, query]` — both arrive as props, so they are stable references between renders that did not change them, and `poke()` changes neither. Put `stats.derive()` inside the memo body so it counts builds rather than renders. Then the effect's `[visible]` slot does the rest for free: on a `poke()` the memo hands back the same array, `Object.is` is true, and the effect stays quiet."]),
          H('Solution', ["The memo makes the identity stable, and the effect's dependency on that identity is what turns a stable reference into a quiet effect. Neither works without the other: an unmemoized filter gives a new array every render and fires the effect every render."],
            `const visible = React.useMemo(() => {
  stats.derive();
  return items.filter((i) => i.startsWith(query));
}, [items, query]);
React.useEffect(() => {
  stats.saw(visible);
}, [visible]);`),
        ],
        debrief: D([
          "The two halves are usually taught apart and they are the same fact. `useMemo` does not make anything faster on its own here — filtering three strings is free — it makes the *reference* survive, and the effect below is what cashes that in. Take the memo away and every render produces an equal-but-new array, `Object.is` says changed, and the effect fires on renders that changed nothing.",
          "Which is why `[items, query]` matters more than it looks. Both are props, so they hold still across a parent re-render that did not touch them. Derive an object in the body first — `const filters = { query }` — and put that in the deps, and the memo misses every time; the machinery is all still there and it buys nothing.",
          "The version below drops the memo and memoizes the effect instead, by depending on the primitives rather than the derived list. It passes the identity tests and fails nothing, and it is the better shape when the derived value is cheap and nothing else downstream needs its identity. The cost is that `visible` is now rebuilt on every render for real, so it is only the right trade while that stays cheap — and \"stays cheap\" is a promise about future edits, not about this code.",
        ], FEED_HARNESS + `

function Feed({ stats, items, query }) {
  const visible = React.useMemo(() => {
    stats.derive();
    return items.filter((i) => i.startsWith(query));
  }, [items, query]);
  React.useEffect(() => {
    stats.saw(visible);
  }, [items, query]); // the same two slots, one layer down
  return <p>{visible.join('|')}</p>;
}`),
      },
    ],
  },
];
