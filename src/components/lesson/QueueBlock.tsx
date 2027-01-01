import { useId, useState } from "react";
import type { LessonBlock, QueueCall, QueueForm } from "../../types";
import { lastReplacement, queueFrame, setArg, setCall, walkQueue } from "../../lib/trace";
import ui from "../../styles/ui.module.css";
import css from "../../styles/visuals.module.css";

const FORMS: QueueForm[] = ["value", "captured", "updater"];

/** A queue of set calls to rewrite, predict and walk. The walk is computed;
 * the selftest runs every arrangement this can reach on React and compares.
 * Any change clears the result, so there is always a prediction to make. */
export function QueueBlock({ b }: { b: Extract<LessonBlock, { kind: "queue" }> }) {
  const [calls, setCalls] = useState(() => b.calls.map((c, id) => ({ ...c, id })));
  const [guess, setGuess] = useState("");
  const [walked, setWalked] = useState(false);
  const [moved, setMoved] = useState("");
  const guessId = useId();
  const { head, tail } = queueFrame(b.start);

  const change = (to: typeof calls) => {
    setCalls(to);
    setGuess("");
    setWalked(false);
  };
  const setForm = (i: number, form: QueueForm) =>
    change(calls.map((c, j) => (j === i ? { ...c, form } : c)));
  const move = (i: number, by: number) => {
    const to = i + by;
    if (to < 0 || to >= calls.length) return;
    const next = [...calls];
    [next[i], next[to]] = [next[to], next[i]];
    change(next);
    // identical calls would repeat the message, and a repeat isn't announced
    const said = `Call ${i + 1}, ${setCall(calls[i])}, moved to ${to + 1} of ${calls.length}`;
    setMoved((was) => (was === said ? `${said}\u00a0` : said));
  };

  const steps = walkQueue(b.start, calls);
  const result = steps[steps.length - 1].after;
  const lostBefore = lastReplacement(steps);
  const right = Number(guess) === result;

  return (
    <div
      role="group"
      aria-label="Queue you can rearrange"
      className={css.frame}
      data-testid="queue"
    >
      <div className={css.code}>
        <pre className={css.plain}>{head}</pre>
        <ol className={css.calls}>
          {calls.map((c, i) => (
            <li key={c.id}>
              <span className={css.call} role="group" aria-label={`Set call ${i + 1}`}>
                setCount(
                {FORMS.map((form) => (
                  <button
                    key={form}
                    type="button"
                    className={css.pill}
                    aria-pressed={c.form === form}
                    onClick={() => c.form !== form && setForm(i, form)}
                  >
                    {setArg({ form, n: c.n })}
                  </button>
                ))}
                );
              </span>
              <button
                className={`hbtn ${css.move}`}
                aria-label={`Move call ${i + 1} up`}
                aria-disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                ↑
              </button>
              <button
                className={`hbtn ${css.move}`}
                aria-label={`Move call ${i + 1} down`}
                aria-disabled={i === calls.length - 1}
                onClick={() => move(i, 1)}
              >
                ↓
              </button>
            </li>
          ))}
        </ol>
        <pre className={css.plain}>{tail}</pre>
        <span className="visually-hidden" role="status">
          {moved}
        </span>
      </div>
      <form
        className={css.gate}
        onSubmit={(e) => {
          e.preventDefault();
          if (guess.trim()) setWalked(true);
        }}
      >
        <label htmlFor={guessId} className={ui.label}>
          What does the button show after one click?
        </label>
        <div className={css.buttons}>
          <input
            id={guessId}
            inputMode="numeric"
            pattern="-?[0-9]+"
            title="a whole number"
            autoComplete="off"
            value={guess}
            onChange={(e) => {
              setGuess(e.target.value);
              setWalked(false);
            }}
            className={css.number}
          />
          <button className={`hbright ${ui.accentBtn}`} disabled={!guess.trim()}>
            Walk queue
          </button>
        </div>
      </form>
      <div role="status" aria-live="polite">
        {walked && (
          <div className={css.console} data-testid="queue-walk">
            <ol className={css.ribbon}>
              <li>
                <span className={css.op}>start</span>
                <Result n={b.start} lost={lostBefore >= 0} />
              </li>
              {steps.map((s, i) => (
                <li key={calls[i].id}>
                  <span className={css.op}>{opOf(calls[i], s.after)}</span>
                  <Result n={s.after} lost={i < lostBefore} />
                </li>
              ))}
            </ol>
            <p className={css.verdict}>
              <span className={right ? css.right : css.wrong}>
                {right ? "✓" : "✗"} You predicted {guess.trim()}.
              </span>{" "}
              The button shows {result}.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

const opOf = ({ form, n }: QueueCall, after: number): string =>
  form === "updater" ? `+ ${n}` : `replace with ${after}`;

function Result({ n, lost }: { n: number; lost: boolean }) {
  return lost ? (
    <s className={css.lost}>
      {n}
      <span className="visually-hidden"> (discarded)</span>
    </s>
  ) : (
    <b>{n}</b>
  );
}
