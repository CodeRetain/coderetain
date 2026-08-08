# Cold diagnostics: testing out of a refresher

Design record for `feat/challenge-first-diagnostics`. Decided; this file exists so the
implementation has one place to disagree with.

## Why the lesson is not always the right first screen

CodeRetain's audience has met this material before. For that reader the honest first question is
"can you still do this?", not "read this explanation first" — and the order matters more than it
sounds, because reading first destroys the measurement. Once you have re-read the mechanism, an
unaided pass proves nothing about what you were holding five minutes ago, and the scheduler seeds
its first interval from exactly that.

So an unstarted concept offers a choice: **Refresh first**, which is what the app has always
done, or **Test what I remember**, which goes straight to the intro challenge.

Nothing is removed. The lesson is one click away from the cold attempt at every moment, and a
cold failure walks the learner into it.

## What a cold attempt is

The intro challenge, with the lesson not shown, no conceptual cueing beyond what the assessment
itself requires, the same grader, the same runtime. It is the same measurement instrument that
already exists — the only difference is what the learner read beforehand.

Hint usage is recorded exactly as it already is: derived from the revealed tier, never
self-reported.

## Passing, by kind

| kind                  | passes cold when                                                                  |
| --------------------- | --------------------------------------------------------------------------------- |
| predict               | the expected output matches exactly, the same comparison the grader already makes |
| fix                   | the whole test suite passes                                                       |
| write / cloze / debug | every required test passes — partial completion is a fail                         |
| compare               | the correct side is selected                                                      |

A compare item does not require an explanation to pass. Free text is not reliably gradable and
inventing a grader for it would make the pass condition softer, not harder.

**Any hint use means it was not a cold pass.** Not a failure — a pass with help, which is a
different measurement and is seeded differently.

## What each outcome does to the schedule

There is no new scheduling algorithm here. Every route below is an existing FSRS entry point with
a different first grade.

**Clean cold pass.** Mark the concept introduced and seed FSRS with a native `Easy` first
rating — `initStability(w, Easy)`, the same call `applyIntro` already makes with `Good`. Someone
who reproduced the mechanism without reading anything is further along than someone who read the
lesson and then reproduced it, and the first interval should say so.

**Pass with hints.** Mark introduced, seed with `Good` — the same seed the ordinary
read-then-pass path gets. The copy must not congratulate: no "you didn't need the refresher"
line, because they did need part of it.

**Cold fail.** The attempt is preserved, not discarded. Route into the refresher, and where the
concept has more than one variant, serve a _different_ one for the retrieval after the lesson —
re-serving the item they just read the solution shape of measures reading, not recall.

## What this does not do

- It does not change what a lesson is, or hide one.
- It does not add a scheduling mode. `applyIntro` grows a grade parameter; nothing else in the
  scheduler moves.
- It does not claim a cold pass means mastery. It means one unaided retrieval, which is what the
  first interval is derived from anyway.
- It does not write a review-log line for the intro. Intro passes have never been logged and this
  does not change that — the log is the review history, and a first contact is not a review.

## Ordering note

Progressive cue removal (`feat/progressive-cue-removal`) changes how much a _review_ tells you
about which mechanism is in play. Cold diagnostics change what you read before a _first_
attempt. They meet in one place — both are decisions about how much the learner is told before
they answer — and that place is already named in the code: `challengeHeading` in
`src/content/concepts.ts`, which carries the comment saying cue removal will live there.
