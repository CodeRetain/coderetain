import { useRef, type KeyboardEvent } from "react";
import { store, useStore } from "../../state/store";
import { fdate } from "../../engine/scheduler";
import { DURABLE_STABILITY_DAYS } from "../../engine/tiers";
import {
  offersBoundChooser,
  type BoundedSession,
  type DailySession,
  type SessionBound,
} from "../../engine/session";
import { st } from "../../lib/style";
import ui from "../../styles/ui.module.css";

// The returning-user entry point: one card, one button, and an honest account
// of what pressing it will do. Everything shown is derived — the queue is the
// scheduler's due list, the new concept is the prerequisite graph's — so the
// card can never promise work the rest of the app disagrees about.

interface Copy {
  headline: string;
  /** the mono line under the queue; carries the come-back-on date */
  detail: string;
  cta: string | null;
  ctaLabel: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** D12: the catch-up chooser's three choices, in the order they render. */
const BOUND_CHOICES: { value: SessionBound; label: string }[] = [
  { value: 5, label: "5" },
  { value: 10, label: "10" },
  { value: null, label: "All due" },
];

/** The visible "catch up on" text names the radio group, rather than a
 * separate aria-label saying something the learner cannot see. */
const BOUND_LABEL_ID = "session-bound-label";

function copyFor(
  plan: DailySession,
  conceptCount: number,
  allDurable: boolean,
  bounded: BoundedSession,
): Copy {
  const back = plan.nextDueAt === null ? "" : ` · next review ${fdate(plan.nextDueAt)}`;
  const learn = plan.newConcept
    ? `Start session: learn ${plan.newConcept.title}`
    : "Start session";
  // A bound only ever narrows what pressing the button commits to walking
  // right now — the headline keeps naming the whole backlog.
  const walking = bounded.due.length;
  const remainderNote =
    bounded.remaining > 0
      ? ` · ${plural(bounded.remaining, "review stays", "reviews stay")} due, untouched`
      : "";
  const boundedReviewsOnly = bounded.reviewsOnly && plan.newConcept !== null;
  switch (plan.kind) {
    case "first-run":
      return {
        headline: "Start here",
        detail:
          "nothing scheduled yet — passing the first challenge books its first review a couple of days out",
        cta: "Start session",
        ctaLabel: learn,
      };
    case "reviews-and-new":
      if (boundedReviewsOnly) {
        return {
          headline: `Reviews due · ${plan.due.length}`,
          detail: `${plan.due.length} reviews due is more than double the ${walking} you picked, so this session stays reviews only — new material waits until the queue is closer to caught up`,
          cta: "Start session",
          ctaLabel: `Start session: ${plural(walking, "review", "reviews")} due — reviews only`,
        };
      }
      return {
        headline: `Reviews due · ${plan.due.length}`,
        detail: `due reviews first, then one new concept — that is the whole session${remainderNote}`,
        cta: "Start session",
        ctaLabel: `Start session: ${plural(walking, "review", "reviews")} due, then one new concept`,
      };
    case "reviews-only":
      return {
        headline: `Reviews due · ${plan.due.length}`,
        detail:
          (plan.lockedCount > 0
            ? `no new concept today — ${plural(plan.lockedCount, "concept is", "concepts are")} still behind an unfinished prerequisite`
            : "no new concept today — every concept in the curriculum is already started") +
          remainderNote,
        cta: "Start session",
        ctaLabel: `Start session: ${plural(walking, "review", "reviews")} due`,
      };
    case "new-only":
      return {
        headline: "Nothing due today",
        // there is something to do — the button right next to this offers a
        // new concept — so the it's-working line is reserved for caught-up
        detail: `no reviews due${back} — one new concept is ready when you are`,
        cta: "Start session",
        ctaLabel: learn,
      };
    case "caught-up":
      return {
        headline: "All caught up",
        detail: allDurable
          ? `all ${conceptCount} concepts durable (stability ≥ ${DURABLE_STABILITY_DAYS}d) — long gaps are the point${back}`
          : `nothing due${back} — nothing to do is the system working`,
        cta: null,
        ctaLabel: "",
      };
  }
}

// The card with something to start carries the accent as a solid edge; the
// one with nothing due stays a plain card. Neither is tinted.
const ACTIVE_CARD =
  "background:var(--surface);border:1px solid var(--line);box-shadow:inset 3px 0 0 var(--ac), var(--shadow-card);border-radius:var(--r-card);padding:18px 22px;margin-bottom:32px";
const QUIET_CARD =
  "background:var(--surface);border:1px solid var(--line);border-radius:var(--r-card);padding:18px 22px;margin-bottom:32px";

export function TodaySession() {
  const s = useStore();
  const concepts = store.concepts;
  // through the store, not planSession directly: the plan has to be built with
  // the same focus track the Start session button will act on
  const plan = store.sessionPlan();
  // same reasoning for the bound: built from whatever the chooser currently
  // says, so the card and the button never disagree about what "start" does
  const bounded = store.boundedSession();
  const allDurable = concepts.every((c) => store.statusOf(s.mem[c.id]) === "durable");
  const { headline, detail, cta, ctaLabel } = copyFor(
    plan,
    concepts.length,
    allDurable,
    bounded,
  );
  const choiceRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /**
   * Arrow keys move the choice inside the group, wrapping at both ends, with
   * Home and End going straight to the ends.
   *
   * Selection follows focus, which is the radio-group rule rather than a
   * shortcut: for a control whose whole job is picking one of three, landing
   * on an option and choosing it are the same act, and requiring a second
   * keypress to confirm would make the keyboard slower than the mouse.
   */
  const onChoiceKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = BOUND_CHOICES.length - 1;
    const to =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? i === last
          ? 0
          : i + 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? i === 0
            ? last
            : i - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (to === null) return;
    // the arrows belong to the group here, not to the page's scroll
    e.preventDefault();
    store.setSessionBound(BOUND_CHOICES[to].value);
    choiceRefs.current[to]?.focus();
  };
  // D12: five or fewer due is one sitting either way — the chooser only earns
  // its place once there is a real backlog to split up.
  const showChooser = offersBoundChooser(plan.due.length);
  const walkedNewConcept = bounded.reviewsOnly ? null : plan.newConcept;

  const steps = [
    ...bounded.due.map((c) => ({ id: c.id, title: c.title, kind: "review" })),
    ...(walkedNewConcept
      ? [
          {
            id: walkedNewConcept.id,
            title: walkedNewConcept.title,
            kind: "new concept · short refresher",
          },
        ]
      : []),
  ];

  return (
    <section aria-labelledby="today-title" style={st(cta ? ACTIVE_CARD : QUIET_CARD)}>
      <div className={ui.sessionHead}>
        <div className={ui.sessionHeadText}>
          <h2 id="today-title" className={ui.sessionTitle}>
            Today&rsquo;s session
          </h2>
          <div
            style={st(
              "font-size:21px;font-weight:700;letter-spacing:-0.02em;margin-top:2px",
            )}
          >
            {headline}
          </div>
        </div>
        {cta ? (
          <button
            data-testid={plan.due.length > 0 ? "start-reviews" : "start-session"}
            className="hbright"
            onClick={store.startSession}
            aria-label={ctaLabel}
            style={st(
              "display:inline-flex;align-items:center;gap:9px;background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:var(--r-btn);padding:9px 18px;font-size:14px;font-weight:600",
            )}
          >
            {cta} <span className={ui.kbdAc}>↩</span>
          </button>
        ) : (
          <button
            data-testid="open-map"
            className={`hbtn ${ui.ghostBtn}`}
            onClick={store.toggleMap}
          >
            Open the skill map
          </button>
        )}
      </div>

      {showChooser && (
        <div style={st("display:flex;align-items:center;gap:8px;margin-top:12px")}>
          <span id={BOUND_LABEL_ID} className={ui.metaSm}>
            catch up on
          </span>
          {/* A real radio group, so it is one tab stop and the arrows move
              within it: Tab reaches the chosen option, the arrows choose,
              Tab leaves. Three separate tab stops would make the keyboard
              user page through every option to get past a control they may
              not want to touch. */}
          <div
            role="radiogroup"
            aria-labelledby={BOUND_LABEL_ID}
            style={st("display:flex;align-items:center;gap:8px")}
          >
            {BOUND_CHOICES.map((choice, i) => {
              const active = s.sessionBound === choice.value;
              return (
                <button
                  key={choice.label}
                  ref={(el) => {
                    choiceRefs.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  // roving: only the chosen option is in the tab order, and
                  // one of the three always is, since null is a real choice
                  tabIndex={active ? 0 : -1}
                  data-testid={`session-bound-${choice.value ?? "all"}`}
                  className={active ? `hbright ${ui.accentBtn}` : `hbtn ${ui.ghostBtn}`}
                  onClick={() => store.setSessionBound(choice.value)}
                  onKeyDown={(e) => onChoiceKey(e, i)}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {steps.length > 0 && (
        <ol className={ui.sessionQueue}>
          {steps.map((step, i) => (
            <li key={step.id} className={ui.sessionStep}>
              <span className={ui.sessionStepNum}>{i + 1}</span>
              <span className={ui.sessionStepBody}>
                <span className={ui.sessionStepTitle}>{step.title}</span>
                <span className={ui.metaSm}>{step.kind}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      <div style={st(`font-size:13px;color:var(--muted);line-height:1.6`)}>{detail}</div>
    </section>
  );
}
