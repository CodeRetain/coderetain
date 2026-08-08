import { store, useStore } from "../../state/store";
import { fdate } from "../../engine/scheduler";
import { DURABLE_STABILITY_DAYS } from "../../engine/tiers";
import { type DailySession } from "../../engine/session";
import { st, MONO } from "../../lib/style";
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

function copyFor(plan: DailySession, conceptCount: number, allDurable: boolean): Copy {
  const back = plan.nextDueAt === null ? "" : ` · next review ${fdate(plan.nextDueAt)}`;
  const learn = plan.newConcept
    ? `Start session: learn ${plan.newConcept.title}`
    : "Start session";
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
      return {
        headline: `Reviews due · ${plan.due.length}`,
        detail: "due reviews first, then one new concept — that is the whole session",
        cta: "Start session",
        ctaLabel: `Start session: ${plural(plan.due.length, "review", "reviews")} due, then one new concept`,
      };
    case "reviews-only":
      return {
        headline: `Reviews due · ${plan.due.length}`,
        detail:
          plan.lockedCount > 0
            ? `no new concept today — ${plural(plan.lockedCount, "concept is", "concepts are")} still behind an unfinished prerequisite`
            : "no new concept today — every concept in the curriculum is already started",
        cta: "Start session",
        ctaLabel: `Start session: ${plural(plan.due.length, "review", "reviews")} due`,
      };
    case "new-only":
      return {
        headline: "Nothing due today",
        detail: `nothing due${back} — nothing to do is the system working`,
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

const ACTIVE_CARD =
  "background:var(--ac-wash);border:1px solid var(--ac-border);border-radius:10px;padding:16px 20px;margin-bottom:26px";
const QUIET_CARD =
  "background:var(--surface);border:1px dashed var(--line);border-radius:10px;padding:16px 20px;margin-bottom:26px";

export function TodaySession() {
  const s = useStore();
  const concepts = store.concepts;
  // through the store, not planSession directly: the plan has to be built with
  // the same focus track the Start session button will act on
  const plan = store.sessionPlan();
  const allDurable = concepts.every((c) => store.statusOf(s.mem[c.id]) === "durable");
  const { headline, detail, cta, ctaLabel } = copyFor(plan, concepts.length, allDurable);

  const steps = [
    ...plan.due.map((c) => ({ id: c.id, title: c.title, kind: "review" })),
    ...(plan.newConcept
      ? [
          {
            id: plan.newConcept.id,
            title: plan.newConcept.title,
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
          <div style={st("font-size:17px;font-weight:650;margin-top:3px")}>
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
              "display:inline-flex;align-items:center;gap:9px;background:var(--cta);border:1px solid var(--cta);color:var(--cta-ink);border-radius:7px;padding:8px 16px;font-size:13px;font-weight:650",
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

      {steps.length > 0 && (
        <ol className={ui.sessionQueue}>
          {steps.map((step, i) => (
            <li key={step.id} className={ui.sessionStep}>
              <span className={ui.sessionStepNum}>{i + 1}</span>
              <span className={ui.sessionStepBody}>
                <span className={ui.sessionStepTitle}>{step.title}</span>
                <span className={ui.monoMuted105}>{step.kind}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      <div
        style={st(
          `font-family:${MONO};font-size:11.5px;color:var(--muted);line-height:1.6`,
        )}
      >
        {detail}
      </div>
    </section>
  );
}
