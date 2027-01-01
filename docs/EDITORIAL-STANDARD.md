# CodeRetain Editorial Standard

**Status:** MANDATORY for every pull request that adds or changes learner-facing
text: lessons, orientations, objectives, item titles, briefs, hints, debriefs,
misconception notes, track and section copy, and interface copy that explains
how something works. Adopted 2026-12-12 (Randall).

This standard supersedes the "teaching register" rules in
`docs/curriculum-roadmap.md` §7 and the "house voice" instruction in
`docs/course-structure-spec.md` §6. The rules from those documents that still
hold are carried into §10 below, so this is the one place to read.

## 1. Purpose

CodeRetain teaches programming concepts clearly, accurately, and
systematically. Its content must help learners build reliable mental models
and apply them on their own.

Technical accuracy, instructional clarity, and educational value take
precedence over entertainment, brevity, novelty, and stylistic personality.
The product should teach programming, not ask learners to decode the
personality of whoever wrote about it.

Passing the calibration suite is necessary and not sufficient. The selftest
proves that every stub fails, every solution passes, and every predicted output
is what really runs. It proves nothing about the prose around them. A content
change is not done until it also passes the review in §9.

## 2. Voice

Write like an experienced software engineer who is also a good technical
instructor, explaining something to a capable colleague.

- Use natural, professional English. Conversational is fine; clever is not the
  goal.
- Explain the mechanism directly. Do not reach for an expression where a plain
  sentence would do.
- Use the established term for a thing — the one MDN, the React, Vue, and
  TypeScript documentation, or the language specification use. Define a term
  before relying on it.
- Write complete sentences. No slogans, compressed fragments, or em-dash
  chains standing in for an explanation.
- Do not anthropomorphize code or tools. Compilers, frameworks, and values do
  not believe, lie, trust, forget, or get confused. Say what the code does.
- No forced humor, dramatic framing ("silently", "kills", "bites"), or
  invented vocabulary. §8 lists the house coinages this standard retires.
- Rhetorical questions only when the learner is genuinely being asked to
  predict something, and then answer it.

Benchmarks for tone and precision: MDN, react.dev, vuejs.org, and the
TypeScript Handbook. Read them for register; never copy them.

## 3. Technical accuracy

Every technical claim must be true for the version the application actually
runs. Those versions come from `package-lock.json`, not from `package.json`
ranges and not from memory:

| Runtime                                 | Version in the shipped build | Where it runs                  |
| --------------------------------------- | ---------------------------- | ------------------------------ |
| TypeScript compiler                     | 5.9.3                        | `typescript` runtime (strict)  |
| React / React DOM                       | 18.3.1                       | `react` runtime                |
| Vue (`@vue/runtime-core`, `reactivity`) | 3.5.40                       | `vue` runtime                  |
| JavaScript                              | the learner's browser        | `worker-js` and `dom` runtimes |

Update this table in the same pull request as any dependency bump that moves
one of them, and re-read every lesson on that runtime against the release
notes.

Rules:

1. **Demonstrate before asserting.** Any claim about what code does belongs in
   a calibrated lesson block (a `reveal`, or a `pitfall` or `deepdive` with
   `expected`) or an item, so the selftest checks it against the real runtime.
   A claim that cannot be demonstrated gets a source: link the official
   documentation in the pull request.
2. **Separate the kinds of claim.** Say which one you are making: a documented
   guarantee ("React passes each updater the result of the previous one"),
   observed behavior in a particular setup ("in this exercise, one click
   produces one render"), an implementation detail ("engines typically keep
   captured variables on the heap"), or a simplified teaching model ("think of
   it as…, which breaks down when…"). Never present the last three as the first.
3. **No absolute claims that are not absolute.** "Only", "always", "never",
   "entirely", and "nothing" need to be true without exception in the shipped
   version. If an exception would leave the learner with a wrong model, state
   it.
4. **Version-sensitive behavior names the version.** "Since TypeScript 5.5…",
   "React 19 adds…, which this course's React 18 runtime does not have."
   Never put an API the runtime lacks into an objective or an assessed item.
5. **Distinguish value, reference, and binding.** Reassigning a variable,
   copying a primitive, and copying an object reference are three different
   events. Lessons that touch any of them must not blur them.
6. **Compiler claims are tested, not observed once.** A lesson `code` block, or
   the code in a callout, in a `typescript` concept is not type-checked by the
   selftest, so what it says about the compiler is written as an annotation
   that `src/content/compiler-claims.test.ts` checks against the shipped
   compiler with the runtime's own options: `// error TS2339` (optionally
   followed by `:` and the start of the message) on the line that produces the
   error, or alone on the line below it, and `// type: <type>` on a `const`,
   `let`, `var` or `function` declaration whose inferred type the lesson
   states. Every diagnostic must be annotated, so an unannotated block is a
   claim that it compiles cleanly. Write examples as complete programs the
   compiler can check, not fragments.

## 4. What each kind of content is for

CodeRetain's structure already has a place for every stage of learning. Each
stage has different rules about how much help the text may give.

| Stage                 | Where it lives                                         | How much the text may say                                                                                                   |
| --------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Teach                 | Orientation and lesson body                            | Everything: what, why, how, a worked example, a contrasting mistake.                                                        |
| Guide                 | The concept's `intro` item                             | May name the approach. It is guided practice directly after the lesson.                                                     |
| Practice and retrieve | Review `variants`                                      | Describe the required behavior. Never name the fix, the API that fixes it, or the mechanism in the title.                   |
| Transfer              | Section and track checkpoints                          | Realistic scenario combining concepts. No mechanism names or concept labels anywhere, the checkpoint's intro item included. |
| Retain                | FSRS scheduling with cue removal (`docs/decisions.md`) | Durable reviews show `blindTitle` or a generic title; the item's own prose must not undo that by naming the mechanism.      |

A review variant is an assessment. If its brief names the bug's cause and the
fix, the learner is copying an instruction, and the scheduler will record a
retrieval that did not happen.

## 5. Lessons

A lesson establishes, in roughly this order:

1. What the learner will understand or be able to do (`orientation.what`,
   objectives).
2. Why it matters in real development (`orientation.hook`).
3. The terms it needs (`orientation.terms`).
4. How the mechanism works (`model`, then body). The `model` line states the
   mechanism in plain words.
5. A minimal worked example, ideally as a `reveal` block the learner predicts
   before opening.
6. A contrasting example or common mistake (body or `pitfall`).
7. How to apply it correctly, then a `Recap:` string.

Rules:

- Open with whatever gets the learner to the point fastest: a practical
  problem, the mechanism stated directly, or a demonstration to predict. The
  likely expectation and its correction is one option, not a template; a
  formula repeated across every lesson becomes the new house style this
  standard exists to remove.
- One idea per sentence in the first two paragraphs. Density may rise after
  the first reveal.
- Do not introduce APIs, framework internals, or test-harness details that the
  concept does not need. If an example needs a helper such as `render` or
  `act`, write the code a developer would write first and put the harness
  last, under a `// harness:` comment that says what it does.
- Open with a picture where the mechanism can be drawn: a `scene` block, first
  in the lesson, which moves one step at a time and asks for nothing. Draw the
  thing that moves, connects or stays put, not boxes of text. Each step gets
  one to three short sentences. The prose after it covers what the picture
  doesn't show; it does not narrate the picture again. Every value, connection
  and light in it must be reported by its `probe`.
- Never make the learner type a program's output to go on reading. Recall is
  graded in items; a lesson may offer a guess, and has to work without one.
- When the learner has to follow several values at once through a program, use
  a `trace` block: the code stepped line by line beside the state each line
  changes. Each step gets one or two
  sentences on what that step does and why, never on what a later step will
  show. Its `probe` must report every panel the lesson makes a claim about.
  `r-batch`'s first example is the model.
- When one value moves through a few steps, a `table` block is enough: one row
  per step, after the reveal that asks for the result.
- A lesson's reveal examples are teaching. Review variants must not re-ask
  them: a variant that repeats the lesson's case tests memory of the page, not
  understanding.
- Deep dives are for genuinely optional depth, and are held to §3 like
  everything else.

## 6. Items

### Titles

A title says what the learner is doing, in plain language. How much of the
mechanism it may name depends on the stage (§4), because the title is part of
what cue removal takes away:

| Stage                 | Field                                   | The title names                    | Example                                |
| --------------------- | --------------------------------------- | ---------------------------------- | -------------------------------------- |
| Lesson                | concept `title`, `lessonTitle`          | the concept being taught           | "State updates and batching in React"  |
| Guided practice       | `intro.title`                           | the task; may name the approach    | "Update state using updater functions" |
| Independent practice  | review variant `title`                  | the situation, never the mechanism | "Predict the cart quantity"            |
| Durable review        | `blindTitle`, or the generic kind title | the kind of task only              | "Predict the output"                   |
| Cumulative assessment | checkpoint item `title`                 | the scenario, never the mechanism  | "Correct the shopping cart behavior"   |

- A title never contains the solution.
- Author a `blindTitle` on a review variant when a useful title can still be
  given without the mechanism; otherwise the durable tier falls back to the
  generic title for the item's kind.
- No puns, idioms, or personality in titles. No backticks (the interface prints
  titles as written; `src/content/meta.test.ts` enforces it).

### Briefs

- State the task, the expected behavior, the relevant inputs and outputs, and
  any constraint the tests enforce that the learner could not otherwise guess.
- Describe behavior, not implementation, on independent items (§4).
- Prefer a recognizable development scenario over an artificial puzzle.

### Predict items

Predicting output is valuable when execution order or language behavior is the
subject. It turns into transcription when the answer is long or the lines are
incidental.

- At most three expected lines, and every line must carry part of the answer.
  More needs a reason stated in the pull request.
- No test-harness output in the expected lines, and no harness mechanics the
  learner has to read to answer.
- Output-format rules (one line per `console.log`, whitespace handling, how
  values print) belong to the predict interface, once. Do not repeat them in
  item prose.
- The scenario must be new relative to the lesson's own examples.

### Editor items (fix, write, debug, cloze)

- The stub fails on the merits of the concept, not on a typo or a missing
  import.
- Test names describe behavior a learner can act on: "two clicks in one event
  both land", not "test 3".

### Compare items

- Both versions are plausible code someone would write. The claims differ in
  substance, not wording.

## 7. Hints and feedback

Hints get progressively stronger:

- **Nudge** points attention at the relevant observation. It must not restate
  the brief, and must not be a vague question.
- **Approach** explains the reasoning or strategy without writing the answer.
- **Solution** gives the answer and explains why it is correct.

Debriefs and misconception notes explain why the answer is right and, where
useful, why the plausible wrong answer is wrong. Relate feedback to the
principle, not to the test that failed. Never judgmental.

## 8. Terminology

Use the ecosystem's own vocabulary: state, state setter, updater function,
render, commit, snapshot (as react.dev uses it), ref, reactive object,
dependency, effect, binding, closure, lexical environment, type guard, type
predicate, narrowing, structural typing.

### Analogies

An analogy earns its place only if every part of it maps onto the mechanism,
it shortens the explanation, and the text says where it stops holding. Use it
once, then return to the real terms. An analogy is never a load in the
vocabulary of later lessons or titles.

### Retired house coinages

These grew into the curriculum's vocabulary and are retired from
learner-facing text. `npm run audit:content` lists every occurrence in prose,
titles, test names, compare options, and code comments. A hit is a
candidate, not a verdict: "the arguments are frozen with `Object.freeze`" is
fine; "a frozen snapshot" as a stand-in for "a captured value" is not.
`src/editorial-standard.test.ts` keeps this table and the audit's list in step.

| Retired         | Use instead                                                  |
| --------------- | ------------------------------------------------------------ |
| box             | the ref object / the variable / the state value              |
| wire            | the reactive read / the dependency                           |
| photocopy       | a copy of the value                                          |
| download        | a copy of the value (primitive) or of the reference (object) |
| frozen          | captured at creation / not updated                           |
| lies            | state what the code actually does                            |
| quacks          | structural type compatibility                                |
| trigger-happy   | runs more often than intended                                |
| bites           | causes a bug / fails                                         |
| in a new outfit | the same mechanism in &lt;context&gt;                        |
| faces           | shares one variable                                          |
| kills           | breaks / disconnects                                         |
| strands         | leaves pointing at the old value                             |
| silently        | without an error or warning                                  |
| impersonates    | also passes the check                                        |
| load-bearing    | required / significant                                       |
| array verbs     | array methods                                                |
| mechanics       | concepts / behavior                                          |

The roadmap's rule that live-versus-snapshot is "always link versus downloaded
copy" is withdrawn: the analogy breaks for object references, which is exactly
where learners need it to hold.

## 9. Review and acceptance

Content is not complete because it compiles and calibrates. Every content pull
request is reviewed against this rubric by someone other than its author — a
person, or an independent agent given the diff and this document, not the
author's summary of it. The scores go in the pull request.

| Dimension                   | Weight | The question                                                               |
| --------------------------- | -----: | -------------------------------------------------------------------------- |
| Technical accuracy          |    25% | Is every claim true for the shipped versions, and demonstrated or sourced? |
| Instructional effectiveness |    25% | Does the sequence build the model, and does each item exercise it?         |
| Clarity and readability     |    20% | Could a capable developer new to this concept follow it on a first read?   |
| Assessment validity         |    15% | Does each item measure its objective without leaking the answer?           |
| Practical relevance         |    10% | Do the scenarios resemble real development work?                           |
| Editorial consistency       |     5% | Terminology, voice, and structure per this document.                       |

Score each dimension 0–4:

| Score | Meaning                                                                                      |
| ----: | -------------------------------------------------------------------------------------------- |
|     0 | Absent, or working against the question: wrong, misleading, or missing where it is required. |
|     1 | Weak: partly met, with problems a learner would run into.                                    |
|     2 | Adequate: met, with clear room to improve.                                                   |
|     3 | Strong: met, with only minor issues.                                                         |
|     4 | Exemplary: fit to be copied as the reference for this kind of content.                       |

A dimension the change cannot affect is marked N/A, not scored. The usual
case is assessment validity for a change that touches only lesson text;
a change to any item always scores it. Leave N/A dimensions out and scale the
remaining weights to 100%:

```text
total = Σ (score ÷ 4 × weight) ÷ Σ (weight of the scored dimensions)
```

For example, a lesson-only change scoring 4, 3, 4, N/A, 3, 4 totals
(25 + 18.75 + 20 + 7.5 + 5) ÷ 85 = 89.7%. The total must be at least 85%.

Blocking regardless of score:

- any technical inaccuracy;
- an independent item (review variant or checkpoint) whose title or brief
  discloses the solution;
- an item that does not measure the objective it claims;
- a calibration failure.

A content pull request also includes the before-and-after counts from
`npm run audit:content`, and explains any new finding it introduces.

## 10. Carried rules

From the roadmap's register, still binding:

1. The lesson renderer parses no Markdown. Sequential steps are consecutive
   prose strings each beginning "1. ", "2. ", never one string with the
   numbers inside it, and never a Markdown table: rows go in a `table` block.
2. Every lesson ends with a recap: three to five plain restatements as a
   final `Recap: (1) … (2) …` string.
3. Cross-lesson and cross-track references are optional enrichment, phrased
   "if you've done X". Reviews and search arrivals do not come in track order,
   and cue removal strips context on purpose.
4. No duration claims anywhere. `src/copy.test.ts` fails the gate on them.
5. Checkpoint prose never gains a mechanism name or concept label: working out
   which rule applies is the item.
6. Stable identity: concept ids, item keys, and objective ids never change in a
   rewrite. Bump an item's `version` when a change alters what a saved draft
   means (stub, tests, expected output); prose-only edits do not need one.
