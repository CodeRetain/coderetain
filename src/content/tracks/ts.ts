// TypeScript starter track. Every concept here runs on the real 'typescript'
// runtime: submissions are type-checked by the actual compiler (strict) before
// the emitted JS executes, and items can assert on diagnostics and inferred
// types (see src/sandbox/ts/). Two items are graded by a diagnostic alone —
// the win is the compiler's refusal, so they carry no runtime tests. Lesson
// bodies and the concept examples stay plain JS: they run in worker-js, where
// the runtime consequence of each TS concept is the thing being shown. Same
// calibration rules as tracks/js.ts.
import type { Concept } from '../../types';
import { D, H, L, O, ORI, P, T } from '../parse';

export const TS_CONCEPTS: Concept[] = [
  // ── 19 · Narrowing ────────────────────────────────────────────
  {
    id: 't-narrow', num: '19', track: 'ts', title: 'Type narrowing and type guards',
    short: 'The checker narrows a union by analyzing your code: the runtime checks it understands, assignments and control flow. Helpers and callbacks keep a narrowing only under specific conditions.',
    meta: {
      prerequisites: [],
      recommends: ['coercion'],
      objectives: [
        'Write the runtime checks that TypeScript uses to narrow a union',
        "Explain why typeof x === 'object' admits null and arrays",
        'Predict when a helper function narrows its argument, including the conditions for predicates inferred since TypeScript 5.5',
        'Predict when narrowing survives into a callback since TypeScript 5.4, including the cases where it does not',
      ],
      difficulty: 'foundational',
      runtime: 'typescript',
      tags: ['typescript', 'narrowing', 'type-guards', 'strict'],
    },
    lessonTitle: 'How the checker narrows a type through your code',
    orientation: ORI({
      hook: 'The code compiled without errors and still failed on real API data. The type said the field was a string, and the response contained null.',
      what: 'TypeScript removes all types before your code runs, so at runtime the only checks are the ones you wrote. Narrowing is static analysis: the checker follows your code and works out a more specific type at each point, from the runtime checks it understands, assignments and the paths the code can take.',
      terms: [
        ['union type', 'A type such as `string | null` that allows a value to be any one of several types.'],
        ['narrowing', 'The checker treating a value as a more specific type at one point in the code, from what it has worked out about the paths that reach that point.'],
        ['type guard', 'A runtime check that the checker understands and uses to narrow, such as `typeof`, `Array.isArray`, an equality test, `in`, `instanceof`, a truthiness check or a call to a type predicate.'],
        ['type predicate', 'A return type such as `x is string`, which tells the checker what a `true` result proves about the argument.'],
        ['control-flow analysis', 'The checker following branches, returns and assignments to work out the type of a value at each point in the code.'],
        ['type erasure', 'The compiler removing all type information from the output. None of it exists at runtime.'],
      ],
    }),
    lessonBody: L([
      { model: "Narrowing is the checker's static analysis of your code. Runtime checks it understands are one input, along with assignments and control flow. The types do not exist at runtime, so only your runtime checks examine real data." },
      "Control-flow analysis follows the paths through your code: branches, early returns, `&&` and `||`, and assignments. After `if (typeof x === 'string')`, `x` has type `string` inside the branch. After `x = 5`, a variable declared as `string | number` has type `number` until it is assigned again. The checker reads code that is already there and adds nothing to the output.",
      "The `typeof` operator has results that you need to know exactly, because the checker uses them exactly. Predict all three lines, then reveal them:",
      { code: `console.log('typeof null ->', typeof null);
console.log('typeof []   ->', typeof []);
console.log('typeof NaN  ->', typeof NaN);`,
        expected: ['typeof null -> object', 'typeof [] -> object', 'typeof NaN -> number'] },
      "`typeof null` is `'object'`, a behavior JavaScript has kept for compatibility since its first version. A `typeof x === 'object'` branch therefore admits `null`, and TypeScript narrows `x` to `object | null`, not to `object`. Arrays are objects too, so use `Array.isArray` to check for an array. `typeof NaN` is `'number'`, so finding `NaN` takes `Number.isNaN`.",
      { pitfall: "Check in the right order", paras: [
        "Rule out `null` before any `typeof x === 'object'` check, because `null` passes it. Check `Array.isArray` before a general object check, because arrays pass that too. Then use `typeof` for the primitive cases. A wrong order still compiles, and the value takes the wrong branch at runtime.",
      ] },
      "The runtime checks the checker understands include `typeof` for primitives, `Array.isArray` for arrays, `in` for properties, `instanceof` for classes, `===` for literal values, and a truthiness check such as `if (name)`, which rules out `null` and `undefined`. A type predicate such as `function isUser(x: unknown): x is User` is a function returning a boolean whose `true` result the checker accepts as proof. The checker does not verify the body, so a predicate with a wrong body makes the types wrong too.",
      "Moving a check into a helper function changes what the checker can see, because a call returns a boolean and nothing more unless the function's type says what that boolean proves. Since TypeScript 5.5, the checker can infer a type predicate for a function that has no return type annotation, so `isText` below gets `x is string`. Annotating the return type as `boolean` removes it. In these blocks, a `// type:` comment gives the type TypeScript 5.9.3 infers for a declaration, written on the declaration's line or alone on the line after it, and an `// error` comment gives the error it reports:",
      { code: `const isText = (x: unknown) => typeof x === 'string';
// type: (x: unknown) => x is string
const isTextBoolean = (x: unknown): boolean => typeof x === 'string';
// type: (x: unknown) => boolean

function first(input: string | number) {
  if (isText(input)) return input.toUpperCase(); // input is a string here
  return input.toFixed(1);                       // input is a number here
}

function second(input: string | number) {
  if (isTextBoolean(input)) return input.toUpperCase();
  // error TS2339: Property 'toUpperCase' does not exist on type 'string | number'.
  return '';
}` },
      "The checker infers a predicate only when all of these hold: the function has no return type annotation, it has a single return statement and no implicit returns, it does not reassign its parameter, and it returns a boolean expression that checks the parameter. The predicate must also hold in both directions. A `true` result must mean the parameter has the narrower type, and a `false` result must mean it does not. Neither function below gets a predicate:",
      { code: `const isSmallNumber = (x: unknown) => typeof x === 'number' && x < 10;
// type: (x: unknown) => boolean

function isTextInSteps(x: unknown) { // type: (x: unknown) => boolean
  if (typeof x === 'string') return true;
  return false;
}` },
      "`isSmallNumber(20)` returns `false` although 20 is a number, so a `false` result cannot mean that `x` is not a number. `isTextInSteps` makes the same check as `isText`, but with two return statements. When a helper should narrow and inference does not apply, write the predicate yourself, such as `(x: unknown): x is string`, and keep its body correct, because the checker will not verify it. Do not write one for a check that holds in only one direction: annotating `isSmallNumber` as `x is number` would tell the checker that a `false` result means `x` is not a number. For an argument of type `string | number`, the `else` branch would then have type `string`, even when the value is 20.",
      "A callback can run long after the check that narrowed a variable, so the checker keeps the narrowing only where it can tell that nothing changes the variable in between. A `const` cannot be reassigned, so it keeps its narrowing in an arrow function or function expression created after the check. Since TypeScript 5.4, a `let` variable or a parameter also keeps its narrowing inside an arrow function or function expression created after the last assignment to it. If the function assigns the variable after creating the callback, the callback gets the declared type back:",
      { code: `function createdAfter(name: string | null) {
  if (name === null) return;
  return () => name.length; // no assignment to name after this callback
}

function assignedAfter(name: string | null) {
  if (name === null) return;
  const read = () => name.length; // error TS18047: 'name' is possibly 'null'.
  name = null;
  return read;
}` },
      "Some cases lose the narrowing even though the callback comes after the last assignment in the code. Here are two of them. If any nested function assigns the variable, the checker cannot tell when that assignment runs. A function declaration is hoisted, so it can be called before the check has run, and this applies to a `const` as well:",
      { code: `function assignedInCallback(name: string | null) {
  if (name === null) return;
  const reset = () => { name = null; };
  const read = () => name.length; // error TS18047: 'name' is possibly 'null'.
  return [read, reset];
}

function declaredFunction(input: string | null) {
  const name = input;
  if (name === null) return;
  function read() {
    return name.length; // error TS18047: 'name' is possibly 'null'.
  }
  return read;
}` },
      "When a callback loses the narrowing, copy the narrowed value into a new `const` before creating the callback. The `const` is declared from a value whose type is already `string`, so its own type is `string` and no callback needs to narrow it, not even a function declaration:",
      { code: `function copied(name: string | null) {
  if (name === null) return;
  const current = name; // declared from the narrowed value
  name = null;
  function read() {
    return current.length;
  }
  return read;
}` },
      "Recap: (1) Narrowing is the checker's static analysis of your code. Runtime checks are one input, along with assignments and control flow. (2) `typeof null` and `typeof []` are both `'object'`, so a `typeof x === 'object'` check admits `null` and arrays. (3) A type predicate is a promise the checker accepts without verifying the body. (4) Since TypeScript 5.5, the checker infers a predicate for an unannotated helper with a single return that checks its parameter, only when a `false` result rules the narrower type out. (5) Since TypeScript 5.4, an arrow function or function expression created after a variable's last assignment keeps the narrowing, unless a nested function assigns the variable. A function declaration does not keep it.",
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
      {
        key: 't-narrow.v4', kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: guard order, with the checker watching', fileLabel: 'read-only',
        paras: P([
          "Two orderings of the same three guards over the same union. Both are TypeScript, compiled by the real checker in strict mode before anything runs.",
          "Read both, then commit to the one claim that holds. Remember what `typeof` answers for `null`.",
        ]),
        a: {
          label: 'version A — typeof object first',
          code: `function size(x: string | number[] | null): number {
  if (typeof x === 'object') return x.length;
  if (typeof x === 'string') return x.length;
  return 0;
}

console.log(size('abc'), size([1, 2]), size(null));`,
          throws: true,
        },
        b: {
          label: 'version B — null ruled out first',
          code: `function size(x: string | number[] | null): number {
  if (x === null) return 0;
  if (typeof x === 'object') return x.length;
  return x.length;
}

console.log(size('abc'), size([1, 2]), size(null));`,
        },
        options: [
          O('a-refused', "A is refused by the compiler: `typeof x === 'object'` narrows to `number[] | null`, because `typeof null` is `'object'`, and reading `.length` off something possibly null is an error under strict null checks.", true),
          O('a-runtime', "A compiles and then throws at runtime on the `size(null)` call. The checker has no way to know what `typeof` returns for `null`, so the mistake survives to execution."),
          O('same', "Both compile and print `3 2 0`. The `typeof x === 'object'` branch narrows `x` to `number[]`, since `null` was already excluded by the union's own nullability rules under `strict`."),
          O('b-refused', "B is the one refused: after two guards the checker cannot prove the final `x` is a string, so the bare `x.length` on the last line has no narrowed type to read from."),
        ],
        explain: D([
          "`typeof null` is `'object'` — a bug from 1995 that the language keeps for compatibility — and TypeScript models it faithfully. So in A the first branch narrows `x` to `number[] | null`, not `number[]`, and `x.length` is a property read on something that might be null. Under `strict`, that is a compile error, and the item never gets to run.",
          "That refusal is the whole point of the concept. The narrowing rules are not a convenience layer painted over `typeof`; they encode what `typeof` actually does, quirks included. A checker that pretended `typeof x === 'object'` excluded `null` would be easier to satisfy and would hand you this bug in production.",
          "The `a-runtime` option is the one to be careful about, because it is what happens in the codebases this lesson is written for. Turn `strictNullChecks` off, or write `x!.length`, or take the value in as `any`, and the compile error goes away while the `TypeError` waits for the first null. Same code, same bug, and the only difference is which side of the build it surfaces on.",
          "The rule: rule out `null` before any `typeof x === 'object'` check, and use `Array.isArray` before any generic object check, because arrays answer `'object'` too. Guard order is not style — it decides which branch a value takes.",
        ], `if (x === null) return 0;          // null first: it impersonates an object
if (Array.isArray(x)) return x.length; // arrays before generic objects
if (typeof x === 'object') { /* ... */ }`),
        tests: [],
        hints: [
          H('Nudge', ["What does `typeof null` evaluate to? Now re-read A's first branch and ask what the checker thinks `x` could still be inside it."]),
          H('Approach', ["`typeof x === 'object'` is true for arrays and for `null`, so it narrows `string | number[] | null` down to `number[] | null` — not to `number[]`. Reading `.length` off that under strict null checks is a diagnostic, not a runtime surprise. B's first guard removes `null` from the union before any of that can happen."]),
          H('Solution', ["The claim that holds is that A is refused at compile time. It is the checker modelling `typeof null === 'object'` correctly, which is exactly why the guard order matters."]),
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
    orientation: ORI({
      hook: 'You modelled a few states as one object with everything optional. Now `{ loading: true, error: "x", data: [] }` type-checks fine, and no such state is supposed to exist.',
      what: 'A discriminated union gives every variant one shared field holding a different literal. Read that field first and the checker knows exactly which variant you are holding, along with which other fields come with it.',
      terms: [
        ['discriminant', 'The shared field whose value names the variant. Usually called `kind`, `type`, or `status`.'],
        ['literal type', 'A type that is one exact value, like `"loading"`, rather than all of `string`.'],
        ['variant', 'One member of the union: a complete, legal shape with all its own fields.'],
      ],
    }),
    lessonBody: L([
      { model: "One shared literal field names the variant you hold. Read it first; every other field's existence follows from it." },
      "The literal type is what does the work, not the field name. `kind: string` would buy nothing: every variant satisfies it, so reading it could never tell them apart. `kind: 'circle'` and `kind: 'square'` are two different types that happen to share a name, and that is what makes the discriminant safe to read before you have narrowed anything — `{ kind: 'circle'; radius: number } | { kind: 'square'; size: number }`.",
      "Switch on the discriminant and the checker narrows each `case` to a single variant. The narrowing mirrors runtime exactly, because each object really does carry only its own variant's fields:",
      { code: `type Shape = { kind: 'circle'; radius: number } | { kind: 'square'; size: number };

function area(shape: Shape) {
  switch (shape.kind) {
    case 'circle': return Math.PI * shape.radius ** 2; // shape is the circle variant here
    case 'square': return shape.radius;
    // error TS2339: Property 'radius' does not exist on type '{ kind: "square"; size: number; }'.
  }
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
        key: 't-union.v4', version: 3, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: the discriminant, or a guess at it', fileLabel: 'read-only',
        paras: P([
          "Two classifiers over the same union. Both variants carry `amount`, so the checker lets either function read it without narrowing — a member every variant has needs no guard.",
          "Both versions compile. Read them, then commit to the one claim that holds about what they print.",
        ]),
        a: {
          label: 'version A — read the discriminant',
          code: `type PaymentEvent =
  | { kind: 'charge'; amount: number }
  | { kind: 'refund'; amount: number };

const classify = (e: PaymentEvent) => e.kind;

const freeCharge: PaymentEvent = { kind: 'charge', amount: 0 };
const bigRefund: PaymentEvent = { kind: 'refund', amount: 25 };

console.log(classify(freeCharge), classify(bigRefund));`,
        },
        b: {
          label: 'version B — infer it from the payload',
          code: `type PaymentEvent =
  | { kind: 'charge'; amount: number }
  | { kind: 'refund'; amount: number };

const classify = (e: PaymentEvent) => (e.amount ? 'charge' : 'refund');

const freeCharge: PaymentEvent = { kind: 'charge', amount: 0 };
const bigRefund: PaymentEvent = { kind: 'refund', amount: 25 };

console.log(classify(freeCharge), classify(bigRefund));`,
        },
        options: [
          O('b-wrong-both', "A prints `charge refund` and B prints `refund charge` — B is wrong on both, because a zero charge is falsy and a nonzero refund is truthy, and neither fact has anything to do with which variant it is.", true),
          O('b-wrong-once', "A prints `charge refund` and B prints `refund refund`. B misreads the zero-amount charge, but a refund is correctly identified because its `amount` is a positive number."),
          O('b-refused', "B does not compile. `e.amount` is only reachable after narrowing on `kind`, so reading it before the discriminant has been checked is exactly the error discriminated unions exist to produce."),
          O('same', "Both print `charge refund`. A nonzero `amount` on a refund is stored as a negative number by convention, so truthiness happens to agree with the discriminant here."),
        ],
        explain: D([
          "B's mistake is the interesting one because the compiler cannot help with it. `amount` is present on every variant, so reading it is legal without any narrowing — that is what a *shared* member means. The checker's job is to stop you reading `refundReason` off a charge; it has no opinion about whether the number you read tells you which variant you are holding.",
          "And it doesn't. `freeCharge` is a real charge with `amount: 0`, which is falsy, so B calls it a refund. `bigRefund` is a real refund with `amount: 25`, which is truthy, so B calls it a charge. Wrong on both, and it would look right on any test data where charges happen to be nonzero and refunds happen to be zero.",
          "The `b-refused` option describes what people expect a discriminated union to enforce, and it is worth being precise about the gap. The union gives you two things: exhaustiveness when you switch on the discriminant, and protection when you read a member that only some variants have. It gives you nothing at all when you read a member they all have and draw a conclusion from its value.",
          "The rule: the discriminant is the only field that identifies the variant. Switch on it first, then read whatever the narrowed branch makes available — and treat any classification derived from payload values as the guess it is.",
        ], `switch (e.kind) { case 'charge': /* narrowed */ }  // identity
if (e.amount) { /* nothing has been established */ }  // a value`),
        tests: [],
        hints: [
          H('Nudge', ["Work out `amount` for each of the two constants, then ask what B's ternary returns for each — ignoring, for the moment, what the variant actually is."]),
          H('Approach', ["`freeCharge.amount` is `0`, which is falsy, so B's ternary returns `'refund'` for a charge. `bigRefund.amount` is `25`, which is truthy, so it returns `'charge'` for a refund. A reads `kind` and is right both times. Then check whether anything here could fail to compile: both functions only touch `kind` and `amount`, and every variant has both."]),
          H('Solution', ["The claim that holds is that B is wrong on both inputs. Nothing is refused by the compiler, because reading a member every variant carries needs no narrowing at all."]),
        ],
      },
      {
        key: 't-union.v5', kind: 'write', kindLabel: 'implement', title: 'Write: a formatter over a discriminated union', fileLabel: 'format-event.ts',
        paras: P([
          "Implement `formatEvent(event: AppEvent): string` for the union already declared in the file. Switch on `kind` and read only the fields the narrowed branch makes available.",
          "The three formats: `click` gives `'click at 3,4'`, `key` gives `'key Escape'`, and `scroll` gives `'scroll to 120'`. The `default` branch is already written and must stay — it is what turns a future fourth variant into a compile error rather than a silent `undefined`.",
          "Read the discriminant before any payload field. Every variant carries a `at` timestamp, so reading that one needs no narrowing — and tells you nothing about which variant you have.",
        ]),
        stub: `type AppEvent =
  | { kind: 'click'; at: number; x: number; y: number }
  | { kind: 'key'; at: number; key: string }
  | { kind: 'scroll'; at: number; top: number };

const assertNever = (x: never): never => {
  throw new Error('unhandled variant: ' + JSON.stringify(x));
};

function formatEvent(event: AppEvent): string {
  switch (event.kind) {
    // one case per variant, reading only that variant's fields
    default:
      return assertNever(event);
  }
}`,
        solution: `type AppEvent =
  | { kind: 'click'; at: number; x: number; y: number }
  | { kind: 'key'; at: number; key: string }
  | { kind: 'scroll'; at: number; top: number };

const assertNever = (x: never): never => {
  throw new Error('unhandled variant: ' + JSON.stringify(x));
};

function formatEvent(event: AppEvent): string {
  switch (event.kind) {
    case 'click':
      return 'click at ' + event.x + ',' + event.y;
    case 'key':
      return 'key ' + event.key;
    case 'scroll':
      return 'scroll to ' + event.top;
    default:
      return assertNever(event);
  }
}`,
        tests: [
          T('formats a click', "assertEqual(formatEvent({ kind: 'click', at: 0, x: 3, y: 4 }), 'click at 3,4');"),
          T('formats a key', "assertEqual(formatEvent({ kind: 'key', at: 0, key: 'Escape' }), 'key Escape');"),
          T('formats a scroll', "assertEqual(formatEvent({ kind: 'scroll', at: 0, top: 120 }), 'scroll to 120');"),
          T('zero coordinates are still coordinates', "assertEqual(formatEvent({ kind: 'click', at: 0, x: 0, y: 0 }), 'click at 0,0');"),
          T('an empty key string is still a key event', "assertEqual(formatEvent({ kind: 'key', at: 0, key: '' }), 'key ');"),
          T('a scroll to the top formats as 0', "assertEqual(formatEvent({ kind: 'scroll', at: 0, top: 0 }), 'scroll to 0');"),
        ],
        hints: [
          H('Nudge', ["Three `case` labels, one per `kind`. Inside each one the checker already knows which variant you are holding — try reading `event.x` inside the `'key'` branch and see what it says."]),
          H('Approach', ["`case 'click': return 'click at ' + event.x + ',' + event.y;` and the same shape for the other two. The narrowing is automatic once you switch on the discriminant; you do not need casts, and you should not need optional chaining."]),
          H('Solution', ["Three cases and the existing default. The zero-value tests are there to rule out any implementation that checks truthiness of the payload instead of switching on `kind`."],
            `case 'click':
  return 'click at ' + event.x + ',' + event.y;
case 'key':
  return 'key ' + event.key;
case 'scroll':
  return 'scroll to ' + event.top;`),
        ],
        debrief: D([
          "A record of handlers keyed by the discriminant is the other idiomatic shape, and it earns its keep when the branches grow past a line each or need to be registered from more than one place. `Record<AppEvent['kind'], ...>` makes the exhaustiveness a property of the object literal: leave a key out and the object no longer satisfies the annotation, so the error lands on the table rather than on a `default` branch nobody reads.",
          "What it costs is the narrowing. Inside the table each handler has to declare the variant it takes, and the lookup itself needs a cast — `handlers[event.kind]` cannot be proven to line up with `event` by the checker, because it does not track that the key it just read came from the value it is about to pass. The switch gets that alignment for free. Below about four variants the switch is simply better; past that, weigh a cast in one place against a growing block.",
          "Note what both versions refuse to do: read `at` and infer anything from it. It is on every variant, so the checker permits it and it identifies nothing — the trap this concept's compare item walks through, arrived at from the writing side.",
        ], `type AppEvent =
  | { kind: 'click'; at: number; x: number; y: number }
  | { kind: 'key'; at: number; key: string }
  | { kind: 'scroll'; at: number; top: number };

const assertNever = (x: never): never => {
  throw new Error('unhandled variant: ' + JSON.stringify(x));
};

// one entry per kind -- omit one and the annotation stops being satisfied
const handlers: { [K in AppEvent['kind']]: (e: Extract<AppEvent, { kind: K }>) => string } = {
  click: (e) => 'click at ' + e.x + ',' + e.y,
  key: (e) => 'key ' + e.key,
  scroll: (e) => 'scroll to ' + e.top,
};

function formatEvent(event: AppEvent): string {
  const handle = handlers[event.kind] as (e: AppEvent) => string;
  return handle ? handle(event) : assertNever(event as never);
}`),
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
    orientation: ORI({
      hook: 'You added a variant to a union and shipped it. Every switch that needed a new case just fell through to the default, silently, and kept compiling.',
      what: 'There is a type that means nothing is left over, and assigning to it in the default branch turns a forgotten case into a compile error at every switch that needs updating.',
      terms: [
        ['never', 'The type with no possible values. Once the checker has ruled out every variant, what remains is `never`.'],
        ['exhaustiveness', 'Having handled every member of a union, and having the compiler confirm it.'],
        ['assertNever', 'The one-line helper that takes a `never` and throws, so an unhandled variant fails at compile time and again at runtime.'],
      ],
    }),
    lessonBody: L([
      { model: "`never` is the type of nothing-left-over. Park `assertNever` in the default and adding a variant becomes a compile error at every switch that needs updating." },
      "It works because narrowing subtracts. Every `case` removes a variant from what the value could still be, so a `switch` that covers all of them arrives at `default` holding a value with nothing left in its type at all — and the type of nothing is `never`. Assigning a `never` to a parameter of any other type is an error, which is the entire mechanism:",
      { code: `function assertNever(x: never): never { throw new Error('unhandled: ' + x); }

function label(s: 'paid' | 'due' | 'refunded') {
  switch (s) {
    case 'paid': return 'Paid';
    case 'due': return 'Due';
    default: return assertNever(s);
    // error TS2345: Argument of type '"refunded"' is not assignable to parameter of type 'never'.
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
        key: 't-exhaust.v3', version: 3, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: the variant nobody added a case for', fileLabel: 'read-only',
        paras: P([
          "The same exhaustive switch, twice. Between the two versions the union gained a fourth member and the switch did not change.",
          "Both are compiled by the real checker before anything runs. Read them, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — three colours, three cases',
          code: `type Light = 'red' | 'yellow' | 'green';

const assertNever = (x: never): never => {
  throw new Error('unhandled: ' + x);
};

function wait(light: Light): number {
  switch (light) {
    case 'red': return 30;
    case 'yellow': return 3;
    case 'green': return 0;
    default: return assertNever(light);
  }
}

console.log(wait('red'), wait('green'));`,
        },
        b: {
          label: 'version B — a fourth colour, the switch untouched',
          code: `type Light = 'red' | 'yellow' | 'green' | 'flashing';

const assertNever = (x: never): never => {
  throw new Error('unhandled: ' + x);
};

function wait(light: Light): number {
  switch (light) {
    case 'red': return 30;
    case 'yellow': return 3;
    case 'green': return 0;
    default: return assertNever(light);
  }
}

console.log(wait('red'), wait('green'));`,
          throws: true,
        },
        options: [
          O('b-refused', "B is refused by the compiler. After three cases the `default` still has `'flashing'` left over, so `light` is that type rather than `never`, and passing it to `assertNever` is an error at the call the author never wrote.", true),
          O('b-runtime', "B compiles and throws at runtime, but only when something actually passes `'flashing'`. Neither of the two calls here does, so both versions print `30 0` and the gap goes unreported."),
          O('same', "Both compile and print `30 0`. `assertNever` is an ordinary function taking `never`, and `never` accepts any argument because it is the bottom type — that is what makes the helper usable as a default at all."),
          O('b-needs-case', "B is refused, but for the switch rather than the default: a `switch` over a union type must have a `case` for every member before the compiler will accept it, with or without an `assertNever`."),
        ],
        explain: D([
          "`never` is the type with no values, and nothing is assignable to it. That is the entire trick. Inside the `default` branch the checker has subtracted every case you handled from the union — in A that leaves nothing, so `light` is `never` and the call type-checks; in B it leaves `'flashing'`, and a `string` literal is not assignable to `never`, so the call is an error.",
          "The error appears on the `assertNever(light)` line, which is the line you wrote once and will never touch again. Adding a member to the union is what broke it, and the diagnostic points at the place that proves the union is no longer fully handled. That is the mechanism converting a silent gap into a build failure.",
          "Two of the wrong options are worth separating. `b-runtime` describes a switch with no `assertNever` at all: that one really does compile, really does fall through, and really does return `undefined` from a function annotated `: number` — which TypeScript permits, because a switch without a default has an implicit `undefined` completion the return type quietly absorbs unless you have `noImplicitReturns` on. And `b-needs-case` credits the compiler with a rule it does not have: an unhandled union member in a switch is not an error by itself. You have to construct one, and `assertNever` is the construction.",
          "The rule: park an `assertNever` in the default of every switch over a closed union. It costs one line and converts \"someone will notice eventually\" into \"the build stops.\"",
        ], `default: return assertNever(light); // never left over -> compiles
                                    // something left over -> error here`),
        tests: [],
        hints: [
          H('Nudge', ["Work out what the checker thinks `light` is inside the `default` branch, separately for each version. What has been subtracted from the union by the time control reaches it?"]),
          H('Approach', ["Three cases remove `'red'`, `'yellow'` and `'green'`. In A the union is exhausted, so `light` is `never` in the default and `assertNever(light)` is fine. In B `'flashing'` is still in the union, so `light` is `'flashing'` there — and `'flashing'` is not assignable to `never`. Then ask whether that is a compile-time or a runtime consequence."]),
          H('Solution', ["The claim that holds is that B is refused by the compiler, on the `assertNever(light)` line. Nothing here throws at runtime, and no rule requires a case per member — the helper is what manufactures the error."]),
        ],
      },
      {
        key: 't-exhaust.v4', kind: 'fix', kindLabel: 'fix the types', title: 'Make the forgotten variant a compile error', fileLabel: 'ship-label.ts',
        ts: {
          checks: [
            { kind: 'diagnostic', code: 2345, message: "Argument of type '\"returned\"' is not assignable to parameter of type 'never'", label: "type-check: the forgotten variant is now an error (TS2345)" },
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
    orientation: ORI({
      hook: 'A function accepted an object you never meant it to take. The two types have different names and nothing in common conceptually, and the members lined up.',
      what: 'TypeScript decides compatibility by comparing members, not names. Anything with the right shape is the right type, which is the opposite of how Java and C# work.',
      terms: [
        ['structural vs nominal typing', 'Matching on the members a type has, versus matching on the name it was declared with.'],
        ['excess-property check', 'The extra rule that rejects unknown properties on a fresh object literal, and only there.'],
        ['shape', 'The set of members a value has, which is all the checker compares.'],
      ],
    }),
    lessonBody: L([
      { model: "Compatibility is decided by members, not names — the checker matches shapes at compile time, and the honest runtime mirror is a member check." },
      "So a type is a description of a shape and never a claim about origin. A class instance, an object literal and the result of `JSON.parse` all satisfy `Point` on identical terms, and two interfaces with different names and the same members are one type wearing two hats. Nothing at runtime can tell them apart either, because nothing at runtime knows the names were ever there.",
      "Extra members are compatible: `{ x, y, hp, name }` passes anywhere a `Point` is wanted. The famous exception is freshness:",
      { code: `interface Point { x: number; y: number }
declare function plot(p: Point): void;

plot({ x: 1, y: 2, z: 3 });
// error TS2353: Object literal may only specify known properties, and 'z' does not exist in type 'Point'.

const v = { x: 1, y: 2, z: 3 };
plot(v); // no error: a value passed through a variable is not checked for extra properties` },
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
// error TS2322: Type 'UserId' is not assignable to type 'PostId'.` },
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
        key: 't-structural.v3', version: 3, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: the same object, named and unnamed', fileLabel: 'read-only',
        paras: P([
          "One function that wants an object with an `id`, called twice with the very same members. The only difference is whether the object is written inline at the call or assigned to a variable first.",
          "Both are compiled by the real checker. Read them, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — passed as a variable',
          code: `function idOf(record: { id: number }) {
  return record.id;
}

const row = { id: 42, name: 'Ada', extra: 'ignored' };

console.log('id:', idOf(row));`,
        },
        b: {
          label: 'version B — written inline at the call',
          code: `function idOf(record: { id: number }) {
  return record.id;
}

console.log('id:', idOf({ id: 42, name: 'Ada', extra: 'ignored' }));`,
          throws: true,
        },
        options: [
          O('b-excess', "B is refused: an object literal written directly at the call is *fresh*, and excess property checking rejects members the target type does not declare. A passes because assigning to `row` first drops that freshness.", true),
          O('same-ok', "Both compile and print `id: 42`. Structural typing accepts any object with at least the required members, and where the object was written makes no difference to what it structurally is."),
          O('both-refused', "Both are refused. `{ id: number }` describes an object with exactly one member, so any extra property is a mismatch however the value reaches the parameter."),
          O('a-refused', "A is the refused one. A `const` gets its literal type widened at the point of declaration, so `row` is inferred with all three members and no longer matches the narrower parameter type."),
        ],
        explain: D([
          "Structural typing asks one question: does this value have at least the members the target requires? Both objects do, and A sails through — the extra `name` and `extra` are simply along for the ride, present at runtime and irrelevant to the check.",
          "Excess property checking is a separate rule layered on top, and it applies only to *fresh* object literals: one written directly where the type is expected. The reasoning is that a literal at the call site has no other purpose, so a member the target does not declare is almost certainly a typo or a misremembered field name — there is nothing else it could be for. Assign it to a variable first and the freshness is gone, because now the object plausibly has other consumers.",
          "That is why this pair looks inconsistent until you know the rule, and it is worth naming what it is *not*: it is not structural typing being strict. Structural typing is the permissive part, and it accepted the object in A. The refusal in B comes from a heuristic bolted on to catch typos, which is also why the standard escape hatch — assigning to a variable — feels like it should not work and does.",
          "The practical read: if you meant the extra members, hoist to a variable or widen the parameter type. If you did not mean them, the checker just caught a typo at the only moment it could have.",
        ], `idOf({ id: 42, naem: 'Ada' });  // fresh literal -> excess check fires
const row = { id: 42, naem: 'Ada' };
idOf(row);                       // not fresh -> typo sails through`),
        tests: [],
        hints: [
          H('Nudge', ["The two objects have identical members. Whatever explains the difference cannot be about their structure — so what else differs between the two calls?"]),
          H('Approach', ["In A the object is assigned to `row` before being passed; in B it is written at the call. TypeScript treats an object literal in the position where a type is expected as *fresh* and applies an extra check to it — one that plain structural compatibility does not include. Ask which of the two calls hands over a fresh literal."]),
          H('Solution', ["The claim that holds is that B is refused and A is not. Excess property checking fires on fresh literals only, and assigning to a variable is the documented way it stops applying."]),
        ],
      },
      {
        key: 't-structural.v4', kind: 'write', kindLabel: 'implement', title: 'Write: pick, from spec', fileLabel: 'pick.ts',
        paras: P([
          "Implement `pick(obj, keys)`: return a new object carrying only the listed keys, with the same values. The input is never mutated.",
          "A key the object does not have is skipped rather than copied as `undefined` — the result should not gain a member the source never had. An empty key list gives an empty object.",
          "This is the structural rule made concrete: the result is a smaller object that still satisfies anything the original did, as long as what that thing wanted is among the keys you kept.",
        ]),
        stub: `function pick(obj: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  // a new object with only the listed keys, values unchanged
}`,
        solution: `function pick(obj: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in obj) out[key] = obj[key];
  }
  return out;
}`,
        tests: [
          T('keeps the listed keys', "assertDeepEqual(pick({ a: 1, b: 2, c: 3 }, ['a', 'c']), { a: 1, c: 3 });"),
          T('drops everything else', "assertDeepEqual(Object.keys(pick({ a: 1, b: 2 }, ['a'])), ['a']);"),
          T('a missing key is skipped, not set to undefined', "const out = pick({ a: 1 }, ['a', 'zz']); assertDeepEqual(Object.keys(out), ['a'], 'keys'); assertEqual('zz' in out, false, 'zz present?');"),
          T('an empty key list gives an empty object', "assertDeepEqual(pick({ a: 1 }, []), {});"),
          T('does not mutate the input', "const src = { a: 1, b: 2 }; pick(src, ['a']); assertDeepEqual(src, { a: 1, b: 2 });"),
          T('returns a new object every time', "const src = { a: 1 }; const one = pick(src, ['a']); assertEqual(one === src, false, 'same as source'); assertEqual(one === pick(src, ['a']), false, 'same across calls');"),
          T('a falsy value is still a value', "assertDeepEqual(pick({ a: 0, b: '', c: false }, ['a', 'b', 'c']), { a: 0, b: '', c: false });"),
        ],
        hints: [
          H('Nudge', ["Two tests rule out the two shortcuts: one forbids a `undefined` member for a key that was not there, the other forbids returning the source object."]),
          H('Approach', ["Start from a fresh `{}`, loop the keys, and copy across only the ones the object actually has. `key in obj` is the membership test you want — checking `obj[key] !== undefined` would drop a key whose real value is `undefined`, and checking nothing at all would invent members."]),
          H('Solution', ["Five lines. The `in` check is what separates \"this key is absent\" from \"this key holds a falsy value\", which the last test is there to enforce."],
            `function pick(obj: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in obj) out[key] = obj[key];
  }
  return out;
}`),
        ],
        debrief: D([
          "Filtering the entries and rebuilding with `Object.fromEntries` says the same thing without a mutable accumulator, and it reads as what it is: keep the entries whose key was asked for. Note that it filters `Object.entries(obj)` rather than iterating `keys` — which quietly changes one behaviour, since the output now follows the source object's key order instead of the order the caller listed. Neither is wrong; the tests here do not distinguish them, and a caller who assumed one will be surprised by the other.",
          "The typed version of this function is where the concept actually lives. `pick<T, K extends keyof T>(obj: T, keys: K[]): Pick<T, K>` makes the *result* type depend on the keys, so the caller gets an object the checker knows the shape of rather than a `Record<string, unknown>` they have to re-narrow. That is the difference between a helper that preserves type information and one that launders it away.",
          "And it is a good illustration of structural typing paying off: the picked object is a genuinely different object with genuinely fewer members, and it satisfies every function that wanted a subset of what you kept — no interface to declare, no inheritance, no registration. Shape is the whole contract.",
        ], `function pick(obj: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(obj).filter(([key]) => keys.includes(key)),
  );
}`),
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
    orientation: ORI({
      hook: 'The crash was three calls away from the `JSON.parse` that caused it, in a function whose types all looked fine.',
      what: '`any` and `unknown` both say the same thing: this could be anything. They differ in who pays for that and where. One sends the bill to runtime, the other makes you settle up at the keyboard.',
      terms: [
        ['any', 'Opts a value out of checking entirely. Every operation on it is allowed, and the mistake surfaces wherever the value ends up.'],
        ['unknown', 'The honest version: the value could be anything, so nothing is allowed until you narrow it.'],
        ['boundary', 'The place untyped data enters your program: a parse, a fetch, a message event, a config file.'],
        ['validation', 'The runtime checking that turns unknown data into a value the types are entitled to describe.'],
      ],
    }),
    lessonBody: L([
      { model: "`any` and `unknown` are the same ignorance. `any` sends the bill to runtime, three calls deep; `unknown` makes you pay at the keyboard, where it is cheap." },
      "`any` is less a type than a hole, and the hole spreads: everything downstream of it inherits the exemption, including the member you never meant to touch and the call three frames away that consumed the result. `unknown` holds the same ignorance and refuses to spread it — hold it, pass it, compare it, and the moment you touch a member the checker stops you:",
      { code: `declare const a: any;
a.hots.port;   // compiles, typo included; the TypeError happens at runtime

declare const u: unknown;
u.port;        // error TS18046: 'u' is of type 'unknown'.` },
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
        key: 't-unknown.v4', version: 3, kind: 'compare', kindLabel: 'compare & explain', title: 'Compare: where the bad payload is caught', fileLabel: 'read-only',
        paras: P([
          "The same two-level read out of parsed JSON, typed two ways at the boundary. Both versions are handed a good payload and then a payload missing the field they walk through.",
          "Both compile. Read them, then commit to the one claim that holds.",
        ]),
        a: {
          label: 'version A — any: the checker steps aside',
          code: `function read(json: string) {
  const data = JSON.parse(json); // any
  return data.a.b;               // trusted, two levels deep
}

console.log('good payload:', read('{"a":{"b":7}}'));
console.log('bad payload:', read('{"c":1}'));`,
          throws: true,
        },
        b: {
          label: 'version B — unknown: the checker insists',
          code: `function read(json: string): unknown {
  const data: unknown = JSON.parse(json);
  if (data === null || typeof data !== 'object') return 'rejected';
  const a = (data as { a?: unknown }).a;
  if (a === null || typeof a !== 'object') return 'rejected';
  const b = (a as { b?: unknown }).b;
  return typeof b === 'undefined' ? 'rejected' : b;
}

console.log('good payload:', read('{"a":{"b":7}}'));
console.log('bad payload:', read('{"c":1}'));`,
        },
        options: [
          O('a-runtime', "Both compile; A then throws a `TypeError` on the bad payload, because `data.a` is `undefined` and reading `.b` off it fails at runtime. B walks the same path one guard at a time and returns `'rejected'` instead.", true),
          O('a-refused', "A is refused at compile time. `JSON.parse` returns `any`, and reading two levels into an `any` is exactly what `noImplicitAny` exists to reject."),
          O('b-refused', "B is refused. Once a value is typed `unknown` no property can be read off it at all, so the casts to `{ a?: unknown }` are not enough to make the reads legal."),
          O('same-throw', "Both throw on the bad payload. The casts in B assert a shape that is not there, and an assertion that turns out to be false fails the same way an untyped read does."),
        ],
        explain: D([
          "`JSON.parse` is declared to return `any`, which is the type that switches the checker off for everything downstream. So A compiles: `data.a.b` is two unchecked reads, and the compiler has been told not to have an opinion. On `{\"c\":1}` the first read gives `undefined` and the second one throws — at runtime, in whatever called this, with a stack that points at `read` rather than at the parse that let the shape through.",
          "B types the boundary as `unknown` instead. `unknown` accepts any value coming in and permits nothing going out until you prove something about it, which is why every level needs its own guard. The casts do not assert the data is correct — each one only opens up one optional property so the next guard can examine it, and the guard is what actually decides.",
          "The `same-throw` option is the one worth taking apart, because it treats `as` as a runtime claim. It is not: `as` emits nothing and checks nothing. B is safe not because the casts are true but because it never dereferences anything a `typeof` check has not already cleared. Delete the guards and leave the casts, and B becomes A with more typing.",
          "The rule this concept exists for: `any` and `unknown` both mean \"could be anything\", and they differ in who pays. `any` is a promise you make to the compiler; `unknown` is a promise it extracts from you. Put `unknown` at every boundary where data arrives from outside — parsed JSON, `localStorage`, a message event — and validate once, there.",
        ], `const data: unknown = JSON.parse(json); // nothing readable yet
if (typeof data === 'object' && data !== null) { /* now something is */ }`),
        tests: [],
        hints: [
          H('Nudge', ["First settle whether either version fails to compile, then ask what A does at runtime when `data.a` is `undefined`."]),
          H('Approach', ["`JSON.parse` returns `any`, so A's `data.a.b` type-checks with no complaint — `any` suppresses exactly this. At runtime `{\"c\":1}` has no `a`, so `data.a` is `undefined` and `.b` on `undefined` throws. B's guards check each level before the next read, so the bad payload leaves through a `return` rather than a throw."]),
          H('Solution', ["The claim that holds is that both compile and only A throws. `unknown` is what forces the guards; the casts in B are not doing the safety work, the `typeof` checks are."]),
        ],
      },
      {
        key: 't-unknown.v5', kind: 'fix', kindLabel: 'fix the types', title: 'Make the checker demand the guard', fileLabel: 'read-port.ts',
        ts: {
          checks: [
            { kind: 'diagnostic', code: 18046, message: "'data' is of type 'unknown'", label: "type-check: the unguarded read is now an error (TS18046)" },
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
      {
        key: 't-unknown.v6', kind: 'write', kindLabel: 'implement', title: 'Write: asStringArray, from spec', fileLabel: 'as-string-array.ts',
        paras: P([
          "Implement `asStringArray(input: unknown): string[] | null` — a validator for data arriving from outside. Return the array when every element is a string, and `null` otherwise.",
          "`input` is `unknown`, so nothing can be read off it until you have established something. Check that it is an array before treating it as one, and check every element before claiming they are all strings.",
          "An empty array is valid and gives `[]`. One non-string anywhere rejects the whole input — no filtering, no coercion.",
        ]),
        stub: `function asStringArray(input: unknown): string[] | null {
  // reject anything that is not an array of strings; otherwise hand it back
}`,
        solution: `function asStringArray(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const out: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string') return null;
    out.push(item);
  }
  return out;
}`,
        tests: [
          T('an array of strings comes back', "assertDeepEqual(asStringArray(['a', 'b']), ['a', 'b']);"),
          T('an empty array is valid', "assertDeepEqual(asStringArray([]), []);"),
          T('one non-string rejects the whole input', "assertEqual(asStringArray(['a', 2, 'c']), null, 'number inside'); assertEqual(asStringArray(['a', null]), null, 'null inside');"),
          T('non-arrays are rejected', "assertEqual(asStringArray('abc'), null, 'string'); assertEqual(asStringArray(null), null, 'null'); assertEqual(asStringArray(undefined), null, 'undefined'); assertEqual(asStringArray({ 0: 'a', length: 1 }), null, 'array-like');"),
          T('nothing is coerced', "assertEqual(asStringArray([1, 2]), null, 'numbers'); assertEqual(asStringArray([true]), null, 'boolean');"),
          T('empty strings are strings', "assertDeepEqual(asStringArray(['', 'a']), ['', 'a']);"),
          T('parsed JSON is the real caller', "assertDeepEqual(asStringArray(JSON.parse('[\"x\",\"y\"]')), ['x', 'y'], 'good'); assertEqual(asStringArray(JSON.parse('[\"x\",1]')), null, 'bad');"),
        ],
        hints: [
          H('Nudge', ["Two questions, in order, and the second one is only askable once the first has been answered: is it an array, and is every element a string?"]),
          H('Approach', ["`Array.isArray(input)` is the guard the checker trusts for arrays — `typeof` answers `'object'` for them, which is no help. Once past it, walk the elements and bail on the first `typeof item !== 'string'`. The array-like test exists to rule out a duck-typed check on `.length`."]),
          H('Solution', ["Guard, loop, bail. Building a new array as you go is optional — returning `input` also passes — but it makes the returned value's type honest rather than borrowed from `any[]`."],
            `function asStringArray(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const out: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string') return null;
    out.push(item);
  }
  return out;
}`),
        ],
        debrief: D([
          "A custom type predicate turns the same checks into something reusable. `function isStringArray(x: unknown): x is string[]` is an ordinary boolean function the checker agrees to believe, and once it exists the narrowing is available anywhere — in an `if`, in a `filter`, at any boundary — instead of being locked inside one validator's return type.",
          "The word to sit with is *believe*. A predicate is an assertion the compiler takes on trust: write `x is string[]` over a body that returns `true` for anything and the types are now wrong everywhere the predicate is used, with no diagnostic. `every` composes cleanly here and keeps the body obviously correct, which is the property to protect — a predicate whose body you would not defend in review is worse than no predicate, because it launders a guess into a guarantee.",
          "Either way, the boundary is the place for this. Validate once where the data arrives and hand typed values inward; the alternative is defensive checks scattered through code that should have been able to trust its inputs, and a crash three calls away from the parse that caused it.",
        ], `function isStringArray(x: unknown): x is string[] {
  return Array.isArray(x) && x.every((item) => typeof item === 'string');
}

function asStringArray(input: unknown): string[] | null {
  return isStringArray(input) ? input : null;
}`),
      },
    ],
  },
  // ── 27 · Checkpoint ───────────────────────────────────────────
  {
    id: 'ts-checkpoint', num: '27', track: 'ts', title: 'Checkpoint: types meet real data',
    short: 'Mixed retrieval across the track — every item spans more than one thing the checker does or does not promise.',
    checkpoint: true,
    meta: {
      prerequisites: ['t-narrow', 't-union', 't-exhaust', 't-structural', 't-unknown'],
      objectives: [
        'Decide which guarantee is missing without being told which lesson you are in',
        'Debug code whose bug needs both a type rule and a runtime fact to explain',
        'Hold narrowing, discriminants, exhaustiveness and boundary validation in mind at once',
      ],
      difficulty: 'advanced',
      runtime: 'typescript',
      tags: ['checkpoint', 'typescript', 'narrowing', 'unknown'],
    },
    lessonTitle: 'A checkpoint, not a new type',
    orientation: ORI({
      hook: 'You can pass each of these lessons on its own. Real payloads arrive without a heading telling you which guarantee is about to fail.',
      what: 'A checkpoint is a review that deliberately mixes several earlier concepts into one file, because retrieval that has to pick the right guarantee first is the kind that sticks.',
      terms: [
        ['mixed retrieval', 'Recalling under interference: several concepts in play at once, and no heading telling you which.'],
        ['interleaving', 'Practising topics shuffled together rather than one block at a time. Mixing removes the label that tells you which kind of problem this is, so identifying the mechanism becomes part of the task.'],
      ],
    }),
    lessonBody: L([
      { model: "Every lesson here told you which guarantee was at stake. Real code does not, and the types compile away either way." },
      "Nothing new below. Each item crosses at least two of the things this track has covered — the guards the checker trusts, the discriminant that identifies a variant, the `never` that turns a gap into a build error, the `unknown` that forces validation — because a real boundary involves all of them at once and none of them announces itself.",
      "Practising a lesson's variants in a row is blocked practice: the heading has already told you which guarantee to check, which is the expensive step. Mixing them puts it back. Expect these to feel harder than the items they are built from.",
      "One warm-up, spanning a `typeof` quirk and a runtime fact at the same time. The lesson bodies here run as plain JS, so this is what the emitted code actually does:",
      { code: `console.log('typeof null ->', typeof null);
console.log('Array.isArray([]) ->', Array.isArray([]));
console.log('null as object ->', typeof null === 'object');
console.log('[] as object ->', typeof [] === 'object');`,
        expected: ['typeof null -> object', 'Array.isArray([]) -> true', 'null as object -> true', '[] as object -> true'] },
      "Three different values all answer `'object'`, and the type system models that faithfully rather than papering over it. Which is why the order you write guards in decides which branch a value takes — and why the checker refuses code that reads a member off a narrow that still contains `null`.",
    ]),
    example: `function classify(x) {
  if (x === null) return 'null';
  if (Array.isArray(x)) return 'array';
  if (typeof x === 'object') return 'object';
  return typeof x;
}
console.log(classify(null), classify([1]), classify({ a: 1 }), classify('s'), classify(3));

const parsed = JSON.parse('{"a":1}');
console.log('any lets this through:', typeof parsed.a.b);`,
    intro: {
      key: 'ts-checkpoint.intro', kind: 'fix', kindLabel: 'checkpoint · fix the bug', title: 'Fix the reader that trusts too much, twice', fileLabel: 'read-settings.ts',
      assesses: ['ts.guards-trusted', 'ts.boundary-quarantine'],
      paras: P([
        "`readSettings(json)` should turn unvalidated JSON into a `Settings` object or reject it. Two things are wrong, from two different lessons, and each fails its own tests.",
        "Find both. Keep the signature and the return contract — a `Settings` when the payload is good, the string `'invalid'` when it is not. The `Settings` type and `assertNever` stay as they are.",
      ]),
      stub: `type Mode = 'light' | 'dark' | 'auto';
type Settings = { mode: Mode; retries: number };

const assertNever = (x: never): never => {
  throw new Error('unhandled mode: ' + JSON.stringify(x));
};

function describeMode(mode: Mode): string {
  switch (mode) {
    case 'light': return 'a light theme';
    case 'dark': return 'a dark theme';
    default: return assertNever(mode);
  }
}

function readSettings(json: string): Settings | 'invalid' {
  const data = JSON.parse(json);
  if (typeof data !== 'object') return 'invalid';
  if (typeof data.retries !== 'number') return 'invalid';
  return { mode: data.mode, retries: data.retries };
}`,
      solution: `type Mode = 'light' | 'dark' | 'auto';
type Settings = { mode: Mode; retries: number };

const assertNever = (x: never): never => {
  throw new Error('unhandled mode: ' + JSON.stringify(x));
};

function describeMode(mode: Mode): string {
  switch (mode) {
    case 'light': return 'a light theme';
    case 'dark': return 'a dark theme';
    case 'auto': return 'whatever the system says';
    default: return assertNever(mode);
  }
}

function readSettings(json: string): Settings | 'invalid' {
  const data: unknown = JSON.parse(json);
  if (data === null || typeof data !== 'object') return 'invalid';
  const mode = (data as { mode?: unknown }).mode;
  const retries = (data as { retries?: unknown }).retries;
  if (mode !== 'light' && mode !== 'dark' && mode !== 'auto') return 'invalid';
  if (typeof retries !== 'number') return 'invalid';
  return { mode: mode, retries: retries };
}`,
      tests: [
        T('a good payload is accepted', "assertDeepEqual(readSettings('{\"mode\":\"dark\",\"retries\":3}'), { mode: 'dark', retries: 3 });"),
        T('null is rejected, not treated as an object', "assertEqual(readSettings('null'), 'invalid');"),
        T('an unlisted mode is rejected', "assertEqual(readSettings('{\"mode\":\"neon\",\"retries\":1}'), 'invalid');"),
        T('a missing mode is rejected', "assertEqual(readSettings('{\"retries\":1}'), 'invalid');"),
        T('a non-number retries is rejected', "assertEqual(readSettings('{\"mode\":\"dark\",\"retries\":\"3\"}'), 'invalid');"),
        T('every mode is described', "assertEqual(describeMode('light'), 'a light theme', 'light'); assertEqual(describeMode('dark'), 'a dark theme', 'dark'); assertEqual(describeMode('auto'), 'whatever the system says', 'auto');"),
        T('all three modes survive a round trip', "assertDeepEqual(readSettings('{\"mode\":\"auto\",\"retries\":0}'), { mode: 'auto', retries: 0 });"),
      ],
      hints: [
        H('Nudge', ["Run the suite and read the failures apart. One group is about payloads that should have been rejected and were not; the other is a single call that throws for a mode that is perfectly legal."]),
        H('Approach', ["Bug one: `typeof data !== 'object'` lets `null` through, because `typeof null` is `'object'` — and nothing validates `mode` at all, so any string reaches the returned object. Bug two: `describeMode` has no `case 'auto'`, so a legal mode falls to the default and hits `assertNever`."]),
        H('Solution', ["Rule out `null` explicitly, check `mode` against the three literals before building the result, and add the missing case. Note that the missing case is exactly the kind of gap `assertNever` is meant to catch at build time — it only became a runtime throw because the value arrived through an unvalidated boundary."],
          `if (data === null || typeof data !== 'object') return 'invalid';
if (mode !== 'light' && mode !== 'dark' && mode !== 'auto') return 'invalid';
// ...and the missing case:
case 'auto': return 'whatever the system says';`),
      ],
      debrief: D([
        "The two bugs are one bug at two depths. `describeMode` is exhaustive over `Mode` and would have been caught at build time — except the value never came from `Mode`, it came from `JSON.parse` through a boundary that asserted a type instead of checking one. Once a lie enters at the edge, every guarantee downstream is only as good as the lie.",
        "That is the thing to carry out of this track: exhaustiveness, discriminants and narrowing are all promises about values the type system has actually seen. None of them survives contact with `any` or an unchecked cast at the boundary. The validator is not ceremony in front of the interesting types — it is what makes them mean anything.",
        "The version below extracts the mode check into a type predicate, which is worth doing the moment a second place needs it. It also removes the `as` casts by narrowing through `in`, so the only assertion left in the function is the one the guards have earned.",
      ], `type Mode = 'light' | 'dark' | 'auto';
type Settings = { mode: Mode; retries: number };

const assertNever = (x: never): never => {
  throw new Error('unhandled mode: ' + JSON.stringify(x));
};

const MODES = ['light', 'dark', 'auto'] as const;
const isMode = (x: unknown): x is Mode => MODES.includes(x as Mode);

function describeMode(mode: Mode): string {
  switch (mode) {
    case 'light': return 'a light theme';
    case 'dark': return 'a dark theme';
    case 'auto': return 'whatever the system says';
    default: return assertNever(mode);
  }
}

function readSettings(json: string): Settings | 'invalid' {
  const data: unknown = JSON.parse(json);
  if (data === null || typeof data !== 'object') return 'invalid';
  if (!('mode' in data) || !('retries' in data)) return 'invalid';
  const { mode, retries } = data;
  if (!isMode(mode) || typeof retries !== 'number') return 'invalid';
  return { mode: mode, retries: retries };
}`),
    },
    variants: [
      {
        key: 'ts-checkpoint.v1', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: a router over validated input', fileLabel: 'route.ts',
        assesses: ['ts.discriminated-unions', 'ts.exhaustive-errors'],
        paras: P([
          "Implement `route(input: unknown): string`. The input arrives unvalidated. Reject anything that is not an object with a `kind` field naming one of the three commands, returning `'invalid'`.",
          "For the commands: `{ kind: 'go', to: string }` gives `'go:<to>'`, `{ kind: 'back' }` gives `'back'`, and `{ kind: 'open', id: number }` gives `'open:<id>'`. A command whose own payload is the wrong type is `'invalid'` too.",
          "The `Command` union and `assertNever` are already declared. Once you have narrowed to a `Command`, switch on the discriminant and let the default stay — it is what will break the build when a fourth command is added.",
        ]),
        stub: `type Command =
  | { kind: 'go'; to: string }
  | { kind: 'back' }
  | { kind: 'open'; id: number };

const assertNever = (x: never): never => {
  throw new Error('unhandled command: ' + JSON.stringify(x));
};

function asCommand(input: unknown): Command | null {
  // validate at the boundary: object, known kind, correct payload
  return null;
}

function route(input: unknown): string {
  const command = asCommand(input);
  if (command === null) return 'invalid';
  switch (command.kind) {
    // one case per command
    default:
      return assertNever(command);
  }
}`,
        solution: `type Command =
  | { kind: 'go'; to: string }
  | { kind: 'back' }
  | { kind: 'open'; id: number };

const assertNever = (x: never): never => {
  throw new Error('unhandled command: ' + JSON.stringify(x));
};

function asCommand(input: unknown): Command | null {
  if (input === null || typeof input !== 'object') return null;
  const kind = (input as { kind?: unknown }).kind;
  if (kind === 'back') return { kind: 'back' };
  if (kind === 'go') {
    const to = (input as { to?: unknown }).to;
    return typeof to === 'string' ? { kind: 'go', to: to } : null;
  }
  if (kind === 'open') {
    const id = (input as { id?: unknown }).id;
    return typeof id === 'number' ? { kind: 'open', id: id } : null;
  }
  return null;
}

function route(input: unknown): string {
  const command = asCommand(input);
  if (command === null) return 'invalid';
  switch (command.kind) {
    case 'go':
      return 'go:' + command.to;
    case 'back':
      return 'back';
    case 'open':
      return 'open:' + command.id;
    default:
      return assertNever(command);
  }
}`,
        tests: [
          T('routes each command', "assertEqual(route({ kind: 'go', to: '/home' }), 'go:/home', 'go'); assertEqual(route({ kind: 'back' }), 'back', 'back'); assertEqual(route({ kind: 'open', id: 7 }), 'open:7', 'open');"),
          T('rejects non-objects', "assertEqual(route(null), 'invalid', 'null'); assertEqual(route('go'), 'invalid', 'string'); assertEqual(route(undefined), 'invalid', 'undefined'); assertEqual(route(3), 'invalid', 'number');"),
          T('rejects an unknown kind', "assertEqual(route({ kind: 'teleport' }), 'invalid', 'unknown kind'); assertEqual(route({}), 'invalid', 'no kind');"),
          T('rejects a command with the wrong payload type', "assertEqual(route({ kind: 'go', to: 42 }), 'invalid', 'go with a number'); assertEqual(route({ kind: 'open', id: '7' }), 'invalid', 'open with a string');"),
          T('rejects a command missing its payload', "assertEqual(route({ kind: 'go' }), 'invalid', 'go with no to'); assertEqual(route({ kind: 'open' }), 'invalid', 'open with no id');"),
          T('back needs no payload and tolerates extras', "assertEqual(route({ kind: 'back', stray: 1 }), 'back');"),
          T('falsy payloads are still payloads', "assertEqual(route({ kind: 'open', id: 0 }), 'open:0', 'zero id'); assertEqual(route({ kind: 'go', to: '' }), 'go:', 'empty path');"),
          T('parsed JSON is the real caller', "assertEqual(route(JSON.parse('{\"kind\":\"open\",\"id\":2}')), 'open:2', 'good'); assertEqual(route(JSON.parse('{\"kind\":\"open\",\"id\":\"2\"}')), 'invalid', 'bad');"),
        ],
        hints: [
          H('Nudge', ["Two jobs, and keeping them apart is most of the exercise: `asCommand` decides whether this unknown value is one of the three commands, and `route` assumes it already is."]),
          H('Approach', ["In `asCommand`: rule out `null` before `typeof input !== 'object'`, read `kind` through a cast to an optional-property shape, then branch on the three literals and check each one's own payload with `typeof`. Return a freshly built object so what comes back is a real `Command`. In `route`, one `case` per kind, reading only that variant's field."]),
          H('Solution', ["The validator is the long half and the router is four lines. Note that the falsy-payload tests rule out `if (!to)` and `if (!id)` — an id of `0` and an empty path are both legitimate."],
            `if (kind === 'go') {
  const to = (input as { to?: unknown }).to;
  return typeof to === 'string' ? { kind: 'go', to: to } : null;
}`),
        ],
        debrief: D([
          "The shape worth noticing is the seam. `asCommand` is the only function in the file that touches `unknown`, and everything after it works with a real `Command` — narrowing, exhaustiveness, and the `assertNever` default all become trustworthy because exactly one function did the work of earning them. Spread those checks through `route` instead and every branch would need its own defensive read.",
          "The version below drives the same validation from a table of per-kind payload checks, which is the direction this grows when commands multiply. It buys one thing that matters: adding a variant to `Command` without adding a row makes the table stop satisfying its annotation, so the validator fails to compile for the same reason the switch does. The hand-written chain has no such property — a new variant simply falls through to `return null` and every payload of that kind is silently rejected at runtime.",
          "That is the general lesson of this checkpoint. Exhaustiveness is not a property of `switch`; it is a property of any construct where leaving something out fails to type-check. A mapped type over the union's discriminant gets you the same guarantee at the boundary that `assertNever` gets you at the branch.",
        ], `type Command =
  | { kind: 'go'; to: string }
  | { kind: 'back' }
  | { kind: 'open'; id: number };

const assertNever = (x: never): never => {
  throw new Error('unhandled command: ' + JSON.stringify(x));
};

// one row per kind -- omit one and this stops satisfying its annotation
const checks: { [K in Command['kind']]: (raw: Record<string, unknown>) => Command | null } = {
  back: () => ({ kind: 'back' }),
  go: (raw) => (typeof raw.to === 'string' ? { kind: 'go', to: raw.to } : null),
  open: (raw) => (typeof raw.id === 'number' ? { kind: 'open', id: raw.id } : null),
};

function asCommand(input: unknown): Command | null {
  if (input === null || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const check = checks[raw.kind as Command['kind']];
  return check ? check(raw) : null;
}

function route(input: unknown): string {
  const command = asCommand(input);
  if (command === null) return 'invalid';
  switch (command.kind) {
    case 'go': return 'go:' + command.to;
    case 'back': return 'back';
    case 'open': return 'open:' + command.id;
    default: return assertNever(command);
  }
}`),
      },
      {
        key: 'ts-checkpoint.v2', kind: 'predict', kindLabel: 'checkpoint · predict output', title: 'Predict: guards, discriminants, and an unchecked boundary', fileLabel: 'read-only',
        assesses: ['ts.guards-trusted', 'ts.discriminated-unions', 'ts.boundary-quarantine'],
        paras: P([
          "Compiled TypeScript, so the types are gone by the time any of this runs. `asShape` is the cast that lets an unlisted variant through the front door — everything after it is code that believes the annotation.",
        ]),
        code: `type Shape =
  | { kind: 'circle'; r: number }
  | { kind: 'square'; side: number };

const asShape = (x: unknown) => x as Shape;

function area(shape: Shape): number {
  switch (shape.kind) {
    case 'circle': return 3 * shape.r * shape.r;
    case 'square': return shape.side * shape.side;
  }
}

function describe(x: string | number[] | null): string {
  if (x === null) return 'nothing';
  if (Array.isArray(x)) return 'array of ' + x.length;
  return 'text of ' + x.length;
}

console.log(describe(null), '|', describe([1, 2, 3]), '|', describe('abcd'));
console.log('circle:', area({ kind: 'circle', r: 2 }));
console.log('square:', area({ kind: 'square', side: 3 }));
console.log('leaked:', area(asShape({ kind: 'triangle', base: 4 })));
console.log('leaked is a number:', typeof area(asShape({ kind: 'triangle', base: 4 })));`,
        expected: [
          'nothing | array of 3 | text of 4',
          'circle: 12',
          'square: 9',
          'leaked: undefined',
          'leaked is a number: undefined',
        ],
        tests: [],
        hints: [
          H('Nudge', ["The first line is three guards in sequence. The last two are one question: what does a `switch` with no matching `case` and no `default` actually return?"]),
          H('Approach', ["`describe` rules out `null`, then arrays, then falls through to the string branch — three inputs, three branches. `area` matches `kind` against two cases; a leaked `'triangle'` matches neither and there is no `default`, so the function falls off the end and returns `undefined` despite being annotated `: number`. Then ask what `typeof undefined` is."]),
          H('Solution', ["Guard order gets all three right in `describe`. The leak returns `undefined` from a function that promised a `number` — no throw, no diagnostic, and `typeof` reports `'undefined'` rather than `'number'`. An `assertNever` in the default is what converts that silence into a build error."],
            `nothing | array of 3 | text of 4
circle: 12
square: 9
leaked: undefined
leaked is a number: undefined`),
        ],
      },
      {
        key: 'ts-checkpoint.v3', kind: 'compare', kindLabel: 'checkpoint · compare & explain', title: 'Compare: two ways to ask whether this is one of ours', fileLabel: 'read-only',
        assesses: ['ts.guards-trusted', 'ts.boundary-quarantine'],
        paras: P([
          "Two guards over the same parsed payload. Both compile, both narrow, and both are handed the same three values: something the system produced, something a different subsystem produced that happens to line up, and something malformed.",
          "Read them, then commit to the one claim that holds about what they print.",
        ]),
        a: {
          label: 'version A — check the members',
          code: `type User = { id: string; name: string };

const isUser = (v: unknown): v is User =>
  typeof v === 'object' && v !== null &&
  typeof (v as User).id === 'string' &&
  typeof (v as User).name === 'string';

class AuditEntry {
  id = 'a1';
  name = 'deploy';
}

const values: unknown[] = [
  { id: 'u1', name: 'ada' },
  new AuditEntry(),
  { id: 7, name: 'ada' },
];
console.log(values.map((v) => isUser(v)).join(' '));`,
        },
        b: {
          label: 'version B — check the constructor',
          code: `type User = { id: string; name: string };

const isUser = (v: unknown): v is User =>
  typeof v === 'object' && v !== null && v.constructor === Object;

class AuditEntry {
  id = 'a1';
  name = 'deploy';
}

const values: unknown[] = [
  { id: 'u1', name: 'ada' },
  new AuditEntry(),
  { id: 7, name: 'ada' },
];
console.log(values.map((v) => isUser(v)).join(' '));`,
        },
        options: [
          O('a-members-b-origin', "A prints `true true false` and B prints `true false true`. A asks what the value has, so the audit entry passes on its members and the malformed one fails on `typeof id`. B asks where the value came from, so it rejects the audit entry and accepts the malformed object, whose `id` it never looked at.", true),
          O('a-rejects-class', "A prints `true false false` and B prints `true false true`. A's `v is User` predicate only accepts object literals, because a class instance is a `User`-shaped value but not a `User`."),
          O('same', "Both print `true true false`. `v.constructor === Object` is another way of asking whether the value has the members of a plain data object, so the two guards agree on all three."),
          O('b-refused', "B does not compile: `v` is `unknown` inside the guard, so reading `v.constructor` is exactly the member access `unknown` exists to refuse."),
        ],
        explain: D([
          "A is the honest runtime mirror of what the checker does at compile time. TypeScript matches on members, so a guard that matches on members is asking the same question the type system asks — and it therefore accepts the audit entry, because an `AuditEntry` genuinely is a `{ id: string; name: string }`. That is not a bug in A; it is structural typing working exactly as specified, and if you needed to tell those apart you needed a member that expresses the difference.",
          "B is a nominal habit in structural code, and it fails in both directions at once. It rejects a value that satisfies `User` in every way the type system recognises, and it accepts `{ id: 7, name: 'ada' }` — a plain object, so `constructor === Object` is true — while asserting to the checker that `id` is a `string`. From that point on the compiler is reasoning from something false, and the `TypeError` lands wherever `id.toUpperCase()` happens to be.",
          "`b-refused` is worth being precise about. `v` is narrowed to `object` by the two checks to its left, and `constructor` exists on `object`, so the access compiles. `unknown` refuses member access *before* narrowing; it does not keep refusing forever, and \"the checker allowed it\" is not the same as \"the check is sound\".",
          "The rule the checkpoint is after: a type predicate is a promise the checker cannot verify, so it is worth exactly as much as the runtime check behind it. Write down the members you need and the `typeof` each must answer, check those, and stop.",
        ], `const isUser = (v: unknown): v is User =>
  typeof v === 'object' && v !== null &&
  typeof (v as User).id === 'string' &&
  typeof (v as User).name === 'string';`),
        tests: [],
        hints: [
          H('Nudge', ["Three values, two guards. Take them one at a time and ask what each guard actually inspects — one of them never looks at a property at all."]),
          H('Approach', ["A checks members: the literal passes, the class instance passes because it has the same members with the same `typeof`, and the malformed one fails on `id`. B checks origin: `new AuditEntry().constructor` is `AuditEntry`, not `Object`, so it is rejected; `{ id: 7, name: 'ada' }` is a plain object, so it is accepted despite `id` being a number."]),
          H('Solution', ["A prints `true true false`, B prints `true false true`. They disagree on the second and third values, and B is wrong about both — it rejects a value that is a `User` and accepts one that is not."]),
        ],
      },
      {
        key: 'ts-checkpoint.v4', kind: 'debug', kindLabel: 'checkpoint · fix the bug', title: 'Fix the parser that lets two kinds of bad data through', fileLabel: 'parse-event.ts',
        assesses: ['ts.boundary-quarantine', 'ts.discriminated-unions'],
        paras: P([
          "`parseEvent(json)` should turn unvalidated JSON into an `Event` or reject it with `null`. Two things are wrong, from two different lessons, and each one fails its own tests.",
          "Find both. Keep the signature and the return contract, and keep the `Event` union as it is.",
        ]),
        ts: { checks: [{ kind: 'no-errors' }] },
        stub: `type Event =
  | { kind: 'click'; x: number; y: number }
  | { kind: 'key'; code: string };

function parseEvent(json: string): Event | null {
  const data: any = JSON.parse(json);
  if (data.kind === 'click') return { kind: 'click', x: data.x, y: data.y };
  return { kind: 'key', code: data.code };
}`,
        solution: `type Event =
  | { kind: 'click'; x: number; y: number }
  | { kind: 'key'; code: string };

function parseEvent(json: string): Event | null {
  const data: unknown = JSON.parse(json);
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  if (d.kind === 'click') {
    if (typeof d.x !== 'number' || typeof d.y !== 'number') return null;
    return { kind: 'click', x: d.x, y: d.y };
  }
  if (d.kind === 'key') {
    if (typeof d.code !== 'string') return null;
    return { kind: 'key', code: d.code };
  }
  return null;
}`,
        tests: [
          T('a good click parses', "assertDeepEqual(parseEvent('{\"kind\":\"click\",\"x\":1,\"y\":2}'), { kind: 'click', x: 1, y: 2 });"),
          T('a good key parses', "assertDeepEqual(parseEvent('{\"kind\":\"key\",\"code\":\"KeyA\"}'), { kind: 'key', code: 'KeyA' });"),
          T('an unknown kind is rejected, not guessed at', "assertEqual(parseEvent('{\"kind\":\"scroll\",\"dy\":4}'), null);"),
          T('a click with a string coordinate is rejected', "assertEqual(parseEvent('{\"kind\":\"click\",\"x\":\"1\",\"y\":2}'), null);"),
          T('a key with no code is rejected', "assertEqual(parseEvent('{\"kind\":\"key\"}'), null);"),
          T('a payload that is not an object at all is rejected', "assertEqual(parseEvent('42'), null, 'number'); assertEqual(parseEvent('null'), null, 'null');"),
        ],
        hints: [
          H('Nudge', ["Run the suite. One failure is a payload nobody recognises coming back as an `Event` anyway; the other is a recognised payload whose fields were never looked at."]),
          H('Approach', ["Bug one is the `else`. There are two known kinds and anything that is not `'click'` is treated as `'key'`, so an unknown kind is silently relabelled instead of rejected. Each variant needs its own positive test and the fall-through has to be `null`. Bug two is `any`: it switches the checker off, so `data.x` type-checks as anything and reaches the returned object unchecked. Start from `unknown` and the compiler will make you prove each field before you use it."]),
          H('Solution', ["`unknown` at the boundary, a narrowing step to get from `unknown` to something with properties, then a positive branch per variant that checks the `typeof` of every field that variant promises — and `null` for everything else."],
            `const data: unknown = JSON.parse(json);
if (typeof data !== 'object' || data === null) return null;
const d = data as Record<string, unknown>;
if (d.kind === 'click') {
  if (typeof d.x !== 'number' || typeof d.y !== 'number') return null;
  return { kind: 'click', x: d.x, y: d.y };
}`),
        ],
        debrief: D([
          "The two bugs share a root, which is why they are worth meeting together. `any` and the `else` are both ways of asserting something about data you have not looked at. One asserts it to the compiler, the other asserts it to the reader, and neither one is checked at runtime.",
          "The `Record<string, unknown>` cast is the part that deserves suspicion, because it is an assertion too — and it is the smallest honest one available. It claims only that an object can be indexed by string, which the `typeof` check on the line above has already established, and it hands back `unknown` per property, so every field still has to be proven before use. Compare that with `data as Event`, which claims the whole answer up front and is the bug the whole item is about.",
          "The version below inverts the structure into a lookup keyed by the discriminant. It scales better past two variants and it makes the fall-through impossible to forget rather than merely easy to remember, which is the real argument for it: the `null` is not a branch you might not write, it is what a missing key returns.",
        ], `type Event =
  | { kind: 'click'; x: number; y: number }
  | { kind: 'key'; code: string };

const readers: Record<string, (d: Record<string, unknown>) => Event | null> = {
  click: (d) =>
    typeof d.x === 'number' && typeof d.y === 'number'
      ? { kind: 'click', x: d.x, y: d.y }
      : null,
  key: (d) => (typeof d.code === 'string' ? { kind: 'key', code: d.code } : null),
};

function parseEvent(json: string): Event | null {
  const data: unknown = JSON.parse(json);
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  const read = typeof d.kind === 'string' ? readers[d.kind] : undefined;
  return read ? read(d) : null;
}`),
      },
      {
        key: 'ts-checkpoint.v5', kind: 'write', kindLabel: 'checkpoint · implement', title: 'Write: a router that cannot quietly grow a hole', fileLabel: 'render-cell.ts',
        assesses: ['ts.exhaustive-errors', 'ts.discriminated-unions', 'ts.guards-trusted'],
        paras: P([
          "Implement `renderCell(cell: Cell): string`. `Cell` is a discriminated union of three variants and the strings each one renders to are in the tests.",
          "Adding a fourth variant to `Cell` later must be a compile error here, not a silent fall-through — so the function must be exhaustive by construction rather than by having a default that guesses. `assertNever` is provided and is the tool for that; do not change it.",
          "`text` renders its value, `count` renders the number as a string, and `flag` renders `yes` or `no`.",
        ]),
        ts: { checks: [{ kind: 'no-errors' }] },
        stub: `type Cell =
  | { kind: 'text'; value: string }
  | { kind: 'count'; value: number }
  | { kind: 'flag'; value: boolean };

const assertNever = (x: never): never => {
  throw new Error('unhandled cell: ' + JSON.stringify(x));
};

function renderCell(cell: Cell): string {
  // one branch per variant, and a default that cannot be reached
  return '';
}`,
        solution: `type Cell =
  | { kind: 'text'; value: string }
  | { kind: 'count'; value: number }
  | { kind: 'flag'; value: boolean };

const assertNever = (x: never): never => {
  throw new Error('unhandled cell: ' + JSON.stringify(x));
};

function renderCell(cell: Cell): string {
  switch (cell.kind) {
    case 'text':
      return cell.value;
    case 'count':
      return String(cell.value);
    case 'flag':
      return cell.value ? 'yes' : 'no';
    default:
      return assertNever(cell);
  }
}`,
        tests: [
          T('text renders its value', "assertEqual(renderCell({ kind: 'text', value: 'ada' }), 'ada');"),
          T('count renders the number', "assertEqual(renderCell({ kind: 'count', value: 0 }), '0', 'zero'); assertEqual(renderCell({ kind: 'count', value: 42 }), '42', 'forty-two');"),
          T('flag renders yes or no', "assertEqual(renderCell({ kind: 'flag', value: true }), 'yes', 'true'); assertEqual(renderCell({ kind: 'flag', value: false }), 'no', 'false');"),
          T('each variant reads its own value', "assertEqual(renderCell({ kind: 'text', value: '7' }), '7', 'a string that looks like a number'); assertEqual(renderCell({ kind: 'count', value: 7 }), '7', 'the number');"),
          T('the default is unreachable for every real variant', "const cells = [{ kind: 'text', value: 'a' }, { kind: 'count', value: 1 }, { kind: 'flag', value: true }]; cells.forEach((c) => renderCell(c));"),
          T('an unhandled kind throws rather than returning something', "let threw = false; try { renderCell({ kind: 'sparkline', value: [1, 2] }); } catch (e) { threw = true; } assertEqual(threw, true);"),
        ],
        hints: [
          H('Nudge', ["Two properties are being asked for at once: that each variant renders correctly, and that a variant nobody has written yet cannot slip through. The second one is about what the `default` branch is allowed to be."]),
          H('Approach', ["Switch on `cell.kind`. Inside each `case` the checker has narrowed `cell` to one variant, so `cell.value` is the right type there without any casting — a `string` under `text`, a `number` under `count`, a `boolean` under `flag`. In the `default`, all three variants have been subtracted, so `cell` has type `never`, and passing it to `assertNever` compiles only while that stays true. Add a fourth variant to `Cell` and the `default` is no longer `never`, so the call fails to compile at exactly the switch that needs updating."]),
          H('Solution', ["Three cases and a default that hands `cell` to `assertNever`. Note the `default` is the whole mechanism: a `return ''` there would compile forever and quietly render a new variant as an empty cell."],
            `switch (cell.kind) {
  case 'text':
    return cell.value;
  case 'count':
    return String(cell.value);
  case 'flag':
    return cell.value ? 'yes' : 'no';
  default:
    return assertNever(cell);
}`),
        ],
        debrief: D([
          "The last test is the one worth sitting with. It calls `renderCell` with a kind the type does not have, which the checker would refuse at a real call site — it only gets through here because the test is handing over data the compiler never saw. And what happens is that it throws, loudly, naming the value.",
          "That is the second half of what `assertNever` buys and it is easy to miss behind the compile-time half. The compile error is the point at build time; the throw is the point at runtime, when data arrives from a network or a database that has moved on without the code. A `default: return ''` would have rendered an empty cell for that value in production and told nobody.",
          "So the pattern is doing two jobs: it converts \"somebody forgot to update this switch\" into a build failure, and it converts \"reality does not match this type any more\" into a stack trace instead of a blank. Both failures are the same shape — a value the code does not know about — and both are better loud.",
          "The version below reaches the same guarantee without a switch, by keying a record on the discriminant. `Record<Cell['kind'], ...>` makes a missing key a compile error, which is the exhaustiveness half; note that it gives up the runtime half unless you check the lookup, and that the per-variant narrowing has to be recovered by typing each renderer's parameter.",
        ], `type Cell =
  | { kind: 'text'; value: string }
  | { kind: 'count'; value: number }
  | { kind: 'flag'; value: boolean };

const assertNever = (x: never): never => {
  throw new Error('unhandled cell: ' + JSON.stringify(x));
};

type Renderers = { [K in Cell['kind']]: (c: Extract<Cell, { kind: K }>) => string };

const renderers: Renderers = {
  text: (c) => c.value,
  count: (c) => String(c.value),
  flag: (c) => (c.value ? 'yes' : 'no'),
};

function renderCell(cell: Cell): string {
  const render = renderers[cell.kind] as ((c: Cell) => string) | undefined;
  return render ? render(cell) : assertNever(cell as never);
}`),
      },
    ],
  },
];
