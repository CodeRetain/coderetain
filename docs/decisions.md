# Decisions

Short notes on choices that weren't obvious, so I don't relitigate them later.

## CodeMirror from npm, not the CDN dance

The prototype loaded CM6 from esm.sh with a jsdelivr fallback and a textarea
fallback under that. With Vite bundling we just `import` it — the CDN chain was
only there because the prototype ran off a bare `file://`. Kept the textarea
fallback for the rare case CM construction throws; dropped the two CDN tiers.

## Kept the prototype's inline styles during the split

Porting ~100 inline style blocks to CSS modules in the same pass as the
decomposition would bury the actual structural change under a reformat. There's
a small `st()` helper that turns the style strings into React style objects.
Extracting the repeated token blocks to CSS modules is a later, separate pass
(see TODO).

## Store: useSyncExternalStore, not zustand

Briefly tried zustand; it's nice but it's a dependency to hold one object and a
handful of actions that already read fine as a small class + `useSyncExternalStore`.
Reverted. If the state graph grows (server sync, optimistic updates) revisit.

## Editor buffer lives outside reactive state

The CM document is pushed to the store on change but held in a plain map, not in
the reactive state object — otherwise every keystroke re-renders the whole app.
This mirrors what the prototype did (it read the CM doc live at run time).

## Dropped noUncheckedIndexedAccess

Left `strict` on but turned this one off. The content arrays (variants, results)
are indexed all over and the flag just sprinkled non-null assertions everywhere
without catching a real bug. Not worth it for a ported prototype.

## Interactive lesson blocks stay honest per track

The sandbox is bare JS, so `reveal` and `run` blocks appear only where the
snippet truly executes there *and* is the real mechanism — closure capture,
`Object.is`, microtask timing, `typeof` quirks, runtime validators, proxy
gets. Framework-API behavior (hooks, Vue reactivity, checker verdicts) ships
as annotated `code` blocks instead, with every annotation verified at author
time against the real thing: react-dom in jsdom, the vue package, `tsc`.
The selftest enforces the executable half (reveal outputs and run blocks run
in the worker source); the annotated half is a review-time discipline.
