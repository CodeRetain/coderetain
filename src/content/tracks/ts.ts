// TypeScript starter track. t-narrow runs on the real 'typescript' runtime:
// submissions are type-checked by the actual compiler (strict) before the
// emitted JS executes, and items can assert on diagnostics and inferred types
// (see src/sandbox/ts/). The remaining concepts still execute plain JS and
// grade the *runtime* consequence of each TS concept; a full content pass
// converts them later. Same calibration rules as tracks/js.ts.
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
      runtime: 'worker-js',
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
      key: 't-union.intro', kind: 'fix', kindLabel: 'fix the bug', title: "Fix area's silent NaN", fileLabel: 'area.js',
      paras: P([
        "`area` was written when every shape was a circle; squares and rects got added since. Now a square's area is `undefined * undefined` — `NaN`, no throw, and it survives every later calculation. In TS, reading `.radius` before narrowing is exactly what the checker refuses to compile.",
        "Fix it by switching on `shape.kind`: circles are `PI * radius * radius`, squares `size * size`, rects `width * height`. The tests include a square carrying a stale `radius` property — presence must not decide, `kind` must.",
      ]),
      stub: `function area(shape) {
  // Worked when every shape was { kind: 'circle', radius }.
  // Since then: { kind: 'square', size } and { kind: 'rect', width, height }.
  const r = shape.radius;
  if (shape.kind === 'square') {
    return r * r; // the "radius" of a square is undefined
  }
  return Math.PI * r * r;
}`,
      solution: `function area(shape) {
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
        H('Nudge', ["Evaluate `shape.radius` for `{ kind: 'square', size: 3 }` by hand. What number does `undefined * undefined` make — and does it throw?"]),
        H('Approach', ["Touch nothing but `shape.kind` until you are inside a branch. A `switch` with one `case` per kind gives each branch license to read that variant's fields — the runtime version of narrowing."]),
        H('Solution', ["Each case reads only its own variant's fields, so a stale `radius` on a square is dead weight instead of a wrong answer. This switch is what TS narrowing compiles down to."],
          `function area(shape) {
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
        key: 't-union.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: fields off the wrong variant', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Remember what reading a missing property does — and what it does not do.",
        ]),
        code: `const click = { kind: 'click', x: 8, y: 6 };
console.log('field off the wrong variant:', click.key);
console.log('and fed into math:', click.x + click.deltaY);

function label(event) {
  switch (event.kind) {
    case 'click': return 'click@' + event.x + ',' + event.y;
    case 'key': return 'key:' + event.key;
    default: return 'unhandled:' + event.kind;
  }
}
console.log(label(click));
console.log(label({ kind: 'key', key: 'Esc' }));
console.log(label({ kind: 'scroll', delta: 3 }));
console.log(label({ kind: 'key', key: 'Tab', x: 99 }));`,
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
          H('Nudge', ["`click` has no `key` and no `deltaY`. What does each read return, and what does that value become inside `8 + ...`?"]),
          H('Approach', ["Missing property reads answer `undefined` — no throw. `8 + undefined` is `NaN`. The switch routes each event by `kind` alone: `scroll` hits the default, and the extra `x` on the last key event changes nothing."]),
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
        key: 't-union.v2', kind: 'write', kindLabel: 'implement', title: 'Write: a reducer over action.kind', fileLabel: 'reducer.js',
        paras: P([
          "Implement `reducer(state, action)` for a counter. State is `{ count }`; the action union, in TS terms: `{ kind: 'add'; amount } | { kind: 'set'; value } | { kind: 'reset' }`.",
          "`add` returns `{ count: state.count + action.amount }`, `set` returns `{ count: action.value }`, `reset` returns `{ count: 0 }`. Any other kind returns the same `state` object, untouched — the reducer convention. Never mutate `state`.",
          "One test sends an action carrying both `amount` and a stray `value` — the discriminant must decide, not the payload.",
        ]),
        stub: `function reducer(state, action) {
  // switch on action.kind:
  //   'add'   -> { count: state.count + action.amount }
  //   'set'   -> { count: action.value }
  //   'reset' -> { count: 0 }
  //   anything else -> the same state object, untouched
}`,
        solution: `function reducer(state, action) {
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
          H('Approach', ["`switch (action.kind)` with one `case` per variant, each returning a fresh `{ count: ... }`. The `default` returns `state` itself — same reference, no copy — so unknown actions cost nothing."]),
          H('Solution', ["Each branch reads only its variant's payload, so the stray `value` on an `add` action never matters. Returning `state` itself from the default (not a copy) is what the identity test checks."],
            `function reducer(state, action) {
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
        key: 't-union.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: a second union, a default that returns undefined', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "The switch below handles every known variant — but its `default` does not throw. Track what an unhandled `kind` actually returns, and what happens when that value gets concatenated into a string.",
        ]),
        code: `function paymentLabel(event) {
  switch (event.kind) {
    case 'charge': return 'charged $' + event.amount;
    case 'refund': return 'refunded $' + event.amount;
    case 'chargeback': return 'disputed $' + event.amount;
    default: return undefined;
  }
}
console.log('charge:', paymentLabel({ kind: 'charge', amount: 20 }));
console.log('refund:', paymentLabel({ kind: 'refund', amount: 5 }));
console.log('chargeback:', paymentLabel({ kind: 'chargeback', amount: 15 }));
console.log('unknown kind:', paymentLabel({ kind: 'payout', amount: 100 }));
console.log('coerced into a string:', 'total: ' + paymentLabel({ kind: 'payout', amount: 100 }));`,
        expected: [
          'charge: charged $20',
          'refund: refunded $5',
          'chargeback: disputed $15',
          'unknown kind: undefined',
          'coerced into a string: total: undefined',
        ],
        tests: [],
        hints: [
          H('Nudge', ["The `default` branch is not missing — it is right there, returning `undefined` on purpose. What does `console.log` print for that, and what does `'total: ' + undefined` make?"]),
          H('Approach', ["Every known `kind` builds its own string. `'payout'` matches nothing, so `default` runs and returns `undefined` explicitly — no throw, no crash. Logged directly it prints as the word `undefined`; concatenated with `+` it coerces into the string `'undefined'`, silently baked into a sentence."]),
          H('Solution', ["An exhaustive switch with a non-throwing default still leaks — just as `undefined`, not `NaN`. String concatenation hides the leak in plain sight instead of surfacing it as a crash."],
            `charge: charged $20
refund: refunded $5
chargeback: disputed $15
unknown kind: undefined
coerced into a string: total: undefined`),
        ],
      },
      {
        key: 't-union.v4', kind: 'predict', kindLabel: 'predict output', title: 'Predict: sniffing amount instead of switching on kind', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Both variants below carry an `amount` field — one function checks whether it is truthy; the other reads `kind`. Only one of them can actually tell a charge from a refund.",
        ]),
        code: `function sniffKind(event) {
  return event.amount ? 'charge' : 'refund'; // wrong: truthiness stands in for kind
}
function trueKind(event) {
  return event.kind; // right: the discriminant, not the payload
}

const paidCharge = { kind: 'charge', amount: 40 };
const freeCharge = { kind: 'charge', amount: 0 };
const bigRefund = { kind: 'refund', amount: 25 };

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
          H('Solution', ["Presence — even truthiness — of a shared field says nothing about which variant you are holding when every variant carries it. `0` is a real charge amount but a falsy one, so the sniff misroutes it; a nonzero refund amount looks 'truthy' enough to pass for a charge. Only `kind` decides."],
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
      runtime: 'worker-js',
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
      key: 't-exhaust.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the silent switch', fileLabel: 'status-label.js',
      paras: P([
        "`'refunded'` joined the order-status union last sprint; nobody told this switch. It does not crash — it returns `undefined`, which the UI happily renders. In TS, an `assertNever` default would have made the gap a compile error.",
        "Two changes, both required by the tests: add the `'refunded'` case returning `'Money returned'`, and add a default that throws an `Error` naming the unhandled value. A status this function has never heard of must throw, not return `undefined`.",
      ]),
      stub: `function statusLabel(status) {
  switch (status) {
    case 'pending': return 'Awaiting payment';
    case 'paid': return 'Payment received';
    case 'shipped': return 'On the way';
  }
  // 'refunded' was added to the model last sprint...
}`,
      solution: `function statusLabel(status) {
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
        H('Nudge', ["What does this function return for `'refunded'` right now? And for `'banana'`? Same answer — that sameness is the bug."]),
        H('Approach', ["Adding the missing case fixes today; the throwing default fixes next sprint. Both: `case 'refunded'` returns its label, `default` throws `new Error('unhandled status: ' + status)` so the message carries the evidence."]),
        H('Solution', ["The case handles the known world; the default makes the unknown world loud. In TS the default would call `assertNever(status)` and the gap would never have compiled."],
          `function statusLabel(status) {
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
        key: 't-exhaust.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: the missing default', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "One call throws — the `catch` decides what that prints.",
        ]),
        code: `function fee(plan) {
  switch (plan) {
    case 'free': return 0;
    case 'pro': return 20;
  }
}
console.log('free:', fee('free'));
console.log('pro:', fee('pro'));
console.log('team:', fee('team'));
console.log('total:', fee('pro') + fee('team'));

function feeStrict(plan) {
  switch (plan) {
    case 'free': return 0;
    case 'pro': return 20;
    default: throw new Error('unhandled plan: ' + plan);
  }
}
try {
  console.log('strict team:', feeStrict('team'));
} catch (e) {
  console.log('caught:', e.message);
}`,
        expected: [
          'free: 0',
          'pro: 20',
          'team: undefined',
          'total: NaN',
          'caught: unhandled plan: team',
        ],
        tests: [],
        hints: [
          H('Nudge', ["What does a `switch` with no matching case and no default return? Then: what is `20 + ` that value?"]),
          H('Approach', ["`fee('team')` falls out the bottom — `undefined`, no error. Adding it to a number makes `NaN`. `feeStrict('team')` throws before its `console.log` runs, so only the `catch` line prints."]),
          H('Solution', ["The loose switch leaks `undefined` and then `NaN` — two lines of silent damage. The strict one converts the same gap into one loud message."],
            `free: 0
pro: 20
team: undefined
total: NaN
caught: unhandled plan: team`),
        ],
      },
      {
        key: 't-exhaust.v2', kind: 'cloze', kindLabel: 'fill the blanks', title: 'Cloze: assertNever, two missing lines', fileLabel: 'toggle.js',
        paras: P([
          "This is the runtime skeleton of the `assertNever` pattern: a helper that always throws, and a switch whose default routes through it. In TS the helper's signature is `(x: never) => never`; at runtime it is one line.",
          "Fill blank (1) with the helper's body — throw an `Error` whose message includes the value — and blank (2) with the default branch that hands the leftover to the helper. Leave everything else untouched.",
        ]),
        stub: `function assertNever(value) {
  /* (1) make the impossible loud -- an Error whose message includes value */
}

function toggle(state) {
  switch (state) {
    case 'on': return 'off';
    case 'off': return 'on';
    default: /* (2) route the leftover through assertNever */
  }
}`,
        solution: `function assertNever(value) {
  throw new Error('unexpected value: ' + value);
}

function toggle(state) {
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
          H('Nudge', ["A function that returns is useless here. What is the one statement that guarantees `assertNever` never returns?"]),
          H('Approach', ["Blank (1): `throw new Error('unexpected value: ' + value);` — concatenating the value in makes every future bug report name itself. Blank (2): `return assertNever(state);` — the `return` is convention; the throw means it never actually returns."]),
          H('Solution', ["Any message wording passes as long as the value is in it; the structure — helper throws, default delegates — is the pattern under test."],
            `throw new Error('unexpected value: ' + value);
// ...
default: return assertNever(state);`),
        ],
      },
      {
        key: 't-exhaust.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: a closed set, two ways to handle the gap', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "`Number.isNaN` only returns `true` for the actual value `NaN` — not for anything that later *becomes* `NaN` once you do math with it.",
        ]),
        code: `function waitTimeLoose(light) {
  switch (light) {
    case 'red': return 30;
    case 'yellow': return 3;
    case 'green': return 0;
  }
}
function waitTimeStrict(light) {
  switch (light) {
    case 'red': return 30;
    case 'yellow': return 3;
    case 'green': return 0;
    default: throw new Error('unhandled light: ' + light);
  }
}
const lights = ['red', 'green', 'flashing'];
for (const l of lights) {
  console.log(l + ':', waitTimeLoose(l));
}
console.log('sum includes the leak:', waitTimeLoose('red') + waitTimeLoose('flashing'));
console.log('NaN check:', Number.isNaN(waitTimeLoose('flashing')));
try {
  waitTimeStrict('flashing');
} catch (e) {
  console.log('strict caught:', e.message);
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
          H('Nudge', ["`waitTimeLoose('flashing')` itself — before any arithmetic touches it — what value is that, exactly? Is that value `NaN`?"]),
          H('Approach', ["The loop shows the loose switch falling out the bottom for `'flashing'`: `undefined`, no throw. Adding it to a number gives `NaN` — but the bare value returned by `waitTimeLoose('flashing')` is `undefined`, not `NaN`, so `Number.isNaN` on it answers `false`. `waitTimeStrict` throws before its own `console.log` can run, so only the `catch` line for it prints."]),
          H('Solution', ["`undefined` and `NaN` are two different failures, not one: the switch leaks `undefined`, and only the arithmetic downstream turns it into `NaN`. `Number.isNaN` cannot catch the leak at its source — only the throwing default can."],
            `red: 30
green: 0
flashing: undefined
sum includes the leak: NaN
NaN check: false
strict caught: unhandled light: flashing`),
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
      runtime: 'worker-js',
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
    ]),
    example: `function area(rect) { return rect.width * rect.height; }

const fromApi = { width: 3, height: 4, id: 'r1', cached: true };
console.log('extra members are fine:', area(fromApi));

class Box { constructor() { this.width = 2; this.height = 5; } }
console.log('class instances too:', area(new Box()));
console.log('names never checked, only members:', area({ height: 10, width: 1 }));`,
    intro: {
      key: 't-structural.intro', kind: 'write', kindLabel: 'implement', title: 'Implement hasShape from spec', fileLabel: 'has-shape.js',
      paras: P([
        "Implement `hasShape(obj, spec)` — a runtime structural check. `spec` maps member names to expected `typeof` strings: `hasShape({ x: 1, y: 2 }, { x: 'number', y: 'number' })` is `true`.",
        "The rules: `obj` must be a non-null object; every member in `spec` must exist on `obj` with a matching `typeof`; extra members on `obj` are fine — that is the structural part. Missing or mis-typed members mean `false`, never a throw.",
        "One refinement: `null` satisfies nothing — not even a member spec'd as `'object'`, despite what `typeof` claims.",
      ]),
      stub: `function hasShape(obj, spec) {
  // true only when obj is a real object carrying every member in spec
  // with a matching typeof. spec looks like { x: 'number', name: 'string' }.
  // Extra members on obj are fine. null never counts as an object.
}`,
      solution: `function hasShape(obj, spec) {
  if (typeof obj !== 'object' || obj === null) return false;
  for (const key of Object.keys(spec)) {
    const value = obj[key];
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
        H('Approach', ["Reject non-objects and `null` up front. Then loop `Object.keys(spec)`: `typeof obj[key] !== spec[key]` means `false`. A missing member reads as `undefined`, so the same `typeof` comparison catches it — no separate existence check needed."]),
        H('Solution', ["The `typeof` comparison does double duty: wrong type and missing member both fail it. The extra `null` guard covers the one value whose `typeof` lies about being an object."],
          `function hasShape(obj, spec) {
  if (typeof obj !== 'object' || obj === null) return false;
  for (const key of Object.keys(spec)) {
    const value = obj[key];
    if (typeof value !== spec[key]) return false;
    if (spec[key] === 'object' && value === null) return false;
  }
  return true;
}`),
      ],
    },
    variants: [
      {
        key: 't-structural.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: if it quacks', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored. Numbers print bare: `console.log('n:', 5)` prints `n: 5`.",
        ]),
        code: `function magnitude(p) {
  return Math.sqrt(p.x * p.x + p.y * p.y);
}
const point = { x: 3, y: 4 };
const enemy = { x: 6, y: 8, hp: 100, name: 'slime' };
console.log('point:', magnitude(point));
console.log('enemy works too:', magnitude(enemy));
console.log('same shape?', 'x' in enemy && 'y' in enemy);

const duck = { quack: function () { return 'quack!'; } };
const impostor = { quack: function () { return 'I am quacking'; } };
function makeItQuack(d) { return d.quack(); }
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
          H('Approach', ["`magnitude` reads `x` and `y` and nothing else — 3-4-5 and 6-8-10 triangles. `makeItQuack` calls whatever `quack` it finds; both objects carry a callable one. Nothing ever asks what the objects are called."]),
          H('Solution', ["Extra members never disqualify; missing ones do. Every check here is a member check, which is all runtime ever has."],
            `point: 5
enemy works too: 10
same shape? true
quack!
I am quacking
has quack: function`),
        ],
      },
      {
        key: 't-structural.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: inherited members are members', fileLabel: 'render.js',
        paras: P([
          "`renderAll` draws everything drawable and skips the rest. Object literals with a `draw` function render fine; class instances silently vanish from the output — and the class-instance tests fail.",
          "The filter checks `Object.keys(obj)` — own enumerable keys. A class puts its methods on the prototype, so instances own no `draw` key at all. The shape check should ask what the object has, not what it owns. Fix `isRenderable`; `renderAll` stays as is.",
        ]),
        stub: `function isRenderable(obj) {
  if (obj === null || typeof obj !== 'object') return false;
  return Object.keys(obj).includes('draw') && typeof obj.draw === 'function';
}

function renderAll(items) {
  return items.filter(isRenderable).map(function (item) { return item.draw(); });
}`,
        solution: `function isRenderable(obj) {
  if (obj === null || typeof obj !== 'object') return false;
  return typeof obj.draw === 'function'; // inherited members count
}

function renderAll(items) {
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
          H('Nudge', ["Run `Object.keys(new Dot())` in your head. Where does `draw` actually live for a class instance?"]),
          H('Approach', ["`Object.keys` lists own enumerable properties; class methods sit on the prototype, so instances fail the check while `obj.draw` would have found the method fine. Property reads walk the prototype chain — `typeof obj.draw === 'function'` is the whole structural question."]),
          H('Solution', ["Drop the own-keys sniff; keep the `typeof` check. It already covers missing (`undefined` is not a function) and non-callable members, and it sees inherited ones — which is what 'has the member' means."],
            `function isRenderable(obj) {
  if (obj === null || typeof obj !== 'object') return false;
  return typeof obj.draw === 'function'; // inherited members count
}`),
        ],
      },
      {
        key: 't-structural.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: excess members, and a method from the prototype', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
        ]),
        code: `function idOf(record) { return record.id; }
const row = { id: 42, name: 'Ada', extra: 'ignored', nested: { a: 1 } };
console.log('excess props ok:', idOf(row));
console.log('excess still there:', row.extra);

function Animal(sound) { this.sound = sound; }
Animal.prototype.speak = function () { return 'says ' + this.sound; };
const dog = new Animal('woof');

function speakIfCan(thing) {
  return typeof thing.speak === 'function' ? thing.speak() : 'silent';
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
          H('Approach', ["`idOf` only ever touches `.id`; the rest of `row`'s members are along for the ride, untouched and unbothered. `speakIfCan` asks `typeof thing.speak === 'function'` — a property read that walks the prototype chain, so `dog.speak` is found on `Animal.prototype` exactly as if it were own. `{ sound: 'meow' }` has no `speak` anywhere in its chain, so it falls to `'silent'`."]),
          H('Solution', ["Excess members never disqualify a structural match, and inherited members count as fully as own ones — `typeof thing.speak` cannot tell the difference, and neither can anything else at runtime."],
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
      runtime: 'worker-js',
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
      key: 't-unknown.intro', kind: 'fix', kindLabel: 'fix the bug', title: 'Fix the config that trusts the wire', fileLabel: 'parse-config.js',
      paras: P([
        "`parseConfig` treats `JSON.parse`'s result as `any`: it dereferences whatever came off the wire. Feed it `'null'` or `'{}'` and it dies with a `TypeError` about `toLowerCase` — a crash that names the symptom, never the cause. Feed it a string port and it returns garbage without complaint.",
        "Make it a boundary. Valid input — an object with a string `host` and a number `port`, optional number `timeout` (default 5000) — returns `{ host, port, timeout }` with `host` lowercased. Everything else throws an `Error` whose message starts with `'bad config'`: bad JSON, non-objects (arrays included), wrong member types.",
      ]),
      stub: `function parseConfig(json) {
  const config = JSON.parse(json);
  return {
    host: config.host.toLowerCase(),
    port: config.port,
    timeout: config.timeout || 5000,
  };
}`,
      solution: `function parseConfig(json) {
  let raw;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    throw new Error('bad config: not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('bad config: not an object');
  }
  if (typeof raw.host !== 'string') throw new Error('bad config: host must be a string');
  if (typeof raw.port !== 'number') throw new Error('bad config: port must be a number');
  return {
    host: raw.host.toLowerCase(),
    port: raw.port,
    timeout: typeof raw.timeout === 'number' ? raw.timeout : 5000,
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
        H('Nudge', ["List what `JSON.parse` can legally return: objects, arrays, strings, numbers, booleans, `null`. How many of those survive `config.host.toLowerCase()`?"]),
        H('Approach', ["Three layers, in order. First, wrap the parse so bad JSON becomes your error, not a raw `SyntaxError`. Second, reject anything that is not a plain object — `typeof null` and `typeof []` both answer `'object'`, so rule out `null` and arrays explicitly. Third, `typeof`-check each member before touching it. Throw `'bad config: ...'` at the first failure."]),
        H('Solution', ["Every dereference now happens after the guard that licenses it — the runtime meaning of `unknown`. The string-port case matters most: the stub returned garbage silently, and silent garbage outlives any crash."],
          `function parseConfig(json) {
  let raw;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    throw new Error('bad config: not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('bad config: not an object');
  }
  if (typeof raw.host !== 'string') throw new Error('bad config: host must be a string');
  if (typeof raw.port !== 'number') throw new Error('bad config: port must be a number');
  return {
    host: raw.host.toLowerCase(),
    port: raw.port,
    timeout: typeof raw.timeout === 'number' ? raw.timeout : 5000,
  };
}`),
      ],
    },
    variants: [
      {
        key: 't-unknown.v1', kind: 'predict', kindLabel: 'predict output', title: 'Predict: where bad data crashes', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "One call throws — the `catch` decides what that prints.",
        ]),
        code: `function totalAny(order) {
  // JSON.parse's result, trusted as-is: the any experience.
  return order.items.length + ' items';
}
function totalChecked(order) {
  if (order === null || typeof order !== 'object' || !Array.isArray(order.items)) {
    return 'rejected at the boundary';
  }
  return order.items.length + ' items';
}

console.log(totalAny(JSON.parse('{"items":[1,2,3]}')));
console.log(totalChecked(JSON.parse('{"items":[1,2]}')));
console.log(totalChecked(JSON.parse('{"count":7}')));
console.log(totalChecked(JSON.parse('null')));
try {
  console.log(totalAny(JSON.parse('{"count":7}')));
} catch (e) {
  console.log('crashed deep:', e.name);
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
          H('Approach', ["Both functions agree on well-shaped input. On `{count: 7}` the checked one returns its rejection string; the trusting one reads `.length` off `undefined` and throws a `TypeError`, so only the `catch` line prints. `null` is caught by the first guard clause."]),
          H('Solution', ["Same hostile inputs, two fates: the boundary check answers politely, the blind dereference crashes — and the crash names the symptom (`TypeError`), not the cause."],
            `3 items
2 items
rejected at the boundary
rejected at the boundary
crashed deep: TypeError`),
        ],
      },
      {
        key: 't-unknown.v2', kind: 'debug', kindLabel: 'find the bug', title: 'Debug: the guard that guards nothing', fileLabel: 'score-label.js',
        paras: P([
          "`scoreLabel` looks disciplined — there is a guard before the dereference. But the guard checks the wrong thing: `typeof data === 'object'` admits `null` and arrays, and it says nothing about `data.score` being a number. Three hostile-input tests crash straight through it.",
          "Deepen the guard until it licenses exactly the dereference that follows: non-null, non-array object with a number `score`. Everything else returns `'invalid'` — never a throw.",
        ]),
        stub: `function scoreLabel(json) {
  const data = JSON.parse(json);
  if (typeof data === 'object') {
    return 'score: ' + data.score.toFixed(1);
  }
  return 'invalid';
}`,
        solution: `function scoreLabel(json) {
  const data = JSON.parse(json);
  if (
    data !== null &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    typeof data.score === 'number'
  ) {
    return 'score: ' + data.score.toFixed(1);
  }
  return 'invalid';
}`,
        tests: [
          T('labels a valid score', `assertEqual(scoreLabel('{"score":9.5}'), 'score: 9.5'); assertEqual(scoreLabel('{"score":7}'), 'score: 7.0');`),
          T('JSON null is invalid, not a crash', `assertEqual(scoreLabel('null'), 'invalid');`),
          T('a string score is invalid, not a crash', `assertEqual(scoreLabel('{"score":"9"}'), 'invalid');`),
          T('a missing score is invalid, not a crash', `assertEqual(scoreLabel('{"points":3}'), 'invalid');`),
          T('arrays and primitives are invalid', `assertEqual(scoreLabel('[4]'), 'invalid', 'array'); assertEqual(scoreLabel('"hi"'), 'invalid', 'string');`),
        ],
        hints: [
          H('Nudge', ["List the values that pass `typeof data === 'object'` but explode at `data.score.toFixed(1)`. The test names are that list."]),
          H('Approach', ["A guard must license the exact dereference after it. `data.score.toFixed(1)` needs: `data` non-null (typeof lies about `null`), a real object (not an array), and `data.score` a number (`toFixed` on a string throws). Check all four; anything less is decoration."]),
          H('Solution', ["The fixed guard reads as the dereference's preconditions, in order. This is `unknown` discipline in runtime form: the check before the touch, not a check near the touch."],
            `function scoreLabel(json) {
  const data = JSON.parse(json);
  if (
    data !== null &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    typeof data.score === 'number'
  ) {
    return 'score: ' + data.score.toFixed(1);
  }
  return 'invalid';
}`),
        ],
      },
      {
        key: 't-unknown.v3', kind: 'predict', kindLabel: 'predict output', title: 'Predict: the wrong parsed shape, two ways to fail', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "Not every wrong shape crashes. Some fail loud, some fail quiet — track which is which.",
        ]),
        code: `function priceBlind(json) {
  const data = JSON.parse(json);
  return data.toFixed(2);
}
function priceGuarded(json) {
  const data = JSON.parse(json);
  return typeof data === 'number' ? data.toFixed(2) : 'rejected: not a number';
}
console.log('blind, given a number:', priceBlind('9.5'));
try {
  console.log('blind, given an array:', priceBlind('[1,2,3]'));
} catch (e) {
  console.log('blind crashed:', e.name);
}
console.log('guarded, given an array:', priceGuarded('[1,2,3]'));

function countBlind(json) {
  const data = JSON.parse(json);
  return data.length;
}
function countGuarded(json) {
  const data = JSON.parse(json);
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
          H('Solution', ["Two different failure shapes for the same mistake: a missing *method* throws, a missing *property* just answers `undefined`. Only the boundary check catches both the same way."],
            `blind, given a number: 9.50
blind crashed: TypeError
guarded, given an array: rejected: not a number
blind, given an array: 3
blind, given a number: undefined
guarded, given a number: rejected: not an array`),
        ],
      },
      {
        key: 't-unknown.v4', kind: 'predict', kindLabel: 'predict output', title: 'Predict: two levels deep into unvalidated JSON', fileLabel: 'read-only',
        paras: P([
          "Read the code. Type the exact console output — one line per `console.log` call, in order; the top line of the box is the first line printed.",
          "Whitespace is normalized (trimmed, runs collapsed) and blank lines are ignored.",
          "One call throws — the `catch` decides what that prints.",
        ]),
        code: `function readBlind(json) {
  const data = JSON.parse(json);
  return data.a.b; // trusts two levels deep
}
function readGuarded(json) {
  const data = JSON.parse(json);
  if (data === null || typeof data !== 'object' || typeof data.a !== 'object' || data.a === null) {
    return 'rejected: missing a';
  }
  if (typeof data.a.b === 'undefined') return 'rejected: missing a.b';
  return data.a.b;
}
console.log('blind, full shape:', readBlind('{"a":{"b":7}}'));
try {
  console.log('blind, a is missing:', readBlind('{"c":1}'));
} catch (e) {
  console.log('deep crash:', e.name);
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
          H('Solution', ["A nested read fails two levels deep with a single crash that names neither level. A boundary check walks the same path one member at a time, so it can say precisely which member was missing."],
            `blind, full shape: 7
deep crash: TypeError
guarded, a is missing: rejected: missing a
guarded, a present but b missing: rejected: missing a.b
guarded, full shape: 7`),
        ],
      },
    ],
  },
];
