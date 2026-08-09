import { readFileSync } from "node:fs";

// A green Playwright run is only worth something if the tests actually ran.
//
// Several specs skip themselves when a worker chunk does not come up —
// `skipIfWorkerMissing` in e2e/framework-runtimes.spec.ts, and the TypeScript
// compiler's equivalent in e2e/sandbox-csp.spec.ts. That is the right
// behaviour locally: a headless environment that cannot deliver the chunk has
// not found a framework bug, and saying so is more honest than a red run.
//
// On a shared runner it is also exactly how a suite reports success without
// having tested anything, which is why the e2e job stayed out of CI for so
// long. This turns that silence back into noise: a skip for a worker reason
// fails the job, every other skip is printed so the log always says what did
// not run, and a report with nothing in it fails too.

/** Skip reasons that mean the environment failed us, not that the test had
 * nothing to do. Kept in step with the messages the specs themselves pass to
 * `test.skip`. */
const ENVIRONMENT_FAILURE =
  /worker did not come up|failed to load|failed to start|worker error|unavailable/i;

interface Annotation {
  type: string;
  description?: string;
}
interface Test {
  status?: string;
  annotations?: Annotation[];
}
interface Spec {
  title: string;
  tests?: Test[];
  annotations?: Annotation[];
}
interface Suite {
  title?: string;
  specs?: Spec[];
  suites?: Suite[];
}
interface Report {
  stats?: { expected?: number; unexpected?: number; skipped?: number };
  suites?: Suite[];
}

const path = process.argv[2] ?? "e2e-report.json";
const report = JSON.parse(readFileSync(path, "utf8")) as Report;

const skipped: { title: string; reason: string }[] = [];
const walk = (suite: Suite): void => {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      if (test.status !== "skipped") continue;
      const annotations = [...(test.annotations ?? []), ...(spec.annotations ?? [])];
      const reason =
        annotations.find((a) => a.type === "skip")?.description ?? "(no reason given)";
      skipped.push({ title: spec.title, reason });
    }
  }
  for (const child of suite.suites ?? []) walk(child);
};
for (const suite of report.suites ?? []) walk(suite);

const expected = report.stats?.expected ?? 0;
console.log(
  `e2e: ${expected} passed, ${skipped.length} skipped, ${report.stats?.unexpected ?? 0} failed`,
);
for (const s of skipped) console.log(`  skipped: ${s.title} — ${s.reason}`);

const failures: string[] = [];
if (expected === 0) {
  failures.push("no tests ran at all — a report with nothing in it is not a pass");
}
for (const s of skipped) {
  if (ENVIRONMENT_FAILURE.test(s.reason)) {
    failures.push(`"${s.title}" skipped because the environment failed it: ${s.reason}`);
  }
}

if (failures.length > 0) {
  console.error("\nthis run did not prove what a green tick would claim:");
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
