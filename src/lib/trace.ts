import type { QueueCall, Trace } from "../types";

export type LaneValue = string | string[];
export type LaneState = Record<string, LaneValue | undefined>;

/** What every lane shows at each step, carrying values forward. */
export function laneStates(t: Pick<Trace, "steps">): LaneState[] {
  let now: LaneState = {};
  return t.steps.map((s) => (now = { ...now, ...s.set }));
}

/** Every line the program logs, in order. */
export const traceLogs = (t: Pick<Trace, "steps">): string[] =>
  t.steps.flatMap((s) => s.logs ?? []);

/** A lane's value as `probe` reports it. */
export const laneText = (v: LaneValue | undefined): string =>
  v === undefined ? "none" : Array.isArray(v) ? v.join(",") || "empty" : v;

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
