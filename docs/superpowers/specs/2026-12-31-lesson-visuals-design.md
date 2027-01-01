# Lesson visuals: the stepper and the queue sandbox

Approved by the owner on 2026-12-31. `r-batch` goes first, on its own, because
any change to a block after that means redoing every lesson that uses it.

**Revised 2027-01-01.** The owner asked for illustration and animation rather
than more text or typing out what the console logs, and approved a prototype of
the first three pictures. What changed: the `scene` block below, no prediction
gate on the stepper, an optional guess in the sandbox, and movement inside a
scene. Where the older text below says otherwise, this wins.

## `scene`

A picture that opens the lesson: boxes, chips, wires, lights and a pointer in a
360-wide drawing, and steps that change them. Play, Back and Next move it;
nothing moves by itself. A scene can have more than one view of the same
picture (`r-cleanup` with and without its cleanup).

Each view has a `probe`, run by the selftest: the program being drawn,
reporting what each part should show at each step. A step that changes what the
picture claims without the probe reporting it fails. Position, highlighting and
the notes are checked by a reviewer.

Built for `closures`, `r-batch` and `r-cleanup`. In the table at the end, read
"Stepper" and "Reference picture" as "a scene, plus a stepper only where the
lines of code matter". Lessons about types may suit a still picture.

## Why

`r-batch` asks the learner to hold three things at once: the `count` one render
closed over, the queue of updates, and the gap between computing a render and
showing it. Prose gives them one at a time. The visual shows them together,
next to the line that changes them.

## Goals and limits

- Predict first. A stepper stays locked until the learner has written down what
  the code logs, and the sandbox until they have said what the button shows.
- Every step is calibrated, not only the last. A trace can end in the right
  place and be wrong in the middle.
- The block is content, not a component written for one lesson.
- No sweeping or timed animation (`STYLESEED.md`, motion). A step changes state.
- Not a debugger. Steps are authored; nothing runs in the browser.

## Approaches

1. One `trace` block for everything. Rejected: the sandbox computes its result
   from what the learner sets, and a declared list of steps cannot.
2. **A `trace` block and a `queue` block.** Chosen. The trace is reusable
   across tracks; the queue block is about React's update queue only.
3. A stepper that runs the code live and records it. Rejected: it needs an
   instrumented runtime, and the notes still have to be authored per step.

## `trace`

Code, named lanes, phases and steps. A step names the active line, a one-line
note, the lanes it changes, the lanes it reads (`lit`) and what it logs. The
prediction is derived from the steps' logs, so it can't disagree with them.

The four-phase timeline is a strip above the panels rather than a second table,
because its columns were the panels' values again.

Two programs calibrate it, both run by `src/sandbox/selftest.test.ts`:

- `code` plus `harness` must log exactly the steps' logs, in order.
- `probe` is the same component with reporting added. It logs lines such as
  `commit | r1: count = 0 | screen: 1`, and each must match what the panels
  show at the step with that `id`. It has to report every panel a step changes.

The notes, and which panels a step marks as read (`lit`), are checked by a
reviewer, not by a test.

## `queue`

A starting value and a list of set calls. The learner picks each call's form
(value, `count + n`, updater) and its place in the order. Any change clears the
result. The selftest runs every combination on React and compares.

## Keyboard and screen readers

Left and Right step only while focus is inside the stepper, and never from its
text box. The note is a polite live region. On a phone the code, the controls
and the panels stack in that order.

## What each lesson needs

| Visual                            | Lessons                                                                                                                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stepper                           | `promises`, `r-stale`, `r-effect-check`, `r-batch`, `r-state-check`, `r-cleanup`, `r-identity-check`, `react-checkpoint`, `v-computed`, `v-flush`, `t-exhaust` |
| Reference picture (a later block) | `closures`, `r-memo`, `v-ref`, `v-destructure`, `v-deep`, `vue-checkpoint`                                                                                     |
| Table (exists)                    | `arrays`, `this`, `coercion`, `tdz`, `r-deps`, `r-ref`, `v-watch`, `t-narrow`                                                                                  |
| None                              | `js-checkpoint`, `t-union`, `t-structural`, `t-unknown`, `ts-checkpoint`                                                                                       |

Order: `r-batch`, the other React lessons, then the reference picture and the
tables. JavaScript, Vue and TypeScript wait for the React module 1 pilot like
the rest of their content, unless the owner says otherwise.
