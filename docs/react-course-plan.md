# React course plan

**Status:** PROPOSED — awaiting Randall's approval. Nothing in this plan is
authored until it is approved, and every module plan it lists goes to Randall
before its content is written (E16 in `docs/audience-expansion-plan.md`).

## 1. Why the format changes

The React track today is 12 concepts: 6 mechanics lessons (stale closures,
dependency arrays, batching, refs, cleanup, memoization) and 4 checkpoints.
Each lesson is a long page of prose and reveals, and the first thing the
learner types is a whole component against 5 or 6 tests. The track starts
at the hardest material, gives the learner nothing to build, and asks for a
large amount of code at once. Learners do not finish it.

freeCodeCamp's React curriculum solves the same problem with many small
steps. This plan adopts its structure and its amount of input per step, and
keeps the one thing CodeRetain adds: spaced review after the learner has
built something.

## 2. What freeCodeCamp does (read from its curriculum source, 2026-12-13)

These facts come from `freeCodeCamp/freeCodeCamp` on GitHub
(`curriculum/structure/superblocks/front-end-development-libraries-v9.json`
and the challenge files it lists), not from memory.

**Modules.** React is taught in two modules, then two certification
projects:

- React Fundamentals: lecture (6 items) → workshop (15 steps) → lab →
  lecture (4 items) → workshop (12 steps) → lab → review → quiz.
- React State, Hooks, and Routing: lecture (5) → workshop (13 steps) → lab →
  lecture (3) → workshop (21 steps) → lab → review → quiz → lecture (2) →
  workshop (21 steps) → lab → lecture (4) → workshop (30 steps) → lecture (3)
  → lecture (4) → review → quiz.
- Certification projects: two labs (a currency converter, a tic-tac-toe
  game).

**Five item types.**

| Type     | What the learner does                                                                                                                                                                                 | Size                                          |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Lecture  | Reads a short article (about 800 words) with code examples, then answers multiple-choice questions. Each wrong answer has its own feedback.                                                           | 3 questions per lecture item                  |
| Workshop | Builds one small app in steps. Each step is 1–4 short paragraphs and one instruction. The step's starting code is the previous step's finished code, with an editable region where the learner types. | 12–30 steps; 1–4 tests per step               |
| Lab      | Builds an app alone from a numbered list of user stories. No step guidance; the test names are the only feedback.                                                                                     | 6 user stories, about 14 tests (Color Picker) |
| Review   | Reads a summary of the module with short code examples. Nothing to answer.                                                                                                                            | About 1,200 words                             |
| Quiz     | Answers multiple-choice questions, several with code as the options.                                                                                                                                  | 20 questions; pass at 18                      |

**The amount of input per step.** The 13 steps of the Toggle Text workshop,
in order: return a `div` with an id; add a button inside it; add a paragraph
below the button; create an `isVisible` state variable; render the paragraph
only when `isVisible` is true; change the initial value to `true` and see it
appear; change it back; create an empty `handleToggleVisibility` function;
make it call `setIsVisible(!isVisible)`; pass it to `onClick`; log
`isVisible` after setting it; read why the log shows the old value and remove
it; make the button text depend on `isVisible`. Most steps ask for one line.
Ten of the thirteen have one test. A new idea is shown in an example before
the step asks for it, and the learner sees the result in the preview every
few steps.

## 3. The format CodeRetain adopts

Each module runs in this order:

1. **Lecture items** — 300–800 words each, every claim shown in a short code
   example, then 3 multiple-choice questions with feedback on every wrong
   answer.
2. **Workshop** — 12–25 steps building one small original app, with a live
   preview. Step rules:
   - One instruction per step. The learner types 1–3 lines.
   - 1–4 tests, each named in words the learner can act on ("Your paragraph
     should be below the `button` element").
   - At most 3 short paragraphs. A step that introduces an idea shows it in
     a short example first, using different names from the workshop code.
   - The starting code is the previous step's finished code, with the
     editable region marked.
   - Every 3–5 steps the preview shows the learner something new.
3. **Lab** — 5–8 numbered user stories, 8–15 tests, starter files only. No
   hints beyond the test names. This is the module's independent practice.
4. **Review** — a summary page of the module, with code.
5. **Quiz** — 20 multiple-choice questions; pass at 18. A failed quiz shows
   which lecture items to reread, and the learner can retake it.
6. **Spaced review (what CodeRetain adds)** — passing the quiz adds the
   module's review items (predict, fix, write) to the learner's FSRS
   schedule. They are short, 2–5 minutes each, and they test what the
   workshop and lab already had the learner build. They are never the
   learner's first contact with an idea.

The editorial standard (`docs/EDITORIAL-STANDARD.md`) applies to all of it.
Workshops and labs are original projects. They follow freeCodeCamp's
structure and pacing, not its apps or text.

## 4. Modules

Projects are working titles. Each module plan (§6) fixes the exact steps.

| #   | Module                        | Lecture items (topics)                                                                                                      | Workshop (steps)                                | Lab                            | Existing concepts kept as spaced review                     |
| --- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------ | ----------------------------------------------------------- |
| 1   | Components and JSX            | What React is for; components; JSX rules; default and named exports; how a React app starts (Vite)                          | Team member card (~14)                          | Event schedule page            | none (new review items written)                             |
| 2   | Props, lists and conditions   | Passing props; children; conditional rendering; rendering lists and keys; inline styles and class names                     | Recipe list (~16)                               | Product catalog                | none (new review items written)                             |
| 3   | State and events              | Events; `useState`; what a render is; updating objects in state; updating arrays in state; queued updates                   | Tip calculator (~16), packing checklist (~20)   | Star rating widget             | `r-batch`, `r-state-check`                                  |
| 4   | Forms                         | Controlled inputs; submitting and `preventDefault`; validation and error messages; several inputs in one state object       | Sign-up form (~20)                              | Feedback form                  | none (new review items written)                             |
| 5   | Refs and effects              | `useRef`; effects as synchronization; dependency arrays; cleanup; stale values in effects; custom hooks                     | Focus timer (~22)                               | Stopwatch with laps            | `r-ref`, `r-deps`, `r-stale`, `r-cleanup`, `r-effect-check` |
| 6   | Data fetching                 | Fetching in an effect; loading and error states; ignoring stale responses and `AbortController`; where data loading belongs | Book search (~22, against a built-in fake API)  | Weather card                   | none (new review items written)                             |
| 7   | Sharing state and performance | Lifting state up; prop drilling; context; `useReducer`; `useMemo`; `useCallback` and `React.memo`                           | Shopping cart with context and a reducer (~24)  | To-do app with a reducer       | `r-memo`, `r-identity-check`                                |
| 8   | Beyond the sandbox            | Routing; frameworks; React DevTools; testing components; state management libraries; Server Components                      | none (lectures only, as freeCodeCamp does here) | none                           | none                                                        |
| —   | Certification projects        | —                                                                                                                           | —                                               | Expense splitter; kanban board | `react-checkpoint` becomes the final review set             |

Rough size: 40 lecture items (120 questions), 9 workshops (about 175 steps),
7 labs, 2 certification projects, 8 reviews and 8 quizzes (160 questions).

**What happens to the current track.** Concept ids, item keys and versions
stay, so learners' schedules and drafts survive. The six mechanics lessons
stop being entry points. Their items become the spaced review for the module
that now teaches the idea, and their lesson text becomes reference material
the review links back to. The checkpoint titles are rewritten to the
standard.

## 5. Engineering needed first

The app has no workshops, labs, lectures with questions, or quizzes, and the
`react` runtime has no document to preview. In the order they are needed:

1. **React in a document.** Run the learner's React in the existing `dom`
   runtime (the harness iframe) with `react-dom`, so the learner sees a live
   preview and tests can query the document, as freeCodeCamp's tests do. Add
   a code-structure check ("You should have a `handleToggleVisibility`
   function") on the TypeScript compiler that already runs in the worker.
2. **Workshop player.** A list of steps; each step seeds the editor with
   the previous step's finished code and an editable region; per-test
   messages; the preview beside the editor; progress saved per step.
3. **Lecture and quiz items.** Multiple-choice questions with per-answer
   feedback, and a 20-question quiz with a pass mark and retakes.
4. **Lab item.** User stories, starter files, tests, no hints.
5. **Module path and progress.** The order in §3, module completion, the
   quiz gating spaced review, and a schema version for the new progress
   (after v7, which the entry-mode work already claims).
6. **A fake network for module 6.** The sandbox has no network by design
   (`docs/SANDBOX.md`), so data fetching runs against a built-in fake `fetch`
   with set delays and failures that tests can control.

Wave 2 (entry modes and placement) continues alongside this work. In this
format, "Use it already" sends the learner to the module quiz and lab instead
of the workshop.

## 6. How each module is approved

1. **Module plan pull request** (`docs/react-course/module-N.md`). It
   contains:
   - the learning objectives;
   - each lecture item's title, key points and its 3 questions;
   - every workshop step as one line (the instruction, then what the tests
     check);
   - the lab's user stories and tests;
   - the quiz's 20 questions;
   - which review items enter FSRS.

   **Randall approves it before any content is written.**

2. **Content pull request** implementing exactly the approved plan, with the
   calibration suites green, the rubric review and the audit counts that
   `AGENTS.md` requires.

Module 1 goes first and is the pilot. It is built together with engineering
items 1–5. Randall works through it before module 2's plan is written, and
the format changes here if the pilot shows it should.

## 7. Decisions for Randall

1. **React version.** The app ships React 18.3.1, and so do freeCodeCamp's
   workshops. Its lectures also teach React 19 APIs (`useActionState`,
   `useOptimistic`, Server Components). Recommendation: stay on 18.3.1 for
   everything the learner runs, and cover the React 19 APIs in module 8's
   lectures only.
2. **Spaced review.** Recommendation: keep it, as §3 step 6, because it is
   the product's reason to exist. The alternative is freeCodeCamp's format
   with no review.
3. **Editing.** Recommendation: an editable region per step, as
   freeCodeCamp does, with the rest of the file read-only. A beginner then
   cannot break code they did not write.
4. **The other tracks.** Recommendation: pause the JavaScript, Vue and
   TypeScript rewrites (Wave E step 3) until module 1's pilot shows the
   format works, then rebuild those tracks in the same format.
