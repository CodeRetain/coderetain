import type { QueueCall, Trace } from "../types";

export type LaneValue = string | string[];
export type LaneState = Record<string, LaneValue | undefined>;

/** What every lane shows at each step, carrying values forward. */
export function laneStates(t: Pick<Trace, "steps">): LaneState[] {
  let now: LaneState = {};
  return t.steps.map((s) => (now = { ...now, ...s.set }));
}

/** Every line the program logs, in order: the prediction the learner owes. */
export const traceLogs = (t: Pick<Trace, "steps">): string[] =>
  t.steps.flatMap((s) => s.logs ?? []);

/** A lane's value as `probe` reports it. */
export const laneText = (v: LaneValue | undefined): string =>
  v === undefined ? "none" : Array.isArray(v) ? v.join(",") || "empty" : v;

/** Pairs a prediction with the output by what it got right, in order, so one
 * missed line doesn't fail every line after it. A wrong guess is paired with
 * the line whose place it took, a real line in the wrong place is `misplaced`,
 * and the rest are `extra`. */
export function matchPrediction(
  expected: string[],
  guesses: string[],
): { paired: (string | null)[]; misplaced: string[]; extra: string[] } {
  const best = Array.from({ length: expected.length + 1 }, () =>
    new Array<number>(guesses.length + 1).fill(0),
  );
  for (let i = expected.length - 1; i >= 0; i--)
    for (let j = guesses.length - 1; j >= 0; j--)
      best[i][j] =
        expected[i] === guesses[j]
          ? best[i + 1][j + 1] + 1
          : Math.max(best[i + 1][j], best[i][j + 1]);

  const paired: (string | null)[] = expected.map(() => null);
  const extra: string[] = [];
  const moved: string[] = [];
  // lines and guesses passed over since the last match
  let missed: number[] = [];
  let wrong: string[] = [];
  const settle = () => {
    wrong.forEach((g, k) =>
      k < missed.length ? (paired[missed[k]] = g) : extra.push(g),
    );
    missed = [];
    wrong = [];
  };
  let i = 0;
  let j = 0;
  while (i < expected.length || j < guesses.length) {
    if (i < expected.length && j < guesses.length && expected[i] === guesses[j]) {
      settle();
      paired[i++] = guesses[j++];
    } else if (
      j === guesses.length ||
      (i < expected.length && best[i + 1][j] >= best[i][j + 1])
    )
      missed.push(i++);
    else (expected.includes(guesses[j]) ? moved : wrong).push(guesses[j++]);
  }
  settle();
  // a repeat of a line already predicted in its place is only an extra
  const misplaced = moved.filter((g) => !paired.includes(g));
  extra.push(...moved.filter((g) => paired.includes(g)));
  return { paired, misplaced, extra };
}

export interface QueueStep {
  before: number;
  after: number;
  /** A plain value ignores the result so far; an updater builds on it. */
  replaces: boolean;
}

/** How React works through the queue, in order. */
export function walkQueue(start: number, calls: QueueCall[]): QueueStep[] {
  let now = start;
  return calls.map(({ form, n }) => {
    const before = now;
    now = form === "updater" ? before + n : form === "captured" ? start + n : n;
    return { before, after: now, replaces: form !== "updater" };
  });
}

/** Index of the last call that replaced the result. Work before it is lost. */
export const lastReplacement = (steps: QueueStep[]): number =>
  steps.map((s) => s.replaces).lastIndexOf(true);

/** What a call passes to `setCount`. */
export const setArg = ({ form, n }: QueueCall): string =>
  form === "updater" ? `(c) => c + ${n}` : form === "captured" ? `count + ${n}` : `${n}`;

export const setCall = (call: QueueCall): string => `setCount(${setArg(call)});`;

/** The component around the calls, split so the calls can be edited in place. */
export const queueFrame = (start: number): { head: string; tail: string } => ({
  head: `function Counter() {
  const [count, setCount] = React.useState(${start});
  const update = () => {`,
  tail: `  };
  return <button onClick={update}>{count}</button>;
}`,
});

export function queueCode(start: number, calls: QueueCall[]): string {
  const { head, tail } = queueFrame(start);
  return [head, ...calls.map((c) => `    ${setCall(c)}`), tail].join("\n");
}
