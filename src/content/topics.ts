/**
 * The canonical topic registry behind `/topics`.
 *
 * A concept's `meta.tags` and `orientation.terms` are the same idea named
 * twice by two different authors on two different days — a tag reads
 * "closures", a term defines "closure" — and neither one is stable identity.
 * Every entry here is: a slug `id` that never changes even if the label's
 * wording does, a `label` that is what a learner actually reads, and
 * `aliases` for every other authored spelling that means the same thing.
 * Lookup normalizes case and whitespace and matches against `id` itself plus
 * every alias, so an entry only lists the spellings that differ from its id.
 *
 * `resolveTopic` is how content earns its way in: a tag or term that matches
 * nothing here is a content bug, not a new topic — see the structure test in
 * meta.test.ts. A genuinely new idea gets a new entry; a new way of writing
 * an existing one gets a new alias on the existing entry.
 */
export interface Topic {
  id: string;
  label: string;
  aliases: string[];
}

export const TOPICS: Topic[] = [
  { id: "accumulator", label: "Accumulator", aliases: [] },
  { id: "any", label: "Any", aliases: [] },
  { id: "arrays", label: "Arrays", aliases: [] },
  { id: "arrow-function", label: "Arrow function", aliases: ["arrow function"] },
  { id: "assert-never", label: "assertNever", aliases: ["assertnever"] },
  { id: "async", label: "Async", aliases: [] },
  { id: "batching", label: "Batching", aliases: [] },
  { id: "bind", label: "Bind", aliases: [] },
  { id: "binding", label: "Bindings", aliases: ["bindings"] },
  { id: "boundary", label: "Boundary", aliases: [] },
  { id: "cached", label: "Cached", aliases: [] },
  { id: "caching", label: "Caching", aliases: [] },
  { id: "call-site", label: "Call sites", aliases: ["call-sites"] },
  { id: "callback", label: "Callback", aliases: [] },
  { id: "capture", label: "Capture", aliases: [] },
  { id: "chaining", label: "Chaining", aliases: [] },
  { id: "checkpoint", label: "Checkpoint", aliases: [] },
  { id: "cleanup", label: "Cleanup", aliases: [] },
  { id: "closure", label: "Closures", aliases: ["closures"] },
  { id: "coercion", label: "Coercion", aliases: [] },
  { id: "commit", label: "Commit", aliases: [] },
  { id: "computed", label: "Computed", aliases: [] },
  {
    id: "control-flow-analysis",
    label: "Control-flow analysis",
    aliases: ["control-flow analysis"],
  },
  { id: "deep-vs-shallow", label: "Deep vs shallow", aliases: ["deep vs shallow"] },
  { id: "dep-slot", label: "Dep slot", aliases: ["dep slot"] },
  { id: "dependencies", label: "Dependencies", aliases: [] },
  { id: "dependency-array", label: "Dependency array", aliases: ["dependency array"] },
  { id: "derived-state", label: "Derived state", aliases: ["derived state"] },
  { id: "derived-value", label: "Derived value", aliases: ["derived value"] },
  { id: "destructuring", label: "Destructuring", aliases: [] },
  { id: "dirty-flag", label: "Dirty flag", aliases: ["dirty flag"] },
  { id: "discriminant", label: "Discriminant", aliases: [] },
  { id: "eager-vs-lazy", label: "Eager vs lazy", aliases: ["eager vs lazy"] },
  { id: "effect", label: "Effect", aliases: [] },
  { id: "equality", label: "Equality", aliases: [] },
  { id: "erasure", label: "Erasure", aliases: ["type erasure"] },
  { id: "event-loop", label: "Event loop", aliases: ["event loop"] },
  {
    id: "excess-property-check",
    label: "Excess-property check",
    aliases: ["excess-property check"],
  },
  { id: "exhaustiveness", label: "Exhaustiveness", aliases: [] },
  { id: "factory-function", label: "Factory function", aliases: ["factory function"] },
  { id: "flush", label: "Flush", aliases: [] },
  {
    id: "function-scope-vs-block-scope",
    label: "Function scope vs block scope",
    aliases: ["function scope vs block scope"],
  },
  {
    id: "functional-updater",
    label: "Functional updater",
    aliases: ["functional updater"],
  },
  { id: "hoisting", label: "Hoisting", aliases: [] },
  { id: "immediate", label: "Immediate", aliases: [] },
  { id: "interleaving", label: "Interleaving", aliases: [] },
  { id: "iteration", label: "Iteration", aliases: [] },
  { id: "lazy", label: "Lazy", aliases: [] },
  { id: "literal-type", label: "Literal type", aliases: ["literal type"] },
  { id: "macrotask", label: "Macrotask", aliases: [] },
  { id: "memoization", label: "Memoization", aliases: [] },
  { id: "method-extraction", label: "Method extraction", aliases: ["method extraction"] },
  { id: "microtask", label: "Microtask", aliases: [] },
  { id: "mixed-retrieval", label: "Mixed retrieval", aliases: ["mixed retrieval"] },
  { id: "modeling", label: "Modeling", aliases: [] },
  { id: "mount-unmount", label: "Mount / unmount", aliases: ["mount / unmount"] },
  { id: "mutable-box", label: "Mutable box", aliases: ["mutable box"] },
  { id: "nan", label: "NaN", aliases: [] },
  { id: "narrowing", label: "Narrowing", aliases: [] },
  { id: "nested-tracking", label: "Nested tracking", aliases: ["nested tracking"] },
  { id: "never", label: "Never", aliases: [] },
  { id: "next-tick", label: "nextTick", aliases: ["nexttick"] },
  { id: "object-is", label: "Object.is", aliases: ["object.is"] },
  { id: "object-reference", label: "Object reference", aliases: ["object reference"] },
  { id: "promises", label: "Promises", aliases: [] },
  { id: "property-get", label: "Property get", aliases: ["property get"] },
  { id: "proxy", label: "Proxy", aliases: [] },
  { id: "queue-batching", label: "Queue / batching", aliases: ["queue / batching"] },
  { id: "queue-walk", label: "Queue walk", aliases: ["queue walk"] },
  { id: "re-render", label: "Re-render", aliases: [] },
  { id: "react", label: "React", aliases: [] },
  { id: "reactive", label: "Reactive", aliases: [] },
  { id: "reactivity", label: "Reactivity", aliases: [] },
  { id: "reduce", label: "Reduce", aliases: [] },
  { id: "ref", label: "Ref", aliases: [] },
  {
    id: "referential-identity",
    label: "Referential identity",
    aliases: ["referential identity"],
  },
  { id: "render", label: "Render", aliases: [] },
  { id: "scheduler", label: "Scheduler", aliases: [] },
  { id: "scope", label: "Scope", aliases: [] },
  {
    id: "section-checkpoint",
    label: "Section checkpoint",
    aliases: ["section checkpoint"],
  },
  { id: "settled", label: "Settled", aliases: [] },
  { id: "shadowing", label: "Shadowing", aliases: [] },
  { id: "shallow", label: "Shallow", aliases: [] },
  { id: "shallow-ref", label: "shallowRef", aliases: ["shallowref"] },
  { id: "shape", label: "Shapes", aliases: ["shapes"] },
  { id: "silent-write", label: "Silent write", aliases: ["silent write"] },
  { id: "snapshot", label: "Snapshot", aliases: [] },
  { id: "source", label: "Source", aliases: [] },
  { id: "stale-closure", label: "Stale closure", aliases: ["stale closure"] },
  { id: "strict", label: "Strict", aliases: [] },
  { id: "strict-mode", label: "Strict mode", aliases: ["strict mode"] },
  {
    id: "structural-vs-nominal-typing",
    label: "Structural vs nominal typing",
    aliases: ["structural vs nominal typing"],
  },
  { id: "structural-typing", label: "Structural typing", aliases: [] },
  { id: "subscription", label: "Subscription", aliases: [] },
  { id: "tdz", label: "Temporal dead zone (TDZ)", aliases: ["temporal dead zone (tdz)"] },
  { id: "template-unwrap", label: "Template unwrap", aliases: ["template unwrap"] },
  { id: "the-checker", label: "The checker", aliases: ["the checker"] },
  { id: "this", label: "This", aliases: [] },
  { id: "to-refs", label: "toRefs", aliases: ["torefs"] },
  { id: "tracking", label: "Tracking", aliases: [] },
  { id: "truthiness", label: "Truthiness", aliases: [] },
  { id: "truthy-falsy", label: "Truthy / falsy", aliases: ["truthy / falsy"] },
  { id: "type-guard", label: "Type guards", aliases: ["type guard", "type-guards"] },
  { id: "type-predicate", label: "Type predicate", aliases: ["type predicate"] },
  { id: "typescript", label: "TypeScript", aliases: [] },
  { id: "union-type", label: "Union type", aliases: ["union type"] },
  { id: "unions", label: "Unions", aliases: [] },
  { id: "unknown", label: "Unknown", aliases: [] },
  { id: "unmount", label: "Unmount", aliases: [] },
  { id: "unwrapping", label: "Unwrapping", aliases: [] },
  { id: "updater-function", label: "Updater function", aliases: ["updater function"] },
  { id: "use-effect", label: "useEffect", aliases: ["useeffect"] },
  { id: "use-memo", label: "useMemo", aliases: ["usememo"] },
  { id: "use-ref", label: "useRef", aliases: ["useref"] },
  { id: "use-state", label: "useState", aliases: ["usestate"] },
  { id: "validation", label: "Validation", aliases: [] },
  { id: "variant", label: "Variant", aliases: [] },
  { id: "vue", label: "Vue", aliases: [] },
  { id: "watch", label: "Watch", aliases: [] },
  { id: "watch-effect", label: "watchEffect", aliases: ["watcheffect"] },
  { id: "watcher", label: "Watcher", aliases: [] },
];

/** Case- and whitespace-insensitive so "Closures", "closures " and "closures"
 * are the same lookup key. Does not fold hyphens into spaces or back — a tag
 * spelled with a hyphen and a term spelled with a space are different authored
 * strings and each needs its own alias entry. */
const normalize = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, " ");

const BY_ALIAS = new Map<string, Topic>();
for (const t of TOPICS) {
  BY_ALIAS.set(normalize(t.id), t);
  for (const alias of t.aliases) BY_ALIAS.set(normalize(alias), t);
}

/** Resolve an authored tag or orientation term to its canonical topic. undefined
 * means the string isn't registered anywhere — content, not a caller, is wrong. */
export function resolveTopic(raw: string): Topic | undefined {
  return BY_ALIAS.get(normalize(raw));
}
