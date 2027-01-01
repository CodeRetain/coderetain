import { useEffect, useMemo, useState } from "react";
import type { LessonBlock, SceneChange, SceneItem } from "../../types";
import { isShown, readingTime, sceneStates, type SceneState } from "../../lib/scene";
import { Inline } from "./RichText";
import ui from "../../styles/ui.module.css";
import css from "../../styles/scene.module.css";

/** A lesson's picture: parts that move, connect and change one step at a time.
 * There is nothing to answer. It moves only when the reader presses a button,
 * and the selftest checks what it shows against the real program. */
export function SceneBlock({ b }: { b: Extract<LessonBlock, { kind: "scene" }> }) {
  const [viewAt, setViewAt] = useState(0);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const view = b.views[viewAt];
  const states = useMemo(() => sceneStates(view), [view]);
  const step = view.steps[at];
  const now = states[at];
  const last = view.steps.length - 1;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      setAt(at + 1);
      if (at + 1 >= last) setPlaying(false);
    }, readingTime(step.note));
    return () => clearTimeout(timer);
  }, [playing, at, last, step.note]);

  const go = (to: number) => {
    setPlaying(false);
    setAt(Math.max(0, Math.min(last, to)));
  };
  const play = () => {
    if (playing) return setPlaying(false);
    // the note on screen has been read by now, so the first press moves on
    const to = at === last ? 0 : at + 1;
    setAt(to);
    setPlaying(to < last);
  };
  const show = (i: number) => {
    go(0);
    setViewAt(i);
  };

  return (
    <figure className={css.frame} aria-label={b.title} data-testid="scene">
      <figcaption className={css.head}>
        <span className={css.title}>{b.title}</span>
        {b.views.length > 1 && (
          <span className={css.views}>
            {b.views.map((v, i) => (
              <button
                key={v.name}
                className={css.view}
                aria-pressed={i === viewAt}
                onClick={() => i !== viewAt && show(i)}
              >
                {v.name}
              </button>
            ))}
          </span>
        )}
      </figcaption>
      <div className={css.split}>
        <svg
          viewBox={`0 0 360 ${b.height}`}
          role="img"
          aria-label={b.label}
          className={css.art}
        >
          {b.items
            .filter((item) => item.kind === "box" || item.kind === "text")
            .map((item) => (
              <Part key={item.id} item={item} state={now} lit={step.lit} />
            ))}
          {b.wires.map((w) => (
            <path
              key={w.id}
              d={w.d}
              pathLength={1}
              data-part={w.id}
              data-on={now[w.id]?.on ?? false}
              className={css.wire}
            />
          ))}
          {b.items
            .filter((item) => item.kind !== "box" && item.kind !== "text")
            .map((item, i) => (
              <Part key={item.id} item={item} state={now} lit={step.lit} order={i} />
            ))}
        </svg>
        <div className={css.side}>
          <p className={css.note} role="status" aria-live="polite">
            <Inline text={step.note} />
          </p>
          <div className={css.buttons}>
            <button className={`hbright ${ui.accentBtn} ${css.play}`} onClick={play}>
              {playing ? "Pause" : at === last ? "Replay" : "Play"}
            </button>
            <button
              className={`hbtn ${ui.ghostBtn}`}
              aria-disabled={at === 0}
              onClick={() => go(at - 1)}
            >
              Back
            </button>
            <button
              className={`hbtn ${ui.ghostBtn}`}
              aria-disabled={at === last}
              onClick={() => go(at + 1)}
            >
              Next
            </button>
            <span className={ui.meta}>
              {at + 1} of {last + 1}
            </span>
          </div>
        </div>
      </div>
    </figure>
  );
}

function Part({
  item,
  state,
  lit,
  order = 0,
}: {
  item: SceneItem;
  state: SceneState;
  lit?: string[];
  order?: number;
}) {
  const now: SceneChange = state[item.id] ?? {};
  const [x, y] = now.to ?? [item.x, item.y];
  return (
    <g
      className={`${css.part} ${lit?.includes(item.id) ? css.lit : ""}`}
      data-part={item.id}
      data-shown={isShown(item, state)}
      style={{
        transform: `translate(${x}px, ${y}px)`,
        opacity: isShown(item, state) ? (now.dim ? 0.4 : 1) : 0,
        // chips that move together arrive one after another
        transitionDelay: item.kind === "chip" ? `${order * 0.18}s` : undefined,
      }}
    >
      <Shape item={item} now={now} />
    </g>
  );
}

function Shape({ item, now }: { item: SceneItem; now: SceneChange }) {
  const value = now.value ?? item.value;
  if (item.kind === "chip")
    return (
      <>
        <rect className={css.chip} x={-13} y={-13} width={26} height={26} rx={6} />
        <text className={css.chipText} y={5}>
          {value}
        </text>
      </>
    );
  if (item.kind === "dot") return <circle className={css.dot} r={8} />;
  if (item.kind === "pointer")
    return <path className={css.pointer} d="M0 0V22L6 17L11 27L16 25L11 15L19 15Z" />;
  if (item.kind === "text") return <text className={css.small}>{value}</text>;

  const { w = 0, h = 0 } = item;
  const lines = [
    item.title && { text: item.title, cls: css.heading },
    value && { text: value, cls: css.value },
    item.caption && { text: item.caption, cls: css.small },
  ].filter((l) => !!l);
  // a window's contents are items of their own, so its title stays at the top
  const first = item.window ? 20 : h / 2 - (lines.length - 1) * 12 + 5;
  return (
    <>
      <rect className={item.soft ? css.soft : css.box} width={w} height={h} rx={9} />
      {item.window && <path className={css.rule} d={`M0 30H${w}`} />}
      {item.lamp && (
        <circle
          className={css.lamp}
          data-lamp={now.on ? (now.leaked ? "leaked" : "on") : "off"}
          cx={20}
          cy={h / 2}
          r={7}
        />
      )}
      {lines.map((l, i) => (
        <text
          key={i}
          className={l.cls}
          x={w / 2 + (item.lamp ? 10 : 0)}
          y={item.soft && !value && !item.lamp ? 22 : first + i * 24}
        >
          {l.text}
        </text>
      ))}
    </>
  );
}
