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

// The section checkpoint mixes 07 and 08, so it ships both of their harnesses
// in one block: the ticker whose callbacks outlive the render that registered
// them, and a prop-driven mounter whose `send(patch)` moves one dep slot.
// Neither shape is new — what the items add is that both rules are live at
// once, in the same effect, with nothing naming which one is biting.
const BEAT_TICKER = `// Ticker: a subscribe/tick test double. Do not edit.
function makeTicker() {
  let subs = [], total = 0;
  return {
    subscribe(fn) { subs.push(fn); total += 1; return () => { subs = subs.filter((f) => f !== fn); }; },
    tick() { subs.slice().forEach((f) => f()); },
    active: () => subs.length,
    subscribes: () => total,
  };
}

// Mounter. Do not edit.
const mountWatcher = (ticker) => {
  let props = { ticker, room: 'lobby' };
  const r = render(Watcher, props);
  return {
    r,
    send(patch) {
      props = { ...props, ...patch };
      return r.update(Watcher, props);
    },
  };
};`;

// The section checkpoint's double is the batching one with a sink bolted on:
// the same render counter and the same one-event click helper both lessons
// metered themselves with, plus a `report(n)` the component hands a number to.
// That is what makes a silent box observable — the suite reads what the
// component reported, not what it rendered, which is the only way to assert on
// a value whose whole point is that no render carried it.
const METER_SPY = `// Render counter, a report sink and a click helper. Do not edit.
function makeStats() {
  let renders = 0;
  const reports = [];
  return {
    mark: () => { renders += 1; },
    renders: () => renders,
    report: (n) => { reports.push(n); },
    reports: reports,
  };
}

// Fires the named buttons inside one act(): one event, however many clicks.
const clicks = (r, ...names) =>
  r.act(() => {
    for (const name of names) r.root.findByProps({ name: name }).props.onClick();
  });`;

// The section checkpoint's doubles are one harness answering both of the
// section's questions at once: a hub that counts opens as well as live
// connections, and the derive meter the memo lessons used to prove an identity
// survived a render. Each item carries its own copy because each ships a
// different mounter, and a mounter for a component the file does not define is
// noise in a "do not edit" block.
const ROSTER_HUB = `// Connection hub and a derive meter. Do not edit.
function makeHub() {
  let opens = 0, live = 0;
  const derives = [];
  return {
    open(key) { opens += 1; live += 1; return () => { live -= 1; }; },
    opens: () => opens,
    live: () => live,
    derived(list) { derives.push(list); },
    derives: () => derives.length,
    last: () => derives[derives.length - 1],
  };
}

// Mounter. Do not edit. poke() re-renders with nothing the roster reads having changed.
const mountRoster = (hub) => {
  let props = { hub, names: ['ana', 'bo', 'cy'], query: 'a', tick: 0 };
  const r = render(Roster, props);
  const update = () => r.update(Roster, props);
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

const PANEL_MOUNT = `// Connection hub and a derive meter. Do not edit.
function makeHub() {
  let opens = 0, live = 0;
  const derives = [];
  return {
    open(key) { opens += 1; live += 1; return () => { live -= 1; }; },
    opens: () => opens,
    live: () => live,
    derived(list) { derives.push(list); },
    derives: () => derives.length,
    last: () => derives[derives.length - 1],
  };
}

// Mounter. Do not edit. poke() re-renders with nothing the panel reads having changed.
const mountPanel = (hub) => {
  let props = { hub, rows: [2, 3, 4], scale: 1, tick: 0 };
  const r = render(Panel, props);
  const update = () => r.update(Panel, props);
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

export const REACT_CONCEPTS: Concept[] = [
  // ── 07 · Stale closures in effects ────────────────────────────
  {
    id: 'r-stale', num: '07', track: 'react', title: 'Stale closures in effects',
    short: 'An effect callback keeps the values from the render that created it, so an interval can keep reading an old count. Learn three ways to fix it.',
    meta: {
      prerequisites: [],
      recommends: ['closures'],
      objectives: [
        "Explain why an effect callback keeps its render's values forever",
        'Fix a frozen callback with the functional updater',
        'Choose between the updater form, re-running the effect, and a latest-callback ref for callbacks that outlive their render',
      ],
      difficulty: 'intermediate',
      runtime: 'react',
      tags: ['react', 'useEffect', 'closures'],
    },
    lessonTitle: 'Effects capture the render that made them',
    orientation: ORI({
      hook: 'You started an interval that increments a counter. It climbed to 1 and stopped there, forever, while the interval kept firing.',
      what: "Every render is a fresh call of your component function, with its own local variables: its props, its state, and everything computed from them. Anything created during that render — a handler, an effect, a timer callback — keeps reading that call's variables for as long as it lives.",
      terms: [
        ['render', "One call of the component function. React calls it again for the next version rather than mutating the last one."],
        ['commit', 'The step after a render where React applies the result to the DOM and runs effects.'],
        ['effect', 'A function you hand to `useEffect`, run after commit rather than during the render.'],
        ['mount / unmount', 'The first time a component appears, and the moment it is removed.'],
        ['stale closure', "A function still holding an old render's values after newer ones exist."],
      ],
    }),
    lessonBody: L([
      { model: "Every render calls your component function again, and each call gets its own local variables. A function created during one render keeps reading that render's variables, no matter how many renders happen after it." },
      "One distinction carries this whole lesson. `useState` does not give a render a live view of the state. It returns the state's value as of that render, and `count` is an ordinary local variable holding it.",
      "Calling `setCount` never changes that variable. When the value is new, it asks React for another render, and that render gets its own `count`. (When the value is the same as the current state, React skips re-rendering, though it may still call the component once before it bails out.)",
      "Every function you write in the body closes over the `count` of the render that created it, and the function you pass to `useEffect` is not an exception.",
      "(If you've done the JavaScript closures lesson, this is the same mechanism. If you haven't, the rule stands alone.)",
      "Strip React away and the mechanism is plain JavaScript. Each render is one call of a function, and each call has its own `count`. Decide all three lines, then reveal:",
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
      "The old callback never updates. It belongs to its render.",
      "Now the bug. You might expect the interval below to count 0, 1, 2, 3. It counts to 1 and stops, while the interval keeps firing.",
      "Here is why. With `[]` as the dependency array, React runs the effect after the first render and never replaces it with a newer one. (In development, Strict Mode under `createRoot` also runs the setup and cleanup one extra time on mount, but it reruns the same function.) So every tick runs a function from the very first render, reading that render's `count`. `count` is `0` in there, forever, and each tick sets `0 + 1`. Whatever the effect registers behaves the same way, whether that is an interval, a subscription, or a listener:",
      { code: `useEffect(() => {
  const id = setInterval(() => setCount(count + 1), 1000); // count is 0, forever
  return () => clearInterval(id);
}, []); // never replaced -- the counter reaches 1 and sticks` },
      "The interval isn't broken and React isn't losing updates. The callback is reading the `count` of an old render. Newer renders had newer values; this function just never got them.",
      "Three fixes, and what separates them is how the callback gets back to something current.",
      "1. The callback only writes state, so use the updater form. `setCount((c) => c + 1)` doesn't read the captured `count` at all. React passes the updater the current state when it processes the update.",
      "2. The callback must read state, so name the value in the deps array. The effect re-runs on every change, and each re-run creates a fresh callback that reads the new render's `count`. The cost is a cleanup and a re-subscribe every time the value moves.",
      "3. The callback must read state, but tearing the subscription down and rebuilding it is too expensive. On React 18, which this course runs, the usual answer is a ref that always holds the latest callback. React 19.2 adds `useEffectEvent` for the same job; this course's runtime does not have it.",
      "Keep the reading callback in a ref, write the newest version into `ref.current` from an effect after every commit, and have the subscription call `ref.current()` when it fires. A ref is the same object on every render, so the mount-only subscription stays mount-only and still reaches the newest callback. Use it for exactly this case, an effect-fired callback that needs current values, and not as a general way to keep things out of the deps array.",
      { pitfall: "Deleting the dep silences the linter, not the bug", paras: [
        "There is a tempting fourth option: drop `count` from the deps array, or suppress the `exhaustive-deps` warning. It changes nothing about the closure. The effect still holds the values of the render that created it, and now nothing will ever replace them. The linter was reporting the staleness, not causing it. Each of the three real fixes changes which values the callback can see. Editing the deps array only changes whether anyone warns you.",
      ] },
      { deepdive: "The React 19.2 version of this fix", paras: [
        "React 19.2 packages the third fix as `useEffectEvent`. You wrap the reading callback, call the function it returns from inside the effect, and leave that function out of the deps array. When it is called, it runs with the latest committed props and state.",
        "Its rules are stricter than a plain ref. The function can be called only from inside effects or other Effect Events: calling it during rendering throws, and it must not be passed to other components or hooks. Its identity changes on every render on purpose, so listing it as a dependency would re-run the effect every time. None of this exists in React 18.3.1, the version this course runs.",
      ] },
      "For every callback that outlives its render, decide what it should be holding. Writing state: an updater, and keep the deps tight. Reading state: name the value in the deps and pay for the re-run. Reading state without paying to rebuild a subscription: call the latest callback through a ref (on React 19.2 and later, `useEffectEvent`). What you may not do is read the past and call it current.",
      "Said the short way, now that the mechanism is under it: a stale effect is just a closure doing its job.",
      "Recap: (1) Every render is a fresh call of your component function, with its own local variables. (2) A function created during a render keeps reading that render's variables for as long as it lives, however many renders come after. (3) `useState` returns the state's value as of the render, and calling the setter never changes that variable; with a new value, it schedules a new render. (4) An effect with `[]` deps is created once and never replaced, so its callback holds the mount render's values forever. (5) The three fixes are the updater form, naming the value in the deps, and calling the latest callback through a ref. Deleting a dep is not one of them.",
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
        setCount(count + 1);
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
        key: 'r-stale.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: the badge subscriber', fileLabel: 'read-only',
        paras: P([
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
          "`Presence` registers a `who()` callback so the registry can ask who is online. The first test passes; after the name changes, the registry still answers `guest`.",
          "Find the cause and fix it in `Presence`. `makeRegistry` stays as is.",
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
          H('Solution', ["`[user]` re-runs the effect on every change. Registrations never stack, because each re-run is a cleanup and then a register, in that order: React always runs the previous cleanup before it runs the effect again."],
            `React.useEffect(() => {
  return registry.register(() => user);
}, [user]); // re-register when user changes`),
        ],
      },
      {
        key: 'r-stale.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: the mount log', fileLabel: 'read-only',
        paras: P([
          "This is real React. The `[]` effect runs once, right after the mount render, and stashes a closure in `captured` for the script to call later.",
        ]),
        version: 3,
        code: `const captured = [];
let bump;

function Watcher() {
  const [count, setCount] = React.useState(0);
  bump = setCount;
  React.useEffect(() => {
    console.log('mount effect, count =', count);
    captured.push(() => console.log('captured count =', count));
  }, []);
  return <p>live count = {count}</p>;
}

const r = render(<Watcher />);
await r.act(() => bump(1));
await r.act(() => bump(2));
console.log(r.text());
captured[0]();`,
        expected: ['mount effect, count = 0', 'live count = 2', 'captured count = 0'],
        tests: [],
        hints: [
          H('Nudge', ["The effect runs once, at mount, and never again. Whatever it closes over that render is what it prints when `captured[0]()` finally runs — no matter how many renders happen after."]),
          H('Approach', ["Mount logs the effect's own line, capturing `count = 0` in the pushed closure. Two direct `setCount` calls move the rendered `count` to 2 — each act reads the current output, not a stale closure. `captured[0]` still holds the mount closure, so it reports `0`."]),
          H('Solution', ["The live output moves normally; the closure the effect stashed once is frozen at whatever `count` was on the render that created it."],
            `mount effect, count = 0
live count = 2
captured count = 0`),
        ],
      },
      {
        key: 'r-stale.v4', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: two things one callback can queue', fileLabel: 'read-only',
        paras: P([
          "React stripped out, so the mechanism is the only thing left. In both versions `tick` is created once: a mount callback that closes over `count` as it stood at that moment. The queue is processed once at the end, exactly as a render does it.",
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

// created once, closing over count as it is now: 0
const tick = () => setCount((c) => c + 1);
tick(); tick(); tick();

queue.forEach((u) => { count = typeof u === 'function' ? u(count) : u; });
console.log('count =', count);`,
        },
        options: [
          O('b-composes', "A prints `count = 1` and B prints `count = 3`. Both callbacks are equally stale; only B never reads the frozen value, so its three updates compose instead of overwriting each other.", true),
          O('same', "Both print `count = 3`. The three calls queue three separate updates either way, and processing a queue of three increments gets to 3 however each one was written."),
          O('a-fresh', "A prints `count = 3` and B prints `count = 1`. Reading `count` at call time picks up each previous update, while the arrow captures `c` once when it is created."),
          O('b-fixes-staleness', "B prints `count = 3` because passing a function makes the closure fresh — `tick` now sees the current `count`, which is what fixes the bug."),
        ],
        explain: D([
          "A's `tick` computes `count + 1` at the moment it is called, and the `count` it can see is the one its closure captured: `0`, forever. So all three calls push the number `1`. Processing a queue of `[1, 1, 1]` by replacement lands on `1`. Three updates, one of them wins, and the other two were the same value anyway.",
          "B's `tick` pushes a function instead. It never reads the captured `count` at all, so the staleness has nothing to bite on. Processing the queue applies each function to the running result, `0 → 1 → 2 → 3`, and every update contributes.",
          "The last option is the one worth arguing with, because it reaches the right answer through a false mechanism. The updater does not make the closure any less stale. `tick` in version B is exactly as frozen as in version A, captured at the same moment, and if you added `console.log(count)` inside it you would still print `0`. What changed is where the next value comes from: the queue supplies it from the running result, rather than the callback supplying it from a value it captured.",
          "The rule: when the next state depends on the previous state, hand over a function. It is not a style preference and it is not about closures being fresh — it is about moving the read to the only place that knows the current answer.",
        ], `setCount((c) => c + 1); // the queue supplies c -- staleness has nothing to bite
setCount(count + 1);    // computed here, from whatever this closure captured`),
        tests: [],
        hints: [
          H('Nudge', ["Write out what each of the three `tick()` calls actually pushes into `queue`, in both versions. In one of them the three entries are identical."]),
          H('Approach', ["In A, `count` inside `tick` is the captured `0` on every call, so the queue is `[1, 1, 1]` and processing it replaces three times. In B the queue holds three functions, and processing it applies each one to the running result. Now ask whether the closure itself is any less stale in B."]),
          H('Solution', ["The claim that holds is the first: A ends at 1, B ends at 3, and both closures are equally stale. B wins by never reading the captured value, not by having a fresher one."]),
        ],
      },
      {
        key: 'r-stale.v5', kind: 'write', kindLabel: 'implement', title: 'Write: a mount callback that keeps working', fileLabel: 'ticker.jsx',
        version: 2,
        paras: P([
          "Implement the component returned by `makeTicker(slot)`. It renders `count: N` starting at 0, and a mount-only effect (deps `[]`) must publish a `tick` function onto `slot`.",
          "`slot.tick()` has to increment the count every time it is called, no matter how many renders have gone by since the effect ran, and several calls inside one event all have to land.",
          "This runs on real React. The effect must stay mount-only.",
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
          "The other fix that actually holds keeps a ref pointing at the newest count, and lets the published callback read the ref instead of its own captured local. A ref is one mutable box that survives every render, so the mount closure captures the box rather than the number inside it, and a box never goes stale. React 19.2's `useEffectEvent` packages the same idea; React 18.3.1, which this course runs, does not have it.",
          "It is worth being able to write, and worth reaching for second. The updater says what it means in one expression and keeps the whole increment inside React's own queue. The ref version splits the state across two places that have to be kept in sync by hand. Note the bare `latest.current = count` in the render body: that is the line doing the syncing, it is a render-time ref write of the kind React's documentation advises against, and it is the line a later edit will delete.",
          "The approach that looks obvious and still does not pass this suite is worth naming too: changing the deps to `[count]`, so the effect republishes a callback closing over the newest value. It fixes ticks across separate events and still fails the same-event tests, because within one event no render has happened yet and every republished callback is still reading the value from before. Three `tick()` calls in one handler queue `[1, 1, 1]` and land on 1. Widening a dependency array cannot make a callback compose with itself.",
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
    id: 'r-deps', num: '08', track: 'react', title: 'Dependency arrays and Object.is',
    short: 'React compares each dependency with its previous value using Object.is, and runs the effect again if one changed. An object or array rebuilt on every render always counts as changed.',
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
      { model: "After each render, React compares the new deps array to the previous one, slot by slot, using `Object.is`. If any slot changed, the effect re-runs. If every slot is equal, it doesn't. When there is an array, that comparison alone decides whether the effect re-runs after a re-render, and React never looks at what the values mean." },
      "Two special cases first, because both of them trip people up.",
      "1. No array at all does not mean \"compare nothing\". It means React skips the comparison and re-runs the effect after every render.",
      "2. An empty array `[]` does not mean \"compare an empty list\". It means there are no slots to compare, so nothing can ever look different. The effect runs on mount and is never replaced for the life of the component. (In development, Strict Mode under `createRoot` adds one extra setup and cleanup on mount as a check.)",
      "Everything in between comes down to one question: what does `Object.is` say about your value? For strings and numbers it compares the value, so `42` is `42`. For objects, arrays and functions it compares identity, which asks whether these are the same object in memory. Two objects with identical contents are still two different objects. Predict all four, then reveal:",
      { code: `console.log("Object.is('pro', 'pro') ->", Object.is('pro', 'pro'));
console.log('Object.is(42, 42)       ->', Object.is(42, 42));
console.log('Object.is({id:1},{id:1})->', Object.is({ id: 1 }, { id: 1 }));
console.log('Object.is([1], [1])     ->', Object.is([1], [1]));`,
        expected: ["Object.is('pro', 'pro') -> true", 'Object.is(42, 42)       -> true', 'Object.is({id:1},{id:1})-> false', 'Object.is([1], [1])     -> false'] },
      "Identity, not deep equality. Primitives compare by value. Objects, arrays and functions compare by reference, and your component body rebuilds them on every render, so `{ id }` never matches last render's `{ id }`. An inline object dep re-fires the effect on every render, including renders caused by state it never touches.",
      { pitfall: "The comparison fails in both directions", paras: [
        "A fresh-reference dep re-runs the effect forever. That is noisy, but at least it is visible. A missing dep is the same comparison failing silently: the effect reads a value React is not watching, nothing re-runs when that value changes, and the old closure keeps serving stale reads. That is the stale-closure bug, and this time you caused it yourself by hiding the value from React.",
      ] },
      { deepdive: "Where last render's array lives", paras: [
        "Each component instance keeps its hooks as a list on React's internal fiber, in call order — slot 1, slot 2, slot 3. An effect's slot stores the previous deps array, and the comparison walks stored against new, index by index. Nothing is keyed by name; position is the only identity a hook has.",
        "That storage model is the real content of the rules of hooks: a conditional hook call shifts every later hook into the wrong slot, and deps start being compared against a different hook's history. The lint rule about call order and the one about exhaustive deps are guarding the two halves of the same comparison.",
      ] },
      "React doesn't ask whether your data changed. It asks whether each slot is the exact same thing it was last time. Your component body runs fresh on every render, so any object literal in it is brand new every time, and brand new can never be the same thing as last time.",
      "So give React slots it can match. Depend on exactly what the effect reads, and make each dep a primitive where you can: reach through for `user.id` rather than `user`. A reference that has to be a dep needs an identity that survives the render: state, the ref object itself (not `ref.current`), a memo, or a prop the parent keeps the same. An object or array literal written in the render body never qualifies, because it is new every render.",
      "Recap: (1) React compares the new deps array to the previous one slot by slot with `Object.is`, and when there is an array, nothing else decides whether the effect re-runs after a re-render. (2) No array at all skips the comparison and re-runs the effect after every render. (3) `[]` has no slots to compare, so the effect runs on mount and is never replaced. (4) Primitives can match across renders; an object, array or function rebuilt in the body never can. (5) Depend on primitives where you can, and on references with a stable identity where you can't.",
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
        "Fix the deps so the effect re-runs exactly when the synced fields change. Depend on the values the effect reads, not the wrapper object around them. The tests also fail a sync on a re-render that changed nothing, so deleting the array entirely is not a fix.",
        "This runs on real React. `mountProfile(api)` renders it and hands back `send`, so `await send({ plan: 'pro' })` re-renders it with that one prop patched — a parent-driven update, which is the ordinary way a dep slot moves.",
      ]),
      stub: SYNC_API + `

function Profile({ api, id, plan, theme }) {
  const user = { id, plan };
  React.useEffect(() => {
    api.sync(user.id, user.plan);
  }, [user]);
  return <p data-theme={theme}>{user.id} / {user.plan}</p>;
}`,
      solution: SYNC_API + `

function Profile({ api, id, plan, theme }) {
  const user = { id, plan };
  React.useEffect(() => {
    api.sync(user.id, user.plan);
  }, [api, user.id, user.plan]); // unchanged values match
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
        H('Approach', ["Deps are compared one slot at a time with `Object.is`. A rebuilt object loses every time; the strings inside it match whenever they are unchanged. List what the effect reads: `api`, `user.id` and `user.plan`. The parent passes the same `api` object on every render, so that slot always matches."]),
        H('Solution', ["Two primitive slots plus a stable `api`: the comparison now fails only when a synced field really changed. `[]` would silence the re-syncs the tests demand; no array at all fires per render — both are caught."],
          `React.useEffect(() => {
  api.sync(user.id, user.plan);
}, [api, user.id, user.plan]); // unchanged values match`),
      ],
    },
    variants: [
      {
        key: 'r-deps.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: which effects re-fire', fileLabel: 'read-only',
        paras: P([
          "This is real React. Two `Object.is` probes run first, then `Panel` mounts and two state changes re-render it. `r.text()` is what the component rendered.",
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
  }, [api, digest, volume]);
  React.useEffect(() => {
    api.audit();
  }, [api]);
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
          H('Approach', ["(1) reads `api`, `digest` and `volume`, so list all three — leave out either field and the effect goes stale when it changes. (2) reads only `api`, which the parent passes once and never replaces, so a deps array holding just `api` never changes after mount."]),
          H('Solution', ["Deps mirror reads: `[api, digest, volume]` for the save and `[api]` for the audit. `api` is the same object on every render, so it never causes a re-run, and the audit runs once."],
            `React.useEffect(() => {
  api.save(digest, volume);
}, [api, digest, volume]);
React.useEffect(() => {
  api.audit();
}, [api]);`),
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
  const config = { id: 1 };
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
  stash.id = pass;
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
          "An effect must push `'fetch '` followed by the id onto `log` when the component mounts and every time `id` changes. A new `n` must not refetch, and a re-render handing over the `id` it already had must not refetch either.",
        ]),
        stub: WATCH_MOUNT + `

function Watcher({ log, id, n }) {
  const query = { id };
  React.useEffect(() => {
    log.push('fetch ' + query.id);
  }, [query]);
  return <p>watching {query.id}, n = {n}</p>;
}`,
        solution: WATCH_MOUNT + `

function Watcher({ log, id, n }) {
  const query = { id };
  React.useEffect(() => {
    log.push('fetch ' + id);
  }, [log, id]);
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
          H('Nudge', ["Every reactive value the effect body reads belongs in its deps array. Which value is the body reading here, and does it ever pass `Object.is` against the previous render's?"]),
          H('Approach', ["`query` is allocated fresh every render, so `[query]` fails `Object.is` every time and the effect fires on every render. Read the primitive that actually decides the fetch, `id`, directly in the effect, and list what the body now reads: `log` and `id`. The parent passes the same `log` array every time, and a string compares by value, so an unchanged id is a match and a new `n` is invisible."]),
          H('Solution', ["Only the `id` slot ever changes. Leave `query` in the body for the output if you like it there, but the effect no longer reads it, so it is not a dependency."],
            `React.useEffect(() => {
  log.push('fetch ' + id);
}, [log, id]);`),
        ],
        debrief: D([
          "If `query` has to stay an object — because something downstream wants the whole thing — the fix is to give it a stable identity instead of removing it from the deps. `useMemo(() => ({ id }), [id])` rebuilds the object only when `id` changes, so `query` becomes a correct dependency rather than a broken one, and the effect fires exactly when it should.",
          "Choose between them on what the object is for. If nothing but the effect reads `query`, reading `id` directly and depending on it is simpler and has one less moving part — the memo is ceremony around a value you didn't need to preserve. If `query` is passed to a memoized child or into another hook's deps, its identity is already load-bearing and the memo is what you wanted anyway.",
          "What both versions reject is the shortcut of leaving `[query]` alone and adding a guard inside the effect body to bail out when the id hasn't changed. That trades a re-run you can see in the deps array for a comparison buried in the body, and it still runs every render — it just does nothing loudly instead of quietly.",
        ], WATCH_MOUNT + `

function Watcher({ log, id, n }) {
  const query = React.useMemo(() => ({ id }), [id]); // identity earned
  React.useEffect(() => {
    log.push('fetch ' + query.id);
  }, [log, query]);
  return <p>watching {query.id}, n = {n}</p>;
}`),
      },
    ],
  },
  // ── 08b · Checkpoint: effects and closures ────────────────────
  {
    id: 'r-effect-check', num: '08b', track: 'react', title: 'Checkpoint: React effects',
    short: 'Problems about React effects that mix this section\'s two lessons, without telling you which ideas apply.',
    sectionCheckpoint: true,
    meta: {
      prerequisites: ['r-stale', 'r-deps'],
      objectives: [
        'Say which of the two rules a failing effect is breaking, with nothing on the page naming it',
        'Fix one component whose deps array and whose captured value are both wrong',
        'Choose between naming a value in the deps and writing a callback that never reads it',
      ],
      difficulty: 'intermediate',
      runtime: 'react',
      tags: ['checkpoint', 'react', 'useEffect', 'dependencies'],
    },
    lessonTitle: 'Capture and comparison, in one file',
    orientation: ORI({
      hook: 'You added the value the linter asked for to the deps array. The number unfroze, and the subscription started reopening on every single tick.',
      what: "A section checkpoint puts the section's concepts in one file and never says which is which. The two here are what a callback kept from the render that made it, and what `Object.is` says about each dep slot. Both are live in the same effect.",
      terms: [
        ['dep slot', 'One position in the dependency array. React compares it with `Object.is` against whatever sat in that position last render, and any slot that fails re-runs the effect.'],
        ['capture', 'What a callback keeps from the render that created it. It never refreshes — a later render makes a different callback instead.'],
        ['functional updater', 'Passing `(n) => n + 1` to a setter instead of a number, so React supplies the current value at apply time and the callback reads nothing out of its own render.'],
        ['mixed retrieval', "Recall with more than one rule in play and no heading naming which one. It is slower and less pleasant than practising a single lesson's variants. It is also the kind of practice that is still there a week later."],
      ],
    }),
    lessonBody: L([
      { model: "The deps array decides when React replaces an effect's callback. What that callback captured decides what it can see until then." },
      "Nothing new here. Both rules already showed up earlier in this section.",
      "The first rule is about capture. A callback keeps the values of the render that created it, and it never refreshes. It reads that render's variables, and no later render changes them. A later render makes a different callback instead.",
      "The second rule is about comparison. React checks each dep slot with `Object.is` against last render's array. Any slot that fails re-runs the effect and replaces the callback.",
      "They are worth meeting together because a single `useEffect` is where they meet. The array decides how often the callback is replaced. The capture decides what the callback can see in between. Neither answer means anything on its own.",
      "Practise one lesson's variants back to back and the heading has already told you which rule is in play. That is blocked practice. The fluency it builds belongs to the heading rather than to you.",
      "Mixed, the diagnosis comes first. Two symptoms turn up in this lesson. A count that will not climb is about what a callback kept. A subscription that reopens on a render where nothing changed is about what a dep slot compared. They can sit two lines apart in the same component, and telling them apart is the step being measured.",
      "One warm-up that needs both. `key` is rebuilt in the body, `fire` is written inside the effect, and both calls to `fire` land in the same event. Decide all three lines, then reveal:",
      { code: `let fire;

function Box({ tag }) {
  const [n, setN] = React.useState(0);
  const key = { tag: tag };
  React.useEffect(() => {
    console.log('effect for', key.tag, 'sees n =', n);
    fire = () => setN(n + 1);
  }, [key]);
  return <p>{tag + ' ' + n}</p>;
}

const r = render(Box, { tag: 'a' });
await r.act(() => { fire(); fire(); });
console.log(r.text());`,
        expected: ['effect for a sees n = 0', 'effect for a sees n = 1', 'a 1'] },
      "Walk it one step at a time.",
      "1. Mount renders `Box`. The effect runs, logs `effect for a sees n = 0`, and assigns `fire` as a callback that closes over `n = 0`.",
      "2. The script calls `fire()` twice inside one event. Both calls run that same callback, so both compute `0 + 1` and queue the value `1`. React processes the queue and lands on 1, not 2.",
      "3. The new value re-renders `Box`. `key` is a fresh object, so its dep slot fails `Object.is` even though `tag` never moved. The effect runs again and logs `effect for a sees n = 1`.",
      "4. `r.text()` prints `a 1`.",
      "Two bugs, and the second one is quietly covering for the first. Every re-run hands `fire` a closure over a newer `n`. That is why the count climbs at all across separate events. It is also why it still cannot climb twice inside one.",
      { pitfall: "Naming the value in the deps is not the same fix", paras: [
        "Say a callback reads a state value that it also writes. Listing that value in the deps array really does end the staleness. The effect re-runs after every change, so the callback is never more than one render old.",
        "It costs two things. The effect now depends on the value its own callback moves, which is a re-run per event forever. And one render old is still old, so two writes inside a single event read the same value anyway.",
        "The updater ends the staleness without touching the re-run policy. The deps array is for the values the body reads on the way in.",
      ] },
      { deepdive: "The deps array is a staleness budget", paras: [
        "Between two runs of an effect, the callback it registered stays frozen at the render that created it. So the array is more than a re-run policy. It is the answer to how old these values are allowed to get.",
        "`[]` says forever. `[room]` says until `room` moves. No array at all says one render. Whether that budget is a problem is a separate question, and what decides it is what the callback actually reads.",
        "This is also why the two fixes do not compete. Naming a value in the deps shortens the budget by replacing the callback more often. An updater makes the budget irrelevant, because the callback then reads nothing out of its render at all.",
        "The combination that cannot stay correct is a callback that reads a value it captured, inside an effect that is never replaced, once that value changes. `[]` plus `setCount(count + 1)` is the common case: after the first tick it keeps writing the same number.",
      ] },
      "Expect these to be harder than the items they are built from. Both rules are live in every one, and nothing on the page says which of them a given symptom belongs to.",
      "Once the diagnosis comes easily, the short version is this. An effect is only as fresh as the render that last replaced its callback.",
      "Recap: (1) A callback keeps the values of the render that created it, and it never refreshes. (2) React compares each dep slot with `Object.is` against last render's array, and one failed slot re-runs the effect and replaces the callback. (3) An object rebuilt in the render body is a new object every render, so its slot can never match. (4) Naming a value in the deps keeps the callback fresh by replacing it more often, while an updater keeps the write correct by reading nothing out of the render at all. (5) A callback that reads captured state inside an effect that never re-runs goes stale as soon as that state changes.",
    ]),
    example: `// The two rules in one component: a dep slot that can never match, and a
// callback that keeps the render it was born in.
let fire;

function Watcher({ room }) {
  const [beats, setBeats] = React.useState(0);
  const filter = { room: room };
  React.useEffect(() => {
    console.log('effect ran for', filter.room, '| captured beats =', beats);
    fire = () => setBeats(beats + 1);
  }, [filter]);
  return <p>{room + ' / ' + beats}</p>;
}

const r = render(Watcher, { room: 'lobby' });
await r.act(() => { fire(); fire(); fire(); });
console.log('three fires in one event ->', r.text());
await r.update(Watcher, { room: 'lobby' });
console.log('a re-render that changed nothing ran the effect again');`,
    intro: {
      key: 'r-effect-check.intro', kind: 'fix', kindLabel: 'checkpoint · fix the bug', title: 'Fix the watcher that resubscribes and miscounts', fileLabel: 'watcher.jsx',
      assesses: ['react.stale-diagnosis', 'react.deps-deliberate'],
      paras: P([
        "`Watcher` subscribes to the ticker and counts every beat it is handed, and it should start a fresh subscription whenever `room` changes. It opens another subscription on renders where nothing about the room changed. And inside any event that delivers more than one beat, the count moves by only one.",
        "Two bugs, one from each lesson of this section, and each has a test of its own.",
        "Leave the ticker and the mounter alone.",
        "This runs on real React. `mountWatcher(ticker)` renders it and hands back `send`, so `await w.send({ room: 'attic' })` is a parent switching rooms; `t.subscribes()` counts every `subscribe` call the component has ever made, and `t.active()` is how many are open now.",
      ]),
      stub: BEAT_TICKER + `

function Watcher({ ticker, room }) {
  const [beats, setBeats] = React.useState(0);
  const filter = { room: room };
  React.useEffect(() => {
    const off = ticker.subscribe(() => setBeats(beats + 1));
    return off;
  }, [filter]);
  return <p>{room + ' / beats ' + beats}</p>;
}`,
      solution: BEAT_TICKER + `

function Watcher({ ticker, room }) {
  const [beats, setBeats] = React.useState(0);
  React.useEffect(() => {
    const off = ticker.subscribe(() => setBeats((n) => n + 1));
    return off;
  }, [ticker, room]);
  return <p>{room + ' / beats ' + beats}</p>;
}`,
      tests: [
        T('mount opens exactly one subscription', "const t = makeTicker(); mountWatcher(t); assertEqual(t.subscribes(), 1, 'subscribe calls'); assertEqual(t.active(), 1, 'live');"),
        T('a re-render that changes nothing does not resubscribe', "const t = makeTicker(); const w = mountWatcher(t); await w.send({}); await w.send({}); assertEqual(t.subscribes(), 1, 'subscribe calls');"),
        T('changing room resubscribes exactly once', "const t = makeTicker(); const w = mountWatcher(t); await w.send({ room: 'attic' }); assertEqual(t.subscribes(), 2, 'subscribe calls'); assertEqual(t.active(), 1, 'live');"),
        T('two ticks in one event both count', "const t = makeTicker(); const w = mountWatcher(t); await w.r.act(() => { t.tick(); t.tick(); }); assertEqual(w.r.text(), 'lobby / beats 2');"),
        T('ticks keep counting across events', "const t = makeTicker(); const w = mountWatcher(t); await w.r.act(() => t.tick()); await w.r.act(() => t.tick()); await w.r.act(() => t.tick()); assertEqual(w.r.text(), 'lobby / beats 3');"),
        T('unmount releases the subscription', "const t = makeTicker(); const w = mountWatcher(t); await w.r.unmount(); assertEqual(t.active(), 0);"),
      ],
      hints: [
        H('Nudge', ["Run the suite and read the two failures apart from each other. One counts `subscribe` calls across renders where the room never moved; the other counts beats inside a single event."]),
        H('Approach', ["The dep slot holds `filter`, an object the body rebuilds every render, so `Object.is` fails every time and the effect re-runs whether or not the room changed. Separately, the callback the effect registers reads `beats` out of the render that created it, so every delivery inside one event queues the same number."]),
        H('Solution', ["Depend on `ticker`, which the body reads, and on `room`, the value that should restart the subscription, and queue a transform instead of a value. Make both changes: fixing the array alone breaks the cross-event test, because re-running on every render was what kept replacing the stale callback. `[]` is not a third option here, since the room has to be able to move the subscription."],
          `React.useEffect(() => {
  const off = ticker.subscribe(() => setBeats((n) => n + 1));
  return off;
}, [ticker, room]);`),
      ],
      debrief: D([
        "Suppose `filter` has to stay, because something downstream wants the object. Then the fix is to give it an identity that survives a render, not to drop it from the array. `useMemo(() => ({ room }), [room])` rebuilds it only when `room` moves. `[ticker, filter]` then becomes a correct dependency instead of a broken one, and the same six tests go green.",
        "Choose between the two on what the object is for. Nothing but this effect reads `filter`, so `[ticker, room]` says the same thing with one less hook and one less place for a later edit to be wrong.",
        "The memo earns its keep when the object is already load-bearing somewhere else, handed to a memoized child or sitting in another hook's deps. Then its identity is something you were maintaining anyway.",
        "Both versions list `ticker`, and no test in this suite can tell whether you did. The mounter hands down the same object for the life of the component, so that slot never moves. List it anyway, because the effect body reads it.",
        "A dependency array that lists only the values some test happens to move is decoration, not a policy. It will be wrong the first time a parent builds a new ticker.",
      ], BEAT_TICKER + `

function Watcher({ ticker, room }) {
  const [beats, setBeats] = React.useState(0);
  const filter = React.useMemo(() => ({ room: room }), [room]); // identity earned
  React.useEffect(() => {
    const off = ticker.subscribe(() => setBeats((n) => n + 1));
    return off;
  }, [ticker, filter]);
  return <p>{room + ' / beats ' + beats}</p>;
}`),
    },
    variants: [
      {
        key: 'r-effect-check.v1', kind: 'predict', kindLabel: 'checkpoint · predict output', title: 'Predict: which effect ran, and what it could see', fileLabel: 'read-only',
        assesses: ['react.deps-deliberate', 'react.stale-diagnosis'],
        misconceptions: [
          {
            id: 'react.effect-sees-latest',
            match: { kind: 'output', lines: ['render a 1', 'filter effect a', 'render b 2', 'filter effect b', 'peek sees page 2'] },
            note: 'an effect that is still around sees the latest render\'s values',
            fix: 'The effect is not still around — the callback it left behind is, frozen at the render that created it. An empty dep array means that callback is never replaced, so it reads the props of the mount render forever.',
          },
          {
            id: 'react.object-dep-matches-by-value',
            match: { kind: 'output', lines: ['render a 1', 'filter effect a', 'render b 2', 'peek sees page 1'] },
            note: 'a dep declared in the body holds the same object from one render to the next',
            fix: 'The body runs again on every render, so `const filter = { topic: topic }` builds a new object each time. `Object.is` compares last render\'s object with this one, finds two different objects, and re-runs the effect. The topic changed here as well, but the slot would fail the same way on a render where nothing changed.',
          },
        ],
        paras: P([
          "This is real React. Two effects with two different arrays, one update from the parent, and a callback the second effect leaves behind for the script to call afterwards. A component logs from its body before either of its effects runs, and `r.update(Feed, props)` re-renders the same instance with new props.",
        ]),
        code: `let peek;

function Feed({ topic, page }) {
  const filter = { topic: topic };
  console.log('render', topic, page);
  React.useEffect(() => {
    console.log('filter effect', filter.topic);
  }, [filter]);
  React.useEffect(() => {
    peek = () => console.log('peek sees page', page);
  }, []);
  return <p>{topic + '/' + page}</p>;
}

const r = render(Feed, { topic: 'a', page: 1 });
await r.update(Feed, { topic: 'b', page: 2 });
peek();`,
        expected: ['render a 1', 'filter effect a', 'render b 2', 'filter effect b', 'peek sees page 1'],
        tests: [],
        hints: [
          H('Nudge', ["Two arrays, two policies. `[filter]` holds an object the body rebuilds; `[]` holds nothing that could ever differ. Which effect can run twice, and which one is stuck with the render that made it?"]),
          H('Approach', ["Each render logs from its body first, then its effects run.", "1. Mount prints `render a 1`. The filter effect runs and reads `'a'`. The `[]` effect stores a `peek` that closes over `page = 1`.", "2. The update prints `render b 2`. `filter` is a fresh object, so its slot fails `Object.is` and the filter effect runs again, this time with `'b'`.", "3. The `[]` effect is never replaced, so `peek` still holds the mount render's `page`."]),
          H('Solution', ["The object dep re-fires here on a render where the topic really did change, and would re-fire just the same on one where nothing changed at all. The empty array never re-fires, so `peek` reports `1` while the screen says `2`."],
            `render a 1
filter effect a
render b 2
filter effect b
peek sees page 1`),
        ],
      },
      {
        key: 'r-effect-check.v2', kind: 'compare', kindLabel: 'checkpoint · compare & explain', title: 'Compare: two fixes for a count that stopped climbing', fileLabel: 'read-only',
        assesses: ['react.deps-deliberate', 'react.stale-diagnosis'],
        misconceptions: [
          {
            id: 'react.deps-completeness-is-the-goal',
            match: { kind: 'option', optionId: 'a-honest' },
            note: 'a complete dependency array is the goal, whatever it costs',
            fix: 'Completeness is a property of the array against the body, not a goal on its own. When the value the array has to name is the one the effect\'s own handler changes, the fix is to stop reading it — an updater — rather than to declare the read and pay a re-subscription per tick.',
          },
          {
            id: 'react.lint-rule-is-the-spec',
            match: { kind: 'option', optionId: 'b-underdeclares' },
            note: 'the exhaustive-deps rule is the specification, so silencing it is the bug',
            fix: 'The rule reads the body you wrote and asks for what that body reads. `setBeats((n) => n + 1)` reads nothing, so there is nothing to declare and the rule has nothing to say — the read was deleted, not hidden.',
          },
        ],
        paras: P([
          "Both versions below keep the count moving across separate ticks. Tick either one, one tick per event, and the number moves.",
          "Read both, then commit to the one claim that holds. It is a claim about what the counting costs, not about whether it counts.",
        ]),
        a: {
          label: 'A — name the value in the deps',
          code: `function Watcher({ ticker, room }) {
  const [beats, setBeats] = React.useState(0);
  React.useEffect(() => {
    const off = ticker.subscribe(() => setBeats(beats + 1));
    return off;
  }, [ticker, room, beats]);
  return <p>{room + ' / beats ' + beats}</p>;
}`,
        },
        b: {
          label: 'B — queue a transform instead',
          code: `function Watcher({ ticker, room }) {
  const [beats, setBeats] = React.useState(0);
  React.useEffect(() => {
    const off = ticker.subscribe(() => setBeats((n) => n + 1));
    return off;
  }, [ticker, room]);
  return <p>{room + ' / beats ' + beats}</p>;
}`,
        },
        options: [
          O('b-cheaper', "B is better. A's deps include `beats`, the one value its own handler exists to change, so every tick moves a slot, re-runs the effect and subscribes again — counting turns into subscription churn. B's handler never reads `beats`, so nothing ever has to replace it, and the effect re-runs only when `ticker` or `room` really moves.", true),
          O('a-honest', "A is better. Its array is honest about everything the effect body reads, which is the property that makes a dependency array worth checking at all — B's array is shorter because it hides a read rather than because it removed one."),
          O('equivalent', "They are equivalent. Both render the same number for the same ticks, and the array only decides when the effect re-runs — a re-run that ends in the same kind of handler on the same ticker is not a difference anything can observe."),
          O('b-underdeclares', "B is wrong. Its effect body still depends on `beats` to work out the next count, and leaving out a value the body depends on is exactly what the exhaustive-deps rule exists to make you add."),
        ],
        explain: D([
          "A's array holds the one value A's handler exists to move. Follow what one tick does.",
          "1. The tick fires the handler, and the handler calls `setBeats`.",
          "2. That state change re-renders the component.",
          "3. The new render finds `beats` different in its slot, so the effect runs again.",
          "4. Running the effect again means subscribing again.",
          "Three ticks, four subscriptions, one of them live. The count is right, and the subscription has been rebuilt once per beat to keep it right.",
          "The argument for A is right about the rule and wrong about which code the rule is judging. A dependency array lists what the effect body reads. A's body really does read `beats`, inside the handler, so listing it is correct.",
          "The move is not to lie about the read. It is to delete it. `setBeats((n) => n + 1)` hands React a transform, React supplies the value at apply time, and the read the array existed to declare is gone. B's array is shorter because B's body is smaller, not because B is hiding anything.",
          "A's freshness is also exactly one render deep, which is the part the cost argument understates. Two ticks inside a single event both run the handler that was registered before either of them arrived. Both queue the same number, so A lands on one beat rather than two. That is the collapse the updater exists to prevent, and A pays a subscription per tick to land there anyway.",
          "A value that appears in a deps array only because the handler writes it is a value the handler should not be reading.",
        ], `}, [ticker, room, beats]); // A: the handler moves beats, so every tick subscribes again
}, [ticker, room]);        // B: the handler reads nothing, so nothing has to replace it`),
        tests: [],
        hints: [
          H('Nudge', ["Count what each version hands the ticker, not what each version renders. Ten ticks in ten events: how many times has `subscribe` been called?"]),
          H('Approach', ["A's array holds `beats`, and A's handler exists to change `beats`. So every tick moves a dep slot, a moved slot re-runs the effect, and the re-run subscribes again.", "B's handler queues a transform instead. It reads nothing out of its render, so nothing ever has to replace it. B's array holds only the two values that decide which subscription it wants."]),
          H('Solution', ["B, and the arithmetic is the whole argument: A pays a fresh subscription per tick to keep current a value that B never reads."]),
        ],
      },
    ],
  },
  // ── 09 · State updates and batching ───────────────────────────
  {
    id: 'r-batch', num: '09', track: 'react', title: 'State updates and batching in React',
    short: 'A set call queues an update for a later render. A value replaces the result so far, and an updater function computes the next result from it.',
    meta: {
      prerequisites: [],
      objectives: [
        'Explain why a handler keeps reading the old state value after it calls a set function, even after the component renders again',
        'Predict the result of a queue that mixes plain values and updater functions',
        'Distinguish rendering, where queued updates are applied, from committing, where the DOM changes',
        'Use an updater function when the next state depends on the previous state',
      ],
      difficulty: 'foundational',
      runtime: 'react',
      tags: ['react', 'useState', 'batching'],
    },
    lessonTitle: 'How React applies queued state updates',
    orientation: ORI({
      hook: 'A handler calls `setCount(count + 1)` three times, and the count increases by one. A `console.log(count)` placed after the three calls still prints the old value.',
      what: 'React stores each component\'s state and passes the current values to every render. A set call adds an update to a queue, and a later render applies the queue to calculate the new state.',
      terms: [
        ['render', 'React calling your component function to calculate what the UI should show. React applies queued state updates while rendering.'],
        ['commit', 'React applying the result of a render to the DOM. The screen changes here, after the render has finished.'],
        ['snapshot', 'The state values one render received. Handlers created during that render keep reading those values, even after later renders.'],
        ['updater function', 'A function such as `(c) => c + 1` passed to a set call. React calls it with the result of the updates queued before it.'],
        ['batching', 'Processing several queued updates in one render instead of rendering after each set call.'],
      ],
    }),
    lessonBody: L([
      { scene: {
        title: 'Three calls, one added',
        label: 'The first render, a queue of updates, the second render, a timer and the page',
        height: 268,
        items: [
          { id: 'r1', kind: 'box', x: 4, y: 4, w: 112, h: 88, title: 'First render', value: 'count = 0', caption: 'never changes' },
          { id: 'queue', kind: 'box', x: 124, y: 4, w: 112, h: 88, title: 'Queue', soft: true },
          { id: 'r2', kind: 'box', x: 244, y: 4, w: 112, h: 88, title: 'Second render', value: 'count = 1', hidden: true },
          { id: 'timer', kind: 'box', x: 4, y: 176, w: 112, h: 88, title: 'Timer', value: 'waiting', hidden: true },
          { id: 'page', kind: 'box', x: 136, y: 136, w: 220, h: 128, title: 'The page', window: true },
          { id: 'button', kind: 'box', x: 212, y: 192, w: 68, h: 46, value: '0' },
          { id: 'u1', kind: 'chip', x: 60, y: 50, value: '1', hidden: true },
          { id: 'u2', kind: 'chip', x: 60, y: 50, value: '1', hidden: true },
          { id: 'u3', kind: 'chip', x: 60, y: 50, value: '1', hidden: true },
          { id: 'mouse', kind: 'pointer', x: 320, y: 236, hidden: true },
        ],
        wires: [{ id: 'reads', d: 'M60 175V94' }],
        views: [{
          probe: `let r;
let renders = 0;
const queue = [];
const page = () => 'button: ' + r.text();
const updates = () => [0, 1, 2].map((i) => 'u' + (i + 1) + ': ' + (queue[i] ?? 'none'));
const tell = (...parts) => console.log(parts.join(' | '));

function Counter() {
  const [count, setCount] = React.useState(0);
  const me = ++renders;
  const scope = 'r' + me + ': count = ' + count;
  if (me > 1) {
    queue.length = 0;
    tell('render-2', scope, page(), ...updates());
  }
  React.useLayoutEffect(() => { if (me > 1) tell('commit-2', scope, page()); });
  const add = () => { queue.push(count + 1); setCount(count + 1); };
  return <button onClick={() => {
    add();
    add();
    add();
    tell('calls', scope, ...updates(), page());
    setTimeout(() => tell('timeout', 'timer: logs ' + count, scope, page(), 'reads: ' + (me === 1 ? 'on' : 'off')), 0);
    tell('timer', 'timer: waiting', 'reads: ' + (me === 1 ? 'on' : 'off'), scope);
  }}>{count}</button>;
}

r = render(<Counter />);
tell('commit-1', 'r1: count = 0', page(), 'r2: none');
await r.act(() => r.find('button').props.onClick());
await new Promise((done) => setTimeout(done, 10));`,
          steps: [
            { id: 'commit-1', lit: ['r1'],
              note: "React renders the component for the first time. This render gets `count` = 0, so the button on the page shows 0." },
            { set: { mouse: { shown: true, to: [256, 222] } }, lit: ['button'],
              note: "A click on the button runs the click handler the first render created." },
            { id: 'calls', lit: ['r1'],
              set: { mouse: { shown: false }, u1: { shown: true, to: [150, 58] }, u2: { shown: true, to: [180, 58] }, u3: { shown: true, to: [210, 58] } },
              note: "The handler calls `setCount(count + 1)` three times. Each call reads this render's `count`, which is 0, so each one queues the same value: 1." },
            { id: 'timer', set: { timer: { shown: true }, reads: { on: true } }, lit: ['timer'],
              note: "The handler also starts a timer with `setTimeout`. Its callback was created in the first render, so it will read that render's `count`." },
            { id: 'render-2', lit: ['r2'],
              set: { u1: { shown: false, to: [300, 50] }, u2: { shown: false, to: [300, 50] }, u3: { shown: false, to: [300, 50] }, r2: { shown: true } },
              note: "React renders again and works through the queue. Each 1 replaces the result before it, so this render gets `count` = 1. The page still shows 0." },
            { id: 'commit-2', set: { button: { value: '1' } }, lit: ['button'],
              note: "React commits the second render, and the page changes to 1." },
            { id: 'timeout', set: { timer: { value: 'logs 0' } }, lit: ['timer', 'r1'],
              note: "The timer fires. The page shows 1, but the callback reads the first render's `count`, so it logs 0." },
          ],
        }],
      } },
      { model: "Calling a state setter schedules an update. It does not change the state variable captured by an existing event handler. A subsequent render receives the updated state." },
      "Two rules explain the picture. The second also covers updater functions, which the picture does not use:",
      "1. A render keeps its own state values. A handler created during that render reads them for as long as it exists, and a set call cannot change them.",
      "2. React applies queued updates during a later render, in order. A plain value replaces the result so far. An updater function receives the result so far and returns the next one.",
      "Here is the code for the picture, with three logs added. Step through it to see which line causes each change:",
      { trace: {
        code: `function Counter() {
  const [count, setCount] = React.useState(0);
  console.log('render with count', count);

  const addThree = () => {
    setCount(count + 1);
    setCount(count + 1);
    setCount(count + 1);
    console.log('handler reads count', count);
    setTimeout(() => {
      console.log('timeout reads count', count);
    }, 0);
  };

  return <button onClick={addThree}>{count}</button>;
}`,
        harness: `const r = render(<Counter />);
await r.act(() => r.find('button').props.onClick());
await new Promise((done) => setTimeout(done, 10));`,
        probe: `let r;
let renders = 0;
const queue = [];
const screen = () => 'screen: ' + (r ? r.text() : 'none');
const pending = () => 'queue: ' + (queue.join(',') || 'empty');
let shown;
const returned = () => 'returned: <button>' + shown.props.children + '</button>';
const tell = (...parts) => console.log(parts.join(' | '));

function Counter() {
  const [count, setCount] = React.useState(0);
  const me = ++renders;
  const scope = 'r' + me + ': count = ' + count;
  if (me > 1) {
    const walk = queue.map((v, i) => (i ? queue[i - 1] : 0) + ' → ' + v);
    tell('apply-' + me, 'queue: ' + walk.join(','), scope, screen());
    queue.length = 0;
  }
  tell('render-' + me, scope, pending(), screen());
  React.useLayoutEffect(() => { if (r) tell('commit-' + me, scope, screen()); });
  const set = (v) => {
    queue.push(v);
    setCount(v);
    tell('set-' + queue.length, scope, pending(), screen());
  };
  const addThree = () => {
    set(count + 1);
    set(count + 1);
    set(count + 1);
    tell('handler', scope, screen());
    setTimeout(() => tell('timeout', scope, screen()), 0);
  };
  shown = <button onClick={addThree}>{count}</button>;
  tell('return-' + me, returned(), ...(me > 1 ? [screen()] : []));
  return shown;
}

r = render(<Counter />);
tell('commit-1', screen());
await r.act(() => r.find('button').props.onClick());
await new Promise((done) => setTimeout(done, 10));`,
        phases: ['First render', 'First commit', 'Click handler', 'Second render', 'Second commit', 'Timeout'],
        lanes: [
          { id: 'r1', label: 'First render: its variables', show: 'scope', tag: 'read by addThree and its timeout' },
          { id: 'queue', label: 'Queued updates', show: 'queue' },
          { id: 'r2', label: 'Second render: its variables', show: 'scope', tag: 'read by a new addThree' },
          { id: 'returned', label: 'Component returned', show: 'value' },
          { id: 'screen', label: 'On the screen', show: 'screen' },
        ],
        steps: [
          { id: 'render-1', line: 3, phase: 0, set: { r1: 'count = 0', queue: [] }, lit: ['r1'], logs: ['render with count 0'],
            note: "The first render receives `count` = 0. This `count` never changes." },
          { id: 'return-1', line: 15, phase: 0, set: { returned: '<button>0</button>' }, lit: ['returned'],
            note: "The component returns a button showing 0. Nothing is on the screen yet." },
          { id: 'commit-1', phase: 1, set: { screen: '0' }, lit: ['screen'], click: true,
            note: "React commits the first render, and the button appears on the screen. Click the 0 to run `addThree`." },
          { id: 'set-1', line: 6, phase: 2, set: { queue: ['1'] }, lit: ['r1'],
            note: "`count` is 0, so `count + 1` is 1. The call queues the value 1 and leaves `count` alone." },
          { id: 'set-2', line: 7, phase: 2, set: { queue: ['1', '1'] }, lit: ['r1'],
            note: "`count` is still 0, so this call queues 1 as well." },
          { id: 'set-3', line: 8, phase: 2, set: { queue: ['1', '1', '1'] }, lit: ['r1'],
            note: "The third call reads the same 0 and queues another 1." },
          { id: 'handler', line: 9, phase: 2, lit: ['r1'], logs: ['handler reads count 0'],
            note: "The log reads the same `count`. No set call has changed it, and the screen still shows 0." },
          { line: 10, phase: 2, lit: ['r1'],
            note: "The timeout callback is created here, inside the first render's `addThree`, so it reads the first render's `count` too." },
          { id: 'apply-2', line: 2, phase: 3, set: { queue: ['0 → 1', '1 → 1', '1 → 1'], r2: 'count = 1' }, lit: ['queue', 'r2'],
            note: "The handler has finished, so React renders again and works through the queue from 0. Each entry replaces the result with 1, so this render receives `count` = 1." },
          { id: 'render-2', line: 3, phase: 3, set: { queue: [] }, lit: ['r2'], logs: ['render with count 1'],
            note: "The second render logs its own `count`. The first render's `count` is still 0." },
          { id: 'return-2', line: 15, phase: 3, set: { returned: '<button>1</button>' }, lit: ['returned', 'screen'],
            note: "The component has returned a button showing 1. The screen still shows 0, because React has not committed this render." },
          { id: 'commit-2', phase: 4, set: { screen: '1' }, lit: ['screen'],
            note: "React commits the second render, and the button on the screen changes to 1." },
          { id: 'timeout', line: 11, phase: 5, lit: ['r1'], logs: ['timeout reads count 0'],
            note: "The timeout fires. The screen shows 1, but this callback belongs to the first render, so it logs 0." },
        ],
      } },
      "The steps also show batching. The three set calls produced one render, not three, because React processed the updates queued during the click together. That is the usual behavior, not a guaranteed number of renders, and the deep dive below explains why.",
      "When a queue mixes plain values and updater functions, React works through it in order. Walk this queue to see what the button shows after one click. Then change the `10` line to `count + 10` or to an updater, or move it, and walk it again:",
      { start: 5, queue: [
        { form: 'updater', n: 1 },
        { form: 'updater', n: 1 },
        { form: 'value', n: 10 },
        { form: 'updater', n: 1 },
      ] },
      "A plain value discards the result of everything queued before it, and an updater after it starts from that value. `count + 10` is a plain value too: JavaScript calculates it from this render's `count` before `setCount` is called.",
      "Applying the queue is part of rendering, which means calling your component function to calculate the next UI. React then commits the result to the DOM, and the screen shows the new value only after the commit.",
      { pitfall: "Strict Mode can call updater functions twice in development", paras: [
        "An updater function should only compute the next state from the previous one. In development, Strict Mode can call an updater twice to expose updaters that do anything else. An updater that mutates its argument, increments an outside counter or sends a request can do that work twice. Move that code into the event handler or an effect.",
      ] },
      { deepdive: "Batching, and why render counts are not guaranteed", paras: [
        "React 18 with `createRoot` batches updates wherever they are queued: in event handlers, timeouts, promise callbacks and native event listeners. React 17 batched only inside React event handlers. Updates queued during the same synchronous run of code are usually processed in one render.",
        "Treat that as the usual case, not a count you can rely on. React gives updates different priorities, so an update inside `startTransition` can be rendered after more urgent updates, and a render in progress can be interrupted and started again. When an update leaves the state equal under `Object.is`, React can skip re-rendering, although it may still call your component once before it bails out. In development, Strict Mode calls your component function twice for each render. How many times your component function runs is not part of its contract, so write components that produce the same result however many times they render.",
        "`flushSync(() => setCount(5))` makes React render and commit the update before the next line runs. It exists for cases such as measuring the DOM right after an update. It does not change the `count` variable in the running handler, which still holds the value from its own render.",
      ] },
      "Choose the form for each set call. If the next state is calculated from the previous state, pass an updater function. If the new state does not depend on the old one, such as clearing an input, pass the value.",
      "Recap: (1) A set call schedules an update. A handler keeps the state values of the render that created it, even after later renders. (2) A later render applies the queue in order: a value replaces the result so far, and an updater function computes the next result from it. (3) The screen changes when React commits that render. (4) When the next state depends on the previous state, pass an updater function.",
    ]),
    example: `function Counter() {
  const [count, setCount] = React.useState(1);
  console.log('render, count =', count);

  const update = () => {
    setCount(count + 10);
    setCount((c) => c * 2);
  };

  return <button onClick={update}>{count}</button>;
}

// harness: mount Counter, then click its button twice
const r = render(<Counter />);
await r.act(() => r.find('button').props.onClick());
await r.act(() => r.find('button').props.onClick());`,
    intro: {
      key: 'r-batch.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the add-three button', fileLabel: 'stepper.jsx',
      version: 2,
      paras: P([
        "`Stepper` sells by the crate: `addThree` calls `setQty(qty + 1)` three times and moves the count by one. All three calls read this render's `qty`, so the queue holds the same replacement value three times.",
        "Rewrite the updates as updaters so each one builds on the last. The tests mix `addThree` and `addOne` inside one event, so every update that derives from previous state has to compose. One event must still cost exactly one render.",
        "This runs on real React, so the batching is React's own. `clicks(r, 'three', 'one')` fires both buttons inside a single `act()`, which is one event. `stats.mark()` is how the tests count the renders it cost.",
      ]),
      stub: RENDER_METER + `

function makeStepper(stats) {
  return function Stepper() {
    stats.mark();
    const [qty, setQty] = React.useState(0);
    const addOne = () => setQty(qty + 1);
    const addThree = () => {
      setQty(qty + 1);
      setQty(qty + 1);
      setQty(qty + 1);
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
        H('Solution', ["`setQty(qty + 3)` once would pass a single click and fail two `addThree` clicks in one event: both read the same `qty`, so the second replacement overwrites the first and the count moves by three, not six. Updaters compose no matter what shares the queue."],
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
        key: 'r-batch.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict the cart quantity', fileLabel: 'read-only',
        paras: P([
          "The cart starts with one item. Its click handler queues three state updates. After one click, what quantity does the handler read, and what quantity does React render?",
          "Predict both values before checking your answer.",
        ]),
        version: 3,
        code: `function Cart() {
  const [qty, setQty] = React.useState(1);
  const bump = () => {
    setQty((q) => q + 1);
    setQty((q) => q + 1);
    setQty(qty + 5);
    console.log('handler sees', qty);
  };
  return <p>{qty}<button name="bump" onClick={bump} /></p>;
}

const r = render(<Cart />);
await r.act(() => r.root.findByProps({ name: 'bump' }).props.onClick());
console.log('cart shows', r.text());`,
        expected: ['handler sees 1', 'cart shows 6'],
        tests: [],
        hints: [
          H('Nudge', ["Two separate questions: which `qty` the handler can see while it is still running, and what value the queued updates produce when React processes them."]),
          H('Approach', ["The handler reads `qty` from the render that created it. React then processes the queue in order: an updater function receives the result so far, and a plain value replaces it. Work out what `qty + 5` evaluated to at the moment it was queued."]),
          H('Solution', ["The handler reads `qty` from the render in which it was created, so it logs `1`. React processes the queued updates in order: the two updater functions produce `2` and then `3`. The final update replaces that result with `6`, because `qty + 5` was evaluated using the original value of `1`."],
            `handler sees 1
cart shows 6`),
        ],
      },
      {
        key: 'r-batch.v2', kind: 'write', kindLabel: 'implement', title: 'Write: a tally with add buttons', fileLabel: 'tally.jsx',
        version: 2,
        paras: P([
          "Implement the component returned by `makeTally(stats)`: state `count` starting at 0, rendered as `count: N`, with an `add(n)` each button hands its own amount to. Keep the `stats.mark()` call at the top of the body, because the tests meter renders per event.",
          "Several buttons clicked inside one event must all count, so `clicks(r, '2', '3')` ends at 5, and one event causes exactly one render.",
        ]),
        stub: RENDER_METER + `

function makeTally(stats) {
  return function Tally() {
    stats.mark();
    // a count starting at 0, rendered where the 0 is now; add(n) raises it by n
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
          H('Nudge', ["If two clicks land in the same event, the second `add` cannot read the first's result out of `count`. The queue has not been processed yet. Where does the running value live?"]),
          H('Approach', ["`useState(0)` for the count, and render it instead of the literal `0`. In `add`, queue a transform: `setCount((c) => c + n)` — `c` is the previous queue result, `n` rides in on the argument."]),
          H('Solution', ["`setCount(count + n)` passes the single-click tests, then lands multi-click events on the last replacement. The composing tests exist to kill exactly that."],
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
        key: 'r-batch.v3', kind: 'predict', kindLabel: 'predict output', title: "Predict the order form's log", fileLabel: 'read-only',
        paras: P([
          "An order form keeps a quantity and a count of edits. One click applies three edits, and each edit updates both. Predict every line the component logs, from the first render until the click has been handled.",
        ]),
        version: 3,
        code: `function OrderForm() {
  const [qty, setQty] = React.useState(4);
  const [edits, setEdits] = React.useState(1);
  console.log('qty', qty, 'edits', edits);
  const applyEdits = () => {
    setQty(qty * 2);
    setEdits((n) => n + 1);
    setQty(qty + 1);
    setEdits((n) => n + 1);
    setQty(qty - 1);
    setEdits((n) => n + 1);
  };
  return <button onClick={applyEdits}>Apply edits</button>;
}

// harness: mount OrderForm, then click its button once
const r = render(<OrderForm />);
await r.act(() => r.find('button').props.onClick());`,
        expected: ['qty 4 edits 1', 'qty 3 edits 4'],
        tests: [],
        hints: [
          H('Nudge', ["There are two pieces of state, and each has its own updates. Take one at a time and write down what each call passes to its set function."]),
          H('Approach', ["An expression such as `qty * 2` is calculated while the handler runs, from the `qty` of the render that created the handler. An updater function receives the result of the updates queued before it. Work through each queue in order, then combine the two final values."]),
          H('Solution', ["`qty` ends at 3. The three calls queue the values 8, 5 and 3, all calculated from `qty` = 4, and each value replaces the one before it. `edits` ends at 4, because each updater adds 1 to the result before it, starting from 1. React applies both queues in the same render, so the component logs once more."],
            `qty 4 edits 1
qty 3 edits 4`),
        ],
      },
      {
        key: 'r-batch.v4', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: one flush or three', fileLabel: 'read-only',
        paras: P([
          "Batching on its own, with React stripped out. The same three `setCount(count + 1)` calls, written the same way. The only difference is where the queue gets processed. One part of this model is simpler than React: here `count` is a single variable that `flush()` updates, while in React each render gets its own `count` and a handler's `count` never changes.",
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
          O('same3', "Both print `count = 3`. Three calls to `setCount` queue three separate updates in both versions, and processing three increments reaches 3 either way."),
          O('same1', "Both print `count = 1`. `count + 1` is computed from the same starting value in both, and a queue of replacements keeps only the last update regardless of how many flushes there were."),
          O('a-loses', "A prints `count = 1` because two of its three updates are discarded when the queue is processed, and B prints `count = 3` because each update gets its own queue rather than sharing one."),
        ],
        explain: D([
          "This is what batching is: several updates queued from one event, processed into one render. It is not a bug and it is not lossy. The three entries in A's queue are all present, they are all the number `1`, and replacing three times with `1` lands on `1`.",
          "They are all `1` because `count + 1` is evaluated at the moment `setCount` is called, and in A all three calls read `count` as `0`. B processes the queue between the calls, so the second call reads `1` and the third reads `2`. The expression is identical; what differs is the value it sees. In React, three separate events see newer values for a different reason: each event runs a handler from a newer render, holding that render's `count`. Within one event the handler's `count` stays the same even after React renders.",
          "The `a-loses` option gets A's number right and the reason wrong, which is the misreading worth killing. Nothing is discarded. Try changing A's three calls to `setCount(count + 1)`, `setCount(count + 5)`, `setCount(count + 9)` and the queue lands on `9`, the last one, not on some merged total. \"Last write wins\" is different from \"updates were dropped,\" and only the first explains what you will see.",
          "The practical consequence: you can never read your own update back from the state variable within the same event, because the value you are reading belongs to the render that built the handler, and no set call changes it. If the next state depends on the previous one, queue a function and let React supply the value when it processes the queue.",
        ], `setCount(count + 1); // computed now, from this render's snapshot
setCount((c) => c + 1); // computed when the queue is processed, from the running value`),
        tests: [],
        hints: [
          H('Nudge', ["Write down the three values that get pushed into `queue` in each version. In one of them all three are the same number."]),
          H('Approach', ["`count + 1` is evaluated when `setCount` is called, not when the queue is processed. A calls all three before flushing, so all three read `count = 0` and push `1`. B flushes between calls, so `count` has already moved by the time the next expression is evaluated."]),
          H('Solution', ["The claim that holds is the first: A lands on 1 and B on 3, because A's three calls all read the same pre-flush value. Nothing was discarded — the three queued updates were simply the same number."]),
        ],
      },
    ],
  },
  // ── 10 · useRef vs useState ───────────────────────────────────
  {
    id: 'r-ref', num: '10', track: 'react', title: 'useRef vs useState',
    short: 'Changing state renders the component again, and changing a ref does not. A local variable starts over on every render. Learn when to use each one.',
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
      what: 'There are three places to keep a value in a component. Which one you want depends on whether the value has to outlive the next render, and on whether changing it should redraw the screen.',
      terms: [
        ['ref', 'The box `useRef` hands you. It survives renders, and writing to `.current` does not schedule one.'],
        ['re-render', 'A fresh call of the component function. Locals declared in the body do not survive it.'],
        ['mutable box', 'An object you are meant to write into. State is the opposite: you never write to it, you replace it by calling the setter.'],
      ],
    }),
    lessonBody: L([
      { model: "A ref is a box that survives re-renders, and writing to it never causes one. State survives re-renders too, and setting it to a new value schedules one. A plain local survives nothing, because every render builds a new one." },
      "Start with the write itself. `ref.current = x` is an ordinary assignment to a property of an ordinary object. It lands right away, and the next line that reads `ref.current` sees the new value. There is no queue involved.",
      "You might expect the screen to follow. It doesn't. React is never told the write happened, so it never schedules a render, and the output keeps showing whatever the last render produced.",
      "Most ref bugs live in that gap, between the value the box is holding and the value the screen last showed:",
      { code: `const renders = useRef(0);   // same { current } object, every render
renders.current += 1;        // immediate -- and invisible to React

const [count, setCount] = useState(0);
const bump = () => setCount(count + 1); // queued -- and schedules the next render` },
      "`useRef(init)` hands back the same `{ current }` object on every render. That stable identity is what lets the box outlive the render that created it. `init` only counts on the first render: after that React ignores the argument and hands back the box it already has.",
      "Because the mutation is invisible, a ref that feeds the output produces a lying UI:",
      { pitfall: "A ref in the render output is a lying UI", paras: [
        "Say a click handler runs `votes.current += 1` and the component renders `<span>{votes.current}</span>`. The number in the box really does go up. The label on screen does not, because nothing scheduled a render.",
        "Holding the ref is like holding a link to a shared document: every time you open it with `votes.current` you see the current contents. The number sitting in the output is a download, copied out by the last render and never updated since. Writing the ref changes the document, not the copy the screen is showing.",
        "Then something unrelated re-renders the component and the label jumps to the right number, as if it had been fine all along. No warning fires. The mutation is legal, it just goes unseen. Anything the screen has to keep up with should come from state or props, directly or computed from them during the render.",
      ] },
      { deepdive: "When a DOM ref actually fills in", paras: [
        "The other job of `useRef` is holding a DOM node, and the filling in is scheduled rather than magic. On the first render the node does not exist yet, so `ref.current` is still `null`. React assigns the node during commit, once the DOM is real. Effects run after that, which is exactly why measuring code belongs in an effect and not in the render body.",
        "React clears the ref too. On unmount, or when the ref moves to a different element, it writes `null` back before detaching the old node. A callback ref makes both moments explicit: React calls it with the node on attach and with `null` on detach. The object form is the same pair of calls, with React writing into `{ current }` for you.",
      ] },
      "So choose by who reads the value.",
      "If the screen has to keep up with it, keep it in state, or compute it from state and props during the render. React's documentation goes further: don't read or write `ref.current` during rendering at all, except to initialize it, because that makes the component's behavior unpredictable. Several examples and exercises in this lesson do it anyway, and some graded solutions require it, because the gap between the ref's value and the screen is what they measure. Outside them, follow the documentation: a value the output shows comes from state or props.",
      "If only effects, callbacks, or bookkeeping read it, use a ref. Previous values, timer ids and has-this-run flags all fit here.",
      "If it gets recomputed from other values on every render, use a plain local. It never needed to survive.",
      "Two questions sort every value: does it survive the next render, and does writing to it cause one? A local answers no and no. State answers yes and yes, when the new value differs from the current one. A ref answers yes and no, and that second no is the trap.",
      "Recap: (1) A ref is a box that survives re-renders, and `ref.current = x` changes it immediately. (2) That write tells React nothing, so no render is scheduled and the screen keeps showing the last rendered value. (3) State survives re-renders as well, and setting it to a new value schedules a render, which is why anything the screen has to keep up with belongs in state or props, or is computed from them during the render. (4) A plain local is rebuilt on every render, so it remembers nothing. (5) `useRef(init)` returns the same object every render, and `init` only counts the first time.",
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
        "`Clicks` counts clicks and renders the count. The number genuinely moves: log `count.current` and watch it climb. The label is stuck at `clicks: 0` through every test.",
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
          "This is real React. `useRef` hands back the same `{ current }` box on every render. `r.update(<Widget />)` is a parent-driven re-render with nothing changed, so the same component instance runs again and its hooks survive. Watch which numbers survive, and which writes cause a render at all.",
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
          H('Approach', ["1. `bumpRef` writes the ref. The write is silent, so no new render line appears, but the `+100` is not lost.", "2. `setV` schedules a render. The body runs again, the ref reads 1 + 100 + 1 = 102, and the local rebuilds to 1.", "3. `update` renders the same instance once more, so the ref reaches 103."]),
          H('Solution', ["The ref accumulates across renders (1, 102, 103), and mutating it never triggers a render on its own; the local is 1 every single time; only `setV` and the `update` run the body."],
            `render 1: local = 1 v = a
after bumpRef: nothing re-rendered
render 102: local = 1 v = b
render 103: local = 1 v = b`),
        ],
      },
      {
        key: 'r-ref.v2', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the previous-value tracker', fileLabel: 'tracker.jsx',
        version: 2,
        paras: P([
          "`Tracker` should show the value and the one before it. Hand it `n = 1` after `0` and it should read `n=1 prev=0`. It always reads `prev=null`.",
          "The effect already runs at the right moments: after the first commit, and after each commit where `n` changed. The tests also count renders, so the fix must not add any.",
          "This runs on real React. `mountTracker(stats)` renders it and hands back `send`, so `await t.send({ n: 1 })` re-renders it with that prop patched.",
        ]),
        stub: TRACKER_MOUNT + `

function Tracker({ stats, n }) {
  stats.mark();
  let prev = null;
  React.useEffect(() => {
    prev = n;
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
          H('Solution', ["Storing `prev` in state doesn't just cost extra renders, it breaks the feature. `setPrev(n)` schedules a pass that renders `prev` equal to `n`, so the output reads `n=1 prev=1` and the meter reads 4 instead of 2. The ref works precisely because writing it is invisible."],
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
          "This is real React. `Panel` logs a line every time its body runs, and it publishes its ref and its two handlers so the script can reach them. `poke` mutates the ref directly. `bump` goes through `setState`. Watch which one adds a new render line, and what `r.text()`, the rendered output, says in the meantime.",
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
          H('Approach', ["`box` is the same object on every render, so reading `box.current` right after a poke sees the new value immediately. No render is required for that. But the write is silent: no new `render:` line, and the rendered output cannot have moved either, because nothing re-rendered to publish it. `bump` goes through `setState`, which does schedule a render, so the body runs again and logs again."]),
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
          "Implement the component returned by `makeTallies(stats)`. It renders `shown: N silent: N` and carries two buttons. `bump` raises the shown tally and must cause a render. `note` raises the silent tally and must cause no render at all.",
          "So the number next to `silent:` is whatever the tally held when the last render ran. That lag is deliberate, not a bug to work around: nothing on screen moves when you click `note`, and the newer number appears the next time something else renders the component.",
          "Keep the `stats.mark()` call at the top of the body. The tests meter renders, and they will catch a silent tally that isn't silent.",
        ]),
        stub: RENDER_METER + `

function makeTallies(stats) {
  return function Tallies() {
    stats.mark();
    const [shown, setShown] = React.useState(0);
    const [silent, setSilent] = React.useState(0);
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
          H('Approach', ["`shown` has to survive the next render, and changing it has to cause one. That is `useState`. `silent` has to survive the next render, and changing it must not cause one. `useRef` is the hook built for that. A plain local would be silent, but it resets on every render, so it fails the accumulation test."]),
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
          "You can buy the same silence with `useState`, by never calling the setter. A lazy initializer creates one mutable box on mount and hands back that same object on every render after. Mutating a field on it changes nothing React is watching, so no render is scheduled. It passes this suite exactly like the ref version.",
          "Worth writing once and then never again, because it shows what a ref actually is: a state slot with the setter taken away. That is also the argument against doing it this way. `useRef` says in its own name that the value sits outside the render cycle. `const [silent] = useState(() => ({ n: 0 }))` says the opposite, and it relies on every future reader noticing the missing setter. Same behaviour, worse signal.",
          "Whichever box you pick, render the value and not the container. Write `silent.current` or `silent.n` in the output, never the object itself, so what the screen shows stays a snapshot of that render. Hand the live object to a child and you hand it the link instead: it can read a number React never scheduled a render for, and nothing in the dependency system will ever tell you the screen has drifted from it.",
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
  // ── 10b · Checkpoint: queues and boxes ────────────────────────
  {
    id: 'r-state-check', num: '10b', track: 'react', title: 'Checkpoint: state fundamentals',
    short: 'Problems about React state that mix this section\'s two lessons, without telling you which ideas apply.',
    sectionCheckpoint: true,
    meta: {
      prerequisites: ['r-batch', 'r-ref'],
      objectives: [
        'Name which of the two rules a failing test is about before changing any code',
        'Fix a component that queues wrong and stores wrong at the same time',
        'Choose the box and the update style as one decision, per value',
      ],
      difficulty: 'intermediate',
      runtime: 'react',
      tags: ['checkpoint', 'react', 'useState', 'useRef'],
    },
    lessonTitle: 'Two rules, arriving together',
    orientation: ORI({
      hook: 'You fixed the counter that moved by one when you pressed three times. You ran the suite again. Three tests still fail, and they are about a different number in a different variable, with nothing to do with the bug you just fixed.',
      what: 'A section checkpoint mixes the section\'s concepts into single files. So the first thing every item asks is which concept is in play. That is the question a lesson heading normally answers for you before you read a line.',
      terms: [
        ['mixed retrieval', 'Recalling with several concepts live at once and nothing telling you which of them this is.'],
        ['queue walk', 'The pass in which React walks an event\'s queued updates, in order, to produce the next state. It carries a running value: a plain value replaces that running value, an updater transforms it.'],
        ['silent write', 'An assignment to `ref.current`. It lands immediately and schedules nothing, so the screen keeps showing whatever the last render committed.'],
      ],
    }),
    lessonBody: L([
      { model: "Every value needs two decisions. The first is which box holds it: a local, state, or a ref. The second, when it is state, is whether the set call queues a plain value or a transform. Nothing here labels which decision an item is testing." },
      "Nothing new below. This section taught two rules, and the items here need both at once. Rule one is the queue. A set call adds an entry to a queue rather than changing a variable, and React walks that queue on the way into the next render. A plain value replaces whatever the queue has built up so far, and an updater transforms it.",
      "Rule two is the boxes. A value declared in the component body is rebuilt from scratch on every render. State survives renders, and setting it to a new value schedules one. A ref survives renders and schedules nothing.",
      "Neither item below can be finished by getting one of the two rules right. That is the entire added difficulty, and it is not a trick. Real components hold several values at once, and which rule applies is a property of the value, not of the file.",
      "When you work one lesson's variants back to back, the heading has already told you which rule is in play. That is the hard step, and it was taken for you. Here nothing tells you. Naming the rule is part of the job, and naming it is the part that transfers to code you have not seen before.",
      "One warm-up that needs both rules. Each press runs two set calls, one plain and one updater, and it writes a ref alongside them. The script presses three times inside a single event. You might expect six increments to land `open` on 6. Predict both numbers, then reveal:",
      { code: `let press;

function Gate() {
  const [open, setOpen] = React.useState(0);
  const presses = React.useRef(0);
  press = () => {
    presses.current += 1;
    setOpen(open + 1); // replaces, computed from this render's open
    setOpen((n) => n + 1); // transforms the running value
  };
  return <p>{'open ' + open + ' / presses ' + presses.current}</p>;
}

const r = render(<Gate />);
await r.act(() => { press(); press(); press(); }); // three presses, one event
console.log(r.text());`,
        expected: ['open 2 / presses 3'] },
      "`open` is 2 and `presses` is 3. Here is the event, step by step.",
      "1. Nothing has re-rendered yet, so all three presses run the same handler, built by the same render, with the same captured `open` of 0.",
      "2. Each press queues two entries. `setOpen(open + 1)` queues the plain value 1, computed right there from the captured `open`. `setOpen((n) => n + 1)` queues a transform.",
      "3. The event ends with six entries queued: 1, transform, 1, transform, 1, transform.",
      "4. React now walks the queue in order, carrying a running value that starts at the current state, 0. The plain 1 makes it 1, and the transform makes it 2.",
      "5. The next plain 1 replaces that 2 outright, because a plain value ignores everything the queue built before it. The transform after it gets back to 2, and the last pair does the same. The running value ends at 2, so three rounds landed exactly where one round landed.",
      "`presses` is 3 for an unrelated reason. `presses.current += 1` is an assignment, not a queued update. It takes effect on the spot, it survives the render it did not cause, and there is no queue for anything to replace.",
      { pitfall: "Both boxes lie to a log in the handler", paras: [
        "Log a ref inside the handler that writes it and it prints 1, 2, 3. The arithmetic is right at the moment you inspect it, so the instinct is to go looking somewhere else. Nothing is wrong with the value. What is wrong is that writing it schedules no render, so the screen never picks it up. A log inside the handler is the one place that cannot show you that gap.",
        "State lies in the opposite direction. `console.log(count)` on the line after `setCount` prints the old number. The arithmetic looks broken when it is fine. Two boxes, two misreadings, one habit that fixes both. Read the ref from the next render's output, and read state from the render the queue produced, never from the handler that queued it.",
      ] },
      { deepdive: "Two escapes from one trap", paras: [
        "Both rules answer the same question. Which render does this value belong to?",
        "Reading `count` inside a handler is like downloading a document. The number was accurate the moment the render saved it, and the download never updates. A ref is the link you build for yourself: reading `ref.current` opens the document again, so you get the current contents every time, whichever render is asking.",
        "A value declared in the body is the shortest-lived download of all. It belongs to the render that created it, and the next render builds a fresh one starting from zero. The old one does not vanish, though. The handler that render built is still holding it, and still reading the right number. That is why a handler can be sitting on a perfectly correct value that the next render has never heard of.",
        "The updater and the ref get out of that trap in opposite directions. An updater such as `(n) => n + 1` does not read the render's state value. React calls it with the running result of the queue, so for that value it does not matter which render built the handler that queued it.",
        "A ref moves the value out of the render cycle instead, so no render owns it and the question stops applying. Different mechanisms, one trap. That is why a single component can need both fixes and still feel like it had one bug.",
      ] },
      "So ask two questions of every value, in this order.",
      "1. Does the screen have to keep up with it? Then it is state, unless it can be computed from state and props during render, in which case it is a plain local. For state, the only thing left to decide is whether the new value is computed from the old one. If it is, queue a transform.",
      "2. Do only handlers and effects read it, or can the screen show it a render late? Then use a ref if it has to survive the next render, and a plain local if it gets rebuilt from other values anyway. (React's documentation advises against reading or writing `ref.current` during rendering, except to initialize it. An item below renders a ref anyway, because it measures when a write that schedules nothing reaches the screen. In your own components, a value the output shows comes from state or props.)",
      "Two rules and no labels. The queue decides what a set call is worth, and the box decides who can see it. Every item here fails if you get either one wrong.",
      "Recap: (1) A set call queues an entry and changes nothing you can read in the handler. (2) React walks the queue on the way into the next render, carrying a running value. (3) A plain value replaces that running value, so several plain sets in one event land where one would, and an updater transforms it, which is why updaters compose. (4) A value declared in the body belongs to the render that built it, state survives every render and re-renders when you set it to a new value, and a ref survives and schedules nothing. (5) The box and the update style are two separate decisions, answered per value, not per file.",
    ]),
    example: `// One event, three boxes: what a set call is worth, and what a ref just does.
let fire;

function Meter() {
  const [total, setTotal] = React.useState(0);
  const fired = React.useRef(0);
  let local = 0;
  fire = () => {
    local += 1;
    fired.current += 1;
    setTotal(total + 1);
    console.log('  inside: local =', local, '| fired =', fired.current, '| total =', total);
  };
  console.log('render: total =', total, '| fired =', fired.current, '| local =', local);
  return <p>total = {total}</p>;
}

const r = render(<Meter />);
console.log('-- one event, three calls --');
await r.act(() => { fire(); fire(); fire(); });
console.log('rendered:', r.text());
console.log('-- a second event, from the render the first one caused --');
await r.act(() => fire());
console.log('rendered:', r.text());`,
    intro: {
      key: 'r-state-check.intro', kind: 'fix', kindLabel: 'checkpoint · fix the bug', title: 'Fix the meter that forgets and undercounts', fileLabel: 'meter.jsx',
      assesses: ['react.storage-choice', 'react.stale-diagnosis'],
      misconceptions: [
        {
          id: 'react.local-survives-render',
          match: { kind: 'failing', tests: ['the fire count survives the render it caused', 'the fire count keeps climbing across events'] },
          note: 'a value declared in the component body survives into the next render',
          fix: 'The body runs again from the top on every render, so `let fired = 0` is a new variable set to 0 each time. State and a ref both outlive the render that created them, and a ref does it without causing one.',
        },
        {
          id: 'react.set-reads-back',
          match: { kind: 'failing', tests: ['three adds in one event add three'] },
          note: 'each set call in an event reads the state the previous one produced',
          fix: 'They all read the same captured value, because the handler\'s `total` belongs to the render that built it and no set call changes it — the queue holds three copies of the same replacement. An updater reads the running queue result instead, which is why updaters compose.',
        },
      ],
      paras: P([
        "`Meter` shows a running total and reports how many times `add` has fired. Both numbers are wrong, and they are wrong for reasons from two different lessons. The total moves by one however many times you press inside an event. The report says `0` no matter how many adds came before it.",
        "Three of the six tests fail and three pass, and that split is worth reading. Each bug owns its own tests, so fixing one does nothing for the other's. Find both. Keep `stats.mark()` at the top of the body too: two of the passing tests are render counts, and a fix that costs an extra render will break them.",
        "This runs on real React. `clicks(r, 'add', 'add', 'add')` fires the button three times inside a single `act()` — one event — and `stats.reports` is the list the report button pushed to.",
      ]),
      stub: METER_SPY + `

function makeMeter(stats) {
  return function Meter() {
    stats.mark();
    const [total, setTotal] = React.useState(0);
    let fired = 0;
    const add = () => {
      fired += 1;
      setTotal(total + 1);
    };
    const report = () => stats.report(fired);
    return (
      <p>
        total: {total}
        <button name="add" onClick={add} />
        <button name="report" onClick={report} />
      </p>
    );
  };
}`,
      solution: METER_SPY + `

function makeMeter(stats) {
  return function Meter() {
    stats.mark();
    const [total, setTotal] = React.useState(0);
    const fired = React.useRef(0); // survives renders, never causes one
    const add = () => {
      fired.current += 1;
      setTotal((n) => n + 1); // transforms the queue, not a captured value
    };
    const report = () => stats.report(fired.current);
    return (
      <p>
        total: {total}
        <button name="add" onClick={add} />
        <button name="report" onClick={report} />
      </p>
    );
  };
}`,
      tests: [
        T('three adds in one event add three', "const s = makeStats(); const r = render(makeMeter(s)); await clicks(r, 'add', 'add', 'add'); assertEqual(r.text(), 'total: 3');"),
        T('one event is still one render', "const s = makeStats(); const r = render(makeMeter(s)); const before = s.renders(); await clicks(r, 'add', 'add', 'add'); assertEqual(s.renders() - before, 1, 'renders for the event');"),
        T('the fire count survives the render it caused', "const s = makeStats(); const r = render(makeMeter(s)); await clicks(r, 'add', 'add', 'add'); await clicks(r, 'report'); assertEqual(s.reports[0], 3);"),
        T('adds in separate events accumulate', "const s = makeStats(); const r = render(makeMeter(s)); await clicks(r, 'add'); await clicks(r, 'add'); assertEqual(r.text(), 'total: 2');"),
        T('the fire count keeps climbing across events', "const s = makeStats(); const r = render(makeMeter(s)); await clicks(r, 'add'); await clicks(r, 'add'); await clicks(r, 'report'); assertEqual(s.reports[0], 2);"),
        T('reporting never re-renders', "const s = makeStats(); const r = render(makeMeter(s)); const before = s.renders(); await clicks(r, 'report', 'report'); assertEqual(s.renders() - before, 0);"),
      ],
      hints: [
        H('Nudge', ["Read the three failures as two stories. One is a total that goes up by one after three presses. The other is a count that is demonstrably right where it is written. Log `fired` inside `add` and watch it reach 3. By the time `report` runs, it reads `0`. What happened between those two lines?"]),
        H('Approach', ["`setTotal(total + 1)` computes from the `total` this render captured. Three presses in one event queue the same replacement three times, and the queue ends on 1. Queue a transform instead and each one builds on the last. `fired` is the other rule. It is a plain local, rebuilt at the top of every render, and the render the adds caused is what wipes it. It needs a box that survives a render without causing one."]),
        H('Solution', ["Two values, two rules. `setTotal(total + 3)` inside `add` would pass the three-in-one-event test for the wrong reason, then hand back `total: 6` where the separate-events test wants 2. Only a transform composes with whatever else shares the queue. The fire count is the other decision, and the tests only rule out the plain local: it resets at the top of every render, so `report` reads `0`. State with an updater would survive too. A ref is the right box because nothing on screen reads the count, and a value nothing displays should not be buying a render."],
          `const fired = React.useRef(0); // survives renders, never causes one
const add = () => {
  fired.current += 1;
  setTotal((n) => n + 1); // transforms the queue, not a captured value
};
const report = () => stats.report(fired.current);`),
      ],
      debrief: D([
        "Both bugs are the same sentence in two boxes. A value was read out of the render that built the handler. `total` was read when the set call was queued, and the only `total` in scope then was this render's. `fired` was kept in a box that dies with this render. The two fixes move the value in different directions: the updater stops reading the render's value, because React calls it with the running result of the queue, and the ref moves the value out of the render cycle. That is why they look unrelated and are not.",
        "The version below swaps `useState` for `useReducer`. It passes the same suite, and it is worth writing once because of what it makes impossible: `dispatch` takes an action, and this reducer ignores it, so `addOne()` carries no value at all. There is nowhere to put a captured `total`, and the transition is applied to the running queue result by construction. The stale-read bug is not avoided in that version, it is unwriteable. The price is naming a transition for a component whose entire state is one number, plus a layer between the press and the arithmetic that a reader now has to follow.",
        "What the reducer does nothing about is `fired`. There is no hook whose shape stops you putting a value in the wrong box — either hook will hold the count, and nothing in either API tells you which one the value needs. That asymmetry is the reason to mix the two rules in one file: half of this item has a structural fix available and the other half only ever has a decision, made per value, by asking who reads it.",
      ], METER_SPY + `

function makeMeter(stats) {
  return function Meter() {
    stats.mark();
    // the transition is named once; dispatch has nowhere to put a stale read
    const [total, addOne] = React.useReducer((n) => n + 1, 0);
    const fired = React.useRef(0);
    const add = () => {
      fired.current += 1;
      addOne();
    };
    const report = () => stats.report(fired.current);
    return (
      <p>
        total: {total}
        <button name="add" onClick={add} />
        <button name="report" onClick={report} />
      </p>
    );
  };
}`),
    },
    variants: [
      {
        key: 'r-state-check.v1', kind: 'predict', kindLabel: 'checkpoint · predict output', title: 'Predict: two events, one handler', fileLabel: 'read-only',
        assesses: ['react.storage-choice'],
        paras: P([
          "This is real React. The script fires the same handler twice, in two separate events. Predict every line in order.",
        ]),
        code: `let fire;

function Panel() {
  const [n, setN] = React.useState(0);
  const seen = React.useRef(0);
  console.log('render, n =', n, 'seen =', seen.current);
  fire = () => {
    seen.current += 1;
    setN(n + 1);
    seen.current += 1;
    setN((v) => v + 1);
    console.log('inside the event: n =', n, 'seen =', seen.current);
  };
  return <p>{n}</p>;
}

const r = render(<Panel />);
await r.act(() => fire());
await r.act(() => fire());`,
        expected: ['render, n = 0 seen = 0', 'inside the event: n = 0 seen = 2', 'render, n = 2 seen = 2', 'inside the event: n = 2 seen = 4', 'render, n = 4 seen = 4'],
        tests: [],
        hints: [
          H('Nudge', ["Count the `render,` lines: one per event, not one per write. Then take the two `seen` writes and the two `setN` calls as separate stories — the handler logs both, and it can only be telling the truth about one of them."]),
          H('Approach', ["`seen.current += 1` is an assignment. By the time the handler's own log runs, both writes have already landed: 2 on the first event, 4 on the second. The `setN` pair goes into the queue instead. The plain set queues `n + 1`, computed from the captured `n`, and the updater adds one to that, so each event moves `n` by two. The `n` the handler prints is still its own render's."]),
          H('Solution', ["Two events, three renders. The two numbers agree at every render and disagree inside every handler, which is the whole point. The ref reports what it already is. `n` reports what the queue had produced by the time its own render ran."],
            `render, n = 0 seen = 0
inside the event: n = 0 seen = 2
render, n = 2 seen = 2
inside the event: n = 2 seen = 4
render, n = 4 seen = 4`),
        ],
      },
      {
        key: 'r-state-check.v2', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: a gate that counts opens and tries', fileLabel: 'gate.jsx',
        assesses: ['react.storage-choice', 'react.stale-diagnosis'],
        paras: P([
          "Implement the component returned by `makeGate(stats)`. It renders `open: N tries: M`. `N` is how many times the gate has been opened, and the screen always shows the current value. `M` is how many times `try` was pressed, and pressing `try` must cause no render at all, so a newer `M` may appear only when something else renders the component.",
          "One press of `open` opens the gate twice, and the tests press it several times inside one event. Every opening must count.",
          "Keep `stats.mark()` at the top of the body; the tests count renders per event.",
        ]),
        stub: METER_SPY + `

function makeGate(stats) {
  return function Gate() {
    stats.mark();
    const [open, setOpen] = React.useState(0);
    const [tries, setTries] = React.useState(0);
    const openTwice = () => { setOpen(open + 1); setOpen(open + 1); };
    return (
      <p>
        open: {open} tries: {tries}
        <button name="open" onClick={openTwice} />
        <button name="try" onClick={() => setTries(tries + 1)} />
      </p>
    );
  };
}`,
        solution: METER_SPY + `

function makeGate(stats) {
  return function Gate() {
    stats.mark();
    const [open, setOpen] = React.useState(0);
    const tries = React.useRef(0);
    const openTwice = () => { setOpen((n) => n + 1); setOpen((n) => n + 1); };
    return (
      <p>
        open: {open} tries: {tries.current}
        <button name="open" onClick={openTwice} />
        <button name="try" onClick={() => { tries.current += 1; }} />
      </p>
    );
  };
}`,
        tests: [
          T('both counts start at zero', "const s = makeStats(); const r = render(makeGate(s)); assertEqual(r.text(), 'open: 0 tries: 0');"),
          T('one press opens twice', "const s = makeStats(); const r = render(makeGate(s)); await clicks(r, 'open'); assertEqual(r.text(), 'open: 2 tries: 0');"),
          T('two presses in one event open four times', "const s = makeStats(); const r = render(makeGate(s)); await clicks(r, 'open', 'open'); assertEqual(r.text(), 'open: 4 tries: 0');"),
          T('trying costs no render', "const s = makeStats(); const r = render(makeGate(s)); const before = s.renders(); await clicks(r, 'try', 'try', 'try'); assertEqual(s.renders() - before, 0);"),
          T('tries are published by the next render', "const s = makeStats(); const r = render(makeGate(s)); await clicks(r, 'try', 'try'); await clicks(r, 'open'); assertEqual(r.text(), 'open: 2 tries: 2');"),
          T('opening in separate events keeps composing', "const s = makeStats(); const r = render(makeGate(s)); await clicks(r, 'open'); await clicks(r, 'open'); assertEqual(r.text(), 'open: 4 tries: 0');"),
        ],
        hints: [
          H('Nudge', ["Five of these tests read the rendered numbers and one counts renders. Take one of each. Look at `open` after two presses in one event, then at what three `try` presses cost. That is both bugs, and they have nothing to do with each other."]),
          H('Approach', ["The screen has to keep up with `open`, so it is state, and both increments inside a press have to be transforms — a plain value computed from this render's `open` wipes whatever the other increment, or the other press, already queued. `tries` is the mirror image: nothing but the next render reads it and writing it must schedule nothing, which rules out state. It also rules out a plain local, which would reset to 0 on every render and lose the count."]),
          H('Solution', ["Two `setOpen((n) => n + 1)` calls and a ref for `tries`, written directly by the handler. `setOpen(open + 2)` opens twice per press and still fails the two-presses test, because a plain value discards whatever the other press queued. Keeping `tries` in state passes both counting tests and fails the render meter — that meter is the test that decides the box."],
            `const [open, setOpen] = React.useState(0);
const tries = React.useRef(0);
const openTwice = () => { setOpen((n) => n + 1); setOpen((n) => n + 1); };`),
        ],
        debrief: D([
          "There is a third choice this item never names. Store the input, or store the output. The version below keeps `presses` and doubles it in the render, and it passes every test here. It is the better shape when the doubling is a display rule that might change. There is one place to edit, and the stored number still means presses, not openings under whichever doubling rule was in force at the time.",
          "It is the worse shape here, because the suite says `open` is a count of openings and the component now speaks two vocabularies: the tests count openings, the state counts presses, and every future reader has to carry the `* 2` between them. Derive at render when the derivation is presentation; store the number when the number is the fact you would want back.",
          "What survives either choice is the part worth taking away. Moving the arithmetic out of the handler does not exempt it from the queue. `setPresses(presses + 1)` is wrong in the derived version for exactly the reason `setOpen(open + 1)` was wrong in the stub: the second press in an event reads the same snapshot as the first. And neither version changes anything about `tries`. The box question is answered per value, by who reads it, and no amount of rearranging the other value answers it for you.",
        ], METER_SPY + `

function makeGate(stats) {
  return function Gate() {
    stats.mark();
    const [presses, setPresses] = React.useState(0); // the input, not the total
    const tries = React.useRef(0);
    return (
      <p>
        open: {presses * 2} tries: {tries.current}
        <button name="open" onClick={() => setPresses((n) => n + 1)} />
        <button name="try" onClick={() => { tries.current += 1; }} />
      </p>
    );
  };
}`),
      },
    ],
  },
  // ── 11 · Effect cleanup ordering ──────────────────────────────
  {
    id: 'r-cleanup', num: '11', track: 'react', title: 'When effect cleanup runs',
    short: 'React runs an effect\'s cleanup before that effect runs again, and when the component unmounts. Return a cleanup function for anything the effect starts.',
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
      what: 'An effect can return a function, and that function is its cleanup. React pairs each cleanup with the render that produced it, and runs it once: before that effect\u2019s next run, or at unmount if no run comes after it. Because the cleanup holds its own render\u2019s values, it releases exactly what that run acquired.',
      terms: [
        ['cleanup', 'The function an effect returns. React calls it once: before the next run of that effect, or at unmount if no run comes after it.'],
        ['unmount', 'The moment the component is removed. Every effect that is still set up gets its cleanup call here.'],
        ['subscription', 'Anything acquired that has to be released: a listener, a timer, an open socket.'],
      ],
    }),
    lessonBody: L([
      { scene: {
        title: 'Disconnect, then connect',
        label: 'A component and its connections to two chat rooms',
        height: 278,
        items: [
          { id: 'room', kind: 'box', x: 4, y: 84, w: 124, h: 92, title: 'Room', caption: 'room prop', value: "'lobby'" },
          { id: 'lobby', kind: 'box', x: 232, y: 18, w: 124, h: 56, title: 'lobby', lamp: true },
          { id: 'general', kind: 'box', x: 232, y: 186, w: 124, h: 56, title: 'general', lamp: true },
          { id: 'open', kind: 'text', x: 180, y: 268, value: 'Open connections: 1' },
        ],
        wires: [
          { id: 'to-lobby', d: 'M129 116C185 116 175 46 231 46' },
          { id: 'to-general', d: 'M129 144C185 144 175 214 231 214' },
        ],
        views: [
          {
            name: 'With cleanup',
            probe: `const open = new Set();
let current = null;
const light = (name) => name + ': ' + (!open.has(name) ? 'off' : name === current ? 'on' : 'leaked');
const wire = (name) => 'to-' + name + ': ' + (open.has(name) ? 'on' : 'off');
const tell = (id, ...parts) => console.log([id, ...parts, light('lobby'), light('general'),
  wire('lobby'), wire('general'), 'open: Open connections: ' + open.size].join(' | '));

function Room({ room }) {
  if (room === 'general') tell('render-2', "room: '" + room + "'");
  React.useEffect(() => {
    open.add(room);
    current = room;
    tell('connect-' + room, "room: '" + room + "'");
    return () => { open.delete(room); if (room === 'lobby') tell('cleanup'); };
  }, [room]);
  return <p>{room}</p>;
}

const r = render(Room, { room: 'lobby' });
await r.update(Room, { room: 'general' });
await r.unmount();
current = null;
tell('unmount');`,
            steps: [
              { id: 'connect-lobby', set: { lobby: { on: true }, 'to-lobby': { on: true } }, lit: ['lobby'],
                note: "The component mounts with `room` set to `'lobby'`. Its effect connects to lobby and returns a cleanup, a function that will disconnect it." },
              { id: 'render-2', set: { room: { value: "'general'" } }, lit: ['room'],
                note: "`room` changes to `'general'`, and React renders again. The connection to lobby is still open." },
              { id: 'cleanup', set: { lobby: { on: false }, 'to-lobby': { on: false }, open: { value: 'Open connections: 0' } }, lit: ['lobby'],
                note: "Before the effect runs again, React runs the cleanup from last time. That cleanup was created when `room` was `'lobby'`, so it disconnects lobby." },
              { id: 'connect-general', set: { general: { on: true }, 'to-general': { on: true }, open: { value: 'Open connections: 1' } }, lit: ['general'],
                note: "Now the effect runs with the new value and connects to general. One connection is open." },
              { id: 'unmount', set: { room: { dim: true }, general: { on: false }, 'to-general': { on: false }, open: { value: 'Open connections: 0' } },
                note: "The component leaves the page. React runs the latest cleanup, and nothing is left open." },
            ],
          },
          {
            name: 'Without cleanup',
            probe: `const open = new Set();
let current = null;
const light = (name) => name + ': ' + (!open.has(name) ? 'off' : name === current ? 'on' : 'leaked');
const wire = (name) => 'to-' + name + ': ' + (open.has(name) ? 'on' : 'off');
const tell = (id, ...parts) => console.log([id, ...parts, light('lobby'), light('general'),
  wire('lobby'), wire('general'), 'open: Open connections: ' + open.size].join(' | '));

function Room({ room }) {
  if (room === 'general') tell('render-2', "room: '" + room + "'");
  React.useEffect(() => {
    open.add(room);
    current = room;
    tell('connect-' + room, "room: '" + room + "'");
  }, [room]);
  return <p>{room}</p>;
}

const r = render(Room, { room: 'lobby' });
await r.update(Room, { room: 'general' });
await r.unmount();
current = null;
tell('unmount');`,
            steps: [
              { id: 'connect-lobby', set: { lobby: { on: true }, 'to-lobby': { on: true } }, lit: ['lobby'],
                note: "The component mounts with `room` set to `'lobby'`. Its effect connects to lobby." },
              { id: 'render-2', set: { room: { value: "'general'" } }, lit: ['room'],
                note: "`room` changes to `'general'`, and React renders again. The effect returned no cleanup, so nothing will disconnect lobby." },
              { id: 'connect-general', set: { lobby: { leaked: true }, general: { on: true }, 'to-general': { on: true }, open: { value: 'Open connections: 2' } }, lit: ['lobby', 'general'],
                note: "The effect runs again and connects to general. Two connections are open now, and messages from lobby still arrive." },
              { id: 'unmount', set: { room: { dim: true }, general: { leaked: true } }, lit: ['lobby', 'general'],
                note: "The component leaves the page, and both connections stay open. Nothing is left to close them." },
            ],
          },
        ],
      } },
      { model: "Each run of an effect creates its own cleanup, holding that run's values. React runs it once: before the effect's next run, or at unmount if no run comes after it." },
      "The order matters. React runs the old cleanup first, then the effect's new setup, which is the code in the effect's body. If the setup ran first, both connections would be open for a moment.",
      "Here is the same component with logs in place of the connections. Decide what it logs, then reveal it:",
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
      "Each cleanup logs the room from the render that created it, so the second line says `lobby` even though `room` is already `'general'`. Because React runs that cleanup before the effect runs again, an effect that releases what it acquired never has two connections open at once. The last cleanup runs at unmount.",
      "With several effects in one component, the two passes are separate. The cleanups of all the effects that need to run again go first, in hook order, and then their setups, also in hook order.",
      { pitfall: "The leak is the default", paras: [
        "Call `subscribe` and return nothing, and every re-run stacks one more live subscription on top of the last. Unmount then abandons all of them.",
        "This passes the obvious test: mount once, change nothing, and it looks correct. The damage surfaces later, as handlers that fire twice and counts that drift.",
      ] },
      { deepdive: "Why development mounts everything twice", paras: [
        "In development, a component inside `<StrictMode>` under `createRoot` runs every effect's first cycle twice. The order is setup, cleanup, setup again. That is a deliberate test of the schedule above. If your cleanup really releases what your setup acquired, the double pass is invisible. If it leaks, you see doubled subscriptions at mount rather than months later in production.",
        "The check exists because React wants to be able to take part of the tree off the screen and put it back later with its state intact. Fast refresh already does this in development, tearing effects down and setting them up again while keeping state. React 19.2 adds `<Activity>` to do it on purpose; React 18.3.1, which this course runs, does not have it. An effect that can only survive one setup per lifetime is exactly what the double pass is there to catch.",
      ] },
      "The rule is short. If an effect acquires something, it returns the function that releases it, and that function is written inside the same effect run.",
      "If you catch yourself releasing by hand at what looks like the right moment, you are rebuilding this schedule yourself. The moment you will miss is unmount.",
      "A cleanup always speaks for the render that created it. That is why it never has to be told which subscription it means.",
      "Recap: (1) Whatever an effect returns is its cleanup. (2) React runs that cleanup once: before the effect's next run, or at unmount if no run comes after it. (3) The cleanup holds the values of the render that created it, so it releases exactly what that run acquired. (4) When several effects are due on the same render, every cleanup runs before any setup, each pass in hook order. (5) An effect that acquires something and returns nothing is a leak.",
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
        "`Chat` connects to the current room whenever `room` changes. Switching rooms opens the next connection without closing the last one. The effect acquires and never releases, so live connections stack up, and unmount abandons all of them.",
        "`connect` already returns the matching disconnect. Hand that function to React, so each run's disconnect runs before the next re-run, or at unmount. The tests meter live connections and total connects, so reconnecting on a re-render that changed nothing fails too.",
        "This runs on real React. `mountChat(hub)` renders it and hands back `send`, so `await c.send({ room: 'dev' })` is a parent switching rooms and `await c.send({})` is a re-render that changes nothing.",
      ]),
      stub: CHAT_HUB + `

function Chat({ hub, room }) {
  React.useEffect(() => {
    hub.connect(room);
  }, [room]);
  return <p>room: {room}</p>;
}`,
      solution: CHAT_HUB + `

function Chat({ hub, room }) {
  React.useEffect(() => {
    return hub.connect(room); // React disconnects before the next run, or at unmount
  }, [hub, room]);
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
        H('Approach', ["Return the release. `return hub.connect(room)` hands React the disconnect that belongs to this run of the effect. React calls it before the next connect, or at unmount if there is no next connect. List everything the body reads as the deps. Removing the array entirely would reconnect on every render, which the connect meter objects to."]),
        H('Solution', ["One line. What `connect` returns goes straight back to React as this effect's cleanup. It closes over this run's `room`, so it always disconnects the room it opened."],
          `React.useEffect(() => {
  return hub.connect(room); // React disconnects before the next run, or at unmount
}, [hub, room]);`),
      ],
    },
    variants: [
      {
        key: 'r-cleanup.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: two effects, start to unmount', fileLabel: 'read-only',
        paras: P([
          "This is real React. There are two effects: one keyed to `ch`, and one mount-only. Predict every line in order.",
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
          H('Approach', ["At mount, both setups run, in hook order. On the swap, only the `[ch]` effect is due: its old cleanup runs first and logs the `a` it closed over, then its new setup logs `b`. The `[]` effect has no dep change, so it sits still until unmount, where cleanups again run in hook order."]),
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
        key: 'r-cleanup.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the presence beacon', fileLabel: 'beacon.jsx',
        version: 2,
        paras: P([
          "`Beacon` announces presence on the current channel. Every switching test passes: move around all you like and exactly one announcement stays live. The unmount test is the one that fails, and one announcement survives forever.",
          "Find the case the release logic does not cover and fix it. `makeBus` stays as is.",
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
  }, [bus, channel]);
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
          H('Approach', ["Releasing by hand at the top of the next run rebuilds half of React's schedule and skips unmount entirely, so nothing ever calls the last disposer. Return the release from the effect and delete the ref. React then runs each run's release before the next re-run, and the last one at unmount, which covers both moments."]),
          H('Solution', ["Two lines shorter and unmount-safe. If the effect returns the release, the 'call the old one first' bookkeeping is React's job again."],
            `function Beacon({ bus, channel }) {
  React.useEffect(() => {
    return bus.announce(channel);
  }, [bus, channel]);
  return <p>on {channel}</p>;
}`),
        ],
      },
      {
        key: 'r-cleanup.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: two orders for tearing down and setting up', fileLabel: 'read-only',
        paras: P([
          "Two effects are due on the same render, so each one has a cleanup to run and a setup to run. The only question is the order. Both versions below model that ordering with the framework stripped out.",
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
          O('a-is-react', "A is React's order: every due cleanup runs before any setup does, so an effect's setup can assume every other effect due on this render has already released what it held.", true),
          O('b-is-react', "B is React's order: each effect is a self-contained unit, so React finishes with one before touching the next, keeping every resource's teardown next to its own setup."),
          O('same-log', "Both produce the same log. `forEach` visits the effects in hook order either way, and both cleanups and both setups run exactly once, so the four lines come out in the same sequence."),
          O('order-irrelevant', "The difference is real but never observable. Cleanups and setups touch independent resources by construction, so no program can tell the two orders apart."),
        ],
        explain: D([
          "A prints `cleanup A | cleanup B | setup A | setup B`. B prints `cleanup A | setup A | cleanup B | setup B`. React does A. It collects every effect whose deps changed, runs all of their cleanups in hook order, and only then runs all of their setups in hook order.",
          "The reason is the guarantee it buys. Under A, any setup can assume every effect due on this render has let go of what it held. Under B, `setup A` runs while `cleanup B` is still pending. So if both effects touch the same resource, A's new subscription is created while B's old one is still live, and for that instant the resource has two owners. Same code, same effects, and a duplicate-subscription bug that exists in only one of the two orders.",
          "The `order-irrelevant` option is the comfortable one, and it is wrong for exactly the reason the ordering exists. Effects that share a resource are common, not pathological. Two effects on the same socket, or the same event target, or the same third-party widget: in an app large enough to have this problem, that is the normal case.",
          "As the author of these effects, take one rule from it. Never rely on one effect's setup having already run when another effect's cleanup runs. Within a single render pass React separates the phases and not the effects. Cleanup is one phase, setup is another, and hook order only sorts within each.",
        ], `// React, on a render where both effects are due:
//   cleanup A -> cleanup B   (every teardown, hook order)
//   setup A   -> setup B     (then every setup, hook order)`),
        tests: [],
        hints: [
          H('Nudge', ["Write out the four lines each version produces. Then ask what is true at the moment `setup A` runs in each one."]),
          H('Approach', ["A separates the work into two phases: every cleanup runs, then every setup. B keeps each effect's pair together. Now imagine both effects subscribe to the same socket, and ask which order can leave two live subscriptions at once."]),
          H('Solution', ["The claim that holds is that A is React's order. The guarantee is that a setup never runs while another due effect's cleanup is still outstanding, which is what stops two effects sharing a resource from overlapping."]),
        ],
      },
      {
        key: 'r-cleanup.v4', kind: 'write', kindLabel: 'implement', title: 'Write: a subscription that never doubles up', fileLabel: 'feed.jsx',
        version: 2,
        paras: P([
          "Implement `Feed`. Its parent hands it a `bus` and a `topic` starting at `'a'`, and re-renders it with a new topic whenever the reader moves.",
          "An effect must keep the bus subscribed to exactly the current topic. Subscribe on mount. Whenever `topic` changes, release the old subscription before taking the new one. Unmounting must leave nothing subscribed.",
          "`bus.live` is the list of open subscriptions and `bus.log` records every call in order — the tests read both. The bus and the mounter are a harness and stay as they are.",
        ]),
        stub: FEED_BUS + `

function Feed({ bus, topic }) {
  React.useEffect(() => {
    bus.subscribe(topic);
  }, [topic]);
  return <p>topic: {topic}</p>;
}`,
        solution: FEED_BUS + `

function Feed({ bus, topic }) {
  React.useEffect(() => {
    bus.subscribe(topic);
    return () => bus.unsubscribe(topic);
  }, [bus, topic]);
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
          H('Approach', ["Return a function from the effect body: `return () => bus.unsubscribe(topic)`. React runs it before this effect's next run, or at unmount if there is none, so both the change case and the teardown case are covered by the same line."]),
          H('Solution', ["One returned arrow. It closes over the `topic` from the render that subscribed, which is exactly right, because that is the subscription it releases."],
            `React.useEffect(() => {
  bus.subscribe(topic);
  return () => bus.unsubscribe(topic);
}, [bus, topic]);`),
        ],
        debrief: D([
          "You could have the cleanup read the topic out of a ref instead of closing over it. That is almost always a mistake, and it is worth seeing why, because the instinct behind it is the one this whole track keeps correcting: the closure might be stale.",
          "Here, staleness is the feature. A ref is one box that outlives every render, so reading it is like opening a link to a shared document, and you get whatever is in there now. A value a render closed over is a download of what that render saw, accurate the moment it was saved and never updated after. The cleanup's job is to release the subscription its own run acquired, so it needs the download, not the link. A ref would hand it the newest topic, and it would unsubscribe from something it never opened.",
          "The version below spells the pairing out. It captures what this run acquired in a local, and the cleanup closes over that local and releases exactly that. It is the same behaviour with the dependence made explicit, and it is the shape to reach for when the setup produces something the teardown needs: a subscription handle, a timer id, an abort controller.",
          "One rule sits underneath all of it. A cleanup is scoped to its own effect run, not to the component. Anything the teardown needs should come from the setup that ran beside it, whether the cleanup closes over the render's values or over a local the setup wrote. Reaching outside that pair for a \"current\" value is how you end up releasing the wrong resource.",
        ], FEED_BUS + `

function Feed({ bus, topic }) {
  React.useEffect(() => {
    const acquired = topic; // what this run took
    bus.subscribe(acquired);
    return () => bus.unsubscribe(acquired); // exactly that, given back
  }, [bus, topic]);
  return <p>topic: {topic}</p>;
}`),
      },
    ],
  },
  // ── 12 · useMemo & referential identity ───────────────────────
  {
    id: 'r-memo', num: '12', track: 'react', title: 'useMemo and object identity',
    short: 'useMemo reuses its cached value while the dependencies stay the same. That skips repeated work, and gives you the same object instead of a new copy on each render.',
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
      what: '`useMemo` remembers a value between renders. When its inputs have not changed, it hands the same value back instead of computing a new one. A hit gets you two things at once: the computation is skipped, and downstream comparisons see the same reference instead of reading a rebuilt one as a change.',
      terms: [
        ['memoization', 'Caching a computed value against the inputs it was computed from, and recomputing only when those change.'],
      ],
    }),
    lessonBody: L([
      { model: "`useMemo` caches one value against its deps. If every dep matches last render, you get that exact value back and the function does not run." },
      "`useMemo(fn, deps)` calls `fn` while the component renders, and stores what it returns.",
      "On every render after that, React does three things.",
      "1. Compare the new deps against the stored deps, one slot at a time, with `Object.is`.",
      "2. If every slot matches, hand back the stored value. `fn` never runs, and what you get is the same reference as last time.",
      "3. If any slot differs, run `fn` again, store the new result, and return that.",
      "`Object.is` compares references, not contents, so two objects with identical fields are still two different objects and they never match.",
      "A cache hit gets you two different things.",
      "The first is obvious. An expensive computation stops re-running on renders that never touched its inputs.",
      "The second is easier to miss. You might expect that running the same filter twice gives you back the same array.",
      "It doesn't. The contents match, but the references are different, and references are what every comparison downstream looks at. Decide both lines, then reveal:",
      { code: `const rows = [{ active: true }, { active: false }];
const a = rows.filter((r) => r.active); // render N
const b = rows.filter((r) => r.active); // render N+1, same work
console.log('same contents?  ->', JSON.stringify(a) === JSON.stringify(b));
console.log('Object.is(a, b) ->', Object.is(a, b));`,
        expected: ['same contents?  -> true', 'Object.is(a, b) -> false'] },
      "Equal contents, different reference. That second line is the whole problem.",
      "Every downstream `Object.is` reads that fresh reference as a change. Effect deps re-fire. Memoized children re-render. None of the data moved.",
      "Wrap the same filter in a `useMemo` with stable deps and the next render gets literally the same array back. Those comparisons go quiet.",
      { pitfall: "A memo with literal deps is no memo", paras: [
        "Deps go wrong in two opposite directions.",
        "Too narrow and you serve a stale value. An input changed, the deps never mentioned it, so the comparison passed and you got the old result back.",
        "Too fresh and you cache nothing. An object literal in the deps array is a brand new object on every render, so the comparison always fails and `fn` always runs. The memo moved the churn one hook up the file, and all it added was the cost of a comparison.",
      ] },
      "Be clear about what `useMemo` is. It is a performance optimization, not a semantic guarantee.",
      "React may discard the cache and run `fn` again with the same deps. Its documentation gives two examples today: in development when you edit the component's file, and in any build when the component suspends during its first mount. It reserves the right to add more, such as dropping the cache for rows scrolled out of a virtualized list.",
      "So nothing may depend on the recompute being skipped. Keep `fn` pure and free of side effects, and a recompute produces an equal value. When `fn` builds a new object, array or function, the result is a new reference, though, so a downstream effect that depends on it runs once more. Code that is correct without the memo stays correct when the cache is dropped. If forgetting the cached value would break correctness, `useMemo` was the wrong tool.",
      { deepdive: "The version of this the compiler writes for you", paras: [
        "React Compiler, a build-time tool released separately from React and not part of this course's sandbox, does this transform for you. It reads the component body, finds the values whose inputs did not change, and reuses them across renders. In effect it writes the memo and its deps at every site worth memoizing. Under the compiler, hand-written `useMemo` stops being a performance chore, and what is left is the semantic use: pinning an identity that a downstream comparison depends on.",
        "The contract does not soften: compiled memoization still assumes render-time code is pure, and it is still a cache React may drop. The compiler removes the labor of memoizing, not the rule that correctness may never depend on it.",
      ] },
      "So memoize for one of two reasons. The computation is heavy, or the result's identity feeds another comparison, such as an effect's deps or a memoized child.",
      "Then check the deps. They need to be primitives, or values whose identity you control. An object or array rebuilt in the component body is a new reference every render, so a memo that depends on one never hits.",
      "One line to keep: with `useMemo` you are always buying one of two things, work you get to skip or a reference that survives the next render. Buy neither and you are paying for a comparison and getting nothing.",
      "Recap: (1) `useMemo` stores what your function returned, and compares this render's deps against last render's with `Object.is`. (2) If all the deps match you get the stored value back, the same reference, and the function is not called. (3) Skipping expensive work is one payoff, and holding one identity for everything downstream is the other. (4) An object or array literal in the deps array is new every render, so that memo never hits and only costs you the comparison. (5) React may drop the cache and recompute, so correctness must never depend on the hit.",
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
        "`Report` builds a summary from `rows`. Its parent also hands down a `theme`, which the summary has nothing to do with.",
        "`stats.summarize` is metered. As written it runs on every render, so each theme change pays for a full pass over the data. It also returns a fresh object every time, so anything watching the summary's identity re-fires with it.",
        "Make `summary` a `useMemo` that recomputes exactly when `rows` changes. The tests meter `summarize` calls and check that the summary keeps its identity across unrelated renders.",
        "This runs on real React. `stats.saw(summary)` hands each render's summary to the spy so the tests can compare them; leave that line and the harness alone.",
      ]),
      stub: REPORT_HARNESS + `

function Report({ stats, rows, theme }) {
  const summary = stats.summarize(rows);
  stats.saw(summary);
  return <p>{theme + ' / total ' + summary.total}</p>;
}`,
      solution: REPORT_HARNESS + `

function Report({ stats, rows, theme }) {
  const summary = React.useMemo(() => stats.summarize(rows), [stats, rows]);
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
        H('Approach', ["`React.useMemo(() => stats.summarize(rows), [stats, rows])`: compute during render, cache by deps. Theme renders hit the cache and get the same object back — zero calls, stable identity. A new `rows` array fails `Object.is` and recomputes once."]),
        H('Solution', ["One line. The deps list is `[stats, rows]` because that is what the computation reads, and the parent passes the same `stats` on every render, so only a new `rows` misses the cache. Adding `theme` would recompute on every theme change, and `[]` would serve a stale total after new rows arrive."],
          `const summary = React.useMemo(() => stats.summarize(rows), [stats, rows]);`),
      ],
    },
    variants: [
      {
        key: 'r-memo.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: which memos run again?', fileLabel: 'read-only',
        paras: P([
          "This is real React. A memo logs only when its function actually runs. Predict every line in order.",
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
          H('Approach', ["1. Mount computes both, since nothing is cached yet.", "2. On the theme render, `[n]` matches, so `big` comes from the cache. `[style]` holds a rebuilt object, so `label` recomputes.", "3. On the `setN` render, `n` changed, so `big` recomputes. `style` is fresh yet again, so `label` recomputes too."]),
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
        key: 'r-memo.v2', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: the search panel', fileLabel: 'search.jsx',
        version: 2,
        paras: P([
          "`Search` filters `items` by `query`, and an effect syncs the visible list downstream.",
          "Both deps arguments are blanked to `null`, which means no deps array at all. So the filter re-runs and the sync re-fires on every render, including the unrelated `poke`s that only move `tick`.",
          "Blank (1) should recompute the list exactly when its inputs change. Blank (2) should re-sync only when the visible list really changes.",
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
  }, [stats, visible]);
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
          H('Approach', ["The memo reads `items` and `query`, so (1) is `[items, query]`. Now `visible` keeps one identity until an input changes, and that is exactly the signal (2) wants, so (2) is `[stats, visible]`: `stats` because the body reads it, and `visible` because the sync should follow the list. (`items` and `query` in place of `visible` also pass there, but `visible` names the dependency you actually mean.)"]),
          H('Solution', ["The memo stabilizes the identity; the effect rides on it. Without (1), (2) has nothing stable to watch — that chain is the concept."],
            `const visible = React.useMemo(() => {
  return items.filter((w) => w.indexOf(query) !== -1);
}, [items, query]);
React.useEffect(() => {
  stats.sync();
}, [stats, visible]);`),
        ],
      },
      {
        key: 'r-memo.v3', version: 2, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: one memo, two deps arrays', fileLabel: 'read-only',
        paras: P([
          "Here is `useMemo` modeled with the real rule: one cache, and one `Object.is` comparison per dep slot. Both versions call it twice with a callback that computes the same thing, then ask whether the two results are the same object.",
          "The bodies are equivalent; the deps arrays differ. Read both, then commit to the one claim that holds.",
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
          "So A hits the cache. `ids` is one array declared once, and `Object.is(ids, ids)` is `true`, so the second call returns the stored reference without running the callback at all.",
          "B misses. `[[1, 2]]` allocates a fresh outer array and a fresh inner one at each call site, so the slot comparison fails, the callback runs again, and you get a second, different result array.",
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
  // ── 12b · Checkpoint: lifecycle and identity ──────────────────
  {
    id: 'r-identity-check', num: '12b', track: 'react', title: 'Checkpoint: lifecycle and identity',
    short: 'Problems about the React component lifecycle that mix this section\'s two lessons, without telling you which ideas apply.',
    sectionCheckpoint: true,
    meta: {
      prerequisites: ['r-cleanup', 'r-memo'],
      objectives: [
        'Tell a reconnect caused by a fresh identity from a leak caused by a missing release',
        'Give an effect a dependency stable enough to be worth depending on',
        'Order the recompute, the cleanup, and the setup across one dep change',
      ],
      difficulty: 'advanced',
      runtime: 'react',
      tags: ['checkpoint', 'react', 'useMemo', 'useEffect'],
    },
    lessonTitle: 'A checkpoint: two halves of the same bug',
    orientation: ORI({
      hook: 'Your connection count climbed all afternoon on a screen nobody was touching. Every parent re-render rebuilt a list in the body, and the effect watching that list reconnected on each one.',
      what: 'A section checkpoint reviews one section rather than the whole track. This section holds two rules, what a cleanup releases and what a memo pins. They meet on one line: the dependency array of an effect that watches a derived value.',
      terms: [
        ['section checkpoint', 'A review of one section rather than the whole track: its last concept, unlocked once the rest of the section is done, with items that mix those concepts together.'],
        ['derived value', 'Something a render computes from props or state instead of storing it, like a filtered list or a totals object. When it is an object or an array built during the render, it is a new reference every render unless a memo holds the old one.'],
        ['dep slot', 'One position in a dependency array. React compares slot by slot with `Object.is`, so a slot holding a freshly built object never matches the one before it.'],
      ],
    }),
    lessonBody: L([
      { model: "Two rules you already have, meeting on one line: the memo decides how often the effect runs, and the cleanup decides what the last run left behind." },
      "Nothing new here. Both editor items hand you the same shape. A value is derived in the body, an effect is keyed to that value, and that effect opens a resource. In each item two things are wrong at once, one in the derive and one in the effect.",
      "That is why the section ends with a checkpoint rather than after either lesson. Apart they are one-line fixes. Together they produce a single symptom neither one alone explains.",
      "The symptom is a number that only goes up, and two different bugs produce it.",
      "Without a memo, the derive hands back a new object on every render. The dep slot never matches the one before it, so the effect re-runs and opens its resource again for renders that changed nothing.",
      "Without a cleanup, nothing is ever handed back. Every open stays live, including the ones from renders that ended long ago.",
      "Telling the two apart takes two different questions. Did anything the derive reads actually move? Did the last run release what it took? A counter that only climbs does not say which to ask first.",
      "One warm-up that needs both. Nothing is broken in it. The derive is memoized and the effect returns its closer. The middle render moves a prop the derive does not read. Predict all four lines, then reveal:",
      { code: `function Room({ ids, rate, tick }) {
  const plan = React.useMemo(() => ({ cost: ids.length * rate }), [ids, rate]);
  React.useEffect(() => {
    console.log('open', plan.cost);
    return () => console.log('close', plan.cost);
  }, [plan]);
  return <p>tick {tick}</p>;
}

const ids = ['a', 'b'];
const r = render(Room, { ids: ids, rate: 1, tick: 0 });
await r.update(Room, { ids: ids, rate: 1, tick: 1 }); // a render the derive does not read
await r.update(Room, { ids: ids, rate: 3, tick: 1 });
await r.unmount();`,
        expected: ['open 2', 'close 2', 'open 6', 'close 6'] },
      "Three renders and an unmount produced four lines. The interesting part is the pair that never appears. Walk them in order.",
      "1. First render. The memo computes `{ cost: 2 }`, the effect runs, and `open 2` prints.",
      "2. Second render. Only `tick` moved, so the memo hands back the same object, the `[plan]` slot matches, and the effect neither tears down nor sets up. Nothing prints.",
      "3. Third render. `rate` moved to 3, so the memo recomputes and returns a new object. The `[plan]` slot no longer matches, so the old closer runs first and prints `close 2`, then the new setup prints `open 6`.",
      "4. Unmount. The closer that is still live runs and prints `close 6`.",
      "Take the memo away and step 2 becomes a teardown and a fresh setup for a render that changed nothing. Take the returned closer away and neither `close` line exists.",
      { pitfall: "A leak and a reconnect storm look identical from outside", paras: [
        "Both show up as a live count that climbs and never falls. Both get noticed the same way, after an afternoon of re-renders and a resource that will not go quiet.",
        "Two cheap checks separate them:",
        "1. Re-render with nothing changed and see whether the count moves. That is the identity question.",
        "2. Unmount and see whether the count comes back down. That is the release question.",
        "A suite that only ever mounts once asks neither.",
      ] },
      { deepdive: "The cache is an optimization; the cleanup is not", paras: [
        "`useMemo` is allowed to forget. React may drop a cached value and run the function again on the same deps. Its documentation gives two examples, editing the component's file in development and suspending during the first mount, and reserves the right to add more. So an effect keyed to a memoized identity can be torn down and set up again for a reason that is nowhere in your code. That is survivable only because of the other rule in this section. The cleanup runs first and releases what that run acquired, so a dropped cache costs one reconnect and nothing else.",
        "The cache is an optimization and the cleanup is not, and that is also the line between the two bugs. A memo that misses is a churn bug. A cleanup that is missing is a correctness bug.",
        "And the memo can hide it. Pin the identity and the effect stops re-running, so the leak stops growing and quietly waits for the next real change. Fixing the identity first makes the second bug harder to see, not smaller.",
      ] },
      "So read each item's failures in two groups before changing anything: the tests that move when a render changed nothing, and the tests that only speak at unmount. Every fix here is one of those two, and knowing which one you are looking at is most of the work.",
      "Recap: (1) A list or object built in the body is a new reference every render, so an effect that depends on it re-runs every render. (2) A memo whose deps can actually match hands back the same reference, the dep slot stops changing, and the effect goes quiet. (3) Whatever an effect returns is its cleanup, and React runs it once: before the next setup, or at unmount if no setup comes after it. (4) On a dep change the recompute happens during the render, and then the old cleanup runs before the new setup. (5) A missing memo and a missing cleanup both look like a count that only climbs, so re-render with nothing changed to test the first, and unmount to test the second.",
    ]),
    example: `// One derived list, one connection, watched across three renders.
const hub = { opens: 0, live: 0 };
const open = (key) => {
  hub.opens += 1; hub.live += 1;
  console.log('open', key, '-> opens:', hub.opens, 'live:', hub.live);
  return () => { hub.live -= 1; console.log('close', key, '-> live:', hub.live); };
};

function Roster({ names, query, tick }) {
  const matching = React.useMemo(() => {
    console.log('derive for query =', query);
    return names.filter((n) => n.indexOf(query) !== -1);
  }, [names, query]);
  React.useEffect(() => open(matching.join(',')), [matching]);
  return <p>{tick + ': ' + matching.join(' ')}</p>;
}

const names = ['ana', 'bo', 'cy'];
const r = render(Roster, { names: names, query: 'a', tick: 0 });
await r.update(Roster, { names: names, query: 'a', tick: 1 }); // nothing the derive reads moved
await r.update(Roster, { names: names, query: 'c', tick: 1 }); // a real change: close, then open
await r.unmount();
console.log('after unmount, live:', hub.live);`,
    intro: {
      key: 'r-identity-check.intro', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: one connection per real change', fileLabel: 'roster.jsx',
      assesses: ['react.memo-real', 'react.deps-deliberate'],
      paras: P([
        "`Roster` filters `names` by `query` and keeps one connection open on whatever the filter produced. As written it opens a new one on every render and closes nothing.",
        "Renders that change neither `names` nor `query` must keep the same list array and the same connection. When the list does change, the old connection must close, and unmounting must leave none open. The suite checks the two requirements separately.",
        "This runs on real React. `mountRoster(hub)` renders it and hands back `send` and `poke`, so `await m.send({ query: 'c' })` is a parent narrowing the filter and `await m.poke()` is a re-render with nothing the roster reads having changed.",
      ]),
      stub: ROSTER_HUB + `

function Roster({ hub, names, query, tick }) {
  const matching = names.filter((n) => n.indexOf(query) !== -1);
  hub.derived(matching);
  React.useEffect(() => {
    hub.open(matching.join(','));
  }, [matching]);
  return <p>{matching.join(' ')}</p>;
}`,
      solution: ROSTER_HUB + `

function Roster({ hub, names, query, tick }) {
  const matching = React.useMemo(
    () => names.filter((n) => n.indexOf(query) !== -1),
    [names, query],
  );
  hub.derived(matching);
  React.useEffect(() => {
    const close = hub.open(matching.join(','));
    return close;
  }, [hub, matching]);
  return <p>{matching.join(' ')}</p>;
}`,
      tests: [
        T('mount opens one connection', "const h = makeHub(); const m = mountRoster(h); assertEqual(h.opens(), 1, 'opens'); assertEqual(h.live(), 1, 'live'); assertEqual(m.r.text(), 'ana');"),
        T('an unrelated re-render opens nothing new', "const h = makeHub(); const m = mountRoster(h); await m.poke(); await m.poke(); assertEqual(h.opens(), 1, 'opens');"),
        T('the derived list keeps its identity across those renders', "const h = makeHub(); const m = mountRoster(h); const before = h.last(); await m.poke(); assertEqual(h.last() === before, true, 'same list back');"),
        T('a real change opens exactly one more, and closes the old', "const h = makeHub(); const m = mountRoster(h); await m.send({ query: 'c' }); assertEqual(h.opens(), 2, 'opens'); assertEqual(h.live(), 1, 'live'); assertEqual(m.r.text(), 'cy');"),
        T('unmount leaves nothing open', "const h = makeHub(); const m = mountRoster(h); await m.r.unmount(); assertEqual(h.live(), 0);"),
        T('the same query twice never reopens', "const h = makeHub(); const m = mountRoster(h); await m.send({ query: 'c' }); await m.poke(); await m.poke(); assertEqual(h.opens(), 2, 'opens');"),
      ],
      hints: [
        H('Nudge', ["Run the suite and sort the failures by what provoked them. Some fail after a `poke()`, which is a render where nothing the component reads moved. Others only speak up at the end, after an unmount. Those are two different questions."]),
        H('Approach', ["The effect depends on `matching`, and `matching` is built fresh in the body. So its dep slot holds a new array every render, and `Object.is` can never match. Memoize the derive on `[names, query]` and the slot holds still.",
          "Separately, `hub.open` returns the closer for the connection it just opened. Return that from the effect, and React runs it before the next open, or at unmount if there is none."]),
        H('Solution', ["Both fixes are the shapes this section taught: deps that can match, and a release handed back to React.",
          "One near miss is worth naming. Depending on `[hub, names, query]` in the effect and skipping the memo reopens on exactly the same renders and passes five of the six tests. But `matching` is still a fresh array every render, which is what the identity test is there to catch and what a memoized child downstream would feel."],
          `const matching = React.useMemo(
  () => names.filter((n) => n.indexOf(query) !== -1),
  [names, query],
);
React.useEffect(() => {
  const close = hub.open(matching.join(','));
  return close;
}, [hub, matching]);`),
      ],
      debrief: D([
        "The two bugs are the same question asked at two different moments. A dep slot is a claim that nothing the effect cares about moved; a returned cleanup is a claim about what the last run is still holding. Break the first and React believes something changed when nothing did. Break the second and React has nothing to run when the change is real. The counter climbs either way, which is why the suite pokes and unmounts rather than only mounting.",
        "The version below keeps the memo and hands the effect the memo's inputs instead. `[hub, names, query]` is the memo's own two slots plus the hub the effect calls. It passes the whole suite, and it is the right shape when the effect happens not to read the derived value. Here it does read it, and the dep list is now written out twice. The day the derive grows a third input, one copy learns about it and the other does not.",
        "Worth noticing what `matching` is doing in `[hub, matching]`. It is not there because the effect needs the array. The effect needs the string built from it. It is there because the memo turned that array into a stand-in for the two inputs it has already compared, one slot that means whatever the four lines above it decided. That is the trade a memo offers beyond skipped work, and on a list of three names, skipped work is not what you are buying.",
      ], ROSTER_HUB + `

function Roster({ hub, names, query, tick }) {
  const matching = React.useMemo(
    () => names.filter((n) => n.indexOf(query) !== -1),
    [names, query],
  );
  hub.derived(matching);
  React.useEffect(() => {
    const close = hub.open(matching.join(','));
    return close;
  }, [hub, names, query]); // the memo's own slots, one layer down
  return <p>{matching.join(' ')}</p>;
}`),
    },
    variants: [
      {
        key: 'r-identity-check.v1', kind: 'predict', kindLabel: 'checkpoint · predict output', title: 'Predict: a panel through two updates', fileLabel: 'read-only',
        assesses: ['react.memo-real'],
        paras: P([
          "This is real React. The memo logs only when it actually computes; the effect logs both its setup and its cleanup, each closing over the summary its own render was given.",
        ]),
        code: `function Panel({ rows, theme }) {
  const summary = React.useMemo(() => {
    console.log('compute', rows.length);
    return { n: rows.length };
  }, [rows]);
  React.useEffect(() => {
    console.log('open', summary.n);
    return () => console.log('close', summary.n);
  }, [summary]);
  return <p>{theme}</p>;
}

const rowsA = [1, 2];
const rowsB = [1, 2, 3];
const r = render(Panel, { rows: rowsA, theme: 'light' });
await r.update(Panel, { rows: rowsA, theme: 'dark' });
await r.update(Panel, { rows: rowsB, theme: 'dark' });
await r.unmount();`,
        expected: ['compute 2', 'open 2', 'compute 3', 'close 2', 'open 3', 'close 3'],
        tests: [],
        hints: [
          H('Nudge', ["Three renders and an unmount, and one of the renders prints nothing at all. Find that one first, then work out how many lines each of the others owes you."]),
          H('Approach', ["The memo's dep is `rows`, so the theme update hits the cache. No `compute` line, and `summary` comes back as the same object, so the effect's `[summary]` slot matches and stays quiet.",
            "The third render is handed a different array, which recomputes and produces a new summary. That is a dep change, so the previous run's cleanup goes first and the new setup follows. Unmount runs whichever cleanup is still live."]),
          H('Solution', ["Ordering is the whole item. The recompute happens during the render, before React touches any effect. The outgoing cleanup always runs before the incoming setup. That is why `compute 3` lands above `close 2`, and `close 2` above `open 3`."],
            `compute 2
open 2
compute 3
close 2
open 3
close 3`),
        ],
      },
      {
        key: 'r-identity-check.v2', kind: 'fix', kindLabel: 'checkpoint · fix the bug', title: 'Fix the panel that reconnects on every render and never disconnects', fileLabel: 'panel.jsx',
        assesses: ['react.memo-real', 'react.deps-deliberate'],
        paras: P([
          "`Panel` derives a totals object from `rows` and `scale`, and keeps one connection open on the sum. Two things are wrong, one from each lesson in this section, and the meter reports both as the same climbing number.",
          "Find both. Leave the hub and the mounter alone. `poke()` re-renders with nothing the panel reads having changed, and that is the render most of these tests are about.",
          "This runs on real React. `mountPanel(hub)` renders it and hands back `send` and `poke`, so `await p.send({ scale: 2 })` is a parent moving a real input.",
        ]),
        stub: PANEL_MOUNT + `

function Panel({ hub, rows, scale, tick }) {
  const totals = React.useMemo(
    () => ({ sum: rows.reduce((a, n) => a + n * scale, 0) }),
    [{ rows: rows, scale: scale }],
  );
  hub.derived(totals);
  React.useEffect(() => {
    hub.open('sum:' + totals.sum);
  }, [totals]);
  return <p>{'sum ' + totals.sum}</p>;
}`,
        solution: PANEL_MOUNT + `

function Panel({ hub, rows, scale, tick }) {
  const totals = React.useMemo(
    () => ({ sum: rows.reduce((a, n) => a + n * scale, 0) }),
    [rows, scale],
  );
  hub.derived(totals);
  React.useEffect(() => {
    const close = hub.open('sum:' + totals.sum);
    return close;
  }, [hub, totals]);
  return <p>{'sum ' + totals.sum}</p>;
}`,
        tests: [
          T('mount opens one connection', "const h = makeHub(); const p = mountPanel(h); assertEqual(h.opens(), 1, 'opens'); assertEqual(p.r.text(), 'sum 9');"),
          T('an unrelated re-render neither recomputes nor reopens', "const h = makeHub(); const p = mountPanel(h); const before = h.last(); await p.poke(); assertEqual(h.opens(), 1, 'opens'); assertEqual(h.last() === before, true, 'same totals back');"),
          T('changing scale recomputes and reopens once', "const h = makeHub(); const p = mountPanel(h); await p.send({ scale: 2 }); assertEqual(h.opens(), 2, 'opens'); assertEqual(p.r.text(), 'sum 18');"),
          T('the old connection closes when the new one opens', "const h = makeHub(); const p = mountPanel(h); await p.send({ scale: 2 }); assertEqual(h.live(), 1, 'live');"),
          T('unmount leaves nothing open', "const h = makeHub(); const p = mountPanel(h); await p.r.unmount(); assertEqual(h.live(), 0);"),
          T('two pokes after a real change still hold one connection', "const h = makeHub(); const p = mountPanel(h); await p.send({ scale: 2 }); await p.poke(); await p.poke(); assertEqual(h.opens(), 2, 'opens'); assertEqual(h.live(), 1, 'live');"),
        ],
        hints: [
          H('Nudge', ["The memo has a deps array and it recomputes anyway. Write down what sits in its one slot on two consecutive renders, then compare the two the way React does."]),
          H('Approach', ["`[{ rows: rows, scale: scale }]` builds a fresh object every render, and `Object.is` on two object literals is false however identical their contents. So the memo never hits, `totals` is new every time, and the effect keyed to it reopens on every render. The slots you mean are the two values inside that literal: `[rows, scale]`.",
            "The second bug is one line down, where `hub.open` returns the closer and the effect drops it."]),
          H('Solution', ["A memo is only as stable as its least stable dep, and an object built inside the deps array is the least stable dep there is. Fixing the slots makes the pokes quiet; returning the closer is what turns a real change into a swap rather than a second connection."],
            `const totals = React.useMemo(
  () => ({ sum: rows.reduce((a, n) => a + n * scale, 0) }),
  [rows, scale],
);
React.useEffect(() => {
  const close = hub.open('sum:' + totals.sum);
  return close;
}, [hub, totals]);`),
        ],
        debrief: D([
          "The stub's memo is the failure that survives review, because everything about it reads correctly: there is a deps array, it names both inputs, and those are the values the derive uses. It just names them through an object assembled on the way in. A memo compares slots by identity, so the comparison it performs is between two objects that were never the same object. The machinery is all present, and it buys a comparison and nothing else.",
          "The version below depends on the sum instead of the totals: `[hub, totals.sum]`, a number read out of the memo's result. It passes, and in one narrow sense it is more precise than `[totals]`. The connection is keyed to the value the key is built from, so a recompute that happened to land on the same total would not churn it. The cost is that the dep no longer covers the object. Add a second field to `totals`, use it in the `open` key, and the effect goes on running against the old one until the sum happens to move.",
          "Also worth saying out loud: `hub` sits in the deps of both versions and never changes. Listing a prop the effect calls is not defensive padding. It is the difference between a dep list that says what the effect reads and one that says what the author expected to change. The first kind survives the refactor that starts swapping hubs. The second is correct right up until it silently isn't.",
        ], PANEL_MOUNT + `

function Panel({ hub, rows, scale, tick }) {
  const totals = React.useMemo(
    () => ({ sum: rows.reduce((a, n) => a + n * scale, 0) }),
    [rows, scale],
  );
  hub.derived(totals);
  React.useEffect(() => {
    return hub.open('sum:' + totals.sum);
  }, [hub, totals.sum]); // a primitive read out of the memo
  return <p>{'sum ' + totals.sum}</p>;
}`),
      },
    ],
  },
  // ── 25 · Checkpoint ───────────────────────────────────────────
  {
    id: 'react-checkpoint', num: '25', track: 'react', title: 'Checkpoint: the whole React track',
    short: 'Problems that mix topics from across the React track, without telling you which ones apply.',
    checkpoint: true,
    meta: {
      prerequisites: [
        'r-batch', 'r-ref', 'r-state-check',
        'r-stale', 'r-deps', 'r-effect-check',
        'r-cleanup', 'r-memo', 'r-identity-check',
      ],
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
        ['mixed retrieval', 'Recalling something while several other concepts are in play, with no heading telling you which one applies.'],
        ['interleaving', 'Practising topics shuffled together rather than one block at a time. Mixing removes the label that tells you which kind of problem this is, so identifying the mechanism becomes part of the task.'],
      ],
    }),
    lessonBody: L([
      { model: "Four rules, no labels: what a render captures, what a dep slot compares, what an event's queued updates do, and when a cleanup runs. Nothing on the page tells you which of them an item needs." },
      "Nothing new here. Every item crosses more than one of the rules this track has already covered, including but not limited to those four. Real components never hand you one rule at a time, and neither do these.",
      "Practising a lesson's variants back to back is blocked practice. It feels fluent.",
      "That fluency belongs to the page rather than to you. The heading already told you which rule was in play, and working that out is the hardest step.",
      "Mixed practice puts that step back. Expect these to be harder than the items they are built from.",
      "One warm-up, spanning capture and queueing at once. Both handlers are written in the same render, and all four calls run in the same event. Predict the count before you reveal it:",
      { code: `let bump;

function Counter() {
  const [count, setCount] = React.useState(0);
  const addValue = () => setCount(count + 1);
  const addUpdater = () => setCount((c) => c + 1);
  bump = () => { addValue(); addValue(); addUpdater(); addUpdater(); };
  return <p>count = {count}</p>;
}

const r = render(<Counter />);
await r.act(() => bump()); // four calls, one event, one render
console.log(r.text());`,
        expected: ['count = 3'] },
      "You might expect `4`. It prints `3`. Walk the queue in the order the calls were made.",
      "1. The first `addValue()` reads `count` from this render, which is `0`, and queues the plain value `1`.",
      "2. The second `addValue()` reads the same `0`, because nothing in this render has changed, and queues `1` again.",
      "3. `addUpdater()` queues a function rather than a value, and the second call queues another one just like it.",
      "4. React processes the queue on the way into the next render. A plain value replaces whatever the queue holds so far, so the two `1`s leave it holding `1`.",
      "5. Each queued function then transforms that running result. The first turns `1` into `2`, and the second turns `2` into `3`.",
      "Two rules produced that number. One is which render's values a handler reads. The other is how plain values and functions behave differently as the queue is processed. Neither one alone predicts `3`.",
      "That is the shape of the whole checkpoint. The rules arrive without labels, and deciding which one is biting is the skill being measured.",
      "Recap: (1) No item tells you which rule it needs, so identifying the mechanism is part of the problem. (2) The four rules in play are what a render captures, what a dep slot compares, what an event's queued updates do, and when a cleanup runs. (3) A handler reads the values from the render that created it, however many times it later runs. (4) When React processes an event's queued updates, a plain value replaces the result so far and a function transforms it. (5) These items will feel harder than the lessons they came from, and that is the point rather than a side effect.",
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
      key: 'react-checkpoint.intro', kind: 'fix', kindLabel: 'checkpoint · fix the bug', title: 'Fix the poller that leaks and miscounts', fileLabel: 'poller.jsx',
      assesses: ['react.stale-diagnosis', 'react.deps-deliberate'],
      version: 2,
      misconceptions: [
        {
          id: 'react.cleanup-optional-when-deps-stable',
          match: { kind: 'failing', tests: ['changing topic leaves one subscription, on the new topic', 'unmount closes the subscription'] },
          note: 'an effect only needs a cleanup when something is obviously torn down',
          fix: 'Every effect that acquires something needs to hand back the release, because React runs that release before the next run, or at unmount if there is none. Without it a topic change stacks a second subscription and unmount leaves the first alive.',
        },
        {
          id: 'react.set-reads-back',
          match: { kind: 'failing', tests: ['two deliveries in one event both count'] },
          note: 'each set call in an event reads the state the previous one produced',
          fix: 'Both deliveries run the handler that was registered before either arrived, so both read the same captured number and the queue holds it twice. An updater reads the running queue result, which is what makes two deliveries count as two.',
        },
      ],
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
  }, [bus, topic]);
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
        H('Nudge', ["Run the suite and sort its failures into two groups. One is about how many things are in `bus.live`; the other is about a number that stops climbing."]),
        H('Approach', ["Bug one is in the effect. It acquires a subscription and never returns a release, so a topic change stacks a second one and unmount leaves the first alive.",
          "Bug two is in the handler. `setHits(hits + 1)` reads `hits` out of the render that created the handler. That handler is reused for every delivery until the topic changes, so it keeps queueing the same number."]),
        H('Solution', ["Return the cleanup that unsubscribes the exact handler this run registered, and queue a transform instead of a value. Neither fix touches the other's tests."],
          `React.useEffect(() => {
  const handler = () => setHits((n) => n + 1);
  bus.subscribe(topic, handler);
  return () => bus.unsubscribe(handler);
}, [bus, topic]);`),
      ],
      debrief: D([
        "The two bugs have the same shape. Both come from a callback that outlives the render that made it.",
        "The handler is registered once per topic and then invoked once per delivery, with no upper bound. Anything it captured has to be chosen with that lifetime in mind. It captured two things that matter. One is the `hits` number it reads. The other is its own identity, which is what an unsubscribe has to be handed.",
        "The updater answers the value half. The `hits` inside the handler is a download of that render's number, accurate the moment it was saved and never updated after. An updater never reads that download, because React hands it whatever the queue is holding when it runs. The returned cleanup answers the identity half.",
        "The version below writes the pairing out under its own name. The setup keeps what it registered in `registered`, and the cleanup removes exactly that. It is the same fix.",
        "What it buys is that nobody reading it has to check whether the handler being removed is the handler that was added. That is the habit to build whenever the setup produces a handle the teardown needs.",
        "Neither version depends on `hits`. That is tempting, because the buggy effect body mentions it, but adding it to the deps would resubscribe the bus on every single delivery, turning a counter into subscription churn.",
        "When a dependency array and an updater can both silence the same lint warning, the updater is nearly always the one that costs nothing.",
      ], POLLER_BUS + `

function Poller({ bus, topic }) {
  const [hits, setHits] = React.useState(0);
  React.useEffect(() => {
    const registered = () => setHits((n) => n + 1); // what this run created
    bus.subscribe(topic, registered);
    return () => bus.unsubscribe(registered); // exactly that, removed
  }, [bus, topic]);
  return <p>{topic + ' / hits ' + hits}</p>;
}`),
    },
    variants: [
      {
        key: 'react-checkpoint.v1', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: a search box that refetches only when it should', fileLabel: 'search.jsx',
        assesses: ['react.deps-deliberate'],
        version: 2,
        paras: P([
          "Implement `SearchBox`. Its parent hands down a `query`, starting at `''`. The box owns its own `page`, starting at 1, and a `results` count. The button advances the page.",
          "An effect must call `api.fetch(query, page)` on mount and whenever either value changes — and never otherwise. `results` is the count of completed fetches, and several clicks in one event must each advance the page.",
          "`api.calls` records every fetch as `'<query>/<page>'`. The output line is already written — leave it as it is.",
        ]),
        stub: SEARCH_BOX_API + `

function SearchBox({ api, query }) {
  const [page, setPage] = React.useState(1);
  const [results, setResults] = React.useState(0);
  // fetch on mount and whenever query or page changes -- never otherwise.
  // every click counts, including several in one event.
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
  }, [api, query, page]);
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
          H('Approach', ["Depend on what the effect reads: `api`, which the parent never replaces, and the two primitives `query` and `page`, rather than an object you assemble in the body.",
            "The click has to queue a transform, `setPage((p) => p + 1)`, so two clicks in one event reach page 3.",
            "`setResults((n) => n + 1)` inside the effect avoids putting `results` in the deps, which would make the effect retrigger itself forever."]),
          H('Solution', ["The effect is three lines and its deps are the three values it reads. Every state write in this component is an updater, and none of them reads the value it is updating."],
            `React.useEffect(() => {
  api.fetch(query, page);
  setResults((n) => n + 1);
}, [api, query, page]);`),
        ],
        debrief: D([
          "The detail that carries the most weight here is the one that isn't written down. `results` never appears in the deps array.",
          "The effect writes it, so a reader who has internalised \"list everything the body touches\" will want to add it. That is an infinite loop, because the effect's own write would retrigger the effect.",
          "`setResults((n) => n + 1)` is what makes the omission correct rather than an oversight. The effect never reads `results`, so it does not depend on it.",
          "That is the general shape. A dependency array lists what the effect reads, not what it touches. An updater is the tool that converts a read into a non-read, which is why it shows up wherever an effect needs to advance a counter it isn't otherwise interested in.",
          "The version below combines the page and the fetch counter into one state object. It passes, and it is what you would reach for if the two values had to move together atomically.",
          "Note what it costs. Every update now has to spread the previous object, and forgetting one field silently drops it. Two independent numbers are usually two `useState` calls, and the composition problem the updater solves is per-slot anyway.",
        ], SEARCH_BOX_API + `

function SearchBox({ api, query }) {
  const [state, setState] = React.useState({ page: 1, results: 0 });
  React.useEffect(() => {
    api.fetch(query, state.page);
    setState((s) => ({ ...s, results: s.results + 1 }));
  }, [api, query, state.page]); // a primitive read out of the object
  return (
    <p>
      {query + ' / page ' + state.page + ' / results ' + state.results}
      <button name="next" onClick={() => setState((s) => ({ ...s, page: s.page + 1 }))} />
    </p>
  );
}`),
      },
      {
        key: 'react-checkpoint.v2', kind: 'predict', kindLabel: 'checkpoint · predict output', title: 'Predict: one click, then unmount', fileLabel: 'read-only',
        assesses: ['react.stale-diagnosis'],
        paras: P([
          "This is real React. The effect logs both its setup and its cleanup. Predict every line in order.",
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
          H('Nudge', ["Walk the queue before you think about the effect. `bump` queues a value and then an updater. Work out the single number the render lands on, then ask what the effect does about it."]),
          H('Approach', ["1. `setN(n + 1)` queues the number `1`, computed from this render's `n = 0`.",
            "2. `setN((x) => x + 1)` then queues a transform, which is applied to that `1`, giving `2`.",
            "3. One render at `n = 2`, so `[n]` changed. The previous run's cleanup goes first, closing over `n = 0`, and then the new setup logs `2`.",
            "4. At unmount, the live cleanup is the one from that render."]),
          H('Solution', ["The queue lands on 2, not 1 and not 3. Cleanup always runs before the new setup and reports the render it came from, which is why the numbers are 0 then 2."],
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
          "`Tally` shows a running count and reports every click to a spy under its own id. The id comes from `spy.nextId()` and must be requested exactly once for the life of the component. Two tallies on the page get different ids, and one tally keeps the same id for as long as it is mounted.",
          "Two things are wrong, and each one fails a different test. Keep the rendered text as `count N`, keep the button, and do not change the spy.",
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
          H('Nudge', ["Two questions sort every value in a component. Does it survive the next render? Does writing to it cause one? Ask both of `count` and of `id`, then read which box each one is in."]),
          H('Approach', ["`count` is on screen, so writing to it has to cause a render. That is state, and the click has to queue an updater so several clicks in one event compose.",
            "`id` is the mirror image. It must survive every render and writing it must cause none, which is a ref.",
            "A plain local is the third box and the one the stub reached for. It survives nothing, so `spy.nextId()` runs again on every render and the id keeps changing."]),
          H('Solution', ["State for the visible number, a ref for the identity. Initialise the ref lazily, with `if (idRef.current === null)`. A ref's initial value argument is evaluated on every render even though only the first one is kept, and `spy.nextId()` has a side effect."],
            `const idRef = React.useRef(null);
if (idRef.current === null) idRef.current = spy.nextId();
const [count, setCount] = React.useState(0);`),
        ],
        debrief: D([
          "The lazy initialisation is worth a second look, because `React.useRef(spy.nextId())` reads as if it runs once and does not. The argument is an ordinary expression evaluated on every render, and React keeps the first result and throws the rest away.",
          "With a pure default that is only waste. With a side effect (an id counter, a subscription, a `new` of something expensive) it is a bug. The tests here would catch it and a lot of real code would not, because the wasted work usually has no visible symptom.",
          "The stub's other half is the more common mistake and the harder one to see, because a ref genuinely does hold the number correctly. `count.current` is `3` after three clicks; the component simply was never told, so the screen keeps showing whatever the last render committed. A value the screen has to keep up with belongs in state or props, or is computed from them during the render. A ref in the output catches up only when something else happens to render the component, and a tally that changes on every click cannot wait for that.",
          "The version below is the same fix with the click handler pulled out into `bump`. One design option it cannot show, because this suite mounts `Tally` without an id: often the identity does not belong to the component at all, and having the caller pass it in as a prop removes the question rather than answering it.",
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
          "This is the memo mechanism with React stripped out. It is a cache, a deps array, and `Object.is` applied slot by slot. That is the part of `useMemo` this comparison depends on; React's version keeps a separate cache for each `useMemo` call in each component instance, and may drop it. Both versions render twice with the same `min`, and both ask for the same derived list.",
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
          "The comparison is `Object.is`, slot by slot, and nothing else.",
          "A's slot holds `3` both times, and `Object.is(3, 3)` is true, so `fn` runs once and both renders receive literally the same array.",
          "B's slot holds a different object each time. Same shape, same contents, different identity. `Object.is` is false, `fn` runs again, and the second render receives a new array.",
          "B is the failure that is hardest to see in real code, because it looks like a memo and it is a memo. It just never hits. The compute still runs every render, the cache is still written every render, and everything downstream that compares the result by identity — an effect's deps, a memoized child — sees a change every render too. You paid for the machinery and got the un-memoized behaviour back, plus a comparison.",
          "The `b-keeps-ref` reading is worth killing because it has the comparison backwards. A memo never compares results. It compares deps, and it does that before it computes. Whatever `fn` returns is stored, whether or not it equals what was there before.",
          "So the rule is that a deps slot must hold a primitive, or a reference that survives the render.",
          "If a dep is built in the component body you have three ways out. Hoist it, memo it, or destructure the primitive you actually depend on, `[obj.min]` rather than `[obj]`. Then the memo starts doing the job you hired it for.",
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
          "Deriving that list is metered. Call `stats.derive()` exactly once each time you actually build it, and do not build it again on a render where neither `items` nor `query` changed.",
          "Hand the list to `stats.saw(list)` when it is a genuinely different list, and only then.",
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
  }, [stats, items, query]);
  React.useEffect(() => {
    stats.saw(visible);
  }, [stats, visible]);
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
          H('Nudge', ["Two things are being measured and they are not the same thing. One is how often the list is built. The other is how often it is a different list. The first is about the deps you give the memo. The second is about what those deps buy you downstream."]),
          H('Approach', ["Wrap the filter in `React.useMemo` with `[stats, items, query]`. All three arrive as props, so they are stable references between renders that did not change them, and `poke()` changes none of them.",
            "Put `stats.derive()` inside the memo body so it counts builds rather than renders.",
            "Then the effect's `visible` slot does the rest for free. On a `poke()` the memo hands back the same array, `Object.is` is true, and the effect stays quiet."]),
          H('Solution', ["The memo makes the identity stable, and the effect's dependency on that identity is what turns a stable reference into a quiet effect. Neither works without the other: an unmemoized filter gives a new array every render and fires the effect every render."],
            `const visible = React.useMemo(() => {
  stats.derive();
  return items.filter((i) => i.startsWith(query));
}, [stats, items, query]);
React.useEffect(() => {
  stats.saw(visible);
}, [stats, visible]);`),
        ],
        debrief: D([
          "The two halves are usually taught apart and they are the same fact. `useMemo` does not make anything faster on its own here, because filtering three strings is free. What it does is make the reference survive, and the effect below is what cashes that in.",
          "Take the memo away and every render produces an equal-but-new array, `Object.is` says changed, and the effect fires on renders that changed nothing.",
          "Which is why the memo's deps matter more than they look. They are all props, so they hold still across a parent re-render that did not touch them.",
          "Derive an object in the body first, `const filters = { query }`, put that in the deps, and the memo misses every time. The machinery is all still there and it buys nothing.",
          "The version below keeps the memo but keys the effect to the memo's inputs instead of the list it produced. It passes the whole suite. It is still the weaker shape: the same inputs are now listed twice, and the effect reads `visible` without listing it, so the day the filter gains a third input, the effect will not hear about it.",
        ], FEED_HARNESS + `

function Feed({ stats, items, query }) {
  const visible = React.useMemo(() => {
    stats.derive();
    return items.filter((i) => i.startsWith(query));
  }, [stats, items, query]);
  React.useEffect(() => {
    stats.saw(visible);
  }, [stats, items, query]); // the memo's inputs again, one layer down
  return <p>{visible.join('|')}</p>;
}`),
      },
    ],
  },
];
