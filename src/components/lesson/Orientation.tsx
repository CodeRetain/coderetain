import { Fragment } from "react";
import type { Concept } from "../../types";
import { TRACKS, conceptById } from "../../content/concepts";
import { conceptRoute } from "../../router/routes";
import { NavLink } from "../NavLink";
import { Parts } from "./RichText";
import ui from "../../styles/ui.module.css";

// The on-ramp every lesson body assumed and none of them supplied. Composed
// from two places on purpose: the prose is authored (concept.orientation), the
// objectives and the two kinds of dependency come from meta, so a lesson can
// never claim a prerequisite the scheduler doesn't know about.

function LessonLinks({ ids }: { ids: string[] }) {
  const targets = ids.map(conceptById).filter((c) => c !== undefined);
  return (
    <>
      {targets.map((c, i) => {
        const route = conceptRoute(c.id);
        const track = TRACKS.find((t) => t.id === c.track);
        return (
          <Fragment key={c.id}>
            {i > 0 && (i === targets.length - 1 ? " and " : ", ")}
            {route ? <NavLink route={route}>{c.title}</NavLink> : c.title}
            {track ? ` (${track.label})` : ""}
          </Fragment>
        );
      })}
    </>
  );
}

export function Orientation({ concept }: { concept: Concept }) {
  const o = concept.orientation;
  if (!o) return null;
  const hard = concept.meta.prerequisites;
  const soft = concept.meta.recommends ?? [];

  return (
    <section className={ui.orientation} aria-label="Before you start">
      <p className={ui.orientationHook}>
        <Parts para={o.hook} />
      </p>
      <p className={ui.orientationWhat}>
        <Parts para={o.what} />
      </p>

      {concept.meta.objectives.length > 0 && (
        <>
          <div className={ui.orientationLabel}>You&rsquo;ll be able to</div>
          <ul className={ui.orientationList}>
            {concept.meta.objectives.map((ob) => (
              <li key={ob}>{ob}</li>
            ))}
          </ul>
        </>
      )}

      <div className={ui.orientationLabel}>Before this</div>
      <p className={ui.orientationLinks}>
        {hard.length === 0 && soft.length === 0 && "Stands on its own."}
        {hard.length > 0 && (
          <>
            Do <LessonLinks ids={hard} /> first.
          </>
        )}
        {hard.length > 0 && soft.length > 0 && " "}
        {soft.length > 0 && (
          <>
            Helpful before this: <LessonLinks ids={soft} />.
          </>
        )}
      </p>

      {o.terms.length > 0 && (
        <>
          <div className={ui.orientationLabel}>Terms used here</div>
          <dl className={ui.orientationTerms}>
            {o.terms.map((t) => (
              <div key={t.term} className={ui.orientationTerm}>
                <dt className={ui.orientationTermName}>{t.term}</dt>{" "}
                <dd className={ui.orientationTermDef}>
                  <Parts para={t.def} />
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
