// TypeScript starter track. Every concept here runs on the real 'typescript'
// runtime: submissions are type-checked by the actual compiler (strict) before
// the emitted JS executes, and items can assert on diagnostics and inferred
// types (see src/sandbox/ts/). Two items are graded by a diagnostic alone —
// the win is the compiler's refusal, so they carry no runtime tests. Lesson
// bodies and the concept examples stay plain JS: they run in worker-js, where
// the runtime consequence of each TS concept is the thing being shown. Same
// calibration rules as tracks/js.ts.
import type { Concept } from '../../types';
import { H, L, P, T } from '../parse';

export const TS_CONCEPTS: Concept[] = [
  // ── 19 · Narrowing ────────────────────────────────────────────
  {
    id: 't-narrow', num: '19', track: 'ts', title: 'Narrowing is runtime code',
    short: 'The guards the checker trusts — typeof, Array.isArray, equality — and the traps inside typeof.',
    meta: {
      prerequisites: [],
      objectives: [
        'Write the runtime guards the checker trusts',
        "Name the typeof traps: null and arrays both answer 'object'",
        'Narrow a union down to each branch, guard by guard',
      ],
      difficulty: 'foundational',
      runtime: 'typescript',
      tags: ['typescript', 'narrowing', 'type-guards', 'strict'],
    },
    lessonTitle: 'The guards the checker trusts',
    lessonBody: L([
      { model: "Narrowing is the checker believing your runtime checks. The types compile away; the guard is the only thing still standing when real data arrives." },
      "TypeScript's narrowing is control-flow analysis over code that actually runs. Write `if (typeof x === 'string')` and the checker narrows `x` from `string | number` to `string` inside the branch — but the thing doing the work at runtime is the `typeof` check itself. The types compile away; the guard stays, and the guard is what keeps the union safe.",
      "The guards have quirks the checker knows by heart, so you must too. Three `typeof`s, three answers — commit to all three before revealing:",
      { code: `console.log('typeof null ->', typeof null);
console.log('typeof []   ->', typeof []);
console.log('typeof NaN  ->', typeof NaN);`,
        expected: ['typeof null -> object', 'typeof []   -> object', 'typeof NaN  -> number'] },
      "`typeof null` is `'object'` — a decades-old accident the language keeps — so a `typeof x === 'object'` branch admits `null`, and TS narrows it to `object | null`, not `object`. Arrays answer `'object'` too: `Array.isArray` is the real array guard. And `typeof NaN` is `'number'` — spotting NaN takes `Number.isNaN`, not a type guard.",
      "Every narrowing construct is ordinary runtime code: `typeof` for primitives, `Array.isArray` for arrays, `in` for members, `instanceof` for prototypes, `===` against literals. A custom predicate — `function isUser(x): x is User` — is just a boolean function the checker chooses to believe. If the body lies, the types lie with it.",
      { pitfall: "Guard order is load-bearing", paras: [
        "Rule out `null` first — it impersonates an object. Run `Array.isArray` before any generic object check — arrays pass those too. Then `typeof` for the primitive arms. A wrong order type-checks in your head and takes the wrong branch in production.",
      ] },
      { deepdive: "Where the checker stops believing", paras: [
        "Narrowing is flow analysis along one function's straight-line paths, and it survives only what the checker can follow. Assign to the variable and it re-narrows to what you assigned. Capture a mutable variable in a callback and the guard's narrow is gone — the callback may run long after the check, so the checker refuses to carry a `let`'s guarantee across that boundary.",
        "`const` gets better treatment: nothing can reassign it behind the checker's back, so its narrowing holds even inside closures created after the guard. That is the idiom for a stubborn case — copy into a local `const` first, and the checker trusts for the copy what it cannot for the mutable original.",
      ] },
      "For every union, fix the guard order before writing branches, and remember what the reveal showed: the two liars in `typeof`'s answers are exactly where unions go wrong.",
    ]),
    example: `console.log('typeof null ->', typeof null);
console.log('typeof [] ->', typeof [], '| Array.isArray([]) ->', Array.isArray([]));
console.log('typeof NaN ->', typeof NaN);

function head(x) {
  if (typeof x === 'string') return x[0]; // narrowed: string ops are safe here
  if (Array.isArray(x)) return x[0];      // narrowed: array ops are safe here
  return null;
}
console.log('head("abc") ->', head('abc'));
console.log('head([7, 8]) ->', head([7, 8]));
console.log('head(42) ->', head(42));`,
    intro: {
      key: 't-narrow.intro', version: 2, kind: 'write', kindLabel: 'implement', title: 'Implement formatValue, guard by guard', fileLabel: 'format-value.ts',
      ts: {
        checks: [
          { kind: 'no-errors' },
          { kind: 'inferred-type', decl: 'formatValue', expected: '(x: string | number | unknown[] | null) => string' },
        ],
      },
      paras: P([
        "This is real TypeScript, graded by the real compiler under `strict`: your code must type-check before any test runs, and the checker must end up *inferring* `string` as the return type — no annotation, just guards good enough that every arm returns a string.",
        "The contract: strings come back as `'text: ' + x`, numbers as `'number: ' + x` (`NaN` included — it is a number), arrays as `'list of ' + x.length`, `null` as `'empty'`. Anything else throws a `TypeError`.",
        "Guard order is the concept: one of these values lies about its `typeof`, and the checker knows the lie — narrow in the wrong order and the diagnostic names the exact line.",
      ]),
      stub: `function formatValue(x: string | number | unknown[] | null) {
  // string -> 'text: ' + x
  // number -> 'number: ' + x   (NaN counts: typeof NaN is 'number')
  // array  -> 'list of ' + x.length
  // null   -> 'empty'
  // anything else -> throw new TypeError('unsupported value')
}`,
      solution: `function formatValue(x: string | number | unknown[] | null) {
  if (x === null) return 'empty'; // before any typeof: typeof null is 'object'
  if (typeof x === 'string') return 'text: ' + x;
  if (typeof x === 'number') return 'number: ' + x;
  if (Array.isArray(x)) return 'list of ' + x.length;
  throw new TypeError('unsupported value');
}`,
      tests: [
        T('formats strings', "assertEqual(formatValue('hi'), 'text: hi');"),
        T('formats numbers', "assertEqual(formatValue(3), 'number: 3'); assertEqual(formatValue(0), 'number: 0');"),
        T('formats arrays by length', "assertEqual(formatValue([1, 2, 3]), 'list of 3'); assertEqual(formatValue([]), 'list of 0');"),
        T("null is 'empty', never an object", "assertEqual(formatValue(null), 'empty');"),
        T('NaN is still a number at runtime', "assertEqual(formatValue(NaN), 'number: NaN');"),
        T('anything else throws TypeError', "let threw = false; try { formatValue({}); } catch (e) { threw = e instanceof TypeError; } assertEqual(threw, true, 'plain object'); threw = false; try { formatValue(undefined); } catch (e) { threw = e instanceof TypeError; } assertEqual(threw, true, 'undefined');"),
      ],
      hints: [
        H('Nudge', ["What does `typeof null` answer? And what does `typeof []` answer? Now decide which checks must run before any generic branch — the checker is applying the same rules to your guards."]),
        H('Approach', ["Check `x === null` first — it is the value that fakes being an object, and until it is ruled out the checker narrows `typeof x === 'object'` to `object | null`. `typeof` handles the `string` and `number` arms (NaN passes the number guard for free). Arrays need `Array.isArray`; `typeof` will never say `'array'`. End with the throw — after four guards the union is empty, so nothing is left to return."]),
        H('Solution', ["The order is the answer: `null` first, primitives by `typeof`, arrays by `Array.isArray`, throw for the rest. Every arm returns a string, so the checker infers `=> string` with no annotation — that inference is one of the graded checks."],
          `function formatValue(x: string | number | unknown[] | null) {
  if (x === null) return 'empty'; // before any typeof: typeof null is 'object'
  if (typeof x === 'string') return 'text: ' + x;
  if (typeof x === 'number') return 'number: ' + x;
  if (Array.isArray(x)) return 'list of ' + x.length;
  throw new TypeError('unsupported value');
}`),
      ],
    },
    variants: [
      {
        key: 't-narrow.v1', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: typeof tells its lies', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Booleans and numbers print bare: `console.log('x', true)` prints `x true`.",
          "This is TypeScript, compiled for real under `strict` before it runs. It compiles clean — note the `selfEqual` detour: the checker refuses a literal `NaN === NaN` outright (error TS2845, 'this condition will always return false'), so the code has to ask the question through a function to even get it past the compiler.",
        ]),
        code: `console.log('typeof "hi" ->', typeof 'hi');
console.log('typeof null ->', typeof null);
console.log('typeof [] ->', typeof []);
console.log('Array.isArray([]) ->', Array.isArray([]));
console.log('typeof NaN ->', typeof NaN);

const selfEqual = (v: number) => v === v;
console.log('NaN === NaN ->', selfEqual(NaN));

const x = 'maybe';
if (typeof x === 'string') {
  console.log('narrowed, safe to read length:', x.length);
}`,
        expected: [
          'typeof "hi" -> string',
          'typeof null -> object',
          'typeof [] -> object',
          'Array.isArray([]) -> true',
          'typeof NaN -> number',
          'NaN === NaN -> false',
          'narrowed, safe to read length: 5',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Three of these lines are the historical accidents the lesson listed. Which built-in check answers 'is this an array?' truthfully? And what does `v === v` evaluate to when `v` is `NaN`?"]),
          H('Approach', ["`typeof` answers `'object'` for both `null` and `[]` — only `Array.isArray` separates them. `NaN` is a `'number'`, and it is the one value that fails `===` against itself — `selfEqual(NaN)` runs `NaN === NaN` at runtime and gets `false`. The final guard narrows `x` to a string, so `.length` is a safe read."]),
          H('Solution', ["`null` and `[]` both claim `'object'`; `Array.isArray` tells the truth; `NaN` is a number that never equals itself, which `selfEqual` proves at runtime after the compiler refused to let the comparison be written inline. The guarded read prints `'maybe'.length` — 5."],
            `typeof "hi" -> string
typeof null -> object
typeof [] -> object
Array.isArray([]) -> true
typeof NaN -> number
NaN === NaN -> false
narrowed, safe to read length: 5`),
        ],
      },
      {
        key: 't-narrow.v2', version: 2, kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the error the checker was right about', fileLabel: 'label-of.ts',
        ts: { checks: [{ kind: 'no-errors' }] },
        paras: P([
          "`labelOf` tags a value for a log line: objects as `object(keys)`, `null` as `none`, primitives as `type(value)`. As written it does not even compile: under `strict`, `typeof value === 'object'` narrows `value: unknown` to `object | null`, and the checker refuses to hand a maybe-`null` to `Object.keys`.",
          "Run the tests and read the diagnostic — it names the line and ends with `Type 'null' is not assignable to type 'object'`. Reorder the guards so the error disappears; change nothing else. The unreachable `null` check below and the runtime crash the checker is predicting are the same bug.",
        ]),
        stub: `function labelOf(value: unknown) {
  if (typeof value === 'object') {
    return 'object(' + Object.keys(value).join(',') + ')';
  }
  if (value === null) return 'none'; // unreachable: null never gets this far
  return typeof value + '(' + String(value) + ')';
}`,
        solution: `function labelOf(value: unknown) {
  if (value === null) return 'none'; // null first: typeof null is 'object'
  if (typeof value === 'object') {
    return 'object(' + Object.keys(value).join(',') + ')';
  }
  return typeof value + '(' + String(value) + ')';
}`,
        tests: [
          T('labels objects by their keys', "assertEqual(labelOf({ a: 1, b: 2 }), 'object(a,b)');"),
          T('labels numbers and strings', "assertEqual(labelOf(7), 'number(7)'); assertEqual(labelOf('x'), 'string(x)');"),
          T('null gets its own label — the typeof trap', "assertEqual(labelOf(null), 'none');"),
          T('labels booleans', "assertEqual(labelOf(true), 'boolean(true)');"),
        ],
        hints: [
          H('Nudge', ["The compiler is pointing at `Object.keys(value)`. What has `value` been narrowed to inside a branch guarded by `typeof value === 'object'` — and why is `null` part of it?"]),
          H('Approach', ["`typeof null` is `'object'`, so the checker narrows the first branch to `object | null` and refuses the `Object.keys` call — the same reasoning that makes `Object.keys(null)` throw at runtime. Rule `null` out first and the branch narrows to `object` alone; the diagnostic disappears and the tests can finally run."]),
          H('Solution', ["Move the `null` check above the object branch. Same three branches, one order that works: the impersonator gets ruled out before the branch it impersonates, the checker narrows the object branch to plain `object`, and compile + runtime agree again."],
            `function labelOf(value: unknown) {
  if (value === null) return 'none'; // null first: typeof null is 'object'
  if (typeof value === 'object') {
    return 'object(' + Object.keys(value).join(',') + ')';
  }
  return typeof value + '(' + String(value) + ')';
}`),
        ],
      },
      {
        key: 't-narrow.v3', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: guards beyond typeof', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Booleans and strings print bare.",
          "`typeof` is not the only guard the checker trusts — `instanceof`, `in`, and a `typeof` check against `'function'` all narrow too. This is compiled TypeScript: line 2 needs its `as unknown` cast because the checker refuses an `instanceof` whose left side could never be an object — the cast is the price of even asking. Inside `describe`, `x.id` is still `unknown` after the `in` guard, hence the `String(...)`.",
        ]),
        code: `console.log('err instanceof Error ->', new Error('bad') instanceof Error);
console.log('str instanceof Error ->', ('bad' as unknown) instanceof Error);
console.log('id in obj ->', 'id' in { id: 1, name: 'a' });
console.log('id in obj2 ->', 'id' in { name: 'a' });
console.log('typeof fn ->', typeof function () {});
console.log('typeof obj.run ->', typeof { run: function () {} }.run);

function describe(x: unknown) {
  if (x instanceof Error) return 'error: ' + x.message;
  if (typeof x === 'function') return 'function';
  if (x !== null && typeof x === 'object' && 'id' in x) return 'has id: ' + String(x.id);
  return 'plain value';
}
console.log(describe(new TypeError('nope')));
console.log(describe(function named() {}));
console.log(describe({ id: 7 }));
console.log(describe({ name: 'no id' }));
console.log(describe(42));`,
        expected: [
          'err instanceof Error -> true',
          'str instanceof Error -> false',
          'id in obj -> true',
          'id in obj2 -> false',
          'typeof fn -> function',
          'typeof obj.run -> function',
          'error: nope',
          'function',
          'has id: 7',
          'plain value',
          'plain value',
        ],
        tests: [],
        hints: [
          H('Nudge', ["`instanceof` and `in` are guards too, not just `typeof`. Walk `describe` top to bottom for each call — which guard fires first? The types compile away, so the cast on line 2 changes nothing at runtime."]),
          H('Approach', ["`instanceof Error` catches real errors, not strings that merely look like one — the cast erases at compile time, and what it leaves behind is an ordinary `instanceof` whose primitive left side simply answers `false` at runtime. `'id' in x` needs `x` to be an object with that member, own or inherited. `typeof x === 'function'` narrows callables before anything else gets a chance to read them as objects."]),
          H('Solution', ["`TypeError` is an `Error`, so the first branch wins. A named function hits the function branch before the `id in x` check ever runs. `{ id: 7 }` has the member — `String(7)` prints `7`; `{ name: 'no id' }` and `42` fall through every guard to the default."],
            `err instanceof Error -> true
str instanceof Error -> false
id in obj -> true
id in obj2 -> false
typeof fn -> function
typeof obj.run -> function
error: nope
function
has id: 7
plain value
plain value`),
        ],
      },
    ],
  },
  // ── 20 · Discriminated unions ─────────────────────────────────
  {
    id: 't-union', num: '20', track: 'ts', title: 'Discriminated unions',
    short: 'A shared literal kind field, switched on before any variant field is touched.',
    meta: {
      prerequisites: ['t-narrow'],
      objectives: [
        'Switch on the shared kind field before touching variant fields',
        'Explain why sniffing a payload field breaks where the discriminant does not',
        'Model either/or data as a discriminated union',
      ],
      difficulty: 'intermediate',
      runtime: 'typescript',
      tags: ['typescript', 'unions', 'modeling'],
    },
    lessonTitle: 'One field decides the shape',
    lessonBody: L([
      { model: "One shared literal field names the variant you hold. Read it first; every other field's existence follows from it." },
      "A discriminated union gives every variant one shared literal field: `{ kind: 'circle'; radius: number } | { kind: 'square'; size: number }`. That `kind` is the only member you may touch before narrowing — it exists on every variant, and its value tells you which one you are holding.",
      "Switch on the discriminant and the checker narrows each `case` to a single variant. The narrowing mirrors runtime exactly, because each object really does carry only its own variant's fields:",
      { code: `switch (shape.kind) {
  case 'circle': return Math.PI * shape.radius ** 2; // radius exists here
  case 'square': return shape.radius;
  // ⛔ Property 'radius' does not exist on type '{ kind: "square"; size: number }'
}` },
      "Skip the switch and read `.radius` on whatever arrived, and TS errors — but plain JS does something worse. Decide both lines before revealing:",
      { code: `const shape = { kind: 'square', size: 4 };
console.log('shape.radius ->', shape.radius);
console.log('the total    ->', Math.PI * shape.radius * shape.radius);`,
        expected: ['shape.radius -> undefined', 'the total    -> NaN'] },
      "No throw at the read — just `undefined` sliding into the arithmetic and surfacing later as `NaN` in a total nobody can trace back. That is the leak the discriminant check exists to plug, and it survives compilation because the check is ordinary runtime code.",
      { pitfall: "Presence is not identity", paras: [
        "`if (shape.radius)` sniffs a payload field instead of reading `kind` — it mistakes presence for identity, it is fooled by stray extra properties, and it fails outright on a legitimate `radius: 0`, which is falsy. The discriminant is the identity; branch on it and let the fields follow.",
      ] },
      { deepdive: "Why your handmade variant won't narrow", paras: [
        "Build a variant first and annotate later — `const made = { kind: 'square', size: 4 }` and then `const s: Shape = made` — and the assignment fails: `made.kind` inferred as `string`, not `'square'`, because mutable properties widen to keep reassignment legal, and a `string` cannot prove which variant this is. The same literal written directly into an annotated position works fine; contextual typing keeps it narrow.",
        "For the build-first path, `as const` is the tool: it freezes every property to its literal type and the object slots into the union like a factory-made variant. That is most of what `as const` is for — manufacturing values whose types are as specific as their contents.",
      ] },
    ]),
    example: `const shapes = [
  { kind: 'circle', radius: 2 },
  { kind: 'square', size: 3 },
];
console.log('pre-narrowing read:', shapes[1].radius);
console.log('...and in math:', shapes[1].radius * 2);

for (const s of shapes) {
  switch (s.kind) {
    case 'circle': console.log('circle area:', Math.PI * s.radius * s.radius); break;
    case 'square': console.log('square area:', s.size * s.size); break;
  }
}`,
    intro: {
      key: 't-union.intro', version: 2, kind: 'fix', kindLabel: 'fix the bug', title: "Fix area's silent NaN", fileLabel: 'area.ts',
      ts: {
        checks: [
          { kind: 'no-errors' },
          { kind: 'inferred-type', decl: 'area', expected: '(shape: Shape) => number' },
        ],
      },
      paras: P([
        "`area` was written when every shape was a circle; squares and rects got added since. This is real TypeScript now, so the pre-narrowing read does not even compile — run it and the diagnostic names the exact property and the exact variant that lacks it.",
        "Fix it by switching on `shape.kind`: circles are `PI * radius * radius`, squares `size * size`, rects `width * height`. The tests include a square carrying a stale `radius` property — presence must not decide, `kind` must.",
        "One of the graded checks is the *inferred* return type: with a case per variant the checker knows the switch is exhaustive and infers `=> number`, no annotation and no `undefined` in it. Leave a variant out and that inference changes.",
      ]),
      stub: `type Shape =
  | { kind: 'circle'; radius: number }
  | { kind: 'square'; size: number }
  | { kind: 'rect'; width: number; height: number };

function area(shape: Shape) {
  // Worked when every shape was { kind: 'circle', radius }.
  // Since then: { kind: 'square', size } and { kind: 'rect', width, height }.
  const r = shape.radius;
  if (shape.kind === 'square') {
    return r * r; // the "radius" of a square is undefined
  }
  return Math.PI * r * r;
}`,
      solution: `type Shape =
  | { kind: 'circle'; radius: number }
  | { kind: 'square'; size: number }
  | { kind: 'rect'; width: number; height: number };

function area(shape: Shape) {
  switch (shape.kind) {
    case 'circle': return Math.PI * shape.radius * shape.radius;
    case 'square': return shape.size * shape.size;
    case 'rect': return shape.width * shape.height;
  }
}`,
      tests: [
        T('circles still work', "assertEqual(area({ kind: 'circle', radius: 2 }), Math.PI * 4);"),
        T('squares use size, not radius', "assertEqual(area({ kind: 'square', size: 3 }), 9);"),
        T('rects use width and height', "assertEqual(area({ kind: 'rect', width: 2, height: 5 }), 10);"),
        T('no NaN ever leaks out', "assertEqual(Number.isNaN(area({ kind: 'square', size: 2 })), false, 'NaN leaked');"),
        T('kind decides, not property presence', "assertEqual(area({ kind: 'square', size: 3, radius: 10 }), 9, 'stale radius must be ignored');"),
      ],
      hints: [
        H('Nudge', ["The diagnostic points at `shape.radius` and names the variant that has no such property. Which member is the only one every variant carries?"]),
        H('Approach', ["Touch nothing but `shape.kind` until you are inside a branch. A `switch` with one `case` per kind gives each branch license to read that variant's fields — that is what narrowing means, and the checker follows the same control flow you do."]),
        H('Solution', ["Each case reads only its own variant's fields, so a stale `radius` on a square is dead weight instead of a wrong answer. With every variant covered the checker also knows nothing falls out the bottom, which is why the inferred return type is `number` rather than `number | undefined`."],
          `function area(shape: Shape) {
  switch (shape.kind) {
    case 'circle': return Math.PI * shape.radius * shape.radius;
    case 'square': return shape.size * shape.size;
    case 'rect': return shape.width * shape.height;
  }
}`),
      ],
    },
    variants: [
      {
        key: 't-union.v1', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: fields off the wrong variant', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "This is compiled TypeScript. The events come off an untyped bus — `any[]` — which is the only reason the two reads on `click` compile at all; typed as `UiEvent` the checker would reject both by name. In `label`'s `default` the union is exhausted, so `event` is `never` there and the cast is what lets it be printed.",
          "Remember what reading a missing property does — and what it does not do.",
        ]),
        code: `type UiEvent =
  | { kind: 'click'; x: number; y: number }
  | { kind: 'key'; key: string };

const bus: any[] = [
  { kind: 'click', x: 8, y: 6 },
  { kind: 'key', key: 'Esc' },
  { kind: 'scroll', delta: 3 },
  { kind: 'key', key: 'Tab', x: 99 },
];

const click = bus[0];
console.log('field off the wrong variant:', click.key);
console.log('and fed into math:', click.x + click.deltaY);

function label(event: UiEvent) {
  switch (event.kind) {
    case 'click': return 'click@' + event.x + ',' + event.y;
    case 'key': return 'key:' + event.key;
    default: return 'unhandled:' + (event as UiEvent).kind;
  }
}
console.log(label(click));
console.log(label(bus[1]));
console.log(label(bus[2]));
console.log(label(bus[3]));`,
        expected: [
          'field off the wrong variant: undefined',
          'and fed into math: NaN',
          'click@8,6',
          'key:Esc',
          'unhandled:scroll',
          'key:Tab',
        ],
        tests: [],
        hints: [
          H('Nudge', ["`bus[0]` has no `key` and no `deltaY`. What does each read return, and what does that value become inside `8 + ...`?"]),
          H('Approach', ["Missing property reads answer `undefined` — no throw. `8 + undefined` is `NaN`. The `any` on the bus buys nothing at runtime: it only stops the checker from objecting. The switch routes each event by `kind` alone: `scroll` hits the default, and the extra `x` on the last key event changes nothing."]),
          H('Solution', ["Two silent leaks (`undefined`, then `NaN`), then the switch behaves: `kind` picks the branch, unknown kinds fall to the default, extra fields are ignored."],
            `field off the wrong variant: undefined
and fed into math: NaN
click@8,6
key:Esc
unhandled:scroll
key:Tab`),
        ],
      },
      {
        key: 't-union.v2', version: 2, kind: 'write', kindLabel: 'implement', title: 'Write: a reducer over action.kind', fileLabel: 'reducer.ts',
        paras: P([
          "Implement `reducer(state, action)` for a counter. The state and action types are already written; the declared return type is what makes the empty body a compile error, so the checker fails you before any test runs.",
          "`add` returns `{ count: state.count + action.amount }`, `set` returns `{ count: action.value }`, `reset` returns `{ count: 0 }`. Any other kind returns the same `state` object, untouched — the reducer convention. Never mutate `state`.",
          "One test sends an action carrying both `amount` and a stray `value` — the discriminant must decide, not the payload. Tests run against the emitted JS, so they can hand you shapes the type says are impossible; that is the point of writing the guard rather than trusting the annotation.",
        ]),
        stub: `type CounterState = { count: number };
type CounterAction =
  | { kind: 'add'; amount: number }
  | { kind: 'set'; value: number }
  | { kind: 'reset' };

function reducer(state: CounterState, action: CounterAction): CounterState {
  // switch on action.kind:
  //   'add'   -> { count: state.count + action.amount }
  //   'set'   -> { count: action.value }
  //   'reset' -> { count: 0 }
  //   anything else -> the same state object, untouched
}`,
        solution: `type CounterState = { count: number };
type CounterAction =
  | { kind: 'add'; amount: number }
  | { kind: 'set'; value: number }
  | { kind: 'reset' };

function reducer(state: CounterState, action: CounterAction): CounterState {
  switch (action.kind) {
    case 'add': return { count: state.count + action.amount };
    case 'set': return { count: action.value };
    case 'reset': return { count: 0 };
    default: return state;
  }
}`,
        tests: [
          T('add increments by amount', "assertDeepEqual(reducer({ count: 2 }, { kind: 'add', amount: 3 }), { count: 5 });"),
          T('set overwrites with value', "assertDeepEqual(reducer({ count: 2 }, { kind: 'set', value: 9 }), { count: 9 });"),
          T('reset returns to zero', "assertDeepEqual(reducer({ count: 7 }, { kind: 'reset' }), { count: 0 });"),
          T('unknown kinds return the same state object', "const s = { count: 4 }; assertEqual(reducer(s, { kind: 'tick' }), s, 'must be the identical object');"),
          T('never mutates the incoming state', "const s = { count: 1 }; reducer(s, { kind: 'add', amount: 5 }); assertEqual(s.count, 1);"),
          T('kind decides, not payload presence', "assertDeepEqual(reducer({ count: 1 }, { kind: 'add', amount: 2, value: 50 }), { count: 3 }, 'stray value field must be ignored');"),
        ],
        hints: [
          H('Nudge', ["Which single field are you allowed to read before knowing the variant? Start the function there."]),
          H('Approach', ["`switch (action.kind)` with one `case` per variant, each returning a fresh `{ count: ... }`. The `default` returns `state` itself — same reference, no copy — so unknown actions cost nothing. The checker considers the switch exhaustive, so `action` is `never` in that branch; returning `state` is still perfectly legal there."]),
          H('Solution', ["Each branch reads only its variant's payload, so the stray `value` on an `add` action never matters. Returning `state` itself from the default (not a copy) is what the identity test checks."],
            `function reducer(state: CounterState, action: CounterAction): CounterState {
  switch (action.kind) {
    case 'add': return { count: state.count + action.amount };
    case 'set': return { count: action.value };
    case 'reset': return { count: 0 };
    default: return state;
  }
}`),
        ],
      },
      {
        key: 't-union.v3', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: a second union, a default that returns undefined', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "The switch below handles every known variant — but its `default` does not throw. Track what an unhandled `kind` actually returns, and what happens when that value gets printed and then concatenated.",
          "This is compiled TypeScript, so the leak is half-visible up front: the checker infers `string | undefined` for `paymentLabel` and then refuses `'total: ' + leaked` outright. The `String(...)` is the price of keeping the demonstration compiling — and it changes nothing about what arrives.",
        ]),
        code: `type PaymentEvent =
  | { kind: 'charge'; amount: number }
  | { kind: 'refund'; amount: number }
  | { kind: 'chargeback'; amount: number };

function paymentLabel(event: PaymentEvent) {
  switch (event.kind) {
    case 'charge': return 'charged $' + event.amount;
    case 'refund': return 'refunded $' + event.amount;
    case 'chargeback': return 'disputed $' + event.amount;
    default: return undefined;
  }
}

const payout = { kind: 'payout', amount: 100 } as unknown as PaymentEvent;
console.log('charge:', paymentLabel({ kind: 'charge', amount: 20 }));
console.log('refund:', paymentLabel({ kind: 'refund', amount: 5 }));
console.log('chargeback:', paymentLabel({ kind: 'chargeback', amount: 15 }));
const leaked = paymentLabel(payout);
console.log('unknown kind:', leaked);
console.log('coerced into a string:', 'total: ' + String(leaked));`,
        expected: [
          'charge: charged $20',
          'refund: refunded $5',
          'chargeback: disputed $15',
          'unknown kind: undefined',
          'coerced into a string: total: undefined',
        ],
        tests: [],
        hints: [
          H('Nudge', ["The `default` branch is not missing — it is right there, returning `undefined` on purpose. What does `console.log` print for that, and what does `String(undefined)` make?"]),
          H('Approach', ["Every known `kind` builds its own string. `'payout'` matches nothing — the double cast is what smuggled it past the checker — so `default` runs and returns `undefined`, no throw, no crash. Logged directly it prints as the word `undefined`; run through `String` it becomes the characters `'undefined'`, silently baked into a sentence."]),
          H('Solution', ["An exhaustive switch with a non-throwing default still leaks — just as `undefined`, not `NaN`. The checker saw it coming (`string | undefined`), the cast waved the bad value through, and the string conversion hides the leak in plain sight instead of surfacing it as a crash."],
            `charge: charged $20
refund: refunded $5
chargeback: disputed $15
unknown kind: undefined
coerced into a string: total: undefined`),
        ],
      },
      {
        key: 't-union.v4', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: sniffing amount instead of switching on kind', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Both variants below carry an `amount` field, so the checker lets either function read it without narrowing — a shared member needs no guard. Only one of them can actually tell a charge from a refund.",
        ]),
        code: `type PaymentEvent =
  | { kind: 'charge'; amount: number }
  | { kind: 'refund'; amount: number };

function sniffKind(event: PaymentEvent) {
  return event.amount ? 'charge' : 'refund'; // wrong: truthiness stands in for kind
}
function trueKind(event: PaymentEvent) {
  return event.kind; // right: the discriminant, not the payload
}

const paidCharge: PaymentEvent = { kind: 'charge', amount: 40 };
const freeCharge: PaymentEvent = { kind: 'charge', amount: 0 };
const bigRefund: PaymentEvent = { kind: 'refund', amount: 25 };

console.log('sniff, paid charge:', sniffKind(paidCharge));
console.log('sniff, free charge (amount 0):', sniffKind(freeCharge));
console.log('sniff, refund with an amount:', sniffKind(bigRefund));
console.log('true kind, free charge:', trueKind(freeCharge));
console.log('true kind, refund:', trueKind(bigRefund));`,
        expected: [
          'sniff, paid charge: charge',
          'sniff, free charge (amount 0): refund',
          'sniff, refund with an amount: charge',
          'true kind, free charge: charge',
          'true kind, refund: refund',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Both `paidCharge` and `bigRefund` have a truthy `amount`. If `sniffKind` only checks whether `amount` is truthy, what can it possibly tell them apart by?"]),
          H('Approach', ["`sniffKind` never reads `kind` — it calls anything with a truthy `amount` a `'charge'` and everything else a `'refund'`. Since both variants carry `amount`, that check tracks the payload's truthiness, not the variant: a real refund with a nonzero `amount` gets called `'charge'`, and a legitimate `amount: 0` charge gets called `'refund'`. `trueKind` reads the discriminant directly and is right every time."]),
          H('Solution', ["Presence — even truthiness — of a shared field says nothing about which variant you are holding when every variant carries it. `0` is a real charge amount but a falsy one, so the sniff misroutes it; a nonzero refund amount looks 'truthy' enough to pass for a charge. Only `kind` decides, and the type system will not catch the difference because both reads are legal."],
            `sniff, paid charge: charge
sniff, free charge (amount 0): refund
sniff, refund with an amount: charge
true kind, free charge: charge
true kind, refund: refund`),
        ],
      },
    ],
  },
  // ── 21 · Exhaustiveness & never ───────────────────────────────
  {
    id: 't-exhaust', num: '21', track: 'ts', title: 'Exhaustiveness & never',
    short: 'The default-throw that turns a forgotten variant into a loud failure instead of undefined.',
    meta: {
      prerequisites: ['t-union'],
      objectives: [
        'Turn a forgotten variant into a loud failure with a default throw',
        'Explain what never means in an exhausted switch',
        'Write assertNever so new variants fail at the switch, not downstream',
      ],
      difficulty: 'intermediate',
      runtime: 'typescript',
      tags: ['typescript', 'exhaustiveness', 'never'],
    },
    lessonTitle: 'Make the missing case loud',
    lessonBody: L([
      { model: "`never` is the type of nothing-left-over. Park `assertNever` in the default and adding a variant becomes a compile error at every switch that needs updating." },
      "`never` is TypeScript's type for values that cannot exist. When a `switch` covers every variant of a union, the value left over in `default` has type `never` — there is nothing it could be. Exhaustiveness checking builds on that:",
      { code: `function assertNever(x: never): never { throw new Error('unhandled: ' + x); }

function label(s: 'paid' | 'due' | 'refunded') {
  switch (s) {
    case 'paid': return 'Paid';
    case 'due': return 'Due';
    default: return assertNever(s);
    // ⛔ Argument of type '"refunded"' is not assignable to parameter of type 'never'
  }
}` },
      "That error is the payoff, and it arrives at change time: add `'refunded'` to the union and every switch that funnels its default into `assertNever` becomes a compile error listing exactly where code is missing. Without it, the new variant silently falls out the bottom of every switch in the codebase.",
      { pitfall: "A fallback default defeats the whole device", paras: [
        "`default: return 'Unknown'` type-checks forever. Add `'refunded'` to the union and the fallback switch compiles clean (verified: zero diagnostics) while the `assertNever` switch errors — the catch-all absorbed the new variant, so the one error that was supposed to list every out-of-date switch never fires, and `'refunded'` ships rendering as `'Unknown'`. Sometimes tolerance is the point — a client that must survive tomorrow's API — but that is a per-switch trade, and once made, the checker can no longer say what the switch is missing.",
      ] },
      "In plain JS the compile error is gone, but the runtime half survives: a `default` that throws. Run both halves of the bargain:",
      { run: `function silent(status) { switch (status) { case 'paid': return 1; } }
console.log('silent switch ->', silent('refunded'));

function loud(status) {
  switch (status) {
    case 'paid': return 1;
    default: throw new Error('unhandled status: ' + status);
  }
}
try { loud('refunded'); } catch (e) { console.log('throwing default ->', e.message); }` },
      "A switch that just ends hands `undefined` onward to fail somewhere far away — or worse, to render. The throwing default converts that silent leak into a loud, named failure at the exact line the model outgrew. End every switch over a closed set with one; adding a variant should break tests, not dashboards.",
      { deepdive: "`never` is doing quiet work everywhere", paras: [
        "`never` is the bottom type: assignable to everything, receiving nothing. Unions silently drop it — `string | never` is just `string` — and that is the algebra exhaustiveness runs on: each `case` subtracts a variant, and the `default` holds whatever the subtraction left. Cover everything and the leftover is the empty union: `never`.",
        "It also steers control flow: a call typed to return `never` — a throw helper, `process.exit` — tells the checker the path does not continue, so code after it is unreachable and narrowing settles accordingly. `assertNever` is both uses at once: a parameter no real value can satisfy, on a path that must not return.",
      ] },
    ]),
    example: `function labelLoose(state) {
  switch (state) {
    case 'idle': return 'Idle';
    case 'busy': return 'Busy';
  }
}
console.log('known:', labelLoose('idle'));
console.log('new variant, silent:', labelLoose('paused'));

function labelStrict(state) {
  switch (state) {
    case 'idle': return 'Idle';
    case 'busy': return 'Busy';
    default: throw new Error('unhandled state: ' + state);
  }
}
try {
  labelStrict('paused');
} catch (e) {
  console.log('new variant, loud:', e.message);
}`,
    intro: {
      key: 't-exhaust.intro', version: 2, kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the silent switch', fileLabel: 'status-label.ts',
      paras: P([
        "`'refunded'` joined the `OrderStatus` union last sprint; nobody told this switch. Under the real compiler that omission is already an error — `Function lacks ending return statement and return type does not include 'undefined'` — because the declared `string` return promises something the missing case cannot deliver.",
        "Two changes, both required: add the `'refunded'` case returning `'Money returned'`, and add a default that throws an `Error` naming the unhandled value. In the default the union is exhausted, so `status` is `never` there — concatenating it into the message is legal and prints whatever really arrived.",
        "A status this function has never heard of must throw, not return `undefined`. The tests hand it one, because the runtime half of the bargain is the half that survives compilation.",
      ]),
      stub: `type OrderStatus = 'pending' | 'paid' | 'shipped' | 'refunded';

function statusLabel(status: OrderStatus): string {
  switch (status) {
    case 'pending': return 'Awaiting payment';
    case 'paid': return 'Payment received';
    case 'shipped': return 'On the way';
  }
  // 'refunded' was added to the model last sprint...
}`,
      solution: `type OrderStatus = 'pending' | 'paid' | 'shipped' | 'refunded';

function statusLabel(status: OrderStatus): string {
  switch (status) {
    case 'pending': return 'Awaiting payment';
    case 'paid': return 'Payment received';
    case 'shipped': return 'On the way';
    case 'refunded': return 'Money returned';
    default: throw new Error('unhandled status: ' + status);
  }
}`,
      tests: [
        T('labels the original statuses', "assertEqual(statusLabel('pending'), 'Awaiting payment'); assertEqual(statusLabel('paid'), 'Payment received'); assertEqual(statusLabel('shipped'), 'On the way');"),
        T('the new variant has a label', "assertEqual(statusLabel('refunded'), 'Money returned');"),
        T('unknown statuses throw instead of returning undefined', "let threw = false; try { statusLabel('archived'); } catch (e) { threw = true; } assertEqual(threw, true, 'must throw, not leak undefined');"),
        T('the error names the offending value', "let msg = ''; try { statusLabel('archived'); } catch (e) { msg = String(e.message || e); } assertEqual(msg.includes('archived'), true, 'got: ' + msg);"),
      ],
      hints: [
        H('Nudge', ["What does this function return for `'refunded'` right now? And for `'banana'`? Same answer — that sameness is the bug, and the compiler is already objecting to half of it."]),
        H('Approach', ["Adding the missing case satisfies the compiler and fixes today; the throwing default fixes next sprint. Both: `case 'refunded'` returns its label, `default` throws `new Error('unhandled status: ' + status)` so the message carries the evidence."]),
        H('Solution', ["The case handles the known world; the default makes the unknown world loud. Note that the compile error and the runtime leak had the same cause — a variant the switch never heard of — and only the default covers the values the type system never sees."],
          `function statusLabel(status: OrderStatus): string {
  switch (status) {
    case 'pending': return 'Awaiting payment';
    case 'paid': return 'Payment received';
    case 'shipped': return 'On the way';
    case 'refunded': return 'Money returned';
    default: throw new Error('unhandled status: ' + status);
  }
}`),
      ],
    },
    variants: [
      {
        key: 't-exhaust.v1', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: the missing default', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "This compiles clean, and that is the interesting part: because the switch covers every member of `Plan`, the checker decides `fee` returns `number` — not `number | undefined`. The `asPlan` cast is how a string from a URL becomes a `Plan` the checker will accept, and it is the only lie in the file.",
          "One call throws — the `catch` decides what that prints.",
        ]),
        code: `type Plan = 'free' | 'pro';

// 'team' shipped last sprint and this file never heard about it; the cast is
// how a plan name off the URL becomes a Plan the checker will accept
const asPlan = (s: string) => s as Plan;

function fee(plan: Plan) {
  switch (plan) {
    case 'free': return 0;
    case 'pro': return 20;
  }
}
console.log('free:', fee('free'));
console.log('pro:', fee('pro'));
console.log('team:', fee(asPlan('team')));
console.log('total:', fee('pro') + fee(asPlan('team')));

function feeStrict(plan: Plan) {
  switch (plan) {
    case 'free': return 0;
    case 'pro': return 20;
    default: throw new Error('unhandled plan: ' + plan);
  }
}
try {
  console.log('strict team:', feeStrict(asPlan('team')));
} catch (e) {
  console.log('caught:', (e as Error).message);
}`,
        expected: [
          'free: 0',
          'pro: 20',
          'team: undefined',
          'total: NaN',
          'caught: unhandled plan: team',
        ],
        hints: [
          H('Nudge', ["What does a `switch` with no matching case and no default return? Then: what is `20 + ` that value? The checker said `number` — it was told to."]),
          H('Approach', ["`fee(asPlan('team'))` falls out the bottom — `undefined`, no error, even though the declared type says `number`. Adding it to a number makes `NaN`. `feeStrict` throws before its `console.log` runs, so only the `catch` line prints."]),
          H('Solution', ["The loose switch leaks `undefined` and then `NaN` — two lines of silent damage the type system had already been talked out of catching. The strict one converts the same gap into one loud message that names the value."],
            `free: 0
pro: 20
team: undefined
total: NaN
caught: unhandled plan: team`),
        ],
        tests: [],
      },
      {
        key: 't-exhaust.v2', version: 2, kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: assertNever, two missing lines', fileLabel: 'toggle.ts',
        paras: P([
          "This is the `assertNever` pattern with its two load-bearing lines removed: a helper whose declared return type is `never`, and a switch whose default routes through it. Both blanks are compile errors as they stand — a function returning `never` may not have a reachable end point, and `toggle` promises a `Switch` it never returns.",
          "Fill blank (1) with the helper's body — throw an `Error` whose message includes the value — and blank (2) with the default branch that hands the leftover to the helper. Leave everything else untouched.",
          "`value: never` is what makes this pattern earn its keep: add a third state to `Switch` and this exact call becomes the compile error that finds every switch needing an update.",
        ]),
        stub: `type Switch = 'on' | 'off';

function assertNever(value: never): never {
  /* (1) make the impossible loud -- an Error whose message includes value */
}

function toggle(state: Switch): Switch {
  switch (state) {
    case 'on': return 'off';
    case 'off': return 'on';
    default: /* (2) route the leftover through assertNever */
  }
}`,
        solution: `type Switch = 'on' | 'off';

function assertNever(value: never): never {
  throw new Error('unexpected value: ' + value);
}

function toggle(state: Switch): Switch {
  switch (state) {
    case 'on': return 'off';
    case 'off': return 'on';
    default: return assertNever(state);
  }
}`,
        tests: [
          T('toggles both ways', "assertEqual(toggle('on'), 'off'); assertEqual(toggle('off'), 'on');"),
          T('anything else throws', "let threw = false; try { toggle('broken'); } catch (e) { threw = true; } assertEqual(threw, true, 'must not return undefined');"),
          T('the error carries the value', "let msg = ''; try { toggle('broken'); } catch (e) { msg = String(e.message || e); } assertEqual(msg.includes('broken'), true, 'got: ' + msg);"),
          T('assertNever itself always throws', "let threw = false; try { assertNever('x'); } catch (e) { threw = true; } assertEqual(threw, true);"),
        ],
        hints: [
          H('Nudge', ["A function that returns is useless here — and the compiler says so in as many words. What is the one statement that guarantees `assertNever` never returns?"]),
          H('Approach', ["Blank (1): `throw new Error('unexpected value: ' + value);` — concatenating the value in makes every future bug report name itself, and it satisfies the `never` return type by never reaching the end. Blank (2): `return assertNever(state);` — the `return` is what satisfies `toggle`'s declared return type; the throw means it never actually returns."]),
          H('Solution', ["Any message wording passes as long as the value is in it; the structure — helper throws, default delegates — is the pattern under test, and both compile errors disappear together."],
            `throw new Error('unexpected value: ' + value);
// ...
default: return assertNever(state);`),
        ],
      },
      {
        key: 't-exhaust.v3', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: a closed set, two ways to handle the gap', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "`Number.isNaN` only returns `true` for the actual value `NaN` — not for anything that later *becomes* `NaN` once you do math with it.",
          "As in the previous predict, `asLight` is the cast that lets an unlisted value in; everything downstream is compiled TypeScript that believes the annotation.",
        ]),
        code: `type Light = 'red' | 'yellow' | 'green';
const asLight = (s: string) => s as Light;

function waitTimeLoose(light: Light) {
  switch (light) {
    case 'red': return 30;
    case 'yellow': return 3;
    case 'green': return 0;
  }
}
function waitTimeStrict(light: Light) {
  switch (light) {
    case 'red': return 30;
    case 'yellow': return 3;
    case 'green': return 0;
    default: throw new Error('unhandled light: ' + light);
  }
}
const lights = ['red', 'green', 'flashing'];
for (const l of lights) {
  console.log(l + ':', waitTimeLoose(asLight(l)));
}
console.log('sum includes the leak:', waitTimeLoose('red') + waitTimeLoose(asLight('flashing')));
console.log('NaN check:', Number.isNaN(waitTimeLoose(asLight('flashing'))));
try {
  waitTimeStrict(asLight('flashing'));
} catch (e) {
  console.log('strict caught:', (e as Error).message);
}`,
        expected: [
          'red: 30',
          'green: 0',
          'flashing: undefined',
          'sum includes the leak: NaN',
          'NaN check: false',
          'strict caught: unhandled light: flashing',
        ],
        tests: [],
        hints: [
          H('Nudge', ["`waitTimeLoose(asLight('flashing'))` itself — before any arithmetic touches it — what value is that, exactly? Is that value `NaN`?"]),
          H('Approach', ["The loop shows the loose switch falling out the bottom for `'flashing'`: `undefined`, no throw. Adding it to a number gives `NaN` — but the bare value returned is `undefined`, not `NaN`, so `Number.isNaN` on it answers `false`. `waitTimeStrict` throws before its own statement finishes, so only the `catch` line for it prints."]),
          H('Solution', ["`undefined` and `NaN` are two different failures, not one: the switch leaks `undefined`, and only the arithmetic downstream turns it into `NaN`. `Number.isNaN` cannot catch the leak at its source — only the throwing default can, and it is the only line here that survives a value the types never admitted existed."],
            `red: 30
green: 0
flashing: undefined
sum includes the leak: NaN
NaN check: false
strict caught: unhandled light: flashing`),
        ],
      },
      {
        key: 't-exhaust.v4', kind: 'fix', kindLabel: 'fix the types', title: 'Make the forgotten variant a compile error', fileLabel: 'ship-label.ts',
        ts: {
          checks: [
            { kind: 'diagnostic', code: 2345, label: "type-check: the forgotten variant is now an error (TS2345)" },
          ],
        },
        paras: P([
          "This challenge is graded by a *diagnostic*, not by a test run: passing means the compiler rejects the file, and rejects it for the right reason. There are no runtime tests — the whole value of the pattern is that the failure happens before anything runs.",
          "`'returned'` was added to `Shipment` and `shipLabel` never got its case. The switch still compiles, because `assertNever` was typed to accept anything, so the default swallows the gap and throws at runtime — in production, on a real shipment.",
          "Change the helper so the gap becomes a compile error instead: the parameter type must be the one type that nothing is assignable to. Do not add the missing case — the point is to see the checker name it for you (`Argument of type '\"returned\"' is not assignable to parameter of type 'never'`).",
        ]),
        stub: `type Shipment = 'label_created' | 'in_transit' | 'delivered' | 'returned';

// typed to accept anything, so the gap below sails through the compiler and
// only shows up as a 500 the first time a shipment comes back
function assertNever(value: any): never {
  throw new Error('unhandled shipment status: ' + value);
}

function shipLabel(status: Shipment): string {
  switch (status) {
    case 'label_created': return 'Label created';
    case 'in_transit': return 'On the way';
    case 'delivered': return 'Delivered';
    default: return assertNever(status);
  }
}`,
        solution: `type Shipment = 'label_created' | 'in_transit' | 'delivered' | 'returned';

function assertNever(value: never): never {
  throw new Error('unhandled shipment status: ' + value);
}

function shipLabel(status: Shipment): string {
  switch (status) {
    case 'label_created': return 'Label created';
    case 'in_transit': return 'On the way';
    case 'delivered': return 'Delivered';
    default: return assertNever(status);
  }
}`,
        tests: [],
        hints: [
          H('Nudge', ["Only one line needs to change. What type has no values at all, so that reaching the default with a real one is a contradiction the checker can see?"]),
          H('Approach', ["`any` accepts everything, which is why the helper hides the gap. `never` accepts nothing, so the call only type-checks when the switch really has exhausted the union. With `'returned'` unhandled, `status` is still `'returned'` in the default and the argument is rejected — error TS2345, naming the variant."]),
          H('Solution', ["`function assertNever(value: never): never` is the whole pattern. The error is the feature: it appears at every switch that needs a new case, at the moment the union grows, instead of at 3am. Adding `case 'returned'` would make the file compile again — which is exactly the workflow this error is designed to start."],
            `function assertNever(value: never): never {
  throw new Error('unhandled shipment status: ' + value);
}`),
        ],
      },
    ],
  },
  // ── 22 · Structural typing ────────────────────────────────────
  {
    id: 't-structural', num: '22', track: 'ts', title: 'Structural, not nominal',
    short: 'Shapes match by members, not names — extra properties welcome, constructor names irrelevant.',
    meta: {
      prerequisites: [],
      objectives: [
        'Explain matching by members, not names',
        'Say why extra properties and inherited members still match',
        'Check a shape at runtime the way the checker does at compile time',
      ],
      difficulty: 'foundational',
      runtime: 'typescript',
      tags: ['typescript', 'structural-typing', 'shapes'],
    },
    lessonTitle: 'Types match by shape',
    lessonBody: L([
      { model: "Compatibility is decided by members, not names — the checker matches shapes at compile time, and the honest runtime mirror is a member check." },
      "TypeScript's types are structural: compatibility is decided by members, not names. If it has `x: number` and `y: number`, it is a `Point` — whether or not it says so, whatever class made it. Two identical interfaces with different names are one type wearing two hats.",
      "Extra members are compatible: `{ x, y, hp, name }` passes anywhere a `Point` is wanted. The famous exception is freshness:",
      { code: `declare function plot(p: Point): void;

plot({ x: 1, y: 2, z: 3 });
// ⛔ Object literal may only specify known properties, and 'z' does not exist in type 'Point'

const v = { x: 1, y: 2, z: 3 };
plot(v); // ✓ same value, via a variable -- sails through` },
      { deepdive: "Why literals get the stricter treatment", paras: [
        "A fresh literal can only be meant for this one parameter, so an unknown member there is almost certainly a typo — `colour` for `color`. A variable might legitimately serve wider types elsewhere, so it keeps the normal extra-members-are-fine rule. The literal check exists to catch typos, not to make the system nominal.",
      ] },
      "At runtime there are no types at all — only properties, own or inherited. The runtime mirror of structural typing is the member check: does this value have the members I need, with the right `typeof`? Two of these three answers surprise people — decide, then reveal:",
      { code: `class Sprite { constructor() { this.x = 1; this.y = 2; } move() {} }
const s = new Sprite();
console.log("'move' in s      ->", 'move' in s);
console.log('own property?    ->', Object.hasOwn(s, 'move'));
console.log('typeof s.move    ->', typeof s.move);`,
        expected: ["'move' in s      -> true", 'own property?    -> false', 'typeof s.move    -> function'] },
      "Members living on the prototype count in full — `in` and `typeof` see them; `Object.hasOwn` deliberately does not. What a value can do is decided by what it has, never by what its constructor is called. At every boundary where data arrives untyped, write down the members you need and the `typeof` each one must answer, check exactly those, and stop. A constructor-name check is a nominal habit that structural code should not have.",
      { pitfall: "Every same-shaped stranger walks right in", paras: [
        "Structural acceptance cuts both ways: a user id and a post id that are both `string` interchange freely, and any `{ x, y }` — a vector, a mouse position — satisfies `Point`. The checker cannot enforce a distinction the members do not express. When identity matters, add a member that expresses it: a `private` field makes a class nominal in practice, and a brand does the same for primitives.",
      ], code: `type UserId = string & { readonly __brand: 'user' };
type PostId = string & { readonly __brand: 'post' };
declare const uid: UserId;
const pid: PostId = uid;
// ⛔ Type 'UserId' is not assignable to type 'PostId'` },
    ]),
    example: `function area(rect) { return rect.width * rect.height; }

const fromApi = { width: 3, height: 4, id: 'r1', cached: true };
console.log('extra members are fine:', area(fromApi));

class Box { constructor() { this.width = 2; this.height = 5; } }
console.log('class instances too:', area(new Box()));
console.log('names never checked, only members:', area({ height: 10, width: 1 }));`,
    intro: {
      key: 't-structural.intro', version: 2, kind: 'write', kindLabel: 'implement', title: 'Implement hasShape from spec', fileLabel: 'has-shape.ts',
      paras: P([
        "Implement `hasShape(obj, spec)` — a runtime structural check, the thing the checker does at compile time written out as code that survives compilation. `spec` maps member names to expected `typeof` strings: `hasShape({ x: 1, y: 2 }, { x: 'number', y: 'number' })` is `true`.",
        "The rules: `obj` must be a non-null object; every member in `spec` must exist on `obj` with a matching `typeof`; extra members on `obj` are fine — that is the structural part. Missing or mis-typed members mean `false`, never a throw.",
        "`obj` is `unknown` on purpose, so the checker will not let you index it until you have narrowed and said what you are treating it as. One refinement: `null` satisfies nothing — not even a member spec'd as `'object'`, despite what `typeof` claims.",
      ]),
      stub: `type Spec = Record<string, string>;

function hasShape(obj: unknown, spec: Spec): boolean {
  // true only when obj is a real object carrying every member in spec
  // with a matching typeof. spec looks like { x: 'number', name: 'string' }.
  // Extra members on obj are fine. null never counts as an object.
}`,
      solution: `type Spec = Record<string, string>;

function hasShape(obj: unknown, spec: Spec): boolean {
  if (typeof obj !== 'object' || obj === null) return false;
  const record = obj as Record<string, unknown>;
  for (const key of Object.keys(spec)) {
    const value = record[key];
    if (typeof value !== spec[key]) return false;
    if (spec[key] === 'object' && value === null) return false;
  }
  return true;
}`,
      tests: [
        T('a matching shape passes', "assertEqual(hasShape({ x: 1, y: 2 }, { x: 'number', y: 'number' }), true);"),
        T('extra members are fine — structural, not exact', "assertEqual(hasShape({ x: 1, y: 2, label: 'p', hp: 9 }, { x: 'number', y: 'number' }), true);"),
        T('a missing member fails', "assertEqual(hasShape({ x: 1 }, { x: 'number', y: 'number' }), false);"),
        T('a mis-typed member fails', "assertEqual(hasShape({ x: '1', y: 2 }, { x: 'number', y: 'number' }), false);"),
        T('non-objects never match', "assertEqual(hasShape(null, { x: 'number' }), false, 'null'); assertEqual(hasShape('point', { x: 'number' }), false, 'string');"),
        T("a null member does not satisfy 'object'", "assertEqual(hasShape({ owner: null }, { owner: 'object' }), false, 'typeof null lies');"),
      ],
      hints: [
        H('Nudge', ["Two gates: is `obj` something that can carry members at all, and does each spec'd member pass its `typeof` test? Where does `null` sneak through each gate?"]),
        H('Approach', ["Reject non-objects and `null` up front. After that the checker has narrowed `obj` to `object`, which still has no index signature — one `as Record<string, unknown>` says what you are treating it as. Then loop `Object.keys(spec)`: `typeof record[key] !== spec[key]` means `false`. A missing member reads as `undefined`, so the same `typeof` comparison catches it — no separate existence check needed."]),
        H('Solution', ["The `typeof` comparison does double duty: wrong type and missing member both fail it. The extra `null` guard covers the one value whose `typeof` lies about being an object. Note the cast is the only place types enter at all — everything doing the work is a member check."],
          `function hasShape(obj: unknown, spec: Spec): boolean {
  if (typeof obj !== 'object' || obj === null) return false;
  const record = obj as Record<string, unknown>;
  for (const key of Object.keys(spec)) {
    const value = record[key];
    if (typeof value !== spec[key]) return false;
    if (spec[key] === 'object' && value === null) return false;
  }
  return true;
}`),
      ],
    },
    variants: [
      {
        key: 't-structural.v1', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: if it quacks', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log('n:', 5)` prints `n: 5`.",
          "This is compiled TypeScript and it type-checks clean — including `magnitude(enemy)`, where `enemy` carries two members `magnitude` never asked for. Extra members via a variable are exactly what structural typing allows.",
        ]),
        code: `function magnitude(p: { x: number; y: number }) {
  return Math.sqrt(p.x * p.x + p.y * p.y);
}
const point = { x: 3, y: 4 };
const enemy = { x: 6, y: 8, hp: 100, name: 'slime' };
console.log('point:', magnitude(point));
console.log('enemy works too:', magnitude(enemy));
console.log('same shape?', 'x' in enemy && 'y' in enemy);

const duck = { quack: function () { return 'quack!'; } };
const impostor = { quack: function () { return 'I am quacking'; } };
function makeItQuack(d: { quack: () => string }) { return d.quack(); }
console.log(makeItQuack(duck));
console.log(makeItQuack(impostor));
console.log('has quack:', typeof impostor.quack);`,
        expected: [
          'point: 5',
          'enemy works too: 10',
          'same shape? true',
          'quack!',
          'I am quacking',
          'has quack: function',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Does `magnitude` care that `enemy` has `hp` and `name`? What does it actually read?"]),
          H('Approach', ["`magnitude` reads `x` and `y` and nothing else — 3-4-5 and 6-8-10 triangles. `makeItQuack` calls whatever `quack` it finds; both objects carry a callable one. Neither the checker nor the runtime ever asks what the objects are called."]),
          H('Solution', ["Extra members never disqualify; missing ones do. Every check here is a member check at compile time and a member read at runtime — the two agree because the compile-time rule was written to describe the runtime one."],
            `point: 5
enemy works too: 10
same shape? true
quack!
I am quacking
has quack: function`),
        ],
      },
      {
        key: 't-structural.v2', version: 2, kind: 'debug', kindLabel: 'find the bug', title: 'Debug: inherited members are members', fileLabel: 'render.ts',
        paras: P([
          "`renderAll` draws everything drawable and skips the rest. Object literals with a `draw` function render fine; class instances silently vanish from the output — and the class-instance tests fail.",
          "This file type-checks perfectly, which is the lesson: `isRenderable` is a type predicate, so the checker takes its word for it and narrows the `filter` result to `Drawable[]`. A predicate that lies still compiles — the compiler grades the signature, not the body.",
          "The filter body checks `Object.keys(obj)` — own enumerable keys. A class puts its methods on the prototype, so instances own no `draw` key at all. The shape check should ask what the object has, not what it owns. Fix `isRenderable`; `renderAll` stays as is.",
        ]),
        stub: `interface Drawable {
  draw(): string;
}

function isRenderable(obj: unknown): obj is Drawable {
  if (obj === null || typeof obj !== 'object') return false;
  return Object.keys(obj).includes('draw') && typeof (obj as Drawable).draw === 'function';
}

function renderAll(items: unknown[]): string[] {
  return items.filter(isRenderable).map(function (item) { return item.draw(); });
}`,
        solution: `interface Drawable {
  draw(): string;
}

function isRenderable(obj: unknown): obj is Drawable {
  if (obj === null || typeof obj !== 'object') return false;
  return typeof (obj as Drawable).draw === 'function'; // inherited members count
}

function renderAll(items: unknown[]): string[] {
  return items.filter(isRenderable).map(function (item) { return item.draw(); });
}`,
        tests: [
          T('object literals with draw render', "assertDeepEqual(renderAll([{ draw: function () { return 'a'; } }]), ['a']);"),
          T('class instances render too — methods live on the prototype', "class Dot { draw() { return 'dot'; } } assertDeepEqual(renderAll([new Dot()]), ['dot']);"),
          T('inherited draw via Object.create counts', "const proto = { draw: function () { return 'proto'; } }; assertDeepEqual(renderAll([Object.create(proto)]), ['proto']);"),
          T('non-renderables are skipped, not crashed on', "assertDeepEqual(renderAll([null, 5, { size: 2 }, { draw: function () { return 'ok'; } }]), ['ok']);"),
          T('a non-callable draw is skipped', "assertDeepEqual(renderAll([{ draw: 42 }]), []);"),
        ],
        hints: [
          H('Nudge', ["Run `Object.keys(new Dot())` in your head. Where does `draw` actually live for a class instance? The compiler will not help here — it believed the predicate."]),
          H('Approach', ["`Object.keys` lists own enumerable properties; class methods sit on the prototype, so instances fail the check while `obj.draw` would have found the method fine. Property reads walk the prototype chain — `typeof obj.draw === 'function'` is the whole structural question."]),
          H('Solution', ["Drop the own-keys sniff; keep the `typeof` check. It already covers missing (`undefined` is not a function) and non-callable members, and it sees inherited ones — which is what 'has the member' means. The signature never changed; only the body stopped lying."],
            `function isRenderable(obj: unknown): obj is Drawable {
  if (obj === null || typeof obj !== 'object') return false;
  return typeof (obj as Drawable).draw === 'function'; // inherited members count
}`),
        ],
      },
      {
        key: 't-structural.v3', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: excess members, and a method from the prototype', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Compiled TypeScript. `speakIfCan` takes `unknown` and casts to the members it wants to ask about — the runtime mirror of a structural check, which is all it can be, since a class method is not where a fresh object literal keeps one.",
        ]),
        code: `function idOf(record: { id: number }) { return record.id; }
const row = { id: 42, name: 'Ada', extra: 'ignored', nested: { a: 1 } };
console.log('excess props ok:', idOf(row));
console.log('excess still there:', row.extra);

class Animal {
  constructor(private sound: string) {}
  speak() { return 'says ' + this.sound; }
}
const dog = new Animal('woof');

function speakIfCan(thing: unknown) {
  const maybe = thing as { speak?: () => string };
  return typeof maybe.speak === 'function' ? maybe.speak() : 'silent';
}
console.log('prototype method via duck typing:', speakIfCan(dog));
console.log('object literal, no speak:', speakIfCan({ sound: 'meow' }));
console.log('own speak, no prototype needed:', speakIfCan({ speak: function () { return 'says hi'; } }));`,
        expected: [
          'excess props ok: 42',
          'excess still there: ignored',
          'prototype method via duck typing: says woof',
          'object literal, no speak: silent',
          'own speak, no prototype needed: says hi',
        ],
        tests: [],
        hints: [
          H('Nudge', ["`idOf` reads exactly one member. Does it care that `row` also has `name`, `extra`, and `nested`? Where does `dog.speak` actually live?"]),
          H('Approach', ["`idOf` only ever touches `.id`; the rest of `row`'s members are along for the ride, untouched and unbothered — passing it as a variable is what keeps the freshness rule out of the way. `speakIfCan` asks `typeof maybe.speak === 'function'` — a property read that walks the prototype chain, so `dog.speak` is found on `Animal.prototype` exactly as if it were own. `{ sound: 'meow' }` has no `speak` anywhere in its chain, so it falls to `'silent'`."]),
          H('Solution', ["Excess members never disqualify a structural match, and inherited members count as fully as own ones — `typeof maybe.speak` cannot tell the difference, and neither can anything else at runtime. Class methods on the prototype are the everyday case."],
            `excess props ok: 42
excess still there: ignored
prototype method via duck typing: says woof
object literal, no speak: silent
own speak, no prototype needed: says hi`),
        ],
      },
    ],
  },
  // ── 23 · unknown vs any ───────────────────────────────────────
  {
    id: 't-unknown', num: '23', track: 'ts', title: 'unknown vs any is a discipline',
    short: 'any defers the crash; unknown forces the guard — validate at the boundary, trust inside.',
    meta: {
      prerequisites: ['t-narrow'],
      objectives: [
        'Explain how any defers the crash and unknown forces the guard',
        'Validate wire data at the boundary, then trust it inside',
        'Predict where bad data crashes under any vs unknown',
      ],
      difficulty: 'intermediate',
      runtime: 'typescript',
      tags: ['typescript', 'unknown', 'validation'],
    },
    lessonTitle: 'Validate at the boundary',
    lessonBody: L([
      { model: "`any` and `unknown` are the same ignorance. `any` sends the bill to runtime, three calls deep; `unknown` makes you pay at the keyboard, where it is cheap." },
      "`any` and `unknown` both mean 'could be anything'; they differ in who pays. `any` switches the checker off — every member access, every call, all of it allowed. `unknown` is the same ignorance kept honest: hold it, pass it, compare it — but touch a member and TS refuses until you narrow:",
      { code: `declare const a: any;
a.hots.port;   // ✓ compiles -- the typo included; the TypeError arrives at runtime

declare const u: unknown;
u.port;        // ⛔ 'u' is of type 'unknown' -- narrow before touching` },
      "The type makes the guard mandatory, and the guard is runtime code that survives compilation. `JSON.parse` returns `any` — the standard library's biggest lie. Treat the result as `unknown` and it becomes a boundary. Run where each failure lands:",
      { run: `function parseConfig(json) {
  const data = JSON.parse(json);
  if (typeof data !== 'object' || data === null || typeof data.port !== 'number')
    throw new Error('config: port must be a number, got ' + JSON.stringify(data.port));
  return data;
}
try { parseConfig('{"prot": 8080}'); } catch (e) { console.log('validated ->', e.message); }

const trusted = JSON.parse('{"prot": 8080}');
const url = 'host:' + trusted.port;
console.log('trusted   ->', url, '(no error -- yet)');` },
      "Same typo'd payload, two fates: the validated boundary fails immediately and says why; the trusted read hands `'host:undefined'` onward to fail later, deeper, and nameless.",
      { pitfall: "The annotation is not the boundary", paras: [
        "Validate where data enters — network, storage, user input — and trust everything after. If bad input can reach code that assumes a shape, you wrote `any`, whatever the annotation said.",
      ] },
      { deepdive: "Top of the lattice, and the one type that cheats", paras: [
        "`unknown` is the top type: every value is assignable to it, and it is assignable only to itself and `any`. That is the honest direction — accepting anything commits you to proving something before use. `any` cheats both directions at once, assignable to and from everything, which is why a single `any` laundered through a helper can switch checking off far from where it entered.",
        "The compiler has flags for the worst entry points: `useUnknownInCatchVariables` types `catch (e)` as `unknown` — anything can be thrown in JS, not just `Error` — and `noImplicitAny` stops the quiet leaks. `JSON.parse` stays `any` for history's sake; wrap it once in a helper that returns `unknown` and the lie is contained at one line.",
      ] },
    ]),
    example: `const good = JSON.parse('{"user":{"name":"Ada"}}');
console.log('trusted blindly:', good.user.name);

const hostile = JSON.parse('{"usr":{"name":"Ada"}}'); // typo'd key
try {
  console.log(hostile.user.name); // the any experience
} catch (e) {
  console.log('deep crash:', e.name);
}

const u = hostile.user; // the unknown experience: guard before use
console.log('boundary check:', u && typeof u === 'object' ? u.name : 'rejected');`,
    intro: {
      key: 't-unknown.intro', version: 2, kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the config that trusts the wire', fileLabel: 'parse-config.ts',
      paras: P([
        "`parseConfig` compiles — every line of it — because `JSON.parse` is declared to return `any` and `any` silences the checker for everything downstream. That clean type-check is the bug: feed it `'null'` or `'{}'` and it dies with a `TypeError` about `toLowerCase`, a crash that names the symptom and never the cause. Feed it a string port and it returns garbage without complaint.",
        "Make it a boundary. Valid input — an object with a string `host` and a number `port`, optional number `timeout` (default 5000) — returns `{ host, port, timeout }` with `host` lowercased. Everything else throws an `Error` whose message starts with `'bad config'`: bad JSON, non-objects (arrays included), wrong member types.",
        "The move that makes the compiler your ally is one annotation: name the parsed value `unknown` instead of letting `any` through, and every dereference below becomes an error until you have earned it with a guard.",
      ]),
      stub: `interface Config {
  host: string;
  port: number;
  timeout: number;
}

function parseConfig(json: string): Config {
  const config = JSON.parse(json);
  return {
    host: config.host.toLowerCase(),
    port: config.port,
    timeout: config.timeout || 5000,
  };
}`,
      solution: `interface Config {
  host: string;
  port: number;
  timeout: number;
}

function parseConfig(json: string): Config {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('bad config: not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('bad config: not an object');
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.host !== 'string') throw new Error('bad config: host must be a string');
  if (typeof obj.port !== 'number') throw new Error('bad config: port must be a number');
  return {
    host: obj.host.toLowerCase(),
    port: obj.port,
    timeout: typeof obj.timeout === 'number' ? obj.timeout : 5000,
  };
}`,
      tests: [
        T('parses a valid config', `assertDeepEqual(parseConfig('{"host":"API.example.com","port":8080}'), { host: 'api.example.com', port: 8080, timeout: 5000 });`),
        T('an explicit timeout survives', `assertDeepEqual(parseConfig('{"host":"a","port":1,"timeout":100}'), { host: 'a', port: 1, timeout: 100 });`),
        T('JSON null is rejected with a named error', `let msg = ''; try { parseConfig('null'); } catch (e) { msg = String(e.message || e); } assertEqual(msg.includes('bad config'), true, 'got: ' + msg);`),
        T('non-object JSON is rejected — strings and arrays', `let msg = ''; try { parseConfig('"hello"'); } catch (e) { msg = String(e.message || e); } assertEqual(msg.includes('bad config'), true, 'string input, got: ' + msg); msg = ''; try { parseConfig('[1,2]'); } catch (e) { msg = String(e.message || e); } assertEqual(msg.includes('bad config'), true, 'array input, got: ' + msg);`),
        T('unparseable JSON is rejected, not re-thrown raw', `let msg = ''; try { parseConfig('{oops'); } catch (e) { msg = String(e.message || e); } assertEqual(msg.includes('bad config'), true, 'got: ' + msg);`),
        T('a string port must throw, not flow through', `let msg = ''; try { parseConfig('{"host":"a","port":"80"}'); } catch (e) { msg = String(e.message || e); } assertEqual(msg.includes('bad config'), true, 'got: ' + msg);`),
      ],
      hints: [
        H('Nudge', ["List what `JSON.parse` can legally return: objects, arrays, strings, numbers, booleans, `null`. How many of those survive `config.host.toLowerCase()` — and why did the compiler not mention any of them?"]),
        H('Approach', ["Three layers, in order. First, wrap the parse so bad JSON becomes your error, not a raw `SyntaxError`, and land it in a variable typed `unknown`. Second, reject anything that is not a plain object — `typeof null` and `typeof []` both answer `'object'`, so rule out `null` and arrays explicitly, then one `as Record<string, unknown>` to say what you are treating the survivor as. Third, `typeof`-check each member before touching it. Throw `'bad config: ...'` at the first failure."]),
        H('Solution', ["Every dereference now happens after the guard that licenses it, and the checker enforces that order for you once the value is `unknown` rather than `any`. The string-port case matters most: the stub returned garbage silently, and silent garbage outlives any crash."],
          `function parseConfig(json: string): Config {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('bad config: not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('bad config: not an object');
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.host !== 'string') throw new Error('bad config: host must be a string');
  if (typeof obj.port !== 'number') throw new Error('bad config: port must be a number');
  return {
    host: obj.host.toLowerCase(),
    port: obj.port,
    timeout: typeof obj.timeout === 'number' ? obj.timeout : 5000,
  };
}`),
      ],
    },
    variants: [
      {
        key: 't-unknown.v1', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: where bad data crashes', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Compiled TypeScript, and it compiles clean — including `totalAny`, whose parameter is `any`. That is the whole demonstration: the checker had nothing to say about the line that crashes.",
          "One call throws — the `catch` decides what that prints.",
        ]),
        code: `function totalAny(order: any) {
  // JSON.parse's result, trusted as-is: the any experience.
  return order.items.length + ' items';
}
function totalChecked(order: unknown) {
  if (order === null || typeof order !== 'object') return 'rejected at the boundary';
  const items = (order as { items?: unknown }).items;
  if (!Array.isArray(items)) return 'rejected at the boundary';
  return items.length + ' items';
}

console.log(totalAny(JSON.parse('{"items":[1,2,3]}')));
console.log(totalChecked(JSON.parse('{"items":[1,2]}')));
console.log(totalChecked(JSON.parse('{"count":7}')));
console.log(totalChecked(JSON.parse('null')));
try {
  console.log(totalAny(JSON.parse('{"count":7}')));
} catch (e) {
  console.log('crashed deep:', (e as Error).name);
}`,
        expected: [
          '3 items',
          '2 items',
          'rejected at the boundary',
          'rejected at the boundary',
          'crashed deep: TypeError',
        ],
        tests: [],
        hints: [
          H('Nudge', ["For `{\"count\":7}`: what is `order.items`, and what happens when you read `.length` off it?"]),
          H('Approach', ["Both functions agree on well-shaped input. On `{count: 7}` the checked one returns its rejection string; the trusting one reads `.length` off `undefined` and throws a `TypeError`, so only the `catch` line prints. `null` is caught by the first guard clause. The `catch` binding is `unknown` under strict, which is why reading `.name` needs the cast."]),
          H('Solution', ["Same hostile inputs, two fates: the boundary check answers politely, the blind dereference crashes — and the crash names the symptom (`TypeError`), not the cause. `any` bought a clean compile and nothing else."],
            `3 items
2 items
rejected at the boundary
rejected at the boundary
crashed deep: TypeError`),
        ],
      },
      {
        key: 't-unknown.v2', version: 2, kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the guard that guards nothing', fileLabel: 'score-label.ts',
        paras: P([
          "`scoreLabel` looks disciplined — the parsed value is named `unknown`, and there is a guard before the dereference. But the guard checks the wrong thing, and because the value is `unknown` rather than `any` the compiler says so out loud: `typeof data === 'object'` still admits `null`, and it proves nothing about `data.score`.",
          "Read the two diagnostics; between them they describe both hostile inputs the tests send. Deepen the guard until it licenses exactly the dereference that follows: non-null, non-array object with a number `score`. Everything else returns `'invalid'` — never a throw.",
        ]),
        stub: `function scoreLabel(json: string): string {
  // JSON.parse hands back \`any\`; naming it \`unknown\` is the whole discipline
  const data: unknown = JSON.parse(json);
  if (typeof data === 'object') {
    return 'score: ' + data.score.toFixed(1);
  }
  return 'invalid';
}`,
        solution: `function scoreLabel(json: string): string {
  const data: unknown = JSON.parse(json);
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return 'invalid';
  const score = (data as { score?: unknown }).score;
  if (typeof score !== 'number') return 'invalid';
  return 'score: ' + score.toFixed(1);
}`,
        tests: [
          T('labels a valid score', `assertEqual(scoreLabel('{"score":9.5}'), 'score: 9.5'); assertEqual(scoreLabel('{"score":7}'), 'score: 7.0');`),
          T('JSON null is invalid, not a crash', `assertEqual(scoreLabel('null'), 'invalid');`),
          T('a string score is invalid, not a crash', `assertEqual(scoreLabel('{"score":"9"}'), 'invalid');`),
          T('a missing score is invalid, not a crash', `assertEqual(scoreLabel('{"points":3}'), 'invalid');`),
          T('arrays and primitives are invalid', `assertEqual(scoreLabel('[4]'), 'invalid', 'array'); assertEqual(scoreLabel('"hi"'), 'invalid', 'string');`),
        ],
        hints: [
          H('Nudge', ["List the values that pass `typeof data === 'object'` but explode at `data.score.toFixed(1)`. The test names are that list, and the first diagnostic names the first entry."]),
          H('Approach', ["A guard must license the exact dereference after it. `data.score.toFixed(1)` needs: `data` non-null (typeof lies about `null`), a real object (not an array), and `data.score` a number (`toFixed` on a string throws). Rejecting early — `if (bad) return 'invalid';` — leaves a narrowed value behind, and pulling `score` into its own variable lets one `typeof` check narrow it for the call."]),
          H('Solution', ["The fixed guard reads as the dereference's preconditions, in order. This is `unknown` discipline in runtime form: the check before the touch, not a check near the touch — and with `unknown` the compiler refuses to compile anything less."],
            `function scoreLabel(json: string): string {
  const data: unknown = JSON.parse(json);
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return 'invalid';
  const score = (data as { score?: unknown }).score;
  if (typeof score !== 'number') return 'invalid';
  return 'score: ' + score.toFixed(1);
}`),
        ],
      },
      {
        key: 't-unknown.v3', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: the wrong parsed shape, two ways to fail', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Compiled TypeScript. The two blind functions type-check because `JSON.parse` returns `any`; the two guarded ones name the parsed value `unknown` and narrow it first. Not every wrong shape crashes — track which is which.",
        ]),
        code: `function priceBlind(json: string) {
  const data = JSON.parse(json);
  return data.toFixed(2);
}
function priceGuarded(json: string) {
  const data: unknown = JSON.parse(json);
  return typeof data === 'number' ? data.toFixed(2) : 'rejected: not a number';
}
console.log('blind, given a number:', priceBlind('9.5'));
try {
  console.log('blind, given an array:', priceBlind('[1,2,3]'));
} catch (e) {
  console.log('blind crashed:', (e as Error).name);
}
console.log('guarded, given an array:', priceGuarded('[1,2,3]'));

function countBlind(json: string) {
  const data = JSON.parse(json);
  return data.length;
}
function countGuarded(json: string) {
  const data: unknown = JSON.parse(json);
  return Array.isArray(data) ? data.length : 'rejected: not an array';
}
console.log('blind, given an array:', countBlind('[1,2,3]'));
console.log('blind, given a number:', countBlind('9.5'));
console.log('guarded, given a number:', countGuarded('9.5'));`,
        expected: [
          'blind, given a number: 9.50',
          'blind crashed: TypeError',
          'guarded, given an array: rejected: not a number',
          'blind, given an array: 3',
          'blind, given a number: undefined',
          'guarded, given a number: rejected: not an array',
        ],
        tests: [],
        hints: [
          H('Nudge', ["Arrays have no `.toFixed`; numbers have no `.length`. One of those reads throws, the other just answers `undefined`. Which is which?"]),
          H('Approach', ["`priceBlind` assumes a number: an array has no `toFixed` method, so calling it throws a `TypeError`, caught by the `try`. `countBlind` assumes an array: a number simply has no `length` property, so the read succeeds and quietly returns `undefined` — no crash at all. Both guarded versions check first and reject by name instead of guessing."]),
          H('Solution', ["Two different failure shapes for the same mistake: a missing *method* throws, a missing *property* just answers `undefined`. Only the boundary check catches both the same way — and only `unknown` makes writing it non-optional."],
            `blind, given a number: 9.50
blind crashed: TypeError
guarded, given an array: rejected: not a number
blind, given an array: 3
blind, given a number: undefined
guarded, given a number: rejected: not an array`),
        ],
      },
      {
        key: 't-unknown.v4', version: 2, kind: 'predict', kindLabel: 'predict output', title: 'Predict: two levels deep into unvalidated JSON', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "`readBlind` trusts two levels deep on an `any`; `readGuarded` walks the same path one `unknown` at a time. One call throws — the `catch` decides what that prints.",
        ]),
        code: `function readBlind(json: string) {
  const data = JSON.parse(json);
  return data.a.b; // trusts two levels deep
}
function readGuarded(json: string) {
  const data: unknown = JSON.parse(json);
  if (data === null || typeof data !== 'object') return 'rejected: missing a';
  const a = (data as { a?: unknown }).a;
  if (a === null || typeof a !== 'object') return 'rejected: missing a';
  const b = (a as { b?: unknown }).b;
  if (typeof b === 'undefined') return 'rejected: missing a.b';
  return b;
}
console.log('blind, full shape:', readBlind('{"a":{"b":7}}'));
try {
  console.log('blind, a is missing:', readBlind('{"c":1}'));
} catch (e) {
  console.log('deep crash:', (e as Error).name);
}
console.log('guarded, a is missing:', readGuarded('{"c":1}'));
console.log('guarded, a present but b missing:', readGuarded('{"a":{}}'));
console.log('guarded, full shape:', readGuarded('{"a":{"b":7}}'));`,
        expected: [
          'blind, full shape: 7',
          'deep crash: TypeError',
          'guarded, a is missing: rejected: missing a',
          'guarded, a present but b missing: rejected: missing a.b',
          'guarded, full shape: 7',
        ],
        tests: [],
        hints: [
          H('Nudge', ["`{\"c\":1}` has no `a`. What is `data.a`, and what happens when you read `.b` off that?"]),
          H('Approach', ["Reading `data.a.b` is two dereferences, and only the full shape survives both. When `a` is missing, `data.a` is `undefined`, and reading `.b` off `undefined` throws — one level further than a single missing property would. The guarded version checks each level before touching the next, so it can name exactly which level failed."]),
          H('Solution', ["A nested read fails two levels deep with a single crash that names neither level. A boundary check walks the same path one member at a time, so it can say precisely which member was missing — and `unknown` is what forces each step to be written."],
            `blind, full shape: 7
deep crash: TypeError
guarded, a is missing: rejected: missing a
guarded, a present but b missing: rejected: missing a.b
guarded, full shape: 7`),
        ],
      },
      {
        key: 't-unknown.v5', kind: 'fix', kindLabel: 'fix the types', title: 'Make the checker demand the guard', fileLabel: 'read-port.ts',
        ts: {
          checks: [
            { kind: 'diagnostic', code: 18046, label: "type-check: the unguarded read is now an error (TS18046)" },
          ],
        },
        paras: P([
          "This challenge is graded by a *diagnostic*, not by a test run: passing means the compiler refuses the dereference, and refuses it for the right reason. There are no runtime tests — the point is that the failure moves from production to the keyboard.",
          "`readPort` compiles today and ships a `TypeError` to whoever sends a payload without a `port`. Nothing about the code is wrong-looking; the annotation is what turned the checker off.",
          "Change the one annotation that makes the read below illegal — the type that means the same ignorance as `any` but refuses to act on it. Do not add the guard: the diagnostic is the deliverable, and `'data' is of type 'unknown'` is exactly the sentence a boundary check gets written in response to.",
        ]),
        stub: `function readPort(json: string): number {
  // JSON.parse is declared to return \`any\`, and this annotation keeps it that
  // way — every dereference below is allowed, none of them is checked
  const data: any = JSON.parse(json);
  return data.port;
}`,
        solution: `function readPort(json: string): number {
  const data: unknown = JSON.parse(json);
  return data.port;
}`,
        tests: [],
        hints: [
          H('Nudge', ["One word changes. Which type says 'I do not know what this is' *and* makes the compiler hold you to it?"]),
          H('Approach', ["`any` and `unknown` describe the same ignorance. `any` lets `data.port` through untouched; `unknown` allows you to hold, pass, and compare the value but not to reach into it, so the member access becomes error TS18046 naming the variable."]),
          H('Solution', ["`const data: unknown = JSON.parse(json);` — that is the entire change, and the error it produces is the feature. In a real file the next commit narrows `data` with a `typeof` check until the error goes away, which is how the guard gets written instead of skipped."],
            `function readPort(json: string): number {
  const data: unknown = JSON.parse(json);
  return data.port;
}`),
        ],
      },
    ],
  },
];
